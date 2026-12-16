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
    const metric=(key,label,value,note='',tone='')=>
      `<div data-fin-value="${key}" data-tone="${tone}"><dt>${label}</dt><dd>${value}</dd><small>${note}</small></div>`;
    const row=(key,label,value,extra='')=>
      `<div><dt>${label}${extra?' <small>'+extra+'</small>':''}</dt><dd>${key?field(key,label,value):dollars(value)}</dd></div>`;
    const amount=t.remaining,billed=t.manual.invoiced??(ready?data.invoiced??0:null);
    const paid=ready?t.received:null;
    const logged=t.manual.logged??(ready&&owner?(data.costs||[]).reduce((n,r)=>n+(!r.deleted&&Number.isSafeInteger(r.amount)?r.amount:0),0):null);
    const collected=paid!=null&&t.total>0?(Math.round(paid/t.total*1000)/10).toLocaleString('en-US')+'% collected':'';
    const balance=metric('balance',amount<0?'Client credit':'Balance to collect',
      dollars(ready&&amount!=null?Math.abs(amount):null),collected,amount<0?'warn':'');
    const billing=row('total','Project total',t.total)+
      (t.delta?row('','Approved changes',t.delta,'Included'):'')+
      row('invoiced','Invoiced',billed)+row('received','Received to date',paid);
    const source=owner?`<div class="jf-source" role="group" aria-label="Financial data source">
       <button type="button" data-jf-source="project" aria-pressed="${!t.useManual}" title="Use project records and forecast budgets">Project data</button>
       <button type="button" data-jf-source="manual" aria-pressed="${t.useManual}" title="Apply saved edits. Other fields still follow the project.">Manual</button>
      </div>`:'';
    const group=(label,action,body)=>`<div class="jf-group"><div class="jf-heading"><b>${label}</b>${action}</div><dl>${body}</dl></div>`;
    // Collections change future cash flow, but never the project's margin.
    function result(cost,partial=false,unlogged=0){
      const profit=t.total==null||cost==null?null:t.total-cost;
      const ratio=profit!=null&&t.total>0?profit/t.total:null;
      const percent=ratio==null?'&mdash;':ratio.toLocaleString('en-US',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1});
      const tone=profit<0?'warn':profit>0&&!partial?'good':'';
      const warning=t.total==null?'Set project total':t.total===0?'No revenue':partial?'Known costs only':'';
      return metric('margin','Project margin',percent,warning,tone)+
        metric('profit',open?'Est. profit':'Project profit',dollars(profit),'',tone)+
        metric('expenseTotal','Expenses',dollars(cost),unlogged?dollars(unlogged)+' marked bought':'');
    }
    let summary=balance,breakdown,outcome='';
    if(owner&&open){
      const f=desk.projectForecast(p.id,t),r=f.left;
      const after=ready&&amount!=null?amount-(f.total??0):null;
      // Match the Materials forecast. Count a marked purchase once, even if a
      // receipt also exists. A manually entered spent total already covers it.
      const unlogged=t.manual.logged==null&&t.plan.materials==null?
        Math.max(0,(data.materialBought||0)-f.spent.materials):0;
      outcome=result(ready&&logged!=null?logged+unlogged+(f.total??0):null,f.partial,unlogged);
      const dateText=t.override?'Manual'+(finish?' &middot; '+finish:''):finish||(t.days==null?'Set a DONE date':'Project estimate');
      const note=f.partial?(f.total==null?'No costs entered':'Partial estimate'):
        t.manual.labor!=null?'Manual payroll':'Payroll '+dollars(f.rate).replace(/\.00$/,'')+'/day';
      summary+=metric('expenses','Est. expenses left',dollars(ready?f.total??0:null),note,f.partial?'partial':'')+
        metric('cash','Est. net cash flow',dollars(after),
          after==null?(ready?'Set project total':'Loading records'):
            (amount<0?'&minus;Credit':'To collect')+' &minus; '+(f.partial?'known costs':'costs left'),
          after<0?'warn':after!=null&&!f.partial?'good':'')+
        metric('days','Workdays left',field('days','Workdays left',t.days),dateText,late?'warn':'');
      const forecast=`<button type="button" class="jf-edit project-forecast" data-action="editForecast" data-id="${esc(p.id)}">${glyph('edit')}Edit forecast</button>`;
      const trips=t.plan.trips;
      breakdown=group('Project totals',source,billing+row('logged','Expenses logged',logged))+
        group('Remaining expenses',forecast,row('materials','Materials',r.materials)+row('labor','Payroll',r.labor)+
          row('misc','Fuel, supplies &amp; overhead',f.misc,f.misc!=null&&f.miscPartial?'Partial':'')+
          row('disposal','Dump fees',r.disposal,trips>0?esc(trips)+' trip'+(trips===1?'':'s')+' planned':''));
    }else{
      breakdown=group('Billing',source,billing+(owner?row('logged','Expenses logged',logged):''));
    }
    if(owner&&!open){

      const net=logged==null||t.total==null?null:t.total-logged;
      summary+=metric('expenses','Expenses logged',dollars(logged),t.manual.logged!=null?'Manual':'Includes refunds')+
        metric('net','Total less expenses',dollars(net),'Based on logged costs',net<0?'warn':'')+
        metric('margin','Project margin',net!=null&&t.total>0?(net/t.total).toLocaleString('en-US',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1}):'&mdash;','Based on logged costs',net<0?'warn':net>0?'good':'');
    }
    return `<div class="jf-summary">
      ${outcome?`<dl class="jf-outcome" aria-label="Project profitability" title="Project margin is profit divided by the full project total. Expenses include logged and remaining costs.">${outcome}</dl>`:''}
      <dl class="jf-metrics" aria-label="Financial summary">${summary}</dl>
      </div>
      <div class="jf-details">${breakdown}</div>
      ${owner?'<small class="jf-guidance">Edit any underlined value. Clear it to use project data.</small><span class="jf-error" role="alert"></span>':''}`;
  }
  function paint(view,preview){
    const id=view.dataset.financeView,p=S.data.projects.find(x=>x.id===id);
    if(!p||!view.isConnected)return;
    const owner=S.mode==='demo'||p.owner_id===S.user?.id;
    const tpl=document.createElement('template');
    tpl.innerHTML=financialSummary(p,preview||ledger.totals(id),window.HubJobTotals?.(id)||{},owner,jobInfo(p).open);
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
    for(const node of view.querySelectorAll('[data-fin-value]')){
      const fresh=next.querySelector('[data-fin-value="'+node.dataset.finValue+'"]');
      if(!fresh)continue;
      node.dataset.tone=fresh.dataset.tone;
      for(const selector of ['dt','small','dd']){
        const child=node.querySelector(selector);
        if(!child.querySelector('input'))child.textContent=fresh.querySelector(selector).textContent;
      }
    }
    const label=view.querySelector('[data-jf-entry="misc"]')?.closest('dd').previousElementSibling;
    if(label)label.innerHTML=next.querySelector('[data-jf-entry="misc"]').closest('dd').previousElementSibling.innerHTML;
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
    const payments=S.data.payments.filter(x=>x.project_id===p.id);
    const paymentRows=payments.map(x=>`<article class="pp-row"><div><strong>${D.display(x.amount_cents)}</strong><small>${esc(x.date)} · ${esc(x.kind||'Payment')}</small></div><span>${esc(x.reference||'')}</span></article>`).join('');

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
    const financials=`<details class="job-finances" ${revealFinance?'open':''}>
      <summary><span>${glyph('chevron')}Financials</span></summary>
      <div class="jf-body">
        <div data-finance-view="${esc(p.id)}">${financialSummary(p,totals,data,owner,!closed)}</div>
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
      ['payments','Payments',documents('payment')+(paymentRows?'<h3>Other recorded payments</h3>'+paymentRows:'')+(checks?'<details class="pr-checks"><summary>Expected checks · forecast only</summary>'+checks+'</details>':'')],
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
