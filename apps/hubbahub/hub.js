 
 
(() => {
  const key='hub-sound-settings-v1', entries=new Map();
   
   
  const iphone=/iPhone|iPod/i.test(navigator.userAgent);
  const isMuted=p=>p.muted===true||(iphone&&!p.phoneSoundChoice);
  let revision=0;
  let saved={volume:70,muted:iphone,disabled:[]};
  try{const s=JSON.parse(localStorage.getItem(key));if(s)saved={volume:Number.isFinite(s.volume)?Math.max(0,Math.min(100,s.volume)):70,muted:isMuted(s),disabled:Array.isArray(s.disabled)?s.disabled:[]};}catch{}
  const db=new Promise((resolve,reject)=>{const r=indexedDB.open('hub-sound-files-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.catch(()=>{});
  async function storage(mode,action){const database=await db;return new Promise((resolve,reject)=>{const tx=database.transaction('files',mode),r=action(tx.objectStore('files'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Audio could not be saved.'));});}
  const emit=()=>window.dispatchEvent(new Event('hub-sound-settings'));
  function persist(next){revision++;if(iphone)next.phoneSoundChoice=true;saved=next;emit();try{localStorage.setItem(key,JSON.stringify(next));}catch{}storage('readwrite',s=>s.put(next,'__preferences')).catch(()=>window.dispatchEvent(new Event('hub-sound-save-error')));}
  window.HubSoundPreferences={
    entries,get state(){return {...saved,disabled:[...saved.disabled]};},
    get level(){return saved.muted?0:saved.volume/100;},
    enabled(id){return !saved.disabled.includes(id);},
    register(id,a,label){a.dataset.soundId=id;entries.set(id,{id,a,label,original:a.src,name:'Default',url:null});},
    configure(patch){persist({...saved,...patch});},
    async restore(){try{const prefs=await storage('readonly',s=>s.get('__preferences'));if(!revision&&prefs&&Number.isFinite(prefs.volume)&&Array.isArray(prefs.disabled)){saved={volume:Math.max(0,Math.min(100,prefs.volume)),muted:isMuted(prefs),disabled:prefs.disabled};emit();}}catch{}for(const e of entries.values()){try{const file=await storage('readonly',s=>s.get(e.id));if(file){e.url=URL.createObjectURL(file);e.a.src=e.url;e.name=file.name||'Custom audio';}}catch{}}},
    async upload(id,file){if(!file)return;if(file.size>20*1024*1024)throw Error('Choose audio under 20 MB.');if(!file.size)throw Error('This file is empty.');const e=entries.get(id);await HubSounds.validateFile(file);await storage('readwrite',s=>s.put(file,id));HubSounds.stopAll();if(e.url){HubSounds.release(e.url);URL.revokeObjectURL(e.url);}e.url=URL.createObjectURL(file);e.a.src=e.url;e.name=file.name;await HubSounds.load(e.a);emit();},
    async reset(id){const e=entries.get(id);await storage('readwrite',s=>s.delete(id));HubSounds.stopAll();if(e.url){HubSounds.release(e.url);URL.revokeObjectURL(e.url);}e.url=null;e.a.src=e.original;e.name='Default';await HubSounds.load(e.a);emit();}
  };
  addEventListener('DOMContentLoaded',()=>{
    const section=document.createElement('details');section.className='settings-accordion sound-settings';
    section.innerHTML='<summary>Sounds</summary><div class="accordion-content"><div class="sound-master"><label for="soundVolume">Sound effects <output id="soundVolumeValue"></output></label><div class="sound-volume-row"><input id="soundVolume" type="range" min="0" max="100" step="1" aria-label="Sound effects volume"><button type="button" id="soundMute" aria-label="Mute sound effects" aria-pressed="false">Mute</button></div></div><div class="sound-rows"></div><p class="sound-status" role="status"></p></div>';
    document.querySelector('#panel .settings').append(section);
    const status=section.querySelector('[role=status]'),rows=section.querySelector('.sound-rows');
    const icons={play:'<path d="m8 5 11 7-11 7Z"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',reset:'<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>'};
    const icon=(name)=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
    for(const e of entries.values()){
      const row=document.createElement('div');row.className='sound-row';row.dataset.sound=e.id;
      const info=document.createElement('div');info.className='sound-info';const title=document.createElement('label');title.htmlFor='sound-enabled-'+e.id;title.textContent=e.label;const name=document.createElement('span');name.className='sound-filename';info.append(title,name);
      const toggle=document.createElement('input');toggle.type='checkbox';toggle.role='switch';toggle.id=title.htmlFor;toggle.setAttribute('aria-label',e.label+' sound');
      const actions=document.createElement('div');actions.className='sound-actions';
      const file=document.createElement('input');file.type='file';file.accept='audio/*,.mp3,.wav,.ogg,.m4a,.flac';file.hidden=true;
      for(const [action,label] of [['play','Preview'],['upload','Upload'],['reset','Restore default']]){const b=document.createElement('button');b.type='button';b.dataset.action=action;b.title=label+' '+e.label;b.setAttribute('aria-label',b.title);b.innerHTML=icon(action);b.onclick=async()=>{try{status.textContent='';if(action==='play'){await HubSounds.preview(e.id);}else if(action==='upload')file.click();else{b.disabled=true;await HubSoundPreferences.reset(e.id);status.textContent=e.label+' restored.';}}catch(err){status.textContent=err.message;}finally{sync();}};actions.append(b);}
      file.onchange=async()=>{row.setAttribute('aria-busy','true');try{await HubSoundPreferences.upload(e.id,file.files[0]);status.textContent=e.label+' saved.';}catch(err){status.textContent='Not saved: '+err.message;}finally{file.value='';row.removeAttribute('aria-busy');sync();}};
      toggle.onchange=()=>{try{const disabled=new Set(saved.disabled);toggle.checked?disabled.delete(e.id):disabled.add(e.id);persist({...saved,disabled:[...disabled]});}catch{status.textContent='Settings could not be saved.';sync();}};
      row.append(info,toggle,actions,file);rows.append(row);
    }
    function sync(){const volume=section.querySelector('#soundVolume');volume.value=saved.volume;section.querySelector('output').textContent=saved.muted?'Muted':saved.volume+'%';const mute=section.querySelector('#soundMute');mute.setAttribute('aria-pressed',String(saved.muted));mute.textContent=saved.muted?'Unmute':'Mute';mute.setAttribute('aria-label',saved.muted?'Unmute sound effects':'Mute sound effects');for(const e of entries.values()){const row=rows.querySelector('[data-sound="'+e.id+'"]');row.querySelector('.sound-filename').textContent=e.name;row.querySelector('.sound-filename').title=e.name;row.querySelector('input[type=checkbox]').checked=!saved.disabled.includes(e.id);row.querySelector('[data-action=reset]').disabled=!e.url;row.querySelector('[data-action=play]').disabled=saved.muted||saved.volume===0||saved.disabled.includes(e.id);}}
    section.querySelector('#soundVolume').oninput=event=>{try{persist({...saved,volume:Number(event.target.value)});}catch{status.textContent='Volume could not be saved.';sync();}};
    section.querySelector('#soundMute').onclick=()=>{try{persist({...saved,muted:!saved.muted});}catch{status.textContent='Mute could not be saved.';sync();}};
    addEventListener('hub-sound-save-error',()=>{status.textContent='Changes are active for this session; device storage is unavailable.';});addEventListener('hub-sound-settings',sync);HubSounds.ready.then(sync);sync();
  });
})();

 
(() => {
  if(window.HubSounds)return;
  const context=window.AudioContext?new AudioContext():null,buffers=new Map(),active=new WeakMap(),loading=[];
  const prefs=window.HubSoundPreferences,master=context?.createGain();if(master)master.connect(context.destination);
  const make=(file,volume)=>{const a=new Audio(new URL('assets/sounds/'+file+'?v=instant-2',document.baseURI).href);a.preload='auto';a.volume=volume;if(context)loading.push(fetch(a.src).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();}).then(bytes=>context.decodeAudioData(bytes)).then(buffer=>buffers.set(a.src,buffer)).catch(()=>{}));return a;};
  const sounds={expand:make('expand-swipe.wav',.38),collapse:make('collapse-swipe.wav',.34),ping:make('ping.wav',.22),notification:make('notification.wav',.22),register:make('register-chime.mp3',.72)};
  const hoverAudio=make('hover-typing.wav',.30);hoverAudio.loop=true;
  const clicks=[1,2,3].map(i=>make('click-'+i+'.wav',.16)),menu=make('menu-bell.wav',.35),voices=new Set();
  for(const [id,a,label] of [['menu',menu,'Menu'],['hover',hoverAudio,'Hover typing'],['expand',sounds.expand,'Expand'],['collapse',sounds.collapse,'Collapse'],...clicks.map((a,i)=>['click'+(i+1),a,'Click '+(i+1)]),['ping',sounds.ping,'Success'],['notification',sounds.notification,'Notification']])prefs.register(id,a,label);
  prefs.register('register',sounds.register,'Cash register');
  async function load(a){if(!context)return;const bytes=await fetch(a.src).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();});buffers.set(a.src,await context.decodeAudioData(bytes));}
  function stopAll(){clearTimeout(clickTimer);stopHover(true);[menu,hoverAudio,...clicks,...Object.values(sounds),...voices].forEach(stop);voices.clear();}
  function applyVolume(){if(master)master.gain.value=prefs.level;for(const e of prefs.entries.values())e.a.volume=e.a._baseVolume*prefs.level;for(const a of voices)a.volume=(a._baseVolume||menu._baseVolume)*prefs.level;if(!prefs.level)stopAll();else{for(const e of prefs.entries.values())if(!prefs.enabled(e.id)){stop(e.a);if(e.id==='hover')stopHover(true);if(e.id==='menu'){voices.forEach(stop);voices.clear();}}}}
  for(const e of prefs.entries.values())e.a._baseVolume=e.a.volume;
  addEventListener('hub-sound-settings',applyVolume);
  const restored=prefs.restore().then(()=>Promise.all([...prefs.entries.values()].filter(e=>e.url).map(e=>load(e.a).catch(()=>{}))));
  let actionAt=-Infinity,featuredAt=-Infinity,feedbackAt=-Infinity,clickAt=-Infinity,lastClick=-1,clickTimer;
  let menuBlocked=false;
  const stop=a=>{a.pause();try{active.get(a)?.stop();}catch{}active.delete(a);};
  const play=a=>{if(!prefs.level||!prefs.enabled(a.dataset.soundId))return Promise.resolve();const buffer=buffers.get(a.src);if(buffer&&context.state==='suspended'&&navigator.userActivation?.isActive)return context.resume().then(()=>play(a));if(buffer&&context.state==='running'){stop(a);const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=a._baseVolume||a.volume;source.connect(gain).connect(master);active.set(a,source);source.onended=()=>{source.disconnect();gain.disconnect();if(active.get(a)===source)active.delete(a);a.dispatchEvent(new Event('ended'));};source.start();return Promise.resolve();}a.currentTime=0;return a.play();};
  const unlock=()=>{if(prefs.level&&context?.state==='suspended')context.resume().catch(()=>{});};
  document.addEventListener('pointerdown',unlock,{capture:true});document.addEventListener('keydown',unlock,{capture:true});
  function click(){const now=performance.now();if(now-clickAt<65)return;clickAt=now;let i=Math.floor(Math.random()*(lastClick<0?3:2));if(lastClick>=0&&i>=lastClick)i++;lastClick=i;clicks.forEach(stop);play(clicks[i])?.catch(()=>{});}
  const hoverChoices='.widget-library-item,.restore-widget-button,.palette-presets button,.palette-saved-choice,.hub-page-nav [data-page-index],.hub-page-arrow,.page-selector-list [data-hub-page],.page-selector-compact,.fd-launch-card';
  const tableCells='td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]';
  const tableControls='input:not([type=hidden]),textarea,select,button,a[href],summary,[contenteditable]:not([contenteditable=false]),[role=button],[role=checkbox],[role=switch],[role=link],[role=gridcell],[onclick],[tabindex]:not([tabindex="-1"])';
  const hoverBlocked='[inert],:disabled,[aria-disabled=true],[readonly],[aria-readonly=true],[hidden]';
  function hoverTarget(target){
    if(!target?.closest||target.closest(hoverBlocked))return null;
    if(target.closest('[data-calendar-audio]'))return null;
    if(target.closest('.lead-location,.lead-map,.lead-no-map,.lead-property,[data-map-toggle],[data-property-open],[data-edit-panorama],.map-container,.mapboxgl-map,.leaflet-container,.gm-style,iframe'))return null;
    const choice=target.closest(hoverChoices);if(choice)return choice;
    if(target.closest('.ops-root,.ops-dialog,.field-calendar')){
       
      const control=target.closest('button,a[href],summary,select,input:not([type=hidden]),[role=button],[role=tab],[role=option],[role=menuitem],[role=checkbox],[role=switch],[role=link],[draggable=true],[data-cal-preview],.field-calendar .cal-cell');
      if(control)return control;
      const linked=target.closest('label')?.control;
      return linked&&!linked.closest(hoverBlocked)&&linked.type!=='hidden'?linked:null;
    }
    const cell=target.closest(tableCells);if(!cell)return null;
    if(cell.matches(tableControls))return cell;
     
    return [...cell.querySelectorAll(tableControls)].some(control=>!control.closest(hoverBlocked)&&control.getClientRects().length)?cell:null;
  }
  let hoverSource=null,hoverGain=null,hoverIdleTimer,hoverStopTimer,hoverLast=-Infinity,hoverFallback=false;
  function stopHover(immediate=false){
    if(!immediate&&hoverStopTimer)return;
    clearTimeout(hoverIdleTimer);clearTimeout(hoverStopTimer);hoverIdleTimer=hoverStopTimer=0;
    if(immediate){const source=hoverSource;hoverSource=null;hoverGain=null;try{source?.stop();}catch{}hoverAudio.pause();hoverFallback=false;return;}
    if(hoverGain&&hoverSource&&context?.state==='running'){
      const now=context.currentTime;hoverGain.gain.cancelAndHoldAtTime(now);hoverGain.gain.linearRampToValueAtTime(0,now+.025);
      hoverStopTimer=setTimeout(()=>stopHover(true),30);
    }else{hoverAudio.pause();hoverFallback=false;}
  }
  function continueHover(){
    if(!prefs.level||!prefs.enabled('hover'))return;
    clearTimeout(hoverIdleTimer);clearTimeout(hoverStopTimer);hoverIdleTimer=hoverStopTimer=0;
    const buffer=buffers.get(hoverAudio.src);
    if(buffer&&context?.state==='running'){
      if(!hoverSource){
        const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=0;source.connect(gain).connect(master);hoverSource=source;hoverGain=gain;
        source.onended=()=>{source.disconnect();gain.disconnect();if(hoverSource===source){hoverSource=null;hoverGain=null;}};source.start();
      }
      const now=context.currentTime;hoverGain.gain.cancelAndHoldAtTime(now);hoverGain.gain.linearRampToValueAtTime(hoverAudio._baseVolume,now+.015);
    }else if(!context&&!hoverFallback){hoverFallback=true;hoverAudio.currentTime=0;hoverAudio.play().catch(()=>{hoverFallback=false;});}
    hoverIdleTimer=setTimeout(()=>stopHover(),100);
  }
  function hoverFeedback(event){
    if(document.hidden||event.pointerType==='touch'||event.buttons)return;
    if(!event.isTrusted&&!(window.GesturePointer?.active&&event.pointerId===2147483000))return;
    const choice=hoverTarget(event.target);if(!choice){stopHover();return;}
    const now=performance.now();if(now-hoverLast<40)return;hoverLast=now;continueHover();
  }
  document.addEventListener('pointerover',hoverFeedback,{passive:true});
  document.addEventListener('pointermove',hoverFeedback,{passive:true});
  addEventListener('blur',()=>stopHover(true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopHover(true);});
  document.addEventListener('pointerout',event=>{if(!hoverTarget(event.relatedTarget))stopHover();},{passive:true});
   
  const calendarNotes={
    tap:[523.25],pick:[659.25,880],flip:[392,523.25],back:[523.25,392],
    time:[440,659.25],schedule:[587.33,880],save:[523.25,659.25,783.99,1046.5],
    move:[659.25,987.77],undo:[783.99,587.33],bump:[246.94,196]
  };
  const dayNotes=[392,440,523.25,587.33,659.25,783.99,880];
  let lastNote=-Infinity;
  function playCalendar(kind='tap'){
    if(!context||!prefs.level||!prefs.enabled('calendar')||document.hidden)return;
    const now=performance.now(),tap=kind==='tap',win=kind==='save',hover=Number.isInteger(kind);
    if(tap&&now-lastNote<58||hover&&(!prefs.enabled('hover')||context.state!=='running'||now-lastNote<100))return;
    lastNote=featuredAt=feedbackAt=now;clearTimeout(clickTimer);stopHover(true);unlock();
    if(context.state==='closed')return;
    const notes=hover?[dayNotes[kind]]:calendarNotes[kind]||calendarNotes.tap;
    notes.forEach((hz,i)=>{
      const t=context.currentTime+i*(win ? .066 : .043),length=win ? .24 : tap ? .064 : .12;
      const tone=context.createOscillator(),env=context.createGain();
      tone.type=win||hover?'sine':'triangle';
      tone.frequency.setValueAtTime(hz*(tap?1.32:1.025),t);
      tone.frequency.exponentialRampToValueAtTime(hz,t+.024);
      env.gain.setValueAtTime(.0001,t);
      env.gain.exponentialRampToValueAtTime(hover ? .036 : tap ? .065 : win ? .14 : .093,t+.006);
      env.gain.exponentialRampToValueAtTime(.0001,t+length);
      tone.connect(env);env.connect(master);
      tone.onended=()=>{tone.disconnect();env.disconnect();};
      tone.start(t);tone.stop(t+length+.005);
    });
  }
  window.HubSounds={
    playCalendar,
    ready:Promise.all([...loading,restored]),stopAll,load,release:url=>buffers.delete(url),
    async validateFile(file){if(!context)throw Error('Custom audio requires Web Audio support.');await context.decodeAudioData(await file.arrayBuffer()).catch(()=>{throw Error('Choose a supported audio file.');});},
    async preview(id){await window.HubSounds.ready;stopAll();unlock();await play(prefs.entries.get(id).a);},
    playRegister(){
      stopHover(true);featuredAt=feedbackAt=performance.now();clearTimeout(clickTimer);
      play(sounds.register)?.catch(()=>{});
    },
    playMenuClose(){stopHover(true);featuredAt=feedbackAt=performance.now();clearTimeout(clickTimer);if(active.has(sounds.collapse)||!sounds.collapse.paused)return;play(sounds.collapse)?.catch(()=>{});},
    playStartup(){},
    playMenuOpen(){if(!prefs.level||!prefs.enabled('menu'))return;featuredAt=performance.now();clearTimeout(clickTimer);const a=menu.cloneNode();a.volume=menu.volume;a._baseVolume=menu._baseVolume;voices.add(a);a.addEventListener('ended',()=>voices.delete(a),{once:true});play(a)?.then(()=>{menuBlocked=false;}).catch(e=>{voices.delete(a);menuBlocked=e.name==='NotAllowedError';});},
    notify(kind='notification'){if(performance.now()-actionAt>2000)return;featuredAt=performance.now();clearTimeout(clickTimer);play(kind==='success'?sounds.ping:sounds.notification)?.catch(()=>{});}
  };
  applyVolume();
  function feedback(kind){const now=performance.now();if(now-actionAt>800||now-feedbackAt<120)return;feedbackAt=featuredAt=now;clearTimeout(clickTimer);clicks.forEach(stop);stop(sounds.expand);stop(sounds.collapse);play(sounds[kind])?.catch(()=>{});}
  function userAction(event){
    if(!event.isTrusted||event.target.closest?.('.sound-settings'))return;if(event.type==='keydown'&&(!['Enter',' '].includes(event.key)||event.repeat))return;actionAt=performance.now();
    if(event.target.closest?.('[data-calendar-audio]'))return;
    if(menuBlocked&&document.querySelector('#panel.open')){menuBlocked=false;window.HubSounds.playMenuOpen();}
    const jump=event.target.closest?.('[data-fd-action="jump"]'),root=jump?.closest('.fd-root'),section=root?.querySelector('#fd-'+jump.dataset.path);
    if(section&&!section.open)queueMicrotask(()=>{if(root.querySelector('#fd-'+jump.dataset.path)?.open)feedback('expand');});
    const control=event.target.closest?.('button,a[href],summary,select,input[type=checkbox],input[type=radio],[role=button],[role=tab],[role=switch]');
    if(event.type==='click'&&control&&!control.matches(':disabled,[aria-disabled=true],#openMenu,#menuEdgeTrigger')&&!control.closest('[data-fd-grab],[data-fd-bill-grab],[data-fd-payroll-grab],[data-fd-expense-grab],[data-fd-resize],.angle-dial,.board-knob-dial')){const started=actionAt;clearTimeout(clickTimer);clickTimer=setTimeout(()=>{if(featuredAt<started)click();},0);}
  }
  document.addEventListener('click',userAction,true);document.addEventListener('keydown',userAction,true);
  new MutationObserver(records=>{
    if(performance.now()-actionAt>800)return;let collapsed=false;
    for(const {target,attributeName,oldValue} of records){
      if(!target.isConnected)continue;
      const openedDetails=attributeName==='open'&&target.matches('details')&&oldValue===null&&target.open;
      if((attributeName==='open'||attributeName==='aria-expanded')&&target.closest('[data-calendar-audio]'))continue;
      const openedControl=attributeName==='aria-expanded'&&oldValue==='false'&&target.getAttribute('aria-expanded')==='true'&&!target.matches('#openMenu,#menuEdgeTrigger,#minimizedToggle,.hub-page-reveal');
      const restoredWidget=attributeName==='hidden'&&target.matches('.widget')&&oldValue!==null&&!target.hidden;
      const focusedWidget=attributeName==='class'&&target.matches('.widget.focused')&&!(oldValue||'').split(/\s+/).includes('focused');
      if(openedDetails||openedControl||restoredWidget||focusedWidget){feedback('expand');return;}
      collapsed||=(attributeName==='open'&&target.matches('details')&&oldValue!==null&&!target.open)||(attributeName==='aria-expanded'&&oldValue==='true'&&target.getAttribute('aria-expanded')==='false')||(attributeName==='hidden'&&target.matches('.widget')&&oldValue===null&&target.hidden)||(attributeName==='class'&&target.matches('.widget')&&!target.classList.contains('focused')&&(oldValue||'').split(/\s+/).includes('focused'));
    }
    if(collapsed)feedback('collapse');
  }).observe(document.documentElement,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['open','aria-expanded','hidden','class']});
})();





const detachedFinanceTypes = new Set();
const removedWidgetTypes = new Set(['browser','analytics','links','system','launcher','moon','radar','opsHomeBase']);

    

    const $ = id => document.getElementById(id);
    

    const root = document.documentElement;
    

    const appIconSheet = 'assets/images/app-icons.png';
    

    const appIconSheetObjectURL = appIconSheet;
    

    const background = $('background');
    

    const panel = $('panel');
    

    const overlay = $('overlay');
    

    let parallax = localStorage.getItem('hub-parallax') !== 'false';

    

    let settingsPinned = false;
    let settingsHoverOpenedAt = 0;
    function setMenu(open) {
      if (open && !panel.classList.contains('open')) { settingsHoverOpenedAt=performance.now(); window.HubSounds?.playMenuOpen(); }
      if (!open && panel.classList.contains('open')) window.HubSounds?.playMenuClose();
      if (!open) settingsPinned = false;
      

      const topbar = document.querySelector('.topbar');
       
      panel.classList.toggle('open', open);
      overlay.classList.toggle('open', open);
      document.body.classList.toggle('menu-open', open);
      panel.setAttribute('aria-hidden', String(!open));
      $('openMenu').setAttribute('aria-expanded', String(open));$('menuEdgeTrigger').setAttribute('aria-expanded',String(open));$('menuEdgeTrigger').setAttribute('aria-label',open?'Close settings':'Open settings');
      $('menuEdgeTrigger').setAttribute('aria-expanded', String(open));
      $('openMenu').setAttribute('aria-label', open ? 'Close settings' : 'Open settings');
      $('openMenu').setAttribute('title', open ? 'Close settings' : 'Open settings');
    }

    

    $('openMenu').onclick = event => { event.stopPropagation(); const close=settingsPinned && panel.classList.contains('open'); setMenu(!close); settingsPinned=!close; };
    $('menuEdgeTrigger').onclick=event=>$('openMenu').onclick(event);
    $('openMenu').onpointerenter = event => { if(event.pointerType==='mouse'){clearTimeout(edgeMenuTimer);setMenu(true);} };
    $('openMenu').onpointerleave = () => panel.onpointerleave();
    

    let edgeMenuTimer = 0;
    

    $('menuEdgeTrigger').onpointerenter = event => {
      if(event.pointerType !== 'mouse') return;
      clearTimeout(edgeMenuTimer);
      if (panel.classList.contains('open') || document.body.classList.contains('content-dragging') || $('addWidget')?.matches(':hover')) return;
      clearTimeout(edgeMenuTimer);
      setMenu(true);
    };
    

    $('menuEdgeTrigger').onpointerleave = () => panel.onpointerleave();
    $('menuEdgeHover').onpointerenter = $('menuEdgeTrigger').onpointerenter;
    $('menuEdgeHover').onpointerleave = () => panel.onpointerleave();
    

    panel.onpointerenter = () => clearTimeout(edgeMenuTimer);
    

    panel.onpointerleave = () => {
      clearTimeout(edgeMenuTimer);
      edgeMenuTimer = setTimeout(() => {
        

        const active = document.activeElement;
        if (!settingsPinned && !panel.matches(':hover') && !$('menuEdgeTrigger').matches(':hover') && !$('menuEdgeHover').matches(':hover') && !$('openMenu').matches(':hover') && !active?.matches('input, select, textarea')) setMenu(false);
      }, Math.max(650, 1000 - (performance.now() - settingsHoverOpenedAt)));
    };
    

    const allMenuSections = () => [...panel.querySelectorAll('.settings-accordion, .style-subsection-accordion')];
    

    const toggleAllSections = $('toggleAllSections');
    

    function syncSectionControlButtons() {
      

      const collapse = allMenuSections().some(section => section.open);
      toggleAllSections.classList.toggle('all-sections-open', collapse);
      toggleAllSections.setAttribute('aria-label', collapse ? 'Collapse all settings sections' : 'Expand all settings sections');
      toggleAllSections.setAttribute('title', collapse ? 'Collapse all' : 'Expand all');
    }
    

    toggleAllSections.onclick = () => {
      

      const expand = !allMenuSections().some(section => section.open);
      allMenuSections().forEach(section => { section.open = expand; });
      if(!expand)panel.scrollTo({top:0,behavior:'smooth'});
      syncSectionControlButtons();
    };
    

    panel.addEventListener('toggle', syncSectionControlButtons, true);
    

    overlay.onclick = () => setMenu(false);
    

    addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel.classList.contains('open')) setMenu(false);
    });

    

    function setBackgroundColor(value) {
      root.style.setProperty('--bg', value);
      $('bgColor').value = value;
      localStorage.setItem('hub-bg-color', value);
    }

    

    function setMenuColor(value) {
      root.style.setProperty('--menu', value);
      root.style.setProperty('--basic-widget', value);
      syncButtonInk();
      $('menuColor').value = value;
      localStorage.setItem('hub-menu-color', value);
    }

    

     
    function syncButtonInk(){
      const menu=root.style.getPropertyValue('--menu')||'#101426',accent=root.style.getPropertyValue('--button-primary')||'#2563eb';
      const light=opsAccentText(menu)==='#000000',pole=light?0:255;
      const channels=accent.slice(1).match(/../g).map(v=>parseInt(v,16));
      const mix=channels.map(v=>Math.round(v+(pole-v)*(light?.25:.5)));
      root.style.setProperty('--button-ink','#'+mix.map(v=>v.toString(16).padStart(2,'0')).join(''));
    }
    function buttonTone(hex,primary=true){
      const c=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255),max=Math.max(...c),min=Math.min(...c),d=max-min,l=(max+min)/2;
      const saturation=d===0?0:d/(1-Math.abs(2*l-1));
      if(saturation>=.32&&l>=.2&&l<=.7)return hex;
      let h=d===0?215:max===c[0]?60*(((c[1]-c[2])/d)%6):max===c[1]?60*((c[2]-c[0])/d+2):60*((c[0]-c[1])/d+4);
      h=(h+360)%360;
      const light=primary?.44:Math.min(.58,Math.max(.28,l)),sat=Math.max(saturation,primary?.58:.32);
      const chroma=(1-Math.abs(2*light-1))*sat,x=chroma*(1-Math.abs((h/60)%2-1)),m=light-chroma/2;
      const channels=h<60?[chroma,x,0]:h<120?[x,chroma,0]:h<180?[0,chroma,x]:h<240?[0,x,chroma]:h<300?[x,0,chroma]:[chroma,0,x];
      return '#'+channels.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');
    }
    function setAccent(value) {
      root.style.setProperty('--accent', value);
      root.style.setProperty('--ops-active-text', opsAccentText(value));
      const action=buttonTone(value);root.style.setProperty('--button-primary',action);root.style.setProperty('--button-primary-text',opsAccentText(action));
      syncButtonInk();
      $('accentColor').value = value;
      localStorage.setItem('hub-accent', value);
    }
    function opsAccentText(hex){const rgb=hex.slice(1).match(/.{2}/g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#000000':'#ffffff';}
    function setMenu2Color(value){root.style.setProperty('--menu-2',value);root.style.setProperty('--menu-2-text',opsAccentText(value));$('menu2Color').value=value;localStorage.setItem('hub-menu-2-color',value);}
    function setAccent2(value){const action=buttonTone(value,false);root.style.setProperty('--button-secondary',action);root.style.setProperty('--button-secondary-text',opsAccentText(action));root.style.setProperty('--accent-2',value);root.style.setProperty('--ops-inactive-text',opsAccentText(value));$('accent2Color').value=value;localStorage.setItem('hub-accent-2',value);}

    

    function setFontFamily(value) {
      

      const selector = $('fontFamily');
      

      const allowed = [...selector.options].map(option => option.value);
      

      const family = allowed.includes(value) ? value : allowed[0];
      root.style.setProperty('--hub-font', family);
      selector.value = family;
      localStorage.setItem('hub-font-family', family);
    }

    

    function setFontColor(value) {
      root.style.setProperty('--font-color', value);
      $('fontColor').value = value;
      localStorage.setItem('hub-font-color', value);
    }

    

    function setFontSize(value) {
      

      const size = Math.max(85, Math.min(120, Number(value) || 100));
      root.style.setProperty('--hub-font-size', `${16 * size / 100}px`);
      $('fontSize').value = size;
      $('fontSizeValue').textContent = `${size}%`;
      localStorage.setItem('hub-font-size', String(size));
    }

    setBackgroundColor(localStorage.getItem('hub-bg-color') || '#DA34C0');
    setMenuColor(localStorage.getItem('hub-menu-color') || '#9437ED');
    setAccent(localStorage.getItem('hub-accent') || '#50D7C8');
    setMenu2Color(localStorage.getItem('hub-menu-2-color') || '#442666');
    setAccent2(localStorage.getItem('hub-accent-2') || '#33445E');
    setFontFamily(localStorage.getItem('hub-font-family') || "Manrope, 'Segoe UI', sans-serif");
    setFontColor(localStorage.getItem('hub-font-color') || '#F7F8FA');
    setFontSize(localStorage.getItem('hub-font-size') || '100');

    

    $('bgColor').oninput = event => setBackgroundColor(event.target.value);
    

    $('menuColor').oninput = event => setMenuColor(event.target.value);
    $('menu2Color').oninput = event => setMenu2Color(event.target.value);
    $('accent2Color').oninput = event => setAccent2(event.target.value);
    

    $('accentColor').oninput = event => setAccent(event.target.value);
    

    $('fontFamily').onchange = event => setFontFamily(event.target.value);
    

    $('fontColor').oninput = event => setFontColor(event.target.value);
    

    $('fontSize').oninput = event => setFontSize(event.target.value);

     
     
    

    const colorLab = $('colorLab');
    

    const colorTargets = $('colorTargets');
    

    const colorWheel = $('colorWheel');
    

    const colorValue = $('colorValue');
    

    const colorValueReadout = $('colorValueReadout');
    

    const colorHex = $('colorHex');
    

    const colorTargetDefinitions = [['paletteColorA','Color A'],['paletteColorB','Color B']];
    

    let activeColorInput = null;
    

    let pickerHue = 180, pickerSat = 62, pickerVal = 84;

    

    function normalizeHex(value) {
      

      const raw = String(value || '').trim();
      if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toUpperCase();
      if (/^#[0-9a-f]{3}$/i.test(raw)) return ('#' + [...raw.slice(1)].map(c => c + c).join('')).toUpperCase();
      return null;
    }
    

    function hexToHsv(hex) {
      

      const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
      

      const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min;
      

      let h = 0;
      if (d) { if (max === r) h = 60 * (((g-b)/d) % 6); else if (max === g) h = 60 * ((b-r)/d + 2); else h = 60 * ((r-g)/d + 4); }
      if (h < 0) h += 360;
      return [h, max ? d/max*100 : 0, max*100];
    }
    

    function hsvToHex(h,s,v) {
      s/=100; v/=100; const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
      

      let rp=0,gp=0,bp=0;
      if(h<60){rp=c;gp=x}else if(h<120){rp=x;gp=c}else if(h<180){gp=c;bp=x}else if(h<240){gp=x;bp=c}else if(h<300){rp=x;bp=c}else{rp=c;bp=x}
      

      const toHex=n=>Math.round((n+m)*255).toString(16).padStart(2,'0');
      return ('#'+toHex(rp)+toHex(gp)+toHex(bp)).toUpperCase();
    }
    

    function refreshColorTargetSwatches() {
      colorTargets.querySelectorAll('.color-target').forEach(button => {
        

        const input = $(button.dataset.colorTarget);
        if (input) button.style.setProperty('--target-color', input.value);
      });
    }
    

    function positionColorWheelCursor() {
      

      const radius = pickerSat / 100 * 50;
      

      const angle = pickerHue * Math.PI / 180;
      

      const x = 50 + Math.sin(angle) * radius;
      

      const y = 50 - Math.cos(angle) * radius;
      colorWheel.style.setProperty('--picker-x', `${x}%`);
      colorWheel.style.setProperty('--picker-y', `${y}%`);
      colorWheel.style.setProperty('--picker-value', String(pickerVal / 100));
      colorValue.style.setProperty('--active-picker-color', hsvToHex(pickerHue, pickerSat, 100));
      colorValueReadout.textContent = `${Math.round(pickerVal)}%`;
    }
    

    function syncColorLabFromInput(input) {
      if (!input) return;
      activeColorInput = input;
      

      const hex = normalizeHex(input.value) || '#FFFFFF';
      [pickerHue,pickerSat,pickerVal] = hexToHsv(hex);
      colorValue.value = Math.round(pickerVal);
      colorHex.value = hex;
      positionColorWheelCursor();
      colorTargets.querySelectorAll('.color-target').forEach(button => button.classList.toggle('active', button.dataset.colorTarget === input.id));
      refreshColorTargetSwatches();
    }
    

    function applyColorLabValue() {
      if (!activeColorInput) return;
      

      const hex = hsvToHex(pickerHue,pickerSat,pickerVal);
      activeColorInput.value = hex;
      activeColorInput.dispatchEvent(new Event('input', { bubbles: true }));
      colorHex.value = hex;
      colorValue.value = Math.round(pickerVal);
      positionColorWheelCursor();
      refreshColorTargetSwatches();
    }
    colorTargetDefinitions.forEach(([id,label]) => {
      

      const input = $(id);
      if (!input) return;
      

      const button = document.createElement('button');
      button.type = 'button'; button.className = 'color-target'; button.dataset.colorTarget = id;
      button.innerHTML = `<span class="color-target-swatch"></span><span class="color-target-name"></span>`;
      button.querySelector('.color-target-name').textContent = label;
      

      button.onclick = () => syncColorLabFromInput(input);
      

      input.addEventListener('input', () => { if (activeColorInput === input) syncColorLabFromInput(input); else refreshColorTargetSwatches(); });
      colorTargets.appendChild(button);
    });
    

    const setWheelFromPointer = event => {
      

      const rect = colorWheel.getBoundingClientRect();
      

      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      

      let dx = event.clientX - cx, dy = event.clientY - cy;
      

      const maxRadius = rect.width / 2;
      

      const distance = Math.hypot(dx, dy);
      if (distance > maxRadius) { const scale = maxRadius / distance; dx *= scale; dy *= scale; }
      pickerSat = Math.min(100, Math.hypot(dx, dy) / maxRadius * 100);
      pickerHue = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      applyColorLabValue();
    };
    

    colorWheel.onpointerdown = event => {
      event.preventDefault();
      colorWheel.setPointerCapture(event.pointerId);
      setWheelFromPointer(event);
      

      colorWheel.onpointermove = setWheelFromPointer;
      

      const finish = () => { colorWheel.onpointermove = null; colorWheel.onpointerup = null; colorWheel.onpointercancel = null; };
      

      colorWheel.onpointerup = finish;
      

      colorWheel.onpointercancel = finish;
    };
    

    colorValue.oninput = () => { pickerVal = Number(colorValue.value); applyColorLabValue(); };
    

    colorHex.onchange = () => {
      

      const hex = normalizeHex(colorHex.value);
      if (!hex) { colorHex.value = activeColorInput?.value || '#FFFFFF'; return; }
      activeColorInput.value = hex;
      activeColorInput.dispatchEvent(new Event('input', { bubbles:true }));
      syncColorLabFromInput(activeColorInput);
    };
    syncColorLabFromInput($('paletteColorA'));

    

    const listDensityOrder = ['standard', 'semi', 'compact'];
    

    function setListDensity(value) {
      

      const density = listDensityOrder.includes(value) ? value : 'standard';
      document.body.dataset.listDensity = density;
      document.querySelectorAll('[data-density]').forEach(button => {
        

        const active = button.dataset.density === density;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      localStorage.setItem('hub-list-density', density);
    }
    

    document.querySelectorAll('[data-density]').forEach(button => button.onclick = () => setListDensity(button.dataset.density));
    setListDensity(localStorage.getItem('hub-list-density') || 'standard');

    

    document.querySelectorAll('label.setting input[type="color"]').forEach(input => {
      

      input.closest('label').addEventListener('click', event => {
        if (event.target !== input) event.preventDefault();
      });
    });

    

    const menuSections = [...document.querySelectorAll('.settings-accordion')];
    menuSections.forEach(section => { if (!section.hasAttribute('open')) section.open = false; });
    document.querySelector('.colors-section').open = true;
    syncSectionControlButtons();

    

    function updateParallax() {
      $('parallaxToggle').classList.toggle('on', parallax);
      $('parallaxToggle').setAttribute('aria-checked', String(parallax));
      background.classList.toggle('parallax', parallax);
      $('parallaxSpeed').closest('.setting').hidden = !parallax || $('parallaxToggle').closest('.setting').hidden;
      if (!parallax) background.style.transform = 'scale(1.25)';
      localStorage.setItem('hub-parallax', String(parallax));
    }

    

    $('parallaxToggle').onclick = () => {
      parallax = !parallax;
      updateParallax();
    };

    

    function setParallaxSpeed(value) {
      

      const speed = Math.min(10, Math.max(1, Number(value) || 6));
      $('parallaxSpeed').value = speed;
      $('speedValue').textContent = speed;
      root.style.setProperty('--parallax-speed', `${620 - speed * 58}ms`);
      localStorage.setItem('hub-parallax-speed', String(speed));
    }

    updateParallax();
    setParallaxSpeed(localStorage.getItem('hub-parallax-speed') || 6);
    

    $('parallaxSpeed').oninput = event => setParallaxSpeed(event.target.value);

    

    let manipulatingWidget = false;
    

    let parallaxFrame = 0;
    

    let parallaxPointer = null;

    

    addEventListener('pointermove', event => {
      if (!parallax || manipulatingWidget || backgroundMode !== 'image' || matchMedia('(pointer: coarse)').matches) return;
      parallaxPointer = { x: event.clientX, y: event.clientY };
      if (parallaxFrame) return;
      parallaxFrame = requestAnimationFrame(() => {
        parallaxFrame = 0;
        if (!parallaxPointer) return;
        

        const x = (parallaxPointer.x / innerWidth - .5) * -180;
        

        const y = (parallaxPointer.y / innerHeight - .5) * -180;
        background.style.transform = `scale(1.25) translate(${x}px, ${y}px)`;
      });
    }, { passive: true });

    

    function setWidgetTheme(theme) {
      

      const basic = theme === 'basic';
      document.body.classList.toggle('widget-basic', basic);
      $('widgetThemeToggle').classList.toggle('on', !basic);
      $('widgetThemeToggle').setAttribute('aria-checked', String(!basic));
      localStorage.setItem('hub-widget-theme', theme);
    }

    

    $('widgetThemeToggle').onclick = () => setWidgetTheme(document.body.classList.contains('widget-basic') ? 'fancy' : 'basic');
    setWidgetTheme(localStorage.getItem('hub-widget-theme') || 'fancy');

    

    const widgetControls = [...document.querySelectorAll('[data-widget-var]')];

    

    

    function applyWidgetControl(control, value) {
      if (control.id === 'widgetRadius') {
        value = Math.max(0, Math.min(40, Number.isFinite(Number(value)) ? Number(value) : 18));
        localStorage.setItem('hub-widgetRadius', String(value));
      }
      

      const unit = control.dataset.unit || '';
      root.style.setProperty(control.dataset.widgetVar, `${value}${unit}`);
      if(control.id==='widgetHeader'){root.style.setProperty('--ops-header-1',value);root.style.setProperty('--ops-header-1-text',opsAccentText(value));}
      if(control.id==='widgetHeader2')root.style.setProperty('--ops-header-2-text',opsAccentText(value));
      control.value = value;
      

      const output = control.parentElement.querySelector('.range-value');
      if (output) output.textContent = value;
      if (control.id === 'widgetGradientAngle') {
        

        const angle = ((Math.round(Number(value) / 5) * 5) % 360 + 360) % 360;
        $('widgetGradientDial').style.setProperty('--dial-angle', `${angle}deg`);
        $('widgetGradientDial').setAttribute('aria-valuenow', String(angle));
        $('widgetGradientAngleValue').textContent = `${angle}°`;
      }
    }

    

    widgetControls.forEach(control => {
      

      const saved = localStorage.getItem(`hub-${control.id}`);
      applyWidgetControl(control, saved ?? control.defaultValue);
      

      control.addEventListener('input', () => {
        applyWidgetControl(control, control.value);
        localStorage.setItem(`hub-${control.id}`, control.value);
      });
    });

    

    function bindAngleDial(dial, input, onChange) {
      

      const setFromPointer = event => {
        

        const rect = dial.getBoundingClientRect();
        

        const degrees = Math.atan2(event.clientY - (rect.top + rect.height / 2), event.clientX - (rect.left + rect.width / 2)) * 180 / Math.PI + 90;
        onChange(degrees);
      };
      

      dial.onpointerdown = event => {
        event.preventDefault();
        dial.setPointerCapture(event.pointerId);
        setFromPointer(event);
        

        dial.onpointermove = setFromPointer;
        

        const finish = () => { dial.onpointermove = null; dial.onpointerup = null; dial.onpointercancel = null; };
        

        dial.onpointerup = finish;
        

        dial.onpointercancel = finish;
      };
      

      dial.onkeydown = event => {
        if (!['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        

        const direction = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1;
        onChange(Number(input.value) + direction * (event.shiftKey ? 15 : 5));
      };
    }

    bindAngleDial($('widgetGradientDial'), $('widgetGradientAngle'), value => {
      

      const angle = ((Math.round(Number(value) / 5) * 5) % 360 + 360) % 360;
      applyWidgetControl($('widgetGradientAngle'), angle);
      localStorage.setItem('hub-widgetGradientAngle', String(angle));
      $('widgetGradientAngle').dispatchEvent(new Event('input', {bubbles:true}));
    });

    

    $('resetWidget').onclick = () => {
      widgetControls.forEach(control => {
        localStorage.removeItem(`hub-${control.id}`);
        applyWidgetControl(control, control.defaultValue);
      });
    };

    

    const baseWidgetTemplate = $('widget1').cloneNode(true);



    


    

    const HubCanonicalSizing = (() => {
      

      const revision = '15.0-responsive';
      

      const schemaVersion = 1;
      

      const grid = Object.freeze({ module: 200, gap: 20 });
       
       
       
      

      const footprints = Object.freeze({
        icon: Object.freeze({ label: 'Icon', columns: 1, rows: 1 }),
        'sub-compact': Object.freeze({ label: 'Sub-Compact', columns: 2, rows: 1 }),
        compact: Object.freeze({ label: 'Compact', columns: 2, rows: 2 }),
        mobile: Object.freeze({ label: 'Mobile', columns: 2, rows: 3 }),
        wide: Object.freeze({ label: 'Three-column', columns: 3, rows: 3 }),
        'half-full': Object.freeze({ label: 'Half-Full', columns: 4, rows: 2 }),
        full: Object.freeze({ label: 'Full', columns: 4, rows: 4 })
      });
      

      const states = Object.freeze(Object.keys(footprints));
      

      const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

      

      function geometry(state, dimensions = grid) {
        if (!owns(footprints, state) || !dimensions) return null;
        const { module, gap } = dimensions;
        if (!Number.isFinite(module) || module <= 0 || !Number.isFinite(gap) || gap < 0) return null;
        const { columns, rows } = footprints[state];
        

        const width = columns * module + (columns - 1) * gap;
        

        const height = rows * module + (rows - 1) * gap;
        if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
        return Object.freeze({ width, height });
      }

      

      const sizes = Object.freeze(Object.fromEntries(states.map(state => [state,
        Object.freeze({ ...footprints[state], ...geometry(state) })
      ])));

       
       
       
       
       
      

      const definitions = {
        financialdashboard: ['full', ['compact','mobile','half-full','full'], 'confirmed'],
        clientPortal: ['full', ['mobile','wide','half-full','full'], 'confirmed'],
        clock: ['icon', ['icon','sub-compact','compact'], 'confirmed'],
        weather: ['half-full', ['icon','sub-compact','compact','mobile','wide','half-full','full'], 'confirmed'],
        calendar: ['icon', ['icon','sub-compact','compact','mobile','wide','half-full','full'], 'confirmed'],
        filedrop: ['compact', ['sub-compact','compact','mobile','half-full','full'], 'confirmed'],
        pageselector: ['sub-compact', ['icon','sub-compact','compact','mobile','half-full','full'], 'confirmed'],
        browser: ['half-full', ['compact','mobile','half-full','full'], 'confirmed'],
        calculator: ['mobile', ['compact','mobile','half-full','full'], 'confirmed'],
        performance: ['half-full', ['icon','sub-compact','compact','half-full','full'], 'confirmed'],
        solar: ['sub-compact', ['icon','sub-compact','compact'], 'confirmed'],
        moon: ['sub-compact', ['icon','sub-compact','compact'], 'confirmed'],
        radar: ['sub-compact', ['sub-compact','compact','mobile','wide','half-full','full'], 'confirmed'],
        drive: ['compact', ['sub-compact','compact','mobile','wide','half-full','full'], 'confirmed'],
        photos: ['wide', ['mobile','wide','half-full','full'], 'confirmed'],
        todo: ['mobile', ['sub-compact','compact','mobile','wide','half-full','full'], 'confirmed'],
        reminders: ['mobile', ['sub-compact','compact','mobile','wide','half-full','full'], 'confirmed'],
        notes: ['mobile', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        gmail: ['mobile', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        projects: ['mobile', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        billcenter: ['full', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        cashflow: ['full', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        financialoverview: ['half-full', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        payroll: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        latebills: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        equipment: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        insurance: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        creditaccounts: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        financialactionplan: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        operations: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        operatingcosts: ['compact', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        financial: ['compact', ['compact','mobile','wide','half-full','full'], 'proposed'],
        music: ['sub-compact', ['sub-compact','compact','mobile'], 'proposed'],
        youtube: ['sub-compact', ['sub-compact','compact','mobile','wide','half-full','full'], 'proposed'],
        analytics: ['compact', ['compact','mobile','wide','half-full','full'], 'proposed'],
        system: ['compact', ['icon','sub-compact','compact','half-full','full'], 'proposed'],
        launcher: ['compact', ['icon','sub-compact','compact','mobile'], 'proposed'],
        links: ['compact', ['icon','sub-compact','compact','mobile'], 'proposed'],
        gestures: ['wide', ['compact','mobile','wide','half-full','full'], 'confirmed'],
        tagim: ['mobile', ['compact','mobile','wide','half-full','full'], 'proposed']
      };

      

      function makeContract(type, definition) {
        const [defaultState, allowed, defaultStatus] = definition;
        

        const openingIndex = allowed.indexOf(defaultState);
        return Object.freeze({
          type, defaultState, defaultStatus,
          minimumState: allowed[0] || null,
          allowedStates: Object.freeze([...allowed]),
          shrinkSequence: Object.freeze(allowed.slice(0, openingIndex + 1).reverse()),
          expansionSequence: Object.freeze(allowed.slice(openingIndex)),
           
           
          growthOrder: Object.freeze([...allowed]),
          shrinkOrder: Object.freeze([...allowed].reverse()),
          preparedStates: Object.freeze([...allowed]),
          validation: 'Code checked; final Edge visual review pending',
          autoShrinkEnabled: true
        });
      }

      

      const contracts = Object.freeze(Object.fromEntries(Object.entries(definitions)
        .map(([type, definition]) => [type, makeContract(type, definition)])));
      

      const unknownContract = makeContract('empty', [null, [], 'unassigned']);
      

      function contract(widgetOrType) {
        

        const type = typeof widgetOrType === 'string' ? widgetOrType : widgetOrType?.dataset?.contentType;
        return owns(contracts, type) ? contracts[type] : unknownContract;
      }

      

      function matchFootprint(width, height, tolerance = 1) {
        if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0 ||
            !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 2) return null;
        return states.find(state => Math.abs(width - sizes[state].width) <= tolerance &&
          Math.abs(height - sizes[state].height) <= tolerance) || null;
      }

      

      function canAutoShrink(widgetOrType, state) {
        

        const spec = contract(widgetOrType);
        return spec.autoShrinkEnabled && spec.allowedStates.includes(state) && spec.preparedStates.includes(state);
      }

       
       
      

      function legacyStateForGeometry(width, height) {
        if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null;
        return width >= 520 && height >= 300 ? 'desktop' : width >= 340 && height >= 220 ? 'mobile' : width >= 220 && height >= 140 ? 'compact' : 'icon';
      }

       
       
       
      

      function inspect(widget) {
        if (!widget?.isConnected || !widget.classList?.contains('widget')) return null;
        

        const layout = { width: widget.offsetWidth, height: widget.offsetHeight };
        

        const rect = widget.getBoundingClientRect();
        return {
          revision, phase: 'canonical', type: widget.dataset.contentType || 'empty',
          contract: contract(widget),
          durable: durableWidgetGeometry(widget),
          layout,
          presented: { width: rect.width, height: rect.height },
          footprint: widget.hidden ? null : matchFootprint(layout.width, layout.height),
          legacyState: widget.dataset.responsiveState || null,
          layoutPolicy: activeHubLayoutPolicy,
          activeStateOwner: 'canonical'
        };
      }

      

      function stateForGeometry(width, height, widgetOrType, previous = null) {
        

        const spec = contract(widgetOrType);
        

        const allowed = spec.allowedStates.length ? spec.allowedStates : states;
        if (!Number.isFinite(width) || !Number.isFinite(height)) return spec.minimumState || 'icon';
        

        const fitting = allowed.filter(state => state !== 'wide').filter(state => sizes[state].width <= width + 2 && sizes[state].height <= height + 2)
          .sort((a,b) => sizes[b].width * sizes[b].height - sizes[a].width * sizes[a].height);
        

        const next = fitting[0] || spec.minimumState || 'icon';
        if (previous && allowed.includes(previous) && next !== previous) {
          

          const current = sizes[previous], target = sizes[next];
          if (target.width * target.height < current.width * current.height &&
              width >= current.width - 18 && height >= current.height - 14) return previous;
           
           
        }
        return next;
      }

      return Object.freeze({ revision, schemaVersion, phase: 'canonical',
        grid, states, sizes, contracts, contract, geometry, matchFootprint,
        canAutoShrink, legacyStateForGeometry, stateForGeometry, inspect });
    })();


    

    const RESPONSIVE_STATES = HubCanonicalSizing.states;

    

    const WIDGET_ICON_MIN = Object.freeze({ width: 168, height: 112 });
    

    const WIDGET_MIN_SIZE = WIDGET_ICON_MIN;

    

    function detectLayoutProfile(width = innerWidth, height = innerHeight) {
      if (width < 420 || height < 360) return 'icon';
      if (width < 680 || height < 500) return 'compact';
      if (width < 760) return 'mobile';
      return 'desktop';
    }

    

    let activeLayoutProfile = 'desktop';  
    

    let activeViewportProfile = detectLayoutProfile();
    

     
     
     
    function phoneDisplay(){
      return matchMedia('(any-pointer: coarse)').matches && Math.min(screen.width,screen.height)<=600;
    }
    let activeLayoutMode = localStorage.getItem('hub-arrangement-mode') || (phoneDisplay() || (matchMedia('(pointer: coarse)').matches && innerWidth < 760) ? 'responsive' : 'freeform');
    let snapToGridEnabled = localStorage.getItem('hub-snap-to-grid') !== 'false';
    let guidelinesEnabled = localStorage.getItem('hub-guidelines') !== 'false';
    

    let activeProfileViewport = { width: innerWidth, height: innerHeight };
    localStorage.setItem(`hub-responsive-seed-v2-${activeLayoutProfile}`, 'trusted');
    document.body.dataset.hubViewportProfile = activeViewportProfile;
    

    const HUB_MODE_BREAKPOINTS = Object.freeze({ mobileMax: 639, tabletMax: 759, hysteresis: 24 });
    

    const HUB_COLLISION_RULES = Object.freeze({ edgeTolerance: 8, gapFloor: 8, overlapTolerance: 1, recoveryBuffer: 48, desktopMargin: 12 });
    

    const HUB_DESKTOP_COMPRESSION = Object.freeze({ minimumScale: .9, fullScaleEpsilon: .008 });
    

    function rawHubMode(width = innerWidth) { return activeLayoutMode === 'responsive' && width <= HUB_MODE_BREAKPOINTS.mobileMax ? 'mobile' : 'desktop'; }
    

    function stableHubMode(current, width = innerWidth) { return rawHubMode(width); }
    let activeHubMode = rawHubMode();
    

    let activeHubLayoutPolicy = 'freeform';
    

    let responsiveFlowReason = 'none';
    

    let responsiveFlowOrder = [];
    

    let pendingHubLayoutEvaluation = false;
    

    let lastDesktopAuthoringViewport = { width: Math.max(document.documentElement.clientWidth || innerWidth, 1280), height: innerHeight };
    document.body.dataset.hubMode = activeHubMode;
    document.body.dataset.hubLayout = activeHubLayoutPolicy;
    document.body.dataset.hubFlowReason = responsiveFlowReason;

    

    const FLOW_PRESENTATION_STATES = HubCanonicalSizing.states;
    

    const RESPONSIVE_CAPABILITY_DEFAULTS = Object.freeze({ canonical: HubCanonicalSizing.contract(null) });
    

    const widgetResponsiveContract = Object.freeze(Object.fromEntries(Object.entries(HubCanonicalSizing.contracts)
      .map(([type,canonical])=>[type,Object.freeze({canonical})])));

    

    function widgetResponsiveCapability(widgetOrType) {
      

      const type = typeof widgetOrType === 'string' ? widgetOrType : widgetOrType?.dataset?.contentType;
      return type && widgetResponsiveContract[type] ? widgetResponsiveContract[type] : RESPONSIVE_CAPABILITY_DEFAULTS;
    }

    

    function widgetIconMinimum(widgetOrType) {
      

      const type = typeof widgetOrType === 'string' ? widgetOrType : widgetOrType?.dataset?.contentType;
      

      const custom = type ? widgetResponsiveContract[type]?.iconMin : null;
      return custom || WIDGET_ICON_MIN;
    }

    

    const widgetCatalogCategoryByType = Object.freeze({
      weather:'Weather', solar:'Weather', moon:'Weather', radar:'Weather',
      financialdashboard:'Financial', financeaccounts:'Financial', checkallocator:'Financial', financesandbox:'Financial', equipment:'Financial', operatingcosts:'Financial', cashflow:'Financial', billcenter:'Financial', payroll:'Financial', financial:'Financial', financialoverview:'Financial', financialactionplan:'Financial', creditaccounts:'Financial', latebills:'Financial', insurance:'Financial',
      browser:'Productivity',filedrop:'Productivity',todo:'Productivity', notes:'Productivity', reminders:'Productivity', calendar:'Productivity', projects:'Productivity', drive:'Productivity', gmail:'Productivity',
      performance:'System', system:'System', analytics:'System', tagim:'System', gestures:'System',
      operations:'Operations', operatingcosts:'Operations', equipment:'Operations',
      music:'Media', youtube:'Media', photos:'Media',
      clock:'Utilities', launcher:'Utilities', links:'Utilities'
    });

    

    const widgetDefaultSizeContract = Object.freeze({
      default: Object.freeze({width:460,height:280}),
      ...Object.fromEntries(Object.entries(HubCanonicalSizing.contracts)
        .map(([type,contract])=>[type,HubCanonicalSizing.geometry(contract.defaultState)]))
    });

    

    const widgetCatalogRegistry = Object.freeze(
      [...document.querySelectorAll('.add-widgets-section .widget-library-item[data-content-type]')].map(source => {
        

        const type = source.dataset.contentType;
        return Object.freeze({
          type,
          label: source.querySelector('span')?.textContent?.trim() || type,
          icon: source.querySelector('svg')?.outerHTML || '',
          category: widgetCatalogCategoryByType[type] || 'Utilities',
          defaultSize: Object.freeze({ ...(widgetDefaultSizeContract[type] || widgetDefaultSizeContract.default) }),
          canonical: widgetResponsiveCapability(type).canonical
        });
      })
    );

    

    function financialOpeningGeometry(){
      const scale=desktopInteractionScale(),top=Math.max(60,innerHeight*.057),bottom=24;
      return {width:(innerWidth>=1200?innerWidth*.6:Math.max(280,innerWidth-24))/scale,height:Math.max(260,innerHeight-top-bottom)/scale,x:0,y:(top-bottom)/2/scale};
    }
    function preferredWidgetGeometry(type) {
      if(type==='spreadsheet')return {width:Math.min(940,innerWidth-32),height:Math.min(620,Math.max(300,innerHeight-100))};
      if(type==='opsCRM')return {width:Math.min(1600,innerWidth-32),height:Math.max(300,innerHeight-80)};
      if(type.startsWith('ops'))return {width:Math.min(960,innerWidth-32),height:Math.max(300,innerHeight-100)};
      if(type==='financialdashboard')return financialOpeningGeometry();
      if (type === 'performance') return {width:660,height:510};
      if (type === 'youtube') return {width:Math.min(640,innerWidth-24),height:Math.min(550,innerHeight-80)};
      if (type === 'weather') return {width:900,height:720};
      if (type === 'financialoverview' || type === 'financial') return {width:960,height:650};
      if (['checkallocator','cashflow','financesandbox','financeaccounts','projects'].includes(type)) return {width:640,height:500};
      if (['billcenter','payroll','equipment','insurance','creditaccounts','operatingcosts','latebills','financialactionplan'].includes(type)) return {width:520,height:430};
      return {...(widgetDefaultSizeContract[type] || widgetDefaultSizeContract.default)};
    }
    

    function preferredDesktopWidgetGeometry(type) { return preferredWidgetGeometry(type); }
    

    function responsiveStateFor(widget,width,height) {
      if (!widget.classList.contains('focused') && isResponsiveFlowActive() && FLOW_PRESENTATION_STATES.includes(widget.dataset.flowState)) return widget.dataset.flowState;
      return HubCanonicalSizing.stateForGeometry(width,height,widget,widget.dataset.responsiveState);
    }


    

    function durableWidgetGeometry(widget) {
      

      const number = (name, fallback = 0) => Number.parseFloat(widget.style.getPropertyValue(name)) || fallback;
      return {
        x: number('--widget-x'), y: number('--widget-y'),
        width: Math.max(widgetIconMinimum(widget).width, number('--widget-width', widgetDefaultSizeContract.default.width)),
        height: Math.max(widgetIconMinimum(widget).height, number('--widget-height', widgetDefaultSizeContract.default.height))
      };
    }

    

    function durableWidgetRect(widget, geometry = durableWidgetGeometry(widget)) {
      

      const left = innerWidth / 2 - scrollX + geometry.x - geometry.width / 2;
      

      const top = innerHeight / 2 - scrollY + geometry.y - geometry.height / 2;
      return { ...geometry, left, top, right: left + geometry.width, bottom: top + geometry.height };
    }

    

    function isResponsiveFlowActive() { return activeHubLayoutPolicy === 'flow'; }
    

    function isDesktopFreeform() { return activeHubLayoutPolicy === 'freeform'; }

    

    function responsiveFlowWidgets() {
      return currentWidgets().filter(widget => !widget.hidden && !widget.classList.contains('focused'));
    }

    

    function flowMetrics(){
      

      const style=getComputedStyle(document.body);
      

      const gap=parseFloat(style.columnGap)||12;
      

      const left=parseFloat(style.paddingLeft)||gap,right=parseFloat(style.paddingRight)||gap;
      return {width:Math.max(1,(document.documentElement.clientWidth||innerWidth)-left-right),gap};
    }
    

    function flowColumnCount(){
      if(phoneDisplay())return innerWidth>=680?4:2;
      const {width,gap}=flowMetrics();
      return Math.max(1,Math.min(4,Math.floor((width+gap)/(Math.min(168,HubCanonicalSizing.grid.module)+gap))));
    }
    

    function buildResponsivePackingPlan(widgets,columns){
      const {width:usable,gap}=flowMetrics();
      if(phoneDisplay()){
        return widgets.map(widget=>{
          const type=widget.dataset.contentType;
          const contract=HubCanonicalSizing.contract(widget),g=durableWidgetGeometry(widget);
          const icon=contract.allowedStates.includes('icon')&&
            (g.width===widgetDefaultSizeContract.default.width||g.width<=245||
             type==='weather'&&g.width>=800||g.height<=220&&['solar','moon'].includes(type));
          if(icon)return {widget,state:'icon',span:1,height:Math.floor((usable-gap*(columns-1))/columns),promotion:'none'};
          const short=g.height<=245&&contract.allowedStates.includes('sub-compact');
          const state=short?'sub-compact':contract.allowedStates.includes('mobile')&&g.height>445?'mobile':'compact';
          const height=short?222:Math.max(340,Math.min(innerHeight-102,Math.max(406,g.height)));
          return {widget,state,span:columns,height,promotion:'none'};
        });
      }
      

      const plans=widgets.map(widget=>{
        

        const contract=HubCanonicalSizing.contract(widget),g=durableWidgetGeometry(widget);
        

        const eligible=contract.allowedStates.map(state=>({state,...HubCanonicalSizing.sizes[state]}))
          .filter(size=>size.width<=usable+1&&size.width*size.height<=g.width*g.height+1)
          .sort((a,b)=>b.width*b.height-a.width*a.height);
        

        const state=eligible[0]?.state||contract.minimumState||'compact';
        

        const size=HubCanonicalSizing.sizes[state];
        return {widget,state,span:Math.min(columns,size.columns),height:size.height,promotion:'none'};
      });
       
       
      

      const columnWidth=(usable-gap*(columns-1))/columns;
      

      let row=[],used=0;
      

      const finishRow=()=>{
        if(!row.length)return;
        while(used<columns){
          

          const smallest=row.reduce((a,b)=>a.span<=b.span?a:b);
          smallest.span++;used++;
        }
        

        const height=Math.max(...row.map(plan=>plan.state==='icon'
          ? Math.min(HubCanonicalSizing.grid.module,columnWidth*plan.span+gap*(plan.span-1)) : plan.height));
        row.forEach(plan=>{plan.height=height;});
        row=[];used=0;
      };
      plans.forEach(plan=>{
        if(used+plan.span>columns)finishRow();
        row.push(plan);used+=plan.span;
        if(used===columns)finishRow();
      });
      finishRow();
      return plans;
    }


    

    function deriveResponsiveFlowOrder() {
      

      const entries = currentWidgets().filter(widget => !widget.hidden).map(widget => ({ widget, g: durableWidgetGeometry(widget) }));
      entries.sort((a, b) => a.g.y - b.g.y || a.g.x - b.g.x || a.g.width - b.g.width || a.g.height - b.g.height || a.widget.id.localeCompare(b.widget.id, undefined, { numeric: true }));
      

      const rows = [];
      entries.forEach(entry => {
        

        const last = rows.at(-1);
        

        const tolerance = Math.max(48, Math.min(entry.g.height, last?.height || entry.g.height) * 0.28);
        if (!last || Math.abs(entry.g.y - last.anchorY) > tolerance) rows.push({ anchorY: entry.g.y, height: entry.g.height, items: [entry] });
        else {
          last.items.push(entry);
          last.anchorY = last.items.reduce((sum, item) => sum + item.g.y, 0) / last.items.length;
          last.height = Math.max(last.height, entry.g.height);
        }
      });
      return rows.flatMap(row => row.items.sort((a, b) => a.g.x - b.g.x || a.g.y - b.g.y || a.g.width - b.g.width || a.g.height - b.g.height || a.widget.id.localeCompare(b.widget.id, undefined, { numeric: true })).map(entry => entry.widget.id));
    }


    

    function desktopIntentRect(widget, viewportWidth, viewportHeight) {
      

      const g = durableWidgetGeometry(widget);
      

      const left = viewportWidth / 2 + g.x - g.width / 2;
      

      const top = viewportHeight / 2 + g.y - g.height / 2;
      return { ...g, left, top, right: left + g.width, bottom: top + g.height };
    }

    

    

    const HubPressurePlanner = (() => {
      

      const EPS = .5;
      

      const overlap = (a,b,gap=0) => a.left < b.left+b.width+gap-EPS && a.left+a.width+gap > b.left+EPS &&
        a.top < b.top+b.height+gap-EPS && a.top+a.height+gap > b.top+EPS;
      

      const contains = (a,b) => b.left >= a.left-EPS && b.top >= a.top-EPS &&
        b.left+b.width <= a.left+a.width+EPS && b.top+b.height <= a.top+a.height+EPS;
      

      const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
      

      const area = r => r.width*r.height;

       
       
      

      function pack(items,width,height,gap,preserve=true) {
        

        let free=[{left:0,top:0,width:width+gap,height:height+gap}];
        

        const placed=new Map();
        

        function occupy(box){
          

          const used={...box,width:box.width+gap,height:box.height+gap};
          

          const next=[];
          for(const slot of free){
            if(!overlap(slot,used)){next.push(slot);continue;}
            if(used.left>slot.left+EPS)next.push({...slot,width:used.left-slot.left});
            if(used.left+used.width<slot.left+slot.width-EPS)next.push({...slot,left:used.left+used.width,width:slot.left+slot.width-used.left-used.width});
            if(used.top>slot.top+EPS)next.push({...slot,height:used.top-slot.top});
            if(used.top+used.height<slot.top+slot.height-EPS)next.push({...slot,top:used.top+used.height,height:slot.top+slot.height-used.top-used.height});
          }
          free=next.filter((r,i)=>r.width>EPS&&r.height>EPS&&!next.some((o,j)=>i!==j&&contains(o,r)&&(!contains(r,o)||j<i)));
        }
        

        const fits=box=>box.left>=-EPS&&box.top>=-EPS&&box.left+box.width<=width+EPS&&box.top+box.height<=height+EPS;
        if(preserve){
          for(const item of items){
            

            const box={...item,left:item.preferredLeft,top:item.preferredTop};
            if(fits(box)&&[...placed.values()].every(p=>!overlap(p,box,gap))){placed.set(item.id,box);occupy(box);}
          }
        }
        

        const pending=items.filter(i=>!placed.has(i.id)).sort((a,b)=>area(b)-area(a)||a.order-b.order);
        for(const item of pending){
          

          let best=null;
          for(const slot of free){
            if(item.width+gap>slot.width+EPS||item.height+gap>slot.height+EPS)continue;
            

            const left=preserve?clamp(item.preferredLeft,slot.left,slot.left+slot.width-item.width-gap):slot.left;
            

            const top=preserve?clamp(item.preferredTop,slot.top,slot.top+slot.height-item.height-gap):slot.top;
            

            const distance=Math.abs(left-item.preferredLeft)+Math.abs(top-item.preferredTop);
            

            const score=distance+(slot.width*slot.height-area(item))*.00001;
            if(!best||score<best.score-EPS||(Math.abs(score-best.score)<EPS&&(top<best.top||top===best.top&&left<best.left)))best={...item,left,top,score};
          }
          if(!best)return null;
          placed.set(item.id,best);occupy(best);
        }
        return placed;
      }
      

      function attempt(items,width,height,gap){return pack(items,width,height,gap,true)||pack(items,width,height,gap,false);}

      

      function plan(input,options){
        const {width,height,margin=12,gap=20,minGap=8,minScale=.9,allowOverlap=false}=options;
        

        const packingGaps = [...new Set([gap, Math.max(minGap, gap * .75), Math.min(gap, minGap)])];
        

        const fitAtGaps = (items, width, height, scale=1) => {
          for (const spacing of packingGaps) {
            

            const packed = attempt(items, width, height, spacing / scale);
            if (packed) return packed;
          }
          return null;
        };
        

        const usableW=Math.max(1,width-margin*2),usableH=Math.max(1,height-margin*2);
        

        const items=input.map((r,order)=>({...r,order,width:r.width,height:r.height,
          preferredLeft:r.x+width/2-r.width/2-margin,preferredTop:r.y+height/2-r.height/2-margin,state:null}));
        

        const result=(packed,stage,scale=1)=>({viable:true,stage,scale,canvasHeight:height,
          rects:new Map([...packed].map(([id,r])=>[id,{...r,layoutWidth:r.width,layoutHeight:r.height,
            left:margin+r.left*scale,top:margin+r.top*scale,width:r.width*scale,height:r.height*scale}]))});
        

        const native=items.map(i=>({...i,left:i.preferredLeft,top:i.preferredTop}));
        

        const inside=native.every(r=>r.left>=-EPS&&r.top>=-EPS&&r.left+r.width<=usableW+EPS&&r.top+r.height<=usableH+EPS);
        

        const clear=allowOverlap||native.every((r,i)=>native.slice(i+1).every(other=>!overlap(r,other)));
        if(inside&&clear)return result(new Map(native.map(r=>[r.id,r])),'native');
        

        let packed=fitAtGaps(items,usableW,usableH);
        if(packed)return result(packed,'pack');

         
         
         
        

        const condensed=items.map(i=>({...i}));
        

        const maximumSteps=items.reduce((sum,i)=>sum+(i.candidates?.length||0),0);
        for(let step=0;step<maximumSteps;step++){
          

          let choice=null;
          for(const item of condensed){
            

            const candidates=(item.candidates||[]).filter(c=>c.width<=item.width+EPS&&c.height<=item.height+EPS&&area(c)<area(item)-EPS);
            candidates.sort((a,b)=>area(b)-area(a));
            

            const next=candidates[0];if(!next)continue;
            

            const benefit=(area(item)-area(next)) + Math.max(0,item.width-usableW)*usableH;
            

            const score=benefit/Math.max(1,item.cost||1);
            if(!choice||score>choice.score+EPS||(Math.abs(score-choice.score)<EPS&&item.order<choice.item.order))choice={item,next,score};
          }
          if(!choice)break;
          Object.assign(choice.item,{width:choice.next.width,height:choice.next.height,state:choice.next.state});
          packed=fitAtGaps(condensed,usableW,usableH);
          if(packed)return result(packed,'condense');
        }
         
         
        for(const scale of [.95,minScale].filter((s,i,a)=>s<1&&s>=minScale&&a.indexOf(s)===i)){
          packed=fitAtGaps(condensed,usableW/scale,usableH/scale,scale);
          if(packed)return result(packed,'compress',scale);
        }
        return {viable:false,stage:'flow',scale:1,canvasHeight:height,rects:new Map()};
      }
      return Object.freeze({plan,pack,overlap});
    })();

    

    let activeDesktopPresentationScale = 1;
    

    let activeDesktopPlan = null;
    

    let desktopPlanSignature = '';
    

    let desktopTransitionWidth = innerWidth;
    

    const layoutAnimations = new WeakMap();

    

    function layoutEditingActive() {
      

      const node=document.activeElement;
      return Boolean(node?.closest?.('.widget') && node.matches?.('input,textarea,select,[contenteditable="true"],iframe'));
    }
    

    function desktopLayoutWidth() {
       
       
      return document.body.clientWidth || document.documentElement.clientWidth || innerWidth;
    }
    

    function desktopPresentationPlan(viewportWidth=desktopLayoutWidth(),viewportHeight=innerHeight,recoveryInset=0) {
      

      const widgets=responsiveFlowWidgets();
       
       
      

      const canvasHeight=Math.max(viewportHeight,lastDesktopAuthoringViewport.height);
      

      const signature=widgets.map(w=>{const g=durableWidgetGeometry(w);return [w.id,w.dataset.contentType,g.x,g.y,g.width,g.height].join(':');}).join('|')+'|'+activeLayoutMode;
      

      const input=widgets.map(widget=>{
        

        const g=durableWidgetGeometry(widget),contract=HubCanonicalSizing.contract(widget);
        return {id:widget.id,...g,cost:['cashflow','billcenter','projects','gmail','notes','todo'].includes(widget.dataset.contentType)?4:1,
          candidates:contract.allowedStates.filter(state=>HubCanonicalSizing.canAutoShrink(widget,state))
            .map(state=>({state,...HubCanonicalSizing.geometry(state)}))};
      });
       
       
      

      let plan=HubPressurePlanner.plan(input,{width:viewportWidth-recoveryInset,height:canvasHeight,margin:12,gap:HubCanonicalSizing.grid.gap,minScale:.9,allowOverlap:true});
      plan.signature=signature;plan.viewportWidth=viewportWidth;plan.viewportHeight=viewportHeight;
      

      const old=activeDesktopPlan;
       
       
      if(!recoveryInset&&old&&old.stage!=='native'&&signature===desktopPlanSignature&&
         old.rects.size===widgets.length&&old.canvasHeight===canvasHeight&&
         [...old.rects.values()].every(r=>r.left>=11.5&&r.left+r.width<=viewportWidth-11.5)&&
         viewportWidth<desktopTransitionWidth+36){
        plan={...old,viewportWidth,viewportHeight,signature};
      }
      return {...plan,reason:plan.stage,minimumScale:.9};
    }

    

    function assessDesktopLayoutViability(width=desktopLayoutWidth(),height=innerHeight,recoveryInset=0){
      return desktopPresentationPlan(width,height,recoveryInset);
    }
    

    function clearWidgetPresentation(widget){
      ['--hub-layout-width','--hub-layout-height','--hub-responsive-scale','--hub-responsive-x','--hub-responsive-y'].forEach(key=>widget.style.removeProperty(key));
    }
    

    function syncWidgetDesktopPresentation(widget,scale=activeDesktopPresentationScale){
      if(widget?.hasAttribute('data-hub-floating-page')){clearWidgetPresentation(widget);return;}
      if(activeLayoutMode === 'freeform' && !activeDesktopPlan){clearWidgetPresentation(widget);return;}
      if(!widget?.isConnected||widget.hidden||widget.classList.contains('focused')||!isDesktopFreeform()){if(widget)clearWidgetPresentation(widget);return;}
      

      const g=durableWidgetGeometry(widget),r=widget._hubGesture?null:activeDesktopPlan?.rects.get(widget.id);
      if(r){
        widget.style.setProperty('--hub-layout-width',r.layoutWidth+'px');
        widget.style.setProperty('--hub-layout-height',r.layoutHeight+'px');
        widget.style.setProperty('--hub-responsive-scale',String(scale));
        widget.style.setProperty('--hub-responsive-x',(r.left+r.width/2-innerWidth/2-g.x)+'px');
        widget.style.setProperty('--hub-responsive-y',(r.top+r.height/2-innerHeight/2-g.y)+'px');
      }else{
        widget.style.removeProperty('--hub-layout-width');widget.style.removeProperty('--hub-layout-height');
        widget.style.setProperty('--hub-responsive-scale',String(scale));
        widget.style.setProperty('--hub-responsive-x',(g.x*(scale-1))+'px');
        widget.style.setProperty('--hub-responsive-y',(g.y*(scale-1))+'px');
      }
    }
    

    function clearDesktopPresentationGeometry(){
      activeDesktopPresentationScale=1;activeDesktopPlan=null;desktopPlanSignature='';
      document.body.removeAttribute('data-hub-desktop-compressed');
      document.body.removeAttribute('data-hub-canvas-scroll');
      document.body.style.removeProperty('--hub-canvas-height');
      currentWidgets().forEach(clearWidgetPresentation);
    }
    

    function applyDesktopPresentationGeometry(plan=desktopPresentationPlan()){
      if(!isDesktopFreeform()||!plan.viable){clearDesktopPresentationGeometry();return plan;}
      if(activeDesktopPlan!==plan&&(!activeDesktopPlan||plan.stage!==activeDesktopPlan.stage||
          [...plan.rects].some(([id,r])=>{const old=activeDesktopPlan.rects.get(id);return !old||Math.abs(r.left-old.left)>1||Math.abs(r.top-old.top)>1||r.layoutWidth!==old.layoutWidth||r.layoutHeight!==old.layoutHeight;})))desktopTransitionWidth=plan.viewportWidth;
      activeDesktopPlan=plan;desktopPlanSignature=plan.signature;activeDesktopPresentationScale=plan.scale;
      document.body.dataset.hubPressure=plan.stage;
      document.body.dataset.hubDesktopCompressed=String(plan.scale<1);
      document.body.dataset.hubCanvasScroll=String(plan.canvasHeight>innerHeight+1);
      document.body.style.setProperty('--hub-canvas-height',plan.canvasHeight+'px');
      currentWidgets().forEach(widget=>{syncWidgetDesktopPresentation(widget,plan.scale);queueResponsiveState(widget);});
      return plan;
    }
    

    function desktopInteractionScale(){return isDesktopFreeform()?Math.max(.01,activeDesktopPresentationScale||1):1;}

    

    function cancelLayoutAnimation(widget){
      

      const motion=layoutAnimations.get(widget);
      if(!motion)return;
      layoutAnimations.delete(widget);
      motion.animation.cancel();
      widget.classList.remove('is-layout-animating');
    }
    

    function captureLayoutRects(){
      

      const rects=new Map();
      rects.motions=new Map();
      

      const widgets=currentWidgets().filter(w=>!w.hidden&&!w.classList.contains('focused'));
       
       
      widgets.forEach(widget=>{
        rects.set(widget.id,widget.getBoundingClientRect());
        

        const motion=layoutAnimations.get(widget);
        if(motion)rects.motions.set(widget.id,{...motion,time:motion.animation.currentTime});
      });
      currentWidgets().forEach(cancelLayoutAnimation);
      return rects;
    }
    

    function layoutTransformFrames(base,from){
      

      const transform=base==='none'?'':base;
      return [
        {transform:`translate3d(${from.dx}px,${from.dy}px,0) ${transform} scale(${from.scaleX},${from.scaleY})`},
        {transform:`translate3d(0,0,0) ${transform} scale(1,1)`}
      ];
    }
    

    function animateLayoutRects(before,major=false){
      if(manipulatingWidget||layoutEditingActive()||document.body.classList.contains('hub-booting')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      

      const targets=currentWidgets().filter(widget=>before.has(widget.id)&&!widget.hidden&&!widget.classList.contains('focused'))
        .map(widget=>({widget,rect:widget.getBoundingClientRect(),base:getComputedStyle(widget).transform}));
       
      targets.forEach(({widget,rect:next,base})=>{
        

        const old=before.get(widget.id),previous=before.motions?.get(widget.id);
        if(!old.width||!old.height||!next.width||!next.height)return;
        

        const onScreen=rect=>rect.right>=-40&&rect.left<=innerWidth+40&&rect.bottom>=-40&&rect.top<=innerHeight+40;
        if(!onScreen(old)&&!onScreen(next))return;
        

        const sameTarget=previous&&['left','top','width','height']
          .every(key=>Math.abs(previous.target[key]-next[key])<.5);
        

        let animation,from;
        if(sameTarget&&previous.time!=null){
           
          animation=previous.animation;
          from=previous.from;
          if(previous.base!==base)animation.effect.setKeyframes(layoutTransformFrames(base,from));
          animation.play();
          animation.currentTime=previous.time;
        }else{
          

          const dx=old.left+old.width/2-next.left-next.width/2,dy=old.top+old.height/2-next.top-next.height/2;
          

          const sizeDelta=Math.abs(old.width-next.width)+Math.abs(old.height-next.height);
          if(Math.abs(dx)+Math.abs(dy)+sizeDelta<1)return;
          

          const distance=Math.hypot(dx,dy)+sizeDelta*.25;
          

          const duration=major ? Math.min(600,400+distance*.2) : Math.min(300,200+distance*.2);
          from={dx,dy,scaleX:old.width/next.width,scaleY:old.height/next.height};
          animation=widget.animate(layoutTransformFrames(base,from),{duration,easing:'cubic-bezier(.2,.8,.2,1)'});
        }
        

        const motion={animation,target:next,base,from};
        layoutAnimations.set(widget,motion);
        widget.classList.add('is-layout-animating');
        

        const cleanup=()=>{
          if(layoutAnimations.get(widget)!==motion)return;
          layoutAnimations.delete(widget);
          widget.classList.remove('is-layout-animating');
        };
        animation.finished.then(cleanup,cleanup);
      });
    }


    

    function prepareResponsiveGesture(widget,kind){
       
       
      if(layoutEditingActive())document.activeElement.blur();
      

      const original=durableWidgetGeometry(widget),rect=widget.getBoundingClientRect(),scale=desktopInteractionScale();
      cancelLayoutAnimation(widget);
      

      const shown={x:(rect.left+rect.width/2+scrollX-innerWidth/2)/scale,y:(rect.top+rect.height/2+scrollY-innerHeight/2)/scale,width:rect.width/scale,height:rect.height/scale};
      widget._hubGesture={original,shown,kind};
      Object.entries(shown).forEach(([key,value])=>widget._applyLocalValue('--widget-'+key,value,false));
      clearWidgetPresentation(widget);syncWidgetDesktopPresentation(widget,scale);
    }
    

    function finishResponsiveGesture(widget,cancelled=false){
      

      const gesture=widget._hubGesture;if(!gesture)return false;
      

      const current=durableWidgetGeometry(widget),{original,shown,kind}=gesture;
      

      const changed=!cancelled&&['x','y','width','height'].some(key=>Math.abs(current[key]-shown[key])>.5);
      

      const next=changed?{x:original.x+current.x-shown.x,y:original.y+current.y-shown.y,
        width:kind==='resize'?current.width:original.width,height:kind==='resize'?current.height:original.height}:original;
      delete widget._hubGesture;
      Object.entries(next).forEach(([key,value])=>widget._applyLocalValue('--widget-'+key,value,false));
      return changed;
    }


    

    function findDurableDesktopPlacementForNewWidget(widget, width, height) {
      

      const viewportWidth = lastDesktopAuthoringViewport.width;
      

      const viewportHeight = lastDesktopAuthoringViewport.height;
      

      const margin = 20;
      

      const gap = 20;
      

      const step = 20;
      

      const existing = currentWidgets().filter(item => item !== widget && !item.hidden).map(item => desktopIntentRect(item, viewportWidth, viewportHeight));
      

      const fits = candidate => existing.every(rect => candidate.right + gap <= rect.left || candidate.left >= rect.right + gap || candidate.bottom + gap <= rect.top || candidate.top >= rect.bottom + gap);
      

      const maxLeft = Math.max(margin, viewportWidth - margin - width);
      

      const maxTop = Math.max(margin, viewportHeight - margin - height);
      for (let top = margin; top <= maxTop; top += step) {
        for (let left = margin; left <= maxLeft; left += step) {
          

          const candidate = { left, top, right: left + width, bottom: top + height };
          if (!fits(candidate)) continue;
          return { x: Math.round(left + width / 2 - viewportWidth / 2), y: Math.round(top + height / 2 - viewportHeight / 2) };
        }
      }
      

      const fallbackIndex = currentWidgets().filter(item => item !== widget).length;
      

      const fallbackOffset = (fallbackIndex % 6) * 24;
      return { x: fallbackOffset, y: fallbackOffset };
    }

    

    function clearResponsiveFlowMetadata() {
      currentWidgets().forEach(widget => {
        widget.style.removeProperty('order');
        widget.style.removeProperty('--hub-flow-span');
        widget.style.removeProperty('--hub-flow-height');
        delete widget.dataset.flowSpan;
        delete widget.dataset.flowState;
        delete widget.dataset.flowPromotion;
        widget.style.removeProperty('--hub-responsive-x');
        widget.style.removeProperty('--hub-responsive-y');
        widget.style.removeProperty('--hub-responsive-scale');
      });
      responsiveFlowOrder = [];
      document.body.style.removeProperty('--hub-flow-columns');
    }

    

    function applyResponsiveFlowPacking(forceOrder = false) {
      if (!isResponsiveFlowActive()) { clearResponsiveFlowMetadata(); return; }
      if (forceOrder || !responsiveFlowOrder.length) responsiveFlowOrder = deriveResponsiveFlowOrder();
      

      const liveIds = new Set(currentWidgets().map(widget => widget.id));
      responsiveFlowOrder = responsiveFlowOrder.filter(id => liveIds.has(id));
      

      const known = new Set(responsiveFlowOrder);
      currentWidgets().forEach(widget => { if (!known.has(widget.id)) responsiveFlowOrder.push(widget.id); });
      

      const columns = flowColumnCount();
      document.body.style.setProperty('--hub-flow-columns', String(columns));
      

      const visibleByOrder = responsiveFlowOrder.map(id => document.getElementById(id)).filter(widget => widget && !widget.hidden && !widget.classList.contains('focused'));
      

      const planById = new Map(buildResponsivePackingPlan(visibleByOrder, columns).map(item => [item.widget.id, item]));
      responsiveFlowOrder.forEach((id, index) => {
        

        const widget = document.getElementById(id);
        if (!widget) return;
        widget.style.order = String(index + 1);
        widget.style.removeProperty('--hub-responsive-x');
        widget.style.removeProperty('--hub-responsive-y');
        

        const plan = planById.get(id);
        if (!plan) return;
        widget.dataset.flowState = plan.state;
        widget.dataset.flowSpan = String(plan.span);
        widget.dataset.flowPromotion = plan.promotion;
        widget.style.setProperty('--hub-flow-span', String(plan.span));
        widget.style.setProperty('--hub-flow-height', `${plan.height}px`);
        queueResponsiveState(widget);
      });
    }


    

    function setHubLayoutPolicy(policy,reason='none',forceOrder=false,preparedPlan=null){
      if(!['freeform','flow'].includes(policy))return;
      

      const previous=activeHubLayoutPolicy;
      

      const previousPressure=document.body.dataset.hubPressure;
      

      const before=captureLayoutRects();
      

      const changed=policy!==previous;
      activeHubLayoutPolicy=policy;responsiveFlowReason=reason;
      document.body.dataset.hubLayout=policy;document.body.dataset.hubFlowReason=reason;
      if(policy==='flow'){
        if(changed)clearDesktopPresentationGeometry();
        document.body.dataset.hubPressure='flow';
        applyResponsiveFlowPacking(forceOrder||changed);
      }else{
        if(changed)clearResponsiveFlowMetadata();
        

        const plan=applyDesktopPresentationGeometry(preparedPlan||desktopPresentationPlan());
        if(plan.stage==='native')lastDesktopAuthoringViewport={width:Math.max(lastDesktopAuthoringViewport.width,innerWidth),height:Math.max(lastDesktopAuthoringViewport.height,innerHeight)};
        if(changed)scrollTo({top:0,left:0,behavior:'auto'});
      }
      currentWidgets().forEach(queueResponsiveState);
      if(changed||previousPressure!=='native'||document.body.dataset.hubPressure!=='native')animateLayoutRects(before,changed);
      if(changed)document.dispatchEvent(new CustomEvent('hublayoutpolicychange',{detail:{policy,reason,mode:activeHubMode}}));
    }
    

     
     
    function recoverUnreachableWidgets(){
      const entries=currentWidgets().filter(w=>!w.hidden&&!w.hasAttribute('data-hub-floating-page')&&!w.classList.contains('focused')&&!w._hubGesture).map(widget=>({widget,g:durableWidgetGeometry(widget)}));
      if(!entries.length)return;
      const dx=Math.max(0,12-Math.min(...entries.map(({g})=>innerWidth/2+g.x-g.width/2)));
      const dy=Math.max(0,12-Math.min(...entries.map(({g})=>innerHeight/2+g.y-g.height/2)));
      const rects=new Map(entries.map(({widget,g})=>[widget.id,{left:innerWidth/2+g.x-g.width/2+dx,top:innerHeight/2+g.y-g.height/2+dy,width:g.width,height:g.height,layoutWidth:g.width,layoutHeight:g.height}]));
      activeDesktopPlan={rects,stage:'recovery',scale:1};
      entries.forEach(({widget})=>syncWidgetDesktopPresentation(widget,1));
      document.body.dataset.hubCanvasScroll='true';
    }

    function evaluateHubLayoutPolicy(force=false){
       
       
      document.body.style.setProperty('--hub-viewport-center-x',`${innerWidth / 2}px`);
      if(manipulatingWidget||layoutEditingActive()){
        pendingHubLayoutEvaluation=true;
        document.body.dataset.hubCanvasScroll='true';
        return;
      }
      pendingHubLayoutEvaluation=false;
      document.body.toggleAttribute('data-phone-hub',phoneDisplay());
      if(phoneDisplay()&&activeLayoutMode==='responsive'){
        setHubLayoutPolicy('flow','phone',force);
        return;
      }
      if(activeLayoutMode === 'freeform'){
        activeHubLayoutPolicy='freeform'; responsiveFlowReason='none';
        document.body.dataset.hubLayout='freeform'; document.body.dataset.hubFlowReason='none';
        clearResponsiveFlowMetadata(); clearDesktopPresentationGeometry();
        recoverUnreachableWidgets();
        document.body.dataset.hubPressure='native';
        currentWidgets().forEach(widget=>{cancelLayoutAnimation(widget);queueResponsiveState(widget);});
        return;
      }
      

      const recovery=activeHubLayoutPolicy==='flow'?36:0;
      

      const plan=assessDesktopLayoutViability(desktopLayoutWidth(),innerHeight,recovery);
      if(plan.viable){
         
        setHubLayoutPolicy('freeform','none',false,recovery?desktopPresentationPlan():plan);
      }else if(innerWidth <= HUB_MODE_BREAKPOINTS.mobileMax) setHubLayoutPolicy('flow','pressure',force);
      else {
         
         
        activeHubLayoutPolicy='freeform'; document.body.dataset.hubLayout='freeform';
        clearResponsiveFlowMetadata(); clearDesktopPresentationGeometry();
        recoverUnreachableWidgets();
        document.body.dataset.hubPressure='native';
        currentWidgets().forEach(queueResponsiveState);
      }
    }
    

    function setHubMode(next){
      if(!['desktop','tablet','mobile'].includes(next))return;
      

      const previous=activeHubMode;activeHubMode=next;document.body.dataset.hubMode=next;
      evaluateHubLayoutPolicy(previous!==next);
      if(previous!==next)document.dispatchEvent(new CustomEvent('hubmodechange',{detail:{mode:next,previous}}));
    }
    

    function effectiveWidgetSize(widget){
       
       
      return {width:widget.offsetWidth||durableWidgetGeometry(widget).width,height:widget.offsetHeight||durableWidgetGeometry(widget).height};
    }


    

    function fitWidgetToViewport(widget, width, height) {
      if (!isDesktopFreeform()) {
        widget.style.removeProperty('--hub-responsive-scale');
        widget.style.removeProperty('--hub-responsive-x');
        widget.style.removeProperty('--hub-responsive-y');
        return;
      }
      if (widget.classList.contains('focused')) {
        widget.style.removeProperty('--hub-responsive-scale');
        widget.style.removeProperty('--hub-responsive-x');
        widget.style.removeProperty('--hub-responsive-y');
        return;
      }
      if (widget.classList.contains('is-dragging') || widget.classList.contains('is-resizing')) return;
      syncWidgetDesktopPresentation(widget);
    }

    

    let responsiveFrame = 0;
    

    const pendingResponsiveWidgets = new Set();
    

    function queueResponsiveState(widget) {
      if (widget) pendingResponsiveWidgets.add(widget);
      if (responsiveFrame) return;
      responsiveFrame = requestAnimationFrame(() => {
        responsiveFrame = 0;
        

        const targets = pendingResponsiveWidgets.size ? [...pendingResponsiveWidgets] : currentWidgets();
        pendingResponsiveWidgets.clear();
        targets.forEach(item => {
          if (!item?.isConnected || item.hidden) return;
          if (item.classList.contains('is-dragging') || item.classList.contains('is-resizing')) {
            deferredResponsiveWidgets.add(item);
             
          }
          

          const size = effectiveWidgetSize(item);
          fitWidgetToViewport(item, size.width, size.height);
          

          const state = responsiveStateFor(item, size.width, size.height);
          

          if (item.dataset.contentType === 'performance') {
            

            const content = item.querySelector('.widget-content');
            

            const width = content?.clientWidth || size.width;
            

            const height = content?.clientHeight || size.height;
            item.dataset.performanceLayout = width >= 460 && height >= 130
              ? (height >= 400 ? 'dashboard' : 'cluster') : 'single';
          }
          if (item.dataset.responsiveState !== state) {
            

            const previous = item.dataset.responsiveState || '';
            item.dataset.responsiveState = state;
            item.dispatchEvent(new CustomEvent('hubresponsivechange', { detail: { state, previous, width: size.width, height: size.height } }));
          }
        });
      });
    }

    

    const deferredResponsiveWidgets = new Set();
    

    const sharedWidgetResizeObserver = new ResizeObserver(entries => {
      entries.forEach(entry => {
        if (entry.target.classList.contains('is-dragging') || entry.target.classList.contains('is-resizing')) deferredResponsiveWidgets.add(entry.target);
        queueResponsiveState(entry.target);
      });
    });

    

    function reconcileResponsiveAfterGesture(widget) {
      deferredResponsiveWidgets.delete(widget);
      queueResponsiveState(widget);
      evaluateHubLayoutPolicy(true);
    }

    

    function observeWidgetResponsiveState(widget) {
      sharedWidgetResizeObserver.observe(widget);
      queueResponsiveState(widget);
    }

    

    function updateViewportEnvironment() {
      activeProfileViewport = { width: innerWidth, height: innerHeight };
      invalidateSnapGeometry();
      if (manipulatingWidget) pendingHubLayoutEvaluation = true;
      else setHubMode(stableHubMode(activeHubMode, innerWidth));
      

      const nextProfile = detectLayoutProfile();
      if (nextProfile !== activeViewportProfile) {
        activeViewportProfile = nextProfile;
        document.body.dataset.hubViewportProfile = nextProfile;
        document.dispatchEvent(new CustomEvent('hubviewportprofilechange', { detail: { profile: nextProfile } }));
      }
      currentWidgets().forEach(queueResponsiveState);
    }

    

    function layoutStorageKey(widget, variable) {
      return profileLayoutKey(activeLayoutProfile, widget, variable);
    }

    

    function profileLayoutKey(profile, widget, variable) {
      return `hub-layout-${profile}-${widget.id}-${variable}`;
    }

    

    function snapValue(value) {
      return Math.round(value / 20) * 20;
    }

    

    function widgetSizeMagnets(widget) {
      

      const contract=HubCanonicalSizing.contract(widget);
      

      const allowed=contract.allowedStates.length?contract.allowedStates:HubCanonicalSizing.states;
      

      const sizes=allowed.map(state=>HubCanonicalSizing.sizes[state]);
      

      const unique=axis=>[...new Set(sizes.map(size=>size[axis]))].map(value=>({value,
        label:sizes.filter(size=>size[axis]===value).map(size=>size.label).join(' / '),priority:8}));
      return {widths:unique('width'),heights:unique('height')};
    }


    

    function magneticSnap(value, candidates, threshold = 24) {
      return candidates.reduce((best, candidate) => {
        

        const distance = Math.abs(value - candidate.value);
        if (distance > threshold) return best;
        

        const score = distance - Math.min(10, candidate.priority || 0) * .25;
        return !best || score < best.score ? { ...candidate, distance, score } : best;
      }, null);
    }

    

    function currentWidgets() {
      return [...document.querySelectorAll('.widget:not([data-finance-parked])')].filter(widget => !widget.closest('.hub-page') || widget.closest('.hub-page').dataset.active === 'true');
    }

     
    

    let activeSnapGeometry = null;

    

    function setLayoutMode(mode, save = true) {
      activeLayoutMode = mode === 'responsive' ? 'responsive' : 'freeform';
      document.body.dataset.arrangementMode = activeLayoutMode;
      document.querySelectorAll('[data-layout-mode]').forEach(button => {
        

        const active = button.dataset.layoutMode === activeLayoutMode;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      if (save) localStorage.setItem('hub-arrangement-mode', activeLayoutMode);
      if (save) { setHubMode(rawHubMode()); evaluateHubLayoutPolicy(true); HubLayouts.markDirty(); }
      hideSnapGuides();
      invalidateSnapGeometry();
    }

    

    document.querySelectorAll('[data-layout-mode]').forEach(button => button.onclick = () => setLayoutMode(button.dataset.layoutMode));
    setLayoutMode(activeLayoutMode, false);
    function syncAlignmentOptions(){
      $('snapToGrid').checked=snapToGridEnabled;
      $('showGuidelines').checked=guidelinesEnabled;
      hideSnapGuides(); invalidateSnapGeometry();
    }
    $('snapToGrid').onchange=event=>{snapToGridEnabled=event.target.checked;localStorage.setItem('hub-snap-to-grid',String(snapToGridEnabled));syncAlignmentOptions();HubLayouts.markDirty();};
    $('showGuidelines').onchange=event=>{guidelinesEnabled=event.target.checked;localStorage.setItem('hub-guidelines',String(guidelinesEnabled));syncAlignmentOptions();HubLayouts.markDirty();};
    syncAlignmentOptions();


 
const HubSyncSafety=(()=>{
  const slots={'':['before-load','before download'],S:['before-save','before upload'],U:['undo','undo restore'],B:['legacy','earlier backup'],A:['before-switch','before account switch']};
  const active=new Map();
  const same=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&typeof b==='object'&&
    Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&
    Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k])));
  const read=k=>localStorage.getItem(k);
  function put(k,value){
    const text=JSON.stringify(value);
    localStorage.setItem(k,text);
    if(read(k)!==text)throw Error('Backup verification failed.');
    return text;
  }
  const btn=document.createElement('button');
  btn.type='button';btn.hidden=true;
  btn.style.cssText='position:fixed;bottom:calc(5px + env(safe-area-inset-bottom,0px));right:6px;z-index:2147483000;width:28px;height:28px;padding:0;color:var(--font-color);background:var(--widget-bg);border:1px solid currentColor;border-radius:50%;cursor:pointer;font-size:17px;opacity:.78';
  document.body.append(btn);
  function options(){
    const entries=[];
    for(const [code,g] of active){
      if(g.owner!==window.OpsStore?.user?.id)continue;
      const title=code==='F'?'Finances':'Layouts';
      if(g.notice)entries.push(title+' — '+g.notice);
      for(const [suffix,[slot,label]] of Object.entries(slots)){
        try{
          const v=JSON.parse(read(g.key+':'+slot));
          if(v&&(!v.owner||v.owner===g.owner))entries.push(code+suffix+' · '+title+' '+label+(v.at?' · '+new Date(v.at).toLocaleString():''));
        }catch{}
      }
    }
    return entries;
  }
  function refresh(){
    const alert=[...active.values()].some(g=>g.notice);
    btn.hidden=!options().length;btn.textContent=alert?'!':'↶';
    btn.title=alert?'Sync paused — check browser copies':'Restore a browser copy';
    btn.setAttribute('aria-label',btn.title);
  }
  function recover(input){
    const code=String(input||'').toUpperCase().trim(),g=active.get(code[0]),slot=slots[code.slice(1)]?.[0];
    try{
      if(!slot||!g||!g.owner||g.owner!==window.OpsStore?.user?.id||OpsStore.mode!=='cloud')return false;
      g.check();
      const v=JSON.parse(read(g.key+':'+slot));
      if(!v||(v.owner&&v.owner!==g.owner))return false;
      g.restore(v);
      return true;
    }catch{g?.pause('Restore stopped. Check storage and reload.');return false;}
  }
  btn.onclick=()=>{
    const value=prompt(options().join('\n')+'\n\nEnter a code to restore on this browser only. Sync will pause. Cancel leaves both copies unchanged.');
    if(value&&!recover(value))alert('Could not restore that copy. Check the code and available storage.');
  };
  function watch(code,owner,key,restore){
    active.delete(code);
    if(!owner){refresh();return null;}
    const g={owner,key,restore,raw:read(key),notice:'',remote:null,
      check(){
        if(active.get(code)!==g||owner!==OpsStore.user?.id||OpsStore.mode!=='cloud'||read(key)!==g.raw)
          throw Error('Account or browser copy changed.');
      },
      pause(message){g.notice=message;refresh();},
      backup(slot,value){
        g.check();
        const k=key+':'+slot,old=read(k);
        if(slot==='before-load'&&old&&!JSON.parse(old)?.at&&!read(key+':legacy'))put(key+':legacy',JSON.parse(old));
        put(k,{...value,owner,at:Date.now()});refresh();
      },
      cache(value){g.check();g.raw=put(key,value);},
      verify(row){
        g.check();
        if(row!=null&&(!Number.isSafeInteger(row.revision)||row.revision<1))throw Error('Unknown cloud revision.');
      },
      async protect(fetch,revision,field){
        g.check();
        if(revision==null)return;  
        const row=await fetch();
        g.verify(row);
        if(!row||row.revision!==revision||!g.remote||!same(row[field],g.remote))
          throw Object.assign(Error('Cloud copy changed. Both copies retained.'),{conflict:true});
        g.backup('before-save',{revision,[field]:row[field]});
      }
    };
    active.set(code,g);refresh();return g;
  }
  return {watch,recover,same,read,put};
})();



const HubLayouts = (() => {
  const VERSION=2, CACHE='hub-layout-account-v2:', GUEST='hub-layout-guest-workspace-v2';
  const copy=value=>JSON.parse(JSON.stringify(value));
  const uid=()=>crypto.randomUUID();
  const text=value=>String(value??'').trim().slice(0,40);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const geometry={x:'--widget-x',y:'--widget-y',width:'--widget-width',height:'--widget-height'};
  const profiles=['ultrawide','desktop','tablet','mobile'];
  let ready=false,applying=false,loading=false,owner=null,epoch=0,revision=null,pending=false,cloudReady=false;
  let timer,saveTimer,busyEpoch=null,track,viewport,nav,pageSwitcher,pageReveal;
  let motionFrame=0,offset=0,gesture=null,cameraSwipe=null,suppressClickUntil=0;
  let pages=[{pageId:uid(),name:'Page 1',order:0}],activePageId=pages[0].pageId;
  let state={layoutVersion:VERSION,activeId:null,dirty:false,layouts:[],workspace:null};
  const allWidgets=()=>[...document.querySelectorAll('.hub-page > .widget:not([data-finance-parked]),body > .widget[data-hub-floating-page]')];
  const accountId=()=>window.OpsStore?.mode==='cloud'&&!OpsStore.user?.is_anonymous?OpsStore.user?.id||null:null;
  function status(message,tone=''){
    const el=$('layoutEditorStatus');el.textContent=message;el.classList.remove('success','warning');if(tone)el.classList.add(tone);

  }
  function gate(requireAccount=true){
    if(requireAccount&&(!owner||owner!==accountId())){open();status('Pages save on this device. Sign in to save named layouts and sync across devices. Log in or create an account below.','warning');return false;}
    if(!ready||applying||loading||manipulatingWidget){status('Please wait for the workspace to finish loading or moving.','warning');return false;}
    return true;
  }
  function validateWorkspace(raw){
    if(raw?.layoutVersion!==VERSION||!Array.isArray(raw.pages)||!raw.pages.length||raw.pages.length>50)throw Error('Unsupported or incomplete workspace.');
    const pageIds=new Set(),widgetIds=new Set();
    const cleanPages=raw.pages.map((p,index)=>{
      if(typeof p.pageId!=='string'||!p.pageId||pageIds.has(p.pageId)||!Array.isArray(p.widgets)||p.widgets.length>250)throw Error('Invalid workspace page.');
      pageIds.add(p.pageId);
      const widgets=p.widgets.map(w=>{
        if(!/^widget\d+$/.test(w.id)||widgetIds.has(w.id)||typeof w.contentType!=='string')throw Error('Invalid or duplicate widget.');
        widgetIds.add(w.id);
        const clean={id:w.id,contentType:w.contentType,visible:w.visible!==false,stack:Number.isFinite(w.stack)?w.stack:0};
        for(const k of Object.keys(geometry)){
          if(typeof w[k]!=='number'||!Number.isFinite(w[k])||Math.abs(w[k])>100000||(['width','height'].includes(k)&&w[k]<=0))throw Error('Invalid widget geometry.');
          clean[k]=w[k];
        }
        clean.profiles={};
        for(const profile of profiles){
          if(!w.profiles?.[profile])continue;
          clean.profiles[profile]={};
          for(const k of Object.keys(geometry)){
            const v=w.profiles[profile][k];
            if(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=100000&&(!['width','height'].includes(k)||v>0))clean.profiles[profile][k]=v;
          }
        }
        if(typeof w.title==='string')clean.title=w.title.slice(0,120);
        if(typeof w.header==='boolean')clean.header=w.header;
        if(w.contentType==='pageselector')clean.floating=!!w.floating;
        return clean;
      });
      return {pageId:p.pageId,name:text(p.name)||`Page ${index+1}`,order:index,widgets};
    });
    if(!pageIds.has(raw.activePageId))throw Error('The active page is missing.');
    return {layoutVersion:VERSION,activePageId:raw.activePageId,pages:cleanPages,
      ...(raw.appearance?{appearance:window.HubAppearance?HubAppearance.validate(raw.appearance):copy(raw.appearance)}:{}),
      viewport:{width:Number(raw.viewport?.width)||innerWidth,height:Number(raw.viewport?.height)||innerHeight},
      settings:{mode:raw.settings?.mode==='responsive'?'responsive':'freeform',snap:raw.settings?.snap!==false,guidelines:raw.settings?.guidelines!==false}};
  }
  function validateBundle(raw){
    if(raw?.layoutVersion!==VERSION||!Array.isArray(raw.layouts)||raw.layouts.length>100)throw Error('Unsupported layout library.');
    const ids=new Set();
    const layouts=raw.layouts.map(l=>{
      if(typeof l.id!=='string'||!l.id||ids.has(l.id)||!text(l.name)||!Number.isFinite(Date.parse(l.createdAt))||!Number.isFinite(Date.parse(l.updatedAt)))throw Error('Invalid saved layout.');
      ids.add(l.id);return {id:l.id,name:text(l.name),createdAt:l.createdAt,updatedAt:l.updatedAt,...validateWorkspace(l)};
    });
    return {layoutVersion:VERSION,activeId:ids.has(raw.activeId)?raw.activeId:null,dirty:!!raw.dirty,layouts,workspace:validateWorkspace(raw.workspace)};
  }
  function captureWidget(widget){
    const savedProfiles={};
    for(const profile of profiles){
      const values={};
      for(const [k,prop] of Object.entries(geometry)){
        const value=localStorage.getItem(profileLayoutKey(profile,widget,prop));
        if(value!==null&&Number.isFinite(Number(value)))values[k]=Number(value);
      }
      if(Object.keys(values).length)savedProfiles[profile]=values;
    }
    const w={id:widget.id,contentType:widget.dataset.contentType||'empty',visible:!widget.hidden,
      ...durableWidgetGeometry(widget),stack:Number.parseFloat(widget.style.getPropertyValue('--widget-z'))||0,profiles:savedProfiles};
    const title=localStorage.getItem(`hub-widget-setting-${widget.id}-title`),header=localStorage.getItem(`hub-widget-setting-${widget.id}-show-header`);
    if(title!==null)w.title=title;w.floating=widget.hasAttribute('data-hub-floating-page');w.header=!widget.classList.contains('no-window-header');return w;
  }
  function capture(){
    return {layoutVersion:VERSION,activePageId,pages:pages.map((p,i)=>({...p,order:i,widgets:allWidgets().filter(w=>(w.dataset.hubFloatingPage||w.parentElement.dataset.pageId)===p.pageId).map(captureWidget)})),
      viewport:{...lastDesktopAuthoringViewport},settings:{mode:activeLayoutMode,snap:snapToGridEnabled,guidelines:guidelinesEnabled}};
  }
  function pageElement(id){return [...track.children].find(el=>el.dataset.pageId===id);}
  function mount(widget,pageId=activePageId){
    if(!track){document.body.insertBefore(widget,$('overlay'));return;}
    if(widget.hasAttribute('data-hub-floating-page')){widget.dataset.hubFloatingPage=pageId;document.body.appendChild(widget);}else (pageElement(pageId)||pageElement(activePageId)).appendChild(widget);
  }
  function setFloating(widget,on,save=true){
    if(widget.dataset.contentType!=='pageselector')return;
    const home=widget.dataset.hubFloatingPage||widget.parentElement.dataset.pageId||activePageId;
    if(on){widget.dataset.hubFloatingPage=home;document.body.appendChild(widget);}
    else{delete widget.dataset.hubFloatingPage;(pageElement(activePageId)||pageElement(home)).appendChild(widget);}
    widget.querySelector('[data-pages-pin]')?.setAttribute('aria-pressed',String(on));
    if(save){refresh();changed();}
  }
  function buildPages(){
    const old=new Map([...track.children].map(el=>[el.dataset.pageId,el]));
    pages.forEach((p,i)=>{
      const el=old.get(p.pageId)||document.createElement('section');
      el.className='hub-page';el.dataset.pageId=p.pageId;el.setAttribute('aria-label',p.name);
       
      el.style.left=`${i*100}%`;if(el.parentElement!==track)track.append(el);old.delete(p.pageId);
    });
    old.forEach(el=>el.remove());positionTrack(false);
  }
  const pageIndex=()=>pages.findIndex(p=>p.pageId===activePageId);
  const trackWidth=()=>viewport?.clientWidth||innerWidth;
  function paintTrack(value){offset=value;const moving=viewport.classList.contains('is-page-moving');track.style.left=moving?'0px':Math.round(value)+'px';track.style.transform=moving?`translate3d(${value}px,0,0)`:'none';}
  function stopMotion(){cancelAnimationFrame(motionFrame);motionFrame=0;viewport.classList.remove('is-page-moving');paintTrack(offset);}
  function settle(velocity=0){
    stopMotion();const target=-pageIndex()*trackWidth();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){paintTrack(target);return;}
    const from=offset,start=performance.now(),distance=target-from;
    const speed=Math.sign(velocity)===Math.sign(distance)?Math.abs(velocity):0;
    const duration=speed?Math.max(180,Math.min(440,Math.abs(distance)/speed*1400)):380;
    const tangent=speed?Math.min(3,speed*duration/1000/Math.max(1,Math.abs(distance))):0;
    if(Math.abs(target-from)<.3){paintTrack(target);return;}
    viewport.classList.add('is-page-moving');
     
    const step=now=>{
      const progress=Math.min(1,(now-start)/duration),eased=tangent?(tangent*(progress**3-2*progress**2+progress)-2*progress**3+3*progress**2):progress**3*(progress*(progress*6-15)+10);
      paintTrack(from+(target-from)*eased);
      if(progress===1){stopMotion();return;}
      motionFrame=requestAnimationFrame(step);
    };motionFrame=requestAnimationFrame(step);
  }
  function positionTrack(animate=true,velocity=0){
    [...track.children].forEach(el=>{const active=el.dataset.pageId===activePageId;el.dataset.active=String(active);el.inert=!active;el.setAttribute('aria-hidden',String(!active));});
    document.dispatchEvent(new Event('hub-page-visibility'));
    if(animate)settle(velocity);else{stopMotion();paintTrack(-pageIndex()*trackWidth());}
  }
   
  function beginSwipe(){
    if(window.HubPageNavigation?.swipeAllowed===false)return false;
    if(!ready||loading||applying||manipulatingWidget||focusedWidget||gesture||pages.length<2)return false;
    stopMotion();cameraSwipe={base:offset,index:pageIndex(),dx:0,velocity:0};
    viewport.classList.add('is-page-moving');return true;
  }
  function updateSwipe(dx,velocity=0){
    if(!cameraSwipe||!Number.isFinite(dx)||!Number.isFinite(velocity))return;
    const gain=trackWidth()/.45;
    cameraSwipe.dx=Math.max(-trackWidth(),Math.min(trackWidth(),dx*gain));
    cameraSwipe.velocity=Math.max(-6000,Math.min(6000,velocity*gain));
    const limit=-(pages.length-1)*trackWidth();let value=cameraSwipe.base+cameraSwipe.dx;
    if(value>0)value=80*(1-Math.exp(-value/240));else if(value<limit)value=limit-80*(1-Math.exp(-(limit-value)/240));
    paintTrack(value);
  }
  function endSwipe(cancelled=false){
    const swipe=cameraSwipe;if(!swipe)return;cameraSwipe=null;
    const {dx,velocity,index}=swipe;
    const advance=!cancelled&&(Math.abs(dx)>trackWidth()*.18||(Math.abs(dx)>18&&Math.abs(velocity)>500));
    const direction=(Math.abs(velocity)>500?velocity:dx)<0?1:-1;
    goToPage(Math.max(0,Math.min(pages.length-1,index+(advance?direction:0))),cancelled?0:velocity);
  }
  function bindSwipe(){
    const reset=()=>{if(!gesture)return;const id=gesture.id;gesture=null;document.body.classList.remove('hub-page-dragging');if(document.documentElement.hasPointerCapture(id))document.documentElement.releasePointerCapture(id);positionTrack();};
    document.addEventListener('pointerdown',event=>{
      if(window.HubPageNavigation?.swipeAllowed===false)return;
      if(event.button!==0||!event.isPrimary||pages.length<2||loading||applying||manipulatingWidget||focusedWidget)return;
      const navTarget=event.target.closest('.hub-page-nav');
      const blank=event.target.matches('body,html,.background,.hub-swipe-surface,.hub-page-swipe-shield,#hubWorkspace,.hub-page-track,.hub-page');
      if(!navTarget&&!blank)return;
      gesture={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,time:event.timeStamp,velocity:0,base:offset,dragging:false};
    });
    document.addEventListener('pointermove',event=>{
      const g=gesture;if(!g||event.pointerId!==g.id)return;
      const dx=event.clientX-g.x,dy=event.clientY-g.y;
      if(!g.dragging){
        if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){gesture=null;return;}
        if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(dy)*1.2)return;
        stopMotion();viewport.classList.add('is-page-moving');g.base=offset;g.dragging=true;document.documentElement.setPointerCapture(g.id);document.body.classList.add('hub-page-dragging');
      }
      event.preventDefault();const elapsed=Math.max(1,event.timeStamp-g.time);
      g.velocity=.6*g.velocity+.4*(event.clientX-g.lastX)/elapsed*1000;g.lastX=event.clientX;g.time=event.timeStamp;
      const limit=-(pages.length-1)*trackWidth();let value=g.base+dx;
      if(value>0)value=80*(1-Math.exp(-value/240));else if(value<limit)value=limit-80*(1-Math.exp(-(limit-value)/240));
      paintTrack(value);
    },{passive:false});
    document.addEventListener('pointerup',event=>{
      const g=gesture;if(!g||event.pointerId!==g.id)return;gesture=null;
      if(!g.dragging)return;
      document.body.classList.remove('hub-page-dragging');if(document.documentElement.hasPointerCapture(g.id))document.documentElement.releasePointerCapture(g.id);
      suppressClickUntil=performance.now()+350;
      const dx=event.clientX-g.x,velocity=event.timeStamp-g.time>100?0:g.velocity;
      const advance=Math.abs(dx)>Math.min(140,trackWidth()*.18)||(Math.abs(dx)>18&&Math.abs(velocity)>500);
      const direction=(Math.abs(velocity)>500?velocity:dx)<0?1:-1;
      const index=Math.max(0,Math.min(pages.length-1,pageIndex()+(advance?direction:0)));
      goToPage(index,velocity);
    });
    document.addEventListener('pointercancel',reset);
    document.addEventListener('lostpointercapture',event=>{if(gesture?.id===event.pointerId)reset();});
    document.addEventListener('click',event=>{if(performance.now()<suppressClickUntil){event.preventDefault();event.stopPropagation();}},{capture:true});
    addEventListener('blur',()=>{reset();endSwipe(true);});
    addEventListener('keydown',event=>{if(event.key==='Escape')reset();});
    addEventListener('resize',()=>{reset();endSwipe(true);positionTrack(false);});
    nav.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();const target=event.key==='Home'?0:event.key==='End'?pages.length-1:pageIndex()+(event.key==='ArrowRight'?1:-1);
      if(goToPage(target))nav.querySelector('[aria-current="page"]')?.focus();
    });
  }
  function refresh(){
    invalidateSnapGeometry();clearDesktopPresentationGeometry();clearResponsiveFlowMetadata();
    evaluateHubLayoutPolicy(true);currentWidgets().forEach(queueResponsiveState);updateMinimizedTray();
  }
  function dispose(widget){
    cancelWidgetVisibilityTransition(widget);cancelLayoutAnimation(widget);
    widget._destroyGestures?.();widget._destroyGestures=null;
    widget._destroyUtility?.();widget._destroyWeather?.();widget._destroyPerformance?.();clearInterval(widget._photoTimer);
    widget._settingsPopover?.remove();sharedWidgetResizeObserver.unobserve(widget);
    pendingResponsiveWidgets.delete(widget);deferredResponsiveWidgets.delete(widget);widget.remove();
     
  }
  function apply(raw){
    const ws=validateWorkspace(raw),wanted=new Map(ws.pages.flatMap(p=>p.widgets.map(w=>[w.id,w])));
    if(focusedWidget)setWidgetFocus(focusedWidget,false);
    allWidgets().forEach(closeWidgetSettings);applying=true;
    try{
       
      const live=new Map(allWidgets().map(w=>[w.id,w])),holding=document.createDocumentFragment();
      live.forEach((w,id)=>{if(!wanted.has(id)){dispose(w);live.delete(id);}else holding.append(w);});
      pages=ws.pages.map(({widgets,...p})=>p);activePageId=ws.activePageId;buildPages();
      setLayoutMode(ws.settings.mode,false);setHubMode(rawHubMode());snapToGridEnabled=ws.settings.snap;guidelinesEnabled=ws.settings.guidelines;syncAlignmentOptions();
      localStorage.setItem('hub-arrangement-mode',activeLayoutMode);localStorage.setItem('hub-snap-to-grid',String(snapToGridEnabled));localStorage.setItem('hub-guidelines',String(guidelinesEnabled));
      let unsupported=0;
      for(const p of ws.pages)for(const entry of p.widgets){
        if(removedWidgetTypes.has(entry.contentType)||!contentRenderers[entry.contentType]){unsupported++;live.get(entry.id)&&dispose(live.get(entry.id));continue;}
        let w=live.get(entry.id);
         
        for(const profile of profiles)for(const [key,prop] of Object.entries(geometry)){
          const value=entry.profiles[profile]?.[key];const storageKey=profileLayoutKey(profile,{id:entry.id},prop);
          if(value===undefined)localStorage.removeItem(storageKey);else localStorage.setItem(storageKey,String(value));
        }
        localStorage.setItem(`hub-widget-content-${entry.id}`,entry.contentType);
        if(!w)w=createWidget(entry.id);
        mount(w,p.pageId);
        if(w.dataset.contentType!==entry.contentType)setWidgetContent(w,entry.contentType,false);
        if(entry.contentType==='pageselector'){setFloating(w,entry.floating,false);if(!entry.floating)mount(w,p.pageId);}
        for(const [key,prop] of Object.entries(geometry))w._applyLocalValue(prop,entry[key],true);
        w.hidden=!entry.visible;localStorage.setItem(`hub-${w.id}-minimized`,String(!entry.visible));
        w.style.setProperty('--widget-z',String(entry.stack));localStorage.setItem(`hub-widget-z-${w.id}`,String(entry.stack));topWidgetZ=Math.max(topWidgetZ,entry.stack);
        w._setWindowTitle?.(entry.title||'',false);
        const titleKey=`hub-widget-setting-${w.id}-title`,headerKey=`hub-widget-setting-${w.id}-show-header`;
        entry.title===undefined?localStorage.removeItem(titleKey):localStorage.setItem(titleKey,entry.title);
        if(entry.header!==undefined){w._setHeaderVisible?.(entry.header,false);localStorage.setItem(headerKey,String(entry.header));}else localStorage.removeItem(headerKey);
      }
      lastDesktopAuthoringViewport={...ws.viewport};persistWidgetIds();refresh();render();queueMobileScreen();return unsupported;
    }finally{applying=false;}
  }
  let guard=null,paused=false;
  function pauseLayout(message){
    cloudReady=false;clearTimeout(saveTimer);guard?.pause(message);status(message,'warning');
  }
  function journal(){
    state.workspace=capture();
    try{
      if(owner)guard.cache({owner,revision,pending,paused,bundle:state});
      else HubSyncSafety.put(GUEST,state.workspace);
      return true;
    }catch{pauseLayout('Layout sync paused. Browser storage is full or another tab changed it.');return false;}
  }
  function changed(){
    if(!ready||applying||loading)return;
    state.dirty=!!state.activeId;pending=!!owner;
    if(!manipulatingWidget)journal();
    clearTimeout(timer);timer=setTimeout(()=>{journal();render();scheduleSave();},100);
  }
  function scheduleSave(){clearTimeout(saveTimer);if(owner&&pending&&cloudReady&&!paused)saveTimer=setTimeout(sync,600);}
  async function sync(){
    if(!owner||owner!==accountId()||!pending||!cloudReady||paused||loading||busyEpoch===epoch)return false;
    const run=epoch,account=owner,g=guard;busyEpoch=run;state.workspace=capture();const payload=copy(state);
    status('Saving layouts to your account.');
    try{
      await g.protect(()=>OpsStore.loadLayouts(),revision,'bundle');
      g.check();
      if(run!==epoch||!HubSyncSafety.same(state,payload))return false;
      const row=await OpsStore.saveLayouts(payload,revision);
      if(run!==epoch||account!==accountId())return false;
      g.verify(row);g.remote=payload;revision=row.revision;state.workspace=capture();pending=!HubSyncSafety.same(state,payload);
      if(!journal())return false;
      status(pending?'Saving newer layout edits…':'Layouts and pages saved to your account.','success');return true;
    }catch(error){if(run===epoch){if(error.conflict){paused=true;journal();}pauseLayout('Layout sync paused. Both copies retained.');}return false;}
    finally{if(busyEpoch===run)busyEpoch=null;if(run===epoch)scheduleSave();}
  }
  function readCache(id){
    const raw=localStorage.getItem(CACHE+id);if(raw===null)return null;
    const value=JSON.parse(raw);
    if(value.owner!==id||(value.revision!=null&&(!Number.isSafeInteger(value.revision)||value.revision<1)))throw Error('Invalid layout cache.');
    return {...value,bundle:validateBundle(value.bundle)};
  }
  function installLayout(bundle,nextRevision,recover=false){
    const prior={...state,workspace:capture()},g=guard,old=g.raw;
    const next=validateBundle(bundle);
    g.backup(recover?'undo':'before-load',{revision,bundle:prior});
    g.cache({owner,revision:nextRevision,pending:recover,paused:recover,bundle:next});
    try{apply(next.workspace);}
    catch(e){
      g.check();
      if(old===null)localStorage.removeItem(g.key);else localStorage.setItem(g.key,old);
      g.raw=old;apply(prior.workspace);throw e;
    }
    state=next;revision=nextRevision;paused=pending=recover;cloudReady=!recover;
  }
  function recoverLayout(v){
    if(!gate()||busyEpoch===epoch)throw Error('Busy');
    clearTimeout(timer);clearTimeout(saveTimer);
    installLayout(v.bundle,revision,true);
    pauseLayout('Restored on this browser. Account sync is paused.');render();
  }
  async function loadAccount(force=false){
    if(!owner||owner!==accountId()||!guard||loading||busyEpoch===epoch||manipulatingWidget)return false;
    const run=epoch,g=guard,initial=g.raw,local=copy(state),workspace=capture();
    loading=true;viewport.inert=true;status('Checking your saved layouts.');
    try{
      g.check();
      const row=await OpsStore.loadLayouts();if(run!==epoch||owner!==accountId())return false;
      g.verify(row);
      if(g.raw!==initial||!HubSyncSafety.same(local,state)||!HubSyncSafety.same(workspace,capture())){
        paused=pending=true;journal();throw Error('Browser changed during download.');
      }
      const next=row&&validateBundle(row.bundle);
      if(!force&&paused){pauseLayout('Local recovery retained. Layout sync paused.');return false;}
      if((revision!==null&&(!row||row.revision<revision))||(pending&&(row?.revision??null)!==revision&&!force))
        throw Error('Layout versions conflict.');
      g.remote=row?copy(row.bundle):null;
      if(pending&&!force){
        cloudReady=true;status('Local layout edits waiting to sync.');
      }else if(row){
        if(!force&&row.revision===revision&&!HubSyncSafety.same(state,next)){paused=true;throw Error('Different layout versions.');}
        if(!HubSyncSafety.same(state,next))installLayout(next,row.revision);
        else{revision=row.revision;cloudReady=true;pending=paused=false;g.cache({owner,revision,pending,bundle:state});}
        status('Your layouts and pages are restored.','success');
      }else{cloudReady=true;status('Ready. Save a layout or add pages to keep this workspace with your account.');}
      g.pause('');render();return true;
    }catch(error){if(run===epoch)pauseLayout('Layout sync paused. Check versions and browser storage.');return false;}
    finally{if(run===epoch){loading=false;viewport.inert=false;scheduleSave();}}
  }
  async function accountChanged(){
    const next=accountId();if(next===owner)return;
    clearTimeout(timer);clearTimeout(saveTimer);
    const previous=owner,bound=localStorage.getItem('hub-layout-bound-owner'),guest=capture();
    if(previous)journal();
    else if(!bound&&!localStorage.getItem(GUEST))HubSyncSafety.put(GUEST,guest);
    owner=next;epoch++;revision=null;pending=paused=cloudReady=loading=false;
    guard=HubSyncSafety.watch('L',owner,CACHE+owner,recoverLayout);
    state={layoutVersion:VERSION,activeId:null,dirty:false,layouts:[],workspace:null};
    const empty={layoutVersion:VERSION,activePageId:'page-1',pages:[{pageId:'page-1',name:'Page 1',order:0,widgets:[]}],settings:guest.settings,viewport:guest.viewport};
    if(next){
      try{
        const cached=readCache(next);
        localStorage.setItem('hub-layout-bound-owner',next);
        if(cached){
          state=cached.bundle;revision=cached.revision;pending=!!cached.pending;paused=!!cached.paused;apply(state.workspace);
        }else{state.workspace=!previous&&!bound?guest:empty;apply(state.workspace);}
      }catch{
        pauseLayout('Could not open the saved layout. Check browser storage.');guard=null;viewport.inert=false;return;
      }
      render();await loadAccount();
    }else{
      let local;try{local=JSON.parse(localStorage.getItem(GUEST));}catch{}
      apply(local||empty);viewport.inert=false;render();status('Pages save on this device. Sign in for account sync.');
    }
  }
  function commit(message){pending=true;const kept=journal();render();if(kept)status(message+' Saved on this browser'+(cloudReady?'; syncing to your account.':'; account sync is paused.'),cloudReady?'success':'warning');scheduleSave();return kept;}
  async function save(name){
    if(!gate())return false;name=text(name);if(!name){status('Enter a layout name before saving.','warning');$('layoutNameInput').focus();return false;}
    if(state.layouts.length>=100){status('The library is full. Delete a saved layout first.','warning');return false;}
    const run=epoch;let appearance;try{appearance=await HubAppearance.capture();}catch(error){status('Layout not saved: '+error.message,'warning');return false;}if(run!==epoch)return false;
    const now=new Date().toISOString(),layout={id:uid(),name,createdAt:now,updatedAt:now,...capture(),appearance};
    state.layouts.push(layout);state.activeId=layout.id;state.dirty=false;$('layoutNameInput').value='';return commit(name+' saved.');
  }
  async function update(id){
    if(!gate())return false;const item=state.layouts.find(l=>l.id===id);if(!item||!confirm(`Replace "${item.name}" with all current pages?`))return false;
    const run=epoch;let appearance;try{appearance=await HubAppearance.capture();}catch(error){status('Layout not updated: '+error.message,'warning');return false;}if(run!==epoch)return false;
    Object.assign(item,capture(),{appearance,updatedAt:new Date().toISOString()});state.activeId=id;state.dirty=false;return commit(item.name+' updated.');
  }
  async function activate(id){
    if(!gate())return false;const layout=state.layouts.find(l=>l.id===id);if(!layout)return false;
    try{const run=epoch;const appearance=layout.appearance?HubAppearance.validate(layout.appearance):null;const current=appearance?await HubAppearance.capture():null;if(run!==epoch)return false;const skipped=apply(layout);state.activeId=id;state.dirty=false;const kept=commit(layout.name+' loaded.'+(skipped?` ${skipped} unavailable widget(s) skipped.`:''));if(kept&&appearance&&JSON.stringify(appearance)!==JSON.stringify(current))await HubAppearance.apply(appearance);return kept;}
    catch(error){status(error.message,'warning');return false;}
  }
  function rename(id){if(!gate())return false;const item=state.layouts.find(l=>l.id===id);if(!item)return false;const name=text(prompt('Rename layout',item.name));if(!name)return false;item.name=name;item.updatedAt=new Date().toISOString();return commit('Layout renamed.');}
  function remove(id){if(!gate())return false;const item=state.layouts.find(l=>l.id===id);if(!item||!confirm(`Delete saved layout "${item.name}"? Your current pages remain.`))return false;state.layouts=state.layouts.filter(l=>l.id!==id);if(state.activeId===id){state.activeId=null;state.dirty=false;}return commit('Saved layout deleted.');}
  function goToPage(index,velocity=0){
    cameraSwipe=null;
    if(!ready||applying||loading||manipulatingWidget||!Number.isInteger(index)||index<0||index>=pages.length)return false;
    if(pages[index].pageId===activePageId){settle(velocity);return true;}
    if(focusedWidget)setWidgetFocus(focusedWidget,false);currentWidgets().forEach(closeWidgetSettings);
    currentWidgets().forEach(cancelLayoutAnimation);activePageId=pages[index].pageId;scrollTo({top:0,left:0,behavior:'instant'});positionTrack(!mobileScreen,velocity);refresh();changed();render();queueMobileScreen();return true;
  }
  const nextPage=()=>goToPage(pages.findIndex(p=>p.pageId===activePageId)+1);
  const previousPage=()=>goToPage(pages.findIndex(p=>p.pageId===activePageId)-1);
  function addPage(){if(!gate(false))return false;if(pages.length>=50){status('This workspace has reached 50 pages.','warning');return false;}pages.push({pageId:uid(),name:`Page ${pages.length+1}`,order:pages.length});buildPages();goToPage(pages.length-1);return true;}
  function deletePage(){
    if(!gate(false))return false;if(pages.length===1){status('Keep at least one page.','warning');return false;}
    const index=pages.findIndex(p=>p.pageId===activePageId);if(!confirm(`Delete "${pages[index].name}" and its widget placements? Widget application records will be retained.`))return false;
    applying=true;try{if(focusedWidget)setWidgetFocus(focusedWidget,false);allWidgets().filter(w=>(w.dataset.hubFloatingPage||w.parentElement.dataset.pageId)===activePageId).forEach(dispose);pages.splice(index,1);activePageId=pages[Math.min(index,pages.length-1)].pageId;buildPages();persistWidgetIds();refresh();}finally{applying=false;}changed();render();queueMobileScreen();return true;
  }
  function renamePage(){if(!gate(false))return false;const p=pages.find(p=>p.pageId===activePageId),name=text(prompt('Rename page',p.name));if(!name)return false;p.name=name;pageElement(p.pageId).setAttribute('aria-label',name);changed();render();return true;}
  function editPages(host=null){
    if(!host&&document.querySelector('dialog.hub-pages-editor'))return;
    const dialog=document.createElement(host?'div':'dialog');dialog.className='hub-pages-editor'+(host?' hub-pages-inline':'');dialog.setAttribute('aria-label','Edit pages');
    const draw=()=>{dialog.innerHTML='<header><strong>Pages</strong><button type="button" data-done aria-label="Close page editor">×</button></header>'+(host?'<label class="hub-page-picker"><span>Go to page</span><select aria-label="Go to page">'+pages.map((p,i)=>'<option value="'+i+'" '+(p.pageId===activePageId?'selected':'')+'>'+escape(p.name)+'</option>').join('')+'</select></label>':'')+'<div class="hub-pages-editor-list">'+pages.map((p,i)=>'<div data-edit-page="'+p.pageId+'"><button type="button" class="hub-page-grab" aria-label="Reorder '+escape(p.name)+'" title="Drag to reorder; use arrow keys"><span aria-hidden="true"></span></button><input aria-label="Rename '+escape(p.name)+'" value="'+escape(p.name)+'" maxlength="48"><button type="button" data-remove aria-label="Remove '+escape(p.name)+'" '+(pages.length===1?'disabled':'')+'>×</button></div>').join('')+'</div><label class="hub-pages-keep-visible"><input type="checkbox" data-pages-keep-visible '+(window.HubPageNavigation?.keepVisible?'checked':'')+'>Pin page switcher</label><footer><button type="button" data-add '+(pages.length>=50?'disabled':'')+'>Add page</button><button type="button" data-done>Done</button></footer>';};
    dialog.addEventListener('change',e=>{
      if(e.target.matches('.hub-page-picker select')){
        if(goToPage(Number(e.target.value)))setMenu(false);
        return;
      }
      if(e.target.matches('[data-pages-keep-visible]')){window.HubPageNavigation.setKeepVisible(e.target.checked);return;}if(!e.target.matches('input'))return;const page=pages.find(p=>p.pageId===e.target.closest('[data-edit-page]').dataset.editPage),name=text(e.target.value);if(!name){e.target.value=page.name;return;}page.name=name;pageElement(page.pageId).setAttribute('aria-label',name);changed();render();});
    dialog.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;if(button.hasAttribute('data-done')){dialog.close();return;}if(button.hasAttribute('data-add')){if(addPage()){draw();dialog.querySelector('.hub-pages-editor-list>div:last-child input').focus();}return;}
      const id=button.closest('[data-edit-page]')?.dataset.editPage,index=pages.findIndex(p=>p.pageId===id);if(index<0)return;
      if(button.hasAttribute('data-remove')){if(goToPage(index)&&deletePage())draw();return;}

    });
    const reorder=(id,target)=>{
      const index=pages.findIndex(p=>p.pageId===id);
      if(index<0||target<0||target>=pages.length||index===target)return;
      stopMotion();const [page]=pages.splice(index,1);pages.splice(target,0,page);
      pages.forEach((p,i)=>p.order=i);buildPages();changed();render();draw();
      dialog.querySelector('[data-edit-page="'+id+'"] .hub-page-grab')?.focus({preventScroll:true});
    };
    dialog.addEventListener('keydown',e=>{
      const handle=e.target.closest('.hub-page-grab');if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();const id=handle.closest('[data-edit-page]').dataset.editPage;
      reorder(id,pages.findIndex(p=>p.pageId===id)+(e.key==='ArrowUp'?-1:1));
    });
    dialog.addEventListener('pointerdown',e=>{
      const handle=e.target.closest('.hub-page-grab');if(!handle||e.button!==0)return;
      e.preventDefault();handle.setPointerCapture(e.pointerId);
      const row=handle.closest('[data-edit-page]'),id=row.dataset.editPage;let target=pages.findIndex(p=>p.pageId===id);
      row.classList.add('is-dragging');
      handle.onpointermove=event=>{
        const rows=[...dialog.querySelectorAll('[data-edit-page]')];
        target=rows.reduce((best,r,i)=>Math.abs(event.clientY-(r.getBoundingClientRect().top+r.offsetHeight/2))<best.distance?{index:i,distance:Math.abs(event.clientY-(r.getBoundingClientRect().top+r.offsetHeight/2))}:best,{index:target,distance:Infinity}).index;
        rows.forEach((r,i)=>r.classList.toggle('is-drop-target',i===target));
      };
      const finish=event=>{
        handle.onpointermove=handle.onpointerup=handle.onpointercancel=null;
        if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
        dialog.querySelectorAll('[data-edit-page]').forEach(r=>r.classList.remove('is-dragging','is-drop-target'));
        if(event.type==='pointerup')reorder(id,target);
      };
      handle.onpointerup=finish;handle.onpointercancel=finish;
    });
    dialog.addEventListener('click',event=>{if(host||event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
    const place=()=>{
      const anchor=pageReveal.getBoundingClientRect(),width=dialog.offsetWidth;
      dialog.style.left=Math.max(12,Math.min(innerWidth-width-12,anchor.left+anchor.width/2-width/2))+'px';
      dialog.style.top=Math.max(12,Math.min(innerHeight-dialog.offsetHeight-12,anchor.bottom+12))+'px';
    };
    dialog.addEventListener('close',()=>{removeEventListener('resize',place);dialog.remove();pageReveal.focus({preventScroll:true});});
    draw();if(host){host.replaceChildren(dialog);const refresh=()=>{if(!dialog.contains(document.activeElement))draw();};document.addEventListener('hub-pages-changed',refresh);}else{document.body.append(dialog);dialog.showModal();place();addEventListener('resize',place);}
  }
  function thumbnail(layout){
    const page=layout.pages.find(p=>p.pageId===layout.activePageId)||layout.pages[0],v=layout.viewport;
    return '<div class="layout-thumbnail" aria-hidden="true">'+page.widgets.filter(w=>w.visible).map(w=>{
      const x=Math.max(0,Math.min(98,(v.width/2+w.x-w.width/2)/v.width*100)),y=Math.max(0,Math.min(98,(v.height/2+w.y-w.height/2)/v.height*100));
      return `<i class="layout-thumb-widget" style="left:${x}%;top:${y}%;width:${Math.max(3,Math.min(100-x,w.width/v.width*100))}%;height:${Math.max(3,Math.min(100-y,w.height/v.height*100))}%"></i>`;
    }).join('')+'</div>';
  }
  function setupPageNavigation(){
    pageSwitcher=document.createElement('div');pageSwitcher.className='hub-page-switcher';
    pageReveal=document.createElement('button');pageReveal.type='button';pageReveal.className='hub-page-reveal';pageReveal.setAttribute('aria-label','Show pages');pageReveal.title='Show pages';pageReveal.setAttribute('aria-controls','hubPageNavigation');pageReveal.setAttribute('aria-expanded','false');pageReveal.innerHTML='<span aria-hidden="true"></span>';
    nav.id='hubPageNavigation';nav.inert=true;pageSwitcher.append(pageReveal,nav);document.body.append(pageSwitcher);
    const shield=document.createElement('div');shield.className='hub-page-swipe-shield';shield.hidden=true;shield.setAttribute('aria-hidden','true');document.body.append(shield);let tapOrigin=null;
    shield.onpointerdown=e=>{tapOrigin={x:e.clientX,y:e.clientY};};
    shield.onclick=e=>{if(tapOrigin&&Math.hypot(e.clientX-tapOrigin.x,e.clientY-tapOrigin.y)<8&&performance.now()>=suppressClickUntil)show(false);};
    let hideTimer,hintTimer;
    const previous=document.createElement('button'),next=document.createElement('button'),hint=document.createElement('div');
    for(const [button,direction,label] of [[previous,-1,'Previous page'],[next,1,'Next page']]){button.type='button';button.className='hub-page-arrow '+(direction<0?'is-previous':'is-next');button.setAttribute('aria-label',label);button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(direction<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7')+'"/></svg>';button.onclick=()=>goToPage(pageIndex()+direction);pageSwitcher.append(button);}
    hint.className='hub-page-swipe-hint';hint.textContent='Drag left or right';hint.hidden=true;pageSwitcher.append(hint);
    let hintSeen=false;try{hintSeen=localStorage.getItem('hub-pages-swipe-hint-seen')==='true';}catch{}
    const clearHint=()=>{clearTimeout(hintTimer);hint.hidden=true;};
    document.addEventListener('hub-page-visibility',clearHint);

    let keepVisible=false;try{keepVisible=localStorage.getItem('hub-pages-keep-visible')==='true';}catch{}
    const show=open=>{
      const wasActive=pageSwitcher.classList.contains('is-active');
      if(!open&&wasActive)window.HubSounds?.playMenuClose();
      if(open&&!wasActive){window.HubSounds?.playMenuOpen();if(!hintSeen){hintSeen=true;hint.hidden=false;hintTimer=setTimeout(clearHint,4000);try{localStorage.setItem('hub-pages-swipe-hint-seen','true');}catch{}}}
      if(!open)clearHint();clearTimeout(hideTimer);
      const visible=open||keepVisible;
      pageSwitcher.classList.toggle('is-open',visible);pageSwitcher.classList.toggle('is-active',open);
      document.body.classList.toggle('hub-page-navigation-mode',open);shield.hidden=!open;
      if(!open)endSwipe(true);
      pageReveal.setAttribute('aria-expanded',String(visible));
      pageReveal.setAttribute('aria-label',open?'Exit page swipe mode':keepVisible?'Activate page swipe mode':'Show pages');nav.inert=!visible;
    };
    window.HubPageNavigation={show,get keepVisible(){return keepVisible;},get swipeAllowed(){return !keepVisible||pageSwitcher.classList.contains('is-active');},setKeepVisible(value){keepVisible=!!value;try{localStorage.setItem('hub-pages-keep-visible',String(keepVisible));}catch{}show(false);document.querySelectorAll('[data-pages-keep-visible]').forEach(input=>input.checked=keepVisible);}};
    pageReveal.addEventListener('click',()=>show(!pageSwitcher.classList.contains('is-active')));
    nav.addEventListener('pointerdown',e=>{if(keepVisible&&!e.target.closest('[data-page-edit]'))show(true);});
    nav.addEventListener('keydown',e=>{if(keepVisible&&['Enter',' '].includes(e.key)&&!e.target.closest('[data-page-edit]'))show(true);});
    show(false);
     
    
    pageReveal.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();show(true);nav.querySelector('[aria-current="page"]')?.focus();}});
    pageSwitcher.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();show(false);pageReveal.focus();}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')show(false);});
    document.addEventListener('wheel',e=>{if(pageSwitcher.classList.contains('is-active')&&!e.target.closest('dialog'))e.preventDefault();},{passive:false,capture:true});
    nav.addEventListener('click',e=>{if(e.target.closest('[data-page-edit]'))show(false);});
    nav.addEventListener('click',e=>{if(e.target.closest('[data-page-index]')){show(false);pageReveal.focus({preventScroll:true});}});
  }
  function render(){
    const markup=owner?(state.layouts.length?state.layouts.map(l=>`<div class="layout-card${l.id===state.activeId?' active':''}">${thumbnail(l)}<div class="layout-card-copy"><strong>${escape(l.name)}</strong><small>${l.pages.length} pages · ${l.pages.reduce((n,p)=>n+p.widgets.length,0)} widgets${l.id===state.activeId?(state.dirty?' · Modified':' · Active'):''}</small></div><div class="layout-card-actions">${['Load'].map(a=>`<button class="layout-card-action" type="button" data-layout-action="${a.toLowerCase()}" data-layout-id="${escape(l.id)}">${a}</button>`).join('')}<details class="layout-card-more"><summary aria-label="More layout actions">•••</summary>${['Update','Rename','Delete'].map(a=>`<button class="layout-card-action" type="button" data-layout-action="${a.toLowerCase()}" data-layout-id="${escape(l.id)}">${a}</button>`).join('')}</details></div></div>`).join(''):'<div class="layout-custom-empty">No saved layouts yet. Name and save your workspace.</div>'):'<div class="layout-custom-empty">Pages save on this device. Sign in to save named layouts and sync across devices.<div class="hub-account-actions"><button type="button" class="layout-card-action" data-layout-login>Log In</button><button type="button" class="layout-card-action" data-layout-register>Create Account</button></div></div>';
    for(const id of ['customLayoutLibrary','layoutMenuLibrary'])$(id).innerHTML=markup;
    $('layoutManagerCount').textContent=`${state.layouts.length} saved`;
    const active=state.layouts.find(l=>l.id===state.activeId);$('layoutMenuState').textContent=owner?(active?active.name+(state.dirty?' · Modified':''):'None active'):'Saved on this device';
    if(nav){
      pageSwitcher.querySelector('.hub-page-arrow.is-previous').disabled=pageIndex()===0;pageSwitcher.querySelector('.hub-page-arrow.is-next').disabled=pageIndex()===pages.length-1;
      const focused=nav.contains(document.activeElement)?document.activeElement.dataset.pageIndex:null;
      pageSwitcher.hidden=false;nav.hidden=false;
      const markup=pages.map((p,i)=>`<button type="button" data-page-index="${i}" ${p.pageId===activePageId?'aria-current="page"':''}>${escape(p.name)}</button>`).join('') + '<button type="button" class="hub-page-edit" data-page-edit title="Page settings" aria-label="Page settings"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z"/><circle cx="12" cy="12" r="3.5"/></svg></button>';
      if(nav.innerHTML!==markup){nav.innerHTML=markup;if(focused!==null)nav.querySelector(`[data-page-index="${focused}"]`)?.focus({preventScroll:true});}
      nav.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    document.dispatchEvent(new Event('hub-pages-changed'));
    document.querySelectorAll('.hub-layout-benefit span').forEach(el=>el.textContent=owner?'Save this complete workspace and return to it anytime.':'Pages save automatically on this device.');

  }
  function open({focusName=false}={}){$('layoutEditor').classList.add('open');$('layoutEditor').setAttribute('aria-hidden','false');render();if(!owner)status('Pages save on this device. Sign in for account sync.');if(focusName)$('layoutNameInput').focus();}
  function close(){$('layoutEditor').classList.remove('open');$('layoutEditor').setAttribute('aria-hidden','true');}
  function handleClick(event){
    const el=event.target.closest('button');if(!el)return;
    if(el.hasAttribute('data-page-edit')){editPages();return;}
    if(el.hasAttribute('data-page-index'))goToPage(Number(el.dataset.pageIndex));
    if(el.dataset.pageAction)({previous:previousPage,next:nextPage,add:addPage,delete:deletePage,rename:renamePage})[el.dataset.pageAction]?.();
    if(el.dataset.layoutAction)({load:activate,update,rename,delete:remove})[el.dataset.layoutAction]?.(el.dataset.layoutId);
    if(el.hasAttribute('data-layout-login')||el.hasAttribute('data-layout-register')){close();window.OpsWidgets?.account(el.hasAttribute('data-layout-register'));}
    if(el.hasAttribute('data-layout-retry')&&gate())loadAccount();
    if(el.hasAttribute('data-layout-reload')&&gate()&&confirm('Load your account copy? Current local layout edits will be backed up first.'))loadAccount(true);
  }
  $('openLayoutEditor').onclick=()=>open();$('saveCurrentLayout').onclick=()=>open({focusName:true});$('closeLayoutEditor').onclick=close;
  $('saveCustomLayout').onclick=()=>save($('layoutNameInput').value);
  $('layoutNameInput').addEventListener('keydown',e=>{if(e.key==='Enter')save(e.currentTarget.value);});
  $('layoutEditor').addEventListener('pointerdown',e=>{if(e.target===$('layoutEditor'))close();});
  addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  for(const id of ['layoutEditor','layoutMenuLibrary'])$(id).addEventListener('click',handleClick);
  return {
    settleForFocus(){stopMotion();paintTrack(-pageIndex()*trackWidth());},editPages,setFloating,beginSwipe,updateSwipe,endSwipe,capture,save,update,activate,rename,delete:remove,markDirty:changed,render,open,close,mount,goToPage,nextPage,previousPage,addPage,deletePage,renamePage,
    nextWidgetId(){let id;do{id='widget'+String(Date.now()*1000+Math.floor(Math.random()*1000));}while($(id));return id;},
    ready(){
      viewport=document.createElement('div');viewport.id='hubWorkspace';track=document.createElement('div');track.className='hub-page-track';const swipeSurface=document.createElement('div');swipeSurface.className='hub-swipe-surface';swipeSurface.setAttribute('aria-hidden','true');viewport.append(swipeSurface,track);document.body.insertBefore(viewport,$('overlay'));
      buildPages();[...document.querySelectorAll('body > .widget')].forEach(w=>mount(w));
      nav=document.createElement('nav');nav.className='hub-page-nav';nav.setAttribute('aria-label','Hub pages');nav.addEventListener('click',handleClick);nav.title='Choose a page, or drag left or right to switch pages';setupPageNavigation();bindSwipe();
      ready=true;
      try{const guest=JSON.parse(localStorage.getItem(GUEST));if(guest)apply(guest);}catch(error){status(error.message,'warning');}
      refresh();render();OpsStore.on(accountChanged);accountChanged();
      const flush=()=>{if(ready&&!loading&&!applying){clearTimeout(timer);journal();}};
      addEventListener('pagehide',flush);
      document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
      addEventListener('online',()=>{if(owner&&!loading)loadAccount();});
    }
  };
})();
window.HubPages={beginSwipe:HubLayouts.beginSwipe,updateSwipe:HubLayouts.updateSwipe,endSwipe:HubLayouts.endSwipe,goToPage:HubLayouts.goToPage,nextPage:HubLayouts.nextPage,previousPage:HubLayouts.previousPage};

addEventListener('DOMContentLoaded',()=>HubLayouts.editPages(document.querySelector('.pages-section .accordion-content')));



    

    function makeWidget(className, markup) {
      

      const element = document.createElement('div');
      element.className = `${className} hub-data-widget`;
      element.innerHTML = markup;
      return element;
    }

    

    function expandMockData(items, count) {
      return Array.from({ length: count }, (_, index) => items[index % items.length]);
    }

    

    function initializeListScrolling(widget) {
      widget.querySelectorAll('.todo-list, .mail-list, .notes-grid, .project-list, .drive-list, .reminder-list, .quick-links, .bill-list, .space-readings, .phase-list, .radar-alerts').forEach(list => {
        list.classList.add('scrollable-list');
        

        let startY = 0;
        

        let startScroll = 0;
        

        list.addEventListener('pointerdown', event => {
          if (event.button !== 0) return;
          if (event.target.closest('.todo-item')) return;
          startY = event.clientY;
          startScroll = list.scrollTop;
          list.classList.add('dragging');
          list.setPointerCapture(event.pointerId);
        });
        

        list.addEventListener('pointermove', event => {
          if (!list.classList.contains('dragging')) return;
          list.scrollTop = startScroll - (event.clientY - startY);
        });
        

        const stop = event => {
          list.classList.remove('dragging');
          if (list.hasPointerCapture?.(event.pointerId)) list.releasePointerCapture(event.pointerId);
        };
        

        list.addEventListener('pointerup', stop);
        

        list.addEventListener('pointercancel', stop);
      });
    }

    

    function weatherIcon(kind, className = '') {
      if (kind === 'cloudy' || kind === 'storm' || kind === 'snow') return `<svg class="${className}" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M9 30h29a8 8 0 0 0-2-16A13 13 0 0 0 11 19a6 6 0 0 0-2 11Z" fill="#d9edff"/>${kind==='storm'?'<path d="m25 25-7 12h7l-3 9 13-15h-9l5-6" fill="#ffdb68"/>':kind==='snow'?'<path d="M16 35v8m-4-4h8m12-4v8m-4-4h8" stroke="#c9f7ff" stroke-width="2"/>':''}</svg>`;
      if (kind === 'rain') return `<svg class="${className}" viewBox="0 0 48 48" fill="none" aria-hidden="true"><ellipse cx="25" cy="31" rx="17" ry="5" fill="#101a38" opacity=".28"/><path d="M10 29h27a7 7 0 0 0 0-14h-2A13 13 0 0 0 11 20a7 7 0 0 0-1 9Z" fill="#d9edff"/><path d="M13 27h25a7 7 0 0 1-3 4H13Z" fill="#9fc4e8" opacity=".72"/><path d="m16 36-2 5m11-5-2 5m11-5-2 5m9-5-2 5" stroke="#61c8ff" stroke-width="3" stroke-linecap="round"/></svg>`;
      if (kind === 'partly') return `<svg class="${className}" viewBox="0 0 48 48" fill="none" aria-hidden="true"><circle cx="32" cy="15" r="10" fill="#ffd45a"/><circle cx="29" cy="12" r="5" fill="#fff2a6" opacity=".65"/><ellipse cx="24" cy="34" rx="17" ry="5" fill="#101a38" opacity=".25"/><path d="M7 32h29a7 7 0 0 0 0-14h-2A12 12 0 0 0 12 23a7 7 0 0 0-5 9Z" fill="#e2f2ff"/><path d="M9 29h30a7 7 0 0 1-4 5H11Z" fill="#a8cceb" opacity=".7"/></svg>`;
      return `<svg class="${className}" viewBox="0 0 48 48" fill="none" aria-hidden="true"><circle cx="24" cy="25" r="14" fill="#ffca3f" opacity=".28"/><circle cx="24" cy="23" r="11" fill="#ffd85a"/><circle cx="20" cy="19" r="5" fill="#fff1a2" opacity=".62"/><path d="M24 2v6m0 30v6M3 23h6m30 0h6M9 8l4 4m22 22 4 4M39 8l-4 4M13 34l-4 4" stroke="#ffe47d" stroke-width="2.6" stroke-linecap="round"/></svg>`;
    }

    

    function calendarMarkup() {
      

      const now = new Date();
      

      const year = now.getFullYear();
      

      const month = now.getMonth();
      

      const firstDay = new Date(year, month, 1).getDay();
      

      const days = new Date(year, month + 1, 0).getDate();
      

      const previousDays = new Date(year, month, 0).getDate();
      

      const cells = [];
      for (let index = 0; index < 42; index++) {
        

        let day;
        

        let muted = false;
        if (index < firstDay) { day = previousDays - firstDay + index + 1; muted = true; }
        else if (index >= firstDay + days) { day = index - firstDay - days + 1; muted = true; }
        else day = index - firstDay + 1;
        

        const today = !muted && day === now.getDate();
        cells.push(`<div class="calendar-day${muted ? ' muted' : ''}${today ? ' today' : ''}">${day}</div>`);
      }
      

      const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(now);
      

      const events = [];
      return `<div class="calendar-month"><div class="calendar-month-name">${monthName}</div><div class="calendar-grid">${['S','M','T','W','T','F','S'].map(day => `<div class="calendar-day-name">${day}</div>`).join('')}${cells.join('')}</div></div><div class="calendar-agenda"><div class="calendar-agenda-title">Calendar events not connected</div><p class="calendar-connection-note">This is a month view. <a href="https://calendar.google.com/" target="_blank" rel="noopener noreferrer">Open Google Calendar ↗</a> to manage appointments.</p>${events.map(([title, time]) => `<div class="calendar-event"><strong>${title}</strong><span>${time}</span></div>`).join('')}</div>`;
    }

    

     
    const HubWeather = (() => {
      const pages=[['today','Today'],['weather','Weather'],['rain','Rain & storms'],['radar','Radar'],['uv','UV'],['solar','Solar activity'],['details','Current conditions'],['air','Air quality'],['moon','Moon & daylight'],['tide','Tides']];
      const cache=new Map(),scripts=new Map();
      const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      const num=(v,d=0)=>v==null||!Number.isFinite(Number(v))?'—':Number(v).toFixed(d);
      const localTime=t=>t?new Date(typeof t==='number'?t*1000:/Z$|[+-]\d\d:\d\d$/.test(t)?t:t+'Z').toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Time unavailable';
      const stale=(t,ms)=>!t||Date.now()-new Date(/Z$/.test(t)?t:t+'Z').getTime()>ms;
      const latest=(rows,key='time_tag')=>Array.isArray(rows)?rows.reduce((a,b)=>!a||String(b[key])>String(a[key])?b:a,null):null;
      function request(url,ttl=600000){
        const hit=cache.get(url);if(hit&&Date.now()-hit.at<ttl)return hit.promise;
        const promise=fetch(url,{signal:AbortSignal.timeout(15000)}).then(r=>{if(!r.ok)throw Error('Service unavailable');return r.json();}).catch(e=>{cache.delete(url);throw e;});
        cache.set(url,{at:Date.now(),promise});return promise;
      }
      function script(url,global){
        if(window[global])return Promise.resolve(window[global]);if(scripts.has(url))return scripts.get(url);
        const p=new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=url;if(global==='L'){el.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';el.crossOrigin='';}const timer=setTimeout(()=>{el.remove();reject(Error('Library timed out'));},15000);el.onload=()=>{clearTimeout(timer);resolve(window[global]);};el.onerror=()=>{clearTimeout(timer);el.remove();reject(Error('Library unavailable'));};document.head.append(el);}).catch(e=>{scripts.delete(url);throw e;});scripts.set(url,p);return p;
      }
      const kind=c=>c==null?'cloudy':c===0?'sunny':c<3?'partly':c<50?'fog':c>=95?'storm':c>=71&&c<80?'snow':'rain';
      const condition=c=>c==null?'Unavailable':c===0?'Clear':c<3?'Partly cloudy':c===3?'Overcast':c<50?'Fog':c>=95?'Thunderstorms':c>=71&&c<80?'Snow':'Rain / showers';
      const uvLabel=v=>v==null?'Unavailable':v<3?'Low':v<6?'Moderate':v<8?'High':v<11?'Very high':'Extreme';
      const art=(type,extra='')=>`<span class="wx-art ${extra}" data-art="${type}" aria-hidden="true"></span>`;
      const icon=name=>art(({Temperature:'thermometer','Feels like':'thermometer',Humidity:'drop','Dew point':'drop',Wind:'wind',Gusts:'wind',Pressure:'pressure',Visibility:'eye',Sunrise:'sunny',Sunset:'partly',Daylight:'sunny',Moonrise:'moon',Moonset:'moon',Illumination:'moon','Next high tide':'tide','Next low tide':'tide'})[name]||'air','wx-condition-icon');
      const forecastIcon=type=>art(type,'wx-weather-art');
      const controlIcon=name=>`<svg class="wx-control-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({prev:'m14 5-7 7 7 7',next:'m10 5 7 7-7 7',refresh:'M20 8a8 8 0 1 0 0 8M20 3v5h-5',play:'m8 5 11 7-11 7Z',pause:'M8 5v14M16 5v14'})[name]}"/></svg>`;
      const stat=(label,value)=>`<div class="wx-stat">${icon(label)}<span>${esc(label)}</span><strong>${value}</strong></div>`;
      const heading=(title,sub='')=>`<div class="wx-heading"><h3>${title}</h3></div>`;
      const unavailable=label=>`<p class="wx-empty">${label} unavailable. Use Refresh to try again.</p>`;
      function bars(times,values,unit,max=100){return `<div class="wx-bars">${times.map((t,i)=>`<div title="${esc(t)}: ${num(values[i],unit==='"'?2:0)}${unit}"><span>${num(values[i],unit==='"'?2:0)}${unit}</span><i style="--bar:${values[i]==null?0:Math.max(0,Math.min(100,values[i]/max*100))}%"></i><small>${new Date(t).toLocaleTimeString('en-US',{hour:'numeric'})}</small></div>`).join('')}</div>`;}
      function markup(){return `<header class="wx-toolbar"><button type="button" data-wx="back" hidden>← Forecast</button><nav class="wx-tabs" aria-label="Weather pages">${pages.map(([id,label])=>`<button type="button" data-wx-page="${id}">${label}</button>`).join('')}</nav><button type="button" data-wx="refresh" aria-label="Refresh weather">${controlIcon('refresh')}</button></header><div class="wx-pages">${pages.map(([id,label])=>`<section class="wx-page" data-page="${id}" aria-label="${label}">${heading(label)}<p class="wx-empty">Loading ${label.toLowerCase()}…</p></section>`).join('')}</div><button type="button" class="wx-nav wx-prev" data-wx="prev" aria-label="Previous weather page">${controlIcon('prev')}</button><button type="button" class="wx-nav wx-next" data-wx="next" aria-label="Next weather page">${controlIcon('next')}</button><div class="wx-icon-stage" aria-live="polite"></div><footer class="wx-status" aria-live="polite">Connecting to weather services…</footer>`;}
      function init(widget){
        const root=widget.querySelector('.wx-app');if(!root)return;
        const key=`hub-weather-page-${widget.id}`;
        let page='weather',disposed=false,busy=false,map=null,radarLayer=null,frames=[],frameIndex=0,play=null,radarHost='',radarBusy=false,radarGeneration=0,frameLoading=false,frameTimeout=null,compact=false,initialized=false,positioned=false,currentUV=null,iconIndex=0;
        const status=root.querySelector('.wx-status');
        const section=id=>root.querySelector(`[data-page="${id}"]`);
        const scroller=root.querySelector('.wx-pages');
        function selectPage(next){page=pages.some(([id])=>id===next)?next:'weather';root.dataset.page=page;root.querySelectorAll('.wx-page').forEach(el=>el.dataset.current=String(el.dataset.page===page));localStorage.setItem(key,page);root.querySelectorAll('[data-wx-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wxPage===page)));root.querySelector('[data-wx=back]').hidden=page==='weather';}
        function setPage(next){if(next!==page)iconIndex=0;selectPage(next);renderIcon();if(page!=='radar')stopPlayback();const target=section(page);if(target){scroller.scrollTop=target.offsetTop;}loadRadar();setTimeout(()=>map?.invalidateSize(),30);}
        function iconCards(){
          const el=section(page),text=(selector)=>el?.querySelector(selector)?.textContent?.trim()||'';
          const card=(label,value,art='',extra='')=>`<article class="wx-icon-card"><span class="wx-icon-label">${esc(label)}</span>${art?'<div class="wx-icon-art">'+art+'</div>':''}<strong class="wx-icon-value">${esc(value)}</strong>${extra?'<span class="wx-icon-extra">'+esc(extra)+'</span>':''}</article>`;
           
           
          if(phoneDisplay()&&widget.dataset.flowState==='icon'){
            const today=section('today'), read=selector=>today?.querySelector(selector)?.textContent.trim()||'';
            if(read('.wx-current-temp'))return [card(read('.wx-location'),read('.wx-current-temp'),
              today.querySelector('.wx-today>.wx-art')?.outerHTML,read('.wx-current-condition')+'\n'+read('.wx-today-range'))];
            return [card('Weather',read('.wx-empty')||'Loading forecast')];
          }
          if(el?.querySelector('.wx-empty'))return [card(pages.find(p=>p[0]===page)[1],text('.wx-empty'))];
          if(page==='today')return [card('Pensacola',text('.wx-current-temp'),el.querySelector('.wx-today>.wx-art')?.outerHTML,text('.wx-current-condition')+'\n'+text('.wx-today-range'))];
          if(page==='weather')return Array.from(el.querySelectorAll('.wx-day')).map(day=>card(day.querySelector('span').textContent,day.querySelector('strong').textContent,day.querySelector('.wx-art').outerHTML));
          if(page==='details')return Array.from(el.querySelectorAll('.wx-stat')).map(item=>card(item.querySelector('span').textContent,item.querySelector('strong').textContent,item.querySelector('.wx-art').outerHTML));
          if(page==='rain')return Array.from(el.querySelectorAll('.wx-rain-outlook>div')).map(item=>card('Rain · '+item.querySelector('span').textContent,item.querySelector('strong').textContent,forecastIcon('rain')));
          if(page==='uv')return [card('UV',text('.wx-lead'),art('sunny'),text('p:last-child'))];
          if(page==='solar')return [card('Solar activity',text('.wx-lead').replace('No active flare reported','Calm').replace('Active solar flare','Active flare'),art('solar'),text('.wx-solar p:last-child'))];
          if(page==='air')return [card('Air quality',text('.wx-lead'),art('air'))];
          if(page==='moon')return [card('Moon',text('.wx-lead'),(el.querySelector('.wx-moon svg')?.outerHTML||'').replaceAll('wx-moon-lit-','wx-moon-icon-lit-'),text('.wx-moon-row p:last-child'))];
          if(page==='tide')return [card('Tide · predicted',text('.wx-lead'),art('tide'))];
          return [];
        }
        function renderIcon(){const stage=root.querySelector('.wx-icon-stage');if(!stage)return;const cards=iconCards();iconIndex=Math.max(0,Math.min(iconIndex,cards.length-1));stage.innerHTML=cards[iconIndex]||'';root.dataset.iconPage=page;}
        function navigate(direction){if(root.classList.contains('wx-icon')){const cards=iconCards();if(iconIndex+direction>=0&&iconIndex+direction<cards.length){iconIndex+=direction;renderIcon();return;}}const next=pages[(pages.findIndex(([id])=>id===page)+direction+pages.length)%pages.length][0];setPage(next);if(direction<0&&root.classList.contains('wx-icon')){iconIndex=Math.max(0,iconCards().length-1);renderIcon();}}
        function positionInitial(){if(positioned)return;positioned=true;setTimeout(()=>{if(!disposed)setPage(page);},0);}
        function resizeWeather(r){const next=r.height<280;root.classList.toggle('wx-compact',next);root.classList.toggle('wx-icon',r.width<260&&next);root.style.setProperty('--wx-page-height',Math.max(100,r.height)+'px');root.style.setProperty('--wx-today-height',Math.max(170,Math.min(r.height<280?r.height:r.height*.58,440))+'px');compact=next;setTimeout(()=>{if(!disposed)setPage(page);},0);initialized=true;renderIcon();map?.invalidateSize();}
        const observer=new ResizeObserver(entries=>resizeWeather({width:root.clientWidth||entries[0].contentRect.width,height:root.clientHeight||entries[0].contentRect.height}));observer.observe(root);resizeWeather(root.getBoundingClientRect());
        scroller.addEventListener('scroll',()=>{if(compact||root.classList.contains('wx-icon'))return;const top=scroller.scrollTop;const candidates=Array.from(root.querySelectorAll('.wx-page'));let nearest=candidates[0];for(const candidate of candidates){if(candidate.offsetTop<=top+scroller.clientHeight*.3)nearest=candidate;}if(nearest)selectPage(nearest.dataset.page);if(page!=='radar')stopPlayback();},{passive:true});
        root.addEventListener('pointerdown',e=>e.stopPropagation());
        root.addEventListener('click',e=>{const targetPage=e.target.closest('[data-wx-page]')?.dataset.wxPage;if(targetPage)setPage(targetPage);const a=e.target.closest('[data-wx]')?.dataset.wx;if(a==='next'||a==='prev')navigate(a==='next'?1:-1);if(a==='refresh'){cache.clear();refresh();loadRadar(true);}if(a==='radar')setPage('radar');if(a==='back')setPage('weather');if(a==='play'){if(play)stopPlayback();else{play=setInterval(()=>{if(document.hidden||widget.hidden||frameLoading)return;frameIndex=(frameIndex+1)%frames.length;showFrame();},900);root.querySelector('[data-wx="play"]').innerHTML=controlIcon('pause')+'<span>Pause</span>';}}if(a==='home')map?.setView([30.4213,-87.2169],7);if(a==='regional')map?.fitBounds([[27,-94],[34,-80]]);});
        let touch=null;root.addEventListener('touchstart',e=>{if(page==='radar'||e.target.closest('input,select,button,.wx-bars,.wx-days,.wx-map'))return;touch=e.touches[0];},{passive:true});root.addEventListener('touchend',e=>{if(!touch)return;const t=e.changedTouches[0],dx=t.clientX-touch.clientX,dy=t.clientY-touch.clientY;touch=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5)setPage(pages[(pages.findIndex(([id])=>id===page)+(dx<0?1:pages.length-1))%pages.length][0]);},{passive:true});
        function stopPlayback(){clearInterval(play);play=null;const b=root.querySelector('[data-wx="play"]');if(b)b.innerHTML=controlIcon('play')+'<span>Play</span>';}
        async function forecast(){
          const q=new URLSearchParams({latitude:'30.4213',longitude:'-87.2169',timezone:'America/Chicago',temperature_unit:'fahrenheit',wind_speed_unit:'mph',precipitation_unit:'inch',forecast_days:'7',current:'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure',hourly:'temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,visibility,uv_index,wind_speed_10m,wind_gusts_10m,surface_pressure',daily:'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max'});
          try{
            const d=await request('https://api.open-meteo.com/v1/forecast?'+q);if(disposed)return;if(!d.daily?.time?.length||!d.hourly?.time?.length)throw Error('No forecast');
            const c=d.current||{},h=d.hourly,day=d.daily,now=c.time||new Date(Date.now()+d.utc_offset_seconds*1000).toISOString().slice(0,16);let index=h.time.findIndex(t=>t>=now.slice(0,13)+':00');if(index<0)index=0;
            const times=h.time.slice(index,index+24),prob=h.precipitation_probability.slice(index,index+24),uv=h.uv_index.slice(index,index+24),rain=h.precipitation.slice(index,index+24);
            const modelAge=Date.now()-(Date.parse(now+'Z')-d.utc_offset_seconds*1000);const stamp=`Model forecast · ${now.replace('T',' ')} CT${modelAge>10800000?' · STALE':''}`;
            section('today').innerHTML=`<div class="wx-today">${forecastIcon(kind(c.weather_code))}<div><span class="wx-location">Pensacola</span><strong class="wx-current-temp">${num(c.temperature_2m)}°</strong><span class="wx-current-condition">${condition(c.weather_code)}</span><span class="wx-today-range">H ${num(day.temperature_2m_max[0])}° · L ${num(day.temperature_2m_min[0])}°</span></div></div>`;
            section('weather').innerHTML=`<div class="wx-days">${day.time.slice(0,7).map((date,i)=>`<div class="wx-day"><span>${i===0?'Today':new Date(date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short'})}</span>${forecastIcon(kind(day.weather_code[i]))}<strong>${num(day.temperature_2m_max[i])}° <small>${num(day.temperature_2m_min[i])}°</small></strong></div>`).join('')}</div>`;
            positionInitial();
            const wet=prob.findIndex((p,i)=>p>=40||(rain[i]!=null&&rain[i]>=.01));const knownRain=rain.filter(v=>v!=null&&Number.isFinite(v));
            const peak=prob.some(v=>v!=null)?Math.max(...prob.filter(v=>v!=null)):null;
            const blocks=Array.from({length:4},(_,i)=>{const values=prob.slice(i*6,i*6+6).filter(v=>v!=null);return {time:times[i*6],value:values.length?Math.max(...values):null};});
            section('rain').innerHTML=heading('Rain & storms')+`${art('rain','wx-section-art')}<p class="wx-lead">${peak==null?'Rain forecast unavailable':wet<0?'Rain unlikely in the next 24 hours':`Rain possible around ${new Date(times[wet]).toLocaleTimeString('en-US',{hour:'numeric'})}`}</p><div class="wx-rain-outlook">${blocks.map(b=>`<div><strong>${num(b.value)}%</strong><i style="--bar:${b.value??0}%"></i><span>${b.time?new Date(b.time).toLocaleTimeString('en-US',{hour:'numeric'}):'—'}</span></div>`).join('')}</div><div class="wx-alerts"></div>`;
            section('uv').innerHTML=heading('UV')+`${art('sunny','wx-section-art')}<p class="wx-lead">${num(uv[0],1)} · ${uvLabel(uv[0])}</p><div class="wx-uv-track"><i style="left:${Math.max(0,Math.min(100,(uv[0]??0)/12*100))}%"></i></div><p>Today’s peak ${num(day.uv_index_max[0],1)}</p>`;
            section('details').innerHTML=heading('Current conditions',condition(c.weather_code))+`<div class="wx-stats">${stat('Temperature',num(c.temperature_2m)+'°F')}${stat('Feels like',num(c.apparent_temperature)+'°F')}${stat('Humidity',num(c.relative_humidity_2m)+'%')}${stat('Dew point',num(h.dew_point_2m[index])+'°F')}${stat('Wind',num(c.wind_speed_10m)+' mph')}${stat('Gusts',num(c.wind_gusts_10m)+' mph')}${stat('Pressure',num(c.surface_pressure,1)+' hPa')}${stat('Visibility',h.visibility[index]==null?'—':num(h.visibility[index]/1609.344,1)+' mi')}</div>`;
            if(modelAge>10800000)section('weather').insertAdjacentHTML('beforeend','<p class="wx-stale">Forecast out of date</p>');alerts();
          }catch(e){if(disposed)return;['today','weather','rain','uv','details'].forEach(id=>section(id).innerHTML=heading(pages.find(p=>p[0]===id)[1])+unavailable('Weather data'));}
        }
        async function alerts(){try{const d=await request('https://api.weather.gov/alerts/active?point=30.4213,-87.2169',300000);if(disposed)return;const el=root.querySelector('.wx-alerts');if(!el)return;if(!Array.isArray(d.features))throw Error();const relevant=d.features.filter(({properties:p})=>p.event!=='Marine Weather Statement');el.innerHTML=relevant.map(({properties:p})=>`<p class="wx-alert"><strong>${esc(p.event)}</strong></p>`).join('');}catch(e){const el=root.querySelector('.wx-alerts');if(el)el.textContent='Alerts unavailable';}}
        async function solar(){
          const urls=['https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json'];
          const results=await Promise.allSettled(urls.map(u=>request(u,60000)));if(disposed)return;
          const flare=results[0].status==='fulfilled'?latest(results[0].value):null;
          const strength=value=>!value?'Unknown':/^X/.test(value)?'Very strong':/^M/.test(value)?'Strong':/^C/.test(value)?'Small':'Low';
          const fresh=flare&&!stale(flare.time_tag,1800000);
          const begun=flare?.begin_time&&Date.parse(flare.begin_time)<=Date.parse(flare.time_tag);const ended=begun&&flare.end_time&&Date.parse(flare.end_time)>=Date.parse(flare.begin_time)&&Date.parse(flare.end_time)<=Date.parse(flare.time_tag);const active=fresh&&begun&&!ended;
          const flareSummary=!flare?'Flare readings unavailable':!fresh?'Flare readings are out of date':active?'Active solar flare':ended?'No active flare reported':'Current flare status unavailable';
          section('solar').innerHTML=heading('Solar activity','Space weather')+`<div class="wx-solar"><div class="wx-celestial wx-sun">${art('solar')}</div><div><p class="wx-lead">${flareSummary}</p><p>${active?'Strength: <strong>'+strength(flare.current_class)+'</strong> · '+esc(flare.current_class||'Unclassified'):''}</p></div></div>`;
        }
        async function air(){try{const d=await request('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=30.4213&longitude=-87.2169&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&timezone=America%2FChicago');if(disposed)return;const c=d.current;if(!c)throw Error();const aq=c.us_aqi,label=aq==null?'Unavailable':aq<=50?'Good':aq<=100?'Moderate':aq<=150?'Unhealthy for sensitive groups':aq<=200?'Unhealthy':aq<=300?'Very unhealthy':'Hazardous';section('air').innerHTML=heading('Air quality','Modeled US AQI')+`${art('air','wx-section-art')}<p class="wx-lead">${num(aq)} · ${label}</p>${aq==null?'':`<div class="wx-aqi" role="meter" aria-label="US air quality index" aria-valuemin="0" aria-valuemax="500" aria-valuenow="${Math.max(0,Math.min(500,aq))}" aria-valuetext="${num(aq)} — ${label}"><div class="wx-aqi-track"><i style="left:${Math.max(0,Math.min(100,aq<=200?aq/50*100/6:aq<=300?(4+(aq-200)/100)*100/6:(5+(aq-300)/200)*100/6))}%"></i></div><div class="wx-aqi-labels"><span>Good</span><span>Moderate</span><span>Sensitive</span><span>Unhealthy</span><span>Very unhealthy</span><span>Hazardous</span></div></div>`}<p>${aq==null?'Air quality is unknown.':aq<=50?'Air quality is good — a good day for outdoor activities.':aq<=100?'Acceptable for most people; unusually sensitive people may notice irritation.':aq<=150?'Sensitive groups should reduce prolonged outdoor exertion.':'Pollution is elevated. Reduce time spent doing strenuous activity outdoors.'}</p>`;}catch(e){if(!disposed)section('air').innerHTML=heading('Air quality')+unavailable('Air quality');}}
        async function moon(){try{const S=await script('https://cdn.jsdelivr.net/npm/suncalc@1.9.0/suncalc.js','SunCalc');if(disposed)return;const date=new Date(),m=S.getMoonIllumination(date),sun=S.getTimes(date,30.4213,-87.2169);const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));const midnight=new Date(`${p.year}-${p.month}-${p.day}T00:00:00Z`);const offset=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',timeZoneName:'shortOffset'}).formatToParts(date).find(x=>x.type==='timeZoneName').value;midnight.setUTCHours(-Number(offset.replace('GMT','')));const utcDay=new Date(Date.UTC(midnight.getUTCFullYear(),midnight.getUTCMonth(),midnight.getUTCDate()));const nextUTC=new Date(+utcDay+86400000);const m1=S.getMoonTimes(utcDay,30.4213,-87.2169,true),m2=S.getMoonTimes(nextUTC,30.4213,-87.2169,true);const inLocalDay=t=>t&&t>=midnight&&t<new Date(+midnight+86400000);const mt={rise:[m1.rise,m2.rise].find(inLocalDay),set:[m1.set,m2.set].find(inLocalDay)};const names=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'],n=Math.round(m.phase*8)%8;section('moon').innerHTML=heading('Moon & daylight','Calculated for Pensacola')+`<div class="wx-moon-row"><div class="wx-celestial wx-moon" role="img" aria-label="${names[n]}, ${num(m.fraction*100)} percent illuminated"><svg viewBox="0 0 200 200" aria-hidden="true"><defs><clipPath id="wx-moon-lit-${esc(widget.id)}"><path d="M100 26 A74 74 0 0 ${m.phase<.5?1:0} 100 174 A${Math.max(.001,Math.abs(1-2*m.fraction)*74)} 74 0 0 ${m.fraction<.5?(m.phase<.5?0:1):(m.phase<.5?1:0)} 100 26Z"/></clipPath></defs><foreignObject x="26" y="26" width="148" height="148"><div xmlns="http://www.w3.org/1999/xhtml" class="wx-moon-texture wx-moon-dark">${art('moon')}</div></foreignObject><g clip-path="url(#wx-moon-lit-${esc(widget.id)})"><foreignObject x="26" y="26" width="148" height="148"><div xmlns="http://www.w3.org/1999/xhtml" class="wx-moon-texture">${art('moon')}</div></foreignObject></g></svg></div><div><p class="wx-lead">${names[n]}</p><p>${num(m.fraction*100)}% illuminated</p></div></div><div class="wx-stats">${stat('Illumination',num(m.fraction*100)+'%')}${stat('Sunrise',localTime(sun.sunrise?.toISOString()))}${stat('Sunset',localTime(sun.sunset?.toISOString()))}${stat('Daylight',num((sun.sunset-sun.sunrise)/3600000,1)+' hours')}${stat('Moonrise',mt.rise?localTime(mt.rise.toISOString()):'No rise in interval')}${stat('Moonset',mt.set?localTime(mt.set.toISOString()):'No set in interval')}</div>`;}catch(e){if(!disposed)section('moon').innerHTML=heading('Moon & daylight')+unavailable('Astronomy calculations');}}
        async function tide(){
          try{
            const now=Date.now(),begin=new Date(now-3600000).toISOString().slice(0,10).replaceAll('-','');
            const q=new URLSearchParams({product:'predictions',application:'HubWeather',station:'8729840',begin_date:begin,range:'72',datum:'MLLW',units:'english',time_zone:'gmt',format:'json'});
            const [curve,extrema]=await Promise.all([request('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'+q+'&interval=6'),request('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'+q+'&interval=hilo')]);
            if(disposed)return;
            const parse=rows=>(rows||[]).map(r=>({t:Date.parse(r.t.replace(' ','T')+'Z'),v:Number(r.v),type:r.type})).filter(r=>Number.isFinite(r.t)&&Number.isFinite(r.v));
            const points=parse(curve.predictions).filter(r=>r.t>=now&&r.t<=now+86400000),events=parse(extrema.predictions).filter(r=>r.t>=now);
            if(points.length<20)throw Error();const lo=Math.min(...points.map(r=>r.v)),hi=Math.max(...points.map(r=>r.v)),range=Math.max(.1,hi-lo);
            const coords=points.map(r=>`${((r.t-now)/86400000*600).toFixed(1)},${(125-(r.v-lo)/range*100).toFixed(1)}`);
            const high=events.find(r=>r.type==='H'),low=events.find(r=>r.type==='L');
            section('tide').innerHTML=heading('Tides','Pensacola Bay · predicted')+`${art('tide','wx-section-art')}<p class="wx-lead">${points[1].v>points[0].v?'↑ Rising tide':points[1].v<points[0].v?'↓ Falling tide':'Turning tide'}</p><svg class="wx-tide-chart" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label="Predicted tide height over the next 24 hours"><path d="M${coords.join(' L')} L600 150 L0 150Z" fill="#70cafa" opacity=".18"/><path d="M${coords.join(' L')}" fill="none" stroke="#88dbff" stroke-width="3" vector-effect="non-scaling-stroke"/></svg><div class="wx-tide-axis"><span>Now</span><span>+12 hours</span><span>+24 hours</span></div><div class="wx-stats">${stat('Next high tide',high?localTime(high.t/1000):'Unavailable')}${stat('Next low tide',low?localTime(low.t/1000):'Unavailable')}</div>`;
          }catch(e){if(!disposed)section('tide').innerHTML=heading('Tides')+unavailable('Tide predictions');}
        }
        async function loadRadar(force=false){
          if(disposed||radarBusy)return;if(map&&!force){map.invalidateSize();return;}radarBusy=true;
          try{
            if(!document.querySelector('link[data-wx-leaflet]')){const css=document.createElement('link');css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';css.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';css.crossOrigin='';css.dataset.wxLeaflet='true';document.head.append(css);}
            const [L,d]=await Promise.all([script('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','L'),request('https://api.rainviewer.com/public/weather-maps.json',300000)]);if(disposed)return;
            frames=(d.radar?.past||[]).filter(f=>Number.isFinite(f.time)&&/^\/v2\/radar\/[\w-]+$/.test(f.path));if(!frames.length)throw Error();if(new URL(d.host).hostname!=='tilecache.rainviewer.com')throw Error();radarHost=d.host;frameIndex=frames.length-1;
            if(!map){section('radar').innerHTML=heading('Radar')+`<div class="wx-map" aria-label="Zoomable observed precipitation radar"></div><div class="wx-radar-controls"><button type="button" data-wx="back">← Forecast</button><button type="button" data-wx="play">${controlIcon('play')}<span>Play</span></button><div class="wx-radar-timeline"><input type="range" min="0" aria-label="Radar history frame"><div class="wx-radar-range"><span data-radar-start></span><span data-radar-end></span></div></div><button type="button" data-wx="home">Pensacola</button><button type="button" data-wx="regional">Gulf region</button></div><p class="wx-radar-time" aria-live="polite"></p><p class="wx-radar-error" role="status"></p>`;
              map=L.map(section('radar').querySelector('.wx-map'),{minZoom:3,maxZoom:7,scrollWheelZoom:false}).setView([30.4213,-87.2169],7);
              const basePane=map.createPane('wxDarkBase');basePane.style.zIndex='190';basePane.style.filter='invert(1) hue-rotate(180deg) brightness(.68) saturate(.65)';
              const base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{pane:'wxDarkBase',maxZoom:7,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);base.on('tileerror',()=>{if(!disposed)section('radar').querySelector('.wx-radar-error').textContent='Some map tiles could not load.';});
              L.circleMarker([30.4213,-87.2169],{radius:5,color:'#fff',weight:2,fillColor:'#5ce5ff',fillOpacity:1}).addTo(map).bindTooltip('Pensacola');
              section('radar').querySelector('input').oninput=e=>{stopPlayback();frameIndex=Number(e.target.value);showFrame();};
            }
            section('radar').querySelector('[data-radar-start]').textContent=localTime(frames[0].time);section('radar').querySelector('[data-radar-end]').textContent=localTime(frames[frames.length-1].time);section('radar').querySelector('input').max=frames.length-1;showFrame();setTimeout(()=>map?.invalidateSize(),50);
          }catch(e){if(!disposed){if(!map)section('radar').innerHTML=heading('Radar')+unavailable('Radar connection')+'<a href="https://radar.weather.gov/" target="_blank" rel="noopener">Open official NWS radar ↗</a>';else section('radar').querySelector('.wx-radar-error').textContent='Radar refresh failed; displayed frame may be stale.';}}finally{radarBusy=false;}
        }
        function showFrame(){
          if(!map||!frames.length)return;
          const generation=++radarGeneration,f=frames[frameIndex];frameLoading=true;clearTimeout(frameTimeout);
          section('radar').querySelector('input').value=frameIndex;
          section('radar').querySelector('.wx-radar-time').textContent=`${localTime(f.time)} · Loading…`;
          if(radarLayer)map.removeLayer(radarLayer);
          let failed=false;
          const layer=window.L.tileLayer(`${radarHost}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,{opacity:.78,maxZoom:7,attribution:'Radar © <a href="https://www.rainviewer.com/">RainViewer</a>'});radarLayer=layer;
          section('radar').querySelector('.wx-radar-error').textContent='';
          frameTimeout=setTimeout(()=>{if(disposed||generation!==radarGeneration)return;frameLoading=false;stopPlayback();section('radar').querySelector('.wx-radar-error').textContent='Radar tiles timed out — use Refresh. An empty map does not confirm clear weather.';},15000);
          layer.on('tileerror',()=>{failed=true;if(!disposed&&generation===radarGeneration)section('radar').querySelector('.wx-radar-error').textContent='Radar tiles unavailable — an empty map does not confirm clear weather.';});
          layer.on('load',()=>{if(disposed||generation!==radarGeneration)return;clearTimeout(frameTimeout);frameLoading=false;section('radar').querySelector('.wx-radar-time').textContent=`${localTime(f.time)}${Date.now()/1000-f.time>1800?' · Out of date':''}`;});layer.addTo(map);
        }

        async function refresh(){if(disposed||busy)return;busy=true;status.textContent='Updating weather services…';await Promise.allSettled([forecast(),solar(),air(),moon(),tide()]);if(disposed)return;busy=false;status.textContent='Weather updated';renderIcon();positionInitial();}
        widget._weatherSetPage=setPage;
        widget._destroyWeather=()=>{disposed=true;clearInterval(timer);clearInterval(radarTimer);clearInterval(solarTimer);clearTimeout(frameTimeout);stopPlayback();observer.disconnect();map?.remove();map=null;delete widget._weatherSetPage;};
        const timer=setInterval(()=>{if(!root.isConnected){widget._destroyWeather?.();return;}if(!document.hidden&&!widget.hidden){refresh();}},600000);
        const solarTimer=setInterval(()=>{if(root.isConnected&&!document.hidden&&!widget.hidden)solar().then(()=>{if(!disposed)renderIcon();});},60000);
        const radarTimer=setInterval(()=>{if(root.isConnected&&!document.hidden&&!widget.hidden)loadRadar(true);},300000);
        selectPage(page);loadRadar();refresh();
      }
      return {markup,init,pages};
    })();

    const contentRenderers = {




      

      performance() {
        

        const gaugeNumbers = values => values.map((value, index) => `<span class="performance-gauge-number n${index + 1}">${value}</span>`).join('');
        

        const gaugeTicks = () => Array.from({ length: 25 }, (_, index) => {
          

          const angle = -120 + index * 10;
          

          const size = index % 4 === 0 ? ' is-major' : index % 2 === 0 ? ' is-medium' : '';
          return `<i class="performance-gauge-tick${size}" style="--tick-angle:${angle}deg"></i>`;
        }).join('');
        

        const gauge = (kind, label, perfKey, unit, values) => `<div class="performance-gauge performance-gauge--${kind}${kind === 'fps' ? ' is-active' : ''}" data-performance-gauge="${kind}" role="meter" aria-label="${label}"><i class="performance-gauge-ticks">${gaugeTicks()}</i>${gaugeNumbers(values)}<i class="performance-gauge-needle"></i><i class="performance-gauge-pin"></i><div class="performance-gauge-center"><span class="performance-gauge-label">${label}</span><span class="performance-gauge-readout"><strong class="performance-gauge-value" data-perf="${perfKey}">--</strong><span class="performance-gauge-unit">${unit}</span></span></div></div>`;
        

        const mini = (kind, label, perfKey, unit, hint) => `<div class="performance-mini" data-mini="${kind}"><span>${label}</span><strong data-perf="${perfKey}">--</strong><small>${unit}</small>${hint ? `<em>${hint}</em>` : ''}</div>`;
        return makeWidget('performance-widget', `<div class="performance-cockpit"><button class="performance-gauge-nav prev" type="button" aria-label="Previous gauge"></button>${gauge('fps','Frame rate','fps','FPS',['0','40','80','120','160','200','240'])}${gauge('frame','Frame time','frameP95','ms',['0','6','12','18','24','30','36'])}${gauge('interaction','Input lag','interaction','ms',['0','50','100','150','200','250','300'])}<button class="performance-gauge-nav next" type="button" aria-label="Next gauge"></button></div><div class="performance-telemetry"><span class="performance-telemetry-label">Frame activity</span><div class="performance-chart" aria-label="Recent frame-time activity"></div><span class="performance-telemetry-scale">Live</span></div><div class="performance-instruments">${mini('dropped','Dropped frames','dropped','frames','')}${mini('longTasks','Long tasks','longTasks','tasks','')}${mini('blocked','Blocked','blocked','%','')}${mini('dom','DOM elements','dom','elements','')}${mini('heap','JS heap','heap','MB','')}${mini('widgets','Widgets','widgets','visible','')}${mini('load','Page load','load','ms','')}${mini('timers','Timers','timers','known','')}</div>`);
      },
      

      clock() {
        

        const clock = document.createElement('div');
        clock.className = 'clock-widget';
        

        const ticks = Array.from({length:12}, (_, index) => `<i class="clock-tick${index % 3 === 0 ? ' major' : ''}" style="--i:${index}"></i>`).join('');
        

        const digital = '<div class="clock-digital-face"><div class="clock-time"><span class="clock-hours"></span><span class="clock-seconds"></span><span class="clock-meridiem"></span></div><div class="clock-date"></div><div class="clock-extra">Next: Project walkthrough at 10:30 AM</div></div>';
        clock.innerHTML = `<div class="clock-stage">${digital}<div class="clock-analog-face">${ticks}<i class="clock-hand hour"></i><i class="clock-hand minute"></i><i class="clock-hand second"></i><i class="clock-pin"></i><span class="clock-complication"></span></div><div class="clock-flip-face"><span class="flip-panel flip-hour"></span><span class="flip-colon">:</span><span class="flip-panel flip-minute"></span></div><div class="clock-alarm-shell"><i class="clock-alarm-bridge"></i>${digital}<i class="clock-alarm-foot left"></i><i class="clock-alarm-foot right"></i></div></div>`;
        return clock;
      },
      

      weather() { return makeWidget('wx-app', HubWeather.markup()); },

      

      todo() {
        return makeWidget('todo-widget', `<div class="hub-widget-header"><div class="hub-widget-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 4 4L19 6"/></svg>Today</div><span class="todo-count" aria-live="polite">0 remaining</span></div><div class="hub-widget-title widget-inline-label">To Do</div><div class="todo-list" data-todo-list></div><form class="todo-add" data-todo-form><input type="text" data-todo-input maxlength="160" autocomplete="off" placeholder="Add a task…" aria-label="New task"><button type="submit">Add</button></form>`);
      },
      

      notes() {
        return makeWidget('notes-widget notes-pad-widget', `<div class="notes-pad-toolbar widget-inline-label"><div class="hub-widget-title">Notes</div></div><textarea class="notes-pad" data-notes-pad aria-label="Quick note" placeholder="Start typing…"></textarea><div class="notes-pad-status" data-notes-status>Ready</div>`);
      },
      

      gmail() {
        

        const messages = expandMockData([['HC','Housecall Pro','New customer request received','Sep 5'],['TS','Team member','Tomorrow’s project schedule','Sep 5'],['TA','TAGIMS Alerts','Deployment completed successfully','Sep 5'],['L','Lowe’s Pro','Your order is ready for pickup','Sep 5'],['QB','QuickBooks','Invoice payment received','Sep 5'],["CL","Client",'Backsplash tile selection','Sep 5'],["PR","Project",'Re: Project agreement','Sep 4'],['GA','Google Analytics','Weekly performance summary','Sep 4'],['SG','Sherwin-Williams','September Pro savings','Sep 3'],['RG','Regions Bank','Your monthly statement is ready','Sep 3'],['PS','ProSource','Your tile order has shipped','Sep 3'],['CF','Cloudflare','Weekly security insights','Sep 2'],['VC','Vercel','Production deployment ready','Sep 2'],['TD','Todoist','Your weekly productivity report','Sep 1'],['WP','WordPress','Plugin updates available','Sep 1'],['SC','Search Console','New indexing report','Aug 31']], 96);
        

        const rows = messages.map(([initials, sender, subject, date]) => `<div class="mail-item"><span class="mail-avatar">${initials}</span><div class="mail-copy"><div class="mail-sender">${sender}</div><div class="mail-subject">${subject}</div></div><span class="mail-date">${date}</span></div>`).join('');
        return makeWidget('gmail-widget', `<div class="hub-widget-header"><div class="hub-widget-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3.5 6.5 12 13l8.5-6.5"/><rect x="3.5" y="5" width="17" height="14" rx="2"/></svg>Gmail</div><span class="gmail-badge">54 unread</span></div><div class="mail-list">${rows}</div>`);
      },
      

      drive() {
        

        const folders = [
          ['PHR Projects','Updated 8 min ago'], ['TAGIMS','Updated 24 min ago'], ['Client Agreements','Updated today'],
          ['Estimates & Invoices','Updated today'], ['Project Photos','Updated yesterday'], ['Receipts & Expenses','Updated yesterday'],
          ['Marketing','Updated Monday'], ['Business Documents','Updated Monday'], ['Templates','Updated Aug 29'],
          ['Shared with team','Updated Aug 28'], ['Archive','Updated Aug 22'], ['Personal','Updated Aug 18']
        ];
        

        const icon = '<span class="drive-folder"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2h6.5A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5Z"/></svg></span>';
        

        const rows = folders.map(([name, meta]) => `<div class="drive-row">${icon}<span class="drive-name">${name}</span><span class="drive-meta">${meta}</span></div>`).join('');
        return makeWidget('drive-widget', `<div class="hub-widget-header"><div class="hub-widget-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 3-5 9 3 5h10l3-5-5-9Z"/><path d="M4 12h16"/></svg>Google Drive</div><span class="hub-widget-muted">12 folders</span></div><div class="drive-list">${rows}</div>`);
      },
      

      music() {
        return makeWidget('music-widget', `<div class="hub-widget-header"><div class="hub-widget-title">Music</div><span class="hub-widget-muted">Playing</span></div><div class="music-body"><div class="album-art"></div><div class="music-copy"><div class="hub-widget-muted">NOW PLAYING</div><h3>Midnight City</h3><p>M83 · Hurry Up, We’re Dreaming</p><div class="music-progress"></div><div class="music-times"><span>1:42</span><span>4:03</span></div><div class="music-controls"><span class="music-control">◀</span><span class="music-control play">▶</span><span class="music-control">▶</span></div></div></div>`);
      },
      

      youtube() {
        return makeWidget('youtube-widget', `<iframe src="https://www.youtube.com/embed/TW4JtsNYuGs?rel=0&modestbranding=1" title="YouTube video player" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`);
      },
      

      photos() { return window.OpsWidgets.renderers.opsPhotoCenter(); },
      

      tagim() {
        return makeWidget('tagim-widget', `<div class="hub-widget-header"><div class="hub-widget-title">Ai Assistant</div><span class="finance-up">Ready</span></div><div class="tagim-main"><img class="tagim-orb-image" src="assets/images/assistant-orb.webp" alt="TAGIM universe orb"></div><div class="tagim-composer"><span class="tagim-composer-button">⚙</span><span class="tagim-composer-text">Ask TAGIM anything…</span><span class="tagim-composer-button">◉</span><span class="tagim-composer-button tagim-send">Send</span></div>`);
      },
      


      

      reminders() {
        

        const reminders = expandMockData([['Crew check-in','In 20 min','#5debd3'],["Send project agreement",'10:30 AM','#ffbd66'],['Pick up Lowe’s order','11:45 AM','#77a8ff'],["Confirm tile selection",'1:00 PM','#ef79bf'],["Project progress photos",'3:30 PM','#71d88b'],['Invoice follow-up','Tomorrow','#ff8b8b'],['Pool league','Thu · 7:30 PM','#9f83ff'],['Payroll review','Fri · 4:00 PM','#5debd3'],["Confirm stain date",'Sunday','#ffbd66'],['QuickBooks reconciliation','Monday','#77a8ff'],['TAGIMS roadmap review','Tuesday','#ef79bf'],['Back up project files','Wednesday','#71d88b']], 72);
        

        const rows = reminders.map(([text, when, color]) => `<div class="reminder-row"><span class="reminder-dot" style="--reminder-color:${color}"></span><span class="reminder-copy">${text}</span><span class="reminder-when">${when}</span></div>`).join('');
        return makeWidget('reminders-widget', `<div class="hub-widget-header"><div class="hub-widget-title">Reminders</div><span class="todo-count">72</span></div><div class="hub-widget-title widget-inline-label">Reminders</div><div class="reminder-list">${rows}</div>`);
      },
      

      calendar() {
        return makeWidget('calendar-widget', calendarMarkup());
      }
    };

     



(function(){'use strict';
const E=HubFinanceEngine,S=HubFinanceStore;
const titles={financialoverview:'Financial Overview',cashflow:'Cash Flow',checkallocator:'Next Check',billcenter:'Bills & Subscriptions',payroll:'Payroll',projects:'Projects',financeaccounts:'Accounts & Transfers',creditaccounts:'Credit Planner',equipment:'Equipment',insurance:'Insurance',operatingcosts:'Operating Costs',latebills:'Late Bills',financialactionplan:'Financial Action Plan',financesandbox:'Forecast Sandbox'};
const aliases={financial:'financialoverview',bills:'billcenter',operations:'operatingcosts'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
const short=n=>n==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const date=d=>d?new Date(d+'T12:00:00').toLocaleDateString([],{month:'short',day:'numeric'}):'No date';
const btn=(label,action,id='',cls='')=>`<button type="button" class="nf-btn ${cls}" data-nf="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const go=(label,type)=>btn(label,'open',type);
const empty=(text,action='',label='Add record')=>`<div class="nf-empty"><p>${esc(text)}</p>${action?btn(label,action):''}</div>`;
let horizon=30,allocation=null,scenario={delay:0,extra:0,date:E.today(),transfer:0,confirmed:false},dialog,formContext={},lastFocus;
const table=(head,rows)=>`<div class="nf-table-wrap"><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<td data-label="${esc(head[i])}">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const kpi=(label,value,detail,type,color='')=>`<button class="nf-kpi ${color}" data-nf="open" data-id="${type}"><span>${label}</span><strong>${value}</strong><small>${detail}</small></button>`;
function chart(f,compact=false){if(!f.known)return empty('Enter a business account balance to see the forecast.','account','Add account');let vals=f.days.map(d=>d.balance),min=Math.min(0,...vals),max=Math.max(1,...vals),range=max-min||1;let y=n=>150-(n-min)/range*122;const points=f.days.map((d,i)=>`${36+i/(f.days.length-1)*510},${y(d.balance)}`).join(' ');return `<div class="nf-chart"><svg viewBox="0 0 570 185" role="img" aria-label="Projected business cash: low point ${money(f.minimum)}, ${f.shortfall?'first shortfall '+f.shortfall:'no shortfall in this period'}"><line x1="36" y1="${y(0)}" x2="546" y2="${y(0)}" class="nf-zero"/><text x="3" y="18">${esc(short(max))}</text><text x="3" y="164">${esc(short(min))}</text><polygon points="36,155 ${points} 546,155" class="nf-area"/><polyline points="${points}" class="nf-line"/><text x="36" y="180">${date(f.days[0].date)}</text><text x="490" y="180">${date(f.days.at(-1).date)}</text></svg><div class="nf-chart-legend"><span>Business cash · dated checks and obligations</span><strong class="${f.minimum<0?'nf-bad':''}">Low ${short(f.minimum)}</strong></div></div>`}
function trend(){const db=S.data,d=E.today(),start=E.addDays(d,-41),weeks=Array.from({length:6},(_,n)=>({date:E.addDays(start,n*7),incoming:0,outgoing:0}));const ac=new Set(db.accounts.filter(a=>a.scope==='business').map(a=>a.id));for(const p of db.payments.filter(p=>ac.has(p.account_id)&&p.item_id&&!p.voided_at&&!p.reversal_of&&p.payment_date>=start&&p.payment_date<=d)){const n=Math.min(5,Math.floor((new Date(p.payment_date)-new Date(start))/86400000/7));if(n>=0)weeks[n][p.amount>0?'incoming':'outgoing']+=Math.abs(Number(p.amount))}if(!weeks.some(w=>w.incoming||w.outgoing))return empty('Recorded receipts and payments will build this cash-flow history.');const max=Math.max(...weeks.map(w=>Math.max(w.incoming,w.outgoing)),1);return `<div class="nf-bars">${weeks.map(w=>`<div class="nf-bar-group" title="${date(w.date)}: received ${money(w.incoming)}, paid ${money(w.outgoing)}"><div><i style="height:${w.incoming/max*90}px"></i><i style="height:${w.outgoing/max*90}px"></i></div><small>${date(w.date)}</small></div>`).join('')}</div><div class="nf-chart-legend"><span>● Received <b class="nf-purple">● Paid</b></span><span>6 weeks · cleared funds</span></div>`}
function attention(limit=6){const db=S.data,d=E.today(),end=E.addDays(d,14),items=E.open(db).filter(i=>i.due_date<=end).sort((a,b)=>a.due_date.localeCompare(b.due_date)||E.buckets.indexOf(a.bucket)-E.buckets.indexOf(b.bucket));const renew=db.assets.filter(a=>a.renewal_date&&a.renewal_date<=E.addDays(d,30));let rows=items.slice(0,limit).map(i=>`<div class="nf-attention"><i class="${i.due_date<d?'nf-bad':i.bucket==='payroll'?'nf-warn':'nf-good'}">${i.direction==='in'?'↙':'•'}</i><div><strong>${esc(i.name)}</strong><small>${esc(E.names[i.bucket])} · ${i.due_date<d?'Overdue · ':''}${date(i.due_date)}</small></div><div class="nf-right"><strong>${short(i.remaining)}</strong>${btn(i.direction==='in'?'Record check':'Record payment','pay',i.id)}</div></div>`).join('');if(limit>6)rows+=renew.map(a=>`<div class="nf-attention"><i class="nf-warn">↻</i><div><strong>${esc(a.name)}</strong><small>Review renewal · ${date(a.renewal_date)}</small></div>${btn('Review','edit-asset',a.id)}</div>`).join('');return rows||empty('No due items entered for the next 14 days. Add your obligations to make this useful.','expense','Add bill')}
function overview(){const o=E.overview(S.data,E.today(),horizon),f=o.forecast;const runway=!f.known?'—':f.shortfall?Math.max(0,Math.round((new Date(f.shortfall)-new Date(E.today()))/86400000))+' days':'90+ days';return `<div class="nf-kpis">${kpi('Business cash',short(o.cash),'Cleared funds only','financeaccounts','nf-green')}${kpi('Expected checks',short(o.incoming),`Next ${horizon} days · not cash yet`,'checkallocator','nf-blue')}${kpi('Business outflow',short(o.outgoing),`Next ${horizon} days + overdue`,'billcenter','nf-amber')}${kpi('Uncommitted cash',short(o.free),o.free===null?'Add business + personal balances':`After ${horizon}-day obligations & personal gap`,'checkallocator','nf-purple')}${kpi('Runway outlook',runway,f.shortfall?'Shortfall '+date(f.shortfall):'Entered business forecast · 90 days','financesandbox','nf-blue')}</div>
<div class="nf-dashboard"><section class="nf-section nf-wide"><div class="nf-heading"><h3>Cash outlook</h3>${go('Test a scenario','financesandbox')}</div>${chart(f)}<div class="nf-inline-stats"><span>Reserved <b>${short(o.reserved)}</b></span><span>Payroll <b>${short(o.payroll)}</b></span><span>Personal gap <b>${short(o.gap)}</b></span></div></section><section class="nf-section"><div class="nf-heading"><h3>Needs attention</h3>${go('View all','financialactionplan')}</div>${attention(4)}</section><section class="nf-section"><div class="nf-heading"><h3>Cash-flow history</h3>${go('Transactions','financeaccounts')}</div>${trend()}</section><section class="nf-section nf-wide"><div class="nf-heading"><h3>Put the next check to work</h3>${go('Allocate check','checkallocator')}</div>${priorityBars(o)}<p class="nf-note">Payroll → business bills → materials → personal bills → living expenses.</p></section></div>
<div class="nf-launchpad">${Object.entries(titles).filter(([t])=>!['financialoverview','cashflow','latebills','financesandbox'].includes(t)).map(([t,label])=>go(label+' ↗',t)).join('')}</div><p class="nf-note">Forecasts use entered records, including estimated checks. Personal transfers are separate; preview them in the sandbox. Missing expenses are not included.</p>`}
function priorityBars(o){const rows=E.buckets.slice(0,5).map(bucket=>({bucket,value:E.sum(o.due.filter(i=>i.bucket===bucket),'remaining')})),max=Math.max(1,...rows.map(r=>r.value));return `<div class="nf-priorities">${rows.map((r,n)=>`<div><span><b>${n+1}</b>${E.names[r.bucket]}</span><i><em style="width:${r.value/max*100}%"></em></i><strong>${short(r.value)}</strong></div>`).join('')}</div>`}
function itemList(rows){if(!rows.length)return empty('No matching obligations or checks.');return table(['Obligation','Due','Remaining','Action'],rows.sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(i=>[`<strong>${esc(i.name)}</strong><small>${esc(E.names[i.bucket])}${i.project_id?' · '+esc(S.data.projects.find(p=>p.id===i.project_id)?.name||'Project'):''} · ${esc(i.recurrence)}${i.certainty==='estimated'?' · estimated':''}</small>`,`<span class="${i.due_date<E.today()?'nf-bad':''}">${date(i.due_date)}</span>`,money(i.remaining)+`<small>Paid ${money(i.paid)} · reserved ${money(i.allocated)}</small>`,`${btn(i.direction==='in'?'Record check':'Pay','pay',i.id)} ${btn('Edit','edit-item',i.id)}`]))}
function bills(type){let rows=E.open(S.data).filter(i=>i.direction==='out');if(type==='payroll')rows=rows.filter(i=>i.bucket==='payroll');else if(type==='latebills')rows=rows.filter(i=>i.due_date<E.today());else if(type==='operatingcosts')rows=rows.filter(i=>!E.personal(i));else rows=rows.filter(i=>i.bucket!=='payroll');const due=rows.filter(i=>i.due_date<=E.addDays(E.today(),horizon));return `<div class="nf-inline-stats"><span>Due / overdue in ${horizon} days <b>${money(E.sum(due,'remaining'))}</b></span><span>Open items <b>${rows.length}</b></span></div><div class="nf-toolbar">${btn(type==='payroll'?'Add payroll':'Add obligation',type==='payroll'?'payroll':'expense')}${type==='payroll'?'':btn('Add project cost','project-cost')}${go('Next-check plan','checkallocator')}</div>${itemList(rows)}${type==='payroll'?'<p class="nf-note">Payroll stores employee, whole workdays, daily rate, pay date, and project. These are payroll costs; tax withholding and payroll processing are not included.</p>':''}`}
function projects(){const db=S.data;return `<div class="nf-toolbar">${btn('Add project','project')}${btn('Schedule check','income')}${btn('Add project cost','project-cost')}</div>${db.projects.length?db.projects.map(p=>{const t=E.project(db,p);return `<section class="nf-section"><div class="nf-heading"><div><h3>${esc(p.name)}</h3><small>${esc(p.client)} · ${esc(p.status)}</small></div>${btn('Edit','edit-project',p.id)}</div><div class="nf-project-stats"><div><span>Contract</span><strong>${money(p.contract_total)}</strong></div><div><span>Collected</span><strong class="nf-good">${money(t.collected)}</strong></div><div><span>Remaining</span><strong>${money(t.remaining)}</strong></div><div><span>Paid costs</span><strong>${money(t.paid)}</strong></div><div><span>Projected costs</span><strong>${money(t.projectedCost)}</strong></div><div><span>Projected margin</span><strong class="${t.margin<0?'nf-bad':'nf-good'}">${money(t.margin)}</strong></div></div><div class="nf-progress"><i style="width:${Math.max(0,Math.min(100,p.contract_total?t.collected/p.contract_total*100:0))}%"></i></div><p class="nf-note">${money(t.scheduled)} scheduled collections · ${money(t.openCosts)} unpaid costs. Forecast uses scheduled checks, never the contract balance again.</p>${btn('Project details','project-detail',p.id)}</section>`}).join(''):empty('Add a project to connect its checks, labor, materials, and profitability.','project')}`}
function accounts(){const db=S.data;return `<div class="nf-toolbar">${btn('Add account','account')}${btn('Record transfer','transfer')}${btn('Export records','export')}</div>${db.accounts.length?table(['Account','Balance','Reserved','Action'],db.accounts.map(a=>[`<strong>${esc(a.name)}</strong><small>${esc(a.scope)} · opening ${date(a.opening_date)}</small>`,money(a.balance),money(a.reserved),btn('Edit','edit-account',a.id)])):empty('Enter each account separately with its starting balance.','account')}<div class="nf-heading"><h3>Payment history</h3><small>Cleared entries and corrections</small></div>${db.payments.length?table(['Date / description','Amount','Account','Action'],db.payments.slice().sort((a,b)=>b.payment_date.localeCompare(a.payment_date)).map(p=>[date(p.payment_date)+`<small>${esc(p.memo)}</small>`,`<strong class="${p.amount<0?'nf-bad':'nf-good'}">${money(p.amount)}</strong>`,esc(db.accounts.find(a=>a.id===p.account_id)?.name),p.voided_at?'Voided':p.reversal_of?'Reversal':btn('Void','void',p.id)])):empty('Record a check or payment to begin the history.')}<p class="nf-note">Recording a transfer updates both accounts; it does not initiate a bank transfer.</p>`}
function assetView(type){const db=S.data,kind=type==='creditaccounts'?'credit':type==='insurance'?'insurance':'equipment',rows=db.assets.filter(a=>kind==='equipment'?!['credit','insurance'].includes(a.kind):a.kind===kind);let result=`<div class="nf-toolbar">${btn(kind==='credit'?'Add credit account':kind==='insurance'?'Add policy':'Add equipment','asset-'+kind)}</div>`;result+=rows.length?rows.map(a=>{const i=E.linkedItem(db,a),util=a.credit_limit?Number(a.balance)/Number(a.credit_limit)*100:null;return `<section class="nf-section"><div class="nf-heading"><div><h3>${esc(a.name)}</h3><small>${esc(a.kind)} · snapshot ${date(a.as_of)}</small></div>${btn('Edit','edit-asset',a.id)}</div><div class="nf-project-stats">${kind==='credit'?`<div><span>Statement balance</span><strong>${money(a.balance)}</strong></div><div><span>Credit limit</span><strong>${money(a.credit_limit)}</strong></div><div><span>Utilization</span><strong>${util==null?'—':util.toFixed(1)+'%'}</strong></div><div><span>APR</span><strong>${a.apr??'—'}%</strong></div>`:kind==='equipment'?`<div><span>Original principal</span><strong>${money(a.principal)}</strong></div><div><span>Statement balance</span><strong>${money(a.balance)}</strong></div>`:''}<div><span>${kind==='insurance'?'Renewal':'Next payment'}</span><strong>${kind==='insurance'?date(a.renewal_date):i?date(i.due_date):'Link a bill'}</strong></div><div><span>Payment due</span><strong>${i?money(i.remaining):'—'}</strong></div></div>${kind==='credit'?`<div class="nf-progress"><i style="width:${Math.min(100,Math.max(0,util||0))}%"></i></div><small>Statement closes ${date(a.statement_date)}</small>`:''}<p class="nf-note">${esc(a.notes)}</p>${i?btn('Record payment','pay',i.id):btn('Link payment obligation','edit-asset',a.id)} ${kind==='credit'?btn('Plan payoff','credit-plan',a.id):''}</section>`}).join(''):empty('Add a record and link its payment to Bills. It will flow into the cash forecast automatically.');if(kind==='credit')result+='<p class="nf-note">Utilization uses entered statement balances. Payments update cash and bills; refresh the statement balance when a new statement arrives. Credit scores and automatic interest accrual are not connected.</p>';return result}
function checkView(){const db=S.data,o=E.overview(db,E.today(),14);return `<div class="nf-kpis nf-three">${kpi('Business cash',short(o.cash),'Cleared balance','financeaccounts')}${kpi('Payroll · 14 days',short(o.payroll),'First priority','payroll')}${kpi('Personal gap · 14 days',short(o.gap),'Personal bills less personal cash','financeaccounts')}</div><div class="nf-toolbar">${btn('Allocate next check','allocator')}${btn('Schedule check','income')}${btn('Record personal transfer','transfer')}</div>${allocation?allocationHTML():`<section class="nf-section"><h3>Where should the next check go?</h3><p>Select the funding account, check amount, and coverage date. See each obligation funded in your priority order.</p>${priorityBars(o)}</section>`}<h3>Expected checks</h3>${itemList(E.open(db).filter(i=>i.direction==='in'))}<h3>Reserved money</h3>${db.allocations.length?table(['Obligation','Reserved','Funding account'],db.allocations.map(r=>[esc(db.items.find(i=>i.id===r.item_id)?.name),money(r.amount),esc(db.accounts.find(a=>a.id===r.account_id)?.name)]))+btn('Release account reservations','release'):empty('No money reserved yet. Reservations earmark cash; they are not payments.')}`}
function allocationHTML(){const a=allocation,p=a.plan;return `<section class="nf-section"><div class="nf-heading"><h3>${a.expected?'Expected-check simulation':'Cleared-cash allocation'}</h3><strong>${money(a.available)}</strong></div>${table(['Priority / obligation','Fund','Unfunded'],p.rows.map(r=>[`<strong>${esc(r.name)}</strong><small>${esc(E.names[r.bucket])} · ${date(r.due_date)}${r.projected?' · future recurrence':''}</small>`,money(r.funded),`<span class="${r.short?'nf-bad':''}">${money(r.short)}</span>`]))}<div class="nf-inline-stats"><span>Personal transfer <b>${money(p.transfer)}</b></span><span>Unassigned <b>${money(p.left)}</b></span><span>Unfunded <b class="nf-bad">${money(p.short)}</b></span></div>${a.expected?'<p class="nf-note">Simulation only. Record the check after it clears, then allocate cleared funds.</p>':btn('Save current-item reservations','reserve')}<p class="nf-note">Future recurring occurrences are budget projections. Only existing obligations can be reserved. Existing reservations in this account are replaced; other accounts are respected.</p></section>`}
function sandbox(){const db=S.data,items=E.open(db),base=E.forecast(db.accounts,items),f=E.forecast(db.accounts,items,E.today(),90,scenario.delay,scenario.extra+scenario.transfer,scenario.date,'business',scenario.confirmed);return `<div class="nf-toolbar">${btn('Change scenario','scenario')}${btn('Save scenario','save-scenario')}${btn('Reset','reset-scenario')}</div><div class="nf-inline-stats"><span>Checks delayed <b>${scenario.delay} days</b></span><span>Extra cost <b>${money(scenario.extra)}</b></span><span>Owner transfer <b>${money(scenario.transfer)}</b></span></div>${chart(f)}<div class="nf-project-stats"><div><span>Baseline low</span><strong>${money(base.minimum)}</strong></div><div><span>Scenario low</span><strong class="${f.minimum<0?'nf-bad':''}">${money(f.minimum)}</strong></div><div><span>First shortfall</span><strong>${!f.known?'Unknown':f.shortfall?date(f.shortfall):'None in 90 days'}</strong></div></div><p class="nf-note">${scenario.confirmed?'Confirmed checks only.':'Includes estimated checks.'} Scenario changes never alter actual records. Transfer is a modeled business cash outflow, not a bank instruction.</p>${S.data.scenarios.length?'<h3>Saved scenarios</h3>'+table(['Name','Check delay','Extra outflow','Action'],S.data.scenarios.map(s=>[esc(s.name),s.delay_days+' days',money(s.extra_cost),btn('Load','load-scenario',s.id)])):''}`}
function content(type){if(type==='financialoverview')return overview();if(type==='cashflow')return `<div class="nf-toolbar">${go('Accounts','financeaccounts')}${go('Next check','checkallocator')}${go('Sandbox','financesandbox')}</div>${chart(E.forecast(S.data.accounts,E.open(S.data),E.today(),horizon))}${trend()}${itemList(E.open(S.data).filter(i=>i.due_date<=E.addDays(E.today(),horizon)))}`;if(type==='checkallocator')return checkView();if(['billcenter','payroll','latebills','operatingcosts'].includes(type))return bills(type);if(type==='projects')return projects();if(type==='financeaccounts')return accounts();if(['equipment','insurance','creditaccounts'].includes(type))return assetView(type);if(type==='financesandbox')return sandbox();if(type==='financialactionplan')return `<div class="nf-toolbar">${go('Allocate next check','checkallocator')}${go('Test delayed checks','financesandbox')}</div>${attention(100)}<p class="nf-note">Actions are derived from obligations and renewals. Recording a payment updates its state everywhere.</p>`;return ''}
function render(el,type){const active=['live','preview'].includes(S.mode);el.innerHTML=`<div class="nf-topbar"><span class="nf-status ${S.mode==='preview'?'nf-warn':''}">${esc(S.status)}</span><div>${active?`<select aria-label="Financial horizon" data-nf-horizon>${[14,30,60,90].map(n=>`<option value="${n}" ${n===horizon?'selected':''}>${n} days</option>`).join('')}</select>`:''}${S.mode==='preview'?btn('Exit preview','exit-preview'):active?btn('Refresh','refresh')+btn('Sign out','signout'):''}</div></div><div class="nf-scroll"><div class="nf-view">${active?content(type):`<div class="nf-welcome"><span class="nf-eyebrow">YOUR BUSINESS · ONE FINANCIAL SYSTEM</span><h2>Know where you stand.<br>Know what to do next.</h2><p>Checks, payroll, bills, projects, and forecasts—all connected inside your Hub.</p><div class="nf-toolbar">${btn('Sign in / set up access','auth','','nf-primary')}${btn('Preview sample data','preview')}</div><small>Preview is separate from your real finances. No sample records are uploaded.</small></div>`}</div></div>`}
function renderAll(){document.querySelectorAll('.nf-root[data-nf-type]').forEach(el=>{const scroll=el.querySelector('.nf-scroll')?.scrollTop||0;render(el,el.dataset.nfType);el.querySelector('.nf-scroll').scrollTop=scroll})}
for(const type of [...Object.keys(titles),...Object.keys(aliases)])contentRenderers[type]=()=>{const el=makeWidget('nf-root','');el.dataset.nfType=aliases[type]||type;render(el,el.dataset.nfType);return el};
S.subscribe(renderAll);
function openWidget(type){const existing=currentWidgets().find(w=>(aliases[w.dataset.contentType]||w.dataset.contentType)===type);if(existing){if(existing.hidden){existing.hidden=false;localStorage.removeItem(`hub-${existing.id}-minimized`)}bringWidgetToFront(existing);openWidgetScreen(existing);return existing}return createWidgetAt(type,innerWidth/2,innerHeight/2)}
function field(name,label,type='text',value='',options=null,required=true){return `<label><span>${esc(label)}</span>${options?`<select name="${name}" ${required?'required':''}>${options.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('')}</select>`:`<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''} ${type==='number'?'step="0.01"':''} ${type==='password'?'minlength="8" autocomplete="current-password"':''}>`}</label>`}
function ensureDialog(){if(dialog)return;dialog=document.createElement('dialog');dialog.className='nf-dialog';dialog.setAttribute('aria-labelledby','nf-form-title');dialog.innerHTML='<form id="nf-record"><div class="nf-heading"><h2 id="nf-form-title"></h2><button type="button" data-nf="close" aria-label="Close financial form">×</button></div><div class="nf-fields"></div><p class="nf-error" role="alert"></p><div class="nf-toolbar"><button type="submit" class="nf-btn nf-primary">Save</button><button type="button" class="nf-btn" data-nf="close">Cancel</button></div></form>';document.body.append(dialog);dialog.querySelector('form').addEventListener('submit',submit);dialog.addEventListener('close',()=>lastFocus?.isConnected&&lastFocus.focus());dialog.addEventListener('input',e=>{if(['units','unit_rate'].includes(e.target.name)){const f=dialog.querySelector('form');const u=f.elements.namedItem('units'),r=f.elements.namedItem('unit_rate'),a=f.elements.namedItem('amount');if(u&&r&&a)a.value=E.money(E.cents(Number(u.value)*Number(r.value)))}})}
function show(kind,id){ensureDialog();lastFocus=document.activeElement;formContext={kind,id,command:crypto.randomUUID(),billCommand:crypto.randomUUID()};let title='',html='',db=S.data;const projectOptions=[['','No project'],...db.projects.map(p=>[p.id,p.name])],accountOptions=db.accounts.filter(a=>a.active).map(a=>[a.id,a.name]);const input=(...a)=>field(...a);let record={};
if(kind.startsWith('edit-')){const k=kind.slice(5),collection={item:'items',account:'accounts',project:'projects',asset:'assets'}[k];record=db[collection].find(r=>r.id===id)||{};formContext.editId=id;kind=k==='item'?(record.direction==='in'?'income':record.bucket==='payroll'?'payroll':'expense'):k;formContext.kind=kind}
if(kind==='auth'){title='Your private financial access';html=input('email','Email','email','')+input('password','App password','password')+'<p class="nf-note">Use your Hub app password. First time? Choose a password and select Set up my access, then confirm the email.</p>'+btn('Set up my access','signup')}
if(kind==='account'){title=formContext.editId?'Edit starting balance':'Add account';html=input('name','Account name')+input('scope','Purpose','text','business',[['business','Business'],['personal','Personal'],['reserve','Protected reserve']])+input('opening_balance','Starting balance','number','0')+input('opening_date','Balance as of','date',E.today())+'<p class="nf-note">Enter a dated opening balance. Subsequent movement belongs in checks, payments, or transfers.</p>'}
if(kind==='project'){title='Project';html=input('name','Project name')+input('client','Client')+input('contract_total','Contract total','number','0')+input('labor_budget','Total labor budget','number','0')+input('materials_budget','Total materials budget','number','0')+input('status','Status','text','active',['estimate','scheduled','active','completed','cancelled'].map(x=>[x,x]))}
if(['income','expense','project-cost','payroll'].includes(kind)){title=kind==='income'?'Schedule expected check':kind==='payroll'?'Payroll commitment':'Bill / project cost';html=input('name','Description / payee');if(kind==='payroll')html+=input('employee_name','Employee')+input('units','Workdays (whole days)','number','5')+input('unit_rate','Daily rate','number','0');html+=input('amount','Total amount','number','')+input('due_date','Expected / due date','date',E.today())+input('project_id','Project','text','',projectOptions)+input('certainty','Certainty','text','confirmed',[['confirmed','Confirmed'],['estimated','Estimated']])+input('recurrence','Repeat','text','once',['once','weekly','monthly','quarterly','yearly'].map(x=>[x,x]));if(!['income','payroll'].includes(kind))html+=input('bucket','Priority bucket','text',kind==='project-cost'?'materials':'business_bills',E.buckets.map(x=>[x,E.names[x]]));if(formContext.editId)html+='<p class="nf-note">To stop future payments, cancel this open occurrence. Paid history remains.</p>'+btn('Cancel this obligation','cancel-item',id)}
if(kind==='pay'){const i=db.items.find(i=>i.id===id);if(!i)return;if(!accountOptions.length){show('account');return}title=i.direction==='in'?'Record cleared check':'Record cleared payment';html=`<p>${esc(i.name)} · ${money(i.remaining)} outstanding</p>`+input('p_account','Account','text','',accountOptions)+input('p_amount','Amount cleared','number',i.remaining)+input('p_date','Cleared date','date',E.today())}
if(kind==='transfer'){title='Record completed bank transfer';html=input('p_from','From account','text','',accountOptions)+input('p_to','To account','text','',accountOptions)+input('p_amount','Amount','number')+input('p_date','Transfer date','date',E.today())+'<p class="nf-note">Updates both balances after you transfer at the bank. It does not send money.</p>'}
if(kind.startsWith('asset-')||kind==='asset'){const k=kind==='asset'?record.kind:kind.slice(6);formContext.kind='asset';title=k==='insurance'?'Insurance policy':k==='credit'?'Credit account':'Equipment / vehicle';const opts=k==='credit'?['credit']:k==='insurance'?['insurance']:['vehicle','trailer','equipment'];html=input('name','Name')+input('kind','Type','text',k,opts.map(x=>[x,x]));if(k!=='insurance')html+=input('balance','Statement balance','number','0')+input('principal','Original principal','number','0',null,false);if(k==='credit')html+=input('credit_limit','Credit limit','number')+input('apr','APR (%)','number','0')+input('statement_date','Statement closing date','date','',null,false);else html+=input('renewal_date','Renewal / review date','date','',null,false);html+=input('as_of','Statement / review as of','date',E.today())+input('notes',k==='insurance'?'Carrier, policy number, coverage notes':'Notes','text','',null,false);const i=E.linkedItem(db,record);html+=input('item_id','Linked payment obligation','text',i?.id||'',[['','None'],['new','Create linked recurring payment'],...E.open(db).filter(i=>i.direction==='out').map(i=>[i.id,i.name])],false)+input('payment_amount','New payment amount (only if creating)','number','',null,false)+input('payment_date','New payment due date','date',E.today(),null,false)+input('payment_bucket','New payment bucket','text','business_bills',[['business_bills','Business bills'],['personal_bills','Personal bills']])+input('payment_recurrence','New payment repeats','text','monthly',['once','weekly','monthly','quarterly','yearly'].map(x=>[x,x]));formContext.linked=i?.id}
if(kind==='allocator'){title='Allocate the next check';html=input('account','Business funding account','text','',db.accounts.filter(a=>a.active&&a.scope==='business').map(a=>[a.id,a.name]))+input('expected','Additional check · simulation only','number','0')+input('through','Cover obligations through','date',E.addDays(E.today(),14))+'<p class="nf-note">Cleared balance is included automatically. Enter 0 additional money to reserve actual cash. Personal account cash covers personal needs first.</p>'}
if(kind==='release'){title='Release account reservations';html=input('account','Account','text','',accountOptions)+'<p class="nf-note">Releases earmarked cash only. No payments are changed.</p>'}
if(kind==='scenario'){title='Forecast sandbox';html=input('delay','Delay expected checks (days)','number',scenario.delay)+input('extra','Extra business cost','number',scenario.extra)+input('transfer','Personal transfer to model','number',scenario.transfer)+input('date','Cost / transfer date','date',scenario.date)+input('confirmed','Include estimated checks?','text',scenario.confirmed?'true':'false',[['false','Include confirmed + estimated'],['true','Confirmed only']])}
if(kind==='save-scenario'){title='Save scenario';html=input('name','Scenario name')+'<p class="nf-note">Saves delay and combined extra business outflow. Does not save transactions.</p>'}
if(kind==='credit-plan'){const a=db.assets.find(a=>a.id===id);title='Credit payoff sandbox';html=`<p>${esc(a.name)} · ${money(a.balance)} at ${a.apr??'unknown'}% APR</p>`+input('payment','Monthly payment to model','number',Math.max(100,Number(E.linkedItem(db,a)?.amount||0)))+input('target','Target utilization (%)','number','10')+'<div class="nf-credit-result"></div><p class="nf-note">Assumes fixed APR, no new charges or fees, monthly interest and payment. This is a planning estimate, not a credit-score prediction.</p>'}
if(kind==='project-detail'){const p=db.projects.find(p=>p.id===id);title=p.name;html=itemList(E.open(db).filter(i=>i.project_id===id));}
dialog.querySelector('#nf-form-title').textContent=title;dialog.querySelector('.nf-fields').innerHTML=html;dialog.querySelector('.nf-error').textContent='';const save=dialog.querySelector('[type=submit]');save.textContent=kind==='auth'?'Sign in':kind==='allocator'||kind==='credit-plan'?'Calculate':kind==='scenario'?'Preview scenario':'Save';save.hidden=kind==='project-detail';save.disabled=false;for(const [key,value]of Object.entries(record)){const el=dialog.querySelector('form').elements.namedItem(key);if(el)el.value=value??''}if(formContext.linked)dialog.querySelector('[name=item_id]').value=formContext.linked;if(!dialog.open)dialog.showModal()}
function numeric(v,key,min=0){const n=Number(v[key]);if(v[key]===''||!Number.isFinite(n)||n<min)throw Error('Enter a valid '+key.replaceAll('_',' '));return n}
async function submit(e){e.preventDefault();const f=e.target,b=f.querySelector('[type=submit]'),v=Object.fromEntries(new FormData(f)),c=formContext,kind=c.kind;b.disabled=true;f.querySelector('.nf-error').textContent='';try{
if(kind==='auth'){await S.login(v.email,v.password)}
else if(kind==='allocator'){const a=S.data.accounts.find(a=>a.id===v.account);if(!a)throw Error('Add a business account first');if(!S.data.accounts.some(a=>a.active&&a.scope==='personal'))throw Error('Add your personal account balance first (zero is valid)');if(v.through<E.today())throw Error('Coverage date must be today or later');const expected=numeric(v,'expected');const occurrences=E.occurrences(E.open(S.data),E.today(),v.through),other=S.data.allocations.filter(r=>r.account_id!==a.id),personalCash=E.sum(S.data.accounts.filter(a=>a.active&&a.scope==='personal').map(a=>({amount:Math.max(0,a.balance-a.reserved)})),'amount');allocation={account:a.id,expected,available:Number(a.balance)+expected,plan:E.allocate(occurrences,Number(a.balance)+expected,v.through,other,personalCash)};openWidget('checkallocator');renderAll()}
else if(kind==='release'){await S.command('fin_reserve',{p_account:v.account,p_rows:[]});allocation=null;renderAll()}
else if(kind==='pay'){await S.command('fin_record_payment',{...v,p_amount:numeric(v,'p_amount',.01),p_item:c.id,p_command:c.command});allocation=null;renderAll()}
else if(kind==='transfer'){if(v.p_from===v.p_to)throw Error('Choose two different accounts');await S.command('fin_transfer',{...v,p_amount:numeric(v,'p_amount',.01),p_command:c.command});allocation=null;renderAll()}
else if(kind==='scenario'){const delay=numeric(v,'delay');if(!Number.isInteger(delay)||delay>365)throw Error('Use a whole delay from 0–365 days');scenario={delay,extra:numeric(v,'extra'),transfer:numeric(v,'transfer'),date:v.date,confirmed:v.confirmed==='true'};renderAll()}
else if(kind==='save-scenario'){await S.write('fin_scenarios',{name:v.name,delay_days:scenario.delay,extra_cost:scenario.extra+scenario.transfer,extra_cost_date:scenario.date})}
else if(kind==='credit-plan'){const a=S.data.assets.find(a=>a.id===c.id),payment=numeric(v,'payment',.01),target=numeric(v,'target');if(target>100)throw Error('Target must be between 0 and 100');const monthly=Number(a.apr)/1200,initial=Number(a.balance);let balance=initial,total=0,months=0;if(a.apr==null||a.balance==null)throw Error('Enter a balance and APR first');if(payment<=balance*monthly)throw Error('Payment does not cover the modeled monthly interest');while(balance>.005&&months<1200){const interest=balance*monthly;total+=interest;balance=Math.max(0,balance+interest-payment);months++}f.querySelector('.nf-credit-result').innerHTML=`<div class="nf-project-stats"><div><span>Estimated payoff</span><strong>${months>=1200?'Over 100 years':months+' months'}</strong></div><div><span>Estimated interest</span><strong>${money(total)}</strong></div><div><span>Pay down to ${target}%</span><strong>${money(Math.max(0,initial-Number(a.credit_limit)*target/100))}</strong></div></div>`;return}
else{let tableName,record={...v};if(kind==='account'){tableName='fin_accounts';record.opening_balance=numeric(v,'opening_balance',-999999999);if(v.opening_date>E.today())throw Error('Starting balance must be today or earlier')}
if(kind==='project'){tableName='fin_projects';for(const k of ['contract_total','labor_budget','materials_budget'])record[k]=numeric(v,k)}
if(['income','expense','project-cost','payroll'].includes(kind)){tableName='fin_items';record.amount=numeric(v,'amount',.01);record.direction=kind==='income'?'in':'out';record.bucket=kind==='income'?'income':kind==='payroll'?'payroll':v.bucket;record.project_id=v.project_id||null;record.recurrence_anchor=Number(v.due_date.slice(8));if(kind==='payroll'){record.units=numeric(v,'units',1);if(!Number.isInteger(record.units))throw Error('Use whole workdays');record.unit_rate=numeric(v,'unit_rate');if(E.cents(record.amount)!==E.cents(record.units*record.unit_rate))throw Error('Payroll total must equal workdays × daily rate')}}
if(kind==='asset'){c.bill=null;tableName='fin_assets';for(const k of ['balance','principal','credit_limit','apr'])if(k in record)record[k]=v[k]===''?null:numeric(v,k);for(const k of ['renewal_date','statement_date'])if(k in record)record[k]=v[k]||null;if(v.item_id==='new'){const amount=numeric(v,'payment_amount',.01);if(!v.payment_date)throw Error('Enter the linked payment due date');c.bill={id:c.billCommand,name:v.name+' payment',bucket:v.payment_bucket,amount,due_date:v.payment_date,recurrence:v.payment_recurrence};record.item_id=c.billCommand}else record.item_id=v.item_id||null;for(const k of ['payment_amount','payment_date','payment_bucket','payment_recurrence'])delete record[k]}
if(!tableName)throw Error('Unknown form');if(kind==='asset')await S.command('fin_native_save_asset',{p_asset:{...record,id:c.editId||c.command},p_bill:c.bill||null});else await S.write(tableName,{...record,...(c.editId?{}:{id:c.command})},c.editId);allocation=null;renderAll()}
dialog.close();}catch(err){f.querySelector('.nf-error').textContent=err.message}finally{b.disabled=false}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-nf]');if(!b)return;const action=b.dataset.nf,id=b.dataset.id;try{if(action==='open'){openWidget(id);return}if(action==='close'){dialog?.close();return}if(action==='preview'){await S.preview();return}if(action==='exit-preview'){allocation=null;await S.leavePreview();return}if(action==='refresh'){b.disabled=true;await S.reload();return}if(action==='signout'){allocation=null;await S.signout();return}if(action==='signup'){const f=dialog.querySelector('form');if(!f.reportValidity())return;b.disabled=true;const v=Object.fromEntries(new FormData(f));await S.signup(v.email,v.password);f.querySelector('.nf-error').textContent='Confirmation email requested. Check your email, then sign in here.';return}
if(action==='reserve'){if(!allocation||allocation.expected)throw Error('Calculate an allocation of cleared cash first');b.disabled=true;await S.command('fin_reserve',{p_account:allocation.account,p_rows:allocation.plan.rows.filter(r=>r.funded>0&&!r.projected).map(r=>({item_id:r.id,amount:r.funded}))});allocation=null;renderAll();return}
if(action==='cancel-item'){if(!confirm('Cancel this obligation and its future recurrence? Recorded payments stay in history. Release any reservations first.'))return;const i=S.data.items.find(i=>i.id===id);await S.write('fin_items',{cancelled:true},id);allocation=null;dialog.close();renderAll();return}
if(action==='void'){if(!confirm('Void this payment with a correcting entry? Transfer corrections affect both accounts.'))return;b.disabled=true;await S.command('fin_void_payment',{p_id:id,p_command:crypto.randomUUID()});allocation=null;renderAll();return}
if(action==='reset-scenario'){scenario={delay:0,extra:0,date:E.today(),transfer:0,confirmed:false};renderAll();return}if(action==='load-scenario'){const s=S.data.scenarios.find(s=>s.id===id);scenario={delay:s.delay_days,extra:Number(s.extra_cost),transfer:0,date:s.extra_cost_date,confirmed:false};renderAll();return}
if(action==='export'){const blob=new Blob([JSON.stringify({format:'hub-native-finances-v1',mode:S.mode,exported_at:new Date().toISOString(),data:S.data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='HUB_Financial_Records_'+E.today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return}show(action,id)}catch(err){if(dialog?.open)dialog.querySelector('.nf-error').textContent=err.message;else{const root=b.closest('.nf-root');if(root)root.querySelector('.nf-status').textContent=err.message}}finally{if(b.isConnected)b.disabled=false}});
document.addEventListener('change',e=>{if(e.target.matches('[data-nf-horizon]')){horizon=Number(e.target.value);renderAll()}});
 
window.addEventListener('DOMContentLoaded',()=>{if(window.HubAutoSeedFinance===true&&!localStorage.getItem('hub-native-finance-introduced-v1')){if(!currentWidgets().some(w=>titles[w.dataset.contentType]))openWidget('financialoverview');localStorage.setItem('hub-native-finance-introduced-v1','true')}});
})();

 
const fdStorage = {
  getItem(key) { return window.localStorage.getItem('hub152:' + key); },
  setItem(key, value) { window.localStorage.setItem('hub152:' + key, value); }
};

 
const FD = (()=>{
const key='hub-financial-dashboard-v1', money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v||0), sum=a=>a.reduce((s,v)=>s+Math.round((Number(v)||0)*100),0)/100;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const expense=names=>names.map(name=>({name,amount:'',include:true}));
const fresh=()=>({version:1,balances:[0,0,0],reserve:0,tax:0,nextCheck:'',daysUntil:0,bridgeDays:0,lateDays:0,sandboxDays:0,employees:[{name:'Owner',rate:0,on:false},{name:'Employee 1',rate:0,on:false},{name:'Employee 2',rate:0,on:false},{name:'Employee 3',rate:0,on:false}],paySelect:[false,true,false,false],outSelect:[true,true,true,true,true,true,true,true],pipeline:[],business:[''].map(vendor=>({vendor,day:'',auto:false,category:'',amount:'',late:'',lateOn:false,now:'',nowOn:true,paid:false,bridge:'',bridgeOn:false})),personal:[''].map(vendor=>({vendor,day:'',auto:false,category:'',amount:'',late:'',lateOn:false,now:'',nowOn:true,paid:false,bridge:'',bridgeOn:false})),businessSelect:[false,true,true,true],personalSelect:[false,true,true,true],living:expense(['Food','Animals','Household supplies','Entertainment','Miscellaneous']),materials:expense(['Materials']),other:expense(['Other']),reimbursements:expense(['']),accent:'#36cbd0'});
let data=fresh(),saveError='',undo=[],activeSection='bills';
const defaultCategories=['Vehicles/Equipment','Insurance','Subscription','Utilities','Credit/Loans'];
const viewKey='hub-fd-sections-v1';
let savedView={};try{savedView=JSON.parse(localStorage.getItem(viewKey)||'{}');}catch{}
const collapsed=new Set(savedView.collapsed||[]);let expandNext=savedView.expandNext??true;
let dashboardMode=savedView.dashboardMode==='widget'?'widget':'list';
const billViews=savedView.billViews||{};
let expenseWidths=Array.isArray(savedView.expenseWidths)&&savedView.expenseWidths.every(x=>Number.isFinite(x)&&x>0)?(savedView.expenseWidths.length===6?savedView.expenseWidths:savedView.expenseWidths.length===5?[32,...savedView.expenseWidths]:null):null;
const billView=k=>{const v=billViews[k]||={late:false,bridge:false,sort:''};if(!Array.isArray(v.categories)){v.categories=v.category?[v.category]:[];delete v.category;}v.scopes||=[];return v;};
const saveView=()=>localStorage.setItem(viewKey,JSON.stringify({collapsed:[...collapsed],expandNext,billViews,dashboardMode,expenseWidths}));
try{const saved=fdStorage.getItem(key);if(saved){data=validate(JSON.parse(saved));}}catch(e){saveError='Saved data could not be loaded. Import a backup before entering data.';}
data=validate(data);
for(const k of ['living','materials','other'])while(data[k].length<10)data[k].push({name:'',amount:''});
function validate(d){if(!d||d.version!==1)throw Error('Unsupported backup');for(const k of ['balances','employees','pipeline','business','personal','living','materials','other','reimbursements','outSelect','paySelect','businessSelect','personalSelect'])if(!Array.isArray(d[k]))throw Error('Missing '+k);if(d.balances.length!==3||d.outSelect.length!==8||d.paySelect.length!==4)throw Error('Incomplete backup');for(const kind of ['living','materials','other'])d[kind].forEach(row=>{row.include=row.include!==false;});d.billCategories=[...new Set((Array.isArray(d.billCategories)?d.billCategories:defaultCategories).concat([...d.business,...d.personal].map(r=>r.category)).filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))];if(d.payrollDays==null)d.payrollDays='';const ids=new Set();for(const row of [...d.business,...d.personal]){if(!row.billId||ids.has(row.billId))row.billId=crypto.randomUUID();ids.add(row.billId);}d.billOrder=Array.isArray(d.billOrder)?d.billOrder.filter(id=>ids.has(id)):[];d.billCategoryColors=Object.fromEntries(Object.entries(d.billCategoryColors||{}).filter(([name,color])=>/^#[0-9a-f]{6}$/i.test(color)));d.businessSelect[0]=false;d.personalSelect[0]=false;d.pipeline=d.pipeline.filter(row=>row.project_id||row.include||['client','project','milestone','amount','status','action','days','date'].some(key=>row[key]!==''&&row[key]!=null));d.employees.forEach(e=>{if(e.lateDays==null)e.lateDays=Math.max(0,Number(d.lateDays)||0);if(e.scheduledDays==null)e.scheduledDays=d.payrollDays??'';if(e.sandboxDays==null)e.sandboxDays=Math.max(0,Number(d.sandboxDays)||0);if(e.payrollOn==null)e.payrollOn=!!e.on;});const expenseIds=new Set();for(const kind of ['living','materials','other'])for(const row of d[kind]){if(!row.expenseId||expenseIds.has(row.expenseId))row.expenseId=crypto.randomUUID();expenseIds.add(row.expenseId);}const priorOrder=Array.isArray(d.expenseOrder)?d.expenseOrder:[];d.expenseOrder=[...priorOrder.filter(id=>expenseIds.has(id)),...Array.from(expenseIds).filter(id=>!priorOrder.includes(id))];return d;}
function save(change){try{fdStorage.beforeWrite?.();fdStorage.setItem(key,JSON.stringify(data));saveError='';}catch{saveError='Not saved — export a backup now. Device storage is unavailable.';}document.querySelectorAll('[data-fd-save]').forEach(e=>e.textContent=saveError||'Saved on this device');document.dispatchEvent(new CustomEvent('hub-financial-saved',{detail:change}));}
function get(path){return path.split('.').reduce((o,k)=>o[k],data)}
function set(path,v){let a=path.split('.'),o=data;for(const k of a.slice(0,-1))o=o[k];o[a.at(-1)]=v;}
function billTotals(rows){return [sum(rows.map(r=>r.amount)),...['late','now','bridge'].map(k=>sum(rows.map(r=>r[k+'On']?r[k]:0)))];}
 
 
function projectInputs(d){
 const plans=window.HubProjectPlans?.()||[],byId=new Map(plans.map(p=>[p.id,p]));
 const seen=new Set(),rows=d.pipeline.map(row=>{
   const p=byId.get(row.project_id);
   if(!p?.scheduled||!Number.isFinite(p.days))return null;
   if(seen.has(p.id))return {days:0,duplicate:true};
   seen.add(p.id);
   return {days:p.days};
 });
 const extra=plans.filter(p=>p.standalone&&!seen.has(p.id)&&Number.isFinite(p.days));
 const scheduled=plans.filter(p=>p.open&&(seen.has(p.id)||p.standalone));
 const credit=d.employees.map((e,i)=>e.scheduledDays==null||e.scheduledDays===''?
   scheduled.reduce((n,p)=>n+(p.credits[i]||0),0)/100:0);
 const jobs=plans.filter(p=>p.include);
 return {rows,extra,plans,jobs,credit,
   days:sum(d.pipeline.map((r,i)=>rows[i]?.days??r.days))+sum(extra.map(p=>p.days)),
   materials:sum(jobs.map(p=>p.material/100)),other:sum(jobs.map(p=>p.other/100))};
}
function linkOptions(r,plans){
 const options=plans.filter(p=>p.open||p.id===r.project_id);
 return '<option value="">Manual check</option>'+
   (r.project_id&&!options.some(p=>p.id===r.project_id)?'<option selected value="'+esc(r.project_id)+'">Linked project</option>':'')+
   options.map(p=>'<option value="'+esc(p.id)+'" '+(r.project_id===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join('');
}
function checkProject(r,i,c){
 const label=r.project_id?'<span class="fd-check-identity" data-linked-name>'+esc(c.project.plans.find(p=>p.id===r.project_id)?.name||r.project||'Project')+'</span>':input('pipeline.'+i+'.project','project');
 return '<div class="fd-project-select">'+label+'<label title="Link to a Business Center project">&#9662;<select aria-label="Link check '+(i+1)+' to project" data-fd-project-link="'+i+'">'+linkOptions(r,c.project.plans)+'</select></label></div>';
}
function planDays(i,c){
 const row=c.project.rows[i];
 return row?'<strong title="'+(row.duplicate?'Already counted on the first linked check':'Workdays from project forecast')+'">'+(row.duplicate?'&ndash;':row.days)+'</strong>':input('pipeline.'+i+'.days','days','number');
}
function forecastNote(c){
 const extra=c.project.extra.map(p=>esc(p.name)+' ('+p.days+')');
 return (extra.length?'Also counted from DONE &middot; '+extra.join(', ')+'. ':'')+'Link checks using the arrow in Project. Days count once per scheduled job.';
}
function projectedCosts(c){
 return c.project.jobs.map(p=>'<div><span>'+esc(p.name)+(p.partial?' (partial)':'')+'</span><span>Materials '+money(p.material/100)+' &middot; Other '+money(p.other/100)+'</span></div>').join('');
}
function refreshPlans(c){
 document.querySelectorAll('[data-check-days]').forEach(cell=>{
   const i=Number(cell.dataset.checkDays);
   if(!data.pipeline[i]||(!c.project.rows[i]&&cell.querySelector('input')))return;
   cell.innerHTML=planDays(i,c);
 });
 document.querySelectorAll('[data-fd-project-link]').forEach(select=>{
   const r=data.pipeline[select.dataset.fdProjectLink];
   if(!r||select===document.activeElement)return;
   const options=linkOptions(r,c.project.plans);
   if(select._choices!==options){select._choices=options;select.innerHTML=options;}
   const client=select.closest('tr').querySelector('[data-linked-client]');
   if(client)client.textContent=c.project.plans.find(p=>p.id===r.project_id)?.client||r.client||'';
   const label=select.closest('.fd-project-select')?.querySelector('[data-linked-name]');
   if(label)label.textContent=c.project.plans.find(p=>p.id===r.project_id)?.name||r.project||'Project';
 });
 document.querySelectorAll('[data-job-expenses]').forEach(el=>el.innerHTML=projectedCosts(c));
 document.querySelectorAll('[data-job-day-note]').forEach(el=>el.innerHTML=forecastNote(c));
 document.querySelectorAll('[data-payroll-days]').forEach(el=>el.textContent=c.days);
 document.querySelectorAll('[data-credit-note]').forEach(el=>el.textContent=sum(c.project.credit)?' Less '+money(sum(c.project.credit))+' in labor logged today.':'');
}
 
 
const scheduledCheck=row=>Number.isFinite(Number(row.amount))&&Number(row.amount)>0&&
 !/^(?:paid|received|cleared|deposited|cancell?ed|void(?:ed)?|complete[d]?|cashed|settled)\b/i.test(String(row.status||'').trim());
const includedCheck=row=>row.include&&scheduledCheck(row);
function calc(d=data){const old=data,project=projectInputs(d);data=d;const days=project.days,daily=sum(d.employees.filter(e=>e.payrollOn??e.on).map(e=>e.rate));const crewPay=d.employees.map((e,i)=>{const scheduled=e.scheduledDays==null||e.scheduledDays===''?days:Math.max(0,Number(e.scheduledDays)||0),late=Math.max(0,Number(e.lateDays??d.lateDays)||0),sandbox=Math.max(0,Number(e.sandboxDays??d.sandboxDays)||0);return [sum([e.rate*late]),sum([e.rate*scheduled,-project.credit[i]]),0,sum([e.rate*sandbox])];}),pay=[0,1,2,3].map(i=>sum(crewPay.filter((_,j)=>d.employees[j].payrollOn??d.employees[j].on).map(row=>row[i])));const bt=billTotals(d.business),pt=billTotals(d.personal);const selected=(a,s)=>sum(a.filter((_,i)=>s[i]));const b=bt[2],p=pt[2],living=sum(d.living.filter(r=>r.include!==false).map(r=>r.amount)),materials=sum([project.materials,...d.materials.filter(r=>r.include!==false).map(r=>r.amount)]),other=sum([project.other,...d.other.filter(r=>r.include!==false).map(r=>r.amount)]);const outs=[d.reserve,d.tax,sum(pay),b,p,living,materials,other],out=selected(outs,d.outSelect),available=sum(d.balances),incoming=sum(d.pipeline.filter(includedCheck).map(r=>r.amount));data=old;return {project,days,daily,pay,crewPay,bt,pt,b,p,living,materials,other,outs,out,available,incoming,remaining:sum([available,incoming,-out])};}
const isMoneyPath=path=>/^(balances\.\d+|reserve|tax)$/.test(path)||/\.(amount|rate|late|now|bridge)$/.test(path);
const moneyValue=v=>v===''||v==null?'':money(v);
function parseMoney(value){
  const clean=value.trim().replace(/[$,\s]/g,'');
  if(clean==='')return '';
  if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean))return NaN;
  return Number(clean);
}
const input=(path,label,type='text')=>{
  const currency=type==='number'&&isMoneyPath(path),value=get(path);
  const field=`<input data-fd-path="${path}" aria-label="${esc(label)}" type="${currency?'text':type}" ${currency?'data-fd-money inputmode="decimal"':type==='number'?'step="any" inputmode="decimal"':''} ${type==='date'?'data-empty="'+!value+'"':''} value="${esc(currency?moneyValue(value):value)}">`;
  return type==='date'?'<span class="fd-date-field">'+field+'</span>':field;
};
const check=(path,label)=>`<label class="fd-check"><input data-fd-path="${path}" aria-label="${esc(label)}" type="checkbox" ${get(path)?'checked':''}></label>`;
const out=(name,v,cls='')=>`<strong class="${cls}" data-fd-out="${name}" title="${money(v)}">${money(v)}</strong>`;
const button=(text,act,path='')=>`<button ${act==='delete'?'aria-label="Delete row" title="Delete row"':''} type="button" data-fd-action="${act}" data-path="${path}">${text}</button>`;
const table=(heads,rows,cls='')=>{const upper={'fd-pipeline':['checks','Checks',1],'fd-payroll-periods':['payroll','Payroll',1],'fd-expense-table':['materials','Expenses',0]}[cls];return `<div class="fd-table-scroll"><table class="${cls}"><thead><tr>${heads.map((x,i)=>`<th${upper&&i===heads.length-1?' class="fd-bills-last-header"':''}>${upper&&i===upper[2]?`<span class="fd-table-section-title">${upper[1]}</span>`:x}${upper&&i===heads.length-1?`<button type="button" class="fd-bills-collapse" data-fd-collapse-section="${upper[0]}" aria-label="Collapse ${upper[1]}" title="Collapse ${upper[1]}">−</button>`:''}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;};

function overviewCard(kind,c){
 const checks=kind==='checks';
 const title={checks:'Checks',payroll:'Payroll',bills:'Bills',expenses:'Expenses'}[kind];
 const rows=checks?data.pipeline.filter(includedCheck).map(r=>[window.OpsStore?.data.projects.find(p=>p.id===r.project_id)?.name||r.project||'Unnamed project',r.amount]):kind==='payroll'?data.employees.map((e,i)=>[e,i]).filter(([e])=>e.payrollOn??e.on).map(([e,i])=>[e.name||'Crew member',sum(c.crewPay[i])]):kind==='bills'?[['Business',c.b],['Personal',c.p]]:[[expenseTitle('living','Living expenses'),c.living],[expenseTitle('materials','Materials'),c.materials],[expenseTitle('other','Other'),c.other]];
 const total=checks?c.incoming:kind==='payroll'?c.outs[2]:sum(rows.map(row=>row[1]));
 return `${checks?'':`<h3>${title}</h3>`}<div class="fd-overview-table" role="table" aria-label="${title}"><div class="fd-overview-card-row fd-overview-card-head" role="row"><span role="columnheader">${checks?'Project Name':kind==='payroll'?'Crew Member':kind==='bills'?'Bills':'Expense'}</span><span role="columnheader">${checks?'Check Amount':'Amount'}</span></div>${rows.length?rows.map(([name,amount])=>`<div class="fd-overview-card-row" role="row"><span role="cell">${esc(name)}</span><strong role="cell">${money(amount)}</strong></div>`).join(''):`<div class="fd-overview-card-row" role="row"><span role="cell">${checks?'No checks':'No crew'}</span><span role="cell">—</span></div>`}<div class="fd-overview-card-row fd-overview-card-total" role="row"><span role="cell">Total</span><strong role="cell">${money(total)}</strong></div></div>`;
}
const overviewPanel=(kind,c)=>`<div class="fd-overview-panel fd-overview-card" data-fd-overview="${kind}">${overviewCard(kind,c)}</div>`;
 
 
function overview(c=calc(),detailsOpen=false){
 const inert=document.querySelector('.fd-root[inert]')?' inert':'';
 return `<div class="fd-root" data-fd-embed${inert}>${snapshot(c,detailsOpen)}</div>`;
}
function snapshot(c,detailsOpen=false){
 const labels=['Cash reserve','Tax withholding','Payroll','Business bills','Personal bills',expenseTitle('living','Living expenses'),expenseTitle('materials','Materials'),expenseTitle('other','Other')];
 return `<div class="fd-overview-simple"><div class="fd-money-equation" role="group" aria-label="Available plus incoming minus outgoing equals remaining">
 <div class="fd-money-term"><span>Available</span>${out('available',c.available)}<small>In your accounts now</small></div><span class="fd-money-operator" aria-label="Plus">+</span>
 <div class="fd-money-term"><span>Incoming</span>${out('incoming',c.incoming)}<small>Included checks</small></div><span class="fd-money-operator" aria-label="Minus">−</span>
 <div class="fd-money-term"><span>Outgoing</span>${out('out',c.out)}<small>Included costs</small></div><span class="fd-money-operator" aria-label="Equals">=</span>
 <div class="fd-money-term fd-money-answer"><span>Remaining</span>${out('remaining',c.remaining)}<small>After income and costs</small></div></div>
 <details class="fd-overview-detail-section"${detailsOpen?' open':''}><summary><span>Details<small>Accounts · Incoming Checks · Outgoing</small></span><span class="fd-detail-toggle" aria-hidden="true"></span></summary><div class="fd-overview-details"><div class="fd-overview-disclosure"><div class="fd-detail-heading">Accounts</div><div class="fd-overview-detail-body">${['Regions business','Regions personal','Cash on hand'].map((label,i)=>`<label class="fd-account-edit"><span>${label}</span>${input('balances.'+i,label,'number')}</label>`).join('')}</div></div>
 <div class="fd-overview-disclosure"><div class="fd-detail-heading">Incoming Checks</div><div class="fd-overview-detail-body" data-fd-overview="checks">${overviewCard('checks',c)}</div></div>
 <div class="fd-overview-disclosure"><div class="fd-detail-heading">Outgoing</div><div class="fd-overview-detail-body"><div class="fd-cost-options">${labels.map((label,i)=>`<div class="fd-cost-option" data-fd-deduction="${i}" data-excluded="${!data.outSelect[i]}"><span class="fd-calc-sign" hidden></span><span>${esc(label)}</span><span>${i<2?input(i?'tax':'reserve',label,'number'):out('out'+i,c.outs[i])}</span>${check('outSelect.'+i,'Include '+label)}</div>`).join('')}</div></div></div></div></details></div>`;
}
const section=(id,title,body)=>`<details class="fd-section" id="fd-${id}" data-fd-section="${id}" ${dashboardMode==='widget'&&activeSection!==id?'hidden':''} ${collapsed.has(id)?'':'open'}><summary><h2>${title}</h2></summary><div class="fd-section-body">${body}${["checks","payroll","materials","bills"].includes(id)?'<div class="fd-back"><button type="button" data-fd-collapse-section="'+id+'" aria-label="Collapse '+title+'" title="Collapse '+title+'"><span class="fd-chevron-up" aria-hidden="true"></span></button></div>':''}</div></details>`;
const expenseTitle=(k,fallback)=>data.expenseLabels?.[k]||fallback;
function simple(k,title){title=expenseTitle(k,title);return `<details class="fd-small-table fd-subsection" data-fd-section="expense-${k}" ${collapsed.has('expense-'+k)?'':'open'}><summary>${['living','materials','other'].includes(k)?'<input class="fd-title-input" data-fd-label="'+k+'" aria-label="Rename '+esc(title)+'" value="'+esc(title)+'">':'<h3>'+esc(title)+'</h3>'}</summary><div class="fd-subsection-body">${table(['Item','Amount',''],data[k].map((r,i)=>`<tr><td>${input(k+'.'+i+'.name',title+' item')}</td><td>${input(k+'.'+i+'.amount',title+' amount','number')}</td><td>${button('×','delete',k+'.'+i)}</td></tr>`).join('')).replace('</tbody>',`</tbody><tfoot><tr class="fd-expense-total"><th scope="row">Total</th><td>${out(k,sum(data[k].map(r=>r.amount)))}</td><td></td></tr></tfoot>`)}<footer>${button('+ Row','add',k)}</footer></div></details>`;}
const ordinal=n=>{n=Number(n);return n?n+([11,12,13].includes(n%100)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th')):'—';};
const duePicker=p=>`<button type="button" class="fd-due-day" data-fd-action="dueDay" data-path="${p}.day" aria-label="Choose due day, ${ordinal(get(p+'.day'))}">${ordinal(get(p+'.day'))}</button>`;
 
function allBillRows(){const order=new Map((data.billOrder||[]).map((id,i)=>[id,i]));return ['business','personal'].flatMap(kind=>data[kind].map((r,sourceIndex)=>({r,kind,sourceIndex}))).sort((a,b)=>(order.get(a.r.billId)??Infinity)-(order.get(b.r.billId)??Infinity)).map((row,i)=>({...row,i}));}
function billColor(category){const color=data.billCategoryColors?.[category];if(!/^#[0-9a-f]{6}$/i.test(color||''))return '';const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),light=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;return ` style="--bill-category-color:${color};--bill-category-ink:${light>.179?'#000000':'#ffffff'}"`;}
function visibleBills(k){const v=billView(k);let rows=k==='bills'?allBillRows():data[k].map((r,i)=>({r,i,kind:k,sourceIndex:i}));if(v.scopes.length)rows=rows.filter(row=>v.scopes.includes(row.kind));if(v.categories.length)rows=rows.filter(({r})=>v.categories.includes(r.category||'__uncategorized__'));if(v.sort){const [key,direction]=v.sort.includes(':')?v.sort.split(':'):['category',v.sort];rows.sort((a,b)=>{const x=a.r[key],y=b.r[key];const empty=value=>value===''||value==null;if(['day','amount'].includes(key)&&(empty(x)||empty(y)))return Number(empty(x))-Number(empty(y));const order=['day','amount'].includes(key)?Number(x)-Number(y):String(x||'').localeCompare(String(y||''),undefined,{numeric:true,sensitivity:'base'});return (order||(key==='category'?String(a.r.vendor||'').localeCompare(String(b.r.vendor||'')):0))*(direction==='desc'?-1:1)||a.i-b.i;});}return rows;}
function billHeader(kind,key,label){
 if(key==='number')return '<span class="fd-bills-title">Bills</span>';
 if(!['vendor','category','day','amount'].includes(key))return label;
 const v=billView(kind),sort=v.sort.includes(':')?v.sort:(v.sort?'category:'+v.sort:'');
 const numeric=['day','amount'].includes(key),active=sort.startsWith(key+':')||(key==='category'&&(v.categories.length||v.scopes.length));
 if(key==='category')return `<span class="fd-category-heading"><button type="button" class="fd-category-swatch" data-fd-action="categories" aria-label="Edit categories and colors" title="Edit categories and colors"></button><button type="button" class="fd-category-trigger" data-fd-category-menu="${kind}" aria-haspopup="dialog" aria-expanded="false">${label}${v.categories.length||v.scopes.length?' ('+(v.categories.length+v.scopes.length)+')':''} <span aria-hidden="true">▾</span></button></span>`;

 return `${key==='category'?'<span class="fd-category-heading"><button type="button" class="fd-category-swatch" data-fd-action="categories" aria-label="Edit categories and colors" title="Edit categories and colors"></button>':''}<span class="fd-header-menu" data-active="${!!active}"><span>${label}${key==='category'&&(v.categories.length||v.scopes.length)?' ('+(v.categories.length+v.scopes.length)+')':''}</span><span aria-hidden="true">▾</span><select data-fd-header="${key}" data-kind="${kind}" aria-label="${kind} ${label} options"><option value="" selected disabled>${label}</option><optgroup label="Sort"><option value="sort:${key}:asc">${numeric?'Low to high':'A–Z'}${sort===key+':asc'?' ✓':''}</option><option value="sort:${key}:desc">${numeric?'High to low':'Z–A'}${sort===key+':desc'?' ✓':''}</option><option value="sort:">Original order</option></optgroup>${key==='category'?`<optgroup label="Bill type · select to toggle"><option value="scope:">Business + Personal${!v.scopes.length?' ✓':''}</option>${['business','personal'].map(scope=>`<option value="scope:${scope}">${scope==='business'?'Business':'Personal'}${v.scopes.includes(scope)?' ✓':''}</option>`).join('')}</optgroup><optgroup label="Filter categories · select to toggle"><option value="filter:">All categories${!v.categories.length?' ✓':''}</option><option value="filter:__uncategorized__">Uncategorized${v.categories.includes('__uncategorized__')?' ✓':''}</option>${categories().map(cat=>`<option value="filter:${esc(cat)}">${esc(cat)}${v.categories.includes(cat)?' ✓':''}</option>`).join('')}</optgroup>`:''}</select></span>${key==='category'?'</span>':''}`;
}
document.addEventListener('click',event=>{
 const trigger=event.target.closest('[data-fd-category-menu]');if(!trigger)return;
 const previous=document.querySelector('.fd-category-filter');if(previous){previous.hidePopover();previous.remove();return;}
 const kind=trigger.dataset.fdCategoryMenu,root=trigger.closest('.fd-root'),v=billView(kind),menu=document.createElement('div');
 menu.className='fd-category-filter';menu.setAttribute('popover','auto');menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Filter bill categories');
 const option=(group,value,label,checked)=>`<label><input type="checkbox" data-filter-group="${group}" value="${esc(value)}" ${checked?'checked':''}><span>${esc(label)}</span></label>`;
 menu.innerHTML=`<header><strong>Categories</strong><button type="button" data-filter-done>Done</button></header><div class="fd-category-menu-actions"><button type="button" data-category-menu-action="add">+ Add category</button><button type="button" data-category-menu-action="manage">Manage categories</button></div><label class="fd-filter-sort">Sort<select aria-label="Sort categories"><option value="">Original order</option><option value="category:asc">A–Z</option><option value="category:desc">Z–A</option></select></label><div class="fd-filter-group"><div>Bill type <button type="button" data-filter-reset="scopes">All</button></div>${['business','personal'].map(scope=>option('scopes',scope,scope==='business'?'Business':'Personal',v.scopes.includes(scope))).join('')}</div><div class="fd-filter-group"><div>Categories <button type="button" data-filter-reset="categories">All</button></div>${['__uncategorized__',...categories()].map(category=>option('categories',category,category==='__uncategorized__'?'Uncategorized':category,v.categories.includes(category))).join('')}</div>`;
 menu.querySelector('select').value=v.sort.startsWith('category:')?v.sort:'';
 const position=()=>{const button=root.querySelector('[data-fd-category-menu="'+kind+'"]');if(!button)return;const rect=button.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,rect.left))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,rect.bottom+8))+'px';button.setAttribute('aria-expanded','true');};
 const update=()=>{saveView();redraw();position();};
 menu.addEventListener('change',e=>{const field=e.target;if(field.matches('select'))v.sort=field.value;else if(field.dataset.filterGroup){const group=field.dataset.filterGroup;v[group]=[...menu.querySelectorAll('[data-filter-group="'+group+'"]:checked')].map(input=>input.value);}update();});
 menu.addEventListener('click',e=>{const action=e.target.closest('[data-category-menu-action]');if(action){menu.hidePopover();editCategories({addNew:action.dataset.categoryMenuAction==='add',onClose:()=>root.querySelector('[data-fd-category-menu="'+kind+'"]')?.focus({preventScroll:true})});return;}const reset=e.target.closest('[data-filter-reset]');if(reset){const group=reset.dataset.filterReset;v[group]=[];menu.querySelectorAll('[data-filter-group="'+group+'"]').forEach(input=>input.checked=false);update();}if(e.target.closest('[data-filter-done]')){menu.hidePopover();root.querySelector('[data-fd-category-menu="'+kind+'"]')?.focus({preventScroll:true});}});
 menu.addEventListener('toggle',e=>{if(e.newState==='closed'){root.querySelector('[data-fd-category-menu="'+kind+'"]')?.setAttribute('aria-expanded','false');menu.remove();}});
 document.body.append(menu);menu.showPopover();position();menu.querySelector('[data-filter-done]').focus({preventScroll:true});
});
document.addEventListener('change',event=>{const field=event.target;if(!field.matches('[data-fd-header]'))return;const v=billView(field.dataset.kind),value=field.value;if(value==='edit-categories'){field.value='';editCategories();return;}if(value.startsWith('sort:'))v.sort=value.slice(5);else if(value.startsWith('filter:')){const category=value.slice(7);v.categories=category?(v.categories.includes(category)?v.categories.filter(c=>c!==category):[...v.categories,category]):[];}if(value.startsWith('scope:')){const scope=value.slice(6);v.scopes=scope?(v.scopes.includes(scope)?v.scopes.filter(s=>s!==scope):[...v.scopes,scope]):[];}saveView();const root=field.closest('.fd-root'),kind=field.dataset.kind,key=field.dataset.fdHeader;redraw();root.querySelector('[data-fd-header="'+key+'"][data-kind="'+kind+'"]')?.focus({preventScroll:true});});
const bulkHeader=(k,column,label)=>{const rows=visibleBills(k);return `<label class="fd-bulk-label">${column==='nowOn'?'<span>Calc</span>':''}<input type="checkbox" class="fd-bulk-check" data-fd-action="allBills" data-path="${k}.${column}" aria-label="Select all visible ${k} ${label}" ${rows.length&&rows.every(({r})=>r[column])?'checked':''}></label>`;};
const categories=()=>[...new Set(data.billCategories.concat([...data.business,...data.personal].map(r=>r.category)).filter(Boolean))];
const categoryPicker=p=>`<select data-fd-path="${p}.category" aria-label="Category"><option value="">Uncategorized</option>${categories().map(c=>`<option value="${esc(c)}" ${get(p+'.category')===c?'selected':''}>${esc(c)}</option>`).join('')}<optgroup label="Categories"><option data-category-action="add" value="__add_category__">+ Add category…</option><option data-category-action="manage" value="__manage_categories__">Manage categories…</option></optgroup></select>`;
document.addEventListener('change',event=>{const field=event.target;if(!field.matches('select[data-fd-path$=".category"]'))return;const action=field.selectedOptions[0]?.dataset.categoryAction;if(!action)return;event.stopImmediatePropagation();const path=field.dataset.fdPath;field.value=get(path)||'';editCategories({addNew:action==='add',assignPath:action==='add'?path:null,onClose:()=>[...document.querySelectorAll('select[data-fd-path]')].find(el=>el.dataset.fdPath===path)?.focus({preventScroll:true})});},true);
function paymentUrl(value){
 try{const raw=String(value||'').trim();if(!raw)return '';const url=new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw);return ['https:','http:'].includes(url.protocol)&&url.hostname&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
function paymentLink(path,row){
 const url=paymentUrl(row.paymentUrl),name=esc(row.vendor||'bill');
 return '<div class="fd-payment">'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" class="fd-pay-link" aria-label="Pay '+name+'" title="'+esc(new URL(url).hostname)+'">Pay</a>':'<button type="button" data-fd-payment="'+path+'" aria-label="Set payment link for '+name+'">Set link</button>')+(url?'<button type="button" class="fd-payment-edit" data-fd-payment="'+path+'" aria-label="Edit payment link for '+name+'" title="Edit payment link"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m10 3 3 3M3 10l8-8 3 3-8 8-4 1z"/></svg></button>':'')+'</div>';
}
document.addEventListener('click',event=>{
 const control=event.target.closest('[data-fd-payment]');if(!control)return;
 const path=control.dataset.fdPayment,row=get(path),dialog=document.createElement('dialog');dialog.className='fd-payment-dialog';
 dialog.innerHTML='<form><h3>Payment link</h3><p>'+esc(row.vendor||'Bill')+'</p><input type="text" inputmode="url" aria-label="Payment website" placeholder="https://…" value="'+esc(row.paymentUrl||'')+'"><p role="status"></p><footer><button type="button" data-clear>Remove</button><button type="button" data-cancel>Cancel</button><button type="submit">Save</button></footer></form>';
 const field=dialog.querySelector('input'),commit=value=>{checkpoint();checkpointBills(path.split('.')[0]);row.paymentUrl=value;save();redraw();dialog.close();};
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const value=paymentUrl(field.value);if(field.value.trim()&&!value){dialog.querySelector('[role=status]').textContent='Enter an http or https website address.';field.focus();return;}commit(value);};
 dialog.querySelector('[data-clear]').onclick=()=>commit('');
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{dialog.remove();document.querySelector('[data-fd-payment="'+path+'"]')?.focus({preventScroll:true});});
 document.body.append(dialog);dialog.showModal();field.focus();field.select();
});
const billColumnDefaults={grab:32,number:52,vendor:210,category:180,auto:48,day:64,amount:110,now:110,pay:88,paid:48,nowOn:80,late:110,lateOn:48,bridge:110,bridgeOn:48,delete:36,notes:220};
const billColumnMin=key=>['vendor','category'].includes(key)?90:['amount','now','late','bridge'].includes(key)?75:billColumnDefaults[key];
const billColumnWidth=(kind,key)=>Math.max(billColumnMin(key),Math.min(900,Number(billView(kind).widths?.[key])||billColumnDefaults[key]));
const billHeight=value=>Math.max(32,Math.min(160,Math.round(Number(value)||43)));
function billRowStyle(row,v){const color=billColor(row.category);const height='--fd-row-height:'+billHeight(v.rowHeights?.[row.billId]??v.defaultRowHeight)+'px;';return color?color.replace('style="','style="'+height):' style="'+height+'"';}
function billToolbarStyle(v){return v.toolbarPosition?' style="position:fixed;bottom:auto;right:auto;left:clamp(8px,'+Number(v.toolbarPosition.x||8)+'px,calc(100vw - 310px));top:clamp(8px,'+Number(v.toolbarPosition.y||8)+'px,calc(100dvh - 60px))"':'';}
function billRowMenu(v){return `<details class="fd-column-options fd-row-options"><summary>Rows ▾</summary><div><label>Default height <input type="number" min="32" max="160" step="1" data-fd-default-height aria-label="Default bill row height" value="${billHeight(v.defaultRowHeight)}"> px</label><label>Bill <select data-fd-height-row aria-label="Bill to resize"><option value="">Choose a bill</option>${allBillRows().map(({r})=>`<option value="${esc(r.billId)}">${esc(r.vendor||'Unnamed bill')}</option>`).join('')}</select></label><label>Row height <input type="number" min="32" max="160" step="1" data-fd-row-height aria-label="Selected bill row height" disabled> px</label><button type="button" data-fd-reset-row>Use default for this row</button><button type="button" data-fd-reset-heights>Use default for all rows</button><small>32–160 px. New rows use the default.</small></div></details>`;}
function categoryTotalsTable(){
 const rows=[...data.business,...data.personal],groups=new Map(categories().map(name=>[name,[]]));
 rows.forEach(row=>{const name=row.category||'';if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);});
 const choices=[['category:asc','Category: A–Z'],['category:desc','Category: Z–A'],['amount:desc','Amount: High to low'],['amount:asc','Amount: Low to high'],['due:desc','Amount Due: High to low'],['due:asc','Amount Due: Low to high']];
 const saved=billView('bills').categoryTotalsSort,sort=choices.some(([value])=>value===saved)?saved:'category:asc',[column,direction]=sort.split(':'),sign=direction==='desc'?-1:1;
 const entries=[...groups].map(([name,bills])=>({name,totals:billTotals(bills)}));
 const byName=(a,b)=>(a.name||'Uncategorized').localeCompare(b.name||'Uncategorized',undefined,{sensitivity:'base'});
 entries.sort((a,b)=>column==='category'?sign*byName(a,b):sign*(a.totals[column==='amount'?0:2]-b.totals[column==='amount'?0:2])||byName(a,b));
 const total=billTotals(rows),sortState=key=>column===key?(direction==='asc'?'ascending':'descending'):'none';
 const view=billView('bills'),size=view.categoryTotalsSize||{},widths=view.categoryTotalsWidths||[46,27,27],totalWidth=widths.reduce((a,b)=>a+b,0);
 const resize=i=>`<span class="fd-category-column-resize" data-fd-category-column-resize="${i}" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize ${i?'Amount':'Category'} column" title="Drag to resize; arrow keys adjust"></span>`;
 return `<div class="fd-category-totals-frame" style="width:${Math.max(340,Number(size.width)||640)}px;${size.height?'height:'+Math.max(160,Number(size.height)||160)+'px;':''}"><div class="fd-table-scroll"><table class="fd-category-totals-table" aria-label="Bill category totals"><colgroup>${widths.map(width=>`<col style="width:${width/totalWidth*100}%">`).join('')}</colgroup><thead><tr><th scope="col" aria-sort="${sortState('category')}"><span class="fd-category-sort">Category ▾<select data-fd-category-totals-sort aria-label="Sort category totals">${choices.map(([value,label])=>`<option value="${value}" ${value===sort?'selected':''}>${label}</option>`).join('')}</select></span>${resize(0)}</th><th scope="col" aria-sort="${sortState('amount')}">Amount${resize(1)}</th><th scope="col" aria-sort="${sortState('due')}">Amount Due</th></tr></thead><tbody>${entries.length?entries.map(({name,totals})=>`<tr data-fd-category-total="${esc(name)}"${billColor(name)}><th scope="row">${esc(name||'Uncategorized')}</th><td>${money(totals[0])}</td><td><strong>${money(totals[2])}</strong></td></tr>`).join(''):'<tr><td colspan="3">No categories yet.</td></tr>'}</tbody><tfoot><tr><th scope="row">Total</th><td>${money(total[0])}</td><td><strong>${money(total[2])}</strong></td></tr></tfoot></table></div><button type="button" class="fd-category-table-resize" data-fd-category-table-resize aria-label="Resize category totals table" title="Drag to resize table; arrow keys adjust; double-click to reset"></button></div>`;
}
document.addEventListener('toggle',event=>{const panel=event.target;if(!panel.matches?.('[data-fd-category-totals-panel]')||!panel.isConnected)return;billView('bills').categoryTotalsCollapsed=!panel.open;saveView();},true);
let categoryTotalsDrag=null;
function sizeCategoryTable(frame,width,height){const available=frame.parentElement.clientWidth;const size={width:Math.max(Math.min(340,available),Math.min(available,width)),height:Math.max(160,Math.min(1400,height))};frame.style.width=size.width+'px';frame.style.height=size.height+'px';return size;}
function sizeCategoryColumns(table,index,width,start){const values=[...start],mins=[120,100,120],delta=Math.max(mins[index]-values[index],Math.min(width-values[index],values[index+1]-mins[index+1]));values[index]+=delta;values[index+1]-=delta;const sum=values.reduce((a,b)=>a+b,0);table.querySelectorAll('col').forEach((col,i)=>col.style.width=values[i]/sum*100+'%');return values;}
document.addEventListener('pointerdown',event=>{const handle=event.target.closest('[data-fd-category-column-resize],[data-fd-category-table-resize]');if(!handle||event.button!==0)return;event.preventDefault();event.stopPropagation();const frame=handle.closest('.fd-category-totals-frame'),table=frame.querySelector('table'),rect=frame.getBoundingClientRect();categoryTotalsDrag={id:event.pointerId,x:event.clientX,y:event.clientY,frame,table,width:rect.width,height:rect.height,index:handle.hasAttribute('data-fd-category-column-resize')?Number(handle.dataset.fdCategoryColumnResize):null,widths:[...table.tHead.rows[0].cells].map(cell=>cell.getBoundingClientRect().width)};handle.setPointerCapture(event.pointerId);});
document.addEventListener('pointermove',event=>{const d=categoryTotalsDrag;if(!d||d.id!==event.pointerId)return;event.preventDefault();d.next=d.index===null?sizeCategoryTable(d.frame,d.width+event.clientX-d.x,d.height+event.clientY-d.y):sizeCategoryColumns(d.table,d.index,d.widths[d.index]+event.clientX-d.x,d.widths);},{passive:false});
document.addEventListener('pointerup',event=>{const d=categoryTotalsDrag;if(!d||d.id!==event.pointerId)return;if(d.next){billView('bills')[d.index===null?'categoryTotalsSize':'categoryTotalsWidths']=d.next;saveView();}categoryTotalsDrag=null;});
document.addEventListener('pointercancel',()=>{if(categoryTotalsDrag){categoryTotalsDrag=null;refresh();}});
document.addEventListener('keydown',event=>{const handle=event.target.closest('[data-fd-category-column-resize],[data-fd-category-table-resize]');if(!handle||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();event.stopPropagation();const frame=handle.closest('.fd-category-totals-frame'),table=frame.querySelector('table'),dx=event.key==='ArrowLeft'?-10:event.key==='ArrowRight'?10:0,dy=event.key==='ArrowUp'?-10:event.key==='ArrowDown'?10:0;if(handle.hasAttribute('data-fd-category-table-resize')){const rect=frame.getBoundingClientRect();billView('bills').categoryTotalsSize=sizeCategoryTable(frame,rect.width+dx,rect.height+dy);}else{const index=Number(handle.dataset.fdCategoryColumnResize),widths=[...table.tHead.rows[0].cells].map(cell=>cell.getBoundingClientRect().width);billView('bills').categoryTotalsWidths=sizeCategoryColumns(table,index,widths[index]+dx,widths);}saveView();});
document.addEventListener('dblclick',event=>{if(!event.target.closest('[data-fd-category-table-resize]'))return;delete billView('bills').categoryTotalsSize;delete billView('bills').categoryTotalsWidths;saveView();refresh();});
document.addEventListener('change',event=>{const control=event.target;if(!control.matches('[data-fd-category-totals-sort]'))return;const root=control.closest('.fd-root');billView('bills').categoryTotalsSort=control.value;saveView();refresh();root.querySelector('[data-fd-category-totals-sort]')?.focus({preventScroll:true});});
function bills(k,title,c){
 const v=billView(k),rows=visibleBills(k),totals=billTotals(rows.map(x=>x.r));const categoryCounts=new Map();const numbered=rows.map((row,index)=>{const category=row.r.category||'';categoryCounts.set(category,(categoryCounts.get(category)||0)+1);return {...row,number:(v.sort.startsWith('category:')||['asc','desc'].includes(v.sort))?categoryCounts.get(category):index+1};});
 const allCols=[['grab','Reorder'],['number','Row number'],['category','Category'],['vendor','Name'],['auto','Auto'],['day','Date'],['amount','Amount'],['now','Due'],['pay','Pay'],['paid','Paid'],['nowOn','Calculate Due'],['late','Late'],['lateOn','Calculate Late'],['bridge','Bridge'],['bridgeOn','Calculate Bridge'],['notes','Notes'],['delete','Delete']];
 if(!Array.isArray(v.hiddenColumns))v.hiddenColumns=[...(!v.late?['late','lateOn']:[]),...(!v.bridge?['bridge','bridgeOn']:[])];
 const cols=allCols.filter(([key])=>!v.hiddenColumns.includes(key)).map(([key,label])=>[key,['grab','delete'].includes(key)?'':key.endsWith('On')?bulkHeader(k,key,label.replace('Calculate ','')):label]);
 const totalIndex={amount:0,late:1,now:2,bridge:3};
 const widths=cols.map(([key],i)=>Math.max(billColumnWidth(k,key),i===cols.length-1?64:0)),tableWidth=widths.reduce((a,b)=>a+b,0),minimumWidth=cols.reduce((n,[key],i)=>n+Math.max(billColumnMin(key),i===cols.length-1?64:0),0);
 const resize=(key,label)=>['grab','number','delete'].includes(key)?'':`<span class="fd-column-resize" data-fd-resize="${key}" data-kind="${k}" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize ${title} ${({nowOn:'Due calculation',lateOn:'Late calculation',bridgeOn:'Bridge calculation'})[key]||label} column" aria-valuemin="${billColumnMin(key)}" aria-valuenow="${billColumnWidth(k,key)}" title="Drag to resize; arrow keys adjust width"></span>`;
 const billTable=cols.length?`<div class="fd-table-scroll"><table class="fd-bill-table" data-kind="${k}" style="width:100%;min-width:${minimumWidth}px"><colgroup>${cols.map(([key],i)=>`<col class="fd-col-${key}" style="width:${widths[i]/tableWidth*100}%">`).join('')}</colgroup><thead><tr>${cols.map(([key,label])=>`<th scope="col" class="${key===cols.at(-1)[0]?'fd-bills-last-header':''}" aria-sort="${(v.sort.includes(':')?v.sort:v.sort?'category:'+v.sort:'').startsWith(key+':')?(v.sort.endsWith('desc')?'descending':'ascending'):'none'}">${billHeader(k,key,label)}${key===cols.at(-1)[0]?'<button type="button" class="fd-bills-collapse" data-fd-collapse-bills aria-label="Collapse Bills" title="Collapse Bills">−</button>':resize(key,label)}</th>`).join('')}</tr></thead><tbody>${numbered.map(({r,i,kind,sourceIndex,number})=>{const p=kind+'.'+sourceIndex;return `<tr data-fd-bill="${p}" data-fd-order="${i}" class="${bridge(r)?'fd-bridge':''}" data-paid="${!!r.paid}"${billRowStyle(r,v)}>${cols.map(([key])=>`<td class="fd-cell-${key}">${key==='grab'?`<button type="button" class="fd-bill-grab" data-fd-bill-grab="${k}.${i}" aria-label="Move ${esc(r.vendor||title+' bill')}; drag or use arrow keys" title="Drag to move; arrow keys move one row"><span aria-hidden="true"></span></button>`:key==='number'?number:key==='vendor'?input(p+'.vendor','Vendor'):key==='category'?categoryPicker(p):key==='day'?duePicker(p):key==='pay'?paymentLink(p,r):key==='delete'?button('×','delete',p):key==='notes'?input(p+'.notes','Notes'):['auto','paid','nowOn','lateOn','bridgeOn'].includes(key)?check(p+'.'+key,({auto:'Autopay',paid:'Current installment paid',nowOn:'Calculate due',lateOn:'Calculate late',bridgeOn:'Calculate bridge'})[key]):input(p+'.'+key,({amount:'Amount',now:'Due',late:'Late',bridge:'Bridge'})[key],'number')}</td>`).join('')}</tr>`}).join('')}</tbody><tfoot><tr class="fd-bill-totals">${cols.map(([key])=>key==='vendor'?`<th scope="row">${v.categories.length?'Category totals':'Totals'}</th>`:`<td>${key in totalIndex?out(k+'Visible'+totalIndex[key],totals[totalIndex[key]]):''}</td>`).join('')}</tr></tfoot></table></div>`:'<div class="fd-no-columns">All columns are hidden. Use Columns to bring them back.</div>';
 return `<div class="fd-bill-workspace" tabindex="0" aria-label="Bills table" data-empty="${!cols.length}">${billTable}<div class="fd-table-tools"><div class="fd-table-tools-bar"${billToolbarStyle(v)} role="toolbar" aria-label="Bills table settings"><button type="button" class="fd-tools-grip" data-fd-tools-grip aria-label="Move bill toolbar" title="Drag to move; arrow keys move; double-click to reset">⠿</button><span class="fd-bill-history">${['undo','redo'].map(action=>`<button type="button" data-fd-action="${action}Bills" data-path="bills" aria-label="${action==='undo'?'Undo':'Redo'} bill edit" ${billHistory.bills[action].length?'':'disabled'}>${action==='undo'?'↶':'↷'}</button>`).join('')}</span><details class="fd-column-options"><summary>Columns ▾</summary><div><div class="fd-column-batch"><button type="button" data-fd-columns="show">Show all</button><button type="button" data-fd-columns="hide">Hide all</button></div>${allCols.map(([column,label])=>`<label><input type="checkbox" data-fd-column="${column}" ${v.hiddenColumns.includes(column)?'':'checked'}> ${label}</label>`).join('')}</div></details>${billRowMenu(v)}</div></div></div><div class="fd-bill-footer"><div class="fd-bill-footer-left"><div class="fd-bill-add">${button('Add Bill','addUnifiedBill')}</div></div><details class="fd-category-totals" data-fd-category-totals-panel ${v.categoryTotalsCollapsed?'':'open'}><summary>Category totals</summary><div data-fd-category-totals>${categoryTotalsTable()}</div></details><div class="fd-summary"><label data-fd-total-detail ${collapsed.has('bills-totals')?'hidden':''}><span>Business Due</span>${out('business2',c.bt[2])}</label><label data-fd-total-detail ${collapsed.has('bills-totals')?'hidden':''}><span>Personal Due</span>${out('personal2',c.pt[2])}</label><button type="button" class="fd-selected-total fd-totals-toggle" aria-expanded="${!collapsed.has('bills-totals')}" data-fd-toggle-totals><span>Total Due</span><span data-total-chevron aria-hidden="true">${collapsed.has('bills-totals')?'▸':'▾'}</span>${out('billsDue',sum([c.bt[2],c.pt[2]]))}</button></div></div>`;
}
document.addEventListener('click',event=>{const control=event.target.closest('[data-fd-toggle-totals]');if(!control)return;const hide=control.getAttribute('aria-expanded')==='true';control.setAttribute('aria-expanded',String(!hide));control.querySelector('[data-total-chevron]').textContent=hide?'▸':'▾';control.closest('.fd-summary').querySelectorAll('[data-fd-total-detail]').forEach(row=>row.hidden=hide);hide?collapsed.add('bills-totals'):collapsed.delete('bills-totals');saveView();});
document.addEventListener('click',event=>{const control=event.target.closest('[data-fd-collapse-bills]');if(!control)return;const section=control.closest('#fd-bills');section.open=false;collapsed.add('bills');saveView();section.querySelector(':scope>summary').focus({preventScroll:true});});
function selectBillTable(target){document.querySelectorAll('.fd-bill-workspace').forEach(workspace=>{workspace.dataset.selected=String(workspace.contains(target));});scheduleBillToolbarRepair();}
document.addEventListener('toggle',event=>{const menu=event.target;if(!menu.matches?.('.fd-table-tools .fd-column-options')||!menu.open)return;const bounds=menu.closest('.fd-scroll').getBoundingClientRect(),section=menu.closest('#fd-bills').getBoundingClientRect(),button=menu.getBoundingClientRect(),above=button.top-Math.max(bounds.top,section.top),below=Math.min(bounds.bottom,section.bottom)-button.bottom;menu.dataset.drop=above<250&&below>above?'down':'up';menu.style.setProperty('--column-menu-height',Math.max(100,Math.min(430,(menu.dataset.drop==='down'?below:above)-18))+'px');},true);
document.addEventListener('pointerdown',event=>{const workspace=event.target.closest?.('.fd-bill-workspace');selectBillTable(event.target);if(workspace&&!event.target.closest('input,select,button,summary,[tabindex]'))workspace.focus({preventScroll:true});});
document.addEventListener('focusin',event=>selectBillTable(event.target));
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&event.target.closest('.fd-bill-workspace')){const workspace=event.target.closest('.fd-bill-workspace');workspace.querySelectorAll('.fd-column-options').forEach(menu=>menu.open=false);workspace.dataset.selected='false';event.target.blur();}});
function applyBillHeights(){const v=billView('bills');document.querySelectorAll('[data-fd-bill]').forEach(row=>row.style.setProperty('--fd-row-height',billHeight(v.rowHeights?.[get(row.dataset.fdBill)?.billId]??v.defaultRowHeight)+'px'));saveView();}
document.addEventListener('change',event=>{const control=event.target,menu=control.closest('.fd-row-options');if(!menu)return;const v=billView('bills'),picker=menu.querySelector('[data-fd-height-row]'),field=menu.querySelector('[data-fd-row-height]');if(control.matches('[data-fd-default-height]')){v.defaultRowHeight=billHeight(control.value);control.value=v.defaultRowHeight;applyBillHeights();}if(control===picker||control.matches('[data-fd-default-height]')){field.disabled=!picker.value;field.value=picker.value?billHeight(v.rowHeights?.[picker.value]??v.defaultRowHeight):'';}if(control===field&&picker.value){v.rowHeights||={};v.rowHeights[picker.value]=billHeight(field.value);field.value=v.rowHeights[picker.value];applyBillHeights();}});
document.addEventListener('click',event=>{const control=event.target.closest('[data-fd-reset-row],[data-fd-reset-heights]');if(!control)return;const v=billView('bills'),menu=control.closest('.fd-row-options'),id=menu.querySelector('[data-fd-height-row]').value;if(control.hasAttribute('data-fd-reset-heights'))v.rowHeights={};else if(v.rowHeights)delete v.rowHeights[id];menu.querySelector('[data-fd-row-height]').value=id?billHeight(v.defaultRowHeight):'';applyBillHeights();});
let billToolbarDrag=null;
function billToolbarBounds(bar){const root=bar.closest('.fd-root'),area=root.querySelector('.fd-scroll').getBoundingClientRect(),nav=root.querySelector('.fd-nav').getBoundingClientRect(),rect=bar.getBoundingClientRect();const left=Math.max(8,area.left+8),top=Math.max(8,area.top+8,nav.bottom+8);return {left,top,right:Math.max(left,Math.min(innerWidth,area.right)-rect.width-8),bottom:Math.max(top,Math.min(innerHeight,area.bottom)-rect.height-8)};}
function moveBillToolbar(bar,x,y){const bounds=billToolbarBounds(bar);x=Math.max(bounds.left,Math.min(bounds.right,x));y=Math.max(bounds.top,Math.min(bounds.bottom,y));Object.assign(bar.style,{position:'fixed',bottom:'auto',right:'auto',left:x+'px',top:y+'px'});const actual=bar.getBoundingClientRect(),sx=actual.width/bar.offsetWidth||1,sy=actual.height/bar.offsetHeight||1;bar.style.left=(x+(x-actual.left)/sx)+'px';bar.style.top=(y+(y-actual.top)/sy)+'px';billView('bills').toolbarPosition={x,y};}
let toolbarRepairFrame=0;
function scheduleBillToolbarRepair(){if(toolbarRepairFrame)return;toolbarRepairFrame=requestAnimationFrame(()=>{toolbarRepairFrame=0;if(billToolbarDrag)return;document.querySelectorAll('.fd-table-tools-bar[style]').forEach(bar=>{const rect=bar.getBoundingClientRect();if(!rect.width||!rect.height)return;const bounds=billToolbarBounds(bar);if(rect.left<bounds.left-1||rect.left>bounds.right+1||rect.top<bounds.top-1||rect.top>bounds.bottom+1){moveBillToolbar(bar,rect.left,rect.top);saveView();}});});}
for(const type of ['pointermove','pointerup','focusin','scroll'])document.addEventListener(type,scheduleBillToolbarRepair,{capture:true,passive:true});
new MutationObserver(scheduleBillToolbarRepair).observe(document.body,{childList:true,subtree:true});
document.addEventListener('pointerdown',event=>{const grip=event.target.closest('[data-fd-tools-grip]');if(!grip||event.button!==0)return;event.preventDefault();event.stopPropagation();const bar=grip.closest('.fd-table-tools-bar'),rect=bar.getBoundingClientRect();bar.querySelectorAll('details').forEach(menu=>menu.open=false);billToolbarDrag={bar,id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};grip.setPointerCapture(event.pointerId);});
document.addEventListener('pointermove',event=>{const drag=billToolbarDrag;if(!drag||event.pointerId!==drag.id)return;event.preventDefault();moveBillToolbar(drag.bar,drag.left+event.clientX-drag.x,drag.top+event.clientY-drag.y);},{passive:false});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,event=>{if(billToolbarDrag?.id===event.pointerId){billToolbarDrag=null;saveView();}});
document.addEventListener('keydown',event=>{const grip=event.target.closest('[data-fd-tools-grip]');if(!grip)return;const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[event.key];if(!delta)return;event.preventDefault();event.stopPropagation();const bar=grip.closest('.fd-table-tools-bar'),rect=bar.getBoundingClientRect();moveBillToolbar(bar,rect.left+delta[0],rect.top+delta[1]);saveView();});
document.addEventListener('dblclick',event=>{const grip=event.target.closest('[data-fd-tools-grip]');if(!grip)return;grip.closest('.fd-table-tools-bar').removeAttribute('style');delete billView('bills').toolbarPosition;saveView();});
window.addEventListener('resize',()=>document.querySelectorAll('.fd-table-tools-bar[style]').forEach(bar=>{const rect=bar.getBoundingClientRect();moveBillToolbar(bar,rect.left,rect.top);}));
function updateBillColumns(control,change){const root=control.closest('.fd-root'),scroll=root.querySelector('.fd-table-scroll')?.scrollLeft||0;change(billView('bills'));saveView();redraw();const workspace=root.querySelector('.fd-bill-workspace');workspace.dataset.selected='true';workspace.querySelector('.fd-column-options').open=true;const restored=control.dataset.fdColumn?workspace.querySelector('[data-fd-column="'+control.dataset.fdColumn+'"]'):workspace.querySelector('[data-fd-columns="'+control.dataset.fdColumns+'"]');restored?.focus({preventScroll:true});if(workspace.querySelector('.fd-table-scroll'))workspace.querySelector('.fd-table-scroll').scrollLeft=scroll;}
document.addEventListener('change',event=>{const control=event.target;if(!control.matches('[data-fd-column]'))return;updateBillColumns(control,v=>{v.hiddenColumns=control.checked?v.hiddenColumns.filter(key=>key!==control.dataset.fdColumn):[...new Set([...v.hiddenColumns,control.dataset.fdColumn])];});});
document.addEventListener('click',event=>{const control=event.target.closest('[data-fd-columns]');if(!control)return;updateBillColumns(control,v=>{v.hiddenColumns=control.dataset.fdColumns==='show'?[]:Object.keys(billColumnDefaults);});});
function editCategories(options={}){
 const dialog=document.createElement('dialog');dialog.className='fd-category-editor';
 dialog.innerHTML='<form><h3>Edit bill categories</h3><div class="fd-category-list"></div><footer><button type="button" data-category-add>Add category</button><button type="button" data-category-cancel>Cancel</button><button type="submit" aria-label="Save categories">Save</button></footer></form>';
 const list=dialog.querySelector('.fd-category-list');
 function add(name=''){const row=document.createElement('label');row.innerHTML='<input aria-label="Category name" required maxlength="80"><input type="color" aria-label="Category color"><button type="button" data-clear-color>Clear color</button><button type="button" aria-label="Remove category">×</button>';const input=row.querySelector('input');input.value=name;input.dataset.original=name;const color=row.querySelector('[type=color]');color.value=data.billCategoryColors[name]||'#ffffff';color.dataset.enabled=String(!!data.billCategoryColors[name]);color.oninput=()=>{color.dataset.enabled='true';};row.querySelector('[data-clear-color]').onclick=()=>{color.dataset.enabled='false';color.value='#ffffff';};row.querySelector('[aria-label="Remove category"]').onclick=()=>row.remove();list.append(row);return input;}
 categories().forEach(add);
 const newCategory=options.addNew?add():null;
 dialog.querySelector('[data-category-add]').onclick=()=>add().focus();dialog.querySelector('[data-category-cancel]').onclick=()=>dialog.close();
 dialog.querySelector('form').onsubmit=event=>{event.preventDefault();const entries=[...list.querySelectorAll('input[data-original]')].map(i=>({old:i.dataset.original,name:i.value.trim(),color:i.parentElement.querySelector('[type=color]').dataset.enabled==='true'?i.parentElement.querySelector('[type=color]').value:''}));if(entries.some(i=>!i.name)||new Set(entries.map(i=>i.name.toLowerCase())).size!==entries.length){alert('Use a unique, non-empty name for each category.');return;}checkpoint();checkpointBills('bills');['business','personal'].forEach(k=>{data[k].forEach(r=>{if(r.category)r.category=entries.find(i=>i.old===r.category)?.name||'';});});const v=billView('bills');v.categories=[...new Set(v.categories.map(cat=>cat==='__uncategorized__'?cat:entries.find(i=>i.old===cat)?.name||'__uncategorized__'))];data.billCategoryColors=Object.fromEntries(entries.filter(i=>i.color).map(i=>[i.name,i.color]));data.billCategories=entries.map(i=>i.name);if(options.assignPath&&newCategory){const row=get(options.assignPath.slice(0,-9));if(row)row.category=newCategory.value.trim();}saveView();save();redraw();dialog.close();};
 dialog.addEventListener('close',()=>{dialog.remove();options.onClose?.();});document.body.append(dialog);dialog.showModal();if(newCategory)newCategory.focus();
}
document.addEventListener('change',e=>{const t=e.target;if(!t.matches('[data-fd-view]'))return;billView(t.dataset.kind)[t.dataset.fdView]=t.type==='checkbox'?t.checked:t.value;saveView();redraw();});
function bridge(r){if(!data.nextCheck||!r.day)return false;let d=new Date();d.setHours(12,0,0,0);const start=new Date(d);d.setDate(Math.min(Number(r.day),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));if(d<start)d.setMonth(d.getMonth()+1);return d<=new Date(data.nextCheck+'T23:59:59');}
let expenseDraft='';
const expenseMinWidths=[32,160,140,120,72,44];
function expenseColumnStyle(widths){const total=widths.reduce((a,b)=>a+b,0);return {percent:widths.map(x=>x/total*100),minimum:Math.ceil(Math.max(650,...widths.map((x,i)=>expenseMinWidths[i]*total/x)))};}
function expenses(c){
 const kinds=['living','materials','other'],titles={living:expenseTitle('living','Living expenses'),materials:expenseTitle('materials','Materials'),other:expenseTitle('other','Other')};
 const rows=kinds.flatMap(kind=>data[kind].map((row,i)=>({row,kind,i,path:kind+'.'+i}))).filter(({row,path})=>row.name||row.amount!==''&&row.amount!=null||path===expenseDraft).sort((a,b)=>data.expenseOrder.indexOf(a.row.expenseId)-data.expenseOrder.indexOf(b.row.expenseId));
  const widths=expenseColumnStyle(expenseWidths||[32,420,260,180,72,44]);
 const headers=['','Expenses','Category','Amount','Include',''].map((label,i)=>`<th scope="col">${label}${i>0&&i<5?`<span class="fd-expense-resize" data-fd-expense-resize="${i}" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize ${label} column" aria-valuemin="${expenseMinWidths[i]}" title="Drag to resize; use left or right arrow keys"></span>`:i===5?'<button type="button" class="fd-bills-collapse" data-fd-collapse-section="materials" aria-label="Collapse Expenses">−</button>':''}</th>`).join('');
 return `<div class="fd-table-scroll"><table class="fd-expense-table" style="min-width:${widths.minimum}px"><colgroup>${widths.percent.map(width=>`<col style="width:${width}%">`).join('')}</colgroup><thead><tr>${headers}</tr></thead><tbody>${rows.map(({row,kind,i,path})=>`<tr data-fd-expense-row="${path}" data-fd-expense-id="${row.expenseId}" data-excluded="${row.include===false}"><td><button type="button" class="fd-bill-grab" data-fd-expense-grab="${row.expenseId}" aria-label="Move ${esc(row.name||titles[kind]+' expense')}; drag or use arrow keys" title="Drag to move; arrow keys move one row"><span aria-hidden="true"></span></button></td><td>${input(path+'.name','Expense item')}</td><td><select data-fd-expense-category="${path}" aria-label="Expense category">${kinds.map(k=>`<option value="${k}" ${k===kind?'selected':''}>${esc(titles[k])}</option>`).join('')}</select></td><td>${input(path+'.amount','Expense amount','number')}</td><td>${check(path+'.include','Include '+(row.name||'expense')+' in total')}</td><td>${button('×','delete',path)}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row" colspan="3">Total expenses</th><td>${out('expensesTotal',sum([c.living,c.materials,c.other]))}</td><td colspan="2"></td></tr></tfoot></table></div><footer>${button('Add expense','addExpense')}<span class="fd-hint">Checked expenses plus project forecasts below.</span></footer><div class="fd-hint" data-job-expenses>${projectedCosts(c)}</div>`;
}
function resizeExpenseColumn(table,index,width,start){const widths=[...start],delta=Math.max(expenseMinWidths[index]-widths[index],Math.min(width-widths[index],widths[index+1]-expenseMinWidths[index+1]));widths[index]+=delta;widths[index+1]-=delta;const layout=expenseColumnStyle(widths);table.querySelectorAll('col').forEach((col,i)=>col.style.width=layout.percent[i]+'%');table.style.minWidth=layout.minimum+'px';table.querySelectorAll('[data-fd-expense-resize]').forEach(handle=>{const i=Number(handle.dataset.fdExpenseResize);handle.setAttribute('aria-valuenow',Math.round(widths[i]));});return widths;}
let expenseColumnDrag=null;
document.addEventListener('pointerdown',event=>{const handle=event.target.closest('[data-fd-expense-resize]');if(!handle||event.button!==0)return;event.preventDefault();event.stopPropagation();const table=handle.closest('table');expenseColumnDrag={id:event.pointerId,x:event.clientX,index:Number(handle.dataset.fdExpenseResize),table,widths:[...table.tHead.rows[0].cells].map(cell=>cell.getBoundingClientRect().width),next:null};handle.setPointerCapture(event.pointerId);});
document.addEventListener('pointermove',event=>{const d=expenseColumnDrag;if(!d||d.id!==event.pointerId)return;event.preventDefault();d.next=resizeExpenseColumn(d.table,d.index,d.widths[d.index]+event.clientX-d.x,d.widths);},{passive:false});
document.addEventListener('pointerup',event=>{const d=expenseColumnDrag;if(!d||d.id!==event.pointerId)return;if(d.next){expenseWidths=d.next;saveView();}expenseColumnDrag=null;});
document.addEventListener('pointercancel',()=>{if(expenseColumnDrag){expenseColumnDrag=null;redraw();}});
document.addEventListener('keydown',event=>{const handle=event.target.closest('[data-fd-expense-resize]');if(!handle||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();event.stopPropagation();const table=handle.closest('table'),index=Number(handle.dataset.fdExpenseResize),widths=[...table.tHead.rows[0].cells].map(cell=>cell.getBoundingClientRect().width);expenseWidths=resizeExpenseColumn(table,index,widths[index]+(event.key==='ArrowLeft'?-10:10),widths);saveView();});

document.addEventListener('change',event=>{const field=event.target;if(!field.matches('[data-fd-expense-category]'))return;const [kind,index]=field.dataset.fdExpenseCategory.split('.'),target=field.value;if(kind===target)return;checkpoint();const [row]=data[kind].splice(Number(index),1);data[target].push(row);expenseDraft=target+'.'+(data[target].length-1);save();redraw();});
document.addEventListener('click',event=>{const control=event.target.closest('[data-fd-collapse-section]');if(!control)return;const section=control.closest('.fd-section');section.open=false;collapsed.add(section.dataset.fdSection);saveView();section.querySelector(':scope>summary').focus({preventScroll:true});});
function payroll(c){return `${table(['','Crew member','Daily rate','Scheduled Days','Late Days','Sandbox Days','Total','Include'],data.employees.map((e,i)=>`<tr data-fd-payroll-row="${i}"><td><button type="button" class="fd-bill-grab" data-fd-payroll-grab="${i}" aria-label="Move ${esc(e.name||'crew member')}; drag or use arrow keys" title="Drag to move; arrow keys move one row"><span aria-hidden="true"></span></button></td><td>${input('employees.'+i+'.name','Crew member')}</td><td>${input('employees.'+i+'.rate',e.name+' daily rate','number')}</td><td>${input('employees.'+i+'.scheduledDays',e.name+' scheduled days','number')}</td><td>${input('employees.'+i+'.lateDays',e.name+' late days','number')}</td><td>${input('employees.'+i+'.sandboxDays',e.name+' sandbox days','number')}</td><td>${out('crewPay'+i,sum(c.crewPay[i]))}</td><td>${check('employees.'+i+'.payrollOn','Include '+e.name+' in payroll')}</td></tr>`).join(''),'fd-payroll-periods').replace('</tbody>',`</tbody><tfoot><tr><th></th><th scope="row">Totals</th><td>${out('daily',c.daily)}</td><td>${out('pay1',c.pay[1])}</td><td>${out('pay0',c.pay[0])}</td><td>${out('pay3',c.pay[3])}</td><td>${out('out2',c.outs[2])}</td><td></td></tr></tfoot>`)}<footer>${button('Add crew member','addCrew')}<span class="fd-hint">Daily rate x days. Totals include checked crew only.</span></footer><p class="fd-hint">Blank Scheduled Days uses the Checks total (<span data-payroll-days>${c.days}</span> days).<span data-credit-note></span></p>`;}

const dashboardSections=[['snapshot','Overview','Your financial picture','<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'],['checks','Checks','Income on the way','<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 10h6M6 14h3m6 0 2 2 3-4"/>'],['payroll','Payroll','Your crew, covered','<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m3 10v-3a6 6 0 0 0-2-4"/>'],['materials','Expenses','Everyday expenses','<path d="M4 7h16l-1 14H5L4 7Zm4 0V5a4 4 0 0 1 8 0v2M9 12h6"/>'],['bills','Bills','What’s due next','<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h3"/>']];
const dashboardIcon=paths=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
dashboardSections.sort((a,b)=>['snapshot','bills','materials','payroll','checks'].indexOf(a[0])-['snapshot','bills','materials','payroll','checks'].indexOf(b[0]));
function dashboardLauncher(){return `<div class="fd-launcher" aria-label="Financial widgets" ${dashboardMode==='list'?'hidden':''}>${dashboardSections.map(([id,label,description,icon])=>`<button type="button" class="fd-launch-card" data-fd-action="jump" data-path="${id}" aria-pressed="${activeSection===id}"><span class="fd-launch-icon">${dashboardIcon(icon)}</span><strong>${label}</strong><small>${description}</small></button>`).join('')}</div>`;}
function render(){if(!document.getElementById('fd-shared-grab-style')){const style=document.createElement('style');style.id='fd-shared-grab-style';style.textContent='body .widget .fd-root[data-fd-dashboard] :is(.fd-bill-table,.fd-expense-table,.fd-pipeline,.fd-payroll-periods) tbody td button.fd-bill-grab{background:transparent!important;border:0!important;color:var(--font-color)!important}.fd-payroll-periods{table-layout:fixed;width:100%}.fd-payroll-periods th:first-child,.fd-payroll-periods td:first-child{width:36px!important;min-width:36px!important;max-width:36px!important}';document.head.append(style);}expandNext=['snapshot','checks','payroll','materials','bills'].every(id=>collapsed.has(id));const c=calc();return `<h1 class="widget-fallback-title">Financial Dashboard</h1><nav class="fd-nav" data-mode="${dashboardMode}" aria-label="Financial Dashboard Sections"><button type="button" class="fd-view-toggle" data-fd-action="toggleDashboardMode" aria-label="${dashboardMode==='list'?'Switch to widget mode':'Switch to list mode'}" title="${dashboardMode==='list'?'Widget mode':'List mode'}" aria-pressed="${dashboardMode==='widget'}">${dashboardIcon(dashboardMode==='widget'?dashboardSections[0][3]:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>')}</button>${dashboardLauncher()}<div class="fd-nav-links">${[['Overview','snapshot'],['Bills','bills'],['Expenses','materials'],['Payroll','payroll'],['Checks','checks']].map(([label,id])=>`<a href="#fd-${id}" data-fd-action="jump" data-path="${id}" ${activeSection===id?'aria-current="location"':''}>${label}</a>`).join('')}</div><button type="button" class="fd-expand-all" data-expand="${expandNext}" data-fd-action="toggleAll" aria-label="${expandNext?'Expand all sections':'Collapse all sections'}" title="${expandNext?'Expand all sections':'Collapse all sections'}"><span class="fd-menu-icon" aria-hidden="true"></span></button></nav><div class="fd-scroll" data-mode="${dashboardMode}">${section('snapshot','Overview',snapshot(c))}${section('bills','Bills',`${bills('bills','Bills',c)}`)}${section('materials','Expenses',expenses(c))}${section('payroll','Payroll',payroll(c))}${section('checks','Checks',`${table(['','Slot','Client','Project','Milestone','Amount','Calc','Status','Next action','Days','Check Date',''],data.pipeline.map((r,i)=>`<tr data-fd-pipeline-row="${i}"><td><button type="button" class="fd-bill-grab" data-fd-grab="${i}" aria-label="Move Slot ${i+1}; drag or use arrow keys" title="Drag to move; arrow keys move one row"><span aria-hidden="true"></span></button></td><td class="fd-slot">${i+1}</td>${['client','project','milestone','amount'].map(k=>`<td>${k==='project'?checkProject(r,i,c):r.project_id&&k==='client'?`<span class="fd-check-identity" data-linked-client>${esc(c.project.plans.find(p=>p.id===r.project_id)?.client||r.client||'')}</span>`:input('pipeline.'+i+'.'+k,k,k==='amount'?'number':'text')}</td>`).join('')}<td>${check('pipeline.'+i+'.include','Calculate check')}</td>${['status','action','days','date'].map(k=>k==='days'?`<td data-check-days="${i}">${planDays(i,c)}</td>`:`<td>${input('pipeline.'+i+'.'+k,k,k==='days'?'number':k==='date'?'date':'text')}</td>`).join('')}<td>${button('×','delete','pipeline.'+i)}</td></tr>`).join(''),'fd-pipeline').replace('</tbody>',`</tbody><tfoot><tr><th scope="row" colspan="5">Total checks</th><td>${out('incoming',c.incoming)}</td><td colspan="3"></td><td><strong data-fd-out="days">${c.days}</strong></td><td colspan="2"></td></tr></tfoot>`)}<footer>${button('Add a Check','add','pipeline')}</footer><p class="fd-hint" data-job-day-note>${forecastNote(c)}</p><div class="fd-dates"><label>Expected next check ${input('nextCheck','Expected next check','date')}</label><label>Days until check (manual) ${input('daysUntil','Days until check','number')}</label></div>`)}</div>`;}
 
 
function refreshCheck(index,c){
  for(const field of document.querySelectorAll('[data-fd-path="pipeline.'+index+'.include"]')){
    field.checked=!!data.pipeline[index].include;
  }
  for(const output of document.querySelectorAll('[data-fd-out="incoming"],[data-fd-out="remaining"]')){
    const value=money(c[output.dataset.fdOut]);
    output.firstChild.data=value;
     
     
    output.onpointerenter=()=>{
      output.title=output.textContent;
      output.onpointerenter=null;
    };
  }
  for(const card of document.querySelectorAll('[data-fd-overview="checks"]')){
    const details=card.closest('.fd-overview-detail-section');
    if(details&&!details.open){
       
      details.dataset.checksPending='true';
    }else card.innerHTML=overviewCard('checks',c);
  }
}
document.addEventListener('toggle',event=>{
  const details=event.target;
  if(!details.open||!details.matches?.('.fd-overview-detail-section[data-checks-pending]'))return;
  delete details.dataset.checksPending;
  details.querySelector('[data-fd-overview="checks"]').innerHTML=overviewCard('checks',calc());
},true);
function syncToggleAll(){const sections=[...document.querySelectorAll('.fd-root[data-fd-dashboard] .fd-section')];if(sections.length)expandNext=!sections.some(t=>t.open);document.querySelectorAll('.fd-root[data-fd-dashboard] .fd-expand-all').forEach(t=>{t.dataset.expand=String(expandNext);t.title=t.ariaLabel=expandNext?'Expand all sections':'Collapse all sections';});}
function refresh(){syncToggleAll();document.querySelectorAll('[data-fd-expense-row]').forEach(row=>row.dataset.excluded=String(get(row.dataset.fdExpenseRow)?.include===false));document.querySelectorAll('[data-fd-category-totals]').forEach(el=>el.innerHTML=categoryTotalsTable());document.querySelectorAll('[data-fd-summary]').forEach(row=>{const [scope,i]=row.dataset.fdSummary.split('.');row.hidden=!data[scope+'Select'][i];});document.querySelectorAll('[data-fd-deduction]').forEach(row=>{const included=!!data.outSelect[Number(row.dataset.fdDeduction)];row.dataset.excluded=String(!included);const sign=row.querySelector('.fd-calc-sign');sign.textContent=included?'−':'—';sign.setAttribute('aria-label',included?'Minus':'Excluded');});document.querySelectorAll('.fd-bill-history button').forEach(b=>{b.disabled=!billHistory[b.dataset.path][b.dataset.fdAction==='undoBills'?'undo':'redo'].length;});document.querySelectorAll('[data-fd-action="allBills"]').forEach(b=>{const [k,column]=b.dataset.path.split('.'),rows=visibleBills(k).map(x=>x.r),all=rows.length>0&&rows.every(r=>r[column]);b.checked=all;b.indeterminate=!all&&rows.some(r=>r[column]);b.disabled=!rows.length;b.ariaLabel=(all?'Deselect':'Select')+' all visible '+k+' '+({nowOn:'Due',lateOn:'Late',bridgeOn:'Bridge'})[column];});const c=calc(),values={...c,expensesTotal:sum([c.living,c.materials,c.other]),difference:sum([c.pay[1],-c.pay[3]]),allBillsMonthly:sum([c.bt[0],c.pt[0]]),businessDue:c.b,personalDue:c.p,billsDue:sum([c.bt[2],c.pt[2]]),businessFunding:sum([c.b,c.materials,c.other,c.outs[2]]),personalFunding:sum([c.p,c.living])};document.querySelectorAll('[data-fd-overview]').forEach(card=>card.innerHTML=overviewCard(card.dataset.fdOverview,c));c.outs.forEach((v,i)=>values['out'+i]=v);['business','personal'].forEach((k,j)=>(j?c.pt:c.bt).forEach((v,i)=>values[k+i]=v));['business','personal','bills'].forEach(k=>billTotals(visibleBills(k).map(x=>x.r)).forEach((v,i)=>values[k+'Visible'+i]=v));c.crewPay.forEach((row,i)=>values['crewPay'+i]=sum(row));c.pay.forEach((v,i)=>{values['pay'+i]=v;data.employees.forEach((e,j)=>{values['earned'+j]=sum([e.rate*(e.lateDays??data.lateDays??0)]);values['pay'+i+'e'+j]=e.on?sum([e.rate*[e.lateDays??data.lateDays,c.days,data.bridgeDays,data.sandboxDays][i]]):0;});});refreshPlans(c);document.querySelectorAll('[data-fd-out]').forEach(e=>{const k=e.dataset.fdOut;e.textContent=k==='days'?c.days:money(values[k]);e.title=e.textContent;});document.querySelectorAll('[data-fd-path]').forEach(e=>{if(e===document.activeElement)return;let v=get(e.dataset.fdPath);if(e.type==='checkbox')e.checked=!!v;else e.value=e.hasAttribute('data-fd-money')?moneyValue(v):v??'';if(e.type==='date')e.dataset.empty=String(!v);});document.querySelectorAll('[data-fd-bill]').forEach(e=>{const row=get(e.dataset.fdBill);e.classList.toggle('fd-bridge',bridge(row));e.dataset.paid=String(!!row.paid);});}
function expandSpendingTables(section){section.querySelectorAll('details[data-fd-section]').forEach(table=>{table.open=true;collapsed.delete(table.dataset.fdSection);});}
document.addEventListener('toggle',e=>{const t=e.target;if(!t.matches?.('.fd-root details[data-fd-section]')||!t.isConnected)return;if(t.id==='fd-materials'&&t.open)expandSpendingTables(t);t.open?collapsed.delete(t.dataset.fdSection):collapsed.add(t.dataset.fdSection);syncToggleAll();saveView();},true);
document.addEventListener('change',e=>{const t=e.target;if(!t.matches('[data-fd-label]'))return;const value=t.value.trim();if(!value){t.value=expenseTitle(t.dataset.fdLabel,'Expenses');return;}checkpoint();data.expenseLabels||={};data.expenseLabels[t.dataset.fdLabel]=value;save();redraw();});
function openSection(root,id,behavior='instant'){
 const scroll=root.querySelector('.fd-scroll'),target=root.querySelector('#fd-'+id);
 if(!scroll||!target||!scroll.clientHeight)return false;
 activeSection=id;
 root.querySelectorAll('.fd-nav-links [data-path]').forEach(link=>{
  if(link.dataset.path===id)link.setAttribute('aria-current','location');
  else link.removeAttribute('aria-current');
 });
 if(dashboardMode==='widget'){
  scroll.querySelectorAll(':scope>.fd-section').forEach(section=>section.hidden=section!==target);
  root.querySelectorAll('.fd-launch-card').forEach(card=>card.setAttribute('aria-pressed',String(card.dataset.path===id)));
 }
 target.open=true;
 if(id==='materials')expandSpendingTables(target);
 if(collapsed.delete(id))saveView();
 reserveSectionScrollSpace(scroll);
 const top=dashboardMode==='widget'?0:scroll.scrollTop+target.getBoundingClientRect().top-scroll.getBoundingClientRect().top-14;
 scroll.scrollTo({top,behavior});
 if(behavior==='instant')syncSectionNav(root);
 return true;
}
function reserveSectionScrollSpace(scroll){
 if(dashboardMode==='widget'){scroll.style.setProperty('--fd-scroll-tail','0px');return;}
 const last=[...scroll.querySelectorAll(':scope>.fd-section')].filter(section=>!section.hidden).at(-1);
 const tail=last?Math.max(0,scroll.clientHeight-last.getBoundingClientRect().height-14):0;
 scroll.style.setProperty('--fd-scroll-tail',Math.ceil(tail)+'px');
}
function syncSectionNav(root){
 const scroll=root?.querySelector('.fd-scroll');if(!scroll||!scroll.clientHeight)return;reserveSectionScrollSpace(scroll);if(dashboardMode==='widget')return;
 const sections=[...scroll.querySelectorAll(':scope>.fd-section')];if(!sections.length)return;
 const top=scroll.getBoundingClientRect().top+24;
 let section=sections[0];for(const candidate of sections){if(candidate.getBoundingClientRect().top<=top)section=candidate;else break;}
 if(scroll.scrollTop>0&&scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-2)section=sections.at(-1);
 root.querySelectorAll('.fd-nav-links [data-path]').forEach(link=>{if(link.dataset.path===section.dataset.fdSection)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
}
const navFrames=new WeakMap();
function queueSectionNav(root){if(!root||navFrames.has(root))return;navFrames.set(root,requestAnimationFrame(()=>{navFrames.delete(root);if(root.isConnected)syncSectionNav(root);}));}
document.addEventListener('scroll',event=>{if(event.target.matches?.('.fd-scroll'))queueSectionNav(event.target.closest('.fd-root[data-fd-dashboard]'));},true);
document.addEventListener('toggle',event=>{if(event.target.matches?.('.fd-section'))queueSectionNav(event.target.closest('.fd-root[data-fd-dashboard]'));},true);
window.addEventListener('resize',()=>document.querySelectorAll('.fd-root[data-fd-dashboard]').forEach(queueSectionNav));
function redraw(){document.querySelectorAll('.fd-root[data-fd-dashboard]').forEach(e=>{let y=e.querySelector('.fd-scroll')?.scrollTop||0;const selected=e.querySelector('.fd-bill-workspace')?.dataset.selected==='true',columnsOpen=e.querySelector('.fd-column-options')?.open;e.innerHTML=render();if(selected)e.querySelector('.fd-bill-workspace').dataset.selected='true';if(columnsOpen)e.querySelector('.fd-column-options').open=true;e.querySelector('.fd-scroll').scrollTop=y;queueSectionNav(e);});refresh();}
function projectLink(row){return row.project_id?`<button type="button" data-fd-open-project="${esc(row.project_id)}">Open project</button>`:'';}
function addManualCheck(root){
 checkpoint();
 const index=data.pipeline.length;
 data.pipeline.push({client:'',project:'',milestone:'',amount:'',include:true,status:'',action:'',days:'',date:''});
 save();redraw();
 const field=root?.querySelector('[data-fd-path="pipeline.'+index+'.project"]');
 field?.focus();
}

document.addEventListener('change',event=>{const control=event.target;if(!control.matches('[data-fd-project-link]'))return;const row=data.pipeline[Number(control.dataset.fdProjectLink)],project=window.OpsStore?.data.projects.find(p=>p.id===control.value);if(!row||control.value&&!project)return;checkpoint();row.project_id=project?.id||null;save();redraw();});
document.addEventListener('click',event=>{const control=event.target.closest('[data-fd-open-project]');if(control)window.OpsWidgets?.openProject(control.dataset.fdOpenProject,'financials');});
let billHistory={bills:{undo:[],redo:[]}};
try{const saved=JSON.parse(sessionStorage.getItem('hub-fd-unified-bill-history-v1')||'null');if(Array.isArray(saved?.bills?.undo)&&Array.isArray(saved?.bills?.redo))billHistory=saved;}catch{}
const billSnapshot=()=>JSON.stringify({business:data.business,personal:data.personal,businessSelect:data.businessSelect,personalSelect:data.personalSelect,billOrder:data.billOrder,billCategories:data.billCategories,billCategoryColors:data.billCategoryColors});
function saveBillHistory(){try{sessionStorage.setItem('hub-fd-unified-bill-history-v1',JSON.stringify(billHistory));}catch{}}
function checkpointBills(k){if(!['business','personal','bills'].includes(k))return;const h=billHistory.bills,snapshot=billSnapshot();if(h.undo.at(-1)!==snapshot)h.undo.push(snapshot);if(h.undo.length>50)h.undo.shift();h.redo=[];saveBillHistory();}
function travelBills(k,direction){const h=billHistory.bills,from=h[direction],to=h[direction==='undo'?'redo':'undo'];let snapshot=from.pop();while(snapshot===billSnapshot())snapshot=from.pop();if(snapshot){to.push(billSnapshot());Object.assign(data,JSON.parse(snapshot));save();}saveBillHistory();redraw();}

function checkpoint(){undo.push(JSON.stringify(data));if(undo.length>50)undo.shift();}
document.addEventListener('focusin',e=>{if(e.target.matches('[data-fd-path]')){if(e.target.hasAttribute('data-fd-money'))e.target.value=get(e.target.dataset.fdPath)??'';checkpoint();}});
const billEdits=new WeakSet();
document.addEventListener('focusout',e=>{const t=e.target;billEdits.delete(t);if(t.matches('[data-fd-money]'))t.value=moneyValue(get(t.dataset.fdPath));});
document.addEventListener('input',e=>{const t=e.target;if(!t.matches('[data-fd-path]'))return;if(t.selectedOptions?.[0]?.dataset.categoryAction)return;const p=t.dataset.fdPath;let v=t.type==='checkbox'?t.checked:t.hasAttribute('data-fd-money')?parseMoney(t.value):t.type==='number'?(t.value===''?'':Number(t.value)):t.value;if(typeof v==='number'&&!Number.isFinite(v))return;if(t.type==='number'&&!(v===''&&p.endsWith('.scheduledDays'))&&(/Days$|days$|daysUntil$|\.day$/.test(p))){v=Math.max(0,Math.floor(Number(v)||0));if(/\.day$/.test(p))v=Math.min(31,v);}if(t.type==='date')t.dataset.empty=String(!v);const previous=get(p);const kind=p.replace(/Select.*|\..*/,'');if(['business','personal'].includes(kind)&&previous!==v&&(!billEdits.has(t)||t.type==='checkbox')){checkpointBills(kind);billEdits.add(t);}set(p,v);const parts=p.split('.');if(['business','personal'].includes(parts[0])){const r=get(parts.slice(0,2).join('.'));if(parts[2]==='amount'){for(const k of ['late','now','bridge'])if(r[k]===''||r[k]===previous)r[k]=v;}if(parts[2]==='paid')r.nowOn=!v;if(['lateOn','nowOn','bridgeOn'].includes(parts[2])&&v&&parts[2]!=='nowOn'&&r[parts[2].replace('On','')]==='')r[parts[2].replace('On','')]=r.amount;}if(/Select\.0$/.test(p)&&v){const a=get(parts[0]);a.fill(false);a[0]=true;}else if(/^(business|personal)Select\.[1-3]$/.test(p)&&v)get(parts[0])[0]=false;save();if(parts[2]==='category')redraw();else refresh();});
document.addEventListener('click',e=>{if(e.target.matches('[data-fd-label]')){e.stopPropagation();return;}const b=e.target.closest('[data-fd-action]');if(!b)return;const a=b.dataset.fdAction,p=b.dataset.path;if(a==='addExpense'){checkpoint();const row={name:'',amount:'',include:true,expenseId:crypto.randomUUID()};data.living.push(row);data.expenseOrder.push(row.expenseId);expenseDraft='living.'+(data.living.length-1);save();redraw();document.querySelector('[data-fd-path="'+expenseDraft+'.name"]')?.focus();return;}if(a==='toggleDashboardMode'){dashboardMode=dashboardMode==='list'?'widget':'list';collapsed.delete(activeSection);saveView();redraw();const root=b.closest('.fd-root')||document.querySelector('.fd-root[data-fd-dashboard]');root?.querySelector('.fd-view-toggle')?.focus({preventScroll:true});if(root)root.querySelector('.fd-scroll').scrollTop=0;return;}if(a==='add'&&p==='pipeline'){addManualCheck(b.closest('.fd-root'));return;}if(a==='addCrew'){checkpoint();data.employees.push({name:'New crew member',rate:0,lateDays:0,scheduledDays:'',sandboxDays:0,on:true,payrollOn:true});save();redraw();return;}if(a==='addUnifiedBill'){const root=b.closest('.fd-root'),v=billView('bills'),kind=v.scopes.length===1?v.scopes[0]:'business';checkpoint();checkpointBills(kind);data[kind].push({billId:crypto.randomUUID(),vendor:'',category:v.categories.find(cat=>cat!=='__uncategorized__')||'',day:'',auto:false,amount:'',late:'',lateOn:false,now:'',nowOn:true,paid:false,bridge:'',bridgeOn:false});if(v.scopes.length&&!v.scopes.includes(kind))v.scopes.push(kind);saveView();save();redraw();root.querySelector('[data-fd-path="'+kind+'.'+(data[kind].length-1)+'.vendor"]')?.focus();return;}if(a==='categories'){editCategories();return;}if(a==='dueDay'){const dialog=document.createElement('dialog');dialog.className='fd-day-picker';dialog.innerHTML='<h3>Due day of each month</h3><div class="fd-day-grid">'+Array.from({length:31},(_,i)=>'<button type="button" data-day="'+(i+1)+'" '+(Number(get(p))===i+1?'aria-current="date"':'')+'>'+(i+1)+'</button>').join('')+'</div><footer><button type="button" data-day="">Clear</button><button type="button" data-close>Cancel</button></footer>';dialog.addEventListener('click',event=>{const choice=event.target.closest('[data-day]');if(choice){checkpointBills(p.split('.')[0]);set(p,choice.dataset.day===''?'':Number(choice.dataset.day));save();redraw();dialog.close();}else if(event.target.closest('[data-close]'))dialog.close();});dialog.addEventListener('close',()=>{dialog.remove();document.querySelector('[data-fd-action="dueDay"][data-path="'+p+'"]')?.focus();});document.body.append(dialog);dialog.showModal();return;}if(a==='toggleAll'){const sections=[...document.querySelectorAll('.fd-root[data-fd-dashboard] .fd-section')],openAll=!sections.some(t=>t.open);document.querySelectorAll('.fd-root[data-fd-dashboard] details[data-fd-section]').forEach(t=>{t.open=openAll;openAll?collapsed.delete(t.dataset.fdSection):collapsed.add(t.dataset.fdSection);});syncToggleAll();saveView();document.querySelectorAll('.fd-root[data-fd-dashboard] .fd-scroll').forEach(scroll=>{reserveSectionScrollSpace(scroll);if(!openAll)scroll.scrollTop=0;});return;}if(a==='allBills'){const [kind,column]=p.split('.');checkpointBills(kind);const rows=visibleBills(kind).map(x=>x.r),on=!rows.every(r=>r[column]);rows.forEach(r=>{r[column]=on;if(column!=='nowOn'&&on&&r[column.replace('On','')]==='')r[column.replace('On','')]=r.amount;});save();redraw();return;}if(a==='undoBills'||a==='redoBills'){e.preventDefault();e.stopPropagation();travelBills(p,a==='undoBills'?'undo':'redo');return;}if(a==='jump'){
 e.preventDefault();
 const root=b.closest('.fd-root');
 if(p==='bills'){
  billView('bills').categories=[];billView('bills').scopes=[];collapsed.delete('bills');saveView();redraw();
 }
 openSection(root,p,matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth');
 return;
}if(a==='export'){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='Financial-Dashboard-'+today()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}if(a==='import'){b.closest('.fd-root').querySelector('[data-fd-import]').click();return;}if(a==='undo'){if(undo.length){data=JSON.parse(undo.pop());save();redraw();}return;}checkpoint();if(/^(business|personal)/.test(p))checkpointBills(p.split('.')[0]);if(a==='add'){if(p==='pipeline')data[p].push({client:'',project:'',milestone:'',amount:'',include:false,status:'',action:'',days:'',date:''});else if(['business','personal'].includes(p))data[p].push({day:'',auto:false,category:billView(p).categories.find(cat=>cat!=='__uncategorized__')||'',vendor:'',amount:'',late:'',lateOn:false,now:'',nowOn:true,paid:false,bridge:'',bridgeOn:false});else{const row={name:'',amount:'',include:true,expenseId:crypto.randomUUID()};data[p].push(row);data.expenseOrder.push(row.expenseId);}}else{const [k,s]=p.split('.'),i=Number(s);if(a==='delete'){const [removed]=data[k].splice(i,1);if(removed?.expenseId)data.expenseOrder=data.expenseOrder.filter(id=>id!==removed.expenseId);}else{const j=i+(a==='up'?-1:1);if(j>=0&&j<data[k].length)[data[k][i],data[k][j]]=[data[k][j],data[k][i]];}}save();redraw();});
document.addEventListener('change',async e=>{if(!e.target.matches('[data-fd-import]')||!e.target.files[0])return;try{const d=validate(JSON.parse(await e.target.files[0].text()));if(!confirm('Replace this dashboard with the imported backup?'))return;checkpoint();data=d;save();redraw();}catch(err){alert('Import failed: '+err.message)}});
 
document.addEventListener('keydown',event=>{
 const cell=event.target.closest?.('td,th'),table=cell?.closest('.fd-root[data-fd-dashboard] table');
 if(!table||event.isComposing||event.ctrlKey||event.metaKey||event.altKey)return;
 const control=cell.querySelector('input,select,textarea,button'),navigation=event.target===cell;
 if(!control||event.target.closest('[data-fd-bill-grab],[data-fd-grab],[data-fd-resize]'))return;
 const focusCell=target=>{if(!target)return;target.tabIndex=-1;target.focus();target.scrollIntoView({block:'nearest',inline:'nearest'});};
 const rows=[...table.rows],row=cell.parentElement,rowIndex=rows.indexOf(row),column=cell.cellIndex;
 if(event.key==='Tab'){
  const cells=rows.flatMap(row=>[...row.cells]).filter(c=>c.querySelector('input,select,textarea,button:not([data-fd-bill-grab]):not([data-fd-grab])'));
  const target=cells[cells.indexOf(cell)+(event.shiftKey?-1:1)];if(target){event.preventDefault();focusCell(target);}return;
 }
 if(event.key==='Enter'&&event.target.matches('input:not([type=checkbox]),textarea')){event.preventDefault();focusCell(cell);return;}
 if(!navigation)return;
 if(event.key==='Enter'||event.key==='F2'){event.preventDefault();control.focus();if(control.matches('input:not([type=checkbox])'))control.select?.();return;}
 const delta={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[event.key];
 if(delta){event.preventDefault();let r=rowIndex+delta[0],c=column+delta[1];while(rows[r]&&c>=0&&c<rows[r].cells.length){const target=rows[r].cells[c];if(target.querySelector('input,select,textarea,button:not([data-fd-bill-grab]):not([data-fd-grab])')){focusCell(target);break;}r+=delta[0];c+=delta[1];}return;}
 if(event.key.length===1&&!event.shiftKey&&control.matches('input:not([type=checkbox]):not([type=date]),textarea')){event.preventDefault();control.focus();control.value=event.key;control.dispatchEvent(new Event('input',{bubbles:true}));}
},true);
 
function reorderBills(kind,from,to){
 const rows=visibleBills(kind),start=rows.findIndex(x=>x.i===from),end=rows.findIndex(x=>x.i===to);if(start<0||end<0||start===end)return from;
 checkpoint();checkpointBills(kind);const all=allBillRows(),slots=rows.map(x=>x.i).sort((a,b)=>a-b),ordered=rows.map(x=>x.r.billId);
 ordered.splice(end,0,ordered.splice(start,1)[0]);const ids=all.map(x=>x.r.billId);slots.forEach((slot,i)=>ids[slot]=ordered[i]);data.billOrder=ids;
 billView(kind).sort='';saveView();save();redraw();return slots[end];
}
let billDrag=null,columnDrag=null;
function clearBillDrag(){document.querySelectorAll('.fd-bill-dragging,.fd-bill-drop').forEach(el=>el.classList.remove('fd-bill-dragging','fd-bill-drop'));billDrag=null;}
function sizeBillColumn(table,key,width){
 const cols=[...table.querySelectorAll('col')],cells=[...table.tHead.rows[0].cells],widths=cells.map(c=>c.getBoundingClientRect().width),index=cols.findIndex(c=>c.classList.contains('fd-col-'+key)),total=widths.reduce((a,b)=>a+b,0);
 const minima=cols.map((c,i)=>Math.max(billColumnMin(c.className.replace('fd-col-','')),i===cols.length-1?64:0));
 const others=cols.map((_,i)=>i).filter(i=>i!==index).sort((a,b)=>((a-index+cols.length)%cols.length)-((b-index+cols.length)%cols.length));
 let delta=Math.max(minima[index],width)-widths[index];
 if(delta>0){delta=Math.min(delta,others.reduce((n,i)=>n+Math.max(0,widths[i]-minima[i]),0));let left=delta;for(const i of others){const take=Math.min(left,Math.max(0,widths[i]-minima[i]));widths[i]-=take;left-=take;}}
 else if(others.length)widths[others[0]]-=delta;else delta=0;
 widths[index]+=delta;cols.forEach((col,i)=>col.style.width=(widths[i]/total*100)+'%');
 table.style.width='100%';table.style.minWidth=minima.reduce((a,b)=>a+b,0)+'px';
 table.querySelector('[data-fd-resize="'+key+'"]').setAttribute('aria-valuenow',Math.round(widths[index]));
}
function saveBillColumnWidths(table,kind){const v=billView(kind);v.widths||={};[...table.querySelectorAll('col')].forEach((col,i)=>v.widths[col.className.replace('fd-col-','')]=table.tHead.rows[0].cells[i].getBoundingClientRect().width);saveView();}
document.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 const resize=e.target.closest('[data-fd-resize]'),grab=e.target.closest('[data-fd-bill-grab]');
 if(!resize&&!grab)return;e.preventDefault();e.stopPropagation();const handle=resize||grab;handle.setPointerCapture(e.pointerId);
 if(resize){
  const table=resize.closest('table'),cols=[...table.querySelectorAll('col')],cells=[...table.tHead.rows[0].cells];
  
  columnDrag={id:e.pointerId,kind:resize.dataset.kind,key:resize.dataset.fdResize,x:e.clientX,width:resize.parentElement.getBoundingClientRect().width,table};
  table.classList.add('fd-resizing');
 }else{const [kind,index]=grab.dataset.fdBillGrab.split('.');billDrag={id:e.pointerId,kind,from:Number(index),to:Number(index),table:grab.closest('table'),root:grab.closest('.fd-root')};grab.closest('tr').classList.add('fd-bill-dragging');}
});
document.addEventListener('pointermove',e=>{
 if(columnDrag&&e.pointerId===columnDrag.id){e.preventDefault();sizeBillColumn(columnDrag.table,columnDrag.key,Math.max(billColumnMin(columnDrag.key),Math.min(900,columnDrag.width+e.clientX-columnDrag.x)));return;}
 if(!billDrag||e.pointerId!==billDrag.id)return;e.preventDefault();
 const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-fd-bill]');
 document.querySelectorAll('.fd-bill-drop').forEach(el=>el.classList.remove('fd-bill-drop'));billDrag.to=billDrag.from;
 if(row&&row.closest('table')===billDrag.table){billDrag.to=Number(row.dataset.fdOrder);row.classList.add('fd-bill-drop');}
 const scroll=billDrag.root.querySelector('.fd-scroll'),r=scroll.getBoundingClientRect();
 if(e.clientY>r.bottom-45)scroll.scrollTop+=14;else if(e.clientY<r.top+65)scroll.scrollTop-=14;
},{passive:false});
document.addEventListener('pointerup',e=>{
 if(columnDrag&&e.pointerId===columnDrag.id){const {table,kind}=columnDrag;saveBillColumnWidths(table,kind);table.classList.remove('fd-resizing');columnDrag=null;saveView();}
 if(billDrag&&e.pointerId===billDrag.id){const {kind,from,to,root}=billDrag;clearBillDrag();const moved=reorderBills(kind,from,to);root.querySelector('[data-fd-bill-grab="'+kind+'.'+moved+'"]')?.focus({preventScroll:true});}
});
document.addEventListener('pointercancel',()=>{clearBillDrag();if(columnDrag){columnDrag.table.classList.remove('fd-resizing');columnDrag=null;redraw();}});
document.addEventListener('keydown',e=>{
 const grab=e.target.closest('[data-fd-bill-grab]'),resize=e.target.closest('[data-fd-resize]');
 if(grab&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();const [kind,index]=grab.dataset.fdBillGrab.split('.'),from=Number(index),rows=visibleBills(kind),pos=rows.findIndex(x=>x.i===from),target=rows[pos+(e.key==='ArrowUp'?-1:1)],root=grab.closest('.fd-root');if(target){const moved=reorderBills(kind,from,target.i);root.querySelector('[data-fd-bill-grab="'+kind+'.'+moved+'"]')?.focus({preventScroll:true});}}
 if(resize&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();const kind=resize.dataset.kind,key=resize.dataset.fdResize,table=resize.closest('table');sizeBillColumn(table,key,resize.parentElement.getBoundingClientRect().width+(e.key==='ArrowLeft'?-10:10));saveBillColumnWidths(table,kind);}
});
let rowDrag=null;
function reorderPipeline(from,to){if(from===to||to<0||to>=data.pipeline.length)return;checkpoint();const [row]=data.pipeline.splice(from,1);data.pipeline.splice(to,0,row);save();redraw();}
function reorderPayroll(from,to){if(from===to||to<0||to>=data.employees.length)return from;checkpoint();const [row]=data.employees.splice(from,1);data.employees.splice(to,0,row);save();redraw();return to;}
let payrollRowDrag=null;
document.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-fd-payroll-grab]');if(!h||e.button!==0)return;e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);payrollRowDrag={id:e.pointerId,from:Number(h.dataset.fdPayrollGrab),to:Number(h.dataset.fdPayrollGrab),root:h.closest('.fd-root')};h.closest('tr').classList.add('fd-bill-dragging');});
document.addEventListener('pointermove',e=>{const d=payrollRowDrag;if(!d||e.pointerId!==d.id)return;e.preventDefault();const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-fd-payroll-row]');document.querySelectorAll('.fd-bill-drop').forEach(el=>el.classList.remove('fd-bill-drop'));if(row&&row.closest('.fd-root')===d.root){d.to=Number(row.dataset.fdPayrollRow);row.classList.add('fd-bill-drop');}},{passive:false});
function clearPayrollDrag(){document.querySelectorAll('.fd-bill-dragging,.fd-bill-drop').forEach(el=>el.classList.remove('fd-bill-dragging','fd-bill-drop'));payrollRowDrag=null;}
document.addEventListener('pointerup',e=>{const d=payrollRowDrag;if(!d||e.pointerId!==d.id)return;const {from,to,root}=d;clearPayrollDrag();const moved=reorderPayroll(from,to);root.querySelector('[data-fd-payroll-grab="'+moved+'"]')?.focus({preventScroll:true});});
document.addEventListener('pointercancel',clearPayrollDrag);
document.addEventListener('keydown',e=>{const h=e.target.closest('[data-fd-payroll-grab]');if(!h||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const from=Number(h.dataset.fdPayrollGrab),to=from+(e.key==='ArrowUp'?-1:1),root=h.closest('.fd-root'),moved=reorderPayroll(from,to);root.querySelector('[data-fd-payroll-grab="'+moved+'"]')?.focus({preventScroll:true});});
function reorderExpenses(fromId,toId){const order=data.expenseOrder||[];const from=order.indexOf(fromId),to=order.indexOf(toId);if(from<0||to<0||from===to)return fromId;checkpoint();order.splice(to,0,order.splice(from,1)[0]);data.expenseOrder=order;save();redraw();return fromId;}
let expenseRowDrag=null;
document.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-fd-expense-grab]');if(!h||e.button!==0)return;const id=h.dataset.fdExpenseGrab;if(!data.expenseOrder?.includes(id))return;e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);expenseRowDrag={id:e.pointerId,from:id,to:id,root:h.closest('.fd-root'),table:h.closest('table')};h.closest('tr').classList.add('fd-bill-dragging');});
document.addEventListener('pointermove',e=>{const d=expenseRowDrag;if(!d||e.pointerId!==d.id)return;e.preventDefault();const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-fd-expense-id]');document.querySelectorAll('.fd-bill-drop').forEach(el=>el.classList.remove('fd-bill-drop'));if(row&&row.closest('table')===d.table){d.to=row.dataset.fdExpenseId;row.classList.add('fd-bill-drop');}const scroll=d.root.querySelector('.fd-scroll'),r=scroll.getBoundingClientRect();if(e.clientY>r.bottom-45)scroll.scrollTop+=14;else if(e.clientY<r.top+65)scroll.scrollTop-=14;},{passive:false});
function clearExpenseDrag(){document.querySelectorAll('.fd-bill-dragging,.fd-bill-drop').forEach(e=>e.classList.remove('fd-bill-dragging','fd-bill-drop'));expenseRowDrag=null;}
document.addEventListener('pointerup',e=>{const d=expenseRowDrag;if(!d||e.pointerId!==d.id)return;const {from,to,root}=d;clearExpenseDrag();reorderExpenses(from,to);root.querySelector('[data-fd-expense-grab="'+from+'"]')?.focus({preventScroll:true});});
document.addEventListener('pointercancel',clearExpenseDrag);
document.addEventListener('keydown',e=>{const h=e.target.closest('[data-fd-expense-grab]');if(!h||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const id=h.dataset.fdExpenseGrab,order=data.expenseOrder||[],from=order.indexOf(id),to=from+(e.key==='ArrowUp'?-1:1);if(to<0||to>=order.length)return;const target=order[to];reorderExpenses(id,target);h.closest('.fd-root')?.querySelector('[data-fd-expense-grab="'+id+'"]')?.focus({preventScroll:true});});

function clearRowDrag(){document.querySelectorAll('.fd-dragging,.fd-drop-target').forEach(e=>e.classList.remove('fd-dragging','fd-drop-target'));rowDrag=null;}
document.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-fd-grab]');if(!h||e.button!==0)return;e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);rowDrag={id:e.pointerId,from:Number(h.dataset.fdGrab),to:Number(h.dataset.fdGrab),root:h.closest('.fd-root')};h.closest('tr').classList.add('fd-dragging');});
document.addEventListener('pointermove',e=>{if(!rowDrag||e.pointerId!==rowDrag.id)return;e.preventDefault();const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-fd-pipeline-row]');document.querySelectorAll('.fd-drop-target').forEach(el=>el.classList.remove('fd-drop-target'));if(row&&row.closest('.fd-root')===rowDrag.root){rowDrag.to=Number(row.dataset.fdPipelineRow);row.classList.add('fd-drop-target');}const scroll=rowDrag.root.querySelector('.fd-scroll'),r=scroll.getBoundingClientRect();if(e.clientY>r.bottom-45)scroll.scrollTop+=14;else if(e.clientY<r.top+65)scroll.scrollTop-=14;},{passive:false});
document.addEventListener('pointerup',e=>{if(!rowDrag||e.pointerId!==rowDrag.id)return;const {from,to}=rowDrag;clearRowDrag();reorderPipeline(from,to);});
document.addEventListener('pointercancel',clearRowDrag);
document.addEventListener('keydown',e=>{const h=e.target.closest('[data-fd-grab]');if(!h||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const from=Number(h.dataset.fdGrab),to=from+(e.key==='ArrowUp'?-1:1),root=h.closest('.fd-root');reorderPipeline(from,to);root.querySelector('[data-fd-grab="'+Math.max(0,Math.min(to,data.pipeline.length-1))+'"]')?.focus();});
function openingWidth(widget){
 const keys=['grab','number','vendor','category','auto','day','amount','now','pay','paid','nowOn','delete'];
 let width=keys.reduce((sum,key)=>sum+billColumnWidth('bills',key),0);
 let el=widget.querySelector('.fd-bill-table')?.parentElement;
 if(el?.clientWidth>0)return Math.ceil(width+widget.offsetWidth-el.clientWidth)+2;
 while(el&&el!==widget.parentElement){const style=getComputedStyle(el);width+=['paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((sum,key)=>sum+(parseFloat(style[key])||0),0);if(el.matches('.fd-scroll'))width+=Math.max(0,el.offsetWidth-el.clientWidth-(parseFloat(style.borderLeftWidth)||0)-(parseFloat(style.borderRightWidth)||0));el=el.parentElement;}
 return Math.ceil(width)+2;
}
return {render,overview,scheduledCheck,calc,fresh,save,refresh,refreshCheck,syncSectionNav,openSection,openingWidth,prepare(value){return validate(JSON.parse(JSON.stringify(value)));},replace(value,persist=true){const next=validate(JSON.parse(JSON.stringify(value)));undo=[];billHistory={bills:{undo:[],redo:[]}};if(persist)saveBillHistory();data=next;if(persist)save();redraw();},get data(){return data}};
})();
contentRenderers.financialdashboard=()=>{const el=makeWidget('fd-root',FD.render());el.dataset.fdDashboard='true';applyFDColors(el);requestAnimationFrame(()=>{FD.refresh();const widget=el.closest('.widget');if(widget?._applyLocalValue&&!localStorage.getItem('hub-financial-opening-v2-'+widget.id)){const geometry=financialOpeningGeometry();for(const [key,value] of Object.entries(geometry))widget._applyLocalValue('--widget-'+key,value,true);localStorage.setItem('hub-financial-opening-v2-'+widget.id,'true');syncWidgetDesktopPresentation(widget);}const initial=el.dataset.fdStart||'bills';let opened=FD.openSection(el,initial);if(widget){syncFDEdge(widget);const observer=new ResizeObserver(()=>{syncFDEdge(widget);if(!opened)opened=FD.openSection(el,initial);});observer.observe(widget);const header=widget.querySelector('.widget-window-header');if(header)observer.observe(header);}});return el;};
window.GetHubProjectChecks=projectId=>FD.data.pipeline.filter(row=>row.project_id===projectId).map(row=>({...row}));
window.addEventListener('DOMContentLoaded',()=>{if(window.HubAutoSeedFinance===true&&!currentWidgets().some(w=>w.dataset.contentType==='financialdashboard'))createWidgetAt('financialdashboard',innerWidth/2,innerHeight/2);});

 
function applyFDColors(root){for(const key of [...root.style])if(key.startsWith('--fd-c-')||key.startsWith('--fd-s-'))root.style.removeProperty(key);root.dataset.fdLabels='true';root.dataset.fdFancy='false';}
function syncFDEdge(widget){const header=widget.querySelector('.widget-window-header');const height=header?Math.max(0,header.getBoundingClientRect().bottom-widget.getBoundingClientRect().top):0;widget.style.setProperty('--fd-header-height',height+'px');const root=widget.querySelector('.fd-root'),section=root?.querySelector('.fd-section>summary');if(section)root.style.setProperty('--fd-control-right',(root.getBoundingClientRect().right-section.getBoundingClientRect().right+12)+'px');}

 
(()=>{
 let drag=null;
 const handles='[data-fd-bill-grab],[data-fd-grab],[data-fd-expense-grab],[data-fd-payroll-grab],[data-project-grab],[data-client-grab],[data-lead-drag],[data-pipeline-grab]';
 function sourceFor(handle){
  if(handle.matches('[data-project-grab]'))return handle.closest('.ops-project-slot-row')?.querySelector('summary,article');
  if(handle.matches('[data-client-grab]'))return handle.closest('summary');
  if(handle.matches('[data-lead-drag]'))return handle;
  return handle.closest('tr');
 }
 function finish(){if(!drag)return;drag.source.classList.remove('hub-row-drag-source');drag.ghost?.remove();drag=null;document.body.classList.remove('hub-row-dragging');}
 function makeGhost(source,box){
  const clone=source.cloneNode(true),originals=[source,...source.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
  originals.forEach((original,i)=>{const copy=copies[i],style=getComputedStyle(original);for(const name of style)copy.style.setProperty(name,style.getPropertyValue(name));for(const attr of [...copy.attributes])if(['id','name','for','tabindex','href'].includes(attr.name)||attr.name.startsWith('data-')||attr.name.startsWith('on'))copy.removeAttribute(attr.name);copy.style.setProperty('pointer-events','none','important');copy.style.animation='none';copy.style.transition='none';if(original.matches('input,textarea,select'))copy.value=original.value;if(original.matches('input'))copy.checked=original.checked;});
  Object.assign(clone.style,{margin:'0',width:box.width+'px',height:box.height+'px',transform:'none',opacity:'1'});
  const ghost=document.createElement('div');ghost.className='hub-row-drag-preview';ghost.setAttribute('aria-hidden','true');ghost.inert=true;Object.assign(ghost.style,{width:box.width+'px',height:box.height+'px'});
  if(source.tagName==='TR'){const table=document.createElement('table'),body=document.createElement('tbody');Object.assign(table.style,{borderCollapse:getComputedStyle(source.closest('table')).borderCollapse,borderSpacing:'0',tableLayout:'fixed',width:box.width+'px'});[...source.cells].forEach((cell,i)=>{clone.cells[i].style.width=cell.getBoundingClientRect().width+'px';clone.cells[i].style.minWidth=cell.getBoundingClientRect().width+'px';});body.append(clone);table.append(body);ghost.append(table);}else ghost.append(clone);
  document.body.append(ghost);return ghost;
 }
 addEventListener('pointerdown',event=>{if(event.button!==0)return;const handle=event.target.closest(handles);if(!handle)return;finish();const source=sourceFor(handle);if(source)drag={source,pointer:event.pointerId,x:event.clientX,y:event.clientY,box:source.getBoundingClientRect(),ghost:null,native:false};},true);
 addEventListener('pointermove',event=>{const d=drag;if(!d||d.native||d.pointer!==event.pointerId)return;if(!d.source.isConnected){finish();return;}if(!d.ghost&&Math.hypot(event.clientX-d.x,event.clientY-d.y)<4)return;if(!d.ghost){d.ghost=makeGhost(d.source,d.box);d.source.classList.add('hub-row-drag-source');document.body.classList.add('hub-row-dragging');}d.ghost.style.transform=`translate3d(${d.box.left+event.clientX-d.x}px,${d.box.top+event.clientY-d.y}px,0)`;},true);
  
 addEventListener('dragstart',event=>{const handle=event.target.closest('[data-header="row"],.todo-item,[data-project-row],tr[draggable="true"]');if(!handle||!event.dataTransfer)return;finish();const source=handle.matches('[data-header="row"]')?handle.closest('tr'):handle,box=source.getBoundingClientRect(),ghost=makeGhost(source,box);ghost.style.transform=`translate3d(${box.left}px,${box.top}px,0)`;event.dataTransfer.setDragImage(ghost,Math.max(0,event.clientX-box.left),Math.max(0,event.clientY-box.top));drag={source,ghost,native:true};requestAnimationFrame(()=>{if(drag?.ghost===ghost){ghost.style.transform='translate3d(-20000px,-20000px,0)';source.classList.add('hub-row-drag-source');}});},true);
 addEventListener('pointerup',event=>{if(drag&&!drag.native&&drag.pointer===event.pointerId)finish();},true);
 for(const name of ['pointercancel','dragend','drop','blur'])addEventListener(name,finish,true);
 addEventListener('keydown',event=>{if(event.key==='Escape')finish();},true);
})();



    

    const performanceTelemetry = (() => {
      

      const subscribers = new Set();
      

      let startedAt = performance.now();
      

      let startedISO = new Date().toISOString();
      

      const frameTimes = [];
      

      const longTasks = [];
      

      const interactions = [];
      

      const integrationTimings = [];
      

      const samples = [];
      

      let droppedFrames = 0;
      

      let lastFrame = 0;
      

      let animationFrame = 0;
      

      let sampleTimer = 0;
      

      let lastLoggedAt = 0;
      

      let lastDomCountAt = -Infinity;
      

      let cachedDomElements = 0;
      

      let longTaskObserver = null;
      

      let interactionObserver = null;

      

      const percentile = (values, value) => {
        if (!values.length) return null;
        

        const sorted = [...values].sort((a, b) => a - b);
        return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * value) - 1)];
      };
      

      const round = (value, digits = 1) => value == null ? null : Number(value.toFixed(digits));
      

      const bytesLabel = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
      

      const elapsedLabel = milliseconds => {
        

        const total = Math.floor(milliseconds / 1000);
        return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
      };

      

      function frame(now) {
        if (lastFrame) {
          

          const duration = now - lastFrame;
          if (document.hidden || duration > 1000) {
            lastFrame = now;
            animationFrame = requestAnimationFrame(frame);
            return;
          }
          frameTimes.push({ time: now, duration });
          while (frameTimes.length && frameTimes[0].time < now - 10000) frameTimes.shift();
          if (duration > 25) droppedFrames += Math.max(1, Math.round(duration / 16.667) - 1);
        }
        lastFrame = now;
        animationFrame = requestAnimationFrame(frame);
      }

      

      function observe() {
        

        const supported = PerformanceObserver.supportedEntryTypes || [];
        if (supported.includes('longtask')) {
          longTaskObserver = new PerformanceObserver(list => {
            list.getEntries().forEach(entry => {
              if (entry.startTime < startedAt) return;
              longTasks.push({ time: entry.startTime + entry.duration, startTime: round(entry.startTime - startedAt), duration: round(entry.duration) });
            });
          });
          longTaskObserver.observe({ type: 'longtask' });
        }
        if (supported.includes('event')) {
          interactionObserver = new PerformanceObserver(list => {
            list.getEntries().forEach(entry => {
              if (!entry.interactionId) return;
              if (entry.startTime < startedAt) return;
              interactions.push({ time: entry.startTime + entry.duration, name: entry.name, duration: round(entry.duration), interactionId: entry.interactionId });
            });
          });
          try { interactionObserver.observe({ type: 'event', durationThreshold: 16 }); } catch {}
        }
      }

      

      function snapshot() {
        

        const now = performance.now();
        if (now - lastDomCountAt >= 5000) {
          cachedDomElements = document.getElementsByTagName('*').length;
          lastDomCountAt = now;
        }
        

        const recentFrames = frameTimes.filter(item => item.time >= now - 1000).map(item => item.duration);
        

        const recentLongTasks = longTasks.filter(item => item.time >= now - 10000);
        

        const recentInteractions = interactions.filter(item => item.time >= now - 60000).map(item => item.duration);
        

        const avgFrame = recentFrames.length ? recentFrames.reduce((sum, value) => sum + value, 0) / recentFrames.length : null;
        

        const resources = performance.getEntriesByType('resource');
        

        const transferred = resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
        

        const navigation = performance.getEntriesByType('navigation')[0];
        

        const widgets = currentWidgets();
        

        const visibleWidgets = widgets.filter(widget => !widget.hidden).length;
        

        const photoTimers = widgets.filter(widget => widget._photoTimer).length;
        

        const heap = performance.memory ? {
          usedMB: round(performance.memory.usedJSHeapSize / 1048576),
          totalMB: round(performance.memory.totalJSHeapSize / 1048576),
          limitMB: round(performance.memory.jsHeapSizeLimit / 1048576)
        } : null;
        

        const data = {
          timestamp: new Date().toISOString(),
          elapsedMs: Math.round(now - startedAt),
          fps: avgFrame ? round(1000 / avgFrame) : null,
          frameAverageMs: round(avgFrame),
          frameP95Ms: round(percentile(recentFrames, .95)),
          frameMaxMs: round(recentFrames.length ? Math.max(...recentFrames) : null),
          droppedFrames,
          longTaskCount: longTasks.length,
          longTaskCountLast10s: recentLongTasks.length,
          blockedMsLast10s: round(recentLongTasks.reduce((sum, item) => sum + item.duration, 0)),
          blockedPercentLast10s: round(recentLongTasks.reduce((sum, item) => sum + item.duration, 0) / 100),
          interactionP95Ms: round(percentile(recentInteractions, .95)),
          interactionMaxMs: round(recentInteractions.length ? Math.max(...recentInteractions) : null),
          domElements: cachedDomElements,
          heap,
          widgets: { visible: visibleWidgets, total: widgets.length, minimized: widgets.length - visibleWidgets },
          resources: { count: resources.length, transferredBytes: transferred },
          pageLoadMs: navigation?.loadEventEnd ? round(navigation.loadEventEnd - navigation.startTime) : null,
          domContentLoadedMs: navigation?.domContentLoadedEventEnd ? round(navigation.domContentLoadedEventEnd - navigation.startTime) : null,
          knownTimers: 1 + photoTimers + (subscribers.size ? 1 : 0),
          activePhotoSlideshows: photoTimers,
          integrationTimings: integrationTimings.length
        };
        data.lowMotionTest = document.body.classList.contains('performance-low-motion');
        data.appEffects = !document.body.classList.contains('performance-app-fx-off');
        data.status = data.fps != null && data.fps < 45 || data.frameP95Ms != null && data.frameP95Ms > 33 || data.blockedPercentLast10s > 10 ? 'Critical'
          : data.fps != null && data.fps < 55 || data.frameP95Ms != null && data.frameP95Ms > 20 || data.blockedPercentLast10s > 3 ? 'Watch'
          : 'Healthy';
        return data;
      }

      

      function render(widget, data) {
        if (!widget.isConnected || widget.hidden) return;
        

        const root = widget.querySelector('.performance-widget');
        if (!root) return;
        

        const set = (name, value) => { const target = root.querySelector(`[data-perf="${name}"]`); if (target) target.textContent = value; };
        

        const setGauge = (name, value, max) => {
          

          const gauge = root.querySelector(`[data-performance-gauge="${name}"]`);
          if (!gauge) return;
          

          const numeric = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
          

          const prior = Number.parseFloat(gauge.dataset.smoothValue);
          

          const smooth = Number.isFinite(prior) ? prior + (numeric - prior) * 0.18 : numeric;
          gauge.dataset.smoothValue = String(smooth);
          

          const angle = -120 + (smooth / max) * 240;
          gauge.style.setProperty('--gauge-angle', `${angle}deg`);
          gauge.setAttribute('aria-valuemin', '0');
          gauge.setAttribute('aria-valuemax', String(max));
          gauge.setAttribute('aria-valuenow', Number.isFinite(value) ? String(value) : '0');
        };
        

        const setMini = (name, value, max) => {
          

          const mini = root.querySelector(`[data-mini="${name}"]`);
          if (!mini) return;
          

          const numeric = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
          mini.style.setProperty('--mini-level', `${Math.max(3, numeric / Math.max(1, max) * 240)}deg`);
        };
        set('fps', data.fps == null ? '--' : data.fps);
        set('frameP95', data.frameP95Ms == null ? '--' : data.frameP95Ms);
        set('dropped', data.droppedFrames.toLocaleString());
        set('longTasks', data.longTaskCount.toLocaleString());
        set('blocked', `${data.blockedPercentLast10s}%`);
        set('interaction', data.interactionP95Ms == null ? '--' : data.interactionP95Ms);
        set('dom', data.domElements.toLocaleString());
        set('heap', data.heap ? `${data.heap.usedMB} MB` : 'N/A');
        set('widgets', `${data.widgets.visible} / ${data.widgets.total}`);
        set('resources', data.resources.count.toLocaleString());
        set('load', data.pageLoadMs == null ? '--' : `${data.pageLoadMs} ms`);
        set('timers', data.knownTimers);
        setGauge('fps', data.fps, 240);
        setGauge('frame', data.frameP95Ms, 36);
        setGauge('interaction', data.interactionP95Ms, 300);
        setMini('dropped', data.droppedFrames, 300);
        setMini('longTasks', data.longTaskCount, 20);
        setMini('blocked', data.blockedPercentLast10s, 20);
        setMini('dom', data.domElements, 5000);
        setMini('heap', data.heap?.usedMB ?? 0, Math.max(32, data.heap?.totalMB ?? 32));
        setMini('widgets', data.widgets.visible, Math.max(1, data.widgets.total));
        setMini('load', data.pageLoadMs ?? 0, 1500);
        setMini('timers', data.knownTimers, 12);
        

        const score = root.querySelector('.performance-score');
        

        const statusColor = data.status === 'Critical' ? '#ff7f89' : data.status === 'Watch' ? '#ffcf71' : '#75edd2';
        root.style.setProperty('--perf-status', statusColor);
        if (score) {
          score.textContent = data.status;
          score.style.setProperty('--perf-status', statusColor);
        }
        

        const chart = root.querySelector('.performance-chart');
        if (!chart) return;
        

        let svg = chart.querySelector('svg');
        if (!svg) {
          svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('viewBox', '0 0 100 100');
          svg.setAttribute('preserveAspectRatio', 'none');
          svg.innerHTML = '<path class="performance-wave-fill"></path><path class="performance-wave-line"></path>';
          chart.appendChild(svg);
        }
        

        let history = frameTimes.slice(-72);
        if (history.length < 18) {
          

          const fill = Array.from({ length: 18 - history.length }, () => ({ duration: 7.2 }));
          history = fill.concat(history);
        }
        

        const phase = data.elapsedMs / 520;
        

        const points = history.map((item, index) => {
          

          const x = history.length < 2 ? 0 : index / (history.length - 1) * 100;
          

          const actual = Math.max(0, Number(item.duration) - 5.5);
          

          const idleWave = 5.5
            + Math.abs(Math.sin(index * 1.18 + phase)) * 4.4
            + Math.abs(Math.sin(index * .43 + phase * .72)) * 3.2;
          

          const bump1 = Math.max(0, 11 - Math.abs(((index - (phase * 3.4)) % 23 + 23) % 23 - 11.5) * 3.5);
          

          const bump2 = Math.max(0, 8 - Math.abs(((index - (phase * 2.2 + 8)) % 17 + 17) % 17 - 8.5) * 3.1);
          

          const bump3 = Math.max(0, 6 - Math.abs(((index - (phase * 1.6 + 3)) % 13 + 13) % 13 - 6.5) * 2.8);
          

          const spike = Math.min(72, actual * 4.5);
          

          const amplitude = Math.min(78, idleWave + bump1 + bump2 + bump3 + spike);
          

          const y = 88 - amplitude;
          return [x, y];
        });
        

        const smoothPath = pts => {
          if (!pts.length) return '';
          if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
          

          let d = `M ${pts[0][0]} ${pts[0][1]}`;
          for (let i = 1; i < pts.length - 1; i++) {
            

            const mx = (pts[i][0] + pts[i + 1][0]) / 2;
            

            const my = (pts[i][1] + pts[i + 1][1]) / 2;
            d += ` Q ${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
          }
          

          const last = pts[pts.length - 1];
          d += ` T ${last[0]} ${last[1]}`;
          return d;
        };
        

        const previous = Array.isArray(chart._perfWavePoints) && chart._perfWavePoints.length === points.length ? chart._perfWavePoints : points.map(point => [...point]);
        

        const started = performance.now();
        

        const duration = 920;
        cancelAnimationFrame(chart._perfWaveRaf || 0);
        

        const animateWave = now => {
          

          const t = Math.min(1, (now - started) / duration);
          

          const eased = t * t * (3 - 2 * t);
          

          const tweened = points.map((point, index) => [point[0], previous[index][1] + (point[1] - previous[index][1]) * eased]);
          

          const linePath = smoothPath(tweened);
          

          const fillPath = tweened.length ? `${linePath} L 100 96 L 0 96 Z` : '';
          svg.querySelector('.performance-wave-line').setAttribute('d', linePath);
          svg.querySelector('.performance-wave-fill').setAttribute('d', fillPath);
          if (t < 1) chart._perfWaveRaf = requestAnimationFrame(animateWave);
          else { chart._perfWavePoints = points.map(point => [...point]); chart._perfWaveRaf = 0; }
        };
        chart._perfWaveRaf = requestAnimationFrame(animateWave);
      }

      

      function tick() {
        if (document.hidden) return;
        

        const data = snapshot();
        subscribers.forEach(widget => render(widget, data));
        if (performance.now() - lastLoggedAt >= 2000) {
          samples.push(data);
          if (samples.length > 10800) samples.shift();
          lastLoggedAt = performance.now();
        }
      }

      

      function start() {
        if (sampleTimer) return;
        observe();
        lastFrame = 0;
        animationFrame = requestAnimationFrame(frame);
        sampleTimer = setInterval(tick, 1000);
        tick();
      }
      

      function stop() {
        if (subscribers.size) return;
        clearInterval(sampleTimer); sampleTimer = 0;
        cancelAnimationFrame(animationFrame); animationFrame = 0;
        longTaskObserver?.disconnect(); longTaskObserver = null;
        interactionObserver?.disconnect(); interactionObserver = null;
      }
      

      function reset() {
        samples.length = 0; longTasks.length = 0; interactions.length = 0; integrationTimings.length = 0; frameTimes.length = 0;
        droppedFrames = 0; lastLoggedAt = 0; lastFrame = 0; lastDomCountAt = -Infinity;
        startedAt = performance.now();
        startedISO = new Date().toISOString();
        tick();
      }
      

      function download(format) {
        

        const ending = new Date().toISOString().replace(/[:.]/g, '-');
        

        const summary = snapshot();
        

        let body, type, extension;
        if (format === 'csv') {
          

          const headers = ['timestamp','elapsedMs','status','appEffects','lowMotionTest','fps','frameAverageMs','frameP95Ms','frameMaxMs','droppedFrames','longTaskCount','longTaskCountLast10s','blockedMsLast10s','blockedPercentLast10s','interactionP95Ms','interactionMaxMs','domElements','heapUsedMB','heapTotalMB','widgetsVisible','widgetsTotal','widgetsMinimized','resourceCount','transferredBytes','pageLoadMs','domContentLoadedMs','knownTimers','activePhotoSlideshows'];
          body = [headers.join(','), ...samples.map(row => headers.map(key => {
            

            const values = { ...row, heapUsedMB: row.heap?.usedMB ?? '', heapTotalMB: row.heap?.totalMB ?? '', widgetsVisible: row.widgets.visible, widgetsTotal: row.widgets.total, widgetsMinimized: row.widgets.minimized, resourceCount: row.resources.count, transferredBytes: row.resources.transferredBytes };
            return JSON.stringify(values[key] ?? '');
          }).join(','))].join('\n');
          type = 'text/csv'; extension = 'csv';
        } else {
          body = JSON.stringify({ schemaVersion: 1, sessionStarted: startedISO, exportedAt: new Date().toISOString(), sampleIntervalMs: 2000, summary, samples, longTasks, interactions, integrationTimings, limitations: ['CPU and GPU utilization require browser or operating-system tooling.', 'Complete event-listener enumeration is not exposed by standard webpage APIs.', 'JavaScript heap is Chromium-specific and may be unavailable.'] }, null, 2);
          type = 'application/json'; extension = 'json';
        }
        

        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([body], { type }));
        link.download = `Performance Log ${ending}.${extension}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
      

      async function measureAsync(label, operation) {
        

        const start = performance.now();
        try { return await (typeof operation === 'function' ? operation() : operation); }
        finally { integrationTimings.push({ label, timestamp: new Date().toISOString(), durationMs: round(performance.now() - start) }); }
      }
      

      function attach(widget) {
        subscribers.add(widget); start(); tick();
        return () => { subscribers.delete(widget); stop(); };
      }
      return { attach, reset, download, snapshot, measureAsync, mark: label => performance.mark(label) };
    })();
    window.hubPerformance = performanceTelemetry;

    

    function initializePerformance(widget) {
      widget._destroyPerformance?.();
      widget._destroyPerformance = performanceTelemetry.attach(widget);
      

      const root = widget.querySelector('.performance-widget');
      

      root?.querySelectorAll('[data-performance-export]').forEach(button => button.onclick = event => {
        event.stopPropagation();
        performanceTelemetry.download(button.dataset.performanceExport);
      });

      

      const defaults = { fps: '#69efd0', frame: '#67c7ff', interaction: '#a88bff' };
      

      const colorKey = name => `hub-widget-app-${widget.id}-performance-${name}Color`;
      

      const colors = {
        fps: localStorage.getItem(colorKey('fps')) || defaults.fps,
        frame: localStorage.getItem(colorKey('frame')) || defaults.frame,
        interaction: localStorage.getItem(colorKey('interaction')) || defaults.interaction
      };
      root?.style.setProperty('--perf-fps', colors.fps);
      root?.style.setProperty('--perf-frame', colors.frame);
      root?.style.setProperty('--perf-interaction', colors.interaction);

      

      const gauges = [...(root?.querySelectorAll('.performance-gauge') || [])];
      

      let gaugeIndex = Math.max(0, gauges.findIndex(gauge => gauge.classList.contains('is-active')));
      

      let gaugeAnimating = false;
      

      const selectGauge = (nextIndex, direction = 1) => {
        if (!gauges.length || gaugeAnimating) return;
        

        const previousIndex = gaugeIndex;
        

        const resolvedIndex = (nextIndex + gauges.length) % gauges.length;
        if (resolvedIndex === previousIndex) return;
        

        const outgoing = gauges[previousIndex];
        

        const incoming = gauges[resolvedIndex];
        if (!outgoing || !incoming) return;

        

        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        

        const travel = direction > 0 ? 72 : -72;
        gauges.forEach(gauge => {
          gauge.getAnimations?.().forEach(animation => animation.cancel());
          gauge.classList.remove('slide-out-left','slide-out-right','slide-in-left','slide-in-right');
        });

        incoming.classList.add('is-active');
        incoming.style.zIndex = '3';
        outgoing.style.zIndex = '2';
        gaugeIndex = resolvedIndex;

        if (reducedMotion || typeof outgoing.animate !== 'function') {
          outgoing.classList.remove('is-active');
          outgoing.style.zIndex = '';
          incoming.style.zIndex = '';
          return;
        }

        gaugeAnimating = true;
        

        const timing = { duration: 360, easing: 'cubic-bezier(.2,.72,.22,1)', fill: 'both' };
        try {
          

          

          const outgoingAnimation = outgoing.animate([
            { opacity: 1, translate: '0px 0px' },
            { opacity: 0, translate: `${-travel}px 0px` }
          ], timing);
          

          const incomingAnimation = incoming.animate([
            { opacity: 0, translate: `${travel}px 0px` },
            { opacity: 1, translate: '0px 0px' }
          ], timing);
          Promise.allSettled([outgoingAnimation.finished, incomingAnimation.finished]).then(() => {
            outgoing.classList.remove('is-active');
            outgoing.style.zIndex = '';
            incoming.style.zIndex = '';
            outgoingAnimation.cancel();
            incomingAnimation.cancel();
            gaugeAnimating = false;
          });
        } catch (_) {
          outgoing.classList.remove('is-active');
          outgoing.style.zIndex = '';
          incoming.style.zIndex = '';
          gaugeAnimating = false;
        }
      };
      

      root?.querySelector('.performance-gauge-nav.prev')?.addEventListener('click', event => {
        event.stopPropagation();
        selectGauge(gaugeIndex - 1, -1);
        event.currentTarget.blur();
      });
      

      root?.querySelector('.performance-gauge-nav.next')?.addEventListener('click', event => {
        event.stopPropagation();
        selectGauge(gaugeIndex + 1, 1);
        event.currentTarget.blur();
      });
    }

    

    function initializePhotos(widget) {
      

      const root = widget.querySelector('.photos-widget');
      if (!root) return;
      

      const tiles = [...root.querySelectorAll('.photo-tile')];
      

      const feature = root.querySelector('.photo-feature');
      

      const counter = root.querySelector('.photo-counter');
      

      const badge = root.querySelector('.photo-mode-badge');
      

      let selected = Math.min(Number(widget.dataset.photoIndex) || 0, tiles.length - 1);
      

      const show = index => {
        selected = (index + tiles.length) % tiles.length;
        widget.dataset.photoIndex = String(selected);
        

        const tile = tiles[selected];
        feature.style.backgroundImage = `url('${tile.dataset.photoUrl}')`;
        counter.textContent = `${selected + 1} of ${tiles.length}`;
        tiles.forEach((item, itemIndex) => item.classList.toggle('active', itemIndex === selected));
        if (widget.dataset.photoView === 'filmstrip') tile.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      };
      widget._showPhoto = show;
      widget._restartPhotoSlideshow = () => {
        clearInterval(widget._photoTimer);
        widget._photoTimer = null;
        if (widget.dataset.photoView !== 'slideshow' || widget.hidden || document.hidden) return;
        

        const seconds = Math.max(2, Number(widget.dataset.photoInterval) || 5);
        widget._photoTimer = setInterval(() => show(selected + 1), seconds * 1000);
      };
      

      root.querySelector('.photo-nav.prev').onclick = event => { event.stopPropagation(); show(selected - 1); widget._restartPhotoSlideshow(); };
      

      root.querySelector('.photo-nav.next').onclick = event => { event.stopPropagation(); show(selected + 1); widget._restartPhotoSlideshow(); };
      

      tiles.forEach((tile, index) => tile.onclick = () => show(index));
      

      const grid = root.querySelector('.photo-grid');
      

      let dragStartX = 0;
      

      let dragStartScroll = 0;
      

      let dragged = false;
      

      grid.addEventListener('pointerdown', event => {
        if (widget.dataset.photoView !== 'carousel' || event.pointerType === 'touch') return;
        dragStartX = event.clientX;
        dragStartScroll = grid.scrollLeft;
        dragged = false;
        grid.setPointerCapture(event.pointerId);
        grid.classList.add('is-scrolling');
      });
      

      grid.addEventListener('pointermove', event => {
        if (!grid.hasPointerCapture(event.pointerId)) return;
        

        const distance = event.clientX - dragStartX;
        if (Math.abs(distance) > 4) dragged = true;
        grid.scrollLeft = dragStartScroll - distance;
      });
      

      grid.addEventListener('pointerup', event => {
        if (grid.hasPointerCapture(event.pointerId)) grid.releasePointerCapture(event.pointerId);
        grid.classList.remove('is-scrolling');
      });
      

      grid.addEventListener('click', event => { if (dragged) { event.preventDefault(); event.stopPropagation(); dragged = false; } }, true);
      

      grid.addEventListener('wheel', event => {
        if (widget.dataset.photoView !== 'carousel' || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        event.preventDefault();
        grid.scrollLeft += event.deltaY;
      }, { passive: false });
      widget._setPhotoBadge = value => { badge.textContent = value === 'slideshow' ? 'Playing' : value === 'filmstrip' ? 'Filmstrip' : 'Featured'; };
      show(selected);
    }

    

    function updateClocks() {
      if (document.hidden) return;
      

      const now = new Date();
      

      const zones = { local: undefined, eastern: 'America/New_York', central: 'America/Chicago', mountain: 'America/Denver', pacific: 'America/Los_Angeles', utc: 'UTC' };
      

      const zoneNames = { local: 'Local time', eastern: 'Eastern Time', central: 'Central Time', mountain: 'Mountain Time', pacific: 'Pacific Time', utc: 'UTC' };
      document.querySelectorAll('.clock-widget').forEach(clock => {
        

        const widget = clock.closest('.widget');
        

        const zoneKey = widget?.dataset.clockTimezone || 'local';
        

        const timeZone = zones[zoneKey];
        

        const dateStyle = widget?.dataset.clockDateStyle || 'full';
        

        const dateOptions = dateStyle === 'short' ? { weekday: 'short', month: 'short', day: 'numeric' } : dateStyle === 'numeric' ? { year: 'numeric', month: '2-digit', day: '2-digit' } : { weekday: 'long', month: 'long', day: 'numeric' };
        if (timeZone) dateOptions.timeZone = timeZone;
        

        const timeOptions = { hour: widget?.dataset.clockLeadingZero === 'true' ? '2-digit' : 'numeric', minute: '2-digit', hour12: widget?.dataset.clockFormat !== '24' };
        if (timeZone) timeOptions.timeZone = timeZone;
        

        const timeParts = new Intl.DateTimeFormat(undefined, timeOptions).formatToParts(now);
        

        const part = type => timeParts.find(item => item.type === type)?.value || '';
        

        const time = `${part('hour')}:${part('minute')}`;
        

        const meridiem = part('dayPeriod');
        

        const secondsOptions = { second: '2-digit' };
        if (timeZone) secondsOptions.timeZone = timeZone;
        

        const seconds = new Intl.DateTimeFormat(undefined, secondsOptions).format(now).padStart(2, '0');
        

        const date = new Intl.DateTimeFormat(undefined, dateOptions).format(now);
        clock.querySelectorAll('.clock-hours').forEach(element => { element.textContent = time; });
        clock.querySelectorAll('.clock-seconds').forEach(element => { element.textContent = `:${seconds}`; });
        clock.querySelectorAll('.clock-meridiem').forEach(element => { element.textContent = meridiem; });
        clock.querySelectorAll('.clock-date').forEach(element => { element.textContent = date; });
        clock.querySelectorAll('.clock-extra').forEach(element => { element.textContent = `${zoneNames[zoneKey]} · Next: Project walkthrough at 10:30 AM`; });
        

        const digitalTime = clock.querySelector('.clock-time');
        

        const digitalFace = clock.querySelector('.clock-digital-face');
        if (digitalTime && digitalFace && widget?.dataset.clockFace === 'modular') {
          digitalTime.style.removeProperty('font-size');
          

          const availableWidth = Math.max(0, digitalFace.clientWidth - 8);
          

          const naturalWidth = digitalTime.scrollWidth;
          if (availableWidth && naturalWidth > availableWidth) {
            

            const naturalSize = Number.parseFloat(getComputedStyle(digitalTime).fontSize);
            digitalTime.style.fontSize = `${naturalSize * availableWidth / naturalWidth * .96}px`;
          }
        }
        

        const analogOptions = { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' };
        if (timeZone) analogOptions.timeZone = timeZone;
        

        const analogParts = Object.fromEntries(new Intl.DateTimeFormat('en-US', analogOptions).formatToParts(now).filter(item => item.type !== 'literal').map(item => [item.type, Number(item.value)]));
        

        const secondValue = analogParts.second || 0;
        

        const minuteValue = (analogParts.minute || 0) + secondValue / 60;
        

        const hourValue = (analogParts.hour || 0) % 12 + minuteValue / 60;
        

        const setHand = (selector, rotation) => { const hand = clock.querySelector(selector); if (hand) hand.style.setProperty('--rotation', `${rotation}deg`); };
        setHand('.clock-hand.hour', hourValue * 30);
        setHand('.clock-hand.minute', minuteValue * 6);
        setHand('.clock-hand.second', secondValue * 6);
        

        const complication = clock.querySelector('.clock-complication');
        if (complication) complication.textContent = dateStyle === 'hidden' ? zoneNames[zoneKey] : date;
        

        const hourPanel = clock.querySelector('.flip-hour');
        

        const minutePanel = clock.querySelector('.flip-minute');
        if (hourPanel) hourPanel.textContent = part('hour').padStart(2, '0');
        if (minutePanel) minutePanel.textContent = part('minute');
      });
    }

    

    const widgetTypeLabels = {
      financialdashboard:'Financial Dashboard',
      clientPortal:'Project Portal',
      checkallocator: 'Next Check', financeaccounts: 'Accounts & Transfers', financesandbox: 'Forecast Sandbox', clock: 'Clock', weather: 'Weather', financial: 'Financial Overview', todo: 'To-Do', notes: 'Notes', gmail: 'Gmail', drive: 'Google Drive',
      calendar: 'Calendar', launcher: 'Apps', system: 'System Performance', performance: 'Hub Performance', projects: 'Projects', analytics: 'Analytics',
      links: 'Quick Links', music: 'Music', youtube: 'YouTube', photos: 'Photo Center', tagim: 'TAGIM', reminders: 'Reminders',
      solar: 'Solar', moon: 'Moon Phases', radar: 'MyRadar', cashflow: 'Cash Flow', billcenter: 'Bill Center', payroll: 'Payroll', operations: 'Operations',
      financialoverview: 'Financial Overview', latebills: 'Late Bills', equipment: 'Equipment', insurance: 'Insurance', creditaccounts: 'Credit Accounts', financialactionplan: 'Financial Action Plan', operatingcosts: 'Operating Costs'
    };
    

    const headerlessWidgetTypes = new Set(['clock', 'weather', 'music', 'photos']);

    

    function syncWidgetWindowHeader(widget, type) {
      

      const explicitTitle = localStorage.getItem(`hub-widget-setting-${widget.id}-title`);
      

      const fallback = widgetTypeLabels[type] || widget._defaultWidgetLabel || 'Widget Window';
      widget._setWindowTitle?.(explicitTitle || fallback, false);
      

      const headerPreference = localStorage.getItem(`hub-widget-setting-${widget.id}-show-header`);
      

      const globalPreference = localStorage.getItem('hub-all-widget-headers');
      

      const showHeader = headerPreference === null
        ? (globalPreference === null ? !headerlessWidgetTypes.has(type) : globalPreference !== 'false')
        : headerPreference !== 'false';
      widget._setHeaderVisible?.(showHeader, false);
    }



    

    function configureWidgetAppSettings(widget, type) {
      

      const section = widget._appSettingsSection;
      

      const content = widget._appSettingsContent;
      if (!section || !content) return;
      section.hidden = true;
      content.replaceChildren();
      const settingsPanel=content.closest('.widget-settings-popover');if(settingsPanel)settingsPanel.dataset.settingsType=type;
      delete widget.dataset.weatherMode;
      delete widget.dataset.clockFormat;
      delete widget.dataset.clockSeconds;
      delete widget.dataset.clockFace;
      delete widget.dataset.clockTimezone;
      delete widget.dataset.clockDateStyle;
      delete widget.dataset.clockAlign;
      delete widget.dataset.clockSize;
      delete widget.dataset.clockLeadingZero;
      delete widget.dataset.clockExtra;
      delete widget.dataset.clockPulse;
      delete widget.dataset.clockNumerals;
      delete widget.dataset.clockHands;
      delete widget.dataset.clockComplication;
      delete widget.dataset.photoView;
      delete widget.dataset.photoInterval;
      delete widget.dataset.billFilter;
      widget.classList.remove('hide-date', 'hide-times', 'hide-previews', 'hide-progress', 'hide-chart', 'hide-details', 'hide-labels', 'hide-art', 'hide-composer', 'hide-dots', 'hide-upcoming', 'hide-completed', 'hide-avatars', 'hide-status', 'hide-muted', 'hide-paid-bills', 'hide-space-readings', 'hide-phases', 'hide-radar-alerts', 'notes-list', 'large-icons', 'show-holdings', 'show-analytics-sources', 'photos-uniform', 'photos-reverse', 'photos-contain', 'clock-glow');
      if (!type || !widgetTypeLabels[type]) return;
      section.hidden = false;
      if(type==='financialdashboard'){content.textContent='Appearance follows the main Hub Colors & Style controls.';return;}

      

      const appKey = name => `hub-widget-app-${widget.id}-${type}-${name}`;
      

      const addToggle = (labelText, name, defaultValue, apply) => {
        

        const row = document.createElement('div');
        row.className = 'setting';
        

        const label = document.createElement('span');
        label.textContent = labelText;
        

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'switch';
        button.setAttribute('role', 'switch');
        

        const saved = localStorage.getItem(appKey(name));
        

        let value = saved === null ? defaultValue : saved === 'true';
        

        const update = () => {
          button.classList.toggle('on', value);
          button.setAttribute('aria-checked', String(value));
          apply(value);
        };
        

        button.onclick = () => { value = !value; localStorage.setItem(appKey(name), String(value)); update(); };
        row.append(label, button);
        content.appendChild(row);
        update();
        return row;
      };
      

      const addSelect = (labelText, name, options, defaultValue, apply) => {
        

        const row = document.createElement('label');
        row.className = 'setting';
        

        const label = document.createElement('span');
        label.textContent = labelText;
        

        const select = document.createElement('select');
        select.className = 'widget-select';
        options.forEach(([value, text]) => select.add(new Option(text, value)));
        select.value = localStorage.getItem(appKey(name)) || defaultValue;
        

        const update = () => apply(select.value);
        

        select.onchange = () => { localStorage.setItem(appKey(name), select.value); update(); };
        row.append(label, select);
        content.appendChild(row);
        update();
        return row;
      };
      

      const addText = (labelText, name, defaultValue, apply) => {
        

        const row = document.createElement('label');
        row.className = 'setting';
        

        const label = document.createElement('span');
        label.textContent = labelText;
        

        const input = document.createElement('input');
        input.className = 'widget-text-input';
        input.type = 'text';
        input.maxLength = 48;
        input.value = localStorage.getItem(appKey(name)) || defaultValue;
        

        const update = () => apply(input.value.trim() || defaultValue);
        

        input.oninput = () => { localStorage.setItem(appKey(name), input.value); update(); };
        row.append(label, input);
        content.appendChild(row);
        update();
        return row;
      };
      

      const addColor = (labelText, name, defaultValue, apply) => {
        

        const row = document.createElement('div');
        row.className = 'setting';
        

        const label = document.createElement('span');
        label.textContent = labelText;
        

        const input = document.createElement('input');
        input.type = 'color';
        input.setAttribute('aria-label', labelText);
        input.value = localStorage.getItem(appKey(name)) || defaultValue;
        

        const update = () => apply(input.value);
        

        input.oninput = () => { localStorage.setItem(appKey(name), input.value); update(); };
        row.append(label, input);
        content.appendChild(row);
        update();
        return row;
      };
      

      const toggleClass = className => value => widget.classList.toggle(className, !value);

      switch (type) {
        case 'clock':
          const clockDefaultsMarker = `hub-widget-app-${widget.id}-clock-defaults-v2`;
          if (!localStorage.getItem(clockDefaultsMarker)) {
            localStorage.setItem(appKey('face'), 'analog-color');
            localStorage.setItem(appKey('analog'), 'true');
            localStorage.setItem(appKey('size'), 'huge');
            localStorage.setItem(appKey('seconds'), 'true');
            localStorage.setItem(appKey('complication'), 'false');
            localStorage.setItem(clockDefaultsMarker, 'applied');
          }
          const savedFace = localStorage.getItem(appKey('face'));
          const analogLegacyFaces = new Set(['analog-classic', 'analog-color', 'chronograph']);
          const migratedFace = savedFace === 'modular' ? 'modular' : 'analog-color';
          if (!['modular', 'analog-color'].includes(savedFace)) localStorage.setItem(appKey('face'), migratedFace);
          const addGroup = title => {
            

            const heading = document.createElement('div');
            heading.className = 'clock-settings-group';
            heading.textContent = title;
            content.appendChild(heading);
            return heading;
          };
          let syncClockSettings = () => {};
          const mode=document.createElement('div');mode.className='clock-mode-picker';mode.setAttribute('role','group');mode.setAttribute('aria-label','Clock type');
          mode.innerHTML='<button type="button" data-clock-mode="analog-color">◷ Analog</button><button type="button" data-clock-mode="modular">12:34 Digital</button>';
          content.append(mode);widget.dataset.clockFace=localStorage.getItem(appKey('analog'))==='false'?'modular':migratedFace;
          mode.querySelectorAll('button').forEach(button=>button.onclick=()=>{widget.dataset.clockFace=button.dataset.clockMode;localStorage.setItem(appKey('face'),widget.dataset.clockFace);localStorage.setItem(appKey('analog'),String(widget.dataset.clockFace==='analog-color'));syncClockSettings();updateClocks();});
          const basicsHeading = addGroup('Time');
          addSelect('Time zone', 'timezone', [['local','My local time'],['eastern','Eastern'],['central','Central'],['mountain','Mountain'],['pacific','Pacific'],['utc','UTC']], 'local', value => { widget.dataset.clockTimezone = value; updateClocks(); });
          addSelect('Clock size', 'size', [['small','Compact'],['medium','Standard'],['large','Large'],['huge','Full width']], 'huge', value => { widget.dataset.clockSize = value; });
          const digitalHeading = addGroup('Digital Options');
          const formatRow = addSelect('Format', 'format', [['12','12-hour'],['24','24-hour']], '12', value => { widget.dataset.clockFormat = value; updateClocks(); });
          const dateRow = addSelect('Date', 'dateStyle', [['hidden','Off'],['short','Short'],['full','Full']], 'hidden', value => { widget.dataset.clockDateStyle = value; updateClocks(); });
          const secondsRow = addToggle('Show seconds', 'seconds', true, value => { widget.dataset.clockSeconds = String(value); });
          const analogHeading = addGroup('Clock Face');
          const marksRow = addSelect('Hour marks', 'numerals', [['marks','Visible'],['none','Minimal']], 'marks', value => { widget.dataset.clockNumerals = value; });
          const handsRow = addSelect('Hands', 'hands', [['classic','Classic'],['bold','Bold'],['needle','Slim']], 'classic', value => { widget.dataset.clockHands = value; });
          const faceColorRow = addColor('Clock face', 'faceColor', '#18243a', value => widget.style.setProperty('--clock-face-color', value));
          widget.dataset.clockComplication = 'false';
          localStorage.setItem(appKey('complication'), 'false');
          const appearanceHeading = addGroup('Colors');
          addColor('Hands / time', 'color', '#ffffff', value => widget.style.setProperty('--clock-color', value));
          addColor('Accent', 'accentColor', '#7fffe7', value => widget.style.setProperty('--clock-accent', value));
          let glowColorRow;
          addToggle('Glow', 'glow', false, value => { widget.classList.toggle('clock-glow', value);if(glowColorRow)glowColorRow.hidden=!value; });
          glowColorRow=addColor('Glow color', 'glowColor', '#7fffe7', value => widget.style.setProperty('--clock-glow', value));
          const digitalRows = [formatRow, dateRow, secondsRow];
          const analogRows = [marksRow, handsRow, faceColorRow];
          syncClockSettings = () => {
            

            const analog = widget.dataset.clockFace === 'analog-color';
            mode.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.clockMode===widget.dataset.clockFace)));
            glowColorRow.hidden=!widget.classList.contains('clock-glow');
            digitalHeading.hidden = analog;
            analogHeading.hidden = !analog;
            digitalRows.forEach(row => { row.hidden = analog; });
            analogRows.forEach(row => { row.hidden = !analog; });
          };
          syncClockSettings();
          break;
        case 'weather': {
          const hint=document.createElement('p');
          hint.innerHTML='Scroll through the weather or use the navigation buttons. Forecast location: Pensacola, Florida. Tide predictions: Pensacola Bay.<br><br>Weather data: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo / CAMS</a>, NOAA. Astronomy: SunCalc.';
          content.append(hint);
          break;
        }
        case 'financial':
          addToggle('Show chart', 'chart', true, toggleClass('hide-chart'));
          addToggle('Market details', 'details', true, toggleClass('hide-details'));
          addToggle('Holdings list', 'holdings', false, value => widget.classList.toggle('show-holdings', value));
          break;
        case 'todo':
          addToggle('Completed tasks', 'completed', true, toggleClass('hide-completed'));
          break;
        case 'notes':
          addToggle('Writing lines', 'lines', true, value => widget.classList.toggle('notes-no-lines', !value));
          break;
        case 'gmail':
          addToggle('Message previews', 'previews', true, toggleClass('hide-previews'));
          addToggle('Show dates', 'times', true, toggleClass('hide-times'));
          addToggle('Sender avatars', 'avatars', true, toggleClass('hide-avatars'));
          break;
        case 'calendar':
          addToggle('Upcoming panel', 'upcoming', true, toggleClass('hide-upcoming'));
          addToggle('Adjacent month days', 'muted', true, toggleClass('hide-muted'));
          break;
        case 'launcher':
          addToggle('App labels', 'labels', true, toggleClass('hide-labels'));
          addToggle('Large icons', 'large', false, value => widget.classList.toggle('large-icons', value));
          break;
        case 'system':
          addToggle('Usage bars', 'bars', true, toggleClass('hide-progress'));
          addToggle('Hardware details', 'details', true, toggleClass('hide-previews'));
          break;
        case 'performance': {
          

          const dialDefaults = { fps:'#69efd0', frame:'#67c7ff', interaction:'#a88bff' };
          

          const dialNames = { fps:'Frame rate', frame:'Frame time', interaction:'Interaction' };
          

          let selectedDial = localStorage.getItem(appKey('dialTarget')) || 'fps';
          if (!dialDefaults[selectedDial]) selectedDial = 'fps';
          

          const row = document.createElement('div');
          row.className = 'setting performance-color-setting';
          

          const label = document.createElement('span');
          label.textContent = 'Dial color';
          

          const controls = document.createElement('span');
          controls.style.display = 'flex';
          controls.style.alignItems = 'center';
          controls.style.gap = '6px';
          

          const select = document.createElement('select');
          select.className = 'widget-select';
          Object.entries(dialNames).forEach(([value,text]) => select.add(new Option(text,value)));
          select.value = selectedDial;
          

          const picker = document.createElement('input');
          picker.type = 'color';
          picker.setAttribute('aria-label','Selected dial color');
          

          const colorKey = dial => appKey(`${dial}Color`);
          

          const readColor = dial => localStorage.getItem(colorKey(dial)) || dialDefaults[dial];
          

          const applyDialColor = (dial, value) => {
            

            const root = widget.querySelector('.performance-widget');
            if (root) root.style.setProperty(`--perf-${dial}`, value);
          };
          

          const sync = () => { picker.value = readColor(selectedDial); };
          

          select.onchange = () => { selectedDial = select.value; localStorage.setItem(appKey('dialTarget'), selectedDial); sync(); };
          

          picker.oninput = () => { localStorage.setItem(colorKey(selectedDial), picker.value); applyDialColor(selectedDial, picker.value); };
          controls.append(select,picker); row.append(label,controls); content.appendChild(row);
          Object.keys(dialDefaults).forEach(dial => applyDialColor(dial, readColor(dial)));
          sync();

          

          const exportRow = document.createElement('div');
          exportRow.className = 'setting performance-export-setting';
          

          const exportLabel = document.createElement('span');
          exportLabel.textContent = 'Performance log';
          

          const exportButton = document.createElement('button');
          exportButton.type = 'button';
          exportButton.className = 'settings-button settings-button--secondary';
          exportButton.textContent = 'Download CSV';
          

          exportButton.addEventListener('click', event => {
            event.stopPropagation();
            performanceTelemetry.download('csv');
          });
          exportRow.append(exportLabel, exportButton);
          content.appendChild(exportRow);
          break;
        }
        case 'projects':
          addToggle('Project status', 'status', true, toggleClass('hide-status'));
          break;
        case 'analytics':
          addToggle('Performance chart', 'chart', true, toggleClass('hide-chart'));
          addToggle('Traffic sources', 'sources', false, value => widget.classList.toggle('show-analytics-sources', value));
          break;
        case 'links':
          addToggle('Link labels', 'labels', true, toggleClass('hide-labels'));
          break;
        case 'music':
          addToggle('Album artwork', 'art', true, toggleClass('hide-art'));
          addToggle('Playback progress', 'progress', true, toggleClass('hide-progress'));
          break;
        case 'photos':
           
          break;
        case 'tagim':
          {const address=document.createElement('button');address.type='button';address.textContent='ORB-E server address';address.onclick=()=>widget.querySelector('[data-orbe-widget]')?.configureOrbe?.();content.append(address);}
          break;
        case 'reminders':
          addToggle('Show times', 'times', true, toggleClass('hide-times'));
          addToggle('Color indicators', 'dots', true, toggleClass('hide-dots'));
          break;
      }
      

      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'settings-button settings-button--secondary reset-button';
      reset.textContent = 'Reset app settings';
      

      reset.onclick = () => {
        

        const prefix = `hub-widget-app-${widget.id}-${type}-`;
        Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(key => key?.startsWith(prefix)).forEach(key => localStorage.removeItem(key));
        configureWidgetAppSettings(widget, type);
        updateClocks();
      };
      content.appendChild(reset);
    }


    

    function initializeUsabilityPass(widget, type) {
      

      if (type === 'todo') {
        if(HubWidgetRefresh.initTasks(widget,type))return;
        

        const form = widget.querySelector('[data-todo-form]');
        

        const input = widget.querySelector('[data-todo-input]');
        

        const list = widget.querySelector('[data-todo-list]');
        if (window.OpsProcessingTasks && !widget.querySelector('.ops-project-tasks')) list.before(window.OpsProcessingTasks.mount());
        

        const count = widget.querySelector('.todo-count');
        

        const key = `hub-todo-items-v1-${widget.id}`;
        

        let tasks = [];
        try {
          

          const saved = JSON.parse(localStorage.getItem(key) || '[]');
          if (Array.isArray(saved)) tasks = saved.filter(task => task && typeof task.text === 'string').map(task => ({ id: String(task.id || ''), text: task.text.slice(0, 160), done: Boolean(task.done) }));
        } catch (_) {}
        

        const save = () => localStorage.setItem(key, JSON.stringify(tasks));
        

        const render = () => {
          if (!list) return;
          list.replaceChildren();
          tasks.forEach(task => {
            

            const row = document.createElement('div');
            row.className = `todo-item${task.done ? ' done' : ''}`;
            row.dataset.todoId = task.id;
            row.draggable = true;
            

            const checkLabel = document.createElement('label');
            checkLabel.className = 'todo-check';
            checkLabel.title = task.done ? 'Mark incomplete' : 'Mark complete';
            

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = task.done;
            checkbox.setAttribute('aria-label', `${task.done ? 'Mark incomplete' : 'Mark complete'}: ${task.text}`);
            

            checkbox.addEventListener('change', () => {
              task.done = checkbox.checked;
              save();
              render();
            });
            checkLabel.appendChild(checkbox);
            

            const text = document.createElement('span');
            text.className = 'todo-text';
            text.textContent = task.text;
            text.title = task.text;
            

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'todo-delete';
            remove.textContent = '×';
            remove.setAttribute('aria-label', `Delete task: ${task.text}`);
            

            remove.addEventListener('click', () => {
              tasks = tasks.filter(item => item.id !== task.id);
              save();
              render();
            });
            row.append(checkLabel, text, remove);
            list.appendChild(row);
          });
          if (!tasks.length) {
            

            const empty = document.createElement('div');
            empty.className = 'todo-empty';
            empty.textContent = 'No tasks yet.';
            list.appendChild(empty);
          }
          

          const remaining = tasks.filter(task => !task.done).length;
          if (count) count.textContent = `${remaining} remaining`;
        };
        

        let draggedId = '';
        

        const saveRenderedOrder = () => {
          if (!list || !draggedId) return;
          

          const taskById = new Map(tasks.map(task => [task.id, task]));
          tasks = [...list.querySelectorAll('.todo-item')].map(row => taskById.get(row.dataset.todoId)).filter(Boolean);
          list.querySelectorAll('.todo-dragging').forEach(row => row.classList.remove('todo-dragging'));
          draggedId = '';
          save();
        };
        

        list?.addEventListener('dragstart', event => {
          

          const row = event.target.closest('.todo-item');
          if (!row || event.target.closest('.todo-check, .todo-delete')) { event.preventDefault(); return; }
          draggedId = row.dataset.todoId || '';
          row.classList.add('todo-dragging');
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', draggedId);
          }
        });
        

        list?.addEventListener('dragover', event => {
          if (!draggedId || !list) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
          

          const dragged = list.querySelector(`.todo-item[data-todo-id="${CSS.escape(draggedId)}"]`);
          

          const target = event.target.closest('.todo-item');
          if (!dragged || !target || dragged === target) return;
          

          const bounds = target.getBoundingClientRect();
          list.insertBefore(dragged, event.clientY < bounds.top + bounds.height / 2 ? target : target.nextSibling);
        });
        

        list?.addEventListener('drop', event => { event.preventDefault(); saveRenderedOrder(); });
        

        list?.addEventListener('dragend', saveRenderedOrder);
        

        form?.addEventListener('submit', event => {
          event.preventDefault();
          

          const text = input?.value.trim();
          if (!text) { input?.focus(); return; }
          

          const id = globalThis.crypto?.randomUUID?.() || `todo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
          tasks.push({ id, text: text.slice(0, 160), done: false });
          save();
          render();
          input.value = '';
          input.focus();
        });
        render();
      }
      

      if (type === 'notes') {
        

        const pad = widget.querySelector('[data-notes-pad]');
        

        const status = widget.querySelector('[data-notes-status]');
        

        const key = `hub-quick-note-${widget.id}`;
        if (pad) {
          pad.value = localStorage.getItem(key) || '';
          

          let timer = 0;
          

          pad.addEventListener('input', () => {
            localStorage.setItem(key, pad.value);
            if (status) status.textContent = 'Saved locally';
            clearTimeout(timer);
            timer = setTimeout(() => { if (status) status.textContent = 'Ready'; }, 900);
          });
          

          widget.querySelector('[data-notes-new]')?.addEventListener('click', () => { pad.value=''; localStorage.setItem(key,''); pad.focus(); if(status) status.textContent='New note'; });
          

          widget.querySelector('[data-notes-open]')?.addEventListener('click', () => { if(status) status.textContent='Saved notes · iCloud integration pending'; pad.focus(); });
        }
      }
      

      if (type === 'analytics') {
        

        const head = widget.querySelector('.hub-widget-header');
        if (head && !head.querySelector('.analytics-timeframes')) {
          

          const group = document.createElement('div');
          group.className = 'analytics-timeframes';
          ['7D','30D','90D','1Y'].forEach((label, index) => {
            

            const button = document.createElement('button');
            button.type='button'; button.className='analytics-timeframe' + (index===1?' active':''); button.textContent=label;
            

            button.onclick = () => { group.querySelectorAll('button').forEach(b=>b.classList.remove('active')); button.classList.add('active'); };
            group.appendChild(button);
          });
          head.appendChild(group);
        }
      }
    }

 
Object.assign(contentRenderers,window.OpsWidgets.renderers);
Object.assign(widgetTypeLabels,window.OpsWidgets.labels);
window.OpsPopOut=type=>{
  if(type==='opsHomeBase')return;
  if(['clientPortal','opsProjects','opsProjectWorkspace'].includes(type))return window.OpsWidgets.openBusinessSection('opsProjectWorkspace')?.closest('.widget');
  if(!window.OpsWidgets.labels[type])return;
  return createWidgetAt(type,innerWidth/2,innerHeight/2);
};
window.MountHubFinancials=()=>contentRenderers.financialdashboard();
window.OpenHubFinancials=section=>{
   
  const target=['checks','bills','materials','payroll','snapshot'].includes(section);
  const existing=target&&currentWidgets().find(w=>w.dataset.contentType==='financialdashboard');
  const widget=existing||createWidgetAt('financialdashboard',innerWidth/2,innerHeight/2);
  const root=widget?.querySelector('[data-fd-dashboard]');
  if(root&&target){
    root.dataset.fdStart=section;
    if(existing){
      if(widget.hidden)setWidgetVisibilityState(widget,false);
      bringWidgetToFront(widget);
      openWidgetScreen(widget);
    }
    if(phoneDisplay()&&widget.dataset.flowState==='icon')setWidgetFocus(widget,true,true);
    if(existing)requestAnimationFrame(()=>FD.openSection(root,section));
  }
  return widget;
};
 
contentRenderers.clientPortal=contentRenderers.opsCRM;
window.OpenProjectPortal=(projectId,tool='overview')=>projectId?window.OpsWidgets.openProject(projectId,tool):window.OpsWidgets.openBusinessSection('opsProjectWorkspace');
window.OpenClientPortal=window.OpenProjectPortal;

 
widgetTypeLabels.spreadsheet='Spreadsheet';
contentRenderers.spreadsheet=widget=>window.HubSpreadsheet.create({storageKey:`hub-spreadsheet-v1-${widget.id}`});
window.OpenHubSpreadsheet=()=>createWidgetAt('spreadsheet',innerWidth/2,innerHeight/2);

 
(() => {
  'use strict';
  const protocol = 'orbe-hub-v1';
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const defaultURL = local || location.protocol === 'file:' ? 'http://127.0.0.1:8000/' : 'https://app.tagims.com/';
  const frames = new Map();
  function attachFollower(root,frame) {
    const bar=document.createElement('div');bar.className='orbe-follow-controls';
    bar.innerHTML='<div role="group" aria-label="ORB-E movement"><button type="button" data-mode="docked" aria-pressed="true">DOCKED</button><button type="button" data-mode="follow" aria-pressed="false">FOLLOW</button></div><label title="Return home after inactivity"><select aria-label="ORB-E idle return delay"><option value="5">5s</option><option value="10">10s</option><option value="20">20s</option><option value="30">30s</option><option value="60">60s</option></select></label>';
    root.prepend(bar);
    const controller=new AbortController(),options={signal:controller.signal};
    const overlay=document.createElement('canvas');overlay.className='orbe-follow-orb';overlay.dataset.orbeWidget='';overlay.width=overlay.height=192;overlay.hidden=true;overlay.setAttribute('aria-hidden','true');document.body.append(overlay);
    const hit=document.createElement('button');hit.type='button';hit.className='orbe-follow-hold';hit.dataset.orbeWidget='';hit.hidden=true;hit.setAttribute('aria-label','Press and hold ORB-E');document.body.append(hit);let hovered=false,held=false;
    const paint=overlay.getContext('2d'),texture=document.createElement('canvas');texture.width=texture.height=192;const pixels=texture.getContext('2d');
    const modeButtons=[...bar.querySelectorAll('button')],delay=bar.querySelector('select');
    let mode='docked',idleSeconds=10,streaming=false,away=false,returning=false,disposed=false,lastActivity=0,lastFrame=0,raf=0,timer=0,pose=null,home=null,target=null,pointer={x:innerWidth/2,y:innerHeight/2},lastTick=0;
    let departing=0,landing=0;
    let visit=null,interest=null,candidate=null,interestTimer=0,anchor=null,anchorChecked=0,lastPointerCheck=0;
    try{mode=localStorage.getItem('hub-orbe-movement')==='follow'?'follow':'docked';const stored=Number(localStorage.getItem('hub-orbe-idle'));if([5,10,20,30,60].includes(stored))idleSeconds=stored;}catch(_){}
    delay.value=String(idleSeconds);
    const send=(kind,detail={})=>{const session=frames.get(frame);if(session&&frame.isConnected)frame.contentWindow?.postMessage({protocol,kind,...detail},session.origin);};
    const updateControls=()=>{root.dataset.orbeMode=mode;for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));delay.disabled=mode!=='follow';};
    function homeTarget(){const box=frame.getBoundingClientRect();if(!home||box.width<1||box.height<1)return null;const sx=box.width/home.width,sy=box.height/home.height;return{x:box.left+home.x*sx,y:box.top+home.y*sy,size:home.size*Math.min(sx,sy)};}
     
    function cursorTarget(){return anchor||homeTarget();}
    function wakeMotion(){if(away&&!raf){lastTick=0;raf=requestAnimationFrame(animate);}}
    function refreshAnchor(){
      anchorChecked=performance.now();
      if(!interest||!visible(interest)){interest=null;anchor=null;returnHome();return;}
      const box=interest.getBoundingClientRect(),size=128,r=size/2;
      const widget=interest.matches('.widget');
      const x=box.right+r+8<=innerWidth?box.right+r+8:box.left-r-8>=0?box.left-r-8:box.right-r;
      const next={x:Math.max(r,Math.min(innerWidth-r,x)),y:Math.max(r,Math.min(innerHeight-r,widget?box.top+72:box.top+box.height/2)),size};
      if(!anchor||Math.hypot(next.x-anchor.x,next.y-anchor.y)>1){anchor=next;wakeMotion();}
    }
    function attend(el,immediate=false){
      if(mode!=='follow'||visit||held||!(el instanceof Element)||el.closest('[data-orbe-widget]'))return;
      const next=el.closest('button,input:not([type=hidden]),textarea,select,[contenteditable="true"],[role=button],[role=tab],summary,.widget,[role=dialog],.settings-panel');
      if(!next||next===interest){clearTimeout(interestTimer);candidate=null;return;}if(next===candidate)return;
      candidate=next;clearTimeout(interestTimer);
      const commit=()=>{interestTimer=0;if(disposed||mode!=='follow'||visit||!visible(next))return;candidate=null;interest=next;refreshAnchor();activity();send('follow-sound',{sound:'flight'});};
      if(immediate)commit();else interestTimer=setTimeout(commit,180);
    }
    function dock(){visit?.land();visit=null;streaming=away=returning=held=hovered=false;overlay.hidden=hit.hidden=true;send('follow-hold',{held:false,cancel:true});send('follow-visibility',{away:false});send('follow-stream',{enabled:false});cancelAnimationFrame(raf);raf=0;pose=null;root.dataset.orbeAway='false';departing=landing=0;overlay.style.opacity='1';}
    function returnHome(){if(!streaming||returning)return;if(held){timer=setTimeout(returnHome,idleSeconds*1000);return;}returning=true;target=homeTarget();send('follow-sound',{sound:'flight'});if(!target||!away)dock();else wakeMotion();}
    function animate(time){raf=0;if(disposed||!away)return;const dt=Math.min(.05,(time-(lastTick||time-16))/1000);lastTick=time;
      if(!root.isConnected||document.hidden||time-lastFrame>1800){dock();return;}
      if(visit){
        if(!visible(visit.el)){dock();return;}
        if(!visit.start){visit.start=time;visit.from={...pose};}
        const box=visit.el.getBoundingClientRect(),x=Math.max(48,Math.min(innerWidth-48,box.x+box.width/2)),y=Math.max(48,Math.min(innerHeight-48,box.y+box.height/2));
        const elapsed=time-visit.start,travel=Math.min(1,elapsed/420),ease=travel*travel*(3-2*travel);
        pose={x:visit.from.x+(x-visit.from.x)*ease,y:visit.from.y+(y-visit.from.y)*ease,size:visit.from.size+(112-visit.from.size)*ease};
        if(travel===1){
          if(!visit.jumping){visit.jumping=true;send('follow-sound',{sound:'jump'});}
          const hop=Math.min(1,(elapsed-420)/260);pose.y-=Math.sin(hop*Math.PI)*32;
          if(hop===1)visit.land();
        }
      }else{
        target=returning?homeTarget():(held||hovered)?{...pose}:cursorTarget();if(!target){dock();return;}
        const blend=1-Math.exp(-dt*(returning?6:8));for(const key of ['x','y','size'])pose[key]+=(target[key]-pose[key])*blend;
      }
      if(departing){const blend=Math.min(1,(time-departing)/180);overlay.style.opacity=String(blend);send('follow-visibility',{away:true,opacity:1-blend});if(blend===1)departing=0;}
      overlay.style.width=overlay.style.height=pose.size+'px';overlay.style.transform=`translate3d(${pose.x-pose.size/2}px,${pose.y-pose.size/2}px,0)`;
      const hitSize=Math.min(72,pose.size*.45);hit.style.width=hit.style.height=hitSize+'px';hit.style.transform=`translate3d(${pose.x-hitSize/2}px,${pose.y-hitSize/2}px,0)`;hit.hidden=returning||!!visit;
      if(returning&&Math.hypot(pose.x-target.x,pose.y-target.y)<8&&Math.abs(pose.size-target.size)<8){
        landing||=time;const blend=Math.min(1,(time-landing)/180);overlay.style.opacity=String(1-blend);send('follow-visibility',{away:true,opacity:blend});if(blend===1){dock();return;}
      }
      if(visit||returning||Math.hypot(pose.x-target.x,pose.y-target.y)>.2||Math.abs(pose.size-target.size)>.2)raf=requestAnimationFrame(animate);
    }
    function activity(x,y){if(Number.isFinite(x)&&Number.isFinite(y))pointer={x,y};if(visit||mode!=='follow'||document.hidden||!interest)return;lastActivity=performance.now();clearTimeout(timer);timer=setTimeout(returnHome,idleSeconds*1000);
      if(!streaming){streaming=true;send('follow-stream',{enabled:true});lastFrame=performance.now();}returning=false;if(landing){landing=0;overlay.style.opacity='1';send('follow-visibility',{away:true});}
      wakeMotion();
    }
    modeButtons.forEach(button=>button.addEventListener('click',event=>{mode=button.dataset.mode;try{localStorage.setItem('hub-orbe-movement',mode);}catch(_){}updateControls();send('follow-mode',{mode});if(mode==='docked'){clearTimeout(interestTimer);candidate=null;clearTimeout(timer);dock();}else activity(event.clientX,event.clientY);},options));
    delay.addEventListener('change',()=>{idleSeconds=Number(delay.value);try{localStorage.setItem('hub-orbe-idle',String(idleSeconds));}catch(_){}if(streaming){clearTimeout(timer);timer=setTimeout(returnHome,Math.max(0,idleSeconds*1000-(performance.now()-lastActivity)));}},options);
    window.addEventListener('pointerover',event=>attend(event.target),options);
     
    let gazeTimer=0,gazePointer=null;
    window.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch'||document.hidden)return;
      gazePointer={x:event.clientX,y:event.clientY};if(gazeTimer)return;
      gazeTimer=setTimeout(()=>{
        gazeTimer=0;if(disposed||!frame.isConnected||!gazePointer)return;
        const box=frame.getBoundingClientRect();if(box.width<=0||box.height<=0)return;
        send('hub-pointer',{x:(gazePointer.x-box.left)/box.width,y:(gazePointer.y-box.top)/box.height,
          gaze:away&&pose?{x:(gazePointer.x-pose.x)/Math.max(80,pose.size*.4),y:(gazePointer.y-pose.y)/Math.max(80,pose.size*.4)}:null});
      },50);
    },{...options,capture:true,passive:true});
    window.addEventListener('pointerout',event=>{if(!event.relatedTarget){clearTimeout(gazeTimer);gazeTimer=0;gazePointer=null;send('hub-pointer-leave');}},options);
    window.addEventListener('pointermove',event=>{if(mode!=='follow'||performance.now()-lastPointerCheck<100)return;lastPointerCheck=performance.now();attend(event.target);activity();},{...options,passive:true});
    window.addEventListener('pointerdown',event=>{if(!bar.contains(event.target)){attend(event.target,true);activity();}},options);
    window.addEventListener('focusin',event=>{attend(event.target,true);activity();},options);
    window.addEventListener('keydown',()=>activity(),options);
    hit.addEventListener('pointerenter',()=>{hovered=true;},options);hit.addEventListener('pointerleave',()=>{hovered=false;},options);
    hit.addEventListener('pointerdown',event=>{event.stopPropagation();activity();held=true;hit.setPointerCapture(event.pointerId);send('follow-hold',{held:true});},options);
    const release=event=>{if(!held)return;held=false;send('follow-hold',{held:false,cancel:event.type==='pointercancel'});activity();};
    hit.addEventListener('pointerup',release,options);hit.addEventListener('pointercancel',release,options);
    hit.addEventListener('keydown',event=>{if([' ','Enter'].includes(event.key)&&!event.repeat){event.preventDefault();held=true;send('follow-hold',{held:true});}},options);
    hit.addEventListener('keyup',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();release(event);}},options);
    hit.addEventListener('blur',()=>{if(held){held=false;send('follow-hold',{held:false,cancel:true});}},options);
    window.addEventListener('resize',()=>{if(interest)refreshAnchor();},options);
    document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);dock();}},options);
    frame.addEventListener('load',()=>{dock();if(mode==='follow')activity();},options);
    window.addEventListener('message',event=>{if(event.source!==frame.contentWindow||event.origin!==frames.get(frame)?.origin||event.data?.protocol!==protocol)return;const data=event.data;
      if(data.kind==='follow-activity'){if(!visit&&mode==='follow'){clearTimeout(interestTimer);candidate=interest=null;anchor=null;returnHome();}return;}
      if(data.kind!=='follow-frame'||!streaming||!(data.buffer instanceof ArrayBuffer)||data.buffer.byteLength!==192*192*4)return;
      if(!data.home||!['x','y','size','width','height'].every(key=>Number.isFinite(data.home[key])))return;
      if(data.home.width<=0||data.home.height<=0||data.home.size<=0)return;
      if(interest&&!visit&&performance.now()-anchorChecked>250)refreshAnchor();
      home=data.home;lastFrame=performance.now();pixels.putImageData(new ImageData(new Uint8ClampedArray(data.buffer),192,192),0,0);paint.clearRect(0,0,192,192);paint.drawImage(texture,0,0);
      if(!away){pose=homeTarget();if(!pose){dock();return;}away=true;departing=performance.now();overlay.style.opacity='0';overlay.hidden=false;root.dataset.orbeAway='true';send('follow-visibility',{away:true,opacity:1});send('follow-sound',{sound:'flight'});lastTick=0;raf=requestAnimationFrame(animate);}
    },options);
    const cleanup=()=>{disposed=true;clearTimeout(gazeTimer);clearTimeout(interestTimer);clearTimeout(timer);dock();controller.abort();overlay.remove();hit.remove();};
    cleanup.visit=el=>{
      if(disposed||document.hidden||held)return Promise.resolve(()=>{});
      clearTimeout(timer);returning=false;landing=0;overlay.style.opacity='1';hovered=false;hit.hidden=true;
      return new Promise(resolve=>{
        const job={el,start:0,from:null,jumping:false};let settled=false;
        const finish=()=>{if(visit!==job)return;visit=null;if(mode==='follow')activity();else returnHome();};
        job.land=()=>{if(settled)return;settled=true;clearTimeout(deadline);resolve(finish);};
        const deadline=setTimeout(()=>{job.land();finish();},1400);
        visit=job;
        if(!streaming){streaming=true;lastFrame=performance.now();send('follow-stream',{enabled:true});}
        else {send('follow-sound',{sound:'flight'});wakeMotion();}
      });
    };
    cleanup.cancelVisit=()=>{if(visit)dock();};
    updateControls();return cleanup;
  }
  const ids = new WeakMap();
  let serial = 0;
  const compact = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  const excluded = el => !!el.closest('[data-orbe-widget], [data-orbe-private], [inert], [hidden], [aria-hidden="true"]');
  const privateField = el => el.matches('input[type="password"],input[type="hidden"],input[type="file"],input[autocomplete*="password"],input[autocomplete="one-time-code"]');
  function visible(el) {
    if (!el.isConnected || excluded(el)) return false;
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (!(r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && s.visibility === 'visible' && s.display !== 'none' && Number(s.opacity) !== 0)) return false;
    let left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
    for(let p=el.parentElement;p;p=p.parentElement){
      const style=getComputedStyle(p),box=p.getBoundingClientRect();
      if(Number(style.opacity)===0)return false;
      if(/hidden|clip|auto|scroll/.test(style.overflowX)){left=Math.max(left,box.left);right=Math.min(right,box.right);}
      if(/hidden|clip|auto|scroll/.test(style.overflowY)){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom);}
    }
    return right>left&&bottom>top;
  }
  function label(el) {
    const labelled = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ');
    return compact(el.getAttribute('aria-label') || labelled || Array.from(el.labels || []).map(x => x.textContent).join(' ') || el.title || el.getAttribute('placeholder') || el.innerText || el.getAttribute('data-tooltip') || el.id || el.tagName);
  }
  function id(el) { if (!ids.has(el)) ids.set(el, 'h' + ++serial); return ids.get(el); }
  function snapshot(session) {
    session.targets = new Map();
    session.labels = new Map();
    const controls = [];
    const selector = 'button,a[href],input,textarea,select,[contenteditable="true"],[role="button"],[role="tab"],[role="checkbox"],[role="switch"],[role="menuitem"],[tabindex],canvas,.widget';
    for (const el of document.querySelectorAll(selector)) {
      if (!visible(el) || privateField(el)) continue;
      const key = id(el), r = el.getBoundingClientRect();
      session.targets.set(key, el);
      session.labels.set(key,label(el));
      controls.push({id:key, label:label(el), tag:el.tagName.toLowerCase(), role:el.getAttribute('role'), type:el.type,
        disabled:!!el.disabled || el.getAttribute('aria-disabled') === 'true', readonly:!!el.readOnly,
        value:'value' in el ? String(el.value).slice(0, 500) : undefined,
        checked:'checked' in el ? el.checked : undefined,
        theme:el.dataset.presetName, pressed:el.getAttribute('aria-pressed'), selected:el.getAttribute('aria-selected'),
        expanded:el.getAttribute('aria-expanded'), current:el.getAttribute('aria-current'),
        open:el instanceof HTMLDetailsElement ? el.open : undefined,
        options:el instanceof HTMLSelectElement ? Array.from(el.options).map(o => ({value:o.value,label:o.text,disabled:o.disabled})).slice(0,150) : undefined,
        widget:el.closest('.widget')?.id, bounds:{x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}});
      if (controls.length >= 350) break;
    }
     
    const text = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node, length = 0;
    while ((node = walker.nextNode()) && length < 16000) {
      const el = node.parentElement;
      if (!el || el.closest('script,style,noscript') || !visible(el)) continue;
      const value = compact(node.textContent);
      if (value) { text.push(value); length += value.length; }
    }
    session.revision = crypto.randomUUID();
    return {revision:session.revision, viewport:{width:innerWidth,height:innerHeight}, title:document.title,
      text:text.join('\n'), controls, widgets:Object.entries(widgetTypeLabels).filter(([type]) => !removedWidgetTypes.has(type)).map(([type,name]) => ({type,name}))};
  }
  const settle = () => new Promise(resolve => setTimeout(resolve, 250));
  async function execute(session, action, revision) {
    if (revision !== session.revision) throw new Error('The page snapshot expired. Inspect the page again.');
    session.revision = null;  
    const op = action?.op;
    let finishVisual;
    try {
    if (op === 'create_widget') {
      if (!Object.hasOwn(contentRenderers, action.value) || removedWidgetTypes.has(action.value) || action.value === 'tagim') throw new Error('Unknown or duplicate assistant widget type.');
      createWidgetAt(action.value, innerWidth / 2, innerHeight / 2);
    } else if (op === 'page') {
      if (action.value === 'next') HubPages.nextPage();
      else if (action.value === 'previous') HubPages.previousPage();
      else if (action.value === 'add') HubLayouts.addPage();
      else throw new Error('Unknown page operation.');
    } else if (op === 'scroll' && !action.target) {
      window.scrollBy({left:Number(action.x)||0,top:Number(action.y)||0,behavior:'instant'});
    } else {
      const el = session.targets.get(action.target);
      if (!el || !visible(el) || privateField(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') throw new Error('The target is unavailable. Inspect the page again.');
      const name = label(el);
      if(session.labels.get(action.target)!==name)throw new Error('The target changed. Inspect the page again.');
      if(['click','fill','select','key'].includes(op)){
        finishVisual=await session.follow?.visit(el);
        if(session.cancelled)throw new Error('Action cancelled by the user.');
        if(!visible(el)||label(el)!==name||el.disabled||el.getAttribute('aria-disabled')==='true')throw new Error('The target changed during the animation. Inspect the page again.');
      }
      if (op === 'click') {
        const rect=el.getBoundingClientRect(),x=Number.isFinite(action.x)?action.x:Math.max(0,rect.left)+Math.min(rect.width,innerWidth-Math.max(0,rect.left))/2,y=Number.isFinite(action.y)?action.y:Math.max(0,rect.top)+Math.min(rect.height,innerHeight-Math.max(0,rect.top))/2;
        const hit=document.elementFromPoint(x,y);
        if(!hit||!(hit===el||el.contains(hit)))throw new Error('The target is covered or the click is outside it. Inspect the page again.');
        if (el instanceof HTMLAnchorElement && el.href && new URL(el.href).origin !== location.origin) throw new Error('Open external links manually.');
        if (/delete|remove|send|publish|submit|approve|pay\b|purchase|sign\b|disconnect|reset|clear all/i.test(name) && !window.confirm('ORB-E wants to activate “' + name + '”. Continue?')) throw new Error('Action cancelled by the user.');
        el.focus({preventScroll:true});
        el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,pointerType:'mouse',button:0,clientX:x,clientY:y}));
        el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,pointerType:'mouse',button:0,clientX:x,clientY:y}));
        if(el instanceof HTMLInputElement&&['checkbox','radio'].includes(el.type))el.click();
        else el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window,clientX:x,clientY:y}));
      } else if (op === 'fill' || op === 'select') {
        if (el.readOnly) throw new Error('This field is read-only.');
        const value = String(action.value ?? '');
        el.focus({preventScroll:true});
        if (el instanceof HTMLSelectElement) {
          if (!Array.from(el.options).some(o => o.value === value && !o.disabled)) throw new Error('Unknown option.');
          el.value = value;
        } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          if (el instanceof HTMLInputElement && ['checkbox','radio','button','submit','reset','file','password','hidden'].includes(el.type)) throw new Error('Use click for this control.');
          Object.getOwnPropertyDescriptor(el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype,'value').set.call(el,value);
        } else if (el.isContentEditable) el.textContent = value;
        else throw new Error('This target is not editable.');
        el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));
        el.dispatchEvent(new Event('change',{bubbles:true}));
        el.blur();
      } else if (op === 'scroll') {
        let target = el;
        while (target !== document.body && target.scrollHeight <= target.clientHeight && target.scrollWidth <= target.clientWidth) target = target.parentElement;
        target.scrollBy({left:Number(action.x)||0,top:Number(action.y)||0,behavior:'instant'});
      } else if (op === 'key') {
        if (!['Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab',' '].includes(action.value)) throw new Error('Unsupported key.');
        el.focus({preventScroll:true});
        el.dispatchEvent(new KeyboardEvent('keydown',{key:action.value,bubbles:true}));
        el.dispatchEvent(new KeyboardEvent('keyup',{key:action.value,bubbles:true}));
      } else if (op === 'move_widget' || op === 'resize_widget') {
        const widget = el.closest('.widget');
        if (!widget || widget.querySelector('[data-orbe-widget]')) throw new Error('Choose another widget.');
        if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) throw new Error('Coordinates are required.');
        if (op === 'move_widget') {
          const scale = desktopInteractionScale();
          widget._applyLocalValue('--widget-x',(Math.max(30,Math.min(innerWidth-30,action.x))-innerWidth/2)/scale,true);
          widget._applyLocalValue('--widget-y',(Math.max(30,Math.min(innerHeight-30,action.y))-innerHeight/2)/scale,true);
        } else {
          widget._applyLocalValue('--widget-width',Math.max(180,Math.min(innerWidth,action.x)),true);
          widget._applyLocalValue('--widget-height',Math.max(150,Math.min(innerHeight,action.y)),true);
        }
        syncWidgetDesktopPresentation(widget); evaluateHubLayoutPolicy(true); queueResponsiveState(widget); HubLayouts.markDirty();
      } else throw new Error('Unsupported hub action.');
    }
    await settle();
    return {ok:true, snapshot:snapshot(session)};
    } finally {finishVisual?.();}
  }
  window.addEventListener('message', async event => {
    const data = event.data;
    if (!data || data.protocol !== protocol || typeof data.id !== 'string') return;
    const entry = Array.from(frames.entries()).find(([frame, session]) => frame.isConnected && frame.contentWindow === event.source && session.origin === event.origin);
    if (!entry) return;
    const [frame, session] = entry;
    if(data.op==='cancel'){if(session.operationId===data.id){session.cancelled=true;session.follow?.cancelVisit();}return;}
    if (session.busy) { event.source.postMessage({protocol,id:data.id,error:'Another hub operation is running.'},session.origin); return; }
    try {
      session.busy = true;
      session.operationId=data.id;session.cancelled=false;
      let result;
      if (data.op === 'inspect') result = snapshot(session);
      else if (data.op === 'act') result = await execute(session,data.action,data.revision);
      else if (data.op === 'finish') {
         
        if(data.completed===true)document.querySelector('#overlay.open')?.click();
        result={ok:true};
      }
      else throw new Error('Unsupported bridge request.');
      event.source.postMessage({protocol,id:data.id,result},session.origin);
    } catch (error) {
      event.source.postMessage({protocol,id:data.id,error:error.message},session.origin);
    } finally { session.busy = false; }
  });
   
  new MutationObserver(() => { for (const [frame,session] of frames) if (!frame.isConnected) {session.follow?.();session.layout?.disconnect();frames.delete(frame);} }).observe(document.body,{childList:true,subtree:true});
  contentRenderers.tagim = () => {
    const root = document.createElement('div');
    root.className = 'orbe-app'; root.dataset.orbeWidget = '';
    const status = document.createElement('div'); status.className = 'orbe-load-error'; status.hidden = true; status.setAttribute('role','status');
    const frame = document.createElement('iframe'); frame.title = 'ORB-E assistant'; frame.allow = 'microphone; autoplay';
    function load(value) {
      const url = new URL(value);
      if (url.username || url.password || !(url.protocol === 'https:' && url.hostname === 'app.tagims.com') && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) throw new Error('Use https://app.tagims.com or a local ORB-E server.');
      if (location.protocol === 'file:') { status.hidden=false;status.textContent = 'Open the hub through its local launcher to use ORB-E.'; return; }
      url.searchParams.set('hub_origin',location.origin);
      url.searchParams.set('hub_embed','1');
      frames.set(frame,{origin:url.origin,targets:new Map(),busy:false,layout:frames.get(frame)?.layout,follow:frames.get(frame)?.follow}); frame.src = url.href;
      status.hidden=true;
    }
    root.configureOrbe = () => {
      const value = prompt('ORB-E app address (start your local ORB-E server first):',localStorage.getItem('hub-orbe-url') || defaultURL);
      if (!value) return;
      try { load(value); localStorage.setItem('hub-orbe-url',value); } catch(error) { status.hidden=false;status.textContent = error.message; }
    };
    root.append(frame,status);
    try { load(localStorage.getItem('hub-orbe-url') || defaultURL); } catch(error) { status.hidden=false;status.textContent = error.message; }
    const follow=attachFollower(root,frame);if(frames.has(frame))frames.get(frame).follow=follow;
    requestAnimationFrame(()=>{
      const widget=root.closest('.widget'),header=widget?.querySelector('.widget-window-header'),session=frames.get(frame);
      if(!header||!session||!root.isConnected)return;
      const sync=()=>widget.style.setProperty('--orbe-header-height',header.offsetHeight+'px');
      session.layout=new ResizeObserver(sync);session.layout.observe(header);sync();
    });
    return root;
  };
  widgetTypeLabels.tagim = 'ORB-E';
  document.querySelectorAll('[data-content-type="tagim"] span').forEach(el => { el.textContent = 'ORB-E'; });
})();

 
const HubUtilities=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function calculate(expression){const tokens=expression.replace(/×/g,'*').replace(/÷/g,'/').match(/(?:\d*\.)?\d+|[()+*/%-]/g)||[];if(tokens.join('')!==expression.replace(/\s/g,'').replace(/×/g,'*').replace(/÷/g,'/'))throw Error('Use numbers and arithmetic operators.');let i=0;function atom(){if(tokens[i]==='-'){i++;return -atom();}if(tokens[i]==='+'){i++;return atom();}let n;if(tokens[i]==='('){i++;n=sum();if(tokens[i++]!==')')throw Error('Close the parentheses.');}else{n=Number(tokens[i++]);if(!Number.isFinite(n))throw Error('Enter a complete calculation.');}while(tokens[i]==='%'){i++;n/=100;}return n;}function product(){let n=atom();while(['*','/'].includes(tokens[i])){const op=tokens[i++],v=atom();n=op==='*'?n*v:n/v;}return n;}function sum(){let n=product();while(['+','-'].includes(tokens[i])){const op=tokens[i++],v=product();n=op==='+'?n+v:n-v;}return n;}const result=sum();if(i!==tokens.length||!Number.isFinite(result))throw Error('Check the calculation.');return Number(result.toPrecision(12));}
 contentRenderers.calculator=()=>makeWidget('utility-widget calculator-widget','<form class="calculator-form"><input aria-label="Calculation" placeholder="Click here to type a calculation" autocomplete="off" inputmode="decimal" spellcheck="false"><output aria-live="polite">0</output><div class="calculator-keys">'+['C','(',')','÷','7','8','9','×','4','5','6','−','1','2','3','+','⌫','0','.','='].map(k=>`<button type="${k==='='?'submit':'button'}" data-calc="${k}">${k}</button>`).join('')+'</div></form>');
 contentRenderers.pageselector=()=>makeWidget('utility-widget page-selector-widget','<div class="page-selector-tools"><button type="button" data-pages-pin aria-pressed="false" title="Stay on top across pages">Stay on top</button><button type="button" data-pages-tiny title="Tiny mode">Tiny</button></div><select class="page-selector-compact" aria-label="Current page"></select><p class="page-selector-help">Choose a page below. Turn on Stay on top to keep this switcher visible across pages.</p><div class="page-selector-list" aria-label="Hub pages"></div><button type="button" data-pages-manage>Manage pages</button>');
 contentRenderers.reminders=()=>makeWidget('utility-widget reminders-widget','<form class="reminder-form"><input name="title" aria-label="Reminder" placeholder="What do you need to remember?" maxlength="180" required><input name="due" aria-label="Reminder date and time" type="datetime-local"><button type="submit">Add reminder</button></form><p class="reminder-status" role="status"></p><div class="manual-reminder-list"></div>');
 Object.assign(widgetTypeLabels,{calculator:'Calculator',pageselector:'Pages',reminders:'Reminders'});
 function init(widget,type){const root=widget.querySelector('.utility-widget');if(!root)return;
 if(type==='calculator'){
   const form=root.querySelector('form'),input=form.querySelector('input'),output=form.querySelector('output');
   const clear=()=>{input.value='';output.textContent='0';};
   form.onsubmit=e=>{e.preventDefault();try{const value=calculate(input.value.replace(/−/g,'-'));output.textContent=value;input.value=String(value);input.select();}catch(err){output.textContent=err.message;}input.focus();};
   input.onkeydown=e=>{
     e.stopPropagation();
     const numpad={Numpad0:'0',Numpad1:'1',Numpad2:'2',Numpad3:'3',Numpad4:'4',Numpad5:'5',Numpad6:'6',Numpad7:'7',Numpad8:'8',Numpad9:'9',NumpadDecimal:'.',NumpadAdd:'+',NumpadSubtract:'-',NumpadMultiply:'*',NumpadDivide:'/'};
     if(numpad[e.code]){e.preventDefault();input.setRangeText(numpad[e.code],input.selectionStart,input.selectionEnd,'end');return;}
     if(e.key==='Escape'){e.preventDefault();clear();}
     else if(e.key==='Enter'||e.key==='='){e.preventDefault();form.requestSubmit();}
     else if(e.code==='NumpadDecimal'&&e.key===','){e.preventDefault();input.setRangeText('.',input.selectionStart,input.selectionEnd,'end');}
   };
   root.onclick=e=>{const key=e.target.closest('[data-calc]')?.dataset.calc;if(!key||key==='=')return;
     if(key==='C')clear();
     else if(key==='⌫'){const start=input.selectionStart,end=input.selectionEnd;input.setRangeText('',start===end?Math.max(0,start-1):start,end,'end');}
     else input.setRangeText(key,input.selectionStart,input.selectionEnd,'end');
     input.focus();
   };return;
 }
 if(type==='pageselector'){const render=()=>{const ws=HubLayouts.capture();root.querySelector('.page-selector-compact').innerHTML=ws.pages.map((p,i)=>`<option value="${i}" ${ws.activePageId===p.pageId?'selected':''}>${esc(p.name)}</option>`).join('');root.querySelector('[data-pages-pin]').setAttribute('aria-pressed',String(widget.hasAttribute('data-hub-floating-page')));root.querySelector('.page-selector-list').innerHTML=ws.pages.map((p,i)=>`<button type="button" data-hub-page="${i}" ${ws.activePageId===p.pageId?'aria-current="page"':''}><span class="page-selector-index">${String(i+1).padStart(2,'0')}</span><span>${esc(p.name)}<small>${p.widgets.filter(w=>w.visible).length} widgets</small></span><span aria-hidden="true">↗</span></button>`).join('');};root.querySelector('.page-selector-compact').onchange=e=>HubLayouts.goToPage(Number(e.target.value));root.onclick=e=>{if(e.target.closest('[data-pages-manage]')){HubLayouts.editPages();return;}if(e.target.closest('[data-pages-pin]')){HubLayouts.setFloating(widget,!widget.hasAttribute('data-hub-floating-page'));return;}if(e.target.closest('[data-pages-tiny]')){for(const [key,value] of Object.entries({width:200,height:200}))widget._applyLocalValue('--widget-'+key,value,true);queueResponsiveState(widget);HubLayouts.markDirty();return;}const b=e.target.closest('[data-hub-page]');if(b)HubLayouts.goToPage(Number(b.dataset.hubPage));};document.addEventListener('hub-pages-changed',render);widget._destroyUtility=()=>document.removeEventListener('hub-pages-changed',render);render();return;}
 if(type==='reminders'&&HubWidgetRefresh.initTasks(widget,type))return;
 if(type==='reminders'){const key='hub-manual-reminders-'+widget.id,form=root.querySelector('form'),list=root.querySelector('.manual-reminder-list'),status=root.querySelector('.reminder-status');let items=[],editing=null;try{items=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(items))items=[];}catch{}const persist=()=>{try{localStorage.setItem(key,JSON.stringify(items));status.textContent='Saved on this browser.';}catch{status.textContent='Storage is full; these changes are not saved.';}};const render=()=>{list.innerHTML=items.length?items.slice().sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'9999').localeCompare(b.due||'9999')).map(r=>`<div class="manual-reminder ${r.done?'is-done':''}" data-reminder-id="${r.id}"><input type="checkbox" aria-label="Complete ${esc(r.title)}" ${r.done?'checked':''}><button type="button" data-reminder-edit><strong>${esc(r.title)}</strong><small>${r.due?(new Date(r.due)<new Date()&&!r.done?'Due · ':'')+esc(new Date(r.due).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'No date'}</small></button><button type="button" data-reminder-remove aria-label="Delete ${esc(r.title)}">×</button></div>`).join(''):'<p class="utility-empty">A little space for what matters next.<br>Add your first reminder above.</p>';};form.onsubmit=e=>{e.preventDefault();const title=form.elements.title.value.trim();if(!title)return;const entry=items.find(r=>r.id===editing);if(entry){entry.title=title;entry.due=form.elements.due.value;}else items.push({id:crypto.randomUUID(),title,due:form.elements.due.value,done:false});editing=null;form.reset();form.querySelector('button').textContent='Add reminder';persist();render();};list.onchange=e=>{const row=e.target.closest('[data-reminder-id]'),entry=items.find(r=>r.id===row?.dataset.reminderId);if(entry){entry.done=e.target.checked;persist();render();}};list.onclick=e=>{const row=e.target.closest('[data-reminder-id]'),entry=items.find(r=>r.id===row?.dataset.reminderId);if(!entry)return;if(e.target.closest('[data-reminder-edit]')){editing=entry.id;form.elements.title.value=entry.title;form.elements.due.value=entry.due;form.querySelector('button').textContent='Save reminder';form.elements.title.focus();}if(e.target.closest('[data-reminder-remove]')){items=items.filter(r=>r.id!==entry.id);persist();render();}};render();}
 }
 return {init,calculate};
})();

 
const HubWidgetRefresh=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const states={calendar:['red','Calendar events not connected'],tagim:['orange','Dedicated session'],gmail:['red','Account connection pending'],drive:['red','Account connection pending'],music:['red','Pandora playback pending'],youtube:['green','Public video playback verified; no account required'],photos:['orange','Core working; cloud tools incomplete'],orbe:['orange','Dedicated session'],gestures:['orange','Dedicated session']};
 const readiness=t=>states[t]||['green','Working'];
 function markup(reminder){return makeWidget('utility-widget task-app',`<header class="task-app-heading"><strong>${reminder?'Remember what matters':'Your tasks'}</strong><span class="task-counter"></span></header><form class="task-compose"><input name="title" aria-label="${reminder?'Reminder':'New task'}" placeholder="${reminder?'What do you want to remember?':'What needs doing?'}" maxlength="180" required autocomplete="off"><button type="submit">Add</button>${reminder?'<label class="task-date">When<input name="due" aria-label="Reminder date and time" type="datetime-local"></label><div class="task-quick-dates"><button type="button" data-when="hour">In 1 hour</button><button type="button" data-when="today">Tonight</button><button type="button" data-when="tomorrow">Tomorrow</button><button type="button" data-when="none">No date</button></div>':''}<button type="button" data-cancel-edit hidden>Cancel edit</button></form><div class="task-tabs" role="group" aria-label="List views"><button type="button" data-view="active" aria-pressed="true">${reminder?'Upcoming':'To do'}</button><button type="button" data-view="done" aria-pressed="false">Completed</button>${reminder?'':'<button type="button" data-view="projects" aria-pressed="false">Project actions</button>'}</div><p class="task-status" role="status">${reminder?'Reminders appear here while the Hub is open.':'Saved on this browser.'}</p><div class="task-items"></div><div class="task-projects" hidden></div>`);}
 contentRenderers.todo=()=>markup(false);contentRenderers.reminders=()=>markup(true);
 function initTasks(widget,type){
  const root=widget.querySelector('.task-app');if(!root)return false;
  const reminder=type==='reminders',key=reminder?'hub-manual-reminders-'+widget.id:'hub-todo-items-v1-'+widget.id;
  const form=root.querySelector('form'),list=root.querySelector('.task-items'),status=root.querySelector('.task-status');let items=[],view='active',editing=null,undo=null;
  try{const saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved))items=saved.filter(x=>x&&typeof(reminder?x.title:x.text)==='string').map(x=>({...x,id:String(x.id||crypto.randomUUID()),done:!!x.done}));}catch{}
  const title=x=>reminder?x.title:x.text;
  function save(){try{localStorage.setItem(key,JSON.stringify(items));return true;}catch{status.textContent='Storage is full. Changes are not saved.';return false;}}
  function notice(message){status.textContent=message;if(undo){const b=document.createElement('button');b.type='button';b.textContent='Undo';b.onclick=()=>{items.splice(Math.min(undo.index,items.length),0,undo.item);undo=null;const ok=save();render();if(ok)notice('Restored.');};status.append(' ',b);}}
  function render(){root.querySelector('.task-counter').textContent=items.filter(x=>!x.done).length+' remaining';list.hidden=view==='projects';root.querySelector('.task-projects').hidden=view!=='projects';root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));let shown=items.filter(x=>view==='done'?x.done:!x.done);if(reminder)shown=shown.slice().sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
   list.innerHTML=shown.length?shown.map(x=>{const overdue=reminder&&x.due&&!x.done&&new Date(x.due)<=new Date();return `<article class="task-row ${x.done?'is-done':''} ${overdue?'is-overdue':''}" data-task-id="${esc(x.id)}"><input type="checkbox" ${x.done?'checked':''} aria-label="${x.done?'Reopen':'Complete'} ${esc(title(x))}"><button type="button" class="task-edit" aria-label="Edit ${esc(title(x))}"><strong>${esc(title(x))}</strong>${reminder?`<small>${x.due?(overdue?'Due · ':'')+esc(new Date(x.due).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'Anytime'}</small>`:''}</button><button type="button" data-remove aria-label="Delete ${esc(title(x))}">×</button></article>`;}).join(''):`<div class="task-empty"><span aria-hidden="true">✓</span><strong>${view==='done'?'Nothing completed yet':'You’re all caught up'}</strong><p>${view==='done'?'Completed items will appear here.':'Add something above to get started.'}</p></div>`;
  }
  function reset(){editing=null;form.reset();form.querySelector('[type=submit]').textContent='Add';form.querySelector('[data-cancel-edit]').hidden=true;}
  form.onsubmit=e=>{e.preventDefault();const text=form.elements.title.value.trim();if(!text)return;const entry=items.find(x=>x.id===editing),wasEdit=!!editing;if(entry){if(reminder){entry.title=text;entry.due=form.elements.due.value;}else entry.text=text;}else items.push({id:crypto.randomUUID(),...(reminder?{title:text,due:form.elements.due.value}:{text}),done:false});reset();view='active';undo=null;const ok=save();render();if(ok)notice(wasEdit?'Changes saved.':reminder?'Reminder added.':'Task added.');form.elements.title.focus();};
  root.onclick=e=>{const tab=e.target.closest('[data-view]');if(tab){view=tab.dataset.view;render();return;}if(e.target.closest('[data-cancel-edit]')){reset();return;}const when=e.target.closest('[data-when]');if(when){const d=new Date();if(when.dataset.when==='none')form.elements.due.value='';else{if(when.dataset.when==='hour')d.setHours(d.getHours()+1);else if(when.dataset.when==='today'){d.setHours(18,0,0,0);if(d<=new Date())d.setDate(d.getDate()+1);}else{d.setDate(d.getDate()+1);d.setHours(9,0,0,0);}form.elements.due.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}return;}
   const entry=items.find(x=>x.id===e.target.closest('[data-task-id]')?.dataset.taskId);if(!entry)return;if(e.target.closest('[data-remove]')){undo={item:entry,index:items.indexOf(entry)};items=items.filter(x=>x!==entry);if(editing===entry.id)reset();const ok=save();render();if(ok)notice('Removed.');}else if(e.target.closest('.task-edit')){editing=entry.id;form.elements.title.value=title(entry);if(reminder)form.elements.due.value=entry.due||'';form.querySelector('[type=submit]').textContent='Save';form.querySelector('[data-cancel-edit]').hidden=false;form.elements.title.focus();form.elements.title.select();}};
  list.onchange=e=>{const entry=items.find(x=>x.id===e.target.closest('[data-task-id]')?.dataset.taskId);if(!entry)return;entry.done=e.target.checked;undo=null;const ok=save();render();if(ok)notice(entry.done?'Completed. Find it in Completed.':'Moved back to your list.');};
  if(!reminder&&window.OpsProcessingTasks)root.querySelector('.task-projects').append(OpsProcessingTasks.mount());
  const sync=e=>{if(e.key!==key)return;try{const saved=JSON.parse(e.newValue||'[]');if(Array.isArray(saved)){items=saved;render();}}catch{}};addEventListener('storage',sync);const timer=reminder?setInterval(()=>{if(root.isConnected&&!document.hidden)render();},30000):null;widget._destroyUtility=()=>{clearInterval(timer);removeEventListener('storage',sync);};render();return true;
 }
 function service(title,url,copy){return makeWidget('utility-widget service-widget',`<div class="service-mark" aria-hidden="true">${esc(title[0])}</div><h2>${title}</h2><p>${copy}</p><a class="service-open" href="${url}" target="_blank" rel="noopener noreferrer">Open ${title} ↗</a><small>Opens in a separate tab.</small>`);}
 contentRenderers.gmail=()=>service('Gmail','https://mail.google.com/','Your inbox is not connected to the Hub yet. Open Gmail to read and send mail.');
 contentRenderers.drive=()=>service('Google Drive','https://drive.google.com/','Your files are not connected to the Hub yet. Open Drive to manage them, or use File Drop for files stored on this device.');
 contentRenderers.music=()=>service('Pandora','https://www.pandora.com/','Listen on Pandora. Playback inside the Hub is pending; your stations and account stay on Pandora.');
 contentRenderers.youtube=()=>makeWidget('utility-widget youtube-app','<form class="youtube-form"><input name="video" aria-label="YouTube video link" placeholder="Paste a YouTube video link" required><button type="submit">Load video</button></form><p class="youtube-status" role="status">Paste a video link to watch here.</p><div class="youtube-player"></div><a href="https://www.youtube.com/" target="_blank" rel="noopener">Open YouTube ↗</a>');
 function videoId(value){if(/^[\w-]{11}$/.test(value))return value;let u;try{u=new URL(value);}catch{return null;}if(!['https:','http:'].includes(u.protocol))return null;const host=u.hostname.toLowerCase();let id;if(host==='youtu.be')id=u.pathname.split('/')[1];else if(['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(host))id=u.pathname==='/watch'?u.searchParams.get('v'):/^\/(embed|shorts|live)\//.test(u.pathname)?u.pathname.split('/')[2]:null;return /^[\w-]{11}$/.test(id||'')?id:null;}
 function initYoutube(widget){const root=widget.querySelector('.youtube-app');if(!root)return;const form=root.querySelector('form'),status=root.querySelector('.youtube-status'),key='hub-youtube-video-'+widget.id;function load(value){const id=videoId(value);if(!id){status.textContent='Use a YouTube video link, Shorts link, or 11-character video ID.';return;}root.querySelector('a').href='https://www.youtube.com/watch?v='+id;form.elements.video.value=value;if(location.protocol==='file:'){status.textContent='Use the localhost preview or hosted Hub to play here, or open this video on YouTube.';return;}const frame=document.createElement('iframe');frame.title='YouTube video player';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';frame.allowFullscreen=true;frame.src='https://www.youtube.com/embed/'+id+'?playsinline=1';root.querySelector('.youtube-player').replaceChildren(frame);status.textContent='If this video blocks embedding, use Open on YouTube below.';root.querySelector('a').textContent='Open this video on YouTube ↗';try{localStorage.setItem(key,value);}catch{status.textContent+=' Link could not be saved.';}}form.onsubmit=e=>{e.preventDefault();load(form.elements.video.value.trim());};try{const saved=localStorage.getItem(key);if(saved)load(saved);}catch{}}
 function groupMenu(grid){const buttons=[...grid.querySelectorAll('.widget-library-item')];for(const [color,label] of [['green','Working'],['orange','Needs attention / dedicated session'],['red','Not fully connected']]){const section=document.createElement('section');section.className='widget-readiness-group';section.dataset.readiness=color;section.innerHTML=`<h3><i aria-hidden="true"></i>${label}</h3><div class="widget-readiness-grid"></div>`;for(const b of buttons){const [state,detail]=readiness(b.dataset.contentType);if(state!==color)continue;b.dataset.readiness=state;b.title+=' · '+detail;section.lastElementChild.append(b);}if(section.lastElementChild.children.length)grid.append(section);}}
 return {initTasks,initYoutube,readiness,groupMenu,videoId};
})();

 
const HubFileDrop=(()=>{
 const DB='hub-file-drop-v1';let opening;
 function database(){return opening??=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore('files',{keyPath:'id'});r.result.createObjectStore('blobs');};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();opening=null;};resolve(r.result);};r.onerror=()=>{opening=null;reject(r.error);};});}
 async function read(store,key){const db=await database();return new Promise((resolve,reject)=>{const t=db.transaction(store),r=key===undefined?t.objectStore(store).getAll():t.objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
 async function write(action){const db=await database();return new Promise((resolve,reject)=>{const t=db.transaction(['files','blobs'],'readwrite');action(t);t.oncomplete=()=>{document.dispatchEvent(new Event('hub-files-changed'));resolve();};t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('File change was not saved.'));});}
 async function add(file){const row={id:crypto.randomUUID(),name:file.name||'Untitled',type:file.type||'application/octet-stream',size:file.size,added:Date.now(),modified:file.lastModified||Date.now()};await write(t=>{t.objectStore('files').put(row);t.objectStore('blobs').put(file,row.id);});return row;}
 const size=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
 const kind=r=>r.type.startsWith('image/')?'Image':r.type.startsWith('audio/')?'Audio':r.type==='application/pdf'||/\.pdf$/i.test(r.name)?'PDF':r.type.startsWith('text/')?'Text':'File';
 const error=e=>e?.name==='QuotaExceededError'?'Device storage is full. Download or remove files to free space.':e?.message||'File could not be saved.';
 function button(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;}
 contentRenderers.filedrop=()=>makeWidget('file-drop','<div class="file-drop-toolbar"><label class="file-drop-add">Add files<input type="file" multiple hidden></label><a href="https://drive.google.com/" target="_blank" rel="noopener noreferrer">Open Drive ↗</a></div><input class="file-drop-search" type="search" aria-label="Find files" placeholder="Find files"><div class="file-drop-zone" tabindex="0" role="button" aria-label="Drop files or choose files">Drop files here</div><p class="file-drop-storage-note">Saved in this browser on this device. Not uploaded to Drive. Download files to keep a separate copy.</p><p class="file-drop-status" role="status">Files stay on this device.</p><div class="file-drop-list"></div>');
 widgetTypeLabels.filedrop='File Drop';
 function init(widget){const root=widget.querySelector('.file-drop');if(!root)return;const input=root.querySelector('input[type=file]'),search=root.querySelector('input[type=search]'),list=root.querySelector('.file-drop-list'),status=root.querySelector('.file-drop-status'),zone=root.querySelector('.file-drop-zone');let disposed=false,busy=false,revision=0,urls=[],dialog=null,rows=[];
 const release=()=>{urls.forEach(URL.revokeObjectURL);urls=[];};
 async function download(row){try{const data=await read('blobs',row.id);if(!data)throw Error('File bytes are unavailable.');const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download=row.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){status.textContent=error(e);}}
 async function preview(row){try{const blob=await read('blobs',row.id);if(!blob)throw Error('File bytes are unavailable.');if(disposed)return;dialog?.close();const d=document.createElement('dialog');dialog=d;d.className='file-drop-preview';d.setAttribute('aria-label',row.name);const header=document.createElement('header'),title=document.createElement('strong');title.textContent=row.name;const close=button('×',()=>d.close());close.setAttribute('aria-label','Close preview');header.append(title,close);const body=document.createElement('div');body.className='file-drop-preview-body';let url;const type=kind(row);if(type==='Image'||type==='Audio'){url=URL.createObjectURL(blob);const media=document.createElement(type==='Image'?'img':'audio');media.src=url;if(type==='Image')media.alt=row.name;else media.controls=true;body.append(media);}else if(type==='PDF'){
 const bytes=new Uint8Array(await blob.arrayBuffer());if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw Error('This file is not a valid PDF.');
 const pdfjs=await import(new URL('assets/vendor/documents/pdf.mjs',document.baseURI));pdfjs.GlobalWorkerOptions.workerSrc=new URL('assets/vendor/documents/pdf.worker.mjs',document.baseURI).href;
 const task=pdfjs.getDocument({data:bytes,isEvalSupported:false});const pdf=await task.promise;const canvas=document.createElement('canvas'),nav=document.createElement('div'),count=document.createElement('span');nav.className='file-drop-pdf-nav';let page=1,rendering=false;const previous=button('‹',()=>paint(page-1)),next=button('›',()=>paint(page+1));previous.setAttribute('aria-label','Previous PDF page');next.setAttribute('aria-label','Next PDF page');nav.append(previous,count,next);body.append(nav,canvas);
 async function paint(number){if(rendering||number<1||number>pdf.numPages)return;rendering=true;page=number;previous.disabled=next.disabled=true;try{const sheet=await pdf.getPage(page),natural=sheet.getViewport({scale:1}),view=sheet.getViewport({scale:Math.min(1.8,1000/natural.width)});canvas.width=view.width;canvas.height=view.height;await sheet.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;count.textContent=page+' / '+pdf.numPages;}finally{rendering=false;previous.disabled=page===1;next.disabled=page===pdf.numPages;}}await paint(1);d.addEventListener('close',()=>task.destroy(),{once:true});
 }else if(type==='Text'||/\.(txt|md|csv|json|log)$/i.test(row.name)){const pre=document.createElement('pre');pre.textContent=await blob.slice(0,512000).text();body.append(pre);}else{const message=document.createElement('p');message.textContent='Preview unavailable. Download to open this file.';body.append(message);}if(disposed){if(url)URL.revokeObjectURL(url);d.dispatchEvent(new Event('close'));return;}d.append(header,body,button('Download',()=>download(row)));d.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url);d.querySelector('audio')?.pause();d.remove();if(dialog===d)dialog=null;},{once:true});document.body.append(d);d.showModal();}catch(e){status.textContent=error(e);}}
 async function render(){const token=++revision;try{const all=await read('files');if(disposed||token!==revision)return;rows=all.sort((a,b)=>b.added-a.added);release();list.replaceChildren();const matching=rows.filter(r=>r.name.toLowerCase().includes(search.value.toLowerCase()));for(const row of matching.slice(0,100)){const item=document.createElement('div');item.className='file-drop-row';item.dataset.fileId=row.id;const open=button('',()=>preview(row));open.className='file-drop-open';const badge=document.createElement('span');badge.className='file-drop-kind';badge.textContent=kind(row);const name=document.createElement('span');name.textContent=row.name;name.title=row.name;const meta=document.createElement('small');meta.textContent=size(row.size);open.append(badge,name,meta);const actions=document.createElement('details');const summary=document.createElement('summary');summary.textContent='•••';summary.setAttribute('aria-label','Actions for '+row.name);actions.append(summary,button('Download',()=>download(row)),button('Rename',async()=>{const name=prompt('Rename file',row.name)?.trim();if(!name||name===row.name)return;try{await write(t=>t.objectStore('files').put({...row,name:name.slice(0,240)}));}catch(e){status.textContent=error(e);}}),button('Delete',async()=>{if(!confirm('Delete "'+row.name+'" from File Drop?'))return;try{await write(t=>{t.objectStore('files').delete(row.id);t.objectStore('blobs').delete(row.id);});}catch(e){status.textContent=error(e);}}));item.append(open,actions);list.append(item);}if(!matching.length){const empty=document.createElement('p');empty.className='file-drop-empty';empty.textContent=rows.length?'No matching files.':'Documents, images, audio, and more.';list.append(empty);}if(!busy)status.textContent=rows.length+' files · '+size(rows.reduce((n,r)=>n+r.size,0))+' · This device';if(matching.length>100)status.textContent+=' · Showing first 100; search to narrow';}catch(e){status.textContent=error(e);}}
 async function ingest(files){if(busy){status.textContent='Saving files. Please wait before adding more.';return;}const batch=Array.from(files||[]);if(!batch.length)return;busy=true;input.disabled=true;let saved=0;try{for(const file of batch){status.textContent='Saving '+file.name+'…';await add(file);saved++;}status.textContent=saved+' file'+(saved===1?'':'s')+' saved on this device.';}catch(e){status.textContent=saved+' saved. '+error(e);}finally{busy=false;input.disabled=false;input.value='';}}
 input.onchange=()=>ingest(input.files);search.oninput=render;zone.onclick=()=>input.click();zone.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click();}};
 root.ondragover=e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';root.classList.add('is-file-over');}};
 root.ondragleave=e=>{if(!root.contains(e.relatedTarget))root.classList.remove('is-file-over');};
 root.ondrop=e=>{if(!e.dataTransfer?.files.length)return;e.preventDefault();e.stopPropagation();root.classList.remove('is-file-over');ingest(e.dataTransfer.files);};
 root.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();ingest(e.clipboardData.files);}};
 document.addEventListener('hub-files-changed',render);widget._destroyUtility=()=>{disposed=true;revision++;release();dialog?.close();document.removeEventListener('hub-files-changed',render);};render();
 }
 return {init};
})();

 
(() => {
  'use strict';
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  class Stabilizer {
    constructor(){this.previous=null;this.velocity=[0,0];this.anchor=null;this.dwell=0;this.cooldown=0;}
    apply(position,target,dt,stability=.82,response=[1,1]){
      dt=clamp(dt,.001,.2);const s=clamp(stability),weight=s*s,previous=this.previous||position;
      this.previous=target.slice();const step=distance(target,previous),blend=1-Math.exp(-dt/.045);
      this.velocity=this.velocity.map((v,i)=>v+blend*((target[i]-previous[i])/dt-v));
      const speed=Math.hypot(...this.velocity),radius=.004+.007*weight;
      this.anchor ||= target.slice();const fast=step>.008&&step/dt>.8;
      if(fast||distance(target,this.anchor)>radius){this.anchor=target.slice();this.dwell=0;this.cooldown=.12;}
      else{this.cooldown=Math.max(0,this.cooldown-dt);this.dwell=this.cooldown===0&&speed<.18?this.dwell+dt:Math.max(0,this.dwell-2*dt);}
      let hover=clamp((this.dwell-.12)/.28),motion=clamp((speed-.02)/.58);
      hover=hover*hover*(3-2*hover);motion=fast?1:motion*motion*(3-2*motion);
      const d=distance(position,target),deadzone=(.001+.002*s)*(1-weight*motion)+weight*(.0015*(1-motion)+.008*hover);
      if(d<=deadzone)return position.map((p,i)=>target[i]===0||target[i]===1?target[i]:p);
      const legacy=(.025+.055*s)/(1+10*d),adaptive=(.030+.065*s)*(1-motion)+.006*motion;
      const fraction=(1-Math.exp(-dt/(legacy*(1-weight)+adaptive*weight)))*(d-deadzone)/d;
      return position.map((p,i)=>clamp(p+Math.min(1,fraction*response[i])*(target[i]-p)));
    }
  }
  function classify(hand,aspect=1,sensitivity=.6){
    if(!Array.isArray(hand)||hand.length!==21||hand.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z??0)))return 'NO HAND';
    const point=i=>[hand[i].x*aspect,hand[i].y,(hand[i].z||0)*aspect],dist=(a,b)=>distance(point(a),point(b));
    const angle=(a,b,c)=>{const p=point(b),u=point(a).map((v,i)=>v-p[i]),v=point(c).map((x,i)=>x-p[i]);return Math.acos(clamp(u.reduce((s,x,i)=>s+x*v[i],0)/Math.max(Math.hypot(...u)*Math.hypot(...v),1e-9),-1,1))*180/Math.PI;};
    const extended=[],curled=[],relaxed=[];const s=clamp(sensitivity);
    for(const mcp of [5,9,13,17]){
      const pip=mcp+1,dip=mcp+2,tip=mcp+3,bend=angle(mcp,pip,tip),reach=dist(mcp,tip)/Math.max(dist(mcp,pip)+dist(pip,dip)+dist(dip,tip),1e-6);
      extended.push(bend>150&&dist(tip,0)>dist(pip,0)*1.08);
      curled.push(bend<125&&dist(tip,0)<dist(pip,0)*1.2);
      relaxed.push((bend<145+15*s||reach<.68+.20*s)&&dist(tip,0)<dist(pip,0)*(1.12+.20*s));
    }
    if(curled.every(Boolean)&&hand[4].y<hand[3].y-.025&&hand[4].y<hand[2].y-.04&&dist(4,0)>dist(3,0)*1.10)return 'THUMBS UP';
    const palm=Math.max(dist(5,17),dist(0,9)*.7,1e-6),tips=[8,12,16,20];
    if(extended[0]&&extended[1]&&curled[2]&&curled[3])return dist(8,12)/palm<.5?'SWIPE':'PEACE';
    const span=Math.max(...tips.flatMap(a=>tips.map(b=>dist(a,b)))),thumbGap=tips.reduce((sum,i)=>sum+dist(i,4),0)/4;
    if((span/palm<.65+.25*s&&thumbGap/palm<.70+.30*s)||(relaxed.filter(Boolean).length>=3&&extended.filter(Boolean).length<=1))return 'CLOSED';
    return extended.every(Boolean)?'OPEN PALM':'HOLD';
  }
  class Controller {
    constructor(output){this.output=output;this.steadiness=.82;this.cursorSpeed=1;this.edgeAcceleration=.4;this.closeSensitivity=.6;this.enabled=false;this.position=null;this.reset();}
    reset(){if(this.swipeTracking)this.output.swipeEnd?.(true);this.swipeTracking=false;this.swipeLast=null;this.swipeVelocity=0;const held=this.down;this.down=false;if(held)this.output.cancel();this.dragging=false;this.ready=false;this.openSince=null;this.closeSince=null;this.lastClosed=null;this.last=null;this.peaceSince=null;this.peaceLatched=false;this.swipeOrigin=null;this.swipeSince=null;this.swipeExit=null;this.swipeLatched=false;this.anchor=null;this.filter=new Stabilizer();}
    start(){this.reset();this.enabled=true;}
    stop(){this.reset();this.enabled=false;}
    recenter(){this.reset();this.position=[.5,.5];if(this.enabled)this.output.move(...this.position);}
    map(point){return point.map(v=>clamp((v-.15)/.70));}
    response(){return (this.position||[.5,.5]).map((v,i)=>clamp(this.cursorSpeed,.25,3)*(1+2*clamp(this.edgeAcceleration)*clamp((Math.abs(v-.5)-.20)/.30)**2*(i===1&&v>.5?1.25:1)));}
    anchored(point){const mapped=this.map(point);if(!this.anchor)return mapped;return mapped.map((v,i)=>{const [a,p]=[this.anchor.raw[i],this.anchor.cursor[i]];if(a<=0||a>=1)return v;return clamp(v<=a?p*v/a:p+(1-p)*(v-a)/(1-a));});}
    feed(hand,aspect,now){
      const pose=classify(hand,aspect,this.closeSensitivity);const palm=pose==='NO HAND'?null:[1-[0,5,9,13,17].reduce((s,i)=>s+hand[i].x,0)/5,[0,5,9,13,17].reduce((s,i)=>s+hand[i].y,0)/5];
      this.update(palm,pose,now);return pose;
    }
    update(point,pose,now){
      if(!this.enabled)return;
      if(!point||point.some(v=>!Number.isFinite(v))||!Number.isFinite(now)){this.reset();return;}
      if(this.last!==null&&now-this.last>.30)this.reset();
      const dt=this.last===null?.033:clamp(now-this.last,.001,.2);this.last=now;
      if(pose==='SWIPE'){
        const wasDown=this.down;this.down=false;if(wasDown)this.output.cancel();if(!this.enabled)return;
        this.dragging=false;this.ready=false;this.openSince=null;this.closeSince=null;this.peaceSince=null;this.peaceLatched=false;this.swipeExit=null;
        this.swipeOrigin ||= point.slice();this.swipeSince ??= now;
        const dx=point[0]-this.swipeOrigin[0],dy=point[1]-this.swipeOrigin[1];
        if(this.swipeLast)this.swipeVelocity=.55*this.swipeVelocity+.45*(point[0]-this.swipeLast.x)/Math.max(.001,now-this.swipeLast.time);
        this.swipeLast={x:point[0],time:now};
        if(!this.swipeTracking&&this.output.swipeBegin&&Math.abs(dx)>.02&&Math.abs(dx)>Math.abs(dy)*1.5)this.swipeTracking=this.output.swipeBegin()!==false;
        if(this.swipeTracking)this.output.swipeMove?.(dx,this.swipeVelocity);
        if(!this.swipeLatched&&now-this.swipeSince>=.12&&Math.abs(dx)>=.14&&Math.abs(dx)>Math.abs(dy)*1.5){
          this.swipeLatched=true;if(!this.output.swipeBegin)this.output.swipe?.(dx<0?'next':'previous');
        }
        return;
      }
       
      if(this.swipeOrigin){
        this.swipeExit ??= now;if(now-this.swipeExit<.18)return;
        if(this.swipeTracking)this.output.swipeEnd?.(false);
        this.swipeTracking=false;this.swipeLast=null;this.swipeVelocity=0;this.swipeOrigin=null;this.swipeSince=null;this.swipeExit=null;this.swipeLatched=false;
      }
      if(pose==='PEACE'){
        const wasDown=this.down;this.down=false;if(wasDown)this.output.cancel();this.ready=false;this.openSince=null;this.closeSince=null;
        this.peaceSince ??= now;
        if(!this.peaceLatched&&now-this.peaceSince>=.35){this.recenter();this.peaceLatched=true;this.peaceSince=now;}
        return;
      }
      this.peaceSince=null;this.peaceLatched=false;
      if(pose==='OPEN PALM'){
        if(this.down){this.down=false;this.output.release(this.dragging);this.dragging=false;if(!this.enabled)return;}
        this.closeSince=null;this.lastClosed=null;this.openSince ??= now;
        if(!this.ready){
          if(now-this.openSince<.12)return;
          this.position ||= this.map(point);this.anchor={raw:this.map(point),cursor:this.position.slice()};this.filter=new Stabilizer();this.ready=true;this.output.move(...this.position);return;
        }
        this.position=this.filter.apply(this.position,this.anchored(point),dt,this.steadiness,this.response());this.output.move(...this.position);return;
      }
      this.openSince=null;
      if(pose==='CLOSED'){
        if(!this.ready&&!this.down)return;
        this.closeSince ??= now;this.lastClosed=now;
        if(!this.down&&now-this.closeSince>=.07){
          this.down=true;this.ready=false;this.pressedAt=now;this.origin=point.slice();this.pressPosition=this.position.slice();this.filter=new Stabilizer();this.output.press();
        }
        if(this.down){
          if(!this.dragging&&now-this.pressedAt>=.18&&distance(point,this.origin)>.018)this.dragging=true;
          if(this.dragging){const target=point.map((v,i)=>clamp(this.pressPosition[i]+(v-this.origin[i])/.70*clamp(this.cursorSpeed,.25,3)));this.position=this.filter.apply(this.position,target,dt,this.steadiness,this.response());this.output.move(...this.position);}
        }
        return;
      }
      this.ready=false;this.closeSince=null;
      if(this.down&&(this.lastClosed===null||now-this.lastClosed>.12)){this.down=false;this.dragging=false;this.output.cancel();}
    }
  }
  const api={Controller,Stabilizer,classify};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else window.GestureEngine=api;
})();

 
window.GesturePointer = (() => {
  'use strict';
  const ID=2147483000;
  let active=null;
  function attach(widget,onState=()=>{}) {
    let overlay,shadow,dot,readout,menu,capture=null,pressed=null,hover=null,origin=null,htmlDrag=null,transfer=null;
    let x=innerWidth/2,y=innerHeight/2,lastFrame=0,watchdog=0,mode='point',rangeChanged=false,disposed=false,lastClick=null,clickCount=0;
    const originals={},wrappers={};
    const enabled=()=>active===session&&engine.enabled;
    const eventOptions=extra=>({bubbles:true,cancelable:true,composed:true,view:window,pointerId:ID,pointerType:'mouse',isPrimary:true,clientX:x,clientY:y,button:0,buttons:pressed?1:0,...extra});
    function pointer(target,type,extra={}){return target?.dispatchEvent(new PointerEvent(type,eventOptions(extra)));}
    function mouse(target,type,extra={}){return target?.dispatchEvent(new MouseEvent(type,eventOptions(extra)));}
    function hit(){let node=document.elementFromPoint(x,y);while(node?.shadowRoot){const child=node.shadowRoot.elementFromPoint(x,y);if(!child||child===node)break;node=child;}return node;}
    function message(text){if(readout)readout.textContent=text;}
    function installCapture(){
      for(const name of ['setPointerCapture','releasePointerCapture','hasPointerCapture']){
        originals[name]=Element.prototype[name];
        wrappers[name]=function(id){
          if(id!==ID||!enabled())return originals[name].call(this,id);
          if(name==='hasPointerCapture')return capture===this;
          if(name==='setPointerCapture'){if(capture!==this){pointer(capture,'lostpointercapture',{bubbles:false});capture=this;pointer(capture,'gotpointercapture',{bubbles:false});}}
          else if(capture===this){const old=capture;capture=null;pointer(old,'lostpointercapture',{bubbles:false});}
        };
        Element.prototype[name]=wrappers[name];
      }
    }
    function releaseCapture(){const old=capture;capture=null;if(old?.isConnected)pointer(old,'lostpointercapture',{bubbles:false});}
    function restoreCapture(){releaseCapture();for(const name of Object.keys(originals))if(Element.prototype[name]===wrappers[name])Element.prototype[name]=originals[name];}
    function show(){
      overlay=document.createElement('div');overlay.dataset.gestureOverlay='';
       
      Object.assign(overlay.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'2147483646'});
      shadow=overlay.attachShadow({mode:'open'});
      shadow.innerHTML=`<style>:host{all:initial}*{box-sizing:border-box}.dot{position:fixed;width:22px;height:22px;border:3px solid #fff;border-radius:50%;background:#007e86;box-shadow:0 0 0 2px #002f36,0 2px 10px #0008;transform:translate(-50%,-50%);pointer-events:none}.dot.down{background:#ffbf47}.bar{position:fixed;bottom:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;max-width:calc(100vw - 16px);padding:8px;border:1px solid #ffffff80;border-radius:12px;background:#10252bf2;color:white;font:12px system-ui;pointer-events:auto;flex-wrap:wrap;justify-content:center}.bar span{flex-basis:100%;text-align:center}button{font:13px system-ui;min-height:36px;border:1px solid #82c6cd;border-radius:7px;background:#173b42;color:white;padding:6px 10px;cursor:pointer}button:focus-visible{outline:2px solid white}.menu{position:fixed;overflow:auto;max-height:40vh;max-width:calc(100vw - 16px);width:260px;background:#10252b;border:1px solid #82c6cd;border-radius:8px;padding:6px;pointer-events:auto;display:grid;gap:4px}.menu[hidden]{display:none}.menu button{text-align:left}.menu button:disabled{opacity:.4}</style><div class="dot" aria-hidden="true"></div><div class="bar"><span role="status">Gesture pointer · open your palm to begin</span><button type="button" data-mode>Scroll mode: off</button><button type="button" data-center>Recenter</button><button type="button" data-stop>Stop pointer</button></div><div class="menu" hidden></div>`;
      dot=shadow.querySelector('.dot');readout=shadow.querySelector('[role=status]');menu=shadow.querySelector('.menu');
      shadow.querySelector('[data-stop]').onclick=()=>session.stop();
      shadow.querySelector('[data-center]').onclick=()=>engine.recenter();
      shadow.querySelector('[data-mode]').onclick=()=>{mode=mode==='point'?'scroll':'point';shadow.querySelector('[data-mode]').textContent='Scroll mode: '+(mode==='scroll'?'on':'off');engine.reset();};
      document.body.append(overlay);paint();
    }
    function paint(){if(dot){dot.style.left=x+'px';dot.style.top=y+'px';dot.classList.toggle('down',!!pressed);}}
    function rangeValue(el,commit=false){
      const r=el.getBoundingClientRect(),min=Number(el.min||0),max=Number(el.max||100),step=el.step==='any'?0:Number(el.step||1);
      let ratio=Math.max(0,Math.min(1,(x-r.left)/r.width));if(getComputedStyle(el).direction==='rtl')ratio=1-ratio;
      let value=min+ratio*(max-min);if(step)value=min+Math.round((value-min)/step)*step;
      const next=String(Math.max(min,Math.min(max,value)));
      if(el.value!==next){el.value=next;rangeChanged=true;el.dispatchEvent(new Event('input',{bubbles:true}));}
      if(commit&&rangeChanged){el.dispatchEvent(new Event('change',{bubbles:true}));rangeChanged=false;}
    }
    function scrollTarget(el){for(let n=el;n&&n!==document.body;n=n.parentElement){const s=getComputedStyle(n);if((/auto|scroll/.test(s.overflowY)&&n.scrollHeight>n.clientHeight)||(/auto|scroll/.test(s.overflowX)&&n.scrollWidth>n.clientWidth))return n;}return document.scrollingElement;}
    function dragEvent(el,type){if(!el)return;el.dispatchEvent(new DragEvent(type,{...eventOptions(),dataTransfer:transfer}));}
    function move(nx,ny){
      const oldX=x,oldY=y;x=Math.max(1,Math.min(innerWidth-1,nx*innerWidth));y=Math.max(1,Math.min(innerHeight-1,ny*innerHeight));paint();
      const target=hit();
      if(!pressed&&target!==hover){pointer(hover,'pointerout',{relatedTarget:target});mouse(hover,'mouseout',{relatedTarget:target});pointer(hover,'pointerleave',{bubbles:false,relatedTarget:target});mouse(hover,'mouseleave',{bubbles:false,relatedTarget:target});pointer(target,'pointerover',{relatedTarget:hover});mouse(target,'mouseover',{relatedTarget:hover});pointer(target,'pointerenter',{bubbles:false,relatedTarget:hover});mouse(target,'mouseenter',{bubbles:false,relatedTarget:hover});hover=target;}
      if(pressed&&!pressed.isConnected){engine.reset();message('Target closed · open your palm');return;}
      if(pressed&&origin.mode==='scroll'){scrollTarget(pressed)?.scrollBy({left:oldX-x,top:oldY-y,behavior:'instant'});return;}
      if(pressed instanceof HTMLInputElement&&pressed.type==='range')rangeValue(pressed);
      if(pressed&&!htmlDrag&&!capture&&Math.hypot(x-origin.x,y-origin.y)>8){const item=pressed.closest('[draggable="true"]');if(item){htmlDrag=item;transfer=new DataTransfer();dragEvent(item,'dragstart');}}
      if(htmlDrag){dragEvent(target,'dragover');return;}
      const receiver=capture||pressed||target;pointer(receiver,'pointermove',{movementX:x-oldX,movementY:y-oldY});mouse(receiver,'mousemove',{movementX:x-oldX,movementY:y-oldY});
    }
    function press(){
      const target=hit();
      if(!target||target.closest('[inert],[disabled],[aria-disabled="true"]'))return;
      if(target instanceof HTMLIFrameElement){message('Embedded app · use touch or your mouse inside it');return;}
      pressed=target;origin={x,y,mode};rangeChanged=false;paint();
      if(document.body.classList.contains('hub-page-navigation-mode'))origin.mode='point';
      else if(mode==='scroll'&&!(shadow.contains(target)&&target.closest('.bar')))return;
      origin.mode='point';
      const focus=target.closest('button,a[href],input,textarea,select,[contenteditable="true"],[tabindex]');focus?.focus({preventScroll:true});
      pointer(target,'pointerdown');if(!enabled())return;mouse(target,'mousedown');
      if(target instanceof HTMLInputElement&&target.type==='range')rangeValue(target);
    }
    function selectMenu(select){
      menu.replaceChildren();for(const option of select.options){const button=document.createElement('button');button.type='button';button.textContent=option.text;button.disabled=option.disabled||option.parentElement.disabled;button.onclick=()=>{if(select.isConnected&&!select.disabled){select.value=option.value;select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));}menu.hidden=true;};menu.append(button);}
      menu.style.left=Math.min(Math.max(8,x-100),Math.max(8,innerWidth-268))+'px';menu.style.top=Math.min(y+12,Math.max(8,innerHeight*.55-12))+'px';menu.hidden=false;
    }
    function release(dragging){
      const target=pressed;if(!target)return;
      const receiver=capture||target,upTarget=hit(),oldMode=origin.mode;pressed=null;paint();
      if(oldMode==='scroll')return;
      if(htmlDrag){dragEvent(upTarget,'drop');dragEvent(htmlDrag,'dragend');htmlDrag=null;transfer=null;pointer(receiver,'pointerup',{buttons:0});releaseCapture();return;}
      pointer(receiver,'pointerup',{buttons:0});mouse(receiver,'mouseup',{buttons:0});releaseCapture();
      if(target instanceof HTMLInputElement&&target.type==='range'){rangeValue(target,true);return;}
      if(!enabled()||!target.isConnected||dragging||Math.hypot(x-origin.x,y-origin.y)>8)return;
      const clickable=target.closest('button,a[href],label,summary,input,select')||target;
      if(!upTarget||!(clickable===upTarget||clickable.contains(upTarget)))return;
      if(clickable instanceof HTMLSelectElement){selectMenu(clickable);return;}
      if(clickable instanceof HTMLInputElement&&clickable.type==='file'){message('File selection needs a tap or physical click');return;}
      const now=performance.now(),twice=lastClick?.target===clickable&&now-lastClick.at<500&&Math.hypot(x-lastClick.x,y-lastClick.y)<12;
      mouse(clickable,'click',{buttons:0,detail:twice?2:1});
      clickCount++;
      if(twice&&clickable.isConnected)mouse(clickable,'dblclick',{buttons:0,detail:2});
      lastClick=twice?null:{target:clickable,at:now,x,y};
    }
    function cancel(){const target=capture||pressed,drag=htmlDrag;pressed=null;htmlDrag=null;if(drag?.isConnected)dragEvent(drag,'dragend');transfer=null;if(target?.isConnected)pointer(target,'pointercancel',{buttons:0});releaseCapture();paint();}
    function swipe(direction){
      if(window.HubPageNavigation?.swipeAllowed===false)return;
      if(menu)menu.hidden=true;lastClick=null;
      const pages=window.HubPages;
      if(direction==='next')pages?.nextPage();else pages?.previousPage();
    }
    const engine=new GestureEngine.Controller({move,press,release,cancel,swipe,swipeBegin:()=>{if(menu)menu.hidden=true;lastClick=null;return window.HubPages?.beginSwipe?.()??false;},swipeMove:(dx,v)=>window.HubPages?.updateSwipe?.(dx,v),swipeEnd:cancelled=>window.HubPages?.endSwipe?.(cancelled)});
    function handoff(event){if(event.isTrusted&&enabled()&&!event.composedPath().includes(overlay)&&!event.composedPath().some(el=>el?.matches?.('[data-g="pointer"]')))session.stop();}
    const key=event=>{if(event.isTrusted&&['Escape','F8'].includes(event.key)&&enabled())session.stop();};
    const blur=()=>{if(enabled())session.stop();};
    const resize=()=>{if(enabled()){engine.reset();engine.position=[x/innerWidth,y/innerHeight].map(v=>Math.max(0,Math.min(1,v)));move(...engine.position);}};
    const session={
      widget,engine,get clickCount(){return clickCount;},
      start(){if(disposed)return;active?.stop();active=session;mode='point';lastClick=null;engine.start();installCapture();show();lastFrame=performance.now();watchdog=setInterval(()=>{if(enabled()&&performance.now()-lastFrame>350){engine.reset();message('Tracking lost · open your palm to resume');}},100);document.addEventListener('pointerdown',handoff,true);document.addEventListener('keydown',key,true);window.addEventListener('blur',blur);window.addEventListener('resize',resize);onState(true);},
      stop(){if(active!==session)return;engine.stop();clearInterval(watchdog);restoreCapture();active=null;overlay?.remove();overlay=shadow=dot=readout=menu=null;hover=null;document.removeEventListener('pointerdown',handoff,true);document.removeEventListener('keydown',key,true);window.removeEventListener('blur',blur);window.removeEventListener('resize',resize);onState(false);},
      feed(hand,aspect,now=performance.now()){if(!enabled())return;lastFrame=performance.now();const pose=engine.feed(hand,aspect,now/1000);if(enabled())message(pose==='SWIPE'?(engine.swipeLatched?'Release fingers to finish':'Two fingers together · swipe left for next page, right for previous'):(mode==='scroll'?'Scroll mode · ':'Hub pointer · ')+(pose==='NO HAND'?'open your palm to resume':pose==='OPEN PALM'?'close/reopen to click':pose==='CLOSED'?'hold closed and move to drag':pose==='PEACE'?'hold to recenter':'open or close your hand'));},
      isActive:enabled,
      dispose(){session.stop();disposed=true;}
    };
    return session;
  }
  return {attach,isActiveFor:widget=>active?.widget===widget,get active(){return active;},pointerId:ID};
})();



window.GesturesWidget = (() => {
 const VERSION='0.10.32';
  
  
 const modelAssetPath=location.protocol==='file:'
  ? 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
  : new URL('gestures/hand_landmarker.task',document.baseURI).href;
 let libraryPromise;
  
  
 function trackerWorker(){
  let tracker;
  self.onmessage=async({data})=>{
   const {id,type}=data;
   try{
    let value;
    if(type==='init'){
     const lib=await import(data.moduleURL);
     const files=await lib.FilesetResolver.forVisionTasks(data.wasmURL);
     const opts=data.options;let delegate='GPU';
     try{tracker=await lib.HandLandmarker.createFromOptions(files,{...opts,canvas:new OffscreenCanvas(1,1)});}
     catch{delegate='CPU';opts.baseOptions.delegate='CPU';tracker=await lib.HandLandmarker.createFromOptions(files,opts);}
     value={delegate};
    }else if(type==='detect'){
     const began=performance.now();
     try{value={hand:tracker.detectForVideo(data.bitmap,data.timestamp).landmarks?.[0],ms:performance.now()-began};}
     finally{data.bitmap.close();}
    }else if(type==='settings'){await tracker.setOptions(data.options);}
    self.postMessage({id,value});
   }catch(e){self.postMessage({id,error:e.message||String(e)});}
  };
 }
 function workerClient(){
  const url=URL.createObjectURL(new Blob(['('+trackerWorker.toString()+')()'],{type:'text/javascript'}));
  let worker;try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
  let serial=0,closed=false;const pending=new Map();
  const fail=error=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(error);}pending.clear();};
  worker.onmessage=({data})=>{const p=pending.get(data.id);if(!p)return;pending.delete(data.id);clearTimeout(p.timer);data.error?p.reject(new Error(data.error)):p.resolve(data.value);};
  worker.onerror=e=>{e.preventDefault?.();closed=true;worker.terminate();fail(new Error(e.message||'Tracking worker failed'));};
  return {
   request(type,data={},transfer=[]){return new Promise((resolve,reject)=>{
    if(closed){reject(new Error('Tracker closed'));return;}
    const id=++serial,timer=setTimeout(()=>{closed=true;worker.terminate();fail(new Error('Tracking worker timed out'));},type==='init'?60000:15000);
    pending.set(id,{resolve,reject,timer});
    try{worker.postMessage({id,type,...data},transfer);}catch(e){pending.delete(id);clearTimeout(timer);reject(e);}
   });},
   close(){closed=true;worker.terminate();fail(new Error('Tracker closed'));}
  };
 }
 const edges=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
 const render=()=>{
  const root=document.createElement('div');root.className='gestures-app hub-data-widget';
  root.innerHTML=`<header class="g-brand"><h2>HAND <span>CONTROL</span></h2><p>GESTURE INTERFACE</p></header>
   <div class="g-camera">
    <div class="g-preview" data-g="preview"><video data-g="video" playsinline muted autoplay></video><canvas data-g="canvas"></canvas><div class="g-screen-area" aria-hidden="true"><span>Screen area</span><i></i><i></i><i></i><i></i></div></div>
    <span class="g-live" data-g="live">● LOCAL · CAMERA OFF</span><button type="button" class="g-compact" data-g="compact" aria-pressed="false">Compact</button>
    <p data-g="empty">Front camera · on-device tracking<button type="button" data-g="preview-start">Start camera</button></p><span class="g-preview-status" data-g="preview-status">Show your hand</span>
   </div>
   <section class="g-gesture-panel" aria-label="Gesture guide"><p class="g-status" data-g="status" role="status">Show your hand</p>
    <div class="g-legend">
     <div class="g-gesture g-thumb"><span class="g-hand" aria-hidden="true">👍︎</span><span>THUMBS UP</span><strong>Start tracking</strong></div>
     <div class="g-gesture g-peace"><span class="g-hand" aria-hidden="true">✌︎</span><span>PEACE SIGN</span><strong>Center pointer</strong></div>
     <div class="g-gesture g-fist"><span class="g-hand" aria-hidden="true">✊︎</span><span>CLOSE / FIST</span><strong>Click</strong></div>
    </div>
    <p class="g-swipe-guide"><span aria-hidden="true">⇆</span> Two fingers together · swipe left / right to change pages</p>
   </section>
   <div class="g-zoom"><label class="g-zoom-label">⌕ ZOOM<input aria-label="Camera preview zoom" data-g="zoom" type="range" min="0" max="300" value="0"></label><output data-g="zoom-value">0%</output><button type="button" data-g="reset-view">Reset</button></div>
   <section class="g-responsiveness" aria-label="Responsiveness"><h3>Responsiveness</h3>
    <label><span>↗ &nbsp;Cursor speed</span><input aria-label="Cursor speed" data-g="speed" type="range" min="25" max="300" value="100"><output data-g="speed-value">100%</output></label>
    <label><span>≈ &nbsp;Steadiness</span><input aria-label="Steadiness" data-g="steadiness" type="range" min="0" max="100" value="82"><output data-g="steadiness-value">82%</output></label>
    <label><span>ϟ &nbsp;Edge acceleration</span><input aria-label="Edge acceleration" data-g="edge" type="range" min="0" max="100" value="40"><output data-g="edge-value">40%</output></label>
    <label><span>◎ &nbsp;Close sensitivity</span><input aria-label="Close sensitivity" data-g="sensitivity" type="range" min="0" max="100" value="60"><output data-g="sensitivity-value">60%</output></label>
   </section>
   <footer class="g-footer"><span data-g="footer">Pointer off · Clicks 0 · Esc stops</span><label title="Keep this widget above other widgets on this hub page"><input type="checkbox" data-g="keep-top">Keep on top</label></footer>
   <div class="g-controls"><button type="button" data-g="start">Start camera</button><button type="button" data-g="pause" disabled>Pause</button><button type="button" data-g="stop" disabled>Stop camera</button><button type="button" data-g="pointer" disabled>Enable hub pointer</button></div>
   <span class="g-privacy" data-g="privacy">Camera off</span>
   <details class="g-help"><summary>Gesture help</summary><p>After starting the camera, hold a thumbs up to enable the pointer. Open palm to point. Close and reopen to click; hold closed and move to drag. Two fingers together swipe left for next page, right for previous; lower fingers between swipes. A spread peace sign recenters. Use Scroll mode in the pointer bar to scroll. Escape, F8, a mouse click or touch stops the pointer. Preview zoom does not change tracking. Keep on top applies within the hub.</p></details>
   <details class="g-advanced"><summary>Tracking settings &amp; diagnostics</summary>
   <section class="g-diagnostics" aria-label="Live tracking diagnostics">
   <div class="g-readings"><span data-g="pose">No hand</span><span data-g="rate">— fps</span><span data-g="engine">Tracker off</span></div>
   <p data-g="capture">Camera delivery: — fps</p>
   <p data-g="startup">Preparing tracker · camera off</p>
   <p data-g="timing" title="Delay starts at browser frame observation, not sensor exposure. Worker round trip includes MediaPipe processing.">Prep — ms · Worker round trip — ms · Observed frame delay — ms</p>
   <p data-g="benchmark">Live measurements appear automatically when the camera starts.</p>
   <div data-g="results" class="g-benchmark-results"></div>
   </section>
   <label>Confidence <input data-g="confidence" type="range" min="30" max="90" value="50"></label><label>Detection rate <select data-g="limit"><option value="24">24 fps · responsive</option><option value="20">20 fps</option><option value="15">15 fps · balanced</option><option value="10">10 fps · lighter</option></select></label><button data-g="optimize" disabled>Optimize for this device</button><p>Keep your hand visible and move gently during optimization. Detection retention is not landmark accuracy.</p></details>`;
  return root;
 };
 function mount(widget){
  const root=widget.querySelector('.gestures-app');
  const get=n=>root.querySelector('[data-g="'+n+'"]');
  const nodes=new Map();for(const node of root.querySelectorAll('[data-g]'))nodes.set(node.dataset.g,node);
  const text=(name,value)=>{const node=nodes.get(name);if(node.textContent!==value)node.textContent=value;};
  const video=get('video'),canvas=get('canvas'),ctx=canvas.getContext('2d');
  const input=document.createElement('canvas'),inputContext=input.getContext('2d',{alpha:false});
  const footer=()=>text('footer',(pointer.isActive()?'Pointer on':'Pointer off')+' · Clicks '+pointer.clickCount+' · Esc stops');
  const pointer=GesturePointer.attach(widget,active=>{get('pointer').textContent=active?'Disable hub pointer':'Enable hub pointer';get('pointer').setAttribute('aria-pressed',String(active));footer();document.dispatchEvent(new Event('gesture-pointer-state'));});
  get('pointer').onclick=()=>pointer.isActive()?pointer.stop():pointer.start();
  const paintSlider=node=>node.style.setProperty('--g-fill',((Number(node.value)-Number(node.min))/(Number(node.max)-Number(node.min))*100)+'%');
  for(const [name,setting]of [['speed','cursorSpeed'],['steadiness','steadiness'],['edge','edgeAcceleration'],['sensitivity','closeSensitivity']]){
   const node=get(name);node.oninput=()=>{pointer.engine[setting]=Number(node.value)/100;text(name+'-value',node.value+'%');paintSlider(node);};node.oninput();
  }
  get('zoom').oninput=()=>{get('preview').style.setProperty('--g-zoom',1+Number(get('zoom').value)/100);text('zoom-value',get('zoom').value+'%');paintSlider(get('zoom'));};get('zoom').oninput();
  get('reset-view').onclick=()=>{get('zoom').value='0';get('zoom').oninput();};
  get('compact').onclick=()=>{const compact=root.classList.toggle('g-is-compact');get('compact').textContent=compact?'Expand':'Compact';get('compact').setAttribute('aria-pressed',String(compact));};
  get('keep-top').onchange=()=>widget.classList.toggle('g-keep-on-top',get('keep-top').checked);get('keep-top').onchange();
  let thumbSince=null,thumbLast=null,thumbLatched=false;
  let client,inFlight=false,epoch=0,inputWidth=480,engine='',imagePath='canvas',delegate='GPU';
  let benchmark=null,sample=null,prepTotal=0,roundTotal=0,ageTotal=0;
  let videoCallback=0,wake=0,latestTime=-1,observedAt=0,cameraFrames=0,cameraAt=0,presented=0;
  const useVideoCallback=typeof video.requestVideoFrameCallback==='function';
  let statsAt=0,statsFrames=0,inferenceTotal=0;
  let stream,model,raf=0,generation=0,disposed=false,paused=false,busy=false;
  let lastVideo=-1,lastRun=0,lastUI=0;
  const status=s=>{text('status',s);text('preview-status',s);};
  let preparedTracker=null,startClicked=0,awaitingFirst=false,cameraReadyMs=0;
  function releasePrepared(){
   const previous=preparedTracker;preparedTracker=null;
   if(previous){previous.cancelled=true;previous.client?.close();previous.model?.close();}
  }
  function prepareTracker(){
   if(preparedTracker)return preparedTracker.promise;
   const entry={cancelled:false,client:null,model:null,engine:''};preparedTracker=entry;
   entry.promise=(async()=>{
    const valid=()=>{if(entry.cancelled||disposed)throw new Error('Preparation cancelled');};
    const opts={baseOptions:{modelAssetPath:new URL(modelAssetPath,location.href).href,delegate:'GPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:Number(get('confidence').value)/100,minHandPresenceConfidence:.5,minTrackingConfidence:.5};
    const moduleURL='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+VERSION+'/vision_bundle.mjs',wasmURL='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+VERSION+'/wasm';
    if(window.Worker&&window.OffscreenCanvas&&window.createImageBitmap){
     try{entry.client=workerClient();const info=await entry.client.request('init',{moduleURL,wasmURL,options:opts});valid();entry.engine=info.delegate+' · worker';}
     catch(e){valid();entry.client?.close();entry.client=null;}
    }
    if(!entry.client){
     libraryPromise ||= import(moduleURL).catch(e=>{libraryPromise=null;throw e;});
     const lib=await libraryPromise;valid();const files=await lib.FilesetResolver.forVisionTasks(wasmURL);valid();
     let tracker;
     try{tracker=await lib.HandLandmarker.createFromOptions(files,opts);entry.engine='GPU · compatibility';}
     catch(e){valid();opts.baseOptions.delegate='CPU';tracker=await lib.HandLandmarker.createFromOptions(files,opts);entry.engine='CPU · compatibility';}
     if(entry.cancelled||disposed){tracker.close();valid();}entry.model=tracker;
    }
    valid();return entry;
   })().catch(e=>{entry.client?.close();entry.model?.close();if(preparedTracker===entry)preparedTracker=null;throw e;});
   entry.promise.catch(()=>{});return entry.promise;
  }
  function reset(){epoch++;lastVideo=-1;lastRun=0;lastUI=0;statsAt=performance.now();statsFrames=0;inferenceTotal=0;prepTotal=0;roundTotal=0;ageTotal=0;}
  function controls(){get('start').disabled=busy||!!stream;get('preview-start').disabled=busy||!!stream;get('pause').disabled=busy||!stream||!!benchmark;get('confidence').disabled=busy||!!benchmark;get('limit').disabled=!!benchmark;get('optimize').disabled=!stream||busy||paused;get('optimize').textContent=benchmark?'Cancel optimization':'Optimize for this device';get('stop').disabled=!busy&&!stream;get('pause').textContent=paused?'Resume':'Pause';}
  function kick(){
   if(!useVideoCallback||!stream||busy||paused||inFlight||latestTime===lastVideo)return;
   clearTimeout(wake);wake=setTimeout(()=>frame(performance.now()),Math.max(0,1000/Number(get('limit').value)-(performance.now()-lastRun)));
  }
  function observeVideo(now,metadata){
   if(!stream||disposed)return;
   latestTime=metadata.mediaTime;observedAt=now;
   if(cameraAt){cameraFrames+=Math.max(0,metadata.presentedFrames-presented);if(now-cameraAt>=1000){text('capture','Camera delivery: '+(cameraFrames*1000/(now-cameraAt)).toFixed(1)+' fps · '+video.videoWidth+'×'+video.videoHeight);cameraFrames=0;cameraAt=now;}}
   else cameraAt=now;
   presented=metadata.presentedFrames;videoCallback=video.requestVideoFrameCallback(observeVideo);kick();
  }
  function stop(message='Camera stopped.',keepWarm=false){
   pointer.stop();get('pointer').disabled=true;
   const retain=keepWarm&&!busy&&!inFlight&&!benchmark&&!!(client||model);
   if(retain&&preparedTracker)preparedTracker.engine=engine;
   if(!retain)releasePrepared();
   generation++;thumbSince=null;thumbLast=null;thumbLatched=false;awaitingFirst=false;if(benchmark)benchmark.cancelled=true;sample?.finish();sample=null;benchmark=null;busy=false;paused=false;inFlight=false;clearTimeout(wake);if(useVideoCallback)video.cancelVideoFrameCallback(videoCallback);client=null;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;
   model=null;reset();ctx.clearRect(0,0,canvas.width,canvas.height);get('empty').hidden=false;get('privacy').textContent='Camera off';text('live','● LOCAL · CAMERA OFF');get('pose').textContent='No hand';get('rate').textContent='— fps';text('engine',retain?'Tracker ready · camera off':'Tracker off');controls();status(message);
  }
  function pause(){if(!stream)return;pointer.stop();get('pointer').disabled=true;paused=true;reset();ctx.clearRect(0,0,canvas.width,canvas.height);get('pose').textContent='Paused';get('rate').textContent='— fps';controls();status('Tracking paused. Tap Resume. Camera preview is still active.');}
  async function start(){
   if(busy||stream||disposed)return;
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){status('Camera needs HTTPS or localhost. Drive preview and ordinary local-network HTTP cannot provide phone camera access.');return;}
   busy=true;controls();const token=++generation;status('Allow front-camera access…');
   startClicked=performance.now();awaitingFirst=true;const preparation=prepareTracker();
   text('benchmark','Live measurements update automatically. Optimization is optional.');get('results').replaceChildren();
   text('timing','Measuring frame preparation and processing…');
   try{
     
    const phone=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
    const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:phone?{exact:'user'}:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});
    if(token!==generation||disposed){acquired.getTracks().forEach(t=>t.stop());return;}
    stream=acquired;video.srcObject=stream;await video.play();if(token!==generation)return;
    cameraReadyMs=performance.now()-startClicked;
    get('empty').hidden=true;get('privacy').textContent='Camera active · local processing';text('live','● LOCAL · STARTING');status('Loading hand tracker…');
    status('Loading hand model…');
    const ready=await preparation;
    if(token!==generation||disposed)return;
    client=ready.client;model=ready.model;engine=ready.engine;
    delegate=engine.startsWith('CPU')?'CPU':'GPU';inputWidth=480;imagePath='canvas';busy=false;paused=false;reset();text('engine',engine);controls();status('Looking for a hand…');
    get('pointer').disabled=false;pointer.start();
    const settings=stream.getVideoTracks()[0].getSettings?.()||{};
    text('capture','Camera settings: '+(settings.width||video.videoWidth)+'×'+(settings.height||video.videoHeight)+' · '+(settings.frameRate?.toFixed(1)||'unknown')+' fps negotiated'+(useVideoCallback?'':' · live delivery measurement unavailable'));
    stream.getVideoTracks()[0].addEventListener('ended',()=>stop('Camera disconnected. Tap Start to reconnect.'),{once:true});
    lastRun=0;latestTime=-1;cameraAt=0;cameraFrames=0;presented=0;if(useVideoCallback)videoCallback=video.requestVideoFrameCallback(observeVideo);else raf=requestAnimationFrame(frame);
   }catch(e){if(token!==generation||disposed)return;const reason={NotAllowedError:'Camera permission denied. Allow this site to use the camera, then try again.',NotFoundError:'No front camera is available.',OverconstrainedError:'A front-facing camera was not available. Rear-camera fallback is disabled.',NotReadableError:'Camera is busy. Close other camera apps and try again.'}[e.name]||'Tracker could not start: '+e.message;stop(reason);}
  }
  async function frame(now){
   if(disposed||!stream)return;if(!useVideoCallback)raf=requestAnimationFrame(frame);
   const frameTime=useVideoCallback?latestTime:video.currentTime;
   if(paused||busy||inFlight||document.hidden||video.readyState<2||(!model&&!client)||frameTime===lastVideo||now-lastRun<1000/Number(get('limit').value)){kick();return;}
   lastRun=now;lastVideo=frameTime;inFlight=true;const token=generation,frameEpoch=epoch,started=performance.now(),frameObserved=useVideoCallback?observedAt:started;
   try{
    const width=Math.min(inputWidth,video.videoWidth),height=Math.max(1,Math.round(width*video.videoHeight/video.videoWidth));
    if(input.width!==width||input.height!==height){input.width=width;input.height=height;}
    let hand,ms,prepared,returned;
    if(client){
     let bitmap;
     if(imagePath==='direct')bitmap=await createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'});
     else{inputContext.drawImage(video,0,0,width,height);bitmap=await createImageBitmap(input);}
     prepared=performance.now();
     if(token!==generation||frameEpoch!==epoch||paused){bitmap.close();return;}
     let result;try{result=await client.request('detect',{bitmap,timestamp:now},[bitmap]);}finally{bitmap.close();}
     hand=result.hand;ms=result.ms;
    }else{inputContext.drawImage(video,0,0,width,height);prepared=performance.now();hand=model.detectForVideo(input,now).landmarks?.[0];ms=performance.now()-prepared;}
    returned=performance.now();
    if(token!==generation||frameEpoch!==epoch||paused)return;
    const pose=GestureEngine.classify(hand,video.videoWidth/video.videoHeight,pointer.engine.closeSensitivity);
    if(!benchmark){
     if(pose==='THUMBS UP'){
      if(thumbLast===null||returned-thumbLast>300){thumbSince=returned;thumbLatched=false;}thumbLast=returned;thumbSince ??= returned;
      if(!thumbLatched&&returned-thumbSince>=500){thumbLatched=true;if(!pointer.isActive())pointer.start();}
     }else{thumbSince=null;thumbLast=null;thumbLatched=false;}
     pointer.feed(hand,video.videoWidth/video.videoHeight,returned);
    }
    footer();
    if(awaitingFirst){awaitingFirst=false;text('startup','Startup: '+((returned-startClicked)/1000).toFixed(1)+' s to first tracking result · '+((returned-startClicked-cameraReadyMs)/1000).toFixed(1)+' s after camera preview');}
    const prep=prepared-started,round=returned-prepared,age=returned-frameObserved;
    if(sample){sample.seen++;if(sample.seen>5){sample.times.push(returned-started);sample.hits+=hand?1:0;}if(sample.times.length>=20&&returned-sample.started>=4000)sample.finish();}
    if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight;}
    ctx.clearRect(0,0,canvas.width,canvas.height);
    statsFrames++;inferenceTotal+=ms;prepTotal+=prep;roundTotal+=round;ageTotal+=age;const completed=performance.now(),elapsed=completed-statsAt;
    if(elapsed>=1000){text('live','● '+Math.round(statsFrames*1000/elapsed)+' FPS · LOCAL');text('rate',(statsFrames*1000/elapsed).toFixed(1)+' tracking fps · '+Math.round(inferenceTotal/statsFrames)+' ms MediaPipe');text('engine',engine+' · '+width+'×'+height+' · '+imagePath);text('timing','Prep '+(prepTotal/statsFrames).toFixed(1)+' ms · '+(client?'Worker round trip ':'Processing ')+(roundTotal/statsFrames).toFixed(1)+' ms · '+(useVideoCallback?'Observed frame delay ':'Sample-to-result ')+(ageTotal/statsFrames).toFixed(1)+' ms');statsAt=completed;statsFrames=0;inferenceTotal=0;prepTotal=0;roundTotal=0;ageTotal=0;}
    text('pose',pose);
    status(({ 'NO HAND':'Show your hand','THUMBS UP':pointer.isActive()?'Open your palm to begin':'Thumbs up · hold to enable','OPEN PALM':'Open palm · move','CLOSED':pointer.engine.down?'Button held · open to click, move to drag':'Open your palm first','PEACE':'Spread peace sign · recenter','SWIPE':pointer.engine.swipeLatched?'Release fingers to finish':'Two fingers together · swipe left / right'})[pose]||'Cursor held · open or close your hand');
    if(!hand)return;
    ctx.strokeStyle='#50d7c8';ctx.fillStyle='#fff';ctx.lineWidth=2;
    ctx.beginPath();for(const [a,b]of edges){ctx.moveTo(hand[a].x*canvas.width,hand[a].y*canvas.height);ctx.lineTo(hand[b].x*canvas.width,hand[b].y*canvas.height);}ctx.stroke();
    ctx.beginPath();for(const p of hand){ctx.moveTo(p.x*canvas.width+3,p.y*canvas.height);ctx.arc(p.x*canvas.width,p.y*canvas.height,3,0,Math.PI*2);}ctx.fill();
   }catch(e){if(token===generation){if(sample){sample.error=e.message;sample.finish();}else stop('Tracking stopped: '+e.message);}}
   finally{if(token===generation){inFlight=false;kick();}}
  }
  async function configure(config,token){
   busy=true;controls();
   while(inFlight&&token===generation)await new Promise(resolve=>setTimeout(resolve,8));
   if(token!==generation)throw new Error('Camera stopped');
   if(config.delegate!==delegate){
    const options={baseOptions:{delegate:config.delegate}};
    if(client)await client.request('settings',{options});else await model.setOptions(options);
    if(token!==generation)throw new Error('Camera stopped');
    delegate=config.delegate;
   }
   inputWidth=config.width;imagePath=config.path;engine=delegate+' · '+(client?'worker':'compatibility');
   reset();busy=false;controls();kick();
  }
  async function optimize(){
   if(benchmark){benchmark.cancelled=true;sample?.finish();return;}
   if(!stream||busy||paused)return;
   pointer.stop();get('pointer').disabled=true;
   const token=generation,original={delegate,width:inputWidth,path:imagePath};
   const run={cancelled:false};benchmark=run;controls();
   const results=[],variants=[];
   for(const backend of [delegate,delegate==='GPU'?'CPU':'GPU'])for(const width of [480,320])for(const path of (client?['canvas','direct']:['canvas']))variants.push({delegate:backend,width,path});
   let selected=original,summary='Optimization cancelled; original settings restored.';
   try{
    for(const [i,variant] of variants.entries()){
     if(run.cancelled||token!==generation)break;
     text('benchmark','Test '+(i+1)+'/'+variants.length+': '+variant.delegate+' · '+variant.width+' px · '+variant.path+'. Keep your hand visible and move gently.');
     try{
      await configure(variant,token);
      if(run.cancelled||token!==generation)break;
      const data=await new Promise(resolve=>{
       const value={seen:0,hits:0,times:[],started:performance.now(),error:null};
       const timer=setTimeout(()=>value.finish(),12000);
       value.finish=()=>{clearTimeout(timer);if(sample===value)sample=null;resolve(value);};sample=value;
      });
      if(data.error)throw new Error(data.error);
      const sorted=data.times.slice().sort((a,b)=>a-b);
      results.push({...variant,samples:sorted.length,retention:sorted.length?data.hits/sorted.length:0,p90:sorted.length?sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.9))]:Infinity});
     }catch(e){results.push({...variant,error:e.message});}
    }
    if(!run.cancelled&&token===generation){
     const valid=results.filter(r=>!r.error&&r.samples>=20),bestRetention=Math.max(0,...valid.map(r=>r.retention));
     const eligible=valid.filter(r=>r.retention>=Math.max(.85,bestRetention-.05)).sort((a,b)=>a.p90-b.p90);
     if(eligible.length){selected=eligible[0];summary='Selected '+selected.delegate+' · '+selected.width+' px · '+selected.path+' ('+Math.round(selected.retention*100)+'% hand detection, '+Math.round(selected.p90)+' ms p90 processing cycle). Settings apply until camera restart.';}
     else summary='No reliable winner: keep your hand visible and retry. Original settings restored.';
    }
   }finally{
    if(token===generation){
     try{await configure(selected,token);}
     catch(e){stop('Could not restore tracker: '+e.message);return;}
     benchmark=null;get('pointer').disabled=false;controls();kick();
     text('benchmark',summary);
     get('results').replaceChildren(...results.map(r=>{const cell=document.createElement('p');cell.textContent=r.delegate+'/'+r.width+'/'+r.path+' · '+(r.error?'failed':Math.round(r.retention*100)+'% · '+(Number.isFinite(r.p90)?Math.round(r.p90)+' ms p90':'no samples'));return cell;}));
    }
   }
  }
  get('optimize').onclick=optimize;
  get('limit').onchange=kick;
  get('start').onclick=start;get('preview-start').onclick=start;get('stop').onclick=()=>stop('Camera stopped.',true);get('pause').onclick=()=>{if(paused){paused=false;reset();get('pointer').disabled=false;controls();status('Looking for a hand…');kick();}else pause();};
  get('confidence').onchange=async()=>{
   if(!stream){releasePrepared();text('startup','Tracker will prepare on Start.');return;}
   if((!model&&!client)||busy)return;
   const token=generation;busy=true;controls();
   try{const options={minHandDetectionConfidence:Number(get('confidence').value)/100};if(client)await client.request('settings',{options});else await model.setOptions(options);}
   catch(e){if(token===generation)status('Could not update confidence: '+e.message);}
   finally{if(token===generation){busy=false;controls();kick();}}
  };
  const visibility=()=>{if(document.hidden)stop('Camera stopped while the page was backgrounded. Tap Start to resume.');};
  const pagehide=()=>stop('Camera stopped.');
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide);
  const observer=new MutationObserver(()=>{if(!widget.isConnected){cleanup();return;}if(widget.hidden&&(stream||busy||preparedTracker))stop('Camera stopped because the widget was minimized.');});
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  const cleanup=()=>{disposed=true;stop();pointer.dispose();widget.classList.remove('g-keep-on-top');observer.disconnect();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);};
  if(window.isSecureContext&&window.Worker&&window.OffscreenCanvas&&window.createImageBitmap&&!document.hidden){
   prepareTracker().then(()=>{if(!disposed&&!stream&&!busy&&preparedTracker)text('startup','Tracker ready · camera starts on tap');}).catch(()=>{if(!disposed&&!stream&&!busy)text('startup','Tracker will retry on Start.');});
  }else text('startup','Tracker prepares on Start.');
  return cleanup;
 }
 return {render,mount};
})();

 
const HubGestures = (() => {
  contentRenderers.gestures = () => GesturesWidget.render();
  widgetTypeLabels.gestures = 'Gestures';
  function mount(widget) {
    let release = null, disposed = false;
    function sync() {
      if (disposed) return;
       
       
      const active = currentWidgets().includes(widget) || GesturePointer.isActiveFor(widget);
      if (!active && release) { const cleanup=release;release=null;cleanup(); }
      if (active && !release) release = GesturesWidget.mount(widget);
    }
    document.addEventListener('hub-pages-changed', sync);
    document.addEventListener('gesture-pointer-state', sync);
    sync();
    return () => {
      if (disposed) return;
      disposed = true;
      document.removeEventListener('hub-pages-changed', sync);
      document.removeEventListener('gesture-pointer-state', sync);
      release?.(); release = null;
    };
  }
  return {mount};
})();



    

    function setWidgetContent(widget, type, save = true) {
      if(type==='browser'){widget.hidden=true;widget.dataset.retiredWidget='browser';return;}
      const businessSection=['clientPortal','opsProjects','opsProjectWorkspace'].includes(type)?'opsProjectWorkspace':null;
      if(businessSection)type='opsCRM';
       
      if(type === 'solar') {
        type='weather';
        localStorage.setItem(`hub-widget-content-${widget.id}`,type);
        localStorage.setItem(`hub-weather-page-${widget.id}`,'solar');
      }
      if (detachedFinanceTypes.has(type)) {
        widget.dataset.financeParked = type;
        widget.hidden = true;
        return;
      }
      delete widget.dataset.financeParked;
      if(type!=='pageselector'&&widget.hasAttribute('data-hub-floating-page'))HubLayouts.setFloating(widget,false);
      

      const host = widget.querySelector('.widget-content');
      if (!host) return;
      widget._destroyGestures?.();widget._destroyGestures=null;
      widget._destroyUtility?.();widget._destroyUtility=null;
      widget._destroyWeather?.();
      widget._destroyWeather = null;
      widget._destroyPerformance?.();
      widget._destroyPerformance = null;
      clearInterval(widget._photoTimer);
      widget._photoTimer = null;
      host.replaceChildren();
      delete widget.dataset.contentType;
      if (type && contentRenderers[type]) {
        host.appendChild(type==='spreadsheet' ? contentRenderers[type](widget) : contentRenderers[type]());
        if(businessSection)window.OpsWidgets.showSection(host.firstElementChild,businessSection);
        widget.dataset.contentType = type;
        widget.setAttribute('aria-label', `${type[0].toUpperCase()}${type.slice(1)} widget window`);
        

         
        

        if (type === 'performance') initializePerformance(widget);
        if (type === 'weather') HubWeather.init(widget);
        if(type === 'gestures') widget._destroyGestures = HubGestures.mount(widget);
        HubUtilities.init(widget,type);
        if(type==='youtube')HubWidgetRefresh.initYoutube(widget);
        if(type==='filedrop')HubFileDrop.init(widget);
        initializeListScrolling(widget);
        initializeUsabilityPass(widget, type);

      } else {
        widget.setAttribute('aria-label', 'Empty widget window');
      }
      syncWidgetWindowHeader(widget, type);
      configureWidgetAppSettings(widget, type);
      queueResponsiveState(widget);
      if (save) {
        

        const key = `hub-widget-content-${widget.id}`;
        type ? localStorage.setItem(key, type) : localStorage.removeItem(key);
        HubLayouts.markDirty();
      }
      updateClocks();
    }

    

    function clearContentDragState() {
      document.body.classList.remove('content-dragging');
      currentWidgets().forEach(widget => widget.classList.remove('widget-drop-ready', 'widget-drop-target'));
    }

    

    document.querySelectorAll('.widget-library-item[data-content-type]').forEach(item => {
      

      item.addEventListener('pointerdown', event => {
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        event.preventDefault();
        item.setPointerCapture(event.pointerId);
        

        const type = item.dataset.contentType;
        

        const ghost = item.cloneNode(true);
        ghost.className = 'widget-drag-ghost';
        ghost.removeAttribute('data-content-type');
        document.body.appendChild(ghost);
        document.body.classList.add('content-dragging');
        currentWidgets().filter(widget => !widget.hidden).forEach(widget => widget.classList.add('widget-drop-ready'));

        

        function moveGhost(pointerEvent) {
          ghost.style.left = `${pointerEvent.clientX}px`;
          ghost.style.top = `${pointerEvent.clientY}px`;
          currentWidgets().forEach(widget => widget.classList.remove('widget-drop-target'));
          

          const target = document.elementFromPoint(pointerEvent.clientX, pointerEvent.clientY)?.closest('.widget');
          if (target && !target.hidden) target.classList.add('widget-drop-target');
          return target;
        }

        moveGhost(event);
        

        item.onpointermove = moveGhost;

        

        const finish = pointerEvent => {
          

          const target = moveGhost(pointerEvent);
          if (target && !target.hidden) {
            setWidgetContent(target, type);
            bringWidgetToFront(target);
          } else {
            

            const panelRect = panel.getBoundingClientRect();
            

            const droppedInPanel = pointerEvent.clientX >= panelRect.left && pointerEvent.clientX <= panelRect.right && pointerEvent.clientY >= panelRect.top && pointerEvent.clientY <= panelRect.bottom;
            if (!droppedInPanel) createWidgetAt(type, pointerEvent.clientX, pointerEvent.clientY);
          }
          ghost.remove();
          clearContentDragState();
          

          item.onpointermove = null;
          

          item.onpointerup = null;
          

          item.onpointercancel = null;
        };

        

        item.onpointerup = finish;
        

        item.onpointercancel = () => {
          ghost.remove();
          clearContentDragState();
          

          item.onpointermove = null;
          

          item.onpointerup = null;
          

          item.onpointercancel = null;
        };
      });
    });

    

    let topWidgetZ = 100;

    

    function bringWidgetToFront(widget, persist = true) {
      currentWidgets().forEach(item => item.classList.toggle('active-widget', item === widget));
      widget.style.setProperty('--widget-z', ++topWidgetZ);
      if (persist) {
        localStorage.setItem(`hub-widget-z-${widget.id}`, String(topWidgetZ));
        HubLayouts.markDirty();
      }
    }


    

    function hideSnapGuides() {
      $('verticalGuide').classList.remove('visible');
      $('horizontalGuide').classList.remove('visible');
    }

    

    function showSnapGuide(axis,coordinate,label='') {
      if(!guidelinesEnabled)return;
      

      const guide=axis==='x'?$('verticalGuide'):$('horizontalGuide');
      guide.style[axis==='x'?'left':'top']=coordinate+'px';
      

      const badge=guide.querySelector('.snap-guide-label');badge.textContent=label||'align';guide.classList.add('visible');
      

      const box=activeSnapGeometry?.widget?.getBoundingClientRect();
      

      const pointer=activeSnapGeometry?.pointer||{x:box?.right||innerWidth/2,y:box?.bottom||innerHeight/2};
       
       
      

      const badgeRect=badge.getBoundingClientRect();
      

      const width=badgeRect.width,height=badgeRect.height;
      if(axis==='x'){
        badge.style.top=Math.max(8,Math.min(innerHeight-height-8,pointer.y+16))+'px';
        

        const target=coordinate+width+12>innerWidth?coordinate-width-10:coordinate+10;
        badge.style.left=(Math.max(8,Math.min(innerWidth-width-8,target))-coordinate)+'px';
      }else{
        badge.style.left=Math.max(8,Math.min(innerWidth-width-8,pointer.x+16))+'px';
        

        const target=coordinate+height+12>innerHeight?coordinate-height-10:coordinate+10;
        badge.style.top=(Math.max(8,Math.min(innerHeight-height-8,target))-coordinate)+'px';
      }
    }

    

    function rangesOverlap(a1, a2, b1, b2) {
      return Math.min(a2, b2) - Math.max(a1, b1) > 0;
    }

    

    function overlapAmount(a1, a2, b1, b2) {
      return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
    }

    

    function sameTrack(a, b, axis) {
      

      const overlap = axis === 'x'
        ? overlapAmount(a.top, a.bottom, b.top, b.bottom)
        : overlapAmount(a.left, a.right, b.left, b.right);
      

      const smaller = axis === 'x' ? Math.min(a.height, b.height) : Math.min(a.width, b.width);
      

      const centerDelta = axis === 'x'
        ? Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2)
        : Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2);
      return overlap >= Math.min(24, smaller * .32) || centerDelta <= 18;
    }

    

    function buildSnapGeometry(widget) {
      return currentWidgets()
        .filter(item => item !== widget && !item.hidden && !item.classList.contains('focused'))
        .map(item => {
          

          const rect = item.getBoundingClientRect();
          return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
        });
    }
    

    function beginSnapGesture(widget) { activeSnapGeometry = { widget, rects: buildSnapGeometry(widget) }; }
    

    function invalidateSnapGeometry() { activeSnapGeometry = null; }
    

    function snapGeometry(widget) { return activeSnapGeometry?.widget === widget ? activeSnapGeometry.rects : buildSnapGeometry(widget); }

    

    function collectTrackGaps(widget, axis, proposedRect = null) {
      

      const rects = snapGeometry(widget);
      

      const relevant = proposedRect ? rects.filter(rect => sameTrack(rect, proposedRect, axis)) : rects;
      

      const source = relevant.length >= 2 ? relevant : rects;
      

      const gaps = [];
      

      const sorted = [...source].sort((a, b) => axis === 'x' ? a.left - b.left : a.top - b.top);
      for (let i = 0; i < sorted.length - 1; i++) {
        

        const a = sorted[i];
        for (let j = i + 1; j < sorted.length; j++) {
          

          const b = sorted[j];
          if (!sameTrack(a, b, axis)) continue;
          

          const gap = axis === 'x' ? b.left - a.right : b.top - a.bottom;
          if (gap >= 3 && gap <= 160) gaps.push(gap);
          if (gap >= 0) break;
        }
      }
      return gaps;
    }

    

    function detectedWidgetGap(widget, axis, proposedRect = null) {
      

      const gaps = collectTrackGaps(widget, axis, proposedRect);
      if (!gaps.length) return 20;
      

      const groups = new Map();
      gaps.forEach(gap => {
        

        const bucket = Math.round(Math.round(gap) / 2) * 2;
        

        const entry = groups.get(bucket) || { count: 0, sum: 0 };
        entry.count += 1;
        entry.sum += gap;
        groups.set(bucket, entry);
      });
      

      const best = [...groups.entries()].sort((a, b) => b[1].count - a[1].count || Math.abs(a[0] - 20) - Math.abs(b[0] - 20))[0][1];
      return Math.round(best.sum / best.count);
    }


    

    function positionMagnet(value,candidates,threshold){
      return candidates.reduce((best,candidate)=>{const distance=Math.abs(value-candidate.value);if(distance>threshold)return best;
        if(!best||distance<best.distance-.1||Math.abs(distance-best.distance)<=.1&&(candidate.priority||0)>(best.priority||0))return {...candidate,distance};return best;
      },null);
    }
    function smartSnapPosition(widget, x, y) {
      hideSnapGuides();
      if (!snapToGridEnabled && !guidelinesEnabled) return { x, y };
      

      const scale = desktopInteractionScale();
      

      const durable = durableWidgetGeometry(widget);
      

      const rect = { width: durable.width * scale, height: durable.height * scale };
      

      const centerX = innerWidth / 2 - scrollX;
      

      const centerY = innerHeight / 2 - scrollY;
      

      const proposedCenterX = centerX + x * scale;
      

      const proposedCenterY = centerY + y * scale;
      

      const proposedLeft = proposedCenterX - rect.width / 2;
      

      const proposedTop = proposedCenterY - rect.height / 2;
      

      const proposedRect = { left: proposedLeft, right: proposedLeft + rect.width, top: proposedTop, bottom: proposedTop + rect.height, width: rect.width, height: rect.height };
      

      const gapX = detectedWidgetGap(widget, 'x', proposedRect);
      

      const gapY = detectedWidgetGap(widget, 'y', proposedRect);
      

      const toDurableX = screenCenter => (screenCenter - centerX) / scale;
      

      const toDurableY = screenCenter => (screenCenter - centerY) / scale;
      

      const xCandidates = [{value:0,guide:centerX,label:"page center",priority:7}];
      

      const yCandidates = [{value:0,guide:centerY,label:"page middle",priority:7}];

      snapGeometry(widget).forEach(other => {
        

        const verticalTrack = rangesOverlap(proposedTop, proposedRect.bottom, other.top, other.bottom);
        

        const horizontalTrack = rangesOverlap(proposedLeft, proposedRect.right, other.left, other.right);
        xCandidates.push(
          { value: toDurableX(other.left + rect.width / 2), guide: other.left, label: 'left', priority: verticalTrack ? 9 : 5 },
          { value: toDurableX(other.right - rect.width / 2), guide: other.right, label: 'right', priority: verticalTrack ? 9 : 5 },
          { value: toDurableX((other.left + other.right) / 2), guide: (other.left + other.right) / 2, label: 'center', priority: verticalTrack ? 8 : 4 }
        );
        yCandidates.push(
          { value: toDurableY(other.top + rect.height / 2), guide: other.top, label: 'top', priority: horizontalTrack ? 9 : 5 },
          { value: toDurableY(other.bottom - rect.height / 2), guide: other.bottom, label: 'bottom', priority: horizontalTrack ? 9 : 5 },
          { value: toDurableY((other.top + other.bottom) / 2), guide: (other.top + other.bottom) / 2, label: 'middle', priority: horizontalTrack ? 8 : 4 }
        );
        if (verticalTrack) {
          xCandidates.push(
            { value: toDurableX(other.right + gapX + rect.width / 2), guide: other.right + gapX, label: `gap ${Math.round(gapX)}px`, priority: 10 },
            { value: toDurableX(other.left - gapX - rect.width / 2), guide: other.left - gapX, label: `gap ${Math.round(gapX)}px`, priority: 10 }
          );
        }
        if (horizontalTrack) {
          yCandidates.push(
            { value: toDurableY(other.bottom + gapY + rect.height / 2), guide: other.bottom + gapY, label: `gap ${Math.round(gapY)}px`, priority: 10 },
            { value: toDurableY(other.top - gapY - rect.height / 2), guide: other.top - gapY, label: `gap ${Math.round(gapY)}px`, priority: 10 }
          );
        }
      });

      

      const snapX = positionMagnet(x, xCandidates, 12 / scale);
      

      const snapY = positionMagnet(y, yCandidates, 12 / scale);
      if (snapX) showSnapGuide('x', snapX.guide, snapX.label);
      if (snapY) showSnapGuide('y', snapY.guide, snapY.label);
      return snapToGridEnabled ? { x: snapX?.value ?? snapValue(x), y: snapY?.value ?? snapValue(y) } : {x,y};
    }

    

    function smartSnapSize(widget, width, height, startRect, direction = 'se') {
      hideSnapGuides();
      if (!snapToGridEnabled && !guidelinesEnabled) return { width, height };
      

      const scale = desktopInteractionScale();
      

      const centerX = innerWidth / 2 - scrollX;
      

      const centerY = innerHeight / 2 - scrollY;
      

      const toScreenX = durableCoordinate => centerX + (durableCoordinate - centerX) * scale;
      

      const toScreenY = durableCoordinate => centerY + (durableCoordinate - centerY) * scale;
      

      const fixedLeft = direction.includes('w') ? startRect.right : startRect.left;
      

      const fixedTop = direction.includes('n') ? startRect.bottom : startRect.top;
      

      const proposedLeft = direction.includes('w') ? fixedLeft - width : fixedLeft;
      

      const proposedTop = direction.includes('n') ? fixedTop - height : fixedTop;
      

      const proposedRight = proposedLeft + width;
      

      const proposedBottom = proposedTop + height;
      

      const presentedRect = {
        left: toScreenX(proposedLeft), right: toScreenX(proposedRight),
        top: toScreenY(proposedTop), bottom: toScreenY(proposedBottom),
        width: width * scale, height: height * scale
      };
      

      const gapX = detectedWidgetGap(widget, 'x', presentedRect);
      

      const gapY = detectedWidgetGap(widget, 'y', presentedRect);
      

      const fixedScreenX = toScreenX(fixedLeft);
      

      const fixedScreenY = toScreenY(fixedTop);
      

      const widthEdge = value => direction.includes('w') ? fixedScreenX - value * scale : fixedScreenX + value * scale;
      

      const heightEdge = value => direction.includes('n') ? fixedScreenY - value * scale : fixedScreenY + value * scale;
      

      const widthCandidates = widgetSizeMagnets(widget).widths.map(item => ({ ...item, edge: widthEdge(item.value) }));
      

      const heightCandidates = widgetSizeMagnets(widget).heights.map(item => ({ ...item, edge: heightEdge(item.value) }));

      snapGeometry(widget).forEach(other => {
        

        const verticalTrack = rangesOverlap(presentedRect.top, presentedRect.bottom, other.top, other.bottom);
        

        const horizontalTrack = rangesOverlap(presentedRect.left, presentedRect.right, other.left, other.right);
        if (direction.includes('e') || direction.includes('w')) {
          widthCandidates.push({ value: other.width / scale, edge: widthEdge(other.width / scale), label: 'match width', priority: verticalTrack ? 12 : 7 });
          if (verticalTrack && direction.includes('e')) widthCandidates.push(
            { value: (other.left - fixedScreenX) / scale, edge: other.left, label: 'edge', priority: 9 },
            { value: (other.left - gapX - fixedScreenX) / scale, edge: other.left - gapX, label: `gap ${Math.round(gapX)}px`, priority: 10 },
            { value: (other.right - fixedScreenX) / scale, edge: other.right, label: 'edge', priority: 8 }
          );
          if (verticalTrack && direction.includes('w')) widthCandidates.push(
            { value: (fixedScreenX - other.right) / scale, edge: other.right, label: 'edge', priority: 9 },
            { value: (fixedScreenX - other.right - gapX) / scale, edge: other.right + gapX, label: `gap ${Math.round(gapX)}px`, priority: 10 },
            { value: (fixedScreenX - other.left) / scale, edge: other.left, label: 'edge', priority: 8 }
          );
        }
        if (direction.includes('s') || direction.includes('n')) {
          heightCandidates.push({ value: other.height / scale, edge: heightEdge(other.height / scale), label: 'match height', priority: horizontalTrack ? 12 : 7 });
          if (horizontalTrack && direction.includes('s')) heightCandidates.push(
            { value: (other.top - fixedScreenY) / scale, edge: other.top, label: 'edge', priority: 9 },
            { value: (other.top - gapY - fixedScreenY) / scale, edge: other.top - gapY, label: `gap ${Math.round(gapY)}px`, priority: 10 },
            { value: (other.bottom - fixedScreenY) / scale, edge: other.bottom, label: 'edge', priority: 8 }
          );
          if (horizontalTrack && direction.includes('n')) heightCandidates.push(
            { value: (fixedScreenY - other.bottom) / scale, edge: other.bottom, label: 'edge', priority: 9 },
            { value: (fixedScreenY - other.bottom - gapY) / scale, edge: other.bottom + gapY, label: `gap ${Math.round(gapY)}px`, priority: 10 },
            { value: (fixedScreenY - other.top) / scale, edge: other.top, label: 'edge', priority: 8 }
          );
        }
      });

      

      const minimum = widgetIconMinimum(widget);
      

      const maxWidth = activeLayoutMode === 'freeform' ? 4096 : Math.max(minimum.width, (innerWidth - 24) / scale);
      

      const maxHeight = activeLayoutMode === 'freeform' ? 4096 : Math.max(minimum.height, (innerHeight - 24) / scale);
      

      const validWidths = widthCandidates.filter(candidate => candidate.value >= minimum.width && candidate.value <= maxWidth);
      

      const validHeights = heightCandidates.filter(candidate => candidate.value >= minimum.height && candidate.value <= maxHeight);
      

      let snapWidth = (direction.includes('e') || direction.includes('w')) ? magneticSnap(width, validWidths, 28 / scale) : null;
      

      let snapHeight = (direction.includes('s') || direction.includes('n')) ? magneticSnap(height, validHeights, 28 / scale) : null;
      if (direction.length===2) {
        

        const pair=HubCanonicalSizing.contract(widget).allowedStates.map(state=>HubCanonicalSizing.sizes[state])
          .filter(size=>size.width<=maxWidth&&size.height<=maxHeight&&Math.abs(size.width-width)<=24/scale&&Math.abs(size.height-height)<=24/scale)
          .sort((a,b)=>Math.abs(a.width-width)+Math.abs(a.height-height)-Math.abs(b.width-width)-Math.abs(b.height-height))[0];
        if(pair){snapWidth={value:pair.width,edge:widthEdge(pair.width),label:pair.label};snapHeight={value:pair.height,edge:heightEdge(pair.height),label:pair.label};}
      }
      if (snapWidth) showSnapGuide('x', snapWidth.edge, snapWidth.label);
      if (snapHeight) showSnapGuide('y', snapHeight.edge, snapHeight.label);
      return snapToGridEnabled ? { width: snapWidth?.value ?? width, height: snapHeight?.value ?? height } : {width,height};
    }


    

    function persistWidgetIds() {
      localStorage.setItem('hub-widget-ids', JSON.stringify([...document.querySelectorAll('.widget')].map(widget => widget.id)));
    }

    

    function closeWidgetSettings(widget) {
      widget.classList.remove('settings-open');
      widget._settingsPopover?.classList.remove('open');
      widget.querySelector('.widget-settings-button')?.setAttribute('aria-expanded', 'false');
    }

    

    const minimizedToggle = $('minimizedToggle');

    

    function setMinimizedTray(open) {
      

      const tray = $('minimizedTray');
      

      const available = currentWidgets().some(widget => widget.hidden);
      

      const next = Boolean(open && available);
      if(next&&!tray.classList.contains('open'))window.HubSounds?.playMenuOpen();
      tray.classList.toggle('open', next);
      tray.setAttribute('aria-hidden', String(!next));
      minimizedToggle.classList.toggle('active', next);
      minimizedToggle.setAttribute('aria-expanded', String(next));
      minimizedToggle.setAttribute('aria-label', next ? 'Close minimized windows' : 'Open minimized windows');
    }

    

    function animateWindowFlight(from, to, label, owner = null) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
      

      const flight = document.createElement('div');
      flight.className = 'window-flight';
      

      const name = document.createElement('span');
      name.textContent = label;
      flight.appendChild(name);
      Object.assign(flight.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
      document.body.appendChild(flight);
      

      const animation = flight.animate([
        { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, opacity: 1 },
        { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, opacity: .22 }
      ], { duration: 460, easing: 'cubic-bezier(.22,.76,.24,1)', fill: 'forwards' });
      if (owner) owner._visibilityFlight = animation;
      return animation.finished.catch(() => {}).finally(() => {
        flight.remove();
        if (owner?._visibilityFlight === animation) owner._visibilityFlight = null;
      });
    }

    

    function deleteWidgetPermanently(widget) {
      widget._destroyGestures?.();widget._destroyGestures=null;
      cancelWidgetVisibilityTransition(widget);
      if (widget.classList.contains('focused')) setWidgetFocus(widget, false);
      widget._destroyWeather?.();
      widget._destroyWeather = null;
      widget._destroyPerformance?.();
      widget._destroyPerformance = null;
      

      const popover = widget._settingsPopover;
      popover?.querySelectorAll('[data-widget-local-var]').forEach(control => {
        

        const variable = control.dataset.widgetLocalVar;
        localStorage.removeItem(`hub-${widget.id}-${variable}`);
        ['ultrawide', 'desktop', 'tablet', 'mobile'].forEach(profile => localStorage.removeItem(`hub-layout-${profile}-${widget.id}-${variable}`));
      });
      [`hub-${widget.id}-minimized`, `hub-widget-z-${widget.id}`, `hub-widget-content-${widget.id}`, `hub-widget-setting-${widget.id}-title`, `hub-widget-setting-${widget.id}-show-header`].forEach(key => localStorage.removeItem(key));
      

      const appPrefix = `hub-widget-app-${widget.id}-`;
      Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(key => key?.startsWith(appPrefix)).forEach(key => localStorage.removeItem(key));
      clearInterval(widget._photoTimer);
      popover?.remove();
      sharedWidgetResizeObserver.unobserve(widget);
      pendingResponsiveWidgets.delete(widget);
      deferredResponsiveWidgets.delete(widget);
      widget.remove();
      responsiveFlowOrder = responsiveFlowOrder.filter(id => id !== widget.id);
      persistWidgetIds();
      HubLayouts.markDirty();
      updateMinimizedTray();
      evaluateHubLayoutPolicy(true);
    }

    

    function cancelWidgetVisibilityTransition(widget) {
      widget._visibilityRevision = (widget._visibilityRevision || 0) + 1;
      widget._visibilityFlight?.cancel();
      widget._visibilityFlight = null;
      delete widget.dataset.animating;
    }

    

    function setWidgetVisibilityState(widget, hidden, options = {}) {
      cancelWidgetVisibilityTransition(widget);
      const { persist = true, refresh = true, markDirty = true } = options;
      if (hidden && widget.classList.contains('focused')) setWidgetFocus(widget, false);
      if (hidden) {
        clearInterval(widget._photoTimer);
        widget._photoTimer = null;
      }
      widget.hidden = Boolean(hidden);
      widget.style.visibility = '';
      if (persist) {
        if (hidden) localStorage.setItem(`hub-${widget.id}-minimized`, 'true');
        else localStorage.removeItem(`hub-${widget.id}-minimized`);
      }
      if (!hidden) widget._restartPhotoSlideshow?.();
      if (markDirty) HubLayouts.markDirty();
      if (refresh) {
        updateMinimizedTray();
        evaluateHubLayoutPolicy(true);
        queueResponsiveState(widget);
      }
    }

    

    async function minimizeWidgetToTray(widget) {
      if (widget.dataset.animating === 'true') return;
      

      const revision = widget._visibilityRevision = (widget._visibilityRevision || 0) + 1;
      widget.dataset.animating = 'true';
      if (widget.classList.contains('focused')) setWidgetFocus(widget, false);
      closeWidgetSettings(widget);
      

      const from = widget.getBoundingClientRect();
      minimizedToggle.hidden = false;
      

      const toggleBox = minimizedToggle.getBoundingClientRect();
      

      const to = { left: toggleBox.left + 7, top: toggleBox.top + 11, width: 32, height: 24 };
      widget.style.visibility = 'hidden';
      clearInterval(widget._photoTimer);
      widget._photoTimer = null;
      await animateWindowFlight(from, to, widget._widgetLabel, widget);
      if (!widget.isConnected || widget._visibilityRevision !== revision) return;
      setWidgetVisibilityState(widget, true);
      delete widget.dataset.animating;
    }

    

    async function restoreWidgetFromTray(widget, sourceButton) {
      if (widget.dataset.animating === 'true') return;
      

      const revision = widget._visibilityRevision = (widget._visibilityRevision || 0) + 1;
      widget.dataset.animating = 'true';
      

      const fromBox = sourceButton.getBoundingClientRect();
      

      const from = { left: fromBox.left + fromBox.width / 2 - 31, top: fromBox.top + 12, width: 62, height: 39 };
      widget.hidden = false;
      widget.style.visibility = 'hidden';
      

      const to = widget.getBoundingClientRect();
      await animateWindowFlight(from, to, widget._widgetLabel, widget);
      if (!widget.isConnected || widget._visibilityRevision !== revision) return;
      setWidgetVisibilityState(widget, false);
      delete widget.dataset.animating;
      bringWidgetToFront(widget);
      openWidgetScreen(widget);
    }

    

    function updateMinimizedTray() {
      

      const tray = $('minimizedTray');
      

      const minimized = currentWidgets().filter(widget => widget.hidden);
      

      const wasOpen = tray.classList.contains('open');
      tray.replaceChildren();
      minimizedToggle.hidden = minimized.length === 0;
      if (!minimized.length) {
        setMinimizedTray(false);
        return;
      }
      

      const title = document.createElement('div');
      title.className = 'minimized-tray-title';
      title.textContent = `Minimized windows · ${minimized.length}`;
      

      const grid = document.createElement('div');
      grid.className = 'minimized-window-grid';
      minimized.forEach(widget => {
        

        const item = document.createElement('div');
        item.className = 'minimized-window-item';
        

        const button = document.createElement('button');
        button.className = 'restore-widget-button';
        button.type = 'button';
        button.setAttribute('aria-label', `Restore ${widget._widgetLabel}`);
        

        const glyph = document.createElement('span');
        glyph.className = 'mini-window-glyph';
        

        const name = document.createElement('span');
        name.className = 'restore-widget-name';
        name.textContent = widget._widgetLabel;
        button.append(glyph, name);
        

        button.onclick = () => restoreWidgetFromTray(widget, button);
        

        const deleteButton = document.createElement('button');
        deleteButton.className = 'minimized-delete-button';
        deleteButton.type = 'button';
        deleteButton.setAttribute('aria-label', `Delete ${widget._widgetLabel}`);
        deleteButton.title = `Delete ${widget._widgetLabel}`;
        deleteButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>';
        

        deleteButton.onclick = event => {
          event.stopPropagation();
          deleteWidgetPermanently(widget);
        };
        item.append(button, deleteButton);
        grid.appendChild(item);
      });
      tray.append(title, grid);
      setMinimizedTray(wasOpen);
    }

    

    minimizedToggle.onclick = event => {
      event.stopPropagation();
      setMinimizedTray(!$('minimizedTray').classList.contains('open'));
    };

    

    let focusedWidget = null;
     
    const screenPreferenceKey='hub-widget-display-v1';
    let screenPreference='auto',mobileScreen=false,autoFocused=false,screenFrame=0;
    try{
      const saved=localStorage.getItem(screenPreferenceKey);
      if(['mobile','desktop'].includes(saved))screenPreference=saved;
    }catch{}
    function preferMobileScreen(){
      if(screenPreference!=='auto')return screenPreference==='mobile';
      const tablet=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
      return tablet||innerWidth<=1024||(innerWidth<=1376&&matchMedia('(pointer:coarse)').matches);
    }
    function queueMobileScreen(){
      cancelAnimationFrame(screenFrame);
      if(!mobileScreen)return;
      screenFrame=requestAnimationFrame(()=>{
        if(!mobileScreen||focusedWidget)return;
        const visible=currentWidgets().filter(w=>!w.hidden&&!w.inert&&!w.hasAttribute('data-hub-floating-page'));
        const business=visible.find(w=>w.dataset.contentType==='opsCRM');
        const first=business||visible.sort((a,b)=>Number(b.style.getPropertyValue('--widget-z'))-Number(a.style.getPropertyValue('--widget-z')))[0];
        if(first&&!(phoneDisplay()&&isResponsiveFlowActive()&&first.dataset.flowState==='icon'))setWidgetFocus(first,true,true);
      });
    }
    function syncDisplayMode(){
      const next=preferMobileScreen();
      document.body.dataset.widgetDisplay=next?'mobile':'desktop';
      if(mobileScreen===next)return;
      mobileScreen=next;
      if(mobileScreen)queueMobileScreen();
      else if(autoFocused)setWidgetFocus(focusedWidget,false);
    }
    function setupDisplayMode(){
      const host=document.querySelector('.layout-section>.accordion-content');
      const choice=document.createElement('div');
      choice.className='hub-device-view';
      choice.innerHTML='<span>Widget display</span><div role="group" aria-label="Widget display on this device"><button type="button" data-screen="auto">Auto</button><button type="button" data-screen="mobile">Mobile</button><button type="button" data-screen="desktop">Desktop</button></div>';
      host?.prepend(choice);
      const paint=()=>choice.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.screen===screenPreference)));
      choice.onclick=e=>{
        const button=e.target.closest('button[data-screen]');
        if(!button)return;
        screenPreference=button.dataset.screen;
        try{localStorage.setItem(screenPreferenceKey,screenPreference);}catch{}
        paint();syncDisplayMode();
        if(mobileScreen){setMenu(false);queueMobileScreen();}
      };
      paint();syncDisplayMode();
      addEventListener('resize',syncDisplayMode);
    }
    function openWidgetScreen(widget){
      if(phoneDisplay()&&isResponsiveFlowActive()&&widget?.dataset.flowState==='icon'&&!focusedWidget)return;
      if(widget&&!widget.hidden&&(mobileScreen||focusedWidget))setWidgetFocus(widget,true,mobileScreen);
    }
    function setWidgetFocus(widget,focus,automatic=false) {
      if(!widget||focus===widget.classList.contains('focused'))return;
      if(focus){
        if(widget.hidden||!widget.isConnected)return;
        if(focusedWidget)setWidgetFocus(focusedWidget,false);
        HubLayouts.settleForFocus();
        window.HubPageNavigation?.show(false);
        closeWidgetSettings(widget);
        setMinimizedTray(false);
      }
      cancelLayoutAnimation(widget);
      widget.classList.toggle('focused',focus);
      document.body.classList.toggle('focus-mode',focus);
       
      if(focus)currentWidgets().forEach(other=>{
        if(other!==widget&&!other.inert){other.dataset.screenParked='';other.inert=true;}
      });
      else document.querySelectorAll('.widget[data-screen-parked]').forEach(other=>{
        other.inert=false;delete other.dataset.screenParked;
      });
      const button=widget.querySelector('.widget-focus-button');
      const label=focus?'Exit full screen':'Full screen';
      button.setAttribute('aria-label',label);
      button.title=focus?'Exit full screen (Esc)':label;
      button.setAttribute('aria-pressed',String(focus));
      focusedWidget=focus?widget:null;
      autoFocused=focus&&automatic;
      requestAnimationFrame(()=>{queueResponsiveState(widget);evaluateHubLayoutPolicy(true);});
    }

    

    function syncAllHeaderToggles() {
      

      const widgets = currentWidgets();
      

      const allVisible = widgets.length > 0 && widgets.every(item => !item.classList.contains('no-window-header'));
      widgets.forEach(item => {
        

        const toggle = item._allHeadersToggle;
        if (!toggle) return;
        toggle.classList.toggle('on', allVisible);
        toggle.setAttribute('aria-checked', String(allVisible));
      });
    }

    

    function setAllWidgetHeaders(show) {
      localStorage.setItem('hub-all-widget-headers', String(show));
      currentWidgets().forEach(item => item._setHeaderVisible?.(show, true, true));
      syncAllHeaderToggles();
    }

    

    function initializeWidget(widget) {
      

      const settingsButton = widget.querySelector('.widget-settings-button');
      

      const focusButton = widget.querySelector('.widget-focus-button');
      

      const popover = widget.querySelector('.widget-settings-popover');
      

      const localControls = [...popover.querySelectorAll('[data-widget-local-var]')];
      

      const resetLayout = popover.querySelector('.reset-widget-layout');
      

      const defaultLabel = widgetTypeLabels[widget.dataset.contentType] || (widget.dataset.contentType==='opsCRM'?'Business Center':'Widget');
      

      const titleControl = popover.querySelector('[data-widget-setting="title"]');
      

      const headerToggle = popover.querySelector('[data-widget-setting="show-header"]');
      

      const allHeadersToggle = popover.querySelector('[data-widget-setting="show-all-headers"]');
      

      const titleElement = widget.querySelector('.widget-window-title');
      const sizeLabel=document.createElement('label');
      sizeLabel.className='widget-size-preset'; sizeLabel.textContent='Widget size';
      const sizeSelect=document.createElement('select'); sizeSelect.setAttribute('aria-label','Widget size');
      sizeSelect.innerHTML='<option value="">Custom</option>'+HubCanonicalSizing.states.map(state=>{
        const size=HubCanonicalSizing.sizes[state];
        return `<option value="${state}">${size.label} · ${size.width} × ${size.height}</option>`;
      }).join('');
      sizeLabel.appendChild(sizeSelect); popover.querySelector('h3').after(sizeLabel);
      sizeSelect.onchange=()=>{
        const size=HubCanonicalSizing.geometry(sizeSelect.value); if(!size)return;
        widget._applyLocalValue('--widget-width',size.width,true);
        widget._applyLocalValue('--widget-height',size.height,true);
        invalidateSnapGeometry(); evaluateHubLayoutPolicy(true); queueResponsiveState(widget);HubLayouts.markDirty();
      };
      widget._allHeadersToggle = allHeadersToggle;
      widget._defaultWidgetLabel = defaultLabel;
      titleControl.defaultValue = defaultLabel;
      widget._setWindowTitle = (title, save = true) => {
        

        const requested = String(title || '').trim();
        const resolved = !requested||requested==='New Widget' ? (widgetTypeLabels[widget.dataset.contentType] || defaultLabel) : requested;
        widget._widgetLabel = resolved;
        titleControl.value = resolved;
        titleElement.textContent = resolved;
        popover.querySelector('h3').textContent = resolved;
        if (save) { localStorage.setItem(`hub-widget-setting-${widget.id}-title`, resolved); HubLayouts.markDirty(); }
        updateMinimizedTray();
      };
      widget._setHeaderVisible = (show, save = true, globalChange = false) => {
        widget.classList.toggle('no-window-header', !show);
        widget.classList.toggle('has-window-header', show);
        headerToggle.classList.toggle('on', show);
        headerToggle.setAttribute('aria-checked', String(show));
        if (save) {
          localStorage.setItem(`hub-widget-setting-${widget.id}-show-header`, String(show));
          if (!globalChange) localStorage.removeItem('hub-all-widget-headers');
          HubLayouts.markDirty();
        }
        syncAllHeaderToggles();
      };
      widget._setWindowTitle(localStorage.getItem(`hub-widget-setting-${widget.id}-title`) || defaultLabel, false);
      {
        

        const savedHeader = localStorage.getItem(`hub-widget-setting-${widget.id}-show-header`);
        

        const savedGlobalHeaders = localStorage.getItem('hub-all-widget-headers');
        

        const initialType = widget.dataset.contentType || 'empty';
        

        const initialHeaderVisible = savedHeader === null
          ? (savedGlobalHeaders === null ? !headerlessWidgetTypes.has(initialType) : savedGlobalHeaders !== 'false')
          : savedHeader !== 'false';
        widget._setHeaderVisible(initialHeaderVisible, false);
      }
      document.body.appendChild(popover);
      

      const savedZ = Number(localStorage.getItem(`hub-widget-z-${widget.id}`));
      if (savedZ) {
        topWidgetZ = Math.max(topWidgetZ, savedZ);
        widget.style.setProperty('--widget-z', savedZ);
      } else {
        bringWidgetToFront(widget);
      }
      

      widget.addEventListener('pointerdown',event=>{
        if(focusedWidget||event.target.closest('.widget-focus-button'))return;
         
        if(widget.classList.contains('active-widget')&&Number(widget.style.getPropertyValue('--widget-z'))===topWidgetZ&&
           event.target.closest('.activity-check'))return;
        bringWidgetToFront(widget);
      },true);
      focusButton.title='Full screen';
      focusButton.setAttribute('aria-label','Full screen');
      focusButton.setAttribute('aria-pressed','false');

      

      titleControl.addEventListener('input', () => widget._setWindowTitle(titleControl.value || defaultLabel));
      

      headerToggle.onclick = () => widget._setHeaderVisible(widget.classList.contains('no-window-header'));
      

      allHeadersToggle.onclick = () => setAllWidgetHeaders(!currentWidgets().every(item => !item.classList.contains('no-window-header')));
      

      focusButton.onclick = event => {
        event.stopPropagation();
        setWidgetFocus(widget, !widget.classList.contains('focused'));
      };

      

      widget.addEventListener('dragover', event => {
        if (!document.body.classList.contains('content-dragging')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        widget.classList.add('widget-drop-target');
      });
      

      widget.addEventListener('dragleave', event => {
        if (!widget.contains(event.relatedTarget)) widget.classList.remove('widget-drop-target');
      });
      

      widget.addEventListener('drop', event => {
        event.preventDefault();
        

        const type = event.dataTransfer.getData('text/x-command-hub-widget') || event.dataTransfer.getData('text/plain');
        if (contentRenderers[type]) setWidgetContent(widget, type);
        clearContentDragState();
        bringWidgetToFront(widget);
      });

      

      function positionPopover() {
        

        const buttonBox = settingsButton.getBoundingClientRect();
        

        const left = Math.min(buttonBox.left, innerWidth - popover.getBoundingClientRect().width - 12);
        

        const top = Math.min(buttonBox.bottom + 10, innerHeight - popover.offsetHeight - 12);
        popover.style.left = `${Math.max(12, left)}px`;
        popover.style.top = `${Math.max(12, top)}px`;
      }

      

      settingsButton.onclick = event => {
        event.stopPropagation();
        

        const open = !widget.classList.contains('settings-open');
        currentWidgets().forEach(closeWidgetSettings);
        widget.classList.toggle('settings-open', open);
        popover.classList.toggle('open', open);
        settingsButton.setAttribute('aria-expanded', String(open));
        if (open) requestAnimationFrame(positionPopover);
      };

      

      const controlMap = new Map(localControls.map(control => [control.dataset.widgetLocalVar, control]));

      

      function applyLocalValue(variable, value, save = false) {
        

        const control = controlMap.get(variable);
        if (!control) return;
        widget.style.setProperty(variable, `${value}${control.dataset.unit || ''}`);
        control.value = value;
        control.parentElement.querySelector('.range-value').textContent = Math.round(Number(value) * 100) / 100;
        if (save) localStorage.setItem(layoutStorageKey(widget, variable), String(value));
      }

      

      function loadResponsiveLayout() {
        localControls.forEach(control => {
          

          const variable = control.dataset.widgetLocalVar;
          

          const saved = localStorage.getItem(layoutStorageKey(widget, variable));
          

          const legacy = ['desktop', 'ultrawide'].includes(activeLayoutProfile) ? localStorage.getItem(`hub-${widget.id}-${variable}`) : null;
          applyLocalValue(variable, saved ?? legacy ?? control.defaultValue);
        });
      }

      

      localControls.forEach(control => {
        

        control.addEventListener('input', () => {
          

          const value = snapToGridEnabled && ['--widget-x','--widget-y'].includes(variable) ? snapValue(Number(control.value)) : control.value;
          applyLocalValue(control.dataset.widgetLocalVar, value, true);
          HubLayouts.markDirty();
          evaluateHubLayoutPolicy(true);
        });
      });

      widget._loadResponsiveLayout = loadResponsiveLayout;
      widget._applyLocalValue = applyLocalValue;
      loadResponsiveLayout();

      

      resetLayout.onclick = () => {
        localControls.forEach(control => {
          localStorage.removeItem(layoutStorageKey(widget, control.dataset.widgetLocalVar));
          applyLocalValue(control.dataset.widgetLocalVar, control.defaultValue);
        });
        HubLayouts.markDirty();
        evaluateHubLayoutPolicy(true);
      };

      

      const dragHandle = widget.querySelector('.widget-drag-handle');
      

      const resizeHandles = [...widget.querySelectorAll('.widget-resize-handle')];

      

      function numericValue(variable) {
        return Number.parseFloat(widget.style.getPropertyValue(variable)) || 0;
      }

      

      function boundedPosition(x, y, width = durableWidgetGeometry(widget).width, height = durableWidgetGeometry(widget).height) {
        if(activeLayoutMode === 'freeform') return {x,y};
        

        const scale = desktopInteractionScale();
        

        const rangeX = Math.max(0, (innerWidth / 2 - 12) / scale - width / 2);
        

        const rangeY = Math.max(0, (innerHeight / 2 - 12) / scale - height / 2);
        return {
          x: Math.min(rangeX, Math.max(-rangeX, x)),
          y: Math.min(rangeY, Math.max(-rangeY, y))
        };
      }

      

      dragHandle.onpointerdown = event => {
        if (!isDesktopFreeform()) return;
        if (widget.classList.contains('focused')) return;
        if (!event.isPrimary) return;
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        event.preventDefault();
        closeWidgetSettings(widget);
        prepareResponsiveGesture(widget,'drag');
        manipulatingWidget = true;
        widget.classList.add('is-dragging');
        beginSnapGesture(widget);
        activeSnapGeometry.pointer={x:event.clientX,y:event.clientY};
        dragHandle.setPointerCapture(event.pointerId);
        

        const startX = numericValue('--widget-x');
        

        const startY = numericValue('--widget-y');
        

        const pointerX = event.clientX;
        

        const pointerY = event.clientY;

        

        let dragFrame = 0;
        

        let pendingDragEvent = null;
        

        const renderDrag = () => {
            dragFrame = 0;
            

            const latest = pendingDragEvent;
            if(latest&&activeSnapGeometry)activeSnapGeometry.pointer={x:latest.clientX,y:latest.clientY};
            if (!latest || Math.hypot(latest.clientX-pointerX, latest.clientY-pointerY)<3) return;
            

            const scale = desktopInteractionScale();
            

            const freePosition = boundedPosition(startX + (latest.clientX - pointerX) / scale, startY + (latest.clientY - pointerY) / scale);
            

            const snappedPosition = latest.altKey ? freePosition : smartSnapPosition(widget, freePosition.x, freePosition.y);
            

            const position = boundedPosition(snappedPosition.x, snappedPosition.y);
            applyLocalValue('--widget-x', position.x);
            applyLocalValue('--widget-y', position.y);
            syncWidgetDesktopPresentation(widget, scale);
        };
        

        dragHandle.onpointermove = moveEvent => {
          pendingDragEvent=moveEvent;
          if(!dragFrame)dragFrame=requestAnimationFrame(renderDrag);
        };

        

        const finish = event => {
          if (dragFrame) cancelAnimationFrame(dragFrame);
          

          if(event?.type==='pointerup'&&pendingDragEvent){pendingDragEvent=event;renderDrag();}
          hideSnapGuides();
          manipulatingWidget = false;
          widget.classList.remove('is-dragging');
          

          const changed=finishResponsiveGesture(widget,event?.type==='pointercancel');
          applyLocalValue('--widget-x', numericValue('--widget-x'), true);
          applyLocalValue('--widget-y', numericValue('--widget-y'), true);
          invalidateSnapGeometry();
          reconcileResponsiveAfterGesture(widget);
          if(changed)HubLayouts.markDirty();
          

          dragHandle.onpointermove = null;
          

          dragHandle.onpointerup = null;
          

          dragHandle.onpointercancel = null;
          dragHandle.onlostpointercapture = null;
        };
        

        dragHandle.onpointerup = finish;
        

        dragHandle.onpointercancel = finish;
        dragHandle.onlostpointercapture = finish;
      };

      

      resizeHandles.forEach(resizeHandle => {
        

        resizeHandle.onpointerdown = event => {
          if (!isDesktopFreeform() && widget.dataset.contentType !== 'financialdashboard') return;
          if (!event.isPrimary) return;
          if (event.button !== 0 && event.pointerType === 'mouse') return;
          event.preventDefault();
          event.stopPropagation();
          closeWidgetSettings(widget);
          prepareResponsiveGesture(widget,'resize');
          manipulatingWidget = true;
          widget.classList.add('is-resizing');
          beginSnapGesture(widget);
        activeSnapGeometry.pointer={x:event.clientX,y:event.clientY};
          resizeHandle.setPointerCapture(event.pointerId);
          

          const direction = resizeHandle.dataset.resize;
          

          const startGeometry = durableWidgetGeometry(widget);
          

          const startRect = durableWidgetRect(widget, startGeometry);
          

          const startX = startGeometry.x;
          

          const startY = startGeometry.y;
          

          const minimum = widgetIconMinimum(widget);
          

          const gestureScale = desktopInteractionScale();
          

          const maxWidth = activeLayoutMode === 'freeform' ? 4096 : Math.max(minimum.width, (innerWidth - 24) / gestureScale);
          

          const maxHeight = activeLayoutMode === 'freeform' ? 4096 : Math.max(minimum.height, (innerHeight - 24) / gestureScale);
          

          const pointerX = event.clientX;
          

          const pointerY = event.clientY;

          

          let resizeFrame = 0;
          

          let pendingResizeEvent = null;
          

          const renderResize = () => {
            resizeFrame = 0;
            

            const latest = pendingResizeEvent;
            if(latest&&activeSnapGeometry)activeSnapGeometry.pointer={x:latest.clientX,y:latest.clientY};
            if (!latest || Math.hypot(latest.clientX-pointerX, latest.clientY-pointerY)<3) return;
            

            const deltaX = (latest.clientX - pointerX) / gestureScale;
            

            const deltaY = (latest.clientY - pointerY) / gestureScale;
            

            let freeWidth = startRect.width;
            

            let freeHeight = startRect.height;
            if (direction.includes('e')) freeWidth += deltaX;
            if (direction.includes('w')) freeWidth -= deltaX;
            if (direction.includes('s')) freeHeight += deltaY;
            if (direction.includes('n')) freeHeight -= deltaY;
            freeWidth = Math.min(maxWidth, Math.max(minimum.width, freeWidth));
            freeHeight = Math.min(maxHeight, Math.max(minimum.height, freeHeight));
            

            const smartSize = latest.altKey ? { width: freeWidth, height: freeHeight } : smartSnapSize(widget, freeWidth, freeHeight, startRect, direction);
            

            const width = Math.min(maxWidth, Math.max(minimum.width, smartSize.width));
            

            const height = Math.min(maxHeight, Math.max(minimum.height, smartSize.height));
            

            let x = startX;
            

            let y = startY;
            if (direction.includes('e')) x += (width - startRect.width) / 2;
            if (direction.includes('w')) x -= (width - startRect.width) / 2;
            if (direction.includes('s')) y += (height - startRect.height) / 2;
            if (direction.includes('n')) y -= (height - startRect.height) / 2;
            

            const position = boundedPosition(x, y, width, height);
            applyLocalValue('--widget-width', width);
            applyLocalValue('--widget-height', height);
            applyLocalValue('--widget-x', position.x);
            applyLocalValue('--widget-y', position.y);
            syncWidgetDesktopPresentation(widget, gestureScale);
          };
          

          resizeHandle.onpointermove = moveEvent => {
            pendingResizeEvent=moveEvent;
            if(!resizeFrame)resizeFrame=requestAnimationFrame(renderResize);
          };

          

          const finish = event => {
            if (resizeFrame) cancelAnimationFrame(resizeFrame);
            

            if(event?.type==='pointerup'&&pendingResizeEvent){pendingResizeEvent=event;renderResize();}
            hideSnapGuides();
            manipulatingWidget = false;
            widget.classList.remove('is-resizing');
            

            const changed=finishResponsiveGesture(widget,event?.type==='pointercancel');
            ['--widget-width', '--widget-height', '--widget-x', '--widget-y'].forEach(variable => applyLocalValue(variable, numericValue(variable), true));
            invalidateSnapGeometry();
            reconcileResponsiveAfterGesture(widget);
            if(changed)HubLayouts.markDirty();
            

            resizeHandle.onpointermove = null;
            

            resizeHandle.onpointerup = null;
            

            resizeHandle.onpointercancel = null;
            resizeHandle.onlostpointercapture = null;
          };
          

          resizeHandle.onpointerup = finish;
          

          resizeHandle.onpointercancel = finish;
          resizeHandle.onlostpointercapture = finish;
        };
      });

      

      widget.querySelector('.minimize-widget').onclick = event => {
        event.stopPropagation();
        minimizeWidgetToTray(widget);
      };

      

      widget.querySelector('.delete-widget').onclick = event => {
        event.stopPropagation();
        deleteWidgetPermanently(widget);
      };

      

      popover.addEventListener('click', event => event.stopPropagation());
      widget._positionSettingsPopover = positionPopover;

      widget._settingsPopover = popover;
      widget._appSettingsSection = popover.querySelector('.widget-app-settings');
      widget._appSettingsContent = popover.querySelector('.widget-app-settings-content');
      widget.hidden = localStorage.getItem(`hub-${widget.id}-minimized`) === 'true';
      setWidgetContent(widget, localStorage.getItem(`hub-widget-content-${widget.id}`), false);
      observeWidgetResponsiveState(widget);
    }

    

    function createWidget(id, stagger = false) {
      

      const widget = baseWidgetTemplate.cloneNode(true);
      widget.id = id;
      if (stagger) {
        

        const number = Number(id.replace(/\D/g, '')) || 1;
        

        const offset = ((number - 1) % 6) * 35;
        

        const xControl = widget.querySelector('[data-widget-local-var="--widget-x"]');
        

        const yControl = widget.querySelector('[data-widget-local-var="--widget-y"]');
        xControl.defaultValue = String(offset);
        xControl.value = String(offset);
        yControl.defaultValue = String(offset);
        yControl.value = String(offset);
      }
      HubLayouts.mount(widget);
      initializeWidget(widget);
      return widget;
    }

    

    function createWidgetAt(type, clientX, clientY) {
      if(removedWidgetTypes.has(type)) return null;
      

      const widget = createWidget(HubLayouts.nextWidgetId());
      setWidgetContent(widget, type);
      

      const preferred = isResponsiveFlowActive() ? preferredDesktopWidgetGeometry(type) : preferredWidgetGeometry(type);
      

      const durableWidth = preferred.width;
      

      const durableHeight = preferred.height;

      widget._applyLocalValue('--widget-width', durableWidth, true);
      widget._applyLocalValue('--widget-height', durableHeight, true);
      

      let x, y;
      if (isResponsiveFlowActive()) {
        

        const placement = findDurableDesktopPlacementForNewWidget(widget, durableWidth, durableHeight);
        x = placement.x;
        y = placement.y;
      } else {
        

        const scale = desktopInteractionScale();
        

        const maxX = Math.max(0, (innerWidth / 2 - 12) / scale - durableWidth / 2);
        

        const maxY = Math.max(0, (innerHeight / 2 - 12) / scale - durableHeight / 2);
        x = Math.min(maxX, Math.max(-maxX, (clientX - innerWidth / 2) / scale));
        y = Math.min(maxY, Math.max(-maxY, (clientY - innerHeight / 2) / scale));
      }
      if(type==='financialdashboard')({x,y}=financialOpeningGeometry());
      widget._applyLocalValue('--widget-x', type==='financialdashboard'?x:snapToGridEnabled ? snapValue(x) : x, true);
      widget._applyLocalValue('--widget-y', type==='financialdashboard'?y:snapToGridEnabled ? snapValue(y) : y, true);
      syncWidgetDesktopPresentation(widget);
      bringWidgetToFront(widget);
      evaluateHubLayoutPolicy(true);
      queueResponsiveState(widget);
      persistWidgetIds();
      HubLayouts.markDirty();
      openWidgetScreen(widget);
      return widget;
    }

    

    let savedWidgetIds;
    

    const storedWidgetIds = localStorage.getItem('hub-layout-bound-owner') ? '[]' : localStorage.getItem('hub-widget-ids');
    try { savedWidgetIds = storedWidgetIds === null ? [] : JSON.parse(storedWidgetIds); }
    catch { savedWidgetIds = []; }
    if (!Array.isArray(savedWidgetIds)) savedWidgetIds = [];
     
     
     
    savedWidgetIds = [...new Set(savedWidgetIds)].filter(id => typeof id === 'string' && /^widget\d+$/.test(id) && localStorage.getItem(`hub-widget-content-${id}`));
     
    savedWidgetIds = savedWidgetIds.filter(id => {
      if(!removedWidgetTypes.has(localStorage.getItem(`hub-widget-content-${id}`))) return true;
      const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i));
      keys.filter(key=>key && (key===`hub-widget-content-${id}` || key===`hub-widget-z-${id}` || key.startsWith(`hub-${id}-`) || key.startsWith(`hub-widget-app-${id}-`) || key.startsWith(`hub-widget-setting-${id}-`) || ['ultrawide','desktop','tablet','mobile'].some(profile=>key.startsWith(`hub-layout-${profile}-${id}-`)))).forEach(key=>localStorage.removeItem(key));
      return false;
    });
    if (savedWidgetIds.includes('widget1')) initializeWidget($('widget1'));
    else $('widget1').remove();
    savedWidgetIds.filter(id => id !== 'widget1').forEach(id => createWidget(id));
    setHubMode(activeHubMode);
    evaluateHubLayoutPolicy(true);
    

    let nextWidgetNumber = Math.max(1, ...savedWidgetIds.map(id => Number(id.replace(/\D/g, '')) || 0)) + 1;
    persistWidgetIds();
    updateMinimizedTray();
    HubLayouts.ready();
    setupDisplayMode();
    updateClocks();
    setInterval(updateClocks, 1000);
    

    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        currentWidgets().forEach(widget => {
          clearInterval(widget._photoTimer);
          widget._photoTimer = null;
        });
        return;
      }
      updateClocks();
      currentWidgets().forEach(widget => widget._restartPhotoSlideshow?.());
    });

    

    function ensureWidgetAdder() {
      

      let adder = $('widgetAdder');
      if (adder) return adder;
      adder = document.createElement('div');
      adder.className = 'widget-adder';
      adder.id = 'widgetAdder';
      adder.setAttribute('aria-label', 'Widget catalog');
      

      const categories = ['All', ...new Set(widgetCatalogRegistry.map(entry => entry.category))];
      adder.innerHTML = '<div class="widget-adder-card"><div class="widget-adder-categories" aria-label="Widget categories" hidden></div><div class="widget-adder-grid"></div></div>';
      

      const categoryStrip = adder.querySelector('.widget-adder-categories');
      

      const grid = adder.querySelector('.widget-adder-grid');
      categories.forEach(category => {
        

        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `widget-adder-category${category === 'All' ? ' active' : ''}`;
        chip.dataset.widgetCategory = category;
        chip.textContent = category;
        categoryStrip.appendChild(chip);
      });
      widgetCatalogRegistry.forEach(entry => {
        

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'widget-library-item';
        button.dataset.contentType = entry.type;
        button.dataset.widgetCategory = entry.category;
        button.title = `Add ${entry.label}`;
        button.innerHTML = `${entry.icon}<span>${entry.label}</span>`;
        grid.appendChild(button);
      });
      HubWidgetRefresh.groupMenu(grid);
      document.querySelector('.add-widgets-section .accordion-content').replaceChildren(adder);
      

      adder.addEventListener('click', event => {
        

        const close = event.target.closest('.widget-adder-close');
        if (close) return;
        

        const categoryButton = event.target.closest('.widget-adder-category');
        if (categoryButton) {
          

          const category = categoryButton.dataset.widgetCategory;
          categoryStrip.querySelectorAll('.widget-adder-category').forEach(button => button.classList.toggle('active', button === categoryButton));
          grid.querySelectorAll('.widget-library-item').forEach(button => { button.hidden = category !== 'All' && button.dataset.widgetCategory !== category; });
          return;
        }
        

        const item = event.target.closest('.widget-library-item[data-content-type]');
        if (!item) return;
        const panelWidth = panel.getBoundingClientRect().width;
        const availableWidth = innerWidth - panelWidth;
        createWidgetAt(item.dataset.contentType, availableWidth > 260 ? panelWidth + availableWidth / 2 : innerWidth / 2, innerHeight / 2);
        if(mobileScreen)setMenu(false);else settingsPinned=true;
      });
      


      return adder;
    }

    

     
    ensureWidgetAdder();

    let viewportResizeFrame = 0;
    

    addEventListener('resize', () => {
      if (viewportResizeFrame) return;
      viewportResizeFrame = requestAnimationFrame(() => {
        viewportResizeFrame = 0;
        updateViewportEnvironment();
        currentWidgets().forEach(widget => {
          if (widget._settingsPopover?.classList.contains('open')) widget._positionSettingsPopover?.();
        });
      });
    });
    updateViewportEnvironment();
    

    addEventListener('focusout',()=>requestAnimationFrame(()=>{if(pendingHubLayoutEvaluation&&!layoutEditingActive())evaluateHubLayoutPolicy(true);}),true);

    

    addEventListener('pointerdown' , event => {
      

      const tray = $('minimizedTray');
      if (tray.classList.contains('open') && !tray.contains(event.target) && !minimizedToggle.contains(event.target)) setMinimizedTray(false);
      currentWidgets().forEach(widget => {
        if (widget._settingsPopover?.contains(event.target) || widget.querySelector('.widget-settings-button')?.contains(event.target)) return;
        closeWidgetSettings(widget);
      });
    }, true);

    

    addEventListener('keydown', event => {
      if(!focusedWidget||event.key!=='Escape'||event.repeat||event.isComposing||event.defaultPrevented)return;
      if(document.querySelector('dialog[open],.widget-settings-popover.open,[popover]:popover-open')||
          event.target.closest?.('input,textarea,select,[contenteditable=true],dialog,#panel,.widget-settings-popover'))return;
      setWidgetFocus(focusedWidget,false);
    });




    

    function openDB() {
      return new Promise((resolve, reject) => {
        

        const request = indexedDB.open('command-hub', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('settings');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    

    async function saveImage(value) {
      

      const db = await openDB();
      try { await new Promise((resolve,reject)=>{
        

        const transaction=db.transaction('settings','readwrite');
        

        const store=transaction.objectStore('settings');
        if(value) store.put(value,'background'); else store.delete('background');
        transaction.oncomplete=resolve;
        transaction.onerror=()=>reject(transaction.error || new Error('Image could not be saved'));
        transaction.onabort=()=>reject(transaction.error || new Error('Image save cancelled'));
      }); document.dispatchEvent(new Event('hub-background-saved')); } finally { db.close(); }
    }

    

    let savedBackgroundImage = null;
    

    let backgroundMode = localStorage.getItem('hub-background-mode') || 'image';
    

    let backgroundStyle = localStorage.getItem('hub-background-style') || 'solid';

    

    function applyColorBackground() {
      

      const primary = localStorage.getItem('hub-bg-color') || '#DA34C0';
      

      const secondary = localStorage.getItem('hub-bg-gradient-color') || '#321A83';
      

      const savedAngle = localStorage.getItem('hub-bg-gradient-angle');
      

      const angle = savedAngle === null ? 135 : Number(savedAngle);
      root.style.setProperty('--bg', primary);
      background.style.backgroundImage = backgroundStyle === 'gradient' ? `linear-gradient(${angle}deg, ${primary}, ${secondary})` : 'none';
      $('bgColor').value = primary;
      $('bgGradientColor').value = secondary;
      $('bgGradientAngle').value = angle;
      $('bgGradientAngleValue').textContent = `${angle}°`;
      $('bgGradientDial').style.setProperty('--dial-angle', `${angle}deg`);
      $('bgGradientDial').setAttribute('aria-valuenow', String(angle));
    }

    

    function applyImageBackground() {
      if (savedBackgroundImage) background.style.backgroundImage = `url(${JSON.stringify(savedBackgroundImage)})`;
      else if (localStorage.getItem('hub-background-image-disabled') === 'true') background.style.backgroundImage = 'none';
      else background.style.backgroundImage = 'none';
    }

    

    function setBackgroundStyle(value, save = true) {
      backgroundStyle = value === 'gradient' ? 'gradient' : 'solid';
      document.querySelectorAll('[data-background-style]').forEach(button => button.classList.toggle('active', button.dataset.backgroundStyle === backgroundStyle));
      document.querySelectorAll('.gradient-background-setting').forEach(setting => setting.hidden = backgroundStyle !== 'gradient');
      if (save) localStorage.setItem('hub-background-style', backgroundStyle);
      if (backgroundMode === 'color') applyColorBackground();
    }

    

    function setBackgroundMode(value, save = true) {
      backgroundMode = savedBackgroundImage ? 'image' : 'color';
      $('backgroundImageControls').hidden = false;
      $('removeBackground').disabled = !savedBackgroundImage;
      $('backgroundColorControls').hidden = backgroundMode !== 'color';
      if (save) localStorage.setItem('hub-background-mode', backgroundMode);
      backgroundMode === 'image' ? applyImageBackground() : applyColorBackground();
    }

    

    async function loadImage() {
      try {
        

        const db = await openDB();
        savedBackgroundImage = await new Promise(resolve => {
          

          const request = db.transaction('settings', 'readonly').objectStore('settings').get('background');
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => resolve(null);
        });
      } catch {
        savedBackgroundImage = null;
      }
      setBackgroundMode(backgroundMode);
      return savedBackgroundImage;
    }

    

    document.querySelectorAll('[data-background-style]').forEach(button => button.onclick = () => setBackgroundStyle(button.dataset.backgroundStyle));
    

    $('bgColor').oninput = event => { setBackgroundColor(event.target.value); if (backgroundMode === 'color') applyColorBackground(); };
    

    $('bgGradientColor').oninput = event => { localStorage.setItem('hub-bg-gradient-color', event.target.value); if (backgroundMode === 'color') applyColorBackground(); };
    

    function setGradientAngle(value) {
      

      const angle = ((Math.round(Number(value) / 5) * 5) % 360 + 360) % 360;
      $('bgGradientAngle').value = angle;
      $('bgGradientAngleValue').textContent = `${angle}°`;
      $('bgGradientDial').style.setProperty('--dial-angle', `${angle}deg`);
      $('bgGradientDial').setAttribute('aria-valuenow', String(angle));
      localStorage.setItem('hub-bg-gradient-angle', String(angle));
      if (backgroundMode === 'color') applyColorBackground();
    }
    

    const gradientDial = $('bgGradientDial');
    

    const angleFromPointer = event => {
      

      const rect = gradientDial.getBoundingClientRect();
      

      const degrees = Math.atan2(event.clientY - (rect.top + rect.height / 2), event.clientX - (rect.left + rect.width / 2)) * 180 / Math.PI + 90;
      setGradientAngle(degrees);
    };
    

    gradientDial.onpointerdown = event => {
      event.preventDefault();
      gradientDial.setPointerCapture(event.pointerId);
      angleFromPointer(event);
      

      gradientDial.onpointermove = angleFromPointer;
      

      const finish = () => { gradientDial.onpointermove = null; gradientDial.onpointerup = null; gradientDial.onpointercancel = null; };
      

      gradientDial.onpointerup = finish;
      

      gradientDial.onpointercancel = finish;
    };
    

    gradientDial.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      

      const direction = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1;
      setGradientAngle(Number($('bgGradientAngle').value) + direction * (event.shiftKey ? 15 : 5));
    };


    

    $('backgroundUpload').onchange = event => {
      

      const file = event.target.files[0];
      if (!file) return;
      

      const reader = new FileReader();
      reader.onload = () => {
        savedBackgroundImage = reader.result;
        localStorage.removeItem('hub-background-image-disabled');
        setBackgroundMode('image');
        saveImage(reader.result).catch(error => $('backgroundStatus').textContent = error.message);
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    };

    

    $('removeBackground').onclick = () => {
      savedBackgroundImage = null;
      localStorage.setItem('hub-background-image-disabled', 'true');
      setBackgroundMode('color');
      saveImage(null).catch(error => $('backgroundStatus').textContent = error.message);
    };

    

    const startupBootStartedAt = performance.now();
    

    const STARTUP_MIN_VISIBLE_MS = 900;
    

    const STARTUP_BACKGROUND_FAILSAFE_MS = 4000;

    

    function finishStartupBoot() {
      

      const loader = $('startupLoader');
      

      const remaining = Math.max(0, STARTUP_MIN_VISIBLE_MS - (performance.now() - startupBootStartedAt));
      setTimeout(() => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          document.body.classList.remove('hub-booting');
          if (!loader) return;
          loader.classList.add('is-exiting');
          loader.setAttribute('aria-hidden', 'true');
          

          loader.addEventListener('transitionend', () => loader.remove(), { once: true });
           
          setTimeout(() => loader.remove(), 700);
        }));
      }, remaining);
    }

    

    async function bootCommandCenter() {
      setBackgroundStyle(backgroundStyle, false);
      if (backgroundMode === 'image') {
        await Promise.race([
          loadImage(),
          new Promise(resolve => setTimeout(resolve, STARTUP_BACKGROUND_FAILSAFE_MS))
        ]);
      } else {
        loadImage();
      }
      setBackgroundMode(backgroundMode, false);
      finishStartupBoot();
    }

    bootCommandCenter();
  

 
 
(() => {
  const key='hub-palette-board-v1', valid=c=>/^#[0-9a-f]{6}$/i.test(c||'');
  const rgb=c=>c.slice(1).match(/../g).map(n=>parseInt(n,16));
  const hex=values=>'#'+values.map(n=>Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0')).join('');
  const mix=(a,b,t)=>hex(rgb(a).map((n,i)=>n+(rgb(b)[i]-n)*t));
  const luminance=c=>rgb(c).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
  let saved;try{saved=JSON.parse(localStorage.getItem(key));}catch{}
  let state={a:valid(saved?.a)?saved.a:$('widgetBg').value,b:valid(saved?.b)?saved.b:$('widgetGradient').value,material:Number.isFinite(saved?.material)?Math.max(0,Math.min(100,saved.material)):65};
  if(state.a.toLowerCase()==='#b6c5bc'&&state.b.toLowerCase()==='#c0bdce'){state.a='#8fd3df';state.b='#eee8b6';}
  if(state.a.toLowerCase()==='#8faac8'&&state.b.toLowerCase()==='#c29bb5'){state.a='#8fd3df';state.b='#eee8b6';}
  if(state.a.toLowerCase()==='#73b4e4'&&state.b.toLowerCase()==='#d8c279'){state.a='#8fd3df';state.b='#eee8b6';}
  if(!localStorage.getItem('hub-palette-before-board'))localStorage.setItem('hub-palette-before-board',JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k=>/^hub-(widget|bg|menu|accent|font)/.test(k)).map(k=>[k,localStorage.getItem(k)]))));
  const history=[];let applying=false,refreshDual=()=>{};
  const snapshot=()=>JSON.stringify({state,controls:Object.fromEntries(widgetControls.map(c=>[c.id,c.value]))});
  function remember(){const value=snapshot();if(history.at(-1)!==value)history.push(value);if(history.length>30)history.shift();}
  function setControl(id,value){const c=$(id);if(!c)return;c.value=value;c.dispatchEvent(new Event('input',{bubbles:true}));}
  function derive(a,b){
    const darkInk='#101426',lightInk='#f5f7fc',light=Math.min(contrast(a,darkInk),contrast(b,darkInk))>=Math.min(contrast(a,lightInk),contrast(b,lightInk)),ink=light?darkInk:lightInk,pole=light?(a==='#94c4ce'&&b==='#d8d1aa'?'#dce2da':'#eeeaff'):'#030612';
    function readable(c){let result=c;for(let n=0;n<40&&contrast(result,ink)<4.7;n++)result=mix(result,pole,.09);return result;}
    const first=readable(a),second=readable(b),middle=mix(first,second,.5);
    return {first,second,ink,menu:mix(middle,pole,.52),header:mix(first,pole,.32),subheader:mix(second,pole,a==='#94c4ce'&&b==='#d8d1aa'?.85:.34),border:mix(middle,ink,.36),shadow:mix(middle,'#000000',.76),accent:mix(b,light?'#071222':'#ffffff',light?.22:.4),inactive:mix(middle,pole,.18),backA:mix(first,pole,.45),backB:mix(second,pole,.4)};
  }
  function apply({material=false}={}){
    applying=true;const p=derive(state.a,state.b);
    $('paletteColorA').value=state.a;$('paletteColorB').value=state.b;
    setMenuColor(p.menu);setMenu2Color(p.subheader);setAccent(p.accent);setAccent2(p.inactive);setFontColor(p.ink);setBackgroundColor(p.backA);
    for(const [id,color] of Object.entries({widgetBg:p.first,widgetGradient:p.second,widgetHeader:p.header,widgetHeader2:p.subheader,widgetBorder:p.border,widgetShadow:p.shadow}))setControl(id,color);
    setControl('bgGradientColor',p.backB);setBackgroundStyle('gradient');
    if(material){const t=state.material/100;setWidgetTheme('fancy');setControl('widgetBgOpacity',Math.round(58+22*t));setControl('widgetGradientOpacity',Math.round(72+28*t));setControl('widgetBlur',Math.round(30*(1-t)));setControl('widgetSaturation',Math.round(115-15*t));setControl('widgetGlossAmount',Math.round(12*(1-t)));setControl('widgetHeaderOpacity',Math.round(88+12*t));}
    root.style.setProperty('--palette-a',state.a);root.style.setProperty('--palette-b',state.b);
    root.style.setProperty('--palette-preview',`linear-gradient(${$('widgetGradientAngle').value}deg,${p.first},${p.second})`);
    document.body.classList.add('palette-linked');
    localStorage.setItem(key,JSON.stringify(state));refreshColorTargetSwatches();
    document.querySelectorAll('[data-board-sync]').forEach(c=>c._sync?.());
    refreshDual();
    let selectedPreset;board.querySelectorAll('.palette-presets button').forEach(button=>{const selected=button.dataset.paletteA===state.a&&button.dataset.paletteB===state.b;button.setAttribute('aria-pressed',String(selected));if(selected)selectedPreset=button;});
    applying=false;
  }
  const content=document.querySelector('.colors-section .style-accordion-content');
  const board=document.createElement('div');board.className='palette-board';
  board.innerHTML='<div class="palette-presets" aria-label="Palette presets"></div>';
  content.prepend(board);board.append(colorLab);
  colorTargets.hidden=true;colorLab.querySelector('.color-picker-main').hidden=true;
  const twin=document.createElement('div');twin.className='palette-twin';colorLab.append(twin);
  const syncPickers=[];
  for(const [id,label] of [['paletteColorA','Color A'],['paletteColorB','Color B']]){
    const column=document.createElement('div');column.className='palette-picker';
    column.innerHTML=`<span class="palette-picker-label">${label}</span><div class="color-wheel" tabindex="0" role="slider" aria-label="${label} hue" aria-valuemin="0" aria-valuemax="359" title="Drag to choose a color. Arrow keys change hue; Shift + arrows change saturation."><span class="color-wheel-cursor"></span></div><label class="palette-light"><span>Light <output></output></span><input type="range" min="0" max="100" aria-label="${label} light"></label><input class="palette-hex" type="text" maxlength="7" spellcheck="false" aria-label="${label} hex">`;
    twin.append(column);const wheel=column.querySelector('.color-wheel'),light=column.querySelector('[type=range]'),text=column.querySelector('[type=text]');
    let h=0,s=0,v=0;
    const sync=()=>{[h,s,v]=hexToHsv($(id).value);const radians=h*Math.PI/180;wheel.style.setProperty('--picker-x',(50+Math.sin(radians)*s/2)+'%');wheel.style.setProperty('--picker-y',(50-Math.cos(radians)*s/2)+'%');wheel.style.setProperty('--picker-value',v/100);wheel.setAttribute('aria-valuenow',Math.round(h)%360);wheel.setAttribute('aria-valuetext',`${Math.round(h)} degrees, ${Math.round(s)}% saturation`);light.value=Math.round(v);light.style.setProperty('--active-picker-color',hsvToHex(h,s,100));column.querySelector('output').textContent=Math.round(v)+'%';text.value=$(id).value.toUpperCase();};
    const commit=()=>setControl(id,hsvToHex(h,s,v));
    const point=e=>{const r=wheel.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;h=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;s=Math.min(100,Math.hypot(dx,dy)/(r.width/2)*100);commit();};
    wheel.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();wheel.focus();wheel.setPointerCapture(e.pointerId);point(e);wheel.onpointermove=point;const stop=()=>{wheel.onpointermove=null;wheel.onpointerup=null;wheel.onpointercancel=null;};wheel.onpointerup=stop;wheel.onpointercancel=stop;};
    wheel.onkeydown=e=>{const direction={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(!direction)return;e.preventDefault();remember();if(e.shiftKey)s=Math.max(0,Math.min(100,s+direction));else h=(h+direction+360)%360;commit();};
    light.oninput=()=>{v=Number(light.value);commit();};light.onkeydown=e=>{if(e.key.startsWith('Arrow'))remember();};
    text.onfocus=remember;text.onchange=()=>{const value=normalizeHex(text.value);if(value)setControl(id,value);else sync();};
    syncPickers.push(sync);sync();
  }
  refreshDual=()=>syncPickers.forEach(sync=>sync());
  const dials=document.createElement('div');dials.className='palette-main-dials';board.append(dials);
  const angleSetting=$('widgetGradientDial').closest('.setting');angleSetting.classList.add('palette-angle');angleSetting.querySelector('span').textContent='Direction';dials.append(angleSetting);
  const materialSetting=document.createElement('label');materialSetting.className='setting palette-material';materialSetting.innerHTML='<span>Finish</span><span class="range-control"><input id="paletteMaterial" type="range" min="0" max="100" value="65" aria-label="Surface: frosted to solid"><span class="range-value"></span></span>';dials.append(materialSetting);
  const advanced=document.createElement('div');advanced.className='palette-fine';advanced.innerHTML='<div class="palette-fine-body"></div>';content.append(advanced);
  const fine=advanced.firstElementChild;
  [...content.children].filter(el=>el.matches('.style-subsection-accordion,#colorRenderingSettings')).forEach(el=>{if(el.tagName==='DETAILS')el.open=false;fine.append(el);});
   
  const surface=$('widgetBgOpacity').closest('details'),glass=$('widgetBlur').closest('details');
  surface.querySelector('summary').textContent='Glass';
  [...glass.querySelector('.style-subsection-content').children].forEach(el=>surface.querySelector('.style-subsection-content').append(el));glass.remove();
   
  document.querySelectorAll('label.setting input[type=color]').forEach(c=>{if(!c.id.startsWith('palette'))c.closest('label').hidden=true;});
  $('widgetThemeToggle').closest('.setting').hidden=true;
  function knob(input,label){
    const host=input.parentElement,wrap=document.createElement('div');wrap.className='board-knob';wrap.dataset.boardSync='';
    const unit=input.dataset.unit||'',min=Number(input.min),max=Number(input.max),step=Number(input.step)||1;
    wrap.innerHTML=`<div class="board-knob-dial" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" title="Drag up or down. Hold Shift for fine adjustments."><span></span></div><div class="board-knob-value"><button type="button" aria-label="Decrease ${label}">−</button><input type="number" min="${min}" max="${max}" step="${step}" aria-label="${label} exact value"><button type="button" aria-label="Increase ${label}">+</button></div><small>${unit||' '}</small>`;
    host.append(wrap);input.hidden=true;host.querySelector('.range-value')?.setAttribute('hidden','');
    const dial=wrap.querySelector('[role=slider]'),number=wrap.querySelector('input');
    const sync=()=>{const v=Number(input.value);number.value=v;dial.style.setProperty('--knob-angle',(-135+270*(v-min)/(max-min))+'deg');dial.setAttribute('aria-valuenow',v);dial.setAttribute('aria-valuetext',v+unit);};wrap._sync=sync;input.addEventListener('input',sync);
    const update=v=>{input.value=Math.min(max,Math.max(min,Math.round(v/step)*step));input.dispatchEvent(new Event('input',{bubbles:true}));sync();};
    wrap.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{remember();update(Number(input.value)+(i?step:-step));});
    number.onchange=()=>{if(number.value===''||!Number.isFinite(number.valueAsNumber)){sync();return;}remember();update(number.valueAsNumber);};
    dial.onkeydown=e=>{const delta={ArrowUp:step,ArrowRight:step,ArrowDown:-step,ArrowLeft:-step,PageUp:step*10,PageDown:-step*10}[e.key];if(delta!==undefined||['Home','End'].includes(e.key)){e.preventDefault();remember();update(e.key==='Home'?min:e.key==='End'?max:Number(input.value)+delta);}};
    dial.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();remember();dial.focus();dial.setPointerCapture(e.pointerId);let y=e.clientY,value=Number(input.value);dial.onpointermove=event=>{value+=(y-event.clientY)*(event.shiftKey?step*.15:(max-min)/180);y=event.clientY;value=Math.max(min,Math.min(max,value));update(value);};const stop=()=>{dial.onpointermove=null;dial.onpointerup=null;dial.onpointercancel=null;};dial.onpointerup=stop;dial.onpointercancel=stop;};sync();
  }
  function precisionSlider(input,label){
    const value=document.createElement('input');value.type='number';value.className='setting-exact';value.min=input.min;value.max=input.max;value.step=input.step||'1';value.value=input.value;value.setAttribute('aria-label',label+' exact value');
    input.parentElement.querySelector('.range-value')?.setAttribute('hidden','');
    input.parentElement.append(value);
    input.addEventListener('input',()=>value.value=input.value);
    value.onchange=()=>{if(!Number.isFinite(value.valueAsNumber))return;remember();setControl(input.id,Math.min(Number(input.max),Math.max(Number(input.min),value.valueAsNumber)));};
  }
  $('paletteMaterial').value=state.material;
  $('paletteMaterial').addEventListener('input',e=>{state.material=Number(e.target.value);apply({material:true});});
  knob($('paletteMaterial'),'Finish');
  fine.querySelectorAll('input[type=range]').forEach(input=>{const label=(input.closest('.setting')?.querySelector('span')?.textContent||input.id).trim();if(input.id==='widgetGradientOpacity')input.closest('.setting').querySelector('span').textContent='Gradient';if(['widgetBlur','widgetSaturation','widgetGlossAmount','widgetShadowBlur','widgetShadowSpread','widgetShadowX','widgetShadowY','widgetRadius','widgetBorderWidth'].includes(input.id))knob(input,label);else precisionSlider(input,label);});
  colorLab.addEventListener('pointerdown',remember,true);colorHex.addEventListener('focus',remember);colorValue.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow'))remember();});
  angleSetting.addEventListener('pointerdown',remember,true);angleSetting.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow'))remember();},true);
  for(const [id,field] of [['paletteColorA','a'],['paletteColorB','b']])$(id).addEventListener('input',e=>{if(applying)return;state[field]=e.target.value;apply();});
  $('widgetGradientAngle').addEventListener('input',()=>{root.style.setProperty('--palette-preview',`linear-gradient(${$('widgetGradientAngle').value}deg,${$('widgetBg').value},${$('widgetGradient').value})`);setGradientAngle(Number($('widgetGradientAngle').value));});
  $('resetWidget').onclick=()=>{remember();for(const control of widgetControls)setControl(control.id,control.defaultValue);state={a:'#167a87',b:'#3e68b4',material:65};apply({material:true});$('paletteMaterial').value=state.material;document.querySelectorAll('[data-board-sync]').forEach(c=>c._sync?.());syncColorLabFromInput(activeColorInput);};
   
  const presetMood={Forest:'Lush alpine air',Dusk:'Lavender horizon',Seafoam:'Airy sea glass','Blue Hour':'Electric twilight','Cloud Nine':'Floating pastel clouds',Tide:'Vivid blue & green',Glacier:'Ice blue & frost',Desert:'Terracotta & warm sand',Lagoon:'Turquoise & royal blue',Aurora:'Lime light & violet sky',Ember:'Tangerine & crimson',Daylight:'Soft aqua & pale sunshine',Midnight:'Almost-black midnight sky',Orchid:'Electric violet & hot pink',Solar:'Sunshine yellow & orange',Cherry:'Scarlet & bright blush',Chocolate:'Deep cocoa & plum glass',Slate:'Cool polished mist',Cobalt:'Pure electric blue',Royal:'Lavender & golden light',Onyx:'Graphite & black glass',Pearl:'Luminous peach & ivory',Rosewood:'Wine & copper rose',Copper:'Warm metal & ocean',Candy:'Bubblegum pink & aqua',Lava:'Molten orange & charcoal',Plum:'Aubergine & velvet purple',Sunset:'Coral & lilac horizon'};
  const presetFinish={
    Forest:[66,170,29,8,20,19,20,3],Dusk:[54,170,37,9,22,19,24,4],Seafoam:[48,170,32,6,14,18,26,3],
    'Blue Hour':[62,170,37,9,25,19,22,4],'Cloud Nine':[48,170,38,5,13,14,28,2],Tide:[50,170,30,8,21,22,22,4],Glacier:[48,170,40,5,12,26,28,4],Desert:[84,170,21,6,17,16,18,2],
    Lagoon:[56,170,27,8,21,22,20,4],Aurora:[48,170,38,10,26,27,24,4],Ember:[74,170,26,7,23,20,18,4],
    Daylight:[55,170,19,3,8,13,24,0],Midnight:[88,170,48,12,42,12,18,1],Orchid:[60,170,35,10,27,24,22,4],
    Solar:[82,170,19,5,14,16,16,3],Cherry:[68,170,30,8,22,21,22,4],Chocolate:[8,115,28,10,32,28,18,11],
    Slate:[82,170,19,5,18,26,16,2],Cobalt:[80,170,34,9,29,18,16,4],Royal:[70,170,29,8,18,24,22,4],
    Onyx:[88,170,26,6,39,13,12,2],Pearl:[58,170,35,5,11,14,28,4],Rosewood:[78,170,29,8,25,18,20,3],
    Copper:[76,170,22,6,21,22,18,3],Candy:[48,170,34,8,17,26,26,4],Lava:[88,170,38,10,34,14,16,4],
    Plum:[86,170,35,9,30,16,24,3],Sunset:[52,170,32,6,18,21,24,4]
  };
  const curatedPresets={"Midnight":{"name":"Midnight","state":{"a":"#030610","b":"#0b1024","material":96},"controls":{"widgetBg":"#030610","widgetGradient":"#0b1024","widgetGradientOpacity":"99","widgetGradientAngle":"170","widgetBgOpacity":"79","widgetBlur":"1","widgetSaturation":"101","widgetGlossAmount":"1","widgetShadow":"#020306","widgetShadowOpacity":"65","widgetShadowX":"0","widgetShadowY":"18","widgetShadowBlur":"60","widgetShadowSpread":"-5","widgetHeader":"#030611","widgetHeader2":"#080d1e","widgetHeaderOpacity":"97","widgetBorder":"#5d606b","widgetRadius":"18","widgetBorderOpacity":"10","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Frosted Glass":{"name":"Frosted Glass","state":{"a":"#214f70","b":"#48828c","material":100},"controls":{"widgetBg":"#214f70","widgetGradient":"#3c6d77","widgetGradientOpacity":"0","widgetGradientAngle":"115","widgetBgOpacity":"80","widgetBlur":"0","widgetSaturation":"100","widgetGlossAmount":"0","widgetShadow":"#0b171c","widgetShadowOpacity":"32","widgetShadowX":"0","widgetShadowY":"10","widgetShadowBlur":"28","widgetShadowSpread":"-5","widgetHeader":"#173852","widgetHeader2":"#294a55","widgetHeaderOpacity":"100","widgetBorder":"#7695a5","widgetRadius":"18","widgetBorderOpacity":"28","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Candy":{"name":"Candy","state":{"a":"#a51cc2","b":"#419b9c","material":89},"controls":{"widgetBg":"#bc5dd5","widgetGradient":"#419b9c","widgetGradientOpacity":"97","widgetGradientAngle":"135","widgetBgOpacity":"78","widgetBlur":"3","widgetSaturation":"102","widgetGlossAmount":"1","widgetShadow":"#1e1e2c","widgetShadowOpacity":"64","widgetShadowX":"33","widgetShadowY":"27","widgetShadowBlur":"14","widgetShadowSpread":"-22","widgetHeader":"#cc8ae2","widgetHeader2":"#7cb6be","widgetHeaderOpacity":"99","widgetBorder":"#575784","widgetRadius":"26","widgetBorderOpacity":"32","widgetBorderWidth":"0.75"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Candy 2":{"name":"Candy 2","state":{"a":"#483fff","b":"#48ffa0","material":96},"controls":{"widgetBg":"#7c75ff","widgetGradient":"#48ffa0","widgetGradientOpacity":"99","widgetGradientAngle":"170","widgetBgOpacity":"79","widgetBlur":"1","widgetSaturation":"101","widgetGlossAmount":"0","widgetShadow":"#182d32","widgetShadowOpacity":"36","widgetShadowX":"0","widgetShadowY":"11","widgetShadowBlur":"32","widgetShadowSpread":"-5","widgetHeader":"#a09aff","widgetHeader2":"#80f8c0","widgetHeaderOpacity":"100","widgetBorder":"#447e93","widgetRadius":"18","widgetBorderOpacity":"25","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Lava":{"name":"Lava","state":{"a":"#ff001c","b":"#57120a","material":100},"controls":{"widgetBg":"#d3011a","widgetGradient":"#57120a","widgetGradientOpacity":"80","widgetGradientAngle":"170","widgetBgOpacity":"80","widgetBlur":"0","widgetSaturation":"100","widgetGlossAmount":"0","widgetShadow":"#240204","widgetShadowOpacity":"52","widgetShadowX":"0","widgetShadowY":"16","widgetShadowBlur":"48","widgetShadowSpread":"-5","widgetHeader":"#900317","widgetHeader2":"#3a0e0d","widgetHeaderOpacity":"100","widgetBorder":"#b85f66","widgetRadius":"16","widgetBorderOpacity":"18","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Lagoon":{"name":"Lagoon","state":{"a":"#19aeff","b":"#040e59","material":91},"controls":{"widgetBg":"#116fa6","widgetGradient":"#040e59","widgetGradientOpacity":"100","widgetGradientAngle":"170","widgetBgOpacity":"78","widgetBlur":"3","widgetSaturation":"101","widgetGlossAmount":"1","widgetShadow":"#030f1f","widgetShadowOpacity":"40","widgetShadowX":"0","widgetShadowY":"16","widgetShadowBlur":"48","widgetShadowSpread":"-5","widgetHeader":"#0d4d77","widgetHeader2":"#040b41","widgetHeaderOpacity":"99","widgetBorder":"#5f81ad","widgetRadius":"24","widgetBorderOpacity":"34","widgetBorderWidth":"0.75"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Forest":{"name":"Forest","state":{"a":"#053632","b":"#165f63","material":25},"controls":{"widgetBg":"#053632","widgetGradient":"#165f63","widgetGradientOpacity":"79","widgetGradientAngle":"170","widgetBgOpacity":"64","widgetBlur":"23","widgetSaturation":"111","widgetGlossAmount":"9","widgetShadow":"#031212","widgetShadowOpacity":"23","widgetShadowX":"9","widgetShadowY":"12","widgetShadowBlur":"9","widgetShadowSpread":"-5","widgetHeader":"#042728","widgetHeader2":"#104147","widgetHeaderOpacity":"91","widgetBorder":"#61898b","widgetRadius":"20","widgetBorderOpacity":"24","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Tide":{"name":"Tide","state":{"a":"#16a19b","b":"#4b6950","material":45},"controls":{"widgetBg":"#16a19b","widgetGradient":"#738a7b","widgetGradientOpacity":"67","widgetGradientAngle":"165","widgetBgOpacity":"68","widgetBlur":"17","widgetSaturation":"108","widgetGlossAmount":"7","widgetShadow":"#112421","widgetShadowOpacity":"44","widgetShadowX":"0","widgetShadowY":"14","widgetShadowBlur":"42","widgetShadowSpread":"-5","widgetHeader":"#5bb8bb","widgetHeader2":"#9daba8","widgetHeaderOpacity":"93","widgetBorder":"#326767","widgetRadius":"16","widgetBorderOpacity":"22","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Desert":{"name":"Desert","state":{"a":"#a65d36","b":"#82611e","material":0},"controls":{"widgetBg":"#975533","widgetGradient":"#82611e","widgetGradientOpacity":"25","widgetGradientAngle":"170","widgetBgOpacity":"58","widgetBlur":"30","widgetSaturation":"115","widgetGlossAmount":"12","widgetShadow":"#22160a","widgetShadowOpacity":"71","widgetShadowX":"4","widgetShadowY":"7","widgetShadowBlur":"4","widgetShadowSpread":"-5","widgetHeader":"#683c28","widgetHeader2":"#57421a","widgetHeaderOpacity":"88","widgetBorder":"#b29375","widgetRadius":"0","widgetBorderOpacity":"20","widgetBorderWidth":"2.75"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"}},"Leather":{"name":"Leather","state":{"a":"#7d6b11","b":"#6b3624","material":65},"controls":{"widgetBg":"#7d6b11","widgetGradient":"#6b3624","widgetGradientOpacity":"90","widgetGradientAngle":"170","widgetBgOpacity":"72","widgetBlur":"11","widgetSaturation":"105","widgetGlossAmount":"4","widgetShadow":"#1c1306","widgetShadowOpacity":"16","widgetShadowX":"0","widgetShadowY":"6","widgetShadowBlur":"24","widgetShadowSpread":"-5","widgetHeader":"#564b11","widgetHeader2":"#48261e","widgetHeaderOpacity":"96","widgetBorder":"#a28d6c","widgetRadius":"18","widgetBorderOpacity":"19","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"},"appearance":{"version":1,"settings":{"hub-palette-board-v1":"{\"a\":\"#7d6b11\",\"b\":\"#6b3624\",\"material\":65}","hub-bg-color":"#463e11","hub-menu-color":"#392a16","hub-accent":"#a6867c","hub-menu-2-color":"#48261e","hub-accent-2":"#604419","hub-font-family":"Manrope, 'Segoe UI', sans-serif","hub-font-color":"#f5f7fc","hub-font-size":"100","hub-list-density":"standard","hub-parallax":"true","hub-parallax-speed":"6","hub-widget-theme":"fancy","hub-background-mode":"image","hub-background-style":"gradient","hub-bg-gradient-color":"#41231d","hub-bg-gradient-angle":"170","hub-background-image-disabled":null,"hub-widgetGradientAngle":"170","hub-widgetGradientOpacity":"90","hub-widgetBgOpacity":"72","hub-widgetBlur":"11","hub-widgetSaturation":"105","hub-widgetGlossAmount":"4","hub-widgetShadow":"#1c1306","hub-widgetShadowOpacity":"16","hub-widgetShadowX":"0","hub-widgetShadowY":"6","hub-widgetShadowBlur":"24","hub-widgetShadowSpread":"-5","hub-widgetHeader":"#564b11","hub-widgetHeader2":"#48261e","hub-widgetHeaderOpacity":"96","hub-widgetBorder":"#a28d6c","hub-widgetRadius":"18","hub-widgetBorderOpacity":"19","hub-widgetBorderWidth":"1","hub-widgetBg":"#7d6b11","hub-widgetGradient":"#6b3624"},"background":"assets/images/theme-background-ffc4f154c05f.jpg"}},"Mint":{"name":"Mint","state":{"a":"#aaab9f","b":"#5a8217","material":0},"controls":{"widgetBg":"#aaab9f","widgetGradient":"#73943f","widgetGradientOpacity":"72","widgetGradientAngle":"170","widgetBgOpacity":"58","widgetBlur":"30","widgetSaturation":"115","widgetGlossAmount":"12","widgetShadow":"#22261b","widgetShadowOpacity":"16","widgetShadowX":"0","widgetShadowY":"6","widgetShadowBlur":"24","widgetShadowSpread":"-5","widgetHeader":"#c0bfbe","widgetHeader2":"#9db180","widgetHeaderOpacity":"88","widgetBorder":"#616e55","widgetRadius":"18","widgetBorderOpacity":"19","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"},"appearance":{"version":1,"settings":{"hub-palette-board-v1":"{\"a\":\"#aaab9f\",\"b\":\"#5a8217\",\"material\":0}","hub-bg-color":"#c9c7ca","hub-menu-color":"#c0c6ba","hub-accent":"#486919","hub-menu-2-color":"#9db180","hub-accent-2":"#a0ad89","hub-font-family":"Manrope, 'Segoe UI', sans-serif","hub-font-color":"#101426","hub-font-size":"100","hub-list-density":"standard","hub-parallax":"true","hub-parallax-speed":"6","hub-widget-theme":"fancy","hub-background-mode":"image","hub-background-style":"gradient","hub-bg-gradient-color":"#a4b68c","hub-bg-gradient-angle":"170","hub-background-image-disabled":null,"hub-widgetGradientAngle":"170","hub-widgetGradientOpacity":"72","hub-widgetBgOpacity":"58","hub-widgetBlur":"30","hub-widgetSaturation":"115","hub-widgetGlossAmount":"12","hub-widgetShadow":"#22261b","hub-widgetShadowOpacity":"16","hub-widgetShadowX":"0","hub-widgetShadowY":"6","hub-widgetShadowBlur":"24","hub-widgetShadowSpread":"-5","hub-widgetHeader":"#c0bfbe","hub-widgetHeader2":"#9db180","hub-widgetHeaderOpacity":"88","hub-widgetBorder":"#616e55","hub-widgetRadius":"18","hub-widgetBorderOpacity":"19","hub-widgetBorderWidth":"1","hub-widgetBg":"#aaab9f","hub-widgetGradient":"#73943f"},"background":"assets/images/theme-background-ffc4f154c05f.jpg"}},"Chocolate":{"name":"Chocolate","includeBackground":false,"state":{"a":"#351f3b","b":"#160b1c","material":8},"controls":{"widgetBg":"#351f3b","widgetGradient":"#160b1c","widgetGradientOpacity":"74","widgetGradientAngle":"115","widgetBgOpacity":"59","widgetBlur":"28","widgetSaturation":"114","widgetGlossAmount":"11","widgetShadow":"#09050b","widgetShadowOpacity":"32","widgetShadowX":"0","widgetShadowY":"10","widgetShadowBlur":"28","widgetShadowSpread":"-5","widgetHeader":"#25172e","widgetHeader2":"#100919","widgetHeaderOpacity":"89","widgetBorder":"#716677","widgetRadius":"18","widgetBorderOpacity":"28","widgetBorderWidth":"1"},"typography":{"family":"Manrope, 'Segoe UI', sans-serif","size":"100","density":"standard"},"appearance":{"version":1,"settings":{"hub-palette-board-v1":"{\"a\":\"#351f3b\",\"b\":\"#160b1c\",\"material\":8}","hub-bg-color":"#1f1429","hub-menu-color":"#140d1e","hub-accent":"#736d77","hub-menu-2-color":"#100919","hub-accent-2":"#201227","hub-font-family":"Manrope, 'Segoe UI', sans-serif","hub-font-color":"#f5f7fc","hub-font-size":"100","hub-list-density":"standard","hub-parallax":"true","hub-parallax-speed":"6","hub-widget-theme":"fancy","hub-background-mode":"image","hub-background-style":"gradient","hub-bg-gradient-color":"#0e0918","hub-bg-gradient-angle":"115","hub-background-image-disabled":null,"hub-widgetBg":"#351f3b","hub-widgetGradient":"#160b1c","hub-widgetGradientAngle":"115","hub-widgetGradientOpacity":"74","hub-widgetBgOpacity":"59","hub-widgetBlur":"28","hub-widgetSaturation":"114","hub-widgetGlossAmount":"11","hub-widgetShadow":"#09050b","hub-widgetShadowOpacity":"32","hub-widgetShadowX":"0","hub-widgetShadowY":"10","hub-widgetShadowBlur":"28","hub-widgetShadowSpread":"-5","hub-widgetHeader":"#25172e","hub-widgetHeader2":"#100919","hub-widgetHeaderOpacity":"89","hub-widgetBorder":"#716677","hub-widgetRadius":"18","hub-widgetBorderOpacity":"28","hub-widgetBorderWidth":"1"},"background":null}}};
  function applyPreset(name,a,b){
    if(curatedPresets[name]){applySavedTheme(curatedPresets[name]);return;}
    remember();const [material,angle,blur,y,opacity,border,radius,gloss]=presetFinish[name];state.a=a;state.b=b;state.material=material;
    apply({material:true});
    for(const [id,value] of Object.entries({widgetGradientAngle:angle,widgetShadowBlur:blur,widgetShadowX:0,widgetShadowY:y,widgetShadowOpacity:opacity,widgetShadowSpread:name==='Daylight'?-8:-5,widgetBorderWidth:material<50?.75:1,widgetBorderOpacity:border,widgetRadius:radius,widgetGlossAmount:gloss,widgetHeaderOpacity:Math.round(84+material*.14)}))setControl(id,value);
    $('paletteMaterial').value=material;document.querySelectorAll('[data-board-sync]').forEach(control=>control._sync?.());syncColorLabFromInput(activeColorInput);
  }
  for(const [name,a,b] of [["Lagoon","#19aeff","#040e59"],['Aurora','#9cae67','#937cae'],['Ember','#c47e50','#a94e60'],['Daylight','#94c4ce','#d8d1aa'],["Midnight","#030610","#0b1024"],['Orchid','#8764ad','#ba729e'],['Cherry','#b95f71','#d1a0ac'],["Chocolate","#351f3b","#160b1c"],['Slate','#465f87','#5b929e'],['Cobalt','#34579d','#448db5'],['Royal','#a28cba','#d2bd80'],['Onyx','#101114','#292b30'],['Pearl','#ded2c3','#cdbfc9'],['Rosewood','#6b193f','#b75d54'],['Copper','#ad765c','#48828c'],["Candy","#a51cc2","#419b9c"],["Lava","#ff001c","#57120a"],['Plum','#2d103d','#713773'],['Sunset','#c99481','#a89dbf'],["Forest","#053632","#165f63"],['Dusk','#4b60ab','#ac749c'],['Seafoam','#4d9faa','#83b59e'],['Blue Hour','#305fae','#8b61ad'],['Cloud Nine','#93afd0','#bd9cc9'],["Tide","#16a19b","#4b6950"],['Glacier','#9ac5d4','#c4ccda'],["Desert","#a65d36","#82611e"],["Frosted Glass","#214f70","#48828c"],["Leather","#7d6b11","#6b3624"],["Mint","#aaab9f","#5a8217"]]){const button=document.createElement('button');button.type='button';button.textContent=name;button.title=name+' · '+(presetMood[name]||'Custom studio preset');button.dataset.presetName=name;button.dataset.paletteA=a;button.dataset.paletteB=b;button.dataset.originalA=a;button.dataset.originalB=b;button.setAttribute('aria-pressed','false');button.style.setProperty('--preset',`linear-gradient(125deg,${a},${b})`);button.onclick=()=>{selectTheme({kind:'default',name});const replacement=presetReplacement(name);if(replacement)applySavedTheme(replacement);else applyPreset(name,a,b);};board.querySelector('.palette-presets').append(button);}

  const customColors=document.createElement('details');customColors.className='settings-accordion custom-colors-section';
  customColors.innerHTML='<summary>Colors</summary><div class="accordion-content palette-custom-body"></div>';
  document.querySelector('.colors-section').after(customColors);
  const customBody=customColors.lastElementChild;
  const colorGroup=document.createElement('details');colorGroup.className='style-subsection-accordion color-basic-group';colorGroup.open=true;colorGroup.innerHTML='<summary>Palette</summary><div class="style-subsection-content"></div>';colorGroup.lastElementChild.append(board.querySelector('.palette-tools'),colorLab,dials);customBody.append(colorGroup,advanced);


  const customKey='hub-custom-themes-v1';let customThemes=[];
  const overridesKey='hub-default-theme-overrides-v1';let overrides={};
  try{const value=JSON.parse(localStorage.getItem(overridesKey)||'{}');if(value&&typeof value==='object')for(const [name,theme] of Object.entries(value))if(theme===null||validTheme(theme))overrides[name]=theme;}catch{}
  function validTheme(t){return t&&typeof t.name==='string'&&valid(t.state?.a)&&valid(t.state?.b)&&t.controls&&typeof t.controls==='object';}
  try{const stored=JSON.parse(localStorage.getItem(customKey)||'[]');if(Array.isArray(stored))customThemes=stored.filter(validTheme).slice(0,100);}catch{}
  const mine=document.createElement('details');mine.className='palette-my-themes';mine.open=true;
  mine.innerHTML='<summary>My Themes</summary><div class="palette-custom-body"><form class="palette-theme-save"><input type="text" aria-label="Custom theme name" maxlength="60" placeholder="Theme name" required><button type="submit">Save</button></form><label class="theme-background-option"><input type="checkbox" data-save-background checked> Include background image</label><div class="palette-saved-themes"></div><p role="status" class="palette-theme-status"></p></div>';
  board.append(mine);const themeStatus=mine.querySelector('[role=status]');
  function storeThemes(next){try{localStorage.setItem(customKey,JSON.stringify(next));customThemes=next;return true;}catch{themeStatus.textContent='Browser storage is full. Export your themes before freeing space; this change was not saved.';return false;}}
  async function captureTheme(name,id=crypto.randomUUID(),includeBackground=true){const appearance=await HubAppearance.capture();if(!includeBackground)appearance.background=null;return {id,name,includeBackground,...JSON.parse(snapshot()),typography:{family:$('fontFamily').value,size:$('fontSize').value,density:localStorage.getItem('hub-list-density')||'standard'},appearance};}
  async function applySavedTheme(theme){try{remember();const appearance=theme.appearance?HubAppearance.validate(theme.appearance):null;state={...theme.state};apply();if(theme.typography){setFontFamily(theme.typography.family);setFontSize(theme.typography.size);setListDensity(theme.typography.density);}for(const c of widgetControls)if(Object.hasOwn(theme.controls,c.id))setControl(c.id,theme.controls[c.id]);$('paletteMaterial').value=state.material;document.querySelectorAll('[data-board-sync]').forEach(c=>c._sync?.());syncColorLabFromInput(activeColorInput);
if(appearance){
 const settings=appearance.settings;
 for(const [key,setter] of Object.entries({'hub-menu-color':setMenuColor,'hub-menu-2-color':setMenu2Color,'hub-accent':setAccent,'hub-accent-2':setAccent2,'hub-font-color':setFontColor,'hub-bg-color':setBackgroundColor,'hub-bg-gradient-angle':setGradientAngle,'hub-parallax-speed':setParallaxSpeed})){if(settings[key]!=null)setter(settings[key]);}
 if(settings['hub-bg-gradient-color'])setControl('bgGradientColor',settings['hub-bg-gradient-color']);
 if(theme.includeBackground!==false){await saveImage(appearance.background);savedBackgroundImage=appearance.background;}
 if(settings['hub-parallax']!=null){parallax=settings['hub-parallax']==='true';updateParallax();}
 setBackgroundStyle(settings['hub-background-style']||'solid');setBackgroundMode(settings['hub-background-mode']||'image');
}
themeStatus.textContent=theme.name+' applied.';}catch(error){themeStatus.textContent='Could not load theme: '+error.message;}}
   
   
  function themeTone(theme){
    const ink=theme.appearance?.settings?.['hub-font-color'];
    const {a,b}=theme.state;
    return luminance(valid(ink)?ink:derive(a,b).ink)>.179?'Dark':'Light';
  }
  function groupSwatches(container,items){
    const groups=[];
    for(const tone of ['Light','Dark']){
      const matches=items.filter(item=>item.tone===tone);
      if(!matches.length)continue;
      const group=document.createElement('div'),heading=document.createElement('strong'),swatches=document.createElement('div');
      group.className='palette-tone';
      group.setAttribute('role','group');
      group.setAttribute('aria-label',tone+' themes');
      heading.textContent=tone;
      swatches.append(...matches.map(item=>item.node));
      group.append(heading,swatches);
      groups.push(group);
    }
    container.replaceChildren(...groups);
  }
  function presetReplacement(name){
    return Object.hasOwn(overrides,name)?overrides[name]:customThemes.find(t=>t.name.trim().toLowerCase()==='new '+name.toLowerCase());
  }
  function renderThemes(){
    syncOverrides();
    const list=mine.querySelector('.palette-saved-themes'),items=[];
    for(const theme of customThemes){
      const row=document.createElement('div');row.className='palette-saved-theme';const choose=document.createElement('button');choose.type='button';choose.className='palette-saved-choice';choose.dataset.themeId=theme.id;choose.textContent=theme.name;choose.setAttribute('aria-pressed',String(selectedTheme?.kind==='custom'&&selectedTheme.id===theme.id));choose.style.setProperty('--preset',`linear-gradient(125deg,${theme.state.a},${theme.state.b})`);choose.onclick=()=>{selectTheme({kind:'custom',id:theme.id});applySavedTheme(theme);};const actions=document.createElement('details');actions.innerHTML='<summary aria-label="Theme actions">•••</summary>';const rename=document.createElement('button');rename.type='button';rename.textContent='Rename';rename.setAttribute('aria-label','Rename '+theme.name);rename.onclick=()=>{const name=prompt('Rename theme',theme.name)?.trim().slice(0,60);if(name&&storeThemes(customThemes.map(t=>t.id===theme.id?{...t,name}:t)))renderThemes();};const update=document.createElement('button');update.type='button';update.textContent='Update';update.title='Save current colors, styling, and background to this theme';update.onclick=async()=>{try{const next=await captureTheme(theme.name,theme.id,document.querySelector('[data-save-background]').checked);if(storeThemes(customThemes.map(t=>t.id===theme.id?next:t))){renderThemes();themeStatus.textContent=theme.name+' updated with the current background.';}}catch(e){themeStatus.textContent=e.message;}};const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.setAttribute('aria-label','Delete '+theme.name);remove.onclick=()=>{if(!confirm('Delete theme "'+theme.name+'"? Your current appearance will stay unchanged.'))return;if(storeThemes(customThemes.filter(t=>t.id!==theme.id))){renderThemes();themeStatus.textContent=theme.name+' deleted.';}};const actionList=document.createElement('div');actionList.className='palette-theme-actions';actionList.append(rename,update,remove);actions.append(actionList);row.append(choose,actions);items.push({node:row,tone:themeTone(theme)});
    }
    groupSwatches(list,items);
    syncSelection();
  }
  mine.querySelector('form').onsubmit=async e=>{e.preventDefault();const input=document.querySelector('.palette-theme-save input'),name=input.value.trim();if(!name)return;if(customThemes.length>=100){themeStatus.textContent='You have reached 100 saved themes.';return;}try{const theme=await captureTheme(name,undefined,document.querySelector('[data-save-background]').checked);if(storeThemes([...customThemes,theme])){input.value='';selectTheme({kind:'custom',id:theme.id});renderThemes();themeStatus.textContent=name+(theme.includeBackground?' and its background':'')+' saved on this browser.';}}catch(err){themeStatus.textContent='Theme not saved: '+err.message;}};
  const overrideMenu=document.createElement('div');overrideMenu.className='palette-overrides';
  overrideMenu.innerHTML='<span class="palette-override-label">Current theme <strong data-current-theme></strong></span><label class="theme-background-option"><input type="checkbox" data-overwrite-background> Include background image</label><div class="palette-override-controls"><button type="button" data-replace-preset>Overwrite current theme</button><button type="button" data-reset-preset>Reset</button></div><p role="status"></p>';

  const presetGroup=document.createElement('details');presetGroup.className='palette-default-themes';presetGroup.open=true;presetGroup.innerHTML='<summary>Default Themes</summary>';
  board.prepend(presetGroup);presetGroup.append(board.querySelector('.palette-presets'));customBody.append(overrideMenu);
  const backgroundSection=document.querySelector('.background-section');backgroundSection.classList.remove('settings-accordion');backgroundSection.classList.add('style-subsection-accordion');backgroundSection.open=true;board.prepend(backgroundSection);
  mine.addEventListener('pointerdown',event=>{const chosen=event.target.closest('.palette-saved-theme details');mine.querySelectorAll('.palette-saved-theme details[open]').forEach(menu=>{if(menu!==chosen)menu.open=false;});});
  document.addEventListener('pointerdown',event=>{mine.querySelectorAll('.palette-saved-theme details[open]').forEach(menu=>{if(!menu.contains(event.target))menu.open=false;});});
  document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;mine.querySelectorAll('.palette-saved-theme details[open]').forEach(menu=>{menu.open=false;menu.querySelector('summary').focus();});});
  mine.addEventListener('click',event=>{if(event.target.closest('.palette-theme-actions button'))event.target.closest('details').open=false;});

  const overrideStatus=overrideMenu.querySelector('[role=status]');
  const presetButtons=[...board.querySelectorAll('.palette-presets button')];
  let selectedTheme=null;try{selectedTheme=JSON.parse(localStorage.getItem('hub-selected-theme-v1'));}catch{}
  if(!selectedTheme){const match=presetButtons.find(b=>b.dataset.paletteA===state.a&&b.dataset.paletteB===state.b);if(match)selectedTheme={kind:'default',name:match.dataset.presetName};}
  function selectedRecord(){return selectedTheme?.kind==='custom'?customThemes.find(t=>t.id===selectedTheme.id):presetButtons.find(b=>b.dataset.presetName===selectedTheme?.name);}
  function syncSelection(){mine.querySelectorAll('.palette-saved-choice').forEach(button=>button.setAttribute('aria-pressed',String(selectedTheme?.kind==='custom'&&button.dataset.themeId===String(selectedTheme.id))));const selected=selectedRecord(),name=selected?.name||selected?.dataset.presetName;overrideMenu.querySelector('[data-current-theme]').textContent=name||'Select a theme';overrideMenu.querySelector('[data-replace-preset]').disabled=!selected;overrideMenu.querySelector('[data-reset-preset]').hidden=selectedTheme?.kind!=='default'||!selected;}
  function selectTheme(value){selectedTheme=value;localStorage.setItem('hub-selected-theme-v1',JSON.stringify(value));syncSelection();}

  function syncOverrides(){
    const items=presetButtons.map(button=>{
      const {presetName:name,originalA,originalB}=button.dataset;
      const replacement=presetReplacement(name);
      const theme=replacement||curatedPresets[name]||{state:{a:originalA,b:originalB}};
      const {a,b}=theme.state;
      button.dataset.paletteA=a;
      button.dataset.paletteB=b;
      button.style.setProperty('--preset',`linear-gradient(125deg,${a},${b})`);
      button.title=name+(replacement?' · Customized':'');
      return {node:button,tone:themeTone(theme)};
    });
    groupSwatches(board.querySelector('.palette-presets'),items);
  }
  function storeOverrides(next){localStorage.setItem(overridesKey,JSON.stringify(next));overrides=next;syncOverrides();}
  overrideMenu.querySelector('[data-replace-preset]').onclick=async()=>{const selected=selectedRecord();if(!selected)return;const name=selected.name||selected.dataset.presetName,kind=selectedTheme.kind,id=selectedTheme.id;if(!confirm('Overwrite '+name+' with your current colors and styling?'))return;try{const theme=await captureTheme(name,id,overrideMenu.querySelector('[data-overwrite-background]').checked);if(kind==='custom'){if(!storeThemes(customThemes.map(t=>t.id===id?theme:t)))throw Error('Browser storage is full.');renderThemes();}else storeOverrides({...overrides,[name]:theme});overrideStatus.textContent=name+' saved.';}catch(e){overrideStatus.textContent='Not saved: '+e.message;}};
  overrideMenu.querySelector('[data-reset-preset]').onclick=()=>{const name=selectedTheme?.name;if(!name||!confirm('Restore the original '+name+' theme?'))return;try{storeOverrides({...overrides,[name]:null});const b=presetButtons.find(b=>b.dataset.presetName===name);applyPreset(name,b.dataset.originalA,b.dataset.originalB);overrideStatus.textContent=name+' restored.';}catch(e){overrideStatus.textContent='Not reset: '+e.message;}};
  renderThemes();
  apply({material:!saved});syncColorLabFromInput($('paletteColorA'));
  window.HubPalette={derive,get state(){return {...state};}};
})();

 
(() => {
  const groupsSelector='.settings-accordion,.style-subsection-accordion,.palette-my-themes,.palette-default-themes,.layout-library-disclosure,.hub-layout-sync';
   
  document.getElementById('panel').addEventListener('click',event=>{
    const summary=event.target.closest('summary');if(summary?.closest('.layout-section'))return;
    const section=summary?.parentElement;
    if(!section?.matches(groupsSelector)||!section.open)return;
    const children=[...section.querySelectorAll('details[open]')];
    if(!children.length)return;
    event.preventDefault();
    children.forEach(child=>child.open=false);
  });
  document.getElementById('panel').addEventListener('toggle',event=>{const section=event.target;if(section.closest('.layout-section'))return;if(section.open&&section.matches(groupsSelector))section.querySelectorAll(groupsSelector).forEach(child=>child.open=true);},true);
  const layout=document.querySelector('.layout-section'),advanced=document.getElementById('layoutAdvanced');
  const groups=[...advanced.querySelectorAll(':scope > .style-subsection-content > details')];
  advanced.replaceWith(...groups);groups.forEach(group=>group.open=true);
  layout.querySelector('.layout-library-disclosure').open=true;
  const fine=document.querySelector('.palette-fine-body');
  for(const group of fine.querySelectorAll(':scope > details')){
    const header=group.querySelector(':scope > summary');
    if(header?.textContent.trim()==='Type')header.textContent='Typography';
    if(header?.textContent.trim()==='Header')header.textContent='Widget headers';
  }
  const gradient=document.getElementById('widgetGradientOpacity').closest('.setting');document.querySelector('.palette-main-dials').append(gradient);
   
  for(const el of fine.children){if(el.tagName!=='DETAILS'&&!el.querySelector('input:not([hidden]),select,button'))el.hidden=true;}
})();

 
(() => {
  const mine=document.querySelector('.palette-my-themes'),board=document.querySelector('.palette-board');
  const save=document.createElement('details');save.className='style-subsection-accordion theme-save-section';save.open=true;
  save.innerHTML='<summary>Save theme</summary><div class="style-subsection-content"><div class="theme-save-modes" role="group" aria-label="Save theme mode"><button type="button" aria-pressed="true" data-theme-mode="new">Save new</button><button type="button" aria-pressed="false" data-theme-mode="overwrite">Overwrite existing</button></div><div data-save-panel="new"></div><div data-save-panel="overwrite" hidden></div></div>';
  const form=mine.querySelector('form');form.querySelector('button').textContent='Save new theme';
  save.querySelector('[data-save-panel=new]').append(form,mine.querySelector('.theme-background-option'));
  save.querySelector('[data-save-panel=overwrite]').append(document.querySelector('.palette-overrides'));
  save.lastElementChild.append(document.querySelector('.palette-theme-status'));board.append(save);
  save.querySelectorAll('[data-theme-mode]').forEach(button=>button.onclick=()=>{save.querySelectorAll('[data-theme-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));save.querySelectorAll('[data-save-panel]').forEach(panel=>panel.hidden=panel.dataset.savePanel!==button.dataset.themeMode);});
  const icons={blur:'<path d="M6 5v14m4-12v10m4-10v10m4-12v14"/>',saturation:'<path d="M12 3C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-7-7-11Z"/><path d="M12 8v11"/>',gloss:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',horizontal:'<path d="M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4"/>',vertical:'<path d="M12 3v18M8 7l4-4 4 4m-8 10 4 4 4-4"/>',spread:'<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"/>',radius:'<path d="M4 20V10a6 6 0 0 1 6-6h10"/>',width:'<path d="M6 3v18M18 3v18M9 12h6"/>',finish:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m6 16 9-9m-2 10 5-5"/>',direction:'<path d="m4 20 16-16M10 4h10v10"/>',opacity:'<circle cx="12" cy="12" r="8"/><path d="M12 4v16m0-16a8 8 0 0 1 0 16"/>'};
  const names={widgetShadowX:['Left / right','horizontal'],widgetShadowY:['Up / down','vertical'],widgetShadowBlur:['Softness','blur'],widgetShadowSpread:['Shadow size','spread'],widgetBlur:['Frosting','blur'],widgetSaturation:['Color intensity','saturation'],widgetGlossAmount:['Shine','gloss'],widgetRadius:['Round corners','radius'],widgetBorderWidth:['Line thickness','width'],paletteMaterial:['Glass finish','finish'],widgetGradientAngle:['Gradient angle','direction']};
  for(const [id,[label,icon]] of Object.entries(names)){const input=document.getElementById(id),row=input?.closest('.setting');if(!row)continue;row.classList.add('compact-dial-row');const title=row.querySelector(':scope>span:first-child');if(title){title.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+icons[icon]+'</svg><span>'+label+'</span>';}
    row.querySelector('[role=slider]')?.setAttribute('title',label+': drag up or down; arrow keys adjust, or type an exact value.');
  }
  for(const row of document.querySelectorAll('.palette-fine .setting:not(.compact-dial-row),.palette-main-dials .setting:not(.compact-dial-row)')){const input=row.querySelector('input[type=range]');if(input){row.classList.add('compact-slider-row');const title=row.querySelector(':scope>span:first-child');if(title?.textContent==='Opacity')title.textContent='Visibility';}}
  addEventListener('DOMContentLoaded',()=>{const account=document.getElementById('ops-account'),footer=document.createElement('div');footer.className='settings-account-footer';footer.append(account);document.getElementById('panel').append(footer);});
})();

 
addEventListener('DOMContentLoaded',()=>{
 const definitions=[
  ['Glass',['widgetBgOpacity','widgetBlur','widgetSaturation','widgetGlossAmount'],[
   ['Clear',[58,0,100,0]],['Light frost',[68,8,110,4]],['Frosted',[76,22,105,8]],['Milky',[80,40,100,2]],['Polished',[80,4,125,20]]]],
  ['Shadow',['widgetShadowOpacity','widgetShadowX','widgetShadowY','widgetShadowBlur','widgetShadowSpread'],[
   ['None',[0,0,0,0,0]],['Subtle',[18,0,3,10,-3]],['Soft lift',[28,0,8,24,-5]],['Floating',[40,0,18,38,-8]],['Crisp',[35,4,5,0,0]],['Halo',[28,0,0,32,4]]]],
  ['Widget headers',['widgetHeaderOpacity'],[['Invisible',[0]],['Subtle',[35]],['Balanced',[65]],['Strong',[85]],['Solid',[100]]]],
  ['Border',['widgetBorderOpacity','widgetBorderWidth'],[['None',[0,0]],['Hairline',[25,.5]],['Subtle',[35,1]],['Defined',[65,1.5]],['Bold',[85,3]]]],
  ['Corners',['widgetRadius'],[['Square',[0]],['Slight',[4]],['Soft',[8]],['Rounded',[16]],['Pillowy',[28]]]],
  ['Text size',['fontSize'],[['Small',[90]],['Standard',[100]],['Large',[110]],['Extra large',[120]]]],
  ['Gradient',['widgetGradientOpacity','widgetGradientAngle'],[['Flat',[0,170]],['Soft diagonal',[40,135]],['Diagonal',[85,135]],['Vertical',[85,180]],['Horizontal',[85,90]],['Reverse',[85,315]]]]
 ];
 const selects=[];
 for(const [name,ids,options] of definitions){
  const controls=ids.map(id=>document.getElementById(id));
  const first=controls[0],group=first.closest('details'),row=document.createElement('label');
  row.className='style-preset-row';const label=document.createElement('span');label.textContent=name;
  const select=document.createElement('select');select.setAttribute('aria-label',name+' style');
  const current=document.createElement('option');current.value='';current.textContent='Current theme';current.disabled=true;select.append(current);
  options.forEach(([title],i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=title;select.append(option);});
  row.append(label,select);
  if(name==='Gradient'){document.querySelector('.palette-main-dials').append(row);document.getElementById('paletteMaterial').closest('.setting').hidden=true;}
  else group.querySelector('.style-subsection-content').append(row);
  controls.forEach(control=>{control.closest('.setting').hidden=true;});
  const sync=()=>{const match=options.findIndex(([,values])=>values.every((v,i)=>Number(controls[i].value)===v));select.value=match<0?'':String(match);};
  select.onchange=()=>{if(select.value==='')return;options[Number(select.value)][1].forEach((value,i)=>{controls[i].value=value;controls[i].dispatchEvent(new Event('input',{bubbles:true}));});sync();};
  controls.forEach(control=>control.addEventListener('input',sync));selects.push(sync);sync();
 }
 document.querySelector('.palette-main-dials').classList.add('style-preset-controls');
  
 document.getElementById('panel').addEventListener('click',()=>queueMicrotask(()=>selects.forEach(sync=>sync())));
});

 
addEventListener('DOMContentLoaded',()=>{
 const host=document.querySelector('.hub-page-switcher'),handle=host?.querySelector('.hub-page-reveal'),nav=host?.querySelector('.hub-page-nav');if(!host||!handle)return;
 const key='hub-page-menu-position-v1';let placement={dock:'bottom',x:.5,y:1},drag=null,moved=false;
 try{const p=JSON.parse(localStorage.getItem(key));if(p&&['top','bottom','left','right','free'].includes(p.dock)&&Number.isFinite(p.x)&&Number.isFinite(p.y))placement=p;}catch{}
 if(placement.dock==='top'&&placement.x===.5&&placement.y===0)placement={dock:'bottom',x:.5,y:1};
 const previous=host.querySelector('.is-previous'),next=host.querySelector('.is-next'),strip=document.createElement('div');strip.className='hub-page-menu-strip';strip.append(previous,nav,next);host.append(strip);host.querySelector('.hub-page-swipe-hint')?.remove();
 const cue=document.createElement('div');cue.className='hub-page-bottom-cue';cue.setAttribute('aria-label','Swipe between pages');
 const back=previous.cloneNode(true),forward=next.cloneNode(true),label=document.createElement('span');label.innerHTML='<strong>Pages</strong><small>Swipe to explore</small>';back.setAttribute('aria-label','Previous page (bottom)');forward.setAttribute('aria-label','Next page (bottom)');back.onclick=()=>previous.click();forward.onclick=()=>next.click();cue.append(back,label,forward);document.body.append(cue);
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 function paint(){
  const side=['left','right'].includes(placement.dock),x=placement.dock==='left'?24:placement.dock==='right'?innerWidth-24:clamp(placement.x*innerWidth,36,innerWidth-36),y=placement.dock==='top'?12:placement.dock==='bottom'?innerHeight-12:clamp(placement.y*innerHeight,36,innerHeight-36);
  host.dataset.dock=placement.dock;host.style.left=x+'px';host.style.top=y+'px';host.style.width=(side?24:64)+'px';host.style.height=(side?64:24)+'px';
  const r=host.getBoundingClientRect(),w=strip.offsetWidth,h=strip.offsetHeight;let left=x-w/2,top=y+22;
  if(placement.dock==='bottom'||placement.dock==='free'&&top+h>innerHeight-12)top=y-h-22;
  if(placement.dock==='left'){left=r.right+10;top=y-h/2;}if(placement.dock==='right'){left=r.left-w-10;top=y-h/2;}
  strip.style.left=(clamp(left,12,Math.max(12,innerWidth-w-12))-r.left)+'px';strip.style.top=(clamp(top,12,Math.max(12,innerHeight-h-12))-r.top)+'px';
  cue.classList.toggle('above-bottom-dock',placement.dock==='bottom');
 }
 function sync(){const ws=HubLayouts.capture(),index=ws.pages.findIndex(p=>p.pageId===ws.activePageId);label.querySelector('strong').textContent=ws.pages[index]?.name||'Pages';label.querySelector('small').textContent=(index+1)+' / '+ws.pages.length+' · Swipe to explore';const open=host.classList.contains('is-open');cue.hidden=!host.classList.contains('is-active')||!!drag;back.disabled=previous.disabled;forward.disabled=next.disabled;paint();}
 new MutationObserver(sync).observe(host,{attributes:true,attributeFilter:['class']});new MutationObserver(sync).observe(nav,{childList:true});for(const b of [previous,next])new MutationObserver(sync).observe(b,{attributes:true,attributeFilter:['disabled']});
 function save(){try{localStorage.setItem(key,JSON.stringify(placement));}catch{}}
 handle.title='Drag to move or dock. Double-click to return to the bottom. Shift + arrow keys move.';
 handle.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.stopPropagation();drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,original:{...placement}};moved=false;handle.setPointerCapture(e.pointerId);});
 handle.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(!moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<6)return;if(!moved){moved=true;HubPageNavigation.show(false);host.classList.add('is-positioning');}e.preventDefault();let dock='free';const edges=[['left',e.clientX],['right',innerWidth-e.clientX],['top',e.clientY],['bottom',innerHeight-e.clientY]].sort((a,b)=>a[1]-b[1]);if(edges[0][1]<38)dock=edges[0][0];placement={dock,x:clamp(e.clientX/innerWidth,0,1),y:clamp(e.clientY/innerHeight,0,1)};paint();});
 const finish=e=>{if(!drag||drag.id!==e.pointerId)return;const cancelled=e.type==='pointercancel';if(cancelled)placement=drag.original;const didMove=moved;drag=null;host.classList.remove('is-positioning');if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);if(didMove&&!cancelled){save();HubPageNavigation.show(true);}paint();};
 handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
 handle.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopImmediatePropagation();moved=false;}},true);
 handle.addEventListener('dblclick',()=>{placement={dock:'bottom',x:.5,y:1};save();paint();});
 handle.addEventListener('keydown',e=>{if(!e.shiftKey||!e.key.startsWith('Arrow'))return;e.preventDefault();e.stopImmediatePropagation();const r=host.getBoundingClientRect();placement={dock:'free',x:clamp((r.left+r.width/2+(e.key==='ArrowRight'?20:e.key==='ArrowLeft'?-20:0))/innerWidth,0,1),y:clamp((r.top+r.height/2+(e.key==='ArrowDown'?20:e.key==='ArrowUp'?-20:0))/innerHeight,0,1)};save();paint();},true);
 document.addEventListener('hub-pages-changed',sync);addEventListener('resize',paint);sync();
});

 
addEventListener('DOMContentLoaded',()=>{
 const panel=document.getElementById('panel'),header=panel?.querySelector('.panel-header'),handle=document.getElementById('menuEdgeTrigger'),edge=document.getElementById('menuEdgeHover');
 if(!panel||!header||!handle||!edge)return;
 const key='hub-settings-dock-v1';let dock='left',drag=null,suppressClick=false;
 try{if(localStorage.getItem(key)==='right')dock='right';}catch{}
 function paint(){document.body.dataset.settingsDock=dock;}
 function save(){try{localStorage.setItem(key,dock);}catch{}}
 function reset(){dock='left';save();paint();}
 header.title='Drag Settings to the left or right edge. Double-click to return left.';
 header.querySelector('.panel-title').tabIndex=0;
 header.querySelector('.panel-title').setAttribute('aria-label','Move Settings: Shift plus left or right arrow');
 handle.title='Drag to the left or right edge. Double-click to return left.';
 function start(e){
  if(e.button!==0||e.target.closest('button,input,select,a')&&e.currentTarget!==handle)return;
  drag={id:e.pointerId,source:e.currentTarget,startX:e.clientX,original:dock,pinned:settingsPinned,moved:false};
  suppressClick=false;
  e.currentTarget.setPointerCapture(e.pointerId);e.stopPropagation();
 }
 function move(e){
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.moved&&Math.abs(e.clientX-drag.startX)<6)return;
  drag.moved=true;e.preventDefault();clearTimeout(edgeMenuTimer);
  document.body.classList.add('settings-dragging');
   
  setMenu(true);settingsPinned=true;
  const width=panel.getBoundingClientRect().width;
  const origin=drag.original==='right'?innerWidth-width:0;
  const x=Math.max(0,Math.min(innerWidth-width,origin+e.clientX-drag.startX));
  panel.style.left=x+'px';panel.style.right='auto';
  panel.dataset.dropSide=e.clientX<innerWidth/2?'left':'right';
 }
 function finish(e){
  if(!drag||drag.id!==e.pointerId)return;
  const active=drag;drag=null;
  if(active.source.hasPointerCapture(e.pointerId))active.source.releasePointerCapture(e.pointerId);
  if(active.moved){
   dock=e.type==='pointercancel'?active.original:(e.clientX<innerWidth/2?'left':'right');
   suppressClick=true;settingsPinned=active.pinned;save();
  }
  panel.style.removeProperty('left');panel.style.removeProperty('right');delete panel.dataset.dropSide;
  document.body.classList.remove('settings-dragging');paint();
 }
 for(const grip of [header,handle]){
  grip.addEventListener('pointerdown',start);grip.addEventListener('pointermove',move);
  grip.addEventListener('pointerup',finish);grip.addEventListener('pointercancel',finish);
  grip.addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopImmediatePropagation();suppressClick=false;}},true);
  grip.addEventListener('dblclick',e=>{if(!e.target.closest('button')||grip===handle)reset();});
  grip.addEventListener('keydown',e=>{if(!e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();dock=e.key==='ArrowLeft'?'left':'right';save();paint();});
 }
 addEventListener('resize',()=>{if(drag)finish({pointerId:drag.id,type:'pointercancel'});paint();});
 paint();
});

 
addEventListener('DOMContentLoaded',()=>{
 const section=document.querySelector('.layout-section'),body=section.querySelector(':scope>.accordion-content');section.classList.add('layout-refresh','layout-minimal');
 const saved=document.createElement('section');saved.className='layout-flow-block';saved.innerHTML='<h3>Saved layouts</h3><div class="layout-saved-list"></div><div class="layout-save-actions"></div>';
 const save=document.getElementById('saveCurrentLayout'),manage=document.getElementById('openLayoutEditor');save.textContent='Save layout';manage.hidden=true;saved.querySelector('.layout-save-actions').append(save,manage);
 const library=document.getElementById('layoutMenuLibrary');saved.querySelector('.layout-saved-list').append(library);
  
 function compactLibrary(){
  if(library.querySelector(':scope>.layout-chooser'))return;
  const cards=[...library.querySelectorAll(':scope>.layout-card')],chooser=document.createElement('details');chooser.className='layout-chooser';
  const summary=document.createElement('summary');summary.textContent=cards.find(c=>c.classList.contains('active'))?.querySelector('strong').textContent||(cards.length?'Choose layout':'No saved layouts');chooser.append(summary);
  const list=document.createElement('div');list.className='layout-chooser-list';chooser.append(list);
  for(const card of cards){card.querySelector('.layout-card-thumb')?.remove();card.querySelector('small')?.remove();const more=card.querySelector('.layout-card-more');if(more){more.replaceWith(...more.querySelectorAll('button'));}card.querySelector('[data-layout-action=update]').textContent='Save changes';card.querySelector('[data-layout-action=rename]').textContent='Rename';list.append(card);}
  if(cards.length)library.prepend(chooser);
  const empty=library.querySelector('.layout-custom-empty');if(empty){for(const node of [...empty.childNodes])if(node.nodeType===Node.TEXT_NODE)node.remove();empty.querySelector('[data-layout-login]')?.replaceChildren(document.createTextNode('Sign in'));}
 }
 new MutationObserver(compactLibrary).observe(library,{childList:true});compactLibrary();
  
 const state=document.getElementById('layoutMenuState');state.hidden=true;saved.append(state);
 const arrange=document.createElement('section');arrange.className='layout-flow-block';arrange.innerHTML='<h3>Widget placement</h3>';
 const mode=document.querySelector('.movement-mode-control');mode.querySelector('[data-layout-mode=freeform]').textContent='Place freely';mode.querySelector('[data-layout-mode=responsive]').textContent='Fit to screen';arrange.append(mode);
 for(const [id,label] of [['snapToGrid','Snap to grid'],['showGuidelines','Alignment guides']]){const row=document.getElementById(id).closest('label');row.querySelector('span').textContent=label;arrange.append(row);}
 const spacing=document.createElement('section');spacing.className='layout-flow-block';spacing.innerHTML='<h3>List spacing</h3>';const density=document.querySelector('.layout-density-options');density.setAttribute('aria-label','List spacing');for(const b of density.children){b.querySelector('svg')?.remove();b.querySelector('span').textContent={standard:'Roomy',semi:'Balanced',compact:'Compact'}[b.dataset.density];}spacing.append(density);
 const old=[...body.children].filter(el=>!el.classList.contains('hub-device-view'));body.append(saved,arrange,spacing);for(const el of old)el.remove();
 for(const block of [saved,arrange,spacing]){const details=document.createElement('details');details.className='style-subsection-accordion layout-subsection';const summary=document.createElement('summary');summary.textContent=block.querySelector('h3').textContent;block.querySelector('h3').remove();block.before(details);details.append(summary,block);}
  
 library.querySelector('.layout-chooser')?.remove();HubLayouts.render();
});
