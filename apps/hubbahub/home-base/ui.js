// Timekeeping is shared between Operations and the stand-alone Crew Portal.
// All instants and unpaid breaks use milliseconds. Group by the local shift start date.
(function(root){
'use strict';
const S=root.OpsStore;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0'), day=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const dateOf=t=>day(new Date(t)), parse=d=>new Date(d+'T12:00:00');
const shift=(d,n)=>{const a=parse(d);a.setDate(a.getDate()+n);return day(a);};
const month=(d,n)=>{const a=parse(d);a.setDate(1);a.setMonth(a.getMonth()+n);return day(a);};
const fmt=(d,o={weekday:'short',month:'short',day:'numeric'})=>parse(d).toLocaleDateString('en-US',o);
const clock=t=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).toLowerCase();
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes());};
const duration=n=>{const m=Math.round(Math.max(0,n)/60000);return Math.floor(m/60)+'h '+pad(m%60)+'m';};
const hours=n=>(n/3600000).toFixed(2);
const paused=(r,t)=>r.breakMs+(r.paused?Math.max(0,t-r.paused):0);
const net=(r,t)=>r.workDay?0:Math.max(0,(r.end||t)-r.start-paused(r,t));
const sum=(rows,t)=>rows.reduce((a,r)=>a+net(r,t),0);

const workDate=r=>r.workDay||dateOf(r.start);
const dayCount=rows=>rows.filter(r=>r.workDay).length;
const timeTotal=(rows,t,short=false)=>{
  const days=dayCount(rows),ms=sum(rows,t);
  return [days?(short?days+'d':days+(days===1?' day':' days')):'',ms||!days?duration(ms):''].filter(Boolean).join(' + ');
};
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:cents%100?2:0}).format(cents/100);
const wage=r=>!r.end||r.rate==null?null:r.workDay?r.rate:Math.round(r.rate*net(r,r.end)/3600000);
const totalWages=rows=>rows.reduce((n,r)=>n+(wage(r)??0),0);
const dayBounds=d=>[d,shift(d,1)].map(k=>new Date(k+'T00:00:00').getTime());
function crewPortrait(person){
  const size='display:block;width:100%!important;height:100%!important;border-radius:50%';
  if(person.slot==='owner')return `<img src="assets/operator-avatar.webp?v=portrait-hd-1" alt="" width="42" height="42" style="${size};object-fit:cover;object-position:center 14%">`;
  const glasses=person.slot==='first';
  if(!glasses&&person.slot!=='second'){
    const initials=String(person.name||'').trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase();
    return `<span aria-hidden="true">${esc(initials||'?')}</span>`;
  }
  const skin=glasses?'#ffdec9':'#ffc393',hair=glasses?'#676770':'#482b25';
  return `<svg viewBox="0 0 96 96" width="42" height="42" style="${size}" aria-hidden="true" focusable="false" stroke="none">
    <circle cx="48" cy="48" r="48" fill="${glasses?'#a8e0db':'#ffdb94'}"/>
    <path d="M0 80Q43 71 92 25L96 96H0Z" fill="${glasses?'#65c4c8':'#f7b06e'}"/>
    <path d="M5 98Q6 78 28 75L37 71H59L69 75Q90 79 91 98" fill="${glasses?'#233a55':'#156471'}"/>
    <path d="M37 63H59V77Q48 91 37 77Z" fill="${skin}"/>
    <path d="M37 63H59V74L41 80L37 77Z" fill="${glasses?'#d59580':'#bc634b'}"/>
    <path d="M36 76Q48 88 60 76L52 96H44Z" fill="#fff3dc"/>
    <path d="M36 69L24 74L28 87L35 84L46 98Q40 83 36 69M60 69L72 74L68 87L61 84L50 98Q56 83 60 69" fill="${glasses?'#416787':'#2e94a0'}"/>
    <g transform="rotate(${glasses?3:-4} 48 55)">
      <path d="M28 44C15 34 16 60 28 57M68 44C81 34 80 60 68 57" fill="${glasses?'#f4bca8':'#da805d'}"/>
      <path d="M26 49Q20 43 24 53M70 49Q76 43 72 53" fill="${glasses?'#d88c7b':'#bd5e44'}"/>
      <path d="M23 35Q23 9 48 11Q73 9 73 35L69 56H27Z" fill="${hair}"/>
      <path d="M26 28Q47 14 70 28V51Q70 69 51 75H45Q26 69 26 51Z" fill="${skin}"/>
      <path d="M26 29H70V53Q69 68 50 74Q64 64 64 53V40Q42 42 26 38Z" fill="#ad432c" opacity="${glasses?'.13':'.24'}"/>
      ${glasses?`<path d="M25 38Q30 47 29 54Q31 59 37 59Q48 52 59 59Q65 59 67 54L71 38V56Q70 73 54 77H42Q26 73 25 56Z" fill="${hair}"/>
      <path d="M26 49Q30 63 37 61L39 65Q48 70 57 65L59 61Q66 63 70 49Q69 68 57 73L58 70Q48 79 38 70L39 73Q27 68 26 49" fill="#a5a6ad"/>
      <path d="M29 58L34 64L34 62L39 70Q32 68 29 58M67 58L62 64L62 62L57 70Q64 68 67 58M42 69L48 71L54 69L50 74L48 72L46 74Z" fill="#d4d4d6"/>`:
      `<path d="M25 48L23 29H73L70 48L65 36Q56 40 47 36L41 40L43 36Q34 39 29 36Z" fill="${hair}"/>`}
      <path d="M32 42Q37 39 42 41M54 41Q59 39 64 42" fill="none" stroke="${hair}" stroke-width="3.5" stroke-linecap="round"/>
      <g fill="#2b2025">
        <ellipse cx="38" cy="47.5" rx="3.1" ry="4.1"/><ellipse cx="58" cy="47.5" rx="3.1" ry="4.1"/>
      </g>
      <g fill="white"><circle cx="37" cy="46" r="1.1"/><circle cx="57" cy="46" r="1.1"/></g>
      <path d="M48 48L45 54Q48 57 52 54" fill="${glasses?'#e79f89':'#cf7757'}"/>
      ${glasses?`<g fill="#caecff" fill-opacity=".16" stroke="#202a36" stroke-width="2.5" stroke-linejoin="round">
        <path d="M28 44Q36 42 45 44L44 50Q43 54 38 54H34Q29 54 29 50ZM68 44Q60 42 51 44L52 50Q53 54 58 54H62Q67 54 67 50Z"/>
        <path d="M45 46Q48 44 51 46M23 43L28 45M73 43L68 45" fill="none"/>
      </g>
      <path d="M30 46L35 45L31 50M54 46L58 45L54 49" fill="#fff" opacity=".78"/>
      <path d="M48 56Q38 54 35 63Q40 61 48 59Q56 61 61 63Q58 54 48 56Z" fill="#97979d"/>`:''}
      <path d="M38 59Q48 62 58 59Q48 76 38 59" fill="#692629"/>
      <path d="M39 59Q48 61 57 59Q48 68 39 59" fill="white"/>
      <path d="M26 35Q44 21 69 34V40Q46 30 26 39Z" fill="#7c4034" opacity=".18"/>
      <g stroke="#21212a" stroke-width="1.4" stroke-linejoin="round">
        <path d="M23 30Q23 15 30 11Q40 4 46 4Q55 4 64 10Q75 15 74 37L65 30Z" fill="#34343e"/>
        <path d="M23 28Q23 15 30 11Q40 4 46 4Q55 4 64 10Q68 13 68 29Q47 18 23 28Z" fill="#9b928e"/>
        <path d="M25 24Q25 12 43 5L37 21ZM48 5Q56 6 63 11L66 24Q52 19 42 21Z" fill="#b6aca4" stroke="none" opacity=".5"/>
        <path d="M27 21L37 11L40 12L46 6L52 11L55 10L65 21L55 12L54 13L59 18L46 9L34 20L38 14L37 13ZM44 14H46V19H44ZM47 14H49V19H47Z" fill="#554d4b" stroke="none"/>
        <path d="M24 25Q45 14 68 28Q76 36 66 34Q40 20 26 36Q16 35 19 30Z" fill="#302e33"/>
        <path d="M20 29Q26 21 44 20Q61 20 70 30Q74 35 66 33Q44 15 20 29Z" fill="#89817f" stroke-width="1"/>
        <path d="M25 26Q44 16 65 27Q44 19 25 26Z" fill="#d8ccc2" stroke="none"/>
      </g>
    </g>
  </svg>`;
}

const workerKey=name=>'n:'+name.trim().toLowerCase();
const option=(value,label,selected)=>`<option value="${esc(value)}" ${selected===value?'selected':''}>${esc(label)}</option>`;
const button=(act,name,cls='',extra='')=>`<button type="button" data-ts="${act}" class="${cls}" ${extra}>${name}</button>`;
const scope=()=>S.mode==='cloud'?'account:'+S.user?.id:S.mode;
const demoKey='tagims:crew-time:v1:demo';
function ownerIdentity(members=[]){
  const profile=S.user?.user_metadata,id=S.user?.id;
  const ownLogin=k=>id&&(k===id||k==='u:'+id);
  const login=members.find(m=>ownLogin(m.key));
  const label=S.mode==='demo'?'Owner':String(S.businessFirstName||profile?.first_name||profile?.full_name||profile?.name||login?.name||'Owner').trim().split(/\s+/)[0]||'Owner';
  const named=workerKey(label);
  return {label,key:login?.key||named,own:k=>k==='n:owner'||k===named||ownLogin(k)};
}

// Margin and the admin calendar share a single read. Only the wage breakdown
// is retained here, never the calendar's notes, filters or selected employees.
let wages;
function wageScope(){
  const identity=scope();
  if(wages?.identity!==identity)wages={identity,revision:0,byProject:new Map(),state:'loading',updated:0};
  return wages;
}
S.on(wageScope);
function publishWages(cache,data){
  if(cache!==wageScope())return;
  const state=Array.isArray(data?.rows)?'ready':'error';
  const byProject=new Map(),owner=ownerIdentity(data?.members);
  for(const shift of state==='ready'?data.rows:[]){
    if(!shift.project||owner.own(shift.member))continue;
    const r={...shift,breakMs:shift.breakMs??0};
    const amount=wage(r),open=!r.end;
    if(!byProject.has(r.project))byProject.set(r.project,[]);
    byProject.get(r.project).push({
      date:workDate(r),name:r.name,member:r.member,
      amount:Number.isSafeInteger(amount)?amount:null,rate:r.rate??null,
      workDay:r.workDay||null,hours:open||r.workDay?0:net(r,r.end)/3600000,open
    });
  }
  const changed=state!==cache.state||JSON.stringify([...byProject])!==JSON.stringify([...cache.byProject]);
  Object.assign(cache,{byProject,state,updated:Date.now()});
  if(changed)queueMicrotask(()=>{if(cache===wageScope())root.dispatchEvent(new Event('hub-project-wages'));});
}
function adminTime(payload){
  const cache=wageScope(),revision=cache.revision,read=payload.action==='read';
  if(read&&cache.pending)return cache.pending;
  const operation=S.timeRequest(payload).then(result=>{
    if(cache!==wageScope())throw Error('Workspace changed.');
    if(!read){cache.revision++;cache.pending=null;}
    // A late background read cannot roll back the result of a newer save.
    if(!read||revision===cache.revision)publishWages(cache,result);
    return result;
  }).catch(error=>{
    if(read&&revision===cache.revision)publishWages(cache,null);
    throw error;
  }).finally(()=>{if(cache.pending===operation)cache.pending=null;});
  if(read)cache.pending=operation;
  return operation;
}
function projectWages(projectId){
  const cache=wageScope(),job=S.data.projects.find(p=>p.id===projectId);
  if(!job||!(S.mode==='demo'||S.mode==='cloud'&&S.user?.id&&!S.user.is_anonymous&&job.owner_id===S.user.id))
    return {state:'error',rows:[]};
  cache.requested=projectId;
  if(S.mode==='demo'){
    try{
      const source=localStorage.getItem(demoKey)||'[]';
      if(source!==cache.source||cache.state==='error'){
        cache.source=source;
        publishWages(cache,{rows:JSON.parse(source)});
      }
    }catch{publishWages(cache,null);}
  }else if(!cache.pending&&(!cache.updated||Date.now()-cache.updated>30000)){
    cache.state='loading';
    adminTime({action:'read',mode:'admin'}).catch(()=>{});
  }
  return {state:cache.state,rows:cache.state==='ready'?(cache.byProject.get(projectId)||[]).map(r=>({...r})):[]};
}
function refreshWages(){
  const cache=wageScope();
  if(!cache.requested||document.hidden||cache.pending)return;
  cache.updated=0;
  projectWages(cache.requested);
}
root.addEventListener('focus',refreshWages);
document.addEventListener('visibilitychange',refreshWages);
root.addEventListener('storage',e=>{if(S.mode==='demo'&&e.key===demoKey)refreshWages();});
const checkOverlap=(rows,r)=>rows.some(x=>x.id!==r.id&&x.member===r.member&&(!x.end||r.start<x.end)&&(!r.end||r.end>x.start));
function demo(p){
  const rows=JSON.parse(localStorage.getItem(demoKey)||'[]'),now=Date.now();
  if(!Array.isArray(rows))throw Error('Could not read saved demo hours.');
  const projects=S.data.projects.map(({id,name,status})=>({id,name,status}));
  if(p.action!=='read'){
    // Validate the whole group in memory and commit once.
    const requests=p.action==='saveMany'?p.people.map(m=>({...p,...m,action:p.live?'in':'save'})):[p];
    for(const entry of requests){
      const p=entry;
      const i=rows.findIndex(a=>a.id===p.id);
      if(p.id&&(i<0||rows[i].revision!==p.revision))throw Error('The shift changed. Refresh and try again.');
      const r=i<0?{id:crypto.randomUUID(),revision:0}:rows[i];
      if(p.action==='remove')rows.splice(i,1);
      else{
        if(['in','save'].includes(p.action)){
          const job=projects.find(j=>j.id===p.project);
          if(!job||!p.name)throw Error('Choose a crew member and project.');
          Object.assign(r,{member:p.member,name:p.name,project:job.id,projectName:job.name,
            start:p.action==='in'?now:p.start,end:p.action==='in'?null:p.end,
            paused:null,breakMs:p.breakMs||0,notes:p.notes||'',workDay:p.workDay||null,rate:p.rate??null,clockedAt:p.clockedIn?now:p.workDay===r.workDay?r.clockedAt:null});
          if(checkOverlap(rows,r))throw Error('This person already has time in that window. Check their shifts.');
        }else if(p.action==='pause')r.paused=now;
        else{
          if(r.paused)r.breakMs+=now-r.paused;
          r.paused=null;
          if(p.action==='out')r.end=now;
        }
        r.revision++;
        if(i<0)rows.push(r);
      }
    }
    localStorage.setItem(demoKey,JSON.stringify(rows));
  }
  return {projects,rows,members:[],now};
}
function period(state){
  let start=state.date,end=start;
  if(state.range==='week'){start=shift(start,-((parse(start).getDay()+(state.sundayFirst?0:6))%7));end=shift(start,6);}
  if(state.range==='month'){start=month(start,0);end=shift(month(start,1),-1);}
  if(state.range==='all')return {title:'All dates',days:[]};
  const days=[];for(let d=start;d<=end;d=shift(d,1))days.push(d);
  const title=state.range==='month'?fmt(start,{month:'long',year:'numeric'}):
    fmt(start,{month:'short',day:'numeric',...(start.slice(0,4)!==end.slice(0,4)?{year:'numeric'}:{})})+' – '+fmt(end,{month:'short',day:'numeric',year:'numeric'});
  return {start,end,title,days};
}
function byPerson(rows){
  const groups=new Map();
  for(const row of rows){
    if(!groups.has(row.member))groups.set(row.member,[]);
    groups.get(row.member).push(row);
  }
  return [...groups.values()].sort((a,b)=>a[0].name.localeCompare(b[0].name));
}
function download(rows,now,periodName,summary,workerSlot){
  const cell=v=>{const x=String(v??'');return '"'+(/^\s*[=+@-]/.test(x)?"'":'')+x.replaceAll('"','""')+'"';};
  const matrix=summary?[['Period','Crew member','Days worked','Full days','Completed shifts','Unpaid break (min)','Completed hours','Open shifts','Open hours so far','Estimated pay ($)','Entries missing a rate'],
    ...byPerson(rows).map(group=>{
      const done=group.filter(r=>r.end),open=group.filter(r=>!r.end);
      return [periodName,group[0].name,new Set(done.map(workDate)).size,dayCount(done),done.length,
        +(done.reduce((ms,r)=>ms+r.breakMs,0)/60000).toFixed(2),hours(sum(done,now)),open.length,hours(sum(open,now)),
        done.some(r=>r.rate!=null)?(totalWages(done)/100).toFixed(2):'',done.filter(r=>r.rate==null&&workerSlot(r.name,r.member)!=='owner').length];
    })]:[['Work date','Crew member','Project','Start','Finish date','Finish','Unpaid break (min)','Net hours','Status','Notes','Pay basis','Rate ($)','Estimated pay ($)'],
    ...rows.map(r=>[workDate(r),r.name,r.projectName,...(r.workDay?['','','','','']:[hm(r.start),r.end?dateOf(r.end):'',r.end?hm(r.end):'',
      +(paused(r,now)/60000).toFixed(2),hours(net(r,now))]),r.end?'Complete':r.paused?'On break':'Working',r.notes,
      r.workDay?'Full day':'Hourly',r.rate==null?'':(r.rate/100).toFixed(2),wage(r)==null?'':(wage(r)/100).toFixed(2)])];
  const file=new Blob(['\uFEFF'+matrix.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='Timesheet-'+periodName+(summary?'-totals':'-shifts')+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function mount(el,{crewOnly=false,names=[],member='',project='',calendar=null}={}){
  el.classList.add('time-board');
  const identity=scope(),shared=S.mode==='cloud',locked=crewOnly&&shared;
  if(S.mode==='signed-out'){el.textContent='Sign in to track work hours.';return;}
  const state={date:dateOf(Date.now()),range:crewOnly?'week':'month',view:'calendar',filterDay:'',filterProject:'',crew:crewOnly,member,project};
  let disposed=false,sequence=0,reading=false,db,offset=0,busy=false,message='',warning=false,editor,lastSync=0;
  const now=()=>Date.now()+offset;
  const valid=()=>!disposed&&identity===scope()&&el.isConnected;
  const key='tagims:time-selection:'+identity+(crewOnly?':crew':':owner');
  if(calendar){
    state.date=calendar.date;state.range=calendar.range;state.sundayFirst=true;
    el._syncTimePeriod=(date,range)=>{
      if(state.date===date&&state.range===range)return paintCalendar();
      state.date=date;state.range=range;state.filterDay='';state.calendar=false;
      message='';warning=false;draw();
    };
  }else try{if(!crewOnly&&localStorage.getItem(key+':view')==='list')state.view='list';}catch{}
  let roster=[],projects=[],faces=[],chosen=null,aliases=new Map();
  try{
    const prior=JSON.parse(localStorage.getItem(key));
    state.member=member||prior?.member||'';state.project=project||prior?.project||'';
    if(!crewOnly&&Array.isArray(prior?.people)&&prior.people.length)state.priorPeople=prior.people;
  }catch{}
  const remember=()=>{try{
    localStorage.setItem(key,JSON.stringify({member:state.member,project:state.project,people:crewOnly?undefined:[...chosen]}));
  }catch{}};
  const matching=r=> chosen.has(aliases.get(r.member))&&(!state.filterProject||r.project===state.filterProject);
  const inPeriod=(r,span)=>!span.start||workDate(r)>=span.start&&workDate(r)<=span.end;
  const selection=()=>{
    const span=period(state),filtered=db.rows.filter(r=>matching(r)&&inPeriod(r,span));
    return {span,filtered,rows:state.filterDay?filtered.filter(r=>workDate(r)===state.filterDay):filtered};
  };
  const memberOptions=(value,list=roster)=>list.map(m=>option(m.key,m.name,value)).join('');
  const jobOptions=(value,list=projects)=>list.map(j=>option(j.id,j.name,value)).join('');
  // Only the signed-in operator's own keys are aliases. A portal employee
  // with the same first name has a separate identity and remains payable.
  let ownerLabel='Owner',ownerKey=crewOnly?null:workerKey(ownerLabel);
  function accountTime(data){
    if(!shared||crewOnly)return data;
    const owner=ownerIdentity(data.members),own=owner.own;
    ownerLabel=owner.label;ownerKey=owner.key;
    // Normalize the read model only. Every original shift keeps its ID,
    // revision and timestamps, including when opened for editing.
    return {...data,
      members:data.members.map(m=>own(m.key)?{...m,key:ownerKey,name:ownerLabel}:m),
      rows:data.rows.map(r=>own(r.member)?{...r,member:ownerKey,name:ownerLabel}:r)};
  }
  const slots=new Map();
  const workerSlot=(name,key)=>key===ownerKey?'owner':slots.get(workerKey(name))||'';
  function prepare(){
    db.rows.sort((a,b)=>b.start-a.start);
    const people=new Map(db.members.map(m=>[m.key,m])),jobs=new Map(db.projects.map(j=>[j.id,j]));
    for(const r of db.rows){
      if(!people.has(r.member))people.set(r.member,{key:r.member,name:r.name});
      if(!jobs.has(r.project))jobs.set(r.project,{id:r.project,name:r.projectName,status:'archived'});
    }
    let configured=names.filter(Boolean);
    if(!crewOnly){
      try{
        const saved=JSON.parse(localStorage.getItem('tagims:owner-crew:v1:'+identity));
        if(Array.isArray(saved)&&saved.length===2&&saved.every(m=>typeof m.name==='string'&&m.name.trim()))configured=saved.map(m=>m.name);
      }catch{}
    }
    if(!shared&&!configured.length)configured=['Crew 1','Crew 2'];
    const add=name=>{
      if(![...people.values()].some(m=>workerKey(m.name)===workerKey(name)))people.set(workerKey(name),{key:workerKey(name),name});
    };
    slots.clear();
    if(!crewOnly&&!people.has(ownerKey))people.set(ownerKey,{key:ownerKey,name:ownerLabel});
    if(!locked)for(const name of configured)add(name);
    const portal=db.members.filter(m=>m.key!==ownerKey);
    const members=configured.length?configured:(portal.length?portal:[...people.values()].filter(m=>m.key!==ownerKey)).map(m=>m.name);
    let next=0;
    for(const name of members){
      const key=workerKey(name);
      if(slots.has(key)||next>=2)continue;
      slots.set(key,next++?'second':'first');
    }
    const order=['owner','first','second',''];
    roster=[...people.values()].map(m=>({...m,slot:workerSlot(m.name,m.key)}))
      .sort((a,b)=>order.indexOf(a.slot)-order.indexOf(b.slot)||a.name.localeCompare(b.name));
    // Prefer the active portal key over a matching historical name for new entries.
    const byName=new Map();
    const group=m=>m.key===ownerKey?'owner':workerKey(m.name);
    for(const m of roster){
      const k=group(m);
      const old=byName.get(k);
      if(!old||db.members.some(a=>a.key===m.key))byName.set(k,m);
    }
    faces=[...byName.values()];
    aliases=new Map(roster.map(m=>[m.key,byName.get(group(m)).key]));
    if(!crewOnly){
      aliases.set('n:owner',ownerKey);
      aliases.set(workerKey(ownerLabel),ownerKey);
      if(state.member==='n:owner')state.member=ownerKey;
    }
    if(!chosen){
      const prior=state.priorPeople?.map(k=>aliases.get(k)).filter(Boolean);
      chosen=new Set(prior?.length?prior:faces.filter(m=>m.slot).map(m=>m.key));
    }else chosen=new Set([...chosen].map(k=>aliases.get(k)).filter(Boolean));
    projects=[...jobs.values()].sort((a,b)=>a.name.localeCompare(b.name));
    if(!people.has(state.member))state.member=roster.length===1?roster[0].key:'';
    if(locked)state.member=db.members[0]?.key||'';
    if(state.filterProject&&!jobs.has(state.filterProject))state.filterProject='';
  }
  function facesHTML(picked,editing=false){
    const list=editing?faces.filter(m=>picked.has(m.key)):faces;
    return list.map(m=>{
      const on=picked.has(m.key),label=/^Crew [12]$/.test(m.name)?m.name:m.name.split(' ')[0];
      const content=`<span class="tr-face" aria-hidden="true">${crewPortrait(m)}</span><span class="tr-person-name">${esc(label)}</span>`;
      const attrs=`data-crew-color="${faces.indexOf(m)%6}"`;
      return editing?`<span class="tr-person" ${attrs}>${content}</span>`:
        button('person',content,'tr-person',`${attrs} data-key="${esc(m.key)}" aria-label="${esc(m.name)}" title="${esc(m.name)}" aria-pressed="${on}"`);
    }).join('');
  }
  function defaultRate(m,daily){
    if(m.slot==='owner')return null;
    if(daily){
      try{
        const config=JSON.parse(localStorage.getItem('tagims:owner-crew:v1:'+identity));
        const match=config?.find(c=>workerKey(c.name)===workerKey(m.name)||m.slot&&workerSlot(c.name)===m.slot);
        if(Number.isSafeInteger(match?.rate))return match.rate;
      }catch{}
    }
    const prior=db.rows.find(row=>aliases.get(row.member)===m.key&&!!row.workDay===daily&&row.rate!=null);
    return prior?.rate??null;
  }
  function notify(text,error=false){
    message=text;warning=error;
    const status=el.querySelector('[data-time-message]');
    if(status){status.textContent=text;status.classList.toggle('ts-error',error);}
  }
  async function request(payload={},success=''){
    if(busy||!valid())return false;
    const p={action:'read',...payload,mode:crewOnly?'crew':'admin'};
    const writing=p.action!=='read';
    if(reading&&!writing)return false;
    // A clock action takes priority over a background refresh.
    const ticket=++sequence;
    reading=!writing;busy=writing;
    if(writing)el.setAttribute('aria-busy','true');
    try{
      const result=shared?await (crewOnly?S.timeRequest(p):adminTime(p)):navigator.locks?await navigator.locks.request(demoKey,()=>demo(p)):demo(p);
      if(!shared&&identity===scope())publishWages(wageScope(),result);
      if(ticket!==sequence||!valid())return false;
      const data=accountTime(result);
      const changed=!db||JSON.stringify([db.rows,db.members,db.projects])!==JSON.stringify([data.rows,data.members,data.projects]);
      db=data;offset=shared?db.now-Date.now():0;lastSync=Date.now();
      prepare();
      if(writing||changed||warning||db.rows.some(r=>!r.end&&(!state.crew||r.member===state.member))){message=success;warning=false;draw();}
      if(writing){for(const other of document.querySelectorAll('.time-board'))if(other!==el)other._refreshHours?.();}
      return true;
    }catch(error){
      if(ticket!==sequence||!valid())return false;
      const text=(writing?'Could not save. ':'Could not refresh. ')+error.message;
      if(locked&&!writing)db=null;
      if(!db)el.innerHTML=`<div class="ts-empty"><p data-time-message class="ts-error"></p>${button('refresh','Try again')}</div>`;
      notify(text,true);
      if(editor?.open&&editor.querySelector('[role=alert]'))editor.querySelector('[role=alert]').textContent=text;
      return false;
    }finally{if(ticket===sequence){busy=reading=false;el.removeAttribute('aria-busy');}}
  }
  const current=()=>db.rows.find(r=>r.member===state.member&&!r.end);
  function shiftLabel(r,t){
    return `<div class="ts-entry ${r.end?'':'ts-open'}">
      <div><strong>${esc(r.projectName)}</strong><small>${esc(r.name)} · ${fmt(workDate(r),{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</small>
      ${r.notes?`<small class="ts-notes">${esc(r.notes)}</small>`:''}</div>
      ${r.workDay?'<div>Full day</div><strong>1 day</strong>':`<div>${clock(r.start)} – ${r.end?(dateOf(r.start)!==dateOf(r.end)?fmt(dateOf(r.end))+' ':'')+clock(r.end):r.paused?'On break':'Working'}
      <small>${Math.round(paused(r,t)/60000)} min break</small></div>
      <strong>${duration(net(r,t))}</strong>`}
      ${state.crew?'':button('edit','Edit','ts-plain',`data-row="${esc(r.id)}" aria-label="Edit shift for ${esc(r.name)}"`)}
    </div>`;
  }
  function crewView(){
    const t=now(),name=roster.find(m=>m.key===state.member),active=current();
    const choices=projects.filter(j=>j.status==='active'&&(!name?.projects||name.projects.includes(j.id)));
    if(!choices.some(j=>j.id===state.project))state.project=choices.length===1?choices[0].id:'';
    const week=period({range:'week',date:dateOf(t)}),mine=db.rows.filter(r=>r.member===state.member&&inPeriod(r,week));
    return `<div class="ts-crew">
      <div class="ts-top"><div><small>${fmt(dateOf(t),{weekday:'long',month:'long',day:'numeric'})}</small><h2>${locked&&name?esc(name.name):'Time clock'}</h2></div>
        ${crewOnly?'':button('admin','Back to timesheet','ts-plain')}</div>
      ${!crewOnly?'<p class="ts-hint">Entries here count toward the timesheet. <a href="home-base/standalone.html" target="_blank" rel="noopener">Open Crew Portal ↗</a></p>':''}
      <section class="ts-clock">
        ${locked?'':`<label>Who’s working?<select data-ts-field="member"><option value="">Choose your name</option>${memberOptions(state.member)}<option value="new">+ Add a name</option></select></label>`}
        ${!roster.length&&!locked?'<p>Choose “+ Add a name” to get started. For phone access, assign an account in Portals.</p>':''}
        ${active?`<div class="ts-live">
          <span class="ts-state">${active.paused?'On break':'Clocked in'}</span>
          <h3>${esc(active.projectName)}</h3>
          <strong data-elapsed>${duration(net(active,t))}</strong>
          <small>Started ${dateOf(active.start)===dateOf(t)?'':fmt(dateOf(active.start))+' at '}${clock(active.start)} · <span data-break-total>${Math.floor(paused(active,t)/60000)}</span> min on break</small>
        </div>
        ${button(active.paused?'resume':'pause',active.paused?'End break':'Start break',active.paused?'ts-big ts-primary':'ts-big')}
        ${button('out','Clock out','ts-big ts-end')}`:`
          <label>Project<select data-ts-field="project"><option value="">Choose your job</option>${jobOptions(state.project,choices)}</select></label>
          ${!choices.length?'<p>No active jobs assigned. Check with your project manager.</p>':''}
          ${button('in','Clock in','ts-big ts-primary',name&&state.project?'':'disabled')}
        `}
        ${button('add','Add missed time','ts-plain',name&&choices.length?'':'disabled')}
      </section>
      <p role="status" data-time-message></p>
      <section class="ts-crew-week"><div class="ts-top"><h3>This week</h3><strong>${timeTotal(mine,t)}</strong></div>
        ${mine.map(r=>shiftLabel(r,t)).join('')||'<p class="ts-hint">No shifts yet this week.</p>'}</section>
      </div>`;
  }
  const weekdays=calendar?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  function calendarView(span,shifts,t,memberColor){
    const today=dateOf(t);
    const shortTime=ms=>{
      const m=Math.round(ms/60000);
      return m%60?Math.floor(m/60)+'h'+pad(m%60):Math.floor(m/60)+'h';
    };
    const chip=(r,label)=>{
      const ms=net(r,t),status=r.end?'':r.paused?'On break':'Working';
      const summary=[r.name,r.projectName,label,...(r.workDay?['Full day',r.clockedAt?clock(r.clockedAt):'']:[clock(r.start),r.end?clock(r.end):status,duration(ms)]),r.notes].filter(Boolean).join(' · ');
      const initials=r.name.trim().split(/\s+/).map(n=>Array.from(n)[0]).slice(0,2).join('').toUpperCase();
      return button('edit',`
        <span class="tr-chip-name">${esc(r.name)}</span><span class="tr-initials">${esc(initials)}</span>
        <b>${r.workDay?'1d':shortTime(ms)}</b>
        <span class="tr-chip-job">${status?'<em>'+status+' · </em>':''}${esc(r.projectName)}</span>`,
        'tr-chip'+(status?' tr-running':''),`data-row="${esc(r.id)}" data-crew-color="${memberColor.get(r.member)}"
        title="${esc(summary)}" aria-label="Edit shift · ${esc(summary)}"`);
    };
    const cells=span.days.map(d=>{
      const entries=shifts.get(d)||[],label=fmt(d),n=+d.slice(-2),attr=`data-day-key="${d}"`;
      const complete=entries.filter(r=>r.end),total=sum(complete,t),days=dayCount(complete);
      const summary=[days?days+'d':'',total?shortTime(total):''].filter(Boolean).join(' + ');
      const dayLabel=`<time datetime="${d}"${d===today?' aria-current="date"':''}>${n}</time>`;
      const show=`${attr} title="View ${label}" aria-label="Show ${label}, ${entries.length} shifts, ${timeTotal(complete,t)} completed"`;
      const add=`${attr} title="Add time on ${label}" aria-label="Add time on ${label}"`;
      const heading=d<=today?button('quick',dayLabel+(summary?'<span>'+summary+'</span>':''),'tr-date-number',
        `${attr} aria-label="${entries.length?'Edit':'Log'} time on ${label}"`):dayLabel;
      const max=state.range==='week'?entries.length:3;
      return `<div ${attr} ${calendar&&state.date===d?'data-active-day':''} class="tr-cell${d===today?' tr-today':''}${d>today?' tr-future':''}${entries.length?' tr-filled':''}">
        <div class="tr-day-head">${heading}${d<=today?button('add','+','tr-add-day',add):''}</div>
        ${entries.slice(0,max).map(r=>chip(r,label)).join('')}
        ${entries.length>max?button('inspect','+'+(entries.length-max)+'<span> more</span>','tr-more',show):''}
      </div>`;
    });
    const start=(parse(span.start).getDay()+(calendar?0:6))%7;
    const blank='<div class="tr-blank" aria-hidden="true"></div>';
    return `<div class="tr-calendar" role="group" aria-label="${span.title} timesheet calendar">
      ${weekdays.map(n=>'<span class="tr-weekday">'+n+'</span>').join('')}
      ${blank.repeat(start)}${cells.join('')}${blank.repeat((7-(start+cells.length)%7)%7)}
    </div>`;
  }
  function adminView(){
    const t=now(),{rows,filtered,span}=selection();
    const done=rows.filter(r=>r.end),live=rows.filter(r=>!r.end);
    const icon=path=>`<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="${path}"/></svg>`;
    const editIcon=icon('M4 20l1-5L17 3l4 4-12 12zM14 6l4 4');
    const inCalendar=state.range!=='day'&&state.view==='calendar'&&!state.filterDay&&!state.calendar;
    const memberColor=new Map(roster.map(({key})=>[key,faces.findIndex(m=>m.key===aliases.get(key))%6]));
    const missing=done.filter(r=>workerSlot(r.name,r.member)!=='owner'&&r.rate==null).length;
    const pay=done.some(r=>r.rate!=null)?money(totalWages(done)):'';
    const groupHours=byPerson(done).map(group=>`<span ${inCalendar?'data-crew-color="'+memberColor.get(group[0].member)+'"':''}>${esc(group[0].name)} <b>${timeTotal(group,t,true)}</b></span>`).join('');
    const entry=r=>{
      const start=workDate(r),overnight=r.end&&dateOf(r.end)!==start;
      const finish=r.end?clock(r.end)+(overnight?' · '+fmt(dateOf(r.end),{month:'short',day:'numeric'}):''):r.paused?'On break':'Working';
      const rest=paused(r,t),amount=r.workDay?'1 day':duration(net(r,t));
      const times=r.workDay?'Full day'+(r.clockedAt?' · '+clock(r.clockedAt):''):clock(r.start)+' – '+finish;
      return button('edit',`
        <span class="tr-date">${fmt(start)}</span>
        <strong class="tr-name">${esc(r.name)}</strong>
        <span class="tr-job">${esc(r.projectName)}${r.notes?`<small>${esc(r.notes)}</small>`:''}</span>
        <span class="tr-clock"><span>${times}</span></span>
        <span class="tr-rest">${rest?Math.round(rest/60000)+' min':'—'}</span>
        <strong class="tr-hours">${amount}</strong>
        <span class="tr-pencil">${editIcon}</span>`,
        'tr-line'+(r.end?'':' tr-live'),`data-row="${esc(r.id)}" title="Edit shift" aria-label="Edit ${esc(r.name)} · ${fmt(start)} · ${esc(r.projectName)} · ${times} · ${Math.round(rest/60000)} min break · ${amount}"`);
    };
    const shifts=new Map();
    for(const r of filtered){
      const d=workDate(r);
      if(!shifts.has(d))shifts.set(d,[]);
      shifts.get(d).push(r);
    }
    for(const entries of shifts.values())entries.reverse();
    const dates=()=>span.days.map(d=>{
      const closed=(shifts.get(d)||[]).filter(r=>r.end);
      return button('day',`<span>${+d.slice(-2)}</span><strong>${closed.length?timeTotal(closed,t,true):'–'}</strong>`,
        'ts-day'+(closed.length?' has-hours':'')+(dateOf(t)===d?' ts-today':''),
        `data-day-key="${d}" aria-label="${fmt(d)} · ${timeTotal(closed,t)} completed" aria-pressed="${state.filterDay===d}"`);
    }).join('');
    return `<div class="ts-admin tr-board">
      ${calendar?'':`<div class="ts-top">
        <h2>Timesheet</h2>
        <div class="ts-nav">
          ${button('prev','‹','','aria-label="Previous period"')}
          ${button('calendar',span.title+icon('M6 9l6 6 6-6'),'tr-period',`aria-expanded="${!!state.calendar}" title="Filter by day"`)}
          ${button('next','›','','aria-label="Next period"')+button('today','Today','ts-plain')}
        </div>
        <div class="tr-switches">
          <div class="ts-modes" role="group" aria-label="Timesheet period">${[['week','Week'],['month','Month']].map(([k,v])=>button('range',v,'',`data-value="${k}" aria-pressed="${state.range===k}"`)).join('')}</div>
          <div class="ts-modes" role="group" aria-label="Timesheet view">
            ${button('view',icon('M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1')+'Calendar','',`data-value="calendar" aria-pressed="${state.view==='calendar'}"`)}
            ${button('view',icon('M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13')+'List','',`data-value="list" aria-pressed="${state.view==='list'}"`)}
          </div>
        </div>
      </div>`}
      ${state.calendar?`<div class="ts-days" data-range="${state.range}">${weekdays.map(n=>'<small>'+n+'</small>').join('')}
        ${'<i></i>'.repeat((parse(span.start).getDay()+6)%7)}${dates()}</div>`:''}
      <div class="tr-filters">
        <div class="tr-people" role="group" aria-label="Show and add time for selected people">${facesHTML(chosen)}</div>
        <select aria-label="Project" data-ts-field="filterProject"><option value="">All projects</option>${jobOptions(state.filterProject)}</select>
        <div class="tr-actions">
          ${calendar&&state.range!=='day'?button('view',inCalendar?icon('M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13'):icon('M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1'),'tr-layout',`data-value="${inCalendar?'list':'calendar'}" aria-label="Show ${inCalendar?'list':'calendar'}" title="Show ${inCalendar?'list':'calendar'}"`):''}
          ${button('add','+ Add time','ts-primary',calendar&&state.range==='day'&&state.date>dateOf(t)?'disabled title="Choose today or an earlier date"':'')}
          <details class="tr-tools"><summary aria-label="Timesheet tools" title="Timesheet tools">•••</summary><div>
          ${button('refresh',icon('M20 4v6h-6m6 0A8 8 0 1 0 19 16'),'ts-plain','aria-label="Refresh timesheet" title="Refresh"')}
          ${button('export',icon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4')+'Shifts CSV','',rows.length?'':'disabled')}
          ${button('summary','Totals CSV','ts-primary',rows.length?'':'disabled')}
          </div></details>
        </div>
      </div>
      <p data-time-message role="status"></p>
      <section class="tr-review" aria-label="Crew time">
        <div class="tr-sums" ${calendar&&inCalendar&&!rows.length?'hidden':''}>
          <div><small>Completed</small><strong>${timeTotal(done,t)}</strong></div>
          ${groupHours}
          ${pay||missing?`<span class="tr-pay">Crew pay${missing?' · '+missing+' missing rate':''}<b>${pay||'—'}</b></span>`:''}
          ${live.length?`<span class="tr-open">${live.length} open · ${duration(sum(live,t))} so far</span>`:''}
          ${state.filterDay?button('clear',fmt(state.filterDay)+' ×','',`aria-label="Clear day filter"`):''}
        </div>
        ${inCalendar?(calendar?'':calendarView(span,shifts,t,memberColor)):rows.length?`<div class="tr-lines">
          <div class="tr-head"><span>Date</span><span>Crew</span><span>Project</span><span>Start – Finish</span><span>Break</span><span>Net time</span><span>Edit</span></div>
          ${live.map(entry).join('')}${done.map(entry).join('')}
        </div>`:`<div class="tr-none">No time entries for ${state.filterDay?fmt(state.filterDay):state.range==='day'?fmt(state.date):span.title}.</div>`}
      </section>
      ${!shared?'<small>Demo workspace · saved on this device</small>':''}
    </div>`;
  }
  function paintCalendar(){
    if(!db||!el._paintTime||!valid())return;
    const t=now(),shifts=new Map();
    const span=period(state);
    // Include the visible neighboring dates without adding them to this month's totals.
    const start=state.range==='month'?shift(span.start,-parse(span.start).getDay()):span.start;
    const end=state.range==='month'?shift(span.end,6-parse(span.end).getDay()):span.end;
    for(const row of db.rows){
      if(!matching(row))continue;
      const d=workDate(row);
      if(d<start||d>end)continue;
      const finish=row.end||t;
      const amount=row.workDay?'Full day':row.end?duration(net(row,t)):row.paused?'On break':'Working';
      const description=[row.name,row.projectName,amount,!row.workDay&&clock(row.start),
        !row.workDay&&row.end&&clock(row.end),row.notes].filter(Boolean).join(' · ');
      if(!shifts.has(d))shifts.set(d,[]);
      shifts.get(d).unshift({id:row.id,name:row.name,project:row.projectName,amount,description,
        color:faces.findIndex(m=>m.key===aliases.get(row.member)),
        start:row.workDay?'':hm(row.start),end:row.workDay?'':dateOf(finish)>d?'24:00':hm(finish)});
    }
    el._paintTime(shifts,!!state.filterProject||chosen.size!==faces.length);
  }
  function draw(){
    if(!valid()||!db)return;
    const y=el.scrollTop;
    el.innerHTML=state.crew?crewView():adminView();
    notify(message,warning);el.scrollTop=y;
    if(calendar)paintCalendar();
  }
  function addName(){
    const dlg=editor=document.createElement('dialog');dlg.className='ts-dialog time-board';
    dlg.innerHTML=`<form><h2>Who’s working?</h2>
      <label>Name<input name="worker" required autocomplete="off" maxlength="100" autofocus></label>
      <small>This name is saved with the first shift. Manage phone sign-ins in Portals.</small>
      <div class="ts-tools">${button('cancel','Cancel')}<button type="submit" class="ts-primary">Continue</button></div></form>`;
    document.body.append(dlg);
    dlg.querySelector('[data-ts=cancel]').onclick=()=>dlg.close();
    dlg.onsubmit=e=>{
      e.preventDefault();
      const name=dlg.querySelector('input').value.trim();if(!name)return;
      const match=roster.find(m=>m.key===aliases.get(workerKey(name))||workerKey(m.name)===workerKey(name));
      if(!match)names.push(name);
      state.member=match?.key||workerKey(name);prepare();dlg.close();
    };
    dlg.onclose=()=>{dlg.remove();editor=null;draw();};
    dlg.showModal();
  }
  // The same date can have several individual shifts. A chip always opens its own entry.
  function quickDay(d){
    const rows=db.rows.filter(r=>matching(r)&&workDate(r)===d);
    if(rows.length<2)return punch(rows[0],d);
    const dlg=editor=document.createElement('dialog');
    dlg.className='ts-dialog time-board tr-pick';
    dlg.setAttribute('aria-label','Edit time on '+fmt(d));
    dlg.innerHTML=`<div class="ts-top"><h3>${fmt(d)}</h3>${button('cancel','×','ts-plain','aria-label="Close"')}</div>
      ${rows.map((r,i)=>button('row',`<strong>${esc(r.name)}</strong><span>${esc(r.projectName)}</span><b>${r.workDay?'Full day':clock(r.start)} ›</b>`,'tr-pick-row',`data-index="${i}"`)).join('')}
      ${button('new','+ Add time','ts-primary')}`;
    document.body.append(dlg);
    dlg.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      dlg.close();
      if(b.dataset.ts!=='cancel')punch(rows[b.dataset.index],d);
    };
    dlg.onclose=()=>{dlg.remove();if(editor===dlg)editor=null;};
    dlg.showModal();
  }

  function punch(r,d){
    const today=dateOf(now()),date=r?workDate(r):d||state.filterDay||today;
    const active=projects.filter(j=>j.status==='active');
    const usualProject=state.filterProject||active.find(j=>j.id===state.project)?.id||(active.length===1?active[0].id:'');
    const orderedJobs=[...active,...projects.filter(j=>j.status!=='active')];
    function projectChoices(day){
      const ids=!r&&day&&calendar?.scheduledProjectIds?.(day);
      if(!ids?.size)return '<option value="">Choose project</option>'+jobOptions(r?.project||usualProject,orderedJobs);
      // Only use real, accessible jobs, never a name retained from an old time entry.
      const scheduled=orderedJobs.filter(j=>ids.has(j.id)&&db.projects.some(p=>p.id===j.id));
      const selected=ids.size===1?scheduled[0]?.id:scheduled.find(j=>j.id===state.filterProject)?.id;
      const others=orderedJobs.filter(j=>!scheduled.includes(j));
      const group=(name,list)=>list.length?`<optgroup label="${name}">${jobOptions(selected,list)}</optgroup>`:'';
      return '<option value="">Choose project</option>'+group('Scheduled for this day',scheduled)+group('Other projects',others);
    }
    let daily=!r||!!r.workDay,saving=false;
    const picked=r?new Set([aliases.get(r.member)]):new Set(chosen);
    const dlg=editor=document.createElement('dialog');
    dlg.className='ts-dialog time-board tr-punch';
    if(calendar)dlg.dataset.calendarAudio='';
    dlg.setAttribute('aria-label',r?'Edit time':'Clock in');
    const symbol=path=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    const adjust=symbol('M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2M12 4v4m-5 2v4m7 2v4');
    const timed=r&&!r.workDay,opened=now();
    const fields=faces.map((m,i)=>m.slot==='owner'?'':`<label data-wage="${i}">${esc(m.name)}
      <input name="rate${i}" type="number" min="0" max="9999999" inputmode="decimal" step=".01" placeholder="Not set"></label>`).join('');
    dlg.innerHTML=`<form>
      <div class="tr-bar">
        ${button('cancel',symbol('M6 6l12 12M6 18L18 6'),'ts-plain','aria-label="Close" autofocus')}
        <label class="tr-date-field"><span></span><input type="date" aria-label="Work date" name="date" value="${date}" max="${today}" required></label>
        ${button('options',adjust,'ts-plain','aria-expanded="false" aria-label="Time settings" title="Time settings"')}
      </div>
      <div class="tr-people" role="group" aria-label="Who's working">${facesHTML(picked,!!r)}</div>
      <div class="tr-context">
        <select required name="project" aria-label="Project">${projectChoices(date)}</select>
        ${button('hourly','Full day','tr-basis','aria-label="Switch to hourly"')}
      </div>
      <div class="tr-clock-fields" hidden>
        <div class="ts-pair">
          <label>Start<input name="start" type="time" value="${timed?hm(r.start):''}"></label>
          <label>Finish<input name="end" type="time" value="${timed?hm(r.end||opened):''}"></label>
          <label>Break (min)<input name="break" type="number" min="0" step="1" inputmode="numeric" value="${timed?Math.round(paused(r,now())/60000):0}"></label>
          <label>Worked<output>—</output></label>
        </div>
        <small data-live-hint>Leave both times blank to start the clock now.</small>
      </div>
      <div class="tr-options" hidden>
        <label data-finish>Finish date<input name="finishDate" type="date" value="${timed?dateOf(r.end||now()):date}"></label>
        ${r?`<label>Person<select name="member">${memberOptions(r.member)}</select></label>`:
          `<label>Additional person<input name="person" maxlength="100" placeholder="New name" autocomplete="off"></label>`}
        <section class="tr-rates"><h3></h3><div>${fields}</div><small></small></section>
        <label>Notes<textarea name="notes" maxlength="500" rows="2">${esc(r?.notes||'')}</textarea></label>
        ${r?button('remove','Delete entry','ts-danger'):''}
      </div>
      <div class="tr-submit">
        <p class="ts-error" role="alert"></p>
        <div class="tr-rim"><button class="tr-clock-button" type="submit">Clock in</button></div>
      </div>
    </form>`;
    document.body.append(dlg);
    const form=dlg.querySelector('form'),f=form.elements,$=sel=>form.querySelector(sel);
    const submit=$('[type=submit]'),settings=$('.tr-options'),basis=$('.tr-basis');
    const rateInputs=[...form.querySelectorAll('[data-wage]')],scratch=new Map();
    const error=msg=>{$('[role=alert]').textContent=msg;};
    const showOptions=on=>{
      settings.hidden=!on;$('[data-ts=options]').setAttribute('aria-expanded',String(on));
    };
    const people=()=>r?[roster.find(m=>m.key===f.member.value)]:faces.filter(m=>picked.has(m.key));
    function update(){
      const dayKey=f.date.value,live=!daily&&!r&&dayKey===today&&!f.start.value&&!f.end.value;
      $('.tr-date-field span').textContent=dayKey?(dayKey===today?'Today · ':'')+fmt(dayKey,dayKey===today?{month:'short',day:'numeric'}:undefined):'Work date';
      basis.textContent=daily?'Full day':'Hourly';
      basis.setAttribute('aria-label',daily?'Full day. Switch to hourly':'Hourly. Switch to full day');
      basis.setAttribute('aria-pressed',String(!daily));
      $('.tr-clock-fields').hidden=daily;$('[data-finish]').hidden=daily;
      $('[data-live-hint]').hidden=!live;
      for(const field of [f.start,f.end,f.break,f.finishDate])field.disabled=daily;
      dlg.classList.toggle('tr-compact',!!r||!daily||!settings.hidden);
      const p=values();
      $('output').textContent=p.end>p.start+p.breakMs?duration(p.end-p.start-p.breakMs):'—';
      submit.textContent=r?(r.end?'Save changes':'Clock out'):daily||live?'Clock in':'Save time';
      const selected=new Set(people().map(m=>aliases.get(m.key)));
      let any=false;
      for(const label of rateInputs){
        const m=faces[+label.dataset.wage],input=label.querySelector('input');
        input.disabled=label.hidden=!selected.has(m.key);any||=!label.hidden;
        const key=m.key+':'+daily;
        if(input.dataset.basis!==key){
          if(input.dataset.basis)scratch.set(input.dataset.basis,input.value);
          const cents=r&&m.key===aliases.get(r.member)&&daily===!!r.workDay&&r.rate!=null?r.rate:defaultRate(m,daily);
          input.value=scratch.get(key)??(cents==null?'':(cents/100).toFixed(2));input.dataset.basis=key;
        }
      }
      $('.tr-rates').hidden=!any;
      $('.tr-rates h3').textContent=daily?'Day rates ($)':'Hourly rates ($)';
      $('.tr-rates small').textContent='Estimated crew pay only. Your time is excluded.';
    }
    function values(){
      const date=f.date.value;
      const stamp=(d,time,existing)=>existing&&d===dateOf(existing)&&time===hm(existing)?existing:new Date(d+'T'+time).getTime();
      const live=!daily&&!r&&date===today&&!f.start.value&&!f.end.value;
      const [start,end]=daily&&date?dayBounds(date):live?[now(),null]:
        [stamp(date,f.start.value,timed&&r.start),stamp(f.finishDate.value,f.end.value,timed&&(r.end||opened))];
      const breakMs=daily?0:timed&&r.end&&Number(f.break.value)===Math.round(r.breakMs/60000)?r.breakMs:Number(f.break.value)*60000;
      return {project:f.project.value,start,end,breakMs,notes:f.notes.value.trim(),live,workDay:daily?date:null,clockedIn:daily&&!r&&date===today};
    }
    let projectDate=date;
    f.date.oninput=f.date.onchange=()=>{
      const day=f.date.value;
      if(!day||day===projectDate)return;
      projectDate=day;f.finishDate.value=day;
      if(!r&&calendar?.scheduledProjectIds)f.project.innerHTML=projectChoices(day);
      update();
    };
    if(r)f.member.onchange=()=>{
      picked.clear();picked.add(aliases.get(f.member.value));$('.tr-people').innerHTML=facesHTML(picked,true);update();
    };
    form.oninput=()=>{error('');update();};form.onchange=update;
    const before=r?{id:r.id,revision:r.revision}:{};
    form.onsubmit=async e=>{
      e.preventDefault();if(saving||busy||!valid())return;
      const p=values(),list=people(),name=f.person?.value.trim();
      if(name){
        if(workerKey(name)==='n:owner')return error('Use the portrait for '+ownerLabel+' instead.');
        if(faces.some(m=>workerKey(m.name)===workerKey(name)))return error('Use the portrait for '+name+' instead.');
        list.push({key:workerKey(name),name});
      }
      if(!list.length)return error('Tap a portrait to choose who worked.');
      if(!p.project)return error('Choose a project.');
      if(!daily&&!p.live&&(!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.end<=p.start||p.breakMs<0||p.breakMs>=p.end-p.start))
        return error('Check both times and the break. For overnight work, change the finish date in settings.');
      if(p.live&&p.breakMs)return error('Enter both times to deduct a break.');
      if(!daily&&p.end>now()+60000)return error('Finish time cannot be in the future.');
      const batch=list.map(m=>{
        const i=faces.findIndex(a=>a.key===aliases.get(m.key));
        const rate=f['rate'+i]?.value;
        return {member:m.key,name:m.name,rate:rate?Math.round(+rate*100):null};
      });
      const conflict=batch.find(m=>db.rows.some(x=>x.id!==r?.id&&aliases.get(x.member)===(aliases.get(m.member)||m.member)&&
        (!x.end||p.start<x.end)&&(!p.end||p.end>x.start)));
      if(conflict)return error(conflict.name+' already has time here. Edit that entry or deselect them.');
      const payload=r?{action:'save',...before,...p,...batch[0]}:{action:'saveMany',...p,people:batch};
      saving=true;error('');dlg.setAttribute('aria-busy','true');
      submit.classList.add('tr-pressed');
      const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
      const result=await Promise.all([request(payload,p.live?'Clock started.':(daily?'Full day':'Time')+' saved for '+list.map(m=>m.name).join(', ')+'.'),
        new Promise(resolve=>setTimeout(resolve,motion?530:0))]);
      if(result[0]){
        state.project=p.project;state.date=f.date.value;state.filterDay='';state.calendar=false;
        if(state.filterProject)state.filterProject=p.project;
        if(!r)chosen=new Set(batch.map(m=>aliases.get(m.member)||m.member));
        else chosen.add(aliases.get(batch[0].member));
        remember();draw();dlg.close();calendar?.onSave(state.date);
      }
      saving=false;dlg.removeAttribute('aria-busy');submit.classList.remove('tr-pressed');
    };
    form.addEventListener('invalid',e=>{if(settings.contains(e.target)){showOptions(true);update();}},true);
    dlg.onclick=async e=>{
      const b=e.target.closest('[data-ts]');if(!b||busy||saving)return;
      const act=b.dataset.ts;error('');
      if(calendar&&act!=='cancel')window.HubSounds?.playCalendar?.('tap');
      if(act==='cancel')return dlg.close();
      if(act==='hourly')daily=!daily;
      if(act==='options')showOptions(settings.hidden);
      if(act==='person'){
        const key=b.dataset.key;
        if(picked.has(key))picked.delete(key);else picked.add(key);
        b.setAttribute('aria-pressed',String(picked.has(key)));
      }
      if(act==='remove'&&r&&confirm('Delete this entry for '+r.name+'?')&&await request({action:'remove',...before},'Entry deleted.'))return dlg.close();
      update();
    };
    dlg.oncancel=e=>{if(saving||busy)e.preventDefault();};
    dlg.onclose=()=>{dlg.remove();if(editor===dlg)editor=null;};
    update();dlg.showModal();
  }
  function missedTime(){
    const person=state.member;
    const projectId=state.project;
    const date=dateOf(now());
    const jobs=projects.filter(j=>!state.crew||j.status==='active'&&(!roster.find(m=>m.key===person)?.projects||roster.find(m=>m.key===person).projects.includes(j.id)));
    const currentWorker=roster.find(m=>m.key===person);
    const dlg=editor=document.createElement('dialog');dlg.className='ts-dialog time-board';
    dlg.setAttribute('aria-label','Add missed time');
    dlg.innerHTML=`<form>
      <h2>Add missed time</h2><strong>${esc(currentWorker?.name)}</strong>
      <label>Project<select required name="project"><option value="">Choose a job</option>${jobOptions(projectId,jobs)}</select></label>
      <div class="ts-pair">
        <label>Start date<input type="date" name="date" value="${date}" required></label>
        <label>Start<input type="time" name="start" value="" required></label>
        <label>Finish date<input type="date" name="finishDate" value="${date}" required></label>
        <label>Finish<input type="time" name="end" value="" required></label>
      </div>
      <div class="ts-pair"><label>Break (minutes)<input type="number" inputmode="numeric" name="break" min="0" step="1" required value="0"></label>
        <label>Hours worked<output>–</output></label></div>
      <label>Notes (optional)<textarea name="notes" rows="2" maxlength="500"></textarea></label>
      <p role="alert" class="ts-error"></p>
      <div class="ts-tools">${button('cancel','Cancel')}<button type="submit" class="ts-primary">Save time</button></div>
    </form>`;
    document.body.append(dlg);
    const form=dlg.querySelector('form'),f=form.elements;
    const error=msg=>dlg.querySelector('[role=alert]').textContent=msg;
    const values=()=>{
      const data=Object.fromEntries(new FormData(form));
      const start=new Date(data.date+'T'+data.start).getTime(),end=new Date(data.finishDate+'T'+data.end).getTime();
      const breakMs=Number(data.break)*60000,m=currentWorker;
      return {name:m?.name,member:m?.key,project:data.project,start,end,breakMs,notes:data.notes.trim()};
    };
    function update(){
      const p=values(),total=p.end-p.start-p.breakMs;
      form.querySelector('output').textContent=total>0?duration(total):'–';
    }
    f.date.onchange=()=>{f.finishDate.value=f.date.value;update();};form.oninput=update;form.onchange=update;
    form.onsubmit=async e=>{
      e.preventDefault();if(!valid()||busy)return;
      const p=values();
      if(!p.name)return error('Choose a name.');
      if(!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.end<=p.start||p.breakMs<0||p.breakMs>=p.end-p.start)return error('Check the finish time and unpaid break.');
      if(p.end>now()+60000)return error('Finish time cannot be in the future.');
      if(checkOverlap(db.rows,p))return error('These hours overlap another shift for this person.');
      if(await request({action:'save',...p},'Time saved.')){
        state.member=p.member;state.project=p.project;remember();
        draw();dlg.close();
      }
    };
    dlg.onclick=async e=>{
      const act=e.target.closest('button')?.dataset.ts;
      if(act==='cancel')dlg.close();
    };
    dlg.onclose=()=>{dlg.remove();editor=null;};
    update();dlg.showModal();
  }
  function refresh(){
    if(!valid()||editor?.open||busy||document.hidden||calendar&&el.closest('.field-calendar')?.dataset.face!=='time')return;
    request();
  }
  el._refreshHours=refresh;
  el.onchange=e=>{
    const field=e.target.dataset.tsField;
    if(!field||!valid())return;
    if(field==='member'&&e.target.value==='new'&&!locked)return addName();
    state[field]=e.target.value;message='';state.filterDay='';
    if(field==='member'||field==='project')remember();
    draw();
  };
  const handleButton=async b=>{
    if(!b||busy||!valid()||b.getAttribute('aria-disabled')==='true')return;
    if(b.closest('.tr-tools'))b.closest('.tr-tools').open=false;
    const act=b.dataset.ts,t=now();
    if(act==='refresh'){await request({},'Up to date.');if(!warning)notify('Up to date.');return;}
    if(!db)return;
    message='';warning=false;
    if(act==='preview'||act==='admin'){if(crewOnly)return;state.crew=act==='preview';el.scrollTop=0;}
    else if(act==='add')return state.crew?missedTime():punch(null,b.dataset.dayKey||state.filterDay||(calendar&&state.date<=dateOf(t)?state.date:undefined));
    else if(act==='quick'&&!state.crew)return quickDay(b.dataset.dayKey);
    else if(act==='person'&&!state.crew){
      const key=b.dataset.key;
      if(chosen.has(key))chosen.delete(key);else chosen.add(key);
      remember();
      draw();[...el.querySelectorAll('[data-ts=person]')].find(x=>x.dataset.key===key)?.focus({preventScroll:true});return;
    }
    else if(act==='edit'&&!state.crew){
      const row=db.rows.find(r=>r.id===b.dataset.row);
      if(row)return punch(row);
      return notify('Shift no longer available. Refresh the timesheet.',true);
    }
    else if(act==='calendar')state.calendar=!state.calendar;
    else if(act==='view'){
      state.view=b.dataset.value;state.filterDay='';state.calendar=false;
      if(!calendar)try{localStorage.setItem(key+':view',state.view);}catch{}
    }
    else if(act==='export'||act==='summary'){
      const {rows,span}=selection();
      if(rows.length)download(rows,t,state.filterDay||span.start+'-'+span.end,act==='summary',workerSlot);
      return;
    }
    else if(act==='range'){state.range=b.dataset.value;state.filterDay='';}
    else if(act==='today'){state.date=dateOf(t);state.filterDay='';}
    else if(act==='prev'||act==='next'){
      const n=act==='prev'?-1:1;
      state.date=state.range==='month'?month(state.date,n):shift(state.date,7*n);state.filterDay='';
    }else if(act==='day'||act==='inspect'){state.calendar=false;state.date=b.dataset.dayKey;state.filterDay=state.filterDay===b.dataset.dayKey?'':b.dataset.dayKey;}
    else if(act==='clear')state.filterDay='';
    else if(act==='in'){
      const person=roster.find(m=>m.key===state.member);
      if(!person||!state.project)return;
      remember();
      return request({action:'in',member:person.key,name:person.name,project:state.project},'Clocked in.');
    }else if(['pause','resume','out'].includes(act)){
      const r=current();if(!r)return;
      return request({action:act,id:r.id,revision:r.revision},act==='out'?'Clocked out. Your time is saved.':act==='pause'?'Break started.':'Back on the clock.');
    }
    draw();
    if(!state.crew){
      const focus=act==='inspect'?'clear':act==='day'||act==='clear'?'calendar':act;
      const target=el.querySelector('[data-ts="'+focus+'"]'+(act==='range'||act==='view'?'[aria-pressed=true]':''));
      target?.focus({preventScroll:true});
      if(act==='inspect')el.querySelector('.tr-review')?.scrollIntoView({block:'nearest'});
      if(['range','prev','next','today','day','clear'].includes(act)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        el.querySelector('.tr-review')?.animate?.([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:200,easing:'ease-out'});
    }
  };
  el.onclick=e=>handleButton(e.target.closest('[data-ts]'));
  if(calendar)el._timeButton=handleButton;
  const onStorage=e=>{if(e.key===demoKey&&!shared)refresh();};
  window.addEventListener('storage',onStorage);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  let today=dateOf(now());
  const timer=setInterval(()=>{
    if(!valid()){dispose();return;}
    if(!db||document.hidden||editor?.open||busy)return;
    const t=now(),r=current();
    if(today!==dateOf(t)){if(state.date===today)state.date=dateOf(t);today=dateOf(t);draw();}
    if(state.crew&&r){
      const value=el.querySelector('[data-elapsed]');
      if(value)value.textContent=duration(net(r,t));
      const rest=el.querySelector('[data-break-total]');
      if(rest)rest.textContent=Math.floor(paused(r,t)/60000);
    }
    if(Date.now()-lastSync>30000){lastSync=Date.now();refresh();}
  },3000);
  function dispose(){
    if(disposed)return;
    document.removeEventListener('visibilitychange',refresh);
    disposed=true;clearInterval(timer);window.removeEventListener('storage',onStorage);window.removeEventListener('focus',refresh);
    editor?.close();el._refreshHours=null;el._stopTime=null;el._syncTimePeriod=null;el._timeButton=null;el._paintTime=null;el.onchange=el.onclick=null;
  }
  el._stopTime=dispose;
  el.innerHTML='<div class="ts-empty">Loading timesheet…</div>';
  const ready=Promise.resolve().then(()=>request());
  if(calendar)el._timeReady=ready;
}
root.HubTime={mount,projectWages};
})(globalThis);

(function(root){
'use strict';
const S=root.OpsStore;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function mount({projectId=''}={}){
  const el=document.createElement('div');el.className='home-base-host';
  el.innerHTML=`<div class="home-root">
    <nav class="time-board ts-portal-nav" aria-label="Crew Portal">
      <button data-tab="time" aria-pressed="true">Time clock</button>
      <button data-tab="jobs" aria-pressed="false">Active projects</button>
      <button data-exit>Sign out</button>
    </nav>
    <div class="home-scroll">
      <section id="crew-time"></section>
      <section id="crew-projects" hidden><p data-home-status role="status"></p><div data-job-list></div></section>
    </div></div>`;
  const board=el.querySelector('#crew-time'),jobs=el.querySelector('#crew-projects'),status=jobs.querySelector('[data-home-status]');
  HubTime.mount(board,{crewOnly:true,project:projectId});
  function drawJobs(){
    const active=S.data.projects.filter(p=>p.status==='active');
    const open=new Set([...jobs.querySelectorAll('[open][data-crew-project]')].map(e=>e.dataset.crewProject));
    const list=jobs.querySelector('[data-job-list]');
    list.innerHTML=active.map(p=>{
      const c=S.data.clients.find(c=>c.id===p.client_id);
      return `<details class="home-section" data-crew-project="${esc(p.id)}" ${open.has(p.id)||p.id===projectId?'open':''}>
        <summary>${esc(p.name)}</summary><div class="crew-contact">
          ${c?`<strong>${esc(c.name)}</strong>`:''}
          ${c?.phone?`<a href="tel:${esc(c.phone.replace(/[^+\d]/g,''))}">${esc(c.phone)}</a>`:''}
          ${c?.email?`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`:''}
          ${p.address?`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address)}" target="_blank" rel="noopener">${esc(p.address)}</a>`:''}
        </div><div class="crew-project-lists">
          ${[['punch','Punch list'],['tool','Tools'],['material','Materials']].map(([kind,title])=>{
            const tasks=S.data.field_items.filter(i=>i.project_id===p.id&&(i.kind===kind||kind==='material'&&i.kind==='supply'));
            return `<section class="home-panel"><h3>${title}</h3>${tasks.map(i=>`<label class="home-check"><input type="checkbox" data-home-complete="${esc(i.id)}" ${i.status==='done'?'checked':''}><span>${esc(i.title)}${i.details?`<small>${esc(i.details)}</small>`:''}</span></label>`).join('')||'<p>No items yet.</p>'}</section>`;
          }).join('')}</div></details>`;
    }).join('')||'<p>No active projects assigned.</p>';
  }
  el.onclick=async e=>{
    const b=e.target.closest('[data-tab],[data-exit]');if(!b)return;
    if(b.hasAttribute('data-exit')){await S.signOut().catch(()=>{});return;}
    const showJobs=b.dataset.tab==='jobs';
    board.hidden=showJobs;jobs.hidden=!showJobs;
    el.querySelectorAll('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
    el.querySelector('.home-scroll').scrollTop=0;
    if(showJobs){
      status.textContent='Loading projects…';
      try{await S.reload();status.textContent='';drawJobs();}
      catch(err){status.textContent=err.message;}
    }else board._refreshHours?.();
  };
  jobs.onchange=async e=>{
    const t=e.target;if(!t.matches('[data-home-complete]'))return;
    const item=S.data.field_items.find(i=>i.id===t.dataset.homeComplete);if(!item)return;
    t.disabled=true;
    try{
      const next=t.checked?'done':'open';
      if(S.mode==='demo')await S.save('field_items',{...item,status:next});
      else await S.portalRequest({action:'task',taskId:item.id,status:next});
      status.textContent='';
    }catch(err){t.checked=!t.checked;status.textContent=err.message;}
    finally{t.disabled=false;}
  };
  return el;
}
root.HomeBase={mount};
})(globalThis);
