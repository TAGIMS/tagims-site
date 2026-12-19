(() => {
  const S=window.OpsStore,D=window.OpsDomain;
  const labels={opsApps:'Apps Launcher',opsProjects:'Choose project',opsContact:'Contact & team',opsNotes:'Walkthrough',opsField:'Field plan',opsUpload:'Add photos',opsPhotos:'Photos',opsGallery:'Gallery',opsPublish:'Publish',opsEstimate:'Draft estimate',opsReview:'Review'};
  const roots=new Set();let selected=localStorage.getItem('tagims-ops-project'),busy=false;
  Object.assign(labels,{opsCRM:'Business Center',opsPhotoCenter:'Photo Center',opsEstimates:'Estimates',opsPipeline:'Pipeline',opsClients:'Active Clients',opsLeads:'Leads',opsAllClients:'All Clients',opsInvoices:'Invoices',opsCrew:'Crew',opsTimesheet:'Timesheet',opsFinancials:'Financials',opsProjectWorkspace:'Projects'});
  const flows={opsCRM:['opsClients','opsAllClients','opsNotes','opsEstimates','opsPipeline','opsPhotoCenter','opsProjectWorkspace','opsInvoices','opsTimesheet','opsCrew','opsFinancials'],opsProjectWorkspace:['opsProjects','opsContact','opsNotes','opsField'],opsPhotoCenter:['opsUpload','opsPhotos','opsGallery','opsPublish'],opsEstimates:['opsProjects','opsNotes','opsUpload','opsEstimate','opsReview']};
  let uploadDestination='',galleryView='inbox';
  labels.opsProcessing='Clients';labels.opsTimesheet='Timesheet';
  labels.opsCalendar='Projects';labels.opsChangeOrders='Change Orders';labels.opsGallery='Photos';
  labels.opsToday='Operations';flows.opsCRM=['opsToday','opsProcessing','opsProjectWorkspace','opsEstimateImport','opsInvoices',
    'opsChangeOrders','opsReports','opsPhotoCenter','opsSiteAccess','opsTimesheet'];
  labels.opsReports='Reports';
  labels.opsEstimateImport='Billing';
  labels.opsPayments='Payments';labels.opsReceipts='Receipts';
  labels.opsArchivedClients='Archived clients';
  flows.opsProcessing=['opsClients','opsLeads','opsAllClients','opsArchivedClients'];
  labels.opsSiteAccess='Portals';labels.opsAlbums='Albums';labels.opsTrash='Trash';labels.opsLiveGallery='Live Gallery';
  flows.opsPhotoCenter=['opsPhotos','opsAlbums','opsLiveGallery','opsTrash'];
  delete flows.opsProjectWorkspace;
  let loadingRecords=false,loadFailed=false;
  let expandedProject=null,expandedClient=null,portalFocus='overview',showArchivedProjects=false;
  const clientOrderKey=()=>`tagims:client-order:v1:${S.mode}:${S.user?.id||'demo'}`;
  function orderedClients(){
    const rank=new Map();
    try{
      const ids=JSON.parse(localStorage.getItem(clientOrderKey())||'[]');
      if(Array.isArray(ids))ids.forEach((id,i)=>{if(!rank.has(id))rank.set(id,i);});
    }catch{}
    return [...S.data.clients].sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity)||a.name.localeCompare(b.name));
  }
  const isClientView=type=>flows.opsProcessing.includes(type);
  const clientActivityKey=()=>`tagims:client-activity:v1:${S.mode}:${S.user?.id||'demo'}`;
  function clientActivity(){try{const value=JSON.parse(localStorage.getItem(clientActivityKey())||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}}
  const clientLeadKey=()=>`tagims:client-leads:v1:${S.mode}:${S.user?.id||'demo'}`;
  function clientLeads(){try{const value=JSON.parse(localStorage.getItem(clientLeadKey())||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}}
  const clientIsActive=c=>clientActivity()[c.id]===true;
  const clientIsLead=c=>clientLeads()[c.id]===true;
  function visibleClients(type,active=clientActivity(),leads=clientLeads()){
    return orderedClients().filter(c=>type==='opsAllClients'||(type==='opsArchivedClients'?!active[c.id]&&!leads[c.id]:type==='opsClients'?active[c.id]:leads[c.id]));
  }
  const selectedPhotos=new Set();
  const widgetGroups=[['Launcher',['opsApps','opsCRM']],['Clients',['opsProcessing','opsClients','opsLeads','opsAllClients','opsNotes','opsEstimates','opsInvoices','opsChangeOrders','opsPayments','opsReceipts','opsEstimate','opsReview']],['Projects',['opsContact','opsField','opsCrew','opsSiteAccess']],['Photo Center',['opsPhotoCenter','opsPhotos','opsAlbums','opsLiveGallery','opsTrash','opsUpload','opsPublish']],['Financials',['opsFinancials']]];
  labels.opsProjects='Projects';
  let thumbnailSize=160;
  try{const saved=Number(localStorage.getItem('tagims-ops-thumbnail-size'));if(Number.isFinite(saved)&&saved>=80&&saved<=320)thumbnailSize=saved;}catch{}
  document.documentElement.style.setProperty('--ops-thumbnail-size',`${thumbnailSize}px`);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const project=()=>S.data.projects.find(p=>p.id===selected);
  const rows=t=>S.data[t].filter(r=>r.project_id===selected&&(t!=='photos'||!r.deleted_at));
  const estimate=()=>rows('estimates').sort((a,b)=>b.version-a.version)[0];
  const button=(label,action,id='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
  const clientDigits=value=>String(value??'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
  function matchesClient(c,term){
    if(!term||[c.name,c.address,c.phone,c.email].join(' ').toLowerCase().includes(term))return true;
    const digits=/^[\d()+\s.-]+$/.test(term)&&clientDigits(term);
    return !!digits&&clientDigits(c.phone).includes(digits);
  }
  const clientText=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
  function contactConflict(next,old,rows){
    const name=clientText(next.name),phone=clientDigits(next.phone),email=clientText(next.email);
    const checkPhone=phone.length===10&&phone!==clientDigits(old?.phone);
    const checkEmail=email&&email!==clientText(old?.email);
    const checkName=name&&name!==clientText(old?.name);
    if(!checkPhone&&!checkEmail&&!checkName)return;
    let best;
    for(const row of rows){
      if(row.id===old?.id)continue;
      const sameName=name===clientText(row.name);
      const byPhone=checkPhone&&phone===clientDigits(row.phone);
      const byEmail=checkEmail&&email===clientText(row.email);
      const byName=checkName&&sameName&&(!(phone&&row.phone||email&&row.email)||
        (next.address&&clientText(next.address)===clientText(row.address)));
      if(!byPhone&&!byEmail&&!byName)continue;
      const score=(byPhone?4:0)+(byEmail?4:0)+(sameName?1:0);
      if(!best||score>best.score)best={row,score,reason:byPhone?'phone number':byEmail?'email address':'name'};
    }
    return best;
  }
  function checkClient(editor,next,old,useExisting){
    const hit=contactConflict(next,old,S.data.clients);
    if(!hit)return;
    const {row,reason}=hit,owner=HubDocuments.owner();
    const existing=editor.querySelector('[data-client-conflict]');
    if(existing?.dataset.clientConflict===row.id&&existing.querySelector('input').checked)return;
    editor.clearConflict?.();
    const alert=editor.querySelector('[role=alert]'),box=document.createElement('div');
    box.dataset.clientConflict=row.id;
    box.innerHTML='<label class="ops-check"><input type="checkbox">Keep as separate clients</label>';
    const clear=()=>{box.remove();alert.textContent='';editor.removeEventListener('input',reset);delete editor.clearConflict;};
    const reset=e=>{if(!box.contains(e.target))clear();};
    editor.clearConflict=clear;
    editor.addEventListener('input',reset);
    if(useExisting){
      const pick=document.createElement('button');
      pick.type='button';pick.textContent='Use existing client';
      pick.onclick=()=>{
        if(owner!==HubDocuments.owner()||!S.data.clients.some(c=>c.id===row.id)){clear();return;}
        clear();useExisting(row);
      };
      box.prepend(pick);
    }
    alert.after(box);
    box.querySelector('button,input').focus({preventScroll:true});
    requestAnimationFrame(()=>{if(box.isConnected)box.scrollIntoView({block:'center',inline:'nearest'});});
    const list=clientIsLead(row)?'Leads':clientIsActive(row)?'Active clients':'Archive';
    throw Error('Possible duplicate in '+list+'. '+row.name+' has this '+reason+'.');
  }
  function phoneDisplay(value){let digits=String(value??'').replace(/\D/g,'');if(digits.length===11&&digits[0]==='1')digits=digits.slice(1);digits=digits.slice(0,10);if(!digits)return '';if(digits.length<3)return `(${digits}`;if(digits.length===3)return `(${digits})`;if(digits.length<=6)return `(${digits.slice(0,3)}) ${digits.slice(3)}`;return `(${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`;}
  function displayAddress(value){const text=String(value??'').replace(/\r\n?/g,'\n').trim();if(!text||text.includes('\n'))return text;const parts=text.split(/\s*,\s*/).filter(Boolean);if(parts.length<3)return text;const zipOnly=/^\d{5}(?:-\d{4})?$/;const stateOnly=/^(?:[A-Z]{2}|[A-Za-z]{2,})$/;const placeStart=zipOnly.test(parts.at(-1))&&stateOnly.test(parts.at(-2))?parts.length-3:parts.length-2;return `${parts.slice(0,placeStart).join(', ')}\n${parts.slice(placeStart).join(', ')}`;}
  function addressParts(value){const text=String(value??'').replace(/\r\n?/g,'\n').trim();if(!text)return {street:'',city:'',state:'',zip:''};const lines=text.split('\n').map(x=>x.trim()).filter(Boolean);if(lines.length===1){const match=lines[0].match(/^(.*?)\s+([^,]+),\s*([A-Za-z]{2}|[A-Za-z]{4,})\s+(\d{5}(?:-\d{4})?)$/);if(match)return {street:match[1],city:match[2],state:match[3],zip:match[4]};}const street=lines.shift()||'';const locality=lines.join(', ')||'';const match=locality.match(/^(.*?)[,\s]+([A-Za-z]{2}|[A-Za-z]{4,})\s+(\d{5}(?:-\d{4})?)$/);if(match)return {street,city:match[1].replace(/,$/,''),state:match[2],zip:match[3]};const parts=locality.split(/\s*,\s*/).filter(Boolean);if(parts.length>=3)return {street,city:parts[0],state:parts[1],zip:parts.slice(2).join(', ')};return {street,city:locality,state:'',zip:''};}
  const input=(name,label,value='',type='text',required=false)=>`<label>${label}<input name="${name}" type="${type}" value="${esc(name==='phone'?phoneDisplay(value):value)}" ${required?'required':''}></label>`;
  const area=(name,label,value='',rows=4)=>`<label>${label}<textarea name="${name}" rows="${rows}">${esc(value)}</textarea></label>`;
  const options=(values,current)=>values.map(([v,l])=>`<option value="${v}" ${v===current?'selected':''}>${esc(l)}</option>`).join('');
  let statusTimer;
  function status(message,error=false){const el=document.getElementById('ops-status');if(el){clearTimeout(statusTimer);el.textContent=message;el.dataset.error=error;el.hidden=!message;statusTimer=setTimeout(()=>{el.textContent='';el.hidden=true;},error?12000:3500);} }
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
  function dialog(title,fields,submit,label='Save'){
    const el=document.createElement('dialog');el.className='ops-dialog';el.innerHTML=`<form><h2>${esc(title)}</h2>${fields}<p class="ops-form-error" role="alert"></p><footer><button type="button" data-cancel>Cancel</button><button type="submit">${esc(label)}</button></footer></form>`;
    document.body.append(el);el.querySelector('[data-cancel]').onclick=()=>el.close();el.onclose=()=>el.remove();
    el.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=el.querySelector('[type=submit]');b.disabled=true;el.querySelector('[data-cancel]').disabled=true;try{await submit(Object.fromEntries(new FormData(e.target)));el.close();status('Saved. Your workspace is up to date.');refresh();}catch(err){el.querySelector('[role=alert]').textContent=err.message;}finally{b.disabled=false;el.querySelector('[data-cancel]').disabled=false;}};
    el.showModal();return el;
  }
  function account(create=false){if(!create&&S.mode==='cloud'&&S.user){const el=dialog('Signed in',`<p>${esc(S.user.email||'Your account')}</p>${button('Sign out','signout')}`,async()=>{},'Done');el.querySelector('[data-cancel]').hidden=true;return el;}if(create===true)return dialog('Create account',`<p>Create a Hub account. If email confirmation is required, confirm your email and then sign in.</p>${input('email','Email','','email',true)}${input('password','Password','','password',true)}`,async f=>{await S.register(f.email,f.password);setTimeout(()=>{account();const p=document.querySelector('.ops-dialog p');if(p)p.textContent='Account request received. Check your email for confirmation, then sign in.';},0);},'Create account');dialog('Shared workspace',`<p>Sign in to access your projects, saved layouts, and pages.</p>${input('email','Email','','email',true)}${input('password','Password','','password',true)}<label class="ops-stay-signed-in"><input type="checkbox" name="stayLoggedIn" checked> Stay logged in on this device</label>${S.mode==='demo'?button('Import PHR photo backup','importPrototype'):''}${S.mode!=='signed-out'?button('Sign out','signout'):''}`,async f=>{await S.signIn(f.email,f.password,f.stayLoggedIn==='on');status('Signed in. Shared records loaded.');},'Sign in');}
  function choose(id){selected=id;localStorage.setItem('tagims-ops-project',id);refresh();}
  function classify(id,kind){
    const lead=kind==='lead';
    try{
      localStorage.setItem(clientActivityKey(),JSON.stringify({...clientActivity(),[id]:!lead}));
      localStorage.setItem(clientLeadKey(),JSON.stringify({...clientLeads(),[id]:lead}));
      return lead?1:0;
    }catch{
      setTimeout(()=>status('Client saved in All. This browser could not save the list preference.',true),0);
      return 2;
    }
  }
  function revealClient(id,index=2){
    resetClientSections();expandedClient=id;
    const center=[...roots].find(el=>el.isConnected&&el.dataset.opsType==='opsCRM'&&!el.closest('.hub-page[inert]'));
    let target;
    if(center){
      center._step=flows.opsCRM.indexOf('opsProcessing');render(center);
      center._child._step=index;render(center._child);target=center._child._child;
    }else{
      target=[...roots].find(el=>el.isConnected&&isClientView(el.dataset.opsType));
      if(!target)return window.OpsPopOut?.(flows.opsProcessing[index]);
      target.dataset.opsType=flows.opsProcessing[index];
    }
    expandedClient=id;target._query='';render(target);
    requestAnimationFrame(()=>target.querySelector('[data-pick][aria-pressed=true]')?.scrollIntoView({block:'nearest'}));
  }
  function clientForm(existing,initial='active'){
    const c=existing||{},address=addressParts(displayAddress(c.address)),owner=HubDocuments.owner();
    const list=c.id?'':`<label>Save to<select name="classification">${options([['active','Active clients'],['lead','Leads']],initial)}</select></label>`;
    const editor=dialog(c.id?'Edit client':initial==='lead'?'Add lead':'Add client',
      input('name','Client name',c.name,'text',true)+list+
      `<div class="od-pair">${input('phone','Phone',c.phone,'tel')}${input('email','Email',c.email,'email')}</div>`+
      input('street','Street address',address.street)+input('city','City',address.city)+
      `<div class="od-pair">${input('state','State',address.state)}${input('zip','ZIP code',address.zip)}</div>`,
      async f=>{
        if(owner!==HubDocuments.owner())throw Error('Reopen this form in the current account.');
        const {street,city,state,zip,classification,...client}=f;
        const address=[street.trim(),[city.trim(),[state.trim(),zip.trim()].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join('\n');
        const next={...c,...client,address,name:D.required(f.name,'Client name')};
        checkClient(editor,next,c,c.id?null:row=>{
          editor.close();
          revealClient(row.id,clientIsLead(row)?1:clientIsActive(row)?0:2);
        });
        const saved=await S.save('clients',next);
        if(!c.id&&owner===HubDocuments.owner())revealClient(saved.id,classify(saved.id,classification));
      });
    editor.classList.add('bc-client-editor');
  }
  // A nested workspace keeps the exact same module renderers and shared store.
  // Retain each section's position across data refreshes without duplicating records.
  function dispose(el){if(!el)return;el._stopPanels?.();el._estimateListener?.abort();el._stopReels?.();el._stopTime?.();el._menuObserver?.disconnect();el._menuAbort?.abort();el._closeBusinessMenu?.();photoWorkspace.dispose(el);el._generation=(el._generation||0)+1;el._urls?.forEach(URL.revokeObjectURL);el._urls=[];dispose(el._child);roots.delete(el);}
  function remember(el){
    if(!el)return;
    const identity=HubDocuments.owner();
    if(el._rememberOwner!==identity){
      el._memory={};el._rememberOwner=identity;
      if(el._child)return;
    }
    const child=el._child;
    if(!child||child._rememberOwner&&child._rememberOwner!==identity)return;
    remember(child);
    const type=child.dataset.opsType;
    const view={step:child._step,memory:child._memory};
    if(isClientView(type)){
      view.id=child.querySelector('.bc-profile')?.dataset.profile;
      view.search=child._query;
    }
    if(type==='opsToday'){
      view.calendar=child._calendarView;view.mode=child._calendarMode;view.day=child._workDay;view.list=child._workList;view.month=child._month;view.revPeriod=child._revPeriod;view.openTodo=child._openTodo;view.todoScroll=child.querySelector(".task-items")?.scrollTop;view.boardScroll=child.querySelector(".ops-scroller")?.scrollTop;
    }
    el._memory[type]=view;
  }
  function refresh(){
    if(document.querySelector("[data-fd-dashboard]")&&typeof FD!=="undefined")FD.refresh();
    if(uploadDestination&&!S.data.projects.some(p=>p.id===uploadDestination))uploadDestination='';
    if(!['inbox','all'].includes(galleryView)&&!S.data.projects.some(p=>p.id===galleryView))galleryView='inbox';
    if(!project()&&S.data.projects.length)selected=S.data.projects[0].id;
    const b=document.getElementById('ops-account');if(b){const label=S.mode==='cloud'?'Account':S.mode==='demo'?'Account — local demo':'Account — sign in';b.title=label;b.setAttribute('aria-label',label);}
    for(const el of roots){if(!el.isConnected){dispose(el);continue;}render(el);}
  }
  function newProject(clientId='',quote=null){
    const owner=HubDocuments.owner();
    if(quote?.clientId!==clientId)quote=null;
    const selectedClient=S.data.clients.find(c=>c.id===clientId);
    let createdClientId=null,creatingClient=false;
    const clientOptions=S.data.clients.map(c=>`<option value="${esc(c.name)}" label="${esc(c.phone||c.email||'Existing client')}"></option>`).join('');
    const el=dialog('Create project',`${quote?`<p>Link estimate #${esc(quote.number)} to this new project.</p>`:''}<label>Client<input name="client_search" type="text" list="ops-project-client-list" autocomplete="off" placeholder="Start typing a client name" value="${esc(selectedClient?.name||'')}"></label><datalist id="ops-project-client-list">${clientOptions}</datalist><input type="hidden" name="client_id" value="${esc(clientId)}"><button type="button" data-new-project-client-toggle>Add new client</button><div data-new-client hidden>${input('client','Client name','','text',true)}${input('phone','Phone','','tel')}${input('email','Email','','email')}</div>${input('name','Project name','','text',true)}${input('address','Property address')}${input('walkthrough','Walkthrough date (optional)','','date')}<p class="ops-muted">Choose an existing client from the suggestions, or add a new client.</p>`,async f=>{
      let id=f.client_id||createdClientId;
      if(quote&&(owner!==HubDocuments.owner()||id!==quote.clientId))throw Error('Reopen the client.');
      if(!id){if(!creatingClient)throw new Error('Choose a client from the suggestions or select Add new client.');const next={name:D.required(f.client,'Client name'),phone:f.phone,email:f.email,address:f.address};
        checkClient(el,next,null,row=>{
          search.value=row.name;
          setNewClientMode(false);
          clientIdField.value=row.id;search.setCustomValidity('');
          if(!address.value)address.value=suggested=propertyAddress(row);
        });
        id=createdClientId=(await S.save('clients',next)).id;classify(id,'active');
      }
      const p=await S.save('projects',{client_id:id,name:D.required(f.name,'Project name'),address:f.address,status:'walkthrough',next_action_due:f.walkthrough||null,
        ...(f.walkthrough?{next_action:'Walkthrough scheduled'}:{})});
      let warning='';
      if(f.walkthrough)try{desk.bookProjectWalk(owner,p,f.walkthrough);}
      catch{warning='Project created. The walkthrough could not be added to Schedule. Check the calendar before rebooking. ';}
      if(quote)try{await HubDocuments.linkQuote(owner,quote,p);}catch(err){warning+='Project created. Check the estimate link before retrying. '+err.message;}
      expandedProject=p.id;portalFocus='overview';choose(p.id);setTimeout(()=>{actions.openProject(p.id);if(warning)status(warning,true);},0);
    },'Create project');
    const search=el.querySelector('[name=client_search]'),clientIdField=el.querySelector('[name=client_id]'),fields=el.querySelector('[data-new-client]'),toggle=el.querySelector('[data-new-project-client-toggle]'),address=el.querySelector('[name=address]');const propertyAddress=c=>String(c?.address||'').trim().replace(/\s*\r?\n\s*/g,', ');let suggested=propertyAddress(selectedClient);
    const setNewClientMode=enabled=>{el.clearConflict?.();creatingClient=enabled;fields.hidden=!enabled;search.disabled=enabled;toggle.textContent=enabled?'Choose existing client':'Add new client';fields.querySelectorAll('input').forEach(i=>i.disabled=!enabled);if(enabled){fields.querySelector('[name=client]').value=search.value.trim();search.value='';clientIdField.value='';if(address.value===suggested)address.value='';suggested='';}else{fields.querySelectorAll('input').forEach(i=>i.value='');update();}};
    const update=()=>{const matches=S.data.clients.filter(c=>c.name.trim().toLocaleLowerCase()===search.value.trim().toLocaleLowerCase());const c=matches.find(row=>row.id===clientId)||(matches.length===1?matches[0]:null);clientIdField.value=c?.id||'';search.setCustomValidity(!creatingClient&&!c&&matches.length>1?'More than one client has this name. Start the project from the correct client profile.':'');fields.hidden=!creatingClient;fields.querySelectorAll('input').forEach(i=>i.disabled=!creatingClient);if(c&&(!address.value||address.value===suggested)){suggested=propertyAddress(c);address.value=suggested;}else if(!c&&address.value===suggested){suggested='';address.value='';}};
    search.addEventListener('input',update);search.addEventListener('change',update);toggle.addEventListener('click',()=>setNewClientMode(!creatingClient));update();
    if(quote){search.readOnly=true;toggle.hidden=true;el.querySelector('[name=name]').value=quote.project||'';}
    return el;
  }
  function newNote(){const projectId=selected;dialog('Walkthrough note',area('notes','Scope, observations, measurements, and decisions'),f=>S.save('walkthroughs',{project_id:projectId,notes:D.required(f.notes,'Note')}));}
  function fieldForm(existing){const x=existing||{},projectId=x.project_id||selected;dialog(x.id?'Edit field item':'Add field item',`<label>Type<select name="kind">${options(['material','punch','tool','supply','timeline','document'].map(x=>[x,x[0].toUpperCase()+x.slice(1)]),x.kind)}</select></label>${input('title','Item',x.title,'text',true)}${area('details','Details or HTTPS document link',x.details)}${input('due_date','Due date',x.due_date,'date')}`,f=>{if(f.kind==='document')f.details=D.safeLink(f.details);return S.save('field_items',{...x,...f,project_id:projectId,due_date:f.due_date||null,status:x.status||'open'});});}
  function newEstimate(id=selected){if(!S.data.projects.some(p=>p.id===id))throw new Error('Choose a project first.');dialog('Create estimate draft',area('notes','Shared scope and qualifications',S.data.walkthroughs.filter(n=>n.project_id===id).map(n=>n.notes).filter(Boolean).join('\n\n'))+input('duration','Estimated duration (e.g. 1 week or 4–5 days)'),async f=>{const version=Math.max(0,...S.data.estimates.filter(e=>e.project_id===id).map(e=>Number(e.version)||0))+1;await S.save('estimates',{project_id:id,version,status:'draft',notes:OpsWorkflow.withDuration(f.notes,f.duration),scope_confirmed:false});});}
  function clientProcess(c){
    document.querySelector('.ops-process-mini')?.close();
    const el=document.createElement('dialog');el.className='ops-dialog ops-process-mini';el.setAttribute('aria-label','Process '+c.name);
    let jobId;const identity=S.mode+':'+(S.user?.id||'');
    function paint(){
      if(identity!==S.mode+':'+(S.user?.id||'')||!S.data.clients.some(x=>x.id===c.id)){el.close();return;}
      const jobs=S.data.projects.filter(p=>p.client_id===c.id),p=jobs.find(p=>p.id===jobId)||jobs.find(p=>p.status==='active')||jobs.find(p=>!['complete','archived'].includes(p.status))||jobs[0];jobId=p?.id;
      const task=p?OpsWorkflow.next(S.data,p):null;
      el.innerHTML=`<header><div><small>CLIENT PROCESSING</small><h2>${esc(c.name)}</h2></div><button type="button" data-process-close aria-label="Close process">×</button></header>${jobs.length?'<label>Project<select data-process-job>'+options(jobs.map(p=>[p.id,p.name]),jobId)+'</select></label>':''}<div class="pp-next"><div><small>Suggested action</small><strong>${esc(task?.title||(p?'Review completed project':'Create first project'))}</strong>${task?.due?'<p>Due '+esc(task.due)+'</p>':''}</div></div><button type="button" class="ops-process-next">${p?'Continue →':'Add project'}</button>`;
      el.querySelector('[data-process-close]').onclick=()=>el.close();
      el.querySelector('[data-process-job]')?.addEventListener('change',event=>{jobId=event.target.value;paint();});
      el.querySelector('.ops-process-next').onclick=()=>{el.close();if(!p)actions.clientProject(c.id);else actions.portalTool((task?.tool||'overview')+':'+p.id);};
    }
    document.body.append(el);const off=S.on(paint);el.onclose=()=>{off();el.remove();};paint();el.showModal();
  }
  function scheduleWalkthrough(id){const p=S.data.projects.find(p=>p.id===id);if(!p)return;dialog('Schedule walkthrough',input('date','Walkthrough date',p.next_action_due||'','date',true)+'<p>This records the agreed date. It does not send an invitation or create a calendar event.</p>',async f=>{const current=S.data.projects.find(p=>p.id===id);if(!current)throw new Error('Project no longer available.');await S.save('projects',{...current,next_action:'Walkthrough scheduled',next_action_due:f.date});},'Save walkthrough date');}
  function estimateItem(existing){const e=estimate(),x=existing||{};if(!e||e.status!=='draft')throw new Error('Return this estimate to a new draft revision before changing it.');dialog(x.id?'Edit scope item':'Add scope item',`${input('description','Scope item',x.description,'text',true)}${input('quantity','Quantity (blank = TBD)',x.quantity??'')}${input('unit','Unit',x.unit||'job')}${input('unit_price','Unit price (blank = TBD)',x.unit_price??'')}`,f=>{if(f.quantity!=='')D.money(f.quantity);if(f.unit_price!=='')D.money(f.unit_price);return S.save('estimate_items',{...x,...f,estimate_id:e.id,quantity:f.quantity===''?null:Number(f.quantity),unit_price:f.unit_price===''?null:Number(f.unit_price)});});}
  function review(action){const e=estimate();const names={submit:'Submit for Inspector',inspector:'Complete Inspector review',reviewer:'Complete final Reviewer pass',revise:'Create revision'};dialog(names[action],action==='revise'?'<p>Create a new draft version. The reviewed version remains unchanged.</p>':`<p>This records your manual review; it does not run an AI review or send anything to the client.</p><label class="ops-check"><input name="confirmed" type="checkbox" required> ${action==='inspector'?'I inspected both copies, reconciled the scope and totals, and applied only owner-approved corrections.':action==='reviewer'?'I inspected the final client copy, checked for private information and unresolved issues, and applied approved corrections.':'Proposed scope, quantities, client details, and assumptions are confirmed for inspection.'}</label>`,()=>S.review(e.id,action),names[action]);}
  function photoEdit(p){dialog('Photo details',`${input('caption','Caption',p.caption)}${input('room','Room / work area',p.room)}<label>Stage<select name="stage">${options(['unsorted','before','during','after'].map(s=>[s,s[0].toUpperCase()+s.slice(1)]),p.stage)}</select></label>`,f=>S.save('photos',{...p,...f}));}
  async function exportGallery(){const photos=rows('photos').filter(p=>p.website_public);if(!photos.length)throw new Error('Approve at least one photo first.');dialog('Export approved website gallery',`${input('title','Public project title (no client name)','','text',true)}${input('city','Public city (no street address)','','text',true)}<p>Exports only approved photos as resized JPEGs with source metadata removed. This creates a website-ready file; it does not publish to PColaHome.com.</p>`,async f=>{let figures='';for(const p of photos){const url=await S.image(p);try{const img=new Image();img.crossOrigin='anonymous';img.src=url;await img.decode();const scale=Math.min(1,1600/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);figures+=`<figure><img alt="${esc(p.caption||p.stage)}" src="${canvas.toDataURL('image/jpeg',0.85)}"><figcaption>${esc(p.caption||p.stage)}</figcaption></figure>`;}finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url);}}download(new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(f.title)}</title><style>body{font:16px system-ui;margin:40px auto;padding:20px;max-width:1000px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}figure{margin:0}img{width:100%;border-radius:12px}</style><h1>${esc(f.title)}</h1><p>${esc(f.city)}</p><main>${figures}</main></html>`],{type:'text/html'}),'approved-project-gallery.html');status('Website gallery exported. Publishing and revoking exported copies are manual.');},'Export gallery');}
  async function contactRender(el,p,generation){try{const c=await S.contact(p);if(el._generation!==generation)return;const target=el.querySelector('.ops-contact');target.innerHTML=c?`<h3>${esc(c.name)}</h3><p>${esc(p.address||'Address pending')}</p><p>${esc(c.phone||'Phone pending')}<br>${esc(c.email||'Email pending')}</p>${c.phone?`<a href="tel:${esc(c.phone.replace(/[^+\d]/g,''))}">Call client</a>`:''} ${c.email?`<a href="mailto:${esc(c.email)}">Email client</a>`:''}`:'Contact not available.';}catch(e){if(el._generation===generation)el.querySelector('.ops-contact').textContent=e.message;}}
  const pipeline=OpsPipelineUI({S,D,esc,button,input,options,dialog,status,refresh});
  const ledger=OpsProjectLedger({S,D,esc,button,input,area,options,dialog,status});
  const photoWorkspace=OpsPhotoWorkspace({S,esc,dialog,input,options,button,status,projectId:()=>selected});

  const stageNames={lead:'Lead',walkthrough:'Walkthrough',estimating:'Estimating',review:'Review',active:'In progress',complete:'Complete',completed:'Complete',archived:'Archived'};
  const businessDate=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  function dueLabel(day){
    if(!day)return 'No date';
    const today=businessDate(),date=new Date(day+'T12:00:00');
    if(isNaN(date))return day;
    return day===today?'Today':date.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(day.slice(0,4)!==today.slice(0,4)?{year:'numeric'}:{})});
  }
const progressKey=()=>'tagims:project-stages:v1:'+S.mode+':'+(S.user?.id||'demo');
  function stageChoices(){
    try{return JSON.parse(localStorage.getItem(progressKey())||'{}')||{};}catch{return {};}
  }
  function projectProgress(p){
    const choice=stageChoices()[p.id];
    const index=choice?.status===p.status?choice.index:
      (p.status==='walkthrough'&&window.HubJobTotals?.(p.id)?.estimates?.length?1:undefined);
    return OpsWorkflow.progress(S.data,p,index);
  }
  function stageRail(p){
    const flow=projectProgress(p);
    const canEdit=S.mode==='demo'||p.owner_id===S.user?.id;
    const rail=`<ol class="job-milestones" aria-label="Project progress">${flow.stages.map((stage,i)=>{
      const current=!flow.archived&&i===flow.index,past=!flow.archived&&i<flow.index;
      const action=i===7?'Close project':i===6?'Mark DONE and keep billing open':'Move to '+stage;
      return `<li class="${past?'passed':current?'current':''}"><button type="button" data-action="setMilestone" data-id="${esc(p.id)}" data-phase="${i}"
        title="${current?'Current stage':action}" ${canEdit?'':'disabled'} ${current?'aria-current="step"':''}><i aria-hidden="true">${past?'✓':''}</i><span>${stage}</span></button></li>`;
    }).join('')}</ol>`;
    // Use the short screen dimension so rotating a phone keeps its controls
    // and a narrow widget on a tablet or desktop keeps the full rail.
    if(!matchMedia('(pointer: coarse)').matches||Math.min(screen.width,screen.height)>600)return rail;
    const count=flow.archived?0:flow.index+1;
    return `<details class="job-phone-progress">
      <summary aria-label="Project progress, ${esc(flow.label)}${count?', step '+count+' of '+flow.stages.length:''}">
        <strong>${esc(flow.label)}</strong><span>${count?'Step '+count+' of '+flow.stages.length:'Project stages'}</span>${glyph('chevron')}
        <span class="job-track" aria-hidden="true">${flow.stages.map((_,i)=>`<i class="${i<count?'filled':''}"></i>`).join('')}</span>
      </summary>
      ${rail}
    </details>`;
  }
  const movingStages=new Set();
  function setMilestone(id,control){
    const p=S.data.projects.find(job=>job.id===id),i=Number(control.dataset.phase);
    const target=OpsWorkflow.phaseStatus[i],key=progressKey();
    if(!p||!target||movingStages.has(id))return;
    const old=projectProgress(p);
    if(old.index===i&&!old.archived)return;
    const closed=['complete','completed','archived'].includes(p.status);
    const commit=async()=>{
      if(movingStages.has(id))return;
      const job=S.data.projects.find(job=>job.id===id);
      if(!job||progressKey()!==key||job.status!==p.status||projectProgress(job).index!==old.index)throw Error('Project changed. Reopen it first.');
      movingStages.add(id);
      try{
        if(target!==job.status){
          const changes={id,status:target};
          if(closed&&job.next_action==='Project complete')changes.next_action='';
          await S.save('projects',S.mode==='demo'?{...job,...changes}:changes);
        }
        if(progressKey()!==key)return;
        if(target==='active'&&clientLeads()[job.client_id])classify(job.client_id,'active');
        const choices=stageChoices();
        choices[id]={status:target,index:i};
        try{localStorage.setItem(key,JSON.stringify(choices));}
        catch{throw Error('Stage could not be saved in this browser. Check browser storage.');}
        expandedProject=id;
        refresh();
        status(i===7?'Project closed.':i===6?'DONE. Billing stays open.':old.stages[i]+' selected.');
      }finally{movingStages.delete(id);}
    };
    if(i===7||closed||(target==='active'&&p.status!=='active')){
      const title=i===7?'Close project?':closed?'Reopen project?':'Move to '+old.stages[i]+'?';
      const note=i===7?'Moves this job to Completed. Outstanding invoices stay open.':
        closed?'This returns the project to your open jobs.':'Confirm the client approved this job. This changes progress only. Payments and purchases are recorded separately.';
      dialog(title,'<p><strong>'+esc(p.name)+'</strong></p><p>'+note+'</p>',commit,i===7?'Close project':closed?'Reopen':'Confirm approval');
      return;
    }
    return commit();
  }
  function jobInfo(p,today=businessDate()){
    const client=S.data.clients.find(c=>c.id===p.client_id);
    const group=p.status==='archived'?'archived':['complete','completed'].includes(p.status)?'finished':p.status==='active'?'active':'pending';
    const open=group==='pending'||group==='active',phase=projectProgress(p);
    const stage=phase.archived?'Archived':phase.index===7?'Closed':phase.label;
    const phaseIndex=phase.index;
    const statusLabel=group==='archived'?'Archived':jobFilters[group];
    const search=[p.name,client?.name,p.address,client?.address,stage,statusLabel].join(' ').toLocaleLowerCase();
    return {p,client,group,open,stage,phaseIndex,statusLabel,search};
  }
  const jobFilters={all:'All',active:'Active',pending:'Pending',finished:'Completed'};
  const archiveIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 4h18v5H3zM5 9v11h14V9M9 13h6"/></svg>';
  // Animate only deliberate view changes. Searches and live data refreshes stay still.
  function glide(panels,direction=1,main=false){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    panels.forEach(panel=>{
      if(!panel?.animate)return;
      panel._glide?.cancel();
      // Keep both panes readable on the first frame, without measuring either layout.
      panel._glide=panel.animate([
        {opacity:main ? .88 : .7,transform:'translateX('+direction*(main?4:6)+'px)'},
        {opacity:1,transform:'none'}
      ],{duration:main?110:150,easing:'cubic-bezier(.2,.8,.25,1)'});
    });
  }
  function workspacePanels(root){
    const body=root._child;
    if(!body)return [];
    const panels=body.querySelectorAll('.ops-tasks,.ops-scroller,.bc-directory,.bc-profile,.jd-directory,.jd-detail');
    return panels.length?[...panels].slice(0,2):[body];
  }
  const desk=OpsOwnerDesk({glide,S,D,esc,button,input,area,dialog,status,refresh,ledger,jobInfo,businessDate,dueLabel,clientIsLead,clientIsActive,revealClient,phoneDisplay,matchesClient,attachDivider,renderPanel:render,disposePanel:dispose,syncFinancials:()=>portal?.syncFinancials()});
  function renderJobs(el){
    const center=el.closest('.ops-business-center');
    const identity=S.mode+':'+(S.user?.id||'');
    const view=el._jobs??={filter:'all',query:'',id:null,detail:false,
      ...(center?._lastJobs?.identity===identity?center._lastJobs:{})};
    const previous=el.querySelector('.jd-list'),offset=previous?.scrollTop||0;
    const oldPane=el.querySelector('.jd-detail'),oldScroll=oldPane?.scrollTop||0,oldId=oldPane?.querySelector('[data-project-context-id]')?.dataset.projectContextId;
    const today=businessDate(),jobs=ledger.ordered().map(p=>jobInfo(p,today)),open=jobs.filter(j=>j.open);
    // Slots belong to the full open queue. Filtering must never renumber it.
    open.forEach((job,i)=>{job.slot=i+1;});
    const target=jobs.find(j=>j.p.id===expandedProject);
    const matches=j=>(view.filter==='all'?j.group!=='archived':j.group===view.filter)&&j.search.includes(view.query.trim().toLocaleLowerCase());
    // Direct links from a client or invoice must reach the requested record
    // even if the current filter or search would normally hide it.
    if(target){
      if(!matches(target)){view.filter=target.group;view.query='';}
      view.id=target.p.id;view.detail=true;expandedProject=null;
    }
    const list=jobs.filter(matches);
    let current=list.find(j=>j.p.id===view.id);
    if(!current){
      current=list[0];view.id=current?.p.id||null;view.detail=false;
      portalFocus='overview';
    }
    const archived=jobs.filter(j=>j.group==='archived').length;
    const reorderOpen=view.filter==='all'&&!view.query.trim();
    if(center)center._lastJobs={identity,id:view.id,filter:view.filter,query:view.query,detail:view.detail};
    const rows=list.map(({p,slot,group,statusLabel,stage,phaseIndex})=>{
      const id=esc(p.id),active=p.id===view.id,reorder=reorderOpen&&!!slot;
      return `<div class="jd-row${reorder?' ops-project-slot-row':''}" data-queue-project="${id}" data-selected="${active}">
        ${reorder?`<button type="button" data-project-grab="${id}" title="Drag or use arrow keys to reorder" aria-label="Move ${esc(p.name)} up or down">⠿</button>`:''}
        <button type="button" data-job-pick="${id}" aria-pressed="${active}" title="${esc(p.name)}">
          <span class="jd-row-title"><span class="jd-name">${esc(p.name)}</span>
            ${slot?`<span class="jd-slot">Slot #${slot}</span>`:''}
          </span>
          <span class="jd-status" data-group="${group}" title="${esc(stage)}">${statusLabel}
            ${group==='archived'?'':`<i aria-hidden="true" style="--steps:${phaseIndex+1}"></i>`}
          </span>
        </button></div>`;
    }).join('');
    const empty=!jobs.length?'No projects yet':view.query.trim()?'No matching projects':
      view.filter==='archived'?'No archived projects':view.filter==='all'?'No unarchived projects':
      'No '+jobFilters[view.filter].toLowerCase()+' projects';
    const reset=jobs.length&&(view.filter!=='all'||view.query.trim())?'<button type="button" data-jobs-reset>Show all projects</button>':'';
    el.innerHTML=`<div class="jd-shell" data-detail="${view.detail&&!!current}">
      <aside class="jd-directory" aria-label="Project directory">
        <div class="jd-title"><h2>Projects <small>${list.length}</small></h2>${button('＋ New project','newProject')}</div>
        <label class="jd-search">${glyph('search')}<input type="search" placeholder="Search projects or clients" aria-label="Search projects, clients, addresses and steps" value="${esc(view.query)}"></label>
        <div class="bc-filters jd-filters" role="group" aria-label="Filter projects">
          ${Object.entries(jobFilters).map(([key,label])=>`<button type="button" data-job-filter="${key}" aria-pressed="${key===view.filter}">${label}</button>`).join('')}
        </div>
        <div class="jd-list" aria-label="Projects">${rows||`<div class="jd-empty">${empty}${reset}</div>`}</div>
        <div class="jd-archive-footer">
          <button type="button" data-job-filter="archived" aria-pressed="${view.filter==='archived'}" aria-label="Archived projects (${archived})">
            ${archiveIcon} Archived · ${archived}
          </button>
        </div>
      </aside>
      <div class="jd-detail" role="region" aria-label="Selected project"></div>
    </div>`;
    attachDivider(el,'Projects');
    const pane=el.querySelector('.jd-detail'),sidebar=el.querySelector('.jd-list');
    if(current){
      showPortal(el,current.p,pane);
      if(oldScroll&&oldId===view.id&&!target){
        const previous=oldPane.querySelector('[data-pp-section]:not([hidden])');
        const section=pane.querySelector('[data-pp-section]:not([hidden])');
        if(section&&previous?.style.minHeight)section.style.minHeight=previous.style.minHeight;
        pane.scrollTop=oldScroll;
      }
    }else{
      dispose(el._editor);el._editor=null;
      pane.innerHTML=`<div class="jd-empty"><strong>${empty}</strong>${jobs.length?'Try another search or filter.':button('＋ Create your first project','newProject')}</div>`;
    }
    if(offset)sidebar.scrollTop=offset;
    const active=sidebar.querySelector('[data-selected=true]');
    if(active&&(offset||active!==sidebar.firstElementChild)&&(target||!previous||oldId!==view.id)){
      const rect=active.getBoundingClientRect(),box=sidebar.getBoundingClientRect();
      if(rect.top<box.top||rect.bottom>box.bottom)sidebar.scrollTop+=rect.top-box.top-(box.height-rect.height)/2;
    }
    function filter(change,selector){
      const prior=view.id;
      Object.assign(view,{detail:false},change);
      render(el);
      el.querySelector('.jd-list').scrollTop=0;
      el.querySelector(selector)?.focus({preventScroll:true});
      if('filter' in change)glide([el.querySelector('.jd-list'),prior!==view.id&&el.querySelector('.jd-detail')]);
    }
    el.querySelector('.jd-search input').oninput=e=>{
      const pos=e.target.selectionStart;
      filter({query:e.target.value},'.jd-search input');
      el.querySelector('.jd-search input').setSelectionRange(pos,pos);
    };
    el.querySelectorAll('[data-job-filter]').forEach(b=>b.onclick=()=>{
      const key=b.dataset.jobFilter;
      if(key!==view.filter)filter({filter:key},'[data-job-filter="'+key+'"]');
    });
    el.querySelector('[data-jobs-reset]')?.addEventListener('click',()=>filter({filter:'all',query:''},'[data-job-filter=all]'));
    sidebar.onclick=e=>{
      const pick=e.target.closest('[data-job-pick]');if(!pick)return;
      view.id=pick.dataset.jobPick;view.detail=true;
      portalFocus='estimates';expandedProject=null;choose(view.id);
      el.querySelector('.jd-detail').scrollTop=0;
      const fresh=el.querySelector('.jd-row[data-selected=true] [data-job-pick]');
      (fresh?.getClientRects().length?fresh:el.querySelector('.jd-detail [data-action=projectDirectory]'))?.focus({preventScroll:true});
    };
  }
  function buildProjectQueue(el){
    const entries=Array.from(el.children).filter(child=>child.matches('.ops-project-slot-row,.ops-record-accordion'));
    const list=document.createElement('section');
    list.className='ops-project-list-window';
    list.setAttribute('aria-label','Project queue');
    if(entries.length)entries[0].before(list);
    else el.append(list);
    const columns=[['total','Project total'],['remaining','Remaining balance'],['days','Remaining workdays']];
    const sums={total:0,remaining:0,days:0}, known={total:0,remaining:0,days:0};
    let count=0;
    function metrics(values){
      return '<dl class="ops-queue-metrics">'+columns.map(([key,label])=>{
        const value=values[key];
        const display=Number.isFinite(value)?(key==='days'?String(value):D.display(value)):'—';
        return '<div><dt>'+label+'</dt><dd>'+esc(display)+'</dd></div>';
      }).join('')+'</dl>';
    }
    for(const entry of entries){
      const record=entry.matches('details')?entry:entry.querySelector('details');
      const id=record.querySelector('[data-project-expand]').dataset.projectExpand;
      const project=S.data.projects.find(p=>p.id===id);
      const card=document.createElement('article');
      card.className='ops-queue-card';
      list.append(card);
      card.append(entry);
      const header=record.querySelector('summary');
      const title=header.querySelector(':scope > strong');
      const flow=header.querySelector(':scope > .ops-project-flow');
      if(title && flow){
        header.style.setProperty('display','flex','important');
        header.style.setProperty('align-items','center','important');
        header.style.setProperty('column-gap','var(--queue-gap)','important');
        const slot=header.querySelector('.ops-project-slot');
        if(slot)slot.style.setProperty('flex','0 0 var(--queue-slot)','important');
        title.style.setProperty('flex','0 0 var(--queue-name)','important');
        title.style.setProperty('font-size','18px','important');
        flow.style.setProperty('flex','1 1 0','important');
        flow.style.setProperty('display','grid','important');
        flow.style.setProperty('padding','0','important');
        const actions=flow.querySelector('.ops-project-list-actions');
        flow.firstElementChild.style.setProperty('grid-area','1 / 1','important');
        actions.style.setProperty('grid-area','auto','important');
        actions.style.setProperty('position','static','important');
        actions.style.setProperty('transform','none','important');
        actions.style.setProperty('width','100%','important');
        actions.style.setProperty('justify-content','center','important');
      }
      card.hidden=record.hidden||entry.hidden;
      if(card.hidden)continue;
      const totals=ledger.totals(id);
      count++;
      for(const [key] of columns){
        if(Number.isFinite(totals[key])){sums[key]+=totals[key];known[key]++;}
      }
      card.insertAdjacentHTML('beforeend','<div class="ops-queue-card-body">'+metrics(totals)+
        desk.finishButton(project)+'</div>');
    }
    for(const [key] of columns)if(count&&!known[key])sums[key]=null;
    const incomplete=columns.some(([key])=>known[key]<count);
    list.insertAdjacentHTML('beforeend','<section class="ops-queue-totals" aria-label="Project totals"><strong>Totals · '+count+' project'+(count===1?'':'s')+'</strong>'+metrics(sums)+(incomplete?'<small>Totals include entered figures only.</small>':'')+'</section>');
  }
  function render(el){
    const identityKey=S.mode+':'+(S.user?.id||'');
    if(el._draftIdentity!==identityKey){el._stopTime?.();el._query='';delete el._jobs;el._drafts=new Map();el._sections=new Map();el._draftIdentity=identityKey;}
    for(const f of el.querySelectorAll('form[data-record-form]')){const key=f.dataset.recordId+':'+f.dataset.formKey;if(f.dataset.dirty)el._drafts.set(key,{id:f.dataset.recordId,key:f.dataset.formKey,values:Object.fromEntries(new FormData(f))});else el._drafts.delete(key);}
    for(const d of el.querySelectorAll('[data-section-key]'))el._sections.set(d.dataset.sectionKey,d.open);
    const drafts=[...el._drafts.values()];
    const focused=el.contains(document.activeElement)?document.activeElement:null;
    const expenseFocus=desk.cellFocus(focused);
    const focusForm=focused?.closest('[data-record-form]'),focusState=focusForm?{id:focusForm.dataset.recordId,key:focusForm.dataset.formKey,name:focused.name,start:focused.selectionStart,end:focused.selectionEnd}:null;
    const scroll=el.firstElementChild?el.scrollTop:0,wasPortal=el.dataset.projectPortal==='true';
    const identity=S.mode+':'+(S.user?.id||'');
    if(el._photoIdentity!==identity){photoWorkspace.dispose(el);el._photoIdentity=identity;}
    renderContent(el);
    if(expenseFocus)desk.restoreCell(el,expenseFocus);else desk.afterSheetUpdate(el);
    if(el.dataset.opsType==='opsApps')el.querySelectorAll('.ops-launch-tile small').forEach(s=>{if(s.textContent==='Integration pending'){s.className='ops-pending-label';s.textContent='Coming later';}else s.remove();});
    if(el.dataset.projectPortal==='true'){
      for(const draft of drafts){const form=[...el.querySelectorAll('form[data-record-form]')].find(f=>f.dataset.recordId===draft.id&&f.dataset.formKey===draft.key);if(form){for(const [name,value] of Object.entries(draft.values))if(form.elements.namedItem(name))form.elements.namedItem(name).value=value;form.dataset.dirty='true';}}
      for(const detail of el.querySelectorAll('[data-section-key]'))if(el._sections.has(detail.dataset.sectionKey))detail.open=el._sections.get(detail.dataset.sectionKey);

      if(scroll)el.scrollTop=scroll;
      if(focusState){const form=[...el.querySelectorAll('form[data-record-form]')].find(f=>f.dataset.recordId===focusState.id&&f.dataset.formKey===focusState.key),control=form?.elements.namedItem(focusState.name);if(control){control.focus({preventScroll:true});if(focusState.start!=null&&control.setSelectionRange)try{control.setSelectionRange(focusState.start,focusState.end);}catch{}}}
      return;
    }
    refineRecords(el);
    hydrateDetailPhotos(el);




    if(el.dataset.opsType==='opsProjects'){
      let slot=0;for(const record of el.querySelectorAll('.ops-record-accordion')){const summary=record.querySelector('[data-project-expand]');if(!summary)continue;const id=summary.dataset.projectExpand,p=S.data.projects.find(p=>p.id===id);if(!summary.querySelector('.ops-project-flow')){const identity=summary.querySelector(':scope>span');identity?.remove();const flow=projectProgress(p);record.classList.add('ops-guided-project');summary.insertAdjacentHTML('beforeend',`<div class="ops-project-flow"><div><div class="pp-progress ops-project-milestones" role="progressbar" aria-label="${esc(p.name)} workflow stage" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${flow.percent}" aria-valuetext="${esc(flow.label)}"><ol class="pp-phase-rail" style="--pp-progress:${flow.percent};--pp-stages:${flow.stages.length}">${flow.stages.map((stage,i)=>`<li class="${i<flow.index?'is-complete':i===flow.index?'is-current':''}" ${i===flow.index?'aria-current="step"':''}><i aria-hidden="true"></i><span>${esc(stage)}</span></li>`).join('')}</ol></div></div><div class="ops-project-list-actions">${button('Open','openProject',id)}${button('Edit','editProject',id)}${p.status==='archived'?'':button('Remove','archiveProject',id)}</div></div>`);}if(!['complete','archived'].includes(p.status)){slot++;record.dataset.queueProject=id;const wrap=document.createElement('div');wrap.className='ops-project-slot-row';wrap.dataset.queueProject=id;record.before(wrap);wrap.innerHTML=`<div class="ops-project-slot"><strong>${slot}</strong><button type="button" data-project-grab="${id}" aria-label="Reorder project; drag or use arrow keys" title="Drag to reorder"><span class="ops-four-dots" aria-hidden="true"></span></button></div>`;wrap.append(record);summary.prepend(wrap.querySelector('.ops-project-slot'));}const body=record.querySelector('.ops-record-detail');if(body&&!body.classList.contains('ops-command')&&!body.querySelector('.ops-project-ledger'))body.insertAdjacentHTML('afterbegin',ledger.details(id));}
    }
    if(el.dataset.opsType==='opsProjects'&&!el.querySelector('[data-id=opsSiteAccess]'))el.querySelector('.ops-heading')?.insertAdjacentHTML('beforeend',button('Website Portals','launchWidget','opsSiteAccess'));
    if(el.dataset.opsType==='opsProjects')buildProjectQueue(el);
    if(flows[el.dataset.opsType]){const tools=el.querySelector(':scope > .ops-step-tools');if(tools){tools.classList.add('ops-section-header');tools.querySelector('span').textContent=labels[el._child.dataset.opsType];}const child=el._child;if(child){child.classList.add('ops-attached-section');if(flows[child.dataset.opsType])child.classList.add('ops-attached-menu');else if(isClientView(child.dataset.opsType)){tools?.classList.add('ops-client-heading-replaced');}else if(el.dataset.opsType!=='opsCRM')child.querySelector(':scope > .ops-heading h2')?.setAttribute('hidden','');}}
    if(el.dataset.opsType==='opsApps')el.querySelectorAll('.ops-pending-label').forEach(s=>{s.closest('button').title='Connection pending';s.remove();});
    for(const draft of drafts){const f=el.querySelector(`form[data-record-id="${draft.id}"][data-form-key="${draft.key}"]`);if(f){for(const [name,value] of Object.entries(draft.values))if(f.elements.namedItem(name))f.elements.namedItem(name).value=value;f.dataset.dirty='true';}}
    for(const d of el.querySelectorAll('[data-section-key]'))if(el._sections.has(d.dataset.sectionKey))d.open=el._sections.get(d.dataset.sectionKey);
    if(scroll)el.scrollTop=wasPortal?0:scroll;
    if(focusState){const f=[...el.querySelectorAll('form[data-record-form]')].find(f=>f.dataset.recordId===focusState.id&&f.dataset.formKey===focusState.key),control=f?.elements.namedItem(focusState.name);if(control){control.focus({preventScroll:true});if(focusState.start!=null&&control.setSelectionRange)try{control.setSelectionRange(focusState.start,focusState.end);}catch{}}}
    syncStickyMenus(el);
    const sections={opsClients:['.ops-records','Client directory'],opsProjects:['.ops-records','Projects'],opsNotes:['.ops-records','Walkthrough notes'],opsCrew:['.ops-records','Assigned crew'],opsEstimate:['table','Scope items'],opsReview:['ol','Review checkpoints']};
    const entry=sections[el.dataset.opsType];if(entry){const target=el.querySelector(entry[0]);if(target&&!target.previousElementSibling?.classList.contains('ops-section-title')){const h=document.createElement('h3');h.className='ops-section-title';h.textContent=entry[1];target.before(h);}}
  }
  // Detail views are projections of canonical records; no additional business store.
  const isPast=p=>['complete','completed','archived'].includes(p.status);
  const related=(table,jobs)=>S.data[table].filter(r=>jobs.some(p=>p.id===r.project_id));
  const quiet=text=>`<p class="ops-muted">${esc(text)}</p>`;
  const disclosure=(key,title,body,open=false)=>`<details class="ops-work-section" data-section-key="${esc(key)}" ${open?'open':''}><summary>${esc(title)}</summary><div class="ops-section-content">${body}</div></details>`;
  const recordForm=(table,id,key,fields)=>`<form data-record-form="${table}" data-record-id="${esc(id)}" data-form-key="${esc(key)}"><div class="ops-form-grid">${fields}</div><p class="ops-form-error" role="alert"></p><div class="ops-save-bar"><span>Changes save to this record</span><button type="submit">Save changes</button></div></form>`;
  const contactLinks=c=>(c?.phone?`<a href="tel:${esc(c.phone.replace(/[^+\d]/g,''))}">Call</a>`:'')+(c?.email?`<a href="mailto:${esc(c.email)}">Email</a>`:'');
  function fieldRows(items){return items.map(x=>`<article class="ops-work-item" data-project-context-id="${esc(x.project_id)}"><label class="ops-check"><input type="checkbox" data-complete="${esc(x.id)}" ${x.status==='done'?'checked':''}><strong>${esc(x.title)}</strong></label><span class="ops-item-meta">${esc(x.status)}${x.due_date?' · Due '+esc(x.due_date):''}</span>${x.kind==='document'&&/^https:\/\//.test(x.details||'')?`<a href="${esc(x.details)}" target="_blank" rel="noopener noreferrer">Open document ↗</a>`:`<p class="ops-pre">${esc(x.details)}</p>`}${disclosure('edit-'+x.id,'Edit item',recordForm('field',x.id,'item',input('title','Item',x.title,'text',true)+input('due_date','Due',x.due_date,'date')+area('details',x.kind==='document'?'HTTPS document link':'Details / dependencies',x.details)))}</article>`).join('');}
  function notesView(jobs,excludeIds=[]){const notes=related('walkthroughs',jobs).filter(n=>!excludeIds.includes(n.id)).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));return notes.map(n=>`<article class="ops-work-item" data-project-context-id="${esc(n.project_id)}"><small>${esc(jobs.find(p=>p.id===n.project_id)?.name)} · ${esc(n.created_at?.slice(0,10)||'Date not recorded')}</small><p class="ops-pre">${esc(n.notes)}</p>${disclosure('note-'+n.id,'Edit note',recordForm('note',n.id,'note',area('notes','Note',n.notes)))}</article>`).join('')||quiet('No notes recorded. Add observations, conversations, and decisions to the relevant project.');}
  function activityView(jobs){const events=[...related('walkthroughs',jobs).map(n=>({date:n.created_at,text:'Note recorded',id:n.project_id})),...related('estimates',jobs).map(e=>({date:e.created_at,text:`Estimate v${e.version} · ${e.status.replaceAll('_',' ')}`,id:e.project_id})),...related('payments',jobs).map(p=>({date:p.date,text:`Payment recorded · ${D.display(p.amount_cents)}`,id:p.project_id})),...related('photos',jobs).filter(p=>!p.deleted_at).map(p=>({date:p.created_at,text:'Photo added · '+(p.name||'Photo'),id:p.project_id}))].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));return events.slice(0,12).map(e=>`<div class="ops-activity-row"><time>${esc(e.date?.slice(0,10)||'Undated')}</time><div><strong>${esc(e.text)}</strong><small>${esc(jobs.find(p=>p.id===e.id)?.name)}</small></div></div>`).join('')||quiet('No recorded activity yet.');}
  const clientAddresses=c=>[...new Set([c.address?.trim(),...S.data.projects.filter(p=>p.client_id===c.id).map(p=>p.address?.trim())].filter(Boolean))];
  const navigationLink=address=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'https://maps.apple.com/?daddr='+encodeURIComponent(address)+'&dirflg=d':'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address)+'&dir_action=navigate';
  const mapLinks=address=>address?`<a href="${esc(navigationLink(address))}" target="_blank" rel="noopener noreferrer">Navigate ↗</a><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer" title="Open this property in Maps, then choose Street View where available">Maps / Street View ↗</a>`:'';
  function clientStageLabel(p){
    if(p.status==='archived')return 'Archived project';
    if(p.status==='complete')return 'Project complete';
    if(p.status==='active')return '6 · Create Project — active';
    const latest=S.data.estimates.filter(e=>e.project_id===p.id).sort((a,b)=>b.version-a.version)[0];
    if(latest?.status==='client_ready')return '4 · Finalize & Send Estimate — finalized; sending unconfirmed';
    if(latest&&latest.status!=='draft')return '4 · Finalize & Send Estimate — in review';
    if(latest||p.status==='estimating')return '3 · Create Estimate';
    if(S.data.walkthroughs.some(n=>n.project_id===p.id))return '3 · Create Estimate — walkthrough recorded';
    if(p.next_action_due&&p.next_action==='Walkthrough scheduled')return '2 · Schedule Walkthrough — '+p.next_action_due;
    return '2 · Schedule Walkthrough — lead captured';
  }
  function contactFile(c){
    const v=value=>String(value||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
    const lines=['BEGIN:VCARD','VERSION:3.0','FN:'+v(c.name),'N:'+v(c.name)+';;;;',...(c.phone?['TEL;TYPE=VOICE:'+v(c.phone)]:[]),...(c.email?['EMAIL;TYPE=INTERNET:'+v(c.email)]:[]),...clientAddresses(c).map(a=>'ADR;TYPE=OTHER:;;'+v(a)+';;;;'),'END:VCARD'];
    return new File([lines.join('\r\n')+'\r\n'],(c.name||'Contact').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')+'.vcf',{type:'text/vcard;charset=utf-8'});
  }
  async function shareContact(id){const c=S.data.clients.find(c=>c.id===id);if(!c)throw new Error('Client unavailable.');const file=contactFile(c);try{if(navigator.share){if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:c.name});else await navigator.share({title:c.name,text:[c.name,...clientAddresses(c),c.phone,c.email].filter(Boolean).join('\n')});}else{download(file,file.name);status('Contact downloaded. Open it to save or share from your contacts app.');}}catch(e){if(e.name!=='AbortError')throw e;}}
  function photoStrip(photos){
    if(!photos.length)return '';
    photos.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
    return `<div class="client-reel" role="group" aria-label="Project photos" data-size="${Math.min(photos.length,7)}">
      <button type="button" class="reel-switch" role="switch" aria-label="Auto-scroll client photos" aria-checked="false" hidden>Auto-scroll<i aria-hidden="true"></i></button>
      <div class="reel-window">
      ${photos.map((p,i)=>`<div class="reel-tile"><button type="button" class="reel-shot" aria-haspopup="dialog" title="Click to enlarge · Drag to browse" aria-label="Open photo ${i+1} of ${photos.length}">
        <img draggable="false" decoding="async" data-project-thumbnail="${esc(p.id)}" alt="${esc(p.caption||p.name||'Project photo')}"></button>${photoWorkspace.trashButton(p)}</div>`).join('')}
      </div>
    </div>`;
  }
  // Edge scrolling stays local to the photo row or the Operations photo grid.
  const edgeTracks=new WeakSet();
  function bindPhotoEdges(track,vertical=false){
    if(edgeTracks.has(track))return;
    edgeTracks.add(track);
    const pos=vertical?'scrollTop':'scrollLeft';
    let frame=0,last=0,speed=0,target=0,carry=0,limit=0;
    function stop(){
      cancelAnimationFrame(frame);frame=last=speed=target=carry=0;
    }
    function tick(now){
      if(!track.isConnected||document.hidden||!track.matches(':hover'))return stop();
      const dt=Math.min(40,now-last);last=now;
      speed+=(target-speed)*(1-Math.exp(-dt/72));
      const before=track[pos],next=before+carry+speed*dt/1000;
      track[pos]=next;
      carry=next-track[pos];
      if(target<0?track[pos]<=0:track[pos]>=limit-1)return stop();
      frame=requestAnimationFrame(tick);
    }
    track.addEventListener('pointermove',e=>{
      if(e.pointerType!=='mouse'||e.buttons||e.target.closest('[data-photo-trash]'))return stop();
      const rect=track.getBoundingClientRect(),size=vertical?rect.height:rect.width;
      const p=vertical?e.clientY-rect.top:e.clientX-rect.left;
      const zone=Math.min(vertical?68:128,size*.21),distance=Math.min(p,size-p);
      if(distance>=zone||distance<0)return stop();
      limit=vertical?track.scrollHeight-track.clientHeight:track.scrollWidth-track.clientWidth;
      const sign=p<size/2?-1:1;
      if(limit<=1||(sign<0?track[pos]<=0:track[pos]>=limit-1))return stop();
      if(sign*target<0)stop();
      target=sign*(vertical?460:720)*Math.pow(1-distance/zone,1.45);
      if(!frame){last=performance.now();frame=requestAnimationFrame(tick);}
    },{passive:true});
    for(const event of ['pointerdown','pointercancel','pointerleave','wheel','keydown'])track.addEventListener(event,stop,{passive:true});
  }
  function openClientPhoto(items,index,onSelect){
    const dialog=document.createElement('dialog');
    dialog.className='client-lightbox';
    dialog.setAttribute('aria-label','Project photo');
    dialog.innerHTML=`<header><span aria-live="polite"></span><button type="button" aria-label="Close photo" autofocus>×</button></header>
      <div class="photo-stage"><img draggable="false" alt=""><span role="status"></span></div>
      <button type="button" data-move="-1" aria-label="Previous photo">‹</button>
      <button type="button" data-move="1" aria-label="Next photo">›</button>`;
    const img=dialog.querySelector('img'),message=dialog.querySelector('[role=status]'),counter=dialog.querySelector('header span');
    let token=0,current='',origin;
    const release=url=>{if(url?.startsWith('blob:'))URL.revokeObjectURL(url);};
    async function show(delta=0){
      index=(index+delta+items.length)%items.length;
      onSelect?.(index);
      const seq=++token,p=items[index];
      counter.textContent=(index+1)+' / '+items.length;
      message.textContent='Loading photo…';img.hidden=true;
      let url;
      try{
        url=await S.image(p);
        if(seq!==token||!dialog.open){release(url);return;}
        const full=new Image();full.src=url;await full.decode();
        if(seq!==token||!dialog.open){release(url);return;}
        release(current);current=url;img.src=url;img.alt=p.caption||p.name||'Project photo';
        img.hidden=false;message.textContent='';
      }catch{
        release(url);
        if(seq===token)message.textContent='Unable to load the original photo.';
      }
    }
    for(const arrow of dialog.querySelectorAll('[data-move]')){
      arrow.hidden=items.length===1;
      arrow.onclick=()=>show(Number(arrow.dataset.move));
    }
    dialog.querySelector('header button').onclick=()=>dialog.close();
    dialog.onclick=e=>{if(e.target===dialog||e.target.classList.contains('photo-stage'))dialog.close();};
    dialog.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();e.stopPropagation();if(items.length>1)show(e.key==='ArrowLeft'?-1:1);
      }
    };
    img.onpointerdown=e=>{origin=e.clientX;img.setPointerCapture(e.pointerId);};
    img.onpointercancel=()=>{origin=null;};
    img.onpointerup=e=>{if(origin!=null&&items.length>1&&Math.abs(e.clientX-origin)>45)show(e.clientX<origin?1:-1);origin=null;};
    dialog.onclose=()=>{token++;release(current);dialog.remove();};
    document.body.append(dialog);dialog.showModal();show();
    return dialog;
  }
  const stripPositions=new Map();
  let stripCount=0;
  if(!customElements.get('project-photo-strip'))customElements.define('project-photo-strip',class extends HTMLElement{
    connectedCallback(){
      const id=this.dataset.job;
      const items=S.data.photos.filter(p=>p.project_id===id&&!p.deleted_at);
      const priority=p=>['before','walkthrough'].includes(p.stage)?0:1;
      items.sort((a,b)=>priority(a)-priority(b)||String(a.created_at||'').localeCompare(String(b.created_at||'')));
      const editor=this.hasAttribute('data-reference');
      const key='hub:photo-strip:'+S.mode+':'+(S.user?.id||'demo')+':'+id;
      this.hidden=!items.length&&editor;
      if(this.hidden){this.replaceChildren();return;}
      const trackId='job-photos-'+(++stripCount),stageId=trackId+'-stage';
      const motion=matchMedia('(prefers-reduced-motion: reduce)');
      const modes={compact:'Compact',slideshow:'Slideshow',full:'Full view'};
      let expanded=!!items.length,view;
      try{
        expanded=expanded&&localStorage.getItem(key)!=='closed';
        view=JSON.parse(localStorage.getItem(key+':view'));
      }catch{}
      let mode=Object.hasOwn(modes,view?.mode)?view.mode:'compact';
      let index=Math.max(0,items.findIndex(p=>p.id===view?.photo));
      let paused=motion.matches||!!view?.paused;
      const save=()=>{
        try{localStorage.setItem(key+':view',JSON.stringify({mode,photo:items[index].id,paused}));}catch{}
      };
      const icon=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
      const arrow=icon('m9 5 7 7-7 7');
      const photo=icon('M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 13 5-5 4 4 3-3 6 6M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0');
      this.dataset.mode=mode;
      this.innerHTML=`<div class="strip-head">
        <button type="button" data-strip-toggle aria-controls="${trackId} ${stageId}" aria-expanded="${expanded}" ${items.length?'':'disabled'}>
          ${photo}Project photos <span>${items.length}</span>${items.length?arrow:''}
        </button>
        <div class="strip-modes" role="group" aria-label="Photo view" hidden>
          ${Object.entries(modes).map(([value,label])=>`<button type="button" data-mode="${value}">${label}</button>`).join('')}
        </div>
        ${editor?'':`<button type="button" data-action="projectUpload" data-id="${esc(id)}" aria-label="Add project photos" title="Add project photos">${icon('M12 5v14M5 12h14')}${items.length?'':'Add photos'}</button>`}
        <button type="button" data-strip-prev aria-label="Previous photos" aria-controls="${trackId}" hidden>${arrow}</button>
        <button type="button" data-strip-next aria-label="Next photos" aria-controls="${trackId}" hidden>${arrow}</button>
      </div>
      <div id="${stageId}" class="strip-stage" role="group" aria-label="Project photo viewer" hidden>
        <button type="button" class="strip-main" aria-haspopup="dialog"><span class="strip-status" role="status"></span></button>
        <button type="button" data-photo-prev aria-label="Previous photo" ${items.length<2?'hidden':''}>${arrow}</button>
        <button type="button" data-photo-next aria-label="Next photo" ${items.length<2?'hidden':''}>${arrow}</button>
        <span class="strip-counter"></span><button type="button" data-strip-play hidden></button>
      </div>
      <div id="${trackId}" class="strip-track" role="group" aria-label="Project photos" hidden>
        ${items.map((p,i)=>`<div class="strip-tile"><button type="button" class="strip-shot" aria-label="Open photo ${i+1} of ${items.length}" tabindex="-1">
          <img alt="${esc(p.caption||p.name||'Project photo')}" decoding="async" draggable="false"></button>${photoWorkspace.trashButton(p)}</div>`).join('')}
      </div>`;
      if(!items.length)return;
      const toggle=this.querySelector('[data-strip-toggle]'),track=this.querySelector('.strip-track');
      const prev=this.querySelector('[data-strip-prev]'),next=this.querySelector('[data-strip-next]');
      bindPhotoEdges(track);
      const shots=Array.from(track.querySelectorAll('.strip-shot'));
      const picker=this.querySelector('.strip-modes'),stage=this.querySelector('.strip-stage');
      const main=stage.querySelector('.strip-main'),message=stage.querySelector('.strip-status');
      const counter=stage.querySelector('.strip-counter'),play=stage.querySelector('[data-strip-play]');
      const wrap=i=>(i+items.length)%items.length;
      const behavior=()=>motion.matches?'instant':'smooth';
      let viewer,disposed=false,offset=stripPositions.get(key)||0;
      const urls=[];
      function release(url){if(url?.startsWith('blob:'))URL.revokeObjectURL(url);}
      const observer=new IntersectionObserver(entries=>{
        for(const entry of entries){
          if(!entry.isIntersecting||disposed)continue;
          const img=entry.target;
          observer.unobserve(img);
          S.thumbnail(items[Number(img.dataset.pos)]).then(url=>{
            if(disposed){release(url);return;}
            urls.push(url);img.src=url;
          }).catch(()=>{img.alt='Open original photo';});
        }
      },{root:track,rootMargin:'0px 180px'});
      function update(){
        const max=track.scrollWidth-track.clientWidth;
        prev.hidden=next.hidden=track.hidden||max<=1;
        prev.disabled=track.scrollLeft<=1;
        next.disabled=track.scrollLeft>=max-1;
      }
      function reveal(i,instant=false){
        if(track.hidden||!track.clientWidth)return;
        const r=shots[i].getBoundingClientRect(),area=track.getBoundingClientRect();
        const dx=r.left<area.left?r.left-area.left:r.right>area.right?r.right-area.right:0;
        if(dx)track.scrollBy({left:dx,behavior:instant?'instant':behavior()});
      }
      function position(){
        if(mode==='full')reveal(index,true);
        else if(!track.hidden&&track.clientWidth)track.scrollLeft=offset;
        update();
      }
      function browse(direction){
        const step=shots[0].offsetWidth+parseFloat(getComputedStyle(track).columnGap||0);
        track.scrollBy({left:direction*step*Math.max(1,Math.floor(track.clientWidth/step)),behavior:behavior()});
      }
      prev.onclick=()=>browse(-1);
      next.onclick=()=>browse(1);
      track.onscroll=()=>{
        if(track.hidden||!track.clientWidth)return;
        if(mode==='compact'){offset=track.scrollLeft;stripPositions.set(key,offset);}
        update();
      };

      // Only decode the primary image and its neighbors. Keep the previous frame
      // painted until the next original is ready, including on slow connections.
      const frames=new Map();
      let current=null,request=0,loading=false,visible=false,timer,edge=0,repeating=false,drag;
      function discard(i,entry){
        frames.delete(i);entry.img.remove();release(entry.url);entry.img.removeAttribute('src');
      }
      function load(i){
        if(frames.has(i))return frames.get(i).ready;
        const img=new Image(),entry={img};
        frames.set(i,entry);
        img.className='strip-image';img.dataset.active='false';img.draggable=false;
        img.alt=items[i].caption||items[i].name||'Project photo';
        entry.ready=(async()=>{
          const url=await S.image(items[i]);
          if(frames.get(i)!==entry){release(url);return;}
          entry.url=url;img.src=url;
          await img.decode();
          return img;
        })().catch(()=>{
          if(frames.get(i)===entry)discard(i,entry);
        });
        return entry.ready;
      }
      function trim(){
        for(const [i,entry] of frames){
          if(stage.hidden||(!entry.img.isConnected&&i!==index&&i!==wrap(index-1)&&i!==wrap(index+1)))discard(i,entry);
        }
      }
      const awake=()=>!disposed&&!stage.hidden&&visible&&!document.hidden&&!viewer?.open&&
        !stage.closest('.hub-page[data-active="false"],[inert]');
      function schedule(){
        clearTimeout(timer);
        if(!awake()||loading||items.length<2||drag)return;
        load(wrap(index+1));
        if(mode==='full'){load(wrap(index-1));return;}
        if(paused)return;
        timer=setTimeout(()=>{
          if(!awake())return;
          repeating=!!edge;
          select(wrap(index+(edge||1)));
        },edge?(repeating?1100:650):4000);
      }
      async function show(){
        const ticket=++request;
        clearTimeout(timer);
        loading=true;
        main.setAttribute('aria-busy','true');
        message.textContent=current?'':'Loading photo…';
        const img=await load(index);
        if(disposed||ticket!==request)return;
        loading=false;main.removeAttribute('aria-busy');
        message.textContent=img?'':'Photo unavailable';
        if(img!==current){
          for(const old of main.querySelectorAll('.strip-image'))if(old!==current)old.remove();
          if(img){
            main.insertBefore(img,message);
            // Commit the starting opacity before the crossfade.
            void img.offsetWidth;
            img.dataset.active='true';img.removeAttribute('aria-hidden');
          }
          if(current){current.dataset.active='false';current.setAttribute('aria-hidden','true');}
          current=img||null;
        }
        trim();schedule();
      }
      function select(i){
        shots[index].tabIndex=-1;
        if(mode==='full')shots[index].setAttribute('aria-pressed','false');
        index=i;shots[i].tabIndex=0;
        if(mode==='full')shots[i].setAttribute('aria-pressed','true');
        counter.textContent=(i+1)+' / '+items.length;
        main.setAttribute('aria-label','Enlarge photo '+(i+1)+' of '+items.length);
        save();
        if(!track.hidden)reveal(i);
        if(!stage.hidden)show();
      }
      function open(i){
        if(mode==='compact')select(i);
        clearTimeout(timer);
        let chosen=i;
        viewer=openClientPhoto(items,i,pos=>{chosen=pos;});
        viewer.addEventListener('close',()=>{
          if(!disposed)select(chosen);
        },{once:true});
      }
      function playback(){
        play.hidden=mode!=='slideshow'||items.length<2;
        play.setAttribute('aria-pressed',String(!paused));
        play.title=paused?'Play slideshow':'Pause slideshow';
        play.setAttribute('aria-label',play.title);
        play.innerHTML=icon(paused?'M7 4v16l12-8Z':'M8 5v14M16 5v14');
      }
      play.onclick=()=>{paused=!paused;playback();save();schedule();};
      function reduce(){if(motion.matches){paused=true;playback();schedule();}}
      const layout=()=>{
        this.dataset.mode=mode;
        picker.hidden=!expanded;track.hidden=!expanded||mode==='slideshow';
        stage.hidden=!expanded||mode==='compact';
        toggle.setAttribute('aria-expanded',String(expanded));
        for(const b of picker.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
        shots.forEach((shot,i)=>{
          if(mode==='full'){
            shot.removeAttribute('aria-haspopup');
            shot.setAttribute('aria-pressed',String(i===index));
          }else{
            shot.setAttribute('aria-haspopup','dialog');
            shot.removeAttribute('aria-pressed');
          }
          shot.tabIndex=i===index?0:-1;
        });
        drag=null;edge=0;repeating=false;
        clearTimeout(timer);
        playback();position();
        if(stage.hidden){request++;current=null;trim();}
        else select(index);
      };
      for(const b of picker.children)b.onclick=()=>{
        if(mode===b.dataset.mode)return;
        mode=b.dataset.mode;save();layout();
      };
      toggle.onclick=()=>{
        expanded=!expanded;
        try{localStorage.setItem(key,expanded?'open':'closed');}catch{}
        layout();
      };
      function keys(e,i,fromThumb){
        const target={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:items.length-1}[e.key];
        if(target===undefined)return;
        e.preventDefault();e.stopPropagation();
        const destination=fromThumb?Math.min(items.length-1,Math.max(0,target)):wrap(target);
        if(mode!=='compact')select(destination);
        if(fromThumb){
          shots[destination].focus({preventScroll:true});
          reveal(destination);
        }
      }
      shots.forEach((shot,i)=>{
        const img=shot.firstElementChild;img.dataset.pos=i;observer.observe(img);
        shot.onclick=()=>mode==='full'?select(i):open(i);
        shot.onfocus=()=>{const focus=track.querySelector('.strip-shot[tabindex="0"]');if(focus)focus.tabIndex=-1;shot.tabIndex=0;};
        shot.onkeydown=e=>keys(e,i,true);
      });
      stage.onkeydown=e=>keys(e,index,false);
      stage.querySelector('[data-photo-prev]').onclick=()=>select(wrap(index-1));
      stage.querySelector('[data-photo-next]').onclick=()=>select(wrap(index+1));

      const fine=matchMedia('(any-hover:hover) and (any-pointer:fine)');
      let swiped=false;
      function hover(direction){
        if(edge===direction)return;
        edge=direction;repeating=false;schedule();
      }
      stage.onpointermove=e=>{
        if(mode!=='slideshow'||paused||drag||e.pointerType!=='mouse'||!fine.matches)return;
        if(!main.contains(e.target)){hover(0);return;}
        const r=main.getBoundingClientRect(),zone=Math.min(90,r.width*.15);
        hover(e.clientX<r.left+zone?-1:e.clientX>r.right-zone?1:0);
      };
      stage.onpointerleave=()=>hover(0);
      main.onpointerdown=e=>{
        if(e.button||!e.isPrimary)return;
        drag={id:e.pointerId,x:e.clientX,y:e.clientY};swiped=false;
        main.setPointerCapture(e.pointerId);clearTimeout(timer);hover(0);
      };
      main.onpointerup=e=>{
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        drag=null;swiped=items.length>1&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy);
        if(swiped)select(wrap(index+(dx<0?1:-1)));else schedule();
      };
      main.onlostpointercapture=main.onpointercancel=()=>{if(drag){drag=null;schedule();}};
      main.onclick=e=>{if(!swiped||!e.detail)open(index);swiped=false;};

      const resize=new ResizeObserver(position);
      const visibility=new IntersectionObserver(([entry])=>{
        visible=entry.isIntersecting;
        if(!visible)edge=0;
        schedule();
      });
      const listeners=new AbortController(),options={signal:listeners.signal};
      motion.addEventListener('change',reduce,options);
      document.addEventListener('visibilitychange',schedule,options);
      document.addEventListener('hub-page-visibility',schedule,options);
      resize.observe(track);visibility.observe(stage);layout();
      this._cleanup=()=>{
        disposed=true;clearTimeout(timer);listeners.abort();
        observer.disconnect();resize.disconnect();visibility.disconnect();
        if(viewer?.open)viewer.close();
        for(const [i,entry] of frames)discard(i,entry);
        urls.forEach(release);
      };
    }
    refreshPhotos(){this.disconnectedCallback();this.connectedCallback();}
    disconnectedCallback(){this._cleanup?.();this._cleanup=null;}
  });
  function hydrateDetailPhotos(el){
    const reels=Array.from(el.querySelectorAll('.client-reel')).filter(r=>r.closest('.ops-root')===el);
    if(!reels.length||el._reelsMounted===reels[0])return;
    el._reelsMounted=reels[0];
    const generation=el._generation,photos=new Map(S.data.photos.map(p=>[p.id,p]));
    const cleanup=[],motion=matchMedia('(prefers-reduced-motion: reduce)');
    el._stopReels=()=>{for(const stop of cleanup)stop();el._reelsMounted=null;el._stopReels=null;};
    // Load only thumbnails approaching the visible strip, including on long project histories.
    const loader=new IntersectionObserver(entries=>{
      for(const {target:img,isIntersecting} of entries){
        if(!isIntersecting)continue;
        loader.unobserve(img);
        const p=photos.get(img.dataset.projectThumbnail);
        if(!p)continue;
        S.thumbnail(p).then(url=>{
          if(!img.isConnected||el._generation!==generation){if(url.startsWith('blob:'))URL.revokeObjectURL(url);return;}
          el._urls.push(url);img.src=url;
        }).catch(()=>{img.alt='Photo unavailable — open gallery to retry';});
      }
    },{rootMargin:'250px'});
    cleanup.push(()=>loader.disconnect());
    const key='tagims:client-photo-scroll:v1:'+S.mode+':'+(S.user?.id||'demo');
    const syncEvent='hub-client-photo-scroll';
    const pixelsPerSecond=26;
    for(const reel of reels){
      const track=reel.querySelector('.reel-window'),toggle=reel.querySelector('.reel-switch');
      bindPhotoEdges(track);
      const shots=Array.from(track.querySelectorAll('.reel-shot'));
      const items=shots.map(shot=>photos.get(shot.firstElementChild.dataset.projectThumbnail));
      const head=reel.parentElement.querySelector('.client-file-head');
      if(head)head.querySelector('h5').after(toggle);
      for(const shot of shots)loader.observe(shot.firstElementChild);
      let enabled=false,visible=false,hover=false,focus=false,drag=null,moved=false,viewer;
      let frame=0,last=0,dir=1,position=0,limit=0,wait=0;
      try{enabled=localStorage.getItem(key)==='on'&&!motion.matches;}catch{}
      function run(){
        cancelAnimationFrame(frame);frame=0;last=0;
        if(visible&&enabled&&limit>1&&!hover&&!focus&&!drag&&!viewer?.open&&!document.hidden)frame=requestAnimationFrame(tick);
      }
      function tick(now){
        if(!reel.isConnected)return;
        if(now>=wait){
          position+=dir*Math.min(60,last?now-last:0)*pixelsPerSecond/1000;
          if(position>=limit||position<0){position=Math.max(0,Math.min(limit,position));dir*=-1;wait=now+1400;}
          track.scrollLeft=position;
        }
        last=now;frame=requestAnimationFrame(tick);
      }
      function measure(){
        limit=Math.max(0,track.scrollWidth-track.clientWidth);
        position=track.scrollLeft;toggle.hidden=limit<=1;
        run();
      }
      function sync(value){
        enabled=value;toggle.setAttribute('aria-checked',String(value));position=track.scrollLeft;run();
      }
      const changed=e=>{if(e.detail.key===key)sync(e.detail.value);};
      toggle.onclick=()=>{
        const value=!enabled;
        try{localStorage.setItem(key,value?'on':'off');}catch{}
        window.dispatchEvent(new CustomEvent(syncEvent,{detail:{key,value}}));
      };
      track.onpointerenter=e=>{if(e.pointerType!=='touch'){hover=true;run();}};
      track.onpointerleave=()=>{hover=false;run();};
      track.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary||e.target.closest('[data-photo-trash]'))return;
        moved=false;drag={id:e.pointerId,x:e.clientX,start:track.scrollLeft};run();
      };
      track.onpointermove=e=>{
        if(!drag||drag.id!==e.pointerId||e.pointerType==='touch'||!limit)return;
        const dx=e.clientX-drag.x;
        if(!moved&&Math.abs(dx)<6)return;
        if(!moved){track.setPointerCapture(e.pointerId);moved=true;track.classList.add('is-panning');}
        track.scrollLeft=drag.start-dx;
      };
      function endDrag(e){
        if(drag?.id!==e.pointerId)return;
        drag=null;track.classList.remove('is-panning');position=track.scrollLeft;
        wait=performance.now()+1700;run();
      }
      window.addEventListener('pointerup',endDrag,true);
      window.addEventListener('pointercancel',endDrag,true);
      track.onscroll=()=>{if(!frame||performance.now()<wait)position=track.scrollLeft;};
      track.onclick=e=>{
        const shot=e.target.closest('.reel-shot');
        if(!shot||(moved&&e.detail))return;
        viewer=openClientPhoto(items,shots.indexOf(shot));run();
        viewer.addEventListener('close',()=>{viewer=null;wait=performance.now()+1200;run();},{once:true});
      };
      track.addEventListener('focusin',e=>{focus=e.target.matches(':focus-visible');run();});
      track.addEventListener('focusout',()=>{focus=false;run();});
      track.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();
        const next=shots[shots.indexOf(e.target)+(e.key==='ArrowLeft'?-1:1)];
        if(next){next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest',behavior:motion.matches?'instant':'smooth'});}
      };
      const onMotion=()=>{if(motion.matches)sync(false);};
      const resize=new ResizeObserver(measure);
      const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wait=performance.now()+950;run();});
      resize.observe(track);view.observe(reel);sync(enabled);
      window.addEventListener(syncEvent,changed);
      motion.addEventListener('change',onMotion);
      document.addEventListener('visibilitychange',run);
      cleanup.push(()=>{
        visible=false;cancelAnimationFrame(frame);viewer?.close();resize.disconnect();view.disconnect();
        window.removeEventListener(syncEvent,changed);
        window.removeEventListener('pointerup',endDrag,true);window.removeEventListener('pointercancel',endDrag,true);
        motion.removeEventListener('change',onMotion);document.removeEventListener('visibilitychange',run);
      });
    }
  }
  function projectPhotoUpload(id,b){
    if(!S.data.projects.some(p=>p.id===id))throw new Error('Choose a project.');
    const stage=b.closest('[data-pp-section="photos"]')?.querySelector('[data-photo-stage]')?.value;
    photoWorkspace.pick(id,b.dataset.action==='projectCamera',stage);
  }


  const directoryIcons={
    opsLeads:'M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2 M13 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M19 5v6 M16 8h6',
    opsEstimateImport:'M4 3h16v18l-4-2-4 2-4-2-4 2z M15 7h-5a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H9 M12 5v12',chevron:'m6 9 6 6 6-6',
    opsToday:'M3 3H10V12H3Z M14 3H21V8H14Z M3 16H10V21H3Z M14 12H21V21H14Z',
    opsProcessing:'M15 21V18A6 5 0 0 0 3 18V21 M12 7A3 3 0 1 1 6 7A3 3 0 1 1 12 7 M16 4Q22 7 16 10 M17 14Q22 15 21 21',
    opsProjectWorkspace:'M3 20V5H10L12 8H21V20Z M3 11H21',
    calendar:'M4 5H20V21H4Z M8 3V7 M16 3V7 M4 10H20',
    photos:'M3 4H21V20H3Z M3 17L9 11L14 16L17 13L21 17 M17 9A1 1 0 1 1 15 9A1 1 0 1 1 17 9',
    details:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12 M12 11V17 M12 7V8',
    notes:'M4 3H20V15L14 21H4Z M14 21V15H20 M8 8H16 M8 12H13',
    phone:'M6 3H3C2 13 11 22 21 21V16L16 14L14 16Q10 14 8 10L10 8L8 3Z',
    mail:'M3 5H21V19H3Z M3 6L12 13L21 6',
    pin:'M20 10Q20 15 12 22Q4 15 4 10A8 8 0 1 1 20 10 M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10',
    edit:'M4 16L17 3L21 7L8 20L3 21Z M14 6L18 10',
    search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10 M15 15L21 21',
    share:'M12 3V15 M7 8L12 3L17 8 M5 12H3V21H21V12H19',
    bell:'M4 17H20L18 14V10A6 6 0 0 0 6 10V14Z M10 20Q12 23 14 20 M12 2V4',
    text:'M4 17V5H20V17H10L4 21Z',go:'M3 11L21 3L13 21L11 13Z'
  };
  const glyph=k=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${directoryIcons[k]}"/></svg>`;
  function avatar(c){
    const parts=c.name.trim().split(/\s+/),initials=parts[0][0]+(parts.length>1?parts.at(-1)[0]:'');
    const hue=[24,38,20,44,31][Array.from(c.name).reduce((n,s)=>n+s.charCodeAt(0),0)%5];
    return `<span class="bc-avatar" aria-hidden="true" style="--mix:${hue}%">${esc(initials.toUpperCase())}</span>`;
  }
  // All four tabs use one sidebar choice, with local width limits for each widget.
  const directoryKey=()=> 'tagims:business-sidebar:v2:'+HubDocuments.owner();
  function directoryPrefs(){
    try{
      const stored=JSON.parse(localStorage.getItem(directoryKey())||'null');
      const old='tagims:business-sidebar:v1:'+HubDocuments.owner()+':';
      const pref=stored||{width:Number(localStorage.getItem(old+'Clients')||localStorage.getItem(old+'Projects'))||null};
      // Older Operations layouts saved visibility separately. A shared choice wins.
      if(typeof pref.hidden!=='boolean'){
        const layout=JSON.parse(localStorage.getItem('tagims:ops-layout:v1:'+HubDocuments.owner())||'null');
        if(typeof layout?.sidebar==='boolean')pref.hidden=!layout.sidebar;
      }
      return pref;
    }catch{return {};}
  }
  function syncDirectories(){
    document.querySelectorAll('.bc-split,.jd-shell,.ops-board').forEach(el=>el._applyDirectory?.());
  }
  window.addEventListener('storage',e=>{if(e.key===directoryKey())syncDirectories();});
  function attachDivider(el,kind){
    const shell=el.querySelector(kind==='Projects'?'.jd-shell':kind==='Operations'?'.ops-board':'.bc-split');
    const center=el.closest('.ops-business-center');
    const rail=shell.firstElementChild;
    const button=center?.querySelector(':scope>.ops-main-menu .bc-sidebar-button');
    const key=directoryKey(),bar=document.createElement('div');
    bar.className='bc-divider';
    bar.tabIndex=0;
    bar.setAttribute('role','separator');
    bar.setAttribute('aria-label',kind+' sidebar width');
    bar.setAttribute('aria-orientation','vertical');
    bar.title='Drag to resize. Double-click to reset.';
    shell.append(bar);
    let start,frame;
    const collapsed=()=>shell.classList.contains('bc-collapsed');
    const save=fields=>{
      if(key!==directoryKey())return;
      try{localStorage.setItem(key,JSON.stringify({...directoryPrefs(),...fields}));syncDirectories();}
      catch{status('Could not save the sidebar setting.',true);}
    };
    const limits=()=>[246,Math.max(246,Math.floor(Math.min(shell.clientWidth*.49,620)))];
    // Measure after all cards are mounted, once per frame even when arranging the board.
    let readFrame;
    const show=value=>{
      if(value===null)shell.style.removeProperty('--directory-width');
      else if(Number.isFinite(value))shell.style.setProperty('--directory-width',Math.round(value)+'px');
      if(readFrame!=null)return;
      readFrame=requestAnimationFrame(()=>{
        readFrame=null;
        if(!bar.isConnected)return;
        const [min,max]=limits(),width=rail.offsetWidth;
        bar.setAttribute('aria-valuemin',min);bar.setAttribute('aria-valuemax',max);
        bar.setAttribute('aria-valuenow',Math.max(min,Math.min(max,width)));
      });
    };
    shell._applyDirectory=()=>{
      const pref=directoryPrefs(),hide=!!(button&&pref.hidden);
      shell.classList.toggle('bc-collapsed',hide);
      show(pref.width||null);
      if(button){
        button.title=hide?'Show sidebar':'Hide sidebar';
        button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(!hide));
      }
    };
    if(button){
      shell._setDirectoryOpen=open=>save({hidden:!open});
      button.onclick=()=>shell._setDirectoryOpen(collapsed());
    }
    shell._applyDirectory();
    const paint=()=>{
      frame=null;
      if(!start)return;
      shell.style.setProperty('--directory-width',start.width+'px');
      bar.setAttribute('aria-valuenow',start.width);
    };
    bar.onfocus=()=>show();
    bar.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      e.preventDefault();e.stopPropagation();
      bar.setPointerCapture(e.pointerId);bar.focus({preventScroll:true});
      const width=rail.getBoundingClientRect().width,scale=shell.offsetWidth/shell.getBoundingClientRect().width;
      start={x:e.clientX,initial:width*scale,width:Math.round(width*scale),scale,range:limits()};
      shell.classList.add('bc-resizing');
    };
    bar.onpointermove=e=>{
      if(!start||!bar.hasPointerCapture(e.pointerId))return;
      const [min,max]=start.range;
      start.width=Math.round(Math.min(max,Math.max(min,start.initial+(e.clientX-start.x)*start.scale)));
      if(!frame)frame=requestAnimationFrame(paint);
    };
    bar.onlostpointercapture=()=>{
      if(!start)return;
      if(frame)cancelAnimationFrame(frame);
      const width=start.width;paint();start=null;
      shell.classList.remove('bc-resizing');
      if(rail.isConnected)save({width});
    };
    bar.ondblclick=e=>{e.stopPropagation();save({width:null});};
    bar.onkeydown=e=>{
      const [min,max]=limits(),step=e.shiftKey?32:8;
      const choices={ArrowLeft:rail.offsetWidth-step,ArrowRight:rail.offsetWidth+step,Home:min,End:max,Enter:null};
      if(!Object.hasOwn(choices,e.key))return;
      e.stopPropagation();e.preventDefault();
      save({width:e.key==='Enter'?null:Math.min(max,Math.max(min,choices[e.key]))});
    };
  }

  function renderDirectory(el,type){
    const prev=el.querySelector('.bc-people'),scroll=prev?.scrollTop||0;
    const old=el.querySelector('.bc-profile'),offset=old?.scrollTop||0;
    const isLeads=type==='opsLeads',archive=type==='opsArchivedClients',dates=desk.contactDates();
    const back=el._clientReturn;
    if(back){el._query=back.search||'';expandedClient=back.id||null;delete el._clientReturn;}
    const flags=clientLeads(),activeFlags=clientActivity(),unreached=S.data.clients.filter(c=>flags[c.id]&&!dates[c.id]).length;
    const archivedCount=S.data.clients.filter(c=>!activeFlags[c.id]&&!flags[c.id]).length;
    const all=visibleClients(type,activeFlags,flags),query=el._query||'',term=query.trim().toLowerCase();
    const list=all.filter(c=>matchesClient(c,term));
    const c=list.find(x=>x.id===expandedClient)||list[0];
    const same=c&&old?.dataset.profile===c.id;
    const showNotes=same&&!!old.querySelector('.client-pads .client-pad:not([hidden])');
    const item=x=>{
      return `<div class="bc-row" data-client-record="${esc(x.id)}" ${isLeads?'data-reached="'+!!dates[x.id]+'"':''} data-selected="${x===c}">
        <button type="button" data-client-grab="${esc(x.id)}" aria-label="Reorder ${esc(x.name)}" title="Drag or use arrow keys">⠿</button>
        <button type="button" data-pick="${esc(x.id)}" ${isLeads?'aria-label="'+esc(x.name)+(dates[x.id]?', contacted':', not contacted')+'"':''} aria-pressed="${x===c}">${avatar(x)}<span><strong>${esc(x.name)}</strong></span></button>
        <button type="button" class="bc-edit-contact" data-action="editClient" data-id="${esc(x.id)}" aria-label="Edit ${esc(x.name)}" aria-haspopup="dialog" title="Edit client">${glyph('edit')}</button></div>`;
    };
    el.innerHTML=`<div class="bc-split"><aside class="bc-directory">
      <div class="bc-title">${archive?'Archived clients':isLeads?'Leads':'Clients'} <small>${list.length}</small>
        ${archive?`<button type="button" data-client-view="${el.parentElement?.closest('[data-ops-type=opsProcessing]')?._memory?.archiveBack||el._archiveBack||'opsClients'}">← Back</button>`:isLeads?button('+ Add lead','addLead'):button('+ Add client','newClient')}</div>
      <div class="bc-find"><label class="bc-search">${glyph('search')}<input aria-label="Search ${isLeads?'leads':'clients'}" type="search" placeholder="Search ${isLeads?'leads':'clients'}" value="${esc(query)}"></label>

      </div>
      <div class="bc-filters" role="group" aria-label="Client view">${flows.opsProcessing.slice(0,3).map((t,i)=>`<button type="button" data-client-view="${t}" aria-pressed="${type===t}">${['Active','Leads','All'][i]}${i===1?`<span class="bc-unreached" ${unreached?'':'hidden'} aria-label="${unreached} uncontacted">${unreached}</span>`:''}</button>`).join('')}</div>
      <div class="bc-people">${list.map(item).join('')}</div>
      <div class="bc-find client-archive-footer"><button type="button" data-client-view="opsArchivedClients" aria-label="Archived clients (${archivedCount})" aria-pressed="${archive}" title="Archived clients">
        ${archiveIcon} Archive · ${archivedCount}</button></div>
      </aside>
      <div class="bc-profile" data-profile="${esc(c?.id||'')}">${c?clientDetail(c,isLeads,archive):quiet(term?'No matching clients. Try another search.':archive?'No archived clients.':type==='opsAllClients'?'Add a client to get started.':'Open All to manage active clients and leads.')}</div></div>`;
    attachDivider(el,'Clients');
    const people=el.querySelector('.bc-people'),profile=el.querySelector('.bc-profile');
    if(c&&!isLeads){
      if(showNotes)profile.querySelector('.client-pads').dataset.showNotes='true';
      desk.mountClientPads(profile,c.id);
      const addView=profile.querySelector('[data-add-street]');
      if(addView)addView.onclick=()=>editPanorama(c);
    }
    if(scroll)people.scrollTop=scroll;if(same&&offset)profile.scrollTop=offset;
    const search=el.querySelector('.bc-search input');
    search.oninput=()=>{
      const pos=search.selectionStart;el._query=search.value;people.scrollTop=0;
      render(el);const next=el.querySelector('.bc-search input');next.focus({preventScroll:true});next.setSelectionRange(pos,pos);
    };
    people.onclick=e=>{
      const pick=e.target.closest('[data-pick]');if(!pick)return;
      expandedClient=pick.dataset.pick;render(el);
      const active=el.querySelector('[data-pick][aria-pressed=true]');
      active?.focus({preventScroll:true});
      if(el.clientWidth<670)el.querySelector('.bc-profile').scrollIntoView({block:isLeads?'nearest':'start'});
    };
    profile.querySelectorAll('.client-accounts-body nav').forEach(menu=>window.OpsProjectPortal?.billingMenu?.(menu));
    const jump=profile.querySelector('[data-jump-project]');
    if(jump)jump.onchange=()=>{
      const job=Array.from(profile.querySelectorAll('.client-bill')).find(row=>row.dataset.projectContextId===jump.value);
      jump.value='';
      if(job){job.focus({preventScroll:true});job.scrollIntoView({block:'start'});}
    };
    const billingLink=profile.querySelector('[data-jump-billing]');
    if(billingLink)billingLink.onclick=()=>{
      const heading=profile.querySelector('.client-bills h3');
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    };
    profile.onkeydown=e=>{
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.closest('.bc-quick-notes')){
        e.preventDefault();e.target.form.requestSubmit();
      }
    };
    profile.onclick=e=>{
      const view=e.target.closest('[data-property-open]');
      if(view){
        const client=S.data.clients.find(c=>c.id===profile.dataset.profile);
        if(!client)return;
        const popup=document.createElement('dialog');
        popup.className='ops-dialog property-preview';
        popup.innerHTML=`<div><h2>${esc(client.name)}</h2><button type="button" data-edit-panorama>${view.dataset.panorama==='true'?'Edit Street View':'+ Street View'}</button><button type="button" data-close>Close</button></div>`;
        const frame=view.querySelector('iframe').cloneNode(false);
        frame.removeAttribute('tabindex');frame.removeAttribute('aria-hidden');
        popup.append(frame);document.body.append(popup);popup.onclose=()=>popup.remove();
        popup.querySelector('[data-close]').onclick=()=>popup.close();
        popup.querySelector('[data-edit-panorama]').onclick=()=>{popup.close();editPanorama(client);};
        popup.showModal();return;
      }
      const toggle=e.target.closest('[data-map-toggle]');
      if(toggle){
        const open=toggle.getAttribute('aria-expanded')!=='true';
        const panel=toggle.nextElementSibling,frame=panel.querySelector('iframe');
        toggle.setAttribute('aria-expanded',String(open));
        panel.hidden=!open;
        if(open&&frame.dataset.mapSrc){frame.src=frame.dataset.mapSrc;delete frame.dataset.mapSrc;}
        try{localStorage.setItem(mapKey(toggle.dataset.mapToggle),open?'open':'closed');}
        catch{status('Could not save the map preference.',true);}
        return;
      }
      const paper=e.target.closest('[data-yellow-paper]');
      if(paper){
        const on=paper.getAttribute('aria-checked')!=='true';
        updatePaper(on);
        try{localStorage.setItem(paperKey(),on?'on':'off');}
        catch{status('Could not save the paper color preference.',true);}
        return;
      }
    };
    if(!prev)requestAnimationFrame(()=>{const active=people.querySelector('[data-selected=true]');if(active)people.scrollTop=Math.max(0,active.offsetTop-people.clientHeight/2);});
  }
  const noteDrafts=new Map();
  const mapKey=kind=>'tagims:'+kind+'-map:v1:'+HubDocuments.owner();
  function mapOpen(kind){
    try{return localStorage.getItem(mapKey(kind))!=='closed';}catch{return true;}
  }
  const propertyLocation=address=>String(address||'').trim().replace(/\s*\n\s*/g,', ');
  function propertyMap(c,location,kind){
    if(!location)return kind==='lead'?`<div class="lead-no-map">${glyph('pin')}${button('Add address to see map','editClient',c.id)}</div>`:'';
    const expanded=mapOpen(kind),query=encodeURIComponent(location);
    return `<section class="lead-location">
      <button type="button" data-map-toggle="${kind}" aria-expanded="${expanded}">${glyph('pin')}Map<i aria-hidden="true"></i></button>
      <div class="lead-map" ${expanded?'':'hidden'}>
        <iframe title="Map of ${esc(location)}" referrerpolicy="no-referrer" allowfullscreen
          ${expanded?'src':'data-map-src'}="https://www.google.com/maps?q=${query}&amp;z=12&amp;output=embed"></iframe>

      </div></section>`;
  }
  // Only keep a Google Maps embed URL. Never insert the pasted markup into a page.
  function panoramaURL(source){
    const raw=String(source||'').trim();
    const link=raw.match(/^<iframe\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i)?.[1]||raw;
    try{
      const url=new URL(link.replace(/&amp;/g,'&'));
      if(url.origin!=='https://www.google.com'||url.username||url.password)return '';
      // Full desktop Street View links include the panorama and camera direction.
      if(url.pathname.startsWith('/maps/')){
        const path=decodeURIComponent(url.pathname);
        const view=path.match(/\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),3a,(\d+(?:\.\d+)?)y,(\d+(?:\.\d+)?)h,(\d+(?:\.\d+)?)t(?:,|\/)/);
        const pano=path.match(/!1s([a-zA-Z0-9_-]{22})(?:!|$)/)?.[1];
        if(view&&pano){
          const [,lat,lng,,heading,tilt]=view.map(Number);
          if(Math.abs(lat)>90||Math.abs(lng)>180||heading>360||tilt>180)return '';
          const payload='!4v1!6m8!1m7!1s'+pano+'!2m2!1d'+lat+'!2d'+lng+'!3f'+heading+'!4f'+(tilt-90).toFixed(3)+'!5f0.7820865974627469';
          return url.origin+'/maps/embed?pb='+payload;
        }
      }
      if(url.pathname!=='/maps/embed')return '';
      const pb=url.searchParams.get('pb')||'';
      if(pb.length>10000||!/^!/.test(pb)||!pb.includes('!6m')||!pb.includes('!1s'))return '';
      return url.origin+url.pathname+'?pb='+encodeURIComponent(pb);
    }catch{return '';}
  }
  const viewKey=id=>'tagims:lead-streetview:v1:'+HubDocuments.owner()+':'+id;
  function savedView(c,location){
    try{
      const view=JSON.parse(localStorage.getItem(viewKey(c.id)));
      return view?.address===location?panoramaURL(view.url):'';
    }catch{return '';}
  }
  function propertyView(c,location){
    if(!location)return '';
    const pano=savedView(c,location),label=pano?'Street View':'Aerial view';
    const src=pano||'https://www.google.com/maps?q='+encodeURIComponent(location)+'&t=k&z=19&output=embed';
    return `<button class="lead-property" type="button" data-property-open data-panorama="${!!pano}" aria-label="Enlarge ${label} and manage Street View">
      <iframe loading="lazy" title="${label} of ${esc(location)}" aria-hidden="true" tabindex="-1" src="${esc(src)}" referrerpolicy="no-referrer" allowfullscreen></iframe>
      <span>${label}<b aria-hidden="true">↗</b></span></button>`;
  }
  function editPanorama(c){
    if(!c)return;
    const location=propertyLocation(clientAddresses(c)[0]),key=viewKey(c.id),old=savedView(c,location);
    if(!location)return;
    const save=url=>{
      const current=S.data.clients.find(row=>row.id===c.id);
      if(!current||key!==viewKey(c.id)||location!==propertyLocation(clientAddresses(current)[0]))throw Error('The address changed. Reopen this contact.');
      if(url)localStorage.setItem(key,JSON.stringify({address:location,url}));
      else localStorage.removeItem(key);
    };
    const form=dialog(old?'Edit Street View':'Add Street View',
      `<a class="street-open" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(location)}" target="_blank" rel="noopener noreferrer">${esc(location)} ↗</a>
      <p>Open the address above in Google Maps, choose Street View and face the house. Copy the full URL from the address bar.</p>
      <label>Street View<textarea rows="3" required maxlength="14000" name="panorama" placeholder="Paste the full URL or embed HTML" spellcheck="false"></textarea></label>
      <small>Saved for this address in this browser.</small>
      ${old?'<button type="button" data-aerial>Use aerial view instead</button>':''}`,
      f=>{
        const url=panoramaURL(f.panorama);
        if(!url)throw Error('In Street View, choose ⋮ → Share or embed image → Embed a map → Copy HTML. Paste that here.');
        save(url);
      },'Save view');
    const reset=form.querySelector('[data-aerial]');
    if(reset)reset.onclick=()=>{
      try{save('');form.close();refresh();}
      catch(error){form.querySelector('[role=alert]').textContent=error.message;}
    };
  }
  const paperKey=()=>'tagims:lead-yellow-paper:v1:'+HubDocuments.owner();
  function yellowPaper(){
    try{return localStorage.getItem(paperKey())!=='off';}catch{return true;}
  }
  function updatePaper(on){
    for(const control of document.querySelectorAll('.profile-pad [data-yellow-paper]')){
      control.setAttribute('aria-checked',String(on));
    }
  }
  window.addEventListener('storage',e=>{if(e.key===paperKey())updatePaper(yellowPaper());});
  const noteKey=id=>HubDocuments.owner()+'|'+id;
  function profilePad(c,lead=false){
    const id=esc(c.id);
    const draft=noteDrafts.get(noteKey(c.id)),dirty=draft!=null&&draft!==(c.notes||'');
    return `<form class="profile-pad bc-quick-notes ${lead?'lead-pad':'client-pad'}" data-record-form="client" data-record-id="${id}" data-form-key="notes" ${dirty?'data-dirty="true"':''}>
        <div><label for="pad-${lead?'lead':'client'}-${id}">${glyph('notes')} ${lead?'Notes':'Client notes'}</label>
          <button type="button" role="switch" data-yellow-paper aria-checked="${yellowPaper()}">Yellow paper<i aria-hidden="true"></i></button>
          <span class="lead-unsaved">Unsaved</span><button type="submit">Save notes</button></div>
        <textarea id="pad-${lead?'lead':'client'}-${id}" aria-label="${lead?'Lead':'Client'} notes" name="notes" rows="${lead?8:6}" spellcheck="true" placeholder="${lead?'Call notes, measurements, ideas…':'Add a client note…'}">${esc(dirty?draft:c.notes||'')}</textarea>
        <p role="alert"></p>
      </form>`;
  }
  function quoteList(c){
    const quotes=window.HubDocuments?.clientQuotes?.(c.id)||[];
    if(!quotes.length)return '';
    const existing=S.data.projects.some(p=>p.client_id===c.id&&p.status!=='archived');
    return `<section class="client-quotes" aria-label="Estimates without a project" style="display:grid;gap:8px;min-width:0">
      <h3>Estimates without a project</h3>
      ${quotes.map(q=>`<div class="lead-actions" style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:10px;border-radius:10px;background:var(--pr-base);border:1px solid var(--pr-line)">
        <span style="margin-right:auto;overflow-wrap:anywhere"><strong>Estimate #${esc(q.number)}${q.project?' · '+esc(q.project):''}</strong><br><small>${esc(q.date)} · ${esc(q.decision)} · ${esc(D.display(q.amount))}</small></span>
        ${button('View PDF','viewClientQuote',q.id)}
        ${existing?button('Link to project','linkClientQuote',q.id):''}
        ${button('Create project','projectFromQuote',q.id)}
      </div>`).join('')}</section>`;
  }
  function getClientQuote(id,b){
    const q=HubDocuments.clientQuotes(b.closest('[data-profile]')?.dataset.profile).find(r=>r.id===id);
    if(!q)throw Error('Reopen this client to see current estimates.');
    return q;
  }
  const estimateShortcut=c=>button(glyph('notes')+'Create Estimate','startClientEstimate',c.id);
  function clientActions(c,location,showWalk,visitsOnly=false){
    const walk=desk.openMeeting(c.id);
    const navigate=location?`<a class="lead-nav" href="${esc(navigationLink(location))}" target="_blank" rel="noopener noreferrer">${glyph('go')}Navigate</a>`:
      `<button type="button" disabled title="Add an address first">${glyph('go')}Navigate</button>`;

    return `<div class="lead-actions" role="group" aria-label="Client actions">
        ${showWalk?button(glyph('calendar')+(walk?esc(desk.meetingText(walk)):'Schedule walkthrough'),'scheduleLead',c.id):''}
        ${visitsOnly?'':estimateShortcut(c)+button('+ New project','clientProject',c.id)}${navigate}
        ${visitsOnly?'':button(glyph('share')+'Share','shareContact',c.id)+button(glyph('edit')+'Edit','editClient',c.id)}
      </div>`;
  }
  function leadCard(c,contacts,address){
    const location=propertyLocation(address);
    const map=propertyMap(c,location,'lead');
    return `<div class="lead-page">
      <header class="lead-top bc-identity">
        <div class="lead-info">
          <div class="bc-head">${avatar(c)}
            <div class="bc-person"><div class="bc-person-name"><div class="bc-name">${esc(c.name)}</div>
              ${desk.contactToggle(c,undefined,true)}</div></div>
          </div>
          <div class="bc-contacts">${contacts||'<small>No contact details</small>'}</div>
        </div>
        ${propertyView(c,location)}
      </header>
      ${clientActions(c,location,!S.data.projects.some(p=>p.client_id===c.id))}
      ${quoteList(c)}
      ${map}
      ${profilePad(c,true)}
    </div>`;
  }
  // Open-top contractor's tote, drawn in the same drafting ink as the house elevations.
  const toteDrawing=`<svg class="project-drawing" viewBox="0 0 380 156" fill="none" stroke="#def9ff" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <g opacity=".54" stroke-width=".85">
      <path d="M8 136h362M21 140h319M17 68h337M51 21h289M80 29v119M298 43v103M105 8v132M277 18v129"/>
      <path stroke-dasharray="5 5" d="M8 110h353M33 51h328M191 3v146M122 29v112M265 4v137M43 85h317"/>
      <path d="M331 54v76m-15-76h24m-21 76h21m-14-71 10-10m-10 86 10-10M77 147h194m-189-5-10 10m50-10-10 10m111-10-10 10m50-10-10 10M59 18v114m-5-109 10-10m-10 124 10-10"/>
    </g>
    <g stroke-width="2.3">
      <path d="M82 66 112 53h152l32 13-5 57-23 12H86z"/>
      <path d="M90 68 121 21q4-7 13-7h102q8 0 13 7l37 42M98 69l31-45q2-3 8-3h95q6 0 10 5l34 39"/>
      <rect x="146" y="11" width="74" height="13" rx="5" fill="var(--drawing-mid)"/>
      <path d="M82 65l183 3 31-6m-214 10 183 3 30-7M265 68l3 66"/>
      <path d="M85 121h181l26-9v11l-24 12H86zM89 125h176l24-9"/>
    </g>
    <path d="M151 15h64m-63 5h62M90 76l2 43m10-43 2 43m136-42v42m13-42v42M94 81l6 9m-6 0 6-9m150 2-7 9m0-9 7 9"/>
    <path d="M104 91h42l3 25-4 4h-36l-4-5zM151 87h47v27l-4 6h-38l-4-6zM202 92h37l-1 23-4 5h-29l-3-6zM269 91l12-5 3-6 14-5-2 28-6 7-20 7z"/>
    <path d="M106 96h40m6-4h46m5 5h35m32-1 26-14M122 91V75m7 16V75m82 17 3-16 7 1-2 15m9 0 3-14"/>
    <path stroke-width="1.2" stroke-dasharray="2 3" d="M111 101v14h31v-14m16-4 1 18h33V97m16 4v14h25v-14m41-12 1 21 16-8 1-15"/>
    <path d="M158 87v-5a16 13 0 0 1 32 0v5m-26 0v-5a10 9 0 0 1 20 0v5m-13 6v11h8V93"/>
    <path stroke-width="2" d="M98 128h12v6m9 0v-6h12v6m10 0v-6h12v6m10 0v-6h12v6m10 0v-6h12v6m10 0v-6h12v6m10 0v-6h12v6m10 0v-6h9"/>
    <g fill="var(--drawing-mid)">
      <path d="m128 65-8-20-7 3 1 4-9 3-5-14 9-3 2 3 19-7q10-3 20 4-10-1-21 4l10 23z"/>
      <path d="m153 66-4-23 2-11 6 10 4 24zm15 0 1-26 3-3-1-10h5l1 10 3 3-2 27z"/>
      <path d="m189 67 6-36 16 3-5 33zM221 67l8-16q-4-11 6-16l-1 10 7 2 5-9q6 13-8 17l-6 12z"/>
      <path d="m245 67 13-23 12 6-10 17z"/>
    </g>
    <path d="m151 44 6-1m16 2-1 16m4-15-1 15m78 4 8-15M95 68h2m151 3h2"/>
    <circle cx="201" cy="43" r="3.6"/><rect x="196" y="51" width="6" height="12" rx="3" transform="rotate(9 199 57)"/>
  </svg>`;
  function clientDetail(c,lead=false,archive=false){
    const id=esc(c.id),jobs=S.data.projects.filter(p=>p.client_id===c.id),active=jobs.filter(p=>!isPast(p)),past=jobs.filter(isPast),addresses=clientAddresses(c);
    const phone=esc((c.phone||'').replace(/[^+\d]/g,''));
    const contact=(icon,label,href,value='',external=false)=>
      `<a class="bc-contact-link" aria-label="${esc(label)}" title="${esc(label)}" href="${esc(href)}"${external?' target="_blank" rel="noopener noreferrer"':''}>${glyph(icon)}${value?`<span>${esc(value)}</span>`:''}</a>`;
    const address=addresses[0];
    const contacts=[
      phone?`<div class="bc-phone">${contact('text','Text '+phoneDisplay(c.phone),'sms:'+phone)}${contact('phone','Call '+phoneDisplay(c.phone),'tel:'+phone,phoneDisplay(c.phone))}</div>`:'',
      c.email?contact('mail','Email '+c.email,'mailto:'+c.email,c.email):'',
      address?contact('pin','Navigate to '+address,navigationLink(address),address.replace(/\s*\n\s*/g,', '),true):''
    ].join('');
    if(lead)return leadCard(c,contacts,address);
    const location=propertyLocation(address),view=propertyView(c,location);
    const ordered=active.concat(past);
    const today=businessDate(),outstanding=window.HubOutstanding?.();
    const projectCard=p=>{
      const pid=esc(p.id),info=jobInfo(p,today),location=propertyLocation(p.address);
      const bills=outstanding?.filter(b=>b.projectId===p.id&&!b.standalone&&b.balance>0);
      const sum=list=>list.reduce((total,b)=>total+b.balance,0);
      const late=bills?.filter(b=>b.due&&b.due<today)||[];
      const dueNow=bills?.filter(b=>b.due===today)||[];
      const warning=late.length?D.display(sum(late))+' overdue':dueNow.length?D.display(sum(dueNow))+' due today':'';
      const t=ledger.totals(p.id);
      const photos=S.data.photos.filter(photo=>photo.project_id===p.id&&!photo.deleted_at);
      const stage=info.group!=='archived'&&info.stage?`<span class="client-stage" data-group="${info.group}">
        <i aria-hidden="true" style="--steps:${info.phaseIndex+1}"></i>${esc(info.stage)}</span>`:'';
      const figure=(label,value)=>`<span class="job-figure"><small>${label}</small><b>${value==null?'&mdash;':esc(D.display(value))}</b></span>`;
      const figures=bills?`<span class="job-figures">
        ${figure('Project total',t.total)}${figure('Received',t.received)}
        ${figure(t.remaining<0?'Credit':'Balance',t.remaining==null?null:Math.abs(t.remaining))}
      </span>`:'';
      const destinations=[['estimates','Estimates'],['materials','Materials'],['invoices','Invoices'],['changes','Change orders'],['payments','Payments'],['receipts','Receipts']];
      if(S.mode==='demo'||p.owner_id===S.user?.id)destinations.push(['report','Report']);
      return `<article class="bc-job client-bill" data-project-context-id="${pid}" tabindex="-1" aria-label="${esc(p.name)}">
        <button type="button" class="client-project-top project-blueprint" data-action="portalTool" data-id="overview:${pid}" aria-label="Open project ${esc(p.name)}">
          ${toteDrawing}
          <span class="client-project-name">
            <strong>${esc(p.name)}</strong>
            <span class="client-phase" data-group="${info.group}">${info.statusLabel}</span>
            ${location&&location!==propertyLocation(address)?`<span class="client-site">${glyph('pin')}${esc(location)}</span>`:''}
            ${stage}
          </span>
          <span class="job-arrow" aria-hidden="true"><span>Open project</span>${glyph('chevron')}</span>
        </button>
        <details class="client-accounts" data-section-key="client-billing-${pid}">
          <summary>
            <span class="job-billing-toggle">${glyph('opsEstimateImport')}Billing${glyph('chevron')}</span>
            ${figures}
            ${warning?`<span data-late="${!!late.length}">${esc(warning)}</span>`:''}
          </summary>
          <div class="client-accounts-body">
            ${bills?`<dl><div><dt>Open invoices</dt><dd>${esc(D.display(sum(bills)))}</dd></div></dl>`:'<p role="status">Billing figures unavailable</p>'}
            <nav aria-label="Billing for ${esc(p.name)}">
              ${destinations.map(([key,label])=>button(label,'portalTool',key+':'+p.id)).join('')}
              ${button('Financial dashboard','hubFinancials')}
            </nav>
          </div>
        </details>
        <section class="client-photos">
          <div class="client-file-head"><h5>${glyph('photos')}Photos <small>${photos.length}</small></h5>
            ${button('Gallery','projectPhotos',p.id)}${button('+ Add photos','projectUpload',p.id)}
          </div>
          ${photoStrip(photos)}
        </section>
      </article>`;
    };
    const jump=ordered.length>1?`<select data-jump-project aria-label="Jump to project">
      <option value="">${ordered.length} projects</option>
      ${ordered.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
    </select>`:'';
    const activeClient=clientIsActive(c);
    return `<div class="bc-content client-sections">
      <div class="client-overview">
        <header class="bc-identity">
          <div class="bc-head"${c.name.length>30?' data-long-name':''}>${avatar(c)}<div class="bc-name">${esc(c.name)}</div>
            <details class="bc-more"><summary aria-label="More client actions">•••</summary><div>
              <label class="ops-client-active"><input type="checkbox" data-client-lead="${id}" ${clientIsLead(c)?'checked':''}> Lead</label>
              ${button('Save contact','saveContact',c.id)}${button('Processing','clientProcess',c.id)}${button('Delete client','deleteClient',c.id)}
            </div></details>
          </div>
          <div class="bc-contacts">${contacts||'<small>No contact details yet.</small>'}</div>
          <div class="client-card-footer">
            ${archive?`<span class="bc-archived-flag">Archived</span><button type="button" data-restore-client="${id}">Restore client</button>`:`<label class="lead-switch client-switch" data-contacted="${activeClient}">
              <input type="checkbox" role="switch" aria-label="Active client" data-client-active="${id}" ${activeClient?'checked':''}>
              <i aria-hidden="true"></i><span>${activeClient?'Active':'Inactive'}</span>
            </label>`}${clientIsLead(c)?desk.contactToggle(c,undefined,true):''}
            <div class="bc-client-actions">
              <button type="button" data-jump-billing>Projects &darr;</button>
              ${button(glyph('edit')+'Edit','editClient',c.id)}
              ${button(glyph('share')+'Share','shareContact',c.id)}
            </div>
          </div>
        </header>
        ${view?`<div class="client-property">${view}${savedView(c,location)?'':'<button type="button" data-add-street>＋ Street View</button>'}</div>`:''}
      </div>
      <div class="client-pads">
        <section class="ops-stickies" aria-label="Client sticky notes"></section>
        <section class="day-plan" aria-label="Client ToDo"></section>
        ${profilePad(c)}
      </div>
      <section class="client-bills">
        <div class="client-section-head project-mast">
          <div class="project-mast-title"><h3 tabindex="-1">Projects</h3>${jump}</div>
          <div class="client-shortcuts">${archive?'':estimateShortcut(c)}${button('<span aria-hidden="true">+</span> New Project','clientProject',c.id)}</div>
        </div>
        ${ordered.map(projectCard).join('')||`<div class="project-blueprint project-empty">
          ${toteDrawing}<strong>No projects yet</strong>
          ${archive?'':clientActions(c,location,true,true)}
        </div>`}
      </section>
      ${archive?'':quoteList(c)}
    </div>
    ${propertyMap(c,propertyLocation(address),'client')}`;
  }
  document.addEventListener('click',e=>document.querySelectorAll('.bc-more[open]').forEach(m=>{
    if(!m.contains(e.target)||e.target.closest('button'))m.open=false;
  }));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.bc-more[open]').forEach(m=>m.open=false);});














  function resetClientSections(){
    const prefixes=S.data.clients.map(c=>c.id+'-');
    for(const root of document.querySelectorAll('.ops-root'))if(root._sections)for(const key of root._sections.keys())if(prefixes.some(prefix=>key.startsWith(prefix)))root._sections.delete(key);
    document.querySelectorAll('.ops-client-window [data-section-key]').forEach(d=>d.open=false);
  }
  function installBusinessMenu(el){
    const nav=el.querySelector(':scope > .ops-steps'),bar=document.createElement('div');bar.className='ops-main-menu';nav.before(bar);bar.append(nav);
    nav.setAttribute('aria-label','Business Center main navigation');
    // The title bar is optional. Use the Hub's native move gesture on unused menu space.
    bar.addEventListener('pointerdown',event=>{
      if(event.defaultPrevented||(event.target!==bar&&event.target!==nav))return;
      const widget=bar.closest('.widget.no-window-header[data-content-type="opsCRM"]:not(.focused)');
      const grip=widget?.querySelector(':scope > .widget-drag-handle');
      if(!grip||!grip.getClientRects().length||nav===event.target&&nav.scrollWidth>nav.clientWidth)return;
      grip.onpointerdown?.(event);
    });
    bar.insertAdjacentHTML('afterbegin','<button type="button" class="bc-sidebar-button" aria-label="Hide sidebar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M10 4v16"/></svg></button>');
    bar.insertAdjacentHTML('beforeend','<button type="button" class="bc-notifications" data-notifications title="Notifications" aria-label="Notifications">'+glyph('bell')+'</button>');
  }

  function syncStickyMenus(el){
    if(!roots.has(el)){const owner=[...roots].find(root=>root.contains(el));if(!owner)return;el=owner;}
    const menus=[...el.querySelectorAll('.ops-main-menu,.ops-root>.ops-steps')].filter(n=>!n.closest('.ops-main-menu')||n.classList.contains('ops-main-menu'));
    const update=()=>{for(const menu of menus){let top=0,depth=0;for(let parent=menu.parentElement?.closest('.ops-root');parent&&el.contains(parent);parent=parent.parentElement?.closest('.ops-root')){const own=parent.querySelector(':scope > .ops-main-menu,:scope > .ops-steps');if(own&&own!==menu&&!own.contains(menu)){top+=own.getBoundingClientRect().height;depth++;}}menu.style.setProperty('--ops-nav-top',top+'px');menu.style.setProperty('--ops-nav-layer',String(30-depth));}};
    el._menuObserver?.disconnect();el._menuObserver=new ResizeObserver(update);menus.forEach(n=>el._menuObserver.observe(n));update();
  }

  function refineLegacyProjects(el){
    if(!['opsProjects','opsProjectWorkspace','opsClients','opsLeads','opsAllClients'].includes(el.dataset.opsType))return;
    for(const detail of el.querySelectorAll('.ops-record-accordion')){
      const summary=detail.querySelector('summary');summary.setAttribute('aria-expanded',String(detail.open));
      const isProject=!!summary.dataset.projectExpand,id=summary.dataset.projectExpand||summary.dataset.clientExpand;
      const jobs=isProject?S.data.projects.filter(p=>p.id===id):S.data.projects.filter(p=>p.client_id===id);
      const client=S.data.clients.find(c=>c.id===(isProject?jobs[0]?.client_id:id));
      summary.querySelector('span').textContent=isProject?[client?.name,jobs[0]?.status].filter(Boolean).join(' · '):[client?.phone||'Phone not added',`${jobs.length} project${jobs.length===1?'':'s'}`].join(' · ');
      if(!detail.open)continue;
      const body=document.createElement('div');body.className='ops-record-detail';if(isProject)body.dataset.projectContextId=id;
      while(summary.nextSibling)body.append(summary.nextSibling);detail.append(body);
      const form=body.querySelector('form');if(form)body.append(form);
      const contactLinks=(client?.phone?`<a href="tel:${esc(client.phone.replace(/[^+\d]/g,''))}">Call ${esc(client.name)}</a>`:'')+(client?.email?`<a href="mailto:${esc(client.email)}">Email</a>`:'');
      const overview=document.createElement('section');overview.className='ops-record-overview';
      const entries=S.data.pipeline_entries.filter(e=>jobs.some(p=>p.id===e.project_id)),totalKnown=entries.length&&entries.every(e=>e.project_total!=null);
      const due=totalKnown?D.display(entries.reduce((sum,e)=>sum+ledger.totals(e.project_id).total-ledger.totals(e.project_id).received,0)):null;
      overview.innerHTML=`<h3>${isProject?'Job at a glance':'Client at a glance'}</h3><div class="ops-contact-actions">${contactLinks||'<span class="ops-muted">Add a phone or email to make contact easier.</span>'}</div>${jobs.map(p=>`<div class="ops-job-brief"><strong>${esc(p.name)}</strong><span>${esc(p.address||'Property address not added')}</span><span><b>Status:</b> ${esc(p.status)} · ${S.data.photos.filter(x=>x.project_id===p.id&&!x.deleted_at).length} photos · ${S.data.estimates.filter(x=>x.project_id===p.id).length} estimate versions</span></div>`).join('')||'<p>No project history yet.</p>'}${entries.length?`<p class="ops-muted">Approved-project balance: ${due||'Total not recorded'} · manually recorded, not bank-synced</p>`:''}`;
      body.prepend(overview);
      for(const row of body.querySelectorAll('.ops-field-row')){const item=S.data.field_items.find(i=>i.id===row.querySelector('[data-action="editField"]')?.dataset.id);if(item?.due_date)row.insertAdjacentHTML('beforeend',`<p class="ops-muted">Due ${esc(item.due_date)}</p>`);if(item?.kind==='document'&&/^https:\/\/\S+$/.test(item.details||''))row.insertAdjacentHTML('beforeend',`<a href="${esc(item.details)}" target="_blank" rel="noopener noreferrer">Open document</a>`);}
      if(isProject){const latest=S.data.estimates.filter(e=>e.project_id===id).sort((a,b)=>b.version-a.version)[0];if(latest)overview.insertAdjacentHTML('beforeend',`<p><strong>Latest estimate:</strong> Version ${esc(latest.version)} · ${esc(latest.status.replaceAll('_',' '))}</p>`);}
      const rows=[...body.querySelectorAll('.ops-field-row')];if(rows.length){const anchor=document.createComment('field groups');rows[0].before(anchor);for(const kind of ['material','punch','tool','supply','timeline','document']){const matching=rows.filter(r=>r.querySelector('small')?.textContent.startsWith(kind+' · '));if(!matching.length)continue;const section=document.createElement('section');section.className='ops-field-group';section.innerHTML=`<h4>${{material:'Materials',punch:'Punch list',tool:'Tools',supply:'Supplies',timeline:'Timeline',document:'Documents'}[kind]}</h4>`;anchor.before(section);matching.forEach(r=>section.append(r));}anchor.remove();}
    }
    if(!S.data[isClientView(el.dataset.opsType)?'clients':'projects'].length)el.insertAdjacentHTML('beforeend','<p class="ops-empty">No records yet. Use the add action above to get started.</p>');
  }
  let portal;
  function showPortal(el,p,mount=el){
    portal??=OpsProjectPortal({S,D,esc,button,ledger,disclosure,notesView,fieldRows,recordForm,input,options,area,stageRail,stageNames,dueLabel,phoneDisplay,jobInfo,glyph,desk,businessDate});
    const states=new Map([...el.querySelectorAll('[data-section-key]')].map(d=>[d.dataset.sectionKey,d.open]));
    dispose(el._editor);el._editor=null;el.dataset.projectPortal='true';mount.innerHTML=portal.render(p,portalFocus);
    desk.mountProjectPads(mount,p.id);
    for(const d of el.querySelectorAll('[data-section-key]'))if(states.has(d.dataset.sectionKey))d.open=states.get(d.dataset.sectionKey);
    const phase=mount.querySelector('[data-phase-choice]');
    if(phase)phase.onchange=()=>{
      const group=phase.value;
      phase.selectedIndex=[...phase.options].findIndex(o=>o.defaultSelected);
      // Keep the rail and the status selector on the same workflow and confirmation dialogs.
      if(group==='archived')return actions.archiveProject(p.id);
      const step=group==='finished'?7:group==='active'?2:
        (OpsWorkflow.latest(S.data,p.id)||window.HubJobTotals?.(p.id)?.estimates?.length?1:0);
      mount.querySelector('[data-phase="'+step+'"]')?.click();
    };
    const details=mount.querySelector('.job-finances');
    if(details){
      const key='tagims:project-financials:v2:'+HubDocuments.owner()+':'+p.id;
      if(details.open)portalFocus='estimates';
      else{
        let closed=false;
        try{closed=sessionStorage.getItem(key)==='closed';}catch{}
        details.open=!closed;
      }
      const remember=()=>{
        if(!details.isConnected)return;
        if(!details.open)for(const panel of details.querySelectorAll('details[open]'))panel.open=false;
        try{sessionStorage.setItem(key,details.open?'open':'closed');}catch{}
      };
      details.ontoggle=remember;remember();
    }


  }
  function refineRecords(el){
    if(isClientView(el.dataset.opsType))return;
    if(el.dataset.opsType==='opsProjectWorkspace')return;
    if(['opsProjects'].includes(el.dataset.opsType)){refineLegacyProjects(el);const heading=el.querySelector('.ops-heading');if(heading){let toggle=heading.querySelector('[data-action="toggleArchivedProjects"]');if(!toggle){heading.insertAdjacentHTML('beforeend',button('Show archived','toggleArchivedProjects'));toggle=heading.querySelector('[data-action="toggleArchivedProjects"]');}if(toggle)toggle.textContent=showArchivedProjects?'Hide archived':'Show archived';}for(const record of el.querySelectorAll('.ops-record-accordion')){const summary=record.querySelector('[data-project-expand]');const p=S.data.projects.find(x=>x.id===summary?.dataset.projectExpand);const hidden=p?.status==='archived'&&!showArchivedProjects;record.hidden=hidden;const slot=record.parentElement?.classList.contains('ops-project-slot-row')?record.parentElement:null;if(slot)slot.hidden=hidden;}el.querySelectorAll('form[data-record-form]').forEach(f=>f.dataset.formKey='identity');for(const body of el.querySelectorAll('.ops-record-detail')){const p=S.data.projects.find(p=>p.id===body.dataset.projectContextId);if(p?.client_id)body.insertAdjacentHTML('afterbegin',button('← Back to client','openClient',p.client_id));}return;}
    if(!['opsProjects','opsProjectWorkspace','opsClients','opsLeads','opsAllClients'].includes(el.dataset.opsType))return;
    for(const detail of el.querySelectorAll('.ops-record-accordion')){const summary=detail.querySelector('summary'),id=summary.dataset.projectExpand||summary.dataset.clientExpand;summary.setAttribute('aria-expanded',String(detail.open));if(!detail.open)continue;while(summary.nextSibling)summary.nextSibling.remove();detail.insertAdjacentHTML('beforeend',summary.dataset.projectExpand?projectDetail(S.data.projects.find(p=>p.id===id)):clientDetail(S.data.clients.find(c=>c.id===id)));}

  }

  function renderContent(el){
    // Restore legacy Photo Gallery pop-outs as Inbox without changing photo records.
    if(el.dataset.opsType==='opsGallery')el.dataset.opsType='opsPhotos';
    if(el.dataset.opsType==='opsCRM'&&(loadingRecords||loadFailed)){
      dispose(el._child);el._child=null;
      el.innerHTML='<div class="bc-work"><div class="bc-empty" role="status">'+(loadingRecords?'Loading clients and projects…':'Could not load clients and projects. '+button('Try again','reloadJobs')+button('Account','account'))+'</div></div>';
      return;
    }
    if(flows[el.dataset.opsType]){
      remember(el);
      const isCenter=el.dataset.opsType==='opsCRM',steps=flows[el.dataset.opsType],index=Math.max(0,Math.min(el._step??(isCenter?0:el.dataset.opsType==='opsEstimates'&&(OpsSources.pendingNote||OpsSources.pendingError)?1:0),steps.length-1)),type=steps[index];
      el._step=index;
      if(el._child?.dataset.opsType===type&&el._renderIdentity===S.mode+':'+(S.user?.id||'')&&(type==='opsProjectWorkspace'||el._renderProject===selected)){render(el._child);return;}
      el._renderIdentity=S.mode+':'+(S.user?.id||'');el._renderProject=selected;
      dispose(el._child);
      const visibleSteps=isCenter?steps.slice(0,4):steps;
      const activeIndex=index<visibleSteps.length?index:0;
      el.innerHTML=`${isCenter?'<div class="ops-heading"><h2>Business Center</h2><span>One project. Everything connected.</span></div>':''}<nav class="ops-steps" aria-label="${isCenter?'Business Center sections':'App steps'}">${visibleSteps.map((t,i)=>`<button type="button" data-step="${i}" ${i===activeIndex?'aria-current="step"':''}>${isCenter?'':i+1+'. '}${esc(labels[t])}</button>`).join('')}</nav><div class="ops-step-tools"><span>${isCenter?'Workspace':`Step ${index+1} of ${steps.length}`}</span><button type="button" data-popout="${type}">Pop out this section ↗</button></div><div class="ops-step-body"></div>${isCenter?'':`<footer class="ops-step-footer"><button type="button" data-step="${index-1}" ${index===0?'disabled':''}>← Back</button><button type="button" data-step="${index+1}" ${index===steps.length-1?'disabled':''}>Next →</button></footer>`}`;
      if(isCenter){el.querySelector('.ops-heading').remove();el.classList.add('ops-business-center');}
      const popout=el.querySelector('.ops-step-tools [data-popout]');popout.textContent='↗';popout.title='Open this section in its own window';popout.setAttribute('aria-label','Pop out this section');
      el.querySelectorAll('.ops-steps button').forEach((b,i)=>b.insertAdjacentHTML('afterbegin',isCenter?glyph(steps[i]):OpsIcon(steps[i])));
      if(isCenter)installBusinessMenu(el);
      if(el.dataset.opsType==='opsPhotoCenter'){el.classList.add('ops-processing');el.querySelector('.ops-step-footer')?.remove();el.querySelectorAll('.ops-steps button').forEach((b,i)=>{b.innerHTML=OpsIcon(steps[i])+esc(labels[steps[i]]);});el.querySelector('.ops-step-tools>span').textContent=labels[type];}
      if(el.dataset.opsType==='opsProcessing'){
        el.classList.add('ops-processing');
        el.querySelector('.ops-step-footer')?.remove();
        // The client directory provides its own filters. Remove the redundant nav before layout.
        el.querySelector('.ops-steps').remove();
        el.querySelector('.ops-step-tools>span').textContent='Client Processing / '+labels[type];
      }
      if(isCenter){el.querySelector('.ops-step-tools>span').textContent=labels[type];if(['opsProjectWorkspace','opsToday','opsEstimateImport'].includes(type))el.querySelector('.ops-step-tools [data-popout]')?.remove();}
      const nav=el.querySelector('.ops-steps');
      if(nav)requestAnimationFrame(()=>{
        if(!nav.isConnected)return;
        const active=nav.querySelector('[aria-current]');
        if(active&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft=Math.max(0,active.offsetLeft-nav.offsetLeft-16);
      });
      const child=el.querySelector('.ops-step-body'),state=el._memory?.[type]||{};
      child.dataset.opsType=type;child.classList.add('ops-root','ops-attached-section');child._step=state.step;
      if(flows[type])child.classList.add('ops-attached-menu');
      if(isCenter){child._fromOperations=!!el._fromOperations;delete el._fromOperations;}
      if(type==='opsEstimateImport'&&el._openBill){
        child._billingTab=el._openBill.tab;
        child._docView={scope:HubDocuments.owner(),selected:el._openBill.selected,filter:el._openBill.filter||'all',search:el._openBill.search||''};
        delete el._openBill;
      }
      child._memory=state.memory||{};child._rememberOwner=HubDocuments.owner();
      if(isClientView(type))child._clientReturn=state;
      if(type==='opsToday'){child._calendarView=state.calendar;child._calendarMode=state.mode;child._workDay=state.day;child._workList=state.list;child._month=state.month;child._revPeriod=state.revPeriod;child._openTodo=state.openTodo;child._todoScroll=state.todoScroll;child._boardScroll=state.boardScroll;}
      el._child=child;render(child);return;
    }
    el._stopReels?.();
    const type=el.dataset.opsType,p=project(),gen=(el._generation||0)+1;el._generation=gen;el._urls?.forEach(URL.revokeObjectURL);el._urls=[];
    const head=`<div class="ops-heading"><h2>${labels[type]}</h2><span>${esc(p?.name||'Choose a project')}</span></div>`;
    if(type==='opsApps'){const groups=widgetGroups.map(([title,types])=>[title,types.filter(t=>t!=='opsApps')]);el.innerHTML=`<div class="ops-heading"><h2>Apps Launcher</h2></div>${groups.map(([title,types])=>`${title==='Launcher'?'':'<h3>'+title+'</h3>'}<div class="ops-launch-grid">${types.map(t=>`<button type="button" class="ops-launch-tile" data-action="launchWidget" data-id="${t}"><span class="ops-launch-icon">${OpsIcon(t)}</span><strong>${esc(labels[t])}</strong><small>${['opsFinancials','opsCalendar'].includes(t)?'Integration pending':'Open widget ↗'}</small></button>`).join('')}</div>`).join('')}`;return;}
    if(['opsEstimateImport','opsInvoices'].includes(type)&&window.HubDocuments){
      el._estimateLayout=desk.estimateLayout;
      el._orderCards=ledger.orderCards;
      el._docReady=HubDocuments.render(el,type==='opsEstimateImport'?(el._billingTab||'estimates'):'invoices');
      return;
    }
    if(S.mode==='signed-out'){el.innerHTML=head+'<p>Sign in to load your shared projects, or try the local demo.</p>'+button('Open workspace','account');return;}
    if(type==='opsToday'){desk.renderToday(el);return;}
    if(type==='opsReports'){desk.renderReports(el);return;}
    if(type==='opsTimesheet'){
      if(el._refreshHours)el._refreshHours();
      else HubTime.mount(el,{names:desk.crewNames()});
      return;
    }
    if(type==='opsSiteAccess'){el.replaceChildren(OpsSiteAccess.mount({projectId:selected}));return;}
    if(['opsPhotos','opsGallery','opsAlbums','opsLiveGallery','opsTrash','opsPublish'].includes(type)){
      photoWorkspace.render(el);
      if(type==='opsPhotos'&&el.classList.contains('inline-host'))bindPhotoEdges(el,true);
      return;
    }
    delete el.dataset.projectPortal;
    // Standalone portal opens a project directly, independent of the CRM directory flag.
    if(el.dataset.standalonePortal==='true'&&el.dataset.portalDirectory!=='true'){
      const current=p||S.data.projects[0];
      if(current){selected=current.id;showPortal(el,current);}
      else el.innerHTML='<div class="ops-heading"><h2>Project Portal</h2></div><p>No projects yet. Create a project to open its portal.</p>'+button('＋ New project','newProject');
      return;
    }
    if(type==='opsProjectWorkspace'||type==='opsCalendar'){renderJobs(el);return;}
    if(type==='opsProjects'){
      el.innerHTML='<div class="ops-heading"><h2>Projects</h2>'+button('＋ New project','newProject')+'</div>'+ledger.ordered().map(x=>{const c=S.data.clients.find(c=>c.id===x.client_id),open=expandedProject===x.id;return `<details class="ops-record-accordion" ${open?'open':''}><summary data-project-expand="${x.id}"><strong>${esc(x.name)}</strong><span>${esc(c?.name||'Client pending')} · ${esc(x.status)}</span></summary>${open?`<form data-record-form="project" data-record-id="${x.id}"><h3>Project details</h3><div class="ops-form-grid">${input('name','Project name',x.name,'text',true)}${input('address','Property address',x.address)}<label>Status<select name="status">${options(['lead','walkthrough','estimating','review','active','complete','archived'].map(s=>[s,s]),x.status)}</select></label></div><p role="alert" class="ops-form-error"></p><button type="submit">Save project</button></form><h3>Client & contact</h3><p>${esc(c?.name||'Contact unavailable')} · ${esc(c?.phone||'No phone')} · ${esc(c?.email||'No email')}</p>${button('Edit contact','editClient',c?.id||'')}${button('Team access','team')}<h3>Walkthrough notes</h3>${S.data.walkthroughs.filter(n=>n.project_id===x.id).map(n=>`<p class="ops-pre">${esc(n.notes)}</p>`).join('')||'<p class="ops-muted">No notes yet.</p>'}${button('＋ Add note','newNote')}<h3>Field plan</h3>${S.data.field_items.filter(i=>i.project_id===x.id).map(i=>`<div class="ops-field-row"><strong>${esc(i.title)}</strong><small>${esc(i.kind)} · ${esc(i.status)}</small><p>${esc(i.details)}</p>${button('Edit','editField',i.id)}</div>`).join('')||'<p class="ops-muted">No materials, punch items, or dates added yet.</p>'}${button('＋ Add field item','field')}`:''}</details>`;}).join('');return;
    }
    if(isClientView(type)){
      el.classList.remove('ops-client-detail-view');
      renderDirectory(el,type);return;
    }
    if(type==='opsPipeline'){pipeline.render(el);return;}
    if(type==='opsChangeOrders'){
      ledger.render(el);
      if(!el.querySelector('section'))el.insertAdjacentHTML('beforeend','<p>No change orders yet.</p>');
      return;
    }
    if(type==='opsPayments'||type==='opsReceipts'){ledger.renderPayments(el,type==='opsReceipts');return;}
    if(type==='opsFinancials'&&window.MountHubFinancials){if(!el.querySelector('[data-fd-dashboard]')){el.innerHTML='';el.append(window.MountHubFinancials());}return;}
    if(type==='opsFinancials'){el.innerHTML='<div class="ops-heading"><h2>Financials</h2></div>'+button('Open Financial Dashboard','hubFinancials')+'<p class="ops-muted">Opens the existing Hub dashboard. Business Center estimates and payments are not automatically reconciled with its financial records.</p>';return;}

    if(['opsInvoices','opsFinancials'].includes(type)){const copy={opsInvoices:'Invoice creation is not connected yet. Reviewed estimates remain in Estimates; no invoice is created or sent automatically.',opsFinancials:'The existing Financial Dashboard remains the financial authority. Its integration is pending; estimate subtotals are not booked revenue or collected payments.'};el.innerHTML=head+`<div class="ops-empty"><h3>Integration pending</h3><p>${copy[type]}</p><p class="ops-muted">This section does not create a separate data set.</p></div>`;return;}
    if(type==='opsCrew'){el.innerHTML=head+(p?button('Assign employee access','team')+`<div class="ops-records">${S.data.project_members.filter(x=>x.project_id===selected).map(x=>`<article><strong>${esc(x.email||x.user_id||'Assigned employee')}</strong><p>${esc(x.role)}</p></article>`).join('')||'<p>No employee assignments recorded for this project.</p>'}</div>`:'<p>Choose a project to manage its crew.</p>')+button('Open project & field plan','openProject',selected||'');return;}
    if(type==='opsProjects'){el.innerHTML=head+`<div class="ops-toolbar">${button('New project','newProject')}${button('Refresh','reload')}${S.mode==='demo'?button('Export local backup','backup'):''}</div><label>Project<select data-project><option value="">Choose a project</option>${S.data.projects.map(x=>`<option value="${x.id}" ${selected===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><div class="ops-records">${S.data.projects.map(x=>`<button class="ops-project ${x.id===selected?'selected':''}" data-action="selectProject" data-id="${x.id}"><strong>${esc(x.name)}</strong><span>${esc(x.address||'Address pending')}</span><small>${esc(x.status)}</small></button>`).join('')||'<p>No projects yet. Create your first project.</p>'}</div>`;return;}
    if(!p&&!['opsUpload','opsPhotos'].includes(type)){el.innerHTML=head+'<p>Choose a project to continue, or create one now.</p>'+button('New project','newProject')+(type==='opsNotes'?button('Apple Notes connection','appleSetup')+(OpsSources.pendingNote?'<p>Your shared Apple Note is waiting here until you choose a project.</p>':''):'');return;}
    if(type==='opsContact'){el.innerHTML=head+'<div class="ops-contact">Loading contact…</div><hr>'+button('Edit project / contact','contact')+button('Assign employee access','team')+'<p class="ops-muted">Staff see only assigned projects. Owner controls team access and website approval.</p>';contactRender(el,p,gen);return;}
    if(type==='opsNotes'){el.innerHTML=head+button('Add walkthrough note','newNote')+button(OpsSources.pendingNote?'Review shared Apple Note':'Choose / import a note','noteImport')+button('Apple Notes connection','appleSetup')+`<div class="ops-records">${rows('walkthroughs').sort((a,b)=>String(b.occurred_at||b.created_at).localeCompare(String(a.occurred_at||a.created_at))).map(n=>`<article><time>${esc(new Date(n.occurred_at||n.created_at).toLocaleString())}</time><p class="ops-pre">${esc(n.notes)}</p></article>`).join('')||'<p>No notes yet. Record scope, measurements, selections, and unresolved questions here.</p>'}</div>`;return;}
    if(type==='opsField'){el.innerHTML=head+button('Add field item','field')+['material','punch','tool','supply','timeline','document'].map(kind=>`<h3>${{material:'Materials',punch:'Punch list',tool:'Tools',supply:'Supplies',timeline:'Timeline',document:'Documents'}[kind]}</h3>${rows('field_items').filter(x=>x.kind===kind).map(x=>`<article class="ops-field-row"><label class="ops-check"><input type="checkbox" data-complete="${x.id}" ${x.status==='done'?'checked':''}><span>${esc(x.title)}</span></label><p>${esc(x.details)}</p>${x.due_date?`<small>Due ${esc(x.due_date)}</small>`:''}${kind==='document'&&/^https:\/\//.test(x.details||'')?` <a href="${esc(x.details)}" target="_blank" rel="noopener noreferrer">Open document</a>`:''}${button('Edit','editField',x.id)}</article>`).join('')||'<p class="ops-muted">No items added.</p>'}`).join('');return;}
    if(type==='opsUpload'){el.innerHTML=`<div class="ops-heading"><h2>Add photos</h2><span>Private originals</span></div><h3 class="ops-section-title">Destination</h3><label>Save to<select data-upload-destination>${options([['','Photos'],...S.data.projects.map(x=>[x.id,x.name])],uploadDestination)}</select></label><h3 class="ops-section-title">Choose a source</h3><div class="ops-upload-sources"><label class="ops-upload-choice">${OpsIcon('opsPhotos')}<span>Photo Library</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-upload aria-label="Choose photos"></label><label class="ops-upload-choice">${OpsIcon('opsUpload')}<span>Camera</span><input type="file" accept="image/*" capture="environment" data-upload aria-label="Take a photo"></label>${button(OpsIcon('opsGallery')+'Google Photos','googlePhotos')}</div><p class="ops-muted">JPEG, PNG, WebP · up to 20 MB each. Convert HEIC first. Assign photos to a project whenever you’re ready.</p>`;return;}
    const e=estimate();
    if(!e){el.innerHTML=head+'<p>No estimate draft yet.</p>'+button('Create estimate','newEstimate');return;}
    const items=S.data.estimate_items.filter(x=>x.estimate_id===e.id);let total;try{total=D.display(D.total(items));}catch{total='TBD — unresolved quantities / prices';}
    if(type==='opsEstimate'){el.innerHTML=head+`<p><strong>Version ${e.version}</strong> · ${esc(e.status.replaceAll('_',' '))}</p><p class="ops-pre">${esc(e.notes)}</p><table><thead><tr><th>Scope</th><th>Qty</th><th>Unit price</th><th></th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.description)}</td><td>${esc(x.quantity??'TBD')} ${esc(x.unit)}</td><td>${x.unit_price===null?'TBD':esc(D.display(D.money(x.unit_price)))}</td><td>${e.status==='draft'?button('Edit','editItem',x.id):''}</td></tr>`).join('')}</tbody></table><p><strong>Scope subtotal: ${total}</strong></p><p class="ops-muted">Draft scope pricing only. Payment schedule, agreement, and contractor/client PDF production remain separate review deliverables.</p>${e.status==='draft'?button('Add scope item','item')+button('Edit scope / confirmation','scope'):''}`;return;}
    if(type==='opsReview'){el.innerHTML=head+`<p><strong>Version ${e.version} · ${esc(e.status.replaceAll('_',' '))}</strong></p><ol><li>Author prepares contractor and matching client drafts.</li><li>Inspector checks both copies. The owner approves exact corrections.</li><li>Reviewer inspects the final client copy and approved corrections.</li></ol><p>Scope confirmed: <strong>${e.scope_confirmed?'Yes':'No'}</strong><br>Scope subtotal: <strong>${esc(total)}</strong></p>${e.status==='draft'?button('Submit for Inspector','submit'):e.status==='internal_review'?button('Record Inspector clearance','inspector'):e.status==='final_review'?button('Record final Reviewer clearance','reviewer'):button('Create new revision','revise')}<p class="ops-muted">These are manual workflow records. No AI review, client sending, or signature request runs automatically.</p>`;}
  }
  function bulkPhoto(assign){
    const photos=S.data.photos.filter(p=>!p.deleted_at&&selectedPhotos.has(p.id)&&(galleryView==='all'||(galleryView==='inbox'?!p.project_id:p.project_id===galleryView)));
    if(!photos.length)throw new Error('Select photos first.');
    if(assign&&photos.some(p=>p.project_id))throw new Error('Only inbox photos can be assigned.');
    dialog(`${assign?'Assign':'Edit'} ${photos.length} photos`,assign?`<p>Selected originals will become accessible to this project’s team. Website approval stays unchanged.</p><label>Destination project<select name="project" required><option value="">Choose project</option>${options(S.data.projects.map(p=>[p.id,p.name]))}</select></label>`:`<label>Stage<select name="stage">${options([['','Keep current stage'],...['unsorted','before','during','after'].map(s=>[s,s])])}</select></label><label class="ops-check"><input type="checkbox" name="set_room"> Replace room / work area</label>${input('room','New room / work area')}<label class="ops-check"><input type="checkbox" name="set_caption"> Replace caption</label>${input('caption','New caption')}<p>Only the fields you choose are changed. A checked blank field clears its existing value.</p>`,async f=>{
      if(!assign&&!f.stage&&!f.set_room&&!f.set_caption)throw new Error('Choose at least one field to change.');
      let done=0;const failed=[];
      for(const p of photos.filter(p=>selectedPhotos.has(p.id))){try{if(assign)await S.assignPhoto(p.id,f.project);else{const latest=S.data.photos.find(x=>x.id===p.id);if(!latest)throw new Error('Photo no longer available');await S.save('photos',{...latest,...(f.stage?{stage:f.stage}:{}),...(f.set_room?{room:f.room}:{}),...(f.set_caption?{caption:f.caption}:{})});}selectedPhotos.delete(p.id);done++;}catch(e){failed.push(`${p.name||'Photo'}: ${e.message}`);}}
      refresh();if(failed.length)throw new Error(`${done} saved; ${failed.length} failed. Successful photos are deselected. Close this dialog and retry the remaining selection. ${failed.join('; ')}`);
    },'Apply to selected');
  }
  function openBusinessSection(type,source){
    if(type==='opsCalendar'||type==='opsPipeline')type='opsProjectWorkspace';
    let center=source?.isConnected?source:[...roots].find(el=>el.isConnected&&el.dataset.opsType==='opsCRM'&&!el.closest('.hub-page[inert]'));
    if(!center)center=window.OpsPopOut?.('opsCRM')?.querySelector('[data-ops-type="opsCRM"]');
    if(center){center._step=Math.max(0,flows.opsCRM.indexOf(type));render(center);}
    return center;
  }
  const actions={deleteClient:id=>{const c=S.data.clients.find(c=>c.id===id);if(!c)return;const linked=S.data.projects.some(p=>p.client_id===id);dialog('Delete client',`<p>${linked?'This client has linked projects. Reassign those projects before deleting the client.':`Delete ${esc(c.name)}?`}</p>`,async()=>{await S.deleteClient(id);if(expandedClient===id)expandedClient=null;},'Delete');},account,newProject,newNote,field:()=>fieldForm(),newEstimate,item:()=>estimateItem(),exportGallery,newClient:(_,b)=>clientForm(null,b?.closest('[data-ops-type=opsLeads]')?'lead':'active'),editClient:id=>clientForm(S.data.clients.find(c=>c.id===id)),bulkPhotoEdit:()=>bulkPhoto(false),bulkPhotoAssign:()=>bulkPhoto(true),clearPhotoSelection:()=>{selectedPhotos.clear();refresh();},
    archivedJobs:(_,button)=>{
      const center=button.closest('.ops-business-center')||openBusinessSection('opsProjectWorkspace');
      if(!center)return;
      center._lastJobs={identity:S.mode+':'+(S.user?.id||''),filter:'archived',query:'',detail:false,id:null};
      expandedProject=null;portalFocus='estimates';
      if(center._child?.dataset.opsType==='opsProjectWorkspace')delete center._child._jobs;
      center._step=flows.opsCRM.indexOf('opsProjectWorkspace');render(center);
    },
    operationsLink:(type,b)=>{
      if(type==='opsLeads'||type==='opsClients')return revealClient(null,type==='opsLeads'?1:0);
      if(type==='invoices'||type==='receipts')return HubDocuments.book(type);
      if(!flows.opsCRM.includes(type))return;
      const center=b.closest('.ops-business-center');
      if(!center)return openBusinessSection(type);
      if(type==='opsEstimateImport'){
        center._fromOperations=true;
        center._openBill={tab:b.dataset.billTab||'estimates',selected:b.dataset.billId};
      }
      center._step=flows.opsCRM.indexOf(type);
      render(center);
    },
    ...desk.actions,addLead:()=>clientForm(null,'lead'),
    ...pipeline.actions,reloadJobs:()=>restoreRecords(true),
    ...ledger.actions,
    hubFinancials:()=>window.OpenHubFinancials?.(),
    newEstimate:()=>newEstimate(),
    setMilestone,
    processProject:(id,b)=>{const p=S.data.projects.find(p=>p.id===id);if(p)actions.portalTool((OpsWorkflow.next(S.data,p)?.tool||'overview')+':'+id,b);},
    editProject:id=>{
      const p=S.data.projects.find(job=>job.id===id);
      if(!p)return;
      const client=S.data.clients.find(c=>c.id===p.client_id);
      const fallback=propertyLocation(client?.address);
      const editor=dialog('Edit project',
        (client?`<p class="edit-job-client">${esc(client.name)}</p>`:'')+
        input('name','Project name',p.name,'text',true)+area('address','Job address',p.address,2)+
        (fallback?`<small id="job-address-hint">Leave blank to use the client address · ${esc(fallback)}</small>`:''),
        async f=>{
          const current=S.data.projects.find(job=>job.id===id);
          if(!current)throw Error('Project unavailable.');
          if(current.name!==p.name||current.address!==p.address)throw Error('Project details changed. Reopen Edit to see the latest version.');
          const changes={id,name:D.required(f.name,'Project name'),address:f.address.trim()};
          await S.save('projects',S.mode==='demo'?{...current,...changes}:changes);
        },'Save project');
      editor.classList.add('project-editor');
      if(fallback)editor.querySelector('[name=address]').setAttribute('aria-describedby','job-address-hint');
    },
    archiveProject:id=>{const p=S.data.projects.find(p=>p.id===id);if(!p)return;dialog('Archive project',`<p><strong>${esc(p.name)}</strong> will be archived and hidden from the project list. Its payment history and related records will be kept. Use “Archived” to find it again.</p>`,async()=>{const current=S.data.projects.find(x=>x.id===id);if(current)await S.save('projects',{...current,status:'archived'});},'Archive project');},
    toggleArchivedProjects:()=>{showArchivedProjects=!showArchivedProjects;refresh();},
    clientProcess:id=>{const c=S.data.clients.find(c=>c.id===id);if(c)clientProcess(c);},
    clientEstimate:id=>newEstimate(id),
    viewClientQuote:(id,b)=>HubDocuments.showRecord(b,'preview',getClientQuote(id,b).id,HubDocuments.owner()),
    projectFromQuote:(id,b)=>{const q=getClientQuote(id,b);newProject(q.clientId,q);},
    linkClientQuote:(id,b)=>{
      const q=getClientQuote(id,b),owner=HubDocuments.owner();
      const jobs=S.data.projects.filter(p=>p.client_id===q.clientId&&p.status!=='archived');
      dialog('Link estimate #'+q.number,`<label>Project<select name="job" required><option value="">Choose a project…</option>${jobs.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>`,async f=>{
        const job=S.data.projects.find(p=>p.id===f.job&&p.client_id===q.clientId&&p.status!=='archived');
        if(!job)throw Error('Choose a project for this client.');
        await HubDocuments.linkQuote(owner,q,job);
      },'Link estimate');
    },
    quickDocument:async(_,button)=>{
      const tab=button.dataset.billTab,owner=HubDocuments.owner();
      const center=button.closest('.ops-business-center')||openBusinessSection('opsEstimateImport');
      if(!center||!Object.hasOwn(HubDocuments.billingTabs,tab))throw Error('Open Billing to create a document.');
      center._fromOperations=true;
      center._openBill={tab,selected:null};
      center._step=flows.opsCRM.indexOf('opsEstimateImport');
      render(center);
      const workspace=center._child;
      await workspace._docReady;
      if(!workspace.isConnected||owner!==HubDocuments.owner()||workspace._billingTab!==tab)return;
      const create=workspace.querySelector('.estimate-bar :is([data-doc-action=newEstimate],[data-action=newChange],[data-compose-bill])');
      if(!create)throw Error('Could not start a new document. Check the Billing page.');
      create.click();
    },
    startClientEstimate:async id=>{
      const scope=HubDocuments.owner();
      if(!S.data.clients.some(c=>c.id===id))throw Error('Reopen the client before creating an estimate.');
      const el=openBusinessSection('opsEstimateImport')?._child;
      if(!el)throw Error('Open Business Center to create an estimate.');
      await el._docReady;
      if(!el.isConnected||scope!==HubDocuments.owner())return;
      if(el._billingTab!=='estimates')await HubDocuments.openBillingTab(el,'estimates');
      await HubEstimateBuilder.open(el,null,id);
    },
    clientProject:id=>{newProject(id);},
    clientStage:key=>{const [type,id]=key.split(':');actions.portalTool((type==='opsEstimates'?'opsEstimate':type)+':'+id);},
    projectDirectory:(id,b)=>{const host=b?.closest('[data-standalone-portal]');if(host)host.dataset.portalDirectory='true';const section=b.closest('.ops-root');
      if(section?._jobs)section._jobs.detail=false;
      expandedProject=null;portalFocus='overview';refresh();
      section?.querySelector('.jd-row[data-selected=true] [data-job-pick]')?.focus({preventScroll:true});},
    portalTool:(key,b)=>{
      const [type,id]=key.split(':');if(!S.data.projects.some(p=>p.id===id))return;
      const center=actions.openProject(id,b,type);
      if(type==='schedule')scheduleWalkthrough(id);
      return center;
    },
    portalBilling:(id,b)=>{portal.switchBilling(id,b);portalFocus=id;},
    portalJump:(id,b)=>{
      const root=b.closest('.pp-root');if(!root)return;
      portalFocus=id;portal.show(root,id);
      portal.reveal(root,id);
    },

    addKind:kind=>fieldForm({kind}),
    clientDirectory:()=>{expandedClient=null;refresh();},
    toggleClient:id=>{resetClientSections();expandedClient=expandedClient===id?null:id;refresh();},
    focusClient:id=>actions.editClient(id),
    openClient:id=>revealClient(id),
    projectPhotos:id=>{choose(id);const widget=window.OpsPopOut?.('opsAlbums'),target=widget?.querySelector('[data-ops-type=opsAlbums]');if(target?._photoState){target._photoState.filter='project:'+id;photoWorkspace.render(target);}},
    projectUpload:projectPhotoUpload,projectCamera:projectPhotoUpload,
    shareContact,saveContact:id=>{const c=S.data.clients.find(c=>c.id===id);if(!c)throw new Error('Client unavailable.');const file=contactFile(c);download(file,file.name);status('Open the downloaded contact to add it to your phone or contacts app.');},
    clientNote:(id,button)=>{const c=S.data.clients.find(c=>c.id===id);if(!c)throw new Error('Client unavailable.');const jobId=button.closest('.ops-command').querySelector('[data-client-note-project]')?.value;if(!S.data.projects.some(p=>p.id===jobId&&p.client_id===id))throw new Error('Choose a project for this note.');selected=jobId;newNote();},
    crewLogin:()=>{account();const heading=document.querySelector('.ops-dialog h2');if(heading)heading.textContent='Crew Login';},
    launchWidget:type=>window.OpsPopOut?.(type),
    openProject:(id,b,focus='overview')=>{
      const source=b?.closest('.ops-business-center');
      if(id&&id!==selected)choose(id);
      expandedProject=id||null;portalFocus=focus;
      const center=openBusinessSection('opsProjectWorkspace',source),child=center?._child;
      if(child){
        child.scrollTop=0;
        const root=child.querySelector('.jd-detail .pp-root');
        if(root&&root.dataset.projectContextId===id)portal.reveal(root,focus);
      }
      return center;
    },
    ...OpsSourceUI({S,dialog,esc,options,input,area,status,projectId:()=>selected,uploadDestination:()=>uploadDestination,refresh}),
    uploadCurrentProject:()=>{if(project()){uploadDestination=selected;refresh();}},
    assignPhoto:id=>dialog('Assign photo to project',`<p>This makes the photo available to the selected project’s team. It does not approve website publishing.</p><label>Destination project<select name="project" required><option value="">Choose a project</option>${options(S.data.projects.map(x=>[x.id,x.name]))}</select></label>`,async f=>{await S.assignPhoto(id,f.project);galleryView=f.project;status('Photo assigned to project.');},'Confirm assignment'),
    importPrototype:()=>{document.querySelector('.ops-dialog')?.close();dialog('Import Photo Management backup','<p>Import the original prototype backup into the local demo. Existing IDs are preserved. Public approval must be reviewed again. Duplicate IDs cancel the entire import without replacing your work.</p><label>PHR backup<input type="file" name="backup" accept=".json" required></label>',async f=>{const count=await OpsImportPrototype(f.backup);status(`Imported ${count.projects} projects and ${count.photos} photos locally.`);},'Import');},
    async demo(){await S.demo();document.querySelector('.ops-dialog')?.close();status('Local demo · saved in this browser only. Export backups before clearing browser data.');},
    async signout(){await S.signOut();document.querySelector('.ops-dialog')?.close();status('Signed out.');},reload:()=>S.reload(),selectProject:choose,
    editField:id=>fieldForm(S.data.field_items.find(x=>x.id===id)),editItem:id=>estimateItem(S.data.estimate_items.find(x=>x.id===id)),editPhoto:id=>photoEdit(S.data.photos.find(x=>x.id===id)),
    approvePhoto:id=>{const p=S.data.photos.find(x=>x.id===id);dialog(p.website_public?'Revoke website approval':'Approve for website','<p>Confirm this photo has permission for public use and contains no private information.</p>',()=>S.publication(p,!p.website_public),'Confirm');},
    scope:()=>{const e=estimate();dialog('Scope and assumptions',area('notes','Shared scope, exclusions, and qualifications',e.notes)+input('duration','Estimated duration',OpsWorkflow.duration(e.notes)?.label||'')+`<label class="ops-check"><input name="confirmed" type="checkbox" ${e.scope_confirmed?'checked':''}> The owner has confirmed the proposed scope and material assumptions.</label>`,f=>S.save('estimates',{...e,notes:OpsWorkflow.withDuration(f.notes,f.duration),scope_confirmed:f.confirmed==='on'}));},
    contact:()=>{const p=project(),c=S.data.clients.find(x=>x.id===p.client_id);if(!c)throw new Error('Only the project owner can edit client records.');const editor=dialog('Project and client details',input('name','Project name',p.name,'text',true)+input('address','Property address',p.address)+input('client_name','Client name',c.name,'text',true)+input('phone','Phone',c.phone,'tel')+input('email','Email',c.email,'email')+`<label>Stage<select name="status">${options(['lead','walkthrough','estimating','review','active','complete','archived'].map(x=>[x,stageNames[x]]),p.status)}</select></label>`,async f=>{const next={...c,name:f.client_name,phone:f.phone,email:f.email};checkClient(editor,next,c);await S.save('clients',next);await S.save('projects',{...p,name:f.name,address:f.address,status:f.status});});},
    team:id=>{
      const job=S.data.projects.find(p=>p.id===(id||selected));
      if(!job)throw Error('Open a project to assign an employee.');
      return dialog('Assign employee',`<p>${esc(job.name)}</p>`+input('email','Employee account email','','email',true)+`<label>Access<select name="role">${options([['field','Field — notes, photos, work plan'],['viewer','Viewer — read assigned project'],['estimator','Estimator — estimates and field records'],['manager','Manager — field records and estimates']])}</select></label><p>The employee must already have a registered account. Assignment does not send an invitation.</p>`,f=>S.members(job.id,f.email,f.role),'Assign employee');
    },
    backup:async()=>download(new Blob([JSON.stringify(await S.exportBackup())],{type:'application/json'}),'tagims-local-backup.json'),
    submit:()=>review('submit'),inspector:()=>review('inspector'),reviewer:()=>review('reviewer'),revise:()=>review('revise')
  };
  document.addEventListener('input',ev=>{if(!ev.target.matches('[data-thumbnail-size]'))return;thumbnailSize=Math.max(80,Math.min(320,Number(ev.target.value)||160));document.documentElement.style.setProperty('--ops-thumbnail-size',`${thumbnailSize}px`);document.querySelectorAll('[data-thumbnail-size]').forEach(input=>input.value=thumbnailSize);document.querySelectorAll('[data-thumbnail-value]').forEach(output=>output.textContent=`${thumbnailSize}px`);});
  document.addEventListener('click',ev=>{if(ev.target.closest('.ops-client-active'))return;if(ev.target.closest('summary [data-action],summary [data-client-grab]')){ev.preventDefault();return;}const p=ev.target.closest('[data-project-expand]'),c=ev.target.closest('[data-client-expand]');if(p){ev.preventDefault();actions.openProject(p.dataset.projectExpand,p);}if(c){ev.preventDefault();resetClientSections();expandedClient=expandedClient===c.dataset.clientExpand?null:c.dataset.clientExpand;refresh();}});
  document.addEventListener('input',ev=>{const field=ev.target;if(!field.matches('input[name="phone"]'))return;let digits=field.value.replace(/\D/g,''),before=field.value.slice(0,field.selectionStart??field.value.length).replace(/\D/g,'').length;if(digits.length===11&&digits[0]==='1'){digits=digits.slice(1);before=Math.max(0,before-1);}digits=digits.slice(0,10);const formatted=phoneDisplay(digits);field.value=formatted;let cursor=0,count=0;while(cursor<formatted.length&&count<before){if(/\d/.test(formatted[cursor]))count++;cursor++;}if(before===0&&formatted.startsWith('('))cursor=1;try{field.setSelectionRange(cursor,cursor);}catch{}});
  document.addEventListener('input',ev=>{const f=ev.target.closest('form[data-record-form]');if(f){
      f.dataset.dirty='true';
      if(f.matches('.profile-pad'))noteDrafts.set(noteKey(f.dataset.recordId),f.elements.notes.value);
    }});
  document.addEventListener('submit',async ev=>{const f=ev.target;if(!f.matches('[data-record-form]'))return;ev.preventDefault();const b=f.querySelector('[type=submit]');if(b.disabled)return;b.disabled=true;try{
    const types={project:['projects',['name','address','status']],client:['clients',['name','phone','email','address','notes']],field:['field_items',['title','details','due_date']],note:['walkthroughs',['notes']],projectNotes:['walkthroughs',['notes']]};
    const [table,allowed]=types[f.dataset.recordForm]||[];if(!table)throw new Error('Unknown form.');const recordId=f.dataset.recordForm==='projectNotes'&&S.mode==='demo'?'project-notes:'+f.dataset.recordId:f.dataset.recordId;let record=S.data[table].find(r=>r.id===recordId);if(!record&&f.dataset.recordForm!=='projectNotes')throw new Error('Record no longer available.');const fields=Object.fromEntries([...new FormData(f)].filter(([k])=>allowed.includes(k)));
    for(const name of ['name','title','notes'])if(name in fields&&!(table==='clients'&&name==='notes')&&f.dataset.recordForm!=='projectNotes')fields[name]=D.required(fields[name],name);
    for(const name of ['next_action_due','due_date'])if(name in fields)fields[name]=fields[name]||null;
    if(table==='field_items'&&record.kind==='document')fields.details=D.safeLink(fields.details);
    await S.save(table,{...(record||{}),...(!record&&f.dataset.recordForm==='projectNotes'?{id:recordId,project_id:f.dataset.recordId}:{}),...fields});
    if(f.dataset.recordForm==='client'&&f.dataset.formKey==='notes')noteDrafts.delete(noteKey(f.dataset.recordId));
    const key=f.dataset.recordId+':'+f.dataset.formKey;for(const root of roots){root._drafts?.delete(key);for(const form of root.querySelectorAll('form[data-record-form]'))if(form.dataset.recordId+':'+form.dataset.formKey===key)delete form.dataset.dirty;}
    refresh();status('Record saved.');
  }catch(e){const form=[...document.querySelectorAll('form[data-record-form]')].find(x=>x.dataset.recordId===f.dataset.recordId&&x.dataset.formKey===f.dataset.formKey)||f;form.dataset.dirty='true';form.querySelector('[role=alert]').textContent=e.message;}finally{b.disabled=false;}});

  document.addEventListener('change',ev=>{if(ev.target.matches('[data-thumbnail-size]')){try{localStorage.setItem('tagims-ops-thumbnail-size',String(thumbnailSize));}catch{}}});
  document.addEventListener('click',ev=>{document.querySelectorAll('.ops-photo-settings[open]').forEach(menu=>{if(!menu.contains(ev.target)||ev.target.closest('[data-action]'))menu.open=false;});});
  document.addEventListener('keydown',ev=>{if(ev.key==='Escape'){document.querySelectorAll('.ops-photo-settings[open]').forEach(menu=>{menu.open=false;menu.querySelector('summary').focus();});}});
  document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-action]');if(!b||!b.closest('.ops-root,.ops-dialog'))return;try{const context=b.closest('[data-project-context-id]');if(context){selected=context.dataset.projectContextId;localStorage.setItem('tagims-ops-project',selected);}await actions[b.dataset.action]?.(b.dataset.id,b);}catch(e){status(e.message,true);}});
  document.addEventListener('click',ev=>{const b=ev.target.closest('[data-step],[data-popout]');if(!b||!b.closest('.ops-root'))return;const root=b.closest('.ops-root');if(b.dataset.popout){remember(root);const widget=window.OpsPopOut?.(b.dataset.popout),target=widget?.querySelector('.ops-root');if(target&&root._child){target._step=root._child._step;target._memory=structuredClone(root._child._memory||{});render(target);}return;}
    const previous=root._step,main=root.dataset.opsType==='opsCRM';
    if(main&&Number(b.dataset.step)===previous)return;
    root._step=Number(b.dataset.step);if(isClientView(flows[root.dataset.opsType]?.[root._step])){resetClientSections();expandedClient=null;}root._closeBusinessMenu?.();render(root);
    if(previous!==root._step)glide(workspacePanels(root),Math.sign(root._step-previous),main);
  });
  document.addEventListener('change',ev=>{const t=ev.target;if(t.matches('[data-portal-canonical-project]'))actions.openProject(t.value,t);if(t.matches('[data-photo-select]')){t.checked?selectedPhotos.add(t.dataset.photoSelect):selectedPhotos.delete(t.dataset.photoSelect);refresh();}if(t.matches('[data-photo-all]')){t.closest('.ops-root').querySelectorAll('[data-photo-select]').forEach(c=>t.checked?selectedPhotos.add(c.dataset.photoSelect):selectedPhotos.delete(c.dataset.photoSelect));refresh();}if(t.matches('[data-upload-destination]'))uploadDestination=t.value;if(t.matches('[data-gallery-view]')){selectedPhotos.clear();galleryView=t.value;refresh();}});
  document.addEventListener('change',async ev=>{const t=ev.target;try{if(t.matches('[data-project]'))choose(t.value);if(t.matches('[data-complete]')){const x=S.data.field_items.find(x=>x.id===t.dataset.complete);await S.save('field_items',{...x,status:t.checked?'done':'open'});}if(t.matches('[data-upload]')){if(busy)throw new Error('Wait for the current upload to finish.');busy=true;const id=uploadDestination||null,files=Array.from(t.files);let saved=0;const failures=[];for(const file of files){status(`Saving ${file.name}…`);try{await S.upload(id,file);saved++;}catch(e){failures.push(file.name+': '+e.message);}}status(`${saved} photo(s) saved ${S.mode==='cloud'?'to shared storage':'on this browser'}.${failures.length?' Failed: '+failures.join('; '):''}`,failures.length>0);if(!failures.length)t.value='';busy=false;}}catch(e){busy=false;status(e.message,true);refresh();}});
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-client-view],[data-restore-client]');
    if(!trigger)return;
    const child=trigger.closest('.ops-root'),parent=child?.parentElement?.closest('[data-ops-type="opsProcessing"]');
    if(!child)return;
    const memory=parent?(parent._memory??={}):child;
    let view=trigger.dataset.clientView;
    const id=trigger.dataset.restoreClient;
    if(id){
      if(!visibleClients('opsArchivedClients').some(c=>c.id===id))return;
      try{localStorage.setItem(clientActivityKey(),JSON.stringify({...clientActivity(),[id]:true}));}
      catch(e){status('Could not restore the client. '+e.message,true);return;}
      view='opsClients';memory.opsClients={id,search:'',tab:'projects'};
    }else if(view==='opsArchivedClients'){
      if(child.dataset.opsType===view)view=parent?memory.archiveBack:child._archiveBack;
      else if(parent)memory.archiveBack=child.dataset.opsType;
      else child._archiveBack=child.dataset.opsType;
      view=view||'opsClients';
    }
    const step=flows.opsProcessing.indexOf(view);
    if(step<0||child.dataset.opsType===view)return;
    resetClientSections();expandedClient=id||null;
    const direction=Math.sign(step-flows.opsProcessing.indexOf(child.dataset.opsType));
    if(parent){parent._step=step;render(parent);}
    else{child.dataset.opsType=view;child._query='';render(child);}
    const current=parent?._child||child;
    glide([current.querySelector('.bc-people'),current.querySelector('.bc-profile')],direction);
    if(id){desk.updateOverviews();status('Client restored to Active.');}
  });
  document.addEventListener('change',ev=>{const input=ev.target.closest('[data-client-active]');if(!input)return;try{const flags=clientActivity();flags[input.dataset.clientActive]=input.checked;localStorage.setItem(clientActivityKey(),JSON.stringify(flags));const id=input.dataset.clientActive;refresh();document.querySelector(`[data-client-active="${CSS.escape(id)}"]`)?.focus();status('Client activity saved on this browser.');}catch(error){input.checked=!input.checked;status(error.message,true);}});
  document.addEventListener('change',ev=>{const input=ev.target.closest('[data-client-lead]');if(!input)return;try{const flags=clientLeads();flags[input.dataset.clientLead]=input.checked;localStorage.setItem(clientLeadKey(),JSON.stringify(flags));const id=input.dataset.clientLead;refresh();document.querySelector(`[data-client-lead="${CSS.escape(id)}"]`)?.focus();status('Client lead status saved on this browser.');}catch(error){input.checked=!input.checked;status(error.message,true);}});
  addEventListener('storage',event=>{if(event.key===clientActivityKey()||event.key===clientLeadKey())refresh();});
  const renderers=Object.fromEntries(Object.keys(labels).map(type=>[type,()=>{const el=document.createElement('div');el.className='ops-root hub-data-widget';el.dataset.opsType=type;roots.add(el);render(el);return el;}]));
  const standaloneProjectPortal=()=>{const el=document.createElement('div');el.className='ops-root hub-data-widget';el.dataset.opsType='opsProjectWorkspace';el.dataset.standalonePortal='true';roots.add(el);render(el);return el;};
  window.addEventListener('ops-note-received',()=>{for(const el of roots)if(el.dataset.opsType==='opsEstimates')el._step=1;refresh();});
  window.addEventListener('ops-project-order',refresh);
  function reorderClient(id,target){const ids=orderedClients().map(c=>c.id),from=ids.indexOf(id),to=ids.indexOf(target);if(from<0||to<0||from===to)return;ids.splice(to,0,...ids.splice(from,1));localStorage.setItem(clientOrderKey(),JSON.stringify(ids));refresh();status('Client order saved on this browser.');}
  let leadMoving=false;
  async function moveLead(id,stage){
    if(leadMoving)return;const p=S.data.projects.find(p=>p.id===id);if(!p||p.status===stage)return;
    if(!['lead','walkthrough','estimating','review'].includes(stage)){status('Use the project approval / completion flow for this stage. Dragging cannot record client approval.',true);return;}
    leadMoving=true;try{await S.save('projects',{...p,status:stage});choose(id);
      if(stage==='estimating'||stage==='review'){const latest=estimate();actions.clientStage((stage==='review'&&latest?'opsReview':'opsEstimates')+':'+id);if(!latest)newEstimate(id);}
      else if(stage==='walkthrough')scheduleWalkthrough(id);
      status('Stage updated. Continue the client process.');
    }catch(e){status(e.message,true);}finally{leadMoving=false;}
  }
  function recordDrag(sourceAttr,targetAttr,commit){let drag=null,suppressClick=false;
    const clear=()=>{document.querySelectorAll('.ops-record-drop-target').forEach(e=>e.classList.remove('ops-record-drop-target'));drag=null;};
    document.addEventListener('pointerdown',e=>{const b=e.target.closest('['+sourceAttr+']');if(!b||e.button!==0)return;e.stopPropagation();b.setPointerCapture(e.pointerId);drag={id:b.getAttribute(sourceAttr),pointer:e.pointerId,root:b.closest('.ops-root'),x:e.clientX,y:e.clientY,moved:false,target:null};},true);
    document.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5&&!drag.moved)return;drag.moved=true;e.preventDefault();e.stopPropagation();const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('['+targetAttr+']');document.querySelectorAll('.ops-record-drop-target').forEach(e=>e.classList.remove('ops-record-drop-target'));drag.target=target?.closest('.ops-root')===drag.root?target.getAttribute(targetAttr):null;if(drag.target)target.classList.add('ops-record-drop-target');let scroller=drag.root;while(scroller.parentElement&&getComputedStyle(scroller).overflowY==='visible')scroller=scroller.parentElement;const box=scroller.getBoundingClientRect();if(e.clientY>box.bottom-40)scroller.scrollTop+=18;if(e.clientY<box.top+40)scroller.scrollTop-=18;},{capture:true,passive:false});
    document.addEventListener('pointerup',e=>{if(!drag||drag.pointer!==e.pointerId)return;const d=drag;clear();if(d.moved){suppressClick=true;setTimeout(()=>suppressClick=false,0);e.preventDefault();e.stopPropagation();if(d.target)Promise.resolve().then(()=>commit(d.id,d.target)).catch(err=>status(err.message,true));}},true);
    document.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
    document.addEventListener('pointercancel',clear);document.addEventListener('keydown',e=>{if(e.key==='Escape')clear();});
  }
  recordDrag('data-client-grab','data-client-record',reorderClient);
  recordDrag('data-lead-drag','data-lead-stage',moveLead);
  document.addEventListener('keydown',e=>{const b=e.target.closest('[data-client-grab]');if(b&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const ids=orderedClients().map(c=>c.id),index=ids.indexOf(b.dataset.clientGrab),target=ids[index+(e.key==='ArrowUp'?-1:1)];if(target)try{reorderClient(b.dataset.clientGrab,target);}catch(err){status(err.message,true);}}});
  document.addEventListener('click',event=>{
    for(const menu of document.querySelectorAll('.jd-more[open]')){
      if(!menu.contains(event.target)||event.target.closest('button,a'))menu.open=false;
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    for(const menu of document.querySelectorAll('.jd-more[open]')){
      menu.open=false;menu.querySelector('summary')?.focus();
    }
  });
  window.addEventListener('hub-project-billing-totals',refresh);
  window.addEventListener('hub-message-status',desk.updateOverviews);
  // The layout owns the outer Hub page. Keep navigation within it local to this
  // tab, with no form data, dialogs, actions or records in the snapshot.
  const resumeView=(()=>{
    const key='tagims:hub-view:v1';
    const panes=['.ops-scroller','.task-items','.op-agenda-items','.cal-hours','.check-list',
      '.jd-list','.jd-detail','.pr-tabs','.bc-people','.bc-profile','.estimate-list','.estimate-focus'];
    const details=['.pr-checks','.fd-overview-detail-section'];
    const text=value=>typeof value==='string'?value.slice(0,256):'';
    const offset=value=>Number.isFinite(value)&&value>=0?value:0;
    const activePage=()=>document.querySelector('.hub-page[data-active=true]');
    let owner,pending,timer,ready=false;
    const positions=new WeakMap();
    function eachPane(center,visit){
      visit('center',center);
      visit('section',center._child);
      if(center._child._child)visit('directory',center._child._child);
      for(const selector of panes){
        const pane=center.querySelector(selector);
        if(pane)visit(selector,pane);
      }
    }
    function snapshot(center){
      const child=center._child,leaf=child._child;
      const view={widget:center.closest('.widget').id,type:child.dataset.opsType,sub:leaf?.dataset.opsType,scroll:{},open:{}};
      const jobs=child._jobs;
      if(jobs){
        Object.assign(view,{id:jobs.id,filter:jobs.filter,query:jobs.query,detail:jobs.detail});
        const section=child.querySelector('[data-pp-section]:not([hidden])');
        view.tab=child.querySelector('.pr-tabs [aria-selected=true]')?.dataset.id||section?.dataset.ppSection;
        view.stretched=!!section?.style.minHeight;
      }else if(view.type==='opsProcessing'){
        view.id=leaf?.querySelector('.bc-profile')?.dataset.profile;
        view.query=leaf?._query;
      }else if(view.type==='opsEstimateImport'){
        const doc=child._docView;
        Object.assign(view,{tab:child._billingTab,id:doc?.selected,filter:doc?.filter,query:doc?.search});
      }else if(view.type==='opsToday'){
        Object.assign(view,{day:child._workDay,mode:child._calendarMode,calendar:child._calendarView,list:child._workList});
      }
      eachPane(center,(name,el)=>{
        // On phones the browser can insert a scrollbar and reflow the
        // document during pagehide. Keep the last visible coordinates.
        const last=positions.get(el);
        view.scroll[name]=last&&last.width!==el.clientWidth?last.xy:[el.scrollLeft,el.scrollTop];
      });
      for(const selector of details){
        const el=center.querySelector(selector);
        if(el)view.open[selector]=el.open;
      }
      return view;
    }
    function save(){
      clearTimeout(timer);
      if(!ready||pending||loadingRecords||loadFailed||owner==='device'||owner!==HubDocuments.owner())return;
      const page=activePage();
      if(!page||page.closest('#hubWorkspace')?.inert)return;
      const focused=page.querySelector('.widget.focused');
      const centers=[...roots].filter(el=>el.dataset.opsType==='opsCRM'&&el._child&&page.contains(el));
      const state={owner,page:page.dataset.pageId,focus:focused?.id,content:focused?.dataset.contentType,views:centers.map(snapshot)};
      try{sessionStorage.setItem(key,JSON.stringify(state));}catch{}
    }
    function queue(event){
      if(!ready||pending||loadingRecords||owner==='device')return;
      const el=event.target;
      if(event.type==='scroll'&&!document.hidden&&el instanceof Element){
        positions.set(el,{width:el.clientWidth,xy:[el.scrollLeft,el.scrollTop]});
      }
      clearTimeout(timer);timer=setTimeout(save,300);
    }
    function seed(center,view){
      const {type,sub,tab,id,filter}=view,query=text(view.query);
      const step=flows.opsCRM.indexOf(type);
      if(step<0)return;
      center._step=step;
      const memory=center._memory={};
      center._rememberOwner=owner;
      if(type==='opsProjectWorkspace'){
        const job=S.data.projects.find(p=>p.id===id);
        portalFocus='overview';
        if(id&&!job)return;
        center._lastJobs={identity:S.mode+':'+(S.user?.id||''),id:job?.id,detail:view.detail===true,
          filter:Object.hasOwn(jobFilters,filter)||filter==='archived'?filter:'all',query};
        if(job){
          selected=job.id;
          if(['estimates','materials','invoices','changes','payments','receipts','photos','notes'].includes(tab)||
            (tab==='report'&&(S.mode==='demo'||job.owner_id===S.user?.id)))portalFocus=tab;
        }
      }else if(type==='opsProcessing'&&flows.opsProcessing.includes(sub)){
        const client=S.data.clients.find(c=>c.id===id);
        memory[type]={step:flows.opsProcessing.indexOf(sub),memory:{[sub]:{id:client?.id,search:id&&!client?'':query}}};
      }else if(type==='opsEstimateImport'&&Object.hasOwn(HubDocuments.billingTabs,tab)){
        const filters=['Drafts','Pending','Approved','Declined','Unpaid','Overdue','Paid','Closed'];
        center._openBill={tab,selected:text(id),filter:filters.includes(filter)?filter:'all',search:query};
      }else if(type==='opsPhotoCenter'&&flows.opsPhotoCenter.includes(sub)){
        memory[type]={step:flows.opsPhotoCenter.indexOf(sub)};
      }else if(type==='opsToday'){
        const state=memory[type]={};
        if(/^\d{4}-\d\d-\d\d$/.test(text(view.day))&&Number.isFinite(Date.parse(view.day)))state.day=view.day;
        if(['month','week','day'].includes(view.mode))state.mode=view.mode;
        if(['schedule','time'].includes(view.calendar))state.calendar=view.calendar;
        if(['bills','due','leads','missing','work','collections'].includes(view.list))state.list=view.list;
      }
    }
    function position(center,view){
      const child=center._child;
      if(child?.dataset.opsType!==view.type)return;
      if(child._jobs&&child._jobs.id!==(view.id||null))return;
      if(view.type==='opsProcessing'&&view.id!==child.querySelector('.bc-profile')?.dataset.profile)return;
      if(view.type==='opsEstimateImport'&&view.id!==child._docView?.selected)return;
      for(const selector of details){
        const el=center.querySelector(selector),open=view.open?.[selector];
        if(el&&typeof open==='boolean'&&el.open!==open)el.open=open;
      }
      if(view.stretched===true){
        const pane=child.querySelector('.jd-detail'),section=pane?.querySelector('[data-pp-section]:not([hidden])');
        const tabs=pane?.querySelector('.pr-tabs');
        if(section&&tabs)section.style.minHeight=Math.max(0,pane.clientHeight-tabs.offsetHeight)+'px';
      }
      eachPane(center,(name,el)=>{
        const xy=view.scroll?.[name];
        if(Array.isArray(xy))el.scrollTo({left:offset(xy[0]),top:offset(xy[1]),behavior:'instant'});
      });
    }
    function restore(){
      if(!pending||owner!==HubDocuments.owner())return;
      const page=activePage();
      if(!page||page.dataset.pageId!==pending.page||page.closest('#hubWorkspace')?.inert)return;
      const widget=pending.focus&&document.getElementById(pending.focus);
      if(widget&&page.contains(widget)&&widget.matches('.widget:not([hidden])')&&widget.dataset.contentType===pending.content){
        window.setWidgetFocus?.(widget,true);
      }
      for(const center of roots){
        if(center.dataset.opsType!=='opsCRM'||!page.contains(center))continue;
        const id=center.closest('.widget').id,view=pending.views.find(v=>v?.widget===id);
        if(!view)continue;
        if(!pending.applied.has(center)){
          pending.applied.add(center);
          dispose(center._child);center._child=null;
          seed(center,view);
          render(center);
        }
        position(center,view);
      }
    }
    function cancel(){pending?.observer?.disconnect();pending=null;}
    function accountChanged(){
      const next=HubDocuments.owner();
      if(!ready||owner===next)return;
      owner=next;cancel();
      try{sessionStorage.removeItem(key);}catch{}
      expandedProject=expandedClient=null;portalFocus='overview';
      for(const el of roots)if(el.dataset.opsType==='opsCRM'){
        el._step=0;delete el._lastJobs;delete el._openBill;
      }
    }
    function start(){
      if(ready)return;
      ready=true;owner=HubDocuments.owner();
      let saved;
      try{saved=JSON.parse(sessionStorage.getItem(key));}catch{}
      if(owner==='device'||saved?.owner!==owner||!Array.isArray(saved.views))return;
      pending={...saved,applied:new WeakSet()};
      // Let the workspace finish mounting. Billing, calendars and images can
      // change heights after the first paint. User input always takes priority.
      const workspace=document.getElementById('hubWorkspace');
      function mounted(){
        if(!pending||workspace?.inert)return;
        pending.observer?.disconnect();
        requestAnimationFrame(restore);
        for(const delay of [100,350,800,1500])setTimeout(restore,delay);
        setTimeout(cancel,1600);
      }
      if(workspace?.inert){
        pending.observer=new MutationObserver(mounted);
        pending.observer.observe(workspace,{attributes:true,attributeFilter:['inert']});
      }else mounted();
    }
    window.addEventListener('pagehide',save);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
    for(const name of ['pointerdown','wheel','keydown'])document.addEventListener(name,cancel,{capture:true,passive:true});
    for(const name of ['click','input','change','scroll','toggle','hub-pages-changed'])document.addEventListener(name,queue,{capture:true,passive:true});
    return {start,accountChanged};
  })();

  async function restoreRecords(retry){
    loadingRecords=true;loadFailed=false;refresh();
    try{await (retry?S.reload():S.restore());}
    catch(e){if(loadingRecords){loadFailed=true;status(e.message,true);}}
    finally{if(loadingRecords){loadingRecords=false;if(!loadFailed)resumeView.start();refresh();}}
  }
  document.addEventListener('ops-figures-saved',event=>{
    const view=event.target,id=view.dataset.financeView,root=view.closest('.pr-project');
    const job=S.data.projects.find(p=>p.id===id);
    if(!root||!job)return;
    const report=root.querySelector('[data-billing-panel=report]');
    if(report&&['total','source'].includes(event.detail))report.innerHTML=desk.projectPanel(job);
    desk.updateOverviews();
    desk.syncForecasts();
  });
  const widgetPriority=widgetGroups.flatMap(([,types])=>types);
  window.OpsWidgets={refresh,projectTotals:ledger.totals,groups:widgetGroups,labels:{...Object.fromEntries(widgetPriority.filter(t=>!['opsProjects','opsProjectWorkspace'].includes(t)).map(t=>[t,labels[t]])),opsPipeline:labels.opsPipeline,opsCalendar:labels.opsCalendar},renderers,standaloneProjectPortal,openBusinessSection,showSection:(el,type)=>{el._step=Math.max(0,flows.opsCRM.indexOf(['opsCalendar','opsPipeline'].includes(type)?'opsProjectWorkspace':type));render(el);},account,openProject:(id,tool='overview')=>actions.portalTool(tool+':'+id),start(){S.on(()=>{if(!loadingRecords){resumeView.accountChanged();loadFailed=false;refresh();}});restoreRecords(false);}};
})();
