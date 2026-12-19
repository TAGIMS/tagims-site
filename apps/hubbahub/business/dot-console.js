// This restricted workspace never uses the owner's Hub session. Only explicit
// browser pairing uses local storage. A login upgraded by its owner can hand
// its credential to the standard workspace in the same tab, once.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const key = 'hub-dot-browser-v1';
  const tabKey = 'hub-dot-tab-v1';
  const pairing = location.hash === '#pair';
  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  $('enter-hub').href = local ? './HUB_18.0.html?envitro=1' : './?envitro=1';
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
  const profileWarning = 'Use a separate browser profile. Keep your Hub sign-in and local demo in your usual profile.';
  const areas = {
    tasks: {label:'Tasks', singular:'task', fields:[
      ['text','Task','text',160,true], ['done','Completed','checkbox']
    ]},
    gameplan: {label:'Game plan', singular:'game plan item', fields:[
      ['text','Game plan item','textarea',2000,true], ['done','Completed','checkbox']
    ]},
    schedule: {label:'Schedule', singular:'all-day event', fields:[
      ['title','Title','text',200,true], ['date','Date','date',null,true], ['note','Note','textarea',4000]
    ]},
    clients: {label:'Clients', singular:'client', fields:[
      ['name','Name','text',200,true], ['phone','Phone','tel',50], ['email','Email','email',320],
      ['address','Address','text',500], ['notes','Notes','textarea',4000]
    ]}
  };
  let secret, expires = 0, epoch = 0, timer, sending = false;
  let area, records, revision, editing;

  function dedicated(){
    return window.self === window.top && [localStorage,sessionStorage].every(s => [
      'tagims-ops-session','tagims-ops-workspace','tagims-ops-demo','hub-finance-owner-session',
      'hub-financial-bound-owner','hub152:hub-financial-dashboard-v1'
    ].every(k => s.getItem(k) === null));
  }
  function notice(message = '', error = false){
    $('notice').toggleAttribute('data-error',error);
    $('notice').textContent = message;
  }
  function closeEditor(){
    if ($('editor').open) $('editor').close();
    $('fields').replaceChildren();
    editing = null;
  }
  function clearRecords(){
    closeEditor();
    area = revision = records = null;
    $('items').replaceChildren();
    $('filter').value = '';
    $('records').hidden = true;
    for (const b of $('areas').children) b.setAttribute('aria-pressed','false');
  }
  function busy(value){
    sending = value;
    for (const b of document.querySelectorAll('#areas button,#check,#save,#cancel,#copy,#login input,#login button')) b.disabled = value;
  }
  function lock(message, error = false){
    epoch++;
    clearTimeout(timer);
    busy(false);
    expires = 0;
    $('enter-hub').hidden = true;
    $('enter-hub').onclick = null;
    clearRecords();
    $('lock').hidden = $('workspace').hidden = true;
    if (!pairing) secret = null;
    $('password').value = '';
    $('login').hidden = pairing;
    $('pair').hidden = !pairing || !secret;
    $('screen-name').textContent = pairing ? 'Connect browser' : 'Sign in';
    notice(message,error);
  }
  function block(message){
    $('enter-hub').hidden = true;
    secret = null;
    $('fingerprint').textContent = '';
    lock(message,true);
    $('login').hidden = true;
  }
  function checkProfile(){
    try {
      if (!dedicated()) block(profileWarning);
      else if (secret && (!pairing || localStorage.getItem(key) === secret)) return true;
      else block('The browser pairing changed. Reload to check the fingerprint.');
    } catch { block('Check browser storage and try again.'); }
    return false;
  }
  function checkExpiry(){
    clearTimeout(timer);
    if (expires <= Date.now()){
      lock('EnVitro access expired. Ask the owner to renew access.',true);
      return false;
    }
    timer = setTimeout(checkExpiry,Math.min(expires - Date.now(),2147483647));
    return true;
  }
  async function start(){
    if (!window.isSecureContext || !window.crypto?.subtle || !window.OpsConfig){
      block('Open the secure Hub site or the local Hub server.');
      return;
    }
    try {
      if (!dedicated()) return block(profileWarning);
      sessionStorage.removeItem(tabKey);
      if (!pairing) {
        const paired = /^[a-f0-9]{64}$/.test(localStorage.getItem(key)||'');
        lock(location.hash === '#locked' ? 'Workspace closed. Check access before reopening.' : '');
        if (paired) {
          $('login').hidden = true;
          $('screen-name').textContent = 'Paired browser';
          $('enter-hub').hidden = false;
          $('enter-hub').href = './dot.html#pair';
          // A fragment change alone does not initialize the pairing screen.
          $('enter-hub').onclick = event => {
            event.preventDefault();
            location.hash = 'pair';
            location.reload();
          };
          $('enter-hub').textContent = 'Check paired access';
        }
        return;
      }
      const pair = () => {
        if (!dedicated()) return;
        let saved = localStorage.getItem(key);
        if (saved === null) {
          saved = hex(crypto.getRandomValues(new Uint8Array(32)));
          localStorage.setItem(key,saved);
        }
        return saved;
      };
      const saved = navigator.locks ? await navigator.locks.request(key,pair) : pair();
      if (!saved) return block(profileWarning);
      if (!/^[a-f0-9]{64}$/.test(saved)) return block('The saved pairing is invalid. Use a new browser profile for EnVitro.');
      const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(saved));
      secret = saved;
      if (!checkProfile()) return;
      $('fingerprint').textContent = hex(new Uint8Array(hash));
      lock('');
    } catch { block('Check browser storage settings and reload.'); }
  }

  // No background reads or automatic write retries. The server logs saved changes.
  async function request(p){
    if (sending || !checkProfile() || (p.action !== 'status' && !checkExpiry())) return;
    const run = epoch;
    const writing = p.action === 'add' || p.action === 'edit';
    busy(true);
    notice(writing ? 'Saving…' : p.action === 'read' ? 'Reading records…' : 'Checking access…');
    try {
      const response = await fetch(OpsConfig.url + '/rest/v1/rpc/hub_dot_request',{
        method:'POST', credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json',apikey:OpsConfig.key},
        body:JSON.stringify({credential:secret,p})
      });
      const result = await response.json();
      if (run !== epoch || !checkProfile() || (p.action !== 'status' && !checkExpiry())) return;
      if (!response.ok || result?.ok !== true){
        const reason = result?.code==='PGRST202' ? 'The Hub database update is pending. EnVitro has no access yet.' : typeof result?.error === 'string' && !result.error.includes(secret)
          ? result.error.slice(0,350) : 'Could not verify access. Check the connection and try again.';
        lock(!pairing && p.action==='status' ? 'Sign-in failed. Check the login or contact the owner.' : reason,true);
        return;
      }
      return result;
    } catch {
      if (run === epoch) lock(writing ? 'Save unconfirmed. Reconnect and read the records before retrying.' :
        'Could not reach the Hub. Check your connection and try again.',true);
    } finally { if (run === epoch) busy(false); }
  }

  $('copy').onclick = async () => {
    if (!checkProfile()) return;
    try {
      await navigator.clipboard.writeText($('fingerprint').textContent);
      if (secret) notice('Pairing code copied.');
    } catch { notice('Select the pairing code and copy it manually.'); }
  };
  $('login').onsubmit = async event => {
    event.preventDefault();
    if (sending || pairing || $('login').hidden) return;
    const pass = $('password').value.trim();
    $('password').value = '';
    if (!['envitro','dot'].includes($('username').value.trim().toLowerCase()) || !/^[0-9a-f]{64}$/.test(pass)) {
      lock('Sign-in failed. Check the login or contact the owner.',true);
      return;
    }
    secret = pass;
    await connect();
  };
  $('check').onclick = () => { if (pairing) void connect(); };
  async function connect(){
    const result = await request({action:'status'});
    if (!result) return;
    expires = Date.parse(result.expires);
    if (!Number.isFinite(expires)) return lock('Could not confirm the access period.',true);
    if (!checkExpiry()) return;
    $('expiry').textContent = 'Access until ' + new Date(expires).toLocaleString(undefined,{
      month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'
    });
    $('login').hidden = $('pair').hidden = true;
    $('screen-name').textContent = 'Workspace';
    if (result.standard === true) {
      if (typeof result.can_write !== 'boolean') return lock('Cannot verify permissions. Ask the owner to check access.',true);
      if (!pairing) {
        // A previously issued basic login may have been upgraded by its owner.
        $('enter-hub').onclick = event => {
          event.preventDefault();
          if (!checkProfile() || !checkExpiry()) return;
          try {
            if (localStorage.getItem(key) !== null) return block(profileWarning);
            sessionStorage.setItem(tabKey,secret);
            location.replace($('enter-hub').href);
          } catch {
            try { sessionStorage.removeItem(tabKey); } catch {}
            block('Could not open the Hub in this tab.');
          }
        };
      }
      $('enter-hub').hidden = false;
      $('lock').hidden = false;
      $('lock').textContent = pairing ? 'Close' : 'Sign out';
      notice(result.can_write ? 'Edits enabled. The owner can review saved changes.' :
        'View only. The owner must enable edits before you can save changes.');
      $('enter-hub').focus();
      return;
    }
    if (result.standard !== undefined && result.standard !== false) return lock('Could not confirm access.',true);
    $('lock').textContent = pairing ? 'Close' : 'Sign out';
    $('lock').hidden = $('workspace').hidden = false;
    notice('Connected. Choose what to read.');
    $('areas').firstElementChild.focus();
  }
  $('lock').onclick = () => lock(pairing ? 'Check the connection to reopen records.' : 'Signed out.');
  function describe(item){
    if (area === 'clients') return [item.name,[item.phone,item.email,item.address,item.notes].filter(Boolean).join('\n')];
    if (area === 'schedule') return [item.title,[item.date,item.note].filter(Boolean).join('\n')];
    return [item.text,item.done ? 'Completed' : 'Open'];
  }
  function render(){
    const config = areas[area];
    $('heading').textContent = config.label + ' · ' + records.length;
    $('add').textContent = 'Add ' + config.singular;
    $('records').hidden = false;
    $('filter').hidden = !records.length;
    const search = $('filter').value.toLocaleLowerCase().trim();
    const list = document.createDocumentFragment();
    for (const item of records){
      const [name,details] = describe(item);
      if (search && !(name + ' ' + details).toLocaleLowerCase().includes(search)) continue;
      const row = document.createElement('li'), content = document.createElement('div');
      const main = document.createElement('strong'), sub = document.createElement('small');
      main.textContent = name;
      sub.textContent = details;
      content.append(main,sub);
      row.append(content);
      if (area !== 'schedule' || item.editable === true){
        const edit = document.createElement('button');
        edit.textContent = 'Edit';
        edit.setAttribute('aria-label','Edit ' + config.singular + ' · ' + name);
        edit.onclick = () => openEditor(item);
        row.append(edit);
      } else {
        const label = document.createElement('span');
        label.textContent = 'Read only';
        row.append(label);
      }
      list.append(row);
    }
    $('items').replaceChildren(list);
    $('empty').hidden = !!$('items').childElementCount;
    $('empty').textContent = search ? 'No matching records.' : 'No records yet.';
  }
  for (const [id,config] of Object.entries(areas)){
    const b = document.createElement('button');
    b.textContent = 'Read ' + config.label.toLowerCase();
    b.onclick = async () => {
      if (sending) return;
      clearRecords();
      const result = await request({action:'read',area:id});
      if (!result) return;
      if (!Array.isArray(result.items) || (id !== 'clients' && typeof result.revision !== 'string'))
        return lock('Could not verify these records. Reconnect and try again.',true);
      area = id;
      records = result.items;
      revision = result.revision;
      b.setAttribute('aria-pressed','true');
      notice();
      render();
    };
    $('areas').append(b);
  }
  $('filter').oninput = () => { if (records) render(); };
  function openEditor(item){
    if (!area || sending || !checkProfile() || !checkExpiry()) return;
    editing = item;
    $('title').textContent = (item ? 'Edit ' : 'Add ') + areas[area].singular;
    $('save').textContent = item ? 'Save changes' : 'Add ' + areas[area].singular;
    for (const [name,label,type,max,required] of areas[area].fields){
      const group = document.createElement('label');
      const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
      if (type !== 'textarea') input.type = type;
      input.name = name;
      input.autocomplete = 'off';
      input.spellcheck = false;
      if (max) input.maxLength = max;
      input.required = !!required;
      if (type === 'checkbox'){
        input.checked = !!item?.[name];
        group.append(input,label);
      } else {
        input.defaultValue = item?.[name] ?? '';
        input.oninput = () => input.setCustomValidity('');
        group.append(label,input);
      }
      $('fields').append(group);
    }
    $('editor').showModal();
  }
  $('add').onclick = () => openEditor(null);
  $('cancel').onclick = closeEditor;
  $('editor').oncancel = event => { event.preventDefault(); if (!sending) closeEditor(); };
  $('form').onsubmit = async event => {
    event.preventDefault();
    if (!area || sending || !checkProfile() || !checkExpiry()) return;
    const fields = {};
    for (const [name,,type] of areas[area].fields){
      const input = $('form').elements.namedItem(name);
      if (editing && type !== 'checkbox' && input.value === input.defaultValue) continue;
      const value = type === 'checkbox' ? input.checked : input.value.trim();
      if (input.required && !value){
        input.setCustomValidity('Please enter a value.');
        input.reportValidity();
        return;
      }
      if (!editing || value !== (editing[name] ?? '')) fields[name] = value;
    }
    if (!Object.keys(fields).length) return closeEditor();
    const expected = area === 'clients' ? (editing ? editing.revision : '0') : revision;
    if (typeof expected !== 'string') return lock('Read the latest records before editing.',true);
    const p = {action:editing ? 'edit' : 'add',area,expected,fields};
    if (editing) p.id = editing.id;
    const result = await request(p);
    if (!result) return;
    const saved = (editing ? 'Changes saved.' : 'Record added.');
    closeEditor();
    if (!result.after || !result.id || typeof result.revision !== 'string'){
      clearRecords();
      notice(saved + ' Read the list again to see the latest records.');
      return;
    }
    const item = {...result.after,id:result.id};
    if (area === 'clients') item.revision = result.revision;
    else revision = result.revision;
    if (p.action === 'add') records.push(item);
    else records = records.map(old => old.id === p.id ? item : old);
    $('filter').value = '';
    render();
    notice(saved);
  };
  window.addEventListener('storage',() => { if (secret) checkProfile(); });
  window.addEventListener('pagehide',() => lock(''));
  window.addEventListener('pageshow',event => {
    if (secret) checkProfile();
    else if (event.persisted) void start();
  });
  document.addEventListener('visibilitychange',() => {
    if (secret && checkProfile() && expires) checkExpiry();
  });
  void start();
})();
