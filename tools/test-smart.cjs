// App root: node tools/test-smart.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/app_src.js','utf8');
const block=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const ctx={activeFirstHome:false,canFavorite:()=>true,favSet:new Set(['g']),SHORT:{'서울특별시':'서울'},CAPITAL_REGIONS:new Set(['서울특별시'])};
const {parse,filter}=vm.runInNewContext(block('function getLoanLimit(', "document.addEventListener('DOMContentLoaded'")+block('function parseSmartQuery(', 'let smartQuery=null;')+';({parse:parseSmartQuery,filter:smartResults})',ctx);
const row=(price,area,py,diff)=>({일반가Raw:price,전용면적:String(area),공급평형:py+'평',diffMid:diff});
const g={시도:'서울특별시',searchKey:'서울특별시 강남구 논현동 자이',favoriteKey:'g',regZone:'A',rows:[row(45000,59.9,24,-50),row(80000,84.98,34,500)],minPrice:45000,maxPrice:80000};
function match(s){const q=parse(s);assert(q,s);return filter([g],q)}
assert.equal(parse('서울 자이'),null);
assert.equal(match('서울시 강남구 자이 5억 이하 30평대').length,0);
assert.equal(match('서울 강남구에서 10억 이하 30평대 아파트 찾아줘')[0].minPrice,80000);
assert.equal(match('서울 전용 84㎡ 7억~8억')[0].rows.length,1);
assert.equal(match('서울 4억 5천만원 미만').length,0);
assert.equal(match('서울 45,000만원 이하')[0].maxPrice,45000);
assert.equal(match('내 즐겨찾기 중에서 가장 많이 오른 아파트 알려줘')[0].maxUp,500);
assert.equal(match('지난주보다 가격이 하락한 아파트만 보여줘')[0].maxDown,-50);
assert.equal(match('대출 가능 금액이 3억 이상')[0].rows.length,1);
ctx.activeFirstHome=true;assert.equal(match('대출 3억 이상')[0].rows.length,2);
ctx.canFavorite=()=>false;assert.equal(match('즐겨찾기 10억 이하').length,0);
assert(parse('서울 7억 이상 5억 이하').error);
assert.equal(g.rows.length,2);
console.log('PASS Korean conditions, same-row match, intervals, ranking, favorites and loan mode');
ctx.activeFirstHome=false;
const galmae={...g,searchKey:'경기도 구리시 갈매동 갈매역아이파크',rows:[row(93000,84.94,34,0)]};
for(const text of ['갈매동 생애최초 대출 6억','갈매동 생애최초 6억','갈매동 생초 6억','갈매동 생애 최초 6억까지 나오는 아파트','갈매동 생초시 대출 6억 이상','갈매동 생애최초 매매가 10억 이하 대출 6억 이상']){
 const q=parse(text);
 assert.deepEqual([...q.terms],['갈매동'],text);
 assert(q.firstHome&&q.loan,text);
 assert.equal(filter([galmae],q).length,1,text);
}
assert.equal(filter([galmae],parse('갈매동 대출 6억')).length,0);
assert.equal(filter([galmae],parse('갈매동 생애최초 매매가 6억')).length,0);
assert.equal(filter([galmae],parse('갈매동 생초 대출 6억 미만')).length,0);
assert.equal(filter([galmae],parse('갈매동 생초 대출 5억 정확히')).length,0);
assert.equal(filter([galmae],parse('갈매동 생초 5억')).length,1);
assert.equal(filter([galmae],parse('갈매동 생초 대출 5억 이하')).length,0);
assert.equal(parse('갈매동 6억').tests[0].field,'일반가');
assert.equal(ctx.activeFirstHome,false);
console.log('PASS first-home query override and price separation');
ctx.activeFirstHome=false;ctx.canFavorite=()=>true;
const jang={...g,searchKey:'서울특별시 동대문구 장안동 래미안장안',compactKey:'서울장안동래미안장안',rows:[{...row(111500,84.98,34,500),하한가Raw:95000}]};
for(const text of ['서울 장안동 대출 4억','서울장안동 주담대4억','서울 장안동 4억 대출 가능한 아파트','서울 장안동 대출 가능액 4억원','서울 장안동 일반층 대출 4억','서울 장안동 30평대 전용 84㎡ 매매가 12억 이하 대출 4억','서울 장안동 대출 4억~5억']){
 const q=parse(text);assert.equal(filter([jang],q).length,1,text);
}
for(const text of ['서울 장안동 대출 4억 정확히','서울 장안동 대출 정확히 4억','장안동 1층 대출 4억','장안동 대출 4억 이하','장안동 4억','장안동 20평대 대출 4억']){
 assert.equal(filter([jang],parse(text)).length,0,text);
}
console.log('PASS ordinary loan thresholds, floor, comparison, synonym and combined filters');
ctx.hasWeeklyBase=true;
const moves=[250,500,4999,5000,5001,-5000,0,null];
const town={...g,시도:'경기도',searchKey:'경기도 남양주시 진접읍 자연앤어울림',rows:moves.map(d=>row(44500,84.96,34,d))};
function amounts(text){
 const q=parse(text);assert(q,text);
 return Array.from(filter([town],q)[0]?.rows||[],r=>r.diffMid)
}
for(const text of ['남양주시 지난주보다 가격이 5천만원 이상 상승한 아파트','경기도 지난주보다 5000만이상 상승한','남양주시 전주 대비 5,000만원 이상 오른 아파트','남양주시 상승액 5천만원 이상','남양주시 전용 84㎡ 매매가 5억 이하 5천만원 이상 상승한 아파트','남양주시 3억~5억 5000만 이상 상승']){
 assert.deepEqual(amounts(text),[5000,5001],text);
}
assert.deepEqual(amounts('남양주시 지난주보다 5천만원 초과 상승'),[5001]);
assert.deepEqual(amounts('남양주시 5000만원 이상 하락'),[-5000]);
assert.deepEqual(amounts('남양주시 5천만원 미만 상승'),[250,500,4999]);
assert.deepEqual(amounts('남양주시 5천만원 상승'),[5000]);
assert.deepEqual(amounts('남양주시 5백만원~5천만원 상승'),[500,4999,5000]);
ctx.hasWeeklyBase=false;
assert.deepEqual(amounts('남양주시 지난주보다 5000만이상 상승한'),[]);
assert.deepEqual(amounts('남양주시 5000만이상 상승한'),[5000,5001]);
assert.equal(parse('전주시 500만원 이상 상승').terms[0],'전주시');
console.log('PASS same-row signed price delta, period check, range and amount boundaries');
ctx.hasWeeklyBase=true;
const local={...town,searchKey:'경기도 남양주시 다산동 다산롯데캐슬'};
for(const query of ['남양주시 다산동 지난주보다 가격이 5천만원 이상 상승한 아파트','남양주시 다산동 저번주보다 5천 이상 오른 아파트','다산동 1주일 전 대비 일반가 5,000만원 이상 상승']){
 const q=parse(query);
 assert.equal(q.weekly,true);
 assert.deepEqual(Array.from(filter([local],q)[0].rows,r=>r.diffMid),[5000,5001]);
}
ctx.hasWeeklyBase=false;
ctx.compareMode='week';
assert.equal(parse('내 관심단지 중 서울 5억 이하').fav,true);
assert.equal(parse('즐겨 찾기 다산동').fav,true);
assert.deepEqual(amounts('남양주시 5000만 이상 상승'),[]);
ctx.compareMode='device';
assert.deepEqual(amounts('남양주시 5000만 이상 상승'),[5000,5001]);
assert.deepEqual(amounts('남양주시 지난주보다 5000만 이상 상승'),[]);
console.log('PASS weekly default, explicit period, device comparison and favorites aliases');
