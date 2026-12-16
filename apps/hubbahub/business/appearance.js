/* Shared appearance snapshots for saved themes and layouts. */
(() => {
  const keys=new Set([
    'hub-palette-board-v1',
    'hub-bg-color','hub-menu-color','hub-accent','hub-menu-2-color','hub-accent-2',
    'hub-font-family','hub-font-color','hub-font-size','hub-list-density','hub-parallax',
    'hub-parallax-speed','hub-widget-theme','hub-background-mode','hub-background-style',
    'hub-bg-gradient-color','hub-bg-gradient-angle','hub-background-image-disabled','hub-fd-sections-v1',
    ...Array.from(document.querySelectorAll('[data-widget-var]'),e=>'hub-'+e.id)
  ]);
  window.HubAppearance={capture,validate,apply};
  async function imageRead(){
    const db=await openDB();
    try{return await new Promise((resolve,reject)=>{const q=db.transaction('settings').objectStore('settings').get('background');q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>reject(q.error);});}finally{db.close();}
  }
  async function capture(){return {version:1,settings:Object.fromEntries([...keys].map(k=>[k,localStorage.getItem(k)])),background:await imageRead()};}
  function validate(bundle){
    if(bundle?.version!==1||!bundle.settings||typeof bundle.settings!=='object')throw Error('Invalid saved appearance.');
    const settings={};
    for(const [k,v] of Object.entries(bundle.settings)){
      if(!keys.has(k))continue;
      if(v!==null&&(typeof v!=='string'||v.length>20000))throw Error('Invalid appearance value.');
      settings[k]=v;
    }
    const bg=bundle.background;
    if(bg!==null&&bg!==undefined&&(typeof bg!=='string'||bg.length>11000000||!(/^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,|assets\/)/i.test(bg))))throw Error('Unsupported background image in saved appearance.');
    return {version:1,settings,background:bg||null};
  }
  async function apply(bundle){
    const clean=validate(bundle);
    await saveImage(clean.background);
    if(!Object.hasOwn(clean.settings,'hub-palette-board-v1'))localStorage.removeItem('hub-palette-board-v1');
    for(const [k,v] of Object.entries(clean.settings))v===null?localStorage.removeItem(k):localStorage.setItem(k,v);
    location.reload();
  }

})();
