const CACHE='northtrip-beta-shell-release-1.1-v11-native';
const ASSETS=['./index.html','./features.js?v=release11','./memory-cloud.js?v=release11','./design.js?v=release11','./design.css?v=release11','./guide-v11-native.js?v=release11','./winter-cover.jpg','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const scope=new URL('./',self.location.href);
const assetUrl=u=>new URL(u,scope).href;
const indexUrl=assetUrl('./index.html');
const assetSet=new Set(ASSETS.map(assetUrl));
async function isRelease(response){if(!response||!response.ok)return false;return (await response.clone().text()).includes('name="northtrip-release" content="1.1"')}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Only activate if ALL resources are available and the HTML is the correct version.
 await cache.addAll(ASSETS.map(u=>new Request(assetUrl(u),{cache:'reload'})));
 if(!await isRelease(await cache.match(indexUrl)))throw Error('VERSION_MISMATCH');
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 // Previous shell caches may support tabs still on the old version. Leave them until a
 // later release; localStorage/IndexedDB and the cloud backend are never changed here.
 await self.clients.claim();
})()));
async function navigation(r){
 const cache=await caches.open(CACHE),saved=await cache.match(indexUrl);
 try{
  // Current HTML must remain version-compatible with the worker; a subsequent worker upgrade
  // controls later versions. Avoid mixing old/new shell files during deployment.
  const fresh=await Promise.race([fetch(new Request(r,{cache:'no-store'})),new Promise((_,reject)=>setTimeout(()=>reject(Error('NETWORK_TIMEOUT')),3000))]);
  if(await isRelease(fresh))return fresh;
  return saved||fresh;
 }catch(e){if(saved)return saved;throw e}
}
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 if(r.mode==='navigate'&&(u.pathname===scope.pathname||u.pathname===scope.pathname+'index.html')){
  e.respondWith(navigation(r));return;
 }
 if(!assetSet.has(u.href))return;
 e.respondWith(caches.open(CACHE).then(async c=>await c.match(u.href)||fetch(r)));
});

self.addEventListener('message',e=>{if(e.data?.type==='NORTH_RELEASE'&&e.ports?.[0])e.ports[0].postMessage({release:'1.1',cache:CACHE})});
