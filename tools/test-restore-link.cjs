// Node 24 · test only synthetic backup data
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=fs.readFileSync('js/app_src.js','utf8');
const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const env={TextEncoder,TextDecoder,Blob,CompressionStream,DecompressionStream,crypto,atob,btoa};
const api=vm.runInNewContext(part('const backupScopes=', 'function applyBackup(')
 +part('function validFavToken(', 'function showBackupHandoff(')
 +'({packFavorites,unpackFavorites})',env);
const sample=JSON.stringify({type:'apt-kb-favorites',version:1,createdAt:'2026-01-01T12:00:00Z',
 favorites:['서울 강남구 논현동|가','경기 구리시 인창동|나'],preferences:{scope:'capital',theme:'dark',unit:'pyeong'},
 views:{nationwide:{active:true,city:'서울',dong:'서울 강남구 논현동'},capital:{active:true,city:'경기',dong:'경기 구리시 인창동'}}});
(async()=>{
 const pass='fixture-2026-example';
 for(const key of ['',pass]){
  const token=await api.packFavorites(sample,key);
  assert.match(token,/^1g[ep]\.[a-zA-Z0-9_-]+$/);
  assert.equal(JSON.stringify(await api.unpackFavorites(token,key)),sample);
  if(key){
   assert.notEqual(token,await api.packFavorites(sample,key));
   await assert.rejects(api.unpackFavorites(token,'wrong'));
   await assert.rejects(api.unpackFavorites(token.slice(0,-12),key));
  }
 }
 env.CompressionStream=undefined;
 const plain=await api.packFavorites(sample,'');
 assert(plain.startsWith('1rp.'));
 assert.equal(JSON.stringify(await api.unpackFavorites(plain,'')),sample);
 console.log('PASS: v1 JSON, gzip, raw, encrypted round trip, distinct output, wrong password, damaged file');
})().catch(e=>{console.error(e);process.exitCode=1});
