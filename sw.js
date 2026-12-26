const CACHE='northtrip-beta-shell-v5.1-photo-20261226';
const ASSETS=['./','./index.html','./features.js?v=5.1','./memory-cloud.js?v=5.1','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('northtrip-beta-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url),scope=new URL('./',self.location.href);
 if(r.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 if(r.mode==='navigate'){
   if(u.pathname!==scope.pathname&&u.pathname!==scope.pathname+'index.html')return;
   e.respondWith(fetch(r).then(res=>res.ok?res:caches.match('./index.html').then(x=>x||res)).catch(()=>caches.match('./index.html')));return;
 }
 if(!ASSETS.some(a=>new URL(a,scope).pathname===u.pathname))return;
 e.respondWith(caches.match(r).then(cached=>cached||fetch(r)));
});
