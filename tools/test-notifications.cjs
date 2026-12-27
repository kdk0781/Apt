const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),acorn=require('internal/deps/acorn/acorn/dist/acorn'),{webcrypto}=require('crypto');
const src=fs.readFileSync('js/app.js','utf8'),ast=acorn.parse(src,{ecmaVersion:'latest'});
function getNode(name){const node=ast.body.find(n=>(n.type==='FunctionDeclaration'&&n.id.name===name)||(n.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name===name)));assert.ok(node,name);return node}
const names=['CSV_PATH','DB_NAME','dbPromise','loadedSignature','dataLoading','loadGeneration','REFRESH_KEY','noticedThisPage','noticeInFlight','dataReady','POLL_INTERVAL','lastRevisionCheck','entryRevisionPending','lastFullRevisionCheck','dbGet','dbPut','headerSignature','bufferSignature','csvContentId','fetchCsv','decodeCsv','setDataStatus','setRefreshBusy','consumeHardRefresh','requestHardRefresh','loadData','cachedLoadNeedsCheck','noticeEligible','noticeLocalKey','readNoticeReceipt','writeNoticeReceipt','rememberNotice','displayNoticeIfNeeded','claimNoticeInDb','announceCsvOnce','showCsvUpdateBanner','checkCsvRevision'];
const moduleCode=Array.from(new Set(names.map(getNode))).map(n=>src.slice(n.start,n.end)).join('\n');
const tick=()=>new Promise(r=>setImmediate(r));
function shared(){
 const records=new Map,receipts=new Map,queue=[];
 let active=false;
 function next(){
  if(active||queue.length===0)return;
  active=true;const t=queue.shift();setImmediate(()=>{
   const request=t.request;
   try {
    if(request){request.result=records.get(request.key);request.onsuccess?.()}
    for(const [k,v] of t.puts)records.set(k,v);
    t.oncomplete?.();
   }catch(er){t.onerror?.();}
   active=false;next();
  });
 }
 const db={transaction(){
   const t={puts:[],objectStore(){return {get(k){return t.request={key:k}},put(v,k){t.puts.push([k,v]);}}}};
   queue.push(t);next();return t;
 }};
 return {records,receipts,db};
}
let body=Buffer.from('csv1'),etag='"v1"',gets=0,heads=0,failGet=false,headGate=null;
const requests=[];
const network=async(url,opts)=>{
 requests.push({url,method:opts.method,cache:opts.cache});
 if(opts.method==='HEAD')heads++;else gets++;
 const data=Buffer.from(body),header=etag;
 if(opts.method==='HEAD'&&headGate)await headGate;
 if(opts.method==='GET'&&failGet)throw Error('network unavailable');
 return {ok:true,headers:{get(k){return k==='etag'?header:null}},arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)};
};
function page(store,opt={}){
 let count=0,parsed=0,reloads=0;
 const session=opt.session||new Map(), toasts=[];
 const ss={getItem:k=>session.get(k)??null,removeItem:k=>session.delete(k),setItem(k,v){if(opt.noSession)throw Error('blocked');session.set(k,v)}};
 const label={textContent:''},attrs={},classes=new Set;
 const refreshBtn={disabled:false,querySelector(){return label},setAttribute(k,v){attrs[k]=v},classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)}}};
 const doc={hidden:!!opt.hidden,els:{dataStatus:{textContent:''},hardRefreshBtn:refreshBtn},
  getElementById(k){return this.els[k]||null},
  createElement(){return {dataset:{},classList:{add(){}},setAttribute(){},remove(){delete doc.els[this.id];delete doc.els.cubRefreshBtn;delete doc.els.cubCloseBtn}}},
  body:{prepend(b){count++;doc.els[b.id]=b;for(const id of ['cubRefreshBtn','cubCloseBtn'])if(b.innerHTML.includes('id="'+id+'"'))doc.els[id]={addEventListener(_,f){this.click=f}}}}
 };
 const ls={getItem:k=>{if(opt.noLocal)throw Error('blocked');return store.receipts.get(k)??null},setItem:(k,v)=>{if(opt.noLocal)throw Error('blocked');store.receipts.set(k,v)}};
 let ctx=vm.createContext({document:doc,window:{location:{reload(){if(opt.noReload)throw Error('blocked');reloads++}}},sessionStorage:ss,location:new URL('https://example.com/Apt/'),URL,Uint8Array,ArrayBuffer,TextDecoder,crypto:webcrypto,AbortController,fetch:network,localStorage:ls,navigator:{},setTimeout,clearTimeout,Date,console,requestAnimationFrame:f=>f(),openAptDb:async()=>opt.noDb?null:store.db,accessValid:()=>true,parseAndRender:async()=>{parsed++},hideSplash(){},showToast(msg){toasts.push(msg)},showSplashError(){throw Error('unexpected load error')}});
 vm.runInContext(moduleCode,ctx);
 const run=s=>vm.runInContext(s,ctx);
 const flush=async()=>{for(let i=0;i<15;i++)await tick();await new Promise(r=>setTimeout(r,5))};
 const load=async()=>{await run('loadData()');await flush()};
 const check=async()=>{await run('lastRevisionCheck=0; checkCsvRevision()');await flush()};
 const close=()=>doc.els.csvUpdateBanner?.remove();
 return {doc,run,load,check,close,flush,session,label,attrs,classes,toasts,get reloads(){return reloads},get count(){return count},get parsed(){return parsed}};
}
(async()=>{
 // Fresh access: one notice for latest, subsequent polling/close / refresh / reopen never repeat.
 const st=shared();const a=page(st);await a.load();assert.equal(a.count,1);assert.match(a.doc.els.csvUpdateBanner.innerHTML,/반영되었습니다/);
 assert.ok(st.records.has('csv'));a.close();await a.check();assert.equal(a.count,1);await a.run('loadData(true)');await a.flush();assert.equal(a.count,1);
 const b=page(st);await b.load();assert.equal(b.count,0);
 // Same bytes, new GitHub ETag (deployment): no new notice.
 etag='"v1-redeploy"';await b.check();assert.equal(b.count,0);assert.equal(b.run('loadedSignature'),'etag:"v1-redeploy"');await b.check();assert.equal(b.count,0);
 // Actual content update while open: one notice with refresh action.
 body=Buffer.from('csv2');etag='"v2"';await b.check();assert.equal(b.count,1);assert.match(b.doc.els.csvUpdateBanner.innerHTML,/최신 시세 보기/);
 b.close();await b.check();assert.equal(b.count,1);
 // Reopen without applying the new CSV; persistent receipt suppresses popup but status still says update available.
 const c=page(st);let before=gets;await c.load();assert.equal(c.count,0);assert.match(c.doc.els.dataStatus.textContent,/최신 시세 확인 완료/);assert.equal(gets,before);
 await c.run('loadData(true)');await c.flush();assert.equal(c.count,0);assert.match(c.doc.els.dataStatus.textContent,/최신 시세 확인 완료/);
 // Update while closed: only the latest appears once when reopened.
 body=Buffer.from('csv3');etag='"v3"';const d=page(st);await d.load();assert.equal(d.count,1);d.close();const e=page(st);await e.load();assert.equal(e.count,0);
 // Hidden tab must not claim the receipt. Show on foreground resume exactly once.
 body=Buffer.from('csv4');etag='"v4"';const hidden=page(st,{hidden:true});await hidden.load();assert.equal(hidden.count,0);await hidden.check();assert.equal(hidden.count,0);hidden.doc.hidden=false;await hidden.check();assert.equal(hidden.count,1);await hidden.check();assert.equal(hidden.count,1);
 // Shared IDB, localStorage disabled: two foreground windows race and one wins.
 body=Buffer.from('csv5');etag='"v5"';const f=page(st,{noLocal:true}),g=page(st,{noLocal:true});
 await Promise.all([f.load(),g.load()]);await Promise.all([f.flush(),g.flush()]);assert.equal(f.count+g.count,1);
 const h=page(st,{noLocal:true});await h.load();assert.equal(h.count,0);
 // DB unavailable: fallback localStorage persists across fresh pages.
 body=Buffer.from('csv6');etag='"v6"';const fallback=shared(),i=page(fallback,{noDb:true});await i.load();assert.equal(i.count,1);const j=page(fallback,{noDb:true});await j.load();assert.equal(j.count,0);
 // Header button must actually request a page reload, preserving every existing setting and receipt.
 assert.match(src,/getElementById\('hardRefreshBtn'\)\.addEventListener\('click', requestHardRefresh\)/);
 assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/id="shareScopeBadge"/);
 const manual=shared(), session=new Map([['_shr_t','shared-token'],['_shr_recent','old-search']]);
 manual.receipts.set('apt:theme:/Apt/','dark');manual.receipts.set('apt_map_favs','favorites');manual.receipts.set('_apt_admin_v1','admin');
 body=Buffer.from('csv-manual-1');etag='"manual"';
 const m=page(manual,{session});await m.load();m.close();
 m.run('requestHardRefresh(); requestHardRefresh()');
 assert.equal(m.reloads,1);assert.equal(m.doc.els.hardRefreshBtn.disabled,true);assert.equal(m.label.textContent,'업데이트 중...');assert.ok(m.classes.has('is-refreshing'));
 assert.equal(session.get('_shr_t'),'shared-token');assert.equal(session.get('_shr_recent'),'old-search');
 assert.equal(manual.receipts.get('apt:theme:/Apt/'),'dark');assert.equal(manual.receipts.get('apt_map_favs'),'favorites');assert.equal(manual.receipts.get('_apt_admin_v1'),'admin');
 // Reopen after clicking: a real cache-busting network GET, even when CDN returns same ETag.
 body=Buffer.from('csv-manual-2');const beforeReq=requests.length;
 const n=page(manual,{session});await n.load();
 const refreshReqs=requests.slice(beforeReq);
 assert.ok(refreshReqs.some(r=>r.method==='GET'&&/^excel\/map\.csv\?refresh=\d+$/.test(r.url)&&r.cache==='no-store'));
 assert.equal(n.parsed,2);assert.equal(n.count,1);assert.equal(n.doc.els.hardRefreshBtn.disabled,false);assert.equal(n.attrs['aria-busy'],'false');
 assert.equal(n.label.textContent,'새로고침');assert.equal(session.has(n.run('REFRESH_KEY')),false);
 n.close();n.run('requestHardRefresh()');const same=page(manual,{session});await same.load();assert.equal(same.count,0);assert.equal(same.parsed,1);
 // Offline refresh keeps the cached list and re-enables the button, without deleting receipts.
 same.run('requestHardRefresh()');failGet=true;const offline=page(manual,{session});await offline.load();
 assert.equal(offline.parsed,1);assert.match(offline.doc.els.dataStatus.textContent,/최신 확인 실패/);assert.equal(offline.doc.els.hardRefreshBtn.disabled,false);assert.equal(offline.count,0);assert.equal(offline.toasts.length,1);failGet=false;
 // On ordinary visits no cache-busting GET and no repeated popup.
 const ordinaryAt=requests.length;const ordinary=page(manual,{session});await ordinary.load();assert.equal(ordinary.count,0);
 assert.ok(requests.slice(ordinaryAt).every(r=>!r.url.includes('?refresh=')));
 // Blocked session storage or a blocked navigation falls back to a fresh in-page GET.
 const blocked=page(manual,{noSession:true});await blocked.load();const blockedAt=requests.length;blocked.run('requestHardRefresh()');await blocked.flush();assert.equal(blocked.reloads,0);assert.ok(requests.slice(blockedAt).some(r=>r.url.includes('?refresh=')));assert.equal(blocked.count,0);
 const embed=page(manual,{noReload:true});await embed.load();embed.run('requestHardRefresh()');await embed.flush();assert.equal(embed.run('refreshRequested'),false);assert.equal(embed.doc.els.hardRefreshBtn.disabled,false);
 // In-flight automatic poll started before a foreground CSV reload cannot overwrite its status.
 let release;headGate=new Promise(r=>release=r);const racing=page(manual);await racing.run('loadData(true)');await racing.flush();
 const poll=racing.run('lastRevisionCheck=0; checkCsvRevision()');await tick();
 body=Buffer.from('csv-manual-3');etag='"manual-v3"';await racing.run('loadData(true)');await racing.flush();
 const latest=racing.run('loadedContentId');release();headGate=null;await poll;await racing.flush();
 assert.equal(racing.run('loadedContentId'),latest);assert.match(racing.doc.els.dataStatus.textContent,/최신 시세 확인 완료/);
 console.log('PASS: header page reload, single click guard, refresh marker, cache-busting GET, same ETag update, settings/receipt preservation, offline fallback, blocked navigation/storage, stale poll race.');
 // Service worker's compatibility event never sends system notification; hidden windows don't get messages.
 const swSource=fs.readFileSync('sw.js','utf8'),callbacks={},visible=[],hiddenMsg=[];let notifications=0;
 const sw={registration:{scope:'https://example.com/Apt/',showNotification:()=>{notifications++}},clients:{matchAll:async()=>[{url:'https://example.com/Apt/',visibilityState:'visible',postMessage:m=>visible.push(m)},{url:'https://example.com/Apt/',visibilityState:'hidden',postMessage:m=>hiddenMsg.push(m)}]},addEventListener:(t,f)=>callbacks[t]=f};
 vm.runInNewContext(swSource,{self:sw,URL});
 let pending;callbacks.periodicsync({tag:'csv-check',waitUntil:p=>pending=p});await pending;assert.equal(visible.length,1);assert.equal(hiddenMsg.length,0);assert.equal(notifications,0);
 console.log('PASS: first/repeat visit, poll, refresh, close, redeploy, actual data update, stale reopen, hidden/resume, concurrent tabs, localStorage fallback, SW foreground-only.');
 console.log('GET requests:',gets,'HEAD requests:',heads);
})().catch(err=>{console.error(err);process.exitCode=1});
