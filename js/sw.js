/* v13.1: versioned assets + scoped navigation fallback + lightweight CSV checks.
 * Foreground revision checks live in app.js; SW never blocks data loading on IDB.
 */
const CACHE_PREFIX = 'apt-price:' + self.registration.scope + ':';
const CACHE = CACHE_PREFIX + 'v13.1';
const STATIC = ['./index.html','./css/common.css?v=131','./js/app.js?v=131','./manifest.json'];
const CSV_URL = new URL('excel/map.csv',self.registration.scope).href;
const NOTIF_TAG = 'csv-update';
self.addEventListener('install', e => {
    e.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await Promise.all(STATIC.map(u => cache.add(new Request(new URL(u,self.registration.scope),{cache:'reload'})).catch(()=>null)));
        await self.skipWaiting();
    })());
});
self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
        }
        await self.clients.claim();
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
            const ctrl = new AbortController();
            const timer = setTimeout(()=>ctrl.abort(),2500);
            try {
                // Do not cache query-specific sharing URLs; app validates token.
                const res = await fetch(req,{cache:'no-cache',signal:ctrl.signal});
                if (!res.ok) throw new Error('navigation failed');
                if (url.pathname === new URL(self.registration.scope).pathname || url.pathname.endsWith('/index.html')) {
                    await cache.put(fallback,res.clone()).catch(()=>{});
                }
                return res;
            } catch (_) {
                return await cache.match(fallback) || Response.error();
            } finally { clearTimeout(timer); }
        })());
        return;
    }
    // Cache only our versioned app assets and normal icons/manifest.
    if (!/\/(?:css\/common\.css|js\/app\.js|manifest\.json|ico\/[^/]+)$/.test(url.pathname)) return;
    e.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const prior = await cache.match(req);
        if (prior) return prior;
        const res = await fetch(req);
        if (res.ok) await cache.put(req,res.clone()).catch(()=>{});
        return res;
    })());
});

let checkInFlight;
async function scopedClients() {
    return (await self.clients.matchAll({type:'window',includeUncontrolled:true}))
        .filter(c=>c.url.startsWith(self.registration.scope));
}
async function checkCsv() {
    if (checkInFlight) return checkInFlight;
    checkInFlight = (async () => {
        try {
            const res = await fetch(CSV_URL,{method:'HEAD',cache:'no-store'});
            if (!res.ok) return;
            const etag=res.headers.get('etag'), lm=res.headers.get('last-modified');
            const sig=etag?'etag:'+etag:lm?'lm:'+lm:null;
            if (!sig) return;
            const cache=await caches.open(CACHE);
            const marker=new URL('__csv_revision__',self.registration.scope).href;
            const old=await cache.match(marker);
            const previous=old?await old.text():null;
            await cache.put(marker,new Response(sig));
            if (!previous || previous===sig) return;
            const clients=await scopedClients();
            for(const c of clients) c.postMessage({type:'CSV_UPDATED',data:sig});
            if (!clients.some(c=>c.visibilityState==='visible')) await notify('📊 아파트 시세 업데이트','최신 KB 아파트 시세가 업데이트되었습니다.');
        } catch (_) {}
    })().finally(()=>{checkInFlight=null;});
    return checkInFlight;
}
self.addEventListener('periodicsync',e=>{
    if(e.tag==='csv-check') e.waitUntil(checkCsv());
});
self.addEventListener('message',e=>{
    if(e.data?.type==='CHECK_CSV') e.waitUntil(checkCsv());
    if(e.data?.type==='BASELINE_CSV' && typeof e.data.signature==='string') e.waitUntil((async()=>{
        const cache=await caches.open(CACHE);
        await cache.put(new URL('__csv_revision__',self.registration.scope).href,new Response(e.data.signature));
    })());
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
        for(const c of await scopedClients()) c.postMessage({type:'CSV_UPDATED',source:'push'});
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
