(function(root){
  'use strict';
  function latest(data,id){return data.estimates.filter(e=>e.project_id===id).sort((a,b)=>Number(b.version)-Number(a.version))[0];}
  function next(data,p){
    if(['complete','completed','archived'].includes(p.status))return null;
    const e=latest(data,p.id),hasNotes=data.walkthroughs.some(n=>n.project_id===p.id);
    let title,tool;
    if(p.status==='active'){
      const item=data.field_items.find(i=>i.project_id===p.id&&i.kind==='punch'&&i.status!=='done');
      title=item?item.title:'Review work plan and completion';tool='notes';
      return {id:p.id+':'+(item?.id||'active'),projectId:p.id,title,tool,fieldId:item?.id||null,due:item?.due_date||p.next_action_due||null};
    }
    if(!hasNotes&&!e&&!['estimating','review'].includes(p.status)){title=p.next_action_due?'Capture walkthrough':'Schedule walkthrough';tool=p.next_action_due?'opsNotes':'schedule';}
    else if(!e){title='Create estimate';tool='opsEstimate';}
    else if(e.status==='draft'){const items=(data.estimate_items||[]).filter(i=>i.estimate_id===e.id),ready=e.scope_confirmed&&items.length>0&&items.every(i=>i.description?.trim()&&i.quantity!=null&&Number.isFinite(Number(i.quantity))&&Number(i.quantity)>0&&i.unit_price!=null&&Number.isFinite(Number(i.unit_price))&&Number(i.unit_price)>=0);title=ready?'Submit estimate for review':'Continue estimate';tool=ready?'opsReview':'opsEstimate';}
    else if(e.status==='client_ready'){title='Review sending and client approval';tool='opsEstimate';}
    else{title=e.status==='internal_review'?'Record Inspector clearance':e.status==='final_review'?'Complete final review':'Complete estimate review';tool='opsReview';}
    return {id:p.id+':'+tool+':'+(e?.id||''),projectId:p.id,title,tool,due:p.next_action_due||null};
  }
// The rail tracks job milestones. Payments and purchases require their own records.
  const milestones=['Walkthrough','Estimate','Approved','Deposit','Materials','Work','DONE','Close'];
  const phaseStatus=['walkthrough','estimating','active','active','active','active','active','complete'];
  function progress(data,p,choice){
    const stages=milestones,archived=p.status==='archived';
    let index=0;
    if(['complete','completed'].includes(p.status))index=7;
    else if(p.status==='active')index=5;
    else if(latest(data,p.id)||data.walkthroughs.some(n=>n.project_id===p.id)||['estimating','review'].includes(p.status))index=1;
    if(Number.isInteger(choice)&&(phaseStatus[choice]===p.status||(choice===1&&p.status==='walkthrough')))index=choice;
    return {stages,index,percent:Math.round(index/(stages.length-1)*100),label:archived?'Archived':stages[index],archived,next:next(data,p)};
  }
  function tasks(data){return data.projects.map(p=>{const task=next(data,p);return task?{...task,project:p.name,client:data.clients.find(c=>c.id===p.client_id)?.name||'',active:p.status==='active'}:null;}).filter(Boolean).sort((a,b)=>Number(b.active)-Number(a.active)||String(a.due||'9999').localeCompare(String(b.due||'9999'))||a.project.localeCompare(b.project));}
  function duration(notes){
    const match=String(notes||'').match(/^Estimated duration:\s*(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(days?|weeks?)\s*$/im);
    if(!match)return null;
    const upper=Number(match[2]||match[1]),days=Math.ceil(upper*(match[3].toLowerCase().startsWith('week')?5:1));
    if(days<=0||days>3650)return null;
    return {days:days>2?Math.ceil(days/5)*5:days,label:days>2?`${Math.ceil(days/5)} week${Math.ceil(days/5)===1?'':'s'}`:`${days} day${days===1?'':'s'}`,source:match[0]};
  }
  function withDuration(notes,value){
    const clean=String(notes||'').replace(/^Estimated duration:.*(?:\r?\n|$)/gim,'').trim();
    if(!String(value||'').trim())return clean;
    const line='Estimated duration: '+String(value).trim(),parsed=duration(line);
    if(!parsed)throw Error('Enter a duration such as 1 week, 3 weeks, or 4–5 days.');
    return [clean,'Estimated duration: '+parsed.label].filter(Boolean).join('\n\n');
  }
  root.OpsWorkflow={latest,next,progress,milestones,phaseStatus,tasks,duration,withDuration};
  if(typeof module!=='undefined')module.exports=root.OpsWorkflow;
})(globalThis);
