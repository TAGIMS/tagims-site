// Business Center account sync. Local data stays usable offline. A first upload
// requires an explicit choice on the device containing the original records.
(() => {
  'use strict';
  if(window.OpsStore?.isEnVitro)return;
  const store=window.OpsStore, docs=window.HubSyncRecords, prefs=window.HubSyncPreferences;
  const account=()=>store.mode==='cloud'&&!store.user?.is_anonymous?store.user?.id:null;
  const metaKey=uid=>'hub-business-sync:v1:'+uid;
  let current, debounce, refreshTimer;
  const active=s=>s===current&&s.uid===account();
  function check(s){if(!active(s))throw Error('Workspace changed.');}
  function editing(){
    let el=document.activeElement;
    while(el?.shadowRoot?.activeElement)el=el.shadowRoot.activeElement;
    return !!(document.querySelector('dialog[open]')||el?.matches('input,textarea,select,[contenteditable="true"]'));
  }
  function redraw(s){
    if(!active(s))return;
    clearTimeout(refreshTimer);
    if(editing()){refreshTimer=setTimeout(()=>redraw(s),1000);return;}
    prefs.refresh();
  }
  function render(el){
    const s=current;
    el.hidden=!s;
    if(!s)return;
    el.style.cssText='display:inline-flex;gap:10px;align-items:center;flex-wrap:wrap';
    if(!el.firstChild)el.innerHTML='<small role="status"></small><button type="button"></button>';
    const button=el.lastElementChild;
    el.firstElementChild.textContent=s.status;
    button.disabled=s.busy;
    button.textContent=s.enabled?'Sync now':s.ready?'Turn on account sync':'Check sync';
    button.title='Sync Business Center notes, tasks, client lists, calendar and billing with your signed-in devices';
    button.onclick=()=>run(s,s.ready&&!s.enabled);
  }
  function show(s,message){
    if(!active(s))return;
    if(message!==undefined)s.status=message;
    document.querySelectorAll('hub-business-sync').forEach(render);
  }
  customElements.define('hub-business-sync',class extends HTMLElement{connectedCallback(){render(this);}});
  async function digest(text){
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function metadata(uid){
    const raw=localStorage.getItem(metaKey(uid));
    const cache=raw?JSON.parse(raw):{};
    for(const [k,item] of Object.entries(cache)){
      if(!/^(doc|pref):[\w:-]+$/.test(k)||!Number.isSafeInteger(item.rev)||item.rev<1||!/^[a-f0-9]{64}$/.test(item.hash))
        throw Error('Check the saved sync state.');
    }
    return cache;
  }
  // Cache revisions and digests only. No access tokens, file paths, unrelated
  // widget settings or other users' browser data enter this protocol.
  async function synchronize(s,start){
    check(s);
    const uid=s.uid, cache=metadata(uid), known={}, changed={}, documents={}, settings={};
    for(const [k,item] of Object.entries(cache))known[k]=item.rev;
    const remote=await store.syncBusiness(uid,'read',known);
    check(s);
    if(!remote||typeof remote!=='object'||Array.isArray(remote))throw Error('Unable to read this workspace.');
    s.ready=true;
    s.enabled=!!(Object.keys(cache).length||Object.keys(remote).length);
    if(!s.enabled&&!start){show(s,'Saved on this device');return;}
    const ledger=await docs.read(uid);
    check(s);
    const local=prefs.read(uid);
    s.lastPrefs=JSON.stringify(local);
    const data={};
    for(const [k,value] of Object.entries(local))data['pref:'+k]=JSON.stringify(value);
    for(const [k,value] of Object.entries(ledger))data['doc:'+k]=JSON.stringify(value);
    // Missing files can be the result of browser storage eviction. Only the
    // two settings with an explicit reset-to-default action use null markers.
    for(const k of ['pref:collection-target','pref:runway-monthly']){
      if(known[k]&&!Object.hasOwn(data,k))data[k]='null';
    }
    const absent=Object.keys(known).filter(k=>!Object.hasOwn(data,k)&&!Object.hasOwn(remote,k)&&!cache[k].empty);
    if(absent.length){
      const have={...known};
      for(const k of absent)delete have[k];
      Object.assign(remote,await store.syncBusiness(uid,'read',have));
      check(s);
    }
    const writes=[], conflicts=new Set();
    const keys=new Set([...Object.keys(data),...Object.keys(remote)]);
    for(const k of keys){
      if(!/^(doc|pref):[\w:-]{1,180}$/.test(k))throw Error('Unknown sync record.');
      const id=k.slice(k.indexOf(':')+1), record=k.startsWith('doc:');
      const prior=cache[k], incoming=remote[k], value=data[k];
      const hash=value===undefined?null:await digest(value);
      if(incoming){
        if(!Number.isSafeInteger(incoming.rev)||incoming.rev<1||typeof incoming.content!=='string')throw Error('Invalid version.');
        const nextHash=await digest(incoming.content);
        if(nextHash!==hash){
          // Preserve both versions when the same item changed on two devices.
          const untouched=!record&&!prior&&prefs.isDefault(id,local[id]);
          if(hash&&hash!==prior?.hash&&!untouched){
            conflicts.add(record?'billing':id.split(':')[0]);continue;
          }
          const next=JSON.parse(incoming.content);
          if(record)documents[id]=next;
          else settings[id]=next;
        }
        changed[k]={rev:incoming.rev,hash:nextHash,empty:incoming.content==='null'};
      }else if(hash&&hash!==prior?.hash){
        writes.push({k,expected:prior?.rev||0,content:value});
        changed[k]={rev:(prior?.rev||0)+1,hash,empty:value==='null'};
      }
    }
    check(s);
    const incomingEdits=Object.keys(documents).length+Object.keys(settings).length;
    if(incomingEdits&&editing()&&s.loaded){
      show(s,'New changes waiting for you to finish editing');s.waiting=true;return;
    }
    if(writes.length){
      if(await store.syncBusiness(uid,'save',writes)!==writes.length)throw Error('Sync did not finish.');
      check(s);
    }
    if(!s.enabled&&!writes.length){show(s,'No records to sync yet');return;}
    let updated=false, documentError=false;
    try{
      // Safari may refuse attachment storage in a private tab. Keep the
      // calendar and lists usable, and leave failed files pending for retry.
      try{updated=await docs.apply(uid,ledger,documents);}
      catch(error){
        if(!['DataCloneError','UnknownError','QuotaExceededError'].includes(error.name))throw error;
        documentError=true;
        for(const id of Object.keys(documents))delete changed['doc:'+id];
      }
      check(s);
      if(Object.keys(settings).length)updated=prefs.apply(uid,local,settings)||updated;
      check(s);
      localStorage.setItem(metaKey(uid),JSON.stringify({...cache,...changed}));
      if(updated)s.lastPrefs=JSON.stringify(prefs.read(uid));
      s.loaded=s.enabled=true;
      s.waiting=false;
    }finally{if(updated)redraw(s);}
    if(documentError)show(s,'Attachments pending. Try a regular tab or free up space.');
    else if(conflicts.size)show(s,'Both copies kept. Review differences in '+[...conflicts].join(', ')+'.');
    else show(s,'Synced at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));
  }
  async function run(s,start=false){
    if(!s||!active(s))return;
    if(s.busy){s.pending=true;return;}
    s.busy=true;
    show(s,start?'Saving private copy…':undefined);
    try{
      const task=()=>synchronize(s,start);
      if(navigator.locks)await navigator.locks.request(metaKey(s.uid),task);
      else await task();
    }catch(error){
      if(!active(s))return;
      if(/newer changes|changed during sync|document changed/i.test(error.message)){
        show(s,'Rechecking edits…');s.pending=true;
      }else{
        s.lastPrefs=null;
        const safe=/^(Invalid saved data for [\w:-]+\.|Invalid Operations task binding\.|This task list has multiple owners\.|Invalid synced document or attachment\.|Document ID conflict\. Local documents were preserved\.)$/;
        show(s,safe.test(error.message)?error.message:'Sync paused · Local changes kept. Retry when online.');
      }
    }finally{
      s.busy=false;
      if(active(s)){
        show(s);
        if(s.pending){s.pending=false;queue(s,1300);}
      }
    }
  }
  function queue(s,ms){
    clearTimeout(debounce);
    debounce=setTimeout(()=>run(s),ms);
  }
  function changedAccount(){
    const uid=account();
    if(uid===current?.uid)return;
    clearTimeout(debounce);clearTimeout(refreshTimer);
    current=uid?{uid,busy:false,enabled:false,ready:false,status:'Checking account…'}:null;
    document.querySelectorAll('hub-business-sync').forEach(render);
    if(current)queue(current,250);
  }
  // Desktop and tablet can be open together. Compare only small preference
  // values locally, and fetch only newer revisions on focus or while visible.
  setInterval(()=>{
    const s=current;
    if(!s?.enabled||s.busy||document.hidden)return;
    try{
      if(s.waiting&&editing())return;
      if(s.waiting||s.lastPrefs!==null&&JSON.stringify(prefs.read(s.uid))!==s.lastPrefs)run(s);
    }catch{show(s,'Check your local records before syncing.');}
  },2500);
  setInterval(()=>{if(current&&!document.hidden)run(current);},45000);
  for(const name of ['online','pageshow','focus'])window.addEventListener(name,()=>{if(current)queue(current,500);});
  document.addEventListener('visibilitychange',()=>{
    if(!current)return;
    if(document.hidden){if(current.enabled)run(current);}
    else queue(current,200);
  });
  window.addEventListener('hub-documents-changed',()=>{if(current?.enabled)queue(current,750);});
  store.on(changedAccount);
  changedAccount();
})();
