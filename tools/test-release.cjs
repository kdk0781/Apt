// 프로젝트 루트에서 node tools/test-release.cjs 실행
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('index.html'),sw=read('sw.js'),js=read('js/app.js');
const version=js.match(/APP_VERSION\s*=\s*'(v[\d.]+)'/)[1];
const tag=version.replace(/\D/g,'')+'-final';
assert(sw.includes("const RELEASE='"+version+"-final';"));
for(const file of ['js/app.js','js/ticker.js','css/common.css']){
  const asset=file+'?v='+tag;
  assert(fs.existsSync(file)&&html.includes('"'+asset+'"')&&sw.includes("'./"+asset+"'"),file);
}
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'duplicate HTML id');
for(const id of ['shareRatesToggle','shareRatesWrap','shareScope','shareDeputyToggle','hardRefreshBtn'])assert(ids.includes(id),id);
const manifest=JSON.parse(read('manifest.json'));
assert(fs.existsSync(manifest.start_url));
for(const icon of manifest.icons){
 const file=fs.readFileSync(icon.src);
 assert.equal(icon.sizes,file.readUInt32BE(16)+'x'+file.readUInt32BE(20));
}
JSON.parse(read('admin.json'));
assert(fs.statSync('excel/map.csv').size>0);
console.log('PASS',version,'assets, HTML IDs, icons, config, CSV');
assert(js.includes("const ASSET_VERSION = APP_VERSION + '-final';"));
const paths=JSON.parse(sw.match(/const STATIC = (\[.*?\]);/)[1].replaceAll("'",'"'));
const hashes=JSON.parse(sw.match(/const INTEGRITY = (\[.*?\]);/)[1]);
assert.deepEqual(hashes,paths.map(path=>'sha256-'+require('node:crypto').createHash('sha256').update(fs.readFileSync(path.split('?')[0])).digest('base64')));
