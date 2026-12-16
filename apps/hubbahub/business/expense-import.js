/* Project Report • review every imported expense before touching the job ledger. */
(() => {
  'use strict';
  const MB=1024*1024, maxFile=25*MB, utf=new TextDecoder();
  const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  const asDate=(y,m,d)=>{
    const iso=[String(y).length===2?'20'+y:y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
    const day=new Date(iso+'T12:00Z');
    return Number.isFinite(day.valueOf())&&day.toISOString().startsWith(iso)?iso:'';
  };
  function dateOf(s){
    const month=n=>1+'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(n.slice(0,3).toLowerCase());
    for(const l of s.split('\n')){
      let m=l.match(/\b(20\d\d)[\/.-](\d\d?)[\/.-](\d\d?)\b/);
      if(m&&asDate(m[1],m[2],m[3]))return asDate(m[1],m[2],m[3]);
      m=l.match(/\b(\d\d?)[\/.-](\d\d?)[\/.-](20\d\d|\d\d)\b/);
      if(m&&asDate(m[3],m[1],m[2]))return asDate(m[3],m[1],m[2]);
      m=l.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/i);
      if(m&&month(m[1]))return asDate(m[3],month(m[1]),m[2]);
      m=l.match(/\b(\d\d?)\s+([A-Za-z]{3,9})\s+(20\d\d)\b/);
      if(m&&month(m[2]))return asDate(m[3],month(m[2]),m[1]);
    }
    return '';
  }
  function parse(text,from=''){
    const rows=text.normalize('NFKC').replace(/[−–]/g,'-').replace(/\bT0TAL\b/gi,'TOTAL')
      .replace(/(\d)[ \t]*([/.-])[ \t]*(?=\d)/g,'$1$2').split(/\r?\n/).map(clean).filter(Boolean);
    const raw=rows.join('\n'), head=from+'\n'+raw.slice(0,1400);
    const vendor=[
      [/home\s*depot/i,'The Home Depot'],[/lowe['’]?s\b/i,"Lowe’s"],[/sherwin[- ]?williams/i,'Sherwin-Williams'],
      [/ace\s*hardware/i,'Ace Hardware'],[/harbor\s*freight/i,'Harbor Freight'],[/tractor\s*supply/i,'Tractor Supply'],
      [/walmart/i,'Walmart'],[/amazon[.\s]/i,'Amazon'],[/sunbelt\s*rentals/i,'Sunbelt Rentals']
    ].find(([pattern])=>pattern.test(head))?.[1];
    const note=vendor||clean(from.split('<')[0].replaceAll('"',''))||rows.slice(0,6).find(l=>
      /[A-Za-z]{3}/.test(l)&&l.length<64&&!/^[\d#]|\d[.,]\d{2}\b|@|receipt|thank you|order |^date|^total|^store #|^customer|^invoice|^welcome|^cashier|^terminal|^transaction|^sale\b|^purchase\b|^www\.|http/i.test(l)&&!dateOf(l))||'';
    const matches=[];
    for(let i=0;i<rows.length;i++){
      const labels=/\b(grand total|order total|total (?:amount )?(?:paid|charged|due|refunded)|amount (?:charged|paid|refunded|due)|refund(?: total| amount)?|net total|balance due|total)\b/gi;
      const label=Array.from(rows[i].matchAll(labels)).find(m=>!/\b(?:sub|tax|sales tax|subtotal|savings?|discount|points|item[s]?|merchandise|before tax|pre.tax|estimated)\s*[: -]*$/i.test(rows[i].slice(0,m.index)));
      if(!label)continue;
      const key=label[1].toLowerCase();
      let suffix=rows[i].slice(label.index+label[0].length);
      if(/^\s*(?:tax|saved|savings|discount|item|qty|points|before|excl|value|weight|rewards|cash back)/i.test(suffix))continue;
      if(!/\d/.test(suffix)&&suffix.length<16){
        suffix+=' '+(rows[i+1]||'');
        if(rows[i+1]==='$')suffix+=' '+(rows[i+2]||'');
      }
      const hit=suffix.match(/^[\s:*#=.\-()$]*(?:(?:price|amount|sale|USD|US\$|incl\.? tax)\s*[:$ -]*)?((?:\d{1,3}(?:,\s*\d{3})+|\d+)\s*[.]\s*\d{2})(?!\d)/i);
      if(!hit)continue;
      const amount=hit[1].replace(/[,\s]/g,'');
      if(Number(amount)<=0)continue;
      // Cash tender and individual card payments can differ from the purchase total.
      const rank=/refun/.test(key)?6:/grand|order|net/.test(key)?5:key==='total'?4:/due/.test(key)?2:3;
      matches.push({rank,amount,due:/due/.test(key),refund:/refun/.test(key)||/[-(]/.test(hit[0])||/^[-]/.test(suffix.slice(hit[0].length))});
    }
    const best=matches.sort((a,b)=>b.rank-a.rank)[0];
    const refund=best?.refund||/\b(?:return receipt|refund receipt|refund issued|your refund|merchandise return|credit memo)\b/i.test(raw);
    const category=refund?'Refund':/rental|equipment hire/i.test(note)?'Equipment':
      /\b(unleaded|diesel fuel|regular fuel|shell|chevron|exxon|price per gallon)\b/i.test(note+' '+raw.slice(0,550))?'Fuel':
      /landfill|waste management|disposal/i.test(note)?'Disposal':vendor?'Materials':'Other';
    const dates=rows.filter(r=>!/\b(?:return by|expires?|valid through|deadline|due date|expiration|original sale|original purchase)\b/i.test(r));
    const date=dateOf(dates.filter(r=>/\b(?:transaction|sale|purchase|refund|return) date\b/i.test(r)).join('\n'))||dateOf(dates.join('\n'));
    return {note:note.slice(0,300),date,category,amount:best?.amount||'',uncertain:!!best?.due||matches.some(m=>m.amount!==best.amount)};
  }
  async function digest(file){
    const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  }
  // Snapshot original bytes, independent of any resized image used for OCR.
  // The billing ledger and its encrypted backup both support binary Blob fields.
  async function receiptOriginal(file){
    if(!file?.size||file.size>maxFile)throw Error('Choose a nonempty receipt under 25 MB.');
    const formats={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',
      heic:'image/heic',heif:'image/heif',avif:'image/avif',gif:'image/gif',bmp:'image/bmp',pdf:'application/pdf'};
    const ext=file.name?.split('.').pop().toLowerCase();
    const type=Object.values(formats).includes(file.type)?file.type:Object.hasOwn(formats,ext)?formats[ext]:'';
    if(!type)throw Error('Use a receipt photo or PDF.');
    const bytes=await file.arrayBuffer();
    const receiptFile=new Blob([bytes],{type});
    return {receiptFile,receiptName:file.name||'Receipt',receiptHash:await digest(receiptFile)};
  }
  function plainHtml(html){
    const entities={nbsp:' ',amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',dollar:'$'};
    return html.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
      .replace(/<(?:br\b|\/(?:p|tr|div|li|h\d)\b)[^>]*>/gi,'\n').replace(/<[^>]*>/g,' ')
      .replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(_,name)=>{
        if(name[0]!=='#')return entities[name.toLowerCase()]||' ';
        const n=Number(name.slice(1).replace(/^x/i,'0x'));
        return n>0&&n<=0x10ffff?String.fromCodePoint(n):' ';
      });
  }
  function unbase(s){
    const str=atob(s.replace(/-/g,'+').replace(/_/g,'/').replace(/\s/g,''));
    const bytes=new Uint8Array(str.length);
    for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);
    return bytes;
  }
  // Saved messages and Gmail use the same MIME reader. No links or remote images are loaded.
  function message(bytes){
    let count=0;
    const walk=(s,depth)=>{
      if(depth>10||++count>120)throw Error('Open the receipt attachment directly.');
      const split=s.indexOf('\n\n');
      if(split<0)return;
      const headers=s.slice(0,split).replace(/\n[ \t]+/g,' ').split('\n');
      const header=name=>headers.find(l=>l.toLowerCase().startsWith(name+':'))?.slice(name.length+1).trim()||'';
      const content=header('content-type')||'text/plain', type=content.split(';')[0].trim().toLowerCase();
      const disposition=header('content-disposition'),encoding=header('content-transfer-encoding').toLowerCase();
      const boundary=content.match(/\bboundary="?([^";\r\n]+)"?/i)?.[1];
      const body=s.slice(split+2);
      if(!depth){mail.from=header('from');mail.date=dateOf(header('date'));mail.subject=header('subject');}
      if(type.startsWith('multipart/')&&boundary){
        for(const p of ('\n'+body).split('\n--'+boundary).slice(1)){
          if(p.startsWith('--'))break;
          walk(p.trimStart(),depth+1);
        }
        return;
      }
      const name=(disposition+';'+content).match(/\b(?:file)?name\s*=\s*"?([^";\n]+)/i)?.[1]||'';
      let data;
      if(encoding==='base64')data=unbase(body);
      else if(encoding==='quoted-printable'){
        const raw=body.replace(/=\n/g,'').replace(/=([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
        data=Uint8Array.from(raw,c=>c.charCodeAt(0));
      }else data=new TextEncoder().encode(body);
      if(type==='application/pdf'||/\.pdf$/i.test(name))mail.pdf.push(new File([data],name||'Receipt.pdf',{type:'application/pdf'}));
      else if(type.startsWith('image/')&&(disposition.startsWith('attachment')||data.length>65000&&!/logo|signature|banner/i.test(name)))mail.photos.push(new File([data],name||'Receipt.jpg',{type}));
      else if(type==='text/plain')mail.text.push(utf.decode(data));
      else if(type==='text/html')mail.html.push(plainHtml(utf.decode(data)));
    };
    const mail={pdf:[],photos:[],text:[],html:[],from:'',date:'',subject:''};
    walk(utf.decode(bytes).replace(/\r\n/g,'\n'),0);
    const plain=mail.text.join('\n'),html=mail.html.join('\n');
    mail.body=parse(plain).amount?plain:html||plain;
    mail.files=mail.pdf.length?mail.pdf:parse(mail.body).amount?[]:mail.photos;
    return mail;
  }

  // The desktop launcher supplies a local Windows reader. Else use an isolated browser worker.
  function photoReader(signal){
    let frame,port;
    function stop(){port?.close();frame?.remove();frame=port=null;}
    signal.addEventListener('abort',stop,{once:true});
    async function browserRead(png){
      const data=await png.arrayBuffer();
      signal.throwIfAborted();
      if(!frame){
        frame=document.createElement('iframe');
        frame.hidden=true;
        frame.setAttribute('sandbox','allow-scripts');
        frame.title='Receipt text reader';
        frame.srcdoc=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; worker-src blob:; connect-src https://cdn.jsdelivr.net blob:; img-src blob: data:">
          <script>
          addEventListener('message',e=>{
            if(e.source!==parent||!e.ports[0])return;
            const channel=e.ports[0],base='https://cdn.jsdelivr.net/npm/',script=document.createElement('script');
            const ready=new Promise((resolve,reject)=>{
              script.onload=()=>resolve();
              script.onerror=reject;
              script.src=base+'tesseract.js@6.0.1/dist/tesseract.min.js';
              document.head.append(script);
            });
            let worker;
            channel.onmessage=async ev=>{
              try{
                await ready;
                worker??=await Tesseract.createWorker('eng',1,{
                  workerPath:base+'tesseract.js@6.0.1/dist/worker.min.js',
                  corePath:base+'tesseract.js-core@6.0.0',
                  langPath:base+'@tesseract.js-data/eng@1.0.0/4.0.0_best_int',
                  cacheMethod:'none',errorHandler:()=>channel.postMessage({failed:true})
                });
                const result=await worker.recognize(new Uint8Array(ev.data));
                channel.postMessage({text:result.data.text});
              }catch{channel.postMessage({failed:true});}
            };
          },{once:true});
          <\/script>`;
        const pipe=new MessageChannel();
        port=pipe.port1;
        frame.onload=()=>frame?.contentWindow.postMessage('start','*',[pipe.port2]);
        document.body.append(frame);
      }
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(failed,50000);
        function clear(){clearTimeout(timer);signal.removeEventListener('abort',failed);}
        function failed(){clear();stop();reject(Error('Reader unavailable. Check your connection or enter the details.'));}
        signal.addEventListener('abort',failed,{once:true});
        port.onmessage=e=>{if(e.data.failed)return failed();clear();resolve(e.data.text);};
        port.postMessage(data,[data]);
      });
    }
    async function scan(canvas){
      signal.throwIfAborted();
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!png)throw Error('Try a smaller photo.');
      if(/^http:\/\/(?:127\.0\.0\.1|localhost):8786$/.test(location.origin)){
        try {
          const response=await fetch('/receipt-ocr',{method:'POST',signal,credentials:'omit',redirect:'error',headers:{'X-Hub-Receipt':'1'},body:png});
          if(response.ok){
            const result=await response.json();
            if(result.text?.trim())return result.text;
          }
        } catch {signal.throwIfAborted();}
      }
      if('TextDetector' in window){
        try {
          const result=await new TextDetector().detect(canvas);
          if(result.length)return result.map(r=>r.rawValue).join('\n');
        }catch{}
      }
      return browserRead(png);
    }
    const factor=(w,h)=>Math.min(3000/Math.max(w,h),Math.sqrt(7000000/(w*h)));
    function surface(w,h){
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.floor(w));canvas.height=Math.max(1,Math.floor(h));
      return canvas;
    }
    async function photograph(file){
      const img=await createImageBitmap(file,{imageOrientation:'from-image'});
      try{
        const scale=Math.min(2,factor(img.width,img.height));
        const canvas=surface(img.width*scale,img.height*scale),ctx=canvas.getContext('2d',{alpha:false});
        ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.filter='grayscale(100%) contrast(115%)';
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        return await scan(canvas);
      }finally{img.close();}
    }
    async function pdf(file){
      const doc=await HubDocuments.extract(file);
      if(parse(doc.text).amount)return doc.text;
      const pdfjs=await import('../assets/vendor/documents/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc=new URL('assets/vendor/documents/pdf.worker.mjs',document.baseURI).href;
      const task=pdfjs.getDocument({data:doc.bytes,isEvalSupported:false});
      const pages=[];
      try{
        const documentPdf=await task.promise;
        for(let n=1;n<=Math.min(6,documentPdf.numPages);n++){
          signal.throwIfAborted();
          const page=await documentPdf.getPage(n),v=page.getViewport({scale:1});
          const viewport=page.getViewport({scale:Math.min(3,factor(v.width,v.height))});
          const canvas=surface(viewport.width,viewport.height);
          await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
          pages.push(await scan(canvas));
        }
      }catch(e){if(!doc.text.trim()&&!pages.length)throw e;}
      finally{await task.destroy();}
      return [doc.text,...pages].join('\n');
    }
    return async file=>{
      if(file.type==='application/pdf'||/\.pdf$/i.test(file.name))return pdf(file);
      if(file.type.startsWith('image/')||/\.(?:png|jpg|jpeg|webp|heic|avif)$/i.test(file.name))return photograph(file);
      if(file.type==='text/plain'||/\.txt$/i.test(file.name))return file.text();
      throw Error('Use a JPG, PNG, PDF, text file or saved email.');
    };
  }

  // A single purchase uses the same reader and duplicate key as a batch import.
  // The caller owns the lifetime of the reader and decides whether to save.
  function createReceiptReader(signal){
    const read=photoReader(signal);
    return async file=>{
      if(!file?.size||file.size>maxFile)throw Error('Choose a receipt photo under 25 MB.');
      signal.throwIfAborted();
      const original=await receiptOriginal(file);
      signal.throwIfAborted();
      let text='';
      try{text=await read(file);}catch{signal.throwIfAborted();}
      signal.throwIfAborted();
      return {...parse(text.slice(0,200000)),hash:original.receiptHash,original};
    };
  }

  let googleReady;
  function loadGoogle(){
    if(window.google?.accounts?.oauth2)return Promise.resolve();
    if(!googleReady)googleReady=new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.src='https://accounts.google.com/gsi/client';tag.async=true;
      const timer=setTimeout(fail,16000);
      function fail(){
        clearTimeout(timer);tag.remove();googleReady=null;
        reject(Error('Google sign-in could not load. Check your connection or upload a saved email.'));
      }
      tag.onload=()=>{clearTimeout(timer);if(window.google?.accounts?.oauth2)resolve();else fail();};
      tag.onerror=fail;document.head.append(tag);
    });
    return googleReady;
  }
  function gmail({$,owner,project,signal,check,run,append,info,esc}){
    const key='hub:receipts:gmail:'+owner;
    const id=$('[data-client-id]'),labels=$('[data-label]'),connect=$('[data-connect]'),fetchBtn=$('[data-fetch]');
    const labelKey=key+':label:'+project.id;
    let token='',next='',until=0;
    id.value=localStorage.getItem(key)||'';
    const ready=$('[data-linked]'),setup=$('[data-setup]');
    $('[data-guidance]').open=!id.value;
    function reset(){
      token='';next='';until=0;ready.hidden=true;setup.hidden=false;
      labels.replaceChildren();fetchBtn.textContent='Fetch receipts';
    }
    signal.addEventListener('abort',reset,{once:true});
    $('[data-disconnect]').onclick=()=>{reset();info('Disconnected.');};
    async function get(path){
      check();signal.throwIfAborted();
      if(!token||Date.now()>=until){reset();throw Error('Reconnect to Gmail.');}
      const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{
        signal,redirect:'error',credentials:'omit',cache:'no-store',headers:{Authorization:'Bearer '+token}
      });
      if(r.status===401){reset();throw Error('Reconnect to Gmail.');}
      if(r.status===403)throw Error('Check Gmail API access and allow read-only access when connecting.');
      if(!r.ok)throw Error('Gmail could not load this request. Try again.');
      return r.json();
    }
    connect.onclick=()=>run(async()=>{
      const client_id=id.value.trim();
      if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client_id)){
        id.focus();throw Error('Enter the public Google web client ID.');
      }
      if(!window.google?.accounts?.oauth2){
        info('Loading Google sign-in…');await loadGoogle();
        if(!navigator.userActivation?.isActive){
          connect.textContent='Sign in with Google';info('Ready to sign in.');return;
        }
      }
      signal.throwIfAborted();
      info('Waiting for Google sign-in…');
      const auth=await new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('Google sign-in was canceled or blocked. Allow the sign-in window and try again.'));
        const client=google.accounts.oauth2.initTokenClient({client_id,include_granted_scopes:false,
          scope:'https://www.googleapis.com/auth/gmail.readonly',
          callback:r=>r.access_token?resolve(r):fail(),error_callback:fail});
        client.requestAccessToken();
      });
      check();signal.throwIfAborted();
      token=auth.access_token;until=Date.now()+Number(auth.expires_in||3500)*1000-20000;
      const result=await get('labels');
      localStorage.setItem(key,client_id);
      const list=(result.labels||[]).filter(l=>!['SPAM','TRASH','DRAFT'].includes(l.id))
        .sort((a,b)=>Number(a.type!=='user')-Number(b.type!=='user')||a.name.localeCompare(b.name));
      labels.innerHTML='<option value="">Choose a Gmail label</option>'+list.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('');
      const last=localStorage.getItem(labelKey);
      if(list.some(l=>l.id===last))labels.value=last;
      ready.hidden=false;setup.hidden=true;info('Choose the label for this project.');
    });
    labels.onchange=()=>{next='';fetchBtn.textContent='Fetch receipts';};
    fetchBtn.onclick=()=>run(async()=>{
      const label=labels.value;
      if(!label)throw Error('Select a label first.');
      localStorage.setItem(labelKey,label);
      const params=new URLSearchParams({labelIds:label,maxResults:'20'});
      if(next)params.set('pageToken',next);
      info('Looking for receipts…');
      const result=await get('messages?'+params),messages=result.messages||[];
      let failures=0,skipped=0;
      for(const [i,m] of messages.entries()){
        check();signal.throwIfAborted();
        info(`Reading email ${i+1} of ${messages.length}…`);
        try{
          const mail=await get('messages/'+encodeURIComponent(m.id)+'?format=raw');
          if(!mail.labelIds?.includes(label)||!mail.raw||mail.raw.length>maxFile*1.35){skipped++;continue;}
          const file=new File([unbase(mail.raw)],'Gmail.eml',{type:'message/rfc822'});
          if(!await append(file,'Gmail'))skipped++;
        }catch(e){if(!token||signal.aborted)throw e;failures++;}
      }
      next=result.nextPageToken||'';
      fetchBtn.textContent=next?'Fetch more':'Fetch again';
      info([messages.length?`${messages.length} emails checked.`:'No messages under this label.',
        skipped?`${skipped} skipped.`:'',failures?`${failures} could not be read. Try again or upload the receipt.`:''].filter(Boolean).join(' '));
    });
  }

  function open({project,owner,check,mode,categories,readAmount,today,esc,files}){
    const dialog=document.createElement('dialog'),cancel=new AbortController(),{signal}=cancel;
    const $=s=>dialog.querySelector(s),entries=[],reader=photoReader(signal);
    dialog.className='ops-dialog expense-import';dialog.setAttribute('aria-label','Import receipts');
    dialog.innerHTML=`
      <div class="ri-toolbar"><div><h2>Import receipts</h2><span>${esc(project.name)}</span></div>
        <button type="button" data-close aria-label="Close receipt import">Close</button></div>
      <div class="ri-tabs"><button data-mode="scan">Scan / upload</button><button data-mode="gmail">Gmail</button></div>
      <div data-pane="scan">
        <div class="ri-drop">
          <strong>Drop receipts here</strong>
          <div class="ri-line">
            <button data-browse class="ri-primary">Choose files</button><button data-snap>Take photo</button>
          </div>
          <span>Images, PDFs, saved emails (.eml) or text · 25 MB per file</span>
          <input hidden type="file" multiple accept="image/*,application/pdf,.pdf,.txt,.eml,message/rfc822" data-files>
          <input hidden type="file" accept="image/*" capture="environment" data-camera>
        </div>
        <details class="ri-paste"><summary>Paste receipt text</summary>
          <textarea rows="5" placeholder="Paste a receipt from an email" aria-label="Receipt text"></textarea>
          <button data-parse>Read text</button>
        </details>
      </div>
      <div data-pane="gmail" hidden>
        <div data-setup>
          <strong>Fetch from a Gmail label</strong>
          <p>Google grants read-only access to your mailbox. The Hub fetches messages only from the label you select. Closing this window clears the access token.</p>
          <details data-guidance><summary>One-time setup</summary>
            <p>Enable the <a href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener noreferrer">Gmail API</a>.
            Create a <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">web OAuth client</a> with the JavaScript origin <code>${esc(location.origin)}</code>. If the app is in testing, add your Google account as a test user. Use only the public client ID below.</p></details>
          <div class="ri-line"><input data-client-id placeholder="Google web client ID" aria-label="Google web client ID" autocomplete="off" spellcheck="false">
            <button data-connect class="ri-primary">Connect Gmail</button></div>
        </div>
        <div data-linked hidden><div class="ri-line">
          <select data-label aria-label="Gmail label"></select><button data-fetch class="ri-primary">Fetch receipts</button>
          <button data-disconnect>Disconnect</button></div></div>
      </div>
      <div class="ri-status" role="status"></div>
      <div data-review hidden><div class="ri-toolbar"><strong>Review expenses</strong><button data-clear>Clear list</button></div>
        <div class="ri-rows"></div></div>
      <div class="ri-total"><strong data-sum></strong><button data-commit class="ri-primary" disabled>Add to report</button></div>`;
    document.body.append(dialog);
    const list=$('.ri-rows'),status=$('.ri-status'),commit=$('[data-commit]'),drop=$('.ri-drop');
    const active=rows=>rows.filter(r=>r.type==='jobCost'&&!r.deleted);
    let existing=[],busy=false;
    function info(s){status.textContent=s;}
    function switchTo(m){
      dialog.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===m)));
      dialog.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==m);
    }
    function fields(item){
      const {date,category,amount,note}=item.controls;
      let cents=0;
      try{cents=readAmount({amount:amount.value,category:category.value});}catch{}
      return {date:date.value,category:category.value,note:clean(note.value),amount:cents};
    }
    function reconcile(){
      let sum=0,n=0,bad=0;
      const seen=new Set(existing.map(r=>r.receiptHash).filter(Boolean));
      const similar=new Set(existing.filter(r=>r.projectId===project.id).map(r=>r.date+'|'+r.amount));
      for(const item of entries){
        const f=fields(item),key=f.date+'|'+f.amount,check=item.select;
        const valid=!!(f.date&&f.date<=today&&f.note&&f.amount&&categories.includes(f.category));
        const exact=seen.has(item.hash);
        const maybe=!!(valid&&similar.has(key));
        if(exact||(!item.confirmed&&maybe))check.checked=false;
        check.disabled=busy||exact;
        const reason=exact?'Already added':maybe?'Possible duplicate':!valid?'Check fields':item.uncertain?'Check total':'';
        item.flag.textContent=reason;
        item.node.classList.toggle('ri-duplicate',exact);
        item.node.classList.toggle('ri-off',!check.checked);
        if(check.checked){
          if(valid){n++;sum+=f.amount;similar.add(key);seen.add(item.hash);}else bad++;
        }
      }
      $('[data-review]').hidden=!entries.length;
      $('.ri-total').hidden=!entries.length;
      $('[data-sum]').textContent=bad?'Check selected rows':`${n} selected · ${money.format(sum/100)}`;
      commit.disabled=busy||bad>0||!n;
    }
    function row({hash,source,file,text='',from='',date='',error='',previous,original}){
      if(signal.aborted)return;
      const parsed=previous?{note:previous.note||'',date:previous.date,category:previous.category,amount:(Math.abs(previous.amount)/100).toFixed(2)}:parse(text,from);
      if(!parsed.date)parsed.date=date;
      const node=document.createElement('div');
      node.className='ri-item';
      node.innerHTML=`<div class="ri-check"><label><input type="checkbox" aria-label="Include expense"><span>${esc(file)}</span></label><b></b></div>
        <div class="ri-grid">
          <label>Vendor / note<input name="note" maxlength="300" value="${esc(parsed.note)}" placeholder="Vendor"></label>
          <label>Date<input name="date" type="date" max="${today}" value="${esc(parsed.date)}"></label>
          <label>Category<select name="category">${categories.map(c=>`<option${parsed.category===c?' selected':''}>${esc(c)}</option>`).join('')}</select></label>
          <label>Amount ($)<input inputmode="decimal" name="amount" value="${esc(parsed.amount)}" placeholder="0.00"></label>
        </div>
        ${error?`<div class="ri-problem">${esc(error)}</div>`:''}
        ${text?`<details><summary>Receipt text</summary><pre>${esc(text.slice(0,14000))}</pre></details>`:''}`;
      const select=node.querySelector('input[type=checkbox]');
      select.checked=!!(parsed.note&&parsed.date&&parsed.date<=today&&parsed.amount&&!parsed.uncertain&&!error);
      const controls=Object.fromEntries([...node.querySelectorAll('[name]')].map(el=>[el.name,el]));
      const item={node,controls,select,flag:node.querySelector('b'),hash,source,original,confirmed:false,uncertain:parsed.uncertain};
      node.addEventListener('input',e=>{
        if(e.target===select){item.confirmed=select.checked;item.manual=true;}
        else if(!item.manual&&!item.uncertain){
          const values=fields(item);
          select.checked=!!(values.note&&values.date&&values.date<=today&&values.amount);
        }
        if(e.target===controls.amount||e.target===controls.date||e.target===controls.category)item.confirmed=false;
        if(e.target===controls.amount)item.uncertain=false;
        reconcile();
      });
      entries.push(item);list.append(node);reconcile();
    }
    async function append(file,source='Upload',meta={}){
      check();signal.throwIfAborted();
      if(file.size>maxFile||!file.size)throw Error('Choose a nonempty receipt under 25 MB.');
      const email=!meta.attachment&&(file.type==='message/rfc822'||/\.eml$/i.test(file.name));
      if(email){
        const mail=message(await file.arrayBuffer());
        const details={from:mail.from,date:mail.date,attachment:true};
        if(mail.files.length){
          for(const attachment of mail.files)await append(attachment,source,details);
          return true;
        }
        if(!mail.body.trim()||source==='Gmail'&&!parse(mail.body).amount&&!/receipt|refund|payment confirmation/i.test(mail.subject))return false;
        row({hash:await digest(file),file:mail.subject||file.name,text:mail.body,...details,source});
        return true;
      }
      const original=file.type==='text/plain'||/\.txt$/i.test(file.name)?null:await receiptOriginal(file);
      const hash=original?.receiptHash||await digest(file);
      if(existing.some(r=>r.receiptHash===hash)){
        const old=existing.find(r=>r.receiptHash===hash);
        row({hash,source,file:file.name,text:'',previous:old});return true;
      }
      let text='',error='';
      try{text=(await reader(file)).slice(0,200000);}
      catch(e){error=e.name==='Error'?e.message:'Could not read this file. Try a JPG or enter the details.';}
      row({hash,source,file:file.name,text,original,...meta,error:error||(!text.trim()?'No text found. Enter the details or try another photo.':'')});
      return true;
    }
    async function run(fn){
      if(busy||signal.aborted)return;
      busy=true;dialog.setAttribute('aria-busy','true');
      const disabled=[...dialog.querySelectorAll('button:not([data-close]),[data-label],[data-client-id]')];
      disabled.forEach(b=>b.disabled=true);
      try{
        check();existing=active(await HubDocuments.list(owner));check();signal.throwIfAborted();
        await fn();
      }catch(e){if(!signal.aborted)info(e.message||'Try again.');}
      finally{
        busy=false;dialog.removeAttribute('aria-busy');disabled.forEach(b=>b.disabled=false);reconcile();
      }
    }
    function importFiles(files){
      return run(async()=>{
        const failed=[];
        for(const [i,file] of files.entries()){
          info(`Reading ${i+1} of ${files.length} · ${file.name}`);
          try{if(!await append(file))failed.push(file.name);}
          catch(e){check();signal.throwIfAborted();failed.push(file.name+' · '+e.message);}
        }
        info(failed.length?'Could not read '+failed.join(', '):'');
      });
    }
    dialog.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>switchTo(b.dataset.mode));
    $('[data-close]').onclick=()=>dialog.close();
    $('[data-clear]').onclick=()=>{entries.length=0;list.replaceChildren();info('');reconcile();};
    $('[data-browse]').onclick=()=>$('[data-files]').click();
    $('[data-snap]').onclick=()=>$('[data-camera]').click();
    for(const input of dialog.querySelectorAll('input[type=file]'))input.onchange=()=>{
      const files=Array.from(input.files);input.value='';if(files.length)importFiles(files);
    };
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('ri-over');};
    drop.ondragleave=()=>drop.classList.remove('ri-over');
    drop.ondrop=e=>{e.preventDefault();e.stopPropagation();drop.classList.remove('ri-over');importFiles(Array.from(e.dataTransfer.files));};
    $('[data-parse]').onclick=()=>{
      const area=$('textarea');if(!area.value.trim())return area.focus();
      importFiles([new File([area.value.trim()],'Pasted receipt.txt',{type:'text/plain'})]);
      area.value='';$('.ri-paste').open=false;
    };
    commit.onclick=()=>run(async()=>{
      reconcile();
      const chosen=entries.filter(e=>e.select.checked).map(e=>({...fields(e),receiptHash:e.hash,receiptSource:e.source,...e.original}));
      if(!chosen.length)throw Error('Select a new receipt.');
      const now=new Date().toISOString();
      await HubDocuments.mutate(owner,(rows,put)=>{
        check();signal.throwIfAborted();
        const current=active(rows);
        const hashes=new Set(current.map(r=>r.receiptHash).filter(Boolean));
        for(const cost of chosen){
          if(hashes.has(cost.receiptHash))throw Error('Receipt already added. Review the other rows.');
          if(!cost.amount||!cost.date||cost.date>today||!cost.note||!categories.includes(cost.category))throw Error('Complete the selected rows.');
          if(current.some(r=>r.projectId===project.id&&r.date===cost.date&&r.amount===cost.amount&&!existing.some(old=>old.id===r.id&&old.date===r.date&&old.amount===r.amount))){
            existing=current;
            throw Error('A matching expense just appeared. Check for duplicates.');
          }
          hashes.add(cost.receiptHash);
          put({...cost,type:'jobCost',id:crypto.randomUUID(),projectId:project.id,created:now,updated:now});
        }
      });
      dialog.close();
    });
    gmail({$,owner,project,signal,check,run,append,info,esc});
    dialog.addEventListener('close',()=>{cancel.abort();dialog.remove();},{once:true});
    switchTo(mode);reconcile();dialog.showModal();
    if(files?.length)importFiles(files);
  }
  window.HubExpenseImport=Object.freeze({open,createReceiptReader,receiptOriginal});
})();
