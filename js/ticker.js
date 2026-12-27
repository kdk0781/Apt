(() => {
  const strip = document.querySelector('.kb-strip');
  const view = strip.querySelector('.kb-window');
  const track = view.firstElementChild;
  const button = strip.querySelector('button');
  const url = new URL('script.js', strip.querySelector('a').href);
  const interval = 15 * 60 * 1000;
  let last = 0, busy = false, previous = '';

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
        item('금융채 5년 변동형','mor5','m5');
      } else item('금융채 2년 고정형','mor2','m2');
      for (const k of ['n','s']) for (const m of [6,12])
        item((k==='n'?'신규':'신잔액')+' 코픽스 '+m+'개월',k+'cofix',k+m);
    }
    return result;
  }

  function pause(value) {
    strip.classList.toggle('paused',value);
    if (!value) view.scrollLeft = 0;
    view.tabIndex = value ? 0 : -1;
    button.textContent = value ? '▶' : 'Ⅱ';
    button.setAttribute('aria-label',value?'금리 흐름 재생':'금리 흐름 일시정지');
  }
  pause(matchMedia('(prefers-reduced-motion: reduce)').matches);
  button.onclick = () => pause(!strip.classList.contains('paused'));

  function render(data) {
    const signature = JSON.stringify(data);
    if (signature===previous) return;
    const list = document.createElement('div');
    for (const [name,label,on,off] of data) {
      const node = document.createElement('span');
      node.innerHTML = '<b>'+name+'</b>'+label+' · 전자계약 O <strong>'+on+'</strong> X <strong>'+off+'</strong>';
      list.append(node);
    }
    const copy = list.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    track.replaceChildren(list,copy);
    button.hidden = false;
    track.style.animationDuration = list.getBoundingClientRect().width/46+'s';
    track.classList.add('running');
    previous = signature;
  }

  async function refresh() {
    strip.classList.toggle('sleep',document.hidden);
    if (document.hidden || busy || Date.now()-last < interval) return;
    busy = true;
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),9000);
    try {
      const response = await fetch(url,{cache:'no-cache',signal:controller.signal});
      if (!response.ok) throw Error(response.status);
      render(rows(await response.text()));
      last = Date.now();
    } catch {
      previous = '';
      track.classList.remove('running');
      button.hidden = true;
      track.textContent = '← 금리표에서 확인하세요';
    } finally {
      clearTimeout(timer);
      busy = false;
    }
  }
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  setInterval(refresh,60000);
  refresh();
})();
