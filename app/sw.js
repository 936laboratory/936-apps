'use strict';
const CACHE='936-client-20261218';
const ASSETS=['./','./index.html','./assets/i18n.js','./assets/client.js','./assets/client.css','./assets/chat.js','./assets/chat.css','./assets/experience.css','./assets/icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('936-client-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url),root=new URL('./',self.location.href);
 if(event.request.method!=='GET'||url.origin!==root.origin||!ASSETS.some(p=>new URL(p,root).pathname===url.pathname))return;
 event.respondWith(fetch(event.request).then(response=>{if(response.ok)caches.open(CACHE).then(cache=>cache.put(event.request,response.clone()));return response;}).catch(()=>caches.match(event.request,{ignoreSearch:true})));
});
