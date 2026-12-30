'use strict';
const RELEASE='1.4.1', CACHE='northtrip-shell-141', MEDIA='northtrip-media-141';
const base=new URL('./',self.location.href),index=new URL('index.html',base).href;
const extras=['winter-cover.jpg','manifest.webmanifest?v=14','icon-192.png?v=14','icon-512.png?v=14',...Array.from({length:80},(_,i)=>'trip141-'+(i+1)+'.jpg')].map(x=>new URL(x,base).href);
async function getShell(){
 let last;
 for(let i=0;i<3;i++){
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),30000);
  try{
   const r=await fetch(index,{cache:'no-store',signal:ac.signal});
   if(!r.ok)throw Error('HTTP '+r.status);
   const t=await r.clone().text();
   if(!t.includes('name="northtrip-release" content="'+RELEASE+'"')||!t.trim().endsWith('</html>'))throw Error('版本未同步或文件不完整');
   await (await caches.open(CACHE)).put(index,r);return
  }catch(e){last=e}finally{clearTimeout(timer)}
  if(i<2)await new Promise(resolve=>setTimeout(resolve,1200*(i+1)))
 }
 throw last
}
self.addEventListener('install',e=>e.waitUntil(getShell().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==base.origin)return;
 if(r.mode==='navigate'&&(u.pathname===base.pathname||u.pathname===new URL(index).pathname)){
  e.respondWith((async()=>{
    const saved=await (await caches.open(CACHE)).match(index).catch(()=>null);
    if(saved&&!u.searchParams.has('t'))return saved;
    try{const res=await fetch(r,{cache:'no-store'});return res.ok?res:saved||res}catch(err){if(saved)return saved;throw err}
  })());return
 }
 if(!extras.includes(u.href))return;
 e.respondWith((async()=>{
  const hit=await caches.match(r,{cacheName:MEDIA}).catch(()=>null);
  if(hit)return hit;
  const res=await fetch(r);
  if(res.ok&&/^(image\/|application\/(manifest\+)?json)/i.test(res.headers.get('content-type')||'')){
   try{await (await caches.open(MEDIA)).put(r,res.clone())}catch{}
  }
  return res
 })())
});
self.addEventListener('message',e=>{
 const p=e.ports[0];if(!p)return;
 if(e.data?.type==='NORTH_RELEASE')p.postMessage({release:RELEASE,cache:CACHE});
 if(e.data?.type==='REPAIR_141')e.waitUntil(getShell().then(()=>p.postMessage({ok:true}),err=>p.postMessage({error:err.message})))
});
