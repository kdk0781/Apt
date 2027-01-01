(() => {
  const strip = document.querySelector('.kb-strip');
  const view = strip.querySelector('.kb-window');
  const track = view.firstElementChild;
  const button = strip.querySelector('button');
  const url = new URL('https://kdk0781.github.io/kb/interest/script.js');
  const interval = 15 * 60 * 1000;
  let last = 0, pending = null, previous = '';

  // Read numeric data only. Never execute the source page's JavaScript.
  function rows(source) {
    function group(key) {
      const block = source.match(new RegExp('\\b'+key+'\\s*:\\s*\\{([^{}]*)\\}'))?.[1];
      if (!block) return null;
      const fields = Object.create(null);
      for (const [,field,value] of block.matchAll(/\b(\w+)\s*:\s*(\d+(?:\.\d+)?)\s*(?=,|$)/g)) {
        if (Number(value)<=100) fields[field]=Number(value);
      }
      return fields;
    }
    const base=group('base'), result=[];
    if (!base) throw Error('base');
    const categories={office:'오피스텔 담보',mort:'주택담보',hf:'HF 전세',hug:'HUG 전세',sgi:'SGI 전세'};
    let valid=0;
    for(const [id,name] of Object.entries(categories)){
      const add=group(id);
      if(!add)continue;
      const discounts=id==='office'?['primeOffice']:['primeOn','primeOff'];
      function item(label,key,margin){
        const sum=base[key]+margin;
        const rates=discounts.map(field=>{
          const amount=sum-base[field];
          if(!(amount>=0 && amount<=100))return '확인 중';
          valid++;
          return amount.toFixed(2)+'%';
        });
        result.push([name,label,...rates]);
      }
      if(id==='mort'){
        item('금융채 5년 혼합형','mor5',add.m5);
        item('금융채 5년 변동형','mor5',add.m5v??add.m5);
      }else if(id!=='office')item('금융채 2년 고정형','mor2',add.m2);
      for(const k of ['n','s'])for(const m of [6,12])
        item((k==='n'?'신규':'신잔액')+' 코픽스 '+m+'개월',k+'cofix',add[k+m]);
    }
    if(!valid)throw Error('rates');
    return result;
  }

  const speed = 46;
  // A checkpoint identifies the product and position within its card, not its rate.
  // If a product disappears, use the relative loop position instead.
  const positionKey='apt-rate-position:'+new URL('./',location.href).pathname;
  const clamp=value=>Math.min(1,Math.max(0,value));
  const wrap=(value,period)=>((value%period)+period)%period;
  function validPosition(p){
    return p?.v===1&&typeof p.key==='string'&&p.key.length<=300&&
      Number.isFinite(p.within)&&p.within>=0&&p.within<=1&&
      Number.isFinite(p.ratio)&&p.ratio>=0&&p.ratio<1;
  }
  function positionAt(items,phase){
    const total=items.reduce((sum,item)=>sum+item.width,0);
    if(!total||!Number.isFinite(phase))return null;
    const ratio=wrap(phase,1);
    let offset=ratio*total;
    for(const item of items){
      if(offset<item.width)return {v:1,key:item.key,within:clamp(offset/item.width),ratio};
      offset-=item.width;
    }
    return {v:1,key:items[0].key,within:0,ratio:0};
  }
  function phaseAt(items,p){
    const total=items.reduce((sum,item)=>sum+item.width,0);
    if(!total||!validPosition(p))return 0;
    let offset=0;
    for(const item of items){
      if(item.key===p.key)return wrap((offset+item.width*p.within)/total,1);
      offset+=item.width;
    }
    return p.ratio;
  }
  let position=null,lastWritten='',sizing=null,flow=null;
  try{
    const raw=localStorage.getItem(positionKey),saved=JSON.parse(raw);
    if(validPosition(saved)){position=saved;lastWritten=raw;}
  }catch{}
  function measure(){
    const list=track.firstElementChild;
    if(!track.classList.contains('running')||!list||!list.getBoundingClientRect().width)return null;
    const items=Array.from(list.children,node=>({key:node.dataset.rateKey,width:node.getBoundingClientRect().width}));
    if(!items.length||items.some(item=>!item.key||!(item.width>0)))return null;
    return items;
  }
  function capturePosition(){
    // A hidden dialog may have destroyed the CSS animation. Keep the last valid point.
    if(strip.hidden||!sizing||!flow||!track.firstElementChild?.getBoundingClientRect().width||track.getAnimations()[0]!==flow)return;
    const period=flow.effect.getTiming().duration,time=flow.currentTime;
    if(Number.isFinite(period)&&period>0&&Number.isFinite(time)){
      const next=positionAt(sizing,time/period);
      if(next)position=next;
    }
  }
  function rememberPosition(reset=false){
    capturePosition();
    if(reset===true){flow=null;sizing=null;}
    if(!position)return;
    try{
      const encoded=JSON.stringify(position);
      if(encoded!==lastWritten){localStorage.setItem(positionKey,encoded);lastWritten=encoded;}
    }catch{}
  }
  window.saveAptTicker=rememberPosition;
  // Lifecycle events capture the exact point; a small periodic checkpoint covers abrupt termination.
  setInterval(()=>{if(!document.hidden&&!strip.hidden)rememberPosition();},2000);
  window.addEventListener('pagehide',rememberPosition);
  document.addEventListener('freeze',rememberPosition);

  function pause(value) {
    strip.classList.toggle('paused',value);
    view.tabIndex = value ? 0 : -1;
    button.textContent = value ? '▶' : 'Ⅱ';
    button.setAttribute('aria-label',value?'금리 흐름 재생':'금리 흐름 일시정지');
  }
  function followMotion(){pause(document.documentElement.dataset.motion==='off');}
  followMotion();
  window.addEventListener('apt-motion',followMotion);
  // Seek within one period of the existing animation, including across the seam.
  let gesture = null;
  let resumeTimer;
  function seek(ms) {
    const animation = track.getAnimations()[0];
    if (!animation) return;
    const period = animation.effect.getTiming().duration;
    if(Number.isFinite(period)&&period>0)animation.currentTime = wrap(ms,period);
  }
  function release() {
    clearTimeout(resumeTimer);
    strip.classList.remove('holding');
    gesture = null;
  }
  button.onclick = () => {
    release();
    pause(!strip.classList.contains('paused'));
    rememberPosition();
  };
  view.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || button.hidden || gesture) return;
    release();
    strip.classList.add('holding');
    const animation = track.getAnimations()[0];
    if (!animation) return release();
    gesture = { id:e.pointerId, x:e.clientX, y:e.clientY, time:animation.currentTime,
      start:e.timeStamp, moved:false };
    view.setPointerCapture(e.pointerId);
  });
  function move(e) {
    const g = gesture;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(e.clientY-g.y)) g.moved = true;
    if (g.moved) seek(g.time - dx * 1000 / speed);
  }
  view.addEventListener('pointermove',move);
  view.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return;
    move(e);
    rememberPosition();
    const g = gesture;
    gesture = null;
    if (g.moved && !strip.classList.contains('paused')) {
      resumeTimer = setTimeout(release,2000);
      return;
    }
    release();
    if (!g.moved && e.timeStamp-g.start < 400 && Math.abs(e.clientY-g.y)<8)
      pause(!strip.classList.contains('paused'));
  });
  for (const event of ['pointercancel','lostpointercapture']) {
    view.addEventListener(event,e => {
      if (gesture?.id === e.pointerId) release();
    });
  }
  view.addEventListener('contextmenu',e => e.preventDefault());
  view.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const animation = track.getAnimations()[0];
    if (animation){seek(animation.currentTime + (e.key==='ArrowRight'?1:-1)*120000/speed);rememberPosition();}
  });


  function fitTrack(){
    const items=measure();
    if(!items){flow=null;sizing=null;return;}
    const width=items.reduce((sum,item)=>sum+item.width,0);
    const current=track.getAnimations()[0];
    const same=sizing&&sizing.length===items.length&&sizing.every((item,i)=>
      item.key===items[i].key&&Math.abs(item.width-items[i].width)<.01);
    if(same&&current&&current===flow)return;
    if(current===flow)capturePosition();
    track.style.animationDuration=width/speed+"s";
    const animation=track.getAnimations()[0];
    if(!animation)return;
    sizing=items;flow=animation;
    const period=animation.effect.getTiming().duration;
    if(Number.isFinite(period)&&period>0)animation.currentTime=phaseAt(items,position)*period;
  }
  window.fitAptTicker=fitTrack;
  if(typeof ResizeObserver==='function')new ResizeObserver(fitTrack).observe(track);
  window.addEventListener('resize',fitTrack);
  function render(data) {
    const signature = JSON.stringify(data);
    if (signature===previous) return;
    rememberPosition();
    flow=null;sizing=null;
    const list = document.createElement('div');
    for (const [name,label,on,off] of data) {
      const node = document.createElement('span');
      node.dataset.rateKey=JSON.stringify([name,label]);
      node.innerHTML = off===undefined
        ? '<b>'+name+'</b>'+label+' · 전자계약 X <strong>'+on+'</strong>'
        : '<b>'+name+'</b>'+label+' · 전자계약 O <strong>'+on+'</strong> X <strong>'+off+'</strong>';
      list.append(node);
    }
    const copy = list.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    track.replaceChildren(list,copy);
    button.hidden = false;
    track.classList.add("running");
    fitTrack();
    previous = signature;
  }

  let activeRequest;
  function refresh(force = false) {
    if(strip.hidden)return Promise.resolve(false);
    strip.classList.toggle('sleep',document.hidden);
    if (pending) return pending;
    if (force !== true && (document.hidden || Date.now()-last < interval)) return;
    const task=requestRates().finally(()=>{if(pending===task)pending=null;});
    pending=task;
    return pending;
  }
  async function requestRates() {
    const controller = new AbortController();
    activeRequest=controller;
    const timer = setTimeout(()=>controller.abort(),9000);
    try {
      const fresh = new URL(url);
      fresh.searchParams.set('_apt', Date.now());
      const response = await fetch(fresh,{cache:'no-store',signal:controller.signal});
      if (!response.ok) throw Error(response.status);
      const source=await response.text();
      if(controller.signal.aborted || strip.hidden)return false;
      render(rows(source));
      last = Date.now();
      return true;
    } catch {
      if(controller.signal.aborted && activeRequest!==controller)return false;
      rememberPosition();
      flow=null;sizing=null;
      last = 0;
      release();
      previous = '';
      track.classList.remove('running');
      button.hidden = true;
      track.textContent = '금리를 불러오지 못했습니다. 잠시 후 다시 시도합니다.';
      return false;
    } finally {
      clearTimeout(timer);
      if(activeRequest===controller)activeRequest=null;
    }
  }
  window.refreshAptRates = () => refresh(true);
  function visibility(){
    if(document.hidden){
      rememberPosition();
      strip.classList.add('sleep');
    }else{
      fitTrack();
      strip.classList.remove('sleep');
      refresh();
    }
  }
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pageshow',visibility);
  window.addEventListener('online',refresh);
  let poll;
  window.setRateDisplay=(visible,link)=>{
    strip.querySelector('.kb-link').hidden=!visible || !link;
    if(visible===!strip.hidden)return;
    if(!visible)rememberPosition();
    strip.hidden=!visible;
    if(visible){
      window.initialRates=refresh(true);
      poll=setInterval(refresh,60000);
    }else{
      clearInterval(poll);
      activeRequest?.abort();
      activeRequest=pending=null;
      release();
      last=0; previous='';
      flow=null;sizing=null;
      button.hidden=true;
      track.classList.remove('running');
      track.textContent='불러오는 중…';
    }
    requestAnimationFrame(syncScrollPadding);
  };
})();
