(() => {
  const strip = document.querySelector('.kb-strip');
  const view = strip.querySelector('.kb-window');
  const track = view.firstElementChild;
  const button = strip.querySelector('button');
  const url = new URL('https://kdk0781.github.io/kb/interest/script.js');
  const interval = 15 * 60 * 1000;
  let last = 0, pending = null, previous = '';

  // Only parse numeric fields. Never execute the remote script.
  function rows(source) {
    function group(key) {
      const block = source.match(new RegExp('\\b'+key+'\\s*:\\s*\\{([^{}]*)\\}'))?.[1];
      if (!block) throw Error(key);
      return field => {
        const raw = block.match(new RegExp('\\b'+field+'\\s*:\\s*(\\d+(?:\\.\\d+)?)\\s*(?:,|$)'))?.[1];
        if (!raw || Number(raw)>100) throw Error(field);
        return Number(raw);
      };
    }
    const base = group('base'), result = [];
    // Office loans have one discount, independent of electronic contract status.
    if (/\boffice\s*:/.test(source)) {
      const add = group('office');
      for (const k of ['n','s']) for (const m of [6,12]) {
        let rate = '확인 중';
        try {
          const amount = base(k+'cofix') + add(k+m) - base('primeOffice');
          if (amount >= 0 && amount <= 100) rate = amount.toFixed(2)+'%';
        } catch { /* An unpublished office rate must not hide the other products. */ }
        result.push(['오피스텔 담보', (k==='n'?'신규':'신잔액')+' 코픽스 '+m+'개월', rate]);
      }
    }
    for (const [id,name] of Object.entries({mort:'주택담보',hf:'HF 전세',hug:'HUG 전세',sgi:'SGI 전세'})) {
      const add = group(id);
      function item(label,key,margin) {
        const sum = base(key) + add(margin);
        const price = field => {
          const n = sum - base(field);
          if (n < 0 || n > 100) throw Error(field);
          return n.toFixed(2)+'%';
        };
        result.push([name,label,price('primeOn'),price('primeOff')]);
      }
      if (id==='mort') {
        item('금융채 5년 혼합형','mor5','m5');
        let variable = 'm5v';
        try { add(variable); } catch { variable = 'm5'; }
        item('금융채 5년 변동형','mor5',variable);
      } else item('금융채 2년 고정형','mor2','m2');
      for (const k of ['n','s']) for (const m of [6,12])
        item((k==='n'?'신규':'신잔액')+' 코픽스 '+m+'개월',k+'cofix',k+m);
    }
    return result;
  }

  const speed = 46;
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
    animation.currentTime = ((ms % period) + period) % period;
  }
  function release() {
    clearTimeout(resumeTimer);
    strip.classList.remove('holding');
    gesture = null;
  }
  button.onclick = () => {
    release();
    pause(!strip.classList.contains('paused'));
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
    if (animation) seek(animation.currentTime + (e.key==='ArrowRight'?1:-1)*120000/speed);
  });


  function fitTrack(){
    const width=track.firstElementChild?.getBoundingClientRect().width;
    if(width)track.style.animationDuration=width/speed+"s";
  }
  window.fitAptTicker=fitTrack;
  function render(data) {
    const signature = JSON.stringify(data);
    if (signature===previous) return;
    const list = document.createElement('div');
    for (const [name,label,on,off] of data) {
      const node = document.createElement('span');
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
      last = 0;
      release();
      previous = '';
      track.classList.remove('running');
      button.hidden = true;
      track.textContent = '금리를 불러오지 못했습니다. 잠시 후 다시 시도합니다.';
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  window.refreshAptRates = () => refresh(true);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  let poll;
  window.setRateDisplay=(visible,link)=>{
    strip.querySelector('.kb-link').hidden=!visible || !link;
    if(visible===!strip.hidden)return;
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
      button.hidden=true;
      track.classList.remove('running');
      track.textContent='불러오는 중…';
    }
    requestAnimationFrame(syncScrollPadding);
  };
})();
