// Run from app root with node tools/test-insights.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/app_src.js','utf8');
const block=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const row=(price,area)=>({일반가Raw:price,전용면적:String(area),diffMid:100});
const g={시도:'서울특별시',searchKey:'서울특별시 강남구 논현동 자이',favoriteKey:'g',regZone:'A',rows:[row(45000,59.9),row(80000,84.9)]};
const ctx={activeFirstHome:false,canFavorite:()=>true,favSet:new Set(),SHORT:{'서울특별시':'서울'},CAPITAL_REGIONS:new Set(['서울특별시']),allGroups:[g],appDir:'/',FIREBASE_URL:'',document:{}};
const api=vm.runInNewContext(block('function getLoanLimit(', "document.addEventListener('DOMContentLoaded'")+block('function parseSmartQuery(', 'let smartQuery=null;')+block('const searchLab=(()=>','    function insights(')+'return {parse:parseSmartQuery,smartResults,normalize:t=>t,diagnosis,breakdown,word:(v,t)=>{choice=v;return expression(t)}};})();searchLab',ctx);
for(const [s,key] of [
 ['가상시 9억 이하','region'],['서울 없는단지 9억 이하','name'],['서울 은행융자 4억','expression'],['서울 1억 이하','price'],['서울 대출 9억','loan'],['서울 전용 109㎡','area'],['서울 전용 84㎡ 5억 이하','mix'],['서울 전용 84㎡ 1억 이하','price'],['서울 9억 이상 5억 이하','mix'],['서울 하락','change'],['즐겨찾기 1억 이하','favorite']]){
 const q=api.parse(s);assert(q,s);assert.equal(api.smartResults([g],q).length,0,s);
 assert.equal(api.diagnosis(q,s,q.error?'invalid':'empty'),key,s);
}
assert.equal(api.diagnosis({},'','missing'),'missing');
assert.equal(api.word('basic','융자'),'-');
assert.equal(api.word('terms','은행융자'),'-');
assert.equal(api.word('terms','융자'),'융자');
assert.equal(api.word('wide','홍길동 01012345678 장안동 1234만원'),'-');
assert.equal(api.word('wide','서울 은행융자 4억'),'은행융자');
assert.equal(api.word('wide','서울 주택융자한도 4억'),'주택융자한도');
const list=[{sid:'a',outcome:'one',revision:1},{sid:'b',outcome:'empty',retry:true,revision:1},{outcome:'few',revision:0}];
const counts=api.breakdown([...list,{sid:'a',action:'detail'},{sid:'a',action:'detail'},{sid:'c',action:'share'}],list);
assert.equal(JSON.stringify(counts.stats(list)),JSON.stringify([[2,3],[1,2],[0,2],[1,3]]));
console.log('PASS diagnostics, consent, private terms, deduplication, legacy events');
