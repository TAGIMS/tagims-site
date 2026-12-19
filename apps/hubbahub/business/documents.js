/* Local document ledger. Imported PDFs and drafts never create booked revenue. */
(()=>{
'use strict';
const clone=v=>structuredClone(v), money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const owner=()=>OpsStore.mode==='cloud'&&OpsStore.user?.id?'account:'+OpsStore.user.id:OpsStore.mode==='demo'?'demo':'device';
const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const cents=value=>{const s=String(value??'').trim().replace(/[$,\s]/g,'');if(!/^\d+(?:\.\d{1,2})?$/.test(s))throw Error('Enter an amount with up to two decimal places.');const [a,b='']=s.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(n)||n>1e11)throw Error('Amount is too large.');return n;};
const total=inv=>inv.items.reduce((n,i)=>n+i.amount,0)+inv.tax-inv.discount;
let dbPromise,pdfPromise;
function db(){if(OpsStore.isEnVitro)throw Error('This device cannot access the owner ledger.');return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('hub-document-ledger-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>{dbPromise=null;reject(r.error);};});}
async function read(){if(OpsStore.isEnVitro)return OpsStore.documents();const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('records'),r=t.objectStore('records').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function mutate(scope,fn,{noticesOnly=false,quiet=false}={}){if(OpsStore.isEnVitro)return OpsStore.writeDocuments(scope,fn,{noticesOnly,quiet});const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('records','readwrite'),s=t.objectStore('records'),r=s.getAll();let result,error;r.onsuccess=()=>{try{if(owner()!==scope)throw Error('Account changed. Reopen this section.');result=fn(r.result.filter(x=>x.owner===scope),record=>s.put({...record,owner:scope}));}catch(e){error=e;t.abort();}};t.oncomplete=()=>{if(!noticesOnly&&!quiet)window.dispatchEvent(new Event('hub-documents-changed'));resolve(result);};
// A request error may arrive before the transaction error is available.
t.onerror=event=>{error ||= event.target?.error;};
t.onabort=()=>{
  const reason=error||t.error;
  if(/preparing Blob\/File data/i.test(reason?.message))
    return reject(Error('This browser could not save the file. Try a regular browser window with storage enabled.'));
  reject(reason||Error('Document could not be saved.'));
};});}
const balance=r=>total(r)-(r.paid||0)-(r.creditApplied||0);
async function issueSolo(scope,input,id){
  const invoice={...input,id,type:'invoice',status:'issued',revision:1,paid:0,standalone:true,
    created:new Date().toISOString(),number:await nextInvoiceNumber(scope,'')};
  validate(invoice);
  invoice.file=await pdf(invoice);
  invoice.pdfDesign=invoiceDesign;
  return mutate(scope,(rows,put)=>{
    const existing=rows.find(r=>r.id===id);
    if(existing)return existing;
    if(invoiceNumber(rows,'')!==invoice.number)throw Error('An invoice was just created. Please try again.');
    put(invoice);return invoice;
  });
}
async function directReceipt(scope,person,f,id,checkGuard){
  const amount=cents(f.amount);
  if(!amount||!f.purpose.trim())throw Error('Enter a description and an amount above zero.');
  if(!validDate(f.date)||f.date>date())throw Error('Enter a payment date no later than today.');
  return mutate(scope,(rows,put)=>{
    const existing=rows.find(r=>r.id===id);
    if(existing)return existing;
    const receipt={id,type:'receipt',invoice:person,amount,date:f.date,
      created:new Date().toISOString(),method:f.method,reference:f.reference.trim(),purpose:f.purpose.trim()};
    if(person.projectId){
      const project=OpsStore.data.projects.find(p=>p.id===person.projectId);
      if(!project||OpsStore.mode!=='demo'&&project.owner_id!==OpsStore.user?.id)throw Error('Reopen this project as its owner.');
      const current=applyCredits(rows);
      if(checkGuard)Object.assign(receipt,checkGuard(current,amount));
      else if(current.some(r=>r.type==='invoice'&&r.projectId===project.id&&['issued','partial'].includes(r.status)&&balance(r)>0))
        throw Error('An invoice is now open. Reopen Payments to apply the payment to it.');
      receipt.projectId=project.id;
      if(f.estimate){
        const estimate=window.HubDocuments.paymentEstimates(rows,project.id).find(r=>r.id===f.estimate);
        if(!estimate||amount>estimate.available)throw Error('Check the unbilled estimate balance or choose Project only.');
        receipt.invoice={...person,estimateId:estimate.id};
      }
      const figures=window.OpsWidgets.projectTotals(project.id);
      if(f.accounting!=='match'&&figures.remaining!=null&&amount>figures.remaining)
        throw Error('The payment exceeds the remaining project balance. Check Financials first.');
      snapshotPayment(receipt,rows,f.accounting);
    }else Object.assign(receipt,{standalone:true,direct:true});
    numberReceipts([...rows,receipt],put);return receipt;
  });
}

// A linked credit uses unbilled scope first. Any excess reduces open balances,
// newest first. Never rewrite the issued PDF, a payment, or an earlier receipt.
function applyCredits(rows){
  const visible=rows.filter(r=>!r.deleted);
  const changes=OpsStore.mode==='cloud'?visible.filter(r=>r.type==='projectChange'):null;
  const orders=changes?changes.filter(r=>r._table==='change_orders'):OpsStore.data.change_orders;
  const events=changes?changes.filter(r=>r._table==='change_events'):OpsStore.data.change_events;
  const credits=new Map();
  for(const c of orders){
    if(!c.billingEstimateId||c.invoice_ref||c.amount_cents>=0||!events.some(e=>e.change_id===c.id&&e.decision==='approved'))continue;
    credits.set(c.billingEstimateId,(credits.get(c.billingEstimateId)||0)-c.amount_cents);
  }
  for(const [id,amount] of credits){
    const estimate=rows.find(r=>r.type==='estimate'&&r.id===id);
    const invoices=visible.filter(r=>r.type==='invoice'&&r.status!=='draft'&&r.estimateId===id)
      .sort((a,b)=>String(b.created).localeCompare(String(a.created))||b.id.localeCompare(a.id));
    const base=estimate?.quoted??estimate?.parsed?.expected;
    if(!Number.isSafeInteger(base))continue;
    const orphaned=visible.filter(r=>r.type==='receipt'&&r.invoice?.estimateId===id&&!invoices.some(i=>i.id===r.invoiceId))
      .reduce((n,r)=>n+r.amount,0);
    let excess=Math.min(amount,invoices.reduce((n,r)=>n+total(r),orphaned)-(base-amount));
    for(const r of invoices){
      if(excess<=0)break;
      const applied=Math.min(excess,Math.max(0,total(r)-(r.paid||0)));
      if(applied){r.creditApplied=applied;excess-=applied;}
    }
  }
  return visible;
}
// The payment snapshot is authoritative. Upgrade only receipt identifiers and cached output.
const receiptVersion=2;
const isReceipt=r=>r.type==='receipt'||r.type==='projectPaymentCopy';
const needsReceiptNumber=r=>isReceipt(r)&&(!r.receiptVersion||r.receiptVersion<receiptVersion||!r.number);
function numberReceipts(rows,put=()=>{}){
  const sequences=new Map(),used=new Set(),pending=[];
  const key=r=>r.direct?'direct:'+r.date.slice(0,4):r.invoiceId||r.invoice?.id||'project:'+r.projectId;
  for(const r of rows.filter(isReceipt)){
    if(needsReceiptNumber(r)){pending.push(r);continue;}
    used.add(r.number);
    sequences.set(key(r),Math.max(sequences.get(key(r))||0,r.paymentSequence||0));
  }
  // Recorded order, not the editable payment date, determines the payment suffix.
  pending.sort((a,b)=>String(a.created||a.date).localeCompare(String(b.created||b.date))||
    (a.invoice?.revision||0)-(b.invoice?.revision||0)||String(a.number||a.id).localeCompare(String(b.number||b.id)));
  for(const r of pending){
    const year=String(r.date||r.created||date()).slice(0,4);
    const raw=String(r.direct?'0000':r.invoice?.number||'').trim().replace(/^#\s*/,'');
    const numeric=raw.match(/^(?:INV(?:OICE)?[-\s#]*(?:\d{4}-)?)?(\d+)(-\d+)?$/i);
    const ref=numeric?numeric[1].padStart(4,'0')+(numeric[2]||''):
      raw||'P'+String(r.projectId||r.id).replace(/[^a-z0-9]/ig,'').slice(0,8).toUpperCase();
    // An older project payment can be printed out of order. Fill the first unused slot.
    let seq=r.type==='projectPaymentCopy'?0:sequences.get(key(r))||0;
    do { r.number=[year,ref,String(++seq).padStart(2,'0')].join('-'); } while(used.has(r.number));
    used.add(r.number);
    sequences.set(key(r),seq);
    r.paymentSequence=seq;
    r.receiptVersion=receiptVersion;
    delete r.file;
    delete r.fileName;
    put(r);
  }
}
function invoiceNumber(rows,reference){
  const used=new Set(rows.filter(r=>r.type==='invoice').map(r=>String(r.number).toUpperCase()));
  const base=String(reference||'').trim();
  if(!base){
    const prefix='INV-'+new Date().getFullYear()+'-';
    let seq=1;
    while(used.has(prefix+String(seq).padStart(4,'0')))seq++;
    return prefix+String(seq).padStart(4,'0');
  }
  let candidate=base, suffix=2;
  while(used.has(candidate.toUpperCase()))candidate=base+'-'+suffix++;
  return candidate;
}
async function nextInvoiceNumber(scope,reference){
  return invoiceNumber((await read()).filter(r=>r.owner===scope),reference);
}
// Older project invoices defaulted to "Final payment" after any previous bill.
// Correct display copies only. Keep the ledger and its original PDF untouched.
const invoiceLabels=new WeakMap();
function invoiceView(inv,rows){
  if(!inv||inv.billingMode||inv.standalone||inv.changeId||inv.type!=='invoice'||inv.status==='draft'||
      !inv.projectId||!inv.estimateId||inv.items?.length!==1||inv.items[0].description!=='Final payment'||
      !Number.isSafeInteger(inv.estimateTotal)||!Array.isArray(inv.billingPayments))return inv;
  if(invoiceLabels.has(inv))return inv;
  const previous=inv.billingPayments.reduce((n,p)=>n+p.amount,0);
  let billed=previous;
  if(rows&&inv.created){
    // Earlier open invoices count too, but receipts against those same bills
    // must not be deducted twice. Ignore activity after this invoice was issued.
    const earlier=rows.filter(r=>r.created&&r.created<inv.created&&(!r.deleted||r.deleted>inv.created));
    const bills=earlier.filter(r=>r.type==='invoice'&&r.estimateId===inv.estimateId&&r.status!=='draft');
    const ids=new Set(bills.map(r=>r.id));
    const separate=earlier.filter(r=>r.type==='receipt'&&r.invoice?.estimateId===inv.estimateId&&!ids.has(r.invoiceId));
    billed=Math.max(previous,bills.reduce((n,b)=>n+total(b),0)+separate.reduce((n,r)=>n+r.amount,0));
  }
  const partial=inv.paid>0&&balance(inv)>0;
  const progress=partial||billed+total(inv)<inv.estimateTotal;
  const view=progress?{...inv,items:[{...inv.items[0],description:'Progress payment'}]}:inv;
  invoiceLabels.set(view,progress);
  return view;
}
const correctedInvoice=inv=>invoiceLabels.get(inv)===true;
function paymentPurpose(row){
  const inv=invoiceView(row.invoice);
  return row.purpose==='Final payment'&&correctedInvoice(inv)?'Progress payment':row.purpose;
}
function documentView(row,rows){
  // A numbered print copy follows the original demo ledger row. Use one source
  // of truth rather than writing across two separate IndexedDB transactions.
  if(row.type==='projectPaymentCopy'&&OpsStore.mode==='demo'&&(!row.owner||row.owner==='demo')){
    const payment=OpsStore.data.payments.find(p=>p.project_id===row.projectId&&'payment-pdf-'+p.id===row.id);
    if(payment?.corrections?.length){
      const corrected={...row,date:payment.date,method:payment.reference,amount:payment.amount_cents,
        updated:payment.updated,paymentCorrection:payment.revision};
      delete corrected.projectAtPayment;
      return corrected;
    }
  }
  if(row.type==='invoice')return invoiceView(row,rows);
  if(row.type!=='receipt'||!row.invoice)return row;
  const invoice=invoiceView(row.invoice,rows);
  if(invoice===row.invoice)return row;
  const view={...row,invoice};
  view.purpose=paymentPurpose(view);
  return view;
}
async function list(scope=owner()){
let rows=(await read()).filter(r=>r.owner===scope);
if(!OpsStore.isEnVitro&&rows.some(needsReceiptNumber)){
  await mutate(scope,numberReceipts);
  rows=(await read()).filter(r=>r.owner===scope);
}
if(!OpsStore.isEnVitro&&rows.some(r=>r.type==='invoice'&&draftRepair(r,rows.find(e=>e.id===r.estimateId)))){
await mutate(scope,(current,put)=>{for(const inv of current.filter(r=>r.type==='invoice')){const repaired=draftRepair(inv,current.find(e=>e.id===inv.estimateId));if(repaired)put(repaired);}});
rows=(await read()).filter(r=>r.owner===scope);
}return applyCredits(rows).map(row=>documentView(row,rows));
}
async function get(id,scope=owner()){const r=(await list(scope)).find(r=>r.id===id);if(!r)throw Error('Document not found in this workspace.');return r;}
function lines(items){const buckets=[];for(const item of items){if(!item.str?.trim())continue;const y=item.transform[5];let row=buckets.find(r=>Math.abs(r.y-y)<2);if(!row)buckets.push(row={y,items:[]});row.items.push(item);}return buckets.sort((a,b)=>b.y-a.y).map(r=>r.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str).join(' ').normalize('NFKC').replace(/\s+/g,' ').trim()).filter(Boolean);}
async function extract(file,{layout=false}={}){if(file.size>25*1024*1024)throw Error('Choose a PDF smaller than 25 MB.');const bytes=new Uint8Array(await file.arrayBuffer());if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw Error('Choose a valid PDF.');const pdfjs=await pdfReader();
const task=pdfjs.getDocument({data:bytes.slice(),isEvalSupported:false});let doc;try{doc=await task.promise;if(doc.numPages>80)throw Error('Choose a PDF with 80 pages or fewer.');const all=[],pages=[];let left=[],right=[];for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),content=await p.getTextContent();all.push(...lines(content.items));
if(layout){
  pages.push(content.items.filter(i=>i.str?.trim()).map(i=>({
    x:i.transform[4],y:p.view[3]-i.transform[5],width:i.width,text:i.str.normalize('NFKC').trim()
  })));
}
if(n===1){const mid=p.view[2]/2;left=lines(content.items.filter(i=>i.transform?.[4]<mid));right=lines(content.items.filter(i=>i.transform?.[4]>=mid));}}return {text:all.filter(l=>!/^Page \d+ of \d+$/i.test(l)).join('\n'),left,right,bytes,pages};}finally{await task.destroy();}}
function withoutGroupTotals(items,subtotal){
const excess=items.reduce((n,i)=>n+i.amount,0)-subtotal;if(excess<=0)return items;
const candidates=[];
for(let i=0;i<items.length-1;i++){const header=items[i];if(header.details.trim()||header.amount<=0)continue;let sum=0;for(let j=i+1;j<items.length;j++){sum+=items[j].amount;if(sum===header.amount){candidates.push(i);break;}if(sum>header.amount)break;}}
const ways=new Map([[0,{count:1,indices:[]}]]);
for(const index of candidates){for(const [sum,way] of [...ways]){const next=sum+items[index].amount;if(next>excess)continue;const prior=ways.get(next);ways.set(next,{count:Math.min(2,(prior?.count||0)+way.count),indices:prior?.indices||[...way.indices,index]});}if(ways.size>10000)return items;}
const match=ways.get(excess);return match?.count===1?items.filter((_,i)=>!match.indices.includes(i)):items;
}
function draftRepair(inv,estimate){
if(inv.status!=='draft'||!estimate?.parsed||!estimate.text)return null;
const original=estimate.parsed;
if(original.expected==null||total(original)===original.expected||JSON.stringify(inv.items)!==JSON.stringify(original.items)||inv.tax!==original.tax||inv.discount!==original.discount)return null;
const corrected=parse({text:estimate.text,left:[],right:[]});
if(total(corrected)!==original.expected)return null;
return {...inv,items:corrected.items,tax:corrected.tax,discount:corrected.discount,warnings:inv.warnings.filter(w=>w!=='Extracted items do not match the estimate total.'),revision:inv.revision+1};
}
function parse(source){const text=source.text,ls=text.split('\n'),warnings=[];const monetary=line=>line.match(/^(.*?)\s+\$([\d,]+\.\d{2})\s*$/);const ref=text.match(/Estimate\s*#\s*([\w-]+)/i)?.[1]||'';const grand=ls.map(l=>l.match(/^Total\s+\$([\d,]+\.\d{2})$/i)).filter(Boolean).at(-1);const expected=grand?cents(grand[1]):null;
const start=ls.findIndex(l=>/^Description\s+Total$/i.test(l)),end=ls.findIndex((l,i)=>i>start&&/^Subtotal\s+\$/i.test(l));let items=[];if(start>=0&&end>start){for(const l of ls.slice(start+1,end)){const m=monetary(l);if(m)items.push({description:m[1],amount:cents(m[2]),details:''});else if(items.length&&l!=='—')items.at(-1).details+=(items.at(-1).details?'\n':'')+l;}}
let project=items[0]?.description||'';
// Joist prints section totals above their billable children. Only remove headers
// when a unique combination reconciles exactly to the printed subtotal.
const subtotal=end>=0?monetary(ls[end]):null;
const printedItems=items;
if(subtotal)items=withoutGroupTotals(items,cents(subtotal[2]));
const subjects=printedItems.map(i=>({description:i.description,amount:items.includes(i)?i.amount:null}));
if(!subjects.length){
  const table=ls.findIndex(l=>/^description\s+(?:qty|quantity)\s+(?:cost|rate|unit price)\s+(?:total|amount)$/i.test(l));
  if(table>=0){
    const detail=/^(.*?)\s+(\d+(?:\.\d+)?)\s+\$([\d,]+\.\d{2})\s+\$([\d,]+\.\d{2})$/;
    let prefix='';
    for(const line of ls.slice(table+1)){
      if(/^(?:sub\s*total|total|payments received|amount due)\b/i.test(line))break;
      const match=line.match(detail);
      if(match){
        const description=(prefix+' '+match[1]).trim();
        subjects.push({description,quantity:match[2],cost:cents(match[3]),amount:cents(match[4])});
        prefix='';
      }else if(!/^description\s+(?:qty|quantity)\b/i.test(line))prefix=(prefix+' '+line).trim();
    }
  }
}
const taxLine=ls.find(l=>/^Tax(?:\s|\()/i.test(l)&&monetary(l));const discountLine=ls.find(l=>/^Discount(?:\s|\()/i.test(l)&&monetary(l));const tax=taxLine?cents(monetary(taxLine)[2]):0,discount=discountLine?cents(monetary(discountLine)[2]):0;
if(!items.length&&expected!==null){items=[{description:project||`Estimate ${ref}`.trim(),details:'See attached original estimate.',amount:expected}];warnings.push('Line items need review.');}
if(!items.length)items=[{description:'',details:'',amount:0}];
if(expected===null)warnings.push('Total not detected. Enter and review the amount.');else if(total({items,tax,discount})!==expected)warnings.push('Extracted items do not match the estimate total.');
const left=source.left.some(l=>/^Prepared For$/i.test(l))?source.left:source.right,prepared=left.findIndex(l=>/^Prepared For$/i.test(l)),client=prepared>=0?left[prepared+1]||'':'';const clientDetails=prepared>=0?left.slice(prepared+2).filter(l=>!/^Page \d/.test(l)).slice(0,3).join('\n'):'';
const right=left===source.left?source.right:source.left,stop=right.findIndex(l=>/^(?:Estimate\s*#|Description)/i.test(l)),business=stop>0?right.slice(0,stop).filter(l=>!/^Page \d|^ESTIMATE$/i.test(l)):[];
const seller=business[0]||'',sellerDetails=business.slice(1).join('\n');if(!client)warnings.push('Client not detected.');if(!seller)warnings.push('Business not detected.');
const notesStart=ls.findIndex((l,i)=>i>end&&/^Payment Schedule$/i.test(l));const notesEnd=ls.findIndex((l,i)=>i>end&&/^PROJECT AGREEMENT:/i.test(l));const notes=notesStart>=0?ls.slice(notesStart,notesEnd>notesStart?notesEnd:undefined).join('\n'):ls.slice(end+1,notesEnd>0?notesEnd:undefined).filter(l=>!/^Total\s+\$/.test(l)).join('\n');
return {subjects,reference:ref,project,projectId:'',clientId:'',clientEmail:'',client,clientDetails,seller,sellerDetails,items,tax,discount,expected,notes,warnings};}
async function importPdf(file,scope=owner(),estimateOnly=false){const source=await extract(file);if(owner()!==scope)throw Error('Account changed. Import again.');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',source.bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');const parsed=parse(source);return mutate(scope,(rows,put)=>{const old=rows.find(r=>r.type==='estimate'&&r.hash===hash);if(old&&!old.deleted&&estimateOnly)return old;if(old){const existing=rows.find(r=>r.type==='invoice'&&r.estimateId===old.id&&!r.deleted);if(existing)return existing;}const id=crypto.randomUUID(),created=new Date().toISOString();put({id,type:'estimate',hash,file:new Blob([source.bytes],{type:'application/pdf'}),fileName:file.name,text:source.text,parsed,created});if(estimateOnly)return {id};const inv={...parsed,id:crypto.randomUUID(),type:'invoice',estimateId:id,number:invoiceNumber(rows,parsed.reference),date:date(),due:date(),status:'draft',paid:0,revision:1,created};put(inv);return inv;});}
function validate(inv){for(const field of ['seller','client'])if(!inv[field]?.trim())throw Error(field==='seller'?'Enter your business name.':'Enter the client name.');if(!Number.isSafeInteger(inv.tax)||inv.tax<0||!Number.isSafeInteger(inv.discount)||inv.discount<0)throw Error('Tax and discount must be valid amounts.');if(!inv.items.length||inv.items.length>200)throw Error('Use 1–200 invoice items.');for(const i of inv.items)if(!i.description.trim()||!Number.isSafeInteger(i.amount)||i.amount<0)throw Error('Each item needs a description and valid amount.');if(!Number.isSafeInteger(total(inv))||total(inv)<=0||total(inv)>1e11)throw Error('Invoice total must be positive.');if(!validDate(inv.date))throw Error('Enter an invoice date.');if(inv.due&&(!validDate(inv.due)||inv.due<inv.date))throw Error('Due date cannot precede invoice date.');}
async function saveDraft(id,patch,revision,issue,scope=owner()){return mutate(scope,(rows,put)=>{const old=rows.find(r=>r.type==='invoice'&&r.id===id&&!r.deleted);if(!old||old.status!=='draft')throw Error('Only draft invoices can be edited.');if(old.revision!==revision)throw Error('This draft changed in another window. Reopen it.');const next={...old};for(const k of ['client','clientDetails','seller','sellerDetails','project','projectId','clientEmail','items','tax','discount','notes','date','due'])if(k in patch)next[k]=clone(patch[k]);if(next.projectId){const project=OpsStore.data.projects.find(p=>p.id===next.projectId);if(!project)throw Error('Linked project is unavailable. Choose another project or No project.');next.clientId=project.client_id||'';}else if(old.projectId)next.clientId='';validate(next);next.revision++;if(issue){next.status='issued';next.issued=new Date().toISOString();}put(next);const estimate=rows.find(r=>r.id===next.estimateId);if(estimate)put({...estimate,projectId:next.projectId,clientId:next.clientId});return next;});}
// A deposit can settle its entire invoice while the project still has work to bill.
// Freeze new balances at collection. For older receipts, reconstruct payments through
// that record (including ledger payments and Financials' manual adjustments).
function projectAtPayment(record,rows,newPayment=false,correcting=false){
  const inv=record.invoice||{},id=record.projectId||inv.projectId;
  if(!id||record.standalone||inv.standalone||record.direct)return null;
  const data=OpsStore.data,linked=data.projects.some(p=>p.id===id);
  const figures=linked?window.OpsWidgets?.projectTotals(id):null;
  const cached=window.HubJobTotals?.(id);
  const active=rows.filter(r=>!r.deleted);
  const estimate=active.find(r=>r.type==='estimate'&&r.id===inv.estimateId&&r.projectId===id);
  let price=figures?.total??estimate?.quoted??inv.estimateTotal;
  if(!Number.isSafeInteger(price))return null;
  if(figures?.total==null&&estimate?.quoted!=null)price+=figures?.delta||0;
  for(const order of data.change_orders.filter(o=>o.project_id===id)){
    const decision=data.change_events.find(e=>e.change_id===order.id&&e.decision==='approved');
    if(decision?.date>record.date&&figures?.total!=null)price-=order.amount_cents;
  }
  // A later payment may have been entered first. Use posting order only
  // to break same-day ties or to protect an older, already issued copy.
  const time=r=>String(r.created||r.created_at||r.date||'');
  const through=r=>{
    const day=validDate(r.date)?r.date:time(r).slice(0,10);
    if(day>record.date)return false;
    if(!newPayment&&!correcting&&record.created&&time(r)>time(record))return false;
    return day<record.date||time(r)<=time(record);
  };
  const receipts=active.filter(r=>r.type==='receipt'&&(r.projectId||r.invoice?.projectId)===id);
  const priorReceipts=receipts.filter(through);
  const collected=priorReceipts.reduce((sum,r)=>sum+r.amount,0);
  const laterLedger=data.payments.filter(p=>p.project_id===id&&!through(p)).reduce((n,p)=>n+p.amount_cents,0);
  // A positive manual adjustment has no transaction date. Do not backdate it
  // onto a historical deposit. Explicitly matching a receipt moves that money
  // into the dated payment history without increasing the amount received.
  const dated=figures?.auto.received||0;
  const manual=Math.max(0,(figures?.received||0)-dated);
  const pending=newPayment?Math.max(0,manual-(record.matchedManual||0)):0;
  const base=dated-(cached?.received||0)-laterLedger+pending;
  let received=base+collected;
  if(record.type==='receipt'&&!priorReceipts.some(r=>r.id===record.id))received+=record.amount;
  // Old exports may only include the invoice's own paid-to-date snapshot.
  if(!cached&&figures?.base==null&&!base&&inv.paid!=null){
    const earlier=(inv.billingPayments||[]).filter(through).reduce((sum,p)=>sum+p.amount,0);
    const excluded=receipts.filter(r=>r.invoiceId===record.invoiceId&&r.date>record.date&&time(r)<=time(record))
      .reduce((sum,r)=>sum+r.amount,0);
    received=Math.max(received,(record.invoicePaidAtPayment??(inv.paid-excluded))+earlier);
  }
  if(!Number.isSafeInteger(received)||received<record.amount||price<0)return null;
  return {total:price,received};
}
// Invoice payments and payments collected between invoices share one accounting rule.
function snapshotPayment(receipt,rows,accounting){
  if(accounting==='match'){
    const inv=receipt.invoice,id=inv.projectId,figures=id&&window.OpsWidgets?.projectTotals(id);
    const cached=window.HubJobTotals?.(id);
    if(!figures||inv.standalone)throw Error('Reopen this project to check Financials.');
    const matched=rows.filter(r=>!r.deleted&&r.type==='receipt'&&(r.projectId||r.invoice?.projectId)===id)
      .reduce((sum,r)=>sum+(r.matchedManual||0),0);
    const available=figures.received-figures.auto.received-matched+(cached?.matchedManual||0);
    if(receipt.amount>available)throw Error('This exceeds the amount already in Financials. Review payments first.');
    receipt.matchedManual=receipt.amount;
  }
  const snapshot=projectAtPayment(receipt,rows,true);
  if(snapshot)receipt.projectAtPayment=snapshot;
}
// Correct one payment in place. Commit any linked invoice changes together
// with its receipt so a correction can never post a second collection.
async function correctReceipt(scope,projectId,original,fields){
  const amount=cents(fields.amount);
  if(!amount||!validDate(fields.date)||fields.date>date())throw Error('Enter a positive amount and a valid date no later than today.');
  const purpose=fields.purpose.trim(),method=fields.method.trim(),reference=fields.reference.trim();
  if(!purpose||!method)throw Error('Enter a payment description and method.');
  return mutate(scope,(rows,put)=>{
    const job=OpsStore.data.projects.find(p=>p.id===projectId);
    if(!job||!(OpsStore.mode==='demo'||OpsStore.mode==='cloud'&&OpsStore.user?.id&&job.owner_id===OpsStore.user.id))
      throw Error('Only the project owner can edit payments.');
    const saved=rows.find(r=>r.type==='receipt'&&r.id===original.id&&!r.deleted);
    if(!saved||(saved.projectId||saved.invoice?.projectId)!==projectId||saved.standalone||saved.invoice?.standalone||
       ['revision','number','created','date','amount','method','reference','invoiceId','matchedManual'].some(k=>saved[k]!==original[k])||
       !Number.isSafeInteger(saved.amount)||saved.amount<=0)throw Error('The payment changed. Reopen Payments.');
    const delta=amount-saved.amount,redated=fields.date!==saved.date;
    const updated=new Date().toISOString();
    const before={date:saved.date,amount:saved.amount,purpose:saved.purpose,method:saved.method,
      reference:saved.reference,matchedManual:saved.matchedManual};
    const next={...saved,amount,date:fields.date,method,reference,purpose,updated,
      revision:(saved.revision||0)+1,paymentCorrection:(saved.paymentCorrection||0)+1,
      corrections:[...(saved.corrections||[]),{at:updated,by:scope,before}]};
    // Date-only edits must preserve optional or historical labels exactly.
    if(fields.method===(original.method||'Other'))next.method=saved.method;
    if(fields.reference===(original.reference||''))next.reference=saved.reference;
    if(fields.purpose===(paymentPurpose(original)||original.invoice?.items?.[0]?.description||'Project payment'))next.purpose=saved.purpose;
    const current=applyCredits(rows);
    const inv=saved.invoiceId&&current.find(r=>r.type==='invoice'&&r.id===saved.invoiceId);
    const generated=inv&&inv.paymentReceiptId===saved.id;
    if(delta){
      const figures=window.OpsWidgets.projectTotals(projectId);
      const cached=window.HubJobTotals?.(projectId);
      const recorded=current.filter(r=>r.type==='receipt'&&(r.projectId||r.invoice?.projectId)===projectId)
        .reduce((sum,r)=>sum+r.amount,0);
      if(!cached||recorded!==cached.received)throw Error('Payments changed. Reopen Payments.');
      if(saved.matchedManual){
        if(figures.useManual&&delta>Math.max(0,figures.received-figures.auto.received))
          throw Error('This payment was already counted. Update the manual amount received in Financials first.');
        next.matchedManual=amount;
      }
      if(delta>0&&figures.remaining!=null&&delta>figures.remaining&&!(saved.matchedManual&&figures.useManual))
        throw Error('This would exceed the project total.');
      const estimateId=saved.invoice?.estimateId;
      if(delta>0&&estimateId&&(!inv||generated)){
        const option=window.HubDocuments.paymentEstimates(current,projectId).find(r=>r.id===estimateId);
        if(!option||delta>option.available)throw Error('Check the remaining estimate balance.');
      }
    }
    if(inv){
      if(inv.projectId!==projectId||inv.status==='draft'||!Number.isSafeInteger(inv.paid)||inv.paid<saved.amount)
        throw Error('Check the linked invoice before editing this payment.');
      const paid=inv.paid+delta;
      const bill={...inv,paid,revision:(inv.revision||0)+1,updated};
      delete bill.creditApplied;
      if(generated){
        if(delta){
          if(inv.paid!==saved.amount||total(inv)!==saved.amount||inv.items.length!==1||inv.tax||inv.discount)
            throw Error('Check the generated invoice before changing the amount.');
          bill.items=[{...inv.items[0],amount}];
        }
        if(redated||delta||next.method!==saved.method){
          bill.paidOn=next.date;bill.paidMethod=next.method;
          bill.documentNotes='Paid in full on '+next.date+' · Receipt # '+saved.number;
          bill.paymentCorrection=next.paymentCorrection;
          delete bill.pdfDesign;
          put(bill);
        }
      }else if(delta){
        if(delta>balance(inv))throw Error('This would exceed the linked invoice balance.');
        bill.status=paid===total(inv)?'paid':'partial';
        put(bill);
      }
      if(delta||redated){
        const later=current.filter(r=>r.type==='receipt'&&r.id!==saved.id&&r.invoiceId===inv.id&&paymentOrder(r,next)>0);
        next.invoicePaidAtPayment=paid-later.reduce((sum,r)=>sum+r.amount,0);
        if(saved.invoice?.id===inv.id)next.invoice={...saved.invoice,paid:next.invoicePaidAtPayment,
          status:next.invoicePaidAtPayment===total(inv)?'paid':'partial'};
      }
    }
    if(delta||redated){
      const corrected=current.map(r=>r===saved?next:r);
      const snapshot=projectAtPayment(next,corrected,false,true);
      if(snapshot)next.projectAtPayment=snapshot;
      else delete next.projectAtPayment;
    }
    put(next);
  });
}
async function pay(id,payment,scope=owner(),checkGuard){
  if(typeof payment.token!=='string'||!payment.token)throw Error('Payment request needs an identifier.');
  return mutate(scope,(rows,put)=>{
    const current=applyCredits(rows),inv=current.find(r=>r.type==='invoice'&&r.id===id);
    if(!inv||inv.status==='draft')throw Error('Generate the invoice before recording a payment.');
    const existing=rows.find(r=>r.type==='receipt'&&r.token===payment.token&&r.invoiceId===id);
    if(existing){numberReceipts(rows,put);return existing;}
    if(payment.expectedRevision!=null&&inv.revision!==payment.expectedRevision)throw Error('Invoice changed. Reopen it and check the balance.');
    const amount=cents(payment.amount);
    if(amount<=0||amount>balance(inv))throw Error('Payment must be greater than zero and no more than the balance.');
    if(!validDate(payment.date)||payment.date>date())throw Error('Enter a valid payment date, no later than today.');
    const next={...inv,paid:inv.paid+amount,revision:inv.revision+1};
    next.status=next.paid===total(next)?'paid':'partial';
    const receipt={id:crypto.randomUUID(),type:'receipt',invoiceId:id,amount,date:payment.date,
      method:String(payment.method||'Other'),reference:String(payment.reference||''),purpose:String(payment.purpose||''),
      token:payment.token,invoice:clone(next),created:new Date().toISOString()};
    if(checkGuard)Object.assign(receipt,checkGuard(current,amount));
    const later=rows.filter(r=>!r.deleted&&r.type==='receipt'&&r.invoiceId===id&&r.date>payment.date);
    if(later.length)receipt.invoicePaidAtPayment=next.paid-later.reduce((sum,r)=>sum+r.amount,0);
    snapshotPayment(receipt,rows,payment.accounting);
    delete next.creditApplied;
    put(next);
    numberReceipts([...rows,receipt],put);
    return receipt;
  });
}

// Original supplied artwork, embedded for offline use. Convert at native resolution only
// when a receipt is opened, since pdf-lib accepts PNG/JPEG but not WebP.
const brandLogo='data:image/webp;base64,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';
let receiptLogoBytes;
function receiptLogo(){
  return receiptLogoBytes??=(async()=>{
    const image=new Image();
    image.src=brandLogo;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    canvas.getContext('2d').drawImage(image,0,0);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    return png.arrayBuffer();
  })().catch(error=>{receiptLogoBytes=null;throw error;});
}

function receiptCharges(inv,invoiceTotal){
  // An invoice may cover just a deposit. Never itemize the full estimate as a deposit.
  let items=inv.items||[],tax=inv.tax||0,discount=inv.discount||0;
  const scope=inv.estimateSubjects;
  if(scope?.length&&scope.every(i=>Number.isSafeInteger(i.amount))&&
      total({items:scope,tax:inv.estimateTax||0,discount:inv.estimateDiscount||0})===invoiceTotal){
    items=scope;tax=inv.estimateTax||0;discount=inv.estimateDiscount||0;
  }
  const charges=items.map(i=>({description:i.description,amount:i.amount}));
  if(discount)charges.push({description:'Discount',amount:-discount});
  if(tax)charges.push({description:'Tax',amount:tax});
  return charges;
}

// Both sizes use the same payment snapshot and layout. Measurements are in CSS px.
async function receiptPdf(record,format='letter'){
  record=documentView(record);
  const {PDFDocument,StandardFonts,rgb,setCharacterSpacing,pushGraphicsState,popGraphicsState}=PDFLib;
  const doc=await PDFDocument.create(),inv=record.invoice||{},phone=format!=='letter';
  const [normal,bold,logo]=await Promise.all([doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),receiptLogo().then(bytes=>doc.embedPng(bytes))]);
  const company='Pensacola Home Remodeling LLC',email='admin@pcolahome.com';
  const number='# '+record.number;
  doc.setTitle('Payment receipt '+number);
  doc.setAuthor(company);
  const invoiceTotal=record.type==='receipt'&&inv.items?.length?total(inv):null;
  const projectId=record.projectId||inv.projectId;
  let project=record.projectAtPayment;
  if(!project&&projectId&&!record.standalone&&!inv.standalone){
    const scope=owner();
    const rows=(await read()).filter(r=>r.owner===scope);
    if(scope!==owner())throw Error('Workspace changed. Reopen the receipt.');
    project=projectAtPayment(record,rows);
  }
  const paid=project?.received??record.invoicePaidAtPayment??(Number.isSafeInteger(inv.paid)?inv.paid:null);
  const prior=paid===null?0:paid-record.amount;
  const balance=project?project.total-project.received:
    invoiceTotal!=null&&paid!=null?invoiceTotal-paid-(inv.creditApplied||0):null;
  // Never claim that an entire job was paid based solely on an invoice.
  const invoiceOnly=!!projectId&&!project;
  const settled=balance===0&&!invoiceOnly;
  const showProject=project&&(project.total!==invoiceTotal||paid!==inv.paid||inv.creditApplied);
  const charges=invoiceTotal==null?[]:receiptCharges(inv,invoiceTotal);
  const customer=String(inv.client||'').trim();
  const dateLabel=validDate(record.date)?new Date(record.date+'T12:00:00').toLocaleDateString('en-US',
    {month:'short',day:'numeric',year:'numeric'}):record.date;
  const refs=[['Payment date',dateLabel]];
  if(inv.number)refs.push(['Invoice','#'+String(inv.number).replace(/^#\s*/,'')]);
  if(inv.changeNumber)refs.push(['Change',inv.changeNumber]);
  if(inv.reference)refs.push(['Estimate','#'+String(inv.reference).replace(/^#\s*/,'')]);

  const pt=.75,w=phone?408:520,inset=phone?20.5:33,right=w-inset,inside=right-inset;
  const mast=phone?109:118,small=phone?9:10,body=phone?12:13.25;
  const ink=rgb(.08,.08,.08),muted=rgb(.33,.34,.36),rule=rgb(.8,.81,.82);
  const black=rgb(0,0,0),white=rgb(1,1,1),edge=rgb(.73,.74,.75);
  const safeChars=new Set(normal.getCharacterSet());
  const clean=value=>Array.from(String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim(),
    c=>safeChars.has(c.codePointAt(0))?c:'?').join('');
  const measure=(s,size,font=normal)=>font.widthOfTextAtSize(s,size);
  function wrap(value,space,size,font=normal){
    const result=[];
    for(const para of String(value||'').split(/\r?\n/)){
      let line='';
      for(let word of clean(para).split(' ')){
        if(!word)continue;
        if(line&&measure(line+' '+word,size,font)>space){result.push(line);line='';}
        while(measure(word,size,font)>space){
          let end=1;
          while(end<word.length&&measure(word.slice(0,end+1),size,font)<=space)end++;
          result.push(word.slice(0,end));word=word.slice(end);
        }
        line=line?line+' '+word:word;
      }
      if(line)result.push(line);
    }
    return result;
  }
  // Delay painting until the continuous phone page's exact height is known.
  let ops=[],y=0;
  function text(value,x,base,size=body,font=normal,align='left',color=ink,tracking=0){
    const str=clean(value);
    if(!str)return;
    const span=measure(str,size,font)+(str.length-1)*tracking;
    const start=x-(align==='right'?span:align==='center'?span/2:0);
    ops.push((page,X,Y)=>{
      if(tracking)page.pushOperators(pushGraphicsState(),setCharacterSpacing(pt*tracking));
      page.drawText(str,{x:X(start),y:Y(base),size:pt*size,font,color});
      if(tracking)page.pushOperators(popGraphicsState());
    });
  }
  const label=(value,x,base,align)=>text(value,x,base,small,bold,align,muted,phone?1:1.35);
  const line=(top,color=rule,dash=false,left=inset,end=right)=>ops.push((page,X,Y)=>
    page.drawLine({start:{x:X(left),y:Y(top)},end:{x:X(end),y:Y(top)},thickness:pt,color,
      ...(dash?{dashArray:[3*pt,2*pt]}:{})}));
  function start(){
    ops=[];y=mast;
    const lw=phone?147:164,lh=lw*logo.height/logo.width;
    ops.push((page,X,Y)=>{
      page.drawRectangle({x:X(0),y:Y(mast),width:w*pt,height:mast*pt,color:black});
      page.drawImage(logo,{x:X(inset-(phone?10:11)),y:Y((mast+lh)/2),width:lw*pt,height:lh*pt});
    });
    text('Payment receipt',right,mast/2+6.5,phone?17.75:20,bold,'right',white,-.42);
  }
  const first=customer.split(/\s+/)[0];
  const thanks='Thank you for your payment'+(first?', '+first:'')+'.';
  const greeting=wrap(thanks,inside,phone?12.5:13.5);
  const numLines=wrap(number,inside*.86,small);
  const footExtra=16*(greeting.length-1)+14*(numLines.length-1);
  // Keep downloads continuous up to the PDF page-size limit. Bound the height of
  // individual scrolling preview tiles to keep text crisp within the canvas budget.
  const limit=phone?(format==='preview'?1540:18000):966-143-footExtra;
  function finish(last){
    const height=phone?Math.ceil(y+143+footExtra):966;
    const paperWidth=phone?w*pt:612,paperHeight=phone?height*pt:792;
    const X=x=>(paperWidth-w*pt)/2+x*pt,Y=top=>paperHeight-((phone?0:43)+top)*pt;
    const page=doc.addPage([paperWidth,paperHeight]);
    page.drawRectangle({x:X(.5),y:Y(height-.5),width:(w-1)*pt,height:(height-1)*pt,borderWidth:pt,borderColor:edge});
    const divider=height-(phone?70:56);
    if(last)greeting.forEach((s,i)=>text(s,w/2,divider-(phone?42:49)-footExtra+i*16,phone?12.5:13.5,normal,'center'));
    else text('Continued on next page',w/2,divider-48,body,normal,'center',muted);
    numLines.forEach((s,i)=>text(s,w/2,divider-(phone?21:26)-14*(numLines.length-i-1),small,normal,'center',muted,phone ? .65 : .85));
    line(divider);
    text(company,phone?w/2:inset,divider+26,phone?11:11.5,normal,phone?'center':'left',muted);
    text(email,phone?w/2:right,divider+(phone?46:26),phone?11:11.5,normal,phone?'center':'right',muted);
    for(const op of ops)op(page,X,Y);
  }

  const fields=[
    ['PAYMENT FOR',record.purpose||(invoiceTotal==null?'Project payment':'Invoice payment')],
    ['METHOD',record.method||'Other']
  ];
  if(record.reference)fields.push([/^check$/i.test(record.method)?'CHECK NO.':'REFERENCE',record.reference]);
  const colW=(inside-(fields.length-1)*(phone?8:15))/fields.length;
  const tender=fields.map(([title,value],i)=>({
    title,lines:wrap(value,colW,body),x:i===0?inset:i===fields.length-1?right:w/2,
    align:i===0?'left':i===fields.length-1?'right':'center'
  }));
  const tenderLines=Math.max(...tender.map(f=>f.lines.length));
  const nameSize=phone?14:15.5,addressSize=phone?12:12.75,meta=phone?11.5:12.75;
  const refWidth=inside*(phone ? .47 : .42);
  const fromWidth=inside-refWidth-(phone?10:23);
  const names=wrap(customer||'Client',fromWidth,nameSize,bold);
  const address=wrap(inv.clientDetails,fromWidth,addressSize);
  const fromHeight=19+names.length*21+3+address.length*(phone?19:20);
  const details=refs.map(([key,value])=>[key,wrap(value,refWidth-(phone?80:89),meta)]);
  const detailHeight=details.reduce((h,[,lines])=>h+Math.max(1,lines.length)*17+(phone?9:13),0)-(phone?9:13);
  const clientHeight=Math.max(fromHeight,detailHeight);
  const titles=wrap(inv.project,inside,phone?14:15,bold);
  const entries=charges.map(i=>({amount:money(i.amount),lines:wrap(i.description||'Project work',inside*(phone ? .67 : .70)-(phone?10:16),body)}));
  const density=entries.reduce((n,e)=>n+1+(e.lines.length-1)*.55,0)+(prior>0?1:0)+
    (tenderLines-1)*.5+(titles.length-1)*.5+Math.max(0,clientHeight-84)/36;
  const compact=!phone&&density>4,tight=!phone&&density>6;
  const step=phone?20:tight?17:20;
  const pad=phone?11:tight?5:compact?8:density>3?10:14;
  const sumH=phone?35:compact?30:37;
  const sumRows=Number(invoiceTotal!=null||!!showProject)+Number(prior>0)+Number(!project&&!!inv.creditApplied);
  const beforeTender=phone?19:tight?12:compact?18:24;
  const tenderH=(phone?79:tight?66:87)+(tenderLines-1)*18;
  const bandH=phone?54:tight?54:64,afterBand=balance==null?0:(phone?34:37)+(settled||balance>0?22:0);
  const summaryH=sumH*sumRows+beforeTender+tenderH+bandH+afterBand;
  const tableHeading=()=>{
    label('DESCRIPTION',inset,y+20);label('AMOUNT',right,y+20,'right');
    y+=phone?34:36;line(y,ink);
  };
  function continued(table){
    finish(false);start();
    text(inv.number?'Invoice #'+inv.number:'Project payment',inset,y+31,body,bold);
    text('Continued',right,y+31,body,normal,'right',muted);y+=48;
    if(table)tableHeading();
  }
  start();
  y+=phone?23:tight?20:compact?26:32;
  let a=y+(clientHeight-fromHeight)/2,b=y+(clientHeight-detailHeight)/2;
  label('RECEIVED FROM',inset,a+10);a+=19;
  for(const s of names){text(s,inset,a+16,nameSize,bold);a+=21;}
  a+=3;
  for(const s of address){text(s,inset,a+14,addressSize,normal,'left',muted);a+=phone?19:20;}
  for(const [key,values] of details){
    text(key,right-refWidth,b+13,meta,normal,'left',muted);
    for(const s of values){text(s,right,b+13,meta,normal,'right');b+=17;}
    b+=phone?9:13;
  }
  y+=clientHeight+(phone?21:tight?18:compact?22:28);line(y);
  if(titles.length){
    y+=phone?18:tight?15:compact?20:26;
    label('PROJECT',inset,y+10);y+=19;
    for(const s of titles){
      if(y+22>limit)continued(false);
      text(s,inset,y+16,phone?14:15,bold);y+=phone?20:21;
    }
    y+=phone?11:tight?6:compact?12:19;
  }else y+=16;
  if(entries.length){
    if(y+36+2*pad+step>limit)continued(false);
    tableHeading();
  }
  for(const [i,entry] of entries.entries()){
    const last=i===entries.length-1,rowH=2*pad+step*entry.lines.length+1;
    if(y+rowH+(last?summaryH:0)>limit&&y>mast+90)continued(true);
    y+=pad;
    for(const [j,s] of entry.lines.entries()){
      if(y+step+pad>limit){continued(true);y+=pad;}
      text(s,inset,y+14,body);
      if(!j)text(entry.amount,right,y+14,phone?13:13.5,normal,'right');
      y+=step;
    }
    y+=pad+1;line(y,last?rgb(.64,.65,.66):rgb(.88,.88,.89));
  }
  if(y+summaryH>limit)continued(false);
  function sum(label,value){
    text(label,inset,y+sumH-7,phone?12:14,bold);
    text(money(value),right,y+sumH-7,phone?13:14,bold,'right');
    y+=sumH;
  }
  if(showProject)sum('Project total',project.total);
  else if(invoiceTotal!=null)sum('Invoice total',invoiceTotal);
  if(!project&&inv.creditApplied)sum('Approved credit',-inv.creditApplied);
  if(prior>0)sum(project?'Other payments':'Previous payments',-prior);
  y+=beforeTender;
  const tenderTop=phone?27:tight?23:32;
  let offset=0;
  while(offset<tenderLines){
    const count=Math.max(1,Math.min(tenderLines-offset,Math.floor((limit-y-tenderTop-20)/18)));
    line(y,rgb(.68,.69,.70),true);
    for(const f of tender){
      label(f.title,f.x,y+tenderTop,f.align);
      f.lines.slice(offset,offset+count).forEach((s,i)=>text(s,f.x,y+tenderTop+24+i*18,body,normal,f.align));
    }
    offset+=count;
    y+=tenderH-(tenderLines-count)*18;
    if(offset<tenderLines||y+bandH+afterBand>limit)continued(false);
  }
  const bandTop=y;
  ops.push((page,X,Y)=>page.drawRectangle({x:X(1),y:Y(bandTop+bandH),width:(w-2)*pt,height:bandH*pt,color:rgb(.945,.949,.949)}));
  const bandLine=rgb(.84,.85,.85);
  line(y,bandLine,false,1,w-1);
  text('Amount received',inset,y+bandH/2+5,phone?13.5:15.25,bold);
  text(money(record.amount),right,y+bandH/2+7,phone?17:21,bold,'right');
  y+=bandH;line(y,bandLine,false,1,w-1);
  if(balance!=null){
    text(balance<0?'Credit balance':invoiceOnly?'Invoice balance':'Remaining balance',inset,y+29,phone?12:14);
    text(money(Math.abs(balance)),right,y+29,phone?13:14,bold,'right');
    if(settled)text('Paid in full',right,y+49,phone?11:12,bold,'right',rgb(.1,.38,.25));
    else if(balance>0)text("The balance is due at the next milestone. We'll issue a new invoice then.",inset,y+49,phone?11:12,normal,'left',muted);
    y+=afterBand;
  }
  finish(true);
  return new Blob([await doc.save()],{type:'application/pdf'});
}
const invoiceDesign=4;
// Rebuild display copies from saved invoice data only. Earlier versions
// cached both the footer and the order in which payments were retrieved.
function needsInvoiceRefresh(row){
  return row.type==='invoice'&&!!row.file&&!!row.items?.length&&
    (!row.pdfDesign||row.pdfDesign<invoiceDesign);
}
function paymentOrder(a,b){
  const day=r=>validDate(r.date)?r.date:'9999-12-31';
  return day(a).localeCompare(day(b))||String(a.created||'').localeCompare(String(b.created||''));
}
async function pdf(record,previewPage=0){
if(isReceipt(record))return receiptPdf(record,previewPage?'preview':'letter');
const {PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);let page,y;const ascii=s=>String(s??'').normalize('NFKC').replace(/[–—]/g,'-').replace(/×/g,'x').replace(/•/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[^\x20-\x7e\n]/g,'?');function fresh(){page=doc.addPage([612,792]);y=744;}fresh();function line(text,size=11,weight=false){text=ascii(text);const f=weight?bold:font;for(const raw of text.split('\n')){let current='';for(const word of raw.split(/\s+/)){if(f.widthOfTextAtSize((current?current+' ':'')+word,size)>500&&current){draw(current);current='';}for(const char of word){if(f.widthOfTextAtSize(current+char,size)>500){draw(current);current='';}current+=char;}current+=' ';}draw(current.trim());}function draw(value){if(y<55)fresh();page.drawText(value,{x:50,y,size,font:f,color:rgb(.1,.14,.2)});y-=size+5;}}
const inv=invoiceView(record);await invoicePage();
{if(inv.notes){line('');line('Payment terms',12,true);line(inv.notes);}if(inv.contract){fresh();line(inv.contractName||'Contract',16,true);line(inv.contract);}if(inv.documentNotes){line('');line('Notes',12,true);line(inv.documentNotes);}if(inv.showClientSignature)line('Client signature ____________________ Date __________');if(inv.showMySignature)line('Contractor signature ________________ Date __________');}
async function invoicePage(){
  const change=inv.type==='change',draft=inv.status==='draft',left=40,right=572;
  const ink=rgb(.085,.096,.115),mid=rgb(.31,.335,.37),rule=rgb(.79,.81,.83);
  const shade=rgb(.942,.95,.955),white=rgb(1,1,1),black=rgb(0,0,0);
  const art=await doc.embedPng(await receiptLogo());
  const label=change?'Change Order':inv.standalone?'Invoice':(draft?'Draft Project Invoice':'Project Invoice');
  const ref=(change?'':'Invoice # ')+inv.number;
  const fmt=d=>validDate(d)?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):String(d||'');
  const terms=change?inv.status:inv.due&&inv.due===inv.date?'Due upon receipt':inv.due?'Due '+fmt(inv.due):'';
  doc.setTitle(label+' '+inv.number);
  doc.setAuthor(inv.seller||'Pensacola Home Remodeling LLC');
  const width=(s,size,f=font)=>f.widthOfTextAtSize(ascii(s),size);
  function text(s,x,base,size=9.5,f=font,color=ink,end=false,max=530){
    const str=ascii(s).replace(/\s+/g,' ').trim();
    if(!str)return;
    size=Math.min(size,size*max/Math.max(width(str,size,f),1));
    page.drawText(str,{x:x-(end?width(str,size,f):0),y:base,size,font:f,color});
  }
  const fill=(x,top,w,h,color)=>page.drawRectangle({x,y:top-h,width:w,height:h,color});
  const ruleAt=(base,x=left,end=right)=>page.drawLine({start:{x,y:base},end:{x:end,y:base},color:rule,thickness:.65});
  function wrap(value,max,size=9.5,f=font){
    const result=[];
    for(const p of ascii(value).split('\n')){
      let line='';
      for(let word of p.trim().split(/\s+/)){
        if(!word)continue;
        if(line&&width(line+' '+word,size,f)>max){result.push(line);line='';}
        if(line)line+=' ';
        for(const ch of word){
          if(width(line+ch,size,f)>max){result.push(line);line='';}
          line+=ch;
        }
      }
      if(line)result.push(line);
    }
    return result;
  }
  function next(){
    fresh();
    text(label,left,753,12,bold);text(ref,right,753,10,bold,mid,true,275);
    ruleAt(742);y=726;
  }
  function room(h){if(y-h<52)next();}
  fill(0,792,612,100,black);
  page.drawImage(art,{x:30,y:696,width:144,height:144*art.height/art.width});
  text(label,right,752,20,bold,white,true,338);
  text(ref,right,731,11,bold,white,true,339);
  text([inv.date&&'Issued '+fmt(inv.date),terms].filter(Boolean).join('    /    '),right,714,9.5,font,white,true,345);
  y=665;
  const seller=inv.seller||'Pensacola Home Remodeling LLC';
  const from=inv.sellerDetails||(seller==='Pensacola Home Remodeling LLC'?'admin@pcolahome.com':'');
  const phone=String(inv.clientPhone||'').replace(/^(\d{3})(\d{3})(\d{4})$/,'($1) $2-$3');
  const contact=[inv.clientDetails,phone].filter(Boolean).join('\n');
  const party=(name,info)=>[...wrap(name,240,10.5,bold).map(value=>({value,heading:true})),
    ...wrap(info,240,9).map(value=>({value}))];
  const a=party(seller,from),b=party(inv.client,contact);
  text('FROM',left,y,8,bold,mid);text(change?'PREPARED FOR':'BILLED TO',326,y,8,bold,mid);
  ruleAt(y-6,left,283);ruleAt(y-6,326);y-=21;
  for(let i=0;i<Math.max(a.length,b.length);i++){
    room(15);
    for(const [r,x] of [[a[i],left],[b[i],326]])if(r)text(r.value,x,y,r.heading?10.5:9,r.heading?bold:font,r.heading?ink:mid);
    y-=13;
  }
  y-=13;
  const ids=[inv.reference&&'Estimate #'+inv.reference,inv.changeNumber,inv.po&&'PO '+inv.po].filter(Boolean).join('    /    ');
  const titles=wrap(inv.project||(inv.standalone?'Services':label),ids?380:524,15,bold);
  room(85);
  if(ids)text(ids,right,y,9,font,mid,true,140);
  for(const title of titles){room(20);text(title,left,y,15,bold);y-=18;}
  y-=1;
  const scope=!change&&inv.estimateSubjects?.length&&Number.isSafeInteger(inv.estimateTotal);
  const items=scope?inv.estimateSubjects:inv.items;
  const costs=items.some(i=>i.cost!=null||i.quantity!=null&&Number(i.quantity)!==1);
  const compact=items.length>=9;
  const rowHeight=compact?18:23,descWidth=costs?292:415;
  function head(){
    room(50);fill(left,y,right-left,23,shade);
    text(change?'CHANGE OF SCOPE':'COST OVERVIEW',left+8,y-15,8.5,bold);
    if(costs){text('QTY',386,y-15,8,bold,mid,true);text('UNIT COST',472,y-15,8,bold,mid,true);}
    text('AMOUNT',right-8,y-15,8,bold,mid,true);y-=23;
  }
  head();
  let lastSection='',underHeader=false,rowCount=0;
  const item=(name,description,amount,qty,cost,child=false)=>{
    const group=amount==null&&!!name;
    const indent=child&&!change&&!group?16:0;
    const chunks=[...wrap(name,descWidth-indent,9.5,group?bold:font).map(value=>({value})),
      ...wrap(description,descWidth-indent,8.5).map(value=>({value,detail:true}))];
    if(!chunks.length)chunks.push({value:''});
    if(y-Math.min(8+12*chunks.length+(group?rowHeight:0),75)<52){next();head();}
    let first=true;
    while(chunks.length){
      if(y-rowHeight<52){next();head();}
      const part=chunks.splice(0,Math.max(1,Math.floor((y-60)/12))),h=Math.max(rowHeight,part.length*12+6);
      if(group)fill(left,y,right-left,h,rgb(.973,.976,.979));
      const baseline=y-(part.length===1?h/2+3:12);
      part.forEach(({value,detail},j)=>text(value,left+8+indent,baseline-j*12,detail?8.5:9.5,group?bold:font,detail?mid:ink));
      if(first&&amount!=null){
        if(costs){
          text(qty??1,386,baseline,9,font,mid,true,39);
          const unit=cost??(Number(qty)>0?Math.round(amount/Number(qty)):amount);
          text(money(unit),472,baseline,9,font,mid,true,80);
        }
        text(money(amount),right-8,baseline,9.5,font,ink,true,84);
      }
      y-=h;ruleAt(y);first=false;rowCount++;
    }
  };
  for(const i of items){
    if(i.section&&i.section!==lastSection)item(i.section);
    // Imported item groups have an unpriced header. Native items carry a section name.
    if(i.amount==null&&i.description)underHeader=true;
    if(i.section||i.description==='Approved credit')underHeader=false;
    lastSection=i.section;
    item(i.description,scope?'':i.details,Number.isSafeInteger(i.amount)?i.amount:null,i.quantity,i.cost,!!i.section||underHeader);
  }
  const projectSummary=scope||!change&&!inv.standalone&&Number.isSafeInteger(inv.estimateTotal)&&inv.billingPayments?.length;
  const invoiceTotal=total(inv),credit=inv.creditApplied||0,sum=projectSummary?inv.estimateTotal:invoiceTotal;
  const tax=(scope?inv.estimateTax:inv.tax)||0,discount=(scope?inv.estimateDiscount:inv.discount)||0;
  const history=projectSummary?[...(inv.billingPayments||[])]:[];
  const paid=inv.paid||0,prior=history.reduce((n,r)=>n+r.amount,0);
  if(paid&&!change){
    // Receipt-backed paid copies carry the actual collection date. Never
    // substitute the invoice date for a payment date missing in an old file.
    const paidOn=inv.paidOn||inv.documentNotes?.match(/^Paid in full on (\d{4}-\d\d-\d\d)\b/)?.[1];
    history.push({date:paidOn,label:inv.paidMethod||'This invoice',amount:paid});
  }
  history.sort(paymentOrder);
  const separate=history.length>7;
  const rows=[];
  if(change){
    if(inv.daysDelta)rows.push(['Schedule change',(inv.daysDelta>0?'+':'')+inv.daysDelta+(Math.abs(inv.daysDelta)===1?' workday':' workdays')]);
  }else{
    if(tax||discount)rows.push(['Subtotal',money(sum-tax+discount)]);
    if(discount)rows.push(['Discount',money(-discount)]);
    if(tax)rows.push(['Tax',money(tax)]);
    if(projectSummary||tax||discount||paid||prior||credit)rows.push([projectSummary?'Total project cost':'Invoice total',money(sum),true]);
    if(credit)rows.push(['Approved credit',money(-credit)]);
    if(separate)rows.push(['Payments received',money(-prior-paid)]);
    else if(history.length){
      rows.push(['Payments received','',true]);
      for(const entry of history){
        const day=validDate(entry.date)?fmt(entry.date):'Date unavailable';
        rows.push([day+'  /  '+(entry.label||'Payment'),money(-entry.amount),false,true]);
      }
    }
    if(projectSummary&&(sum!==invoiceTotal||prior)){
      rows.push(['Remaining project balance',money(sum-prior-paid-credit),true]);
      rows.push([inv.items[0]?.description||'This invoice',money(invoiceTotal)]);
    }
  }
  const summaryHeight=rows.length*18+68;
  while(!change&&doc.getPageCount()===1&&rowCount<5&&y-rowHeight-summaryHeight>64)item('');
  room(summaryHeight);
  y-=12;
  for(const [key,val,heavy,indent] of rows){
    text(key,indent?282:270,y-12,9.5,heavy?bold:font,heavy?ink:mid,false,indent?174:186);
    text(val,right-8,y-12,9.5,heavy?bold:font,ink,true,95);y-=18;
  }
  y-=5;
  fill(260,y,right-260,33,ink);
  const due=invoiceTotal-paid-credit;
  const caption=change?(sum<0?'Credit to client':'Change amount'):due===0?'Paid in full':due<0?'Credit balance':inv.schedule?.length||inv.deposit&&cents(inv.deposit)?'Invoice balance':inv.due&&inv.due!==inv.date?'Amount due':'Amount due now';
  text(caption,270,y-21,11,bold,white);
  text(money(Math.abs(change?sum:due)),right-9,y-21,13,bold,white,true,138);
  y-=51;
  function milestones(title,columns,data){
    if(!data.length)return;
    const header=()=>{
      room(67);text(title,left,y,11.5,bold);y-=9;
      fill(left,y,right-left,21,shade);
      text(columns[0],left+8,y-14,8,bold);text(columns[1],294,y-14,8,bold,ink,true);
      text(columns[2],320,y-14,8,bold);y-=21;
    };
    header();
    for(const [label,amt,info] of data){
      const l=wrap(label,151,9),r=wrap(info,242,9);
      let j=0;
      while(j<Math.max(l.length,r.length,1)){
        if(y<74){next();header();}
        const n=Math.min(Math.max(1,Math.floor((y-60)/12)),Math.max(l.length,r.length,1)-j);
        if(!j)text(amt,294,y-14,9,bold,ink,true,77);
        for(let k=0;k<n;k++){
          text(l[j+k]||'',left+8,y-14-12*k,9);text(r[j+k]||'',320,y-14-12*k,9,font,mid);
        }
        y-=12*n+9;ruleAt(y);j+=n;
      }
    }
    y-=20;
  }
  if(separate)milestones('Payments received',['DATE','AMOUNT','METHOD'],history.map(h=>
    [validDate(h.date)?fmt(h.date):'Date unavailable',money(-h.amount),h.label||'Payment']));
  if(inv.schedule?.length)milestones(history.length?'Original payment schedule':'Payment schedule',['MILESTONE','AMOUNT','DUE'],inv.schedule.map(p=>
    [p.label,money(cents(p.amount||'0')),p.terms||fmt(p.due||p.date)]));
  else if(inv.deposit&&cents(inv.deposit))milestones('Payment schedule',['MILESTONE','AMOUNT','DUE'],[['Deposit',money(cents(inv.deposit)),fmt(inv.due)]]);
  if(change&&inv.approvedBy){
    room(26);text('Approval recorded for '+inv.approvedBy+' / '+fmt(inv.approvalDate),left,y,9,bold,ink);y-=18;
  }
  if(change){room(35);text('This change order is not an invoice.',left,y,9,font,mid);y-=18;}
}
// Keep page numbers, but skip embedding media unrelated to the visible page.
for(const photo of inv.photos||[]){fresh();line(photo.name,12,true);if(previewPage&&doc.getPageCount()!==previewPage)continue;const bytes=await (await fetch(photo.data)).arrayBuffer(),img=photo.type==='image/png'?await doc.embedPng(bytes):await doc.embedJpg(bytes),scale=Math.min(500/img.width,650/img.height);page.drawImage(img,{x:50,y:y-img.height*scale,width:img.width*scale,height:img.height*scale});}
if(!previewPage)for(const attachment of inv.attachments||[])await doc.attach(await (await fetch(attachment.data)).arrayBuffer(),attachment.name,{mimeType:attachment.type||'application/octet-stream'});
const pages=doc.getPages();
pages.forEach((p,i)=>{
  const color=rgb(.35,.37,.4);
  p.drawLine({start:{x:40,y:42},end:{x:572,y:42},color:rgb(.78,.8,.82),thickness:.55});
  p.drawText(ascii('Pensacola Home Remodeling LLC   /   admin@pcolahome.com'),{x:40,y:25,size:8.3,font,color});
  const tag=ascii(String(inv.number).slice(0,28)+'     /     '+(i+1)+' of '+pages.length);
  p.drawText(tag,{x:572-font.widthOfTextAtSize(tag,8.3),y:25,size:8.3,font,color});
});return new Blob([await doc.save()],{type:'application/pdf'});}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
const field=(name,label,value='',type='text')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${type==='number'?'min="0" step="0.01"':''}></label>`;
const area=(name,label,value='')=>`<label>${label}<textarea name="${name}" rows="3">${esc(value)}</textarea></label>`;
const button=(label,action,id='')=>`<button type="button" data-doc-action="${action}" data-doc-id="${esc(id)}">${label}</button>`;
function receiptTrash(row,project=false){
  const action=project?'data-bill="removePayment" data-id':'data-doc-action="removePayment" data-doc-id';
  return `<button type="button" class="receipt-trash" ${action}="${esc(row.id)}" aria-haspopup="dialog"
    aria-label="Delete receipt #${esc(row.number)} and its payment" title="Delete receipt and payment">
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>
    </svg></button>`;
}
function error(el,e){const target=el.querySelector('[data-doc-status]');if(target){target.textContent=e.message||String(e);target.setAttribute('role','alert');}}
const billingTabs={estimates:'Estimates',invoices:'Invoices',changes:'Change orders',receipts:'Receipts'};
function billingRecords(rows,tab,allowed,split,targetJob){
  const estimates=tab==='estimates';
  return split&&!estimates?(tab==='changes'?OpsStore.data.change_orders.filter(c=>allowed.has(c.project_id)).map(c=>({...HubNotices.change(c),created:c.created_at})):
  rows.filter(r=>!r.deleted&&r.type===(tab==='receipts'?'receipt':'invoice')&&(!(r.projectId||r.invoice?.projectId)||allowed.has(r.projectId||r.invoice?.projectId))))
  .sort((a,b)=>String(b.created||'').localeCompare(String(a.created||''))):
rows.filter(r=>!r.deleted&&(estimates&&!targetJob||allowed.has(r.projectId||r.invoice?.projectId))).filter(r=>estimates?r.type==='estimate':['invoice','receipt'].includes(r.type)).sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
}
function billingInfo(r){
  const p=OpsStore.data.projects.find(x=>x.id===(r.projectId||r.invoice?.projectId)),info=r.invoice||r.parsed||r;
  const person=OpsStore.data.clients.find(c=>c.id===(p?.client_id||r.clientId));
  const name=person?.name||info.client||r.fileName||p?.name||info.project||'Document';
  const ref=r.number||r.reference||info.reference;
  const sub=r.type==='change'?r.items[0]?.description:p?.name||info.project;
  return {name,ref,sub,info};
}
async function billingDirectory(scope){
  const rows=await list(scope);
  if(scope!==owner())return;
  const allowed=new Set(OpsStore.data.projects.map(p=>p.id));
  return Object.fromEntries(Object.keys(billingTabs).map(tab=>[tab,billingRecords(rows,tab,allowed,true).map(r=>{
    const {name,ref,sub,info}=billingInfo(r);
    const number=ref?(r.type==='change'?ref:'#'+String(ref).replace(/^#/,'').trim()):'PDF';
    const draft=r.type==='estimate'?r.native&&(!r.estimateDecision||r.estimateDecision==='Pending')&&!['approved','declined'].includes(r.status)&&HubNotices.delivery(HubNotices.version(r))==='none':r.status==='draft';
    return {id:r.id,name,number,sub:sub||r.date||'',draft,search:[name,number,sub,r.fileName,info.client,info.project,r.date].filter(Boolean).join(' ').toLowerCase()};
  })]));
}
async function openBillingTab(el,tab,selected){
  if(!el.isConnected||el._docScope!==owner()||!Object.hasOwn(billingTabs,tab))return;
  if(el._docTab===tab&&!selected)return;
  el._billingViews??={};
  if(el._docView)el._billingViews[el._docTab]=el._docView;
  el._docView=selected?{scope:owner(),selected,search:'',filter:'all'}:el._billingViews[tab];
  el._billingTab=tab;el._docScope=null;
  el._docReady=render(el,tab);
  await el._docReady;
}
async function render(el,tab){
const billing=el.dataset.opsType==='opsEstimateImport';
if(billing)el._billingTab=tab;const scope=owner();const revision=tab==='changes'?JSON.stringify([OpsStore.data.change_orders,OpsStore.data.change_events]):null;
if(el._docScope===scope&&el._docTab===tab&&el._changeRevision===revision&&el.querySelector('[data-doc-shell]'))return;
el._changeRevision=revision;el._docScope=scope;el._docTab=tab;el.innerHTML='<div data-doc-shell><p data-doc-status role="status">Loading documents…</p></div>';try{const rows=await list(scope);if(!el.isConnected||owner()!==scope||el._docTab!==tab)return;const estimates=tab==='estimates';
const target=OpsStore.data.projects.find(p=>p.id===el._targetJob);
const allowed=new Set(OpsStore.data.projects.filter(p=>!el._targetJob||p.id===el._targetJob).map(p=>p.id));
const split=billing&&!!el._estimateLayout;
if(split)HubNotices.sync(rows);
const decisions=['Pending','Approved','Declined'];
const delivery=r=>HubNotices.delivery(HubNotices.version(r));
const labelFor=r=>{
  const state=delivery(r);
  if(state==='sent')return 'Sent';
  if(state==='pending')return 'Send unconfirmed';
  if(!r.native||decision(r)!=='Pending')return 'No send recorded';
  return HubNotices.sentBefore(r.id)?'Revision · Not sent':'Draft · Not sent';
};
const unsent=r=>r.native&&decision(r)==='Pending'&&delivery(r)==='none';
const deliveryTag=r=>`<span class="estimate-delivery" data-delivery-state="${unsent(r)?'draft':delivery(r)}">${labelFor(r)}</span>`;
const decision=r=>decisions.includes(r.estimateDecision)?r.estimateDecision:decisions.find(v=>v.toLowerCase()===r.status)||'Pending';
const docs=billingRecords(rows,tab,allowed,split,el._targetJob);
const projects=OpsStore.data.projects;
const outstanding=r=>r.type==='invoice'&&['issued','partial'].includes(r.status)&&balance(r)>0;
const due=r=>outstanding(r)&&r.due&&r.due<date();
const sum=rs=>money(rs.reduce((n,r)=>n+balance(r),0));
const invoices=docs.filter(outstanding),overdue=invoices.filter(due);
const filters=estimates?[['all','All estimates']]:[['all','All invoices'],['open','Unpaid'],['late','Overdue'],['draft','Drafts'],['paid','Paid'],['receipt','Receipts']];
const view=el._docView?.scope===scope?el._docView:(el._docView={scope,filter:'all',search:''});
const metric=(label,value)=>`<div><small>${label}</small><strong>${esc(value)}</strong></div>`;
function listRow(record){
  const receipt=record.type==='receipt',imported=estimates&&!record.native;
  const detail=receipt?record.invoice:imported?(record.parsed||{}):record;
  const job=projects.find(p=>p.id===(record.projectId||detail.projectId)),client=job&&OpsStore.data.clients.find(c=>c.id===job.client_id);
  const title=job?.name||detail.project||detail.client||record.fileName||record.number||'Estimate';
  const amount=receipt?record.amount:imported?(record.quoted??detail.expected):record.native?HubEstimateBuilder.totals(record).total:total(record);
  const number=receipt?'# '+record.number:record.number||record.reference||detail.reference||'';
  const meta=[number,client?.name||detail.client,receipt?'Invoice '+detail.number:record.fileName,receipt?record.method:'',receipt?record.date:record.due?'Due '+record.due:record.date].filter(Boolean).join(' · ');
  let actions='',state='',sub='';
  if(estimates){
    const draft=rows.find(r=>r.type==='invoice'&&r.estimateId===record.id&&r.status==='draft');
    state=job?'Linked':'Unlinked';
    if(job)actions+=`<button type="button" data-action="portalTool" data-id="estimates:${esc(job.id)}">Project billing →</button>`;
    if(draft)actions+=button('Invoice draft','open',draft.id);
    if(record.native)actions+=button('Edit','openEstimate',record.id);
    actions+=button('View PDF','preview',record.id)+button('Approval link','sendEstimate',record.id);
    if(!job&&!draft&&!record.native)actions+=button('Link to project','link',record.id);
  }else if(receipt){
    state='Receipt';
    actions=button('View & print','preview',record.id);
  }else{
    state=due(record)?'Overdue':({draft:'Draft',issued:'Unpaid',partial:'Part paid',paid:'Paid'})[record.status]||record.status;
    if(outstanding(record)){
      sub=money(balance(record))+' due';
      actions+=button('Payment & receipt','collect',record.id);
    }
    actions+=button(record.status==='draft'?'Edit draft':'View PDF',record.status==='draft'?'open':'preview',record.id);
    if(record.status!=='draft')actions+=button('Details','open',record.id);
  }
  actions+=HubNotices.controls(record);
  if(split)return `<div class="estimate-heading"><div>${deliveryTag(record)}<strong>${esc(title)}</strong><small>${esc(meta)}</small></div><strong>${amount==null?'—':money(amount)}</strong></div>
    <div class="estimate-actions"><select aria-label="Estimate status" data-decision="${decision(record)}">${decisions.map(v=>`<option ${v===decision(record)?'selected':''}>${v}</option>`).join('')}</select>${actions}</div>`;
  const remove=`<footer class="paper-bottom">${receipt?receiptTrash(record):button(estimates?'Delete estimate':'Delete invoice','delete',record.id)}</footer>`;
  return `<article class="bc-doc" data-paper="${esc(record.id)}"><div><strong>${esc(title)}</strong><small>${esc(meta)}</small></div><span class="bc-state" ${due(record)?'data-when="late"':''}>${esc(state)}</span><div class="bc-amount"><strong>${amount==null?'—':money(amount)}</strong><small>${esc(sub)}</small></div><div class="bc-actions">${actions}</div>${remove}</article>`;
}
const stats=estimates?'':`<div class="bc-stats">${metric('Outstanding',sum(invoices))}${metric('Overdue',sum(overdue))}${metric('Unpaid invoices',invoices.length)}${metric('Receipts',docs.filter(r=>r.type==='receipt').length)}</div>`;
if(split){
  const modes=estimates?['All','Drafts',...decisions]:tab==='invoices'?['All','Unpaid','Overdue','Drafts','Paid']:tab==='changes'?['All','Drafts','Approved','Closed']:['All'];
  const create=estimates?`<label class="pr-add-file">Import PDF<input type="file" accept="application/pdf,.pdf" data-doc-file></label>${button('Approvals','approvalArchive')}${button('＋ New estimate','newEstimate')}`:
    tab==='changes'?'<button type="button" data-action="newChange">＋ New change order</button>':
    `<button type="button" data-compose-bill="${tab==='receipts'?'receipt':'invoice'}">＋ New ${tab==='receipts'?'receipt':'invoice'}</button>`;
  el._estimateLayout(el,`<div class="estimate-title"><h2>Billing</h2><span data-count></span></div>
    <div class="billing-tabs" role="group" aria-label="Billing documents">${Object.entries(billingTabs).map(([k,name])=>`<button type="button" data-billing-tab="${k}" aria-pressed="${k===tab}">${name}</button>`).join('')}</div>
    <div class="bill-search"><input class="bc-find" type="search" placeholder="Search ${billingTabs[tab].toLowerCase()}" aria-label="Search ${billingTabs[tab].toLowerCase()}" value="${esc(view.search)}">
      ${modes.length===1?'':`<select aria-label="Filter by status" data-bill-filter>${modes.map(m=>`<option value="${m==='All'?'all':m}" ${view.filter===m?'selected':''}>${m}</option>`).join('')}</select>`}</div>
    <div class="estimate-list" aria-label="All ${billingTabs[tab].toLowerCase()}"></div>`,
    `<p data-doc-status role="status"></p>
    <section class="estimate-browser">
      <div class="estimate-bar">${create}</div>
      <div class="estimate-focus"></div>
    </section><div data-doc-editor></div>`);
  el.querySelectorAll('[data-billing-tab]').forEach(b=>b.onclick=()=>{
    if(!el._docBusy&&!el.querySelector('[data-doc-editor]:not(:empty)'))openBillingTab(el,b.dataset.billingTab);
  });
  const filter=el.querySelector('[data-bill-filter]');
  if(filter)filter.onchange=()=>{if(el._docBusy){filter.value=view.filter;return;}view.filter=filter.value;drawList();};
}else el.innerHTML=`<div data-doc-shell class="bc-work">
  <div class="pr-return"><button type="button" data-action="${target?'portalTool':el._fromOperations?'operationsLink':'ownerProjects'}" data-id="${target?esc(tab+':'+target.id):el._fromOperations?'opsToday':''}">← ${target?esc(target.name):el._fromOperations?'Operations':'Projects'}</button></div>
  <div class="bc-bar"><h2>${estimates?'Estimates':'Invoices'}</h2>${estimates?(docs.length?'<label class="pr-add-file">Import PDF<input type="file" accept="application/pdf,.pdf" data-doc-file></label>':'')+button('Approvals','approvalArchive')+button('＋ New estimate','newEstimate'):' '}</div>
  <p data-doc-status role="status"></p>
  <div class="bc-book">${stats}
    ${estimates&&!docs.length?'<label class="bc-upload"><b>Import an estimate PDF</b><small>Choose a file or drop it here, then select the project.</small><input type="file" accept="application/pdf,.pdf" data-doc-file></label>':''}
    <div class="bc-tools"><div class="bc-switch">${filters.map(([key,label])=>`<button type="button" data-filter="${key}">${label}</button>`).join('')}</div>
    <input class="bc-find" type="search" placeholder="Search names or numbers" aria-label="Search documents" value="${esc(view.search)}"></div>
    <div class="doc-list"></div>
  </div>
  <div data-doc-editor></div></div>`;
function billState(r){
  if(estimates)return decision(r);
  if(r.type==='change')return r.status==='approved'?'Approved':r.status==='draft'?'Draft':'Closed';
  if(r.type==='receipt')return r.method||'Paid';
  return r.status==='draft'?'Draft':due(r)?'Overdue':!outstanding(r)?'Paid':r.status==='partial'?'Part paid':'Unpaid';
}
function billingDetail(r){
  if(r.type==='change')return el._orderCards([OpsStore.data.change_orders.find(c=>c.id===r.id)]);
  const inv=r.invoice||r,isInvoice=r.type==='invoice',draft=r.status==='draft';
  const linked=rows.filter(x=>!x.deleted&&(isInvoice?x.type==='receipt'&&x.invoiceId===r.id:x.type==='invoice'&&x.id===r.invoiceId));
  const lines=[inv.client,inv.project, r.date, billState(r),outstanding(r)?money(balance(r))+' due':''].filter(Boolean);
  return `<div class="estimate-heading"><div><strong>${esc((isInvoice?'Invoice #':'Receipt #')+r.number)}</strong><small>${esc(lines.join(' · '))}</small></div>
    <strong>${money(isInvoice?total(r):r.amount)}</strong></div>
    <div class="estimate-actions">
      ${isInvoice?button(draft?'Edit draft':'Details','open',r.id):''}
      ${outstanding(r)?`<button type="button" data-compose-bill="receipt" data-invoice="${esc(r.id)}">Record payment</button>`:''}
      ${button('View & print','preview',r.id)}${HubNotices.controls(r)}
      ${linked.map(x=>`<button type="button" data-related="${esc(x.id)}" data-kind="${x.type==='receipt'?'receipts':'invoices'}">${x.type==='receipt'?'Receipt':'Invoice'} #${esc(x.number)}</button>`).join('')}
    </div>`;
}
function drawList(){
  const q=view.search.trim().toLowerCase();
  const list=docs.filter(r=>{
    const project=projects.find(p=>p.id===(r.projectId||r.invoice?.projectId));
    const c=project&&OpsStore.data.clients.find(c=>c.id===project.client_id);
    const info=r.invoice||r.parsed||r;
    if(q&&![project?.name,c?.name,r.fileName,r.reference,r.number,info.reference,info.number,info.project,info.client,r.type==='change'?r.items[0].description:''].some(v=>String(v||'').toLowerCase().includes(q)))return false;
    if(estimates)return !split||view.filter==='all'||(view.filter==='Drafts'?unsent(r):view.filter===decision(r));
    if(split)return view.filter==='all'||(view.filter==='Unpaid'?outstanding(r):billState(r)===(view.filter==='Drafts'?'Draft':view.filter));
    if(view.filter==='receipt')return r.type==='receipt';
    return r.type==='invoice'&&(view.filter==='all'||view.filter===r.status||(view.filter==='open'&&outstanding(r))||(view.filter==='late'&&due(r)));
  });
  el.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===view.filter)));
  const empty=split?(q?'No matching documents.':'No '+billingTabs[tab].toLowerCase()+' in this view.'):q?'No matches. Try a client, project or document number.':view.filter==='receipt'?'Record a payment on an issued invoice to create a receipt.':view.filter!=='all'?'No documents in this view.':estimates?'Import a PDF or create an estimate above.':'Open the project’s Invoices tab and choose Generate Invoice.';
  if(split){
    const rail=el.querySelector('.estimate-list'),focus=el.querySelector('.estimate-focus');
    const selected=list.find(r=>r.id===view.selected)||list[0];
    view.selected=selected?.id;
    el.querySelector('[data-count]').textContent=q?list.length+' / '+docs.length:docs.length;
    rail.innerHTML=list.map(r=>{
      const {name,ref,sub,info}=billingInfo(r);
      const price=!estimates?(r.type==='receipt'?r.amount:total(r)):r.native?HubEstimateBuilder.totals(r).total:r.quoted??info.expected;
      const state=billState(r);
      return `<button type="button" data-est-select="${esc(r.id)}" aria-pressed="${r===selected}">
        <span><b>${esc(name)}</b><strong>${price==null?'':money(price)}</strong></span>
        <span><small>${esc([ref?(r.type==='change'?ref:'#'+String(ref).replace(/^#/,'')):'PDF',sub&&sub!==name?sub:r.date||String(r.created||'').slice(0,10)].filter(Boolean).join(' · '))}</small><small data-decision="${esc(state)}">${esc(state)}</small></span>
        ${estimates?deliveryTag(r):''}</button>`;
    }).join('')||`<p>${esc(empty)}</p>`;
    const preview=r=>{
      if(owner()!==scope)return;
      view.selected=r?.id;
      for(const b of rail.children)if(b.dataset.estSelect)b.setAttribute('aria-pressed',String(b.dataset.estSelect===view.selected));
      focus.innerHTML=r?(estimates?listRow(r):billingDetail(r)):`<div class="bc-empty">${empty}</div>`;
      if(!r)return;
      if(!estimates){
        focus.append(sheetFor(r,scope,billingTabs[tab]));
        if(r.type==='receipt')focus.insertAdjacentHTML('beforeend','<footer class="paper-bottom">'+receiptTrash(r)+'</footer>');
        if(r.type==='invoice')focus.insertAdjacentHTML('beforeend','<div class="estimate-remove">'+button('Delete invoice','delete',r.id)+'</div>');
        return;
      }
      const picker=focus.querySelector('[data-decision]');
      picker.onchange=async e=>{
        e.stopPropagation();
        if(el._docBusy||!decisions.includes(picker.value)){picker.value=decision(r);return;}
        const next=picker.value,prior=decision(r);
        picker.disabled=true;el._docBusy=true;
        try{
          await mutate(scope,(rows,put)=>{
            const saved=rows.find(x=>x.type==='estimate'&&!x.deleted&&x.id===r.id);
            if(!saved||decision(saved)!==prior)throw Error('Estimate changed. Reopen Estimates.');
            put({...saved,estimateDecision:next});
          });
          r.estimateDecision=next;
          if(!el.isConnected||owner()!==scope)return;
          picker.dataset.decision=next;
          for(const tag of [focus,rail.querySelector('[aria-pressed=true]')]){const badge=tag?.querySelector('.estimate-delivery');if(badge)badge.outerHTML=deliveryTag(r);}
          if(view.filter!=='all'&&view.filter!==next)drawList();
          else{
            const badge=rail.querySelector('[aria-pressed=true] [data-decision]');
            if(badge){badge.dataset.decision=next;badge.textContent=next;}
          }
          el.querySelector('[data-doc-status]').textContent='';
        }catch(err){picker.value=prior;error(el,err);}
        finally{el._docBusy=false;picker.disabled=false;}
      };
      focus.append(sheetFor(r,scope,'Estimate'));
      focus.insertAdjacentHTML('beforeend','<div class="estimate-remove">'+button('Delete estimate','delete',r.id)+'</div>');
    };
    rail.onclick=e=>{
      const b=e.target.closest('[data-est-select]');
      if(!b||el._docBusy)return;
      const r=list.find(x=>x.id===b.dataset.estSelect);
      if(!r)return;
      preview(r);
      const scroller=el.querySelector('.ops-scroller');
      scroller.scrollTop=0;
      if(el.clientWidth<670)focus.scrollIntoView({block:'nearest'});
    };
    preview(selected);
    return;
  }
  const shelf=el.querySelector('.doc-list');
  shelf.innerHTML=list.map(listRow).join('')||`<div class="bc-empty">${empty}</div>`;
  addSheets(shelf,list,scope);
}
if(split){
  const shell=el.querySelector('.estimate-board');
  const updateDelivery=()=>{
    if(!estimates||!shell.isConnected||owner()!==scope)return;
    if(view.filter==='Drafts'){drawList();return;}
    for(const row of shell.querySelectorAll('[data-est-select]')){
      const r=docs.find(x=>x.id===row.dataset.estSelect);
      if(!r)continue;
      row.querySelector('.estimate-delivery').outerHTML=deliveryTag(r);
      if(view.selected===r.id)el.querySelector('.estimate-focus .estimate-delivery').outerHTML=deliveryTag(r);
    }
  };
  el._estimateListener?.abort();
  const listener=el._estimateListener=new AbortController();
  window.addEventListener('hub-message-status',updateDelivery,{signal:listener.signal});
}
el.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{if(el._docBusy)return;view.filter=b.dataset.filter;drawList();});
el.querySelector('.bc-find').oninput=e=>{view.search=e.target.value;drawList();};
drawList();
el.onsubmit=e=>e.preventDefault();
el.onclick=async e=>{
  const link=e.target.closest('[data-related],[data-compose-bill]');
  if(!link||!split)return handle(el,e,scope);
  if(el._docBusy||owner()!==scope)return;
  link.disabled=true;
  try{
    if(link.dataset.related)await openBillingTab(el,link.dataset.kind,link.dataset.related);
    else await HubDocuments.book(link.dataset.composeBill,link.dataset.invoice||'',el);
  }catch(err){error(el,err);}finally{link.disabled=false;}
};
const addFile=file=>{
  if(!estimates||!file||el._docBusy)return;
  HubDocuments.chooseProject(file.name,async project=>{
    if(!project&&split){
      if(el._docBusy)return;
      el._docBusy=true;
      try{
        const saved=await importPdf(file,scope,true);
        Object.assign(view,{selected:saved.id,filter:'all',search:''});
        await reload(el,scope);
      }finally{el._docBusy=false;}
      return;
    }
    if(!project)return upload(el,file,scope);
    if(scope!==owner())throw Error('Workspace changed. Reopen Estimates.');
    const center=OpsWidgets.openProject(project.id,'estimates');
    const target=center?.querySelector('hub-job-docs[data-kind=estimate]');
    if(!target||target.dataset.job!==project.id)throw Error('Reopen the project and import the estimate under Billing.');
    await target.draw();await target.run(()=>target.importFile(file));
  },true,split);
};
el.onchange=event=>{
  if(event.target.matches('[data-doc-file]')){addFile(event.target.files[0]);event.target.value='';}
  if(event.target.matches('[name=projectId]')){
    const project=OpsStore.data.projects.find(p=>p.id===event.target.value),client=OpsStore.data.clients.find(c=>c.id===project?.client_id),form=event.target.closest('form');
    if(project)form.elements.project.value=project.name;
    if(client){form.elements.client.value=client.name||'';form.elements.clientEmail.value=client.email||'';form.elements.clientDetails.value=[project.address||client.address,client.phone].filter(Boolean).join('\n')||form.elements.clientDetails.value;}
  }
};
el.ondragover=e=>{if(e.target.closest('.bc-upload'))e.preventDefault();};
el.ondrop=e=>{if(e.target.closest('.bc-upload')){e.preventDefault();addFile(e.dataTransfer.files[0]);}};
}catch(e){error(el,e);}}
async function reload(el,scope){if(owner()!==scope)throw Error('Account changed. Reopen this section.');const tab=el._docTab;el._docScope=null;await render(el,tab);}
async function upload(el,file,scope){if(el._docBusy)return;el._docBusy=true;error(el,'Reading estimate…');try{const inv=await importPdf(file,scope);await reload(el,scope);await edit(el,inv.id,scope);}catch(e){error(el,e);}finally{el._docBusy=false;}}
async function edit(el,id,scope){const inv=await get(id,scope),rows=await list(scope);if(owner()!==scope)throw Error('Account changed.');const host=el.querySelector('[data-doc-editor]');el._docInvoice=inv;el.querySelector('[data-doc-shell]').classList.remove('doc-building');host.classList.remove('estimate-builder');host.onclick=null;host.onchange=null;host.oninput=null;host.innerHTML=`<section class="doc-editor"><div class="ops-heading"><h2>${esc(inv.number)}</h2><strong>${esc(inv.status)}</strong>${button(inv.status==='draft'?'Cancel':'Close','close')}${button('Delete invoice','delete',id)}</div><form data-doc-draft><fieldset ${inv.status==='draft'?'':'disabled'}><label>Project (optional)<select name="projectId"><option value="">No project</option>${OpsStore.data.projects.map(p=>`<option value="${esc(p.id)}" ${inv.projectId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}${inv.projectId&&!OpsStore.data.projects.some(p=>p.id===inv.projectId)?`<option value="${esc(inv.projectId)}" selected>Linked project unavailable</option>`:''}</select></label><div class="ops-form-grid">${field('seller','Business',inv.seller)}${field('client','Client',inv.client)}${field('clientEmail','Client email',inv.clientEmail,'email')}${area('sellerDetails','Business details',inv.sellerDetails)}${area('clientDetails','Client details',inv.clientDetails)}${field('project','Project / description',inv.project)}${field('date','Invoice date',inv.date,'date')}${field('due','Due date',inv.due,'date')}</div><div data-doc-items>${inv.items.map((i,index)=>itemMarkup(i,index)).join('')}</div>${button('Add item','addItem')}<div class="ops-form-grid">${field('tax','Tax',(inv.tax/100).toFixed(2),'number')}${field('discount','Discount',(inv.discount/100).toFixed(2),'number')}</div>${area('notes','Payment terms',inv.notes)}</fieldset>${inv.status==='draft'?`<p>${esc(inv.warnings.join(' '))}</p><label class="doc-reviewed"><input type="checkbox" name="reviewed"> Details reviewed</label><footer>${button('Save draft','save')}${button('Generate Invoice','issue')}</footer>`:''}</form><div class="doc-totals"><span>Total <strong>${money(total(inv))}</strong></span><span>Paid <strong>${money(inv.paid)}</strong></span><span>Balance <strong>${money(total(inv)-inv.paid)}</strong></span></div>${['issued','partial'].includes(inv.status)?button('Payment & receipt','collect',id):''}${button('Download PDF','pdf',id)}${button('Original estimate','source',inv.estimateId)}<h3>Receipts</h3>${rows.filter(r=>r.type==='receipt'&&r.invoiceId===id).map(r=>`<div class="doc-row"><span>${esc(r.number)} · ${esc(r.date)} · ${esc(r.method)} · ${money(r.amount)}${r.reference?' · '+esc(r.reference):''}</span>${button('Download receipt','pdf',r.id)}</div>`).join('')||'<p>No payments recorded.</p>'}</section>`;if(inv.status!=='draft'){
  const sheet=sheetFor(inv,scope,'Invoice '+inv.number);
  host.querySelector('[data-doc-draft]').replaceWith(sheet);
}
el.scrollTop=0;}
function itemMarkup(i,index){return `<div class="doc-item" data-doc-item><div class="ops-form-grid">${field('description','Description',i.description)}${field('amount','Amount',(i.amount/100).toFixed(2),'number')}</div>${area('details','Scope',i.details)}${button('Remove','removeItem')}</div>`;}
function draft(form){const f=new FormData(form),patch={};for(const k of ['seller','client','sellerDetails','clientDetails','project','projectId','clientEmail','date','due','notes'])patch[k]=String(f.get(k)||'').trim();patch.tax=cents(f.get('tax'));patch.discount=cents(f.get('discount'));patch.items=[...form.querySelectorAll('[data-doc-item]')].map(row=>({description:row.querySelector('[name=description]').value.trim(),details:row.querySelector('[name=details]').value.trim(),amount:cents(row.querySelector('[name=amount]').value)}));return patch;}
async function handle(el,event,scope){const b=event.target.closest('[data-doc-action]');if(!b)return;event.preventDefault();event.stopPropagation();if(el._docBusy)return;const act=b.dataset.docAction,id=b.dataset.docId;if(owner()!==scope){error(el,'Account changed. Reopen this section.');return;}if(act==='close'){if(el._targetJob)return OpsWidgets.openProject(el._targetJob,'invoices');el.scrollTop=0;el.querySelector('[data-doc-editor]').innerHTML='';return;}if(act==='addItem'){el.querySelector('[data-doc-items]').insertAdjacentHTML('beforeend',itemMarkup({description:'',details:'',amount:0}));return;}if(act==='removeItem'){b.closest('[data-doc-item]').remove();return;}el._docBusy=true;b.disabled=true;try{if(act==='estimates')OpsWidgets.openBusinessSection('opsEstimateImport');else if(['preview','collect','link','removePayment'].includes(act))await HubDocuments.showRecord(el,act,id,scope);else if(act==='approvalArchive')await HubApproval.archive(el);else if(act==='newEstimate'||act==='openEstimate')await HubEstimateBuilder.open(el,act==='openEstimate'?id:null);else if(act==='sendEstimate')await HubApproval.open(el,await get(id,scope));else if(act==='delete'){const item=await get(id,scope);if(confirm('Delete '+item.type+' '+(item.number||item.fileName||'')+'?'+(item.paid?' Recorded payments and receipts will be kept.':''))){await removeDocument(id,scope);await reload(el,scope);}}else if(act==='open')await edit(el,id,scope);else if(act==='source'){const r=(await read()).find(r=>r.id===id&&r.owner===scope);if(!r)throw Error('Original estimate not found.');if(r.native)download(await HubEstimateBuilder.pdf(r),'Estimate-'+r.number+'.pdf');else download(r.file,r.fileName);}else if(act==='pdf'){const r=await get(id,scope);download(await sourceBlob(r),r.number+'.pdf');}else if(act==='save'||act==='issue'){const form=el.querySelector('[data-doc-draft]');if(!form.reportValidity())return;if(act==='issue'&&!form.querySelector('[name=reviewed]').checked)throw Error('Review the invoice details before generating it.');const inv=el._docInvoice;await saveDraft(inv.id,draft(form),inv.revision,act==='issue',scope);if(act==='issue'&&el._targetJob)return OpsWidgets.openProject(el._targetJob,'invoices');await reload(el,scope);await edit(el,inv.id,scope);}else if(act==='pay'){const form=el.querySelector('[data-doc-payment]');if(!form.reportValidity())return;form._token??=crypto.randomUUID();const receipt=await pay(id,{...Object.fromEntries(new FormData(form)),token:form._token},scope);await reload(el,scope);await edit(el,id,scope);download(await pdf(receipt),receipt.number+'.pdf');}}catch(e){error(el,e);}finally{el._docBusy=false;b.disabled=false;}}
async function removeDocument(id,scope=owner(),projectId){const document=await get(id,scope);await window.HubApproval?.beforeDelete(document,scope);return mutate(scope,(rows,put)=>{const record=rows.find(r=>r.id===id&&!r.deleted);if(!record||(projectId && (record.projectId!==projectId || record.type!=='invoice'))||!['invoice','estimate'].includes(record.type))throw Error('Document not found.');put({...record,deleted:new Date().toISOString(),revision:(record.revision||0)+1});});}

  // Browser billing has a separate database from shared project records.
  // Keep the PDF bytes binary and include archival rows to preserve numbering.
  const archiveMagic='HUBBC1',archiveLimit=256*1024*1024;
  async function archiveKey(password,salt){
    if(!crypto.subtle)throw Error('Open this Hub in a secure browser context to use backups.');
    const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function billingBackup(scope,password,preferences){
    const rows=(await read()).filter(r=>r.owner===scope);
    const workspace=await OpsStore.backupWorkspace();
    if(scope!==owner())throw Error('Account changed. Reopen backup.');
    if(!rows.length&&!workspace.rows.length&&!preferences?.some(Boolean))throw Error('Nothing to back up yet.');
    const blobs=[],sizes=[],types=[];
    const json=JSON.stringify({scope,preferences,rows,workspace,version:2,created:new Date().toISOString()},(_,v)=>{
      if(!(v instanceof Blob))return v;
      blobs.push(v);sizes.push(v.size);types.push(v.type||'application/octet-stream');
      return {hubBillingFile:blobs.length-1};
    });
    const bytes=new TextEncoder().encode(JSON.stringify({sizes,types,json}));
    const len=new DataView(new ArrayBuffer(4));len.setUint32(0,bytes.length);
    const data=new Blob([len,bytes,...blobs]);
    if(data.size+50>archiveLimit)throw Error('This workspace exceeds the 256 MB local backup limit. Keep the original browser data.');
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await archiveKey(password,salt);
    const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,await data.arrayBuffer());
    if(owner()!==scope)throw Error('Account changed. Reopen backup.');
    download(new Blob([archiveMagic,salt,iv,sealed],{type:'application/octet-stream'}),'Hub-business-'+date()+'.hubbackup');
  }
  async function inspectBackup(scope,file,password){
    if(!file||file.size<50||file.size>archiveLimit||await file.slice(0,6).text()!==archiveMagic)throw Error('Select a valid Hub billing backup.');
    const key=await archiveKey(password,await file.slice(6,22).arrayBuffer());
    const iv=await file.slice(22,34).arrayBuffer(),data=await file.slice(34).arrayBuffer();
    let raw;
    try{raw=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data);}
    catch{throw Error('The password is incorrect or the backup is damaged.');}
    const len=new DataView(raw).getUint32(0);
    const {sizes,types,json}=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,len)));
    let offset=4+len;
    const files=sizes.map((size,i)=>{
      if(!Number.isSafeInteger(size)||size<0||offset+size>raw.byteLength)throw Error('Invalid document length.');
      const blob=new Blob([new Uint8Array(raw,offset,size)],{type:types?.[i]||'application/pdf'});offset+=size;return blob;
    });
    const result=JSON.parse(json,(k,v)=>{
      if(k==='__proto__'||k==='prototype'||k==='constructor')throw Error('Invalid billing backup.');
      if(!v||typeof v!=='object'||!Object.hasOwn(v,'hubBillingFile'))return v;
      if(!Number.isInteger(v.hubBillingFile)||!files[v.hubBillingFile])throw Error('Missing attachment.');
      return files[v.hubBillingFile];
    });
    if(result.scope!==scope||scope!==owner())throw Error('Sign in to the account that created this backup.');
    const valid=['estimate','invoice','receipt','projectChange','projectPaymentCopy','contract','catalogItem','jobCost','notification','material'];
    if(offset!==raw.byteLength||!Array.isArray(result.rows)||(!result.rows.length&&!result.workspace)||
       result.rows.some(r=>!r||!valid.includes(r.type)||!/^[a-zA-Z0-9_-]+$/.test(r.id||'')||r.owner!==scope)||
       new Set(result.rows.map(r=>r.id)).size!==result.rows.length)throw Error('Invalid billing records in this backup.');
    const rows=result.rows,workspace=result.workspace;
    const available=workspace?await OpsStore.checkWorkspace(workspace):true;
    const canRestore=available&&!(await read()).some(r=>r.owner===scope);
    const count=table=>workspace?.rows.filter(r=>r._table===table).length||0;
    const summary=workspace?{mode:workspace.mode,clients:count('clients'),projects:count('projects'),photos:count('photos'),records:workspace.rows.length}:null;
    return {created:result.created,count:rows.length,canRestore,preferences:result.preferences,summary,
      exportSnapshot:workspace?.mode==='cloud'?()=>{
        if(scope!==owner())throw Error('Account changed.');
        download(new Blob([JSON.stringify({created:result.created,records:workspace.rows},null,2)],{type:'application/json'}),'Hub-records-'+date()+'.json');
      }:null,
      restore:async()=>{
        if(!canRestore||scope!==owner()||(await read()).some(r=>r.owner===scope))throw Error('The workspace must be empty. Nothing was replaced.');
        const database=await db();
        const cancel=workspace?.mode==='demo'?await OpsStore.restoreWorkspace(workspace):null;
        try{
          await new Promise((resolve,reject)=>{
            const tx=database.transaction('records','readwrite'),records=tx.objectStore('records'),all=records.getAll();
            let failure;
            all.onsuccess=()=>{
              try{
                if(scope!==owner())throw Error('Account changed.');
                if(all.result.some(r=>r.owner===scope))throw Error('Billing records already exist. Nothing was replaced.');
                for(const row of rows)records.add(row);
              }catch(e){failure=e;tx.abort();}
            };
            tx.oncomplete=resolve;
            tx.onabort=()=>reject(failure||Error('Could not restore billing. No records were replaced.'));
          });
        }catch(error){
          if(cancel)await cancel();
          throw error;
        }
        if(cancel)await OpsStore.refreshWorkspace();
        window.dispatchEvent(new Event('hub-documents-changed'));
      }
    };
  }

  // The full PDF viewer stays on demand. Inline pages use a single render queue
  // and a short-lived PDF.js worker. Only the compressed page images are cached.
  async function pdfReader(){
    const reader=await (pdfPromise??=import('../assets/vendor/documents/pdf.mjs').catch(err=>{pdfPromise=null;throw err;}));
    reader.GlobalWorkerOptions.workerSrc=new URL('assets/vendor/documents/pdf.worker.mjs',document.baseURI).href;
    return reader;
  }
  const receiptPreviews=new WeakMap();
  async function sourceBlob(row,previewPage=0){
    if(isReceipt(row)){
      if(!previewPage)return pdf(row);
      if(!receiptPreviews.has(row)){
        const pending=pdf(row,previewPage).catch(error=>{receiptPreviews.delete(row);throw error;});
        receiptPreviews.set(row,pending);
      }
      return receiptPreviews.get(row);
    }
    if(row.type==='invoice')row=invoiceView(row);
    if(row.type==='invoice'&&row.paymentReceiptId&&row.paid!==total(row))return pdf({...row,documentNotes:''},previewPage);
    if(row.type==='invoice'&&row.creditApplied)return pdf(row,previewPage);
    // Re-render older Hub invoices from their issued snapshots. Leave source PDFs intact.
    if(row.type==='invoice'&&row.items?.length&&(correctedInvoice(row)||needsInvoiceRefresh(row))){
      return pdf(row.paymentReceiptId?row:{...row,paid:0,status:'issued'},previewPage);
    }
    if(row.file)return row.file;
    if(row.type==='estimate'){
      if(!row.native)throw Error('Original estimate is missing.');
      return HubEstimateBuilder.pdf(row,previewPage);
    }
    return pdf(row,previewPage);
  }
  const pageCache=new Map(),pendingSheets=new Set();
  let cacheSize=0,worker,releaseTimer,queued=false,rendering=false;
  let previewScope=owner();
  function cacheImage(key,entry){
    if(pageCache.has(key)){
      cacheSize-=pageCache.get(key).image.size;
      pageCache.delete(key);
    }
    pageCache.set(key,entry);cacheSize+=entry.image.size;
    while(pageCache.size>18||cacheSize>10*1024*1024){
      const first=pageCache.keys().next().value;
      cacheSize-=pageCache.get(first).image.size;
      pageCache.delete(first);
    }
  }
  function processQueue(){
    if(queued||rendering||!pendingSheets.size)return;
    queued=true;
    const run=async()=>{
      queued=false;
      const sheet=pendingSheets.values().next().value;
      if(!sheet)return;
      pendingSheets.delete(sheet);
      clearTimeout(releaseTimer);
      rendering=true;
      try{await sheet.paint();}
      finally{
        rendering=false;
        releaseTimer=setTimeout(()=>{worker?.destroy();worker=null;},8000);
        processQueue();
      }
    };
    if(window.requestIdleCallback)requestIdleCallback(run,{timeout:250});else setTimeout(run,16);
  }
  const inView=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const sheet=entry.target;
      if(entry.isIntersecting&&sheet.isConnected)sheet.requestPage();
      else sheet.release();
    }
  });
  class BillingSheet extends HTMLElement{
    connectedCallback(){
      if(!this.row||this.querySelector('.paper-frame'))return;
      this.toggleAttribute('data-receipt',isReceipt(this.row));
      this.innerHTML=`<div class="paper-tools"><span>PDF preview</span>
        <button type="button" data-zoom aria-pressed="false">Enlarge</button></div>
        <div class="paper-frame" tabindex="0" aria-label="Scroll PDF"></div>`;
      const frame=this.querySelector('.paper-frame'),zoom=this.querySelector('[data-zoom]');
      zoom.onclick=()=>{
        const card=this.closest('.bc-doc')||this;
        const index=this.visiblePage(),large=card.toggleAttribute('data-large');
        zoom.setAttribute('aria-pressed',String(large));zoom.textContent=large?'Fit':'Enlarge';
        frame.scrollLeft=0;
        frame.scrollTop=frame.children[index].offsetTop;
        this.scrollIntoView({block:'nearest',inline:'nearest'});
      };
      frame.onscroll=()=>{
        if(!this.tick)this.tick=requestAnimationFrame(()=>{this.tick=0;this.position();});
      };
      this.appendPage(1);
    }
    visiblePage(){
      const box=this.querySelector('.paper-frame'),target=box.scrollTop+box.clientHeight*.45;
      let i=0;
      while(i+1<box.childElementCount&&box.children[i+1].offsetTop<=target)i++;
      return i;
    }
    position(){
      if(!this.pages)return;
      this.querySelector('.paper-tools span').textContent=(this.row.creditApplied?'Credit applied · ':this.row.type==='invoice'&&this.row.paid?'As issued · ':'')+'Page '+(this.visiblePage()+1)+' of '+this.pages;
    }
    ready(count){
      if(this.pages)return;
      this.pages=count;
      for(let i=2;i<=count;i++)this.appendPage(i);
      this.position();
    }
    appendPage(n){
      const item=document.createElement('hub-pdf-page');
      item.sheet=this;item.page=n;item.scope=this.scope;item.row=this.row;item.label=this.label;
      this.querySelector('.paper-frame').append(item);
    }
  }
  class BillingPage extends HTMLElement{
    connectedCallback(){
      this.className='paper-page';
      this.innerHTML='<img alt="" decoding="async" hidden><small>Loading page '+this.page+'…</small>';
      this.img=this.querySelector('img');this.notice=this.querySelector('small');
      // Receipt previews are small, generated images. Synchronous decode also
      // allows a background Hub tab to paint its first receipt immediately.
      if(isReceipt(this.row))this.img.decoding='sync';
      inView.observe(this);
    }
    disconnectedCallback(){inView.unobserve(this);this.release();}
    release(){
      clearTimeout(this.pause);
      pendingSheets.delete(this);
      this.token=null;
      this.task?.cancel();
      if(this.url){
        URL.revokeObjectURL(this.url);this.url=null;
        this.img.hidden=true;this.img.removeAttribute('src');this.notice.hidden=false;
      }
    }
    requestPage(immediate=false){
      if(!this.isConnected||this.scope!==owner()||this.url)return;
      const row=this.row;
      const key=JSON.stringify([this.scope,row.type,row.id,row.revision,row.updated,row.hash,row.type==='invoice'?invoiceDesign:null,row.status,row.paid,row.creditApplied,row.file?.size,
        row.receiptVersion,row.number,correctedInvoice(row),row.purpose,row.type==='projectPaymentCopy'?row.invoice:null,
        isReceipt(row)&&!row.standalone?row.projectAtPayment||window.OpsWidgets?.projectTotals(row.projectId||row.invoice?.projectId):null,this.page]);
      this.key=key;
      const cached=pageCache.get(key);
      if(cached){cacheImage(key,cached);this.showPage(cached);return;}
      this.notice.textContent='Loading preview…';
      clearTimeout(this.pause);
      this.pause=setTimeout(()=>{pendingSheets.add(this);processQueue();},immediate?0:100);
    }
    showPage({image,pages,width,height}){
      this.sheet.ready(pages);
      this.notice.hidden=true;
      this.img.parentElement.style.aspectRatio=width+' / '+height;
      this.img.alt=this.label+' · Page '+this.page+' of '+pages;
      this.img.src=this.url=URL.createObjectURL(image);
      this.img.hidden=false;
    }
    async paint(){
      const token=this.token={},key=this.key;
      const current=()=>this.isConnected&&this.token===token&&this.scope===owner()&&!this.closest('[hidden],[inert]');
      if(!current())return;
      if(pageCache.has(key))return this.showPage(pageCache.get(key));
      let loading,canvas;
      try{
        const row=this.row;
        if(!row.file&&(row.native||row.type==='invoice')){
          const media=[...row.attachments||[],...row.photos||[],...(row.sections||[]).flatMap(s=>s.items.flatMap(i=>i.photos||[]))];
          if(media.some(x=>!String(x.data).startsWith('data:')))throw Error('External media requires manual opening.');
        }
        const reader=await pdfReader();
        if(!current())return;
        const blob=await sourceBlob(row,this.page);
        if(!current())return;
        const data=await blob.arrayBuffer();
        if(!current())return;
        worker??=new reader.PDFWorker();
        loading=reader.getDocument({data,worker,isEvalSupported:false,canvasMaxAreaInBytes:12*1024*1024});
        const source=await loading.promise;
        if(!current())return;
        const page=await source.getPage(this.page);
        if(!current())return;
        const box=page.getViewport({scale:1});
        const scale=Math.min(1440/Math.max(box.width,box.height),Math.sqrt(1450000/(box.width*box.height)));
        const viewport=page.getViewport({scale});
        canvas=document.createElement('canvas');
        canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:isReceipt(row)});
        this.task=page.render({canvasContext:ctx,viewport,background:'white'});
        await this.task.promise;
        if(!current())return;
        // A generated receipt always has a black masthead. Never cache a lost
        // drawing surface as a blank page.
        if(isReceipt(row)&&this.page===1&&ctx.getImageData(10,10,1,1).data[0]>235){
          if(this.retryKey===key)throw Error('Receipt preview unavailable.');
          this.retryKey=key;
          this.requestPage(true);return;
        }
        const image=await new Promise(done=>canvas.toBlob(done,'image/png'));
        if(!image)throw Error('Image unavailable.');
        if(!current())return;
        const entry={image,pages:source.numPages,width:canvas.width,height:canvas.height};
        cacheImage(key,entry);
        this.showPage(entry);
      }catch{
        if(current()){
          this.notice.textContent='Preview unavailable. Use the document controls above.';
          if(!this.sheet.pages)this.sheet.querySelector('.paper-tools span').textContent='PDF preview';
        }
      }finally{
        this.task=null;
        if(canvas){canvas.width=0;canvas.height=0;}
        await loading?.destroy().catch(()=>{worker?.destroy();worker=null;});
      }
    }
  }
  customElements.define('hub-pdf-sheet',BillingSheet);
  customElements.define('hub-pdf-page',BillingPage);
  OpsStore.on(()=>{
    if(previewScope===owner())return;
    previewScope=owner();pageCache.clear();cacheSize=0;
    document.querySelectorAll('hub-pdf-sheet').forEach(el=>{if(el.scope!==previewScope)el.remove();});
  });

  function sheetFor(row,scope,label){
    const sheet=document.createElement('hub-pdf-sheet');
    sheet.label=label||'PDF';
    sheet.row=row;sheet.scope=scope;sheet.page=1;
    return sheet;
  }
  function addSheets(root,records,scope){
    const cards=[...root.querySelectorAll(':scope > .bc-doc')];
    root.classList.toggle('with-sheets',!!cards.length);
    if(!cards.length||owner()!==scope)return;
    const rows=new Map(records.map(r=>[r.id,r]));
    for(const card of cards){
      const row=rows.get(card.dataset.paper);
      if(!row)continue;
      const footer=card.querySelector('.paper-bottom');footer?.remove();
      const info=document.createElement('div');
      info.className='paper-info';info.append(...card.childNodes);
      card.append(info,sheetFor(row,scope,info.querySelector('strong')?.textContent));
      if(footer)card.append(footer);
    }
  }
  window.HubDocuments={billingTabs,billingDirectory,openBillingTab,brandLogo,issueSolo,directReceipt,correctReceipt,balance,invoiceDesign,isReceipt,numberReceipts,receiptPdf,receiptTrash,sourceBlob,sheetFor,addSheets,billingBackup,inspectBackup,invoiceNumber,nextInvoiceNumber,render,importPdf,extract,parse,list,get,saveDraft,pay,pdf,total,cents,owner,mutate,reload,edit,download,removeDocument,paymentPurpose,correctedInvoice,needsInvoiceRefresh,paymentOrder};
})();

(() => {
  const docs = window.HubDocuments;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const money = value => OpsDomain.display(value);
  const dollars = value => value == null ? '' : (value / 100).toFixed(2);
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const field = (name,label,value='',type='text',required=false) =>
    '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+escape(value)+'" '+(required?'required':'')+(type==='number'?' min="0" step="0.01"':'')+'></label>';
  const button = (action,title,id='') => '<button type="button" data-bill="'+action+'" data-id="'+escape(id)+'">'+escape(title)+'</button>';
  function modal(title, html) {
    const dialog = document.createElement('dialog');
    dialog.className = 'ops-dialog';
    dialog.setAttribute('aria-label',title);
    dialog.innerHTML='<h2>'+escape(title)+'</h2>'+html;
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
    return dialog;
  }
  const sendLabel=row=>row.type==='invoice'?'Send Invoice':'Send to client';
  const invoiceNote='<small>Saves to Invoices without sending an email or text.</small>';
  function review(title, fields, submit, work) {
    const dialog=modal(title,'<form>'+fields+'<p role="alert"></p><button type="button">Cancel</button><button type="submit">'+submit+'</button></form>');
    const form=dialog.querySelector('form');
    form.querySelector('button').onclick=()=>dialog.close();
    form.onsubmit=async event=>{
      event.preventDefault();
      const save=form.querySelector('[type=submit]');
      if(save.disabled)return;
      save.disabled=true;
      try { await work(Object.fromEntries(new FormData(form))); dialog.close(); }
      catch(err){form.querySelector('[role=alert]').textContent=err.message;}
      finally { save.disabled=false; }
    };
    return dialog;
  }
// A handoff to another app is never delivery evidence. Keep a separate record
  // per document version and channel, scoped and backed up with the billing ledger.
  const HubNotices=window.HubNotices=(()=>{
    const records=new Map();
    let account,activity=[];
    const types={estimate:'Estimate',invoice:'Invoice',change:'Change order',receipt:'Receipt',projectPaymentCopy:'Receipt'};
    const channels={email:'Email',sms:'Text'};
    const stamp=iso=>new Date(iso).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
    const projectId=r=>r.projectId||r.invoice?.projectId;
    const project=r=>OpsStore.data.projects.find(p=>p.id===projectId(r));
    const client=r=>OpsStore.data.clients.find(c=>c.id===(project(r)?.client_id||r.clientId||r.invoice?.clientId))||{};
    const title=r=>{
      if(r.type==='change')return 'Change order · '+r.items[0].description;
      const n=r.number||r.reference||r.parsed?.reference;
      return types[r.type]+(n?' #'+String(n).replace(/^#\s*/,''):r.fileName?' · '+r.fileName:'');
    };
    const filename=r=>((r.type==='estimate'&&r.fileName?r.fileName.replace(/\.pdf$/i,''):title(r)).replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,130)+'.pdf');
    const version=r=>[r.type,r.id,r.type==='estimate'?(r.updated||r.revision||r.hash||r.created):r.type==='change'?r.status:r.type==='invoice'?(r.issued||r.created)+(r.creditApplied?'|credit-'+r.creditApplied+'-'+r.paid:''):r.number].join('|')+(r.paymentCorrection?'|correction-'+r.paymentCorrection:'');
    const change=c=>{
      const p=OpsStore.data.projects.find(p=>p.id===c.project_id);
      const person=OpsStore.data.clients.find(x=>x.id===p?.client_id);
      const decision=OpsStore.data.change_events.find(e=>e.change_id===c.id);
      const status=decision?.decision||'draft';
      return {id:c.id,projectId:c.project_id,type:'change',status,number:'CO-'+String(c.id).slice(0,8).toUpperCase(),
        client:person?.name,clientDetails:person?.address||p?.address,clientEmail:person?.email,clientPhone:person?.phone,
        project:p?.name,reference:c.billingReference,date:String(c.created_at||'').slice(0,10),
        approvedBy:status==='approved'?decision.by:'',approvalDate:decision?.date,items:[{description:c.title,details:c.scope,amount:c.amount_cents}],tax:0,discount:0,daysDelta:c.days_delta};
    };
    function describe(key){
      const entries=account===docs.owner()?records.get(key)||[]:[];
      const sent=entries.filter(n=>n.status==='sent');
      const pending=entries.some(n=>n.status==='prepared');
      if(!sent.length)return [pending?'Awaiting confirmation':'No send recorded',pending?'pending':'none'];
      const via=[...new Set(sent.map(n=>channels[n.channel]))].join(' + ');
      return [via+' sent · '+new Date(sent[0].sentAt).toLocaleDateString('en-US',{month:'short',day:'numeric'})+
        (pending?' · Unconfirmed':''),'sent'];
    }
    function historyLabel(key,compact){
      const [detail,status]=describe(key);
      const text=compact?(status==='sent'?'Sent':'Not sent'):detail;
      const title=compact&&status!=='none'?detail+' · View notification history':'Notification history';
      return {text,status,title};
    }
    function sync(rows){
      account=docs.owner();
      activity=rows.filter(r=>r.type==='notification').sort((a,b)=>String(b.sentAt||b.created).localeCompare(String(a.sentAt||a.created)));
      records.clear();
      for(const n of activity){
        if(!records.has(n.key))records.set(n.key,[]);
        records.get(n.key).push(n);
      }
      for(const button of document.querySelectorAll('[data-notice-key]')){
        const {text,status,title}=historyLabel(button.dataset.noticeKey,button.hasAttribute('data-send-status'));
        button.textContent=text;button.dataset.delivery=status;button.title=title;
      }
    }
    function controls(r,estimateActions=null){
      const attrs=' data-notice-id="'+escape(r.id)+'" data-notice-kind="'+escape(r.type)+'"';
      const download='<button type="button" data-quick-pdf'+attrs+'>Download</button>';
      if(r.type==='invoice'&&r.status==='draft')return download;
      const compact=r.type==='estimate'&&estimateActions!==null;
      const key=version(r),{text,status,title:tip}=historyLabel(key,compact);
      const send='<button type="button" data-send-client aria-haspopup="dialog"'+attrs+'>'+sendLabel(r)+'</button>';
      const history='<button type="button" data-notice-key="'+escape(key)+'" data-delivery="'+status+'" title="'+escape(tip)+'"'+(compact?' data-send-status aria-haspopup="dialog"':'')+'>'+escape(text)+'</button>';
      if(compact){
        const tool=(label,action)=>'<button type="button" '+action+' aria-label="'+label+'" title="'+label+'"></button>';
        const id=' data-id="'+escape(r.id)+'"';
        return '<div class="bc-actions estimate-actions" role="group" aria-label="Estimate actions">'+
          '<div class="estimate-main">'+estimateActions+send+history+'</div>'+
          '<div class="estimate-tools">'+
          (r.native?tool('Edit estimate','data-bill="native"'+id):'')+
          tool('View &amp; print','data-bill="view"'+id)+tool('Download PDF','data-quick-pdf'+attrs)+
          '</div></div>';
      }
      return download+send+history;
    }
    async function resolve(button,scope){
      const id=button.dataset.noticeId,kind=button.dataset.noticeKind,host=button.closest('hub-job-docs');
      if(host&&host.scope!==scope)throw Error('Reopen this project.');
      if(kind==='change'){
        const c=OpsStore.data.change_orders.find(r=>r.id===id);
        if(!c)throw Error('Reopen the change order.');
        return change(c);
      }
      const copy=host?.previewCopies?.find(r=>r.id===id);
      const row=copy||await docs.get(id,scope);
      if(!row||row.type!==kind||scope!==docs.owner())throw Error('Document unavailable.');
      return row;
    }
    function scopedDialog(scope,label,html){
      const popup=modal(label,html);
      popup.classList.add('bc-notice-dialog');
      popup.dataset.noticeOwner=scope;
      return popup;
    }
    OpsStore.on(()=>{
      if(account!==docs.owner()){activity=[];records.clear();}
      for(const popup of document.querySelectorAll('dialog[data-notice-owner]')){
        if(popup.dataset.noticeOwner!==docs.owner())popup.close();
      }
    });
    // A delivery record changes the badge only. Leave open PDFs and scroll positions alone.
    async function log(scope,write){
      await docs.mutate(scope,write,{noticesOnly:true});
      const rows=await docs.list(scope);
      if(scope===docs.owner()){
        sync(rows);window.dispatchEvent(new Event('hub-message-status'));
      }
    }
    async function update(scope,id,status){
      await log(scope,(rows,put)=>{
        const n=rows.find(x=>x.id===id&&x.type==='notification'&&!x.deleted);
        if(!n)throw Error('This draft has already been removed.');
        if(status==='sent'&&n.status==='sent')return;
        if(status==='discard'&&n.status==='sent')throw Error('This message is already marked sent.');
        put({...n,status,sentAt:status==='sent'?new Date().toISOString():null,deleted:status==='discard'});
      });
    }
    async function history(key){
      const scope=docs.owner();
      const popup=scopedDialog(scope,'Notifications',
        '<div class="bc-log-tools"><input type="search" aria-label="Search notifications" placeholder="Search clients or documents">'+
        '<select aria-label="Filter notifications"><option value="">All activity</option><option value="sent">Sent</option><option value="prepared">Unconfirmed</option></select></div>'+
        '<div class="bc-log-list"></div><p role="alert"></p><div class="bc-notice-bottom">'+
        '<small>History on this browser</small><button type="button" data-done>Close</button></div>');
      const list=popup.querySelector('.bc-log-list'),query=popup.querySelector('input'),filter=popup.querySelector('select');
      const error=popup.querySelector('[role=alert]');
      popup.querySelector('[data-done]').onclick=()=>popup.close();
      function render(){
        const search=query.value.trim().toLowerCase();
        const selected=activity.filter(r=>(!key||key===r.key)&&(!filter.value||filter.value===r.status)&&
          [r.client,r.project,r.document,r.destination,r.cc,r.message].join(' ').toLowerCase().includes(search));
        list.innerHTML=selected.map(r=>{
          const sent=r.status==='sent';
          return '<article><div class="bc-log-line"><strong>'+escape(r.document)+'</strong><span data-delivery="'+(sent?'sent':'pending')+'">'+
            channels[r.channel]+(sent?' sent':' unconfirmed')+'</span></div><div>'+escape([r.client,r.project].filter(Boolean).join(' · '))+'</div>'+
            '<small>'+escape(r.destination)+(r.cc?' · Cc '+escape(r.cc):'')+' · '+escape(stamp(r.sentAt||r.created))+'</small>'+
            '<details><summary>Message</summary><p>'+escape(r.message)+'</p></details>'+
            '<div class="bc-log-line">'+(sent?'<small>Confirmed manually</small><button data-set="prepared" data-entry="'+escape(r.id)+'">Undo</button>':
            '<button data-set="discard" data-entry="'+escape(r.id)+'">Discard draft</button><button data-set="sent" data-entry="'+escape(r.id)+'">Mark sent</button>')+'</div></article>';
        }).join('')||'<p class="bc-log-empty">'+(search||filter.value?'No matches.':key?'No notifications recorded for this version.':'No notifications recorded yet.')+'</p>';
      }
      async function reload(){
        const rows=await docs.list(scope);
        if(scope!==docs.owner()||!popup.open)return;
        sync(rows);render();
      }
      query.oninput=filter.onchange=render;
      list.onclick=async e=>{
        const b=e.target.closest('[data-entry]');
        if(!b||b.disabled)return;
        b.disabled=true;
        try{await update(scope,b.dataset.entry,b.dataset.set);if(scope===docs.owner()&&popup.open)render();}
        catch(err){error.textContent=err.message;b.disabled=false;}
      };
      try{await reload();}catch(err){error.textContent=err.message;}
    }
    function defaultMessage(row,person,job){
      const first=String(person.name||row.client||row.invoice?.client||'').trim().split(/\s+/)[0];
      const hello=first?'Hi '+first+',\n\n':'Hello,\n\n';
      const work=job?.name?' for '+job.name:'';
      const body=docs.isReceipt(row)?'Thank you for your payment of '+money(row.amount)+work+'. I’ve attached your receipt for your records.':
        row.type==='invoice'?'I’ve attached your invoice'+work+'. If you have any questions about the balance or payment options, please let me know.':
        row.type==='change'?'I’ve attached the change order'+work+'. Please review the changes to the scope, cost and schedule and let me know if you have any questions.':
        'I’ve attached your estimate'+work+'. If you’d like to go over any details or discuss next steps, just reply to this email.';
      return hello+body+'\n\nThank you,\nPensacola Home Remodeling';
    }
    const gmailFrom='admin@pcolahome.com';
    const gmailOrigin=location.origin==='http://127.0.0.1:8786';
    let googleLoad,session;
    const connected=scope=>session?.scope===scope&&Date.now()<session.until;
    OpsStore.on(()=>{if(session&&session.scope!==docs.owner())session=null;});
    function loadGoogle(){
      if(window.google?.accounts?.oauth2)return Promise.resolve();
      if(!googleLoad)googleLoad=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='https://accounts.google.com/gsi/client';
        script.onload=()=>resolve();
        script.onerror=()=>{googleLoad=null;script.remove();reject(Error('Google sign-in could not load. Check your connection and reopen Send.'));};
        document.head.append(script);
      });
      return googleLoad;
    }
    function connectGoogle(scope,valid){
      return new Promise((resolve,reject)=>{
        const sendScope='https://www.googleapis.com/auth/gmail.send';
        let active=true;
        const fail=message=>{active=false;clearTimeout(timer);reject(Error(message));};
        const timer=setTimeout(()=>fail('Google sign-in timed out. Try again.'),120000);
        const auth=window.google.accounts.oauth2.initTokenClient({
          client_id:'950145063726-69da1de4lbj8p0esnmba62bb48kkd549.apps.googleusercontent.com',
          scope:sendScope+' https://www.googleapis.com/auth/userinfo.email',
          login_hint:gmailFrom,include_granted_scopes:false,prompt:'',
          error_callback:()=>fail('Google sign-in was closed or blocked. Allow pop-ups and try again.'),
          callback:async result=>{
            if(!active)return;
            if(!result.access_token||!result.scope?.split(' ').includes(sendScope))return fail('Gmail sending permission was not granted.');
            try{
              const response=await fetch('https://www.googleapis.com/oauth2/v2/userinfo',{headers:{Authorization:'Bearer '+result.access_token},cache:'no-store'});
              const user=await response.json();
              if(!response.ok||!user.verified_email||user.email?.toLowerCase()!==gmailFrom)return fail('Choose '+gmailFrom+' and allow email identity verification.');
              if(!active||!valid())return fail('Reopen Send in the current Hub account.');
              session={scope,token:result.access_token,until:Date.now()+1000*(Number(result.expires_in)-60)};
              clearTimeout(timer);active=false;resolve();
            }catch{fail('Could not verify the Gmail sender. Try connecting again.');}
          }
        });
        auth.requestAccessToken();
      });
    }
    async function sendGoogle(scope,valid,to,subject,message,attachments,cc){
      const mail=await emailDraft(to,subject,message,attachments,true,cc);
      if(mail.size>35000000)throw Error('Reduce the PDF size before sending.');
      if(!valid()||!connected(scope))throw Error('Reconnect Gmail before sending.');
      let response;
      try{
        response=await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media',{
          method:'POST',headers:{Authorization:'Bearer '+session.token,'Content-Type':'message/rfc822'},body:mail,
          signal:AbortSignal.timeout(90000),redirect:'error'
        });
        if(response.ok){
          const result=await response.json();
          if(result.id)return result.id;
        }
      }catch{}
      if(response?.status===401){session=null;throw Error('Gmail authorization expired. Reconnect to send.');}
      if(response?.status>=400&&response.status<500)throw Error('Gmail declined the email ('+response.status+'). Check the address, attachment size and sending permissions.');
      throw Object.assign(Error('Send status unknown. Check Gmail Sent before trying again.'),{uncertain:true});
    }
    async function emailDraft(email,subject,body,attachments,direct=false,cc=''){
      const boundary='hub-'+crypto.randomUUID();
      const encode=bytes=>{
        let bin='';
        for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
        return btoa(bin);
      };
      const utf=value=>encode(new TextEncoder().encode(value));
      const lines=bytes=>bytes.match(/.{1,76}/g)?.join('\r\n')||'';
      const words=Array.from(subject).reduce((a,c)=>{
        if(utf(a.at(-1)+c).length>56)a.push('');
        a[a.length-1]+=c;return a;
      },['']).map(s=>'=?UTF-8?B?'+utf(s)+'?=').join('\r\n ');
      const parts=[direct?'From: Pensacola Home Remodeling <'+gmailFrom+'>':'X-Unsent: 1','To: '+email,...(cc?['Cc: '+cc]:[]),'Subject: '+words,'MIME-Version: 1.0',
        'Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,
        'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',lines(utf(body))];
      for(const file of attachments){
        const name=file.name.replace(/[^\w .#-]/g,'_');
        parts.push('--'+boundary,'Content-Type: application/pdf; name="'+name+'"','Content-Transfer-Encoding: base64',
          'Content-Disposition: attachment; filename="'+name+'"','',lines(encode(new Uint8Array(await file.arrayBuffer()))));
      }
      parts.push('--'+boundary+'--','');
      return new Blob([parts.join('\r\n')],{type:'message/rfc822'});
    }
    async function compose(row,scope=docs.owner()){
      if(OpsStore.isEnVitro)throw Error('Client messaging requires the owner.');
      if(scope!==docs.owner()||!types[row.type]||(row.type==='invoice'&&row.status==='draft'))return;
      const person=isSolo(row)?{}:client(row),job=project(row),key=version(row),documentName=title(row);
      const info=row.invoice||row.parsed||row;
      const email=row.clientEmail||info.clientEmail||person.email||'';
      const phone=String(person.phone||info.clientPhone||'').replace(/^(\d{3})(\d{3})(\d{4})$/,'($1) $2-$3');
      const line=(channel,value)=>'<div class="bc-destination">'+
        '<label><input type="checkbox" name="'+channel+'" '+(channel==='email'?'checked':'')+'>'+channels[channel]+'</label>'+
        '<input aria-label="'+(channel==='email'?'Email address':'Mobile number')+'" type="'+(channel==='email'?'email':'tel')+'" name="'+channel+'To" value="'+escape(value)+'" placeholder="'+(channel==='email'?'Email address':'Mobile number')+'"></div>';
      const popup=scopedDialog(scope,row.type==='invoice'?sendLabel(row):'Send '+types[row.type].toLowerCase(),
        '<form class="bc-compose"><div class="bc-notice-meta"><strong>'+escape(person.name||info.client||'')+'</strong><span>'+escape(documentName)+'</span></div>'+
        '<div class="bc-write"><div class="bc-recipients">'+line('email',email)+line('sms',phone)+'</div>'+
        '<label class="bc-cc">Cc<input type="email" multiple name="copies" maxlength="500" placeholder="Optional · separate addresses with commas"></label>'+
        '<label class="bc-subject">Subject<input name="subject" maxlength="145" value="'+escape(documentName+' · Pensacola Home Remodeling')+'"></label>'+
        '<label class="bc-body">Message<textarea name="message" maxlength="1600" rows="6" required>'+escape(defaultMessage(row,person,job))+'</textarea></label></div>'+
        '<aside class="bc-delivery"><div class="bc-attachment"><span>Preparing PDF…</span><button type="button" data-get-file disabled>Download PDF</button></div>'+
        '<details data-more><summary style="cursor:pointer;padding:8px 0">Add PDFs to email</summary><input type="file" name="extra" multiple accept=".pdf,application/pdf" aria-label="Additional PDFs" style="max-width:100%"><small style="display:block;overflow-wrap:anywhere" data-names></small></details><div class="bc-channel" data-channel="email"></div><div class="bc-channel" data-channel="sms"></div></aside>'+
        '<p role="alert"></p><div class="bc-notice-bottom"><small>Review the recipients, message and PDF before sending.</small><button type="button" data-done>Close</button></div></form>');
      const form=popup.querySelector('form'),inputs=form.elements,alert=form.querySelector('[role=alert]');
      const pickup=form.querySelector('[data-get-file]'),pending=new Map(),sent=new Set(),files={};
      const get=k=>inputs.namedItem(k);
      const action=(k,t)=>'<button type="button" data-via="'+k+'">'+t+'</button>';
      const button=(k,t)=>'<button type="button" data-mark="'+k+'">'+t+'</button>';
      let busy=false,ready=false,uncertain=false,delivered=false;
      form.onsubmit=e=>e.preventDefault();
      if(gmailOrigin)loadGoogle().then(()=>{ready=true;if(valid())render();}).catch(err=>{alert.textContent=err.message;});
      get('extra').onchange=()=>{form.querySelector('[data-names]').textContent=Array.from(get('extra').files,f=>f.name).join(' · ');};
      form.querySelector('[data-done]').onclick=()=>popup.close();
      const valid=()=>popup.open&&scope===docs.owner();
      function render(){
        for(const el of form.querySelectorAll('.bc-subject,.bc-cc,[data-more]'))el.hidden=!get('email').checked;
        const locked=busy||pending.has('email')||sent.has('email')||uncertain;
        get('copies').readOnly=locked;get('extra').disabled=locked;
        form.querySelector('[data-done]').disabled=busy;
        popup.oncancel=e=>{if(busy)e.preventDefault();};
        const online=connected(scope);
        for(const k of Object.keys(channels)){
          const channel=form.querySelector('[data-channel="'+k+'"]'),active=get(k).checked,n=pending.get(k);
          const file=k==='sms'?files.phone:files.pdf;
          channel.hidden=!active;
          get(k+'To').disabled=busy||!active||sent.has(k)||!!n;
          if(!active)continue;
          const last=records.get(key)?.find(a=>a.channel===k&&a.status==='sent');
          const status=last?'Last sent '+stamp(last.sentAt):'';
          const share=k==='sms'&&file&&navigator.share&&navigator.canShare?.({files:[file]});
          const launch=k==='email'?(gmailOrigin?(online?action('direct','Send with Gmail'):action('connect','Connect Gmail')):action('gmail','Open Gmail'))+action('eml','Draft with PDF'):action('sms','Open Messages');
          const hint=k==='email'?(uncertain?'Check Gmail Sent before retrying.':delivered?'Sent from '+gmailFrom:gmailOrigin?(online?'From '+gmailFrom+' · PDFs attached automatically.':'Connect '+gmailFrom+'. Connecting won’t send anything.'):'Open Gmail requires manual attachments. The draft includes PDFs.'):'Attach the PDF in Messages.';
          channel.innerHTML='<div class="bc-log-line"><strong>'+channels[k]+'</strong><small>'+escape(sent.has(k)?(k==='email'&&delivered?'Sent via Gmail':'Marked sent'):n?'Awaiting confirmation':status)+'</small></div>'+
            (sent.has(k)?'':n?'<div class="bc-log-line">'+button('discard','Not sent')+button('sent','Mark '+channels[k].toLowerCase()+' sent')+'</div>':
             '<div class="bc-handoff">'+launch+(share?action('share','Share PDF'):'')+'</div><small>'+hint+'</small>');
          for(const b of channel.querySelectorAll('[data-via]'))b.disabled=busy||(b.dataset.via==='connect'?!ready:!file)||(k==='email'&&uncertain);
        }
        const selected=get('email').checked||get('sms').checked;
        if(!selected)alert.textContent='Select email, text, or both.';
        for(const k of ['email','sms'])get(k).disabled=busy||pending.has(k)||sent.has(k);
        get('message').readOnly=busy;
        get('subject').readOnly=busy||pending.has('email')||sent.has('email');
      }
      form.onchange=e=>{if(e.target.type==='checkbox'){alert.textContent='';render();}};
      pickup.onclick=()=>{if(valid()&&files.pdf)docs.download(files.pdf,files.pdf.name);};
      form.addEventListener('click',async e=>{
        const b=e.target.closest('[data-via],[data-mark]');
        if(!b||busy||!valid())return;
        const k=b.closest('[data-channel]').dataset.channel;
        if(!get(k).checked||sent.has(k))return;
        alert.textContent='';
        if(b.dataset.mark){
          busy=true;b.disabled=true;
          try{
            const n=pending.get(k);
            if(!n)return;
            await update(scope,n.id,b.dataset.mark);
            if(b.dataset.mark==='sent')sent.add(k);
            pending.delete(k);
            if(['email','sms'].every(c=>!get(c).checked||sent.has(c))){
              form.querySelector('.bc-notice-bottom small').textContent='Saved in Notifications.';
              form.querySelector('[data-done]').textContent='Done';
            }
          }catch(err){alert.textContent=err.message;}
          finally{busy=false;render();}
          return;
        }
        if(pending.has(k)||k==='email'&&uncertain)return;
        if(b.dataset.via==='connect'){
          busy=true;render();
          try{await connectGoogle(scope,valid);}catch(err){alert.textContent=err.message;}
          finally{busy=false;render();}
          return;
        }
        const cc=k==='email'?get('copies').value.trim():'';
        if(cc&&!get('copies').checkValidity()){alert.textContent='Separate valid Cc addresses with commas.';get('copies').focus();return;}
        const destination=get(k+'To').value.trim(),subject=get('subject').value.trim(),message=get('message').value.trim();
        const tel=destination.replace(/[^\d+]/g,'');
        if(!destination||!get(k+'To').checkValidity()||(k==='sms'&&(!/^\+?[0-9]{7,15}$/.test(tel)||/[^\d+ .()-]/.test(destination)))){
          alert.textContent=k==='email'?'Enter a valid email address.':'Enter a valid mobile number.';
          get(k+'To').focus();return;
        }
        if(!message){alert.textContent='Add a message.';get('message').focus();return;}
        if(k==='email'&&!subject){alert.textContent='Add an email subject.';get('subject').focus();return;}
        busy=true;render();
        const file=k==='sms'?files.phone:files.pdf,via=b.dataset.via;
        try{
          if(!file)throw Error('The PDF is not ready.');
          const attachments=[file,...(k==='email'?get('extra').files:[])];
          if(k==='email'&&attachments.reduce((s,f)=>s+f.size,0)>25000000)throw Error('Keep combined attachments under 25 MB.');
          if(via==='direct'){
            if(!connected(scope))throw Error('Reconnect Gmail to send.');
            for(const f of attachments)if(!(await f.slice(0,1024).text()).includes('%PDF-'))throw Error('Choose valid PDF files.');
            if(!valid())return;
            alert.textContent='Sending with Gmail…';
            const gmailId=await sendGoogle(scope,valid,destination,subject,message,attachments,cc);
            sent.add(k);delivered=true;
            alert.textContent='Sent via Gmail to '+destination+(cc?' · Cc '+cc:'');
            form.querySelector('.bc-notice-bottom small').textContent='Gmail accepted the message.';
            form.querySelector('[data-done]').textContent='Done';
            try{
              const now=new Date().toISOString();
              await log(scope,(_,put)=>put({id:crypto.randomUUID(),type:'notification',key,documentId:row.id,document:documentName,
                projectId:projectId(row),project:job?.name||info.project||'',client:person.name||info.client||'',
                created:now,sentAt:now,channel:k,via,destination,cc,message,subject,status:'sent',gmailId,attachments:attachments.map(f=>f.name)}));
            }catch{alert.textContent='Sent via Gmail. Hub history could not be saved. Do not resend.';}
            return;
          }else if(via==='gmail'){
            const gmail=new URL('https://mail.google.com/mail/');
            gmail.search=new URLSearchParams({view:'cm',fs:'1',to:destination,cc,su:subject,body:message}).toString();
            const tab=window.open('about:blank','_blank');
            if(!tab)throw Error('Allow pop-ups to open Gmail, or choose Draft with PDF.');
            tab.opener=null;tab.location.replace(gmail.href);
          }else if(via==='sms'){
            const separator=/iPhone|iPad|iPod/.test(navigator.userAgent)?'&':'?';
            location.href='sms:'+tel+separator+'body='+encodeURIComponent(message);
          }else if(via==='eml'){
            const draft=await emailDraft(destination,subject,message,attachments,false,cc);
            if(!valid())return;
            docs.download(draft,file.name.replace(/\.pdf$/i,'')+'.eml');
          }else if(via==='share'){
            await navigator.share({files:[file],title:subject,text:message});
          }else return;
          const n={id:crypto.randomUUID(),type:'notification',key,documentId:row.id,document:documentName,
            projectId:projectId(row),project:job?.name||info.project||'',client:person.name||info.client||'',
            created:new Date().toISOString(),channel:k,via,destination,cc,message,subject:k==='email'?subject:'',status:'prepared'};
          await log(scope,(rows,put)=>put(n));
          pending.set(k,n);
        }catch(err){if(err.uncertain)uncertain=true;if(err.name!=='AbortError')alert.textContent=err.message;}
        finally{busy=false;render();}
      });
      render();
      try{
        const blob=await docs.sourceBlob(row);
        if(!valid())return;
        files.pdf=new File([blob],filename(row),{type:'application/pdf'});
        files.phone=docs.isReceipt(row)?new File([await docs.receiptPdf(row,'phone')],filename(row),{type:'application/pdf'}):files.pdf;
        if(!valid())return;
        form.querySelector('.bc-attachment span').textContent=files.pdf.name;
        pickup.disabled=false;render();
      }catch(err){alert.textContent=err.message;form.querySelector('.bc-attachment span').textContent='PDF unavailable';}
    }
    document.addEventListener('click',async event=>{
      const b=event.target.closest('[data-notifications],[data-notice-key],[data-send-client],[data-quick-pdf]');
      if(!b||b.disabled)return;
      const scope=docs.owner();
      if(b.hasAttribute('data-notifications')||b.hasAttribute('data-notice-key'))return history(b.dataset.noticeKey);
      b.disabled=true;
      try{
        const row=await resolve(b,scope);
        if(scope!==docs.owner()||!b.isConnected)return;
        if(b.hasAttribute('data-send-client'))return compose(row,scope);
        const pdf=await docs.sourceBlob(row);
        if(scope===docs.owner())docs.download(pdf,filename(row));
      }catch(err){
        const errDialog=modal('Document unavailable','<p>'+escape(err.message)+'</p><button>Close</button>');
        errDialog.querySelector('button').onclick=()=>errDialog.close();
      }finally{b.disabled=false;}
    });
    return {sync,controls,change,compose,history,version,viewChange:id=>{
      const c=OpsStore.data.change_orders.find(x=>x.id===id);
      if(!c)throw Error('Reopen this change order.');
      return document.createElement('hub-job-docs').preview(change(c));
    },delivery:key=>describe(key)[1],sentBefore:id=>account===docs.owner()&&activity.some(n=>n.documentId===id&&n.status==='sent')};
  })();

  // Operations shares the invoice ledger, PDFs and delivery log with projects.
  const isSolo=r=>!!(r.standalone||r.invoice?.standalone)&&!r.projectId&&!r.invoice?.projectId;
  const billLabel=r=>r.type==='invoice'?'Invoice #'+r.number:'Receipt # '+r.number;
  const btn=(act,label,id='')=>`<button type="button" data-book="${act}" data-id="${escape(id)}">${escape(label)}</button>`;
  const fmtDay=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
  const openBill=r=>r.type==='invoice'&&['issued','partial'].includes(r.status)&&docs.balance(r)>0;
  const methods=['Check','Cash','Venmo','Cash App','PayPal','Card','Bank transfer','Other'];
  const methodsField=()=>'<label>Payment method<select name="method">'+methods.map(m=>'<option>'+m+'</option>').join('')+'</select></label>';
  function billWindow(title,scope,content){
    const el=modal(title,content+'<p role="alert"></p>');
    el.dataset.noticeOwner=scope;
    el.classList.add('ops-billing');
    const guard=()=>{if(scope!==docs.owner())el.close();};
    const off=OpsStore.on(guard);
    el.addEventListener('close',off,{once:true});
    return el;
  }
  function bookRecords(rows){
    const ids=new Set(OpsStore.data.projects.map(p=>p.id));
    return rows.filter(r=>((r.type==='invoice'&&r.status!=='draft')||r.type==='receipt')&&
      (isSolo(r)||ids.has(r.projectId||r.invoice?.projectId))).sort((a,b)=>String(b.created).localeCompare(String(a.created)));
  }
  function summary(r){
    if(r.type==='receipt')return [r.method,r.invoice?.number?'Invoice '+r.invoice.number:r.purpose].filter(Boolean).join(' · ');
    return (r.changeId?'Change order · ':'')+(docs.balance(r)?money(docs.balance(r))+' due':'Paid')+(r.creditApplied?' · Credit '+money(r.creditApplied):'');
  }
  async function book(mode='all',id='',workspace=null){
    const scope=docs.owner(),rows=bookRecords(await docs.list(scope));
    if(scope!==docs.owner())return;
    const row=rows.find(r=>r.id===id);
    if(id&&!row)throw Error('This record is no longer available.');
    if(mode==='invoice'||mode==='receipt')return composeBill(mode,scope,rows,row,workspace);
    const filters=`<div class="book-filters"><input type="search" aria-label="Find a document" placeholder="Client, number or project">
      <select aria-label="Document type"><option value="">All documents</option><option value="open">Unpaid invoices</option><option value="invoice">Invoices</option><option value="receipt">Receipts</option></select>
      <select aria-label="Billing source"><option value="">All work</option><option value="solo">No project</option><option value="job">Projects</option><option value="change">Change orders</option></select></div>`;
    const el=billWindow('Invoices & receipts',scope,
      `<div class="book-actions">${btn('invoice','+ Invoice')+btn('receipt','+ Receipt')+btn('close','Close')}</div>
      <section data-index>${filters}<div class="book-list"></div></section><section data-detail hidden></section>`);
    const list=el.querySelector('.book-list'),index=el.querySelector('[data-index]'),detail=el.querySelector('[data-detail]');
    const [query,type,source]=index.querySelectorAll('input,select');
    if(mode==='solo')source.value='solo';
    if(mode==='invoices'||mode==='receipts')type.value=mode.slice(0,-1);
    function draw(){
      const q=query.value.toLowerCase().trim();
      list.innerHTML=rows.filter(r=>{
        const info=r.invoice||r;
        return (!type.value||(type.value==='open'?openBill(r):type.value===r.type))&&
          (!source.value||(source.value==='change'?info.changeId:source.value==='solo'?isSolo(r):!isSolo(r)))&&
          [billLabel(r),info.client,info.number,info.project,r.purpose].join(' ').toLowerCase().includes(q);
      }).map(r=>{
        const info=r.invoice||r;
        return `<button type="button" class="book-record" data-book="show" data-id="${escape(r.id)}">
          <span><strong>${escape(info.client)}</strong><small>${escape(info.project||'No project')}</small></span>
          <span>${escape(billLabel(r))}<small>${escape(fmtDay(r.date))}</small></span>
          <span><strong>${money(r.type==='invoice'?docs.total(r):r.amount)}</strong><small>${escape(summary(r))}</small></span></button>`;
      }).join('')||'<p>No matching invoices or receipts.</p>';
    }
    function show(r){
      if(!r)return;
      const inv=r.invoice||r,linked=rows.filter(x=>r.type==='invoice'?x.invoiceId===r.id:x.id===r.invoiceId);
      index.hidden=true;detail.hidden=false;
      detail.innerHTML=`<div class="book-actions">${btn('back','‹ All documents')}${openBill(r)?btn('receipt','Record payment',r.id):''}
        ${btn('view','View & print',r.id)}${HubNotices.controls(r)}</div>
        <div class="book-meta"><div><strong>${escape(inv.client)}</strong><small>${escape([inv.project||'No project',summary(r)].join(' · '))}</small></div>
        <div><strong>${escape(billLabel(r))}</strong><small>${escape(fmtDay(r.date))}</small></div></div>
        ${linked.length?'<div class="book-links">'+linked.map(x=>btn('show',billLabel(x),x.id)).join('')+'</div>':''}`;
      detail.append(docs.sheetFor(r,scope,billLabel(r)));el.scrollTop=0;
    }
    index.oninput=draw;draw();if(row)show(row);
    el.onclick=async e=>{
      const b=e.target.closest('[data-book]');if(!b||scope!==docs.owner()||b.disabled)return;
      const action=b.dataset.book,target=rows.find(r=>r.id===b.dataset.id);
      if(action==='close')return el.close();
      if(action==='show')return show(target);
      if(action==='back'){detail.replaceChildren();detail.hidden=true;index.hidden=false;query.focus();return;}
      b.disabled=true;
      try{
        if(action==='view')await document.createElement('hub-job-docs').preview(target);
        else{await book(action,b.dataset.id);el.close();}
      }catch(err){el.querySelector('[role=alert]').textContent=err.message;}
      finally{b.disabled=false;}
    };
  }

  function composeBill(mode,scope,rows,linked,workspace){
    const pay=mode==='receipt',token=crypto.randomUUID();
    const clients=OpsStore.data.clients.slice().sort((a,b)=>a.name.localeCompare(b.name));
    const open=rows.filter(openBill);
    if(linked&&!open.includes(linked))throw Error('This invoice has no remaining balance.');
    const option=(key,label)=>`<option value="${escape(key)}">${escape(label)}</option>`;
    const contact=`<fieldset class="book-contact">
      <label>Client<select name="saved">${option('','One-time client')+clients.map(c=>option(c.id,c.name+(c.address?' · '+c.address.split('\n')[0]:''))).join('')}</select></label>
      ${field('client','Client name','','text',true)}${field('email','Email','','email')}${field('phone','Phone','','tel')}
      <label class="book-wide">Address<textarea name="address" rows="2"></textarea></label></fieldset>`;
    const line=(name='',amount='')=>`<div class="charge-row">${field('description','Description',name,'text',true)}${field('charge','Amount ($)',amount,'number',true)}<button type="button" data-line-remove aria-label="Remove item">×</button></div>`;
    const invoiceFields=`<div class="book-fields">${field('date','Invoice date',today(),'date',true)}${field('due','Due date',today(),'date')}</div>
      <div class="charge-list">${line()}</div><div class="charge-total"><button type="button" data-line-add>+ Item</button><output aria-live="polite"></output></div>
      <details><summary>Tax, discount & notes</summary><div class="book-fields">${field('tax','Tax ($)','','number')}${field('discount','Discount ($)','','number')}
      <label class="book-wide">Notes<textarea name="note" rows="2"></textarea></label></div></details>`;
    const paymentFields=`<div class="book-fields">
      <div class="book-wide">${field('purpose','Payment for','','text',true)}</div>
      ${field('amount','Amount received ($)','','number',true)}${field('date','Payment date',today(),'date',true)}
      ${methodsField()}${field('reference','Check number or reference')}</div>`;
    const select=`<label>Apply payment to<select name="bill">${option('','No invoice · New receipt')+open.map(r=>option(r.id,[r.client,'#'+r.number,money(docs.balance(r))+' due',r.project].filter(Boolean).join(' · '))).join('')}</select></label>`;
    const el=billWindow(pay?'New receipt':'New invoice',scope,
      `<form>${pay?select:''}${contact}${pay?paymentFields:invoiceFields}
      <p role="alert"></p><footer>${btn('cancel','Cancel')}<button type="submit">${pay?'Save payment & view receipt':'Generate Invoice'}</button></footer></form>`);
    const form=el.querySelector('form'),f=form.elements,submit=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');
    const pick=()=>open.find(x=>x.id===f.bill?.value);
    f.saved.onchange=()=>{
      const c=clients.find(c=>c.id===f.saved.value)||{};
      f.client.value=c.name||'';f.address.value=c.address||'';f.email.value=c.email||'';f.phone.value=c.phone||'';
    };
    if(pay){
      f.date.max=today();f.bill.value=linked?.id||'';
      f.bill.onchange=()=>{
        const inv=pick(),box=form.querySelector('fieldset');
        box.hidden=box.disabled=!!inv;
        f.purpose.value=inv?.items[0]?.description||'';
        f.amount.value=inv?dollars(docs.balance(inv)):'';
        f.amount.max=inv?dollars(docs.balance(inv)):'';
        f.amount.min='0.01';
      };
      f.bill.onchange();
    }else{
      const update=()=>{
        const remove=form.querySelectorAll('[data-line-remove]');
        remove.forEach(b=>b.disabled=remove.length===1);
        try{
          const n=[...form.querySelectorAll('[name=charge]')].reduce((s,x)=>s+docs.cents(x.value||'0'),0);
          form.querySelector('output').textContent='Total  '+money(n+docs.cents(f.tax.value||'0')-docs.cents(f.discount.value||'0'));
        }catch{form.querySelector('output').textContent='Check amounts';}
      };
      form.oninput=update;update();
      f.date.onchange=()=>{if(f.due.value&&f.due.value<f.date.value)f.due.value=f.date.value;};
      form.onclick=e=>{
        if(e.target.hasAttribute('data-line-add')){
          const list=form.querySelector('.charge-list');list.insertAdjacentHTML('beforeend',line());
          list.lastElementChild.querySelector('input').focus();update();
        }else if(e.target.hasAttribute('data-line-remove')){e.target.closest('.charge-row').remove();update();}
      };
    }
    const cancel=form.querySelector('[data-book=cancel]');
    cancel.onclick=()=>el.close();
    el.oncancel=e=>{if(submit.disabled)e.preventDefault();};
    form.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled||docs.owner()!==scope)return;
      submit.disabled=cancel.disabled=true;error.textContent='';
      const formData=new FormData(form),v=Object.fromEntries(formData),inv=pick();
      try{
        const person={clientId:v.saved||'',client:v.client?.trim(),clientDetails:v.address?.trim(),clientPhone:v.phone?.trim(),clientEmail:v.email?.trim(),seller:'Pensacola Home Remodeling LLC',standalone:true};
        if(!inv&&person.clientId&&!clients.some(c=>c.id===person.clientId&&c.name===person.client))person.clientId='';
        if(!inv&&!person.client)throw Error('Enter a client name.');
        let result;
        if(pay){
          if(!v.purpose.trim())throw Error('Enter what this payment covers.');
          if(!inv&&v.bill)throw Error('Reopen this invoice.');
          result=inv?await docs.pay(inv.id,{...v,token,expectedRevision:inv.revision},scope):await docs.directReceipt(scope,person,v,token);
        }else{
          const charges=formData.getAll('charge');
          const items=formData.getAll('description').map((s,i)=>({description:s.trim(),amount:docs.cents(charges[i])}));
          result=await docs.issueSolo(scope,{...person,items,date:v.date,due:v.due,documentNotes:v.note.trim(),tax:docs.cents(v.tax||'0'),discount:docs.cents(v.discount||'0')},token);
        }
        el.close();
        if(scope===docs.owner()){
          if(workspace?.isConnected)await docs.openBillingTab(workspace,pay?'receipts':'invoices',result.id);
          else await book('show',result.id);
        }
      }catch(err){
        if(!el.open){alert('Saved. Reopen Invoices & receipts to view the document.');return;}
        error.textContent=err.message;submit.disabled=cancel.disabled=false;
      }
    };
  }
  docs.book=book;

  let clientQuotes=[];
  let soloPaid=[],projectTotals=new Map(), scopeKey='', generation=0,outstanding=[],readFailed=false;
  async function sync() {
    const scope=docs.owner(), sequence=++generation;
    let rows;
    try{rows=await docs.list(scope);}
    catch(err){
      if(sequence===generation&&scope===docs.owner()&&!readFailed){
        readFailed=true;window.dispatchEvent(new Event('hub-project-billing-totals'));
      }
      throw err;
    }
    if(sequence!==generation || scope!==docs.owner())return;
    if(OpsStore.mode==='cloud'){
      const changes=rows.filter(r=>r.type==='projectChange'&&OpsStore.data.projects.some(p=>p.id===r.projectId));
      for(const key of ['change_orders','change_events'])OpsStore.data[key]=changes.filter(r=>r._table===key);
    }
    HubNotices.sync(rows);
    const quotes=rows.filter(r=>!r.deleted&&r.type==='estimate'&&r.native&&r.clientId&&!r.projectId)
      .map(r=>({id:r.id,clientId:r.clientId,number:r.number,date:r.date,project:r.project,decision:r.estimateDecision||'Pending',revision:r.revision,amount:HubEstimateBuilder.totals(r).total}))
      .sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const totals=new Map(),billingRows=new Map();
    for(const row of rows){
      if(row.type==='notification')continue;
      const id=row.projectId || row.invoice?.projectId;
      if(!id)continue;
      if(['estimate','invoice','receipt'].includes(row.type)){
        if(!billingRows.has(id))billingRows.set(id,[]);
        billingRows.get(id).push(row);
      }
      const item=totals.get(id)||{received:0};
      if(row.type==='material'){
        item.materialCount=(item.materialCount||0)+1;
        // The same integer cents and purchase flags as the Materials tab.
        for(const line of row.items||[]){
          if(!Number.isSafeInteger(line.amount))continue;
          item.materialBudget=(item.materialBudget??0)+line.amount;
          if(line.bought)item.materialBought=(item.materialBought??0)+line.amount;
        }
      }
      if(row.type==='jobCost')(item.costs??=[]).push(row);
      if(row.type==='projectChange')item.changes=(item.changes||0)+1;
      if(row.type==='estimate'){
        const amount=row.quoted??(row.native?HubEstimateBuilder.totals(row).total:row.parsed?.expected);
        (item.estimates??=[]).push({id:row.id,created:row.created,deliveryKey:HubNotices.version(row),decision:row.estimateDecision,number:row.reference||row.number||row.parsed?.reference||row.fileName,amount});
        if(row.native&&Number.isFinite(amount)&&!row.skipAutoTotal){
          item.nativeAmount=amount;item.nativeCount=(item.nativeCount||0)+1;
        }
      }
      if(row.type==='invoice'){
        item.invoiceCount=(item.invoiceCount||0)+1;
        if(row.status!=='draft')item.invoiced=(item.invoiced||0)+docs.total(row);
        if(row.changeId)(item.changeInvoices??=[]).push({id:row.changeId,invoiceId:row.id,number:row.number,balance:docs.balance(row)});
      }
      if(row.type==='receipt'){
        if(row.invoice?.changeId)(item.changeReceipts??=[]).push({id:row.invoice.changeId,receiptId:row.id,amount:row.amount});
        if(row.matchedManual)item.matchedManual=(item.matchedManual||0)+row.matchedManual;
        item.received+=row.amount;item.paymentCount=(item.paymentCount||0)+1;
        (item.collections??=[]).push({date:row.date,amount:row.amount});
      }
      if(row.type==='estimate' && !row.skipAutoTotal && Number.isFinite(row.quoted) && (!item.fallbackDate || row.created>item.fallbackDate)){
        item.fallback=row.quoted;
        item.fallbackDate=row.created;
      }
      if(row.type==='estimate' && row.useTotal && (!item.created || row.created>item.created)){
        item.total=row.quoted;item.created=row.created;
      }
      totals.set(id,item);
    }
    for(const [id,records] of billingRows)totals.get(id).checks=scheduledChecks(records);
    const nextBills=rows.filter(r=>r.type==='invoice'&&['issued','partial'].includes(r.status)).map(r=>({
      id:r.id,projectId:r.projectId,project:r.project,name:r.client,number:r.number,due:r.due,seller:r.seller,standalone:isSolo(r),balance:docs.balance(r)
    })).filter(r=>r.balance>0);
    const payments=rows.filter(r=>r.type==='receipt'&&isSolo(r)).map(r=>({id:r.id,name:r.invoice.client,date:r.date,amount:r.amount}));
    const changed=JSON.stringify(quotes)!==JSON.stringify(clientQuotes)||JSON.stringify(payments)!==JSON.stringify(soloPaid)||readFailed||scope!==scopeKey||JSON.stringify(nextBills)!==JSON.stringify(outstanding)||JSON.stringify([...totals])!==JSON.stringify([...projectTotals]);
    soloPaid=payments;outstanding=nextBills;readFailed=false;
    clientQuotes=quotes;projectTotals=totals;scopeKey=scope;
    if(changed||OpsStore.data.change_orders.length&&OpsStore.mode==='cloud')window.dispatchEvent(new Event('hub-project-billing-totals'));
    if(!changed)document.querySelectorAll('hub-job-docs').forEach(el=>el.draw(rows));
  }
  window.HubJobTotals=id=>scopeKey===docs.owner()?projectTotals.get(id):null;
  docs.projectSchedule=id=>scopeKey===docs.owner()&&!readFailed?
    (projectTotals.get(id)?.checks||[]).map(publicCheck):[];
  docs.clientQuotes=id=>scopeKey===docs.owner()&&!readFailed?clientQuotes.filter(q=>q.clientId===id):[];
  docs.linkQuote=async (scope,quote,job)=>{
    if(scope!==docs.owner()||job.client_id!==quote.clientId)throw Error('Choose a project for this client.');
    await docs.mutate(scope,(rows,put)=>{
      const r=rows.find(x=>x.type==='estimate'&&x.native&&!x.deleted&&x.id===quote.id);
      if(!r||r.clientId!==quote.clientId||r.projectId||r.revision!==quote.revision)throw Error('The estimate changed. Reopen the client.');
      if(rows.some(x=>!x.deleted&&x.type==='invoice'&&x.estimateId===r.id&&x.projectId&&x.projectId!==job.id))throw Error('An invoice already belongs to another project.');
      put({...r,projectId:job.id,parsed:{...r.parsed,projectId:job.id},revision:r.revision+1});
    });
    await sync();
  };
  docs.soloPayments=()=>scopeKey===docs.owner()&&!readFailed?soloPaid:[];
  window.HubOutstanding=()=>scopeKey===docs.owner()&&!readFailed?outstanding:null;
  window.addEventListener('hub-documents-changed',()=>sync().catch(console.error));
  OpsStore.on(()=>sync().catch(console.error));
  // Only linked, approved credits reduce the unbilled portion of an estimate.
  function credited(row){
    return OpsStore.data.change_orders.filter(c=>c.project_id===row.projectId&&c.billingEstimateId===row.id&&c.amount_cents<0&&!c.invoice_ref&&
      OpsStore.data.change_events.some(e=>e.change_id===c.id&&e.decision==='approved')).reduce((s,c)=>s-c.amount_cents,0);
  }
  function billedForEstimate(rows,estimateId){
    const invoices=new Set();
    let billed=0;
    for(const row of rows){
      if(!row.deleted && row.type==='invoice' && row.estimateId===estimateId && row.status!=='draft'){
        invoices.add(row.id);
        billed+=docs.total(row);
      }
    }
    // Receipts survive invoice removal. Only the unpaid portion becomes billable again.
    for(const row of rows){
      if(!row.deleted && row.type==='receipt' && row.invoice?.estimateId===estimateId && !invoices.has(row.invoiceId)){
        billed+=row.amount;
      }
    }
    return billed;
  }
  function estimatePrice(row){
    return row.native?HubEstimateBuilder.totals(row).total:row.quoted??row.parsed?.expected;
  }
  const estimateRef=row=>row.reference||row.number||row.parsed?.reference||'';
  // An estimate-linked receipt also reduces the amount available to invoice later.
  docs.paymentEstimates=(rows,projectId)=>rows
    .filter(r=>!r.deleted&&r.type==='estimate'&&r.projectId===projectId&&Number.isSafeInteger(estimatePrice(r))&&
      r.estimateDecision!=='Declined'&&r.status!=='declined'&&!rows.some(x=>!x.deleted&&x.type==='invoice'&&x.estimateId===r.id&&x.status==='draft'))
    .map(r=>({id:r.id,label:estimateRef(r)||r.fileName||'Estimate',available:estimatePrice(r)-credited(r)-billedForEstimate(rows,r.id)}))
    .filter(r=>r.available>0);

  // Older imported estimates keep the printed schedule in their notes. Only
  // prefill a milestone when the rows reconcile to the estimate to the cent.
  function printedDate(value){
    const us=String(value||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const iso=us?us[3]+'-'+us[1].padStart(2,'0')+'-'+us[2].padStart(2,'0'):value;
    return /^\d{4}-\d{2}-\d{2}$/.test(iso)&&Number.isFinite(Date.parse(iso))&&
      new Date(iso).toISOString().slice(0,10)===iso?iso:'';
  }
  function printedSchedule(notes,price,deposit){
    const lines=String(notes||'').trim().split(/\r?\n/);
    const start=lines.findIndex(line=>/^payment schedule\s*:?$/i.test(line.trim()));
    if(start<0)return [];
    const steps=[];
    let subtotal=0;
    for(const line of lines.slice(start+1)){
      if(!line.trim()||/^(milestone|payment|description)\s+(?:(?:due|date)\s+)?(?:amount|total)(?:\s+(?:due|date))?$/i.test(line.trim()))continue;
      const match=line.trim().match(/^([^$]+?)\s+\$\s*([\d,]+\.\d{2})(?:\s+(?:due\s+)?(\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4}))?$/i);
      if(!match||/^(?:sub\s*)?total\b|^balance due\b/i.test(match[1]))break;
      let amount;
      try{amount=docs.cents(match[2]);}catch{return [];}
      if(!amount)return [];
      const dated=match[1].match(/^(.*?)\s+(?:[-–—]\s*|due\s+)?(\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4})$/i);
      const due=printedDate(match[3]||dated?.[2]);
      steps.push({label:(dated&&due?dated[1]:match[1]).trim(),amount,due});
      subtotal+=amount;
      if(subtotal>price)return [];
    }
    const includesDown=steps.some(s=>/\bdeposit\b|down payment/i.test(s.label));
    if(includesDown&&deposit&&steps[0]?.amount!==deposit)return [];
    if(subtotal===price&&(!deposit||includesDown||steps[0]?.amount===deposit))return steps;
    return !includesDown&&subtotal+deposit===price?steps:[];
  }

  // One source for both the invoice dialog and the project payment schedule.
  // Native values are decimal dollar strings. All calculations below use cents.
  function estimateSteps(row,price){
    const schedule=row.schedule?.length?row.schedule:row.parsed?.schedule||[];
    const deposit=row.down??docs.cents(row.deposit||row.parsed?.deposit||'0');
    const steps=schedule.length?schedule.map(s=>({label:String(s.label||'').trim()||'Progress payment',
      due:printedDate(s.due||s.date),amount:docs.cents(s.amount||'0')})).filter(s=>s.amount>0):
      printedSchedule(row.parsed?.notes||row.text,price,deposit);
    const scheduled=steps.reduce((n,s)=>n+s.amount,0);
    if(deposit>0&&!steps.some(s=>/\bdeposit\b|down payment/i.test(s.label))&&
       !(steps[0]?.amount===deposit&&(scheduled>=price||/\binitial\b|\bupfront\b/i.test(steps[0].label)))&&
       deposit+scheduled<=price)steps.unshift({label:'Deposit',amount:deposit,due:''});
    return {steps,schedule};
  }

  function publicCheck({deliveryKey,...row}){
    return {...row,requested:!!deliveryKey&&HubNotices.delivery(deliveryKey)==='sent'};
  }
  // Only small, displayable values live in the project cache. Never retain
  // invoice blobs, client contacts or copies of the entire document ledger.
  function scheduledChecks(rows){
    const checks=[],actual=new Map(),payments=new Map();
    const byDate=(a,b)=>String(a.created||a.date||'').localeCompare(String(b.created||b.date||''))||
      Number(!!a.manualPayment)-Number(!!b.manualPayment)||
      (a.paymentSequence||0)-(b.paymentSequence||0)||String(a.id).localeCompare(String(b.id));
    const active=rows.filter(r=>!r.deleted).sort(byDate);
    const estimates=active.filter(r=>r.type==='estimate'&&r.estimateDecision!=='Declined'&&r.status!=='declined');
    const estimate=estimates.filter(r=>r.useTotal).at(-1)||
      estimates.filter(r=>r.estimateDecision==='Approved'||r.status==='approved').at(-1)||
      estimates.filter(r=>!r.skipAutoTotal).at(-1)||estimates.at(-1);
    const check=(key,label,amount,due,estimateId)=>({key,label,amount,due,estimateId:estimateId||'',
      invoiceId:'',invoiceNumber:'',invoiceBalance:0,deliveryKey:'',invoiced:0,paid:0,paidDate:'',receiptId:'',evidence:''});
    if(estimate){
      const price=estimatePrice(estimate);
      let left=Number.isSafeInteger(price)?price-credited(estimate):0;
      if(left>0){
        let steps=[];
        try{steps=estimateSteps(estimate,price).steps;}catch{ /* Invalid imported terms cannot safely prefill a payment. */ }
        for(const [index,step] of steps.entries()){
          if(left<=0)break;
          const amount=Math.min(left,step.amount);
          checks.push(check('estimate:'+estimate.id+':'+index,step.label,amount,step.due,estimate.id));
          left-=amount;
        }
      }
    }
    const planned=checks.slice();
    // A hand-entered forecast can be only partly invoiced. Keep its original
    // identity and face amount so it does not turn into two unrelated checks.
    for(const r of active){
      if(r.type!=='receipt'&&(r.type!=='invoice'||r.status==='draft'))continue;
      const source=r.checkSource||r.invoice?.checkSource;
      if(!source||!Number.isSafeInteger(source.amount)||source.amount<=0||
         !/^(?:remainder$|dashboard:)/.test(source.key)||checks.some(c=>c.key===source.key))continue;
      checks.push(check(source.key,source.label,source.amount,printedDate(source.due),r.estimateId||r.invoice?.estimateId));
    }
    const bills=new Map(active.filter(r=>r.type==='invoice'&&r.status!=='draft').map(r=>[r.id,r]));
    for(const r of active)if(r.type==='receipt'&&bills.has(r.invoiceId)){
      if(!payments.has(r.invoiceId))payments.set(r.invoiceId,[]);
      payments.get(r.invoiceId).push(r);
    }
    // Allocate each cent once. A paid invoice and the receipt it generated
    // describe the same collection. Unlinked receipts survive invoice removal.
    function allocate(bill,receipt,amount,paid){
      if(!Number.isSafeInteger(amount)||amount<=0)return;
      const source=bill||receipt.invoice||{};
      const key=receipt?.checkKey||source.checkKey;
      const target=checks.find(c=>c.key===key&&c.amount>c.invoiced);
      const order=target?[target,...planned.filter(c=>c!==target)]:
        key==='remainder'||source.changeId||source.estimateId&&source.estimateId!==estimate?.id?[]:planned;
      function apply(c,n){
        c.invoiced+=n;
        if(paid){
          c.paid+=n;
          const day=receipt?.date||'';
          if(day>c.paidDate)c.paidDate=day;
          if(receipt){
            c.receiptId=receipt.id;
            (c.receiptIds??=[]).push(receipt.id);
          }
          c.evidence+=(receipt?.id||bill.id)+'@'+n+';';
        }
        // Preserve the individual invoice allocations for the Payments view.
        // The check's primary invoice can change after a partial payment.
        if(bill&&!paid)(c.openBills??=[]).push({id:bill.id,amount:n,
          label:bill.items?.length===1?bill.items[0].description||'':''});
        if(bill&&paid&&!receipt)c.paidBillId=bill.id;
        if(bill&&(!c.invoiceId||(!paid&&!c.invoiceBalance))){
          c.invoiceId=bill.id;
          c.invoiceNumber=bill.number||'';
          c.deliveryKey=HubNotices.version(bill);
          if(!c.due)c.due=bill.due||'';
        }
        if(!paid&&c.invoiceId===bill.id)c.invoiceBalance+=n;
      }
      for(const c of order){
        const n=Math.min(amount,c.amount-c.invoiced);
        if(n>0)apply(c,n);
        amount-=n;
        if(!amount)return;
      }
      const id=bill?'invoice:'+bill.id:'receipt:'+receipt.id;
      if(!actual.has(id)){
        const label=bill?.items?.length===1&&bill.items[0].description||
          receipt?.purpose||(bill?'Invoice #'+bill.number:'Payment');
        const extra=check(id,label,0,bill?.due||'',source.estimateId);
        actual.set(id,extra);checks.push(extra);
      }
      const extra=actual.get(id);
      extra.amount+=amount;apply(extra,amount);
    }
    for(const row of active){
      // Issuing a paid copy later must not move an earlier payment to a different check.
      if(row.type==='receipt'){
        const linked=bills.get(row.invoiceId);
        if(!linked||linked.paymentReceiptId===row.id)allocate(linked||null,row,row.amount,true);
      }
      if(!bills.has(row.id))continue;
      const receipts=payments.get(row.id)||[];
      let collected=0;
      for(const r of receipts){
        if(row.paymentReceiptId!==r.id)allocate(row,r,r.amount,true);
        collected+=r.amount;
      }
      allocate(row,null,(row.paid||0)-collected,true);
      allocate(row,null,docs.total(row)-(row.creditApplied||0)-Math.max(row.paid||0,collected),false);
    }
    return checks;
  }

  function invoicePlan(rows,row,match=false){
    const price=estimatePrice(row),credit=credited(row),total=price-credit;
    const billed=billedForEstimate(rows,row.id);
    const figures=window.OpsWidgets.projectTotals(row.projectId);
    // Invoices reserve their full issued amount. Do not bill a paid deposit or
    // the unpaid part of an earlier invoice a second time.
    let available=total-billed;
    if(!match&&figures.remaining!=null&&
        (row.useTotal||figures.total===total||rows.filter(x=>!x.deleted&&x.type==='estimate'&&x.projectId===row.projectId).length===1)){
      const outstanding=rows.filter(x=>!x.deleted&&x.projectId===row.projectId&&openBill(x))
        .reduce((sum,x)=>sum+docs.balance(x),0);
      available=Math.min(available,figures.remaining-outstanding);
    }
    available=Math.max(0,available);
    const {steps,schedule}=estimateSteps(row,price);
    let covered=total-available,milestone=null;
    for(const step of steps){
      if(covered>=step.amount){covered-=step.amount;continue;}
      milestone={...step,amount:Math.min(available,step.amount-covered),partial:covered>0};
      break;
    }
    return {price,credit,total,billed,available,milestone,schedule};
  }
  // An estimate can be linked after its invoice draft was saved. The project
  // view omits unassigned invoices, so check the owner's full ledger as well.
  function unassignedDraft(rows,estimate,project){
    const bills=rows.filter(r=>!r.deleted&&r.type==='invoice'&&r.estimateId===estimate.id);
    const draft=bills.find(r=>r.status==='draft');
    if(!draft)return null;
    if(bills.length!==1||!estimate.native||estimate.projectId!==project.id||
        estimate.clientId!==project.client_id||draft.clientId!==project.client_id||
        draft.projectId||draft.standalone||draft.paid||draft.issued||draft.creditApplied||
        !draft.number||!Number.isSafeInteger(draft.revision)||
        rows.some(r=>!r.deleted&&r.type==='receipt'&&r.invoiceId===draft.id))
      throw Error('This estimate already has a draft. Review it in Billing → Invoices before generating another invoice.');
    return draft;
  }
  function invoiceSources(rows,id){
    return docs.paymentEstimates(rows,id).map(option=>({...option,
      available:invoicePlan(rows,rows.find(r=>r.id===option.id)).available})).filter(option=>option.available>0);
  }
  function invoiceChoices(plan){
    const m=plan.milestone;
    const option=(key,title,hint,selected)=>'<label><input type="radio" name="billingMode" value="'+key+'" '+(selected?'checked':'')+' required>'+
      '<span><b>'+title+'</b><small>'+escape(hint)+'</small></span></label>';
    return '<fieldset class="invoice-modes"><legend>What do you want to invoice?</legend>'+
      (plan.forCheck?'':option('remaining','Remaining balance',money(plan.available),!m))+
      option('milestone','Next milestone payment',m?m.label+' · '+money(m.amount):'Enter milestone details',!!m)+
      option('custom','Custom amount','Enter an amount',false)+'</fieldset>';
  }
  function configureInvoice(dialog,plan){
    const form=dialog.querySelector('form'),f=form.elements;
    const m=plan.milestone,custom={},output=form.querySelector('[data-after-invoice]');
    let last,autoDue=f.due.value;
    function change(){
      const mode=f.billingMode.value;
      if(last)custom[last]={amount:f.amount.value,label:f.label.value};
      const next=mode==='milestone'&&m;
      const preset=mode==='remaining'?{amount:dollars(plan.available),label:plan.available===plan.total?'Project work':'Remaining balance'}:
        next?{amount:dollars(m.amount),label:m.label}:{amount:'',label:mode==='custom'?'Progress payment':''};
      f.amount.readOnly=mode==='remaining'||!!next;
      f.amount.min='0.01';f.amount.max=dollars(plan.forCheck?m.amount:plan.available);f.amount.inputMode='decimal';
      f.amount.value=custom[mode]?.amount??preset.amount;
      f.label.value=custom[mode]?.label??preset.label;
      f.label.placeholder=mode==='milestone'?'Milestone name':'Description';
      if(f.due.value===autoDue)f.due.value=autoDue=next&&next.due>=f.date.value?next.due:f.date.value;
      last=mode;preview();
    }
    function preview(){
      let amount=0;
      try{amount=docs.cents(f.amount.value||'0');}catch{}
      const max=plan.forCheck?m.amount:plan.available;
      output.textContent=amount>max?'Maximum available is '+money(max):
        'Left to invoice after this bill: '+money(plan.available-amount);
    }
    form.querySelector('.invoice-modes').addEventListener('change',change);
    f.date.addEventListener('change',()=>{
      f.due.min=f.date.value;
      if(f.due.value&&f.due.value<f.date.value)f.due.value=autoDue=f.date.value;
    });
    f.amount.addEventListener('input',preview);
    change();
  }

  // Older ledger payments have no PDF record until explicitly printed.
  // Construct a read-only preview without inserting a receipt on page load.
  function legacyReceipt(payment,p){
    const c=OpsStore.data.clients.find(r=>r.id===p.client_id);
    return {id:'payment-pdf-'+payment.id,type:'projectPaymentCopy',projectId:p.id,
      date:payment.date,method:payment.reference,
      amount:payment.amount_cents,invoice:{client:c?.name,clientDetails:c?.address,
        clientEmail:c?.email,seller:'Pensacola Home Remodeling LLC',project:p.name},created:payment.created_at||payment.date};
  }
// Preserve the product columns. Store inventory, aisle numbers and lengths
  // often share a line with the quantity being ordered.
  function materialList(source){
    const text=source.text.replace(/\u00a0/g,' ');
    const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
    const price=s=>{
      const m=String(s||'').match(/^\s*\$?\s*(\d[\d,]*\.\s?\d{2})\s*(?:ea\.?|each|\/\s*(?:ea\.?|each)|[NT])?\s*$/i);
      if(!m)return null;
      try{return docs.cents(m[1]);}catch{return null;}
    };
    const size=s=>Number(String(s).replace(/,/g,''));
    const field=(s,re)=>clean(s.match(re)?.[1]);
    const subtotal=price(field(text,/(?:^|\n)(?:order\s+|items?\s+|merchandise\s+|estimated\s+)?sub\s*total(?:\s*\([^\n)]*\))?\s*:?\s*(\$?\s*[\d,]+\.\d\d)/i));
    const count=size(field(text,/(?:^|\n)Items?\s*:\s*(\d+)\b/i))||null;
    const codeOf=s=>field(s,/\b(?:SKU|Item)\s*(?:#|No\.?|number|:)\s*:?\s*([\w.-]+)/i);
    const modelOf=s=>field(s,/\bModel\s*(?:#|No\.?|number|:)\s*:?\s*([\w./-]+)/i);
    const ignore=/^(?:lowe['’]?s(?:\s|$)|(?:the )?home depot(?:\s|$)|(?:(?:order|items?|estimated|merchandise)\s+)?(?:sub\s*total|total|summary)\b|sales tax|tax(?:es)?\b|savings|discount|pro savings|delivery(?: fee)?\b|shipping|in stock|pick ?up|pick it up|how to get it|\d+\s+in stock|available |qty\b|quantity\b|price\b|save for later|remove\b|page \d+|https?:|www\.|shopping cart|my cart|your cart|cart\s*[(:]|item availability|items\s*:|aisle[: ]|bay[: ])/i;
    function description(s){
      return clean(s.replace(/\b(?:Item|SKU|Model|Internet)\s*(?:#|No\.?|Number|:)\s*:?\s*[\w./-]+/ig,' ').replace(/^\s*[-|•,:]+|[-|•,:]+\s*$/g,''));
    }
    const items=[];
    function add(name,qty,unit,sum,meta={}){
      name=clean(name);
      if(!/[A-Za-z]/.test(name)||!(qty>0&&qty<=1000000)||!Number.isFinite(unit)||unit<0)return;
      const amount=sum??Math.round(qty*unit);
      if(!Number.isSafeInteger(amount)||amount<0||amount>1e11)return;
      items.push({id:crypto.randomUUID(),name:name.slice(0,450),qty,unit,amount,bought:false,...meta});
    }
    let grid;
    for(const page of source.pages||[]){
      const cells=page.slice().sort((a,b)=>a.y-b.y||a.x-b.x);
      const q=cells.find(c=>/^(?:qty\.?|quantity)$/i.test(c.text));
      const header=re=>q&&cells.find(c=>Math.abs(c.y-q.y)<9&&re.test(c.text));
      const desc=header(/^(?:item |product )?description$/i)||header(/^(?:product|item)(?: name| details)?$/i);
      const code=header(/^(?:item|sku)\s*(?:#|no\.?|number)?$/i);
      const method=header(/how to get it|fulfillment|delivery method/i);
      const rate=header(/^(?:(?:unit|each|your|item)\s+)?price(?:\s+each)?$|^each$/i);
      const extended=header(/^(?:item |line |extended )?total$|^amount$|^extended price$/i);
      if(q&&desc&&(rate||extended))grid={qx:q.x,dx:desc.x,code:code?.x,method:method?.x,rate:rate?.x,extended:extended?.x};
      if(!grid)continue;
      const {qx,dx,code:cx,method:mx,rate:rx,extended:ex}=grid;
      const start=q?q.y+5:-1;
      const after=cells.filter(c=>c.y>start);
      const end=after.find(c=>/^(?:items\s*:|(?:order\s+)?sub\s*total\b|sales tax|order summary)/i.test(c.text))?.y??Infinity;
      const body=after.filter(c=>c.y<end);
      const anchors=body.filter(c=>Math.abs(c.x-qx)<(mx?32:36)&&/^\d[\d,]*(?:\.\d+)?$/.test(c.text));
      const join=parts=>clean(parts.map(c=>c.text).join(' '));
      for(let i=0;i<anchors.length;i++){
        const a=anchors[i],prior=anchors[i-1],next=anchors[i+1];
        const top=Math.max(start,prior?(prior.y+a.y)/2:a.y-(mx?35:70));
        const bottom=Math.min(end,next?(a.y+next.y)/2:a.y+(mx?95:68));
        const row=body.filter(c=>c.y>=top&&c.y<bottom);
        const nearest=x=>{
          if(x==null)return null;
          const exact=row.filter(c=>c!==a&&Math.abs(c.x-x)<54&&price(c.text)!=null)
            .sort((u,v)=>Math.abs(u.x-x)+Math.abs(u.y-a.y)-Math.abs(v.x-x)-Math.abs(v.y-a.y));
          if(exact.length)return price(exact[0].text);
          return price(join(row.filter(c=>Math.abs(c.x-x)<42&&Math.abs(c.y-a.y)<12)).replace(/\s+/g,''));
        };
        const qty=size(a.text),sum=nearest(ex),unit=nearest(rx)??(sum!=null?Math.round(sum/qty):null);
        const right=Math.min(...[qx,rx,ex,mx,cx].filter(x=>x>dx))-14;
        const names=row.filter(c=>c.x>=dx-15&&c.x<right);
        const codeCell=cx!=null&&cx!==dx&&row.find(c=>Math.abs(c.x-cx)<26&&/^[\w.-]*\d[\w.-]*$/.test(c.text));
        const info=join(row);
        const name=description(join(names.filter(c=>!ignore.test(c.text)&&!/^(?:SKU|model|internet|item)\s*#/i.test(c.text))));
        add(name,qty,unit,sum,{sku:codeOf(info)||codeCell?.text||'',model:modelOf(info),aisle:field(info,/\bAisle:\s*(\w+)/i),bay:field(info,/\bBay:\s*(\w+)/i)});
      }
    }
    // Text-only tables and printed cart cards, including wrapped descriptions.
    if(!items.length){
      const lines=text.split('\n').map(clean).filter(Boolean).map(s=>s
        .replace(/^(?:unit |your |item )?price\s*:?\s*(?=\$)/i,'')
        .replace(/^(\$[\d,]+)\s+(\d\d)(?=\s|$)/,'$1.$2'));
      let group=[];
      const amounts=s=>Array.from(s.matchAll(/\$\s*[\d,]+\.\d{2}/g),m=>price(m[0])).filter(Number.isFinite);
      const qtyPattern=/\b(?:qty\.?|quantity)\s*:?\s*(\d[\d,]*(?:\.\d+)?)/i;
      function flush(){
        const block=group.splice(0),s=block.join(' ');
        if(!s)return;
        const match=s.match(qtyPattern)||s.match(/(?:^|\s)(\d[\d,]*(?:\.\d+)?)\s*(?:x|@)\s*\$/i);
        const prices=amounts(s);
        if(!prices.length)return;
        const single=block.find(x=>/^\d[\d,]*$/.test(x));
        const qty=size(match?.[1]||single||1);
        const parts=block.filter(x=>!ignore.test(x)&&!/^(\d[\d,]*|each|ea\.?|unit price|[|•])$/i.test(x))
          .map(x=>description(x.replace(qtyPattern,'').replace(/\d+(\.\d+)?\s*[x@]\s*(?=\$)/i,'').replace(/\$\s*[\d,]+\.\d{2}(\s*\/?\s*(?:each|ea\.?))?/ig,''))).filter(x=>/[a-z]/i.test(x));
        const name=parts.slice(-3).join(' ');
        if(!match&&!single&&!codeOf(s)&&!modelOf(s))return;
        const pair=prices.find(unit=>prices.some(total=>Math.round(unit*qty)===total));
        const unit=pair??prices[0];
        add(name,qty,unit,prices.length>1&&pair==null?prices.at(-1):null,{sku:codeOf(s),model:modelOf(s)});
      }
      for(const line of lines){
        if(ignore.test(line)&&!qtyPattern.test(line)){
          if(/sub\s*total|^total|^order summary|^sales tax/i.test(line))flush();
          continue;
        }
        if(/(?:description|product|item).*?(?:qty|quantity).*?(?:price|total)/i.test(line)&&!line.includes('$'))continue;
        const inline=line.match(/^(.+?)\s+(\d[\d,]*(?:\.\d+)?)\s+\$\s*([\d,]+\.\d\d)(?:\s*(?:ea\.?|each|\/ea))?(?:\s+\$\s*([\d,]+\.\d\d))?$/i);
        if(inline&&!/(?:qty|quantity)\s*:?\s*$/i.test(inline[1])){
          flush();add(description(inline[1]),size(inline[2]),price(inline[3]),price(inline[4]),{sku:codeOf(line),model:modelOf(line)});continue;
        }
        const prev=group.join(' ');
        if(group.length&&((codeOf(line)&&codeOf(prev))||(qtyPattern.test(line)&&qtyPattern.test(prev))||
           ((qtyPattern.test(prev)||group.some(x=>/^\d[\d,]*$/.test(x)))&&amounts(prev).length&&
             /^[a-z]/i.test(line)&&!/^(?:model|item|sku|each|ea\b|unit price)/i.test(line))))flush();
        group.push(line);
        if(group.length>30)group.shift();
      }
      flush();
    }
    const vendor=/Home\s*Depot|how to get it.*price/i.test(text)?'Home Depot':/lowe['’]?s/i.test(text)?'Lowe’s':'';
    return {items,subtotal,count,vendor};
  }

// Materials are a purchasing plan. Checking an item never creates an expense,
  // payment, invoice or customer-facing attachment.
  const selectedLists=new Map();
  const amountOf=items=>items.reduce((total,item)=>total+item.amount,0);
  const revisionOf=r=>r.materialVersion||0;
  class MaterialBook extends HTMLElement{
    connectedCallback(){
      this.account=docs.owner();
      this.job=this.dataset.job;
      this.key=this.account+'|'+this.job;
      try{
        const saved=localStorage.getItem('hub-material-list:'+this.key);
        if(saved&&!selectedLists.has(this.key))selectedLists.set(this.key,saved);
      }catch{}
      this.selectedId=selectedLists.get(this.key);
      this.lists=[];
      this.innerHTML='<p role="status">Loading materials…</p>';
      this.onclick=e=>{
        const list=e.target.closest('[data-list-id]');
        if(list){this.choose(list.dataset.listId);return;}
        const b=e.target.closest('[data-material-action]');
        if(b)this.action(b.dataset.materialAction);
      };
      this.onchange=e=>{
        const el=e.target;
        if(el.matches('[data-import-list]')){const files=[...el.files];el.value='';this.upload(files);}
        if(el.matches('[data-list-picker]'))this.choose(el.value);
        if(el.matches('[data-purchase]'))this.toggle(el);
      };
      this.ondragover=e=>{
        if(!e.dataTransfer?.types.includes('Files'))return;
        e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';this.setAttribute('data-over','');
      };
      this.ondragleave=e=>{if(!this.contains(e.relatedTarget))this.removeAttribute('data-over');};
      this.ondrop=e=>{
        e.preventDefault();e.stopPropagation();this.removeAttribute('data-over');
        this.upload([...e.dataTransfer.files]);
      };
      this.reload();
    }
    active(){
      return this.isConnected&&this.account===docs.owner()&&OpsStore.data.projects.some(p=>p.id===this.job);
    }
    message(s){
      const line=this.querySelector('[role=status]');
      if(line)line.textContent=s;
    }
    async reload(){
      try{
        const rows=await docs.list(this.account);
        if(!this.active())return;
        this.lists=rows.filter(r=>r.type==='material'&&r.projectId===this.job)
          .sort((a,b)=>b.created.localeCompare(a.created));
        this.render();
      }catch(err){this.message(err.message);}
    }
    remember(id){
      this.selectedId=id;
      selectedLists.set(this.key,id);
      try{localStorage.setItem('hub-material-list:'+this.key,id);}catch{}
    }
    get current(){return this.lists.find(r=>r.id===this.selectedId)||this.lists[0];}
    choose(id){
      if(!this.active()||this.editing||this.loading||!this.lists.some(l=>l.id===id))return;
      this.remember(id);this.filter=false;this.render();
      this.querySelector('[data-list-id][aria-pressed=true]')?.focus({preventScroll:true});
    }
    label(r){return r.listName||r.fileName?.replace(/\.pdf$/i,'')||'Materials';}
    nameList(source){
      const rename=!!source,job=this.job;
      review(rename?'Rename list':'New materials list',
        '<label>List name<input name="title" required maxlength="100" placeholder="e.g. Gates and hardware" value="'+escape(rename?this.label(source):'')+'"></label>',
        rename?'Save name':'Create list',async f=>{
          const listName=f.title.trim();
          if(!this.active())throw Error('Reopen this project.');
          if(!listName)throw Error('Enter a list name.');
          if(this.lists.some(l=>l.id!==source?.id&&this.label(l).toLowerCase()===listName.toLowerCase()))throw Error('Use a different name for this stage.');
          if(rename){
            const next=await this.change(source,old=>{
              if(revisionOf(old)!==revisionOf(source))throw Error('This list changed. Reopen it.');
              return {listName};
            });
            this.publish(next);return;
          }
          const row={id:crypto.randomUUID(),type:'material',projectId:job,listName,items:[],created:new Date().toISOString()};
          await docs.mutate(this.account,(rows,put)=>{if(!this.active())throw Error('Reopen this project.');put(row);});
          this.remember(row.id);this.filter=false;
          if(this.active())await this.reload();
        });
    }
    async upload(files){
      if(!files.length||this.loading||!this.active())return;
      if(this.editing){this.message('Finish editing before adding another PDF.');return;}
      this.loading=true;
      const scope=this.account,job=this.job;
      const entries=[];
      try{
        for(const file of files){
          this.message('Reading '+file.name+'…');
          const source=await docs.extract(file,{layout:true});
          if(!this.active())return;
          const signature=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',source.bytes)),b=>b.toString(16).padStart(2,'0')).join('');
          const parsed=materialList(source);
          entries.push({...parsed,type:'material',id:crypto.randomUUID(),projectId:job,
            file,fileName:file.name,materialHash:signature,created:new Date().toISOString()});
        }
        if(!this.active())return;
        await docs.mutate(scope,(rows,put)=>{
          const current=rows.filter(r=>r.type==='material'&&r.projectId===job&&!r.deleted);
          const hashes=new Set(current.map(r=>r.materialHash));
          const names=new Set(current.map(r=>this.label(r).toLowerCase()));
          for(const r of entries){
            if(hashes.has(r.materialHash))throw Error(r.fileName+' is already on this project.');
            const base=this.label(r);
            let label=base,n=1;
            while(names.has(label.toLowerCase()))label=base+' ('+(++n)+')';
            if(label!==base)r.listName=label;
            names.add(label.toLowerCase());
            hashes.add(r.materialHash);put(r);
          }
        });
        this.remember(entries[0].id);
        this.filter=false;
        if(this.active())await this.reload();
      }catch(err){this.message(err.message||'Could not open this PDF.');}
      finally{this.loading=false;}
    }
    render(){
      const r=this.current;
      const input='<input data-import-list type="file" multiple accept="application/pdf,.pdf" aria-label="Add materials PDF">';
      const status='<p role="status"></p>';
      this.editing=false;
      const add='<button type="button" data-material-action="create">＋ New list</button>';
      if(!r){
        this.innerHTML=`<div class="mt-tools"><div><strong>Material lists</strong></div>${add}</div>
          <label class="bc-upload"><b>Import materials</b><small>Drop one or more Home Depot or Lowe’s PDFs here, or choose files</small>${input}</label>${status}`;
        return;
      }
      const picker=this.lists.length>4?`<select data-list-picker aria-label="Material list">${this.lists.map(l=>`<option value="${escape(l.id)}" ${r===l?'selected':''}>${escape(this.label(l))}</option>`).join('')}</select>`:'<strong>Material lists</strong>';
      this.innerHTML=`<div class="mt-tools"><div>${picker}</div>${add}
          <label class="pr-add-file">＋ Add PDF${input}</label>
        </div>
        <div class="mt-switch" role="group" aria-label="Choose material list"></div>
        <div class="mt-totals" aria-live="polite"></div>
        <div class="mt-tools mt-selected"><div><strong title="${escape(r.fileName||this.label(r))}">${escape(this.label(r))}</strong></div>
          <button type="button" data-material-action="rename">Rename</button>
          ${r.file?'<button type="button" data-material-action="download">Download PDF</button>':''}
        </div>${status}
        <div class="mt-body"><section class="mt-checklist" aria-label="Materials checklist"></section></div>
        <div class="paper-bottom"><button type="button" data-material-action="remove">Remove list</button></div>`;
      this.summary();
      this.checklist();
      if(r.file)this.querySelector('.mt-body').append(docs.sheetFor(r,this.account,r.fileName));
    }
    summary(){
      const r=this.current,items=r.items,bought=items.filter(i=>i.bought);
      const total=amountOf(items),paid=amountOf(bought);
      const rail=this.querySelector('.mt-switch');
      const remaining=list=>amountOf(list.items.filter(item=>!item.bought));
      rail.hidden=this.lists.length<2;
      if(!rail.hidden){
        rail.innerHTML=this.lists.map(list=>{
          const name=escape(this.label(list)),left=remaining(list),done=list.items.length&&list.items.every(i=>i.bought);
          return `<button type="button" data-list-id="${escape(list.id)}" aria-pressed="${list===r}" title="${name}" ${this.editing?'disabled':''}>
            <span>${name}</span><small>${done?'✓ Purchased':list.items.length?money(left)+' left':'No items'}</small></button>`;
        }).join('');
        const chosen=rail.querySelector('[aria-pressed=true]');
        const offset=chosen.getBoundingClientRect().left-rail.getBoundingClientRect().left;
        if(offset<0||offset+chosen.offsetWidth>rail.clientWidth)rail.scrollLeft+=offset-12;
      }
      this.querySelector('.mt-selected strong').textContent=this.label(r);
      const picker=this.querySelector('[data-list-picker]');
      if(picker)Array.from(picker.options).forEach((o,i)=>o.textContent=this.label(this.lists[i]));
      const stat=(title,amount)=>`<div><small>${title}</small><strong>${items.length?money(amount):'—'}</strong></div>`;
      const all=this.lists.flatMap(l=>l.items);
      const partial=this.lists.some(list=>!list.items.length);
      const overview=this.lists.length>1?`<small class="mt-combined">All lists · ${money(amountOf(all))} total · ${money(amountOf(all.filter(i=>!i.bought)))} still needed${partial?' · Priced items only':''}</small>`:'';
      this.querySelector('.mt-totals').innerHTML=stat('List total',total)+
        stat('Purchased · '+bought.length+' of '+items.length,paid)+stat('Still needed',total-paid)+overview;
    }
    checklist(){
      const r=this.current,items=r.items,open=items.filter(i=>!i.bought);
      const rows=this.filter?open:items;
      const mismatch=(r.subtotal!=null&&r.subtotal!==amountOf(items))||(r.count!=null&&r.count!==items.length);
      const info=mismatch?'Check items against the PDF'+(r.subtotal!=null?' · Printed subtotal '+money(r.subtotal):''):(r.subtotal==null&&!r.reviewed?'Review quantities and prices against the PDF.':'');
      const detail=i=>[i.sku?'SKU '+i.sku:i.model?'Model '+i.model:'',i.aisle?'Aisle '+i.aisle:'',i.bay?'Bay '+i.bay:''].filter(Boolean).join(' · ');
      const html=rows.map(i=>`<label class="mt-item">
        <input type="checkbox" data-purchase="${escape(i.id)}" aria-label="Purchased ${escape(i.name)}" ${i.bought?'checked':''}>
        <span><span class="mt-name">${escape(i.name)}</span>
          <small>${i.qty} × ${money(i.unit)}${detail(i)?' · '+escape(detail(i)):''}</small></span>
        <strong>${money(i.amount)}</strong></label>`).join('');
      this.querySelector('.mt-checklist').innerHTML=`<div class="mt-controls">
        <strong>${escape(r.vendor||'Materials')}</strong>
        ${items.length?`<button type="button" data-material-action="filter" aria-pressed="${!!this.filter}">${this.filter?'Show all':'Needed ('+open.length+')'}</button>`:''}
        <button type="button" data-material-action="edit">${items.length?'Edit list':'Add items'}</button></div>
        ${info&&items.length?`<small class="mt-warning">${escape(info)}</small>`:''}
        <div class="mt-lines">${html||`<p class="mt-empty">${items.length?'All items purchased.':r.file?'No priced items found. Add them from the PDF.':'Add items to start this list.'}</p>`}</div>`;
    }
    async change(source,modify,quiet=true){
      if(!this.active())throw Error('Reopen this project.');
      return docs.mutate(this.account,(rows,put)=>{
        const row=rows.find(r=>r.id===source.id&&r.projectId===this.job&&r.type==='material'&&!r.deleted);
        if(!row)throw Error('List unavailable. Reopen this project.');
        const next={...row,...modify(row),materialVersion:revisionOf(row)+1};
        put(next);return next;
      },{quiet});
    }
    publish(next,redraw=false){
      for(const el of document.querySelectorAll('hub-materials')){
        if(el.key!==this.key||!el.active())continue;
        const index=el.lists.findIndex(l=>l.id===next.id);
        if(index<0||revisionOf(el.lists[index])>=revisionOf(next))continue;
        el.lists[index]=next;el.summary();
        if(el.current.id!==next.id||el.editing)continue;
        if(redraw||el!==this){
          const scroll=el.querySelector('.mt-lines')?.scrollTop||0;
          el.checklist();
          el.querySelector('.mt-lines').scrollTop=scroll;
        }else{
          const count=next.items.filter(i=>!i.bought).length;
          const filter=el.querySelector('[data-material-action=filter]');
          if(filter)filter.textContent='Needed ('+count+')';
        }
      }
    }
    async toggle(box){
      const source=this.current,id=box.dataset.purchase,checked=box.checked;
      box.disabled=true;this.message('');
      try{
        const next=await this.change(source,row=>{
          if(!row.items.some(i=>i.id===id))throw Error('This item changed. Reopen the list.');
          return {items:row.items.map(i=>i.id===id?{...i,bought:checked}:i)};
        });
        this.publish(next,this.filter);
      }catch(err){box.checked=!checked;this.message(err.message);}
      finally{box.disabled=false;}
    }
    action(action){
      const r=this.current;
      if(!this.active()||this.loading||this.editing)return;
      if(action==='create'){this.nameList();return;}
      if(!r)return;
      if(action==='rename'){this.nameList(r);return;}
      if(action==='download'){docs.download(r.file,r.fileName);return;}
      if(action==='edit'){this.edit(r);return;}
      if(action==='filter'){this.filter=!this.filter;this.checklist();this.querySelector('[data-material-action=filter]')?.focus({preventScroll:true});return;}
      if(action==='remove'){
        review('Remove materials list?',`<p>${escape(this.label(r))} and its purchase checks will be removed from this project.</p>`,'Remove list',async()=>{
          await this.change(r,old=>{
            if(revisionOf(old)!==revisionOf(r))throw Error('This list changed. Please review it first.');
            return {deleted:new Date().toISOString()};
          },false);
          this.remember('');this.filter=false;
          if(this.active())await this.reload();
        });
      }
    }
    edit(r){
      const host=this.querySelector('.mt-checklist');
      const lock=v=>this.querySelectorAll('[data-import-list],[data-list-picker],[data-list-id],.mt-tools button,[data-material-action=remove]').forEach(b=>b.disabled=v);
      this.message('');this.editing=true;lock(true);
      const line=i=>`<div class="mt-entry" data-row="${escape(i.id||'')}">
        <input type="text" name="name" aria-label="Material" maxlength="450" placeholder="Material" value="${escape(i.name)}" required>
        <label>SKU<input type="text" name="sku" maxlength="100" value="${escape(i.sku)}"></label>
        <label>Qty<input name="quantity" inputmode="decimal" type="number" step="any" min="0.001" max="1000000" value="${i.qty??1}" required></label>
        <label>Unit price<input name="unit" inputmode="decimal" placeholder="$0.00" value="${dollars(i.unit)}" required></label>
        <button type="button" data-delete-item aria-label="Remove item">×</button></div>`;
      host.innerHTML=`<form class="mt-edit"><div class="mt-controls"><strong>Edit list</strong>
        <button type="button" data-cancel-items>Cancel</button><button type="submit">Save</button></div>
        <p role="alert"></p><div class="mt-lines">${(r.items.length?r.items:[{}]).map(line).join('')}</div>
        <button type="button" data-new-item>＋ Item</button></form>`;
      const form=host.querySelector('form'),lines=form.querySelector('.mt-lines');
      const finish=()=>{this.editing=false;lock(false);this.filter=false;this.checklist();};
      form.onclick=e=>{
        if(e.target.closest('[data-cancel-items]'))finish();
        if(e.target.closest('[data-new-item]')){
          lines.insertAdjacentHTML('beforeend',line({}));
          lines.lastElementChild.querySelector('input').focus();
        }
        if(e.target.closest('[data-delete-item]'))e.target.closest('.mt-entry').remove();
      };
      form.onsubmit=async e=>{
        e.preventDefault();
        if(this.loading)return;
        this.loading=true;
        const save=form.querySelector('[type=submit]');
        try{
          const items=[...lines.querySelectorAll('.mt-entry')].map(el=>{
            const value=n=>el.querySelector('[name="'+n+'"]').value.trim();
            const name=value('name'),qty=Number(value('quantity')),unit=docs.cents(value('unit'));
            if(!name||!Number.isFinite(qty)||qty<=0||qty>1000000)throw Error('Check item names and quantities.');
            const old=r.items.find(i=>i.id===el.dataset.row);
            const amount=old&&old.qty===qty&&old.unit===unit?old.amount:Math.round(qty*unit);
            if(!Number.isSafeInteger(amount)||amount>1e11)throw Error('Check the item total.');
            return {...(old||{id:crypto.randomUUID(),bought:false}),name,sku:value('sku'),qty,unit,amount};
          });
          if(!items.length)throw Error('Enter an item or cancel and remove the list.');
          save.disabled=true;
          form.querySelector('[data-cancel-items]').disabled=true;
          const next=await this.change(r,row=>{
            if(revisionOf(row)!==revisionOf(r))throw Error('This list changed. Cancel and reopen the editor.');
            return {items,reviewed:true};
          });
          this.publish(next,true);finish();
        }catch(err){
          form.querySelector('[role=alert]').textContent=err.message;
          form.querySelector('[data-cancel-items]').disabled=false;save.disabled=false;
        }finally{this.loading=false;}
      };
    }
  }
  customElements.define('hub-materials',MaterialBook);

  const receiptJob=r=>r.projectId||r.invoice?.projectId||'';
  const ownsJob=id=>!id||OpsStore.mode==='demo'||OpsStore.data.projects.some(p=>p.id===id&&p.owner_id===OpsStore.user?.id);
  // A receipt is the payment record. Keep its number reserved and reverse the
  // cash on its invoice in the same transaction so neither can change twice.
  function confirmPaymentRemoval(row,scope,after){
    const job=receiptJob(row);
    if(row.type!=='receipt'||row.deleted||scope!==docs.owner()||!ownsJob(job))
      throw Error('Reopen the receipt as the account owner.');
    const project=OpsStore.data.projects.find(p=>p.id===job);
    const figures=project&&OpsWidgets.projectTotals(job);
    const matched=!!row.matchedManual&&figures?.useManual;
    const name=project?.name||row.invoice?.project||row.invoice?.client||'Payment';
    const detail=['Receipt #'+row.number,row.date,row.method,row.reference,row.invoiceId&&row.invoice?.number?'Invoice #'+row.invoice.number:''].filter(Boolean).join(' · ');
    const balance=matched?'This payment was matched to an amount already entered in Financials. That manual amount will stay in place.':
      figures?.remaining!=null?'Project balance after deletion <strong>'+money(figures.remaining+row.amount)+'</strong>.':
      'The payment will be removed from the amount received.';
    const message='<div class="bill-context"><strong>'+escape(name)+'</strong><span>'+escape(detail)+'</span></div>'+
      '<p>Delete the <strong>'+money(row.amount)+'</strong> payment and its receipt? '+
      (row.invoiceId?'Any linked invoice will be kept and its balance recalculated.':'')+'</p>'+
      '<p>'+balance+'</p><small>This corrects your records. No refund or client notification will be sent.</small>';
    const modal=review('Delete payment and receipt?',message,'Delete both',async()=>{
      await docs.mutate(scope,(rows,put)=>{
        const saved=rows.find(r=>r.id===row.id&&r.type==='receipt'&&!r.deleted);
        if(!saved||!ownsJob(job)||receiptJob(saved)!==job||saved.invoiceId!==row.invoiceId||
            saved.number!==row.number||saved.amount!==row.amount||saved.revision!==row.revision||saved.matchedManual!==row.matchedManual||
            !Number.isSafeInteger(saved.amount)||saved.amount<=0)
          throw Error('The payment changed or was already deleted. Reopen Payments.');
        const inv=saved.invoiceId&&rows.find(i=>i.type==='invoice'&&i.id===saved.invoiceId&&!i.deleted);
        if(inv){
          if((inv.projectId||'')!==job||inv.status==='draft'||!Number.isSafeInteger(inv.paid)||inv.paid<saved.amount)
            throw Error('The invoice and payment no longer agree. Check the invoice first.');
          const paid=inv.paid-saved.amount;
          const next={...inv,paid,status:paid===0?'issued':paid===docs.total(inv)?'paid':'partial',revision:(inv.revision||0)+1};
          delete next.creditApplied;
          put(next);
        }
        put({...saved,deleted:new Date().toISOString(),revision:(saved.revision||0)+1});
      });
      if(after&&scope===docs.owner())await after();
    });
    modal.classList.add('job-bill-dialog','payment-removal');
    modal.querySelector('button[type=button]').focus();
  }
  // Create paperwork only on request. The original receipt is the only cash entry.
  async function paidInvoice(p,receiptId,scope){
    const valid=r=>r?.type==='receipt'&&!r.deleted&&receiptJob(r)===p.id&&r.id===receiptId&&r.amount>0;
    const rows=await docs.list(scope),receipt=rows.find(valid);
    const owner=()=>scope===docs.owner()&&ownsJob(p.id);
    const linked=(rows,r)=>rows.find(b=>!b.deleted&&b.type==='invoice'&&b.projectId===p.id&&b.id===r.invoiceId);
    if(!owner()||!receipt)throw Error('Reopen this project to check the payment.');
    const view=inv=>document.createElement('hub-job-docs').preview(inv,p,{});
    const existing=linked(rows,receipt);
    if(existing)return view(existing);
    const info=receipt.invoice||{},client=OpsStore.data.clients.find(c=>c.id===p.client_id)||{};
    const purpose=docs.paymentPurpose(receipt)||'Project payment';
    const popup=review('Generate Invoice',
      '<div class="bill-context"><strong>'+escape(p.name)+'</strong><span>Receipt # '+escape(receipt.number)+'</span></div>'+
      '<p>'+money(receipt.amount)+' already received. This invoice will show $0.00 due. Your project balance will stay the same.</p>'+
      field('label','Description',purpose,'text',true)+field('client','Bill to',info.client||client.name||'','text',true),
      'Generate paid invoice',async f=>{
        if(!owner()||!f.client.trim()||!f.label.trim())throw Error('Check the client and description.');
        const estimate=rows.find(r=>r.type==='estimate'&&r.id===info.estimateId&&r.projectId===p.id);
        const ref=estimate?estimateRef(estimate):'';
        const inv={id:crypto.randomUUID(),type:'invoice',status:'paid',revision:1,paid:receipt.amount,
          paymentReceiptId:receipt.id,paidOn:receipt.date,paidMethod:receipt.method,number:await docs.nextInvoiceNumber(scope,ref),date:today(),due:'',
          created:new Date().toISOString(),projectId:p.id,project:p.name,clientId:p.client_id,
          client:f.client.trim(),clientEmail:info.clientEmail||client.email||'',clientPhone:info.clientPhone||client.phone||'',
          clientDetails:info.clientDetails||client.address||'',seller:info.seller||'Pensacola Home Remodeling LLC',
          sellerDetails:info.sellerDetails||'',reference:ref,estimateId:info.estimateId||'',
          checkKey:receipt.checkKey,checkSource:receipt.checkSource,
          items:[{description:f.label.trim(),amount:receipt.amount,details:''}],tax:0,discount:0,
          documentNotes:'Paid in full on '+receipt.date+' · Receipt # '+receipt.number};
        inv.file=await docs.pdf(inv);inv.pdfDesign=docs.invoiceDesign;
        const saved=await docs.mutate(scope,(all,put)=>{
          const current=all.find(valid);
          if(!owner()||!current||current.amount!==receipt.amount||current.number!==receipt.number)
            throw Error('The payment changed. Reopen Payments.');
          const bill=linked(all,current);
          if(bill)return bill;
          if(current.invoiceId!==receipt.invoiceId||current.revision!==receipt.revision||
             docs.invoiceNumber(all,ref)!==inv.number)throw Error('Billing changed. Reopen Payments.');
          put(inv);
          put({...current,invoiceId:inv.id,revision:(current.revision||0)+1});
          return inv;
        });
        if(owner())await view(saved);
      });
    popup.classList.add('job-bill-dialog');
  }
  const legacyKinds={deposit:'Deposit',payment:'Progress payment',final:'Final payment'};
  function editPayment(project,record,scope,legacy){
    const canEdit=()=>scope===docs.owner()&&ownsJob(project.id)&&
      (OpsStore.mode==='demo'||!legacy&&OpsStore.mode==='cloud'&&!!OpsStore.user?.id);
    if(!canEdit()||!record||record.deleted||(legacy?record.project_id!==project.id:
        record.type!=='receipt'||receiptJob(record)!==project.id))throw Error('Reopen the payment as the project owner.');
    const amount=legacy?record.amount_cents:record.amount;
    const method=record.method||'Other',reference=record.reference||'';
    const purpose=legacy?legacyKinds[record.kind]:docs.paymentPurpose(record)||record.invoice?.items?.[0]?.description||'Project payment';
    const choices=legacy?Object.entries(legacyKinds).map(([value,label])=>
      '<option value="'+value+'" '+(record.kind===value?'selected':'')+'>'+label+'</option>').join(''):'';
    const detail=legacy?'<label>Payment type<select name="kind" required>'+choices+'</select></label>':methodsField();
    const popup=review('Edit payment',
      '<div class="bill-context"><strong>'+escape(project.name)+'</strong><span>'+
        (legacy?escape(purpose):'Receipt # '+escape(record.number))+'</span></div>'+
      '<div class="bill-pair">'+field('date','Date received',record.date,'date',true)+
      field('amount','Amount received',dollars(amount),'number',true)+'</div>'+
      '<div class="bill-pair">'+detail+field('reference',legacy?'Reference':'Check # or reference',reference,'text',legacy)+'</div>'+
      (legacy?'':field('purpose','Payment for',purpose,'text',true))+
      '<output>Updates this record without sending anything to the client.</output>',
      'Save changes',async f=>{
        if(!canEdit())throw Error('Reopen the payment as the project owner.');
        const n=docs.cents(f.amount);
        if(!n||f.date>today())throw Error('Check the date and enter an amount above zero.');
        const same=f.date===record.date&&n===amount&&f.reference===reference;
        if(legacy){
          if(same&&record.kind===f.kind)return;
          return OpsStore.correctProjectPayment(record,{date:f.date,amount_cents:n,kind:f.kind,reference:f.reference});
        }
        if(same&&f.method===method&&f.purpose===purpose)return;
        await docs.correctReceipt(scope,project.id,record,f);
      });
    popup.classList.add('job-bill-dialog','payment-correction');
    const form=popup.querySelector('form'),fields=form.elements;
    fields.date.max=today();
    fields.amount.min='0.01';
    if(!legacy){
      if(!methods.includes(method))fields.method.add(new Option(method,method));
      fields.method.value=method;
    }
    const save=popup.querySelector('button[type=submit]');
    popup.oncancel=e=>{if(save.disabled)e.preventDefault();};
    popup.querySelector('button[type=button]').onclick=()=>{if(!save.disabled)popup.close();};
  }
  function paymentPanel(project,totals,open,receipts,legacy,when,rows){
    const owner=OpsStore.mode==='demo'||project.owner_id===OpsStore.user?.id;
    const known=totals.total!=null,credit=totals.remaining<0;
    const percent=totals.total>0?Math.min(100,Math.max(0,totals.received/totals.total*100)):null;
    const extra=totals.received-totals.auto.received;
    const metric=(title,value)=>'<div><dt>'+title+'</dt><dd>'+escape(value)+'</dd></div>';
    const heading=(title,count)=>'<h3>'+title+' <span>'+count+'</span></h3>';
    const summary='<div class="pay-summary"><dl>'+
      metric('Project total',known?money(totals.total):'Not set')+metric('Received',money(totals.received))+
      metric(credit?'Client credit':'Balance left',known?money(Math.abs(totals.remaining)):'Not set')+'</dl>'+
      (percent==null?'':'<div class="pay-track"><progress aria-label="Project payments collected" max="100" value="'+percent+'"></progress><span>'+Math.floor(percent)+'% collected</span></div>')+
      (extra>0?'<p>'+money(extra)+' of the amount received was entered manually. Choose “Already included” when logging it.</p>':'')+'</div>';
    const bills=open.slice().sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')).map(r=>{
      const date=!r.due?'No due date':r.due===today()?'Due today':(r.due<today()?'Overdue · ':'Due ')+when(r.due);
      const description=r.items.length===1?r.items[0].description:'';
      return '<li><div class="pay-info"><strong>'+escape(description||'Invoice #'+r.number)+'</strong>'+
        '<small>'+escape([description?'Invoice #'+r.number:'',date].filter(Boolean).join(' · '))+'</small></div>'+
        '<b class="pay-sum">'+money(docs.balance(r))+'</b><div class="pay-links">'+button('view','View invoice',r.id)+
        button('pay','Apply payment',r.id)+'</div></li>';
    }).join('');
    // Receipts and older ledger payments share one chronological history.
    // A printable copy of a ledger payment is not another payment.
    const history=receipts.map(r=>({id:r.id,date:r.date,created:r.created,amount:r.amount,
      purpose:docs.paymentPurpose(r)||r.invoice?.items?.[0]?.description||'Project payment',
      method:r.method,ref:r.reference,invoice:rows.find(i=>i.type==='invoice'&&i.id===r.invoiceId)})).concat(legacy.map(r=>({
        id:r.id,date:r.date,created:r.created_at,amount:r.amount_cents,legacy:true,ref:r.reference,
        purpose:legacyKinds[r.kind]||'Project payment'
      }))).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.created||'').localeCompare(String(a.created||'')));
    const payments=history.map(r=>{
      const detail=[r.method,r.ref,r.invoice?'Invoice #'+r.invoice.number:''].filter(Boolean).join(' · ');
      const invoice=r.invoice?button('view','View Invoice',r.invoice.id):
        owner&&!r.legacy?button('paidInvoice','Generate Invoice',r.id):'';
      const copy=r.legacy&&!rows.some(x=>x.id==='payment-pdf-'+r.id);
      const edit=owner?'<button type="button" data-bill="'+(r.legacy?'editLegacyPayment':'editPayment')+'" data-id="'+escape(r.id)+
        '" aria-haspopup="dialog" aria-label="Edit '+escape(r.purpose)+' received '+escape(when(r.date))+'">'+
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m4 16 12-12a3 3 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg>Edit</button>':'';
      return '<li><div class="pay-date"><time>'+escape(when(r.date))+'</time>'+edit+'</div><div class="pay-info"><strong>'+escape(r.purpose)+'</strong>'+
        (detail?'<small>'+escape(detail)+'</small>':'')+'</div><b class="pay-sum">'+money(r.amount)+'</b>'+
        '<div class="pay-links">'+invoice+button(r.legacy?'oldReceipt':'view',copy?'Generate Receipt':'View Receipt',r.id)+
        (owner&&!r.legacy?button('removePayment','Delete',r.id):'')+'</div></li>';
    }).join('');
    const schedule=owner&&window.OpsProjectPortal?.scheduleRows?
      '<section class="pay-schedule"><div data-payment-schedule>'+
      OpsProjectPortal.scheduleRows(project.id,totals)+'</div></section>':'';
    const log=owner?'<button type="button" class="bc-primary pr-record-payment" data-bill="recordPayment" aria-haspopup="dialog"><span aria-hidden="true">+</span>Log Payment</button>':'';
    return '<div class="job-payments">'+summary+
      (owner?'<div class="pay-plan">'+log+schedule+'</div>':'')+
      (bills?'<section class="pay-due"><div class="pay-heading">'+heading('Open Invoices',open.length)+'</div><ul>'+bills+'</ul></section>':'')+
      '<section class="pay-history"><div class="pay-heading">'+heading('Payment History',history.length)+'</div>'+
      (payments?'<ul>'+payments+'</ul>':'<p class="pay-empty">No payments recorded yet.</p>')+
      '</section></div>';
  }
  // The register uses the project's own billing actions, without the full PDF sheets.
  function registerDocuments(kind,project,totals,rows,items,receipts,legacy,when){
    const metric=(label,n)=>`<div><dt>${label}</dt><dd>${n==null?'—':money(n)}</dd></div>`;
    const summary=`<dl class="register-summary">${metric('Received',totals.received)}${metric(totals.remaining<0?'Client credit':'Remaining',totals.remaining==null?null:Math.abs(totals.remaining))}</dl>`;
    const line=(title,caption,amount,actions)=>`<li><div><strong>${escape(title)}</strong><small>${escape(caption)}</small></div>
      <span>${money(amount)}</span><div class="register-links">${actions}</div></li>`;
    const list=(entries,empty)=>entries?'<ul>'+entries+'</ul>':'<p>'+empty+'</p>';
    if(kind==='invoice'){
      const available=invoiceSources(rows,project.id);
      const start=available.length?button('generateInvoice','Generate Invoice'):'';
      const invoices=items.map(r=>{
        const draft=r.status==='draft',due=docs.balance(r);
        const detail=draft?'Draft':!due?'Paid':money(due)+' due'+(r.due?' · '+when(r.due):'');
        return line('Invoice #'+r.number,detail,docs.total(r),draft?button('draft','Edit draft',r.id):
          button('view','View',r.id)+(openBill(r)?button('pay','Record payment',r.id):''));
      }).join('');
      return start+list(invoices,available.length?'No invoices yet.':'No invoices or unbilled estimates.');
    }
    const payments=kind==='payment';
    const pending=totals.received-totals.auto.received;
    const start=payments?button('recordPayment','Log Client Payment'):pending>0?
      button('matchReceipt','Generate Receipt · '+money(pending)):button('recordPayment','Log Client Payment');
    const history=receipts.map(r=>({id:r.id,date:r.date,amount:r.amount,method:r.method,number:r.number,
      label:docs.paymentPurpose(r)||r.invoice?.items?.[0]?.description})).concat(legacy.map(r=>({
        id:r.id,date:r.date,amount:r.amount_cents,label:legacyKinds[r.kind],legacy:true,
        number:rows.find(x=>x.id==='payment-pdf-'+r.id)?.number
      }))).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const lines=history.map(r=>{
      const caption=[when(r.date),r.method].filter(Boolean).join(' · ');
      const label=payments?r.label||'Project payment':r.number?'Receipt #'+r.number:'Project payment';
      const view=button(r.legacy?'oldReceipt':'view',r.legacy&&!r.number?'Generate Receipt':payments?'Receipt':'View Receipt',r.id);
      return line(label,caption,r.amount,(payments?button(r.legacy?'editLegacyPayment':'editPayment','Edit',r.id):'')+view);
    }).join('');
    return start+(payments?summary:'')+list(lines,payments?'No payments yet.':'No receipts yet.');
  }
  class JobDocuments extends HTMLElement {
    connectedCallback(){
      this.scope=docs.owner();
      this.onclick=e=>{const b=e.target.closest('[data-bill]');if(b)this.run(()=>this.action(b.dataset.bill,b.dataset.id));};
      this.onchange=e=>{if(e.target.type==='file' && e.target.files[0])this.run(()=>this.importFile(e.target.files[0]));};
      this.ondragover=e=>{if(this.dataset.kind==='estimate')e.preventDefault();};
      this.ondrop=e=>{if(this.dataset.kind==='estimate'){e.preventDefault();const file=e.dataTransfer.files[0];if(file)this.run(()=>this.importFile(file));}};
      this.draw();
    }
    get project(){return OpsStore.data.projects.find(p=>p.id===this.dataset.job);}
    async run(work){if(this.busy)return;this.busy=true;
      try{await work();}catch(err){if(this.isConnected)this.querySelector('[role=status]').textContent=err.message;}
      finally{this.busy=false;const input=this.querySelector('[type=file]');if(input)input.value='';}
    }
    async draw(snapshot){
      const revision=this.sequence=(this.sequence||0)+1;
      try {
        const rows=snapshot||await docs.list(this.scope);
        if(!this.isConnected || revision!==this.sequence || this.scope!==docs.owner())return;
        const kind=this.dataset.kind, id=this.dataset.job;
        this.rows=rows.filter(r=>(r.projectId||r.invoice?.projectId)===id);
        const items=this.rows.filter(r=>r.type===kind).sort((a,b)=>String(b.created).localeCompare(String(a.created)));
        const receipts=this.rows.filter(r=>r.type==='receipt').sort((a,b)=>String(b.created).localeCompare(String(a.created)));
        const open=this.rows.filter(openBill);
        const legacy=OpsStore.data.payments.filter(r=>r.project_id===id);
        const go=(target,label)=>`<button type="button" data-bill="jump" data-id="${target}">${label}</button>`;
        const empty=(message,target,label)=>`<div class="bc-empty">${message} ${go(target,label)}</div>`;
        const when=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)?new Date(value+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):value;
        if(this.hasAttribute('data-register')){
          if(!this.project||!ownsJob(id))throw Error('Reopen the project.');
          this.innerHTML=registerDocuments(kind,this.project,OpsWidgets.projectTotals(id),this.rows,items,receipts,legacy,when)+'<p role="status"></p>';
          return;
        }
        const card=(name,detail,amount,actions,row,foot='')=>`<article class="bc-doc" data-paper="${escape(row.id)}"><div><strong>${escape(name)}</strong><small>${escape(detail)}</small></div><div class="bc-amount"><strong>${amount==null?'':money(amount)}</strong></div><div class="bc-actions">${actions}${HubNotices.controls(row)}</div>${foot?`<footer class="paper-bottom">${foot}</footer>`:''}</article>`;
        const projectTotals=window.OpsWidgets.projectTotals(id);
        const documentCard=(r,actions,footer,amount,detail)=>{
          const inv=r.type==='invoice',estimate=inv?this.rows.find(x=>x.id===r.estimateId):r;
          const ref=r.reference||estimate?.reference||estimate?.number||estimate?.parsed?.reference;
          const price=projectTotals.total??r.estimateTotal??(!inv?amount:null);
          const first=price!=null?['Project total',money(price)]:[inv?'Invoice total':'Estimate total',amount==null?'—':money(amount)];
          const data=[first];
          if(inv){
            if(price!=null)data.push(['Invoice total',money(amount)]);
            if(r.creditApplied)data.push(['Approved credit','−'+money(r.creditApplied)]);
            if(r.paid)data.push(['Received',money(r.paid)]);
            if(r.status!=='draft')data.push(['Balance due',money(docs.balance(r))]);
          }else if(amount!=null&&amount!==price)data.push(['Estimate total',money(amount)]);
          return `<article class="bc-doc bill-summary" data-paper="${escape(r.id)}">
            ${inv?'<div class="bc-actions">'+actions+HubNotices.controls(r)+'</div>':HubNotices.controls(r,actions)}
            <div class="bill-overview">
              <div><dl>${data.map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
              ${detail?`<small>${escape(detail)}</small>`:''}</div>
              <div class="bill-number"><strong>${escape(ref?'Estimate #'+ref:inv?'Invoice #'+r.number:r.fileName||'Estimate')}</strong>
                <small>${escape(when(r.date))}</small>${inv&&ref?`<b>Invoice #${escape(r.number)}</b>`:''}
                ${r.changeNumber?`<small>${escape(r.changeNumber)}</small>`:''}</div>
            </div><footer class="paper-bottom">${footer}</footer></article>`;
        };
        const invoice=r=>{
          const due=docs.balance(r),draft=r.status==='draft';
          let actions=draft?button('draft','Edit draft',r.id):'';
          if(open.includes(r))actions+=button('pay','Record payment',r.id);
          if(receipts.some(x=>x.invoiceId===r.id))actions+=go('receipts','Receipts');
          if(!draft)actions+=button('view','View & print',r.id);
          const status=draft?'Draft':due===0?(r.creditApplied?'Settled':'Paid'):r.due?(r.due<today()?'Overdue since ':r.due===today()?'Due today':'Due ')+(r.due===today()?'':when(r.due)):'';
          return documentCard(r,actions,button('removeInvoice','Remove invoice',r.id),docs.total(r),status);
        };
        const receipt=r=>{
          const inv=this.rows.find(x=>x.type==='invoice'&&x.id===r.invoiceId);
          return card('# '+r.number,[when(r.date),r.method,r.reference,inv?'Invoice '+inv.number:''].filter(Boolean).join(' · '),r.amount,
            button('view','View Receipt',r.id),r,ownsJob(id)?docs.receiptTrash(r,true):'');
        };
        let html='';const copies=[];
        if(kind==='estimate'){
          if(!items.length)html='<label class="bc-upload"><b>Import an estimate PDF</b><small>Choose a file or drop it here</small><input type="file" accept="application/pdf,.pdf"></label>';
          for(const r of items){
            const amount=estimatePrice(r);
            const remaining=amount==null?null:invoicePlan(this.rows,r).available;
            const paidWithoutInvoice=remaining!=null&&remaining<=0&&receipts.some(x=>!x.invoiceId&&x.invoice?.estimateId===r.id);
            const draft=this.rows.find(x=>x.type==='invoice'&&x.estimateId===r.id&&x.status==='draft');
            let actions='';
            if(draft)actions+=button('draft','Edit invoice draft',draft.id);
            else if(remaining>0&&r.estimateDecision!=='Declined'&&r.status!=='declined')actions+=button('issue','Generate Invoice',r.id);
            else if(this.rows.some(x=>x.type==='invoice'&&x.estimateId===r.id))actions+=go('invoices','View invoices');
            const ref=r.reference||r.number||r.parsed?.reference;
            const note=[r.duration,credited(r)?money(credited(r))+' credit':'',paidWithoutInvoice?'No balance to invoice':remaining!=null&&remaining<=0?'Fully invoiced':remaining<amount?money(remaining)+' unbilled':'',r.fileName].filter(Boolean).join(' · ');
            html+=documentCard(r,actions,button('detach','Remove estimate',r.id),amount,note);
          }
          const upload=items.length?'<label class="pr-add-file">Import another PDF<input type="file" accept="application/pdf,.pdf"></label>':'';
          html+='<div class="bc-actions pr-file-actions">'+upload+button('newNative','New estimate')+'</div>';
        }
        if(kind==='invoice'){
          const options=invoiceSources(this.rows,id);
          if(options.length)html='<div class="job-invoice-start">'+
            (options.length===1?button('issue','Generate Invoice',options[0].id):button('generateInvoice','Generate Invoice'))+
            (options.length===1?'<span>'+money(options[0].available)+' left to invoice</span>':'')+'</div>';
          html+=items.map(invoice).join('')||(!options.length?empty('Start with a project estimate.','estimates','Go to estimates →'):'');
        }
        if(kind==='payment')html=paymentPanel(this.project,projectTotals,open,receipts,legacy,when,this.rows);
        if(kind==='receipt'){
          html=receipts.map(receipt).join('');
          for(const payment of legacy){
            copies.push(this.rows.find(r=>r.id==='payment-pdf-'+payment.id)||legacyReceipt(payment,this.project));
          }
          docs.numberReceipts([...this.rows,...copies.filter(r=>!r.receiptVersion)]);
          copies.forEach((copy,i)=>{
            html+=card('# '+copy.number,[when(copy.date),'Project payment',copy.method].filter(Boolean).join(' · '),
              copy.amount,button('oldReceipt',this.rows.some(x=>x.id===copy.id)?'View Receipt':'Generate Receipt',legacy[i].id),copy);
          });
          const pending=projectTotals.received-projectTotals.auto.received;
          if(pending>0){
            const action=ownsJob(id)?button('matchReceipt','Generate Receipt'):'';
            html='<div class="bc-line bc-actions"><strong>'+money(pending)+' in Financials without a receipt</strong> '+action+'</div>'+html;
          }
          if(!html)html=empty('A receipt is created when you record a payment.','payments','Go to payments →');
        }
        this.previewCopies=copies;
        this.innerHTML=html+'<p role="status"></p>';
        if(kind!=='payment')docs.addSheets(this,[...this.rows,...copies],this.scope);
      } catch(err){this.textContent=err.message;}
    }
    async importFile(file){
      const p=this.project, scope=this.scope;
      this.querySelector('[role=status]').textContent='Reading PDF…';
      const source=await docs.extract(file), parsed=docs.parse(source);
      const deposit=source.text.match(/^Deposit (?:Due|requested)\s+\$\s*([\d,]+\.\d{2})/im);
      const stamp=source.text.match(/\bDate\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
      const duration=source.text.match(/PROJECT TIMELINE[^\n]*\n\s*(\d+(?:\s*[-–]\s*\d+)?\s*(?:days|weeks))/i)?.[1]||'';
      const date=stamp?stamp[3]+'-'+stamp[1].padStart(2,'0')+'-'+stamp[2].padStart(2,'0'):'';
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',source.bytes)),n=>n.toString(16).padStart(2,'0')).join('');
      if(!this.isConnected||scope!==docs.owner())return;
      this.querySelector('[role=status]').textContent='';
      const manualKey='tagims:project-figures:v1:'+OpsStore.mode+':'+(OpsStore.user?.id||'demo');
      const manual=JSON.parse(localStorage.getItem(manualKey)||'{}')[p.id]?.total;
      const hasExisting=Number.isFinite(manual)||OpsStore.data.pipeline_entries?.some(entry=>entry.project_id===p.id && entry.project_total!=null)||window.HubJobTotals?.(p.id)?.total!=null||window.HubJobTotals?.(p.id)?.fallback!=null;
      review('Review estimate for '+p.name,'<p>'+escape(file.name)+(parsed.client?' · '+escape(parsed.client):'')+'</p>'+field('ref','Estimate number',parsed.reference)+field('date','Estimate date',date,'date')+field('amount','Estimate total',dollars(parsed.expected),'number',true)+field('duration','Estimated duration',duration)+field('deposit','Deposit requested',deposit?.[1].replaceAll(',','')||'','number')+'<label><input type="checkbox" name="apply" '+(hasExisting?'':'checked')+'> Use this estimate as the project total</label>','Save estimate',async f=>{
        const quoted=docs.cents(f.amount), down=f.deposit?docs.cents(f.deposit):0;
        if(down>quoted)throw Error('Deposit exceeds the estimate total.');
        await docs.mutate(scope,(rows,put)=>{
          if(rows.some(r=>!r.deleted&&r.projectId===p.id&&r.hash===hash))throw Error('This estimate is already attached.');
          put({id:crypto.randomUUID(),type:'estimate',projectId:p.id,clientId:p.client_id,created:new Date().toISOString(),file,fileName:file.name,hash,parsed,quoted,down,reference:f.ref,date:f.date,duration:f.duration,useTotal:!!f.apply,skipAutoTotal:!f.apply});
        });
        if(f.apply){
          const key='tagims:project-figures:v1:'+OpsStore.mode+':'+(OpsStore.user?.id||'demo');
          const figures=JSON.parse(localStorage.getItem(key)||'{}');
          if(figures[p.id]){
            delete figures[p.id].total;
            localStorage.setItem(key,JSON.stringify(figures));
            window.dispatchEvent(new Event('hub-project-billing-totals'));
          }
        }
      });
    }
    async collect(row,p,client,scope,match=false){
      const direct=row===null,selection=this.selectedCheck,manual=this.manualPayment;
      if(!direct&&(!openBill(row)||row.projectId!==p.id))
        throw Error('Choose an issued invoice with an outstanding balance.');
      const totals=window.OpsWidgets.projectTotals(p.id);
      const id=row?.id,token=crypto.randomUUID(),due=direct?totals.remaining:docs.balance(row);
      const items=row?.estimateSubjects?.length?row.estimateSubjects:row?.items||[];
      const lines=items.filter(i=>i.description && i.details!=='See attached original estimate.')
        .map(i=>({description:i.description,amount:i.amount}));
      const name=row?.client||client.name||'';
      const label=manual?(due==null?'Project payment':'Project balance'):direct?'Project payment without an invoice':['Invoice '+row.number,row.reference&&'Estimate '+row.reference,row.changeNumber].filter(Boolean).join(' · ');
      const estimates=direct?docs.paymentEstimates(this.rows,p.id):[];
      const applyTo=manual?manual.options:selection?'':estimates.length?'<label>Apply payment to<select name="estimate"><option value="">Project only</option>'+
        estimates.map(r=>`<option value="${escape(r.id)}" ${estimates.length===1?'selected':''}>${escape(r.label)} · ${money(r.available)} unbilled</option>`).join('')+'</select></label>':'';
      const previous=!direct&&(OpsStore.data.payments?.some(x=>x.project_id===p.id)||OpsStore.data.pipeline_entries?.some(x=>x.project_id===p.id && Number(x.payments_received)>0));
      const pending=totals.received-totals.auto.received;
      const included=match&&manual?'<input type="hidden" name="accounting" value="match">':pending>0?'<label>How should this affect Financials?<select name="accounting" required>'+
        '<option value="">Choose payment type</option>'+
        '<option value="match" '+(match?'selected':'')+'>Already included in received to date ('+money(pending)+')</option>'+
        '<option value="new">New payment · increase received to date</option></select></label>':'';
      if(match&&pending<=0)throw Error('This payment is already accounted for. Reopen Receipts.');
      const inPayments=this.dataset.kind==='payment'||this.hasAttribute('data-register');
      const popup=review(match?'Generate Receipt':manual?'Log Payment':'Record Payment',
        '<div class="bill-context"><strong>'+escape(name||p.name)+(name?' · '+escape(p.name):'')+'</strong><span>'+escape(label)+(due==null?'':' · '+money(Math.max(0,due))+' remaining')+'</span></div>'+
        (direct&&!name?field('client','Client name','','text',true):'')+
        applyTo+included+
        '<div class="bill-pair">'+field('amount','Amount received',direct?'':dollars(match?Math.min(pending,due):due),'number',true)+field('date','Date received',match?'':today(),'date',true)+'</div>'+
        '<div class="bill-pair">'+(match?methodsField().replace('<select name="method">','<select name="method" required><option value="">Choose method</option>'):methodsField())+
        field('reference','Check # or reference')+'</div>'+
        field('purpose','Payment for',direct?(totals.received>0&&due>0?'Progress payment':'Project payment'):row.items[0]?.description||'Invoice payment','text',true)+
        (previous?'<p>Separate project payments are excluded from this balance. Reprint existing payments from Receipts.</p>':'')+
        (lines.length?'<details><summary>Review work ('+lines.length+')</summary><ul>'+lines.map(i=>'<li>'+escape(i.description)+(Number.isSafeInteger(i.amount)?' · '+money(i.amount):'')+'</li>').join('')+'</ul></details>':'')+
        '<output data-pay-preview aria-live="polite"></output>',
        inPayments?'Save payment':'Save payment & view receipt',async f=>{
          if(!f.purpose.trim())throw Error('Enter what the payment covers.');
          const chosen=manual?.invoice(f.invoice);
          if(chosen){
            await docs.pay(chosen.id,{...f,token,expectedRevision:chosen.revision},scope,manual.guard(f));
          }else if(direct){
            if(selection)f.estimate=selection.estimateId;
            if(manual)f.estimate=manual.estimate(docs.cents(f.amount));
            const payer=name||f.client?.trim();
            if(!payer)throw Error('Enter a client name.');
            await docs.directReceipt(scope,{projectId:p.id,project:p.name,clientId:p.client_id||'',client:payer,
              clientDetails:client.address||p.address||'',clientEmail:client.email||'',clientPhone:client.phone||'',
              seller:'Pensacola Home Remodeling LLC'},f,token,manual?manual.guard(f):selection?.guard);
          }else await docs.pay(id,{...f,token,expectedRevision:row.revision},scope,selection?.guard);
          if(scope===docs.owner()){
            if(this.book?.isConnected){
              this.book._docView={scope,filter:'receipt',search:''};
              await docs.reload(this.book,scope);this.book.scrollTop=0;
            }else if(!inPayments){
              const root=[...document.querySelectorAll('.pp-root')].find(el=>el.dataset.projectContextId===p.id&&!el.querySelector('[data-pp-section=billing]').hidden);
              root?.querySelector('[data-action=portalBilling][data-id=receipts]')?.click();
            }
          }
        });
      popup.classList.add('job-bill-dialog');
      const payForm=popup.querySelector('form'),fields=payForm.elements;
      if(document.querySelector('dialog.purchase-editor[open]')){
        const pair=fields.date.closest('.bill-pair');
        pair.classList.add('register-received');
        pair.prepend(fields.date.closest('label'));
      }
      if(selection){
        fields.amount.value=dollars(selection.amount);
        fields.purpose.value=selection.label;
      }
      if(manual){
        if(match)fields.amount.value=dollars(Math.min(manual.limit('',true)??pending,pending));
        fields.amount.focus();
      }
      fields.amount.min='0.01';fields.amount.inputMode='decimal';
      fields.date.max=today();
      const previewPayment=()=>{
        const matched=fields.accounting?.value==='match';
        let limit=matched?(direct?pending:Math.min(pending,due)):due;
        if(selection)limit=Math.min(limit??selection.amount,selection.amount);
        const target=fields.invoice?.value||'';
        if(manual)limit=manual.limit(target,matched);
        fields.amount.max=limit==null?'':dollars(Math.max(0,limit));
        let n=0;
        try{n=docs.cents(fields.amount.value||'0');}catch{}
        if(direct&&totals.received>0&&due>0&&['Progress payment','Remaining balance'].includes(fields.purpose.value)){
          fields.purpose.value=!matched&&n===due?'Remaining balance':'Progress payment';
        }
        if(!direct&&['Final payment','Remaining balance','Progress payment'].includes(fields.purpose.value)&&
            /^(Final payment|Remaining balance)$/.test(row.items[0]?.description)){
          fields.purpose.value=n>0&&n<due?'Progress payment':row.items[0].description;
        }
        const remaining=totals.remaining;
        payForm.querySelector('[data-pay-preview]').textContent=fields.accounting&&!fields.accounting.value?
          'Choose whether this payment is already included in the amount received.':
          manual?manual.preview(n,target,matched):
          matched?'This receipt will leave the project balance unchanged.':
          remaining==null?'Saving creates a receipt.':'Project balance after payment: '+money(Math.max(0,remaining-n));
      };
      fields.amount.addEventListener('input',previewPayment);
      fields.accounting?.addEventListener('change',previewPayment);
      fields.invoice?.addEventListener('change',previewPayment);
      previewPayment();
      const dateInput=popup.querySelector('[name=date]');
      const warning=document.createElement('small');
      warning.setAttribute('role','status');
      dateInput.closest('.bill-pair').after(warning);
      const latest=[...(this.rows||[]).filter(r=>!r.deleted&&r.type==='receipt'&&(r.projectId||r.invoice?.projectId)===p.id),
        ...OpsStore.data.payments.filter(r=>r.project_id===p.id)].map(r=>r.date).filter(Boolean).sort().at(-1);
      const warn=()=>{
        const value=dateInput.value;
        warning.textContent=value&&value<latest?'A later payment is on file. This receipt shows the balance on the selected date. Existing copies stay unchanged.':
          value&&value<today()?'This receipt shows the balance on the selected date. Later payments are excluded.':'';
        warning.hidden=!warning.textContent;
      };
      dateInput.addEventListener('input',warn);dateInput.addEventListener('change',warn);warn();
    }
    async preview(row,p,client){
        const scope=docs.owner(),receipt=docs.isReceipt(row);
        const [blob,phoneBlob]=await Promise.all([docs.sourceBlob(row),receipt?docs.receiptPdf(row,'phone'):null]);
        if(scope!==docs.owner())return;
        const title=receipt?'Receipt-'+row.number+'.pdf':row.fileName||row.number+'.pdf';
        const url=URL.createObjectURL(blob),phoneUrl=phoneBlob&&URL.createObjectURL(phoneBlob);
        const dialog=modal(receipt?'Payment receipt # '+row.number:title,'<iframe title="PDF preview" style="width:min(78vw,900px);height:60vh;border:0"></iframe><p><a download>Download PDF</a></p><div class="notice-preview"><button type="button" data-send-preview aria-haspopup="dialog">'+sendLabel(row)+'</button><button type="button" data-close-preview>Close</button></div>');
        dialog.querySelector('iframe').src=(phoneUrl&&matchMedia('(max-width:640px)').matches?phoneUrl:url)+'#view=Fit';
        const download=dialog.querySelector('a');
        download.href=url;download.download=title;
        if((row.creditApplied||docs.correctedInvoice(row)||docs.needsInvoiceRefresh(row))&&row.file){
          const original=document.createElement('a');
          original.href=URL.createObjectURL(row.file);original.download='Original-'+title;original.textContent='Original invoice';
          download.after(' · ',original);
          dialog.addEventListener('close',()=>URL.revokeObjectURL(original.href),{once:true});
        }
        const send=dialog.querySelector('[data-send-preview]');
        send.disabled=row.type==='invoice'&&row.status==='draft';
        send.onclick=()=>{dialog.close();HubNotices.compose(row,scope);};
        if(receipt){
          const print=document.createElement('a'),phone=document.createElement('a');
          print.href=url;print.target='_blank';print.rel='noopener';print.textContent='Open printable PDF';
          phone.href=phoneUrl;phone.download='Receipt-'+row.number+'-Phone.pdf';phone.textContent='Phone PDF';
          download.textContent='Letter PDF';
          download.before(print,' · ',phone,' · ');
        }
        dialog.querySelector('[data-close-preview]').onclick=()=>dialog.close();
        dialog.addEventListener('close',()=>{
          URL.revokeObjectURL(url);
          if(phoneUrl)URL.revokeObjectURL(phoneUrl);
        },{once:true});
    }
    async action(action,id){
      if(this.hasAttribute('data-register')&&(this.scope!==docs.owner()||!this.project||!ownsJob(this.dataset.job)))
        throw Error('Reopen the project.');
      if(action==='jump'){this.closest('.pp-root')?.querySelector('[data-action=portalBilling][data-id="'+id+'"]')?.click();return;}
      if(action==='convert'){
        const draft=await HubEstimateBuilder.convert(id,this.scope);
        if(this.scope===docs.owner())return this.action('draft',draft.id);
        return;
      }
      if(action==='draft'||action==='native'||action==='newNative'){
        const center=OpsWidgets.openBusinessSection(action==='draft'?'opsInvoices':'opsEstimateImport'),el=center?._child;
        if(!el)return;
        el._targetJob=this.dataset.job;
        await el._docReady;
        if(!el.isConnected||this.scope!==docs.owner())return;
        if(action==='draft')await docs.edit(el,id,this.scope);
        else await HubEstimateBuilder.open(el,id||null);
        return;
      }
      let row=this.rows.find(r=>r.id===id);
      const p=this.project, scope=this.scope;
      if(action==='editPayment'||action==='editLegacyPayment'){
        if(!p||this.dataset.kind!=='payment')throw Error('Reopen Payments.');
        const legacy=action==='editLegacyPayment';
        if(legacy)row=OpsStore.data.payments.find(r=>r.id===id&&r.project_id===p.id);
        return editPayment(p,row,scope,legacy);
      }
      if(action==='removePayment'){
        if(!p||!row||receiptJob(row)!==p.id)throw Error('Reopen this project and check the payment.');
        return confirmPaymentRemoval(row,scope);
      }
      if(action==='generateInvoice'){
        if(!p||scope!==docs.owner())throw Error('Reopen this project.');
        const options=invoiceSources(this.rows,p.id);
        if(!options.length)throw Error('No amount remains to invoice.');
        if(options.length===1)return this.action('issue',options[0].id);
        return review('Generate Invoice','<label>Choose estimate<select name="estimate" required><option value="">Choose an estimate</option>'+
          options.map(r=>'<option value="'+escape(r.id)+'">'+escape(r.label)+' · '+money(r.available)+' available</option>').join('')+
          '</select></label>','Continue',f=>this.action('issue',f.estimate));
      }
      if(action==='recordPayment'||action==='matchReceipt'||action==='paidInvoice'){
        if(!p||scope!==docs.owner())throw Error('Reopen this project.');
        return action==='paidInvoice'?paidInvoice(p,id,scope):docs.openManualPayment(p.id,action==='matchReceipt');
      }
      if(action==='oldReceipt' && p){
        const payment=OpsStore.data.payments.find(r=>r.id===id && r.project_id===p.id);
        if(!payment)throw Error('Payment unavailable.');
        const savedId='payment-pdf-'+id;
        row=await docs.mutate(scope,(rows,put)=>{
          const existing=rows.find(r=>r.id===savedId);
          if(existing)return existing;
          // Assign the same number shown in the preview, including unprinted payments.
          const pending=OpsStore.data.payments.filter(x=>x.project_id===p.id&&!rows.some(r=>r.id==='payment-pdf-'+x.id))
            .map(x=>legacyReceipt(x,p));
          docs.numberReceipts([...rows,...pending]);
          const receipt=pending.find(r=>r.id===savedId);
          put(receipt);return receipt;
        });
        action='view';
      }
      if(!row || !p || scope!==docs.owner())throw Error('Reopen this project.');
      const client=OpsStore.data.clients.find(c=>c.id===p.client_id)||{};
      if(action==='removeInvoice' && row.type==='invoice'){
        const message='<p>Remove invoice <strong>'+escape(row.number)+'</strong> from <strong>'+escape(p.name)+'</strong>?</p>'+
          (row.paid?'<p>Recorded payments and receipts will stay in the project.</p>':'');
        review('Remove invoice from project',message,'Remove invoice',()=>docs.removeDocument(id,scope,p.id));
        return;
      }
      if(action==='detach'){
        const label=row.fileName||row.number||'Estimate';
        review('Remove estimate from project','<p>Detach <strong>'+escape(label)+'</strong> from <strong>'+escape(p.name)+'</strong>? Unlinked estimates are hidden. Existing invoices and receipts are kept.</p>', 'Remove estimate', async ()=>{
          await docs.mutate(scope,(rows,put)=>{
            const current=rows.find(item=>item.id===id && item.type==='estimate' && item.projectId===p.id && !item.deleted);
            if(!current)throw Error('This estimate is no longer attached to this project.');
            put({...current,projectId:'',clientId:'',useTotal:false});
          });
        });
        return;
      }
      if(action==='view')return this.preview(row,p,client);

      if(action==='issue'||action==='matchIssue'){
        const figures=window.OpsWidgets.projectTotals(p.id);
        const match=action==='matchIssue',pending=figures.received-figures.auto.received;
        if(match&&pending<=0)throw Error('Reopen Receipts to check the latest balance.');
        const plan=invoicePlan(this.rows,row,match),ref=estimateRef(row),selection=this.selectedCheck;
        const {credit,available}=plan;
        if(!(available>0))throw Error('No amount remains to invoice on this estimate.');
        if(selection){
          plan.forCheck=true;
          plan.milestone={label:selection.label,due:selection.due,amount:Math.min(available,selection.amount)};
        }
        const draft=unassignedDraft(await docs.list(scope),row,p);
        const draftNote=draft?'<p>Generating will use draft #'+escape(draft.number)+' ('+money(docs.total(draft))+') and replace its line items and totals with the bill below. Cancel to keep the draft unchanged.</p>':'';
        let parsed=row.native?HubEstimateBuilder.snapshot(row):row.parsed||{};
        if(!parsed.subjects?.length&&!parsed.items?.length&&row.file){
          try { parsed={...parsed,...docs.parse(await docs.extract(row.file))}; } catch { /* Use the saved estimate items. */ }
        }
        if(scope!==docs.owner())throw Error('Reopen this project.');
        const subjects=(parsed.subjects?.length?parsed.subjects:parsed.items||row.items||[]).filter(i=>i.description&&i.details!=='See attached original estimate.');
        const subjectList=subjects.length?'<details><summary>Estimate line items ('+subjects.length+')</summary><ul>'+subjects.map(i=>'<li>'+escape(i.description)+'</li>').join('')+'</ul></details>':'<p>No estimate headers found. Enter the work to show in Description.</p>';
        const popup=review('Generate Invoice',
          '<div class="bill-context"><strong>'+escape(p.name)+'</strong><span>'+escape(ref?'Estimate #'+ref:'Project estimate')+' · '+money(available)+' available</span></div>'+
          draftNote+(match?'':invoiceChoices(plan))+
          '<div class="bill-pair bill-amount">'+field('amount','Invoice amount',match?dollars(Math.min(pending,available)):'','number',true)+
          field('label','Description',match?'Progress payment':'','text',true)+'</div>'+
          (match?'':'<output data-after-invoice aria-live="polite"></output>')+
          '<div class="bill-pair">'+field('date','Invoice date',today(),'date',true)+field('due','Due date',today(),'date')+'</div>'+
          '<div class="bill-pair">'+field('client','Bill to',draft?.client||client.name||row.client||parsed.client,'text',true)+field('email','Email',draft?.clientEmail??(client.email||row.clientEmail||parsed.clientEmail),'email')+'</div>'+
          (subjects.length?subjectList:'')+invoiceNote,draft?'Use draft & generate invoice':match?'Generate Invoice & Continue':'Generate Invoice',async f=>{
          const amount=docs.cents(f.amount);
          if(!amount||amount>available)throw Error('Enter an amount between $0.01 and '+money(available)+'.');
          const mode=match?'custom':f.billingMode;
          if(!['remaining','custom','milestone'].includes(mode)||mode==='remaining'&&amount!==available||
              mode==='milestone'&&plan.milestone&&amount!==plan.milestone.amount)throw Error('Choose Custom amount to enter a different amount.');
          if(!f.label.trim()||!f.client.trim())throw Error('Enter the description and client name.');
          if(amount<available&&/^(final payment|remaining balance)$/i.test(f.label.trim()))f.label='Progress payment';
          if(match&&amount>pending)throw Error('Enter the amount already included in Financials.');
          if(f.due&&f.due<f.date)throw Error('Due date cannot precede invoice date.');
          const inv={...draft,id:draft?.id||crypto.randomUUID(),type:'invoice',billingMode:mode,
            number:draft?.number||await docs.nextInvoiceNumber(scope,ref),status:'issued',revision:(draft?.revision||0)+1,
            paid:0,date:f.date,created:draft?.created||new Date().toISOString(),estimateId:id,reference:ref,
            projectId:p.id,clientId:p.client_id,project:p.name,client:f.client.trim(),clientEmail:f.email,
            clientDetails:draft?.clientDetails??(client.address||parsed.clientDetails||p.address||''),
            seller:draft?.seller||row.seller||parsed.seller||'Pensacola Home Remodeling LLC',
            sellerDetails:draft?.sellerDetails??(row.sellerDetails||''),due:f.due,
            items:[{description:f.label.trim(),amount,details:''}],tax:0,discount:0,notes:draft?.notes||'',warnings:[]};
          if(draft)inv.issued=new Date().toISOString();
          inv.estimateSubjects=subjects.map(({description,amount,quantity,cost,section})=>({description,amount,quantity,cost,section}));
          if(credit&&inv.estimateSubjects.length)inv.estimateSubjects.push({description:'Approved credit',amount:-credit});
          inv.estimateTotal=plan.total;
          inv.estimateTax=parsed.tax||0;
          inv.estimateDiscount=parsed.discount||0;
          inv.billingPayments=this.rows.filter(r=>r.type==='receipt'&&!r.deleted&&r.invoice?.estimateId===id)
            .sort(docs.paymentOrder)
            .map(r=>({date:r.date,label:r.method||'Payment',amount:r.amount}));
          inv.clientPhone=client.phone||'';
          inv.schedule=plan.schedule;
          if(selection)Object.assign(inv,selection.link);
          inv.file=await docs.pdf(inv);
          inv.pdfDesign=docs.invoiceDesign;
          await docs.mutate(scope,(rows,put)=>{
            const current=rows.find(r=>r.id===id&&!r.deleted&&r.projectId===p.id);
            if(!current||current.revision!==row.revision||current.estimateDecision==='Declined'||current.status==='declined')
              throw Error('The estimate changed. Reopen the project.');
            const latestDraft=unassignedDraft(rows,current,p);
            if(latestDraft?.id!==draft?.id||latestDraft?.number!==draft?.number||latestDraft?.revision!==draft?.revision)
              throw Error('The invoice draft changed. Reopen Generate Invoice to review it.');
            if(selection)selection.guard(rows,amount);
            const check=invoicePlan(rows,current,match);
            if(credit!==check.credit||check.available!==available||check.billed!==plan.billed||plan.total!==check.total)
              throw Error('The amount available changed. Reopen Generate Invoice to review it.');
            if(draft?rows.some(r=>r.type==='invoice'&&r.id!==inv.id&&String(r.number).toUpperCase()===String(inv.number).toUpperCase()):
                docs.invoiceNumber(rows,ref)!==inv.number)throw Error('Another invoice was generated. Click Generate Invoice again.');
            put(inv);
          });
          const root=[...document.querySelectorAll('.pp-root')].find(el=>el.dataset.projectContextId===p.id&&!el.querySelector('[data-pp-section=billing]').hidden);
          root?.querySelector('[data-action=portalBilling][data-id=invoices]')?.click();
          if(match&&scope===docs.owner())await this.collect(inv,p,client,scope,true);
        });
        popup.classList.add('job-bill-dialog');
        if(!match)configureInvoice(popup,plan);
      }
      if(action==='pay'||action==='matchPay')return this.collect(row,p,client,scope,action==='matchPay');

    }
  }
  customElements.define('hub-job-docs',JobDocuments);
  docs.checkReceipts=async(projectId,check,action,el)=>{
    const scope=docs.owner(),p=OpsStore.data.projects.find(x=>x.id===projectId);
    const rows=await docs.list(scope);
    if(!p||!ownsJob(projectId)||!el.isConnected||scope!==docs.owner())throw Error('Reopen this project.');
    const ids=check.receiptIds||[check.receiptId];
    const receipts=rows.filter(r=>r.type==='receipt'&&receiptJob(r)===projectId&&ids.includes(r.id));
    if(!receipts.length||receipts.length!==ids.length)throw Error('The payment changed. Reopen Financials.');
    const issue=action==='paidInvoice';
    const open=id=>{
      if(!receipts.some(r=>r.id===id)||!ownsJob(projectId)||scope!==docs.owner())throw Error('Reopen this project.');
      return issue?paidInvoice(p,id,scope):docs.showRecord(el,'view',id,scope);
    };
    if(receipts.length===1)return open(receipts[0].id);
    const options=receipts.sort((a,b)=>b.date.localeCompare(a.date)).map(r=>
      '<option value="'+escape(r.id)+'">'+escape(r.date+' · '+money(r.amount)+' · #'+r.number)+'</option>').join('');
    review(check.label,'<label>Payment<select name="receipt">'+options+'</select></label>',
      issue?'Generate Invoice':'View Receipt',f=>open(f.receipt)).classList.add('job-bill-dialog');
  };
  const paymentSignature=(records,id)=>JSON.stringify(records.filter(r=>!r.deleted&&receiptJob(r)===id&&
    ['invoice','receipt','estimate'].includes(r.type)).map(r=>[r.id,r.revision,r.amount,r.paid,r.status,
      r.estimateDecision,r.quoted,r.invoiceId,r.creditApplied||0]).sort((a,b)=>a[0].localeCompare(b[0])));
  docs.openManualPayment=async(id,match=false,matchedAmount)=>{
    const scope=docs.owner(),p=OpsStore.data.projects.find(x=>x.id===id);
    const stale=()=>{throw Error('Project payments changed. Reopen Log Payment.');};
    const valid=()=>scope===docs.owner()&&scope===scopeKey&&!readFailed&&p&&ownsJob(id)&&
      OpsStore.data.projects.some(x=>x.id===id&&x.client_id===p.client_id);
    if(!valid())stale();
    const rows=(await docs.list(scope)).filter(r=>receiptJob(r)===id);
    if(!valid())stale();
    const totals=OpsWidgets.projectTotals(id),before=paymentSignature(rows,id);
    if(rows.reduce((sum,r)=>r.type==='receipt'?sum+r.amount:sum,0)!==(HubJobTotals(id)?.received||0))stale();
    const pending=totals.received-totals.auto.received;
    const open=rows.filter(openBill),reserved=open.reduce((sum,r)=>sum+docs.balance(r),0);
    const options=open.length?'<label>Apply payment to<select name="invoice"><option value="">Project only · No invoice</option>'+
      open.map(b=>'<option value="'+escape(b.id)+'">Invoice #'+escape(b.number)+' · '+money(docs.balance(b))+' due</option>').join('')+
      '</select></label>':'';
    const invoice=key=>{
      if(!key)return null;
      const bill=open.find(r=>r.id===key);
      if(!bill)stale();
      return bill;
    };
    const limit=(key,matched)=>{
      const bill=invoice(key),left=matched?Math.min(pending,matchedAmount??pending):totals.remaining;
      if(bill)return Math.min(left??Infinity,docs.balance(bill));
      return left==null?null:Math.max(0,left-(matched?0:reserved));
    };
    const schedule=scheduledChecks(rows);
    const choices=docs.paymentEstimates(rows,id);
    const estimate=n=>{
      const first=schedule.find(c=>c.amount>c.invoiced);
      const source=first?.estimateId?choices.find(o=>o.id===first.estimateId):choices.length===1?choices[0]:null;
      return source&&n<=source.available?source.id:'';
    };
    const guard=f=>(current,amount)=>{
      const now=OpsWidgets.projectTotals(id),matched=f.accounting==='match';
      if(match&&!matched||pending>0&&!['match','new'].includes(f.accounting))stale();
      if(!valid()||before!==paymentSignature(current,id)||now.received!==totals.received||
        now.remaining!==totals.remaining||now.auto.received!==totals.auto.received)stale();
      const max=limit(f.invoice,matched);
      if(max!=null&&amount>max)throw Error('The available balance is '+money(max)+'.');
      if(f.invoice)return {};
      // Preserve the preview's first milestone even if a bill is posted at the same instant.
      const first=schedule.find(c=>c.amount>c.invoiced);
      return {manualPayment:true,checkKey:first?.key||''};
    };
    function preview(n,key,matched){
      const max=limit(key,matched);
      if(!key&&reserved&&!matched&&max!=null&&(!max||n>max))
        return money(reserved)+' is on open invoices. Choose an invoice above or enter up to '+money(max)+' for the project only.';
      if(max!=null&&n>max)return 'Available amount: '+money(max)+'.';
      if(matched)return 'This receipt will leave the project balance unchanged.';
      const balance=totals.remaining==null?'': 'Balance after payment: '+money(totals.remaining-n)+'.';
      if(!n||key)return balance||'Saving creates a receipt.';
      let left=n;
      const parts=[];
      for(const c of schedule){
        if(!left)break;
        const amount=Math.min(left,c.amount-c.invoiced);
        if(amount>0){parts.push(c.label+' '+money(amount));left-=amount;}
      }
      if(left)parts.push('Project '+money(left));
      return 'No invoice · '+parts.join(' + ')+'. '+balance;
    }
    const helper=document.createElement('hub-job-docs');
    helper.dataset.kind='payment';helper.dataset.job=id;helper.scope=scope;helper.rows=rows;
    helper.manualPayment={options,invoice,limit,guard,estimate,preview};
    return helper.collect(null,p,OpsStore.data.clients.find(c=>c.id===p.client_id)||{},scope,match);
  };
  // Route a selected check through the same dialogs and transactions as
  // Project Billing. Opening the dialog never creates an invoice or a payment.
  docs.openCheck=async(projectId,check,action,part=null)=>{
    const scope=docs.owner(),job=()=>OpsStore.data.projects.find(p=>p.id===projectId);
    const stale=()=>{throw Error(part?'Payments changed. Reopen Payments and select the amount again.':
      'The check changed. Reopen Financials and select it again.');};
    if(part&&(action!=='invoice'||!Number.isSafeInteger(part.amount)||part.amount<=0))stale();
    if(!check||(!check.key&&!part)||!['invoice','payment'].includes(action)||scope!==scopeKey||readFailed||!job()||!ownsJob(projectId))stale();
    const relevant=r=>!r.deleted&&receiptJob(r)===projectId&&['estimate','invoice','receipt'].includes(r.type);
    const rows=(await docs.list(scope)).filter(relevant);
    if(scope!==docs.owner()||!job()||!ownsJob(projectId))stale();
    const fresh=scheduledChecks(rows),current=fresh.find(c=>c.key===check.key);
    if(part){
      const allocations=list=>JSON.stringify(list.map(c=>[c.key,c.amount,c.paid,c.evidence,c.openBills]));
      if(!part.current()||allocations(fresh)!==allocations(docs.projectSchedule(projectId)))stale();
    }
    const manual=check.key==='remainder'||check.key?.startsWith('dashboard:');
    if(!current&&!manual&&check.key)stale();
    if(current&&(check.invoiceId||'')!==current.invoiceId||
       current&&check.evidence!=null&&check.evidence!==current.evidence)stale();
    const totals=OpsWidgets.projectTotals(projectId);
    const left=part?part.amount:check.amount-(check.paid||0);
    const bill=current?.invoiceBalance&&rows.find(r=>r.id===current.invoiceId&&openBill(r));
    let amount=Math.min(left,totals.remaining??left);
    if(current)amount=Math.min(amount,current.amount-(part?current.invoiced:current.paid));
    if(bill&&!part){
      if(action==='invoice')throw Error('This check already has an open invoice.');
      amount=Math.min(amount,current.invoiceBalance,docs.balance(bill));
    }else if(totals.remaining!=null){
      // Keep the unpaid portion of any other invoice reserved.
      const reserved=rows.filter(openBill).reduce((n,r)=>n+docs.balance(r),0);
      amount=Math.min(amount,totals.remaining-reserved);
    }
    if(!Number.isSafeInteger(amount)||amount<=0)throw Error('There is no unpaid amount available for this check.');
    const signature=records=>JSON.stringify(records.filter(relevant)
      .map(r=>[r.id,r.revision,r.amount,r.paid,r.status,r.estimateDecision,r.quoted]).sort((a,b)=>a[0].localeCompare(b[0])));
    const before=signature(rows);
    // A custom payment is only a suggested description and amount. Never turn
    // it into another billing milestone or a second forecast check.
    const link=check.key?{checkKey:check.key}:{};
    if(manual)link.checkSource={key:check.key,label:check.label,amount:check.amount,due:printedDate(check.due)};
    const guard=(records,value)=>{
      if(scope!==docs.owner()||!job()||!ownsJob(projectId)||signature(records)!==before||
          OpsWidgets.projectTotals(projectId).remaining!==totals.remaining||(part&&!part.current()))stale();
      if(value>amount)throw Error('This check has '+money(amount)+' available.');
      return link;
    };
    const helper=document.createElement('hub-job-docs');
    helper.dataset.job=projectId;helper.dataset.kind='payment';helper.scope=scope;helper.rows=rows;
    const estimateId=current?.estimateId||check.estimateId||'';
    helper.selectedCheck={link,amount,label:check.label||current?.label||'Project payment',
      due:printedDate(check.due),estimateId,guard};
    if(action==='payment'){
      const client=OpsStore.data.clients.find(c=>c.id===job().client_id)||{};
      return helper.collect(bill||null,job(),client,scope);
    }
    const choices=invoiceSources(rows,projectId);
    if(estimateId&&!choices.some(c=>c.id===estimateId))throw Error('Check the balance and any draft invoices on this estimate.');
    if(!choices.length)throw Error('Add an estimate with an unbilled balance to generate an invoice.');
    return estimateId?helper.action('issue',estimateId):helper.action('generateInvoice');
  };
  docs.chooseProject=(name,callback,allowDraft=false,estimateOnly=false)=>{
    const projects=OpsStore.data.projects.filter(p=>p.status!=='archived').sort((a,b)=>a.name.localeCompare(b.name));
    review('Choose a project',`<p>${escape(name)}</p><label>Project<select name="project" required><option value="">Choose a project…</option>${projects.map(p=>`<option value="${escape(p.id)}">${escape(p.name)} · ${escape(OpsStore.data.clients.find(c=>c.id===p.client_id)?.name)}</option>`).join('')}${allowDraft?'<option value="standalone">No project · '+(estimateOnly?'estimate only':'create a standalone draft')+'</option>':''}</select></label>`,'Continue',f=>{
      if(allowDraft&&f.project==='standalone')return callback(null);
      const project=projects.find(p=>p.id===f.project);
      if(!project)throw Error('Choose a project first.');
      return callback(project);
    });
  };
  docs.showRecord=async (el,action,id,scope)=>{
    const row=await docs.get(id,scope);
    if(!el.isConnected||scope!==docs.owner())return;
    if(action==='removePayment')return confirmPaymentRemoval(row,scope,async()=>{
      if(el.isConnected&&el._docScope===scope)await docs.reload(el,scope);
    });
    const data=row.invoice||row.parsed||row;
    const p=OpsStore.data.projects.find(p=>p.id===row.projectId)||{id:row.projectId,name:data.project||data.client||'Invoice'};
    const c=OpsStore.data.clients.find(c=>c.id===p.client_id)||{};
    if(action==='link'){
      return docs.chooseProject(row.fileName||'Estimate',async job=>{
        await docs.mutate(scope,(rows,put)=>{
          const original=rows.find(r=>r.id===id&&!r.deleted&&r.type==='estimate');
          if(!original||original.projectId)throw Error('Reopen the estimate and check its project.');
          if(rows.some(r=>r.type==='invoice'&&r.estimateId===id&&r.projectId&&r.projectId!==job.id))throw Error('An invoice for this estimate belongs to another project.');
          if(rows.some(r=>!r.deleted&&r.projectId===job.id&&r.hash&&r.hash===original.hash))throw Error('Already linked to this project.');
          put({...original,projectId:job.id,clientId:job.client_id,quoted:original.quoted??original.parsed?.expected,skipAutoTotal:true,useTotal:false});
        });
        await docs.reload(el,scope);
      });
    }
    const helper=document.createElement('hub-job-docs');
    helper.book=el;
    if(action==='collect')return helper.collect(row,p,c,scope);
    return helper.preview(row,p,c);
  };
})();
