/* Private account worksheet sync. Local pending copies survive failed saves. */
(() => {
  if(window.OpsStore?.isEnVitro)return;
  const host=document.createElement('details');host.className='style-subsection-accordion';
  host.innerHTML='<summary>Financial sync</summary><div class="appearance-actions"><button type="button" data-finance-connect>Save finances to my login</button><button type="button" data-finance-load>Load saved finances</button></div><p role="status" data-finance-status></p>';
  document.querySelector('.layout-section>.accordion-content').append(host);
  const say=s=>host.querySelector('[data-finance-status]').textContent=s;
  const maintainControls=new MutationObserver(()=>{if(!host.isConnected)document.querySelector('.layout-section>.accordion-content')?.append(host);});
  maintainControls.observe(document.body,{childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',()=>{
    if(!host.isConnected)document.querySelector('.layout-section>.accordion-content')?.append(host);
  });
  const review=document.createElement('button');review.type='button';review.textContent='Review financial sync';
  host.querySelector('.appearance-actions').append(review);
  host.append(document.createElement('hub-business-sync'));
  const billing=document.createElement('button');billing.type='button';billing.textContent='Verify cloud expenses';
  host.querySelector('.appearance-actions').append(billing);
  billing.onclick=async()=>{
    billing.disabled=true;
    try{
      const uid=OpsStore.user?.id,remote=await OpsStore.syncBusiness(uid,'read',{}),local=await HubSyncRecords.read(uid);
      const costs=records=>Object.entries(records).flatMap(([key,value])=>{
        const row=typeof value==='string'?JSON.parse(value):typeof value.content==='string'?JSON.parse(value.content):value;
        return row?.type==='jobCost'?[{key,revision:value.rev,...row}]:[];
      });
      const report={local:costs(local),cloud:costs(Object.fromEntries(Object.entries(remote).filter(([key])=>key.startsWith('doc:'))))};
      const dialog=document.createElement('dialog');dialog.setAttribute('aria-label','Cloud expense verification');
      const out=document.createElement('textarea');out.readOnly=true;out.setAttribute('aria-label','Local and cloud expense records');out.value=JSON.stringify(report);out.style.cssText='width:70vw;height:65vh';
      const close=document.createElement('button');close.textContent='Close verification';close.onclick=()=>dialog.close();
      dialog.append(out,close);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
    }catch(error){say('Expense verification stopped: '+error.message);}finally{billing.disabled=false;}
  };
  review.onclick=async()=>{
    review.disabled=true;
    try{
      const local=copy(),cached=guard?.raw,cloud=await OpsStore.loadFinancials();
      if(!guard||guard.raw!==cached||!safe.same(local,FD.data))throw Error('Records changed. Review again.');
      const archive={at:new Date().toISOString(),owner,local,cached:cached?JSON.parse(cached):null,cloud};
      safe.put('hub-financial-review:'+owner+':'+Date.now(),archive);
      const dialog=document.createElement('dialog');dialog.setAttribute('aria-label','Financial sync review');
      const output=document.createElement('textarea');output.setAttribute('aria-label','Protected financial copies');output.readOnly=true;
      output.value=JSON.stringify(archive,null,2);output.style.cssText='width:70vw;height:65vh';
      const close=document.createElement('button');close.textContent='Close review';close.onclick=()=>dialog.close();
      dialog.append(output,close);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
    }catch(error){say('Review stopped: '+error.message);}finally{review.disabled=false;}
  };
  let owner=null,revision=null,enabled=false,loading=false,busy=false,dirty=false,timer,epoch=0;
  const copy=()=>JSON.parse(JSON.stringify(FD.data));
  const cacheKey=id=>'hub-financial-account:'+id;
  const safe=HubSyncSafety,activeKey='hub152:hub-financial-dashboard-v1',boundKey='hub-financial-bound-owner';
  let guard=null,paused=false,disk=null,hasLocal=false,installing=false;
  function pause(message){
    enabled=false;clearTimeout(timer);guard?.pause(message);say(message);
  }
  function snapshot(){return {worksheet:copy(),revision,pending:dirty,paused};}
  function journal(){
    if(!guard)return;
    guard.cache(snapshot());
  }
  function freeze(value){document.querySelectorAll('.fd-root').forEach(e=>e.inert=value);}
  function check(){
    guard.check();
    if(safe.read(boundKey)!==owner||safe.read(activeKey)!==disk)throw Error('The worksheet changed in another tab.');
  }
  fdStorage.beforeWrite=()=>{
    if(installing)return;
    if(!owner){
      if(safe.read(boundKey))throw Error('Sign in before saving this worksheet.');
      return;
    }
    try{check();}
    catch(e){pause('Another tab changed this worksheet. Save stopped.');throw e;}
  };
  async function save(){
    if(!enabled||paused||!owner||loading||busy||!dirty)return;
    const account=owner,run=epoch,payload=copy(),g=guard;busy=true;say('Saving finances.');
    try{
      check();
      await g.protect(()=>OpsStore.loadFinancials(),revision,'worksheet');
      if(run!==epoch||owner!==account)return;
      check();if(!safe.same(FD.data,payload))return;
      const row=await OpsStore.saveFinancials(payload,revision);
      if(run!==epoch||account!==owner)return;
      check();g.verify(row);g.remote=payload;revision=row.revision;dirty=!safe.same(FD.data,payload);
      journal();say(dirty?'Saving newer edits.':'Finances saved to your login.');
    }catch(e){if(run===epoch){
      if(e.conflict){paused=true;try{journal();}catch{}}
      pause('Financial sync paused. Check versions and browser storage.');
    }}
    finally{if(run===epoch){busy=false;if(enabled&&dirty)timer=setTimeout(save,400);}}
  }
  function install(worksheet,nextRevision,recovery=false,pending=recovery){
    check();
    const next=FD.prepare(worksheet),old=guard.raw;
    const cached=JSON.parse(old);
    if(hasLocal&&cached&&!safe.same(cached.worksheet,JSON.parse(disk)))guard.backup('before-switch',cached);
    if(hasLocal)guard.backup(recovery?'undo':'before-load',{...snapshot(),worksheet:JSON.parse(disk)});
    guard.cache({worksheet:next,revision:nextRevision,paused:recovery,pending});
    installing=true;
    try{
      safe.put(activeKey,next);
      FD.replace(next,false);
      document.dispatchEvent(new CustomEvent('hub-financial-saved'));
    }catch(e){
      guard.check();
      if(old===null)localStorage.removeItem(guard.key);else localStorage.setItem(guard.key,old);
      guard.raw=old;
      if(disk===null)localStorage.removeItem(activeKey);else localStorage.setItem(activeKey,disk);
      throw e;
    }finally{installing=false;}
    disk=safe.read(activeKey);hasLocal=true;revision=nextRevision;dirty=pending;paused=recovery;enabled=false;
  }
  function recoverFinance(v){
    if(busy||loading)throw Error('Busy');
    install(v.worksheet,revision,true);
    pause('Restored on this browser. Financial sync paused.');
  }
  async function load(force=false){
    if(!owner||!guard||loading||busy)return;
    const run=epoch,g=guard,start=copy(),raw=g.raw;loading=true;freeze(true);say('Checking saved finances.');
    try{
      check();
      const cached=raw===null?null:JSON.parse(raw),local=hasLocal?JSON.parse(disk):null;
      if(raw!==null&&(!cached||cached.owner&&cached.owner!==owner||cached.revision!=null&&(!Number.isSafeInteger(cached.revision)||cached.revision<1)))throw Error();
      if(cached)FD.prepare(cached.worksheet);
      if(hasLocal)FD.prepare(local);
      const row=await OpsStore.loadFinancials();if(run!==epoch)return;
      check();g.verify(row);
      if(!safe.same(start,FD.data)||g.raw!==raw)throw Error('Local edit during download.');
      if(row)FD.prepare(row.worksheet);
      const prior=cached?.revision??null;
      revision=prior;paused=!!cached?.paused;
      if(!force&&(paused||cached&&hasLocal&&local&&!safe.same(local,cached.worksheet))){
        pause('Browser copies differ. Financial sync paused.');return;
      }
      if(prior!==null&&(!row||row.revision<prior))throw Error('Older cloud revision.');
      g.remote=row?JSON.parse(JSON.stringify(row.worksheet)):null;
      if(cached?.pending&&!force&&(row||prior!==null)){
        dirty=true;
        if(!row||row.revision!==prior)throw Error('Versions differ.');
        enabled=true;say('Resuming unsaved edits.');
      }else if(row){
        const same=hasLocal&&safe.same(JSON.parse(disk),row.worksheet);
        if(!force&&!same&&hasLocal&&(prior===null||row.revision===prior))throw Error('Unconfirmed cloud version.');
        if(!same){install(row.worksheet,row.revision);enabled=true;}
        else{revision=row.revision;enabled=true;dirty=paused=false;g.cache({worksheet:JSON.parse(disk),revision,pending:false});}
        say('Finances synced to your login.');
      }else{enabled=false;say('No finances saved to this login yet. Use Save finances to my login on your original device.');}
      g.pause('');
    }catch(e){if(run===epoch)pause('Financial sync paused. Check versions and browser storage.');}
    finally{if(run===epoch){loading=false;freeze(false);if(enabled&&dirty)timer=setTimeout(save,100);}}
  }
  function accountChanged(){
    const next=OpsStore.mode==='cloud'?OpsStore.user?.id:null;if(next===owner)return;
    clearTimeout(timer);const previous=owner;owner=next;epoch++;enabled=dirty=paused=busy=loading=false;revision=null;
    guard=null;
    try{
      const bound=safe.read(boundKey);
      disk=safe.read(activeKey);hasLocal=disk!==null&&(!bound||bound===next);
      guard=safe.watch('F',next,cacheKey(next),recoverFinance);
      if(previous||(bound&&bound!==next)){
        // Do not expose or clear the previous account's browser record.
        if(bound&&disk!==null){
          const cached=JSON.parse(safe.read(cacheKey(bound)));
          if(!cached)safe.put(cacheKey(bound),{owner:bound,worksheet:JSON.parse(disk),pending:true,paused:true,revision:null});
          else if(!safe.same(cached.worksheet,JSON.parse(disk))){
            const k=cacheKey(bound)+':before-switch';
            if(safe.read(k)&&!safe.same(JSON.parse(safe.read(k)).worksheet,JSON.parse(disk)))throw Error();
            safe.put(k,{owner:bound,at:Date.now(),worksheet:JSON.parse(disk)});
          }
          if(safe.read(activeKey)!==disk)throw Error();
          // The verified, user-scoped copy above survives sign-out. Never leave it in the guest slot.
          localStorage.removeItem(activeKey);disk=null;hasLocal=false;
        }
        FD.replace(FD.fresh(),false);
        localStorage.removeItem(boundKey);
      }
      if(next){
        localStorage.setItem(boundKey,next);
        if(!hasLocal&&guard.raw!==null){
          const cached=JSON.parse(guard.raw);
          if(cached.owner&&cached.owner!==next)throw Error();
          install(cached.worksheet,cached.revision??null,!!cached.paused,!!cached.pending);
        }
        load();
      }else{freeze(false);say('Sign in to sync finances between devices.');}
    }catch{guard=null;FD.replace(FD.fresh(),false);freeze(true);say('Could not open this account. Check browser storage.');}
  }
  document.addEventListener('hub-financial-saved',()=>{
    if(installing||!owner||!guard)return;
    try{
      const current=safe.read(activeKey);
      if(!safe.same(JSON.parse(current),FD.data))throw Error();
      if(!enabled&&guard.raw){
        const cached=JSON.parse(guard.raw);
        if(!safe.same(cached.worksheet,JSON.parse(disk)))guard.backup('before-load',cached);
      }
      disk=current;
      hasLocal=true;dirty=true;
      if(loading||guard.notice)paused=true;
      journal();
      if(enabled&&!paused){say('Finances waiting to sync.');clearTimeout(timer);timer=setTimeout(save,700);}
    }catch{pause('Financial sync paused. Check browser storage.');}
  });
  host.querySelector('[data-finance-connect]').addEventListener('click',async()=>{
    if(!owner){say('Sign in first.');return;}if(loading||busy||paused||!guard||guard.notice)return;
    // Insert-only initial upload: a second device cannot overwrite an existing row.
    if(revision===null){enabled=true;dirty=true;journal();await save();}else if(enabled){dirty=true;journal();await save();}else say('Use Load saved finances to resolve the newer saved version first.');
  });
  host.querySelector('[data-finance-load]').addEventListener('click',()=>{if(!owner)say('Sign in first.');else if(!loading&&!busy)return load(true);});
  window.addEventListener('online',()=>{if(owner&&!loading&&!busy)load();});
  window.addEventListener('focus',()=>{if(owner&&enabled&&!dirty&&!loading&&!busy)load();});
  OpsStore.on(accountChanged);accountChanged();if(!owner)say('Sign in to sync finances between devices.');
})();
