/* One local effect for the whole Hub, independent of sidebar remounts. */
(()=>{
'use strict';
const preference='hubbahub:weather-effects:1';
const choices=['auto','snow','off'];
function savedMode(){
  try{const value=localStorage.getItem(preference);if(choices.includes(value))return value;}catch{}
  return 'auto';
}
let mode=savedMode(),forecast,autoState='unavailable',timer,activeTown;
const controls=new Set();
const hour=3600000;

// The banner shows the hours ahead. Here a wet hour earlier today also counts.
// Keep the first predicted wet hour through rolling updates once it has begun.
// A new forecast can still cancel a future prediction before that hour.
function outlook(data,town,now){
  const {localStamp,forecastArt}=forecast;
  const today=localStamp(now).slice(0,10);
  const key='hubbahub:rain-hour:1:'+town;
  const sameDay=at=>Number.isFinite(at)&&Math.abs(at)<8.64e15&&localStamp(at).startsWith(today);
  let prior;
  try{prior=Number(localStorage.getItem(key));}catch{}
  if(prior>0&&prior<=now&&sameDay(prior))return 'rain';
  let covered=false,first=Infinity;
  for(const source of ['nws','met']){
    if(!data||!(now-(data[source+'Time']||data.ts)<12*hour))continue;
    for(const period of data[source]||[]){
      if(!sameDay(period.at))continue;
      if(!period.condition&&!Number.isFinite(period.pop)&&!Number.isFinite(period.mm))continue;
      const art=forecastArt(period);
      covered=true;
      if(art==='snow'||art==='sleet')continue;
      if(['rain','downpour','drizzle','storm'].includes(art)||period.mm>0||
         (Number.isFinite(period.pop)&&period.pop>0&&period.pop<=100)){
        first=Math.min(first,period.at);
      }
    }
  }
  try{
    if(first<Infinity&&first!==prior)localStorage.setItem(key,String(first));
    else if(first===Infinity&&prior&&(covered||!sameDay(prior)))localStorage.removeItem(key);
  }catch{}
  return first<Infinity?'rain':covered?'clear':'unavailable';
}
function show(){
  const kind=mode==='auto'?autoState:mode;
  display(kind==='rain'||kind==='snow'?kind:null);
  for(const control of controls)control.paint();
}
function evaluate(){
  clearTimeout(timer);
  if(mode!=='auto'||!forecast){show();return;}
  activeTown=forecast.town();
  const now=Date.now(),data=forecast.readWeather(activeTown);
  autoState=outlook(data,activeTown,now);
  show();
  // Bound the next cache check by local midnight, including on DST weekends.
  const local=forecast.localStamp(now);
  const minutes=1440-Number(local.slice(11,13))*60-Number(local.slice(14,16));
  const midnight=minutes*60000-now%60000+50;
  const retry=(data?.attempt||data?.ts||now)+(data?.failed?5:30)*60000-now;
  if(!document.hidden)timer=setTimeout(refresh,Math.min(midnight,Math.max(60000,retry)));
}
function refresh(){
  evaluate();
  if(mode==='auto'&&forecast&&!document.hidden){
    // Same in-flight request and cache as the Operations forecast.
    forecast.requestWeather(activeTown).catch(()=>{});
  }
}
window.HubWeatherEffects={
  connect(source){
    if(forecast===source&&activeTown===source.town())return;
    forecast=source;
    refresh();
  },
  updated(town){
    if(mode!=='auto'||forecast?.town()!==town)return;
    if(activeTown!==town)refresh();
    else evaluate();
  }
};
function choose(value){
  mode=value;
  try{localStorage.setItem(preference,mode);}catch{}
  refresh();
}
window.addEventListener('storage',e=>{
  if(e.key===preference||e.key===null){mode=savedMode();refresh();}
});

// Draw the small shapes once. Each frame only moves those sprites.
const random=(min,max)=>min+Math.random()*(max-min);
function sprite(kind){
  const tile=document.createElement('canvas');
  const rain=kind==='rain',crystal=kind==='crystal';
  tile.width=rain?12:48;tile.height=48;
  const c=tile.getContext('2d');
  if(rain){
    const streak=c.createLinearGradient(0,1,0,47);
    streak.addColorStop(0,'#89b9df00');streak.addColorStop(.65,'#6498bcbb');streak.addColorStop(1,'#c7eaffee');
    c.strokeStyle=streak;c.lineWidth=2.9;c.lineCap='round';
    c.beginPath();c.moveTo(10,1);c.lineTo(2,46);c.stroke();
    c.translate(1.75,0);c.strokeStyle='#e1f6ffa6';c.lineWidth=1.6;c.stroke();
    return tile;
  }
  c.translate(24,24);
  // Offset the cool shadow so bright flakes stay soft on white panels too.
  const haze=c.createRadialGradient(1,3,1,1,3,21);
  haze.addColorStop(0,'#6396bd9e');haze.addColorStop(.48,'#83acc977');
  haze.addColorStop(1,'#a0c5db00');
  c.fillStyle=haze;c.fillRect(-24,-24,48,48);
  if(!crystal){
    const light=c.createRadialGradient(-3,-3,2,-2,-2,16);
    light.addColorStop(0,'#ffffff');light.addColorStop(.48,'#f0faffed');
    light.addColorStop(1,'#d7eeff00');
    c.fillStyle=light;c.fillRect(-24,-24,48,48);
  }
  if(crystal){
    const arm=random(9,13),fork=random(3,6);
    c.beginPath();
    for(let i=0;i<6;i++){
      c.rotate(Math.PI/3);
      c.moveTo(0,0);c.lineTo(0,-19);
      c.moveTo(-fork,-arm-4);c.lineTo(0,-arm);c.lineTo(fork,-arm-4);
      if(arm>11){c.moveTo(-3,-8);c.lineTo(0,-5);c.lineTo(3,-8);}
    }
    c.lineCap='round';c.lineJoin='round';
    c.strokeStyle='#6193b776';c.lineWidth=3.8;c.stroke();
    c.strokeStyle='#f8fdff';c.lineWidth=2.25;c.stroke();
  }
  return tile;
}
function powder(width){
  const edge=document.createElement('canvas');edge.width=width;edge.height=18;
  const c=edge.getContext('2d');
  const shade=c.createLinearGradient(0,3,0,18);
  shade.addColorStop(0,'#f8fdffed');shade.addColorStop(.48,'#e1f2fbe0');shade.addColorStop(1,'#93b8d2ae');
  const line=x=>7+2*Math.sin(x*.034)+1.5*Math.sin(x*.081)+2.6*Math.sin(x*.012)+.65*Math.sin(x*.29);
  c.beginPath();c.moveTo(0,18);
  for(let x=0;x<=width;x+=2)c.lineTo(x,line(x)+Math.random()*.8);
  c.lineTo(width,18);c.fillStyle=shade;c.fill();
  c.strokeStyle='#fff';c.lineWidth=1.2;c.stroke();
  c.fillStyle='#fff9';
  for(let x=0;x<width;x+=random(3,10))c.fillRect(x,line(x)+random(-2,6),random(1,2.4),1.2);
  return edge;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let canvas,frame=0,printing=false;
function stop(){
  cancelAnimationFrame(frame);frame=0;
  canvas?.remove();canvas=null;
}
function display(kind){
  if(!kind||document.hidden||printing){stop();return;}
  if(canvas?.dataset.hubWeather===kind)return;
  stop();
  canvas=document.createElement('canvas');
  canvas.dataset.hubWeather=kind;
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none!important;user-select:none;z-index:2147483646';
  const ctx=canvas.getContext('2d');
  if(!ctx){stop();return;}
  document.body.append(canvas);
  const rain=kind==='rain',drop=sprite(rain?'rain':'snow');
  const crystals=rain?[]:Array.from({length:5},()=>sprite('crystal'));
  let w,h,edge,particles,last=0,age=0;
  function resize(){
    w=Math.max(1,innerWidth);h=Math.max(1,innerHeight);
    const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(2400000/(w*h)));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    if(!rain)edge=powder(w);
    const count=Math.min(175,Math.max(30,Math.round(w*h/(rain?8900:13200))));
    particles=Array.from({length:count},(_,i)=>{
      const depth=Math.random(),flake=!rain&&i%10===1;
      return {x:random(0,w),y:random(-16,h),phase:random(0,6.28),rate:random(.36,1.05),
        velocity:rain?290+depth*276:17+depth*28,alpha:(rain ? .44 : .55)+depth*.41,
        size:rain?12+depth*12:flake?random(13,21):4+depth*6,
        tile:flake?crystals[Math.floor(i/10)%crystals.length]:drop};
    });
  }
  function draw(now){
    if(now-last>=32||!last){
      const dt=last?Math.min(.07,(now-last)/1000):0;last=now;age+=dt;
      if(w!==innerWidth||h!==innerHeight)resize();
      ctx.clearRect(0,0,w,h);
      const breeze=5*Math.sin(age*.38);
      for(const p of particles){
        p.y+=dt*p.velocity;
        p.x+=dt*(rain?-.173*p.velocity:breeze+13*Math.sin(p.phase+age*p.rate));
        if(p.y>h+12){p.y=-16;p.x=random(0,w);}
        if(p.x < -12)p.x=w+12;
        if(p.x > w+12)p.x=-12;
        ctx.globalAlpha=p.alpha;
        if(p.tile===drop)ctx.drawImage(drop,p.x,p.y,rain?p.size*.25:p.size,p.size);
        else{
          ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.phase+age*p.rate*.52);
          ctx.drawImage(p.tile,-p.size/2,-p.size/2,p.size,p.size);ctx.restore();
        }
      }
      if(edge){
        ctx.globalAlpha=.88;
        ctx.drawImage(edge,0,h-18+Math.max(0,7-age*.26));
      }
    }
    if(!reduced.matches)frame=requestAnimationFrame(draw);
  }
  resize();draw(performance.now());
}
function redraw(){stop();show();}
reduced.addEventListener('change',redraw);
window.addEventListener('resize',()=>{if(canvas&&reduced.matches)redraw();});
window.addEventListener('beforeprint',()=>{printing=true;stop();});
window.addEventListener('afterprint',()=>{printing=false;show();});
window.addEventListener('pagehide',()=>{clearTimeout(timer);stop();});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
document.addEventListener('visibilitychange',refresh);

// Native popover keeps the controls above the scrollable sidebar and supports
// Escape, outside clicks and keyboard navigation, just like the lamp picker.
const icons={
  auto:'<path d="M6 15a4 4 0 0 1-.35-8 6 6 0 0 1 11.5 1A3.5 3.5 0 0 1 18 15H6Zm3 3-1 2m5-2-1 3m5-3-1 2"/>',
  snow:'<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10.6l4-1.1-1.1-4M17.1 18.5l-1.1-4 4-1.1M4 13.4l4 1.1-1.1 4M17.1 5.5l-1.1 4 4 1.1"/>',
  off:'<path d="M2.5 2.5 21.5 21.5M8 6a6 6 0 0 1 10 4 4 4 0 0 1 2.5 6.8M5 9a4.5 4.5 0 0 0 1 9h11"/>'
};
const icon=key=>`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[key]}</svg>`;
const labels={auto:'Auto',snow:'Snow',off:'Off'};
const hints={auto:'Rain if forecast anytime today',snow:'Gentle snowfall',off:'No weather effects'};
class WeatherPicker extends HTMLElement{
  constructor(){
    super();
    const root=this.attachShadow({mode:'open'});
    root.innerHTML=`<style>
      :host{position:absolute;bottom:39px;left:0;z-index:1;pointer-events:auto;display:block}
      *{box-sizing:border-box}
      button{appearance:none;cursor:pointer;touch-action:manipulation;color:inherit;font:inherit;padding:0;background:none;border:0}
      button:focus-visible{outline:2px solid var(--bc-primary,#329b8f);outline-offset:2px}
      .trigger{display:grid;place-items:center;width:30px;height:30px;border-radius:10px;color:var(--font-color,#fff);
        border:1px solid color-mix(in srgb,currentColor 16%,transparent);background:color-mix(in srgb,currentColor 6%,transparent)}
      .trigger[data-active],.trigger:hover,.trigger[aria-expanded=true]{background:#dff3ff;color:#23688f;border-color:#86c3dd}
      section{position:fixed;inset:auto;margin:0;padding:10px;width:min(254px,calc(100vw - 20px));max-height:calc(100dvh - 20px);
        overflow:auto;overscroll-behavior:contain;border:1px solid #fff9;border-radius:17px;box-shadow:0 14px 44px #102f4a36,0 3px 7px #102f4a17;
        background:linear-gradient(140deg,#fff,#eaf5f7);color:#1b3b4b;font:14px/1.35 var(--hub-font,system-ui);color-scheme:light}
      h2{margin:5px 9px 9px;font:690 14px/1.3 var(--hub-font,system-ui)}
      section button{display:grid;grid-template-columns:22px 1fr 15px;align-items:center;gap:9px;width:100%;padding:9px;
        text-align:left;border-radius:10px;min-height:47px;font-weight:630}
      section button:hover{background:#14394a0c}
      section button[aria-pressed=true]{background:#d0efec;color:#0a5d59}
      section button[aria-pressed=true]::after{content:'';width:6px;height:11px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-1px) rotate(45deg)}
      small{display:block;font-size:12px;font-weight:480;color:#425f70;margin-top:2px}
      @media(forced-colors:active){button[aria-pressed=true]{outline:1px solid Highlight}}
    </style>
    <button type="button" class="trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="weather-panel"></button>
    <section id="weather-panel" popover="auto" role="dialog" aria-label="Weather effects">
      <h2>Weather effects</h2>
      ${choices.map(key=>`<button type="button" data-mode="${key}">${icon(key)}<span>${labels[key]}<small>${hints[key]}</small></span></button>`).join('')}
    </section>`;
    const button=root.querySelector('.trigger'),panel=root.querySelector('section');
    const buttons=panel.querySelectorAll('[data-mode]');
    this.paint=()=>{
      if(button.dataset.mode!==mode){
        button.innerHTML=icon(mode);
        button.dataset.mode=mode;
      }
      const status={rain:'Rain forecast today',clear:'No rain forecast today',unavailable:'Forecast unavailable'};
      button.title='Weather effects · '+labels[mode]+(mode==='auto'?' · '+status[autoState]:'');
      button.setAttribute('aria-label',button.title);
      button.toggleAttribute('data-active',mode==='snow'||(mode==='auto'&&autoState==='rain'));
      for(const item of buttons)item.setAttribute('aria-pressed',String(item.dataset.mode===mode));
    };
    this.position=()=>{
      if(!panel.matches(':popover-open'))return;
      const box=button.getBoundingClientRect();
      const x=Math.max(10,Math.min(innerWidth-panel.offsetWidth-10,box.right+7));
      const y=box.top>=panel.offsetHeight+17?box.bottom-panel.offsetHeight:box.top;
      panel.style.left=x+'px';panel.style.top=Math.max(10,Math.min(y,innerHeight-panel.offsetHeight-10))+'px';
    };
    button.popoverTargetElement=panel;
    button.onclick=e=>{
      e.preventDefault();
      if(panel.matches(':popover-open'))panel.hidePopover();
      else{panel.showPopover({source:button});this.position();}
    };
    panel.ontoggle=()=>{
      const open=panel.matches(':popover-open');
      button.setAttribute('aria-expanded',String(open));
      if(open){this.position();panel.querySelector('[aria-pressed=true]').focus({preventScroll:true});}
    };
    for(const item of buttons)item.onclick=()=>{
      choose(item.dataset.mode);panel.hidePopover();button.focus({preventScroll:true});
    };
    panel.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();panel.hidePopover();button.focus({preventScroll:true});}
    };
  }
  connectedCallback(){
    controls.add(this);this.paint();
    window.addEventListener('resize',this.position);
  }
  disconnectedCallback(){
    controls.delete(this);
    window.removeEventListener('resize',this.position);
  }
}
customElements.define('hub-weather-picker',WeatherPicker);
show();
})();
