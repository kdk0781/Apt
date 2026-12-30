const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/app_src.js','utf8');
const fn=src.slice(src.indexOf('    function autoEnabled()'),src.indexOf("    el('Auto').checked=autoEnabled();"));
for(const [installed,value,want] of [[true,null,true],[true,'1',true],[true,'0',false],[false,null,false],[false,'1',false],[true,'unknown',false],[true,'blocked',false]]){
 const localStorage={getItem(){if(value==='blocked')throw Error();return value;}};
 assert.equal(vm.runInNewContext(fn+'autoEnabled()', {installed,autoKey:'fixture',localStorage}),want);
}
console.log('PASS default ON, explicit settings, browser exclusion, storage failures');
