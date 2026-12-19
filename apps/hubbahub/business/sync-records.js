// Private account documents share the ledger used by documents.js.
(()=>{
  'use strict';
  const types=new Set(['estimate','invoice','receipt','projectChange','projectPaymentCopy','contract','catalogItem','jobCost','notification','material']);
  const reserved=new Set(['__proto__','prototype','constructor']);
  const plain=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
  const invalid=()=>{throw Error('Invalid synced document or attachment.');};
  function account(uid){
    const s=window.OpsStore;
    if(typeof uid!=='string'||!uid||s?.mode!=='cloud'||s.user?.id!==uid||s.user.is_anonymous)throw Error('Account changed. Reopen this workspace.');
    return 'account:'+uid;
  }
  function validate(row,id,scope){
    if(!plain(row)||typeof id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(id)||reserved.has(id)||
       row.id!==id||row.owner!==scope||!types.has(row.type)||Object.hasOwn(row,'__hubBlob')||
       (Object.hasOwn(row,'owner_id')&&(typeof row.owner_id!=='string'||'account:'+row.owner_id!==scope)))invalid();
  }
  function open(){
    return new Promise((resolve,reject)=>{
      const r=indexedDB.open('hub-document-ledger-v1',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'id'});
      r.onerror=()=>reject(r.error);
      r.onsuccess=()=>resolve(r.result);
    });
  }
  function media(type){
    if(typeof type!=='string'||!/^(?:application\/(?:pdf|octet-stream)|image\/(?:jpeg|jpg|png|webp|heic|heif|avif|gif|bmp|tiff))?$/.test(type))invalid();
    return type;
  }
  function packFile(blob,jobs){
    const out={__hubBlob:'',type:media(blob.type)};
    if(blob instanceof File)Object.assign(out,{name:blob.name,lastModified:blob.lastModified});
    jobs.push(()=>new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>{out.__hubBlob=reader.result.slice(reader.result.indexOf(',')+1);resolve();};
      reader.onerror=reader.onabort=()=>reject(reader.error||Error('Could not read attachment.'));
      reader.readAsDataURL(blob);
    }));
    return out;
  }
  function unpackFile(v,restore){
    const {__hubBlob:data,type,name,lastModified}=v;
    media(type);
    const file=typeof name==='string'&&Number.isSafeInteger(lastModified);
    if(typeof data!=='string'||Object.keys(v).length!==(file?4:2))invalid();
    if(!restore)return file?{__hubBlob:data,type,name,lastModified}:{__hubBlob:data,type};
    const raw=atob(data);
    if(btoa(raw)!==data)invalid();
    const bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    return file?new File([bytes],name,{type,lastModified}):new Blob([bytes],{type});
  }
  // Sort keys at every level. Arrays retain their original order.
  function walk(v,scope,mode,jobs,depth=0){
    if(depth>96)invalid();
    if(v===null||typeof v==='boolean'||typeof v==='string'||Number.isFinite(v))return v;
    if(mode==='pack'&&v instanceof Blob)return packFile(v,jobs);
    const child=value=>walk(value,scope,mode,jobs,depth+1);
    if(Array.isArray(v))return v.map(x=>child(x??null));
    if(!plain(v))invalid();
    if(Object.hasOwn(v,'__hubBlob')){
      if(mode==='pack')invalid();
      return unpackFile(v,mode==='restore');
    }
    if(Object.hasOwn(v,'owner')&&v.owner!==scope)invalid();
    const out={};
    for(const key of Object.keys(v).sort()){
      if(reserved.has(key))invalid();
      if(v[key]!==undefined)out[key]=child(v[key]);
    }
    return out;
  }
  async function pack(row,scope){
    const jobs=[],out=walk(row,scope,'pack',jobs);
    await Promise.all(jobs.map(start=>start()));
    return out;
  }
  async function read(uid){
    const scope=account(uid),db=await open(),out={};
    let rows;
    try{
      rows=await new Promise((resolve,reject)=>{
        const r=db.transaction('records').objectStore('records').getAll();
        r.onsuccess=()=>resolve(r.result);
        r.onerror=()=>reject(r.error);
      });
    }finally{db.close();}
    for(const row of rows){
      if(row.owner!==scope||!types.has(row.type))continue;
      account(uid);
      validate(row,row.id,scope);
      out[row.id]=await pack(row,scope);
    }
    account(uid);
    return out;
  }
  async function apply(uid,expectedMap,nextMap){
    const scope=account(uid),changes=[];
    if(!plain(expectedMap)||!plain(nextMap))invalid();
    // Missing rows never remove local data. Deletions use the ledger's deleted field.
    for(const [id,row] of Object.entries(nextMap)){
      validate(row,id,scope);
      let before;
      if(Object.hasOwn(expectedMap,id)){
        const old=expectedMap[id];
        validate(old,id,scope);
        if(old.type!==row.type)invalid();
        before=JSON.stringify(walk(old,scope,'canonical'));
        if(before===JSON.stringify(walk(row,scope,'canonical')))continue;
      }
      changes.push({id,before,after:walk(row,scope,'restore')});
    }
    if(!changes.length)return false;
    const db=await open();
    try{
      await new Promise((resolve,reject)=>{
        account(uid);
        const tx=db.transaction('records','readwrite'),store=tx.objectStore('records');
        let failure;
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(failure||tx.error||Error('Document sync canceled.'));
        const abort=e=>{failure=e;tx.abort();};
        // Recheck bytes under the write lock. A pending key request keeps Safari
        // from committing while FileReader reads nested attachments.
        for(const {id,before,after} of changes){
          const r=store.get(id);
          r.onsuccess=()=>{
            try{
              account(uid);
              const current=r.result;
              if(current===undefined&&before===undefined){store.add(after);return;}
              if(current?.owner!==scope||before===undefined)throw Error('Document ID conflict. Local documents were preserved.');
              let ready=false,error,actual;
              pack(current,scope).then(result=>{actual=result;ready=true;},e=>{error=e;ready=true;});
              const check=()=>{
                try{
                  account(uid);
                  if(!ready){store.getKey(id).onsuccess=check;return;}
                  if(error)throw error;
                  if(JSON.stringify(actual)!==before)throw Error('A document changed during sync. Try again.');
                  store.put(after);
                }catch(e){abort(e);}
              };
              check();
            }catch(e){abort(e);}
          };
        }
      });
    }finally{db.close();}
    window.dispatchEvent(new Event('hub-documents-changed'));
    return true;
  }
  if(OpsStore.isEnVitro){
    window.HubSyncRecords=Object.freeze({
      async pack(record,uid){
        const scope=account(uid);
        validate(record,record.id,scope);
        return pack(record,scope);
      },
      unpack(record,id,uid){
        const scope=account(uid);
        validate(record,id,scope);
        return walk(record,scope,'restore');
      }
    });
  }else window.HubSyncRecords=Object.freeze({read,apply});
})();
