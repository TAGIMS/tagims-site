/* Local append-only events. No writes to estimates or estimate_items. */
window.OpsProjectLedger=({S,D,esc,button,input,area,options,dialog,status})=>{
  const money=D.display;
  const entry=id=>S.data.pipeline_entries.find(e=>e.project_id===id);
  const orders=id=>S.data.change_orders.filter(c=>c.project_id===id);
  const state=c=>S.data.change_events.find(e=>e.change_id===c.id)?.decision||'draft';
  function recordedTotals(id){
    const e=entry(id),approved=orders(id).filter(c=>state(c)==='approved');
    const delta=approved.reduce((n,c)=>n+c.amount_cents,0);
    const base=e?.project_total==null?null:D.money(e.project_total);
    const received=D.money(e?.payments_received||0)+S.data.payments.filter(p=>p.project_id===id).reduce((n,p)=>n+p.amount_cents,0);
    const dayDelta=approved.reduce((n,c)=>n+c.days_delta,0);
    const baseDays=e?.remaining_workdays??window.OpsWorkflow?.duration(window.OpsWorkflow.latest(S.data,id)?.notes)?.days;
    const days=baseDays==null?null:Math.max(0,baseDays+dayDelta);
    return {base,total:base==null?null:base+delta,received,delta,dayDelta,deposit:e?.deposit_cents||0,days};
  }
  const figuresKey=()=>`tagims:project-figures:v1:${S.mode}:${S.user?.id||'demo'}`;
  function figures(){try{return JSON.parse(localStorage.getItem(figuresKey())||'{}');}catch{return {};}}
  // Manual amounts are totals to date, in cents. Only changes since the edit
  // should affect them. Receipts and project payments stay in their own ledgers.
  let schedule=()=>null;
  const setSchedule=fn=>{schedule=fn;};
  function savePlan(id,plan,days,initial){
    const all=figures(),current=totals(id);
    if(current.useManual!==initial.useManual||current.doneId!==initial.doneId||current.override!==initial.override||current.days!==initial.days||current.doneDate!==initial.doneDate||
        JSON.stringify(current.plan)!==JSON.stringify(initial.plan))throw Error('The plan changed. Reopen the project.');
    const m=all[id]||{};
    m.plan=plan;
    if(days==null){if(current.override){delete m.days;delete m.dayDeltaAtEntry;delete m.doneId;}}
    else {m.source="manual";m.days=days;m.dayDeltaAtEntry=current.dayDelta;m.doneId=current.doneId;}
    all[id]=m;
    localStorage.setItem(figuresKey(),JSON.stringify(all));
  }
  function totals(id,m=figures()[id]||{}){
    const t=recordedTotals(id),billing=window.HubJobTotals?.(id);
    const price=billing?.total??t.base??billing?.fallback??(billing?.nativeCount===1?billing.nativeAmount:null);
    t.total=price==null?null:price+t.delta;
    t.received+=billing?.received??0;
    const finish=schedule(id);
    t.doneId=finish?.id||'';
    t.doneDate=finish?.due_date||'';
    t.plan=m.plan||{};
    t.nextCheckDate=m.nextCheckDate||'';
    if(finish)t.days=finish.days;
    t.auto={total:t.total,received:t.received,days:t.days};
    const matchingDays=Number.isFinite(m.days)&&(m.doneId||'')===t.doneId;
    const hasEdits=matchingDays||Number.isFinite(m.total)||Number.isFinite(m.received)||Object.keys(m.inline||{}).length>0;
    t.useManual=m.source?m.source==='manual':hasEdits;
    t.manual=t.useManual?{...m.inline}:{};
    if(t.useManual&&Number.isFinite(m.total))t.total=m.total+t.delta-(m.deltaAtEntry??t.delta);
    if(t.useManual&&Number.isFinite(m.received)){
      const ready=window.HubOutstanding?.()!=null;
      // A receipt may document money that was already included in a manual total.
      // Keep reconciliation in the same transaction as the invoice and receipt.
      const matched=(billing?.matchedManual||0)-(m.matchedAtEntry||0);
      t.received=m.received+(ready?t.auto.received-(m.recordedAtEntry??t.auto.received)-matched:0);
    }
    // A newly linked DONE takes priority over an old fixed estimate.
    // Moving the same event keeps an explicit override until it is cleared.
    t.override=t.useManual&&matchingDays;
    if(t.override)t.days=t.doneId?m.days:Math.max(0,m.days+t.dayDelta-(m.dayDeltaAtEntry??t.dayDelta));
    if(t.override)t.manual.days=t.days;
    if(t.useManual&&Number.isFinite(m.total))t.manual.total=t.total;
    if(t.useManual&&Number.isFinite(m.received))t.manual.received=t.received;
    // Older entries could contain a stale, independently edited remaining amount.
    t.remaining=t.total==null?null:t.total-t.received;
    return t;
  }
  // Pin pre-existing edits only after the matching account's receipts have loaded.
  window.addEventListener('hub-project-billing-totals',()=>{
    if(S.mode==='signed-out'||window.HubOutstanding?.()==null)return;
    const all=figures();
    let changed=false;
    for(const [id,m] of Object.entries(all)){
      if(!Number.isFinite(m?.received)||Number.isFinite(m.recordedAtEntry)||!S.data.projects.some(p=>p.id===id))continue;
      m.recordedAtEntry=totals(id).auto.received;
      m.matchedAtEntry=window.HubJobTotals?.(id)?.matchedManual||0;
      changed=true;
    }
    if(!changed)return;
    try{localStorage.setItem(figuresKey(),JSON.stringify(all));}
    catch{status('Could not save payment adjustments. Check browser storage.',true);}
  });
  // A check date is a forecast, independent of the job's finish date and timesheet.
  const pendingCheck=r=>
    !/^(?:paid|received|cleared|deposited|cancell?ed|void(?:ed)?|complete[d]?|cashed|settled)\b/i.test(String(r.status||'').trim())&&
    (r.amount==null||r.amount===''||Number(r.amount)>0);
  const pendingChecks=id=>(window.GetHubProjectChecks?.(id)||[]).filter(pendingCheck);
  function projectCheckDate(id){
    const key=figuresKey(),job=S.data.projects.find(p=>p.id===id);
    const canEdit=()=>key===figuresKey()&&S.data.projects.some(p=>p.id===id&&
      (S.mode==='demo'||S.mode==='cloud'&&p.owner_id===S.user?.id));
    if(!job||!canEdit())throw Error('Reopen this project.');
    const initial=totals(id).nextCheckDate,checks=pendingChecks(id);
    const options=checks.map((r,i)=>{
      const label=[r.milestone||'Check '+(i+1),Number(r.amount)>0?money(Math.round(Number(r.amount)*100)):''].filter(Boolean).join(' · ');
      return '<option value="'+i+'">'+(i+1)+'. '+esc(label)+'</option>';
    }).join('');
    const which=checks.length>1?'<label>Check<select name="check" required><option value="">Choose a check</option>'+options+'</select></label>':
      checks.length?'<span>'+esc([checks[0].milestone,Number(checks[0].amount)>0?money(Math.round(Number(checks[0].amount)*100)):''].filter(Boolean).join(' · '))+'</span>':'';
    const message=checks.length?'This updates the linked check in Financial Dashboard.':
      initial?'Clear the date to use the next scheduled check or invoice due date.':'This estimate won’t create a payment or change an invoice due date.';
    const modal=dialog('Estimated check date','<strong>'+esc(job.name)+'</strong>'+which+
      input('date','Next check date',checks.length?'':initial,'date',checks.length>0||!initial)+'<small>'+message+'</small>',f=>{
      if(!canEdit()||totals(id).nextCheckDate!==initial||JSON.stringify(checks)!==JSON.stringify(pendingChecks(id)))
        throw Error('The project or its checks changed. Reopen the date editor.');
      const date=f.date;
      if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))
        throw Error('Choose a valid date.');
      if(checks.length){
        const target=checks[Number(f.check||0)];
        if(!target||target.date||!date||typeof FD==='undefined'||document.querySelector('.fd-root[inert]'))
          throw Error('Reopen the project after the checks finish loading.');
        const rows=FD.data.pipeline;
        const selected=rows.filter(r=>r.project_id===id&&pendingCheck(r))[Number(f.check||0)];
        const index=rows.indexOf(selected);
        if(index<0||JSON.stringify(selected)!==JSON.stringify(target))throw Error('This check has changed. Reopen the project.');
        rows[index].date=date;
        FD.save();
        document.querySelectorAll('[data-fd-path="pipeline.'+index+'.date"]').forEach(el=>el.value=date);
        FD.refresh();
      }else{
        // Do not add a new Dashboard row just to remember a date. A pipeline
        // row also enrolls a project in the dashboard's payroll calculations.
        const all=JSON.parse(localStorage.getItem(key)||'{}');
        const m=all[id]??={};
        if(date)m.nextCheckDate=date;else delete m.nextCheckDate;
        localStorage.setItem(key,JSON.stringify(all));
      }
    },'Save date');
    modal.classList.add('project-check-date');
  }


  const editable=new Set(['total','received','invoiced','logged','days','materials','labor','misc','disposal']);
  function saveFigure(id,key,value,preview=false){
    const p=S.data.projects.find(p=>p.id===id);
    if(!p||!(S.mode==='demo'||S.mode==='cloud'&&p.owner_id===S.user?.id))throw Error('Reopen this project.');
    const all=JSON.parse(localStorage.getItem(figuresKey())||'{}');
    const m=all[id]||{};
    const t=totals(id,m);
    if(key==='source'){
      if(!['project','manual'].includes(value))throw Error('Choose a source.');
      m.source=value;
    }else{
      if(!editable.has(key)||value!=null&&(!Number.isSafeInteger(value)||value<0||value>(key==='days'?3650:99999999999)))
        throw Error('Check this value.');
      if(value!=null)m.source='manual';
      if(key==='total'){
        if(value==null){delete m.total;delete m.deltaAtEntry;}
        else {m.total=value;m.deltaAtEntry=t.delta;}
      }else if(key==='received'){
        if(window.HubOutstanding?.()==null)throw Error('Wait for payments to load and try again.');
        if(value==null){delete m.received;delete m.recordedAtEntry;delete m.matchedAtEntry;}
        else{
          m.received=value;
          m.recordedAtEntry=t.auto.received;
          m.matchedAtEntry=window.HubJobTotals?.(id)?.matchedManual||0;
        }
      }else if(key==='days'){
        if(value==null){delete m.days;delete m.doneId;delete m.dayDeltaAtEntry;}
        else {m.days=value;m.doneId=t.doneId;m.dayDeltaAtEntry=t.dayDelta;}
      }else{
        m.inline={...m.inline};
        if(value==null)delete m.inline[key];else m.inline[key]=value;
      }
    }
    if(!preview){
      all[id]=m;
      localStorage.setItem(figuresKey(),JSON.stringify(all));
    }
    return totals(id,m);
  }
  const orderKey=()=>`tagims:project-order:v1:${S.user?.id||'signed-out'}`;
  function ordered(){let personal=[];if(S.mode==='cloud'&&S.user?.id)try{const saved=JSON.parse(localStorage.getItem(orderKey())||'[]');if(Array.isArray(saved))personal=saved;}catch{}const rank=p=>personal.includes(p.id)?personal.indexOf(p.id):(p.queue_position??entry(p.id)?.position??(p.status==='active'?1e8:1e9));return [...S.data.projects].sort((a,b)=>Number(['complete','completed','archived'].includes(a.status))-Number(['complete','completed','archived'].includes(b.status))||rank(a)-rank(b)||String(a.created_at).localeCompare(String(b.created_at))||a.id.localeCompare(b.id));}
  const timeline=d=>d==null?'Not set':d>=10?`${+(d/5).toFixed(1)} weeks`:`${d} workdays`;
  function metrics(id){const t=totals(id);return `<dl class="ops-project-metrics">${[['Project total',t.total==null?'Not set':money(t.total)],['Received',money(t.received)],['Remaining',t.total==null?'Not set':money(t.remaining)],['Timeline',timeline(t.days)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;}
  function edit(id){const e=entry(id);dialog('Project budget & timeline',input('project_total','Original project total',e?.project_total??'')+input('deposit','Deposit requested',((e?.deposit_cents||0)/100))+input('days','Remaining workdays (5 per week)',e?.remaining_workdays??'','number')+'<p class="ops-muted">Deposit requested is not a payment. Record money received separately. Approved change orders are added automatically.</p>',f=>S.projectBudget(id,{project_total:f.project_total===''?null:D.money(f.project_total)/100,deposit_cents:D.money(f.deposit||0),remaining_workdays:f.days===''?null:Number(f.days)}));}
  function payment(id){if(!S.data.projects.length)throw new Error('Create a project first.');dialog('Record payment',(!id?`<label>Project<select name="project_id" required><option value="">Choose project</option>${options(S.data.projects.map(p=>[p.id,p.name]))}</select></label>`:'')+input('amount','Amount received','','text',true)+`<label>Type<select name="kind">${options([['payment','Progress payment'],['deposit','Deposit'],['final','Final payment']])}</select></label>`+input('date','Received date',new Date().toISOString().slice(0,10),'date',true)+input('reference','Reference / method','','text',true)+'<p class="ops-muted">Records a payment already received. Does not charge the client.</p>',f=>S.appendProjectRecord('payment',{project_id:id||f.project_id,amount_cents:D.money(f.amount),kind:f.kind,date:f.date,reference:f.reference}));}

  const localDay=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  function newChange(id){
    if(!S.data.projects.length)throw Error('Create a project first.');
    const fixed=S.data.projects.find(p=>p.id===id);
    const pick=fixed?`<strong>${esc(fixed.name)}</strong><input type="hidden" name="project_id" value="${esc(id)}">`:
      `<label>Project<select name="project_id">${options(S.data.projects.map(p=>[p.id,p.name]),id)}</select></label>`;
    const el=dialog('New change order',pick+input('title','Change title','','text',true)+area('scope','Work added or removed','',3)+
      `<div class="od-pair"><label>Type<select name="direction">${options([['add','Add to price'],['credit','Credit to client']])}</select></label>${input('amount','Amount ($)','','text',true)}</div>`+
      input('days','Workday change (negative to shorten)',0,'number')+
      '<label>Estimate (optional)<select name="source"></select></label>'+input('invoice_ref','Already invoiced? Enter the invoice number (optional)'),
      f=>{
        const est=window.HubJobTotals?.(f.project_id)?.estimates?.find(r=>r.id===f.source);
        if(f.source&&!est)throw Error('That estimate is no longer available.');
        if(!f.scope.trim())throw Error('Describe what changes for the client.');
        if(!f.amount.trim()||Number(f.amount)<0)throw Error('Use a positive amount. Choose Credit to reduce the price.');
        const n=HubDocuments.cents(f.amount);
        if(f.direction==='credit'&&!n)throw Error('Enter a credit amount.');
        if(f.direction==='credit'&&!est&&!f.invoice_ref.trim()&&window.HubJobTotals?.(f.project_id)?.estimates?.length)
          throw Error('Choose the estimate for this credit.');
        return S.appendProjectRecord('change',{project_id:f.project_id,estimate_id:null,billingEstimateId:est?.id||null,billingReference:est?.number||'',
          invoice_ref:f.invoice_ref.trim(),title:f.title,scope:f.scope,amount_cents:n*(f.direction==='credit'?-1:1),days_delta:Number(f.days)});
      },'Save draft');
    const form=el.querySelector('form');
    form.elements.scope.required=true;
    form.elements.days.step='1';
    const note=document.createElement('small');
    form.elements.source.closest('label').after(note);
    function hint(){
      const credit=form.elements.direction.value==='credit';
      note.hidden=!credit;
      note.textContent=form.elements.source.value?'Credit applies to unbilled work first, then to open invoices for this estimate.':'This adjusts the project total only. No refund is issued.';
    }
    form.elements.direction.onchange=form.elements.source.onchange=hint;
    function sources(){
      const estimates=window.HubJobTotals?.(form.elements.project_id.value)?.estimates||[];
      form.elements.source.innerHTML=options([['','No estimate linked'],...estimates.map(r=>[r.id,'Estimate '+(r.number||'without number')])],estimates.length===1?estimates[0].id:'');
      hint();
    }
    form.elements.project_id.onchange=sources;sources();
  }
  function changeBalance(change,rows){
    if(rows.some(r=>r.type==='invoice'&&r.changeId===change.id&&!r.deleted))return 0;
    return change.amount_cents-rows.filter(r=>r.type==='receipt'&&r.invoice?.changeId===change.id&&!r.deleted).reduce((n,r)=>n+r.amount,0);
  }
  async function billChange(id){
    const c=S.data.change_orders.find(x=>x.id===id),scope=HubDocuments.owner();
    const p=S.data.projects.find(x=>x.id===c?.project_id);
    if(!c||!p||state(c)!=='approved'||c.invoice_ref||S.mode!=='demo'&&p.owner_id!==S.user?.id)throw Error('Only approved, unbilled additions can be invoiced.');
    const client=S.data.clients.find(x=>x.id===p.client_id)||{};
    const amount=changeBalance(c,await HubDocuments.list(scope));
    if(amount<=0||scope!==HubDocuments.owner())throw Error('Check existing invoices for this change.');
    dialog('Invoice change order',`<strong>${esc(c.title)} · ${money(amount)}</strong><p>${esc(c.scope)}</p>`+
      input('client','Bill to',client.name,'text',true)+input('email','Email',client.email,'email')+
      input('date','Invoice date',localDay(),'date',true)+input('due','Due date',localDay(),'date'),
      async f=>{
        if(f.due&&f.due<f.date)throw Error('Due date cannot precede the invoice date.');
        const inv={id:crypto.randomUUID(),type:'invoice',number:await HubDocuments.nextInvoiceNumber(scope,''),status:'issued',revision:1,paid:0,date:f.date,
          created:new Date().toISOString(),changeId:c.id,projectId:p.id,clientId:p.client_id,project:p.name,client:f.client.trim(),clientEmail:f.email,
          clientDetails:client.address||p.address||'',seller:'Pensacola Home Remodeling LLC',sellerDetails:'',due:f.due,
          items:[{description:'Change order · '+c.title,amount,details:c.scope}],tax:0,discount:0,notes:'',warnings:[]};
        inv.clientPhone=client.phone||'';
        inv.reference=c.billingReference||'';inv.changeNumber=HubNotices.change(c).number;
        inv.file=await HubDocuments.pdf(inv);
        inv.pdfDesign=HubDocuments.invoiceDesign;
        await HubDocuments.mutate(scope,(rows,put)=>{
          if(state(c)!=='approved'||amount!==changeBalance(c,rows)||rows.some(r=>r.type==='invoice'&&r.number===inv.number))throw Error('Billing changed. Review the invoices before continuing.');
          put(inv);
        });
        window.OpsWidgets.openProject(p.id,'invoices');
      },'Issue invoice');
  }
  function orderCards(list){
    return list.slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).map(c=>{
      const decision=S.data.change_events.find(e=>e.change_id===c.id);
      const data=window.HubJobTotals?.(c.project_id);
      const billed=data?.changeInvoices?.find(x=>x.id===c.id);
      const receipts=data?.changeReceipts?.filter(x=>x.id===c.id)||[];
      const paid=receipts.reduce((s,r)=>s+r.amount,0);
      const number=HubNotices.change(c).number;
      const project=S.data.projects.find(p=>p.id===c.project_id);
      const manage=S.mode==='demo'||project?.owner_id===S.user?.id;
      const approved=decision?.decision==='approved',add=approved&&c.amount_cents>0;
      const actions=!manage?'':!decision?button('Record approval','approveChange',c.id)+button('Close draft','closeChange',c.id):
        billed?button('Invoice '+esc(billed.number),'openBilling',billed.invoiceId):
        add&&c.amount_cents>paid&&!c.invoice_ref?button('Create invoice','billChange',c.id):'';
      const detail=[number,c.billingReference?'Estimate '+c.billingReference:'',c.invoice_ref?'Invoice '+c.invoice_ref:'',
        c.days_delta?(c.days_delta>0?'+':'')+c.days_delta+' workday'+(Math.abs(c.days_delta)===1?'':'s'):'',decision?.by,decision?.date,decision?.reference].filter(Boolean);
      const label=billed?(billed.balance?money(billed.balance)+' due':'Paid'):paid>=c.amount_cents&&add?'Paid':approved&&c.amount_cents<0?'Credit approved':state(c);
      return `<article class="pr-order"><div><strong>${esc(c.title)}</strong><span class="bc-state" data-state="${state(c)}">${esc(label)}</span>
        <p>${esc(c.scope)}</p><small>${esc(detail.join(' · '))}</small></div>
        <div><b>${money(c.amount_cents)}</b><div class="bc-actions">${actions}
        ${manage&&billed?.balance?button('Record payment','quickPayment',billed.invoiceId):''}
        ${manage&&receipts.length?button('View receipt','openBilling',receipts.at(-1).receiptId):''}
        ${manage?button('View & print','viewChange',c.id)+HubNotices.controls(HubNotices.change(c)):''}</div></div></article>`;
    }).join('')||'<div class="bc-empty">No changes yet. Only approved changes affect the project price.</div>';
  }

  function decide(id,decision){
    const current=S.data.change_orders.find(c=>c.id===id);
    if(!current)throw Error('Reopen this change order.');
    const preface=`<p><strong>${esc(current.title)} · ${money(current.amount_cents)}</strong></p><p>${esc(current.scope)}</p>`;
    dialog(decision==='approved'?'Record client approval':'Close change order',preface+input('by','Client / approver name','','text',true)+input('date','Decision date',localDay(),'date',true)+area('reference','Approval reference / notes')+`<label class="ops-check"><input type="checkbox" required> ${decision==='approved'?'The client approved this exact scope, cost and schedule change.':'Close this draft without changing the project total.'}</label>`,f=>{
      const change=S.data.change_orders.find(c=>c.id===id);
      if(!change||S.data.change_events.some(e=>e.change_id===id))throw Error('Reopen this change order.');
      if(f.date>localDay())throw Error('A decision date cannot be in the future.');
      if(decision==='approved'){
        const all=figures(),m=all[change.project_id],t=totals(change.project_id);
        if(t.total!=null&&t.total+change.amount_cents<0)throw Error('That credit exceeds the project total.');
        if(change.billingEstimateId&&change.amount_cents<0&&!change.invoice_ref){
          const source=window.HubJobTotals?.(change.project_id)?.estimates?.find(e=>e.id===change.billingEstimateId);
          if(!source||!Number.isFinite(source.amount))throw Error('Check the linked estimate total before applying a credit.');
          const credits=orders(change.project_id).filter(x=>x.billingEstimateId===source.id&&x.amount_cents<0&&!x.invoice_ref&&state(x)==='approved').reduce((sum,c)=>sum-c.amount_cents,0);
          if(credits-change.amount_cents>source.amount)throw Error('Credits cannot exceed the linked estimate.');
        }
        if(m){
          if(!Number.isFinite(m.deltaAtEntry)&&Number.isFinite(m.total))m.deltaAtEntry=t.delta;
          if(!Number.isFinite(m.dayDeltaAtEntry)&&Number.isFinite(m.days))m.dayDeltaAtEntry=t.dayDelta;
          localStorage.setItem(figuresKey(),JSON.stringify(all));
        }
      }
      return S.appendProjectRecord('decision',{change_id:id,decision,by:f.by,date:f.date,reference:f.reference});
    },decision==='approved'?'Record approval':'Close draft');}
  function details(id){const t=totals(id),e=entry(id);return `<section class="ops-project-ledger"><h3>Budget & payments</h3>${metrics(id)}<p>Deposit requested: <strong>${money(t.deposit)}</strong>${t.delta?' · Approved changes: '+money(t.delta):''}</p>${button('Edit budget / timeline','budget',id)}${button('＋ Record payment','payment',id)}${e?.payments_received?`<p>Previously recorded received: ${money(D.money(e.payments_received))}</p>`:''}<div class="ops-payment-list">${S.data.payments.filter(p=>p.project_id===id).map(p=>`<p><strong>${money(p.amount_cents)}</strong> · ${esc(p.kind)} · ${esc(p.date)}<br><small>${esc(p.reference)}</small></p>`).join('')}</div><h3>Change orders</h3>${button('＋ New change order','newChange',id)}${orderCards(orders(id))}</section>`;}
  function render(el){el.innerHTML='<div class="ops-heading"><h2>Change Orders</h2>'+button('＋ New change order','newChange')+'</div>'+S.data.projects.filter(p=>orders(p.id).length).map(p=>'<section><h3>'+esc(p.name)+'</h3>'+orderCards(orders(p.id))+'</section>').join('');}
  function renderPayments(el,receipts=false){
    const list=[...S.data.payments].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.created_at).localeCompare(String(a.created_at)));
    const title=receipts?'Receipts':'Payments';
    el.innerHTML='<div class="ops-heading"><h2>'+title+'</h2>'+(!receipts?button('＋ Record payment','payment'):'')+'</div>';
    if(S.mode!=='demo'){el.insertAdjacentHTML('beforeend','<p class="ops-muted">Payment records are available in the local workspace only for now.</p>');return;}
    if(!list.length){el.insertAdjacentHTML('beforeend','<p class="ops-muted">'+(receipts?'Receipt details appear when individual payments are recorded.':'No individual payments recorded yet.')+'</p>');}
    else el.insertAdjacentHTML('beforeend',receipts?list.map(p=>{
      const job=S.data.projects.find(x=>x.id===p.project_id),client=S.data.clients.find(x=>x.id===job?.client_id);
      return `<details class="ops-record-accordion ops-receipt"><summary><strong>${money(p.amount_cents)} · ${esc(job?.name||'Project unavailable')}</strong><span>${esc(p.date)} · ${esc(client?.name||'Client unavailable')}</span></summary><div class="ops-record-detail"><h3>Payment receipt details</h3><dl class="ops-form-grid"><div><dt>Client</dt><dd>${esc(client?.name||'Not available')}</dd></div><div><dt>Project</dt><dd>${esc(job?.name||'Not available')}</dd></div><div><dt>Payment type</dt><dd>${esc(p.kind)}</dd></div><div><dt>Reference / method</dt><dd>${esc(p.reference)}</dd></div></dl><p class="ops-muted">Local record · not sent to the client.</p><small>Payment ID: ${esc(p.id)}</small></div></details>`;
    }).join(''):`<table aria-label="Recorded payments"><thead><tr>${['Date','Client / project','Type','Received','Reference'].map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${list.map(p=>{const job=S.data.projects.find(x=>x.id===p.project_id),client=S.data.clients.find(x=>x.id===job?.client_id);return `<tr><td>${esc(p.date)}</td><td><strong>${esc(client?.name||'Client unavailable')}</strong><br>${button(esc(job?.name||'Project unavailable'),'openProject',p.project_id)}</td><td>${esc(p.kind)}</td><td>${money(p.amount_cents)}</td><td>${esc(p.reference)}</td></tr>`;}).join('')}</tbody></table>`);
    const legacy=S.data.pipeline_entries.filter(e=>Number(e.payments_received)>0);
    if(legacy.length)el.insertAdjacentHTML('beforeend','<p class="ops-muted">Earlier received totals remain in Projects. Individual receipt details are unavailable for those summary balances.</p>');
  }
  let dragging=null,moving=false;
  async function move(id,delta,target){if(moving)return;const list=ordered().filter(p=>!['complete','completed','archived'].includes(p.status)),from=list.findIndex(p=>p.id===id),to=target?list.findIndex(p=>p.id===target):from+delta;if(from<0||to<0||to>=list.length||from===to)return;const [p]=list.splice(from,1);list.splice(to,0,p);moving=true;try{if(S.mode==='cloud'&&S.user?.id){localStorage.setItem(orderKey(),JSON.stringify(list.map(p=>p.id)));window.dispatchEvent(new Event('ops-project-order'));status(`Moved to slot ${to+1}. Order saved.`);}else{await S.reorderProjects(list.map(p=>p.id));status(`Moved to slot ${to+1}.`);}}catch(e){status(e.message,true);}finally{moving=false;}}
  document.addEventListener('click',e=>{const b=e.target.closest('[data-project-shift]');if(b)move(b.dataset.projectId,Number(b.dataset.projectShift));});
  document.addEventListener('keydown',async e=>{
    const b=e.target.closest('[data-project-grab]');
    if(!b||!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const root=b.closest('.ops-root'),id=b.dataset.projectGrab;
    await move(id,e.key==='ArrowUp'?-1:1);
    root?.querySelector('[data-project-grab="'+CSS.escape(id)+'"]')?.focus();
  });
  document.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-project-grab]');if(!b||e.button!==0)return;e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);dragging={id:b.dataset.projectGrab,pointer:e.pointerId,root:b.closest('.ops-root'),to:null};},true);
  const cancel=()=>{document.querySelectorAll('.ops-drop-target').forEach(e=>e.classList.remove('ops-drop-target'));dragging=null;};
  document.addEventListener('pointermove',e=>{if(!dragging||e.pointerId!==dragging.pointer)return;e.preventDefault();e.stopPropagation();const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('.ops-project-slot-row[data-queue-project]');document.querySelectorAll('.ops-drop-target').forEach(e=>e.classList.remove('ops-drop-target'));dragging.to=row?.closest('.ops-root')===dragging.root?row.dataset.queueProject:null;if(dragging.to)row.classList.add('ops-drop-target');let scroll=dragging.root.querySelector('.jd-list')||dragging.root;while(scroll.parentElement&&getComputedStyle(scroll).overflowY==='visible')scroll=scroll.parentElement;const box=scroll.getBoundingClientRect();if(e.clientY>box.bottom-40)scroll.scrollTop+=18;if(e.clientY<box.top+40)scroll.scrollTop-=18;},{capture:true,passive:false});
  document.addEventListener('pointerup',e=>{if(!dragging||e.pointerId!==dragging.pointer)return;e.preventDefault();e.stopPropagation();const d=dragging;cancel();if(d.to)move(d.id,0,d.to);},true);document.addEventListener('pointercancel',cancel);document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
  return {pendingChecks,setSchedule,savePlan,ordered,metrics,saveFigure,timeline,details,render,renderPayments,totals,orderCards,actions:{projectCheckDate,budget:edit,payment,newChange,billChange,approveChange:id=>decide(id,'approved'),closeChange:id=>decide(id,'closed')}};
};
