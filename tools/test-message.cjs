const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const s=fs.readFileSync('js/app_src.js','utf8');
const origin='https://example.org',base=origin+'/Apt/?k=';
const parse=vm.runInNewContext(s.slice(s.indexOf('function renewalLinks('),s.indexOf('function renewalEligible('))+';renewalLinks',
 {URL,location:{origin},appDir:'/Apt/',SHARE_PARAM:'k',ordinaryProfile:({t})=>['a','b','web','expired'].includes(t)?{exp:t==='expired'?1:Date.now()+50000,allowPwa:t!=='web'}:null});
for(const input of [base+'a','공유 메시지\n'+base+'a\n감사합니다','('+base+'a).',base+'a\n'+base+'a'])assert.deepEqual([...parse(input).found.keys()],['a']);
assert.equal(parse(base+'a\n'+base+'b').found.size,2);
for(const input of [base+'a&k=b',base+'expired',base+'web',base+'unknown',origin+'/Other/?k=a','https://other.org/Apt/?k=a','일반 문자'])assert.equal(parse(input).found.size,0);
assert(parse(base+'web').webOnly);
console.log('PASS message extraction, deduplication and validation');
