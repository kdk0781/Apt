/* Node 24 VM test: theme controller, persistence, system changes, and mirrored CSS. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('css/common.css', 'utf8');
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const storageKey = 'apt:theme:/Apt/';
assert.ok(html.indexOf('<script>') < html.indexOf('rel="stylesheet"'));
function boot(storage, systemDark, options={}) {
    const attrs = {};
    const root = {style:{},setAttribute:(key,val)=>attrs[key]=String(val),removeAttribute:key=>delete attrs[key]};
    const meta = {content:'',setAttribute(key,val){this[key]=val}};
    const buttons = ['system','light','dark'].map(mode=>({
        dataset:{themeMode:mode},attrs:{},listeners:{},
        setAttribute(key,val){this.attrs[key]=String(val);},
        addEventListener(key,fn){this.listeners[key]=fn;}
    }));
    let ready=false;
    const listeners={},windowEvents={},mqlEvents={};
    const mql={matches:systemDark,addEventListener(name,fn){mqlEvents[name]=fn}};
    const doc={
        documentElement:root,
        querySelector(sel){return sel==='meta[name="theme-color"]'?meta:null},
        querySelectorAll(sel){return ready&&sel==='[data-theme-mode]'?buttons:[]},
        addEventListener(name,fn){listeners[name]=fn}
    };
    const localStorage={
        getItem(key){if(options.blocked)throw Error('blocked');return storage.get(key)??null;},
        setItem(key,value){if(options.blocked)throw Error('blocked');storage.set(key,value);},
        removeItem(key){if(options.blocked)throw Error('blocked');storage.delete(key);}
    };
    const window={matchMedia:()=>mql,addEventListener(name,fn){windowEvents[name]=fn}};
    if(options.legacy){delete mql.addEventListener;mql.addListener=fn=>{mqlEvents.change=fn};}
    vm.runInNewContext(script,{document:doc,window,localStorage,location:{href:options.url||'https://example.github.io/Apt/index.html?k=test'},URL});
    const page={
        attrs,meta,root,buttons,
        selected(){return buttons.find(b=>b.attrs['aria-pressed']==='true')?.dataset.themeMode},
        click(mode){buttons.find(b=>b.dataset.themeMode===mode).listeners.click()},
        systemChange(dark){mql.matches=dark;mqlEvents.change?.({matches:dark})},
        storageChange(key){windowEvents.storage({key})},
        ready(){ready=true;listeners.DOMContentLoaded()}
    };
    return page;
}
const storage = new Map();
let dark = boot(storage,true);
assert.equal(dark.attrs['data-theme'],undefined);
assert.equal(dark.root.style.colorScheme,'dark'); // before DOM ready
assert.equal(dark.meta.content,'#0f172a');
dark.ready();assert.equal(dark.selected(),'system');
dark.click('light');assert.equal(dark.attrs['data-theme'],'light');
assert.equal(dark.root.style.colorScheme,'light');assert.equal(dark.meta.content,'#f4f7f9');
assert.equal(storage.get(storageKey),'light');assert.equal(dark.selected(),'light');
dark.systemChange(false);dark.systemChange(true);
assert.equal(dark.root.style.colorScheme,'light'); // manual wins
let reloaded=boot(storage,true);assert.equal(reloaded.attrs['data-theme'],'light');
reloaded.ready();assert.equal(reloaded.selected(),'light');
reloaded.click('dark');assert.equal(reloaded.root.style.colorScheme,'dark');assert.equal(storage.get(storageKey),'dark');
dark.storageChange(storageKey);assert.equal(dark.attrs['data-theme'],'dark');assert.equal(dark.selected(),'dark');
reloaded.click('system');assert.equal(storage.has(storageKey),false);assert.equal(reloaded.attrs['data-theme'],undefined);
reloaded.systemChange(false);assert.equal(reloaded.root.style.colorScheme,'light');assert.equal(reloaded.meta.content,'#f4f7f9');
reloaded.systemChange(true);assert.equal(reloaded.root.style.colorScheme,'dark');
const invalid=new Map([[storageKey,'other']]);const invalidPage=boot(invalid,false);
invalidPage.ready();assert.equal(invalidPage.selected(),'system');assert.equal(invalidPage.root.style.colorScheme,'light');
const blocked=boot(storage,false,{blocked:true});blocked.ready();blocked.click('dark');
assert.equal(blocked.root.style.colorScheme,'dark');blocked.systemChange(false);assert.equal(blocked.root.style.colorScheme,'dark');
const legacy=boot(new Map(),false,{legacy:true});legacy.ready();legacy.systemChange(true);
assert.equal(legacy.root.style.colorScheme,'dark');
const isolated=boot(storage,true,{url:'https://example.github.io/another/index.html'});isolated.ready();isolated.click('light');
assert.equal(storage.get('apt:theme:/another/'),'light');assert.equal(storage.has(storageKey),false);
// All nine original media blocks must be gated by missing data-theme and mirrored for manual dark.
const blocks=[];
const marker=/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{/g;
let m;
while((m=marker.exec(css))){
    let start=marker.lastIndex, i=start, level=1;
    while(level){if(css[i]==='{')level++;else if(css[i]==='}')level--;i++;}
    blocks.push(css.slice(start,i-1));marker.lastIndex=i;
}
assert.equal(blocks.length,9);
const normalize=s=>s.replace(/\s+/g,'');
for(const block of blocks){
    const rules=[...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    for(const [,selectors,body] of rules){
        for(const selector of selectors.split(','))assert.ok(selector.trim().startsWith(':root:not([data-theme])'));
        const manual=selectors.replaceAll(':root:not([data-theme])',':root[data-theme="dark"]');
        assert.ok(normalize(css).includes(normalize(manual+'{'+body+'}')),manual);
    }
}
console.log('PASS: initial OS mode, explicit light/dark, persistence, reset, system changes, cross-tab, blocked storage, legacy listener; all 9 dark CSS blocks mirrored and gated.');
// The background canvas is visible in the cutout and during rubber-band scrolling.
assert.match(html,/name="viewport"[^>]*viewport-fit=cover/);
assert.match(html,/name="apple-mobile-web-app-status-bar-style" content="default"/);
assert.equal(dark.root.style.backgroundColor,dark.meta.content);
assert.equal(reloaded.root.style.backgroundColor,reloaded.meta.content);
assert.match(css,/body::before\s*\{[^}]*background:var\(--bg-color\)/);
assert.match(css,/top:var\(--apt-top\)/);
