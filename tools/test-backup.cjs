// node tools/test-backup.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/app_src.js','utf8');
const data=new Map([['list','["서울|단지"]'],['nationwide','original'],['auth','unchanged']]);
let fail=false;
const storage={getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k),
 setItem(k,v){if(fail&&k==='capital')throw Error('quota');data.set(k,v)}};
const env={localStorage:storage,FAV_KEY:'list',appDir:'/',favoriteViewKey:s=>s,
 isAdmin:()=>false,originalScope:()=>'capital',hasScopeControl:()=>true};
const api=vm.runInNewContext(src.slice(src.indexOf('const backupMetaKey='),src.indexOf('function bindBackup()'))+';({applyBackup,validateBackup})',env);
const b={type:'apt-kb-favorites',version:1,createdAt:new Date().toISOString(),
 favorites:['서울|단지','서울|단지','경기|단지'],preferences:{scope:'nationwide',theme:'dark',unit:'sqm'},
 views:{nationwide:{active:true,city:'서울',dong:'서울 강남구 논현동'},capital:{active:false,city:'경기',dong:''}}};
assert.equal(api.validateBackup(b).favorites.length,2);
for(const bad of [{type:'x'},{views:{}},{favorites:['']},{version:3},{preferences:{}}])
 assert.throws(()=>api.validateBackup({...b,...bad}));
const before=new Map(data);
fail=true;
assert.throws(()=>api.applyBackup(b,b.favorites,true,false),/quota/);
assert.deepEqual(data,before);
fail=false;
api.applyBackup(b,b.favorites,false,true);
assert.equal(data.get('nationwide'),'original');
api.applyBackup(b,b.favorites,true,false);
assert.equal(JSON.parse(data.get('nationwide')).dong,b.views.nationwide.dong);
assert.equal(data.get('auth'),'unchanged');
assert(![...data.keys()].some(k=>k.includes('-view:')));
console.log('PASS: validation, deduplication, quota rollback, preferences, capital-only access');
