// Run from the project root. No network access or real user data required.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=name=>fs.readFileSync(name,'utf8');
const html=read('index.html'),menu=html.match(/<dialog id="appLayoutDialog"[^>]*>([\s\S]*?)<\/dialog>/)[1];
assert(!menu.includes('id="hardRefreshBtn"'));
assert.equal(html.split('id="hardRefreshBtn"').length,2);
assert(html.indexOf('id="hardRefreshBtn"')<html.indexOf('id="scrollTopBtn"'));
for(const id of ['shareBtnOpen','scopeControl','headerVersion','sortSelect','unitToggleBtn','firstHomeBtn','baseDateLabel','resultCount']){
  assert(menu.includes('id="'+id+'"'),id);
  assert.equal(html.split('id="'+id+'"').length,2,id);
}
assert.equal((menu.match(/data-theme-mode=/g)||[]).length,3);
assert(!html.includes('class="app-header"'));
const scope='https://example.test/Apt/',prefix='apt-price:'+scope+':',events={},deleted=[];
let fail=false,skips=0;
const self={registration:{scope},addEventListener:(type,fn)=>events[type]=fn,skipWaiting:async()=>{skips++}};
const caches={open:async()=>({addAll:async reqs=>{
 assert.equal(reqs.length,5);
 assert(reqs.every(r=>r.url.startsWith(scope)));
 if(fail)throw Error('unavailable');
}}),delete:async name=>deleted.push(name)};
vm.runInNewContext(read('sw.js'),{self,URL,Request,caches});
async function send(type,details={}){
 let done;
 events[type]({...details,waitUntil:p=>{done=p;}});
 await done;
}
(async()=>{
 fail=true;
 await assert.rejects(send('install'),/unavailable/);
 assert.equal(skips,0);
 fail=false;
 await send('install');assert.equal(skips,1);
 const data={type:'APP_READY',version:'v14.38-final'},source={url:scope+'index.html'};
 await send('message',{data,source:{url:'https://example.test/Other/'}});
 await send('message',{data:{...data,version:'v14.18'},source});
 assert.equal(deleted.length,0);
 await send('message',{data,source});
 assert.deepEqual(deleted,[prefix+'v14.38']);
 console.log('PASS shared menu controls, failed install fallback and scoped cache cleanup');
})().catch(e=>{console.error(e);process.exitCode=1});
