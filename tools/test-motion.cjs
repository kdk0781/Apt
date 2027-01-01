// Test saved choices and OS precedence without a browser or network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const text=fs.readFileSync('js/app_src.js','utf8');
const motion=text.slice(text.indexOf('const aptMotion='),text.indexOf('const CAPITAL_REGIONS'));
const storage=new Map(),key='apt:motion:/Apt/';
function boot(reduced=false){
 const root={dataset:{}},reduce={matches:reduced,addEventListener(_,cb){this.sync=cb}};
 const toggle={setAttribute(k,v){this[k]=v},querySelector(){return {}}};
 const api=vm.runInNewContext(motion+'\naptMotion',{
   document:{documentElement:root,getElementById:()=>toggle,querySelector(){},addEventListener(){}},
   appDir:'/Apt/',window:{dispatchEvent(){},addEventListener(){}},URL,Event,matchMedia:()=>reduce,
   location:{href:'https://example.test/Apt/index.html'},localStorage:{
     getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
 });
 return {api,reduce,toggle};
}
const a=boot();assert(a.api.enabled());a.toggle.onclick();assert.equal(storage.get(key),'off');
const b=boot();assert(!b.api.enabled());b.toggle.onclick();assert(b.api.enabled());
const c=boot(true);assert(c.toggle.disabled&&!c.api.enabled());assert.equal(storage.get(key),'on');
c.reduce.matches=false;c.reduce.sync();assert(c.api.enabled()&&!c.toggle.disabled);
console.log('PASS motion default, saved preference and OS override');
