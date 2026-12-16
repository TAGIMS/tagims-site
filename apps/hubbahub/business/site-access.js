/* Owner tools for the development website portals; never stores passwords. */
window.OpsSiteAccess={mount({projectId}={}){
 const S=OpsStore,el=document.createElement('section');el.className='ops-site-access';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const owned=S.data.projects.filter(p=>p.owner_id===S.user?.id),projects=S.mode==='demo'?S.data.projects:owned;
 let chosen=projects.find(p=>p.id===projectId)?.id||projects[0]?.id,record={accounts:[],access:[],documents:[]},busy=false;
 const status=(message,error=false)=>{const out=el.querySelector('[data-access-status]');if(out){out.textContent=message;out.style.color=error?'var(--bc-warn)':'';}};
 let role='client',generation=0,loaded=false;
 const roleName=()=>role==='client'?'Client':'Crew';
 const accountOptions=()=>record.accounts.map(a=>`<option value="${esc(a.user_id)}">${esc(a.display_name)} · ${esc(a.username)}</option>`).join('');
 function draw(){
  el.innerHTML=`<div class="op-lead"><h2>Portals</h2>
    <label>Project<select data-access-project ${projects.length?'':'disabled'}>${projects.map(p=>`<option value="${esc(p.id)}" ${p.id===chosen?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <div class="op-roles" role="group" aria-label="Manage portal">
      <button type="button" data-access-tab="client" aria-pressed="${role==='client'}">Client portal</button>
      <button type="button" data-access-tab="crew" aria-pressed="${role==='crew'}">Crew portal</button>
    </div>
    <p data-access-status role="status"></p><div data-access-content></div>`;
  if(!chosen){status('Choose or create a project you own first.');return;}
  if(S.mode!=='cloud'){status('Sign in to the shared workspace to manage '+roleName().toLowerCase()+' accounts and shared documents.');return;}
  const content=el.querySelector('[data-access-content]');
  content.innerHTML='<button type="button" data-access-refresh>Refresh</button>';
  if(!loaded){status('Loading project access…');return;}
  const access=record.access.filter(a=>a.role===role);
  const docs=record.documents.filter(d=>d.audience===role||d.audience==='both');
  content.innerHTML=`<div class="op-lead"><h3>${roleName()} access</h3><button type="button" data-access-refresh>Refresh</button></div>
    ${access.map(a=>{
      const person=record.accounts.find(p=>p.user_id===a.user_id);
      return `<div class="op-access-line"><strong>${esc(person?.display_name||'Account')}</strong><span>${a.active?'Active':'Disabled'}</span>
        <button type="button" data-access-user="${esc(a.user_id)}" data-access-role="${role}" data-access-active="${!a.active}">${a.active?'Disable':'Enable'}</button></div>`;
    }).join('')||'<p>No '+roleName().toLowerCase()+' accounts assigned to this project.</p>'}
    <details><summary>Create a ${roleName().toLowerCase()} account</summary>
      <form data-access-create>
        <label>Name<input name="name" required maxlength="120"></label>
        <label>Username<input name="username" required pattern="[a-z0-9][a-z0-9._\\-]{2,63}" maxlength="64" autocapitalize="none" autocomplete="off"></label>
        <input type="hidden" name="role" value="${role}">
        <label>Initial password<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label>
        <button>Create and assign</button>
      </form>
    </details>
    <details><summary>Assign an existing account</summary>
      <form data-access-assign>
        <label>Account<select name="userId" required><option value="">Choose account</option>${accountOptions()}</select></label>
        <input type="hidden" name="role" value="${role}"><button>Assign to ${roleName().toLowerCase()} portal</button>
      </form>
    </details>
    <details><summary>Reset an account password</summary>
      <form data-access-reset>
        <label>Account<select name="userId" required><option value="">Choose account</option>${accountOptions()}</select></label>
        <label>New password<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label>
        <button>Reset password</button>
      </form>
    </details>
    <h3>Shared documents</h3>
    ${docs.map(d=>`<div class="op-access-line"><strong>${esc(d.title)}</strong><span>${d.audience==='both'?'Both portals · ':''}${d.shared?'Shared':'Hidden'}</span>
      <button type="button" data-access-document="${esc(d.id)}" data-access-shared="${!d.shared}">${d.shared?'Stop sharing':'Share'}</button></div>`).join('')||'<p>No documents for this portal.</p>'}
    <details><summary>Share a PDF</summary>
      <form data-access-upload>
        <label>Title<input name="title" required maxlength="160"></label>
        <label>Visible to<select name="audience"><option value="${role}">${roleName()} portal</option><option value="both">Both portals</option></select></label>
        <label>PDF up to 10 MB<input name="file" type="file" accept="application/pdf,.pdf" required></label>
        <button>Upload and share</button>
      </form>
    </details>`;
 }
 async function reload(){
  if(!chosen||S.mode!=='cloud')return;
  const request=++generation;
  try{
    const result=await S.portalRequest({action:'manage',projectId:chosen});
    if(request!==generation||!el.isConnected)return;
    record=result;loaded=true;draw();return true;
  }catch(error){
    if(request===generation){loaded=false;draw();status('Could not load portal access. '+error.message,true);}
    return false;
  }
 }
 el.addEventListener('change',event=>{
   if(!event.target.matches('[data-access-project]'))return;
   if(busy){event.target.value=chosen;return;}
   chosen=event.target.value;loaded=false;record={accounts:[],access:[],documents:[]};draw();void reload();
 });
 el.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!loaded)return;const projectId=chosen;const form=event.target,fields=new FormData(form);let body;
  if(form.matches('[data-access-create]'))body={action:'createAccount',name:fields.get('name'),username:fields.get('username'),password:fields.get('password'),role:fields.get('role')};
  else if(form.matches('[data-access-assign]'))body={action:'assign',userId:fields.get('userId'),role:fields.get('role'),active:true};
  else if(form.matches('[data-access-reset]'))body={action:'resetPassword',userId:fields.get('userId'),password:fields.get('password')};
  else if(form.matches('[data-access-upload]')){
   const file=fields.get('file');if(!file?.size||file.size>10485760){status('Choose a PDF of 10 MB or less.',true);return;}
   const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));body={action:'upload',title:fields.get('title'),audience:fields.get('audience'),pdf:btoa(binary)};
  }
  if(!body||busy||projectId!==chosen||!el.isConnected)return;busy=true;const button=form.querySelector('button');button.disabled=true;status('Saving…');
  try{await S.portalRequest({...body,projectId:chosen});form.reset();if(await reload())status(body.action==='upload'?'Shared. The website portal will update automatically.':'Account access saved.');}catch(error){status(error.message,true);}finally{if(body.password)body.password='';busy=false;button.disabled=false;}
 });
 el.addEventListener('click',async event=>{
  const b=event.target.closest('button');if(!b||busy)return;
  if(b.dataset.accessTab){
    if(role!==b.dataset.accessTab){role=b.dataset.accessTab;draw();if(!loaded)void reload();}
    return;
  }
  if(b.hasAttribute('data-access-refresh')){await reload();return;}
  let body;if(b.dataset.accessUser)body={action:'assign',userId:b.dataset.accessUser,role:b.dataset.accessRole,active:b.dataset.accessActive==='true'};
  if(b.dataset.accessDocument)body={action:'sharing',documentId:b.dataset.accessDocument,shared:b.dataset.accessShared==='true'};
  if(body){busy=true;b.disabled=true;try{await S.portalRequest({...body,projectId:chosen});if(await reload())status('Saved.');}catch(error){status(error.message,true);}finally{busy=false;b.disabled=false;}}
 });
 draw();queueMicrotask(()=>void reload());return el;
}};
