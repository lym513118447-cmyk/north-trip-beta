'use strict';
/* Private memory sync. IndexedDB remains the source of offline records. */
const MEMORY_OPT=BETA+'.memory-sharing',MEMORY_ORIGIN='https://'+CB_ENV+'.api.tcloudbasegateway.com',MEMORY_BUCKET='north-trip-memories';
let memSyncBusy=false,memSyncTimer=0,memSyncAgain=false,memStatus='未开启回忆共享';
const memEnabled=()=>{try{return !!syncCfg&&localStorage.getItem(MEMORY_OPT)===syncCfg.token}catch{return false}};
const activeMemories=()=>memoryList.filter(x=>!x.deleted&&!x.id.startsWith('test-'));
function normalizeMemory(x){
 const id=x.id,photo=x.photoBytes instanceof ArrayBuffer&&x.photoBytes.byteLength?new Blob([x.photoBytes],{type:'image/jpeg'}):x.photo instanceof Blob?x.photo:null;
 return {...x,photo,photo_key:typeof x.photo_key==='string'?x.photo_key:photo?id+'--'+id+'.jpg':null,expense_id:goodId(x.expense_id)?x.expense_id:null,rev:Number.isInteger(x.rev)&&x.rev>0?x.rev:1,mutation:goodId(x.mutation)?x.mutation:id,deleted:x.deleted===true,synced:x.synced===true};
}
function wireMemory(x){return {id:x.id,travel_date:x.date,place:x.place,note:x.note,photo_key:x.photo_key,expense_id:x.expense_id,created_at:x.createdAt,rev:x.rev,mutation:x.mutation,deleted:x.deleted}}
function validRemoteMemory(x){
 return x&&goodId(x.id)&&typeof x.travel_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.travel_date)&&typeof x.place==='string'&&x.place.length<=120&&typeof x.note==='string'&&x.note.length<=1500&&(x.photo_key===null||typeof x.photo_key==='string'&&x.photo_key.startsWith(x.id+'--')&&x.photo_key.endsWith('.jpg')&&goodId(x.photo_key.slice(x.id.length+2,-4)))&&(x.expense_id===null||goodId(x.expense_id))&&Number.isSafeInteger(x.created_at)&&Number.isInteger(x.rev)&&x.rev>0&&x.rev<=1000000000&&goodId(x.mutation)&&typeof x.deleted==='boolean';
}
function cmpMemory(a,b){return a.deleted!==b.deleted?(a.deleted?1:-1):a.rev!==b.rev?a.rev-b.rev:a.mutation===b.mutation?0:a.mutation>b.mutation?1:-1}
function remoteMemory(r,old){
 return {id:r.id,date:r.travel_date,place:r.place,note:r.note,photo:r.deleted?null:old?.photo_key===r.photo_key?old.photo:null,photoBytes:!r.deleted&&old?.photo_key===r.photo_key?old.photoBytes:null,photo_key:r.photo_key,expense_id:r.expense_id,createdAt:r.created_at,rev:r.rev,mutation:r.mutation,deleted:r.deleted,synced:true,pendingExpense:old?.pendingExpense||null};
}
async function updateMemory(id,fn){
 const db=await openMemoryDb();return new Promise((resolve,reject)=>{
 const tx=db.transaction('moments','readwrite'),s=tx.objectStore('moments'),r=s.get(id);let value;
 r.onsuccess=()=>{try{value=fn(r.result?normalizeMemory(r.result):null);if(value)s.put(value.photoBytes instanceof ArrayBuffer?{...value,photo:null}:value)}catch(e){tx.abort();reject(e)}};
 tx.oncomplete=()=>{db.close();resolve(value)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('LOCAL_SAVE'))};
 });
}
async function readMemories(){
 const stamp=()=>JSON.stringify(memoryList.map(x=>[wireMemory(x),x.synced,x.photo?.size||0,!!x.photoBytes]));const before=stamp(),wasReady=memoryReady;
 try{memoryList=(await memTx('readonly',s=>s.getAll())).map(normalizeMemory);memoryReady=true;await flushMemoryExpenses()}catch{memoryReady=false}
 if(tab==='memories'&&!memBusy&&(before!==stamp()||wasReady!==memoryReady)){const y=scrollY;render();scrollTo(0,y)}
}
async function flushMemoryExpenses(){
 if(!data)return;
 for(const x of memoryList){const draft=canonicalExpense(x.pendingExpense);if(!draft)continue;
  if(!local.expenses.some(e=>e.id===draft.id)&&!commitExpenses([...local.expenses,draft]))continue;
  await updateMemory(x.id,old=>old?{...old,pendingExpense:null}:null);x.pendingExpense=null;queueSync();
 }
}
function setMemStatus(msg){memStatus=msg;const el=$('#mem-status');if(el)el.textContent=msg}
function toggleMemSharing(){
 if(!syncCfg){notify('先在账本页配置腾讯云同步');go('money');return}
 if(memEnabled()){if(!confirm('暂停回忆共享？本机与云端已有照片均保留。'))return;localStorage.removeItem(MEMORY_OPT);setMemStatus('已暂停回忆共享');render();return}
 if(!confirm('开启后，此设备现有及新增回忆（文字、压缩照片、关联账单编号）将上传至你们的私有云端纪念册，另一台使用相同密钥的设备可以读取。原始行程、票券和相册其他照片不会上传。确认开启？'))return;
 try{localStorage.setItem(MEMORY_OPT,syncCfg.token);setMemStatus('等待同步');render();queueMemorySync()}catch{notify('无法保存共享设置')}
}
function queueMemorySync(){clearTimeout(memSyncTimer);if(!memEnabled())return;if(memSyncBusy){memSyncAgain=true;return}memSyncTimer=setTimeout(doMemorySync,400)}
function checkSession(cfg){if(syncCfg!==cfg||!memEnabled())throw Error('PAUSED')}
async function memoryCall(app,cfg,mode,params={}){
 checkSession(cfg);
 const r=await timed(app.callFunction({name:'memory-sync',data:{mode,token:cfg.token,...params}}));
 if(r?.error)throw r.error;let b=r?.result;if(typeof b==='string')b=JSON.parse(b);
 if(b?.ok!==true)throw Error(b?.error||'INVALID_RESPONSE');
 if(b.format!=='north-trip-memories-v1')throw Error('INVALID_RESPONSE');
 checkSession(cfg);return b;
}
function memoryURL(url,photo,upload){
 const u=new URL(url),path='/v1/storages/object/'+(upload?'upload/sign/':'sign/')+MEMORY_BUCKET+'/'+encodeURIComponent(photo);
 if(u.origin!==MEMORY_ORIGIN||u.pathname!==path||!u.searchParams.get('token')||u.username||u.password||u.hash)throw Error('INVALID_SIGNED_URL');return u.href;
}
async function memoryFetch(url,options){
 let r;try{r=await fetch(url,{...options,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(20000)})}catch{throw Error('NETWORK_OR_CORS')}
 if(!r.ok)throw Error('HTTP_'+r.status);return r;
}
async function syncRemote(r){
 if(!validRemoteMemory(r))throw Error('INVALID_RESPONSE');if(r.id.startsWith('test-'))return;
 await updateMemory(r.id,old=>!old||cmpMemory(r,old)>0||cmpMemory(r,old)===0&&!old.synced?remoteMemory(r,old):null);
}
async function fetchMemoryRows(app,cfg){
 let after=null;
 for(let page=0;page<250;page++){
  const b=await memoryCall(app,cfg,'list',{after});
  if(!Array.isArray(b.rows)||b.rows.length>40||b.rows.some(x=>!validRemoteMemory(x))||(b.next!==null&&(!goodId(b.next)||b.next===after||b.next!==b.rows.at(-1)?.id)))throw Error('INVALID_RESPONSE');
  for(const r of b.rows){checkSession(cfg);await syncRemote(r)}if(b.next===null)return;after=b.next;
 }
 throw Error('MEMORY_LIMIT');
}
async function doMemorySync(){
 if(!memEnabled()||!memoryReady||!data)return;
 if(memSyncBusy){memSyncAgain=true;return}
 if(!navigator.onLine){setMemStatus('离线：回忆保存在本机，联网后补同步');return}
 memSyncBusy=true;memSyncAgain=false;const cfg=syncCfg;
 try{
  setMemStatus('正在同步回忆…');const app=await cloudApp(cfg.key);checkSession(cfg);
  await fetchMemoryRows(app,cfg);
  const rows=(await memTx('readonly',s=>s.getAll())).map(normalizeMemory).filter(x=>!x.id.startsWith('test-'));
  let failed=0;
  for(const x of rows.filter(x=>!x.synced)){
   checkSession(cfg);
   try{
    if(!x.deleted&&x.photo_key){
     if(!(x.photo instanceof Blob))throw Error('PHOTO_MISSING');
     if(x.photo.size>2*1024*1024)throw Error('PHOTO_TOO_LARGE');
     const photoId=x.photo_key.slice(x.id.length+2,-4),p=await memoryCall(app,cfg,'sign-upload',{id:x.id,photoId});
     if(p.photo_key!==x.photo_key)throw Error('INVALID_RESPONSE');
     if(!p.already){if(p.method!=='PUT')throw Error('INVALID_RESPONSE');await memoryFetch(memoryURL(p.url,x.photo_key,true),{method:'PUT',headers:{'Content-Type':'image/jpeg'},body:x.photo})}
    }
    const saved=await memoryCall(app,cfg,'put',{row:wireMemory(x)});if(saved.row?.id!==x.id)throw Error('INVALID_RESPONSE');await syncRemote(saved.row);
   }catch(e){checkSession(cfg);failed++}
  }
  const incoming=(await memTx('readonly',s=>s.getAll())).map(normalizeMemory).filter(x=>!x.deleted&&!x.id.startsWith('test-')&&x.synced&&x.photo_key&&!x.photo);
  for(const x of incoming){
   checkSession(cfg);try{const p=await memoryCall(app,cfg,'sign-download',{id:x.id});if(p.photo_key!==x.photo_key)throw Error('INVALID_RESPONSE');
    const r=await memoryFetch(memoryURL(p.url,x.photo_key,false),{method:'GET'}),blob=await r.blob();
    if(blob.type.split(';')[0]!=='image/jpeg'||blob.size>2*1024*1024||!blob.size)throw Error('INVALID_PHOTO');
    const photoBytes=await blob.arrayBuffer();checkSession(cfg);await updateMemory(x.id,old=>old&&!old.deleted&&old.photo_key===x.photo_key?{...old,photo:null,photoBytes}:null);
   }catch(e){checkSession(cfg);failed++}
  }
  checkSession(cfg);await readMemories();
  setMemStatus(failed?'还有 '+failed+' 项未同步，原记录保留；可点击重试':'上次同步：'+new Date().toLocaleString('zh-CN'));
 }catch(e){if(memEnabled()&&syncCfg===cfg)setMemStatus('同步未完成，本机记录保留；可重试'+(/^[A-Z_0-9]+$/.test(e.message||'')?'（'+e.message+'）':''))}
 finally{memSyncBusy=false;if(memSyncAgain)queueMemorySync()}
}
function imageCompress(f){return new Promise((resolve,reject)=>{
 if(f.size>25*1024*1024)return reject(Error('照片超过25MB，请选择较小图片'));
 const url=URL.createObjectURL(f),img=new Image();const fail=e=>{URL.revokeObjectURL(url);reject(e)};
 img.onerror=()=>fail(Error('无法读取图片，请选择 JPEG/PNG 或相机兼容格式'));
 img.onload=async()=>{try{
  const c=document.createElement('canvas');let long=Math.min(2400,Math.max(img.naturalWidth,img.naturalHeight));
  for(let i=0;i<7;i++){const scale=long/Math.max(img.naturalWidth,img.naturalHeight);c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
   for(const q of [.9,.82,.72]){const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(b&&b.size<=2*1024*1024){URL.revokeObjectURL(url);resolve(b);return}}long=Math.floor(long*.8);
  }throw Error('无法压缩到2MB以内');
 }catch(e){fail(e)}};img.src=url;
})}
function openMoment(date,step,expenseId){
 const f=$('#momentForm');f.reset();f.elements.date.value=date||today();f.elements.place.value=step||'';f.dataset.expenseId=expenseId||'';
 f.querySelector('#moment-expense').hidden=!!expenseId;$('#momentDialog').showModal();
}
async function saveMoment(f){
 if(memBusy)return;
 const fd=new FormData(f),date=String(fd.get('date')),place=String(fd.get('place')).trim().slice(0,100),note=String(fd.get('note')).trim().slice(0,1000),file=f.elements.camera.files[0]||f.elements.photo.files[0],amount=String(fd.get('amount')||'').trim();
 let expense=null,expenseId=f.dataset.expenseId||null;
 if(amount&&!expenseId){expense=canonicalExpense({id:uuid(),title:(place||note||'旅行消费').slice(0,70),date,cents:Math.round(Number(amount)*100),payer:'未标注',category:String(fd.get('category')),rev:1,mutation:uuid(),deleted:false});if(!expense){notify('请检查金额和日期');return}expenseId=expense.id;}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||(!file&&!note&&!place&&!expenseId)){notify('请选择照片、填写地点或写一句随笔');return}
 memBusy=true;const btn=f.querySelector('button[type=submit]');btn.disabled=true;
 try{if(!memoryReady)throw Error('本地照片库尚未就绪');const photo=file?await imageCompress(file):null,id=uuid();
  const m={id,date,place,note,photo:null,photoBytes:photo?await photo.arrayBuffer():null,photo_key:photo?id+'--'+uuid()+'.jpg':null,expense_id:expenseId,createdAt:Date.now(),rev:1,mutation:uuid(),deleted:false,synced:false,pendingExpense:expense};
  await memTx('readwrite',s=>s.put(m));await readMemories();$('#momentDialog').close();f.reset();render();queueMemorySync();
  notify(expense&&local.expenses.some(x=>x.id===expense.id)?'已保存回忆并记账':expense?'回忆已保存，账单待本机补记':'回忆已保存到本机');
 }catch(e){notify('保存失败：'+e.message)}finally{memBusy=false;btn.disabled=false}
}
async function deleteMemory(id){
 if(!confirm('删除这条回忆？开启共享后，其他设备也将隐藏此条；关联账单不删除。云端照片原文件暂保留。'))return;
 try{await updateMemory(id,x=>x&&!x.deleted?{...x,deleted:true,rev:x.rev+1,mutation:uuid(),synced:false,photo:null,photoBytes:null}:x);await readMemories();queueMemorySync();notify('已删除回忆')}catch{notify('删除失败')}
}
function memoryPage(){
 const visible=activeMemories(),items=visible.filter(x=>filterMemory==='all'||x.date===filterMemory).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
 return '<div class="hero"><div class="eyebrow">旅行回忆</div><h1>留住这一刻</h1><p>照片、随笔和消费记录，留给旅途结束后的自己。</p>'+button('moment','＋ 记录旅行瞬间','btn','data-date="'+esc(today())+'"')+'</div>'+
 '<div class="card"><div class="row"><strong>'+visible.length+' 个瞬间</strong><span class="tag">'+(memEnabled()?'共享已开启':'本机保存')+'</span></div><p id="mem-status" class="muted" role="status">'+esc(memEnabled()?(memStatus==='未开启回忆共享'?'等待同步':memStatus):'回忆仅保存在本机')+'</p>'+button('memtoggle',memEnabled()?'暂停共享':'开启两人共享','btn ghost wide')+(memEnabled()?button('memsync','立即同步','btn primary wide'):'')+'<p class="muted">照片压缩至最长边不超过2400像素、2MB以内，原片保留在相册。离线可记录，联网打开应用后补同步。</p><details><summary>备份与纪念册</summary>'+button('memexport','导出回忆备份','btn ghost wide')+button('memimport','导入/合并回忆备份','btn ghost wide')+button('albumexport','生成旅行纪念册（HTML）','btn ghost wide')+'</details></div>'+
 '<div class="dates"><button data-action="memfilter" data-date="all" class="'+(filterMemory==='all'?'on':'')+'">全部</button>'+data.days.map(x=>'<button data-action="memfilter" data-date="'+esc(x.date)+'" class="'+(filterMemory===x.date?'on':'')+'">'+esc(label(x.date))+'</button>').join('')+'</div>'+
 (!memoryReady?'<div class="card warning">本地照片库暂不可用。</div>':'')+(items.length?items.map(x=>{const e=activeExpenses().find(y=>y.id===x.expense_id);return '<article class="card moment"><div class="row"><span class="tag">'+esc(label(x.date))+'</span>'+button('memdelete','删除','btn mini ghost','data-id="'+esc(x.id)+'"')+'</div>'+(x.place?'<h3>'+esc(x.place)+'</h3>':'')+(x.photo instanceof Blob?'<figure class="memory-photo-wrap"><img class="momentphoto" data-memory-photo="'+esc(x.id)+'" alt="'+esc(x.place||'旅行照片')+'"><figcaption class="muted memory-photo-state">正在读取本机照片…</figcaption><button class="btn mini ghost memory-photo-retry" data-action="memrepair" data-id="'+esc(x.id)+'" hidden>重新读取照片</button></figure>':x.photo_key?'<p class="muted">照片待下载，联网同步后可查看</p>':'')+(x.note?'<p>'+esc(x.note)+'</p>':'')+(e?'<p class="tag">'+esc(e.category)+' · '+fmt(e.cents/100)+'</p>':x.expense_id?'<p class="muted">关联账单待同步或已删除</p>':'')+(x.photo instanceof Blob?button('memdownload','保存照片副本','btn mini ghost','data-id="'+esc(x.id)+'"'):'')+(memEnabled()&&!x.synced?'<p class="muted">待上传</p>':'')+'</article>'}).join(''):'<div class="empty"><h3>还没有这一日的回忆</h3><p class="muted">旅途中随时添加照片，或者写一句话。</p></div>');
}
function guardMemoryExport(){if(activeMemories().some(x=>x.photo_key&&!x.photo)){notify('还有照片尚未下载，请完成同步后再导出');return false}return true}

// Render local JPEG bytes directly, avoiding short-lived object URLs in iOS Safari.
let photoObserver=null;
const repairJobs=new Map();
async function imageDataFor(blob){
 if(!(blob instanceof Blob)||!blob.size)throw Error('PHOTO_MISSING');
 // FileReader is reliable for both older IndexedDB records and freshly reconstructed JPEGs.
 const data=await timed(blobData(blob),10000);
 if(typeof data!=='string'||!/^data:image\/jpeg;base64,/.test(data))throw Error('INVALID_PHOTO');
 return data;
}
function loadImageData(img,src){return new Promise((resolve,reject)=>{
 if(!img.isConnected)return resolve();
 const timer=setTimeout(()=>finish(false),12000);
 function finish(ok){clearTimeout(timer);img.onload=null;img.onerror=null;ok?resolve():reject(Error('PHOTO_DECODE'))}
 img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=src;if(img.complete&&img.naturalWidth>0)finish(true);
})}
async function repairMemoryPhoto(id){
 if(repairJobs.has(id))return repairJobs.get(id);
 const job=(async()=>{
  const old=normalizeMemory(await memTx('readonly',s=>s.get(id))||{id});
  if(!old.synced||old.deleted||!old.photo_key||!memEnabled()||!navigator.onLine)throw Error('PHOTO_UNAVAILABLE');
  const cfg=syncCfg,app=await cloudApp(cfg.key),permit=await memoryCall(app,cfg,'sign-download',{id});
  if(permit.photo_key!==old.photo_key)throw Error('INVALID_RESPONSE');
  const r=await memoryFetch(memoryURL(permit.url,old.photo_key,false),{method:'GET'}),blob=await r.blob();
  if(blob.type.split(';')[0]!=='image/jpeg'||blob.size>2*1024*1024||!blob.size)throw Error('INVALID_PHOTO');
  const photoBytes=await blob.arrayBuffer();checkSession(cfg);
  const saved=await updateMemory(id,x=>x&&!x.deleted&&x.photo_key===old.photo_key?{...x,photo:null,photoBytes}:null);
  if(!saved)throw Error('PHOTO_CHANGED');
  const fresh=normalizeMemory(saved);
  memoryList=memoryList.map(x=>x.id===id&&x.photo_key===old.photo_key&&!x.deleted?fresh:x);
  return fresh.photo;
 })();
 repairJobs.set(id,job);try{return await job}finally{repairJobs.delete(id)}
}
async function displayMemoryPhoto(img,force=false){
 if(!img.isConnected||img.dataset.loading==='1')return;
 img.dataset.loading='1';
 const wrap=img.closest('.memory-photo-wrap'),state=wrap.querySelector('.memory-photo-state'),retry=wrap.querySelector('.memory-photo-retry');
 retry.hidden=true;state.hidden=false;state.textContent='正在读取照片…';
 try{
  let x=memoryList.find(x=>x.id===img.dataset.memoryPhoto&&!x.deleted);
  if(!x)throw Error('PHOTO_MISSING');
  if(force&&x.synced&&memEnabled()&&navigator.onLine){let repaired=await repairMemoryPhoto(x.id);await loadImageData(img,await imageDataFor(repaired));}
  else{try{await loadImageData(img,await imageDataFor(x.photo))}catch(e){let repaired=await repairMemoryPhoto(x.id);await loadImageData(img,await imageDataFor(repaired));}}
  state.hidden=true;
 }catch{img.removeAttribute('src');state.textContent='这张照片暂时无法读取。已同步的照片可联网重新下载；未同步照片请勿删除记录。';retry.hidden=false;}
 finally{img.dataset.loading='0'}
}
function hydrateMemoryPhotos(){
 photoObserver?.disconnect();photoObserver=null;
 if(tab!=='memories')return;
 const imgs=document.querySelectorAll('[data-memory-photo]');
 if('IntersectionObserver'in window){photoObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){photoObserver.unobserve(e.target);displayMemoryPhoto(e.target)}},{rootMargin:'500px'});imgs.forEach(i=>photoObserver.observe(i))}
 else imgs.forEach(i=>displayMemoryPhoto(i));
}
function retryMemoryPhoto(id){
 const img=[...document.querySelectorAll('[data-memory-photo]')].find(x=>x.dataset.memoryPhoto===id);
 if(img)displayMemoryPhoto(img,true);
}
