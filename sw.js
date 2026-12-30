/* v14.20: versioned assets + scoped navigation fallback + lightweight CSV checks.
 * Foreground revision checks live in app.js; SW never blocks data loading on IDB.
 */
const CACHE_PREFIX = 'apt-price:' + self.registration.scope + ':';
const RELEASE='v14.20';
const CACHE = CACHE_PREFIX + RELEASE;
const INTEGRITY = ["sha256-TX+a6SuOsEk36luV8RPrCeJCSp1E7xYJAr7+ESQxLPo=","sha256-nSj+tgcn+Qc7LvKClyRlNfHlsa9/GadMeoyyc4SICm0=","sha256-lGgjxxwFrI91ASpqjdIj6+pS8V5Pb8S+xmhe8MiOzAY=","sha256-CkwbXD9Nre5AOJ+3KUG3kydvQs7Abjk9/XsI6P7+ymQ=","sha256-jbF87QsIJzAJsUpL+U678oV6/2XTInWnqfLjvj++38k="];
const STATIC = ['./index.html','./css/common.css?v=1420','./js/app.js?v=1420','./js/ticker.js?v=1420','./manifest.json'];
const CSV_URL = new URL('excel/map.csv',self.registration.scope).href;
const NOTIF_TAG = 'manual-push';
async function refreshShell(){
        const cache = await caches.open(CACHE);
        // Install the shell as one batch. A failed download keeps the active worker in place.
        await cache.addAll(STATIC.map((u,i)=>new Request(new URL(u,self.registration.scope),{cache:'reload',integrity:INTEGRITY[i]})));
}
self.addEventListener('install', e => {
    e.waitUntil((async () => {
        await refreshShell();
        await self.skipWaiting();
    })());
});
self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        // Switch clients before cleanup so requests stop reopening the old cache.
        await self.clients.claim();
        for (const key of await caches.keys()) {
            if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
        }
        try { (await self.registration.getNotifications({tag:'csv-update'})).forEach(n=>n.close()); } catch (_) {}
        try { await self.registration.periodicSync?.unregister('csv-check'); } catch (_) {}
    })());
});
self.addEventListener('fetch', e => {
    const req = e.request;
    const url = new URL(req.url);
    if (!url.href.startsWith(self.registration.scope) || req.method !== 'GET' || url.href.split('?')[0] === CSV_URL) return;
    if (req.mode === 'navigate') {
        e.respondWith((async () => {
            const cache = await caches.open(CACHE);
            const fallback = new URL('index.html',self.registration.scope).href;
            const path=new URL(req.url).pathname;
        if(path===new URL(self.registration.scope).pathname || path===fallback.pathname){
            const shell=await cache.match(fallback);
            if(shell)return shell;
        }
        return fetch(req);
        })());
        return;
    }
    // Cache only our versioned app assets and normal icons/manifest.
    if (!/\/(?:css\/common\.css|js\/(?:app|ticker)\.js|manifest\.json|ico\/[^/]+)$/.test(url.pathname)) return;
    e.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const prior = await cache.match(req);
        if (prior && req.cache !== 'reload' && req.cache !== 'no-store') return prior;
        const res = await fetch(req);
        if (res.ok && !prior && /\/ico\//.test(url.pathname)) await cache.put(req,res.clone()).catch(()=>{});
        return res;
    })());
});

async function scopedClients() {
    return (await self.clients.matchAll({type:'window',includeUncontrolled:true}))
        .filter(c=>c.url.startsWith(self.registration.scope));
}
// Compatibility with an old scheduled sync: only visible pages may check; no automatic system push.
async function tellVisibleClients() {
    for (const c of await scopedClients()) {
        if (c.visibilityState === 'visible') c.postMessage({type:'CSV_UPDATED'});
    }
}
self.addEventListener('periodicsync',e=>{
    if(e.tag==='csv-check') e.waitUntil(tellVisibleClients());
});
self.addEventListener('message',e=>{
    if(e.data?.type==='REFRESH_SHELL' && e.data.version===RELEASE && e.source?.url?.startsWith(self.registration.scope)){
        e.waitUntil(refreshShell().catch(()=>{}));
    }
    if(e.data?.type==='APP_READY' && e.source?.url?.startsWith(self.registration.scope)){
        e.source.postMessage?.({type:'APP_RELEASE',version:RELEASE});
    }
    // A request from the outgoing worker can finish after clients.claim().
    // Only this release may retire the exact predecessor in its own scope.
    if(e.data?.type==='APP_READY' && CACHE_PREFIX+e.data.version===CACHE &&
       e.source?.url?.startsWith(self.registration.scope)){
        e.waitUntil(caches.delete(CACHE_PREFIX+'v14.19-final'));
    }
    if(e.data?.type==='CHECK_CSV') e.waitUntil(tellVisibleClients());
});
async function notify(title,body){
    await self.registration.showNotification(title,{
        body,icon:new URL('ico/map192.png',self.registration.scope).href,
        tag:NOTIF_TAG,renotify:true,data:{url:self.registration.scope}
    });
}
self.addEventListener('push',e=>{
    let payload={};
    try {payload=e.data?.json()||{};}catch(_){}
    e.waitUntil((async()=>{
        // Explicit administrator push is separate from automatic CSV notices.
        await notify(payload.title||payload.notification?.title||'📊 아파트 시세 업데이트',
            payload.body||payload.message||payload.notification?.body||'최신 시세를 확인하세요.');
    })());
});
self.addEventListener('notificationclick',e=>{
    e.notification.close();
    e.waitUntil((async()=>{
        const clients=await scopedClients();
        const c=clients.find(c=>c.visibilityState==='visible')||clients[0];
        if(c){await c.focus().catch(()=>{}); c.postMessage({type:'CSV_UPDATED',source:'notification-click'});}
        else await self.clients.openWindow(self.registration.scope);
    })());
});
