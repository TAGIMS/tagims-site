// Owner view of canonical Business Center records. No mirrored client/project store.
let projectBillingRenderId=0;
const projectBillingIcons={
    dashboard:'M5 3h7M5 3v18h16v-7M14 3h7v7M21 3 10 14',
    estimates:'M13 3H5a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-6M8 8h3M8 12h2m2 .4L19.5 5a1.8 1.8 0 0 1 2.5 2.5L14.5 15l-3.5 1 1-3.6Z',
    materials:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    invoices:'M5 3h10l4 4v14H5zM15 3v5h4M14 11h-3a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3h-3m2-7v8',
    changes:'M4 10a8 8 0 0 1 14-3l2 2m0-5v5h-5m5 5A8 8 0 0 1 6 17l-2-2m0 5v-5h5',
    payments:'M3 8a2 2 0 0 1 2-2l12-3v4M3 8v10a2 2 0 0 0 2 2h15V7H5M21 11h-5a2.5 2.5 0 0 0 0 5h5zM17 13.5h.1',
    receipts:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6m-6 3h3',
    report:'M3 4v16h18M8 16v-5m5 5V4m5 12V8'
};
function projectBillingIcon(id){
  return `<svg class="pr-symbol" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${projectBillingIcons[id]}"/></svg>`;
}
window.OpsProjectPortal=({S,D,esc,button,ledger,disclosure,notesView,fieldRows,recordForm,area,stageRail,stageNames,dueLabel,phoneDisplay,jobInfo,glyph,desk,businessDate})=>{
  const billingKeys=['estimates','materials','invoices','changes','payments','receipts','report'];
  const resolveView=focus=>({opsNotes:'notes',opsEstimate:'estimates',opsReview:'estimates',details:'financials',schedule:'financials',decision:'financials',crew:'financials',overview:'estimates',billing:'estimates'})[focus]||focus;
  const sectionFor=focus=>resolveView(focus)==='financials'||billingKeys.includes(resolveView(focus))?'billing':resolveView(focus);
  function loadDocuments(root){
    const placeholder=root.querySelector('[data-billing-panel]:not([hidden]) template[data-billing-docs]');
    if(placeholder)placeholder.replaceWith(placeholder.content);
  }
  function show(root,id){
    const pane=root.closest('.jd-detail')||root.closest('.ops-root');
    const nav=root.querySelector('.pr-tabs');
    // Keep the tab row at the same viewport position across tall, empty and lazy panels.
    const scroll=pane?.scrollTop||0;
    const tabY=()=>nav.getBoundingClientRect().top-pane.getBoundingClientRect().top;
    const before=scroll&&nav?Math.max(0,tabY()):0;
    if(scroll&&nav){
      pane.style.scrollbarGutter='stable';
      // Measure its in-flow position even when the tabs are stuck at the top.
      nav.style.position='static';
    }
    id=resolveView(id);
    if(id==='financials'){root.querySelector('.job-finances').open=true;id='estimates';}
    const active=sectionFor(id);
    for(const s of root.querySelectorAll('[data-pp-section]'))s.hidden=s.dataset.ppSection!==active;
    for(const tab of root.querySelectorAll('.pr-tabs [role=tab]')){
      tab.setAttribute('aria-selected',String(tab.dataset.id===id));
      tab.tabIndex=(tab.dataset.id===id||(active!=='billing'&&tab.dataset.id==='estimates'))?0:-1;
    }
    for(const panel of root.querySelectorAll('[data-billing-panel]'))panel.hidden=panel.dataset.billingPanel!==id;
    if(active==='billing')loadDocuments(root);
    if(pane&&nav){
      const section=root.querySelector('[data-pp-section]:not([hidden])');
      if(section)section.style.minHeight=scroll?Math.max(0,pane.clientHeight-before-nav.offsetHeight)+'px':'';
      if(scroll){
        const top=pane.scrollTop+tabY()-before;
        nav.style.removeProperty('position');
        pane.scrollTop=Math.max(0,Math.round(top));
      }
    }
  }
  // Scroll inside the project only. Short panels also need room below the tab
  // row or the browser clamps the jump halfway through the photos.
  function reveal(root,focus,moveFocus=true){
    if(!root||focus==='overview')return;
    const pane=root.closest('.jd-detail')||root.closest('.ops-root');
    const finance=resolveView(focus)==='financials'||(focus==='report'&&!root.querySelector('[data-billing-panel=report]'));
    const target=root.querySelector(finance?'.job-finances':'.project-docs');
    if(!pane||!target)return;
    const section=target.querySelector('[data-pp-section]:not([hidden])');
    const nav=target.querySelector('.pr-tabs');
    if(section&&nav)section.style.minHeight=Math.max(0,pane.clientHeight-nav.offsetHeight)+'px';
    const control=finance?target.querySelector('summary'):nav?.querySelector('[aria-selected=true]')||section;
    if(moveFocus&&control){
      if(control===section)control.tabIndex=-1;
      control.focus({preventScroll:true});
    }
    const top=target.getBoundingClientRect().top-pane.getBoundingClientRect().top;
    pane.scrollTop=Math.max(0,Math.round(pane.scrollTop+top));
  }
  function switchBilling(id,button){
    const root=button.closest('.pp-root'),nav=button.closest('.pr-tabs');
    const previous=nav.querySelector('[aria-selected=true]');
    if(previous===button){reveal(root,id,false);return;}
    const from=previous?.getBoundingClientRect();
    show(root,id);
    const pane=root.closest('.jd-detail')||root.closest('.ops-root');
    if(pane&&pane.getBoundingClientRect().bottom-nav.getBoundingClientRect().bottom<Math.min(260,pane.clientHeight*.55))
      reveal(root,id,false);
    if(!from?.width||!button.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const to=button.getBoundingClientRect(),ease='cubic-bezier(.2,.8,.25,1)';
    if(!to.width)return;
    // Slide only the selection background. Text, focus rings and hit areas stay put.
    nav._selectionMotion?.cancel();
    if('KeyframeEffect' in window && 'pseudoElement' in KeyframeEffect.prototype){
      nav._selectionMotion=button.animate([
        {transform:'translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px) scaleX('+from.width/to.width+')'},
        {transform:'none'}
      ],{duration:240,easing:ease,pseudoElement:'::before'});
    }
    const panel=root.querySelector('[data-billing-panel]:not([hidden])');
    nav._panelMotion?.cancel();
    const direction=billingKeys.indexOf(id)>billingKeys.indexOf(previous?.dataset.id)?1:-1;
    nav._panelMotion=panel?.animate([
      {opacity:.2,transform:'translate('+direction*8+'px,5px)'},
      {opacity:1,transform:'none'}
    ],{duration:235,easing:ease});
  }
  // Check dates are forecasts. A project's DONE event is not a payment date.
  function nextCheck(id,outstanding,today,estimate){
    const dates=values=>values.filter(value=>{
      if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
      const d=new Date(value+'T00:00:00Z');
      return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value;
    }).sort();
    const checks=dates(ledger.pendingChecks(id).map(r=>r.date));
    const due=dates(outstanding.filter(r=>r.projectId===id&&r.balance>0).map(r=>r.due));
    const upcoming=day=>day>=today;
    const manual=dates([estimate])[0];
    const day=checks.find(upcoming)||manual||due.find(upcoming)||checks[0]||due[0];
    const linked=checks.includes(day);
    if(!day)return ['Not set','',true];
    const label=new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
    return [label,day<today?'Past due':!linked&&!manual?'Invoice due':'',!checks.length];
  }
  function projectFinancials(p,t,owner,open,forecast,today){
    const outstanding=window.HubOutstanding?.(),ready=outstanding!=null;
    const money=n=>Number.isFinite(n)?esc(D.display(n)):'Not set';
    const balance=ready?t.remaining:null;
    const [date,note,editable]=!ready?['—']:balance<0?['None due']:balance===0?['Paid in full']:nextCheck(p.id,outstanding,today,t.nextCheckDate);
    const amount=(key,label,value,sign='',note='')=>
      `<div data-project-metric="${key}"><dt>${label}</dt><dd><span aria-hidden="true">${sign}</span>${owner?sourceButton(key,label,value):'<strong>'+value+'</strong>'}${note?`<small>${note}</small>`:''}</dd></div>`;
    const action=(key,label,value,hint,cmd,id,tip)=>{
      const arrow='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      const text=cmd?`<button type="button" data-action="${cmd}" data-id="${esc(id)}" aria-label="${tip}, ${value}" title="${tip}">${value}${arrow}</button>`:value;
      return `<div data-project-metric="${key}"><dt>${label}</dt><dd>${text}${hint?`<small>${hint}</small>`:''}</dd></div>`;
    };
    const cost=open?forecast?.total:0;
    const set=owner&&editable;
    return `<dl class="jf-math" aria-label="Balance calculation">
      ${amount('total','Project total',ready?money(t.total):'—')}
      ${amount('received','Amount received',ready?money(t.received):'—','−')}
      ${amount('balance','Remaining balance',ready?money(balance):'—','=',balance<0?'Client credit':'')}
    </dl><dl class="jf-next">
      ${action('check','Next check date (est.)',set&&date==='Not set'?'Set check date':date,note,set?'projectCheckDate':'',p.id,'Set estimated check date')}
      ${owner?action('expenses','Remaining expenses (est.)',ready?money(cost):'—',cost!=null&&open&&forecast?.partial?'Partial':'','portalJump','report','Open project expense report'):''}
    </dl>`;
  }

  // Only the owning workspace can enter local overrides. Derived amounts
  // always use the selected data source and never write to invoices or costs.
  function financialSummary(p,t,data,owner,open){
    const ready=window.HubOutstanding?.()!=null;
    const dollars=n=>Number.isFinite(n)?esc(D.display(n)):'&mdash;';
    const days=k=>k==='days';
    function field(k,label,n){
      const val=Number.isFinite(n)?(days(k)?String(n):dollars(n)):'';
      if(!owner)return val||'&mdash;';
      const manual=Number.isFinite(t.manual[k]);
      const hint=days(k)?'Workdays left':label;
      return `<input type="text" class="jf-input" data-jf-entry="${k}" aria-label="${hint}" autocomplete="off"
        inputmode="${days(k)?'numeric':'decimal'}" spellcheck="false" data-number="${Number.isFinite(n)?n:''}"
        value="${val}" placeholder="&mdash;" data-manual="${manual}" title="${manual?'Manual. Clear to use project data.':'Edit to use a manual value.'}">`;
    }
    const today=businessDate(),late=t.doneDate&&t.doneDate<today;
    const finish=t.doneDate?(late?'Past due ':'DONE ')+new Date(t.doneDate+'T12:00:00')
      .toLocaleDateString('en-US',{month:'short',day:'numeric',year:t.doneDate.slice(0,4)===today.slice(0,4)?undefined:'numeric'}):'';
    const row=(key,label,value,extra='')=>
      `<div><dt>${label}${extra?' <small>'+extra+'</small>':''}</dt><dd>${key?field(key,label,value):dollars(value)}</dd></div>`;
    const amount=t.remaining,billed=t.manual.invoiced??(ready?data.invoiced??0:null);
    const paid=ready?t.received:null;
    const logged=t.manual.logged??(ready&&owner?(data.costs||[]).reduce((n,r)=>n+(!r.deleted&&Number.isSafeInteger(r.amount)?r.amount:0),0):null);
    const collected=paid!=null&&t.total>0?(paid/t.total).toLocaleString('en-US',{style:'percent',maximumFractionDigits:1})+' collected':'';
    const billing=row('total','Project total',t.total)+
      (t.delta?row('','Approved changes',t.delta,'Included'):'')+
      row('invoiced','Invoiced',billed)+row('received','Received to date',paid,collected);
    const source=owner?`<div class="jf-source" role="group" aria-label="Financial data source">
       <button type="button" data-jf-source="project" aria-pressed="${!t.useManual}" title="Use project records and forecast budgets">Project data</button>
       <button type="button" data-jf-source="manual" aria-pressed="${t.useManual}" title="Apply saved edits. Other fields still follow the project.">Manual</button>
      </div>`:'';
    const group=(label,action,body)=>`<div class="jf-group"><div class="jf-heading"><b>${label}</b>${action}</div><dl>${body}</dl></div>`;
    const costs=owner?desk.projectCosts(p.id,t,open):null;
    const f=costs?.f;
    const forecast=f?`<button type="button" class="jf-edit project-forecast" data-action="editForecast" data-id="${esc(p.id)}">${glyph('edit')}Edit forecast</button>`:'';
    const project=group('Project totals',source,billing+(owner?row('logged','Expenses logged',logged):''));
    let expenses='',outcome='',note='';
    if(f){
      const trips=t.plan.trips,r=f.left;
      const rate=t.manual.labor!=null?'Manual':f.rate!=null?dollars(f.rate).replace(/\.00$/,'')+'/day':'Rate not set';
      expenses=group('Remaining costs',forecast,
        row('materials','Materials',r.materials)+row('labor','Payroll',r.labor,rate)+
        row('misc','Fuel, supplies &amp; overhead',f.misc,f.misc!=null&&f.miscPartial?'Partial':'')+
        row('disposal','Dump fees',r.disposal,trips>0?esc(trips)+' trip'+(trips===1?'':'s')+' planned':'')+
        row('days','Workdays left',t.days,t.override?'Manual':finish));
    }
    if(owner){
      const {issues,materials,payroll,other,profit,cost,adjustment,pct,after,labor}=costs;
      const tone=profit<0?'warn':profit>0&&!f?.partial?'good':'';
      const item=(key,label,val,op='',color='')=>`<div data-fin-value="${key}" data-tone="${color}"><dt>${label}</dt>
        <dd>${op?`<span aria-hidden="true">${op}</span>`:''}${sourceButton(key,label,val)}</dd></div>`;
      const price=n=>ready?dollars(n):'—';
      const missingMaterials=f&&f.left.materials==null&&!materials;
      const missingPayroll=labor.state!=='ready'||f&&f.payroll==null&&!labor.actual;
      const unknownOther=f&&f.misc==null&&f.left.disposal==null&&!costs.otherRows.length;
      const result=open?'Estimated profit':'Project profit';
      note=issues.length?issues.join(' · '):f?.partial?'Partial forecast · Includes known costs only.':'';
      const math=`<dl class="jf-math" aria-label="Profit calculation">
        ${item('total','Project total',price(t.total),' ')}
        ${item('materials','Materials',missingMaterials?'Set cost':price(materials),'−')}
        ${item('payroll','Payroll',missingPayroll?(labor.state==='loading'?'Loading…':'Review'):price(payroll),'−')}
        ${item('other','Other expenses',unknownOther?'Not set':price(Math.abs(other)),other<0?'+':'−')}
        ${adjustment?item('adjustment','Manual adjustment',price(Math.abs(adjustment)),adjustment<0?'+':'−'):''}
        ${item('profit',result,dollars(profit),'=',tone)}
      </dl>`;
      outcome=`<div class="jf-profit">
        <div class="jf-overview jf-profit-lines">${math}
          <dl class="jf-yield" aria-label="Project profitability">
            ${item('margin','Project margin',pct,'',tone)}
            ${item('expenseTotal',issues.length||f?.partial?'Known costs':'Total costs',price(cost))}
            ${open?item('cash','Net cash forecast',dollars(after),'',after<0?'warn':''):''}
          </dl>
        </div></div>`;
    }
    const margin=owner?`<details class="jf-margin">
        <summary>${glyph('chevron')}Margin<small>${open?'Actuals + forecast':'Recorded costs'}</small></summary>
        ${outcome}
        <span class="jf-note" role="status">${esc(note)}</span>
      </details>
      <details class="jf-adjust"><summary>${glyph('chevron')}Breakdown &amp; adjustments</summary>
        <div class="jf-details">${project}${expenses}</div>
        <small class="jf-guidance">Edit an underlined value. Clear it to use project data.</small>
        <span class="jf-error" role="alert"></span>
      </details>`:project;
    const progress=paid!=null&&t.total>0?Math.max(0,Math.min(100,paid/t.total*100)):null;
    const brief=progress==null?'':`<progress value="${progress}" max="100" aria-label="Amount collected"></progress>${esc(collected)}`;
    return {margin,brief,overview:projectFinancials(p,t,owner,open,f,today)};

  }
  function sourceButton(key,label,value){
    return `<button type="button" class="jf-drill" data-jf-info="${key}" aria-label="${label}, ${value}. View source" title="View ${label.toLowerCase()} details">${value}</button>`;
  }
  function inspectAmount(trigger){
    const root=trigger.closest('.pr-project'),id=root?.dataset.projectContextId;
    const p=S.data.projects.find(r=>r.id===id);
    const account=HubDocuments.owner();
    if(!p||!(S.mode==='demo'||S.mode==='cloud'&&p.owner_id===S.user?.id))return;
    const k=trigger.dataset.jfInfo,t=ledger.totals(id),open=jobInfo(p).open;
    const c=desk.projectCosts(id,t,open),{job,f,labor}=c;
    const cash=n=>Number.isFinite(n)?D.display(n):'Not set';
    const day=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
    const line=(label,value,kind='')=>`<div class="ji-row ${kind}"><dt>${esc(label)}</dt><dd>${esc(typeof value==='string'?value:cash(value))}</dd></div>`;
    const link=(key,label)=>`<button type="button" data-inspect-link="${key}">${label}</button>`;
    const entries=(title,rows)=>rows.length?`<details><summary>${title} (${rows.length})</summary><dl>${rows.join('')}</dl></details>`:'';
    const expenses=rows=>entries('Expense entries',rows.map(r=>line([day(r.date),r.employee||r.category,r.note].filter(Boolean).join(' · '),r.amount)));
    const forecast=f?link('forecast','Edit forecast'):'';
    const adjust=key=>link('edit-'+key,'Adjust amount');
    const report=link('report','Expense sheet');
    let title,body='',hint='',records='',actions='';
    if(k==='total'){
      title='Project total';
      body=line(t.manual.total!=null?'Manual project total':job.total!=null?'Selected estimate':t.base!=null?'Project budget':'Estimate',t.total==null?null:t.total-t.delta)+
        line('Approved changes',t.delta)+line(title,t.total,'result');
      records=entries('Linked estimates',(job.estimates||[]).map(r=>line(r.number||'Estimate',r.amount)));
      actions=link('estimates','Estimates')+link('changes','Change orders')+adjust('total');
    }else if(k==='received'||k==='balance'){
      title=k==='balance'?'Remaining balance':'Amount received';
      body=line('Receipts',job.received||0)+line('Earlier project payments',t.auto.received-(job.received||0))+
        (t.received!==t.auto.received?line('Manual adjustment',t.received-t.auto.received):'')+
        line('Amount received',t.received,'result');
      if(k==='balance')body+=line('Project total',t.total)+line('Less payments',-t.received)+line('Remaining balance',t.remaining,'result');
      records=entries('Payments',(job.collections||[]).map(r=>line(day(r.date),r.amount)));
      actions=link('payments','Payments')+adjust('received');
    }else if(k==='materials'){
      title='Materials';
      body=line('Expense sheet',c.materialsPaid)+(c.listExtra?line('Additional purchases marked bought',c.listExtra):'')+
        (f?line(t.manual.materials!=null?'Manual amount left':'Materials left',f.left.materials):'')+line('Materials total',c.materials,'result');
      hint=f&&t.manual.materials==null?(t.plan.materials!=null?'Budget of '+cash(t.plan.materials)+' less logged materials.':
        f.list!=null?'List budget of '+cash(f.list)+'. Purchases marked bought and logged materials count once, using the larger amount.':
        'Add a materials list or enter a budget. Enter zero if no further purchases are needed.'):'';
      records=expenses(c.receipts);
      actions=link('materials','Materials lists')+report+forecast+(f?adjust('materials'):'');
    }else if(k==='payroll'){
      title='Payroll';
      const daily=t.manual.labor==null;
      body=line('Logged labor',labor.logged)+line('Completed timesheet pay',labor.state==='ready'?labor.earned:'Unavailable')+
        (labor.overlap?line('Less matching labor',-labor.overlap):'')+line('Labor to date',labor.actual,'subtotal');
      if(f){
        if(daily)body+=line('Remaining workdays',t.days==null?'Not set':String(t.days))+
          line(labor.fallback?'Saved crew rates per day':'Dashboard payroll per day',labor.rate)+
          (f.credited?line('Less labor counted today',-f.credited):'');
        body+=line(daily?'Forecast wages left':'Manual wages left',f.payroll,'subtotal');
      }
      body+=line('Payroll total',c.payroll,'result');
      const notes=[];
      if(labor.state!=='ready')notes.push(labor.state==='loading'?'Loading timesheet.':'Timesheet unavailable. Only known labor is shown.');
      if(labor.unpriced.length)notes.push('Open shifts and shifts missing rates are excluded until completed and priced.');
      if(f&&f.payroll==null)notes.push(t.days==null?'Set remaining workdays in the forecast.':'Set day rates or enter a manual payroll forecast.');
      if(labor.overlap)notes.push('Labor is matched by employee and date. Unassigned labor offsets remaining timesheet pay for that date.');
      notes.push('Owner time is excluded.');
      hint=notes.join(' ');
      records=entries('Timesheet',labor.wages.map(r=>line([day(r.date),r.name,r.workDay?'1 day':r.hours.toFixed(2)+' hours',r.rate!=null?cash(r.rate)+(r.workDay?'/day':'/hr'):''].filter(Boolean).join(' · '),r.open?'In progress':r.amount??'No rate')))+
        expenses(labor.labor)+(f&&daily?entries('Daily rates',labor.team.map(r=>line(r.name||'Crew member',r.rate))):'');
      actions=link('timesheet','Timesheet')+report+(f?link(labor.fallback?'crewSettings':'rates','Day rates')+forecast+adjust('labor'):'');
    }else if(k==='other'){
      title='Other expenses';
      const groups=new Map();
      for(const r of c.otherRows)groups.set(r.category,(groups.get(r.category)||0)+r.amount);
      body=[...groups].map(([group,n])=>line(group,n)).join('')+
        line('Logged, net of refunds',c.otherPaid,'subtotal')+
        (f?line('Fuel, supplies and overhead left',f.misc)+line('Dump fees left',f.left.disposal):'')+
        line('Other expenses total',c.other,'result');
      records=expenses(c.otherRows);
      actions=report+forecast+(f?adjust('misc'):'');
    }else if(k==='adjustment'){
      title='Manual adjustment';
      body=line('Manual spending total',t.manual.logged)+line('Less costs to date',-(c.logged+c.listExtra+labor.increment))+line('Adjustment',c.adjustment,'result');
      hint='This override replaces recorded spending. Clear Expenses logged to use the source records.';
      actions=adjust('logged')+report;
    }else if(k==='cash'&&f){
      title='Net cash forecast';
      body=line('Remaining balance',t.remaining)+line('Less remaining expenses',f.total==null?null:-f.total)+line(title,c.after,'result');
      hint='This is the cash still expected after future costs. Payments already received are excluded.';
      actions=link('payments','Payments')+forecast;
    }else{
      title=k==='expenseTotal'?'Total costs':k==='margin'?'Project margin':open?'Estimated profit':'Project profit';
      body=line('Materials',c.materials)+line('Payroll',c.payroll)+line('Other expenses',c.other)+
        (c.adjustment?line('Manual adjustment',c.adjustment):'')+line('Total costs',c.cost,'subtotal')+
        line('Project total',t.total)+line('Less costs',-c.cost)+line(open?'Estimated profit':'Project profit',c.profit,'result')+
        line('Profit ÷ project total',c.pct);
      hint=c.issues.length?c.issues.join(' · '):f?.partial?'Partial forecast. Only known costs are included.':'Profit uses the full project total before payments.';
      actions=report+forecast;
    }
    const modal=document.createElement('dialog');
    modal.className='ops-dialog jf-inspect';
    modal.setAttribute('aria-label',title);
    modal.innerHTML=`<header><div><h2>${esc(title)}</h2><small>${esc(p.name)}</small></div><button type="button" data-close aria-label="Close">×</button></header>
      <dl>${body}</dl>${hint?`<p>${esc(hint)}</p>`:''}${records}<footer>${actions}</footer>`;
    const guard=()=>{if(account!==HubDocuments.owner()||!S.data.projects.some(j=>j.id===id))modal.close();};
    const stop=S.on(guard);
    modal.onclose=()=>{stop?.();modal.remove();};
    modal.onclick=e=>{
      if(e.target.closest('[data-close]'))return modal.close();
      const key=e.target.closest('[data-inspect-link]')?.dataset.inspectLink;
      if(!key)return;
      modal.close();
      if(account!==HubDocuments.owner()||!root.isConnected)return;
      if(key.startsWith('edit-')){
        root.querySelector('.jf-adjust').open=true;
        const field=root.querySelector('[data-jf-entry="'+key.slice(5)+'"]');
        field?.focus();field?.scrollIntoView({block:'center'});
      }else if(key==='forecast')root.querySelector('[data-action=editForecast]')?.click();
      else if(key==='crewSettings')desk.actions.crewSettings();
      else if(key==='rates')window.OpenHubFinancials?.('payroll');
      else if(key==='timesheet')OpsWidgets.openBusinessSection('opsTimesheet',root.closest('[data-ops-type=opsCRM]'));
      else{
        const tab=root.querySelector('.pr-tabs [data-id="'+key+'"]');
        if(tab){tab.click();reveal(root,key);}
      }
    };
    document.body.append(modal);
    modal.showModal();
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('.job-finances [data-jf-info]');
    if(target)inspectAmount(target);
  });
  window.addEventListener('hub-project-wages',syncFinancials);

  function paint(view,preview){
    const id=view.dataset.financeView,p=S.data.projects.find(x=>x.id===id);
    if(!p||!view.isConnected)return;
    const owner=S.mode==='demo'||p.owner_id===S.user?.id;
    const tpl=document.createElement('template');
    const summary=financialSummary(p,preview||ledger.totals(id),window.HubJobTotals?.(id)||{},owner,jobInfo(p).open);
    const header=view.closest('.jd-overview');
    const overview=header?.querySelector('.jf-balance .jf-overview');
    if(overview){
      const target=overview.contains(document.activeElement)?document.activeElement.dataset:null;
      overview.innerHTML=summary.overview;
      if(target?.action)overview.querySelector('[data-action="'+target.action+'"]')?.focus({preventScroll:true});
      if(target?.jfInfo)overview.querySelector('[data-jf-info="'+target.jfInfo+'"]')?.focus({preventScroll:true});
    }
    const brief=header?.querySelector('.jf-brief');
    if(brief)brief.innerHTML=summary.brief;
    tpl.innerHTML=summary.margin;
    const next=tpl.content;
    // Keep input nodes mounted while tabbing, editing, or receiving new Dashboard rates.
    for(const el of view.querySelectorAll('[data-jf-entry]')){
      if(el===document.activeElement&&el._editing)continue;
      const after=next.querySelector('[data-jf-entry="'+el.dataset.jfEntry+'"]');
      if(!after)continue;
      el.value=after.value;el.dataset.number=after.dataset.number;
      el.dataset.manual=after.dataset.manual;el.title=after.title;
    }
    for(const b of view.querySelectorAll('[data-jf-source]')){
      b.setAttribute('aria-pressed',next.querySelector('[data-jf-source="'+b.dataset.jfSource+'"]').getAttribute('aria-pressed'));
    }
    const profit=view.querySelector('.jf-profit');
    if(profit){
      const active=profit.contains(document.activeElement)?document.activeElement.dataset.jfInfo:null;
      profit.replaceChildren(...next.querySelector('.jf-profit').childNodes);
      if(active)profit.querySelector('[data-jf-info="'+active+'"]')?.focus({preventScroll:true});
    }
    const note=view.querySelector('.jf-note');
    if(note)note.textContent=next.querySelector('.jf-note').textContent;
    for(const el of view.querySelectorAll('.jf-group [data-jf-entry]')){
      const fresh=next.querySelector('[data-jf-entry="'+el.dataset.jfEntry+'"]');
      if(fresh)el.closest('dd').previousElementSibling.innerHTML=fresh.closest('dd').previousElementSibling.innerHTML;
    }
  }
  function syncFinancials(){
    for(const view of document.querySelectorAll('[data-finance-view]'))paint(view);
  }
  function fieldValue(input){
    const raw=input.value.trim();
    if(raw==='')return null;
    if(input.dataset.jfEntry==='days'){
      if(!/^\d+$/.test(raw)||Number(raw)>3650)throw Error('Enter 0 to 3,650 whole workdays.');
      return Number(raw);
    }
    if(!/^\$?\s*(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw))
      throw Error('Use a nonnegative dollar amount with up to two decimal places.');
    return Math.round(Number(raw.replace(/[$,\s]/g,''))*100);
  }
  function commit(view,key,value){
    ledger.saveFigure(view.dataset.financeView,key,value);
    view.querySelector('.jf-error').textContent='';
    view.dispatchEvent(new CustomEvent('ops-figures-saved',{bubbles:true,detail:key}));
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-jf-source]');
    if(!button)return;
    const view=button.closest('[data-finance-view]');
    try{commit(view,'source',button.dataset.jfSource);}
    catch(err){view.querySelector('.jf-error').textContent=err.message;}
  });
  document.addEventListener('focusin',event=>{
    const input=event.target;
    if(!input.matches('[data-jf-entry]'))return;
    const n=input.dataset.number;
    input.value=n===''?'':input.dataset.jfEntry==='days'?n:(Number(n)/100).toFixed(2);
    input._editing={dirty:false};
    input.select();
  });
  document.addEventListener('input',event=>{
    const input=event.target;
    if(!input.matches('[data-jf-entry]')||!input._editing)return;
    input._editing.dirty=true;
    const view=input.closest('[data-finance-view]');
    try{
      const preview=ledger.saveFigure(view.dataset.financeView,input.dataset.jfEntry,fieldValue(input),true);
      paint(view,preview);input.removeAttribute('aria-invalid');
      view.querySelector('.jf-error').textContent='';
    }catch(err){
      input.setAttribute('aria-invalid','true');
      view.querySelector('.jf-error').textContent=err.message;
    }
  });
  document.addEventListener('keydown',event=>{
    const input=event.target;
    if(!input.matches('[data-jf-entry]')||!input._editing||!['Enter','Escape'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    if(event.key==='Escape')input._editing.dirty=false;
    else if(input.hasAttribute('aria-invalid'))return;
    input.blur();
  },true);
  document.addEventListener('focusout',event=>{
    const input=event.target;
    if(!input.matches('[data-jf-entry]')||!input._editing)return;
    const view=input.closest('[data-finance-view]'),dirty=input._editing.dirty;
    delete input._editing;
    input.removeAttribute('aria-invalid');
    const message=view.querySelector('.jf-error');
    try{
      if(dirty)commit(view,input.dataset.jfEntry,fieldValue(input));
      else{message.textContent='';paint(view);}
    }catch(err){paint(view);message.textContent='Edit discarded. '+err.message;}
  });
  function render(p,focus='estimates'){
    const c=S.data.clients.find(c=>c.id===p.client_id),owner=S.mode==='demo'||p.owner_id===S.user?.id;
    let view=resolveView(focus);
    if(view==='report'&&!owner)view='financials';
    const activeSection=['photos','notes'].includes(view)?view:'billing';
    const totals=ledger.totals(p.id);
    const data=window.HubJobTotals?.(p.id)||{};
    const changes=S.data.change_orders.filter(x=>x.project_id===p.id);
    const legacyPaid=S.data.payments.filter(x=>x.project_id===p.id).length;
    const counts={estimates:data.estimates?.length,materials:data.materialCount,invoices:data.invoiceCount,changes:changes.length,payments:(data.paymentCount||0)+legacyPaid,receipts:(data.paymentCount||0)+legacyPaid};

    const checks=(window.GetHubProjectChecks?.(p.id)||[]).map(row=>`<article class="pp-row"><div><strong>${esc(row.milestone||'Expected check')}</strong><small>${esc(row.date||'Date not set')} · ${esc(row.status||'Status not set')}</small></div><strong>${row.amount===''?'Amount not set':D.display(Math.round(Number(row.amount||0)*100))}</strong></article>`).join('');

    const noteId=S.mode==='demo'?'project-notes:'+p.id:p.id;
    const projectNotes=S.data.walkthroughs.find(n=>n.id===noteId&&n.project_id===p.id),earlierNotes=S.data.walkthroughs.filter(n=>n.project_id===p.id&&n.id!==noteId).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));
    const notesText=projectNotes?projectNotes.notes:earlierNotes.map(n=>n.notes).filter(Boolean).join('\n\n');
    const notes='<div class="bc-line od-task"><strong>Walkthrough & tasks</strong>'+button('Draft checklist','jobAssist',p.id)+'</div>'+recordForm('projectNotes',p.id,'project-notes',area('notes','Project notes',notesText,12)).replace('<form ','<form class="ops-client-notes-editor" ')+(earlierNotes.length?disclosure(p.id+'-earlier-notes','Earlier walkthrough notes',notesView([p],[noteId])):'')+disclosure(p.id+'-plan','Selections & work plan',fieldRows(S.data.field_items.filter(x=>x.project_id===p.id&&!desk.visit(x)))+button('Add work item','field'),true)+'<div class="pp-editor" data-portal-editor="notes"></div>';
    const photos=S.data.photos.filter(x=>x.project_id===p.id&&!x.deleted_at);
    const closed=['complete','completed','archived'].includes(p.status);
    const info=jobInfo(p);
    const address=(p.address||c?.address||'').trim().replace(/\s*\n\s*/g,', ');
    const place=address?`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}" target="_blank" rel="noopener" title="Get directions">${glyph('pin')}${esc(address)}</a>`:'';
    const name=c?button(esc(c.name),'openClient',c.id):'<span>No client linked</span>';
    const phone=c?.phone?.replace(/[^+\d]/g,'');
    const more=`<details class="jd-more"><summary aria-label="More project actions" title="More project actions">•••</summary>
      <div>
        ${phone?`<a href="tel:${esc(phone)}">Call client</a><a href="sms:${esc(phone)}">Text client</a>`:''}
        ${c?.email?`<a href="mailto:${esc(c.email)}">Email client</a>`:''}
        ${button('Walkthrough notes','portalJump','notes')}
        ${button('Project photos','portalJump','photos')}
        ${owner&&S.mode==='cloud'?button('Assign employee','team',p.id):''}
        ${owner&&p.status!=='archived'?button('Archive project','archiveProject',p.id):''}
      </div></details>`;
    const revealFinance=view==='financials';
    const summary=financialSummary(p,totals,data,owner,!closed);
    const financials=`<details class="job-finances" ${revealFinance?'open':''}>
      <summary><span>${glyph('chevron')}Financials</span><small class="jf-brief">${summary.brief}</small></summary>
      <div class="job-financials jf-balance"><div class="jf-overview">${summary.overview}</div></div>
      <div class="jf-body">
        <div data-finance-view="${esc(p.id)}">${summary.margin}</div>
      </div>
      <div class="od-job">${desk.schedulePanel(p)}</div>
    </details>`;
    const badge=`<span class="bc-tag project-status${owner?' choose-phase':''}" data-group="${info.group}" title="${owner?'Change project status':'Project status'}">
      ${esc(info.statusLabel)}${owner?`${glyph('chevron')}
      <select aria-label="Change project status" data-phase-choice>
        ${Object.entries({active:'Active',pending:'Pending',finished:'Completed',archived:'Archived'}).map(([key,label])=>
          `<option value="${key}" ${info.group===key?'selected':''}>${label}</option>`).join('')}
      </select>`:''}</span>`;
    const selected=billingKeys.includes(view)?view:'estimates';
    const documents=kind=>{
      const markup=kind==='material'?'<hub-materials data-job="'+esc(p.id)+'"></hub-materials>':'<hub-job-docs data-kind="'+kind+'" data-job="'+esc(p.id)+'"></hub-job-docs>';
      return activeSection==='billing'&&selected===kind+'s'?markup:'<template data-billing-docs>'+markup+'</template>';
    };
    const tabs=[
      ['estimates','Estimates',documents('estimate')],
      ['materials','Materials',documents('material')],
      ['invoices','Invoices',documents('invoice')],
      ['changes','Change orders',`<div class="pr-change-head"><strong>Approved changes &nbsp; ${D.display(totals.delta)}</strong>${owner?button('＋ Change order','newChange',p.id):''}</div>${ledger.orderCards(changes)}`],
      ['payments','Payments',documents('payment')+(checks?'<details class="pr-checks"><summary>Expected checks · forecast only</summary>'+checks+'</details>':'')],
      ['receipts','Receipts',documents('receipt')],
      ...(owner?[['report','Report',desk.projectPanel(p)]]:[])
    ];
    const prefix='pp-billing-'+(++projectBillingRenderId);
    const billingHeader=`<nav class="pr-tabs" role="tablist" aria-label="Project billing">${tabs.map(([id,title])=>
      `<button type="button" role="tab" data-action="portalBilling" data-id="${id}" id="${prefix}-tab-${id}" aria-controls="${prefix}-${id}" aria-selected="${activeSection==='billing'&&id===selected}" tabindex="${id===selected?0:-1}">${projectBillingIcon(id)}<b class="pr-tab-label">${title}</b>${counts[id]?`<span class="pr-count">${counts[id]}</span>`:''}</button>`).join('')}</nav>`;
    const billing=tabs.map(([id,,body])=>
      `<div data-billing-panel="${id}" role="tabpanel" id="${prefix}-${id}" aria-labelledby="${prefix}-tab-${id}" ${id===selected?'':'hidden'}>${body}</div>`
    ).join('');
    const sections=[
      ['billing','Billing',billing],
      ['notes','Notes',notes],
      ['photos','Photos',`<div class="bc-panel bc-line"><strong>${photos.length} project photo${photos.length===1?'':'s'}</strong><div class="bc-actions">${photos.length?button('View photos','projectPhotos',p.id):''}${button('Camera','projectCamera',p.id)}</div></div>
        <div class="project-photo-controls">
          <select data-photo-stage aria-label="Photo stage">
            <option value="">Auto · ${p.status==='active'?'During':p.status==='complete'?'After':'Before'}</option>
            <option value="before">Before</option><option value="during">During</option><option value="after">After</option>
          </select>
          <button type="button" class="instant-photo-add" data-action="projectUpload" data-id="${esc(p.id)}">＋ Add photos or drop them here</button>
        </div>`]
    ];
    return `<div class="pp-root bc-work bc-project pr-project" data-project-context-id="${esc(p.id)}">
      <div class="bc-crumb">${button('← All projects','projectDirectory')}</div>
      <header class="jd-overview">
        <div class="bc-identity">
          <div class="jd-head">
            <div class="jd-heading"><h2>${esc(p.name)}</h2> ${badge}</div>
            <div class="jd-actions">
              ${owner?`<button type="button" data-action="editProject" data-id="${esc(p.id)}" aria-label="Edit project" title="Edit project name and address">${glyph('edit')}Edit</button>`:''}
              ${more}
            </div>
          </div>
          <div class="jd-contact">${name}${place}</div>
        </div>
        <div class="jd-stage">
          ${stageRail(p)}
          ${desk.finishButton(p)}
        </div>
      ${financials}
      </header>
      ${owner?`<div class="project-pads"><section class="ops-stickies" aria-label="Project sticky notes"></section><section class="day-plan" aria-label="Project ToDo"></section></div>`:''}
      ${owner?`<project-photo-strip data-job="${esc(p.id)}"></project-photo-strip>`:''}
      <div class="project-docs">
        ${billingHeader}
        ${sections.map(([id,name,body])=>`<section data-pp-section="${id}" aria-label="${name}" ${activeSection===id?'':'hidden'}>${body}</section>`).join('')}
      </div>
    </div>`;
  }
  return {render,show,reveal,syncFinancials,sectionFor,switchBilling,loadDocuments};
};

// The four document types in the directory and the shortcuts on each client
// share their icons and labels with Projects, without changing their actions.
window.OpsProjectPortal.billingMenu=menu=>{
  if(!menu||menu.classList.contains('project-billing-links'))return;
  menu.classList.add('project-billing-links');
  for(const b of menu.querySelectorAll('button')){
    const id=b.dataset.billingTab||b.dataset.quick||(b.dataset.action==='hubFinancials'?'dashboard':b.dataset.id?.split(':')[0]);
    if(!Object.hasOwn(projectBillingIcons,id))continue;
    const label=document.createElement('span');label.className='pr-tab-label';label.textContent=b.textContent;
    b.replaceChildren(label);b.insertAdjacentHTML('afterbegin',projectBillingIcon(id));
  }
};

document.addEventListener('keydown',event=>{
  const tab=event.target.closest?.('.pr-tabs [role="tab"]');
  if(!tab||!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
  const tabs=[...tab.parentElement.children],index=tabs.indexOf(tab);
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
  event.preventDefault();tabs[next].focus({preventScroll:true});tabs[next].click();
});
