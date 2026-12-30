const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('js/app_src.js','utf8');
function code(a,b){const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i);return source.slice(i,j)}
const api=vm.runInNewContext(code('const capitalRegionKey','const scopeName')+
  code('const REGION_ORDER','function bindFavoriteTabs')+
  '({arrangeFavorites,sectionTitles})',{htmlSafe:s=>s});
function rows(city,gu,dong,n){
 return Array.from({length:n},(_,i)=>({시도:city,시군구:gu,동:dong,지역:[city,gu,dong].join(' '),아파트:String(i)}));
}
const a=rows('서울특별시','강남구','논현동',20);
const b=rows('인천광역시','남동구','논현동',3);
const c=rows('서울특별시','마포구','공덕동',2);
const input=[...b,...a,...c];
const result=api.arrangeFavorites(input);
assert.equal(result.length,input.length);
assert.equal(new Set(result).size,input.length);
assert(result.every(row=>input.includes(row)));
assert.equal(result[0],a[0]);
assert.match(api.sectionTitles.get(0),/서울.*강남구 논현동/);
assert.match(api.sectionTitles.get(20),/그 외 지역/);
assert.match(api.sectionTitles.get(22),/인천.*남동구 논현동/);
console.log('PASS: city, district, pagination and unique cards');
