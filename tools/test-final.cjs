// Run from the application root with Node 24.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('js/app_src.js','utf8'),html=fs.readFileSync('index.html','utf8');
const read=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i);return source.slice(i,j);};
const store=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};
const env={appDir:"/Apt/",localStorage:store(),sessionStorage:store(),window:{},recentSearches:[],RECENT_MAX:3,RECENT_KEY:'local',
 renderRecentSearchUI(){},readSlot:(s,k)=>JSON.parse(s.getItem(k)),canFavorite:()=>true,backupChanged(){},
 FAV_KEY:'saved',favSet:new Set(['x']),allGroups:[{favoriteKey:'x'},{favoriteKey:'y'}]};
vm.createContext(env);
vm.runInContext(read('function favKey(', 'function canFavorite(')+
 read('let favoriteSnapshot=', 'function updateFavoriteCount(')+
 read('function saveFavorites()', 'function renderRecentSearchUI()'),env);
const first=env.visibleFavorites();
assert.equal(first,env.visibleFavorites());
assert.equal(first[0].favoriteKey,'x');
env.favSet.delete('x');env.favSet.add('y');env.saveFavorites();
assert.equal(env.visibleFavorites()[0].favoriteKey,'y');
env.allGroups=[{favoriteKey:'x'}];assert.equal(env.visibleFavorites().length,0);
env.favSet=new Set(['x']);assert.equal(env.visibleFavorites().length,1);
env.loadRecentSearches();env.saveRecentSearch('서울');env.saveRecentSearch('서울');
assert.deepEqual([...env.recentSearches],['서울']);
env.window._isShareRecipient=true;env.loadRecentSearches();assert.equal(env.recentSearches.length,0);
env.saveRecentSearch('경기');env.loadRecentSearches();assert.deepEqual([...env.recentSearches],['경기']);
env.removeRecentSearch('경기');assert.equal(env.recentSearches.length,0);
env.window._isShareRecipient=false;env.loadRecentSearches();assert.deepEqual([...env.recentSearches],['서울']);
const urls=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1].split('?')[0]).filter(u=>!u.startsWith('http'));
for(const url of urls)assert(fs.existsSync(url),url);
assert.equal(urls.filter(u=>u==='js/app.js').length,1);
assert(!urls.includes('js/app_src.js'));
const script=fs.readFileSync('js/app.js','utf8');
const funcs=[...script.matchAll(/^(?:async )?function (\w+)\(/gm)].map(m=>m[1]);
const top=[...source.matchAll(/^(?:async )?function (\w+)\(/gm)].map(m=>m[1]);
assert.equal(new Set(top).size,top.length);
assert(top.every(n=>funcs.includes(n)));
console.log('PASS: favorite invalidation, search storage boundaries, assets, top-level functions');
