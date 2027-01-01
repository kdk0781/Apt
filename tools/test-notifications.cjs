const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),acorn=require('internal/deps/acorn/acorn/dist/acorn'),{webcrypto}=require('crypto');
const src=fs.readFileSync('js/app.js','utf8'),ast=acorn.parse(src,{ecmaVersion:'latest'});
function getNode(name){const node=ast.body.find(n=>(n.type==='FunctionDeclaration'&&n.id.name===name)||(n.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name===name)));assert.ok(node,name);return node}
const names=['appDir','manualRefresh','markRefreshing','CSV_PATH','DB_NAME','dbPromise','loadedSignature','dataLoading','noticedThisPage','noticeInFlight','dataReady','POLL_INTERVAL','lastRevisionCheck','csvIdleAfter','csvBusy','waitForCsvIdle','restoreCheckInFlight','lastFullRevisionCheck','dbGet','dbPut','headerSignature','bufferSignature','csvContentId','fetchCsv','decodeCsv','setDataStatus','loadData','cachedLoadNeedsCheck','noticeEligible','noticeLocalKey','readNoticeReceipt','writeNoticeReceipt','rememberNotice','displayNoticeIfNeeded','claimNoticeInDb','announceCsvOnce','showCsvUpdateBanner','checkCsvRevision'];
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
let body=Buffer.from('csv1'),etag='"v1"',gets=0,heads=0;
const network=async(_,opts)=>{if(opts.method==='HEAD')heads++;else gets++; const data=Buffer.from(body);return {ok:true,headers:{get(k){return k==='etag'?etag:null}},arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)}};
function page(store,opt={}){
 let count=0,parsed=0;
 const doc={querySelector(){return null},hidden:!!opt.hidden,els:{dataStatus:{textContent:''},hardRefreshBtn:{disabled:false,setAttribute(){},querySelector(){return {textContent:''}}}},
  getElementById(k){return this.els[k]||null},
  createElement(){return {dataset:{},classList:{add(){}},setAttribute(){},remove(){delete doc.els[this.id];delete doc.els.cubRefreshBtn;delete doc.els.cubCloseBtn}}},
  body:{prepend(b){count++;doc.els[b.id]=b;for(const id of ['cubRefreshBtn','cubCloseBtn'])if(b.innerHTML.includes('id="'+id+'"'))doc.els[id]={addEventListener(_,f){this.click=f}}}}
 };
 const ls={getItem:k=>{if(opt.noLocal)throw Error('blocked');return store.receipts.get(k)??null},setItem:(k,v)=>{if(opt.noLocal)throw Error('blocked');store.receipts.set(k,v)}};
 let ctx=vm.createContext({document:doc,window:{},location:new URL('https://example.com/Apt/'),URL,Uint8Array,ArrayBuffer,TextDecoder,crypto:webcrypto,AbortController,fetch:network,localStorage:ls,navigator:{},setTimeout,clearTimeout,Date,console,requestAnimationFrame:f=>f(),openAptDb:async()=>opt.noDb?null:store.db,accessValid:()=>true,parseAndRender:async()=>{parsed++},hideSplash(){},showToast(){},showSplashError(){throw Error('unexpected load error')}});
 vm.runInContext(moduleCode,ctx);
 const run=s=>vm.runInContext(s,ctx);
 const flush=async()=>{
  const deadline=Date.now()+5000;
  do{
   await tick();
   if(!run('revisionChecking || noticeInFlight.size || dataLoading'))return;
   if(Date.now()>deadline)throw Error('CSV revision test timed out');
   await new Promise(r=>setTimeout(r,2));
  }while(true);
 };
 const load=async()=>{await run('loadData()');await flush()};
 const check=async()=>{await run('lastRevisionCheck=0; checkCsvRevision()');await flush()};
 const close=()=>doc.els.csvUpdateBanner?.remove();
 return {doc,run,load,check,close,flush,get count(){return count},get parsed(){return parsed}};
}
(async()=>{
 // Fresh access: one notice for latest, subsequent polling/close / refresh / reopen never repeat.
 const st=shared();const a=page(st);await a.load();assert.equal(a.count,1);assert.match(a.doc.els.csvUpdateBanner.innerHTML,/반영되었습니다/);
 assert.ok(st.records.has('csv'));a.close();await a.check();assert.equal(a.count,1);await a.run('loadData(true)');await a.flush();assert.equal(a.count,1);
 const b=page(st);await b.load();assert.equal(b.count,0);
 // Same bytes, new GitHub ETag (deployment): no new notice.
 etag='"v1-redeploy"';await b.check();assert.equal(b.count,0);assert.equal(b.run('loadedSignature'),'etag:"v1-redeploy"');await b.check();assert.equal(b.count,0);
 // Actual content update while open: one completion notice after automatic application.
 body=Buffer.from('csv2');etag='"v2"';await b.check();assert.equal(b.count,1);assert.match(b.doc.els.csvUpdateBanner.innerHTML,/반영되었습니다/);
 b.close();await b.check();assert.equal(b.count,1);
 // Reopen the updated CSV without a second download or notice.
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
 // A second upload during a user action must supersede the first queued candidate.
 const busy=page(shared());await busy.load();busy.close();
 busy.run('csvComposing=true');
 const initial=busy.parsed;
 body=Buffer.from('pending');etag='"v7"';await busy.check();
 assert.equal(busy.parsed,initial);assert.match(busy.doc.els.dataStatus.textContent,/작업 후 자동 반영/);
 body=Buffer.from('latest');etag='"v8"';busy.run('csvComposing=false');await busy.check();
 assert.equal(busy.parsed,initial+1);assert.equal(busy.run('loadedSignature'),'etag:"v8"');
 await busy.check();assert.equal(busy.parsed,initial+1);
 // Service worker's compatibility event never sends system notification; hidden windows don't get messages.
 const swSource=fs.readFileSync('sw.js','utf8'),callbacks={},visible=[],hiddenMsg=[];let notifications=0;
 const sw={registration:{scope:'https://example.com/Apt/',showNotification:()=>{notifications++}},clients:{matchAll:async()=>[{url:'https://example.com/Apt/',visibilityState:'visible',postMessage:m=>visible.push(m)},{url:'https://example.com/Apt/',visibilityState:'hidden',postMessage:m=>hiddenMsg.push(m)}]},addEventListener:(t,f)=>callbacks[t]=f};
 vm.runInNewContext(swSource,{self:sw,URL});
 let pending;callbacks.periodicsync({tag:'csv-check',waitUntil:p=>pending=p});await pending;assert.equal(visible.length,1);assert.equal(hiddenMsg.length,0);assert.equal(notifications,0);
 console.log('PASS: first/repeat visit, poll, refresh, close, redeploy, actual data update, stale reopen, hidden/resume, concurrent tabs, localStorage fallback, SW foreground-only.');
 console.log('GET requests:',gets,'HEAD requests:',heads);
})().catch(err=>{console.error(err);process.exitCode=1});
