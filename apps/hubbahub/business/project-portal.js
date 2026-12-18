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
  // Check amounts are the agreed installments. Only posted money reduces the balance.
  function projectFinancials(t,owner,checks,projectId){
    const ready=window.HubOutstanding?.()!=null;
    const cents=[t.total,t.received,t.remaining,...checks.flatMap(c=>[c.amount,c.paid])].some(n=>Number.isFinite(n)&&n%100);
    const money=n=>Number.isFinite(n)?esc(cents?D.display(n):D.display(n).replace(/\.00$/,'')):'&mdash;';
    const metric=(key,label,n)=>{
      const value=ready?money(n):'&mdash;';
      const manual=owner&&ready&&key==='total';
      return `<div class="jf-line" data-project-metric="${key}"${manual?' data-jf-row':''}>
        ${manual?`<button type="button" class="jf-label" data-jf-reveal aria-expanded="false" aria-label="${label}, manual payment options">${label}</button>
        <div class="jf-tools" popover="manual"><button type="button" data-manual-payment aria-haspopup="dialog">+ Manual Payment</button></div>`:
        `<span class="jf-label">${label}</span>`}
        <span class="jf-value">${owner?sourceButton(key,label,value):value}</span></div>`;
    };
    const payment=c=>{
      const title=esc(c.label),paid=!c.open,partial=!paid&&c.paid>0;
      const canInvoice=!paid&&!c.invoiceBalance&&(c.invoiced||0)<c.amount;
      const control=(cmd,text,desc=text)=>`<button type="button" data-check-action="${cmd}" aria-label="${desc} for ${title}"${cmd?'':' disabled'}>${text}</button>`;
      const invoice=c.invoiceId?control('view','View Invoice'):
        canInvoice&&(c.estimateId||window.HubJobTotals?.(projectId)?.estimates?.length)?control('invoice','Generate Invoice'):
        paid&&c.receiptId?control('paidInvoice','Generate Invoice','Generate paid invoice'):
        '<span></span>';
      const receipt=()=>control('receipt',c.receiptIds?.length>1?'View Receipts':'View Receipt');
      const generate=c.applied>0&&t.received>t.auto.received;
      const expected=!paid&&c.date?new Date(c.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',year:'numeric'}):'';
      return `<div class="jf-check" data-jf-row${expected?` title="Expected ${esc(expected)}"`:''} data-check-key="${esc(c.key)}" data-state="${c.state}" data-check-amount="${c.amount}" data-check-paid="${c.paid}">
        <button type="button" class="jf-label" data-jf-reveal aria-expanded="false" aria-label="${title} · ${money(c.amount)}${paid?' received':partial?' partially received':''} · Payment actions">
          <span class="jf-indent" aria-hidden="true">${paid?'✓':'&minus;'}</span><span>${title}</span>
        </button>
        <span class="jf-value">${money(c.amount)}</span>
        <div class="jf-tools" popover="manual" role="group" aria-label="${title}">
          <label class="jf-received"><input type="checkbox" data-check-action="received" aria-label="Received for ${title}"${paid?' checked disabled':''}>${partial?'Partial':'Received'}</label>
          ${invoice}
          ${!paid?control('payment','Record Payment'):c.receiptId?receipt():generate?control('match','Generate Receipt'):'<span></span>'}
          ${partial?(c.receiptId?receipt():generate?control('match','Generate Receipt'):''):''}
          ${control('edit','Edit')}
        </div>
        ${partial?`<div class="jf-partial">${money(c.paid)} received &middot; ${money(c.open)} due</div>`:''}
      </div>`;
    };
    const mismatch=checks.length&&((Number.isFinite(t.total)&&checks.reduce((sum,c)=>sum+c.amount,0)!==t.total)||
      checks.reduce((sum,c)=>sum+c.paid,0)!==t.received);
    return `${metric('total','Project Total',t.total)}
      ${ready?checks.map(payment).join(''):''}
      ${metric('received','Received Total',t.received)}
      ${metric('balance',t.remaining<0?'Client Credit':'Remaining Due',t.remaining<0?-t.remaining:t.remaining)}
      ${mismatch?'<small class="jf-exception">Schedule and totals differ. Review receipts and adjustments.</small>':''}
      <span class="jf-check-error" role="alert"></span>`;
  }
  function refreshChecks(host,p,t,preview=false){
    if(!host)return;
    const owner=S.mode==='demo'||S.mode==='cloud'&&p.owner_id===S.user?.id;
    const checks=owner?ledger.projectChecks(p.id,t):[];
    const html=projectFinancials(t,owner,checks,p.id);
    const slot=host.closest('.jd-overview')?.querySelector('.job-check-slot');
    if(slot&&!preview&&owner){
      const next=desk.nextCheckButton(p,checks);
      if(next!==slot._rendered){slot.innerHTML=next;slot._rendered=next;}
    }
    if(host._rendered===html)return;
    const active=host.contains(document.activeElement)?document.activeElement:null;
    const key=active?.closest('.jf-check')?.dataset.checkKey;
    if(host.contains(openRow))showPaymentTools(null);
    host.innerHTML=html;host._rendered=html;
    if(active){
      const scope=key?[...host.querySelectorAll('.jf-check')].find(r=>r.dataset.checkKey===key):host;
      const sel=active.hasAttribute('data-manual-payment')?'[data-manual-payment]':key?'[data-check-action="'+active.dataset.checkAction+'"]':'[data-jf-info="'+active.dataset.jfInfo+'"]';
      const target=scope?.querySelector(sel);
      (target?.closest('.jf-tools')?.parentElement.querySelector('[data-jf-reveal]')||
        (active.hasAttribute('data-jf-reveal')?scope?.querySelector('[data-jf-reveal]'):target))?.focus({preventScroll:true});
    }
  }
  function editCheck(host,p,c){
    const account=HubDocuments.owner(),modal=document.createElement('dialog');
    const statuses=c.open?['scheduled','requested']:['received','deposited'];
    const names={scheduled:'Scheduled',requested:'Requested',received:'Received',deposited:'Deposited'};
    modal.className='ops-dialog jf-inspect jf-edit-check';
    modal.setAttribute('aria-label','Edit payment');
    modal.innerHTML=`<form>
      <header><div><h2>${esc(c.label)}</h2><small>${esc(D.display(c.amount))}</small></div>
        <button type="button" data-close aria-label="Close">&times;</button></header>
      <label>Status<select name="status">${statuses.map(s=>`<option value="${s}"${s===c.state?' selected':''}>${names[s]}</option>`).join('')}</select></label>
      <label><span>Expected date<span data-expected-day aria-live="polite"></span></span><input type="date" name="expected" value="${esc(c.date||'')}"></label>
      <span role="alert"></span>
      <footer>
        ${c.open&&c.receiptId?'<button type="button" data-more="receipt">View receipt</button>':''}
        ${c.open&&c.invoiceId&&!c.invoiceBalance&&(c.invoiced||0)<c.amount?'<button type="button" data-more="invoice">Invoice rest</button>':''}
        <button type="button" data-cancel>Cancel</button><button type="submit">Save</button>
      </footer></form>`;
    const stop=S.on(()=>{if(account!==HubDocuments.owner()||!host.isConnected)modal.close();});
    modal.onclose=()=>{stop?.();modal.remove();};
    const form=modal.querySelector('form'),error=modal.querySelector('[role=alert]');
    const expected=form.elements.expected;
    const showWeekday=()=>{
      const day=expected.valueAsDate;
      form.querySelector('[data-expected-day]').textContent=day?' · '+day.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'}):'';
    };
    expected.addEventListener('input',showWeekday);
    showWeekday();
    modal.onclick=async e=>{
      if(e.target.closest('[data-close],[data-cancel]'))return modal.close();
      const cmd=e.target.closest('[data-more]')?.dataset.more;
      if(!cmd||!host.isConnected||account!==HubDocuments.owner())return;
      modal.close();
      try{
        if(cmd==='receipt')await HubDocuments.checkReceipts(p.id,c,cmd,host);
        else await HubDocuments.openCheck(p.id,{...c,due:c.date},cmd);
      }catch(err){host.querySelector('.jf-check-error').textContent=err.message;}
    };
    form.onsubmit=e=>{
      e.preventDefault();
      try{
        const read=()=>ledger.projectChecks(p.id).find(r=>r.key===c.key);
        const current=read();
        if(!host.isConnected||account!==HubDocuments.owner()||!current||current.proof!==c.proof||
           current.paid!==c.paid||current.state!==c.state||current.date!==c.date)
          throw Error('Payment changed. Reopen it before editing.');
        const {expected,status}=form.elements;
        if(expected.value!==(c.date||''))ledger.updateCheck(p.id,current,'date',expected.value);
        if(status.value!==c.state)ledger.updateCheck(p.id,read(),'status',status.value);
        refreshChecks(host,p,ledger.totals(p.id));
        modal.close();
      }catch(err){error.textContent=err.message;}
    };
    document.body.append(modal);modal.showModal();
  }
  // Reveal only the current row. A long press never posts a payment or blocks scrolling.
  let openRow=null,press=null,heldRow=null;
  const rowAt=target=>target?.closest?.('.jf-sheet [data-jf-row]');
  // Keep the controls inside their row for focus, events and reading order.
  // A top-layer popover escapes the scrolling pane without resizing the math.
  function placeTools(row){
    const menu=row.querySelector('.jf-tools');
    if(!menu.showPopover)return;
    const rect=row.getBoundingClientRect();
    const width=document.documentElement.clientWidth,height=window.innerHeight;
    const side=width-rect.right>=208&&row.dataset.revealed!=='hold';
    menu.style.width=(side?190:Math.min(338,rect.width,width-16))+'px';
    menu.dataset.side=String(side);
    if(!menu.matches(':popover-open'))menu.showPopover();
    const w=menu.offsetWidth,h=menu.offsetHeight;
    const left=side?rect.right+12:rect.left+(rect.width-w)/2;
    const top=side?rect.top+(rect.height-h)/2:
      (rect.bottom+h>height-8&&rect.top>height-rect.bottom?rect.top-h+1:rect.bottom-1);
    menu.style.left=Math.max(8,Math.min(width-w-8,left))+'px';
    menu.style.top=Math.max(8,Math.min(height-h-8,top))+'px';
  }
  function showPaymentTools(row,mode){
    if(openRow&&openRow!==row){
      const menu=openRow.querySelector('.jf-tools');
      if(menu?.hidePopover&&menu.matches(':popover-open'))menu.hidePopover();
      delete openRow.dataset.revealed;
      openRow.querySelector('[data-jf-reveal]')?.setAttribute('aria-expanded','false');
    }
    openRow=row;
    if(row){
      row.dataset.revealed=mode;
      row.querySelector('[data-jf-reveal]').setAttribute('aria-expanded','true');
      placeTools(row);
    }
  }
  document.addEventListener('scroll',e=>{
    if(openRow&&(e.target===document||e.target.contains(openRow)))showPaymentTools(null);
  },{capture:true,passive:true});
  document.addEventListener('toggle',e=>{
    if(openRow&&e.target.matches('.job-finances:not([open])')&&e.target.contains(openRow))showPaymentTools(null);
  },true);
  window.addEventListener('resize',()=>showPaymentTools(null));
  function cancelPress(){
    if(press)clearTimeout(press.timer);
    press=null;
  }
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse'||e.buttons)return;
    const row=rowAt(e.target);
    if(row&&row!==openRow)showPaymentTools(row,'hover');
  });
  document.addEventListener('pointerout',e=>{
    if(openRow?.dataset.revealed==='hover'&&e.pointerType==='mouse'&&
      openRow.contains(e.target)&&!openRow.contains(e.relatedTarget))showPaymentTools(null);
  });
  document.addEventListener('pointerdown',e=>{
    cancelPress();heldRow=null;
    const row=rowAt(e.target);
    if(openRow!==row)showPaymentTools(null);
    if(!row||!e.isPrimary||e.button!==0||e.pointerType==='mouse'||e.target.closest('.jf-tools'))return;
    press={id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
      press=null;
      if(!row.isConnected||!row.closest('details[open]'))return;
      heldRow=row;
      showPaymentTools(row,'hold');
    },430)};
  },{capture:true,passive:true});
  document.addEventListener('pointermove',e=>{
    if(press&&press.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)cancelPress();
  },{capture:true,passive:true});
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,cancelPress,true);
  document.addEventListener('contextmenu',e=>{
    if((press||heldRow)&&rowAt(e.target))e.preventDefault();
  });
  document.addEventListener('click',e=>{
    const row=rowAt(e.target);
    if(!row)return;
    if(row===heldRow&&e.detail){
      heldRow=null;e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(!e.target.closest('[data-jf-reveal]'))return;
    if(!e.detail){
      if(row.dataset.revealed==='keyboard')showPaymentTools(null);
      else showPaymentTools(row,'keyboard');
    }
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||!openRow)return;
    const trigger=openRow.querySelector('[data-jf-reveal]');
    if(openRow.contains(document.activeElement))trigger?.focus({preventScroll:true});
    showPaymentTools(null);
  });
  document.addEventListener('focusin',e=>{
    if(openRow?.dataset.revealed==='keyboard'&&!openRow.contains(e.target))showPaymentTools(null);
  });
  window.addEventListener('blur',()=>{cancelPress();showPaymentTools(null);});
  async function checkAction(e){
    const el=e.target.closest('[data-check-action],[data-manual-payment]');
    const row=el?.closest('.jf-check'),host=el?.closest('.jf-sheet');
    // A canceled payment must never leave the row marked as received.
    if(el?.type==='checkbox')e.preventDefault();
    if(!host||host._busy||el.disabled)return;
    const id=host.dataset.forProject,p=S.data.projects.find(r=>r.id===id);
    try{
      if(!p||!(S.mode==='demo'||S.mode==='cloud'&&p.owner_id===S.user?.id))throw Error('Reopen this project.');
      host._busy=true;host.querySelector('.jf-check-error').textContent='';
      if(el.hasAttribute('data-manual-payment')){
        showPaymentTools(null);return await HubDocuments.openManualPayment(id);
      }
      const t=ledger.totals(id),c=ledger.projectChecks(id,t).find(x=>x.key===row.dataset.checkKey);
      if(!c||c.amount!==Number(row.dataset.checkAmount)||c.paid!==Number(row.dataset.checkPaid)||c.state!==row.dataset.state){
        refreshChecks(host,p,t);
        throw Error('Payments changed. Review the updated schedule.');
      }
      showPaymentTools(null);
      const cmd=el.dataset.checkAction;
      if(cmd==='edit')editCheck(host,p,c);
      else if(cmd==='match')await HubDocuments.openManualPayment(id,true,c.applied);
      else if(cmd==='paidInvoice'||cmd==='receipt')await HubDocuments.checkReceipts(id,c,cmd,el);
      else if(cmd==='view'){
        await HubDocuments.showRecord(el,'view',c.invoiceId,HubDocuments.owner());
      }else await HubDocuments.openCheck(id,{...c,due:c.date},cmd==='received'?'payment':cmd);
    }catch(err){
      host.querySelector('.jf-check-error').textContent=err.message||'Could not open this payment.';
    }finally{host._busy=false;}
  }
  document.addEventListener('click',checkAction);
  function repaintChecks(){
    for(const host of document.querySelectorAll('.jf-sheet[data-for-project]')){
      const p=S.data.projects.find(r=>r.id===host.dataset.forProject);
      if(p)refreshChecks(host,p,ledger.totals(p.id));
    }
  }
  window.addEventListener('hub-message-status',repaintChecks);
  document.addEventListener('hub-financial-saved',repaintChecks);
  document.addEventListener('ops-check-date',repaintChecks);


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
    const allocation=costs?.ready?JSON.stringify([t.total,
      f&&f.payroll==null&&!costs.payroll?null:costs.payroll,
      f&&f.left.materials==null&&!costs.materials?null:costs.materials,
      f&&f.misc==null&&f.left.disposal==null&&!costs.otherRows.length&&!costs.adjustment?null:costs.other+costs.adjustment,
      !!(f?.partial||costs.issues.length),
      [costs.labor.actual,costs.materialsPaid,costs.otherPaid],
      costs.labor.state!=='ready'||!!costs.labor.unpriced.length,costs.profit]):'[]';
    return {margin,allocation};
  }
  function openBreakdown(root,section){
    const details=root.querySelector('.job-finances'),extra=details.querySelector('.jf-extra');
    if(!extra)return;
    details.open=true;extra.hidden=false;
    const panel=extra.querySelector(section);
    panel.open=true;panel.scrollIntoView({block:'nearest'});
  }
  document.addEventListener('click',e=>{
    const tool=e.target.closest('[data-jf-extra]');
    if(!tool)return;
    const root=tool.closest('.pr-project');
    if(tool.dataset.jfExtra==='close'){
      root.querySelector('.jf-extra').hidden=true;
      root.querySelector('.job-finances>summary').focus({preventScroll:true});
    }else openBreakdown(root,'.jf-margin');
  });
  document.addEventListener('toggle',e=>{
    if(e.target.matches?.('.job-finances:not([open])')){
      const extra=e.target.querySelector('.jf-extra');
      if(extra)extra.hidden=true;
    }
  },true);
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
    const report=link('report','Expense Log');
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
        openBreakdown(root,'.jf-adjust');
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
    refreshChecks(header?.querySelector('.jf-sheet'),p,preview||ledger.totals(id),!!preview);
    const chart=header.querySelector('hub-project-allocations');
    if(chart&&chart.dataset.plan!==summary.allocation&&!preview)chart.dataset.plan=summary.allocation;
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
        ${owner?'<button type="button" data-jf-extra="open">Margin &amp; adjustments</button>':''}
        ${button('Walkthrough notes','portalJump','notes')}
        ${button('Project photos','portalJump','photos')}
        ${owner&&S.mode==='cloud'?button('Assign employee','team',p.id):''}
        ${owner&&p.status!=='archived'?button('Archive project','archiveProject',p.id):''}
      </div></details>`;
    const installments=owner?ledger.projectChecks(p.id,totals):[];
    const revealFinance=view==='financials';
    const summary=financialSummary(p,totals,data,owner,!closed);
    const financials=`<details class="job-finances" ${revealFinance?'open':''}>
      <summary><span class="jf-title">${glyph('chevron')}Financials</span>
        ${businessDate().slice(5,7)==='12'?desk.calendarLights():''}
      </summary>
      <div class="job-financials">
        <div class="jf-layout">
        <section class="jf-sheet" data-for-project="${esc(p.id)}" aria-label="Project payment calculation">
          ${projectFinancials(totals,owner,installments,p.id)}
        </section>
        ${owner?`<hub-project-allocations data-job="${esc(p.id)}" data-scope="${esc(HubDocuments.owner())}" data-plan="${summary.allocation}"></hub-project-allocations>`:''}
        </div>
      </div>
      <div class="jf-body jf-extra" hidden>
        <button type="button" data-jf-extra="close">Close details</button>
        <div data-finance-view="${esc(p.id)}">${summary.margin}</div>
      </div>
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
      ...(owner?[['report','Expense Log',desk.projectPanel(p)]]:[])
    ];
    const prefix='pp-billing-'+(++projectBillingRenderId);
    const billingHeader=`<nav class="pr-tabs" role="tablist" aria-label="Project billing">${tabs.map(([id,title])=>
      `<button type="button" role="tab" data-action="portalBilling" data-id="${id}" id="${prefix}-tab-${id}" aria-controls="${prefix}-${id}" aria-selected="${activeSection==='billing'&&id===selected}" tabindex="${id===selected?0:-1}">${projectBillingIcon(id)}<b class="pr-tab-label">${title}</b>${counts[id]?`<span class="pr-count">${counts[id]}</span>`:''}</button>`).join('')}</nav>`;
    const billing=tabs.map(([id,,body])=>
      `<div data-billing-panel="${id}" role="tabpanel" id="${prefix}-${id}" aria-labelledby="${prefix}-tab-${id}" ${id===selected?'':'hidden'}>${body}</div>`
    ).join('');
    const sections=[
      ['billing','Billing',billing],
      ['notes','Notes',notes+'<div class="od-job">'+desk.schedulePanel(p)+'</div>'],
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
          <div class="jd-client-tools">
            <div class="jd-contact">${name}${place}</div>
            ${owner?desk.cashRegister():''}
          </div>
          ${owner?`<div class="job-dates">
            ${desk.finishButton(p)}
            <div class="job-check-slot">${desk.nextCheckButton(p,installments)}</div>
          </div>`:''}
        </div>
        <div class="jd-stage">
          ${stageRail(p)}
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


// Read-only projections and incurred costs share the project ledger. Only the
// sandbox can be edited, and it stores integer cents in this browser tab.
let allocationId=0;
class HubProjectAllocations extends HTMLElement {
  static observedAttributes=['data-plan'];
  static names=['Payroll','Materials','Expenses','Profit'];
  static point(turn,r=1){
    const a=turn*Math.PI*2;
    return [220+154*r*Math.sin(a),157-133*r*Math.cos(a)];
  }
  // Offset each side equally on the circular plane, then project the rounded
  // corners through the same tilt as the rim. Preserve hairline allocations.
  static wedge(start,end){
    const {point}=HubProjectAllocations,share=end-start;
    if(share<=0)return '';
    if(share>=1-1e-12)return 'M220 24A154 133 0 1 1 220 290A154 133 0 1 1 220 24Z';
    const gap=Math.min(.85,share*95),round=Math.min(4.6,share*240);
    const a=start+gap/(308*Math.PI),b=end-gap/(308*Math.PI),curve=round/(308*Math.PI);
    const tip=point((start+end)/2,Math.min(.18,gap/(154*Math.sin(share*Math.PI))));
    const side=(t,d)=>point(t).map((n,i)=>tip[i]+(n-tip[i])*d/154);
    return `M${side(b,4)}Q${tip} ${side(a,4)}L${side(a,154-round)}Q${point(a)} ${point(a+curve)}
      A154 133 0 ${b-a-2*curve>.5?1:0} 1 ${point(b-curve)}Q${point(b)} ${side(b,154-round)}Z`;
  }
  static dollars(n){
    return (n/100).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  }
  static money(n){
    return (n/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:n%100?2:0});
  }
  connectedCallback(){this.configure();}
  attributeChangedCallback(name,old,val){if(this.isConnected&&val!==old)this.configure();}
  configure(mode){
    const [total,payroll,materials,expenses,partial,incurred,incomplete,profit]=JSON.parse(this.dataset.plan||'[]');
    this.outside?.abort();this.drag=null;this.chosen=null;
    this.total=total;
    if(!Number.isSafeInteger(total)||total<=0){
      this.innerHTML='<h3>Project Allocations</h3><p>Set a positive project total to split the budget.</p>';
      return;
    }
    const {names,money}=HubProjectAllocations;
    const base=[payroll,materials,expenses];
    this.key='hub:allocations:v1:'+this.dataset.scope+':'+this.dataset.job;
    try{mode??=sessionStorage.getItem(this.key+':view');}catch{}
    this.mode=['actual','sandbox'].includes(mode)?mode:'projected';
    this.editing=this.mode==='sandbox';
    this.dataset.mode=this.mode;
    const gradientId='pa-'+(++allocationId)+'-';
    this.unknown=false;
    this.start=0;
    this.note='';
    if(!this.editing){
      const actual=this.mode==='actual';
      const costs=actual?incurred:base;
      this.unknown=actual?incomplete:profit===null;
      this.values=costs.map(n=>n??0);
      const remainder=total-this.values.reduce((a,b)=>a+b,0);
      this.values.push(remainder);
      this.start=this.rotation(this.values);
      this.note=actual?'Recorded costs and timesheet wages to date.':'';
      if(!actual&&partial)this.note='Based on known costs and remaining estimates.';
      if(this.unknown)this.note=actual?'Check timesheet rates and unfinished shifts.':'Complete missing costs in Margin & adjustments.';
      if(remainder<0||this.values.some(n=>n<0))this.note='Slices show positive amounts only. '+this.values.map((n,i)=>n<0?names[i]+' '+HubProjectAllocations.dollars(n):'').filter(Boolean).join(' · ');
    }else{
      this.sandbox(base,partial);
    }
    const viewButton=label=>`<button type="button" data-pa-view="${label.toLowerCase()}" aria-pressed="${this.mode===label.toLowerCase()}">${label}</button>`;
    this.innerHTML=`<header><h3>Project Allocations</h3>
      <div class="pa-modes" role="group" aria-label="Allocation view">
        ${viewButton('Projected')}
        ${viewButton('Sandbox')}
        ${this.editing?'<button type="button" data-reset aria-label="Reset to projected amounts" title="Reset to projected amounts">↺</button>':''}
        ${viewButton('Actual')}
      </div></header>
      <div class="pa-visual"><svg viewBox="0 0 440 314" class="pa-wheel" role="group" aria-label="Drag a slice vertically to adjust a sandbox allocation">
        <defs>
          ${names.map((_,i)=>`
            <radialGradient id="${gradientId}face${i}" data-category="${i}" gradientUnits="userSpaceOnUse"
              cx="153" cy="55" r="276" fx="150" fy="48">
              <stop stop-color="var(--pa-light)"/><stop offset=".58" stop-color="var(--pa-mid)"/>
              <stop offset="1" stop-color="var(--pa-dark)"/>
            </radialGradient>
            <linearGradient id="${gradientId}wall${i}" data-category="${i}" gradientUnits="userSpaceOnUse" x1="66" x2="374">
              <stop stop-color="var(--pa-dark)"/><stop offset=".15" stop-color="var(--pa-mid)"/>
              <stop offset=".24" stop-color="var(--pa-light)"/><stop offset=".39" stop-color="var(--pa-mid)"/>
              <stop offset=".86" stop-color="var(--pa-dark)"/><stop offset=".99" stop-color="var(--pa-mid)"/>
            </linearGradient>`).join('')}
          <linearGradient id="${gradientId}shine" x1="0" y1="0" x2=".34" y2="1">
            <stop stop-color="var(--pa-glint)" stop-opacity=".105"/>
            <stop offset=".36" stop-color="var(--pa-glint)" stop-opacity=".04"/>
            <stop offset=".74" stop-color="var(--pa-shade)" stop-opacity="0"/>
            <stop offset="1" stop-color="var(--pa-shade)" stop-opacity=".14"/>
          </linearGradient>
          <radialGradient id="${gradientId}lip">
            <stop offset=".946" stop-color="var(--pa-glint)" stop-opacity="0"/>
            <stop offset=".981" stop-color="var(--pa-glint)" stop-opacity=".16"/>
            <stop offset=".989" stop-color="var(--pa-glint)" stop-opacity=".33"/>
            <stop offset=".996" stop-color="var(--pa-glint)" stop-opacity=".14"/>
            <stop offset="1" stop-color="var(--pa-shade)" stop-opacity=".20"/>
          </radialGradient>
          <filter id="${gradientId}round" color-interpolation-filters="sRGB" x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="1.7" result="height"/>
            <feSpecularLighting in="height" surfaceScale="4" specularConstant=".54" specularExponent="20" lighting-color="var(--pa-glint)" result="glint">
              <feDistantLight azimuth="236" elevation="27"/>
            </feSpecularLighting>
            <feComposite in="glint" in2="SourceAlpha" operator="in" result="reflection"/>
            <feComposite in="reflection" in2="SourceGraphic" operator="arithmetic" k2="1" k3="1"/>
          </filter>
        </defs>
        <g class="pa-depth" aria-hidden="true">
          <ellipse cx="220" cy="178" rx="149" ry="128" fill="var(--widget-shadow)" opacity=".20" style="filter:blur(7px)"/>
          <ellipse cx="220" cy="175" rx="151" ry="132" fill="var(--widget-shadow)" opacity=".16" style="filter:blur(3px)"/>
          <ellipse cx="220" cy="172" rx="153.5" ry="133" fill="var(--pa-shade)"/>
          ${names.map((_,i)=>`<path data-wall="${i}" fill="url(#${gradientId}wall${i})"/>`).join('')}
          <ellipse cx="220" cy="157" rx="153.9" ry="132.9" fill="var(--pa-shade)"/>
        </g>
        <g class="pa-faces" filter="url(#${gradientId}round)">
          ${names.map((_,i)=>`<path role="button" tabindex="0" data-slice="${i}" fill="url(#${gradientId}face${i})"><title></title></path>`).join('')}
        </g>
        <g class="pa-finish" aria-hidden="true">
          <ellipse cx="220" cy="157" rx="154" ry="133" fill="url(#${gradientId}shine)"/>
          <ellipse cx="220" cy="157" rx="154" ry="133" fill="url(#${gradientId}lip)"/>
        </g>
        <g class="pa-labels" aria-hidden="true"></g>
      </svg>
      <div class="pa-adjust" hidden role="group" aria-label="Sandbox adjustment">
        <select aria-label="Allocation category">${names.map((name,i)=>`<option value="${i}">${name}</option>`).join('')}</select>
        <input type="text" inputmode="decimal" autocomplete="off" data-share aria-label="Allocation amount">
        <input type="range" data-pa-slider min="0" max="${total}" step="1" aria-orientation="vertical">
      </div></div>
      <div class="pa-result"><span></span><strong></strong></div>`;
    this.paths=[...this.querySelectorAll('[data-slice]')];
    this.walls=[...this.querySelectorAll('[data-wall]')];
    this.adjust=this.querySelector('.pa-adjust');
    this.slider=this.adjust.querySelector('input[type=range]');
    this.amount=this.adjust.querySelector('[data-share]');
    for(const button of this.querySelectorAll('[data-pa-view]'))button.onclick=()=>{
      const mode=button.dataset.paView;
      if(this.mode===mode)return this.dismiss();
      this.switchMode(mode);
      this.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    const reset=this.querySelector('[data-reset]');
    if(reset)reset.onclick=()=>{
      this.dismiss();this.values=this.base.slice();this.start=this.rotation(this.base);this.draw();
      try{sessionStorage.removeItem(this.key);}catch{}
    };
    this.draw();
    const wheel=this.querySelector('.pa-wheel');
    wheel.onpointerdown=e=>{
      const slice=e.target.closest('[data-slice]');
      if(!slice||!e.isPrimary||e.button!==0)return;
      e.preventDefault();e.stopPropagation();
      this.amount.blur();
      const box=wheel.getBoundingClientRect();
      this.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,i:Number(slice.dataset.slice),y:e.clientY,span:Math.max(180,box.height),
        left:e.clientX>box.left+box.width/2,mode:this.mode,initial:this.values.slice(),start:this.start};
    };
    this.onpointermove=e=>{
      const d=this.drag;
      if(!d||d.id!==e.pointerId)return;
      const dy=d.y-e.clientY;
      if(!d.moved){
        if(Math.abs(dy)<4)return;
        d.moved=true;
        this.pick(d.i,d.left);
        this.drag=d;
        d.base=this.values.slice();
      }
      const unit=total>=100000?100:1;
      this.setAmount(d.base[d.i]+Math.round(dy*total/d.span/unit)*unit,d.base);
    };
    const end=e=>{
      const d=this.drag;
      if(!d||d.id!==e.pointerId)return;
      this.drag=null;
      if(e.type!=='pointerup'){
        if(!d.moved)return;
        if(d.mode!=='sandbox')return this.switchMode(d.mode);
        this.values=d.initial;this.start=d.start;this.dismiss();this.draw();
      }else if(d.moved)this.save();
      else if(this.editing)this.pick(d.i,d.left);
    };
    this.onpointerup=this.onpointercancel=this.onlostpointercapture=end;
    wheel.onkeydown=e=>{
      if(!e.target.matches('[data-slice]')||!['Enter',' '].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      this.pick(Number(e.target.dataset.slice),false);this.slider.focus({preventScroll:true});
    };
    this.adjust.querySelector('select').onchange=e=>this.pick(Number(e.target.value),this.adjust.dataset.left==='true');
    this.slider.oninput=()=>{
      this.setAmount(Number(this.slider.value),this.initial);this.save();
    };
    this.slider.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.stopPropagation();e.preventDefault();
      const delta=['ArrowUp','ArrowRight'].includes(e.key)?1:-1;
      this.setAmount(this.values[this.chosen]+delta*Math.max(1,Math.round(total/100)),this.initial);
      this.save();
    };
    const input=this.amount;
    input.onfocus=()=>{input.value=(this.values[this.chosen]/100).toFixed(2);input.select();};
    input.onkeydown=e=>{
      if(!['Escape','Enter'].includes(e.key))return;
      e.stopPropagation();e.preventDefault();
      if(e.key==='Escape')input.value=money(this.values[this.chosen]);
      input.blur();
    };
    input.onblur=()=>{
      if(!this.isConnected||this.chosen==null)return;
      const raw=input.value.trim().replace(/[$,]/g,''),n=Math.round(Number(raw)*100);
      if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)||n>total){
        input.value=money(this.values[this.chosen]);return;
      }
      this.setAmount(n,this.initial);this.save();
    };
  }
  switchMode(mode){
    try{sessionStorage.setItem(this.key+':view',mode);}catch{}
    this.configure(mode);
  }
  pick(index,left){
    if(!this.editing){
      // Copy the visible breakdown only once a drag begins. Never modify the ledger.
      const from=this.values.slice(),start=this.start;
      this.switchMode('sandbox');
      if(from.every(v=>Number.isSafeInteger(v)&&v>=0)&&from.reduce((a,b)=>a+b,0)===this.total){
        this.values=from;this.start=start;
      }
    }
    this.chosen=index;this.initial=this.values.slice();
    this.adjust.dataset.left=String(left);
    this.adjust.querySelector('select').value=String(index);
    this.adjust.dataset.category=String(index);
    this.slider.setAttribute('aria-label',HubProjectAllocations.names[index]+' allocation');
    this.adjust.hidden=false;
    this.inset=440*(this.adjust.offsetWidth+6)/this.adjust.parentElement.clientWidth;
    this.outside?.abort();this.outside=new AbortController();
    const opts={capture:true,signal:this.outside.signal};
    document.addEventListener('pointerdown',ev=>{if(!this.adjust.contains(ev.target))this.dismiss();},opts);
    document.addEventListener('keydown',ev=>{
      if(ev.key!=='Escape')return;
      ev.stopPropagation();ev.preventDefault();
      const face=this.paths[this.chosen];
      this.amount.value=HubProjectAllocations.money(this.values[this.chosen]);
      this.dismiss();face.focus({preventScroll:true});
    },opts);
    this.draw();
  }
  dismiss(){
    this.outside?.abort();
    this.amount.blur();
    this.adjust.hidden=true;this.chosen=null;
    this.draw();
  }
  disconnectedCallback(){this.outside?.abort();}
  setAmount(n,base){
    const i=this.chosen;
    if(i==null)return;
    this.values=base.slice();
    let delta=Math.min(this.total,Math.max(0,n))-base[i];
    // Balance against profit first, then expenses, materials and payroll.
    // Work from the drag's starting split so reversing course restores it exactly.
    for(const j of [3,2,1,0]){
      if(i===j||!delta)continue;
      const taken=Math.min(this.values[j],delta);
      this.values[j]-=taken;this.values[i]+=taken;delta-=taken;
    }
    this.draw();
  }
  save(){
    const {start,values,total}=this;
    try{sessionStorage.setItem(this.key,JSON.stringify({start,values,total}));}
    catch{this.querySelector('.pa-result').title='Preview only. Tab storage unavailable.';}
  }
  rotation(values){
    // Center the profit wedge toward the front, leaving both sides for labels.
    const sum=values.reduce((s,v)=>s+Math.max(0,v),0);
    return .5+Math.max(0,values[3])/(2*sum);
  }
  sandbox(base,partial){
    const {total}=this,{money}=HubProjectAllocations;
    let left=total;
    this.base=base.map(n=>{
      const cost=Math.max(0,n??0);
      left-=cost;
      return cost;
    });
    this.note=partial?'Based on known costs only.':'';
    if(base.some(n=>n<0))this.note='Negative costs are shown as zero in this sandbox.';
    if(left<0){
      const scale=total/(total-left);
      let rest=total;
      this.base=this.base.map((n,i)=>{
        const value=i===2?rest:Math.min(rest,Math.round(n*scale));
        rest-=value;return value;
      });
      this.note='Costs exceed the budget by '+money(-left)+'. Slices scaled to fit.';
      left=0;
    }else if(base.includes(null)){
      // Show a clearly marked starting split for costs without an estimate.
      const unknown=base.filter(n=>n==null).length;
      const share=Math.floor(left/(unknown+1));
      base.forEach((n,i)=>{if(n==null){this.base[i]=share;left-=share;}});
      this.note='Sample split for missing costs. Edit any amount.';
    }
    this.base.push(left);
    this.values=this.base.slice();this.start=this.rotation(this.base);
    try{
      const saved=JSON.parse(sessionStorage.getItem(this.key));
      if(saved?.total===total&&Number.isFinite(saved.start)&&Array.isArray(saved.values)&&
         saved.values.length===4&&saved.values.every(n=>Number.isSafeInteger(n)&&n>=0)&&
         saved.values.reduce((a,b)=>a+b,0)===total){
        this.values=saved.values;this.start=saved.start;
      }
    }catch{}
  }
  draw(){
    const {names,point,dollars,money}=HubProjectAllocations;
    const total=this.values.reduce((s,v)=>s+Math.max(0,v),0);
    const profit=this.values[3],result=this.querySelector('.pa-result');
    const heading=this.editing?'Sandbox profit':this.mode==='actual'?'Margin to date':'Est. Profit';
    result.querySelector('span').textContent=heading;
    result.querySelector('strong').textContent=this.unknown?'Review':dollars(profit);
    result.dataset.loss=String(profit<0);
    // A shallow ellipse and only the visible half of each curved rim give
    // every slice the same perspective, including arcs crossing twelve o'clock.
    const labels=[],outside=[[],[]];
    const adjusting=this.chosen!==null;
    const left=this.adjust.dataset.left==='true';
    let start=this.start;
    this.values.forEach((v,i)=>{
      const share=Math.max(0,v)/total,end=start+share,mid=start+share/2;
      const name=i===3&&this.unknown?'Unallocated':i===3&&this.mode==='actual'?'Margin':names[i];
      const amount=dollars(v);
      const arc=HubProjectAllocations.wedge(start,end);
      let rim='';
      for(let turn=Math.floor(start);turn<=Math.floor(end);turn++){
        const a=Math.max(start,turn+.25),b=Math.min(end,turn+.75);
        if(a>=b)continue;
        const [x,y]=point(a);
        rim+=`M${x} ${y}A154 133 0 0 1 ${point(b)}v16A154 133 0 0 0 ${x} ${y+16}Z`;
      }
      this.walls[i].setAttribute('d',rim);
      const face=this.paths[i];
      face.setAttribute('d',arc);
            const employees=new Map();
      if(i===0)for(const row of window.HubJobTotals?.(this.dataset.job)?.costs||[]){
        if(row.deleted||row.category!=='Labor'||!Number.isSafeInteger(row.amount))continue;
        const employee=(row.employee||row.note?.match(/^(.+?) — Cash App — /)?.[1]||'').trim();
        if(employee)employees.set(employee,(employees.get(employee)||0)+row.amount);
      }
      face.firstElementChild.textContent=i===0
        ?[...employees].map(([employee,value])=>employee+' · '+money(value)).join('\n')
        :name+' · '+amount;
      face.setAttribute('aria-label',face.firstElementChild.textContent);
      if(share){
        // Test the text's corners inside the wedge. Narrow slices use a
        // non-overlapping callout instead of shrinking or hiding the amount.
        const fits=(cx,cy,w,h)=>[-1,1].every(dx=>[-1,1].every(dy=>{
          const x=(cx+dx*w/2-220)/154,y=(cy+dy*h/2-157)/133;
          const angle=Math.atan2(x,-y)/(2*Math.PI)-mid;
          return x*x+y*y<.95&&Math.abs(angle-Math.round(angle))<share/2;
        }));
        const font=share>.32?19:17;
        const width=Math.max(8.6*name.length,amount.length*font*.575)+3;
        const r=(share===1?[0]:[share>.55 ? .38 : .72,.62,.52,.76]).find(r=>{
          const [x,y]=point(mid,r);
          return fits(x,y,width,50);
        });
        if(r!=null){
          const [x,y]=point(mid,r);
          if(!adjusting||(left?x-width/2>this.inset:x+width/2<440-this.inset)){
            labels.push(`<g class="pa-on" data-category="${i}" text-anchor="middle" transform="translate(${x} ${y})">
              <text y="-6" font-size="15">${name}</text>
              <text y="19" font-size="${font}" font-weight="750">${amount}</text></g>`);
          }
        }else{
          const [x,y]=point(mid);
          outside[Number(x>220)].push({x,y,name,amount,i});
        }
      }
      face.toggleAttribute('data-current',this.chosen===i);
      face.tabIndex=v>0?0:-1;
      if(this.chosen===i){
        this.slider.value=String(v);
        this.slider.setAttribute('aria-valuetext',money(v));
        if(this.amount!==document.activeElement)this.amount.value=money(v);
      }
      start=end;
    });
    // Use the space above the rim for the wedge nearest twelve o'clock.
    // Center the pair together so adjacent slivers can flank it on either side.
    const top=outside.flat().filter(p=>p.y<30).sort((a,b)=>a.y-b.y)[0];
    if(top){
      const {x,i,name,amount}=top;
      const center=Math.max(199,Math.min(241,x));
      const font=Math.min(16,133/((name.length+amount.length)*.58));
      const split=center+(name.length-amount.length)*font*.27;
      labels.push(`<g class="pa-call" data-category="${i}" font-size="${font}">
        <text x="${split-3}" y="18" text-anchor="end">${name}</text>
        <text x="${split+3}" y="18" font-weight="750">${amount}</text></g>`);
    }
    // Follow the silhouette, allowing for the thickness of the front wall.
    outside.forEach((side,right)=>{
      if(adjusting&&Boolean(right)!==left)return;
      const items=side.filter(p=>p!==top).sort((a,b)=>a.y-b.y);
      // Center a run of neighboring labels around the corresponding arcs.
      const positions=items.map(p=>157+(p.y-157)*1.15);
      for(let j=positions.length-2;j>=0;j--){
        positions[j]=Math.min(positions[j],(positions[j]+positions[j+1]-48)/2);
      }
      let last=-24;
      items.forEach(({name,amount,i},index)=>{
        const cy=Math.min(288-(items.length-index-1)*48,Math.max(last+48,top?30:25,positions[index]));
        last=cy;
        const dy=Math.max(0,157-cy-23,cy-173-23);
        const space=220-Math.sqrt(Math.max(0,1-(dy/133)**2))*154-7;
        const tx=right?440-space:space;
        const labelSize=Math.min(16,(space-1)*1.74/name.length);
        const size=Math.min(17,(space-1)*1.68/amount.length);
        labels.push(`<g class="pa-call" data-category="${i}" text-anchor="${right?'start':'end'}">
          <text x="${tx}" y="${cy-5}" font-size="${labelSize}">${name}</text>
          <text x="${tx}" y="${cy+17}" font-size="${size}" font-weight="750">${amount}</text></g>`);
      });
    });
    this.querySelector('.pa-labels').innerHTML=labels.join('');
    result.title=this.note||'';
    result.setAttribute('aria-label',heading+' '+(this.unknown?'Review':dollars(profit))+' '+this.note);

  }
}
if(!customElements.get('hub-project-allocations'))customElements.define('hub-project-allocations',HubProjectAllocations);
