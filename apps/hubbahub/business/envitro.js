// Browser-paired access to the standard Hub. No owner token or credential is accepted by the store.
(()=>{
  'use strict';
  if(new URLSearchParams(location.search).get('envitro')!=='1')return;
  const key='hub-dot-browser-v1', tabKey='hub-dot-tab-v1', home='./dot.html#locked';
  const service='https://pqaucwuuegebngkrybbx.supabase.co';
  const api=service+'/rest/v1/rpc/hub_dot_request';
  const html=document.documentElement;
  const policy=document.createElement('meta');
  policy.httpEquiv='Content-Security-Policy';
  policy.content="default-src 'self' blob: data:; connect-src 'self' blob: data: "+api+"; script-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-src blob:; form-action 'none'; object-src 'none'; base-uri 'none'";
  document.head.append(policy);
  let deviceStorage,tabStorage,credential,user,workspace,expiry=0,locked=false,ready=false;
  let transient=false,access=null; // Held constant for this page. A permission change requires a fresh load.
  const canWrite=()=>!locked&&access?.can_write===true;
  const readOnly=()=>Error('View only. The Hub owner must enable edits for this connection.');
  const failed=()=>Error('EnVitro session is locked. Reopen the paired Hub.');
  function lock(){
    if(locked)return;
    locked=true;ready=false;access=null;credential=null;user=null;workspace=null;
    try{tabStorage?.removeItem(tabKey);}catch{}
    html.inert=true;
    html.style.visibility='hidden';
    html.replaceChildren();
    location.replace(home);
  }
  function dedicated(){
    try{
      return window.self===window.top && isSecureContext && /^[a-f0-9]{64}$/.test(credential) &&
        (transient?deviceStorage.getItem(key)===null:deviceStorage.getItem(key)===credential) &&
        [deviceStorage,tabStorage].every(s=>[
          'tagims-ops-session','tagims-ops-workspace','tagims-ops-demo','hub-finance-owner-session',
          'hub-financial-bound-owner','hub152:hub-financial-dashboard-v1'
        ].every(k=>s.getItem(k)===null));
    }catch{return false;}
  }
  const style=document.createElement('style');
  style.textContent='html[data-env-loading] body{visibility:hidden!important}html[data-env-loading]::before{content:"Opening EnVitro’s workspace…";position:fixed;inset:0;display:grid;place-content:center;color:#efedff;background:#231c30;font:600 16px system-ui;z-index:2147483647} #envitro-badge{display:flex;align-items:center;gap:7px;background:#262039;color:#f9f8ff;border:1px solid #aca0cf66;border-radius:24px;box-shadow:0 2px 10px #0003;position:fixed;bottom:calc(9px + env(safe-area-inset-bottom,0px));right:12px;z-index:2147483600;padding:4px 11px 4px 5px;font:600 12px system-ui;cursor:pointer}#envitro-badge img{width:26px;height:26px}#envitro-badge[data-error]{background:#813a3a;color:white}#hubWorkspace .operator-mast .mast-portrait .owner-avatar{background:#17314c url("assets/envitro.svg") center / cover!important}#hubWorkspace .operator-mast .mast-portrait .owner-avatar :is(img,canvas){display:none!important}#envitro-badge[data-view]{background:#234e63}#envitro-badge[data-view] img{width:21px;height:21px}#envitro-badge{bottom:calc(12px + env(safe-area-inset-bottom,0px));font-size:12px}#envitro-badge:focus-visible{outline:3px solid #1bb3a9}#ops-account,[data-send-client],[data-action=shareContact],[data-action=crewLogin],[data-action=team],[data-action=approvePhoto],[data-action=deleteClient],[data-action=crewSettings]{display:none!important}';
  document.head.append(style);html.dataset.envLoading='';html.inert=true;
  let changed=()=>{};
  // All local preferences and worksheet caches in this window die with the document.
  function memory(){
    const data=new Map();
    return Object.freeze({
      get length(){return data.size;},key:i=>[...data.keys()][i]??null,
      getItem:k=>data.get(String(k))??null,
      setItem(k,v){k=String(k);v=String(v);if(data.get(k)!==v){data.set(k,v);changed(k);}},
      removeItem(k){if(data.delete(String(k)))changed(String(k));},
      clear(){data.clear();changed('');}
    });
  }
  try{
    deviceStorage=window.localStorage;tabStorage=window.sessionStorage;
    // Consume a one-use, same-tab handoff before loading the Hub.
    const handoff=tabStorage.getItem(tabKey);
    tabStorage.removeItem(tabKey);
    transient=handoff!==null;
    credential=handoff??deviceStorage.getItem(key);
    if(!dedicated())return lock();
    for(const name of ['localStorage','sessionStorage'])Object.defineProperty(window,name,{value:memory()});
    // Native WebIDL accepts only real Storage objects. Keep in-page task list notifications local.
    const Native=window.StorageEvent;
    window.StorageEvent=class extends Native{
      constructor(type,init={}){
        const local=init.storageArea===localStorage||init.storageArea===sessionStorage;
        super(type,local?{...init,storageArea:null}:init);
        if(local)Object.defineProperty(this,'storageArea',{value:init.storageArea});
      }
    };
  }catch{return lock();}
  window.addEventListener('storage',e=>{
    if(e.storageArea===deviceStorage||e.storageArea===tabStorage){
      e.stopImmediatePropagation();
      if(!dedicated())lock();
    }
  },true);
  const defaults={'hub-widget-ids':'["widget1"]','hub-widget-content-widget1':'opsCRM',
    'hub-widget-z-widget1':'15','hub-widget-setting-widget1-show-header':'false',
    'hub-layout-desktop-widget1---widget-width':'1320'};
  for(const [k,v] of Object.entries(defaults))localStorage.setItem(k,v);
  const areas=['clients','projects','field_items','walkthroughs','pipeline_entries','estimates','estimate_items','photos','project_members'];
  let data=Object.fromEntries([...areas,'payments','change_orders','change_events'].map(k=>[k,[]]));
  let records=new Map(),versions=new Map(),preferences={},financeRevision=0,financeText='';
  const listeners=new Set(),copy=value=>structuredClone(value);
  const block=async()=>{throw Error('This action needs the Hub owner.');};
  function check(){
    if(locked||!dedicated()||(expiry&&expiry<=Date.now())){lock();throw failed();}
  }
  let pending=0,paused=false,badge;
  function notice(){
    if(!badge)return;
    badge.toggleAttribute('data-error',paused);
    badge.toggleAttribute('data-busy',!!pending||dirty);
    badge.toggleAttribute('data-view',!canWrite());
    const mode=canWrite()?'Edits enabled':'View only';
    badge.lastChild.textContent=paused?'Unsaved - Reload':pending||dirty?'Saving...':mode;
    badge.title=paused?'Save unconfirmed. Reload and check the audit log.':
      'EnVitro - '+mode+'. '+(canWrite()?'Saved changes are logged.':'Local changes will be discarded.')+' Click to close this workspace.';
    badge.setAttribute('aria-label',badge.title);
  }
  async function request(p){
    check();
    // The server checks each request too. Unknown operations fail closed in view mode.
    if(!canWrite()&&!['status','list','sync_read','finance_read'].includes(p.action))throw readOnly();
    let result;
    try{
      if(window.OpsConfig?.url!==service||!OpsConfig.key)throw failed();
      const reply=await fetch(api,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json',apikey:OpsConfig.key},
        body:JSON.stringify({credential,p}),signal:AbortSignal.timeout(30000)});
      if(!reply.ok)throw failed();
      result=await reply.json();
    }catch{lock();throw failed();}
    check();
    if(result?.ok!==true){
      if(p.action==='status'||/inactive|expired|revoked|paired|disabled/i.test(result?.error||'')){
        lock();throw failed();
      }
      throw Error('No changes confirmed. Check access and reload to see the current record.');
    }
    return result;
  }
  let timer;
  const startup=setTimeout(()=>{if(!ready)lock();},65000);
  async function verify(){
    const result=await request({action:'status'});
    const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
    if(result.standard!==true||typeof result.can_write!=='boolean'||!(Date.parse(result.expires)>Date.now())||
        !uuid(result.device_id)||!uuid(result.workspace)||result.device_id===result.workspace||
        access&&(access.device_id!==result.device_id||access.workspace!==result.workspace||access.can_write!==result.can_write)){
      lock();throw failed();
    }
    access??=Object.freeze(result);
    expiry=Date.parse(result.expires);clearTimeout(timer);
    timer=setTimeout(()=>{if(expiry<=Date.now())lock();else monitor();},Math.min(expiry-Date.now(),2147483647));
    return result;
  }
  let checking=false;
  async function monitor(){
    if(!ready||checking)return;
    checking=true;
    try{await verify();}catch{lock();}finally{checking=false;}
  }
  setInterval(monitor,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)monitor();});
  window.addEventListener('pageshow',e=>{if(e.persisted)lock();});
  window.addEventListener('pagehide',()=>{html.inert=true;html.style.visibility='hidden';});
  function localRow(row){
    const r={...row};
    for(const k of ['owner_id','author_id','created_by','uploaded_by','user_id','assigned_to'])if(r[k]===workspace)r[k]=user.id;
    return r;
  }
  function mapDoc(row,from,to){
    if(Array.isArray(row))return row.map(r=>mapDoc(r,from,to));
    if(row&&typeof row==='object'){
      for(const k of Object.keys(row)){
        if(k==='owner'&&row[k]==='account:'+from)row[k]='account:'+to;
        else if(k==='owner_id'&&row[k]===from)row[k]=to;
        else row[k]=mapDoc(row[k],from,to);
      }
    }
    return row;
  }
  const publish=()=>listeners.forEach(fn=>fn());
  let chain=Promise.resolve();
  function write(task){
    check();if(!canWrite())throw readOnly();
    if(!ready||paused)throw Error('Reopen the workspace before editing.');
    pending++;notice();
    const run=chain.then(async()=>{
      check();if(paused)throw Error('Save paused.');
      return task();
    });
    chain=run.catch(()=>{}).finally(()=>{pending--;notice();});
    return run;
  }
  async function save(area,row){
    if(!canWrite())throw readOnly();
    if(!areas.includes(area)||area==='project_members')return block();
    const id=row.id??null,prior=id?data[area].find(x=>x.id===id):null;
    if(id&&!prior&&!(area==='walkthroughs'&&row.project_id===id))throw Error('Record changed. Reopen the Hub.');
    const fields={...row};
    for(const k of ['_table','_version','id','owner_id','author_id','created_by','uploaded_by','created_at','updated_at'])delete fields[k];
    if(fields.assigned_to===user.id)fields.assigned_to=workspace;
    const expected=row._version||prior?._version||'0';
    if(prior&&expected==='0')throw Error('Record version unavailable. Reopen the Hub.');
    return write(async()=>{
      const {item}=await request({action:'save',area,id,expected,fields});
      if(!item?.id||!item._version||(id&&item.id!==id))throw Error('Refresh to check this save.');
      const next=localRow(item);
      if(prior)data[area]=data[area].map(r=>r.id===id?next:r);
      else data[area].push(next);
      publish();
      return next;
    });
  }
  async function commit(changes){
    if(!changes.length)return;
    const result=await request({action:'sync_save',changes});
    if(result.count!==changes.length)throw Error('Check the latest saved version.');
    for(const {k,expected} of changes)versions.set(k,expected+1);
  }
  async function writeDocuments(scope,fn,{noticesOnly,quiet}){
    if(!canWrite())throw readOnly();
    if(noticesOnly||scope!=='account:'+user?.id)return block();
    return write(async()=>{
      const updated=new Map(),changes=[];
      const result=fn(copy([...records.values()]),row=>{
        if(!row?.id||row.deleted||row.type==='notification')throw Error('This action needs the Hub owner.');
        updated.set(row.id,copy({...row,owner:scope}));
      });
      for(const [id,row] of updated){
        const k='doc:'+id;
        const packed=await HubSyncRecords.pack(row,user.id);
        changes.push({k,expected:versions.get(k)||0,content:JSON.stringify(mapDoc(packed,user.id,workspace))});
      }
      await commit(changes);
      for(const [id,row] of updated)records.set(id,row);
      if(!quiet&&changes.length)window.dispatchEvent(new Event('hub-documents-changed'));
      return result;
    });
  }
  async function appendProjectRecord(kind,r){
    if(!canWrite())throw readOnly();
    if(kind!=='change')return block();
    const project=data.projects.find(p=>p.id===r.project_id);
    if(!project||!Number.isSafeInteger(r.amount_cents)||Math.abs(r.amount_cents)>999999999999||
       !Number.isInteger(r.days_delta)||Math.abs(r.days_delta)>3650)throw Error('Check the project, amount and workdays.');
    const row={...r,type:'projectChange',_table:'change_orders',owner_id:user.id,
      projectId:project.id,title:OpsDomain.required(r.title,'Title'),scope:OpsDomain.required(r.scope,'Scope'),
      id:crypto.randomUUID(),created_at:new Date().toISOString()};
    return HubDocuments.mutate('account:'+user.id,(_,put)=>{put(row);return row;});
  }
  let dirty=false,financeDirty=false,flushTimer;
  function queue(event){
    if(!ready||paused||!canWrite())return;
    if(event?.type==='hub-financial-saved')financeDirty=true;
    dirty=true;notice();clearTimeout(flushTimer);
    flushTimer=setTimeout(flush,480);
  }
  function flush(){
    if(!dirty||!ready||paused||!canWrite())return;
    dirty=false;
    write(async()=>{
      try{
        const next=HubSyncPreferences.read(user.id);
        const edits=[];
        for(const name of new Set([...Object.keys(preferences),...Object.keys(next)])){
          if(preferences[name]===next[name])continue;
          if(next[name]===undefined&&!['collection-target','runway-monthly'].includes(name))throw Error('Owner approval required.');
          const k='pref:'+name;
          edits.push({k,expected:versions.get(k)||0,content:JSON.stringify(next[name]??null)});
        }
        await commit(edits);preferences=next;
        if(!financeDirty)return;
        financeDirty=false;
        const worksheet=copy(FD.data),str=JSON.stringify(worksheet);
        if(str!==financeText){
          const saved=await request({action:'finance_save',worksheet,expected:financeRevision});
          if(saved.item?.revision!==financeRevision+1)throw Error('Refresh to check the worksheet.');
          financeRevision++;financeText=str;
        }
      }catch(e){paused=true;notice();throw e;}
    }).catch(()=>{});
  }
  function unsaved(){return pending||paused||dirty;}
  window.addEventListener('beforeunload',ev=>{if(unsaved()&&!locked){ev.preventDefault();ev.returnValue=true;}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
  async function restore(){
    if(ready)return reload();
    try{
      if(document.readyState==='loading'||!window.HubSyncRecords)
        await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
      const status=await verify();
      const values=await Promise.all([...areas.map(area=>request({action:'list',area})),
        request({action:'sync_read',known:{}}),request({action:'finance_read'})]);
      await verify();
      workspace=status.workspace;
      user=Object.freeze({id:status.device_id,kind:'envitro',email:'EnVitro',is_anonymous:false});
      areas.forEach((area,i)=>{data[area]=values[i].items.map(localRow);});
      const incoming=Object.create(null),sync=values.at(-2).items;
      for(const [k,entry] of Object.entries(sync)){
        if(!Number.isSafeInteger(entry.rev)||entry.rev<1||typeof entry.content!=='string')throw failed();
        versions.set(k,entry.rev);
        const obj=JSON.parse(entry.content);
        if(k.startsWith('doc:')){
          const id=k.slice(4);
          const row=HubSyncRecords.unpack(mapDoc(obj,workspace,user.id),id,user.id);
          records.set(id,row);
        }else if(k.startsWith('pref:'))incoming[k.slice(5)]=obj;
        else throw failed();
      }
      HubSyncPreferences.apply(user.id,HubSyncPreferences.read(user.id),incoming);
      const finance=values.at(-1).item;
      if(finance){
        if(!Number.isSafeInteger(finance.revision)||finance.revision<1)throw failed();
        financeRevision=finance.revision;
        FD.replace(finance.worksheet,false);
      }
      publish();
      window.dispatchEvent(new Event('hub-documents-changed'));
      await new Promise(r=>setTimeout(r,100));
      check();
      preferences=HubSyncPreferences.read(user.id);
      financeText=JSON.stringify(FD.data);
      changed=k=>{if(/^(?:tagims:|hub-todo-items-v1-)/.test(k))queue();};
      if(canWrite())document.addEventListener('hub-financial-saved',queue);
      badge=document.createElement('button');
      badge.id='envitro-badge';badge.type='button';
      badge.innerHTML='<img src="assets/envitro.svg" alt="">EnVitro';
      badge.onclick=()=>{
        if(paused){if(confirm('Save unconfirmed. Reload the current Hub records and discard unsaved changes?')){paused=false;location.reload();}}
        else if(!unsaved()||confirm('Some changes may be unsaved. Close this workspace?'))lock();
      };
      document.body.append(badge);notice();
      const label=node=>{
        const tag=el=>{
          el.setAttribute('aria-label','EnVitro');
          el.style.setProperty('background','#17314c url("assets/envitro.svg") center / cover','important');
          for(const media of el.querySelectorAll('img,canvas'))media.style.setProperty('display','none','important');
        };
        if(node.matches?.('.mast-portrait .owner-avatar'))tag(node);
        node.querySelectorAll?.('.mast-portrait .owner-avatar').forEach(tag);
      };
      label(document);
      new MutationObserver(list=>{
        for(const event of list)for(const node of event.addedNodes)if(node.nodeType===1)label(node);
      }).observe(document.querySelector('#hubWorkspace')||document.body,{childList:true,subtree:true});
      clearTimeout(startup);ready=true;delete html.dataset.envLoading;html.inert=false;
    }catch{lock();throw failed();}
  }
  async function reload(){
    check();
    if(unsaved())throw Error('Finish saving before reloading.');
    location.reload();
  }
  const endpoint={
    isEnVitro:true,get canWrite(){return ready&&canWrite();},get mode(){return user?'cloud':'signed-out';},businessFirstName:'EnVitro',
    get user(){return user;},get data(){return data;},on(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
    restore,reload,refreshWorkspace:reload,save,signOut:lock,canTrashPhoto:()=>false,
    documents:()=>copy([...records.values()]),writeDocuments,appendProjectRecord,
    contact:async p=>data.clients.find(c=>c.id===p.client_id),
    loadLayouts:async()=>null,loadAppearance:async()=>null
  };
  for(const name of ['deleteClient','upload','portalRequest','publishDevPhoto','readDevGallery','removeDevPhoto',
    'assignPhoto','image','thumbnail','review','publication','exportBackup','backupWorkspace','checkWorkspace',
    'restoreWorkspace','reorderPipeline','organizePhotos','setPhotoTrash','projectBudget',
    'correctProjectPayment','reorderProjects','dotAccount','timeRequest','syncBusiness','saveLayouts','loadFinancials','saveFinancials',
    'saveAppearance','signIn','register','demo','members','approvalRequest'])endpoint[name]=block;
  window.OpsStore=Object.freeze(endpoint);
  // Search, filters and navigation remain available in view mode. Guard the
  // save paths independently, including controls that never submit a form.
  function preventEdit(e){
    if(canWrite()||!ready)return;
    const element=e.target;
    if(element.closest?.('input[type=search],[role=search],[role=searchbox],form[role=search]'))return;
    if(e.type==='beforeinput'&&!element.matches?.('textarea,[contenteditable=true],input[type=number],input[type=tel],input[type=email]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(badge)badge.lastChild.textContent='View only - changes disabled';
  }
  for(const name of ['submit','beforeinput'])window.addEventListener(name,preventEdit,true);
  const restriction='[data-send-client],[data-action=shareContact],[data-action=crewLogin],[data-action=team],[data-action=approvePhoto],[data-action=deleteClient],[data-action=crewSettings],a[href^="mailto:"],a[href^="sms:"],a[href^="tel:"]';
  window.addEventListener('click',e=>{
    if(e.composedPath().some(node=>node.matches?.(restriction))){e.preventDefault();e.stopImmediatePropagation();}
  },true);
})();
