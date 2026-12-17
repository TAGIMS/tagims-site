// One account window for the canvas, Settings and the layout library.
// Identity, token renewal and layout restoration stay in the native Hub store.
(() => {
  'use strict';
  const S=window.OpsStore, W=window.OpsWidgets, footer=document.getElementById('ops-account');
  if(!S||!W||!footer)return;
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
  const names={clients:'Clients',schedule:'Schedule',tasks:'To-do list',gameplan:'Game plan',access:'DOT access'};
  function reflect(){
    const label=owner()?'Account':'Sign in';
    launch.innerHTML=icon('person')+'<span>'+label+'</span>';
    launch.classList.toggle('ha-online',!!owner());
    launch.setAttribute('aria-label',label);launch.title=label;
    footer.innerHTML=icon('person')+'<span>'+label+'</span>'+icon('arrow');
    footer.setAttribute('aria-haspopup','dialog');
    if(view&&!view.authenticating&&(last!==owner()||mode!==S.mode))view.el.close();
    last=owner();mode=S.mode;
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
  }
  portraits(document);
  new MutationObserver(records=>{
    for(const r of records)for(const n of r.addedNodes)
      if(n.nodeType===1&&(n.matches('.mast-portrait,.operator-mast,.ops-root,.widget')||r.target.matches?.('.ops-root,.business-home,.bc-work,.ops-board,.ops-scroller,[data-doc-shell]')))portraits(n);
  }).observe(document.querySelector('#hubWorkspace')||document.body,{subtree:true,childList:true});

  function open(create=false,automatic=false,manage=false){
    if(view?.el.open){view.el.focus();return view.el;}
    if(document.body.classList.contains('menu-open')&&typeof setMenu==='function')setMenu(false);
    const el=document.createElement('dialog');
    el.id='hub-account';el.setAttribute('aria-labelledby','ha-title');
    const state={el,authenticating:false};view=state;
    let connectedDevice=null;
    let page=owner()?'account':create===true?'create':'login',epoch=0,email='',busy=false;
    const valid=(ticket,uid)=>view===state&&el.open&&ticket===epoch&&uid===owner();
    const get=sel=>el.querySelector(sel);
    function note(message,bad=false){
      const line=get('.ha-notice');if(!line)return;
      line.textContent=message;line.classList.toggle('ha-error',bad);if(bad)line.scrollIntoView({block:'nearest'});
    }
    function pending(on){
      busy=on;el.setAttribute('aria-busy',String(on));
      el.querySelectorAll('button,input').forEach(b=>b.disabled=on);
    }
    function layout(title,body,back=''){
      ++epoch;busy=false;el.setAttribute('aria-busy','false');el.dataset.page=page;
      el.innerHTML=`<header>${scene}<div class="ha-brand">${icon('hub')} HubbaHub</div>
        <h2 id="ha-title" tabindex="-1">${esc(title)}</h2>
        <button type="button" data-ha="close" aria-label="Close account window">${icon('close')}</button></header>
        <div class="ha-content">${back?`<button type="button" class="ha-back" data-ha="${back}">${icon('back')}${back==='dot'?'DOT access':'Account'}</button>`:''}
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
      layout(history?'Activity log':'DOT access','<div class="ha-result" role="status">Checking access…</div>','account');
      const ticket=epoch,out=get('.ha-result');
      try{
        const result=await S.dotAccount({action,...extra});
        if(!valid(ticket,uid))return;
        if(!result?.ok){out.textContent=result?.error||'Could not verify access.';return;}
        if(history)return activity(out,result,extra);
        const active=result.active;
        connectedDevice=result.device_id;
        const address=new URL('dot.html',location.href).href;
        out.innerHTML=`<div class="ha-state"><strong>DOT connection</strong><span data-active="${active}">${active?'Connected':result.expired?'Expired':'Disconnected'}</span></div>
          <p>DOT can read the schedule, clients, to-dos and game plan. It can add or edit items, including general all-day appointments. It can’t delete records. All requests are logged.</p>
          ${issued&&active?`<p>Open <code>${esc(address)}</code> in a separate browser profile. Sign in as <strong>dot</strong>. Save the password now. It is shown only once.</p>
            <label>Password<span class="ha-field"><input data-issued readonly autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Temporary password"></span></label>`:''}
          ${active?`<div class="ha-device"><strong>Connection ${esc(result.device)}</strong><small>Access expires ${esc(date(result.expires))}</small></div><button class="ha-danger" data-ha="revoke">Revoke access</button>`:
          `<button type="button" class="ha-primary" data-ha="issue">Create a 30-day login</button>
          <details data-legacy><summary>Pair a browser instead</summary>
          <form data-pair><p>Open this link in DOT’s separate browser profile. Paste the pairing code only from that browser.</p>
            <div class="ha-address"><code>${esc(address)}#pair</code><button type="button" data-ha="copy" aria-label="Copy DOT link">${icon('copy')}</button></div>
            <label>Pairing code<input type="text" required name="device" autocapitalize="none" autocomplete="off" spellcheck="false" pattern="[a-f0-9]{64}" maxlength="64" placeholder="Paste the 64-character code"></label>
            <button type="submit" class="ha-primary">Allow access for 30 days ${icon('arrow')}</button></form></details>`}
          <button type="button" class="ha-logout" data-ha="history">${icon('clock')} Activity log</button>`;
        if(issued&&active){
          const field=get('[data-issued]');
          field.value=issued;
          field.onclick=()=>field.select();
        }
        if(action==='revoke')note('Access revoked. The activity log is still available.');
      }catch(error){
        if(!valid(ticket,uid))return;
        const staged=/could not find the function|schema cache|PGRST202|request failed \(404\)/i.test(error.message);
        out.innerHTML=`<div class="ha-state"><strong>DOT connection</strong><span>${staged?'Not installed':'Unavailable'}</span></div>
          <p>${staged?'DOT is disconnected. Pairing and the activity log will be available after the database update.':'Unable to verify DOT access. Check your connection and sign-in, then try again.'}</p>
          <button class="ha-logout" data-ha="${history?'history':'dot'}">${icon('refresh')} Try again</button>`;
      }
    }
    function activity(out,result,extra){
      const verbs={pair:'Granted access',revoke:'Revoked access',status:'Checked access',add:'Added',edit:'Edited',read:'Read',denied:'Denied request'};
      const describe=v=>typeof v==='boolean'?(v?'Yes':'No'):String(v??'—');
      const rows=result.events.map(e=>{
        const d=e.detail||{},info=d.records||[],target=names[e.area]||'DOT access';
        const title=(verbs[e.action]||'Requested')+(e.area!=='access'?' · '+target:'');
        const fields=[...new Set([...Object.keys(d.before||{}),...Object.keys(d.after||{})])].filter(k=>!['revision','id','editable'].includes(k)&&d.after?.[k]!==d.before?.[k]);
        const changes=fields.map(k=>`<div class="ha-change"><b>${esc(k)}</b>${d.before?`<del>${esc(describe(d.before[k]))}</del>`:''}<span>${esc(describe(d.after?.[k]))}</span></div>`).join('');
        const ids=info.map(item=>`<b>${esc(item.label||'')}</b><code>${esc(item.id)}${item.revision?' · '+esc(item.revision):''}</code>`).join('');
        return `<details><summary><strong>${esc(title)}${!e.ok?' · Blocked':''}</strong>
          <small>${esc(e.actor)} · ${esc(date(e.at))}${e.action==='read'&&e.ok?' · '+info.length+(info.length===1?' record':' records'):''}</small></summary>
          <div class="ha-detail"><small>Event #${esc(e.id)} · Connection ${esc(e.device)}</small>${d.expires?'<small>Access until '+esc(date(d.expires))+'</small>':''}
          ${e.record_id?`<code>Record ${esc(e.record_id)}</code>`:''}
          ${d.revision?`<code>Revision ${esc(d.revision)}</code>`:''}${changes}${ids}${d.error?`<p>${esc(d.error)}</p>`:''}</div></details>`;
      }).join('');
      out.innerHTML=`<div class="ha-state"><strong>DOT activity</strong><button type="button" data-ha="history">${icon('refresh')} Latest</button></div>
        ${rows||'<p>No DOT activity yet. Grant access to start tracking requests.</p>'}
        ${result.next?`<button type="button" class="ha-logout" data-ha="older" data-before="${esc(result.next)}">Older activity ${icon('arrow')}</button>`:''}`;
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
      if(a==='history'||a==='older')return access('history',a==='older'?{before:b.dataset.before}:{});
      if(a==='issue'){
        b.textContent='Confirm 30-day access';b.dataset.ha='confirm-issue';
        note('This login can read, add and edit the listed records. Every change is logged.');return;
      }
      if(a==='confirm-issue')return issueLogin();
      if(a==='revoke'){
        b.textContent='Confirm revocation';b.dataset.ha='confirm';note('This login or paired browser will lose access immediately.');return;
      }
      if(a==='confirm')return access('revoke',{device_id:connectedDevice});
      if(a==='copy'){
        try{await navigator.clipboard.writeText(get('.ha-address code').textContent);note('DOT link copied.');}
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
      if(form.hasAttribute('data-pair'))return access('pair',{fingerprint:values.get('device').trim()});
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
    if(manage&&owner()){
      // Do not keep a one-time password in a restored browser history entry.
      const closeManagement=()=>{if(get('[data-issued]'))get('[data-issued]').value='';el.close();};
      window.addEventListener('pagehide',closeManagement,{once:true});
      el.addEventListener('close',()=>{
        window.removeEventListener('pagehide',closeManagement);
      },{once:true});
      void access();
    }
    return el;
  }
  W.account=create=>open(create===true);
  document.addEventListener('click',ev=>{
    if(!ev.target.closest('.ops-root [data-action="account"]'))return;
    ev.preventDefault();ev.stopPropagation();launch.click();
  },true);
  // Unlinked owner view. The database validates the current verified session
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
