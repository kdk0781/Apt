const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=fs.readFileSync('js/app_src.js','utf8');
const env={URL,location:new URL('https://example.com/Apt/?k=demo&aptLayout=B'),
  appDir:'/Apt/',SHARE_PARAM:'k',navigator:{userAgent:'Android KAKAOTALK'},
  ordinaryProfile:({t})=>t==='demo'?env.profile:null};
vm.createContext(env);
vm.runInContext(src.slice(src.indexOf('function appLink('),src.indexOf('function offerKakaoLink(')),env);
const valid={allowPwa:true,exp:Date.now()+60000};
env.profile=valid;
for(const style of ['A','B','C']){
 const link=env.layoutInvite('demo',style);
 assert.equal(env.readLayoutHint(new URL(link),'demo'),style);
 assert.equal(env.readLayoutHint(new URL(link),'other'),null);
}
assert.equal(env.originalInvite(),'https://example.com/Apt/?k=demo');
for(const suffix of ['&aptLayout=C','&k=demo'])assert.equal(env.readLayoutHint(new URL(env.location.href+suffix),'demo'),null);
for(const bad of ['D','b','constructor','',null])assert.equal(env.layoutInvite('demo',bad),null);
env.profile={...valid,showRates:false};
assert.equal(env.layoutInvite('demo','C'),env.appLink('demo')+'&aptLayout=A');
assert.equal(env.layoutInvite('demo','B'),env.appLink('demo')+'&aptLayout=B');
for(const settings of [{allowPwa:false},{exp:0}]){
 env.profile={...valid,...settings};
 assert.equal(env.layoutInvite('demo','B'),null);
}
console.log('PASS installation layouts, share separation, invalid hints, rates OFF, expiry, browser only');
