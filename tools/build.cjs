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
