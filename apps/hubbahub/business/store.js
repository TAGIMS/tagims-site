(() => {
  if(new URLSearchParams(location.search).get('envitro')==='1'){
    try{sessionStorage.removeItem('hub-dot-tab-v1');}catch{}
    if(window.OpsStore?.isEnVitro!==true)location.replace('./dot.html');
    return;
  }
  const localTables=['payments','change_orders','change_events'];
  const tables=['clients','projects','project_members','walkthroughs','photos','estimates','estimate_items','field_items','pipeline_entries',...localTables];
  let session=null, mode='signed-out', data=Object.fromEntries(tables.map(t=>[t,[]]));
  let dbPromise, refreshPromise, generation=0, authEpoch=0;
  let businessProfile=null;
  function firstName(){
    if(mode!=='cloud'||!session?.user)return '';
    const {id:uid,user_metadata:profile}=session.user;
    const names=[businessProfile?.uid===uid?businessProfile.name:'',profile?.first_name,profile?.full_name,profile?.display_name,profile?.name];
    return names.find(n=>typeof n==='string'&&n.trim())?.trim().split(/\s+/)[0]||'';
  }
  async function readBusinessProfile(uid){
    const rows=await request('/rest/v1/ops_user_preferences?user_id=eq.'+id(uid)+'&select=business_first_name');
    return {uid,name:rows?.[0]?.business_first_name};
  }
  const crewPortal=!!globalThis.document?.currentScript?.hasAttribute('data-crew-portal');
  const namespace=crewPortal?'tagims-crew':'tagims-ops';
  const sessionKey=namespace+'-session';
  let rememberDevice=true;
  const temporaryKey=namespace+'-session-only';
  function savedSession(){const temporary=sessionStorage.getItem(temporaryKey)==='true';for(const storage of (temporary?[sessionStorage]:[localStorage,sessionStorage]))try{const s=JSON.parse(storage.getItem(sessionKey));if(s?.refresh_token&&s?.access_token&&s?.user?.id){rememberDevice=!temporary;return s;}}catch{}return null;}
  function clearSession(){clearPhotoCache();authEpoch++;session=null;localStorage.removeItem(sessionKey);sessionStorage.removeItem(sessionKey);sessionStorage.removeItem(temporaryKey);}
  async function refreshSession(){
    const epoch=authEpoch;
    const run=async()=>{
      if(epoch!==authEpoch||!session)throw new Error('Workspace changed.');
      const saved=savedSession();
      if(saved?.user?.id===session.user?.id)session=saved;
      if(Number(session.expires_at)>Date.now()/1000+60)return;
      const next=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})},false);
      if(epoch!==authEpoch)throw new Error('Workspace changed.');
      setSession(next);
    };
    return globalThis.navigator?.locks?navigator.locks.request(namespace+'-session-refresh',run):run();
  }
  const listeners=new Set(), channel=typeof BroadcastChannel==='function'?new BroadcastChannel(namespace+'-changes'):null;
  const emit=()=>listeners.forEach(fn=>fn());
  const db=()=>dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('tagims-operations-demo',1);r.onupgradeneeded=()=>{r.result.createObjectStore('rows',{keyPath:'id'});r.result.createObjectStore('files');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  async function local(op,store='rows'){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction(store,'readwrite');let result;try{const r=op(t.objectStore(store));if(r)r.onsuccess=()=>result=r.result;}catch(e){t.abort();reject(e);}t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Local save failed.'));});}
  async function request(path,init={},auth=true){
    if(auth && !session)throw new Error('Sign in to use shared records.');
    if(auth && !(Number(session.expires_at)>Date.now()/1000+60)){
      if(!refreshPromise)refreshPromise=refreshSession().finally(()=>refreshPromise=null);
      await refreshPromise;
    }
    if(auth&&!session)throw new Error('Workspace changed.');
    const headers={apikey:OpsConfig.key,...(auth?{Authorization:'Bearer '+session.access_token}:{}),...(!(init.body instanceof Blob)?{'Content-Type':'application/json'}:{}),...init.headers};
    const res=await fetch(OpsConfig.url+path,{...init,headers});
    if(!res.ok){let detail;try{detail=await res.json();}catch{}throw new Error(detail?.message||detail?.error_description||detail?.error||`Request failed (${res.status}).`);}
    return res.status===204?null:res.headers.get('content-type')?.includes('json')?res.json():res.blob();
  }
  function setSession(s,remember=rememberDevice){rememberDevice=remember;const changed=session?.user?.id!==s.user?.id;session={...s,expires_at:s.expires_at||Date.now()/1000+(Number(s.expires_in)||0)};mode='cloud';const storage=rememberDevice?localStorage:sessionStorage,other=rememberDevice?sessionStorage:localStorage;storage.setItem(sessionKey,JSON.stringify(session));other.removeItem(sessionKey);if(rememberDevice)sessionStorage.removeItem(temporaryKey);else sessionStorage.setItem(temporaryKey,'true');localStorage.setItem(namespace+'-workspace','cloud');sessionStorage.removeItem(namespace+'-demo');if(changed){clearPhotoCache();generation++;data=Object.fromEntries(tables.map(t=>[t,[]]));emit();}return session;}
  const valid=t=>{if(!tables.includes(t))throw new Error('Unknown record type.');};
  const id=v=>{if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw new Error('Invalid record ID.');return v;};
  async function reload(){
    const run=++generation,startedMode=mode,startedUser=session?.user?.id;let next;
    const profile=startedMode==='cloud'&&!crewPortal&&startedUser?readBusinessProfile(startedUser).catch(()=>null):null;
    if(mode==='demo'){const rows=await local(s=>s.getAll());next=Object.fromEntries(tables.map(t=>[t,rows.filter(r=>r._table===t)]));}
    else if(mode==='cloud'&&crewPortal){
      const dashboard=await request('/functions/v1/pcolahome-dev-portal',{method:'POST',body:JSON.stringify({action:'dashboard',role:'crew'})});
      next=Object.fromEntries(tables.map(t=>[t,[]]));
      next.projects=dashboard.projects||[];
      next.field_items=next.projects.flatMap(p=>(p.tasks||[]).map(t=>({...t,project_id:p.id})));
    }
    else if(mode==='cloud'){
      const results=await Promise.all(tables.map(async t=>{if(localTables.includes(t))return [t,[]];const all=[];for(let offset=0;;offset+=1000){const rows=await request(`/rest/v1/ops_${t}?select=*&order=${t==='project_members'?'project_id':'id'}&limit=1000&offset=${offset}`);all.push(...rows);if(rows.length<1000)break;}return [t,all];}));next=Object.fromEntries(results);
    }else next=Object.fromEntries(tables.map(t=>[t,[]]));
    const resolved=await profile;
    if(run!==generation||mode!==startedMode||session?.user?.id!==startedUser)return;
    if(resolved||businessProfile?.uid!==startedUser)businessProfile=resolved;
    data=next;
    emit();
  }
  async function changed(){await reload();channel?.postMessage({type:'changed'});}
  async function save(table,record){valid(table);if(mode==='signed-out')throw new Error('Sign in or choose the local demo first.');
    if(localTables.includes(table))throw new Error('Use the append-only project ledger to add this record.');
    if(table==='pipeline_entries'){
      OpsDomain.money(record.payments_received??0);if(record.project_total!==null)OpsDomain.money(record.project_total);
      if(!['queued','active','delayed','complete'].includes(record.status))throw new Error('Choose a pipeline status.');
      if(record.remaining_workdays!==null&&(!Number.isInteger(record.remaining_workdays)||record.remaining_workdays<0||record.remaining_workdays>3650))throw new Error('Use whole workdays from 0 to 3650, or leave blank.');
      if(data.pipeline_entries.some(x=>x.id!==record.id&&x.project_id===record.project_id))throw new Error('This project is already in the pipeline.');
      if(record.status==='active'&&data.pipeline_entries.some(x=>x.id!==record.id&&x.status==='active'))throw new Error('Finish or pause the current active project first.');
    }
    if(mode==='demo'){const row={...record,id:record.id||crypto.randomUUID(),owner_id:record.owner_id||'demo-owner',created_at:record.created_at||new Date().toISOString(),_table:table};await local(s=>s.put(row));await changed();return row;}
    const r={...record};delete r._table;
    // Renaming or editing an older photo must not restore it from Trash.
    if(table==='photos')delete r.deleted_at;
    // A project's single notes page uses the project UUID as its key, even on first insert.
    const createNotes=table==='walkthroughs'&&r.id&&r.id===r.project_id&&!data.walkthroughs.some(n=>n.id===r.id);
    const update=r.id&&!createNotes;
    const rows=await request(`/rest/v1/ops_${table}${update?'?id=eq.'+id(r.id):''}`,{method:update?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(r)});
    if(!rows?.length)throw new Error('No record was saved. Check your project permissions.');await changed();return rows[0];
  }
  async function deleteClient(clientId){
    id(clientId);if(mode==='signed-out')throw new Error('Sign in first.');
    if(data.projects.some(p=>p.client_id===clientId))throw new Error('Reassign this client’s projects before deleting.');
    const owner=session?.user?.id,epoch=authEpoch,startedMode=mode;
    if(mode==='demo')await local(s=>s.delete(clientId));
    else {const removed=await request('/rest/v1/ops_clients?id=eq.'+id(clientId)+'&owner_id=eq.'+id(owner),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!removed?.length)throw new Error('Client was not deleted. Refresh and try again.');}
    if(epoch!==authEpoch||startedMode!==mode||owner!==session?.user?.id)return;
    await changed();
  }
  async function upload(project,file,sourceId=null,stage='unsorted'){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw new Error('Choose JPEG, PNG, or WebP up to 20 MB. Convert HEIC to JPEG first.');
    if(mode==='signed-out')throw new Error('Sign in or choose the local demo first.');
    project=project||null;
    const photoId=sourceId?id(sourceId):crypto.randomUUID(),path=project?`${id(project)}/${photoId}/original`:`inbox/${session?.user?.id||'demo-owner'}/${photoId}/original`;
    if(data.photos.some(p=>p.id===photoId))throw new Error('This photo is already imported. Use the existing library record.');
    if(mode==='demo'){await local(s=>s.put(file,path),'files');try{return await save('photos',{id:photoId,project_id:project,storage_path:path,name:file.name,stage,website_public:false});}catch(e){await local(s=>s.delete(path),'files');throw e;}}
    await request('/storage/v1/object/project-photos/'+path,{method:'POST',headers:{'Content-Type':file.type},body:file});
    try {const rows=await request('/rest/v1/ops_photos',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({id:photoId,project_id:project,storage_path:path,name:file.name,stage})});await changed();return rows[0];}
    catch(e){try{await request('/storage/v1/object/project-photos',{method:'DELETE',body:JSON.stringify({prefixes:[path]})});}catch{}throw e;}
  }
  async function assignPhoto(photoId,projectId){
    id(projectId);
    if(mode==='cloud'){await request('/rest/v1/rpc/ops_assign_photo',{method:'POST',body:JSON.stringify({photo:photoId,project:projectId})});await changed();return;}
    if(mode!=='demo')throw new Error('Open a workspace first.');
    if(!data.projects.some(p=>p.id===projectId))throw new Error('Project not found.');
    await local(s=>{const r=s.get(photoId);r.onsuccess=()=>{const p=r.result;if(!p||p._table!=='photos'||p.project_id){s.transaction.abort();return;}s.put({...p,project_id:projectId});};});
    await changed();
  }
  // Cloud photos are immutable originals. Repainting the same reel should
  // not download them again. Cache bytes only for the current page/account.
  // Consumers revoke their own object URLs when they leave the screen.
  const photoCache=new Map(),photoPending=new Map();
  const maxPhotoBytes=64*1024*1024;
  let photoBytes=0,photoEpoch=0;
  function clearPhotoCache(){
    photoEpoch++;
    photoPending.clear();photoCache.clear();photoBytes=0;
  }
  function cachePhoto(key,item){
    const old=photoCache.get(key);
    if(old){photoBytes-=old.blob.size;photoCache.delete(key);}
    if(item.blob.size>maxPhotoBytes)return;
    while(photoCache.size&&(photoBytes+item.blob.size>maxPhotoBytes||photoCache.size>=128)){
      const first=photoCache.keys().next().value;
      photoBytes-=photoCache.get(first).blob.size;
      photoCache.delete(first);
    }
    photoCache.set(key,item);
    photoBytes+=item.blob.size;
  }
  async function image(photo){
    if(mode==='demo'){
      const b=await local(s=>s.get(photo.storage_path),'files');
      if(!b)throw new Error('Original image is missing.');
      return URL.createObjectURL(b);
    }
    const owner=session?.user?.id,epoch=photoEpoch;
    const path=photo.storage_path;
    const key=JSON.stringify([owner,photo.id,path,photo.created_at,photo.project_id,photo.deleted_at]);
    function check(){
      if(!owner||mode!=='cloud'||epoch!==photoEpoch||session?.user?.id!==owner)throw Error('Workspace changed.');
    }
    check();
    let job=photoPending.get(key);
    if(!job){
      job=(async()=>{
        let item=photoCache.get(key);
        // Check storage permission again before the 5-minute grant expires.
        // Never fall back to saved bytes if that check fails.
        const start=Date.now();
        if(!item||start<item.checked||start-item.checked>=240000){
          const r=await request('/storage/v1/object/sign/project-photos/'+path,
            {method:'POST',body:JSON.stringify({expiresIn:300})});
          check();
          if(!r?.signedURL)throw Error('Photo unavailable.');
          if(!item){
            const response=await fetch(OpsConfig.url+'/storage/v1'+r.signedURL,{credentials:'omit'});
            if(!response.ok)throw Error('Unable to load photo ('+response.status+').');
            const blob=await response.blob();
            if(!blob.size||!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(blob.type.split(';')[0]))throw Error('Invalid photo.');
            item={blob};
          }
          item={blob:item.blob,checked:start};
        }
        check();cachePhoto(key,item);
        return item.blob;
      })();
      photoPending.set(key,job);
      job.finally(()=>{if(photoPending.get(key)===job)photoPending.delete(key);}).catch(()=>{});
    }
    const blob=await job;
    check();
    return URL.createObjectURL(blob);
  }
  async function review(estimateId,action){
    if(mode==='cloud'){await request('/rest/v1/rpc/ops_review_estimate',{method:'POST',body:JSON.stringify({estimate:estimateId,action})});await changed();return;}
    const e=data.estimates.find(x=>x.id===estimateId),items=data.estimate_items.filter(x=>x.estimate_id===estimateId);
    if(action==='revise'){
      if(e.status==='draft')throw new Error('Already a draft.');
      const next=await save('estimates',{project_id:e.project_id,version:Math.max(...data.estimates.filter(x=>x.project_id===e.project_id).map(x=>x.version))+1,status:'draft',notes:e.notes,scope_confirmed:false});
      for(const item of items){const {_table,id:oldId,...fields}=item;await save('estimate_items',{...fields,estimate_id:next.id});}return;
    }
    const transitions={submit:['draft','internal_review'],inspector:['internal_review','final_review'],reviewer:['final_review','client_ready']};const [from,to]=transitions[action]||[];
    if(e.status!==from)throw new Error('This review step is not available.');
    const p=data.projects.find(x=>x.id===e.project_id),c=data.clients.find(x=>x.id===p?.client_id);
    if(action!=='revise'&&(!items.length||!c?.name||!p?.address||!e.scope_confirmed))throw new Error('Add scope items, client name, property address, and confirm the proposed scope.');
    if(action!=='revise')OpsDomain.total(items);
    await save('estimates',{...e,status:to});
  }
  async function publication(photo,approved){if(mode==='cloud'){await request('/rest/v1/rpc/ops_set_photo_approval',{method:'POST',body:JSON.stringify({photo:photo.id,approved})});await changed();}else await save('photos',{...photo,website_public:approved});}
  async function exportBackup(){if(mode!=='demo')throw new Error('This backup is for local demo records. Cloud records remain in Supabase.');const rows=await local(s=>s.getAll());const files={};for(const p of rows.filter(r=>r._table==='photos')){const blob=await local(s=>s.get(p.storage_path),'files');if(blob)files[p.storage_path]=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});}return {version:1,rows,files};}
  // Read the customer records and the original photo bytes together. The
  // legacy JSON export remains available independently.
  function localInventory(includeRows){
    return db().then(database=>new Promise((resolve,reject)=>{
      const tx=database.transaction(['rows','files'],'readonly');
      const rows=tx.objectStore('rows'),files=tx.objectStore('files');
      const result={mode:'demo',rows:[],photos:[]};
      const all=includeRows?rows.getAll():rows.count(),count=files.count();
      let error;
      all.onsuccess=()=>{
        if(!includeRows)return;
        result.rows=all.result;
        for(const p of result.rows.filter(x=>x._table==='photos')){
          if(!p.storage_path){error=Error('A photo has no file reference. Check the photo library.');tx.abort();return;}
          const req=files.get(p.storage_path);
          req.onsuccess=()=>{
            if(!(req.result instanceof Blob)){
              error=Error('The original for '+(p.name||'a photo')+' is missing. The backup was stopped.');tx.abort();return;
            }
            result.photos.push({path:p.storage_path,file:req.result});
          };
        }
      };
      tx.oncomplete=()=>resolve(includeRows?result:!all.result&&!count.result);
      tx.onabort=()=>reject(error||tx.error||Error('Could not read the client workspace.'));
    }));
  }
  async function backupWorkspace(){
    const identity=session?.user?.id,started=mode;
    if(started==='demo'){
      const result=await localInventory(true);
      if(mode!==started)throw Error('Workspace changed. Start the backup again.');
      return result;
    }
    if(started!=='cloud'||!identity)throw Error('Open your workspace first.');
    // Keep a recovery copy of the records visible in this account. Cloud
    // photos and access permissions stay with their original storage provider.
    return {mode:'cloud',user:identity,photos:[],rows:tables.flatMap(t=>data[t].map(r=>({...r,_table:t})))};
  }
  async function checkWorkspace(snapshot){
    if(!snapshot||snapshot.mode!==mode||!['demo','cloud'].includes(mode)||
       !Array.isArray(snapshot.rows)||!Array.isArray(snapshot.photos))throw Error('Invalid workspace backup.');
    if(snapshot.rows.some(r=>!r||!tables.includes(r._table)))throw Error('Unknown business record.');
    if(mode==='cloud'){
      if(!session?.user?.id||snapshot.user!==session.user.id||snapshot.photos.length)throw Error('Wrong account.');
      return true;
    }
    const ids=new Set(),paths=new Set();
    for(const r of snapshot.rows){
      if(typeof r.id!=='string'||!r.id||ids.has(r.id))throw Error('Duplicate or missing business record ID.');
      ids.add(r.id);
      if(r._table==='photos'){
        if(!r.storage_path||paths.has(r.storage_path))throw Error('Invalid photo reference.');
        paths.add(r.storage_path);
      }
    }
    for(const photo of snapshot.photos){
      if(!photo||!(photo.file instanceof Blob)||!paths.delete(photo.path))throw Error('Invalid photo attachment.');
    }
    if(paths.size)throw Error('Missing photo attachment.');
    return localInventory(false);
  }
  async function restoreWorkspace(snapshot){
    if(!await checkWorkspace(snapshot)||mode!=='demo')throw Error('Restore requires an empty local workspace.');
    const database=await db();
    // Do not notify any open widgets until billing also commits. If a
    // competing write wins, transactionally remove only our unmodified inserts.
    async function write(rollback){
      return new Promise((resolve,reject)=>{
        const tx=database.transaction(['rows','files'],'readwrite');
        const rows=tx.objectStore('rows'),files=tx.objectStore('files');
        const a=rows.count(),b=files.count();let error;
        const fail=message=>{if(error)return;error=Error(message);tx.abort();};
        b.onsuccess=()=>{
          if(mode!=='demo')return fail('Workspace changed.');
          if(rollback){
            const stale='Client records changed during the restore. The local copy was retained.';
            if(a.result!==snapshot.rows.length||b.result!==snapshot.photos.length)return fail(stale);
            for(const r of snapshot.rows){
              const q=rows.get(r.id);
              q.onsuccess=()=>JSON.stringify(q.result)===JSON.stringify(r)?rows.delete(r.id):fail(stale);
            }
            for(const p of snapshot.photos){
              const q=files.get(p.path);
              q.onsuccess=()=>q.result?.size===p.file.size&&q.result.type===p.file.type?files.delete(p.path):fail(stale);
            }
          }else{
            if(a.result||b.result)return fail('This workspace already contains clients or projects. Nothing was replaced.');
            for(const r of snapshot.rows)rows.add(r);
            for(const p of snapshot.photos)files.add(p.file,p.path);
          }
        };
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(error||tx.error||Error('Could not restore local records.'));
      });
    }
    await write(false);
    return ()=>write(true);
  }
  async function reorderPipeline(ids){
    if(mode==='cloud'){await request('/rest/v1/rpc/ops_reorder_pipeline',{method:'POST',body:JSON.stringify({ordered_ids:ids})});await changed();return;}
    if(mode!=='demo')throw new Error('Open a workspace first.');
    await local(store=>{const r=store.getAll();r.onsuccess=()=>{const rows=r.result.filter(x=>x._table==='pipeline_entries'&&x.status!=='complete');if(JSON.stringify(rows.map(x=>x.id).sort())!==JSON.stringify([...ids].sort())){store.transaction.abort();return;}ids.forEach((id,i)=>store.put({...rows.find(x=>x.id===id),position:i+1}));};});await changed();
  }
  function canTrashPhoto(photo){
    if(!photo)return false;
    if(mode==='demo')return true;
    const user=session?.user?.id;
    return mode==='cloud'&&!!user&&(photo.project_id?
      data.projects.some(p=>p.id===photo.project_id&&p.owner_id===user):photo.uploaded_by===user);
  }
  async function setPhotoTrash(ids,trashed){
    const rows=new Map(data.photos.map(p=>[p.id,p]));
    if(!ids.length||new Set(ids).size!==ids.length||typeof trashed!=='boolean')throw Error('Choose distinct photos.');
    if(!ids.every(key=>canTrashPhoto(rows.get(key))))throw Error('Only the project owner can manage these photos.');
    if(mode==='demo')return organizePhotos(ids,{deleted_at:trashed?new Date().toISOString():null});
    await request('/rest/v1/rpc/ops_set_photo_trash',{method:'POST',body:JSON.stringify({photo_ids:ids.map(id),trashed})});
    await changed();
  }
  // Local photo organization is one transaction; no remote schema or storage changes.
  async function organizePhotos(ids,patch){
    if(mode!=='demo')throw new Error('Gallery organization and Trash are available in the local demo only for now.');
    if(!ids.length||new Set(ids).size!==ids.length)throw new Error('Choose distinct photos.');
    const allowed=['name','caption','room','stage','gallery','albums','deleted_at'];
    await local(store=>{const r=store.getAll();r.onsuccess=()=>{const byId=new Map(r.result.filter(p=>p._table==='photos').map(p=>[p.id,p]));const rows=ids.map(id=>byId.get(id));if(rows.some(p=>!p)){store.transaction.abort();return;}rows.forEach((p,i)=>{const changes=typeof patch==='function'?patch(p,i):patch;if(Object.keys(changes).some(k=>!allowed.includes(k))){store.transaction.abort();return;}store.put({...p,...changes});});};});
    await changed();
  }
  async function ledgerTransaction(fn){if(mode!=='demo')throw new Error('Project ledger changes are local-only for now.');let failure;await local(store=>{const r=store.getAll();r.onsuccess=()=>{try{fn(store,r.result);}catch(e){failure=e;store.transaction.abort();}};}).catch(e=>{throw failure||e;});await changed();}
  function cents(n,signed=false){if(!Number.isSafeInteger(n)||Math.abs(n)>999999999999||(!signed&&n<0))throw new Error('Enter a valid amount.');return n;}
  function ledgerDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw new Error('Enter a valid date.');}
  // Older demo payments live in the operations ledger, separate from receipts.
  // Keep the original row and a correction history. General ledger writes remain blocked.
  async function correctProjectPayment(original,{date,amount_cents,kind,reference}){
    ledgerDate(date);cents(amount_cents);
    const now=new Date(),today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    if(date>today||!amount_cents||!['deposit','payment','final'].includes(kind))
      throw Error('Check the payment date, type and amount.');
    reference=OpsDomain.required(reference,'Reference');
    await ledgerTransaction((store,all)=>{
      const saved=all.find(r=>r._table==='payments'&&r.id===original.id);
      if(mode!=='demo'||!saved||!all.some(p=>p._table==='projects'&&p.id===saved.project_id)||
          ['project_id','created_at','revision','date','amount_cents','kind','reference'].some(k=>saved[k]!==original[k]))
        throw Error('The payment changed. Reopen Payments.');
      const remaining=window.OpsWidgets?.projectTotals(saved.project_id).remaining;
      if(amount_cents>saved.amount_cents&&remaining!=null&&amount_cents-saved.amount_cents>remaining)
        throw Error('This would exceed the project total.');
      const before={date:saved.date,amount_cents:saved.amount_cents,kind:saved.kind,reference:saved.reference};
      const updated=now.toISOString();
      store.put({...saved,date,amount_cents,kind,reference,updated,revision:(saved.revision||0)+1,
        corrections:[...(saved.corrections||[]),{at:updated,by:'demo',before}]});
    });
  }
  async function appendProjectRecord(kind,record){
    const r={...record,id:crypto.randomUUID(),created_at:new Date().toISOString(),owner_id:'demo-owner'};
    const append=(store,all)=>{
      if(kind==='decision'){
        const change=all.find(c=>c._table==='change_orders'&&c.id===r.change_id);if(!change)throw new Error('Change order not found.');
        if(all.some(e=>e._table==='change_events'&&e.change_id===r.change_id))throw new Error('This change order already has a decision. Add a new change order for further changes.');
        if(!['approved','closed'].includes(r.decision))throw new Error('Invalid decision.');
        r.by=OpsDomain.required(r.by,'Approver');ledgerDate(r.date);r._table='change_events';
      }else{
        if(!all.some(p=>p._table==='projects'&&p.id===r.project_id))throw new Error('Project not found.');
        if(kind==='payment'){cents(r.amount_cents);if(!r.amount_cents)throw new Error('Payment must be greater than zero.');if(!['deposit','payment','final'].includes(r.kind))throw new Error('Choose a payment type.');ledgerDate(r.date);r.reference=OpsDomain.required(r.reference,'Reference');r._table='payments';}
        else if(kind==='change'){cents(r.amount_cents,true);if(!Number.isInteger(r.days_delta)||Math.abs(r.days_delta)>3650)throw new Error('Use whole workdays from -3650 to 3650.');r.title=OpsDomain.required(r.title,'Title');r.scope=OpsDomain.required(r.scope,'Scope');if(r.estimate_id&&!all.some(e=>e._table==='estimates'&&e.id===r.estimate_id&&e.project_id===r.project_id))throw new Error('Choose an estimate belonging to this project.');r._table='change_orders';}
        else throw new Error('Unknown ledger action.');
      }
      store.add(r);
    };
    if(mode==='cloud'&&['change','decision'].includes(kind)){
      // Use the account's local document ledger and the existing decision rules.
      const owner=session?.user?.id;
      if(!owner||!window.HubDocuments)throw Error('Reopen this workspace to access billing.');
      await HubDocuments.mutate('account:'+owner,(rows,put)=>{
        const changes=rows.filter(x=>x.type==='projectChange'&&!x.deleted);
        const projectId=kind==='change'?r.project_id:changes.find(c=>c.id===r.change_id)?.project_id;
        const project=data.projects.find(p=>p.id===projectId);
        if(!project||project.owner_id!==owner)throw Error('Only the project owner can record a change.');
        const records=[{...project,_table:'projects'},...data.estimates.filter(e=>e.project_id===projectId).map(e=>({...e,_table:'estimates'})),...changes];
        r.owner_id=owner;
        append({add:item=>put({...item,type:'projectChange',projectId})},records);
      });
    }else await ledgerTransaction(append);
    return r;
  }
  async function projectBudget(projectId,fields){
    if(fields.project_total!==null)OpsDomain.money(fields.project_total);cents(fields.deposit_cents);
    if(fields.remaining_workdays!==null&&(!Number.isInteger(fields.remaining_workdays)||fields.remaining_workdays<0||fields.remaining_workdays>3650))throw new Error('Use whole workdays from 0 to 3650.');
    await ledgerTransaction((store,all)=>{const p=all.find(x=>x._table==='projects'&&x.id===projectId);if(!p)throw new Error('Project not found.');const old=all.find(x=>x._table==='pipeline_entries'&&x.project_id===projectId);store.put({...old,id:old?.id||crypto.randomUUID(),_table:'pipeline_entries',owner_id:'demo-owner',created_at:old?.created_at||new Date().toISOString(),project_id:projectId,position:old?.position??all.filter(x=>x._table==='pipeline_entries').length+1,status:old?.status||'queued',payments_received:old?.payments_received||0,next_action:old?.next_action||p.next_action||'Schedule project',not_before:old?.not_before||null,...fields});});
  }
  async function reorderProjects(ids){await ledgerTransaction((store,all)=>{const projects=all.filter(x=>x._table==='projects'&&!['complete','completed','archived'].includes(x.status));if(ids.length!==new Set(ids).size||JSON.stringify(projects.map(p=>p.id).sort())!==JSON.stringify([...ids].sort()))throw new Error('Project list changed. Refresh and retry.');ids.forEach((id,i)=>{store.put({...projects.find(p=>p.id===id),queue_position:i+1});const e=all.find(x=>x._table==='pipeline_entries'&&x.project_id===id);if(e)store.put({...e,position:i+1});});});}
  // Bounded decode queue plus persisted thumbnail derivatives. Originals stay untouched.
  const thumbJobs=new Map(),thumbQueue=[];let thumbRunning=0;
  function pumpThumbs(){while(thumbRunning<3&&thumbQueue.length){thumbRunning++;const job=thumbQueue.shift();job().finally(()=>{thumbRunning--;pumpThumbs();});}}
  async function thumbnail(photo){
    if(mode!=='demo')return image(photo);
    const key=photo.storage_path+'/thumb-480-v1';
    if(!thumbJobs.has(key)){const task=new Promise((resolve,reject)=>{thumbQueue.push(async()=>{try{let blob=await local(s=>s.get(key),'files');if(!blob){const original=await local(s=>s.get(photo.storage_path),'files');if(!original)throw new Error('Original image is missing.');const bitmap=await createImageBitmap(original);try{const scale=Math.min(1,480/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);blob=await new Promise(r=>canvas.toBlob(r,'image/webp',.75));if(!blob)throw new Error('Could not create thumbnail.');await local(s=>s.put(blob,key),'files');}finally{bitmap.close();}}resolve(blob);}catch(e){reject(e);}});pumpThumbs();});thumbJobs.set(key,task);task.finally(()=>thumbJobs.delete(key)).catch(()=>{});}
    return URL.createObjectURL(await thumbJobs.get(key));
  }
  async function publishDevPhoto(photo,details){
    if(mode!=='cloud')throw new Error('Sign in to your shared photo library before publishing. Local demo photos must be uploaded there first.');
    const source=await image(photo);
    try{
      const img=new Image();img.crossOrigin='anonymous';img.src=source;await img.decode();
      const ratio=Math.min(1,1600/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const jpeg=canvas.toDataURL('image/jpeg',.82).split(',')[1];
      return await request('/functions/v1/pcolahome-dev-gallery',{method:'POST',body:JSON.stringify({target:'pcolahome-development',action:'publish',photoId:photo.id,jpeg,caption:'',alt:details.alt})});
    }finally{if(source.startsWith('blob:'))URL.revokeObjectURL(source);}
  }
  async function readDevGallery(){
    const feed=await request('/functions/v1/pcolahome-dev-gallery',{cache:'no-store',signal:AbortSignal.timeout(15000)},false);
    if(feed.target!=='pcolahome-development'||!Array.isArray(feed.photos))throw new Error('Gallery unavailable.');
    for(const photo of feed.photos){if(typeof photo.id!=='string'||typeof photo.url!=='string'||new URL(photo.url).origin!==new URL(OpsConfig.url).origin)throw new Error('Invalid gallery photo.');}
    return feed.photos;
  }
  async function removeDevPhoto(photo){
    if(mode!=='cloud')throw new Error('Sign in to your shared photo library first.');
    return request('/functions/v1/pcolahome-dev-gallery',{method:'POST',body:JSON.stringify({target:'pcolahome-development',action:'remove',photoId:photo.id})});
  }
  window.OpsStore={get businessFirstName(){return firstName();},get mode(){return mode;},get user(){return session?.user;},get data(){return data;},on(fn){listeners.add(fn);return()=>listeners.delete(fn);},reload,save,deleteClient,upload,portalRequest:body=>request('/functions/v1/pcolahome-dev-portal',{method:'POST',body:JSON.stringify(body)}),publishDevPhoto,readDevGallery,removeDevPhoto,assignPhoto,image,thumbnail,review,publication,exportBackup,backupWorkspace,checkWorkspace,restoreWorkspace,refreshWorkspace:changed,reorderPipeline,organizePhotos,canTrashPhoto,setPhotoTrash,appendProjectRecord,correctProjectPayment,projectBudget,reorderProjects,
    async dotAccount(p){
      const owner=session?.user?.id,epoch=authEpoch;
      if(crewPortal||mode!=='cloud'||!owner||session.user.is_anonymous)throw Error('Sign in to manage DOT.');
      const result=await request('/rest/v1/rpc/hub_dot_account',{method:'POST',body:JSON.stringify({p})});
      if(epoch!==authEpoch||session?.user?.id!==owner)throw Error('Workspace changed.');
      return result;
    },
    async timeRequest(p){
      const actor=session?.user?.id,epoch=authEpoch;
      if(mode!=='cloud'||!actor||session.user.is_anonymous)throw Error('Sign in to track time.');
      const result=await request('/rest/v1/rpc/ops_crew_time',{method:'POST',body:JSON.stringify({p})});
      if(session?.user?.id!==actor||epoch!==authEpoch)throw Error('Workspace changed.');
      return result;
    },
    async syncBusiness(account,operation,payload){
      const epoch=authEpoch;
      function check(){
        if(crewPortal||mode!=='cloud'||!account||session?.user?.id!==account||session.user.is_anonymous||authEpoch!==epoch)
          throw Error('Sign in to this workspace first.');
      }
      check();
      if(!['read','save'].includes(operation))throw Error('Unknown sync request.');
      const args=operation==='read'?{account_id:id(account),known:payload}:{account_id:id(account),changes:payload};
      const result=await request('/rest/v1/rpc/ops_sync_'+operation,{method:'POST',body:JSON.stringify(args)});
      check();
      return result;
    },
    async loadLayouts(){
      const owner=session?.user?.id,epoch=authEpoch;
      if(mode!=='cloud'||!owner||session.user.is_anonymous)throw new Error('Sign in to save layouts.');
      const rows=await request('/rest/v1/ops_hub_layouts?user_id=eq.'+id(owner)+'&select=bundle,revision');
      if(authEpoch!==epoch||session?.user?.id!==owner)throw new Error('Workspace changed.');
      return rows?.[0]||null;
    },
    async saveLayouts(bundle,revision){
      const owner=session?.user?.id,epoch=authEpoch;
      if(mode!=='cloud'||!owner||session.user.is_anonymous)throw new Error('Sign in to save layouts.');
      const rows=await request('/rest/v1/ops_hub_layouts'+(revision===null?'':'?user_id=eq.'+id(owner)+'&revision=eq.'+Number(revision)),{method:revision===null?'POST':'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({user_id:owner,bundle,revision:revision===null?1:Number(revision)+1,updated_at:new Date().toISOString()})});
      if(authEpoch!==epoch||session?.user?.id!==owner)throw new Error('Workspace changed.');
      if(!rows?.length)throw new Error('Newer layouts exist on another device. Load the account copy before syncing.');
      return rows[0];
    },
    async approvalRequest(body){const owner=session?.user?.id,epoch=authEpoch;if(mode!=='cloud'||!owner||session.user.is_anonymous)throw new Error('Sign in to share estimates.');const result=await request('/functions/v1/estimate-approval',{method:'POST',body:JSON.stringify(body)});if(authEpoch!==epoch||session?.user?.id!==owner)throw new Error('Workspace changed.');return result;},
    async register(email,password){
      const result=await request('/auth/v1/signup',{method:'POST',body:JSON.stringify({email,password})},false);
      // Account creation uses the same provider; sign-in remains explicit.
      return result;
    },
    async loadFinancials(){const owner=session?.user?.id;if(mode!=='cloud'||!owner)throw new Error('Sign in to sync finances.');const rows=await request('/rest/v1/ops_financial_dashboards?user_id=eq.'+id(owner)+'&select=worksheet,revision');if(session?.user?.id!==owner)throw new Error('Workspace changed.');return rows?.[0]||null;},
    async saveFinancials(worksheet,revision){const owner=session?.user?.id;if(mode!=='cloud'||!owner)throw new Error('Sign in to sync finances.');const rows=await request('/rest/v1/ops_financial_dashboards'+(revision===null?'':'?user_id=eq.'+id(owner)+'&revision=eq.'+Number(revision)),{method:revision===null?'POST':'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({user_id:owner,worksheet,revision:revision===null?1:Number(revision)+1,updated_at:new Date().toISOString()})});if(session?.user?.id!==owner)throw new Error('Workspace changed.');if(!rows?.length)throw new Error('Newer edits exist on another device. Load saved finances before continuing.');return rows[0];},
    async loadAppearance(){const owner=session?.user?.id;if(mode!=='cloud'||!owner)throw new Error('Sign in to sync appearance.');const rows=await request('/rest/v1/ops_user_preferences?user_id=eq.'+id(owner)+'&select=appearance');if(session?.user?.id!==owner)throw new Error('Workspace changed.');return rows?.[0]?.appearance||null;},
    async saveAppearance(appearance){const owner=session?.user?.id;if(mode!=='cloud'||!owner)throw new Error('Sign in to sync appearance.');await request('/rest/v1/ops_user_preferences?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify({user_id:owner,appearance,updated_at:new Date().toISOString()})});if(session?.user?.id!==owner)throw new Error('Workspace changed.');},
    async signIn(email,password,stayLoggedIn=true){const epoch=++authEpoch;const next=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})},false);if(epoch!==authEpoch)throw new Error('Workspace changed.');setSession(next,stayLoggedIn);localStorage.setItem(namespace+'-workspace','cloud');await reload();},
    async signOut(){const old=session;clearSession();mode='signed-out';localStorage.removeItem(namespace+'-workspace');sessionStorage.removeItem(namespace+'-demo');await reload();if(old)await request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+old.access_token}},false);},
    async demo(){clearSession();localStorage.setItem(namespace+'-workspace','demo');sessionStorage.setItem(namespace+'-demo','true');mode='demo';await reload();},
    async restore(){const s=savedSession();if(localStorage.getItem(namespace+'-workspace')==='demo')mode='demo';else if(s)setSession(s);else if(sessionStorage.getItem(namespace+'-demo')==='true')mode='demo';await reload();},
    async contact(project){if(mode!=='cloud')return data.clients.find(c=>c.id===project.client_id);return (await request('/rest/v1/rpc/ops_project_contact',{method:'POST',body:JSON.stringify({project:project.id})}))?.[0];},
    async members(project,email,role){if(mode!=='cloud')throw new Error('Team access requires sign-in.');await request('/rest/v1/rpc/ops_assign_member',{method:'POST',body:JSON.stringify({project,email,member_role:role})});await changed();}
  };
  channel && (channel.onmessage=()=>{if(mode!=='signed-out')reload().catch(()=>{});});
  // Other tabs adopt renewed tokens or sign-out without reopening credentials.
  window.addEventListener('storage',e=>{if(e.key!==sessionKey||sessionStorage.getItem(temporaryKey)==='true')return;rememberDevice=true;authEpoch++;let s;try{s=JSON.parse(e.newValue);}catch{}if(s?.refresh_token&&s?.user?.id&&localStorage.getItem(namespace+'-workspace')!=='demo'){const changed=session?.user?.id!==s.user.id;session=s;mode='cloud';if(changed){clearPhotoCache();generation++;data=Object.fromEntries(tables.map(t=>[t,[]]));emit();}reload().catch(()=>{});}else if(mode==='cloud'){clearPhotoCache();session=null;mode='signed-out';reload().catch(()=>{});}});
})();
