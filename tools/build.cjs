const fs=require('fs'),acorn=require('internal/deps/acorn/acorn/dist/acorn'),assert=require('assert/strict');
const src=fs.readFileSync('js/app_src.js','utf8');
const tokens=[...acorn.tokenizer(src,{ecmaVersion:'latest'})];
let out='',pos=0;
for(const token of tokens){
  const gap=src.slice(pos,token.start);
  if(gap)out+=/[\r\n\u2028\u2029]/.test(gap)?'\n':' ';
  out+=src.slice(token.start,token.end);
  pos=token.end;
}
const ast=s=>JSON.stringify(acorn.parse(s,{ecmaVersion:'latest'}),(key,value)=>['start','end'].includes(key)?undefined:typeof value==='bigint'?String(value):value);
assert.equal(ast(src),ast(out),'AST mismatch');
fs.writeFileSync('js/app.js',out.trim()+'\n');
console.log('AST equivalent',Buffer.byteLength(src), '=>',Buffer.byteLength(out));
const crypto=require('node:crypto');
const sw=fs.readFileSync('sw.js','utf8');
const paths=JSON.parse(sw.match(/const STATIC = (\[.*?\]);/)[1].replaceAll("'",'"'));
const sums=paths.map(path=>'sha256-'+crypto.createHash('sha256').update(fs.readFileSync(path.split('?')[0])).digest('base64'));
fs.writeFileSync('sw.js',sw.replace(/const INTEGRITY = .*?;/,'const INTEGRITY = '+JSON.stringify(sums)+';'));

// Keep the offline practice page aligned with the deployed parser.
{
 const file='tools/Apt-v14.38-examples.html';
 if(fs.existsSync(file)){
  const dict=JSON.parse(fs.readFileSync('data/search-dictionary.json','utf8'));
  const normalizer=src.slice(src.indexOf('function normalize(text,terms=dict.terms)'),src.indexOf('async function request(url,opts={})',src.indexOf('function normalize(text,terms=dict.terms)')));
  const grammar=src.slice(src.indexOf('function parseSmartQuery('),src.indexOf('function matchesKeyword('));
  assert(normalizer.includes('text.replace') && grammar.includes('function parseBaseQuery('));
  const sample='const dict='+JSON.stringify(dict).replace(/</g,'\\u003c')+';\n'+normalizer.trim()+'\nconst searchLab={normalize};\n'+grammar.trim();
  const page=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,page.replace(/\/\/ START grammar[\s\S]*?\/\/ END grammar/,()=>'// START grammar\n'+sample+'\n// END grammar'));
 }
}
