/* V1.4: versioned app shell only. No access to user data or cloud credentials. */
'use strict';
const RELEASE='1.4';
const CACHE='northtrip-beta-shell-release-1.4';
const OLD_CACHES=['northtrip-beta-shell-release-1.2','northtrip-beta-shell-release-1.1-v11-native'];
const ASSETS=['./index.html','./features.js?v=release14','./memory-cloud.js?v=release14','./design.js?v=release14','./design.css?v=release14','./guide-v11-native.js?v=release14','./ledger-v12.js?v=release14','./winter-cover.jpg','./manifest.webmanifest?v=14','./icon-192.png?v=14','./icon-512.png?v=14'];
const scope=new URL('./',self.location.href);
const assetUrl=u=>new URL(u,scope).href;
const indexUrl=assetUrl('./index.html');
const assetSet=new Set(ASSETS.map(assetUrl));
async function isRelease(response){return !!(response&&response.ok&&(await response.clone().text()).includes('name="northtrip-release" content="'+RELEASE+'"'))}
async function fetchTimed(request,ms=25000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
 try{return await fetch(request,{signal:controller.signal})}finally{clearTimeout(timer)}
}
let refreshJob=null;
async function refreshShell(){
 if(refreshJob)return refreshJob;
 refreshJob=(async()=>{
  const requests=ASSETS.map(u=>new Request(assetUrl(u),{cache:'reload'}));
  // Fetch all assets first; don't overwrite the active shell if any file fails.
  const responses=await Promise.all(requests.map(r=>fetchTimed(r)));
  if(responses.some(r=>!r.ok)||!await isRelease(responses[0]))throw Error('INCOMPLETE_OR_DIFFERENT_RELEASE');
  const c=await caches.open(CACHE);
  // Installation is not activated until every resource is present. Repair retains an existing
  // copy of any resource whose replacement fails, and never deletes older shell versions.
  for(let i=1;i<requests.length;i++)await c.put(requests[i],responses[i]);
  await c.put(requests[0],responses[0]);
  return true;
 })();
 try{return await refreshJob}finally{refreshJob=null}
}
self.addEventListener('install',e=>e.waitUntil((async()=>{await refreshShell();await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
async function navigation(r){
 const c=await caches.open(CACHE),saved=await c.match(indexUrl);
 try{
  const fresh=await fetchTimed(new Request(r,{cache:'no-store'}),2500);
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
 if(assetSet.has(u.href)){
  e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(u.href)||fetch(r)})());return;
 }
 // A previous-version tab can still request its own cached JS/CSS after a worker upgrade.
 if(['?v=release11','?v=release12','?v=12'].includes(u.search)||['manifest.webmanifest','icon-192.png','icon-512.png'].some(n=>u.href===assetUrl('./'+n))){
  e.respondWith((async()=>{for(const name of OLD_CACHES){if((await caches.keys()).includes(name)){const c=await caches.open(name),old=await c.match(r);if(old)return old}}return fetch(r)})());
 }
});
self.addEventListener('message',e=>{
 const port=e.ports?.[0];
 if(!port)return;
 if(e.data?.type==='NORTH_RELEASE')port.postMessage({release:RELEASE,cache:CACHE});
 if(e.data?.type==='NORTH_REFRESH')e.waitUntil(refreshShell().then(()=>port.postMessage({ok:true,release:RELEASE})).catch(()=>port.postMessage({ok:false,release:RELEASE})));
});
