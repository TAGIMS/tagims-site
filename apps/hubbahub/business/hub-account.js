// One account window for the canvas, Settings and the layout library.
// Identity, token renewal and layout restoration stay in the native Hub store.
(() => {
  'use strict';
  const S=window.OpsStore, W=window.OpsWidgets, footer=document.getElementById('ops-account');
  if(!S||S.isEnVitro||!W||!footer)return;
  const owner=()=>S.mode==='cloud'&&!S.user?.is_anonymous?S.user?.id:null;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const glyphs={
    person:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
    eye:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    hide:'<path d="m3 3 18 18M9 5q7-2 13 7l-3 4M6 7l-4 5q6 9 14 6m-6-8a3 3 0 0 0 4 4"/>',
    arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
    exit:'<path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5"/>',
    dot:'<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="11" ry="6" transform="rotate(-35 12 12)"/><ellipse cx="12" cy="12" rx="11" ry="6" transform="rotate(35 12 12)"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 5V3H3v13h2"/>',
    back:'<path d="M20 12H4m7 7-7-7 7-7"/>',refresh:'<path d="M20 10a8 8 0 1 0-1 7M15 10h5V5"/>',
    hub:'<rect x="3" y="3" width="8" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/><rect x="14" y="11" width="7" height="10" rx="2"/>'
  };
  const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[n]}</svg>`;
  const scene=`<svg class="ha-bay" viewBox="0 0 450 120" aria-hidden="true" preserveAspectRatio="xMaxYMax slice">
    <circle cx="351" cy="78" r="17" fill="#ffedbc"/>
    <path fill="#2c6b7c" d="M0 74Q55 79 124 92T244 93Q283 77 331 91L450 87V120H0Z"/>
    <path fill="#568d98" d="M246 95H450V120H216Z"/>
    <path stroke="#ffdfae" stroke-width="1.6" stroke-linecap="round" d="M329 97h31m5 0h4m-32 4h29m-44 4h18m7 0h10m5 0h13m-44 4h18m-3 5h11" opacity=".8"/>
    <path fill="#103d50" d="M0 76Q98 102 168 90T312 99L207 120H0M450 73Q419 85 376 91L370 96L450 99"/>
    <path fill="#062633" d="M0 91Q76 84 169 106Q219 112 269 111L293 120H0M450 94L360 120H450Z"/>
    <g transform="translate(403 92) rotate(10) scale(.74)" fill="#092c3c"><path d="M-3 2Q0-27-10-50Q5-31 3 2M-9-48Q-29-62-39-43Q-21-52-9-48Q-34-44-31-26Q-24-40-9-48L-10-34L-7-48Q8-49 12-31Q17-46-6-50Q11-59 25-48Q17-63-8-52Q-4-67 5-68Q-8-70-10-53Q-23-72-35-61Q-19-61-9-48Z"/></g>
    <g fill="none" stroke="#183e52" stroke-width="1.6" stroke-linecap="round"><path d="M284 55q5-1 8 3 3-6 9-6m4-10q4 0 6 3 2-4 6-4"/></g>
  </svg>`;
  const launch=document.createElement('button');
  launch.id='hub-account-open';launch.type='button';launch.setAttribute('aria-haspopup','dialog');
  document.body.append(launch);
  let view=null,last=owner(),mode=S.mode;
  const date=value=>value?new Date(value).toLocaleString([],{dateStyle:'medium',timeStyle:'short'}):'';
  const names={clients:'Clients',schedule:'Schedule',tasks:'To-do list',gameplan:'Game plan',access:'EnVitro access',
    projects:'Projects',leads:'Leads',visits:'Walk-throughs',notes:'Project notes',field:'Field lists',estimates:'Estimate status',billing:'Billing',overview:'Financial Overview',forecast:'Business forecast',
    walkthroughs:'Project notes',estimate_items:'Estimate items',photos:'Photos',pipeline_entries:'Pipeline',field_items:'Field lists',project_members:'Project team',preferences:'Operations',financials:'Financial Overview'};
  // A cloud sign-in alone is insufficient. Check only on Operations and discard
  // late responses if the account changes. Never cache access across sessions.
  let auditOwner=null,auditCheck=null;
  function syncShortcut(){
    const uid=owner();
    if(!uid||!document.querySelector('.operator-mast .mast-portrait'))return;
    if(auditOwner===uid){
      document.querySelectorAll('.operator-mast .mast-portrait').forEach(slot=>{
        if(slot.closest('.ha-audit-group'))return;
        const group=document.createElement('span');
        group.className='ha-audit-group';
        const audit=document.createElement('button');
        audit.type='button';audit.className='ha-audit-open';
        audit.setAttribute('aria-label','Open EnVitro audit log');audit.title='EnVitro audit log';
        audit.setAttribute('aria-haspopup','dialog');audit.innerHTML='<img width="32" height="32" alt="" src="assets/envitro.svg">';
        audit.onclick=()=>{if(owner()!==uid||auditOwner!==uid)return;window.HubSounds?.playMenuOpen();open(false,false,true,true);};
        slot.before(group);group.append(slot,audit);
      });
    }else if(!auditCheck){
      const request=auditCheck={};
      Promise.resolve().then(()=>request===auditCheck&&uid===owner()&&S.dotAccount({action:'status'})).then(result=>{
        if(request!==auditCheck||uid!==owner()||result?.ok!==true||typeof result.active!=='boolean')return;
        auditOwner=uid;syncShortcut();
      }).catch(()=>{}); // Fail closed. The private owner URL is still available.
    }
  }
  function clearShortcut(){
    auditOwner=auditCheck=null;
    for(const group of document.querySelectorAll('.ha-audit-group')){
      const slot=group.querySelector('.mast-portrait');
      if(slot)group.replaceWith(slot);else group.remove();
    }
  }
  function reflect(){
    const label=owner()?'Account':'Sign in';
    launch.innerHTML=icon('person')+'<span>'+label+'</span>';
    launch.classList.toggle('ha-online',!!owner());
    launch.setAttribute('aria-label',label);launch.title=label;
    footer.innerHTML=icon('person')+'<span>'+label+'</span>'+icon('arrow');
    footer.setAttribute('aria-haspopup','dialog');
    if(view&&!view.authenticating&&(last!==owner()||mode!==S.mode))view.el.close();
    clearShortcut();last=owner();mode=S.mode;syncShortcut();
  }
  reflect();
  S.on(()=>{if(last!==owner()||mode!==S.mode)reflect();});
  launch.onclick=()=>{window.HubSounds?.playMenuOpen();open();};
  // Operations has an existing portrait. Use the existing hit area so no button skin covers it.
  function portraits(node){
    const add=slot=>{
      if(slot.classList.contains('ha-profile'))return;
      slot.classList.add('ha-profile');slot.setAttribute('role','button');slot.tabIndex=0;
      slot.setAttribute('aria-label','Open Hub account');slot.setAttribute('aria-haspopup','dialog');
      slot.title='Hub account';slot.onclick=launch.onclick;
      slot.onkeydown=event=>{
        if(event.key==='Enter'||event.key===' '){
          event.preventDefault();event.stopPropagation();if(!event.repeat)slot.click();
        }
      };
    };
    if(node.matches?.('.operator-mast .mast-portrait'))add(node);
    node.querySelectorAll?.('.operator-mast .mast-portrait').forEach(add);
    syncShortcut();
  }
  portraits(document);
  new MutationObserver(records=>{
    for(const r of records)for(const n of r.addedNodes)
      if(n.nodeType===1&&(n.matches('.mast-portrait,.operator-mast,.ops-root,.widget')||r.target.matches?.('.ops-root,.business-home,.bc-work,.ops-board,.ops-scroller,[data-doc-shell]')))portraits(n);
  }).observe(document.querySelector('#hubWorkspace')||document.body,{subtree:true,childList:true});

  function open(create=false,automatic=false,manage=false,activityOnly=false){
    if(view?.el.open){view.el.focus();return view.el;}
    if(document.body.classList.contains('menu-open')&&typeof setMenu==='function')setMenu(false);
    const el=document.createElement('dialog');
    el.id='hub-account';el.setAttribute('aria-labelledby','ha-title');
    const state={el,authenticating:false};view=state;
    let connectedDevice=null,selection=null,historyQuery={},changesOnly=true,accessMode=null;
    let page=owner()?'account':create===true?'create':'login',epoch=0,email='',busy=false;
    const valid=(ticket,uid)=>view===state&&el.open&&ticket===epoch&&uid===owner();
    const get=sel=>el.querySelector(sel);
    function note(message,bad=false){
      const line=get('.ha-notice');if(!line)return;
      line.textContent=message;line.classList.toggle('ha-error',bad);if(bad)line.scrollIntoView({block:'nearest'});
    }
    function pending(on){
      busy=on;el.setAttribute('aria-busy',String(on));
      el.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=on);
    }
    function layout(title,body,back=''){
      ++epoch;busy=false;el.setAttribute('aria-busy','false');el.dataset.page=page;
      el.innerHTML=`<header>${scene}<div class="ha-brand">${icon('hub')} HubbaHub</div>
        <h2 id="ha-title" tabindex="-1">${esc(title)}</h2>
        <button type="button" data-ha="close" aria-label="Close account window">${icon('close')}</button></header>
        <div class="ha-content">${back?`<button type="button" class="ha-back" data-ha="${back}">${icon('back')}${back==='dot'?'EnVitro access':back==='return'?'Audit log':'Account'}</button>`:''}
        ${body}<div class="ha-notice" role="status" aria-live="polite"></div></div>`;
      el.scrollTop=0;if(el.open)get('h2').focus({preventScroll:true});
    }
    function login(create=false){
      page=create?'create':'login';
      layout(create?'Create account':'Sign in',`<form data-auth>
        <label>Email address<span class="ha-field">${icon('mail')}<input type="email" name="email" value="${esc(email)}" placeholder="you@example.com" autocomplete="username" autocapitalize="none" spellcheck="false" required></span></label>
        <label>Password<span class="ha-field">${icon('lock')}<input name="password" type="password" placeholder="${create?'Choose a password':'Enter your password'}" autocomplete="${create?'new-password':'current-password'}" required>
          <button type="button" data-ha="reveal" aria-label="Show password">${icon('eye')}</button></span></label>
        ${create?'<p>After signing up, check your inbox for a confirmation email.</p>':'<label class="ha-check"><input type="checkbox" name="remember" checked>Stay signed in on this device</label>'}
        <button class="ha-primary" type="submit">${create?'Create account':'Sign in'}${icon('arrow')}</button>
      </form>
      <div class="ha-switch">${create?'Already have an account?':'New to HubbaHub?'} <button data-ha="${create?'login':'create'}">${create?'Sign in':'Create account'}</button></div>
      ${S.mode==='demo'?'<div class="ha-secondary"><button data-ha="import" data-action="importPrototype">Import photo backup</button><button data-ha="exit">Leave local demo</button></div>':automatic?'<button class="ha-skip" data-ha="close">Continue without signing in</button>':''}`);
    }
    function row(action,glyph,title,sub){
      return `<button type="button" class="ha-row" data-ha="${action}"><i>${icon(glyph)}</i><span><strong>${title}</strong><small>${sub}</small></span>${icon('arrow')}</button>`;
    }
    function profile(retry=false){
      page='account';
      layout('Your account',`<div class="ha-identity">${icon('person')}<div><small>Signed in as</small><strong>${esc(S.user?.email||'Hub member')}</strong></div></div>
        ${owner()&&auditOwner===owner()?row('show-log','clock','EnVitro audit log','Review changes and manage access'):''}
        ${retry?row('retry','refresh','Reload workspace','Your session is active. Records could not load.'):''}
        <button class="ha-logout" type="button" data-ha="exit">${icon('exit')} Sign out</button>`);
    }
    async function issueLogin(){
      const uid=owner(),ticket=epoch;
      if(!uid||!manage||page!=='dot')return;
      pending(true);
      try{
        // A unique credential per grant. Only its digest goes to the owner RPC.
        const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
        const password=hex(crypto.getRandomValues(new Uint8Array(32)));
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password));
        if(!valid(ticket,uid))return;
        await access('pair',{fingerprint:hex(new Uint8Array(hash))},password);
      }catch{if(valid(ticket,uid)){pending(false);note('Could not create a login. Try again in a secure browser.',true);}}
    }
    async function access(action='status',extra={},issued=''){
      const uid=owner();if(!uid||!manage)return el.close();
      const history=action==='history';page=history?'history':'dot';
      selection=null;
      connectedDevice=accessMode=null;
      if(history){
        if(changesOnly)extra={...extra,writes:true};
        historyQuery={...extra};
      }
      layout(history?'EnVitro audit log':'EnVitro access','<div class="ha-result" role="status">Checking access…</div>',history?'dot':'account');
      const ticket=epoch,out=get('.ha-result');
      try{
        const result=await S.dotAccount({action,...extra});
        if(!valid(ticket,uid))return;
        if(result?.ok!==true){
          if(action==='status'||history)clearShortcut();
          out.textContent=result?.error||'Could not verify access.';
          return;
        }
        if(action==='status'&&result.ok===true&&typeof result.active==='boolean'){auditOwner=uid;syncShortcut();}
        if(history)return activity(out,result,extra);
        const {active,standard,can_write:writable}=result;
        const validDevice=typeof result.device_id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(result.device_id);
        // The original access RPC has no standard/can_write flags. Never submit
        // a standard pairing there, since that server would grant basic edits.
        if(standard===undefined&&writable===undefined&&typeof active==='boolean'&&
          (!active||validDevice)&&['status','revoke'].includes(action)){
          connectedDevice=active?result.device_id:null;
          out.innerHTML=`<div class="ha-state"><strong>EnVitro connection</strong><span data-active="${active}">${active?'Basic access':result.expired?'Expired':'Disconnected'}</span></div>
            <p>Standard Hub access needs a database update.${active?' This login can still edit clients, tasks, the game plan and all-day events.':''}</p>
            ${active?`<div class="ha-device"><strong>Connection ${esc(result.device)}</strong><small>Access expires ${esc(date(result.expires))}</small></div>
              <button class="ha-danger" data-ha="revoke">Revoke access</button>`:''}
            <button type="button" class="ha-logout" data-ha="history">${icon('clock')} Audit log</button>`;
          if(action==='revoke'&&!active)note('Access revoked. The audit log is still available.');
          return;
        }
        if(typeof active!=='boolean'||typeof standard!=='boolean'||typeof writable!=='boolean'||
          active&&!validDevice||action==='pair'&&extra.standard===true&&(!active||!standard||writable)||
          action==='access'&&(!active||!standard||result.device_id!==extra.device_id||writable!==(extra.mode==='write'))){
          out.textContent='Could not confirm the access level. Reopen access settings to check the connection.';
          return;
        }
        connectedDevice=active?result.device_id:null;
        accessMode=active?(standard?(writable?'write':'view'):'basic'):null;
        const address=new URL('dot.html',location.href).href;
        const hub=new URL('?envitro=1',location.href).href;
        const link=url=>`<div class="ha-address"><code>${esc(url)}</code><button type="button" data-ha="copy" aria-label="Copy EnVitro link">${icon('copy')}</button></div>`;
        const label=active?(standard?(writable?'Edits enabled':'View only'):'Basic access'):(result.expired?'Expired':'Disconnected');
        const scope='<p>Standard access covers this account only. Edits include clients, projects, drafts, billing records and financial worksheets. No account management, crew time, uploads, messaging, money transfers or deletions.</p>';
        out.innerHTML=`<div class="ha-state"><strong>EnVitro connection</strong><span data-active="${active}">${label}</span></div>
          ${issued&&active?`<p>Open <code>${esc(address)}</code> in a separate browser profile. Sign in as <strong>EnVitro</strong>. Save the password now. It is shown only once.</p>
            <label>Password<span class="ha-field"><input data-issued readonly autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Temporary password"></span></label>`:''}
          ${active?`<div class="ha-device"><strong>Connection ${esc(result.device)}</strong><small>Access expires ${esc(date(result.expires))}</small></div>
            ${standard?`<p>${writable?'EnVitro can save supported changes. Each change appears in your audit log.':'EnVitro can view records. Changes cannot be saved.'}</p>
              <button type="button" class="ha-primary" data-ha="${writable?'view':'write'}">${writable?'Switch to view only':'Enable edits'}</button>
              ${scope}<p>Reopen the Hub in the paired browser after changing access.</p>${link(hub)}`:
              `<p>Basic access allows edits to clients, tasks, the game plan and all-day events. Switching to the standard Hub gives view-only access until you enable edits separately.</p>
              <button class="ha-primary" type="button" data-ha="view">Switch to standard Hub - view only</button>${scope}`}
            <button class="ha-danger" data-ha="revoke">Revoke access</button>`:
          `<form data-pair><p>Open this link in EnVitro's separate browser profile. Paste the pairing code from that browser.</p>
            ${link(address+'#pair')}
            <label>Pairing code<input type="text" required name="device" autocapitalize="none" autocomplete="off" spellcheck="false" pattern="[a-f0-9]{64}" maxlength="64" placeholder="Paste the 64-character code"></label>
            <input name="standard" type="hidden" value="true">
            <button type="submit" class="ha-primary">Pair for 30 days - view only ${icon('arrow')}</button></form>
            <p>Enable edits separately after pairing. Saved changes appear in your audit log.</p>${scope}
            <details data-legacy><summary>Basic login for the limited workspace</summary>
            <p>Allow edits to clients, tasks, the game plan and all-day events only. Use a separate browser profile.</p>
            <button type="button" class="ha-primary" data-ha="issue">Create a basic 30-day login</button></details>`}
          <button type="button" class="ha-logout" data-ha="history">${icon('clock')} Audit log</button>`;
        if(issued&&active){
          const field=get('[data-issued]');
          field.value=issued;
          field.onclick=()=>field.select();
        }
        if(action==='revoke')note('Access revoked. The audit log is still available.');
        if(action==='access')note(writable?'Edits enabled. Reopen the paired Hub.':'View only. Reopen the paired Hub.');
      }catch(error){
        if(!valid(ticket,uid))return;
        const staged=/could not find the function|schema cache|PGRST202|request failed \(404\)/i.test(error.message);
        out.innerHTML=`<div class="ha-state"><strong>EnVitro connection</strong><span>${staged?'Not installed':'Unavailable'}</span></div>
          <p>${staged?'EnVitro is disconnected. Pairing and the activity log will be available after the database update.':'Unable to verify EnVitro access. Check your connection and sign-in, then try again.'}</p>
          <button class="ha-logout" data-ha="${history?'history':'dot'}">${icon('refresh')} Try again</button>`;
      }
    }
    const privateField=/password|secret|credential|token|fingerprint|pairing|authorization|session|api_?key|^(__.*|constructor|prototype)$|signature|^.*hash$/i;
    const redact=v=>String(v??'').replace(/[a-f0-9]{64,}/gi,'[hidden]').replace(/Bearer\s+\S+/gi,'[hidden]');
    const display=v=>esc(redact(v));
    const version=v=>/^[a-f0-9]{64}$/i.test(String(v))?String(v).slice(0,10)+'…':display(v);
    const actionName={enable:'Changed permissions',pair:'Granted access',revoke:'Revoked access',status:'Checked access',add:'Added',edit:'Edited',correct:'Corrected',undo:'Undid change',read:'Read',denied:'Denied request'};
    const prefName=e=>{
      const id=String(e.record_id||'').split(':')[1];
      const prefs={'operator-events':'Schedule',tasks:'To-do list',gameplan:'Game plan','project-figures':'Project figures','ops-stickies':'Sticky notes','project-stages':'Project status','client-activity':'Client activity','client-order':'Client order','project-order':'Project order','client-leads':'Leads','lead-contact':'Lead contact',revenue:'Revenue'};
      return Object.hasOwn(prefs,id)?prefs[id]:'Operations';
    };
    const titleFor=e=>(Object.hasOwn(actionName,e.action)?actionName[e.action]:'Requested')+(e.area!=='access'?' · '+(e.area==='preferences'?prefName(e):Object.hasOwn(names,e.area)?names[e.area]:'Hub record'):'');
    const actor=e=>e.actor==='DOT'?'EnVitro':e.actor;
    const recordId=v=>/^\d{1,19}$/.test(String(v));
    function activity(out,result){
      state.events=new Map();
      // Legacy gateways may ignore the server-side writes filter.
      const events=changesOnly?result.events.filter(e=>e.ok===true&&['add','edit','correct','undo'].includes(e.action)):result.events;
      const rows=events.map(e=>{
        const d=e.detail||{},info=Array.isArray(d.records)?d.records:[],count=Number.isInteger(d.count)?d.count:info.length;
        const versions=[];
        if(d.expected!=null)versions.push('Expected '+version(d.expected));
        if(d.revision!=null)versions.push((e.ok&&['add','edit','correct','undo'].includes(e.action)?'Saved ':'Revision ')+version(d.revision));
        const changes=e.action==='enable'?'<p>'+(d.mode==='write'?'Edits enabled':'View only')+'</p>':
          diff(d.before,d.after).map(changeHTML).join('');
        const ids=info.map(item=>`<b>${display(item.label||'')}</b><code>${display(item.id)}${item.revision?' · '+version(item.revision):''}</code>`).join('');
        const inspectable=e.ok&&recordId(e.id)&&typeof d.reversible==='boolean';
        if(inspectable)state.events.set(String(e.id),e);
        return `<details><summary><strong>${esc(titleFor(e))}${!e.ok?' · Blocked':''}</strong>
          <small>${display(actor(e))} · ${esc(date(e.at))}${e.action==='read'&&e.ok&&(count||Array.isArray(d.records))?' · '+count+(count===1?' record':' records'):''}</small></summary>
          <div class="ha-detail"><small>Event #${esc(e.id)} · Connection ${display(e.device)}</small>${d.expires?'<small>Access until '+esc(date(d.expires))+'</small>':''}
          ${d.source?`<small>Related event #${display(d.source)}</small>`:''}
          ${e.record_id?`<code>Record ${display(e.record_id)}</code>`:''}
          ${versions.length?`<code>${versions.join(' · ')}</code>`:''}${changes}${ids}${d.error?`<p>${display(d.error)}</p>`:''}
          ${inspectable?`<button class="ha-logout" type="button" data-ha="inspect" data-event="${esc(e.id)}">Review change ${icon('arrow')}</button>`:''}</div></details>`;
      }).join('');
      out.innerHTML=`<div class="ha-state"><button type="button" data-ha="filter" aria-pressed="${changesOnly}">${icon('clock')} Changes only</button><button type="button" data-ha="history">${icon('refresh')} Latest</button></div>
        ${rows||'<p>'+(changesOnly?(result.next||historyQuery.before?'No saved changes on this page.':'No saved changes yet.'):'No EnVitro activity yet.')+'</p>'}
        ${result.next?`<button type="button" class="ha-logout" data-ha="older" data-before="${esc(result.next)}">Older activity ${icon('arrow')}</button>`:''}`;
    }
    const readable=key=>String(key).replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2');
    const isObject=value=>value!=null&&typeof value==='object';
    const child=(value,key)=>isObject(value)&&Object.hasOwn(value,key)?value[key]:undefined;
    const labelOf=path=>path.map(key=>/^\d+$/.test(key)?'Row '+(Number(key)+1):readable(key)).join(' · ');
    function diff(before,after){
      const rows=[];
      function walk(old,value,path){
        if(old===value)return;
        const key=path.at(-1);
        if(key&&(privateField.test(key)||['revision','editable','id','owner','owner_id','updated_at','updated','created_at','created'].includes(key)))return;
        if(isObject(old)||isObject(value)){
          if([old,value].some(v=>isObject(v)&&Object.hasOwn(v,'__hubBlob'))){
            rows.push({path,old:old?'Attachment':null,value:value?'Attachment updated':null,readOnly:true});return;
          }
          const keys=new Set([...Object.keys(isObject(old)?old:{}),...Object.keys(isObject(value)?value:{})]);
          if(keys.size){for(const name of keys)walk(child(old,name),child(value,name),[...path,name]);return;}
        }
        rows.push({path,old,value});
      }
      walk(before,after,[]);
      return rows;
    }
    const printable=v=>v===undefined?'Not set':v===null?'Empty':typeof v==='boolean'?(v?'Yes':'No'):isObject(v)?'Empty list':String(v)||'Blank';
    const cents=path=>selection?.event.area==='billing'&&/^(amount|cost|subtotal|tax|discount|total|quoted)$/.test(path.at(-1));
    const fieldValue=(path,v)=>cents(path)&&Number.isSafeInteger(v)?(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):printable(v);
    function changeHTML({path,old,value}){
      return `<div class="ha-change"><b>${display(labelOf(path)||'Record')}</b>${old!==undefined?`<del aria-label="Before">${display(fieldValue(path,old))}</del>`:''}<span aria-label="After">${display(fieldValue(path,value))}</span></div>`;
    }
    async function inspect(id){
      const uid=owner(),event=state.events?.get(id);
      if(!uid||!manage||!event||!recordId(id))return;
      selection=null;
      layout('Review change','<p role="status">Loading the saved versions…</p>','return');
      const ticket=epoch;
      try{
        const data=await S.dotAccount({action:'inspect',id});
        if(!valid(ticket,uid))return;
        if(data?.ok!==true)throw Error(data?.error||'This event is unavailable.');
        selection={id,event,data};
        showEntry();
      }catch(error){
        if(!valid(ticket,uid))return;
        layout('Review change','<p>Could not load this change.</p>','return');
        note(redact(error.message),true);
      }
    }
    function editableChanges(){
      const {data}=selection;
      if(!data.canEdit||!Array.isArray(data.editable))return [];
      return diff(data.before,data.after).filter(({path,value,readOnly})=>{
        if(readOnly||!path.length||!data.editable.includes(path[0])||value===undefined||isObject(value))return false;
        if(path.some(k=>privateField.test(k)||/(_id|Id)$/.test(k))||typeof value==='string'&&value!==redact(value))return false;
        return path.reduce(child,data.current)===value;
      });
    }
    function showEntry(){
      const {data,event,id}=selection,changed=diff(data.before,data.after),hasEdits=editableChanges().length>0;
      const stale=diff(data.after,data.current);
      const title=titleFor(event);
      layout('Review change',`<div class="ha-record">
        <div class="ha-event"><img alt="" src="assets/envitro.svg"><strong>${esc(title)}</strong></div>
        <small>${display(actor(event))} · ${esc(date(event.at))} · Event #${esc(id)}</small>
        ${event.record_id?`<small>Record ${display(event.record_id)}</small>`:''}
        ${changed.map(changeHTML).join('')||'<p>No visible field changes.</p>'}
        ${stale.length?`<details><summary>Changes since this event</summary><div class="ha-detail">${stale.map(changeHTML).join('')}</div></details>`:''}
        <div class="ha-record-controls">
          ${hasEdits?'<button type="button" class="ha-primary" data-ha="edit">Edit</button>':''}
          ${data.canUndo?'<button type="button" class="ha-logout" data-ha="undo">Undo</button>':'<p>Undo is unavailable for this version. Check the latest activity for newer changes.</p>'}
        </div>
      </div>`,'return');
    }
    function editEntry(){
      const changes=editableChanges();
      if(!changes.length)return;
      const controls=changes.map(({path,value},index)=>{
        const key=path.at(-1),name='change-'+index;
        let input;
        if(typeof value==='boolean'){
          input=`<select name="${name}"><option value="true" ${value?'selected':''}>Yes</option><option value="false" ${!value?'selected':''}>No</option></select>`;
        }else if(typeof value==='number'){
          const asMoney=cents(path)&&Number.isSafeInteger(value);
          input=`<input name="${name}" type="number" step="${asMoney?'0.01':'any'}" required value="${asMoney?(value/100).toFixed(2):value}">`;
        }else if(typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&/date/i.test(key)){
          input=`<input name="${name}" type="date" value="${value}">`;
        }else{
          input=`<textarea name="${name}" rows="${String(value??'').length>90?4:2}">${esc(value)}</textarea>`;
        }
        return `<label>${display(labelOf(path))}${cents(path)&&Number.isSafeInteger(value)?' ($)':''}${input}</label>`;
      }).join('');
      layout('Edit record',`<p>Your correction will appear as a new entry. The original event stays in the log.</p>
        <form data-correction autocomplete="off" spellcheck="false">${controls}<div class="ha-record-controls">
        <button type="submit" class="ha-primary">Save correction</button>
        <button type="button" class="ha-logout" data-ha="cancel-change">Cancel</button></div></form>`,'return');
    }
    function saveCorrection(form){
      if(!selection?.data.canEdit||!manage||!owner())return;
      const fields=Object.create(null);
      const changes=editableChanges();
      for(const [index,{path,value}] of changes.entries()){
        const input=form.elements.namedItem('change-'+index);
        if(!input)return;
        let next=input.value;
        if(typeof value==='boolean')next=next==='true';
        if(typeof value==='number'){
          next=input.valueAsNumber;
          if(cents(path)&&Number.isSafeInteger(value))next=Math.round(next*100);
          if(!Number.isFinite(next)||Math.abs(next)>Number.MAX_SAFE_INTEGER)return note('Enter a valid amount.',true);
        }
        if(next===value||value===null&&next===''||typeof value==='string'&&next===value.replace(/\r\n?/g,'\n'))continue;
        const top=path[0];
        if(!Object.hasOwn(fields,top))fields[top]=structuredClone(selection.data.current[top]);
        let target=fields;
        for(const key of path.slice(0,-1))target=target[key];
        target[path.at(-1)]=next;
      }
      if(!Object.keys(fields).length)return note('Change a field before saving.');
      return applyChange('correct',fields);
    }
    async function applyChange(action,fields){
      const uid=owner(),ticket=epoch;
      if(!uid||!manage||!selection||busy)return;
      const {id,event,data}=selection;
      if(data.expected==null)return note('Reload this event to check its version.',true);
      pending(true);note('Checking the latest version…');
      try{
        const result=await S.dotAccount({action,id,expected:data.expected,...(fields?{fields}:{})});
        if(!valid(ticket,uid))return;
        if(result?.ok!==true){
          layout('Check the latest version','<button type="button" class="ha-logout" data-ha="refresh-entry">Review again</button>','return');
          note(redact(result?.error||'Could not save this change. Review the latest version.'),true);return;
        }
        selection=null;
        layout(action==='undo'?'Change undone':'Correction saved','<p>Your change is in the audit log.</p><button type="button" class="ha-primary" data-ha="history">View latest activity</button>','return');
        if(event.area==='financials'){
          note('Refresh Financial Overview to load the saved version.');
        }else if(['preferences','billing'].includes(event.area)){
          window.dispatchEvent(new Event('hub-documents-changed'));
          note('The Hub will sync the saved version after you close this window.');
        }else if(S.reload){
          const after=epoch;
          try{await S.reload();}catch{if(valid(after,uid))note('Saved. Reload the Hub for the latest version.');}
        }
      }catch{
        if(!valid(ticket,uid))return;
        selection=null;
        layout('Save unconfirmed','<p>Check the latest audit log before trying again.</p><button type="button" class="ha-primary" data-ha="history">View latest activity</button>','return');
      }
    }
    el.onclick=async ev=>{
      const b=ev.target.closest('[data-ha]');if(!b)return;
      const a=b.dataset.ha;
      if(a==='close'){if(!busy)el.close();return;}
      if(busy)return;
      if(a==='reveal'){
        const pw=get('[name=password]'),show=pw.type==='password';
        pw.type=show?'text':'password';b.setAttribute('aria-label',show?'Hide password':'Show password');b.innerHTML=icon(show?'hide':'eye');return;
      }
      if(a==='create'||a==='login'){email=get('[name=email]').value;login(a==='create');return;}
      if(a==='account')return profile();
      if(a==='dot')return access();
      if(a==='show-log'&&auditOwner===owner()){
        manage=true;return access('history');
      }
      if(a==='filter')changesOnly=!changesOnly;
      if(a==='history'||a==='filter'||a==='older'||a==='return')
        return access('history',a==='return'?historyQuery:{...(changesOnly?{writes:true}:{}),...(a==='older'?{before:b.dataset.before}:{})});
      if(a==='inspect')return inspect(b.dataset.event);
      if(a==='edit'&&selection?.data.canEdit)return editEntry();
      if(a==='cancel-change'&&selection)return showEntry();
      if(a==='undo'&&selection?.data.canUndo){
        const box=get('.ha-record-controls');
        box.innerHTML='<p>'+(selection.data.before==null?'This will remove the record EnVitro added.':'This will restore the previous version of this record.')+' Your undo will appear in the audit log.</p>'+
          '<button type="button" class="ha-danger" data-ha="confirm-undo">Confirm undo</button><button type="button" class="ha-logout" data-ha="cancel-change">Cancel</button>';
        box.querySelector('[data-ha=cancel-change]').focus();
        return;
      }
      if(a==='confirm-undo'&&selection?.data.canUndo)return applyChange('undo');
      if(a==='refresh-entry'&&selection)return inspect(selection.id);
      if(a==='issue'){
        b.textContent='Confirm 30-day access';b.dataset.ha='confirm-issue';
        note('This login can read, add and edit the listed records. Every change is logged.');return;
      }
      if(a==='confirm-issue')return issueLogin();
      if(a==='view'&&connectedDevice&&['basic','write'].includes(accessMode))
        return access('access',{device_id:connectedDevice,mode:'view'});
      if(a==='write'&&connectedDevice&&accessMode==='view'){
        b.textContent='Confirm edits for this account';b.dataset.ha='confirm-write';
        note('EnVitro will be able to update your projects, billing and financial records. Saved changes are logged.');return;
      }
      if(a==='confirm-write'&&connectedDevice&&accessMode==='view')
        return access('access',{device_id:connectedDevice,mode:'write'});
      if(a==='revoke'){
        b.textContent='Confirm revocation';b.dataset.ha='confirm';note('This login or paired browser will lose access immediately.');return;
      }
      if(a==='confirm')return access('revoke',{device_id:connectedDevice});
      if(a==='copy'){
        try{await navigator.clipboard.writeText(b.closest('.ha-address').querySelector('code').textContent);note('EnVitro link copied.');}
        catch{note('Select and copy the link above.',true);}return;
      }
      if(a==='import'){
        // Forward this original click to the demo importer already registered by the Hub.
        el.classList.add('ops-dialog');return;
      }
      if(a==='exit'||a==='retry'){
        pending(true);state.authenticating=true;
        try{if(a==='exit')await S.signOut();else await S.reload();el.close();}
        catch{
          if(view!==state)return;
          if(!owner()){login();note('Signed out here. The server could not confirm sign-out on other devices.',true);}
          else{profile(true);note('Could not load your records. Please retry.',true);}
        }finally{state.authenticating=false;}
      }
    };
    el.onsubmit=async ev=>{
      ev.preventDefault();if(busy)return;
      const form=ev.target,values=new FormData(form);
      if(form.hasAttribute('data-correction'))return saveCorrection(form);
      if(form.hasAttribute('data-pair'))return access('pair',{fingerprint:values.get('device').trim(),standard:true});
      const create=page==='create';email=values.get('email').trim();state.authenticating=true;
      get('[name=password]').type='password';
      pending(true);note(create?'Creating account…':'Opening your workspace…');
      try{
        if(create){
          await S.register(email,values.get('password'));
          if(view!==state||!el.open)return;
          login();note('Check your email for a confirmation link, then sign in.');
        }else{
          await S.signIn(email,values.get('password'),values.has('remember'));
          el.close();
        }
      }catch(error){
        if(view!==state||!el.open)return;
        if(owner()){profile(true);return;}
        const message=/invalid login/i.test(error.message)?'Check your email and password and try again.':
          /email not confirmed/i.test(error.message)?'Confirm your email before signing in.':
          /fetch|network/i.test(error.message)?'Could not connect. Check your connection and retry.':error.message;
        pending(false);note(message,true);get('[name=password]').value='';get('[data-ha=reveal]').innerHTML=icon('eye');
        get('[data-ha=reveal]').setAttribute('aria-label','Show password');get('[name=password]').focus();
      }finally{state.authenticating=false;}
    };
    el.oncancel=event=>{if(busy)event.preventDefault();};
    el.addEventListener('close',()=>{
      ++epoch;if(view===state)view=null;el.replaceChildren();el.remove();
      if(location.hash==='#dot-admin')requestAnimationFrame(management);
    },{once:true});
    document.body.append(el);
    if(owner())profile();else login(create===true);
    el.showModal();
    if(owner()){
      // Do not keep a one-time password in a restored browser history entry.
      const closeManagement=()=>{if(get('[data-issued]'))get('[data-issued]').value='';el.close();};
      window.addEventListener('pagehide',closeManagement,{once:true});
      el.addEventListener('close',()=>{
        window.removeEventListener('pagehide',closeManagement);
      },{once:true});
      if(manage)void access(activityOnly?'history':'status');
    }
    return el;
  }
  W.account=create=>open(create===true);
  document.addEventListener('click',ev=>{
    if(!ev.target.closest('.ops-root [data-action="account"]'))return;
    ev.preventDefault();ev.stopPropagation();launch.click();
  },true);
  // The database validates the current verified session
  // and scopes all grants and history to its owner. The URL grants no access.
  function management(){
    if(location.hash!=='#dot-admin'||!owner()||document.body.classList.contains('hub-booting'))return false;
    if(view?.el.open)return false;
    history.replaceState(history.state,'',location.pathname+location.search);
    open(false,false,true);
    return true;
  }
  window.addEventListener('hashchange',management);
  S.on(()=>{if(location.hash==='#dot-admin')requestAnimationFrame(management);});
  function welcome(){
    if(management())return;
    if(S.mode!=='signed-out'||view||document.querySelector('dialog[open],.widget[data-content-type],#panel.open,.layout-editor.open'))return;
    open(false,true);
  }
  // Wait for the native restore and loader. Never interrupt a restored guest layout.
  const boot=new MutationObserver(()=>{
    if(document.body.classList.contains('hub-booting'))return;
    boot.disconnect();requestAnimationFrame(welcome);
  });
  if(document.body.classList.contains('hub-booting'))boot.observe(document.body,{attributes:true,attributeFilter:['class']});
  else requestAnimationFrame(welcome);
})();
