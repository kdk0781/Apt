/* 아파트 시세표 v14.47
   IndexedDB CSV/가격 캐시 · HEAD 갱신 확인 · 상세 지연 렌더링
   전국/수도권 토큰 범위 · 기존 공유 및 관리자 데이터 호환
   정적 GitHub Pages: 인증/지역 범위는 앱 UI 제어이며 서버 접근 통제가 아님.
*/

const APP_VERSION = 'v14.47';
const ASSET_VERSION = APP_VERSION;
const appDir=new URL('./',location.href).pathname;
// Motion is scoped to this installation. Keep at most one effect per target.
const aptMotion=(()=>{
    const root=document.documentElement;
    const key='apt:motion:'+appDir;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const toggle=document.getElementById('motionSwitch');
    const running=new Map();
    const enabled=()=>root.dataset.motion==='on';
    const ease='cubic-bezier(.2,.75,.2,1)';
    function effect(node,frames,ms=210){
        if(!node?.animate||!enabled()||document.hidden)return;
        running.get(node)?.cancel();
        const a=node.animate(frames,{duration:ms,easing:ease});
        running.set(node,a);
        a.onfinish=a.oncancel=()=>{if(running.get(node)===a)running.delete(node);};
        return a;
    }
    function read(){try{return localStorage.getItem(key)!=='off';}catch{return true;}}
    let allowed=read();
    function sync(){
        const on=allowed&&!reduce.matches;
        root.dataset.motion=on?'on':'off';
        toggle.disabled=reduce.matches;
        toggle.setAttribute('aria-checked',String(on));
        toggle.querySelector('small').textContent=reduce.matches?'기기 동작 줄이기 적용 중':on?'켜짐':'꺼짐';
        if(!on){for(const a of running.values())a.cancel();running.clear();}
        window.dispatchEvent(new Event('apt-motion'));
    }
    toggle.onclick=()=>{
        allowed=!allowed;
        try{localStorage.setItem(key,allowed?'on':'off');}catch{showToast('이 화면에서만 설정을 적용합니다.');}
        sync();
    };
    if(reduce.addEventListener)reduce.addEventListener('change',sync);
    else reduce.addListener(sync);
    window.addEventListener('storage',e=>{if(e.key===key||!e.key){allowed=read();sync();}});
    sync();
    let elevated=false;
    const header=document.querySelector('.sticky-header');
    window.addEventListener('scroll',()=>{
        if(elevated===(scrollY>12))return;
        elevated=!elevated;
        header.classList.toggle('elevated',elevated);
    },{passive:true});
    function accordion(item,open){
        const panel=item.querySelector('.accordion-content');
        const h=panel.getBoundingClientRect().height;
        running.get(panel)?.cancel();
        panel.style.display='';
        item.classList.toggle('active',open);
        item.querySelector('.accordion-btn')?.setAttribute('aria-expanded',String(open));
        if(!enabled()||!panel.animate||document.hidden)return;
        if(!open)panel.style.display='block';
        const frame=height=>({height:height+'px',overflow:'hidden',opacity:height?1:0});
        const a=effect(panel,[frame(h),frame(open?panel.scrollHeight:0)],open?245:185);
        if(!open){
            if(!a){panel.style.display='';return;}
            const finish=()=>{
                if(!running.has(panel)||running.get(panel)===a)panel.style.display='';
            };
            a.finished.then(finish,finish);
            setTimeout(finish,280);
        }
    }
    // Recreated favorite tabs need their old position captured before filtering.
    document.addEventListener('click',e=>{
        if(!enabled())return;
        const tab=e.target.closest('.region-chip,.saved-tab');
        if(!tab)return;
        const nav=tab.parentElement,selector='[aria-pressed=true]';
        const prior=nav.querySelector(selector);
        if(!prior||prior===tab)return;
        const start=prior.getBoundingClientRect();
        requestAnimationFrame(()=>{
            const next=nav.querySelector(selector);
            if(!next||!next.offsetWidth||!enabled())return;
            const end=next.getBoundingClientRect();
            const ghost=document.createElement('span');
            ghost.className='apt-tab-glide';
            ghost.setAttribute('aria-hidden','true');
            Object.assign(ghost.style,{left:end.left+'px',top:end.top+'px',width:end.width+'px',height:end.height+'px'});
            (nav.closest('dialog')||document.body).append(ghost);
            const dx=start.left-end.left;
            const a=effect(ghost,[{transform:'translateX('+dx+'px) scaleX('+start.width/end.width+')',opacity:.32},{transform:'none',opacity:0}],215);
            if(a)a.finished.then(()=>ghost.remove(),()=>ghost.remove());else ghost.remove();
        });
    },true);
    function close(sheet){
        if(!sheet.open||sheet.dataset.leaving)return;
        if(sheet.id==='appLayoutDialog')window.saveAptTicker?.();
        const a=effect(sheet,[{transform:'translateY(0)'},{transform:'translateY(100%)'}],170);
        if(!a){sheet.close();return;}
        sheet.dataset.leaving='1';
        a.finished.catch(()=>{}).then(()=>{
            delete sheet.dataset.leaving;
            if(sheet.open)sheet.close();
        });
    }
    function enter(el){effect(el,[{opacity:.65},{opacity:1}],140);}
    function reload(btn){
        btn.setAttribute('aria-checked',String(btn.getAttribute('aria-checked')!=='true'));
        if(enabled())setTimeout(()=>location.reload(),220);
        else location.reload();
    }
    // Track only the cards in view. A weekly comparison badge is not a live price change.
    function snapshot(){
        if(!enabled())return;
        const old=new Map();
        const top=header.getBoundingClientRect().bottom;
        const cards=document.getElementById('listBody').getElementsByClassName('group-item');
        let lo=0,hi=cards.length;
        while(lo<hi){
            const mid=(lo+hi)>>1;
            if(cards[mid].getBoundingClientRect().bottom<=top)lo=mid+1;else hi=mid;
        }
        for(let i=lo;i<cards.length&&cards[i].getBoundingClientRect().top<innerHeight;i++){
            const group=filteredGroups[cards[i].dataset.groupIndex];
            if(group)old.set(group.favoriteKey,group);
        }
        return old;
    }
    function flash(node,from,to){
        if(!node||!from||!to||from===to)return;
        const r=node.getBoundingClientRect();
        if(r.bottom<=header.getBoundingClientRect().bottom||r.top>=innerHeight)return;
        const color=to>from?'rgba(239,68,68,.34)':'rgba(59,130,246,.35)';
        effect(node,[{backgroundColor:color},{backgroundColor:getComputedStyle(node).backgroundColor}],1200);
    }
    function prices(old){
        if(!old?.size||!enabled())return;
        for(const [key,prev] of old){
            const index=filteredGroups.findIndex(g=>g.favoriteKey===key);
            if(index<0||index>=loadedCount)continue;
            const el=document.querySelector('#listBody [data-group-index="'+index+'"]');
            if(!el)continue;
            const g=filteredGroups[index];
            const low=g.minPrice-prev.minPrice,high=g.maxPrice-prev.maxPrice;
            if(low*high>=0){
                const price=el.querySelector('.price-range-badge');
                if(low)flash(price,prev.minPrice,g.minPrice);else flash(price,prev.maxPrice,g.maxPrice);
            }
            if(!el.classList.contains('active'))continue;
            const rows=new Map(prev.rows.map(row=>[buildPriceKey(row),row]));
            el.querySelectorAll('.inner-row').forEach((line,i)=>{
                const row=g.rows[i],before=row&&rows.get(buildPriceKey(row));
                if(!before)return;
                const fields=['하한가Raw','일반가Raw','상한가Raw'];
                line.querySelectorAll('.price-val').forEach((node,j)=>flash(node,before[fields[j]],row[fields[j]]));
            });
        }
    }
    return {enabled,effect,accordion,enter,close,reload,snapshot,prices};
})();

const CAPITAL_REGIONS = new Set(['서울특별시','경기도','인천광역시','서울','경기','인천']);
const CAPITAL_CHIPS = ['서울특별시','경기도','인천광역시'];
const capitalRegionKey = sido => ({서울:'서울특별시',경기:'경기도',인천:'인천광역시'}[sido] || sido);
const scopeName = scope => scope === 'capital' ? '수도권' : '전국';
const originalScope = () => window._shareScope === 'capital' ? 'capital' : 'nationwide';
// 기본 주소로 설치한 앱은 공유 링크 수신자와 별도로 조회 범위를 저장한다.
let directInstall=false;
const hasScopeControl=()=>directInstall || !!window._isShareRecipient;
let sharedView='nationwide';
const recipientScope=()=>originalScope()==='capital'?'capital':sharedView;
const getScope=()=>(grant&&adminViewScope) || recipientScope();
function generalViewStorage(){return isPWAInstalled()?localStorage:sessionStorage;}
function restoreSharedView(){
    if(originalScope()!=='nationwide')return;
    try{
        if(window._isDeputy){
            if(localStorage.getItem(window._deputyViewKey)==='capital')sharedView='capital';
        }else{
            const pref=readSlot(generalViewStorage(),'apt-general-view:'+appDir);
            if(pref?.exp===window._shareExp && pref.view==='capital')sharedView='capital';
        }
    }catch{}
}
const allowedRegion = sido => getScope() !== 'capital' || CAPITAL_REGIONS.has(sido);

// Previously authenticated devices revalidate GitHub approval on launch.
const ADMIN_PASSPHRASE='관리자', ADMIN_PASSPHRASE_OFF='관리자해제', ADMIN_PW_CHANGE='비밀번호변경';
const DEPUTY_MAX_DAYS = 180;
const DEPUTY_MAX_MS = DEPUTY_MAX_DAYS*86400000;
let grant=null;
const deviceSlot='apt-device:'+appDir;
// A view preference is local UI state, and never grants administrator access.
const adminViewSlot=deviceSlot+':view41';
let adminViewScope;
const validAdminView=value=>value==='capital'||value==='nationwide';
function migrateAdminView(id){
    if(grant)return;
    try{
        const stored=localStorage.getItem(adminViewSlot);
        if(validAdminView(stored)){adminViewScope=stored;return;}
        // Adopt the selected view from a pre-v14.41 installation before approval can be cleared.
        for(const [store,key] of [[sessionStorage,adminTab],[localStorage,rememberSlot]]){
            const prior=readSlot(store,key);
            if(prior?.id===id&&validAdminView(prior.viewScope)){
                adminViewScope=prior.viewScope;
                localStorage.setItem(adminViewSlot,adminViewScope);
                return;
            }
        }
    }catch{}
}
function saveAdminView(scope){
    if(!validAdminView(scope))throw Error('scope');
    localStorage.setItem(adminViewSlot,scope);
    adminViewScope=scope;
}
function resetAdminView(){
    localStorage.removeItem(adminViewSlot);
    adminViewScope=undefined;
}
const adminHex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
function deviceKey(){
    let key=localStorage.getItem(deviceSlot);
    if(!key||!/^[a-f0-9]{64}$/.test(key)){
        key=adminHex(crypto.getRandomValues(new Uint8Array(32)));
        localStorage.setItem(deviceSlot,key);
    }
    return key;
}
async function deviceId(){
    return adminHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(deviceKey())));
}
function isAdmin(){ return !!grant && Date.now()<grant.until; }
// GitHub Pages UI permissions. No PIN, private key or device ID is sent to GitHub.
const pinSlot=deviceSlot+':pin-v1';
const attemptSlot=deviceSlot+':attempts';
async function pinDigest(pin,salt){
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
    return adminHex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',
        salt:enc.encode(salt),iterations:600000},key,256));
}
function denied(message){return Object.assign(Error(message),{status:403});}
// Device policy precedes every entry point, including shared snapshots.
const policySlot=deviceSlot+':access40';
let deviceLocked=false,deviceStarted=false,policyRequest=null,gateWatching=false;
function deviceDecision(config,id){
    const map=config?.devices;
    if(!map||typeof map!=='object'||Array.isArray(map))return 'unknown';
    const value=Object.hasOwn(map,id)?map[id]:false;
    if(value==='blocked')return 'blocked';
    if(typeof value!=='boolean'||typeof config.adminEnabled!=='boolean'||
        !Number.isSafeInteger(config.adminVersion)||config.adminVersion<1)return 'unknown';
    return value===true&&config.adminEnabled?'admin':'ordinary';
}
function gateScreen(blocked){
    const main=document.createElement('main');
    main.id='deviceGate';
    if(blocked)main.dataset.blocked='1';
    main.innerHTML='<section role="status"><img width="52" height="52" src="ico/map192.png" alt=""><strong>아파트 시세표 · '+APP_VERSION+'</strong><h1></h1><p></p><button type="button">다시 확인</button></section>';
    main.querySelector('h1').textContent=blocked?'이 기기의 이용이 제한되었습니다':'기기 상태를 확인할 수 없습니다';
    main.querySelector('p').textContent=blocked?'관리자에게 기기 승인을 문의하세요. 이용 제한이 해제되면 다시 확인해 주세요.':'인터넷 연결과 기기 설정을 확인한 뒤 다시 시도해 주세요.';
    const retry=main.querySelector('button');
    retry.onclick=async()=>{
        retry.disabled=true;
        retry.textContent='확인 중…';
        try{await refreshPolicy();}finally{retry.disabled=false;retry.textContent='다시 확인';}
    };
    document.body.replaceChildren(main);
    document.title='기기 확인 · 아파트 시세표';
    retry.focus({preventScroll:true});
}
function lockDevice(){
    if(deviceLocked)return;
    deviceLocked=true;
    window.saveAptTicker?.();
    grant=null;
    try{sessionStorage.removeItem(adminTab);localStorage.removeItem(rememberSlot);}catch{}
    if(deviceStarted){
        // A fresh document stops pending UI work, rate updates and result rendering.
        document.documentElement.style.visibility='hidden';
        document.body.inert=true;
        document.querySelectorAll('dialog[open]').forEach(d=>d.close());
        location.reload();
    }
}
window.addEventListener('storage',e=>{
    if(e.key===policySlot&&e.newValue==='blocked')lockDevice();
    else if(e.key===policySlot&&deviceLocked&&e.newValue==='allowed')void refreshPolicy();
});
async function fetchDevicePolicy(){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8000);
    try{
        const id=await deviceId();
        migrateAdminView(id);
        const res=await fetch('admin.json?t='+Date.now(),{cache:'no-store',credentials:'omit',
            signal:ctrl.signal,referrerPolicy:'no-referrer',redirect:'error'});
        if(!res.ok)throw Error();
        const config=await res.json(),decision=deviceDecision(config,id);
        if(id!==await deviceId()||decision==='unknown')throw Error();
        const blocked=decision==='blocked';
        if(blocked)lockDeviceAfterSave();
        else{
            localStorage.setItem(policySlot,'allowed');
            if(decision==='ordinary'){
                localStorage.removeItem(rememberSlot);
                sessionStorage.removeItem(adminTab);
            }
        }
        return {id,config,decision};
    }catch{
        let known;
        try{known=localStorage.getItem(policySlot);}catch{}
        return {decision:known==='blocked'?'blocked':known==='allowed'?'offline':'unknown'};
    }finally{clearTimeout(timer);}
}
function lockDeviceAfterSave(){
    try{localStorage.setItem(policySlot,'blocked');}catch{}
    lockDevice();
}
function devicePolicy(){
    if(!policyRequest)policyRequest=fetchDevicePolicy().finally(()=>{policyRequest=null;});
    return policyRequest;
}
async function readPolicy(id,snapshot){
    const policy=snapshot||await devicePolicy();
    if(deviceLocked||policy.decision==='blocked')throw denied('이 기기의 이용이 제한되었습니다.');
    if(!policy.config||id!==policy.id)throw Object.assign(denied('admin.json 확인 실패. 인터넷 연결과 GitHub 배포를 확인하세요.'),{temporary:true});
    const {config}=policy;
    if(config?.adminEnabled!==true)throw denied('관리자 접속이 중지되었습니다.');
    if(!Number.isSafeInteger(config.adminVersion)||config.adminVersion<1)throw denied('adminVersion 값을 확인하세요.');
    if(config.devices?.[id]!==true)throw denied('미승인 또는 차단된 기기입니다. 기기 ID를 확인하세요.');
    return config.adminVersion;
}
async function adminRequest(op,{pin,next}={}){
    const active=grant;
    const id=await deviceId();
    const version=await readPolicy(id);
    const raw=localStorage.getItem(pinSlot);
    if(op!=='login'&&(!active||(op!=='check'&&!isAdmin())||active!==grant||active.id!==id||active.version!==version||active.record!==raw))
        throw denied('인증이 변경되었습니다. 다시 로그인하세요.');
    if(op==='check')return;
    const tries=JSON.parse(localStorage.getItem(attemptSlot)||'{}');
    if(tries.until>Date.now())throw Error('잠시 후 다시 시도하세요.');
    const record=raw?JSON.parse(raw):{salt:'apt-start-14',hash:'233747b289509c8e0ff244627988e4dcf2c63d6091409e8855468cf59dd533d0'};
    if(await pinDigest(pin,record.salt)!==record.hash){
        const count=(tries.count||0)+1;
        localStorage.setItem(attemptSlot,JSON.stringify(count>=3?{count:0,until:Date.now()+30000}:{count}));
        throw Error(count>=3?'3회 오류로 30초간 대기합니다.':'비밀번호가 일치하지 않습니다.');
    }
    let stored=raw;
    if(op==='change'||!raw){
        const salt=adminHex(crypto.getRandomValues(new Uint8Array(16)));
        stored=JSON.stringify({salt,hash:await pinDigest(op==='change'?next:pin,salt)});
    }
    if(active!==grant||raw!==localStorage.getItem(pinSlot)||!accessValid()||id!==await deviceId())
        throw denied('상태가 변경되었습니다. 다시 로그인하세요.');
    localStorage.removeItem(attemptSlot);
    if(stored!==raw)localStorage.setItem(pinSlot,stored);
    return {id,version,record:stored,until:Date.now()+1800000};
}
// Persist prior approval only. The device policy must still be fetched before every restore.
const rememberSlot=deviceSlot+':remember39';
function remembered(g){
    const {id,version}=g;
    return JSON.stringify({id,version,salt:JSON.parse(g.record).salt});
}
function saveTabGrant(){
    try{
        localStorage.setItem(rememberSlot,remembered(grant));
        sessionStorage.setItem(adminTab,JSON.stringify({...grant,remembered:true}));
    }catch{}
}
window.addEventListener('storage',e=>{
    if(!grant)return;
    if(!e.key||e.key===pinSlot||e.key===deviceSlot||(e.key===rememberSlot&&!e.newValue))
        revokeAdmin(true);
});
async function restoreTabGrant(snapshot){
    let marker;
    try{
        if(grant||window._isDeputy||!accessValid())return;
        marker=localStorage.getItem(rememberSlot);
        const tab=readSlot(sessionStorage,adminTab);
        const raw=localStorage.getItem(pinSlot);
        if(!raw)return;
        const oldTab=tab&&!tab.remembered&&tab.until>Date.now()&&tab.until<=Date.now()+1800000&&tab.record===raw;
        if(!marker&&!oldTab)return;
        const prior=marker?JSON.parse(marker):tab;
        const id=await deviceId();
        if(id!==prior.id||(marker&&prior.salt!==JSON.parse(raw).salt))throw denied('기기 인증 변경');
        const version=await readPolicy(id,snapshot);
        if(prior.version!==version)throw denied('관리자 버전 변경');
        if(grant||!accessValid()||id!==await deviceId()||raw!==localStorage.getItem(pinSlot)||
           marker!==localStorage.getItem(rememberSlot)||!navigator.onLine)return;
        migrateAdminView(id);
        grant={id,version,record:raw,until:Date.now()+1800000};
        saveTabGrant();
    }catch(e){
        if(!grant)try{
            sessionStorage.removeItem(adminTab);
            if(!e.temporary&&marker&&localStorage.getItem(rememberSlot)===marker)localStorage.removeItem(rememberSlot);
        }catch{}
    }
}
function setAdmin(keepApproval=false){
    const resetScope = getScope()!==recipientScope();
    try{
        sessionStorage.removeItem(adminTab);
        if(!keepApproval)localStorage.removeItem(rememberSlot);
    }catch{}
    document.querySelector('#appLayoutDialog[open]')?.close();
    if(document.querySelector('#shareModal.open'))document.getElementById('shareCloseBtn')?.click();
    grant=null;
    syncRates();
    if(!resetScope)syncFavoriteAccess();
    if(resetScope){
        document.getElementById('listBody')?.replaceChildren();
        location.reload();
    }
    document.getElementById('changePinModal')?.remove();
    document.getElementById('pushAdminPanel')?.remove();
    document.getElementById('todayPopup')?.remove();
}
function revokeAdmin(temporary=false){
    if(!grant)return;
    setAdmin(temporary);hideAdminBadge();rebindShareBtn();
    showToast(temporary?'관리자 연결을 확인할 때까지 권한을 잠급니다.':'관리자 인증이 해제되었습니다.');
}
async function checkAdmin(){
    const current=grant;
    if(!current)return false;
    try{
        if(!accessValid())throw Error();
        await adminRequest('check');
        if(current!==grant||!navigator.onLine||!accessValid())return false;
        current.until=Date.now()+1800000;
        return true;
    }catch(e){
        if(current===grant)revokeAdmin(!!e.temporary);
        return false;
    }
}
let policyReady=false,checkingPolicy=false;
async function refreshPolicy(){
    if(!gateWatching||checkingPolicy||document.hidden)return;
    checkingPolicy=true;
    try{
        if(grant){await checkAdmin();return;}
        const policy=await devicePolicy();
        if(!deviceStarted){
            if(policy.decision==='ordinary'||policy.decision==='admin')location.reload();
            else if(policy.decision==='blocked'&&!document.getElementById('deviceGate')?.dataset.blocked){
                gateScreen(true);
            }
            return;
        }
        if(deviceLocked||!policyReady||policy.decision!=='admin'||!localStorage.getItem(rememberSlot)||window._isDeputy||!accessValid())return;
        await restoreTabGrant(policy);
        if(grant){
            if(getScope()!==recipientScope()){location.reload();return;}
            syncRates();syncFavoriteAccess();showAdminBadge();rebindShareBtn();
            document.querySelector('#appLayoutDialog[open]')?.close();
        }
    }catch{}finally{checkingPolicy=false;}
}
setInterval(refreshPolicy,30000);
document.addEventListener('visibilitychange',refreshPolicy);
window.addEventListener('focus',refreshPolicy);
window.addEventListener('offline',()=>revokeAdmin(true));
window.addEventListener('online',refreshPolicy);
window.addEventListener('pageshow',e=>{if(e.persisted)void refreshPolicy();});

/* ════════════════════════════════════════════
   임시 공유 링크 만료 메시지 설정
   ────────────────────────────────────────────
   아래 텍스트를 수정하면 만료 페이지 문구가 바뀝니다.
════════════════════════════════════════════ */
const SHARE_EXPIRED_MSG = {
    icon:  '🔒',
    title: '링크가 만료되었습니다',
    desc:  '접속량이 많아 유효한 페이지가 아닙니다.',
    sub:   '담당자분께 링크를 다시 요청하세요.',
};

/* ════════════════════════════════════════════
   공유 토큰 암호화 설정
   ────────────────────────────────────────────
   SHARE_SECRET : 암복호화 비밀키 (자유롭게 변경 가능)
   SHARE_PARAM  : URL 파라미터명 (기본 'k' — 짧고 의미 없음)

   암호화 방식: XOR cipher + URL-safe Base64
   → base64 디코딩해도 XOR 없이 해독 불가
   → 토큰에서 만료 시각 추측 불가
════════════════════════════════════════════ */
const SHARE_SECRET = 'kdk_apt_2026_!@#'; // ← 원하는 값으로 변경
const SHARE_PARAM  = 'k';

/* ════════════════════════════════════════════
   투데이 방문자 카운터 설정
   ────────────────────────────────────────────
   FIREBASE_URL : Firebase Realtime Database URL
     예) 'https://my-project-default-rtdb.firebaseio.com'
     설정 방법: console.firebase.google.com → 프로젝트 생성
               → Realtime Database → 테스트 모드로 시작
               → 데이터베이스 URL 복사 후 아래 붙여넣기
   검색창에 "투데이" 입력 + Enter → 오늘 방문자 수 팝업
════════════════════════════════════════════ */
const FIREBASE_URL = 'https://counting-526f5-default-rtdb.asia-southeast1.firebasedatabase.app'; // Firebase Realtime Database URL
const COUNT_NS     = 'apt-map'; // Firebase 경로 prefix

/* ════════════════════════════════════════════
   Web Push 설정
   ────────────────────────────────────────────
   1. push-worker.js 를 Cloudflare Workers 에 배포
   2. KV Namespace 'SUBS' 생성 후 Worker에 바인딩
   3. 환경변수 설정 후 아래 PUSH_WORKER_URL 입력
════════════════════════════════════════════ */
const PUSH_WORKER_URL = ''; // ← Cloudflare Worker URL (예: https://push.yourname.workers.dev)
const PUSH_ADMIN_KEY  = ''; // ← ADMIN_KEY (Worker 환경변수와 동일한 값)

/* ════════════════════════════════════════════
   카카오톡/문자 공유용 메시지 템플릿
   ────────────────────────────────────────────
   복사 버튼 클릭 시 이 형식으로 클립보드에 저장됩니다.
   ${url} 자리에 단축 링크가 자동 삽입됩니다.
   ▶ 문구를 원하는 대로 수정하세요.
════════════════════════════════════════════ */
const SHARE_COPY_TEMPLATE = (url, scope) =>
`[KB 아파트 시세표 · ${scopeName(scope)}]
아래 링크를 클릭하면 주간 시세를 확인하실 수 있습니다.
유효 기간이 있는 임시 링크이며, 기간 만료 시 접속이 제한됩니다.
${url}`;

/* XOR 암호화 → URL-safe base64 */
function shareEncrypt(payload) {
    const key   = SHARE_SECRET;
    const bytes = Array.from(new TextEncoder().encode(JSON.stringify(payload)));
    const enc   = bytes.map((b, i) => b ^ key.charCodeAt(i % key.length));
    return btoa(String.fromCharCode(...enc))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/* URL-safe base64 → XOR 복호화 */
function shareDecrypt(token) {
    const key     = SHARE_SECRET;
    const b64     = token.replace(/-/g, '+').replace(/_/g, '/');
    const bytes   = Array.from(atob(b64), c => c.charCodeAt(0));
    const dec     = bytes.map((b, i) => b ^ key.charCodeAt(i % key.length));
    return JSON.parse(new TextDecoder().decode(new Uint8Array(dec)));
}

// Separate the installed app's original profile from link previews in browser tabs.

const installSlot='_shr_install:'+appDir;
const hadInstallation=(()=>{try{return !!localStorage.getItem(installSlot);}catch{return false;}})();
const pendingSlot='_apt_candidate:'+appDir;
const adminTab=deviceSlot+':active';
const tabSlot='_apt_profile:'+appDir;
const readSlot=(store,key)=>JSON.parse(store.getItem(key)||'null');
function pinInstallation(profile){
    if(localStorage.getItem(installSlot)===null)
        localStorage.setItem(installSlot,JSON.stringify(profile));
    localStorage.removeItem(pendingSlot);
}
function rememberProfile(profile,installable){
    try{
        sessionStorage.setItem(tabSlot,JSON.stringify(profile));
        if(isPWAInstalled())pinInstallation(profile);
        else if(installable){
            // Fallback for browsers without an appinstalled event.
            if(!localStorage.getItem(installSlot))localStorage.setItem(pendingSlot,JSON.stringify(profile));
            window.addEventListener('appinstalled',()=>{try{pinInstallation(profile);}catch{}},{once:true});
        }
    }catch{}
}
function ordinaryProfile(profile) {
    if(!profile?.t || profile.direct || profile.blocked)return null;
    try{
        const data=shareDecrypt(profile.t);
        if(!data || data.deputy || data.destroyOnInstall || !Number.isFinite(data.exp)
            || ![undefined,'capital','nationwide'].includes(data.scope)
            || ['deputy','allowPwa','includeFavs','showRates','smart','destroyOnInstall'].some(k=>data[k]!==undefined && typeof data[k]!=='boolean'))return null;
        return data;
    }catch{return null;}
}
// Installation handoff accepts legitimate deputy invitations too; ordinary renewal remains separate.
function installableProfile(profile){
    const ordinary=ordinaryProfile(profile);
    if(ordinary)return ordinary.allowPwa&&ordinary.exp>Date.now()?ordinary:null;
    if(!profile?.t||profile.direct||profile.blocked)return null;
    try{
        const data=shareDecrypt(profile.t);
        if(data?.deputy!==true||!Number.isFinite(data.exp)||
           ![undefined,'capital','nationwide'].includes(data.scope)||
           ['allowPwa','includeFavs','showRates','smart','destroyOnInstall'].some(k=>data[k]!==undefined&&typeof data[k]!=='boolean'))return null;
        return {...data,allowPwa:true,includeFavs:true,showRates:true,smart:true};
    }catch{return null;}
}
function expiredOrdinary(profile){
    const data=ordinaryProfile(profile);
    return !!data && data.exp<=Date.now();
}
function renewedProfile(old,token){
    if(!token||!expiredOrdinary(old))return null;
    const replacement={t:token,u:originalInvite()};
    const data=ordinaryProfile(replacement);
    return data && data.exp>Date.now()?replacement:null;
}
// A browser tab can also receive the invitation for an already open standalone app.
function followRenewal(){
    if(!isPWAInstalled() || window._isDeputy ||
       !(window._expiredInstallation || (window._isShareRecipient && window._shareExp<=Date.now())))return;
    try{
        const saved=readSlot(localStorage,installSlot);
        const data=ordinaryProfile(saved);
        if(data?.allowPwa && data.exp>Date.now())location.replace(appDir);
    }catch{}
}
window.addEventListener('storage',e=>{if(e.key===installSlot)followRenewal();});
window.addEventListener('pageshow',followRenewal);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)followRenewal();});
// Keep only the invitation parameter when handing off to the installed app.
function appLink(token){
    const target=new URL(appDir,location.origin);
    target.searchParams.set(SHARE_PARAM,token);
    return target.href;
}
// The layout hint belongs to the installation link only. The original invitation
// remains authoritative for all permissions and for later forwarding.
const layoutKey='apt-layout:'+appDir;
const layoutParam='aptLayout';
const layoutNames={A:'기본형',B:'간편형',C:'금리형'};
const kakaoBrowser=/KAKAOTALK/i.test(navigator.userAgent);
let installHint=null, isolatedLaunch=false;
function readLayoutHint(url,token){
    const hints=url.searchParams.getAll(layoutParam);
    if(url.searchParams.getAll(SHARE_PARAM).length!==1 ||
       url.searchParams.get(SHARE_PARAM)!==token || hints.length!==1 ||
       !['A','B','C'].includes(hints[0]))return null;
    const data=installableProfile({t:token});
    if(!data)return null;
    return hints[0]==='C'&&data.showRates===false?'A':hints[0];
}
function originalInvite(){
    const url=new URL(location.href);
    if(!url.searchParams.has(layoutParam))return url.href;
    url.searchParams.delete(layoutParam);
    return url.href;
}
function layoutInvite(token,style){
    const url=new URL(appLink(token));
    url.searchParams.set(layoutParam,style);
    const value=readLayoutHint(url,token);
    if(!value)return null;
    url.searchParams.set(layoutParam,value);
    return url.href;
}
function offerKakaoLink(token,style){
    if(!token||isPWAInstalled()||!kakaoBrowser)return;
    const url=layoutInvite(token,style);
    if(!url)return;
    // The Kakao browser's own "open externally" action can also use this URL.
    try{history.replaceState(history.state,'',url);}catch{}
    const old=document.querySelector('.invite-help');
    if(old?.dataset.layout===style)return;
    old?.remove();
    const banner=document.createElement('aside');
    banner.className='invite-help';
    banner.dataset.layout=style;
    const name=layoutNames[style];
    banner.innerHTML='<strong></strong><p></p><div><button type="button">설치 링크 복사</button><button type="button">닫기</button></div>';
    banner.querySelector('strong').textContent=name+'으로 설치하기';
    const android=/Android/i.test(navigator.userAgent)&&location.protocol==='https:';
    banner.querySelector('p').textContent=(android?'외부 브라우저에서 열고 홈 화면에 추가하세요.':'설치 링크를 복사해 Safari에서 열고 홈 화면에 추가하세요.')+
        ' 이미 설치한 앱은 기존 디자인을 유지합니다. 만료된 앱은 링크를 복사하고 앱을 다시 열어 주세요.';
    const row=banner.querySelector('div');
    const [copy,close]=row.querySelectorAll('button');
    if(android){
        const open=document.createElement('a');
        open.textContent='외부 브라우저 열기';
        open.href='intent://'+url.slice(8)+'#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url='+encodeURIComponent(url)+';end';
        row.prepend(open);
    }
    copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(url);copy.textContent='복사 완료';}
        catch{
            let field=banner.querySelector('input');
            if(!field){
                field=document.createElement('input');
                field.readOnly=true;field.value=url;field.setAttribute('aria-label','디자인이 포함된 설치 링크');
                banner.append(field);
            }
            field.focus();field.select();copy.textContent='직접 복사';
        }
    };
    const guide=document.createElement('button');guide.type='button';guide.textContent='그림으로 설치 방법';
    guide.onclick=()=>openInstallGuide();row.insertBefore(guide,close);
    close.onclick=()=>banner.remove();
    document.body.prepend(banner);
}

// A separate home-screen storage partition may have neither an invitation nor
// a design. Accept a user-pasted installation link only before the first pin.
function recoverIsolatedLaunch(){
    return new Promise(resolve=>{
        const dialog=document.createElement('dialog');
        dialog.className='mobile-ui install-recovery';
        dialog.setAttribute('aria-labelledby','installTitle');
        dialog.innerHTML=`<form><h2 id="installTitle">설치 링크가 있나요?</h2>
          <p>브라우저의 설치 정보를 찾지 못했습니다. 카카오톡에서 ‘설치 링크 복사’를 누른 뒤 여기에 붙여넣으면 선택한 화면과 공유 설정을 가져옵니다.</p>
          <input aria-label="설치 링크" type="text" inputmode="url" autocomplete="off" placeholder="설치 링크 붙여넣기">
          <p role="status"></p><button class="layout-go" type="submit">설치 설정 가져오기</button>
          <button type="button">공유 링크 없이 기본 주소로 시작</button></form>`;
        document.body.append(dialog);
        dialog.oncancel=e=>e.preventDefault();
        dialog.querySelector('[type=button]').onclick=()=>{
            rememberProfile({direct:true},true);
            dialog.close();dialog.remove();resolve();
        };
        dialog.querySelector('form').onsubmit=e=>{
            e.preventDefault();
            try{
                const raw=dialog.querySelector('input').value.trim();
                if(!raw||raw.length>8192||/\s/.test(raw))throw Error();
                const url=new URL(raw),token=url.searchParams.get(SHARE_PARAM);
                if(url.origin!==location.origin||url.username||url.password||
                   ![appDir,appDir+'index.html'].includes(url.pathname)||!token||
                   url.searchParams.getAll(SHARE_PARAM).length!==1)throw Error();
                if(!installableProfile({t:token}))throw Error();
                const hint=readLayoutHint(url,token);
                if(localStorage.getItem(installSlot))return location.replace(appDir);
                location.replace(hint?layoutInvite(token,hint):appLink(token));
            }catch{dialog.querySelector('[role=status]').textContent='유효한 설치 허용 공유 링크를 붙여넣어 주세요.';}
        };
        dialog.showModal();
    });
}
function renewalLinks(value){
    const found=new Map();
    let webOnly=false;
    if(typeof value==='string'&&value.length<=65536){
        for(const match of value.matchAll(/https?:\/\/[^\s<>"'\u200b\ufeff]+/gi)){
            try{
                const raw=match[0].replace(/[.,!?;:，。…！？」』〉》)\]}]+$/u,'');
                if(raw.length>8192)continue;
                const u=new URL(raw);
                if(u.origin!==location.origin||u.username||u.password||
                   ![appDir,appDir+'index.html'].includes(u.pathname)||
                   u.searchParams.getAll(SHARE_PARAM).length!==1)continue;
                const token=u.searchParams.get(SHARE_PARAM),data=ordinaryProfile({t:token});
                if(!data||data.exp<=Date.now())continue;
                if(!data.allowPwa){webOnly=true;continue;}
                found.set(token,data);
            }catch{}
        }
    }
    return {found,webOnly};
}
function renewalEligible(){
    try{
        return isPWAInstalled() && window._accessExpired && !window._isDeputy && !isAdmin()
            && !(readSlot(sessionStorage,adminTab)?.until>Date.now())
            && expiredOrdinary(readSlot(localStorage,installSlot));
    }catch{return false;}
}
function addRenewalForm(container){
    if(!renewalEligible())return;
    container.querySelector('.sep-desc').textContent='새 공유 메시지 전체 또는 링크를 복사한 뒤 앱을 다시 열어 주세요.';
    container.querySelector('.sep-sub').textContent='클립보드 읽기가 허용되면 자동으로 갱신합니다.';
    const form=document.createElement('form');
    form.className='invite-renew';
    form.innerHTML=`
        <button type="button">복사한 링크로 자동 갱신</button>
        <p role="status" aria-live="polite"></p>
        <label>또는 직접 입력<textarea rows="3" autocomplete="off" spellcheck="false" placeholder="공유 메시지 전체 또는 링크 붙여넣기"></textarea></label>
        <button type="submit">이용 기간과 권한 갱신</button>`;
    const button=form.querySelector('button'),field=form.querySelector('textarea'),message=form.querySelector('p');
    let reading=false,leaving=false;
    const active=()=>form.isConnected && !leaving && renewalEligible();
    const choices=document.createElement('div');
    choices.className='invite-options';
    message.after(choices);
    function reset(){choices.replaceChildren();message.textContent='';}
    field.oninput=reset;
    function use(token){
        if(!active())return;
        const data=ordinaryProfile({t:token});
        if(!data?.allowPwa||data.exp<=Date.now()){
            message.textContent='사용 기간이 지난 링크입니다. 새 링크를 확인해 주세요.';return;
        }
        location.replace(appLink(token));leaving=true;
    }
    function apply(value){
        if(!active())return;
        reset();
        const {found,webOnly}=renewalLinks(value);
        if(!found.size){
            message.textContent=webOnly?'앱 설치가 허용된 링크를 받아 주세요.':'유효한 새 일반 공유 링크가 없습니다. 메시지 전체 또는 링크를 붙여넣어 주세요.';
            return;
        }
        if(found.size===1)return use(found.keys().next().value);
        message.textContent='갱신할 링크를 선택해 주세요. 메시지에 나온 순서입니다.';
        let i=0;
        for(const [token,data] of found){
            const btn=document.createElement('button');
            btn.type='button';
            btn.textContent=[++i+'. '+scopeName(data.scope),new Date(data.exp).toLocaleString('ko-KR')+' 만료',
                data.smart===false?'기본 검색':'스마트 검색',data.includeFavs?'즐겨찾기 허용':'즐겨찾기 꺼짐',
                data.showRates===false?'금리 꺼짐':'금리 표시'].join(' · ');
            btn.onclick=()=>use(token);choices.append(btn);
        }
    }
    async function readLink(auto){
        if(reading || !active() || document.hidden || !document.hasFocus() || (auto && (field.value||choices.childElementCount)))return;
        reading=true;
        try{
            if(auto){
                // 자동 시도에서는 권한 팝업을 띄우지 않는다.
                const permission=await navigator.permissions.query({name:'clipboard-read'});
                if(permission.state!=='granted' || !active() || document.hidden || !document.hasFocus() || field.value)return;
            }
            button.disabled=true;
            const text=await navigator.clipboard.readText();
            if(!document.hidden && (!auto || !field.value))apply(text);
        }catch{
            if(!auto)message.textContent='클립보드를 읽을 수 없습니다. 아래에 메시지 또는 링크를 직접 붙여넣어 주세요.';
        }finally{reading=false;button.disabled=false;}
    }
    button.onclick=()=>readLink(false);
    form.onsubmit=e=>{e.preventDefault();apply(field.value);};
    container.append(form);
    let attempted=false;
    function resume(){
        if(document.hidden){attempted=false;return;}
        if(!attempted && document.hasFocus()){
            attempted=true;
            void readLink(true);
        }
    }
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('focus',resume);
    window.addEventListener('pageshow',resume);
    resume();
}
function checkShareLink() {
    const incoming=new URLSearchParams(location.search).get(SHARE_PARAM);
    const launchURL=new URL(location.href);
    const standalone=isPWAInstalled();
    let saved,tab,candidate,adminActive=false;
    try{
        saved=readSlot(localStorage,installSlot);
        tab=readSlot(sessionStorage,tabSlot);
        adminActive=readSlot(sessionStorage,adminTab)?.until>Date.now();
        if(!tab && sessionStorage.getItem('_shr_t'))
            tab={t:sessionStorage.getItem('_shr_t'),u:sessionStorage.getItem('_shr_u')};
        if(standalone&&!saved)candidate=readSlot(localStorage,pendingSlot);
        if(!standalone&&!incoming&&!tab&&sessionStorage.getItem('_shr_blocked')){
            showExpiredAndBlock();return false;
        }
    }catch{
        if(standalone){showExpiredAndBlock();return false;}
    }
    let profile=standalone ? saved||candidate||tab : (tab?.t||adminActive?tab:null);
    window._expiredInstallation=standalone && expiredOrdinary(profile);
    const next=renewedProfile(profile,incoming);
    const replacement=renewedProfile(saved,incoming);
    // Keep installation restrictions intact. Browser-only links can open in a browser.
    if(replacement && ordinaryProfile(replacement).allowPwa && (!profile||next)){
        try{
            const latest=readSlot(localStorage,installSlot);
            if(latest?.t===saved.t && expiredOrdinary(latest)){
                localStorage.setItem(installSlot,JSON.stringify(replacement));
                if(standalone)profile=replacement;
            }else if(standalone)profile=latest;
        }catch{if(standalone){showExpiredAndBlock();return false;}}
    }
    if(next && (!standalone || (!saved && ordinaryProfile(next).allowPwa)))profile=next;
    if(standalone && next && !ordinaryProfile(next).allowPwa){
        showExpiredAndBlock();
        const msg=document.querySelector('.sep-sub');
        if(msg)msg.textContent='새 링크는 브라우저 전용입니다. 브라우저에서 열거나 앱 설치가 허용된 링크를 받아 주세요.';
        return false;
    }
    if(profile && expiredOrdinary(profile) && incoming && !next){
        showExpiredAndBlock();return false;
    }
    if(profile?.blocked || (profile&&!profile.direct&&!profile.t)){
        showExpiredAndBlock();return false;
    }
    const fromUrl=!profile && !!incoming;
    const token=profile?.t || (fromUrl?incoming:null);
    if(incoming&&!fromUrl)history.replaceState(null,'',location.pathname);
    if(!token){
        directInstall=standalone;
        if(directInstall){
            try{if(localStorage.getItem('apt-direct-view:'+appDir)==='capital')sharedView='capital';}catch{}
        }
        if(standalone&&!profile&&!hadInstallation&&supportsMobileRecovery()&&!initialRestore&&location.pathname===appDir+'index.html'){
            try{isolatedLaunch=!localStorage.getItem(layoutKey);}catch{}
        }
        if(!isolatedLaunch)rememberProfile({direct:true},true);
        return true;
    }
    const origUrl=fromUrl?originalInvite():profile.u;
    if(!hadInstallation&&token===incoming&&!adminActive&&initialRestore===null){
        installHint=readLayoutHint(launchURL,token);
    }
    if(fromUrl&&launchURL.searchParams.has(layoutParam)&&!kakaoBrowser){
        try{history.replaceState(history.state,'',origUrl);}catch{}
    }
    /* ── ⑤ XOR 복호화 + 만료 검증 ── */
    let isValid = false;
    let decoded = null;
    try {
        decoded = shareDecrypt(token);
        /* 부관리자(deputy=true) 토큰은 만료 무시 — 본인은 영구 사용 가능
           부관리자가 재발급한 하위 링크만 기간 제한 적용 */
        isValid = decoded && (decoded.scope === undefined || ['nationwide','capital'].includes(decoded.scope))
            && (decoded.deputy === true || (Number.isFinite(decoded.exp) && Date.now() < decoded.exp));
    } catch (_) {}

    if (isValid) {
        const isDeputy=decoded.deputy===true;
        const allowPwa=isDeputy||!!decoded.allowPwa;
        /* URL 정리 (최초 접속 시) */
        if (fromUrl && !allowPwa) {
            try { history.replaceState(null, '', location.pathname); } catch (_) {}
        }
        try{sessionStorage.removeItem('_shr_blocked');}catch{}
        if(standalone && (!allowPwa || (decoded.destroyOnInstall && !isDeputy))){
            showExpiredAndBlock();return false;
        }
        rememberProfile({t:token,u:origUrl},allowPwa);
        if (!allowPwa) {
            window.addEventListener('beforeinstallprompt', e => {
                e.preventDefault();
                e.stopImmediatePropagation();
            }, { capture: true });
            window._blockPWA = true; /* DOMContentLoaded에서 manifest 제거 */
        } else {
            /* PWA 허용: 설치 프롬프트 캡처 → 우리 안내 카드와 연동 */
            window.addEventListener('beforeinstallprompt', e => {
                e.preventDefault();
                window._deferredInstallPrompt = e;
            });
        }

        window._expiredInstallation=false;
        window._shareScope        = decoded.scope === 'capital' ? 'capital' : 'nationwide';
        window._shareOrigUrl      = origUrl;
        window._isShareRecipient  = true;
        window._shareShowRates = decoded.showRates !== false;
        window._shareSmart = decoded.smart !== false;
        window._shareIncludeFavs  = isDeputy||!!decoded.includeFavs;
        window._shareAllowPwa     = allowPwa;
        window._shareInstallRestricted = !!decoded.destroyOnInstall && !isDeputy;
        window._shareExp          = decoded.exp;
        window._isDeputy          = isDeputy;
        if(isDeputy){
            window._deputyViewKey='apt-deputy-view:'+appDir+':'+decoded.exp+':'+originalScope();
        }
        restoreSharedView();
        return true;
    }

    /* ── ⑥ 만료/위조: URL 난독화 + 이중 차단 플래그 + 만료 페이지 ──
       index.html 숨김 + 난독화 해시 → kdk0781.github.io/test/#3f7a9b2e */
    try {
        const _dir  = location.pathname.replace(/\/[^/]*$/, '/'); // /test/index.html → /test/
        const _rnd  = Math.random().toString(36).slice(2, 10)
                    + Math.random().toString(36).slice(2, 10);
        history.replaceState(null, '', _dir + '#' + _rnd);
    } catch (_) {}
    try {
        sessionStorage.setItem('_shr_blocked','1');
    } catch (_) {}

    showExpiredAndBlock();
    return false;
}

/* 만료 페이지 표시 (DOM 준비 여부 자동 감지) */
function showExpiredAndBlock() {
    document.getElementById('favBackup')?.close();
    window._accessExpired = true;
    document.querySelectorAll('dialog.mobile-ui[open]').forEach(d=>d.close());
    window.setRateDisplay?.(false,false);
    document.getElementById('csvUpdateBanner')?.remove();
    const render = () => {
        const splash = document.getElementById('splashOverlay');
        if (!splash) return;
        document.querySelector('.link-options[open]')?.close();
        splash.classList.remove('hide');
        splash.style.cssText = 'opacity:1;visibility:visible;display:flex;pointer-events:auto;z-index:20000';
        splash.innerHTML = `
            <div class="share-expired-page">
                <div class="sep-icon">${SHARE_EXPIRED_MSG.icon}</div>
                <h2 class="sep-title">${SHARE_EXPIRED_MSG.title}</h2>
                <p class="sep-desc">${SHARE_EXPIRED_MSG.desc}</p>
                <p class="sep-sub">${SHARE_EXPIRED_MSG.sub}</p>
            </div>`;
        addRenewalForm(splash.querySelector('.share-expired-page'));
    };
    /* DOM이 이미 로드됐으면 즉시 실행, 아니면 이벤트 대기 */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', render, { once: true });
    } else {
        render();
    }
}

// 공유 링크 만료 시 앱 실행 중단
// Restore URLs carry no profile. Strip the fragment before any profile is saved.
const restoreBase=location.origin+appDir+'#fav=';
let initialRestore=location.hash.startsWith('#fav=')?location.hash.slice(5):null;

let handoffOnly=false;
if(initialRestore!==null&&!isPWAInstalled()){
    try{handoffOnly=/KAKAOTALK/i.test(navigator.userAgent)||!sessionStorage.getItem(tabSlot);}catch{handoffOnly=true;}
}
const priceView=new URLSearchParams(location.search).has('result');
let _shareValid=false;
function checkExpiredOnReturn(){
    if(!document.hidden && isPWAInstalled() && !window._accessExpired && !isAdmin())accessValid();
}
document.addEventListener('visibilitychange',checkExpiredOnReturn);
window.addEventListener('pageshow',checkExpiredOnReturn);
function accessValid() {
    if (deviceLocked || !_shareValid || window._accessExpired) return false;
    if (window._isShareRecipient && !window._isDeputy && Date.now() >= window._shareExp) {
        showExpiredAndBlock();
        return false;
    }
    return true;
}

/* ── 전역 상태 ── */
let allGroups      = [];
let filteredGroups = [];
let activeRegion   = '전체';
let activeSort     = 'default';
let areaUnit       = 'sqm';
let loadedCount    = 0;
const LOAD_STEP    = 20;
let searchDebounceTimer = null, lastAppliedSearch = '';
let scrollObserver = null;

/* ── 즐겨찾기 상태 ── */
const FAV_KEY         = 'apt_map_favs';
let   favSet          = new Set();     // Set<string>  key = 지역|아파트
let   activeFavOnly   = false;         // 즐겨찾기만 보기 토글
let   activeFirstHome = false;         // 생애최초 LTV 모드

/* ── 최근 검색어 ── */
const RECENT_KEY      = 'apt_map_recent';
const RECENT_MAX      = 10;
let   recentSearches  = [];            // string[]

/* ── 면적 타입 suffix 매핑 ── */
const SUFFIX_MAP = {
    'T':'테라스','P':'펜트','C':'코너',
    'A':'타입A','B':'타입B','D':'타입D','E':'타입E',
};

/* ── 규제지역 (2025.10.16 기준) ── */
const ZONE_DATA = {
    투기지역: {
        '서울특별시': ['강남구','서초구','송파구','용산구'],
    },
    투기과열지구: {
        '서울특별시': [
            '강동구','강북구','강서구','관악구','광진구',
            '구로구','금천구','노원구','도봉구','동대문구',
            '동작구','마포구','서대문구','성동구','성북구',
            '양천구','영등포구','은평구','종로구','중구','중랑구',
        ],
        '경기도': [
            '과천시','광명시','의왕시','하남시',
            '분당구','수정구','중원구',
            '영통구','장안구','팔달구',
            '동안구','수지구','구리시','동탄구','기흥구'
        ],
    },
};

function getRegulationZone(sido, sgg) {
    sido = sido.trim(); sgg = sgg.trim();
    const a = ZONE_DATA.투기지역[sido] || [];
    if (a.some(g => sgg.includes(g))) return { zone:'A', label:'투기지역' };
    const b = ZONE_DATA.투기과열지구[sido] || [];
    if (b.some(g => sgg.includes(g))) return { zone:'B', label:'투기과열지구' };
    return { zone: null, label: '' };
}

/* ════════════════════════════════════════════
   대출 가능 한도 계산
   ────────────────────────────────────────────
   LTV 비율 (지역 규제 기준)
     투기지역 / 투기과열지구 (zone A·B) → 40%
     기타 지역                           → 70%

   정부 정책 한도 (일반가 기준)
     ≤ 15억                → 최대 6억
     15억 초과 ~ 25억 이하 → 최대 4억
     25억 초과             → 최대 2억

   최종 = min(LTV 계산액, 정책 한도)

   @param priceRaw  기준 가격 (만원)
   @param regZone   'A' | 'B' | null
   @param midRaw    정책 한도 판정용 일반가 (만원)
════════════════════════════════════════════ */
function getLoanLimit(priceRaw, regZone, midRaw, numeric=false, firstHome=activeFirstHome) {
    if (!priceRaw || priceRaw <= 0) return null;

    const isReg = regZone === 'A' || regZone === 'B';

    /* ── LTV 비율 결정 ──
       생애최초 모드 ON + 규제지역 → LTV 70% (일반은 40%)
       정책 한도(6억/4억/2억)는 생애최초도 동일하게 적용 */
    let ltvRate, ltvPct;
    if (firstHome && isReg) {
        ltvRate = 0.70;
        ltvPct  = 70;
    } else {
        ltvRate = isReg ? 0.40 : 0.70;
        ltvPct  = isReg ? 40   : 70;
    }

    /* LTV 계산 — 100만원 단위 절사 */
    const ltvAmt = Math.floor(priceRaw * ltvRate / 100) * 100;

    /* 정책 한도: 일반가(midRaw) 기준 — 생애최초도 동일 */
    const ref = midRaw || priceRaw;
    let policyLimit;
    if (ref <= 150000)      policyLimit = 60000;
    else if (ref <= 250000) policyLimit = 40000;
    else                    policyLimit = 20000;

    /* 두 기준 중 낮은 값 */
    const finalAmt   = Math.min(ltvAmt, policyLimit);
    if(numeric)return finalAmt;
    const isLtvLimit = finalAmt === ltvAmt && ltvAmt < policyLimit;

    function fmtAmt(man) {
        const eok  = Math.floor(man / 10000);
        const rest = man % 10000;
        if (eok > 0 && rest > 0)
            return `${eok}억 ${rest.toLocaleString('ko-KR')}만`;
        if (eok > 0)
            return `${eok}억`;
        return `${rest.toLocaleString('ko-KR')}만`;
    }

    const amtStr = fmtAmt(finalAmt);

    /* CSS 클래스 */
    let cls;
    if (firstHome && isReg) {
        cls = 'loan-first-home'; // 생애최초 규제지역 전용 색상
    } else if (isLtvLimit) {
        cls = isReg ? 'loan-ltv-reg' : 'loan-ltv-gen';
    } else {
        if (policyLimit === 60000)      cls = 'loan-pol-a';
        else if (policyLimit === 40000) cls = 'loan-pol-b';
        else                            cls = 'loan-pol-c';
    }

    return { amtStr, ltvPct, isLtvLimit, cls };
}
document.addEventListener('DOMContentLoaded', async () => {
    const policy=await devicePolicy();
    gateWatching=true;
    if(deviceLocked||policy.decision==='blocked'||policy.decision==='unknown'){
        gateScreen(deviceLocked||policy.decision==='blocked');
        return;
    }
    deviceStarted=true;
    if(initialRestore!==null)history.replaceState(null,'',location.pathname+location.search);
    if(priceView){
        window.addEventListener('hashchange',()=>location.reload());
        return showPriceView();
    }
    if(handoffOnly)return showBackupHandoff();
    _shareValid=checkShareLink();
    if (!accessValid()) return;
    if(isolatedLaunch)await recoverIsolatedLaunch();
    await restoreTabGrant(policy);
    if (!accessValid()) return;
    syncRates();
    if (window._isShareRecipient) {
        setInterval(accessValid, 1000);
        window.addEventListener('focus', accessValid);
    }

    /* 버전 표시 (배포 확인용) */
    for(const el of document.querySelectorAll('#splashVersion,#headerVersion'))el.textContent=APP_VERSION;

    if(isAdmin())showAdminBadge();
    else showSharedScope();

    /* ── 공유 수신자: PWA 관련 태그 전부 제거 ──
       토큰의 allowPwa=false 인 경우에만 적용.
       allowPwa=true 면 manifest를 그대로 두고 SW도 등록해 설치 가능하게 둠. */
    if (window._blockPWA) {
        document.querySelectorAll(
            'link[rel="manifest"], link[rel="apple-touch-icon"], ' +
            'meta[name="apple-mobile-web-app-capable"], ' +
            'meta[name="mobile-web-app-capable"]'
        ).forEach(el => el.remove());
        // This tab cannot install. Keep the installed app's service worker intact.
    }

    /* ── SW 등록 정책 ──
       오너                     → 등록 (CSV 업데이트 푸시/배너)
       공유 수신자 + PWA 허용  → 등록 (설치 가능 + CSV 업데이트 배너)
       공유 수신자 + PWA 차단  → 등록 하지 않음 */
    const _isShared    = !!window._isShareRecipient;
    const _allowPwaRcv = !!window._shareAllowPwa;
    const _shouldRegSW = !_isShared || _allowPwaRcv;

    if ('serviceWorker' in navigator && _shouldRegSW) {
        setupReleaseUpdates();
    }

    /* 활성 화면에서만 CSV 변경 확인. SW 메시지도 동일한 폴링 경로 사용. */
    setupCsvPollingForRecipient(); /* 이름은 수신자용이지만 오너에게도 동일 로직 적용 */
    await setupAppLayout();
    policyReady=true;
    if (!accessValid()) return;
    setupInstallGuide();

    /* PWA 허용 받은 공유 수신자 — 최초 1회 설치 안내 카드
       sessionStorage 키로 ‘이번 탭에서 이미 표시했나’ 체크
       닫기/설치 모두 동일 세션 내 재노출 안 함 */
    if (_isShared && _allowPwaRcv && !document.querySelector(".invite-help")) {
        try {
            if (!sessionStorage.getItem('_shr_pwa_prompt_shown')) {
                /* 페이지 컨텐츠 표시 후 자연스러운 타이밍 */
                setTimeout(showPwaInstallPromptForRecipient, 1500);
                sessionStorage.setItem('_shr_pwa_prompt_shown', '1');
            }
        } catch (_) {}
    }



    /* ─────────────────────────────────────────
       listBody 클릭 위임
       ★ 핵심: fav-star-btn 과 accordion-btn 이
         group-item-header 안의 형제 요소로 완전 분리.
         star 클릭 시 accordion-btn 클릭 이벤트 없음.
         accordion 클릭 시 fav-star-btn 클릭 이벤트 없음.
       ───────────────────────────────────────── */
    document.getElementById('listBody').addEventListener('click', (e) => {

        /* ── ① 즐겨찾기 별표 (accordion-btn 밖, 형제 요소) ── */
        const starBtn = e.target.closest('.fav-star-btn');
        if (starBtn) {
            const key = starBtn.getAttribute('data-fav-key'); // dataset 미사용 (난독화 충돌 방지)
            if (!key || !canFavorite() || !accessValid()) return;
            const wasFav = favSet.has(key);
            wasFav ? favSet.delete(key) : favSet.add(key);
            saveFavorites();
            const isNowFav = favSet.has(key);
            starBtn.classList.toggle('active', isNowFav);
            aptMotion.effect(starBtn,isNowFav?[{transform:'scale(.8)'},{transform:'scale(1.27) rotate(9deg)',offset:.45},{transform:'none'}]:[{transform:'scale(.72)'},{transform:'none'}],isNowFav?300:175);
            starBtn.textContent = isNowFav ? '⭐' : '☆';
            starBtn.title = isNowFav ? '즐겨찾기 해제' : '즐겨찾기 추가';
            starBtn.setAttribute('aria-pressed',String(isNowFav));
            starBtn.setAttribute('aria-label',starBtn.title);
            updateFavoriteCount();
            /* 즐겨찾기 뷰에서 해제 시만 재렌더링 */
            if ((activeFavOnly||smartQuery?.fav) && !isNowFav) applyFilters();
            return; /* accordion 코드 절대 실행 안됨 */
        }

        /* ── ② 아코디언 (star와 완전히 분리된 영역) ── */
        const btn = e.target.closest('.accordion-btn');
        if (!btn) return;
        /* accordion-btn > group-item-header > group-item 순으로 올라감 */
        const item = btn.closest('.group-item');
        if (!item) return;
        const wasActive = item.classList.contains('active');
        if(searchDebounceTimer||composing)selectedKey=wasActive?null:filteredGroups[Number(item.dataset.groupIndex)]?.favoriteKey;
        document.querySelectorAll('.group-item.active').forEach(el => {
            if (el !== item) aptMotion.accordion(el,false);
        });
        if (!wasActive) {
            const g = filteredGroups[Number(item.dataset.groupIndex)];
            const panel = item.querySelector('.accordion-content');
            if (g && panel && !panel.dataset.ready) {
                panel.innerHTML = createGroupDetails(g);
                panel.dataset.ready = '1';
            }
        }
        aptMotion.accordion(item,!wasActive);
        if(!wasActive)searchLab.interact("detail");
        if (!wasActive) {
            setTimeout(() => {
                if(held!==null||awaitClick||!item.isConnected||!item.classList.contains('active'))return;
                const hdr = document.querySelector('.sticky-header');
                const hBottom = hdr ? hdr.getBoundingClientRect().bottom : 120;
                const rect = item.getBoundingClientRect();
                if (rect.top < hBottom + 10) {
                    window.scrollTo({ top: window.scrollY + rect.top - hBottom - 10, behavior: aptMotion.enabled()?'smooth':'instant' });
                }
            }, 320);
        }
    });

    /* 검색 */
    bindSmartSearch();
    void searchLab.start();
    document.getElementById('compareMode').onchange=e=>{selectBasis(e.target.value);requestWeekSortNotice();};
    document.getElementById('weekRetry').onclick=()=>{ensureWeekly();if(smartQuery?.waiting||['diff_up','diff_down'].includes(activeSort))applyFilters(true);};
    const _si = document.getElementById('searchInput');
    const clearSearch = () => {
        clearTimeout(searchDebounceTimer);
        _si.value = '';
        applyFilters();
        renderRecentSearchUI();
        _si.focus();
    };
    document.getElementById('clearSearch').addEventListener('click',clearSearch);
    _si.addEventListener('keydown',e=>{
        if(e.key==='Escape' && !e.isComposing && _si.value) clearSearch();
    });
    let composing=false,held=null,selectedKey=null,awaitClick=0;
    const endHold=()=>{held=null;clearTimeout(awaitClick);awaitClick=0;};
    const list=document.getElementById('listBody');
    function commitInput(){
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer=null;
        if(composing)return;
        if(held!==null||awaitClick){searchDebounceTimer=setTimeout(commitInput,80);return;}
        if(lastAppliedSearch===_si.value.trim().toLowerCase())return;
        const key=selectedKey;
        selectedKey=null;
        applyFilters();
        if(key){
            const idx=filteredGroups.findIndex(g=>g.favoriteKey===key);
            if(idx>=0&&idx<loadedCount){
                const target=list.querySelector('[data-group-index="'+idx+'"]');
                if(target){
                    const panel=target.querySelector('.accordion-content');
                    panel.innerHTML=createGroupDetails(filteredGroups[idx]);
                    panel.dataset.ready='1';
                    target.classList.add('active');
                    target.querySelector('.accordion-btn').setAttribute('aria-expanded','true');
                }
            }
        }else aptMotion.enter(list);
        renderRecentSearchUI();
    }
    function queueInput(){
        clearTimeout(searchDebounceTimer);selectedKey=null;
        searchDebounceTimer=composing?null:setTimeout(commitInput,160);
    }
    _si.addEventListener('compositionstart',()=>{composing=true;queueInput();});
    _si.addEventListener('compositionend',()=>{composing=false;queueInput();});
    _si.addEventListener('input',queueInput);
    // Don't replace the element between pointerdown and the resulting click.
    list.addEventListener('pointerdown',e=>{
        if(!e.isPrimary)return;
        endHold();held=e.pointerId;
    },true);
    function release(e){
        if(held!==e.pointerId)return;
        endHold();
        // A touch click can arrive after blur, compositionend and the input debounce.
        if(e.type==='pointerup')awaitClick=setTimeout(endHold,550);
    }
    window.addEventListener('pointerup',release,true);
    window.addEventListener('pointercancel',release,true);
    list.addEventListener('click',endHold,true);
    window.addEventListener('blur',endHold);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)endHold();});
    _si.addEventListener('blur',()=>{if(composing){composing=false;queueInput();}});
    list.addEventListener('keydown',e=>{
        if((e.key==='Enter'||e.key===' ')&&e.target.matches('.accordion-btn')&&!e.repeat){
            e.preventDefault();e.target.click();
        }
    });
    /* 최근 검색어 저장 시점: Enter 확정 또는 포커스 아웃 */
    const _saveSearchTerm = () => {
        searchLab.commit();
        const v = _si.value.trim();
        if (v.length >= 2) saveRecentSearch(v); /* 2글자 이상일 때만 저장 */
    };
    function clearCommand(event) {
        event.preventDefault();
        _si.value = '';
        _si.blur();
        renderRecentSearchUI();
    }
    _si.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            if(composing||e.isComposing||e.keyCode===229)return;
            const v = _si.value.trim();

            /* ── 관리자 모드 활성화 (비밀번호 입력 필요) ── */
            if (v === ADMIN_PASSPHRASE) {
                clearCommand(e);
                if (window._isDeputy) {
                    showToast('부관리자 링크에서는 전환할 수 없습니다.');
                    return;
                }
                if (isAdmin()) {
                    showToast('이미 관리자 모드입니다');
                    return;
                }
                showAdminPinModal();
                return;
            }
            /* ── 관리자 모드 해제 ── */
            if (v === ADMIN_PASSPHRASE_OFF) {
                clearCommand(e);
                setAdmin();
                hideAdminBadge();
                rebindShareBtn();
                showToast('관리자 모드를 해제했습니다');
                return;
            }
            /* ── 비밀번호 변경 (관리자 상태에서만) ── */
            if (v === ADMIN_PW_CHANGE) {
                clearCommand(e);
                if (!isAdmin()) {
                    showToast('⛔ 관리자 모드에서만 변경할 수 있습니다');
                    return;
                }
                showChangePinModal();
                return;
            }

            if (v === '투데이') {
                clearCommand(e);
                if(isAdmin())void checkAdmin().then(ok=>{if(ok)showTodayVisitorPopup();});
                else showToast('관리자 인증이 필요합니다.');
                return;
            }
            if (v === '알림전송') {
                clearCommand(e);
                if(isAdmin())void checkAdmin().then(ok=>{if(ok)showPushAdminPanel();});
                else showToast('관리자 인증이 필요합니다.');
                return;
            }
            if (v === '알림구독') {
                clearCommand(e);
                requestPushPermission();
                return;
            }
            if(v&&lastAppliedSearch===v.toLowerCase())applyFilters(false,true);
            else commitInput();
            // A focused input fires blur synchronously. Save exactly once.
            if(document.activeElement===_si)_si.blur();
            else _saveSearchTerm();
            if(v.length<2||v.length>256)renderRecentSearchUI();
        }
    });
    _si.addEventListener('blur',_saveSearchTerm);

    /* 정렬 */
    document.getElementById('sortSelect').addEventListener('change', (e) => {
        activeSort = e.target.value;
        applyFilters();
        requestWeekSortNotice();
    });

    /* ㎡ ↔ 평 토글 */
    document.getElementById('unitToggleBtn').addEventListener('click', () => {
        areaUnit = areaUnit === 'sqm' ? 'pyeong' : 'sqm';
        try{localStorage.setItem('apt-unit:'+appDir,areaUnit);}catch{}
        document.body.classList.toggle('pyeong-mode', areaUnit === 'pyeong');
        const btn = document.getElementById('unitToggleBtn');
        btn.querySelector('.u-label-sqm').classList.toggle('active', areaUnit === 'sqm');
        btn.querySelector('.u-label-pyeong').classList.toggle('active', areaUnit === 'pyeong');
    });

    try{if(localStorage.getItem('apt-unit:'+appDir)==='pyeong')document.getElementById('unitToggleBtn').click();}catch{}

    /* 생애최초 LTV 토글 */
    document.getElementById('firstHomeBtn')?.addEventListener('click', () => {
        /* ── 기준점 결정 ──
           1순위: 열려있는 아코디언 탭 (.group-item.active)
           2순위: 헤더 아래 첫 번째로 보이는 카드 */
        const _hdrBottom = (document.querySelector('.sticky-header')?.getBoundingClientRect().bottom ?? 0);
        const _allItems  = [...document.querySelectorAll('#listBody .group-item')];

        /* 열린 탭 우선 */
        const _openItem = document.querySelector('#listBody .group-item.active');

        let _anchorIdx = -1;
        if (_openItem) {
            _anchorIdx = _allItems.indexOf(_openItem);
        } else {
            /* 열린 탭 없으면 헤더 아래 첫 번째 카드 */
            for (let i = 0; i < _allItems.length; i++) {
                if (_allItems[i].getBoundingClientRect().bottom > _hdrBottom + 2) {
                    _anchorIdx = i; break;
                }
            }
        }

        if(smartQuery?.firstHome){
            showToast('검색어에 생애최초가 적용 중입니다. 검색 조건에서 생애최초를 지우면 기존 설정으로 돌아갑니다.');
            return;
        }
        activeFirstHome = !activeFirstHome;
        const btn = document.getElementById('firstHomeBtn');
        btn.classList.toggle('active', activeFirstHome);
        btn.title = activeFirstHome ? '생애최초 LTV 해제' : '생애최초 LTV 적용';

        if(smartQuery?.loan){applyFilters(true);return;}
        renderInitial(true);
        if (_openItem && _anchorIdx >= 0) {
            const reopened = document.querySelectorAll('#listBody .group-item')[_anchorIdx];
            if (reopened && filteredGroups[_anchorIdx]) {
                const panel = reopened.querySelector('.accordion-content');
                panel.innerHTML = createGroupDetails(filteredGroups[_anchorIdx]);
                panel.dataset.ready = '1';
                reopened.classList.add('active');
                reopened.querySelector('.accordion-btn').setAttribute('aria-expanded','true');
            }
        }

        /* ── 재렌더 후 기준 카드를 스티키 헤더 바로 아래로 스크롤 ── */
        if (_anchorIdx >= 0) {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    const _target = document.querySelectorAll('#listBody .group-item')[_anchorIdx];
                    if (_target) {
                        const _hdr    = document.querySelector('.sticky-header');
                        const _hBottom = _hdr ? _hdr.getBoundingClientRect().bottom : 0;
                        const _rect   = _target.getBoundingClientRect();
                        window.scrollTo({
                            top: window.scrollY + _rect.top - _hBottom - 4,
                            behavior: 'instant'
                        });
                    }
                });
            });
        }
    });

    setupScrollObserver();
    setupScrollTopBtn(); /* 맨위로 버튼 초기화 */
    setupShareBtn();


    /* ── 즐겨찾기 초기화 ── */
    bindFavoriteTabs();
    bindBackup();
    loadFavorites();

    loadRecentSearches();

    /* 공유 링크 → 프리뷰 먼저 표시 */
    if (window._showSharePreview) {
        showSharePreview();
        return; // loadData는 startApp()에서 호출
    }

    /* 오늘 방문자 카운트 (3분류)
       ─────────────────────────────────────────
       관리자 접속   : isAdmin() === true
       부관리자 접속 : 토큰 deputy === true
       공유링크 접속 : 나머지 전부 (일반 수신자 + 비관리자 방문자) */
    const _visitType = isAdmin() ? 'admin'
                     : window._isDeputy ? 'deputy'
                     : 'share';
    initialData();
    setTimeout(() => trackTodayVisit(_visitType), 800);

    // CSV 인앱 알림에는 OS 알림 권한이나 백그라운드 푸시 구독이 필요하지 않음.
    // 선택적인 관리자 수동 Web Push 기능은 기존 설정/검색 명령으로만 사용.

});

/* 스티키 헤더 높이 동기화 */
function syncScrollPadding() {
    const el = document.querySelector('.sticky-header');
    if (!el) return;
    const inset = parseFloat(getComputedStyle(el).top) || 0;
    document.documentElement.style.setProperty('scroll-padding-top', (inset + el.offsetHeight + 10) + 'px');
}
window.addEventListener('resize', syncScrollPadding, { passive: true });

/* ════════════════════════════════════════════
   스플래시 제어
════════════════════════════════════════════ */
function hideSplash() {
    const el = document.getElementById('splashOverlay');
    if (el) el.classList.add('hide');
}

function showSplashError(msg) {
    const el = document.getElementById('splashOverlay');
    if (!el) return;
    el.innerHTML = `
        <div class="splash-error">
            <span style="font-size:2rem">⚠️</span>
            <p>${msg || '데이터를 불러올 수 없습니다.'}</p>
            <small>아래 다시 시도 버튼을 눌러주세요.</small>
            <button onclick="window.location.reload(true)" class="refresh-btn" style="margin-top:16px">
                <span>다시 시도</span>
            </button>
            <small style="margin-top:8px;opacity:0.5">${APP_VERSION}</small>
        </div>`;
}

/* ════════════════════════════════════════════
   데이터 로딩
   - 이전 CSV 즉시 표시하고 HEAD로 배경 갱신 확인
   - 최초/수동 갱신은 네트워크 GET (30초 타임아웃)
   - 실패하면 기존 시세/오류 안내 유지
════════════════════════════════════════════ */
// IndexedDB stores a raw CSV snapshot and large weekly comparison data.
const CSV_PATH = 'excel/map.csv';
const DB_NAME = 'apt-v13:' + appDir;
let dbPromise;
let loadedSignature = null, loadedContentId = null, latestObservedContentId = null;
let dataLoading = false, revisionChecking = false, remoteCandidate = null;
const noticedThisPage = new Set();
const noticeInFlight = new Map();
let dataReady = false, initialLoadFinished = false;
function openAptDb() {
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IndexedDB blocked'));
    }).catch(() => null);
    return dbPromise;
}
async function dbGet(key) {
    try {
        const db = await openAptDb();
        if (!db) return null;
        return await new Promise(resolve => {
            const req = db.transaction('kv').objectStore('kv').get(key);
            req.onsuccess = () => resolve(req.result ?? null);
            req.onerror = () => resolve(null);
        });
    } catch (_) { return null; }
}
async function dbPut(key, value) {
    try {
        const db = await openAptDb();
        if (!db) return;
        await new Promise(resolve => {
            const tx = db.transaction('kv','readwrite');
            tx.objectStore('kv').put(value, key);
            tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
        });
    } catch (_) {}
}
function headerSignature(res) {
    const etag = res.headers.get('etag');
    const lm = res.headers.get('last-modified');
    return etag ? 'etag:' + etag : lm ? 'lm:' + lm : null;
}
async function bufferSignature(buf) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    return 'sha256:' + Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
}
async function csvContentId(buf) {
    try { return await bufferSignature(buf); }
    catch (_) {
        // Secure HTTPS uses SHA-256; this fallback supports browsers without SubtleCrypto.
        const bytes = new Uint8Array(buf);
        let h = 0x811c9dc5;
        for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
        return 'fnv:' + bytes.length + ':' + h.toString(16);
    }
}
async function fetchCsv(method = 'GET', fresh = false) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
        const res = await fetch(fresh ? CSV_PATH + "?_apt=" + Date.now() : CSV_PATH, {method, cache:'no-store', signal:ctrl.signal});
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const signature = headerSignature(res);
        if (method === 'HEAD') return {signature};
        const buf = await res.arrayBuffer();
        const contentId = await csvContentId(buf);
        return {buf, signature:signature || contentId, contentId};
    } finally { clearTimeout(timer); }
}
function decodeCsv(buf) {
    // UTF-8 decoder must be fatal, otherwise malformed bytes silently become replacement characters.
    try { return new TextDecoder('utf-8', {fatal:true}).decode(buf); }
    catch (_) { return new TextDecoder('euc-kr', {fatal:true}).decode(buf); }
}
function setDataStatus(text) {
    const el = document.getElementById('dataStatus');
    if (el) el.textContent = text;
}
// Only an activated worker with a complete, verified release may request a reload.
let restoreCheckInFlight=false;
function setupReleaseUpdates(){
    const sw=navigator.serviceWorker;
    const key='apt-auto-update:'+appDir;
    const ready=()=>sw.controller?.postMessage({type:'APP_READY',version:ASSET_VERSION});
    const newer=v=>/^v\d+\.\d+(?:\.\d+)?(?:-[\w.-]+)?$/.test(v)&&
        v.localeCompare(ASSET_VERSION,'en',{numeric:true})>0;
    let lastCheck=0,target='',timer,quietUntil=Date.now()+2500,notice=false;
    let prior;
    try{prior=JSON.parse(sessionStorage.getItem(key));}catch{}
    if(prior?.to===ASSET_VERSION && Date.now()-prior.at<60000){
        setTimeout(()=>showToast(APP_VERSION+' 업데이트가 완료되었습니다.'),1200);
    }
    function defer(){ quietUntil=Date.now()+1600; }
    for(const event of ['pointerdown','keydown','input','wheel','touchmove','scroll'])
        window.addEventListener(event,defer,{capture:true,passive:true});
    function busy(){
        return document.hidden || Date.now()<quietUntil || manualRefresh || dataLoading ||
            !initialLoadFinished || !dataReady || !accessValid() || initialRestore!==null ||
            restoreCheckInFlight || location.hash.startsWith('#fav=') ||
            document.querySelector('dialog[open],#shareModal.open,.apm-overlay.open,[aria-modal="true"].open') ||
            document.activeElement?.matches('input,textarea,select,[contenteditable="true"]') ||
            document.getElementById('searchInput')?.value.trim();
    }
    function apply(){
        clearTimeout(timer);
        if(!target || prior?.to===target && Date.now()-prior.at<300000)return;
        if(busy()){notice=false;timer=setTimeout(apply,1200);return;}
        if(!notice){
            notice=true;
            showToast('새 버전으로 업데이트하고 있습니다.',1300);
            timer=setTimeout(apply,1350);return;
        }
        try{sessionStorage.setItem(key,JSON.stringify({to:target,at:Date.now()}));}
        catch{return;} // No loop guard available: defer until next launch.
        target='';
        location.reload();
    }
    sw.addEventListener('message',e=>{
        if(e.data?.type==='CSV_UPDATED') checkCsvRevision();
        if(e.source!==sw.controller || e.data?.type!=='APP_RELEASE')return;
        const v=e.data.version;
        if(newer(v)&&v!==target){target=v;apply();}
    });
    sw.addEventListener('controllerchange',ready);
    ready();
    sw.register('sw.js',{updateViaCache:'none'}).then(async reg=>{
        async function check(force=false){
            if(document.hidden||!navigator.onLine||(!force&&Date.now()-lastCheck<300000))return;
            lastCheck=Date.now();
            ready();
            try{await reg.update();}catch{lastCheck=0;}
        }
        document.addEventListener('visibilitychange',()=>{if(!document.hidden){defer();void check();}});
        window.addEventListener('pageshow',e=>{if(e.persisted)void check(true);});
        window.addEventListener('online',()=>void check(true));
        if(reg.active&&!reg.installing)void check(true);
        try { await reg.periodicSync?.unregister('csv-check'); } catch (_) {}
        try { (await reg.getNotifications({tag:'csv-update'})).forEach(n=>n.close()); } catch (_) {}
    }).catch(()=>{});
}

let manualRefresh = false;
function markRefreshing(busy) {
    for (const id of ['hardRefreshBtn','cubRefreshBtn']) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        btn.disabled = busy;
        btn.setAttribute('aria-busy',String(busy));
        if (id === 'hardRefreshBtn') btn.querySelector('span').textContent = busy ? '확인 중…' : '새로고침';
    }
}
const refreshKey = DB_NAME + ':reloadOnce';
async function reloadAppCache() {
    if (manualRefresh || dataLoading || !accessValid()) return;
    manualRefresh = true;
    markRefreshing(true);
    setDataStatus('화면 캐시 갱신 중…');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
        const root = new URL('./',location.href);
        const reg = await navigator.serviceWorker?.getRegistration(root.href);
        if (reg?.scope === root.href) void reg.update().catch(()=>{});
        const get = async url => {
            const res = await fetch(url,{cache:'reload',signal:ctrl.signal});
            if (!res.ok) throw Error('HTTP '+res.status);
            return res;
        };
        const html = await get(new URL('index.html',root));
        const page = new DOMParser().parseFromString(await html.text(),'text/html');
        const urls = [...page.querySelectorAll('script[src],link[rel=stylesheet],link[rel=manifest]')]
            .map(el=>new URL(el.getAttribute('src') || el.getAttribute('href'),root))
            .filter(u=>u.href.startsWith(root.href));
        if (!urls.some(u=>u.pathname.endsWith('/js/app.js'))) throw Error('Missing app');
        await Promise.all(urls.map(async u=> (await get(u)).arrayBuffer()));
        // Keep the verified offline shell immutable during manual refresh.
        navigator.serviceWorker?.controller?.postMessage({type:'REFRESH_SHELL',version:ASSET_VERSION});
        if (!accessValid()) return;
        sessionStorage.setItem(refreshKey,String(Date.now()));
        location.reload();
    } catch (_) {
        manualRefresh = false;
        markRefreshing(false);
        try { sessionStorage.removeItem(refreshKey); } catch (_) {}
        setDataStatus('캐시 갱신 실패 · 기존 화면 유지');
        showToast('캐시를 갱신하지 못했습니다. 네트워크와 저장소 설정을 확인해 주세요.');
    } finally { clearTimeout(timer); }
}
function initialData() {
    let stamp = 0;
    try {
        stamp = Number(sessionStorage.getItem(refreshKey));
        sessionStorage.removeItem(refreshKey);
    } catch (_) {}
    if (stamp && Date.now() >= stamp && Date.now()-stamp < 120000) {
        void refreshAllData(true);
    } else void loadData();
}
function canSeeRates(){
    return isAdmin() || !!window._isDeputy || !window._isShareRecipient || window._shareShowRates!==false;
}
function syncRates(){
    window.updateAppLayout?.();
    const visible=!window._accessExpired && canSeeRates();
    window.setRateDisplay?.(visible,isAdmin() || !!window._isDeputy);
    const refresh=document.getElementById('hardRefreshBtn');
    if(refresh){
        refresh.title=visible?'캐시 갱신 후 시세와 금리 새로고침':'캐시 갱신 후 시세 새로고침';
        refresh.setAttribute('aria-label',refresh.title);
    }
}
async function refreshAllData(afterReload = false) {
    if (manualRefresh || dataLoading || !accessValid()) return;
    manualRefresh = true;
    markRefreshing(true);
    const includeRates=canSeeRates();
    setDataStatus(includeRates?'시세와 금리 확인 중…':'시세 확인 중…');
    try {
        navigator.serviceWorker?.getRegistration().then(reg => reg?.update()).catch(()=>{});
        const [prices,rates] = await Promise.allSettled([
            loadData(true), includeRates && Promise.resolve().then(() => afterReload === true ? window.initialRates : window.refreshAptRates())
        ]);
        if (!accessValid()) return;
        const ok = prices.value === true;
        if(!includeRates)return showToast(ok?'시세를 확인했습니다.':'시세 조회 실패 · 다시 시도해 주세요.');
        showToast(rates.value === true
            ? (ok ? '시세와 금리를 확인했습니다.' : '금리 확인 완료 · 시세 조회 실패')
            : (ok ? '시세 확인 완료 · 금리 조회 실패' : '시세와 금리 조회 실패 · 다시 시도해 주세요.'));
    } finally {
        manualRefresh = false;
        markRefreshing(false);
    }
}
async function loadData(force = false) {
    if (!accessValid() || dataLoading) return;
    dataLoading = true;
    const btn = document.getElementById('hardRefreshBtn');
    if (btn) markRefreshing(true);
    try {
        let cached = null;
        if (!dataReady) {
            cached = await Promise.race([dbGet('csv'), new Promise(r => setTimeout(() => r(null), 1200))]);
            if (cached?.buf && cached.signature && accessValid()) {
                try {
                    await parseAndRender(decodeCsv(cached.buf));
                    if (!accessValid()) return;
                    loadedSignature = cached.signature;
                    loadedContentId = cached.contentId || await csvContentId(cached.buf);
                    if (!cached.contentId) { cached.contentId = loadedContentId; void dbPut('csv',cached); }
                    dataReady = true;
                    if (!accessValid()) return;
                    setDataStatus('저장된 시세 · 최신 여부 확인 중');
                    hideSplash();
                } catch (_) { cached = null; }
            }
        }
        if (!dataReady || force) {
            const incoming = await fetchCsv('GET',force);
            if (!accessValid()) return;
            if (!dataReady || loadedContentId !== incoming.contentId) {
                await parseAndRender(decodeCsv(incoming.buf));
                if (!accessValid()) return;
                dataReady = true;
            }
            loadedSignature = incoming.signature;
            loadedContentId = incoming.contentId;
            latestObservedContentId = incoming.contentId;
            remoteCandidate = null;
            // Preserve the parsed CSV cache and its stable content identifier.
            void dbPut('csv', incoming);
            document.getElementById('csvUpdateBanner')?.remove();
            setDataStatus('최신 시세 확인 완료');
            hideSplash();
            // A first visit after publication gets exactly one notice; already-viewed versions do not.
            void announceCsvOnce(incoming.contentId);
            return true;
        }
    } catch (err) {
        if (!accessValid()) return;
        if (dataReady) {
            setDataStatus('최신 확인 실패 · 저장된 시세');
            if (!force) showToast('최신 시세를 확인하지 못했습니다. 다시 시도해 주세요.');
        } else {
            showSplashError('CSV 파일을 불러올 수 없습니다. 다시 시도해 주세요.');
        }
    } finally {
        dataLoading = false;
        initialLoadFinished = true;
        if(dataReady)document.dispatchEvent?.(new Event('apt-backup-ready'));
        if (btn && !manualRefresh) markRefreshing(false);
        if (!force && dataReady && accessValid() && cachedLoadNeedsCheck()) void checkCsvRevision();
    }
}
function cachedLoadNeedsCheck() {
    return document.getElementById('dataStatus')?.textContent.includes('확인 중');
}

/* ════════════════════════════════════════════
   안전한 CSV 한 줄 파서 (상태기계, O(n))
   기존 정규식은 홀수 따옴표에서 무한 루프 발생
════════════════════════════════════════════ */
function parseCSVLine(line) {
    const fields = [];
    let field = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQ && line[i + 1] === '"') { field += '"'; i++; }
            else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
            fields.push(field.trim()); field = '';
        } else {
            field += ch;
        }
    }
    fields.push(field.trim());
    return fields;
}

/* ════════════════════════════════════════════
   가격 캐시 (localStorage)  ─ 두 슬롯 구조
   ┌──────────────────────────────────────┐
   │ apt_map_curr : 현재 주 데이터        │
   │ apt_map_prev : 비교 기준(이전 주)    │
   └──────────────────────────────────────┘
   동작:
   ① 새 날짜 CSV 업로드 시
      기존 curr → prev 승격
      새 데이터 → curr 저장
      diff = 새 데이터 vs (승격된) prev

   ② 같은 날짜 재로드 / 새로고침 / 강제 새로고침
      curr · prev 변동 없음
      diff = curr vs prev  ← 다음 업로드 전까지 영구 유지

   ※ 강제 새로고침(hardRefreshBtn)은 시세와 금리 조회 시 브라우저 캐시를 우회.
      가격 캐시 두 슬롯은 건드리지 않으므로 diff가 사라지지 않음.
════════════════════════════════════════════ */
const CACHE_CURR = 'apt_map_curr';
const CACHE_PREV = 'apt_map_prev';

function buildPriceKey(row) {
    return `${row.시도}|${row.시군구}|${row.동}|${row.아파트}|${row.공급면적}|${row.전용면적}|${row.suffix}`;
}

function readCache(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch { return null; }
}

function buildCachePayload(dateText, flatData) {
    const p = {};
    for (const row of flatData) {
        p[buildPriceKey(row)] = [row.하한가Raw, row.일반가Raw, row.상한가Raw];
    }
    return { dateText, p };
}

/**
 * 캐시 비교 + 갱신
 * @returns {Object|null}  비교 기준 캐시 (없으면 null → diff 미표시)
 */
async function syncPriceCache(baseDateText, flatData) {
    const key = 'prices:' + getScope();
    let slots = await dbGet(key);
    if (!slots) {
        // Migrate legacy snapshots without deleting other app data.
        const restrict = old => {
            if (!old?.p) return null;
            if (getScope() !== 'capital') return old;
            return {dateText:old.dateText, p:Object.fromEntries(Object.entries(old.p).filter(([k]) => allowedRegion(k.split('|')[0])))};
        };
        slots = {curr:restrict(readCache(CACHE_CURR)), prev:restrict(readCache(CACHE_PREV))};
    }
    // An older cached tab must not roll the comparison slots backwards.
    if (slots.curr?.dateText && slots.curr.dateText > baseDateText) return null;
    if (slots.curr?.dateText === baseDateText) {
        // A correction can be published without changing the period.
        if(flatData.some(r=>{
            const old=slots.curr.p?.[buildPriceKey(r)];
            return !old||old[0]!==r.하한가Raw||old[1]!==r.일반가Raw||old[2]!==r.상한가Raw;
        })||Object.keys(slots.curr.p||{}).length!==flatData.length)
            void dbPut(key,{curr:buildCachePayload(baseDateText,flatData),prev:slots.prev});
        return slots.prev;
    }
    const next = {curr:buildCachePayload(baseDateText,flatData),prev:slots.curr || slots.prev};
    // Only schedule write; rendering does not wait for storage commit.
    void dbPut(key,next);
    return next.prev;
}

/* ════════════════════════════════════════════
   CSV 파싱 + 렌더링 (IndexedDB 비교 캐시)
════════════════════════════════════════════ */
const priceDay=s=>Date.parse((s||'').slice(0,10).replaceAll('.','-'));
const weekMs=604800000;
const priorWeek=(date,entry)=>!!entry?.p&&priceDay(date)-priceDay(entry.dateText)===weekMs;
let baseline=null;
function setPriceDiff(row,prev){
    ['하한가Raw','일반가Raw','상한가Raw'].forEach((field,i)=>{
        row[['diffLow','diffMid','diffHigh'][i]]=row[field]>0&&prev?.[i]>0?row[field]-prev[i]:null;
    });
}
async function historyPacket(url,signal,asJson=false,targetDate=''){
    const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error('history unavailable');
    if(asJson)return res.json();
    // The current file may also appear in the commit list. Stop before downloading it twice.
    if(!res.body?.getReader)return decodeCsv(await res.arrayBuffer());
    const reader=res.body.getReader(),parts=[];
    let size=0,checked=false;
    for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.length;parts.push(value);
        if(size>24000000){await reader.cancel();throw Error('CSV size');}
        if(!checked&&size>=4096){
            const prefix=new TextDecoder('euc-kr').decode(await new Blob(parts).slice(0,4096).arrayBuffer());
            const date=csvPeriod(prefix.split(/\r?\n/));
            if(date&&priceDay(targetDate)-priceDay(date)!==weekMs){
                void reader.cancel().catch(()=>{});return prefix;
            }
            checked=true;
        }
    }
    return decodeCsv(await new Blob(parts).arrayBuffer());
}
async function findWeek(state){
    const {date,scope}=state;
    const key='week:'+scope;
    // Only the public file path is sent to GitHub. Never send the query, role or installation ID.
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
    try{
        const commits=await historyPacket('https://api.github.com/repos/kdk0781/Apt/commits?path=excel%2Fmap.csv&per_page=12',ctrl.signal,true);
        for(const {sha} of commits.slice(0,12)){
            if(state!==baseline||!accessValid())return;
            if(!/^[0-9a-f]{40}$/.test(sha))continue;
            if(state.week?.sha===sha)return state.week;
            const text=await historyPacket('https://raw.githubusercontent.com/kdk0781/Apt/'+sha+'/excel/map.csv',ctrl.signal,false,date);
            const d=csvPeriod(text.slice(0,4096).split(/\r?\n/));
            if(priceDay(d)<priceDay(date)-weekMs)break;
            if(priceDay(date)-priceDay(d)!==weekMs)continue;
            const {baseDateText,flatData}=parsePriceRows(text);
            if(state!==baseline||scope!==getScope()||!flatData.length)break;
            const snapshot=buildCachePayload(baseDateText,flatData);
            if(priorWeek(date,snapshot)){
                snapshot.sha=sha;
                void dbPut(key,snapshot);
                return snapshot;
            }
        }
    }finally{clearTimeout(timer);}
}
let compareMode='week';
// Show the missing-data dialog only for an explicit selector action, never background refresh.
let pendingWeekSortNotice=null;
function weekSortSelected(){return compareMode==='week'&&['diff_up','diff_down'].includes(activeSort);}
function requestWeekSortNotice(){
    pendingWeekSortNotice=null;
    if(!weekSortSelected()||!baseline||baseline.week||!accessValid())return;
    pendingWeekSortNotice={state:baseline,sort:activeSort};
    if(baseline.loading)return;
    if(baseline.failed){finishWeekSortNotice(baseline);return;}
    ensureWeekly();
}
function finishWeekSortNotice(state){
    const request=pendingWeekSortNotice;
    if(!request||request.state!==state)return;
    pendingWeekSortNotice=null;
    if(state!==baseline||state.week||!state.failed||!weekSortSelected()||request.sort!==activeSort||!accessValid())return;
    const dialog=document.getElementById('weekMissingDialog');
    if(dialog&&!dialog.open)dialog.showModal();
}
function compareHint(){
    if(!baseline)return '';
    const d=compareMode==='device'?baseline.local:baseline.week?.dateText;
    if(!d)return baseline.loading?'지난주 시세 확인 중':'지난주 비교 자료 없음';
    return (compareMode==='device'?'기기 저장일 ':'지난주 ')+d.slice(0,10)+' 대비';
}
function weeklyNotice(draftQuery){
    const state=baseline;
    if(!state)return;
    const message=(q)=>{
        if(!q?.weekly&&compareMode==='device')return compareHint()+' · 메뉴에서 지난주 비교로 바꿀 수 있어요.';
        if(state.week)return '지난주 '+state.week.dateText.slice(0,10)+' 대비 · 같은 평형의 일반가로 비교합니다.'+(state.failed?' 저장된 주간 자료를 사용 중입니다.':'');
        return state.loading?'지난주 시세를 불러오고 있어요. 처음 접속해도 자료가 준비되면 결과가 자동으로 표시됩니다.':
            '지난주 자료를 받지 못해 등락을 확인할 수 없어요. 인터넷 연결 후 다시 확인해 주세요.';
    };
    const sort=document.getElementById('sortHelp');
    const mode=smartQuery?.sort||activeSort;
    sort.hidden=!['diff_up','diff_down','price_asc','price_desc'].includes(mode);
    if(!sort.hidden)sort.textContent=mode.startsWith('price_')?
        '현재 일반가 순서입니다. 지난주와 비교하려면 상승순 또는 하락순을 선택하세요.':message(smartQuery);
    const hint=document.getElementById('draftPeriod');
    if(draftQuery===undefined){
        if(!document.getElementById('smartHelp').open)return;
        draftQuery=parseSmartQuery(document.getElementById('smartDraft').value.trim());
    }
    hint.hidden=!draftQuery?.change||!!draftQuery.error;
    if(!hint.hidden)hint.textContent=message(draftQuery);
}
function comparisonUnavailable(list,count){
    const state=baseline;
    const title=state.loading?'지난주 시세 확인 중':'지난주 시세를 확인할 수 없어요';
    if(count)count.textContent=state.loading?title:'비교 자료 필요';
    const panel=document.createElement('section');
    panel.id='comparisonNotice';
    panel.setAttribute('role','status');
    panel.innerHTML='<strong></strong><p></p><small></small><div></div>';
    panel.querySelector('strong').textContent=title;
    panel.querySelector('p').textContent=state.loading?
        '첫 접속에도 지난주 자료를 자동으로 불러옵니다. 준비되면 지금 선택한 조건으로 결과를 보여 드려요.':
        '등락을 보려면 두 주의 시세가 필요합니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요. 현재 시세는 계속 볼 수 있어요.';
    panel.querySelector('small').textContent='이번 주 '+state.date.slice(0,10)+' · 지난주 '+new Date(priceDay(state.date)-weekMs).toISOString().slice(0,10).replaceAll('-','.');
    function action(title,click){
        const btn=document.createElement('button');
        btn.type='button';btn.textContent=title;btn.onclick=click;
        panel.querySelector('div').append(btn);
    }
    if(!state.loading)action('지난주 다시 확인',()=>{ensureWeekly();applyFilters();});
    if(state.local)action('기기 저장일 '+state.local.slice(0,10)+' 대비 검색',searchSavedDate);
    if(smartQuery?.change)action('검색 조건 수정',()=>document.getElementById('smartGuide').click());
    else action('기본순으로 보기',()=>{
        activeSort='default';
        document.getElementById('sortSelect').value=activeSort;
        applyFilters();
    });
    list.replaceChildren(panel);
}

function showBasis(){
    const state=baseline;
    if(!state)return;
    const select=document.getElementById('compareMode');
    weeklyNotice();
    const option=select.options[1];
    option.disabled=!state.local;
    option.textContent=state.local?'기기 저장일 · '+state.local.slice(0,10):'기기 저장 자료 없음';
    select.options[0].textContent='지난주 · '+new Date(priceDay(state.date)-weekMs).toISOString().slice(0,10).replaceAll('-','.');
    select.value=compareMode;
    const status=document.getElementById('weekStatus');
    status.textContent=state.loading?'전주 비교 데이터 확인 중':state.failed?(state.week?'저장된 전주 비교 데이터':'전주 비교 데이터 없음'):state.week?'전주 비교 데이터 확보 완료':'';
    document.getElementById('weekRetry').hidden=!state.failed;
    const sort=document.getElementById('sortSelect');
    for(const [v,name] of [['diff_up','🔺 상승순'],['diff_down','🔽 하락순']])
        sort.querySelector('[value="'+v+'"]').textContent=name+(compareMode==='device'?' · 기기':' · 주간');
}
function applyBasis(){
    const state=baseline;
    if(!state)return;
    const snapshot=compareMode==='device'?state.device:state.week;
    showBasis();
    if(state.applied===snapshot)return;
    state.applied=snapshot;
    for(const g of allGroups){
        g.maxUp=g.maxDown=0;
        for(const r of g.rows){
            setPriceDiff(r,snapshot?.p[buildPriceKey(r)]);
            g.maxUp=Math.max(g.maxUp,r.diffMid||0);
            g.maxDown=Math.min(g.maxDown,r.diffMid||0);
        }
    }
}
function ensureWeekly(){
    const state=baseline;
    if(!state||state.loading||!accessValid())return;
    state.loading=true;
    state.failed=false;
    state.checked=Date.now();
    showBasis();
    const panel=document.getElementById('comparisonNotice');
    if(panel)comparisonUnavailable(panel.parentElement,document.getElementById('resultCount'));
    findWeek(state).catch(()=>null).then(entry=>{
        function finish(){
            if(state!==baseline||!accessValid())return;
            // Preserve the hit target while a tap, composition or delayed search is pending.
            if(csvPointer||csvComposing||searchDebounceTimer||document.hidden||Date.now()<csvIdleAfter){
                state.timer=setTimeout(finish,document.hidden?1800:350);return;
            }
            state.loading=false;
            if(priorWeek(state.date,entry)){
                state.week=entry;
                hasWeeklyBase=true;
            }else state.failed=true;
            showBasis();
            finishWeekSortNotice(state);
            if(compareMode==='device')return;
            if(state.applied===state.week&&!smartQuery?.waiting&&!['diff_up','diff_down'].includes(activeSort)){
                for(const label of document.querySelectorAll('#listBody .diff-period'))label.textContent=compareHint()+' · 일반가로 등락 검색';
                return;
            }
            const view=csvView();
            applyBasis();
            applyFilters(true);
            restoreCsvView(view);
        }
        finish();
    });
}
function selectBasis(mode){
    if(!baseline||mode==='device'&&!baseline.device)return;
    compareMode=mode;
    if(mode==='device'&&smartQuery?.weekly&&smartQuery.change){
        const input=document.getElementById('searchInput');
        input.value=input.value.replace(/(?:지난\s*주|저번\s*주|일주일\s*전|1주일?\s*전|전주(?=\s*(?:대비|보다)))(?:\s*(?:보다|대비|에\s*비해|와\s*비교해))?/g,' ').replace(/\s+/g,' ').trim();
        lastAppliedSearch=input.value.trim().toLowerCase();
    }
    const view=csvView();
    applyBasis();
    applyFilters(true);
    restoreCsvView(view);
}
function csvPeriod(lines){
    /* 기준일 추출 */
    let baseDateText = '';
    for (let i = 0; i < Math.min(15, lines.length); i++) {
        const regex = /(20\d{2})[-.년\s]+([0-1]?\d)[-.월\s]+([0-3]?\d)일?/g;
        const dates = [];
        let m;
        while ((m = regex.exec(lines[i])) !== null) {
            dates.push(`${m[1]}.${m[2].padStart(2,'0')}.${m[3].padStart(2,'0')}`);
        }
        if (dates.length >= 2) { baseDateText = `${dates[0]} ~ ${dates[1]}`; break; }
        if (dates.length === 1) { baseDateText = dates[0]; break; }
    }


    return baseDateText;
}
function parsePriceRows(csv){
    const lines=csv.split(/\r?\n/);
    const baseDateText=csvPeriod(lines);
    /* 스킵 키워드 */
    const SKIP = [
        '전국은행연합회','조견표','절대 수정 금지','대출상담사',
        '시도,시군구','시/도','공급면적','하한가',
    ];

    /* 헬퍼 */
    const toNum  = v => parseFloat(String(v).replace(/,/g, ''));
    const toPrice = v => { const n = toNum(v); return (isNaN(n)||n===0) ? '-' : n.toLocaleString('ko-KR'); };
    const toRaw  = v => { const n = toNum(v); return isNaN(n) ? 0 : n; };
    const toArea = v => { const n = toNum(v); if(isNaN(n)) return String(v); return n%1===0 ? String(n) : n.toFixed(2).replace(/\.?0+$/,''); };
    const toPyeong = (sqm, p) => {
        /* CSV에 평형 칼럼이 있으면 사용, 없으면 ㎡÷3.3058 변환
           소수점 최대 2자리 (24.003375 → 24, 29.88095 → 29.88) */
        let n;
        if (p) { n = toNum(p); if (!isNaN(n) && n > 0) return (n % 1 === 0 ? String(n) : n.toFixed(2).replace(/\.?0+$/, '')) + '평'; }
        n = toNum(sqm);
        return isNaN(n) ? '-' : (n / 3.3058).toFixed(1).replace(/\.?0+$/, '') + '평';
    };
    const getSuffix = v => {
        const raw = String(v).trim().replace(/^[\d.,]+/,'');
        if (!raw) return '';
        if (/[가-힣]/.test(raw)) return raw.slice(0,6);
        const u = raw.toUpperCase();
        return SUFFIX_MAP[u] || raw.slice(0,6);
    };

    /* 파싱 */
    const flatData = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        if (SKIP.some(k => line.includes(k))) continue;

        const col = parseCSVLine(line);
        if (col.length < 11 || !col[0]) continue;
        if (col[3] === '아파트' || col[3] === '단지명') continue;

        const sido = col[0].trim(), sgg = col[1].trim(), dong = col[2].trim(), apt = col[3].trim();
        if (!apt || !sido || !allowedRegion(sido)) continue;

        flatData.push({
            시도: sido, 시군구: sgg, 동: dong,
            지역: `${sido} ${sgg} ${dong}`.replace(/\s+/g,' '),
            아파트: apt,
            공급면적: toArea(col[6]||col[4]), 전용면적: toArea(col[5]),
            공급평형: toPyeong(col[6]||col[4], col[7]), 전용평형: toPyeong(col[5],''),
            suffix: getSuffix(col[4]),
            하한가Raw: toRaw(col[8]||''),
            일반가Raw: toRaw(col[9]||''),
            상한가Raw: toRaw(col[10]||''),
            // 가격 변동 (loadPriceCache 비교 후 주입)
            diffLow: null, diffMid: null, diffHigh: null,
        });
    }

    return {flatData,baseDateText};
}
async function parseAndRender(csv,live=false){
    const {flatData,baseDateText}=parsePriceRows(csv);
    /* ── 지난주 가격 비교 ── */
    if (!flatData.length || !baseDateText) throw new Error('CSV 형식 또는 기준일 오류');
    const [device,saved]=await Promise.all([syncPriceCache(baseDateText,flatData),dbGet('week:'+getScope())]);
    const week=priorWeek(baseDateText,saved)?saved:null;
    if (!accessValid()) return;
    if(live && csvBusy())return false;
    const view=live?csvView():null;
    const oldPrices=live?aptMotion.snapshot():null;
    if(live)document.getElementById('csvUpdateBanner')?.remove();
    const dateLabel = document.getElementById('baseDateLabel');
    if (dateLabel) { dateLabel.textContent = '기준일 ' + baseDateText; dateLabel.style.display = ''; }
    clearTimeout(baseline?.timer);
    if(!device?.p)compareMode='week';
    hasWeeklyBase=!!week;
    pendingWeekSortNotice=null;
    baseline={date:baseDateText,scope:getScope(),local:device?.dateText||'',device,week};
    /* 그룹화 */
    const map = new Map();
    for (const row of flatData) {
        const key = `${row.시도}|${row.시군구}|${row.동}|${row.아파트}`;
        if (!map.has(key)) {
            const reg = getRegulationZone(row.시도, row.시군구);
            map.set(key, {
                시도: row.시도, 시군구: row.시군구, 동: row.동,
                지역: row.지역, 아파트: row.아파트,
                rows: [], minPrice: Infinity, maxPrice: 0, maxUp: 0, maxDown: 0,
                regZone: reg.zone, regLabel: reg.label,
            });
        }
        const g = map.get(key);
        g.rows.push(row);
        if (row.diffMid > g.maxUp) g.maxUp = row.diffMid;
        if (row.diffMid < g.maxDown) g.maxDown = row.diffMid;
        if (row.일반가Raw > 0) {
            g.minPrice = Math.min(g.minPrice, row.일반가Raw);
            g.maxPrice = Math.max(g.maxPrice, row.일반가Raw);
        }
    }

    favoriteSnapshot=null;
    allGroups = Array.from(map.values(), g => {
        if (g.minPrice === Infinity) g.minPrice = 0;
        g.favoriteKey = `${g.지역}|${g.아파트}`;
        g.searchKey = `${g.지역} ${g.아파트}`.toLowerCase();
        const province=SHORT[g.시도]||g.시도;
        g.compactKey=[g.searchKey,province+g.시군구+g.동+g.아파트,province+g.동+g.아파트]
            .join('|').toLowerCase().normalize('NFC').replace(/[\s()·-]/g,'');
        return g;
    });

    /* 지역 칩 */
    const regions = currentRegions();
    if (!regions.includes(activeRegion)) activeRegion = '전체';
    buildRegionChips(regions);
    requestAnimationFrame(syncScrollPadding);

    applyBasis();
    ensureWeekly();
    applyFilters(live);
    if(view){restoreCsvView(view);aptMotion.prices(oldPrices);}
}

/* ════════════════════════════════════════════
   지역 칩 (즐겨찾기 칩 포함)
════════════════════════════════════════════ */
const REGION_ORDER = [
        '전체',
        '서울특별시','경기도','인천광역시',
        '부산광역시','대구광역시','광주광역시','대전광역시','울산광역시',
        '세종특별자치시',
        '강원특별자치도',
        '충청북도','충청남도',
        '전북특별자치도','전라남도',
        '경상북도','경상남도',
        '제주특별자치도',
    ];
const SHORT = {
        '서울특별시':'서울','경기도':'경기','인천광역시':'인천',
        '부산광역시':'부산','대구광역시':'대구','광주광역시':'광주',
        '대전광역시':'대전','울산광역시':'울산',
        '세종특별자치시':'세종',
        '강원특별자치도':'강원',
        '충청북도':'충북','충청남도':'충남',
        '전북특별자치도':'전북','전라남도':'전남',
        '경상북도':'경북','경상남도':'경남',
        '제주특별자치도':'제주',
    };
// 저장 키와 조회 범위는 그대로 두고 현재 기기에 있는 단지만 묶는다.
const DONG_MIN=3;
let favoriteCity='',favoriteDong='';
let lastFavoriteState='';
function favoriteViewKey(scope=getScope()){
    return 'apt-favorite-view:'+appDir+':'+scope;
}
function rememberFavoriteView(){
    if(!canFavorite() || window._accessExpired)return;
    const state=JSON.stringify({active:activeFavOnly,city:favoriteCity,dong:favoriteDong});
    if(lastFavoriteState===state)return;
    try{
        const prev=readSlot(localStorage,favoriteViewKey());
        localStorage.setItem(favoriteViewKey(),state);
        if((prev?.city||'')!==favoriteCity || (prev?.dong||'')!==favoriteDong)backupChanged();
        lastFavoriteState=state;
    }catch{}
}
function restoreFavoriteView(){
    activeFavOnly=false;
    lastFavoriteState=favoriteCity=favoriteDong='';
    if(!canFavorite())return;
    try{
        const saved=readSlot(localStorage,favoriteViewKey());
        if(!saved || typeof saved.active!=='boolean')return;
        activeFavOnly=saved.active;
        favoriteCity=typeof saved.city==='string'?saved.city:'';
        favoriteDong=typeof saved.dong==='string'?saved.dong:'';
        if(activeFavOnly)activeRegion='전체';
    }catch{}
}
const sectionTitles=new Map();
const cityOf=g=>capitalRegionKey(g.시도);
const dongOf=g=>g.지역;
function bucketBy(items,key){
    const map=new Map();
    for(const item of items){
        const id=key(item);
        if(!map.has(id))map.set(id,[]);
        map.get(id).push(item);
    }
    return map;
}
function cityOrder(a,b){
    const rank=r=>{const i=REGION_ORDER.indexOf(r);return i<0?REGION_ORDER.length:i;};
    return rank(a)-rank(b)||a.localeCompare(b,'ko');
}
function dongName(g){return [g.시군구,g.동].filter(Boolean).join(' ');}
function renderFavoriteTabs(id,options,active){
    const nav=document.getElementById(id);
    if(!options.length){
        nav.hidden=true;
        if(nav.firstChild)nav.replaceChildren();
        return;
    }
    const focused=nav.contains(document.activeElement);
    const markup=options.map(([key,label,n])=>
        `<button type="button" class="saved-tab" data-key="${htmlSafe(key)}" aria-pressed="${active===key}">${htmlSafe(label)}<span>${n.toLocaleString('ko-KR')}</span></button>`
    ).join('');
    nav.hidden=false;
    if(nav.innerHTML===markup)return;
    nav.innerHTML=markup;
    const target=nav.querySelector('[aria-pressed=true]');
    if(focused)target?.focus({preventScroll:true});
    if(target){
        const box=target.getBoundingClientRect(), bounds=nav.getBoundingClientRect();
        if(box.left<bounds.left||box.right>bounds.right)nav.scrollLeft+=box.left-bounds.left-(bounds.width-box.width)/2;
    }
}
function favoriteSelection(){
    const saved=visibleFavorites();
    const cities=bucketBy(saved,cityOf);
    if(!cities.has(favoriteCity))favoriteCity='';
    const keys=[...cities.keys()].sort(cityOrder);
    const tabs=keys.map(k=>[k,SHORT[k]||k,cities.get(k).length]);
    if(keys.length>1)tabs.unshift(['','전체',saved.length]);
    if(keys.length===1)favoriteCity=keys[0];
    renderFavoriteTabs('favoriteCities',tabs,favoriteCity);
    const selected=cities.get(favoriteCity)||saved;
    const districts=bucketBy(selected,dongOf);
    const sub=[];
    if(favoriteCity && districts.size>1){
        for(const [k,items] of districts){
            if(items[0].동 && items.length>=DONG_MIN)sub.push([k,dongName(items[0]),items.length]);
        }
    }
    if(!sub.some(([key])=>key===favoriteDong))favoriteDong='';
    if(sub.length)sub.unshift(['','전체',selected.length]);
    renderFavoriteTabs('favoriteDongs',sub,favoriteDong);
    return districts.get(favoriteDong)||selected;
}
// 단지 카드의 인덱스를 유지하기 위해 섹션 제목은 카드 배열 밖에 둔다.
function arrangeFavorites(result){
    const ordered=[];
    const cities=bucketBy(result,cityOf);
    for(const key of [...cities.keys()].sort(cityOrder)){
        const rows=cities.get(key);
        const city=htmlSafe(SHORT[key]||key);
        const title=`<h2 class="saved-section"><i aria-hidden="true"></i>${city}<span>${rows.length.toLocaleString('ko-KR')}개 단지</span></h2>`;
        sectionTitles.set(ordered.length,title);
        const groups=bucketBy(rows,dongOf);
        const clustered=new Set();
        for(const [area,items] of groups){
            if(!items[0].동 || (items.length<DONG_MIN && area!==favoriteDong))continue;
            clustered.add(area);
            const idx=ordered.length;
            sectionTitles.set(idx,(sectionTitles.get(idx)||'')+
                `<h3 class="saved-area">${htmlSafe(dongName(items[0]))}<span>${items.length}</span></h3>`);
            ordered.push(...items);
        }
        const rest=rows.filter(g=>!clustered.has(dongOf(g)));
        if(rest.length && rest.length<rows.length)sectionTitles.set(ordered.length,
            `<h3 class="saved-area">그 외 지역<span>${rest.length}</span></h3>`);
        ordered.push(...rest);
    }
    return ordered;
}
function scrollTabs(e){
    const nav=e.currentTarget;
    if(e.ctrlKey||nav.scrollWidth<=nav.clientWidth||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return;
    const before=nav.scrollLeft;
    nav.scrollLeft+=e.deltaY;
    if(before!==nav.scrollLeft)e.preventDefault();
}
function bindFavoriteTabs(){
    for(const id of ['favoriteCities','favoriteDongs']){
        const nav=document.getElementById(id);
        nav.addEventListener('click',e=>{
            const btn=e.target.closest('.saved-tab');
            if(!btn || !activeFavOnly || !canFavorite() || !accessValid())return;
            if(id==='favoriteCities'){
                favoriteCity=btn.dataset.key;
                favoriteDong='';
            }else favoriteDong=btn.dataset.key;
            applyFilters();
        });
        nav.addEventListener('wheel',scrollTabs,{passive:false});
    }
}

function currentRegions(){
    if(getScope()==='capital')return ['전체',...CAPITAL_CHIPS];
    return ['전체',...Array.from(new Set(allGroups.map(g=>g.시도))).sort()];
}
function buildRegionChips(regions) {
    const wrap = document.getElementById('regionFilter');
    if (!wrap) return;

    const capitalOnly = getScope() === 'capital';
    const _showFavChip = canFavorite();
    if (!_showFavChip) activeFavOnly = false;

    /* 시도 표시 순서: 수도권 → 광역시 → 도 → 특별자치 (한눈에 익숙한 순서)
       regions에 없는 시도는 자동 건너뜀 */

    const regionSet = new Set(regions);
    const ordered = capitalOnly
        ? ['전체',...CAPITAL_CHIPS]
        : REGION_ORDER.filter(r => regionSet.has(r));
    /* 전국은 새 시도 추가; 수도권은 항상 3개 칩만 표시 */
    if (!capitalOnly) regions.forEach(r => { if (!ordered.includes(r)) ordered.push(r); });

    /* 시도명 축약 (칩 너비 절약) */


    wrap.innerHTML = [
        /* 즐겨찾기 칩 (항상 첫 번째) */
        _showFavChip ? `<button class="region-chip fav-chip${activeFavOnly?' active':''}" type="button" data-fav="1" aria-pressed="${activeFavOnly}" title="즐겨찾기한 단지만 보기">
            <span class="fav-exit"><span aria-hidden="true">←</span> 전체 목록</span><span class="fav-chip-star">★</span><span class="fav-chip-text">즐겨찾기</span><span class="fav-count"></span>
         </button>` : '',
        /* 지역 칩 — 전국 시도 모두 표시, 가로 스크롤 */
        ...ordered.map(r => {
            const label = r === '전체' ? '전체' : (SHORT[r] || r);
            const selected = r === activeRegion && !activeFavOnly;
            return `<button class="region-chip${selected?' active':''}" data-region="${htmlSafe(r)}" aria-pressed="${selected}"${capitalOnly?' title="선택한 지역을 다시 누르면 수도권 전체 보기"':''}>${htmlSafe(label)}</button>`;
        })
    ].join('');

    updateFavoriteCount();
    if (wrap.dataset.bound) return;
    wrap.dataset.bound = '1';
    wrap.addEventListener('click', (e) => {
        const chip = e.target.closest('.region-chip');
        if (!chip || !accessValid()) return;
        const exiting=temporaryFav;
        if(exiting){
            leaveSearchFavorites();
            document.getElementById('searchInput').value='';
            renderRecentSearchUI();
        }
        if (chip.dataset.fav) {
            if (!canFavorite()) return;
            activeFavOnly = !exiting&&!activeFavOnly;
            if(!activeFavOnly)rememberFavoriteView();
            wrap.scrollLeft=0;
            activeRegion = '전체';
        } else {
            const region = chip.dataset.region;
            if (!region || (region!=='전체'&&!allowedRegion(region))) return;
            activeFavOnly = false;
            activeRegion = getScope()==='capital' && activeRegion===region ? '전체' : region;
        }
        markCategory();
        applyFilters();
    });

    /* ── PC 마우스 드래그 스크롤 ──
       모바일은 터치 스크롤이 네이티브로 작동하지만,
       PC에서는 가로 스크롤이 직관적이지 않으므로
       마우스 클릭+드래그로 좌우 이동 가능하게 처리.
       짧은 클릭(5px 이내)은 칩 클릭으로 판정 → 드래그와 클릭 충돌 방지. */
    let isDragging = false;
    let startX = 0;
    let scrollStart = 0;
    let dragMoved = false;

    wrap.addEventListener('pointerdown',()=>{dragMoved=false;isDragging=false;});
    wrap.addEventListener('pointercancel',()=>{dragMoved=false;isDragging=false;wrap.style.cursor=wrap.style.userSelect='';});
    wrap.addEventListener('mousedown', (e) => {
        /* 버튼 위에서 시작해도 드래그 가능 */
        isDragging = true;
        dragMoved = false;
        startX = e.pageX;
        scrollStart = wrap.scrollLeft;
        wrap.style.cursor = 'grabbing';
        wrap.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const dx = e.pageX - startX;
        if (Math.abs(dx) > 5) dragMoved = true;
        wrap.scrollLeft = scrollStart - dx;
    });

    document.addEventListener('mouseup', () => {
        if (!isDragging) return;
        isDragging = false;
        wrap.style.cursor = '';
        wrap.style.userSelect = '';
    });

    /* 드래그 중 칩 클릭 방지 — 5px 이상 이동했으면 클릭 이벤트 차단 */
    wrap.addEventListener('click', (e) => {
        if (dragMoved && e.detail !== 0) {
            e.stopImmediatePropagation();
            e.preventDefault();
            dragMoved = false;
        }
    }, { capture: true });

    /* 마우스 휠 → 가로 스크롤 변환 (Shift 없이도 작동) */
    wrap.addEventListener('wheel',scrollTabs,{passive:false});
}

/* ════════════════════════════════════════════
   필터 + 정렬
════════════════════════════════════════════ */
// Local Korean query grammar. Monetary values stay in CSV units (만원).
function parseSmartQuery(input){
    if(typeof searchLab!=='undefined')input=searchLab.normalize(input);
    return parseBaseQuery(input);
}
function parseBaseQuery(input){
    if(!input||input.length>256)return null;
    let s=input.toLowerCase().normalize('NFC').replace(/(\d),(?=\d{3})/g,'$1')
        .replace(/(\d+)\s*억\s*(\d{4})(?=\s*(?:이상|이하|초과|미만|원))/g,'$1억 $2만')
        .replace(/(\d+)\s*만\s*원/g,'$1만원')
        .replace(/(\d+)\s*억\s*원/g,'$1억')
        .replace(/저번\s*주|일주일\s*전|1주일?\s*전/g,'지난주')
        .replace(/지난\s*주\s*(?:에\s*비해|와\s*비교해|대비|보다)/g,'지난주 대비 ')
        .replace(/(\d+)\s*천(?=\s*(?:이상|이하|초과|미만|상승|하락|올랐|오른|내린))/g,'$1천만')
        .replace(/올랐어요|올랐어|오른곳|올라간|오른거|올랐던/g,'오른 ')
        .replace(/내렸어요|내렸어|떨어진|내려간|내린거/g,'내린 ')
        .replace(/제곱미터|m²|m2/g,'㎡').replace(/[∼～]/g,'~')
        .replace(/(\d+)\s*~\s*(\d+(?:\.\d+)?)\s*(억|만|평|㎡)/g,'$1$3~$2$3')
        .replace(/(\d+)\s*억\s*(\d+)\s*천(?:만)?/g,(_,a,b)=>(+a*10000 + +b*1000)+'만')
        .replace(/(\d+)\s*천\s*만/g,(_,a)=>(+a*1000)+'만');
    const q={tests:[],labels:[],terms:[],fav:false,change:'',sort:'',error:''};
    q.sources=[];
    const label=(t,raw)=>{q.labels.push(t);if(raw)q.sources.push(raw.trim());};
    const test=(field,op,n)=>{
        q.tests.push({field,op,n});
        if(field==='대출')q.loan=true;
    };
    const money=n=>n>=10000?Math.floor(n/10000)+'억'+(n%10000?(n%10000).toLocaleString('ko-KR')+'만':''):n.toLocaleString('ko-KR')+'만';
    const amount=v=>{
        const [head,tail]=v.replace(/[원\s]/g,'').split('억');
        return Math.round(tail===undefined?parseFloat(head):Number(head)*10000+(parseFloat(tail)||0));
    };
    s=s.replace(/즐겨\s*찾기|관심\s*단지|관심\s*아파트/g,'즐겨찾기');
    s=s.replace(/(?:내\s*)?즐겨찾기(?:에\s*등록된|한|에서|중에서|중|만|에)?/g,m=>{q.fav=true;label('즐겨찾기',m);return ' ';});
    // Parse movements first, before the price/loan grammar can consume their amounts.
    q.weekly=/(?:지난\s*주|전주(?=\s*(?:대비|보다)))/.test(s);
    // Keep adjacent price and movement expressions separate, even after unit expansion.
    s=s.replace(/(\d+\s*억\s*~\s*\d+\s*억)\s+(?=\d+\s*만)/g,'$1 그리고 ')
       .replace(/(\d+)\s*백\s*만/g,(_,n)=>(+n*100)+'만');
    const movement=String.raw`(상승(?:한|순|액|폭)?|오른|올랐던|올라간|하락(?:한|순|액|폭)?|내린|떨어진|하락된)`;
    const cash=String.raw`(\d+(?:\.\d+)?\s*(?:억(?:\s*\d+\s*만)?|만)원?)`;
    const bounds=String.raw`${cash}\s*(?:(?:~|부터|-)\s*${cash}(?:까지|사이)?)?\s*(이상|이하|초과|미만|정확히|이내|까지|부터)?`;
    function delta(word,lo,hi,op){
        if(q.change)q.error='등락 조건은 한 번에 하나씩 지정해 주세요.';
        q.change=/^(상승|오른|올)/.test(word)?'up':'down';
        const direction=q.change==='up'?'상승':'하락';
        if(word.endsWith('순'))q.sort=q.change==='up'?'diff_up':'diff_down';
        q.deltaSource=q.sources.length;
        const n=amount(lo),end=hi?amount(hi):null;
        if(end!==null&&end<n)q.error='변동액 범위는 작은 금액부터 입력해 주세요.';
        const mode=({'까지':'이하','이내':'이하','부터':'이상'})[op]||op||'정확히';
        q.delta=end===null?[[mode,n]]:[['이상',n],['이하',end]];
        const text=money(n)+(end===null?' '+mode:'~'+money(end))+' '+direction+(word.endsWith('순')?'순':'');
        const period=q.weekly?'지난주 대비 ':'';
        label(period+'일반가 '+text,period+text);
        return ' ';
    }
    s=s.replace(new RegExp(bounds+String.raw`\s*`+movement,'g'),(m,lo,hi,op,word,offset,raw)=>{
        const before=raw.slice(0,offset);
        if(/(?:대출|주담대|한도|매매가|하한가|상한가|현재가|현재\s*시세)\s*$/.test(before))return m;
        return delta(word,lo,hi,op);
    });
    s=s.replace(new RegExp(movement+String.raw`(?:이|가|은|는)?\s*`+bounds,'g'),(m,word,lo,hi,op)=>delta(word,lo,hi,op));
    if(q.delta)s=s.replace(/(?:일반가|시세|가격)(?:가|이|는|은)?(?!\s*\d)(?=\s|$)/g,' ');
    s=s.replace(/(?:가장\s*많이\s*)?(오른|올랐던|상승(?:한|순)?|내린|떨어진|하락(?:한|순)?|보합)(?=만|한|인|아파트|단지|\s|[?.!]|$)/g,(m,word)=>{
        const dir=/^(오른|올랐|상승)/.test(word)?'up':word==='보합'?'same':'down';
        if(q.change&&q.change!==dir)q.error='등락 조건은 하나씩 선택해 주세요.';
        q.change=dir;
        label((q.weekly?'지난주 대비 ':'')+'일반가 '+({up:'상승',down:'하락',same:'보합'})[dir]+(/가장|순/.test(m)?'순':''),(q.weekly?'지난주 대비 ':'')+m);
        if(m.includes('가장')||word.endsWith('순'))q.sort=dir==='up'?'diff_up':dir==='down'?'diff_down':'';
        return ' ';
    });
    s=s.replace(/(?:가격|시세)?\s*(저렴한\s*순|낮은\s*순|싼\s*순|비싼\s*순|높은\s*순|최저가순|최고가순)/g,(_,part)=>{
        q.sort=/비싼|높은|최고/.test(part)?'price_desc':'price_asc';
        label(q.sort==='price_desc'?'높은 가격순':'낮은 가격순',_);return ' ';
    });
    s=s.replace(/가장\s*(저렴한|싼|비싼)/g,(_,term)=>{
        q.sort=term==='비싼'?'price_desc':'price_asc';
        label(q.sort==='price_desc'?'높은 가격순':'낮은 가격순',_);return ' ';
    });
    // Treat the first-home qualifier as a search-scoped calculation mode.
    s=s.replace(/(?:생애\s*최초|생초)(?:\s*(?:주택\s*)?(?:구입자?|구매자?))?(?:\s*(?:적용\s*시|적용|조건|기준|시(?=\s|\d|$)|으로|로))?/g,()=>{
        if(!q.firstHome)label('생애최초','생애최초');
        q.firstHome=true;
        return ' ';
    });
    s=s.replace(/전용\s*(\d+(?:\.\d+)?)\s*(?:타입|형)(?=\s|$)/g,'전용 $1㎡ ')
        .replace(/(공급|전용)\s*(\d{2,3})(?=\s+(?:대출|주담대|생초|생애|매매가|시세)|$)/g,'$1 $2㎡')
        .replace(/(\d+)\s*평형대/g,'$1평대')
        .replace(/주택\s*담보\s*대출|주담대|담보\s*대출|대출금(?:액)?/g,'대출')
        .replace(/대출\s*(?:가능\s*)?(?:한도|금액|액)?\s*(?:이|가)?\s*정확히\s*(\d+(?:\.\d+)?\s*억(?:\s*\d+\s*만)?원?)/g,'대출 $1 정확히')
        .replace(/(\d+(?:\.\d+)?\s*(?:억(?:\s*\d+\s*만)?|만)원?)\s*(이상|이하|미만|초과)\s*대출(?=\s*(?:가능|되는|나오|$))/g,'대출 $1 $2')
        .replace(/(1층|일반층)\s*(?:기준\s*)?(?=대출)/g,(_,floor)=>{
            if(q.floor&&q.floor!==floor)q.error='대출 기준은 한 번에 하나만 선택해 주세요.';
            q.floor=floor;label(floor+' 기준',floor);return ' ';
        });
    if(q.firstHome||/대출/.test(s)){
        s=s.replace(/(\d+(?:\.\d+)?\s*(?:억(?:\s*\d+\s*만)?|만원?))\s*대출(?=\s*(?:가능|되는|나오|$))/g,'대출 $1')
           .replace(/대출\s*가능액/g,'대출')
           .replace(/(억|만|원|까지|이상|이하|미만|초과)\s*(?:가능한|가능해요|가능|나오는|나와요|되는)(?=\s|[?.!]|$)/g,'$1 ');
    }
    const implicitLoan=q.firstHome&&!s.includes('대출');
    const moneyPattern=/(?:(대출(?:\s*(?:가능)?\s*(?:금액|한도|액)?)?|일반(?:거래)?가|하한가|상한가|시세|가격|매매가)(?:가|이|는|은)?)?\s*(\d+(?:\.\d+)?\s*(?:억(?:\s*\d+\s*만)?|만)원?)\s*(?:(?:~|부터|에서|-)\s*(\d+(?:\.\d+)?\s*(?:억(?:\s*\d+\s*만)?|만)원?)(?:까지|사이)?)?\s*(이하|이상|미만|초과|까지|부터|이내|대|정확히)?/g;
    s=s.replace(moneyPattern,(m,f,v,end,op)=>{
        const field=(f?.startsWith('대출')||(!f&&implicitLoan))?'대출':f==='하한가'||f==='상한가'?f:'일반가';
        const n=amount(v);
        if(!end&&!op&&!f&&!v.includes('억')&&!v.includes('원'))return m;
        const loanField=field==='대출';
        const source=loanField&&!f?'대출 '+m.trim():m;
        if(end||op==='대'){
            const upper=end?amount(end):n+(v.includes('억')?10000:1000);
            test(field,'이상',n);test(field,end?'이하':'미만',upper);
            label(field+' '+money(n)+(end?'~'+money(upper):'대'),source);
        }else{
            const mode=loanField&&(!op||op==='까지')?'이상':({'까지':'이하','부터':'이상','이내':'이하'})[op]||op||'정확히';
            test(field,mode,n);label(field+' '+money(n)+' '+mode,loanField&&(!op||op==='까지')?'대출 '+money(n)+' 이상':source);
        }
        return ' ';
    });
    s=s.replace(/(공급|전용)?\s*(?:면적)?\s*(\d+(?:\.\d+)?)\s*(㎡|평)(?:형)?\s*(?:(?:~|부터|-)\s*(\d+(?:\.\d+)?)\s*(?:㎡|평)(?:까지)?)?\s*(이하|이상|미만|초과|대|까지|부터)?/g,(m,kind,number,unit,end,op)=>{
        const field=(kind||(unit==='평'?'공급':'전용'))+unit,n=Number(number);
        if(end&&m.split(unit).length!==3)q.error='범위 양쪽에 같은 면적 단위를 사용해 주세요.';
        const mode=op==='까지'?'이하':op==='부터'?'이상':op;
        if(end||!mode||mode==='대'){
            const span=mode==='대'?10:number.includes('.')?0:1;
            if(!span&&!end)test(field,'정확히',n);
            else {test(field,'이상',n);test(field,end?'이하':'미만',end?+end:n+span);}
        }else test(field,mode,n);
        label(field.slice(0,2)+' '+n+(end?'~'+end:'')+unit+(mode||''),m);return ' ';
    });
    const request=/(찾아\s*줘|보여\s*줘|알려\s*줘|찾아주세요|보여주세요|검색해\s*줘|추천해\s*줘)/;
    if(!q.labels.length&&!request.test(s))return null;
    if(!q.labels.length)label('지역·단지');
    s=s.replace(request,' ').replace(/[?!.,]/g,' ').replace(/(에서|에\s*있는|에\s*위치한)(?=\s|$)/g,' ')
        .replace(/(?:지난\s*주|전주(?=\s*(?:대비|보다))|이전|직전)(?:보다|\s*대비)?/g,' ')
        .replace(/아파트(?:들)?(?:만|를|가|중)?/g,' ');
    const skip=/^(단지|단지만|단지를|중|중에서|중에|인|인곳|인거|만|의|가|이|이고|이고요|인만큼|그리고|인것|이면서|시세가?|가격이?|일반가|기준|한|지역|매매|좀|위주로|전국|내|에|에서|과|와|으로|인곳만|있는|곳|곳만|매물|목록|아파트|단지들|순으로)$/;
    q.terms=s.trim().split(/\s+/).filter(t=>t&&!skip.test(t)).map(t=>{
        if(/^(서울|인천|대전|부산|울산|대구|세종)시$/.test(t))return t.slice(0,-1);
        if(/^(강원|제주|전북)도$/.test(t))return t.slice(0,-1);
        return t.replace(/([시군구동읍면])에$/,'$1');
    });
    if(q.terms.some(t=>/대출|이상|이하|초과|미만|이내|한도|평형|만원|^\d+억|또는/.test(t)))q.error='금액과 단위를 확인해 주세요. 예시에서 검색 문장을 선택할 수 있어요.';
    for(const {field} of q.tests){
        const tests=q.tests.filter(t=>t.field===field);
        const low=Math.max(0,...tests.filter(t=>['이상','초과','정확히'].includes(t.op)).map(t=>t.n));
        const high=Math.min(Infinity,...tests.filter(t=>['이하','미만','정확히'].includes(t.op)).map(t=>t.n));
        if(low>high||(low===high&&tests.some(t=>t.n===low&&['초과','미만'].includes(t.op))))q.error='검색 조건이 서로 겹치지 않습니다. 범위를 확인해 주세요.';
    }
    return q;
}

function matchesKeyword(g,t){
    if(g.searchKey.includes(t))return true;
    const compact=t.replace(/[\s()·-]/g,'');
    return !!compact&&!!g.compactKey&&g.compactKey.includes(compact);
}
function firstHomeFor(q){return activeFirstHome||!!q?.firstHome;}
const searchLocations=new Map(Object.entries(SHORT).flatMap(([name,alias])=>[[alias,alias],[name,alias]]));
function smartLocationMatch(g,q,locations){
    return q.terms.every(t=>t==='수도권'?CAPITAL_REGIONS.has(g.시도):locations.has(t)?(SHORT[g.시도]||g.시도)===locations.get(t):matchesKeyword(g,t));
}
function smartValue(row,g,q,field){
    let v;
    if(field==='대출')v=getLoanLimit(q.floor==='1층'?row.하한가Raw:row.일반가Raw,g.regZone,row.일반가Raw,true,firstHomeFor(q));
    else if(field.endsWith('평')||field.endsWith('㎡'))v=parseFloat(row[field.slice(0,2)+(field.endsWith('평')?'평형':'면적')]);
    else v=row[field+'Raw'];
    return v;
}
const compareSmartValue=(v,op,n)=>op==='이상'?v>=n:op==='이하'?v<=n:op==='초과'?v>n:op==='미만'?v<n:v===n;
function matchesRowTests(row,g,q,tests){
    for(const {field,op,n} of tests){
        const v=smartValue(row,g,q,field);
        if(!(v>0)||!compareSmartValue(v,op,n))return false;
    }
    return true;
}
function comparableRow(row){
    return row.diffMid!=null && !!row.일반가Raw && row.일반가Raw-row.diffMid>0;
}
function matchesChange(row,q){
    if(q.delta&&!q.delta.every(([op,n])=>compareSmartValue(Math.abs(row.diffMid),op,n)))return false;
    return q.change==='up'?row.diffMid>0:q.change==='down'?row.diffMid<0:row.diffMid===0;
 }
function smartResults(groups,q){
    if(!q.error&&q.change&&(q.weekly||(typeof compareMode!=='undefined'&&compareMode==='week'))&&typeof hasWeeklyBase!=='undefined'&&!hasWeeklyBase){
        q.waiting=true;
        q.error='지난주 시세를 확인할 수 없습니다.';
    }
    if(q.fav&&!canFavorite()){q.waiting=false;q.error='현재 공유 설정에서는 즐겨찾기를 사용할 수 없습니다.';}
    if(q.error)return [];
    const locations=searchLocations;
    const result=[];
    if(q.change)q.compared=q.maxRise=q.maxFall=0;
    let comparable=false,eligible=false;
    for(const g of groups){
        if(q.fav&&!favSet.has(g.favoriteKey))continue;
        if(!smartLocationMatch(g,q,locations))continue;
        if(!q.tests.length&&!q.change){result.push(g);continue;}
        const rows=g.rows.filter(row=>{
            if(!matchesRowTests(row,g,q,q.tests))return false;
            if(!q.change)return true;
            eligible=true;
            if(!comparableRow(row))return false;
            comparable=true;
            q.compared=(q.compared||0)+1;
            q.maxRise=Math.max(q.maxRise||0,row.diffMid);
            q.maxFall=Math.max(q.maxFall||0,-row.diffMid);
            return matchesChange(row,q);
        });
        if(!rows.length)continue;
        if(rows.length===g.rows.length){result.push(g);continue;}
        let minPrice=Infinity,maxPrice=0,maxUp=0,maxDown=0;
        for(const row of rows){
            if(row.일반가Raw>0){minPrice=Math.min(minPrice,row.일반가Raw);maxPrice=Math.max(maxPrice,row.일반가Raw);}
            maxUp=Math.max(maxUp,row.diffMid||0);maxDown=Math.min(maxDown,row.diffMid||0);
        }
        result.push({...g,rows,minPrice:minPrice===Infinity?0:minPrice,maxPrice,maxUp,maxDown});
    }
    if(q.fav&&!favSet.size)q.error='별표를 눌러 관심 단지를 먼저 등록해 주세요.';
    else if(q.change&&eligible&&!comparable)q.noComparison=true,q.error='비교할 이전 시세가 없습니다. 같은 단지·면적의 두 기준일 자료가 필요합니다.';
    return result;
}

let smartQuery=null;
let hasWeeklyBase=false;
function canSmartSearch(){
    return isAdmin()||!!window._isDeputy||!window._isShareRecipient||window._shareSmart!==false;
}
// Favorite permissions also govern automatically displayed search guidance and history.
function isFavoriteSearch(text){
    return /즐찾|찜\s*(?:한\s*)?(?:목록|단지|아파트|매물)|관심\s*(?:목록|매물)/.test(text)
        || !!parseSmartQuery(text)?.fav;
}
function canOfferSmartSearch(text){return canFavorite()||!isFavoriteSearch(text);}
function visibleRecentSearches(){return canFavorite()?recentSearches:recentSearches.filter(canOfferSmartSearch);}
let lastSmartFavGuideAccess=null,redrawSmartGuideForAccess=null;
function syncSmartFavoriteGuide(force=false){
    const allowed=canFavorite();
    const note=document.getElementById('smartFavGuide');
    if(note)note.hidden=!allowed;
    if(!force&&lastSmartFavGuideAccess===allowed)return;
    lastSmartFavGuideAccess=allowed;
    renderRecentSearchUI();
    redrawSmartGuideForAccess?.();
}
function smartStatus(){
    syncSmartFavoriteGuide();
    const allowed=canSmartSearch(),q=smartQuery;
    document.getElementById('smartGuide').hidden=!allowed;
    document.querySelector('.search-box').classList.toggle('smart-on',allowed);
    const firstBtn=document.getElementById('firstHomeBtn');
    if(firstBtn){
        firstBtn.classList.toggle('active',firstHomeFor(q));
        firstBtn.setAttribute('aria-pressed',String(firstHomeFor(q)));
        firstBtn.title=q?.firstHome?'검색어에 생애최초 적용 중':activeFirstHome?'생애최초 LTV 해제':'생애최초 LTV 적용';
    }
    const bar=document.getElementById('smartStatus');
    document.getElementById('smartShareBtn').hidden=!allowed;
    document.getElementById('smartShareNote').hidden=!allowed||!q;
    bar.hidden=!allowed||!q;
    if(bar.hidden){bar.textContent='';return;}
    const text=[...q.terms,...q.labels,q.loan&&!q.firstHome?(activeFirstHome?'생애최초 적용':'일반 조건'):''].filter(Boolean).join(' · ');
    bar.textContent=(q.waiting?(baseline?.loading?'지난주 확인 중':'비교 자료 없음'):q.error?'조건 확인':filteredGroups.length.toLocaleString()+'개 단지')+' · '+text;
    bar.title=text;
}
function bindSmartSearch(){
    document.getElementById('smartShareBtn').onclick=openPriceShare;
    const dialog=document.getElementById('smartHelp'),input=document.getElementById('searchInput');
    const examples=[
        ['가격','가격 상한','서울 강남구 15억 이하'],
        ['면적','공급면적','경기 30평대 5억 이하 아파트 찾아줘'],
        ['면적','전용면적','인천 전용 84㎡ 3억~6억'],
        ['대출','대출 가능액','서울 장안동 대출 4억'],
        ['대출','1층 기준','서울 장안동 1층 대출 4억'],
        ['면적','단지와 대출','서울 장안동 래미안 30평대 대출 4억'],
        ['대출','생애최초 대출','갈매동 생애최초 대출 6억'],
        ['대출','대출 예상액','구리시에서 대출 가능 금액이 3억 이상인 아파트 보여줘'],
        ['가격','낮은 가격순','서울 래미안 낮은 순'],
        ['등락','하락 단지','남양주시 지난주보다 가격이 하락한 아파트'],
        ['즐겨찾기','상승 순위','내 즐겨찾기 중에서 가장 많이 오른 아파트 알려줘'],
        ['가격','가격 범위','경기 3억~5억 낮은 순'],
        ['면적','복합 조건','서울 강남구 30평대 10억 이하'],
        ['대출','가격과 대출','인천 5억 이하 대출 2억 이상'],
        ['등락','상승 단지','서울 가장 많이 오른 아파트'],
        ['즐겨찾기','예산 내 단지','내 즐겨찾기 5억 이하']
    ];
    const additions=[
        ['가격','서울 송파구 12억~18억','경기 수원시 7억 이하','인천 연수구 5억대','서울 강서구 9억 이하','경기 고양시 4억~7억','부산 해운대구 8억 이하','대전 유성구 6억 이하','대구 수성구 5억~10억'],
        ['면적','서울 마포구 전용 84㎡','경기 성남시 30평대','인천 서구 전용 59㎡','서울 노원구 20평대','경기 용인시 전용 84㎡ 9억 이하','부산 동래구 30평대','광주 북구 전용 84㎡','대전 서구 20평대'],
        ['대출','서울 강남구 대출 4억','경기 하남시 생애최초 5억','인천 부평구 대출 2억 이상','서울 성동구 1층 대출 3억','경기 부천시 대출 3억~4억','대구 달서구 대출 2억 이상','부산 남구 대출 3억','울산 남구 1층 대출 2억'],
        ['등락','남양주시 지난주보다 가격이 5천만원 이상 상승한 아파트','경기도 지난주보다 5,000만원 이상 상승한 아파트','서울 강남구 지난주 대비 1억 이상 하락','인천 연수구 500만원 이상 상승','경기 고양시 1천만원 이상 하락','대전 유성구 500만원 이상 상승','부산 해운대구 1천만원 이상 하락','광주 서구 500만원 이상 상승'],
        ['즐겨찾기','내 즐겨찾기 서울 강동구 10억 이하','내 즐겨찾기 경기 남양주시 30평대','내 즐겨찾기 인천 전용 84㎡','내 즐겨찾기 서울 대출 3억','내 즐겨찾기 경기 500만원 이상 상승','내 즐겨찾기 부산 낮은 순','내 즐겨찾기 대구 5억 이하','내 즐겨찾기 대전 30평대']
    ];
    for(const [topic,...queries] of additions){
        queries.forEach((query,i)=>examples.push([topic,query.split(' ')[0]==='내'?query.split(' ')[2]:query.split(' ')[0],query,i>=5]));
    }
    function recommend(){
        const topics=dialog.querySelector('.query-topics'),list=dialog.querySelector('.smart-examples');
        const suggestions=[];
        const g=filteredGroups[0],row=g?.rows.find(r=>r.일반가Raw>0);
        if(row){
            const area=[SHORT[g.시도]||g.시도,g.시군구,g.동].join(' ').trim();
            const amount=getLoanLimit(row.일반가Raw,g.regZone,row.일반가Raw,true,firstHomeFor(smartQuery));
            const size=Math.floor(parseFloat(row.전용면적));
            const money=n=>n>=10000?Math.floor(n/10000)+'억'+(n%10000?' '+(n%10000)+'만원':''):n+'만원';
            const options=[
                ['단지명',area+' '+g.아파트+' 매매가 '+money(row.일반가Raw)+' 이하'],
                ['전용면적',area+' 전용 '+size+'㎡'],
                ['일반가',area+' 일반가 '+money(row.일반가Raw)+' 정확히'],
                ['공급면적',area+' 공급 '+Math.floor(parseFloat(row.공급면적))+'㎡'],
                ['가격순',area+' 낮은 순'],
                ['전용면적과 가격',area+' 전용 '+size+'㎡ 매매가 '+money(row.일반가Raw)+' 이하'],
                ['가격과 면적',area+' 매매가 '+money(row.일반가Raw)+' 이상 전용 '+size+'㎡'],
                ['예상 대출',area+(smartQuery?.firstHome?' 생애최초':'')+' 대출 '+money(amount)+' 이상']
            ];
            for(const [name,text] of options){
                const query=parseSmartQuery(text);
                if(query&&!query.error&&smartResults([g],query).length)suggestions.push(['현재 결과',name,text]);
            }
        }
        const rows=examples.concat(suggestions).filter(([topic,,query,outside])=>
            (!outside||getScope()==='nationwide')&&(topic!=='즐겨찾기'||canFavorite())&&canOfferSmartSearch(query));
        function select(active){
            for(const item of topics.children)item.setAttribute('aria-pressed',String(item.textContent===active));
            list.replaceChildren();
            for(const [topic,name,query] of rows){
                if(active!=='전체'&&active!==topic)continue;
                const btn=searchButton(query,'',()=>{if(canOfferSmartSearch(query))edit(query);}),tag=document.createElement('span');
                tag.textContent=name;btn.prepend(tag);list.append(btn);
            }
        }
        topics.replaceChildren();
        for(const topic of new Set(['전체',...rows.map(row=>row[0])])){
            topics.append(searchButton(topic,'',()=>select(topic)));
        }
        select('전체');
    }
    const draft=document.getElementById('smartDraft'),chips=document.getElementById('smartParts'),
          hint=document.getElementById('smartHint'),history=document.getElementById('smartHistory');
    function analyze(){
        const text=draft.value.trim(),q=parseSmartQuery(text);
        weeklyNotice(q);
        const parts=(q?q.terms:text.split(/\s+/)).filter(Boolean).map(t=>[t,t]);
        if(q)q.sources.forEach((raw,i)=>parts.push([q.labels[i],raw]));
        // Keep the floor modifier with the loan it qualifies after editing other chips.
        if(q?.floor){
            const floor=parts.findIndex(([label])=>label===q.floor+' 기준');
            if(floor>=0){
                const [tag]=parts.splice(floor,1);
                const loan=parts.findIndex(([label])=>label.startsWith('대출 '));
                if(loan>=0)parts.splice(loan,0,tag);
            }
        }
        chips.replaceChildren();
        const forbiddenFav=!canOfferSmartSearch(text);
        hint.textContent=forbiddenFav?'현재 공유 설정에서는 즐겨찾기를 사용할 수 없습니다.':q?.error||(text?(q?'인식한 조건 · 눌러서 삭제':'기본 키워드 · 눌러서 삭제'):'지역과 가격, 면적 등을 함께 입력해 보세요.');
        hint.classList.toggle('invalid',forbiddenFav||!!q?.error);
        if(text)chips.append(searchButton('전체삭제','query-clear',()=>edit(''),'입력한 검색 조건 전체삭제'));
        parts.forEach(([label],i)=>{
            const remove=()=>{
                const next=parts.filter((_,j)=>j!==i);
                const keepFloor=next.some(([name])=>name.startsWith('대출 '));
                edit(next.filter(([name])=>keepFloor||name!==q?.floor+' 기준').map(p=>p[1]).join(' '));
            };
            chips.append(searchButton(label+' ×','query-part',remove,label+' 조건 삭제'));
        });
    }
    function edit(value){
        draft.value=value;analyze();dialog.scrollTop=0;draft.focus();
        draft.setSelectionRange(value.length,value.length);
    }
    function showHistory(){
        const shown=visibleRecentSearches();
        history.hidden=!shown.length;
        drawSearchChips(history,edit,showHistory,shown);
        const more=document.getElementById('smartMore');
        more.hidden=shown.length<=3;
        more.setAttribute('aria-expanded',String(history.classList.contains('expanded')));
        more.textContent=history.classList.contains('expanded')?'접기':'더보기 ('+shown.length+')';
        more.onclick=()=>{history.classList.toggle('expanded');showHistory();};
    }
    function submit(){
        if(!canSmartSearch()||!accessValid())return;
        const value=draft.value.trim().replace(/[\r\n]+/g,' ');
        if(!canOfferSmartSearch(value)){analyze();draft.focus();return;}
        const q=parseSmartQuery(value);
        if(q?.error){searchLab.rejected(value,q);draft.focus();return;}
        clearTimeout(searchDebounceTimer);
        input.value=value;dialog.close();applyFilters(false,true);searchLab.commit(true);
        if(value)saveRecentSearch(value);
        renderRecentSearchUI();aptMotion.enter(document.getElementById('listBody'));
    }
    draft.oninput=analyze;
    draft.onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();submit();}
    };
    document.getElementById('smartRun').onclick=submit;
    function open(){
        if(!canSmartSearch()||!accessValid()||dialog.open)return;
        syncSmartFavoriteGuide();
        dialog.querySelector('.query-guide').open=false;
        recommend();
        history.classList.remove('expanded');draft.value=input.value;analyze();showHistory();
        dialog.showModal();dialog.scrollTop=0;
    }
    dialog.querySelector('.dismiss').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
    document.getElementById('smartGuide').onclick=open;
    document.getElementById('smartStatus').onclick=open;
    redrawSmartGuideForAccess=()=>{
        if(dialog.open){recommend();showHistory();analyze();}
    };
    smartStatus();
}

function searchSavedDate(){selectBasis('device');}
let temporaryFav=false;
function markCategory(){
    const wrap=document.getElementById('regionFilter');
    wrap.querySelectorAll('.region-chip').forEach(c=>{
        const selected=c.dataset.fav?activeFavOnly:!activeFavOnly&&c.dataset.region===activeRegion;
        c.classList.toggle('active',selected);
        c.setAttribute('aria-pressed',String(selected));
    });
    if(activeFavOnly||activeRegion==='전체')wrap.scrollLeft=0;
}
function leaveSearchFavorites(){
    if(!temporaryFav)return;
    temporaryFav=false;
    restoreFavoriteView();
    activeFavOnly=false;
}
function applyFilters(keepScroll=false,submitted=false) {
    const raw   = document.getElementById('searchInput').value.trim().toLowerCase();
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer=null;
    const newSearch=submitted||lastAppliedSearch!==raw;
    smartQuery=canSmartSearch()?parseSmartQuery(raw):null;
    if(newSearch&&raw){
        const wantsFav=!!smartQuery?.fav&&canFavorite();
        if(!wantsFav)leaveSearchFavorites();
        activeRegion='전체';
        activeFavOnly=wantsFav;
        if(wantsFav){
            temporaryFav=true;
            favoriteCity=favoriteDong='';
        }
        markCategory();
    }else if(temporaryFav&&(!raw||!smartQuery?.fav||!canFavorite())){
        leaveSearchFavorites();
        markCategory();
    }
    if(smartQuery?.weekly&&smartQuery.change&&compareMode!=='week'){
        compareMode='week';
        applyBasis();
    }
    lastAppliedSearch=raw;
    const terms = raw ? raw.split(/\s+/) : [];

    let result = allGroups;

    sectionTitles.clear();
    const regionBar=document.getElementById('regionFilter');
    regionBar.classList.toggle('saved-view',activeFavOnly);
    const favChip=regionBar.querySelector('.fav-chip');
    if(favChip){
        favChip.title=activeFavOnly?'즐겨찾기에서 나가 전체 목록 보기':'즐겨찾기한 단지만 보기';
        if(activeFavOnly)favChip.setAttribute('aria-label','전체 목록으로 돌아가기 · 즐겨찾기 나가기');
        else favChip.removeAttribute('aria-label');
    }
    if(activeFavOnly){
        result=favoriteSelection();
        if(!temporaryFav)rememberFavoriteView();
    }else{
        renderFavoriteTabs('favoriteCities',[],'');
        renderFavoriteTabs('favoriteDongs',[],'');
    }
    syncBackupUI();
    if (!activeFavOnly && activeRegion !== '전체') {
        result = result.filter(g => (getScope() === 'capital' ? capitalRegionKey(g.시도) : g.시도) === activeRegion);
    }

    if(smartQuery)result=smartResults(result,smartQuery);
    else if (terms.length > 0) result = result.filter(g => terms.every(t => matchesKeyword(g,t)));

    if(smartQuery&&!smartQuery.error&&['diff_up','diff_down'].includes(smartQuery.sort||activeSort)&&compareMode==='week'&&!hasWeeklyBase)smartQuery.waiting=true;
    if(smartQuery?.waiting&&!baseline?.failed)ensureWeekly();
    switch (smartQuery?.sort||activeSort) {
        case 'name':      result = [...result].sort((a,b) => a.아파트.localeCompare(b.아파트,'ko')); break;
        case 'price_asc': result = [...result].sort((a,b) => (a.minPrice||Infinity)-(b.minPrice||Infinity)); break;
        case 'price_desc':result = [...result].sort((a,b) => b.maxPrice-a.maxPrice); break;
        case 'diff_up':
            result = result.filter(g => g.maxUp > 0).sort((a,b) => b.maxUp-a.maxUp);
            break;
        case 'diff_down':
            result = result.filter(g => g.maxDown < 0).sort((a,b) => a.maxDown-b.maxDown);
            break;
    }

    filteredGroups = activeFavOnly && !smartQuery?.sort ? arrangeFavorites(result) : result;
    weeklyNotice();
    smartStatus();
    requestAnimationFrame(syncScrollPadding);
    renderInitial(keepScroll);
    searchLab.rendered();
}

/* ════════════════════════════════════════════
   HTML 생성
════════════════════════════════════════════ */
function getPriceRange(g) {
    if (!g.minPrice && !g.maxPrice) return '';
    if (g.minPrice === g.maxPrice) return g.minPrice.toLocaleString('ko-KR')+'만';
    return `${g.minPrice.toLocaleString('ko-KR')} ~ ${g.maxPrice.toLocaleString('ko-KR')}만`;
}

/* 가격 변동 뱃지 생성 헬퍼 */
function diffBadge(diff) {
    if (diff === null || diff === undefined || diff === 0)
        return `<span class="price-diff none">-</span>`;
    const abs = Math.abs(diff).toLocaleString('ko-KR');
    return diff > 0
        ? `<span class="price-diff up">🔺${abs}</span>`
        : `<span class="price-diff down">🔽${abs}</span>`;
}

const htmlSafe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const priceText = n => n ? n.toLocaleString('ko-KR') : '-';
function createGroupHTML(g, index) {
    const priceRange = getPriceRange(g);

    /* 규제지역 배지 + LTV 칩 (카드 헤더)
       생애최초 모드: 규제지역도 LTV 70% 표시 */
    const isRegCard = g.regZone === 'A' || g.regZone === 'B';
    const firstHome=firstHomeFor(smartQuery);
    const ltvPct = (isRegCard && !firstHome) ? 40 : 70;
    const ltvChipCls = (isRegCard && firstHome) ? 'ltv-chip ltv-70 ltv-first' : `ltv-chip ltv-${ltvPct}`;
    const ltvChip = `<span class="${ltvChipCls}">LTV ${ltvPct}%${firstHome && isRegCard ? ' <em class="ltv-fh-mark">생애최초</em>' : ''}</span>`;
    const regBadge = g.regLabel
        ? `<div class="reg-badges">
               <span class="reg-badge reg-${g.regZone}">${g.regLabel}</span>
               ${ltvChip}
           </div>`
        : `<div class="reg-badges">${ltvChip}</div>`;

    // 그룹 내 변동 요약 (일반가 기준, 헤더에 표시)
    const {maxUp,maxDown} = g;
    let groupDiffBadge = '';
    if (maxUp || maxDown) {
        if (maxUp > 0 && maxDown < 0) {
            groupDiffBadge = `<span class="group-diff-badge mixed">🔺🔽 등락</span>`;
        } else if (maxUp > 0) {
            groupDiffBadge = `<span class="group-diff-badge up">🔺${maxUp.toLocaleString('ko-KR')}</span>`;
        } else if (maxDown < 0) {
            groupDiffBadge = `<span class="group-diff-badge down">🔽${Math.abs(maxDown).toLocaleString('ko-KR')}</span>`;
        }
    }

    const fKey = favKey(g);
    const isFav = favSet.has(fKey);
    /* 공유 수신자 + 즐겨찾기 미포함이면 별표 숨김 */
    const _showStar = canFavorite();
    const _starHTML = _showStar
        ? `<button class="fav-star-btn${isFav?' active':''}"
                data-fav-key="${htmlSafe(fKey)}" aria-pressed="${isFav}" aria-label="${isFav?'즐겨찾기 해제':'즐겨찾기 추가'}"
                title="${isFav?'즐겨찾기 해제':'즐겨찾기 추가'}"
                type="button">${isFav?'⭐':'☆'}</button>`
        : '';

    return `
    <div data-group-index="${index}" class="group-item${g.regZone?' has-reg zone-'+g.regZone:''}">
        <div class="group-item-header">
            ${_starHTML}
            <div class="accordion-btn" role="button" tabindex="0" aria-expanded="false">
                <div class="group-title-wrap">
                    <span class="group-apt">${htmlSafe(g.아파트)}</span>
                    <span class="group-region">${htmlSafe(g.지역)}</span>
                    ${regBadge}
                </div>
                <div class="accordion-right">
                    ${groupDiffBadge}
                    ${priceRange?`<span class="price-range-badge">${priceRange}</span>`:''}
                    <span class="row-count-badge">${g.rows.length}개</span>
                    <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                </div>
            </div>
        </div>
        <div class="accordion-content"></div>
    </div>`;
}

function createGroupDetails(g) {
    let rowsHTML = '';
    for (const row of g.rows) {
        const sb = row.suffix ? `<span class="area-suffix">${htmlSafe(row.suffix)}</span>` : '';

        /* 하한가 기준 대출 (1층 기준) */
        const loanLow = getLoanLimit(row.하한가Raw, g.regZone, row.일반가Raw,false,firstHomeFor(smartQuery));
        const loanLowBadge = loanLow
            ? `<span class="loan-badge ${loanLow.cls}">대출 ${loanLow.amtStr}</span>`
            : '';

        /* 일반가 기준 대출 (일반층 기준) */
        const loanMid = getLoanLimit(row.일반가Raw, g.regZone, row.일반가Raw,false,firstHomeFor(smartQuery));
        const loanMidBadge = loanMid
            ? `<span class="loan-badge ${loanMid.cls}">대출 ${loanMid.amtStr}</span>`
            : '';

        /* 대출 행 (풀폭, 3컬럼 아래 별도 배치) */
        const loanRowHTML = (loanLow || loanMid) ? `
            <div class="loan-info-row">
                <span class="loan-info-label">대출 가능액 :</span>
                <div class="loan-tags">
                    ${loanLow ? `<span class="loan-tag ${loanLow.cls}"><em class="loan-tag-label">1층</em>${loanLow.amtStr}</span>` : ''}
                    ${loanMid ? `<span class="loan-tag ${loanMid.cls}"><em class="loan-tag-label">일반</em>${loanMid.amtStr}</span>` : ''}
                </div>
            </div>` : '';

        rowsHTML += `
        <div class="inner-row">
            <div class="inner-main">
                <div class="inner-area">
                    <span class="area-val u-sqm">${htmlSafe(row.공급면적)}㎡</span>
                    <span class="area-divider u-sqm">/</span>
                    <span class="area-val exclusive u-sqm">${htmlSafe(row.전용면적)}㎡</span>
                    <span class="area-val u-pyeong">${htmlSafe(row.공급평형)}</span>
                    <span class="area-divider u-pyeong">/</span>
                    <span class="area-val exclusive u-pyeong">${htmlSafe(row.전용평형)}</span>
                    ${sb}
                </div>
                <div class="inner-prices">
                    <div class="price-box low">
                        <span class="price-label">하한가</span>
                        <span class="price-val">${priceText(row.하한가Raw)}</span>
                        ${diffBadge(row.diffLow)}
                    </div>
                    <div class="price-box mid">
                        <span class="price-label">일반가</span>
                        <span class="price-val">${priceText(row.일반가Raw)}</span>
                        ${diffBadge(row.diffMid)}
                    </div>
                    <div class="price-box high">
                        <span class="price-label">상한가</span>
                        <span class="price-val">${priceText(row.상한가Raw)}</span>
                        ${diffBadge(row.diffHigh)}
                    </div>
                </div>
            </div>
            ${loanRowHTML}
        </div>`;
    }

    return `
            <div class="content-header">
                <span class="header-area">면적 (공급 / 전용)
                    <span class="header-unit-badge u-sqm">㎡</span>
                    <span class="header-unit-badge u-pyeong">평</span>
                </span>
                <span class="header-unit">(단위: 만원)</span>
            </div>
            ${typeof baseline!=='undefined'&&baseline&&compareHint(smartQuery)?'<div class="diff-period">'+htmlSafe(compareHint(smartQuery))+' · 일반가로 등락 검색</div>':''}
            ${rowsHTML}
`;
}

/* ════════════════════════════════════════════
   렌더링
════════════════════════════════════════════ */
function renderInitial(keepScroll) {
    const listBody = document.getElementById('listBody');
    const sentinel = document.getElementById('scrollSentinel');
    const countEl  = document.getElementById('resultCount');

    const previousCount=loadedCount;
    listBody.innerHTML = '';
    loadedCount = 0;

    const total = filteredGroups.length;
    const isFiltered = ['diff_up','diff_down'].includes(activeSort) || activeRegion !== '전체' || activeFavOnly || document.getElementById('searchInput').value.trim() !== '';
    if (countEl) {
        countEl.textContent = isFiltered
            ? `${activeFavOnly?'즐겨찾기 ':''}${total.toLocaleString()}개 단지`
            : `전체 ${allGroups.length.toLocaleString()}개 단지`;
    }

    if (total === 0) {
        if(smartQuery?.waiting||(!smartQuery&&['diff_up','diff_down'].includes(activeSort)&&compareMode==='week'&&!hasWeeklyBase)){
            comparisonUnavailable(listBody,countEl);
        }else if(smartQuery){
            listBody.innerHTML='<div class="empty-state"><span class="empty-icon">✦</span><p></p><small>필터와 조회 지역을 확인하거나 검색 예시를 선택해 주세요.</small><button class="smart-again" type="button">검색 예시 보기</button></div>';
            listBody.querySelector('p').textContent=smartQuery.error||'조건을 모두 만족하는 평형이 없습니다.';
            listBody.querySelector('button').onclick=()=>document.getElementById('smartGuide').click();
            const small=listBody.querySelector('small'),q=smartQuery;
            if(q.compared&&!q.error&&q.delta){
                small.textContent=compareHint(q)+' · '+q.compared+'개 평형 확인 · 일반가 최대 '+(q.change==='up'?'상승액 '+q.maxRise.toLocaleString():'하락액 '+q.maxFall.toLocaleString())+'만 원';
                const maximum=q.change==='up'?q.maxRise:q.maxFall;
                if(maximum>0&&q.delta.length===1&&q.delta[0][0]==='이상'&&maximum<q.delta[0][1]&&q.deltaSource!=null){
                    const direction=q.change==='up'?'상승':'하락';
                    const parts=q.sources.slice();
                    parts[q.deltaSource]=(q.weekly?'지난주 대비 ':'')+maximum+'만원 이상 '+direction;
                    const term=[...q.terms,...parts].join(' ');
                    const parsed=parseSmartQuery(term);
                    if(parsed&&!parsed.error&&parsed.change===q.change&&parsed.weekly===q.weekly&&JSON.stringify(parsed.tests)===JSON.stringify(q.tests)){
                        const btn=document.createElement('button');btn.type='button';btn.className='smart-again best-move';
                        btn.textContent=maximum.toLocaleString()+'만 원 이상 '+direction+' 보기';
                        btn.onclick=()=>{document.getElementById('searchInput').value=term;applyFilters();};
                        small.after(btn);
                    }
                }
                if(compareMode==='week'&&baseline?.local&&baseline.local!==baseline.week?.dateText){
                    const old=document.createElement('button');
                    old.className='smart-again';old.textContent='기기 저장일 '+baseline.local.slice(0,10)+' 대비 검색';
                    old.onclick=searchSavedDate;(listBody.querySelector('.best-move')||small).after(old);
                }
            }
        } else if(activeFavOnly && !visibleFavorites().length){
            listBody.innerHTML = '<div class="empty-state"><span class="empty-icon">⭐</span><p>현재 조회 범위에 즐겨찾기한 단지가 없습니다.</p><small>‘전체 목록’을 누른 뒤 단지 왼쪽의 ☆를 눌러 추가하세요.</small></div>';
        } else if(activeFavOnly){
            listBody.innerHTML='<div class="empty-state"><span class="empty-icon">🔍</span><p>조건에 맞는 즐겨찾기가 없습니다.</p><small>지역 탭, 검색어 또는 정렬 조건을 변경해 보세요.</small></div>';
        } else listBody.innerHTML = `<div class="empty-state"><span class="empty-icon">🔍</span><p>조건에 맞는 시세 정보가 없습니다.</p><small>검색어, 지역 또는 정렬 조건을 변경해 보세요.</small></div>`;
        sentinel.style.display = 'none';
        return;
    }

    if (keepScroll) {
        /* 스크롤 위치 유지 모드: 현재 scrollY를 커버할 만큼 충분히 로드
           카드 평균 높이 ~120px 기준, 여유 있게 계산 */
        const _estCount = Math.ceil((window.scrollY + window.innerHeight * 2) / 100) + LOAD_STEP;
        const _need = Math.min(Math.max(_estCount,previousCount), filteredGroups.length);
        while (loadedCount < _need) loadMore();
    } else {
        loadMore();
        window.scrollTo({top:0,behavior:'instant'});
    }
}

function loadMore() {
    const listBody = document.getElementById('listBody');
    const sentinel = document.getElementById('scrollSentinel');
    const next  = Math.min(loadedCount + LOAD_STEP, filteredGroups.length);
    const slice = filteredGroups.slice(loadedCount, next);
    if (slice.length > 0) listBody.insertAdjacentHTML('beforeend', slice.map((g,i)=>{
        const idx=loadedCount+i;
        return (sectionTitles.get(idx)||'')+createGroupHTML(g,idx);
    }).join(''));
    loadedCount = next;
    sentinel.style.display = loadedCount >= filteredGroups.length ? 'none' : 'block';
}

function setupScrollObserver() {
    const sentinel = document.getElementById('scrollSentinel');
    scrollObserver = new IntersectionObserver(
        entries => { if (entries[0].isIntersecting) loadMore(); },
        { rootMargin: '300px' }
    );
    if (sentinel) scrollObserver.observe(sentinel);
}

/* ════════════════════════════════════════════
   맨위로 버튼
   ─────────────────────────────────────────────
   - 페이지를 300px 이상 내리면 버튼이 나타남
   - 버튼 클릭 시 페이지 상단으로 부드럽게 이동
   - CSS .visible 클래스로 opacity/transform 전환
════════════════════════════════════════════ */

/** 스크롤 위치 기준값 (px): 이 값 이상 내려가면 버튼 표시 */
const SCROLL_TOP_THRESHOLD = 300;

/**
 * setupScrollTopBtn
 * DOMContentLoaded 이후 한 번 호출.
 * scroll 이벤트에서 버튼 표시/숨김을 제어하고
 * 클릭 시 window.scrollTo smooth 로 상단 이동.
 */
function setupScrollTopBtn() {
    const top=document.getElementById('scrollTopBtn');
    const refresh=document.getElementById('hardRefreshBtn');
    let preventRepeatUntil=0;
    function sync(){
        const hide=window.scrollY<=SCROLL_TOP_THRESHOLD;
        if(top.hidden!==hide)top.hidden=hide;
    }
    window.addEventListener('scroll',sync,{passive:true});
    window.addEventListener('pageshow',sync);
    sync();
    refresh.addEventListener('click',e=>{
        if(e.detail && performance.now()<preventRepeatUntil)return;
        void reloadAppCache();
    });
    top.addEventListener('click',()=>{
        // A second tap in the same spot after scrolling up must not reload the app.
        preventRepeatUntil=performance.now()+650;
        window.scrollTo({top:0,behavior:aptMotion.enabled()?'smooth':'instant'});
    });
}

/* ════════════════════════════════════════════
   임시 공유 링크 생성 & 모달
   ────────────────────────────────────────────
   네 가지 상태를 명시적으로 구분해서 모달 노출을 엄격히 제어.

   ① 부관리자 수신자  (토큰에 deputy=true)
      공유 버튼 → 풀 모달, 단 기간 최대 180일 (부관리자 본인은 무기한)
      부관리자가 생성한 링크의 수신자는 → 기존 "일반 수신자" 동작
      (부관리자 체인이 끊김: 재-재공유는 복사만)

   ② 일반 수신자       (토큰 있음 + deputy=false)
      공유 버튼 → 받은 링크 그대로 복사

   ③ 관리자            (검색창 "관리자" 입력 + 토큰 없음)
      공유 버튼 → 풀 모달 (기간/즐겨찾기/PWA/부관리자 토글)

   ④ 비관리자 방문자   (토큰 없음 + 관리자 아님)
      공유 버튼 → 현재 페이지 URL만 복사, 모달 노출 안 됨
      → 삼성 인터넷 등 일반 방문자에게 모달 노출되던 문제 원천 차단

   ▶ 만료 문구: app_src.js 상단 SHARE_EXPIRED_MSG 수정
════════════════════════════════════════════ */
function displayShareResult({scope,exp,deputy,allowPwa,includeFavs}){
    const showRates=deputy || document.getElementById('shareRatesToggle').checked;
    const smart=deputy||document.getElementById('shareSmartToggle').checked;
    const payload={scope,exp,deputy,allowPwa:deputy||allowPwa,includeFavs:deputy||includeFavs,showRates,smart,destroyOnInstall:false};
    const url=appLink(shareEncrypt(payload));
    const d=new Date(exp);
    const flags=deputy ? ['👤 부관리자 링크','사용 기간 제한 없음','설치·즐겨찾기·금리 허용'] : [
        '만료 '+d.toLocaleDateString('ko-KR')+' '+d.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}),
        allowPwa && '📲 PWA 설치 허용',includeFavs && '⭐ 즐겨찾기 허용',
        showRates?'금리 표시':'금리 숨김',smart?'스마트 검색 허용':'기본 검색만',window._isDeputy && '👤 부관리자 발행'
    ];
    document.getElementById('shareExpLabel').textContent=[...flags,scopeName(scope)].filter(Boolean).join('  ·  ');
    document.getElementById('shareLinkInput').value=SHARE_COPY_TEMPLATE(url,scope);
    document.getElementById('shareUrlOnlyBtn').dataset.url=url;
    document.getElementById('shareCopyBtn').disabled=false;
    document.getElementById('shareCopyMsg').style.display='none';
    document.getElementById('shareResultBox').style.display='flex';
    aptMotion.enter(document.getElementById('shareResultBox'));
}
function openShareModal(modal){
    modal.classList.add('open');
    modal.querySelector('#shareResultBox').style.display='none';
    modal.querySelector('#shareCopyMsg').style.display='none';
    modal.querySelector('.share-modal-card').scrollTop=0;
}
// Preserve the prior ordinary-share choices separately from the mandatory deputy privileges.
let ordinaryShareChoices=null;
function syncShareRole(){
    const deputy=document.getElementById('shareDeputyToggle');
    const fav=document.getElementById('shareFavToggle'),pwa=document.getElementById('sharePwaToggle');
    const duration=document.getElementById('shareDuration'),unit=document.getElementById('shareUnit');
    const issuingDeputy=!!window._isShareRecipient&&!!window._isDeputy;
    const grantingDeputy=isAdmin()&&!issuingDeputy&&deputy.checked;
    if(grantingDeputy){
        if(!ordinaryShareChoices)ordinaryShareChoices={fav:fav.checked,pwa:pwa.checked};
        fav.checked=pwa.checked=true;
    }else if(ordinaryShareChoices){
        fav.checked=ordinaryShareChoices.fav;pwa.checked=ordinaryShareChoices.pwa;
        ordinaryShareChoices=null;
    }
    fav.disabled=pwa.disabled=duration.disabled=unit.disabled=grantingDeputy;
    document.getElementById('shareDurationHint').textContent=grantingDeputy
        ?'부관리자는 유효기간과 관계없이 계속 이용할 수 있습니다.'
        :issuingDeputy?'일 단위로 최대 '+DEPUTY_MAX_DAYS+'일까지 발급할 수 있습니다.'
        :'예) 1 = 하루(24시간) · 7 = 일주일';
    document.getElementById('shareDeputyHint').style.display=grantingDeputy?'flex':'none';
    document.getElementById('shareSmartWrap').hidden=document.getElementById('shareRatesWrap').hidden=!(issuingDeputy||(isAdmin()&&!grantingDeputy));
}
function bindShareOptions(modal,closeBtn){
    const sync=()=>{
        syncShareRole();
        document.getElementById('shareResultBox').style.display='none';
        document.getElementById('shareUrlOnlyBtn').dataset.url='';
        document.getElementById('shareLinkInput').value='';
        document.getElementById('shareCopyBtn').disabled=true;
    };
    if(!modal.dataset.optionsBound){
        modal.dataset.optionsBound='1';
        const close=()=>modal.classList.remove('open');
        closeBtn.addEventListener('click',close);
        modal.addEventListener('click',e=>{if(e.target===modal)close();});
        modal.addEventListener('input',sync);
        modal.addEventListener('change',sync);
    }
    sync();
}

function bindCopyActions(copyBtn, linkInput, copyMsg, safeCopy) {
    let messageTimer, labelTimer;
    /* 메시지 전체 복사 */
    copyBtn.addEventListener('click', async () => {
        const ok = await safeCopy(linkInput.value);
        copyMsg.textContent = ok
            ? '✅ 클립보드에 복사됐습니다. 카카오톡 · 문자에 붙여넣기 하세요!'
            : '❌ 복사 실패. 텍스트를 길게 눌러 직접 복사해 주세요.';
        copyMsg.style.display = 'block';
        clearTimeout(messageTimer);
        messageTimer=setTimeout(() => { copyMsg.style.display = 'none'; }, 2500);
    });

    /* URL만 복사 */
    const urlBtn = document.getElementById('shareUrlOnlyBtn');
    const orig = urlBtn?.textContent;
    urlBtn?.addEventListener('click', async () => {
        const url = urlBtn?.dataset.url || '';
        if (!url) return;
        const ok = await safeCopy(url);
        clearTimeout(labelTimer);
        urlBtn.textContent = ok ? '✅ 복사됨!' : '❌ 복사 실패';
        labelTimer=setTimeout(() => { urlBtn.textContent = orig; }, 2000);
    });
}

function setupShareBtn() {
    const openBtn   = document.getElementById('shareBtnOpen');
    const modal     = document.getElementById('shareModal');
    const closeBtn  = document.getElementById('shareCloseBtn');
    const genBtn    = document.getElementById('shareGenBtn');
    const copyBtn   = document.getElementById('shareCopyBtn');
    const linkInput = document.getElementById('shareLinkInput');
    const copyMsg   = document.getElementById('shareCopyMsg');
    if (!openBtn) return;

    /* ── 헬퍼: 안전한 클립보드 복사 (HTTPS / fallback 모두 지원) ── */
    const safeCopy = async (text,host = document.body) => {
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (_) {}
        try {
            const tmp = document.createElement('textarea');
            tmp.value = text;
            tmp.style.cssText = 'position:fixed;top:-9999px;opacity:0';
            host.appendChild(tmp);
            try { tmp.select(); return document.execCommand('copy'); }
            finally { tmp.remove(); }
        } catch (_) { return false; }
    };

    /* ════ ① 부관리자 수신자 ════
       풀 모달을 쓰되, 기간 최대 180일(일 단위만), 부관리자 토글 숨김 */
    if (window._isShareRecipient && window._isDeputy) {
        bindDeputyModal({
            openBtn, modal, closeBtn, genBtn, copyBtn, linkInput, copyMsg,
            safeCopy,
        });
        return;
    }

    // General visitors can share the public address. Recipients keep the original terms.
    if (!isAdmin()) {
        openBtn.title = '링크 공유 또는 복사';
        openBtn.setAttribute('aria-label',openBtn.title);
        openBtn.addEventListener('click', () => {
            if (!accessValid()) return;
            const recipient = !!window._isShareRecipient;
            const url = recipient ? window._shareOrigUrl : new URL('./',location.href).href;
            if (!url || url === 'null') return showToast('받은 링크를 다시 열어 주세요.');
            const dlg = document.createElement('dialog');
            dlg.className = 'link-options';
            dlg.setAttribute('aria-label','아파트 시세표 공유');
            dlg.innerHTML = '<h3>아파트 시세표 공유</h3><p></p><input readonly aria-label="공유 주소"><div role="status"></div><button class="send">기기로 공유</button><button class="copy">링크 복사</button><button class="close">닫기</button>';
            dlg.querySelector('p').textContent = recipient ? '받은 링크의 열람 지역과 사용 기간이 유지됩니다.' : '아파트 시세표 주소를 공유합니다.';
            const field = dlg.querySelector('input');
            const feedback = dlg.querySelector('[role=status]');
            const send = dlg.querySelector('.send');
            field.value = url;
            field.onclick = () => field.select();
            send.hidden = typeof navigator.share !== 'function';
            send.onclick = async () => {
                if (!accessValid()) return dlg.close();
                try {
                    await navigator.share({title:'아파트 시세표',url});
                    dlg.close();
                } catch (err) {
                    if (err.name !== 'AbortError') feedback.textContent = '링크 복사를 이용해 주세요.';
                }
            };
            dlg.querySelector('.copy').onclick = async () => {
                if (!accessValid()) return dlg.close();
                const ok = await safeCopy(url,dlg);
                feedback.textContent = ok ? '링크를 복사했습니다.' : '주소를 길게 눌러 직접 복사해 주세요.';
                if (!ok) { field.focus(); field.select(); }
            };
            dlg.querySelector('.close').onclick = () => dlg.close();
            dlg.onclose = () => dlg.remove();
            document.body.append(dlg);
            dlg.showModal();
        });
        return;
    }

    /* ════ ③ 관리자 모드 ════ */

    const scopeSelect = document.getElementById('shareScope');
    scopeSelect.disabled = false;
    scopeSelect.value = getScope();
    bindShareOptions(modal,closeBtn);

    openBtn.addEventListener('click', async () => {
        if (!await checkAdmin()) return;
        openShareModal(modal);
    });
    if (modal.dataset.adminBound === '1') return;
    modal.dataset.adminBound='1';
    document.getElementById('shareDeputyWrap')?.style.setProperty('display','flex');
    syncShareRole();

    /* 링크 생성 (관리자)
       ─────────────────────────────────────────
       부관리자 토글 ON  → 1~3번 유효성 검사 스킵, exp 100년(영구 사용)
       부관리자 토글 OFF → 1~3번 유효성 검사 실행, 설정 기간대로 exp 적용
       URL 단축 없음 → 직접 암호화 링크 사용 (안정성 최우선)
       ───────────────────────────────────────── */
    genBtn.addEventListener('click', async () => {
        if (!await checkAdmin() || !modal.classList.contains('open')) return;
        const _deputy   = document.getElementById('shareDeputyToggle')?.checked || false;
        const _inclFav  = document.getElementById('shareFavToggle')?.checked    || false;
        const _allowPwa = document.getElementById('sharePwaToggle')?.checked    || false;

        let exp;

        if (_deputy) {
            /* 부관리자 본인은 무기한: exp는 구버전 호환용 값이며 검증에서 무시된다. */
            exp = Date.now() + 365 * 100 * 24 * 60 * 60 * 1000;
        } else {
            /* 일반 공유 → 기간 유효성 검사 */
            const dur  = Math.max(1, parseInt(document.getElementById('shareDuration').value) || 1);
            const unit = parseInt(document.getElementById('shareUnit').value);
            exp = Date.now() + dur * unit;
        }

        const scope = scopeSelect.value === 'capital' ? 'capital' : 'nationwide';
        displayShareResult({scope,exp,deputy:_deputy,allowPwa:_deputy||_allowPwa,
            includeFavs:_deputy||_inclFav});
    });

    bindCopyActions(copyBtn, linkInput, copyMsg, safeCopy);
}

/* ════════════════════════════════════════════
   부관리자(Deputy) 모달 바인딩
   ────────────────────────────────────────────
   관리자가 발급한 deputy=true 토큰을 가진 수신자 전용.
   풀 모달을 쓰되 다음 제약 적용:

     ① 부관리자 토글: display:none (부관리자는 다른 부관리자를 만들 수 없음)
     ② Deputy 힌트 박스: display:none (불필요한 안내 숨김)
     ③ 단위: '일(기본)' 만 사용 (분/시간 제거)
     ④ 기간: 최대 180일 — 초과 시 전문적 안내 문구 + 생성 차단
     ⑤ 금리·즐겨찾기·PWA 토글: 자유 설정 가능 (유효성 검사 없음)
     ⑥ URL 단축 없음: 직접 암호화 링크 사용

   발행되는 새 토큰: deputy=false → 수신자는 '일반 수신자' 동작 (복사만)
════════════════════════════════════════════ */
function bindDeputyModal(ctx) {
    const { openBtn, modal, closeBtn, genBtn, copyBtn, linkInput, copyMsg,
            safeCopy } = ctx;

    /* ── UI 초기화: 부관리자 토글/힌트 숨김 ── */
    const deputyWrap = document.getElementById('shareDeputyWrap');
    const deputyHint = document.getElementById('shareDeputyHint');
    if (deputyWrap) deputyWrap.style.display = 'none';
    if (deputyHint) deputyHint.style.display = 'none';
    document.getElementById('shareDeputyToggle').checked=false;

    const scopeSelect = document.getElementById('shareScope');
    scopeSelect.value = getScope();
    scopeSelect.disabled = getScope() === 'capital';
    bindShareOptions(modal,closeBtn);

    /* ── 단위 선택: 일(day)만 남기고 분/시간 제거 ── */
    const unitSel  = document.getElementById('shareUnit');
    const durInput = document.getElementById('shareDuration');
    if (unitSel) {
        /* 기존 옵션 중 '일' 이외 제거 */
        const opts = unitSel.querySelectorAll('option');
        opts.forEach(o => {
            if (o.value !== '86400000') o.remove();
        });
        unitSel.value = '86400000';
    }
    /* 기간 입력: 180일 상한 */
    if (durInput) {
        durInput.max = String(DEPUTY_MAX_DAYS);
        if (parseInt(durInput.value) > DEPUTY_MAX_DAYS) durInput.value = String(DEPUTY_MAX_DAYS);
    }

    /* 모달 제목 변경 (부관리자용) */
    const titleEl = modal?.querySelector('.share-modal-title');
    if (titleEl) {
        titleEl.innerHTML = titleEl.innerHTML.replace('임시 공유 링크 생성', '공유 링크 생성');
    }

    /* 모달 열기 */
    openBtn.addEventListener('click', () => {
        openShareModal(modal);
    });


    if(modal.dataset.deputyBound==='1')return;
    modal.dataset.deputyBound='1';
    /* 링크 생성 (부관리자 — 180일 상한 제한) */
    genBtn.addEventListener('click', () => {
        if (!accessValid()||!window._isDeputy||!modal.classList.contains('open')) return;
        const dur = Math.max(1, parseInt(durInput?.value) || 1);

        /* 무기한 부관리자의 구버전 exp는 만료 조건이 아니다. 하위 일반 링크만 상한 적용. */
        if (dur*86400000 > DEPUTY_MAX_MS) {
            durInput.value = String(DEPUTY_MAX_DAYS);
            showToast('공유 기간은 최대 '+DEPUTY_MAX_DAYS+'일까지 설정할 수 있습니다.');
            return;
        }

        const exp = Date.now() + dur * 86400000;
        const scope = getScope() === 'capital' || scopeSelect.value === 'capital' ? 'capital' : 'nationwide';

        const _inclFav  = document.getElementById('shareFavToggle')?.checked || false;
        const _allowPwa = document.getElementById('sharePwaToggle')?.checked || false;

        displayShareResult({scope,exp,deputy:false,allowPwa:_allowPwa,includeFavs:_inclFav});
    });

    bindCopyActions(copyBtn, linkInput, copyMsg, safeCopy);
}

/* ════════════════════════════════════════════
   공유 링크 프리뷰 페이지
   ────────────────────────────────────────────
   ▶ PREVIEW_SEC : 자동 이동 대기 시간(초)
   ▶ 문구 수정   : spp-title / spp-desc 내 텍스트
════════════════════════════════════════════ */
const PREVIEW_SEC = 10;

function showSharePreview() {
    const splash = document.getElementById('splashOverlay');
    if (!splash) { startApp(); return; }

    splash.classList.remove('hide');
    splash.style.opacity    = '1';
    splash.style.visibility = 'visible';

    splash.innerHTML = `
        <div class="share-preview-page">
            <p class="spp-badge">임시 공유 링크</p>
            <div class="spp-icon">📊</div>
            <h2 class="spp-title">아파트  시세표</h2>
            <p class="spp-desc">
                Preview를 클릭하거나<br>
                <span id="shareCountdown">${PREVIEW_SEC}</span>초 뒤 페이지가<br>
                자동으로 이동됩니다.
            </p>
            <button id="sharePreviewBtn" class="spp-btn">Preview →</button>
            <p class="spp-notice">⏱ 유효 기간이 있는 임시 링크입니다</p>
        </div>`;

    /* ── 이중 실행 방지 guard ── */
    let started = false;
    const go = () => {
        if (started) return;
        started = true;
        clearInterval(timer);
        startApp();
    };

    /* 카운트다운 */
    let count = PREVIEW_SEC;
    const timer = setInterval(() => {
        count--;
        const el = document.getElementById('shareCountdown');
        if (el) el.textContent = count;
        if (count <= 0) go();
    }, 1000);

    /* 버튼 once 옵션으로 중복 등록 방지 */
    document.getElementById('sharePreviewBtn')
        .addEventListener('click', go, { once: true });
}

/* 프리뷰 완료 후 실제 앱 시작 */
function startApp() {
    hideSplash();
    initialData();
}

/* ════════════════════════════════════════════
   즐겨찾기 유틸
════════════════════════════════════════════ */
function favKey(g) { return g.favoriteKey; }

function canFavorite(){
    return isAdmin() || !!window._isDeputy || !window._isShareRecipient || !!window._shareIncludeFavs;
}
// Share one snapshot across the counter, tabs and empty state. CSV reload replaces allGroups.
let favoriteSnapshot=null;
function visibleFavorites(){
    if(favoriteSnapshot?.groups!==allGroups || favoriteSnapshot.set!==favSet){
        const items=favSet.size?allGroups.filter(g=>favSet.has(favKey(g))):[];
        favoriteSnapshot={groups:allGroups,set:favSet,items};
    }
    return favoriteSnapshot.items;
}
function updateFavoriteCount(){
    const el=document.querySelector('#regionFilter .fav-count');
    if(!el)return;
    el.textContent=visibleFavorites().length.toLocaleString('ko-KR');
}
function syncFavoriteAccess(){
    syncSmartFavoriteGuide();
    if(!allGroups.length || window._accessExpired)return;
    if(!!document.querySelector('#regionFilter .fav-chip')===canFavorite()){
        if(document.getElementById('smartGuide').hidden===canSmartSearch())applyFilters();
        return;
    }
    loadFavorites();
    buildRegionChips(currentRegions());
    applyFilters();
}
function loadFavorites() {
    restoreFavoriteView();
    if(!canFavorite()){favSet=new Set();return;}
    try {
        const raw = localStorage.getItem(FAV_KEY);
        favSet = new Set(raw ? JSON.parse(raw) : []);
    } catch { favSet = new Set(); }
}

function saveFavorites() {
    favoriteSnapshot=null;
    if(!canFavorite())return;
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...favSet])); backupChanged(); } catch { showToast('이 기기에 즐겨찾기를 저장할 수 없습니다.'); }
}

/* ════════════════════════════════════════════
   최근 검색어 유틸
════════════════════════════════════════════ */
function recentSlot(){
    if(!window._isShareRecipient)return [localStorage,RECENT_KEY];
    return [localStorage,RECENT_KEY+':'+appDir+':'+(window._isDeputy?'deputy':'general')];
}
function loadRecentSearches() {
    try {
        const [store,key]=recentSlot();
        const prior=readSlot(store,key);
        recentSearches=Array.isArray(prior)?prior.filter(t=>typeof t==='string').slice(0,RECENT_MAX):[];
    } catch { recentSearches=[]; }
    renderRecentSearchUI();
}
function updateRecentSearches(next) {
    recentSearches=next;
    try {
        const [store,key]=recentSlot();
        store.setItem(key,JSON.stringify(next));
    } catch {}
    renderRecentSearchUI();
}
function saveRecentSearch(term) {
    if(!term||term.length>256||!canOfferSmartSearch(term))return;
    if(recentSearches[0]===term){renderRecentSearchUI();return;}
    updateRecentSearches([term,...recentSearches.filter(t=>t!==term)].slice(0,RECENT_MAX));
}
function removeRecentSearch(term) {
    updateRecentSearches(recentSearches.filter(t=>t!==term));
}

function searchButton(text,cls,fn,aria){
    const btn=document.createElement('button');
    btn.type='button';btn.className=cls;btn.textContent=text;btn.onclick=fn;
    if(aria)btn.setAttribute('aria-label',aria);
    return btn;
}
function drawSearchChips(container,choose,refresh,terms=visibleRecentSearches()){
    container.replaceChildren();
    if(!terms.length)return;
    const list=document.createElement('div');
    list.className='recent-chips';
    container.append(searchButton('전체삭제','query-clear',()=>{
        // Do not delete hidden favorite-related entries when that permission is off.
        updateRecentSearches(recentSearches.filter(text=>!canOfferSmartSearch(text)));refresh?.();
    },'표시된 최근 검색어 전체삭제'),list);
    for(const text of terms){
        const pair=document.createElement('span');
        pair.className='recent-chip';
        const pick=searchButton(text,'recent-chip-text',()=>{if(canOfferSmartSearch(text))choose(text);});
        pick.title=text;
        pair.append(pick,searchButton('×','recent-chip-del',()=>{
            removeRecentSearch(text);refresh?.();
        },text+' 삭제'));
        list.append(pair);
    }
}
function renderRecentSearchUI(){
    const container=document.getElementById('recentSearchWrap'),inp=document.getElementById('searchInput');
    if(!container)return;
    const shown=visibleRecentSearches();
    const visible=!inp.value.trim()&&shown.length;
    container.style.display=visible?'flex':'none';
    if(!visible){container.replaceChildren();return;}
    drawSearchChips(container,text=>{
        clearTimeout(searchDebounceTimer);
        inp.value=text;saveRecentSearch(text);applyFilters(false,true);searchLab.commit();
        aptMotion.enter(document.getElementById('listBody'));
    },undefined,shown);
}

/* ════════════════════════════════════════════
   투데이 방문자 카운터
   ────────────────────────────────────────────
   분류 기준 (3종):
     관리자 접속   (d-YYYYMMDD)  : isAdmin() === true
     부관리자 접속 (dp-YYYYMMDD) : 부관리자 토큰(_isDeputy)
     공유링크 접속 (s-YYYYMMDD)  : 일반 수신자 + 비관리자 일반 방문자

   중복 방지:
     관리자/부관리자 → localStorage (같은 기기에서 당일 1회)
     공유/일반       → sessionStorage (탭 격리)

   재분류:
     일반 접속 후 검색창에 "관리자" 입력 → 공유 1 감소, 관리자 1 증가
════════════════════════════════════════════ */

function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + m + day; // 예: 20260408
}

/**
 * 페이지 로드 시 1회 호출
 * @param {'admin'|'deputy'|'share'} visitType
 */
async function trackTodayVisit(visitType) {
    if (!FIREBASE_URL) return;

    const date = getTodayKey();
    /* Firebase 키: d-날짜(관리자), dp-날짜(부관리자), s-날짜(공유) */
    const prefixMap = { admin: 'd-', deputy: 'dp-', share: 's-' };
    const apiKey = (prefixMap[visitType] || 's-') + date;

    const dupKey  = '_today_hit_' + apiKey;
    /* 관리자/부관리자 → localStorage, 공유 → sessionStorage */
    const storage = visitType === 'share' ? sessionStorage : localStorage;
    if (storage.getItem(dupKey)) return;

    try {
        const path = `${FIREBASE_URL}/${COUNT_NS}/${apiKey}.json`;
        const cur  = await fetch(path).then(r => r.json()).catch(() => 0);
        const next = (typeof cur === 'number' ? cur : 0) + 1;
        const res  = await fetch(path, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(next),
        });
        if (res.ok) {
            storage.setItem(dupKey, '1');
            if (visitType !== 'share') cleanOldHitKeys();
        }
    } catch (_) {}
}

/**
 * 관리자 모드 활성화 시 재분류
 * 시나리오: 일반 링크로 접속 (→ 공유) → "관리자" 입력 → 관리자로 재분류
 */
async function reclassifyToDirectVisit() {
    if (!FIREBASE_URL) return;

    const date     = getTodayKey();
    const adminKey = 'd-' + date;
    const shareKey = 's-' + date;
    const adminDup = '_today_hit_' + adminKey;
    const shareDup = '_today_hit_' + shareKey;

    if (localStorage.getItem(adminDup)) return;

    try {
        /* ① 공유 카운트에서 자기 기여분 감소 */
        if (sessionStorage.getItem(shareDup)) {
            const sharePath = `${FIREBASE_URL}/${COUNT_NS}/${shareKey}.json`;
            const shareCur  = await fetch(sharePath).then(r => r.json()).catch(() => 0);
            if (typeof shareCur === 'number' && shareCur > 0) {
                await fetch(sharePath, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(shareCur - 1),
                });
            }
            sessionStorage.removeItem(shareDup);
        }

        /* ② 관리자 카운트 +1 */
        const adminPath = `${FIREBASE_URL}/${COUNT_NS}/${adminKey}.json`;
        const adminCur  = await fetch(adminPath).then(r => r.json()).catch(() => 0);
        const adminNext = (typeof adminCur === 'number' ? adminCur : 0) + 1;
        const res = await fetch(adminPath, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(adminNext),
        });
        if (res.ok) {
            localStorage.setItem(adminDup, '1');
        }
    } catch (_) {}
}

/* localStorage에서 오래된 _today_hit_ 키 정리 */
function cleanOldHitKeys() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const cutStr = cutoff.getFullYear()
        + String(cutoff.getMonth()+1).padStart(2,'0')
        + String(cutoff.getDate()).padStart(2,'0');
    Object.keys(localStorage).forEach(k => {
        if (k.startsWith('_today_hit_d') || k.startsWith('_today_hit_dp')) {
            const dateStr = k.replace(/^_today_hit_d[p]?-/, '');
            if (dateStr < cutStr) localStorage.removeItem(k);
        }
    });
}

/* ════════════════════════════════════════════
   투데이 팝업 — 관리자 / 부관리자 / 공유링크 3분류 표시
════════════════════════════════════════════ */
async function showTodayVisitorPopup() {
    document.getElementById('todayPopup')?.remove();

    const popup = document.createElement('div');
    popup.id = 'todayPopup';
    popup.className = 'today-popup';
    popup.innerHTML = `
        <div class="tp-header">
            <span class="tp-title">📊 오늘 방문자</span>
            <button class="tp-close" onclick="document.getElementById('todayPopup')?.remove()">✕</button>
        </div>
        <div class="tp-body">
            <div class="tp-rows">
                <div class="tp-row">
                    <span class="tp-label">👑 관리자 접속</span>
                    <span class="tp-val" id="tpAdmin"><span class="tp-spinner-sm"></span></span>
                </div>
                <div class="tp-divider"></div>
                <div class="tp-row">
                    <span class="tp-label">👤 부관리자 접속</span>
                    <span class="tp-val" id="tpDeputy"><span class="tp-spinner-sm"></span></span>
                </div>
                <div class="tp-divider"></div>
                <div class="tp-row">
                    <span class="tp-label">🔗 공유링크 접속</span>
                    <span class="tp-val" id="tpShare"><span class="tp-spinner-sm"></span></span>
                </div>
                <div class="tp-divider"></div>
                <div class="tp-row tp-row-total">
                    <span class="tp-label">합계</span>
                    <span class="tp-val tp-total" id="tpTotal">-</span>
                </div>
            </div>
            <p class="tp-date">${new Date().toLocaleDateString('ko-KR')} 기준</p>
            <p class="tp-hint">같은 기기/탭 당일 중복 집계 제외</p>
        </div>`;
    document.body.appendChild(popup);

    /* 외부 클릭 닫기 */
    setTimeout(() => {
        document.addEventListener('click', function _close(e) {
            if (!popup.contains(e.target)) {
                popup.remove();
                document.removeEventListener('click', _close);
            }
        });
    }, 200);

    /* 3종 API 병렬 조회 */
    const date      = getTodayKey();
    const adminKey  = 'd-'  + date;
    const deputyKey = 'dp-' + date;
    const shareKey  = 's-'  + date;

    if (!FIREBASE_URL) {
        ['tpAdmin','tpDeputy','tpShare','tpTotal'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '<span class="tp-err">설정 필요</span>';
        });
        return;
    }

    const fetchCount = async (key) => {
        try {
            const res = await fetch(`${FIREBASE_URL}/${COUNT_NS}/${key}.json`);
            const val = await res.json();
            return typeof val === 'number' ? val : 0;
        } catch (_) { return null; }
    };

    const fmt = (n) => n === null
        ? '<span class="tp-err">-</span>'
        : `<span class="tp-num-sm">${Number(n).toLocaleString('ko-KR')}</span><span class="tp-unit-sm">명</span>`;

    const [admin, deputy, share] = await Promise.all([
        fetchCount(adminKey),
        fetchCount(deputyKey),
        fetchCount(shareKey),
    ]);

    const elA = document.getElementById('tpAdmin');
    const elP = document.getElementById('tpDeputy');
    const elS = document.getElementById('tpShare');
    const elT = document.getElementById('tpTotal');
    if (elA) elA.innerHTML = fmt(admin);
    if (elP) elP.innerHTML = fmt(deputy);
    if (elS) elS.innerHTML = fmt(share);
    if (elT) {
        const total = (admin ?? 0) + (deputy ?? 0) + (share ?? 0);
        elT.innerHTML = `<span class="tp-num-sm tp-total-num">${total.toLocaleString('ko-KR')}</span><span class="tp-unit-sm">명</span>`;
    }
}

/* ════════════════════════════════════════════
   CSV 콘텐츠별 알림 영수증: IndexedDB 원자적 선점 + 저장소 보조 이력.
   화면에서 실제 표시할 때만 확인 처리하며, 새로고침/탭 종료 뒤에도 유지.
════════════════════════════════════════════ */
function noticeEligible(contentId) {
    return Boolean(contentId && latestObservedContentId === contentId && dataReady
        && !document.hidden && accessValid());
}
function noticeLocalKey(contentId) {
    return DB_NAME + ':notice:v1:' + contentId;
}
function readNoticeReceipt(contentId) {
    try { return localStorage.getItem(noticeLocalKey(contentId)) === '1'; }
    catch (_) { return false; }
}
function writeNoticeReceipt(contentId) {
    try { localStorage.setItem(noticeLocalKey(contentId), '1'); } catch (_) {}
}
function rememberNotice(contentId) {
    noticedThisPage.add(contentId);
    writeNoticeReceipt(contentId);
}
function displayNoticeIfNeeded(contentId) {
    if (noticedThisPage.has(contentId) || readNoticeReceipt(contentId)) {
        rememberNotice(contentId);
        return 'seen';
    }
    if (!noticeEligible(contentId)) return 'defer';
    if (!showCsvUpdateBanner(contentId)) return 'defer';
    rememberNotice(contentId);
    return 'shown';
}
async function claimNoticeInDb(contentId) {
    try {
        const db = await openAptDb();
        if (!db) return 'unavailable';
        return await new Promise(resolve => {
            // Read + display + receipt write are serialized across tabs/PWA sharing this DB.
            const tx = db.transaction('kv','readwrite');
            const store = tx.objectStore('kv');
            const key = 'csv:notice:v1:' + contentId;
            let result = 'defer';
            const req = store.get(key);
            req.onsuccess = () => {
                try {
                    if (req.result) {
                        rememberNotice(contentId);
                        result = 'seen';
                    } else {
                        result = displayNoticeIfNeeded(contentId);
                        if (result === 'shown' || result === 'seen') store.put({shownAt:Date.now()}, key);
                    }
                } catch (_) { result = 'unavailable'; }
            };
            tx.oncomplete = () => resolve(result);
            tx.onerror = tx.onabort = () => resolve('unavailable');
        });
    } catch (_) { return 'unavailable'; }
}
function announceCsvOnce(contentId) {
    if (!noticeEligible(contentId) || noticedThisPage.has(contentId)) return Promise.resolve(false);
    if (readNoticeReceipt(contentId)) { rememberNotice(contentId); return Promise.resolve(false); }
    if (noticeInFlight.has(contentId)) return noticeInFlight.get(contentId);
    const pending = (async () => {
        let result = await claimNoticeInDb(contentId);
        if (result === 'unavailable') {
            // Fallback to a cross-tab Web Lock if supported and localStorage otherwise.
            try {
                result = navigator.locks?.request
                    ? await navigator.locks.request(noticeLocalKey(contentId), () => displayNoticeIfNeeded(contentId))
                    : displayNoticeIfNeeded(contentId);
            } catch (_) { result = displayNoticeIfNeeded(contentId); }
        }
        return result === 'shown';
    })().finally(() => noticeInFlight.delete(contentId));
    noticeInFlight.set(contentId,pending);
    return pending;
}

/* 알림 채널은 인앱/웹 배너 하나뿐: 시스템 알림을 중복 발송하지 않는다. */
function showCsvUpdateBanner(contentId) {
    if (!noticeEligible(contentId)) return false;
    const existing = document.getElementById('csvUpdateBanner');
    if (existing?.dataset.contentId === contentId) return true;
    existing?.remove();
    const alreadyLoaded = loadedContentId === contentId;
    if(alreadyLoaded && window.scrollY>0){showToast('최신 시세가 반영되었습니다.');return true;}
    const banner = document.createElement('div');
    banner.id = 'csvUpdateBanner';
    banner.className = 'csv-update-banner';
    banner.dataset.contentId = contentId;
    banner.setAttribute('role','status');
    banner.innerHTML = `
        <span class="cub-icon">📊</span>
        <span class="cub-msg">${alreadyLoaded ? '새로운 시세 데이터가 반영되었습니다.' : '새로운 시세 데이터가 업로드되었습니다.'}</span>
        ${alreadyLoaded ? '' : '<button class="cub-btn" id="cubRefreshBtn">최신 시세 보기</button>'}
        <button class="cub-close" id="cubCloseBtn" aria-label="닫기">✕</button>`;
    document.body.prepend(banner);
    requestAnimationFrame(() => banner.classList.add('visible'));
    document.getElementById('cubRefreshBtn')?.addEventListener('click', () => refreshAllData());
    document.getElementById('cubCloseBtn')?.addEventListener('click', () => banner.remove());
    return true;
}

/* ════════════════════════════════════════════
   Web Push 알림 시스템
   ────────────────────────────────────────────
   PWA 설치자 전용. 검색창에 아래 키워드 입력 가능:
     '알림구독' → 알림 권한 요청 + 구독
     '알림전송' → 전체 구독자에게 알림 발송 (오너용)
════════════════════════════════════════════ */

/* PWA 설치 여부 확인 */
function isPWAInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true;
}

/* ════════════════════════════════════════════
   기존 Web Push 시스템 (PUSH_WORKER_URL 필요)
   ────────────────────────────────────────────
   PUSH_WORKER_URL이 설정된 경우에만 작동.
   자동 CSV 알림과 별개인 선택적 관리자 수동 푸시 기능.
════════════════════════════════════════════ */

/* 초기화: 이미 구독 완료면 스킵, 미구독이면 배너 표시 */
async function setupPushNotification() {
    if (!PUSH_WORKER_URL) return; // Worker URL 미설정 시 스킵
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return;

    /* 이미 권한 허용 + 구독됨 → 구독 갱신 (만료 방지) */
    if (Notification.permission === 'granted') {
        try {
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
                await refreshSubscription(sub); // 서버에 재등록
                return;
            }
        } catch (_) {}
    }

    /* 권한 미결정이면 배너 표시 */
    if (Notification.permission === 'default') {
        showPushBanner();
    }
}

/* 알림 허용 배너 (Web Push 전용) */
function showPushBanner() {
    if (document.getElementById('pushBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'pushBanner';
    banner.className = 'push-banner';
    banner.innerHTML = `
        <div class="pb-content">
            <span class="pb-icon">🔔</span>
            <div class="pb-text">
                <strong>시세 업데이트 알림</strong>
                <span>새 데이터 등록 시 알림을 받아보세요</span>
            </div>
        </div>
        <div class="pb-actions">
            <button class="pb-allow" id="pbAllow">허용</button>
            <button class="pb-deny"  id="pbDeny">닫기</button>
        </div>`;
    document.body.appendChild(banner);

    setTimeout(() => banner.classList.add('visible'), 100);

    document.getElementById('pbAllow').addEventListener('click', async () => {
        banner.remove();
        await requestPushPermission();
    });
    document.getElementById('pbDeny').addEventListener('click', () => {
        banner.classList.remove('visible');
        setTimeout(() => banner.remove(), 300);
        localStorage.setItem('_push_denied', Date.now()); // 7일간 재표시 안 함
    });
}

/* 알림 권한 요청 + 구독 */
async function requestPushPermission() {
    if (!PUSH_WORKER_URL) {
        alert('Push Worker URL이 설정되지 않았습니다.\napp_src.js의 PUSH_WORKER_URL을 설정해 주세요.');
        return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
        alert('알림 권한이 거부되었습니다.\n브라우저 설정에서 알림을 허용해 주세요.');
        return;
    }
    const ok = await subscribeWebPush();
    if (ok) {
        showToast('🔔 알림이 등록되었습니다!');
    } else {
        showToast('❌ 알림 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    }
}

/* Web Push 구독 실행 */
async function subscribeWebPush() {
    try {
        /* Worker에서 VAPID 공개키 조회 */
        const keyRes  = await fetch(`${PUSH_WORKER_URL}/vapid-key`);
        const { publicKey } = await keyRes.json();

        /* applicationServerKey 변환 (base64url → Uint8Array) */
        const vapidKey = base64urlToUint8(publicKey);

        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: vapidKey
        });

        return await refreshSubscription(sub);
    } catch (e) {
        console.error('[Push] 구독 실패', e);
        return false;
    }
}

/* 구독 정보를 Worker에 등록/갱신 */
async function refreshSubscription(sub) {
    try {
        const res = await fetch(`${PUSH_WORKER_URL}/subscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sub.toJSON())
        });
        const data = await res.json();
        return !!data.ok;
    } catch (_) { return false; }
}

/* 관리자: 알림 발송 패널 */
async function showPushAdminPanel() {
    if (!PUSH_ADMIN_KEY || !PUSH_WORKER_URL) {
        alert('PUSH_WORKER_URL 또는 PUSH_ADMIN_KEY가 설정되지 않았습니다.');
        return;
    }

    /* 구독자 수 조회 */
    let subCount = '...';
    try {
        const r = await fetch(`${PUSH_WORKER_URL}/count`);
        const d = await r.json();
        subCount = d.count ?? '?';
    } catch (_) {}

    /* 기존 패널 제거 */
    document.getElementById('pushAdminPanel')?.remove();

    const panel = document.createElement('div');
    panel.id = 'pushAdminPanel';
    panel.className = 'push-admin-panel';
    panel.innerHTML = `
        <div class="pap-header">
            <span class="pap-title">📢 알림 발송</span>
            <button class="pap-close" id="papClose">✕</button>
        </div>
        <div class="pap-body">
            <div class="pap-stat">
                <span>구독자</span>
                <strong id="papCount">${subCount}명</strong>
            </div>
            <input type="text" id="papTitle" class="pap-input" placeholder="제목 (기본: KB 아파트 시세표)" maxlength="50">
            <textarea id="papMsg" class="pap-textarea" rows="3"
                placeholder="알림 내용 (기본: 새로운 아파트 시세가 업데이트되었습니다!)"
                maxlength="200"></textarea>
            <button class="pap-send-btn" id="papSend">🔔 전체 발송</button>
            <div class="pap-result" id="papResult"></div>
        </div>`;
    document.body.appendChild(panel);

    /* 닫기 */
    const close = () => panel.remove();
    document.getElementById('papClose').addEventListener('click', close);
    setTimeout(() => {
        document.addEventListener('click', function _c(e) {
            if (!panel.contains(e.target)) { close(); document.removeEventListener('click', _c); }
        });
    }, 200);

    /* 발송 */
    document.getElementById('papSend').addEventListener('click', async () => {
        const title   = document.getElementById('papTitle').value.trim()
                      || 'KB 아파트 시세표';
        const message = document.getElementById('papMsg').value.trim()
                      || '새로운 아파트 시세가 업데이트되었습니다!';
        const btn = document.getElementById('papSend');
        const res = document.getElementById('papResult');
        btn.disabled = true;
        btn.textContent = '발송 중...';
        try {
            const r = await fetch(`${PUSH_WORKER_URL}/notify`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${PUSH_ADMIN_KEY}`
                },
                body: JSON.stringify({ title, message })
            });
            const d = await r.json();
            res.textContent = `✅ 발송 완료: ${d.sent}/${d.total}명 성공`;
        } catch (e) {
            res.textContent = '❌ 발송 실패. 네트워크를 확인해 주세요.';
        }
        btn.disabled = false;
        btn.textContent = '🔔 전체 발송';
    });
}

/* 토스트 메시지 */
function showToast(msg, duration=3000) {
    const t = document.createElement('div');
    t.className = 'apt-toast';
    t.setAttribute('role','status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('visible'), 50);
    setTimeout(() => { t.classList.remove('visible'); setTimeout(() => t.remove(), 350); }, duration);
}

/* base64url → Uint8Array */
function base64urlToUint8(b64u) {
    const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64.padEnd(b64.length + (4 - b64.length % 4) % 4, '='));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
}

/* ════════════════════════════════════════════
   공통 메뉴의 지역 전환 및 관리자 기능
════════════════════════════════════════════ */
function scopeButton(){
    return `<button type="button" class="scope-switch" role="switch" aria-label="수도권만 조회" aria-checked="${getScope()==='capital'}">
        <span>전국</span><span>수도권</span>
    </button>`;
}
function showSharedScope(){
    const row=document.getElementById('scopeControl');
    if(!row||isAdmin()||!accessValid())return;
    if(!hasScopeControl()||originalScope()==='capital'){
        row.textContent=scopeName(getScope());
        return;
    }
    row.innerHTML=scopeButton();
    const button=row.querySelector('button');
    button.onclick=()=>{
        if(button.disabled || !accessValid() || isAdmin() || !hasScopeControl() ||
           originalScope()!=='nationwide')return;
        button.disabled=true;
        const view=getScope()==='capital'?'nationwide':'capital';
        try{
            if(directInstall)localStorage.setItem('apt-direct-view:'+appDir,view);
            else if(window._isDeputy)localStorage.setItem(window._deputyViewKey,view);
            else generalViewStorage().setItem('apt-general-view:'+appDir,JSON.stringify({exp:window._shareExp,view}));
            aptMotion.reload(button);
        }catch{
            button.disabled=false;
            showToast('지역 설정을 저장하지 못했습니다.');
        }
    };
}
function showAdminBadge() {
    if(!isAdmin())return;
    const bar=document.querySelector('.sheet-admin');
    const scope=document.getElementById('scopeControl');
    scope.innerHTML=scopeButton();
    bar.innerHTML=`
        <button type="button" class="ab-pw">비밀번호 변경</button>
        <button type="button" class="ab-off" aria-label="관리자 모드 해제">관리자 해제</button>
    `;
    const toggle=scope.querySelector('.scope-switch');
    toggle.onclick=async()=>{
        toggle.disabled=true;
        if(!await checkAdmin())return;
        const next=getScope()==='capital'?'nationwide':'capital';
        try{
            saveAdminView(next);
            aptMotion.reload(toggle);
        }catch{
            toggle.disabled=false;
            showToast('지역 설정을 저장하지 못했습니다.');
        }
    };
    if(isPWAInstalled() && window._isShareRecipient){
        const reset=document.createElement('button');
        reset.className='ab-off ab-reset';reset.textContent='기본 설치 복원';
        reset.onclick=async()=>{
            if(!confirm('이 기기의 공유 설정을 제거하고 기본 주소 설치 상태로 복원할까요?')||!await checkAdmin())return;
            localStorage.setItem(installSlot,JSON.stringify({direct:true}));
            localStorage.removeItem(pendingSlot);
            for(const k of [tabSlot,'_shr_t','_shr_u','_shr_blocked','_shr_sess_alive'])sessionStorage.removeItem(k);
            resetAdminView();saveTabGrant();
            location.replace(appDir);
        };
        bar.insertBefore(reset,bar.querySelector('.ab-off'));
    }

    /* 비밀번호 변경 버튼 */
    bar.querySelector('.ab-pw').addEventListener('click', (e) => {
        e.stopPropagation();
        showChangePinModal();
    });

    /* 해제 버튼: 즉시 해제 + 공유 버튼 재바인딩 (새로고침 불필요) */
    bar.querySelector('[aria-label="관리자 모드 해제"]').addEventListener('click', (e) => {
        e.stopPropagation();
        if (!confirm('이 기기의 관리자 모드와 자동 접속을 해제할까요? 다시 켜려면 비밀번호가 필요합니다.')) return;
        setAdmin();
        hideAdminBadge();
        rebindShareBtn();
        showToast('관리자 모드를 해제했습니다');
    });

}
function hideAdminBadge(){
    searchLab.lock();
    document.querySelector('.sheet-admin').replaceChildren();
    showSharedScope();
}

/* ════════════════════════════════════════════
   공유 버튼 핸들러 재바인딩
   ────────────────────────────────────────────
   setupShareBtn()은 DOMContentLoaded 때 단 한 번 호출되므로,
   이후 관리자 모드를 켜거나 끌 때 기존 이벤트 리스너가 그대로 남음.
   → 버튼을 cloneNode로 교체해 모든 리스너를 날린 뒤 재바인딩.
════════════════════════════════════════════ */
function rebindShareBtn() {
    document.getElementById('shareModal')?.classList.remove('open');
    const btn = document.getElementById('shareBtnOpen');
    if (!btn || !btn.parentNode) return;
    const clone = btn.cloneNode(true);
    /* 현재 커스텀 속성/클래스 초기화 */
    clone.style.cssText = '';
    clone.title = '임시 공유 링크 생성';
    clone.setAttribute('aria-label','공유');
    btn.parentNode.replaceChild(clone, btn);
    /* 새 버튼에 현재 상태(isAdmin/수신자)에 맞는 핸들러 바인딩 */
    setupShareBtn();
}

const installGuides={"android-chrome":{"label":"안드로이드 휴대전화 / 태블릿 · Chrome","kind":"top-menu","steps":[{"title":"더보기 메뉴","body":"주소창 옆 더보기 메뉴를 누르세요. 갤럭시 탭 등 안드로이드 태블릿도 같습니다."},{"title":"설치 및 바로가기 만들기","body":"설치 및 바로가기 만들기 → 설치를 선택하세요. 이전 버전은 앱 설치 또는 홈 화면에 추가로 표시될 수 있어요."},{"title":"설치","body":"설치 안내를 완료하고 홈 화면에서 시세표를 실행하세요."}],"note":"설치 항목이 없으면 일반 탭에서 열어 다시 확인하세요."},"android-samsung":{"label":"갤럭시 · 삼성 인터넷","kind":"bottom-menu","steps":[{"title":"더보기 메뉴","body":"하단 메뉴(≡)를 열거나 주소창에 앱 설치 아이콘이 나타나면 누르세요."},{"title":"웹 앱으로 설치","body":"웹 앱으로 설치 항목이 보이면 우선 선택하세요. 이전 버전은 현재 페이지 추가 → 홈 화면을 선택하세요."},{"title":"설치 및 실행","body":"설치 안내를 완료하고 홈 화면 또는 앱 목록에서 시세표를 실행하세요."}],"note":"단순 홈 화면에 추가는 웹 바로가기만 만들 수 있어요. 메뉴와 아이콘은 삼성 인터넷 버전에 따라 다릅니다."},"android-firefox":{"label":"안드로이드 · Firefox","kind":"bottom-menu","steps":[{"title":"더보기 메뉴","body":"주소창 근처의 더보기 버튼을 누르세요."},{"title":"설치","body":"설치 항목을 선택하세요."},{"title":"자동 추가","body":"홈 화면 추가 패널에서 자동 추가 또는 아이콘을 옮겨 배치하세요."}],"note":"설치 항목이 없다면 바로가기만 제공될 수 있어요."},"android-other":{"label":"안드로이드 · Edge / 기타","kind":"top-menu","steps":[{"title":"더보기 메뉴","body":"브라우저의 더보기 메뉴를 여세요."},{"title":"앱 설치 / 홈 화면에 추가","body":"앱 설치 또는 홈 화면에 추가 항목을 확인하세요."},{"title":"추가 또는 설치","body":"설치 가능하면 확인하고 홈 화면에서 실행하세요."}],"note":"일부 브라우저는 일반 웹 바로가기만 지원합니다. 앱 설치가 안 보이면 Chrome이나 삼성 인터넷을 이용하세요."},"ios-safari":{"label":"iPhone · Safari (페이지 메뉴형)","kind":"iphone-page-menu","steps":[{"title":"페이지 메뉴 버튼","body":"하단 주소창 왼쪽의 페이지 메뉴 버튼을 누르세요."},{"title":"공유","body":"펼쳐진 페이지 메뉴에서 공유(상자 위쪽 화살표)를 선택하세요."},{"title":"홈 화면에 추가","body":"공유 목록을 아래로 밀어 홈 화면에 추가를 누르세요. 보이지 않으면 목록 하단의 동작 편집을 확인하세요."},{"title":"웹 앱으로 열기 · 추가","body":"웹 앱으로 열기 옵션이 보이면 켠 뒤 추가하세요. 홈 화면에 생긴 시세표 아이콘을 누르세요."}],"note":"최신 Safari의 축소형 탭 막대 기준입니다. 공유 버튼이 바로 보이는 설정이라면 상단 전환 버튼이나 선택 목록에서 공유 버튼형 안내를 선택할 수 있습니다."},"ios-safari-legacy":{"label":"iPhone · Safari (공유 버튼형)","kind":"iphone-share-button","steps":[{"title":"공유 버튼","body":"하단 도구 막대 또는 주소창 근처에 보이는 공유 버튼을 직접 누르세요."},{"title":"홈 화면에 추가","body":"공유 목록을 아래로 밀고 홈 화면에 추가를 누르세요. 항목이 없다면 동작 편집에서 추가하세요."},{"title":"웹 앱으로 열기 · 추가","body":"웹 앱으로 열기 옵션이 있는 버전은 켠 뒤 추가를 누르세요. 구버전은 추가 버튼만 누르면 됩니다."}],"note":"기존 Safari 또는 최신 Safari의 하단·상단 탭 레이아웃을 사용하는 경우입니다. 페이지 메뉴부터 열어야 하는 경우 페이지 메뉴형 안내를 선택하세요."},"ios-ipad-safari":{"label":"iPad · Safari","kind":"ipad-share-button","steps":[{"title":"상단 공유 버튼","body":"iPad Safari 상단 도구 막대 오른쪽 근처의 공유 버튼을 누르세요."},{"title":"홈 화면에 추가","body":"공유 목록에서 더 보기를 누르거나 아래로 스크롤하여 홈 화면에 추가를 선택하세요. 이미 보이면 바로 누르세요."},{"title":"웹 앱으로 열기 · 추가","body":"웹 앱으로 열기 옵션이 보이면 켠 뒤 추가를 누르세요. 홈 화면의 시세표 아이콘을 눌러 실행하세요."}],"note":"가로·세로 방향과 iPadOS 버전에 따라 버튼 위치가 다를 수 있습니다. 데스크톱 사이트 보기로 접속했어도 iPad 설치 방법을 이용하세요."},"ios-chrome":{"label":"iPhone / iPad · Chrome","kind":"share-top","steps":[{"title":"공유 버튼","body":"주소창 옆 공유 아이콘을 누르세요."},{"title":"홈 화면에 추가","body":"공유 메뉴에서 홈 화면에 추가를 선택하세요."},{"title":"웹 앱으로 열기 · 추가","body":"웹 앱으로 열기 옵션이 보이면 켜고 추가하세요."}],"note":"설치 항목이 없는 버전은 Safari에서 열어 설치하세요."},"ios-other":{"label":"iPhone / iPad · 기타 브라우저","kind":"share-top","steps":[{"title":"공유 메뉴","body":"브라우저의 공유 메뉴를 여세요."},{"title":"홈 화면에 추가","body":"홈 화면에 추가가 있는지 확인하세요."},{"title":"웹 앱으로 열기 · 추가","body":"웹 앱으로 열기 옵션이 보이면 켜고 추가하세요."}],"note":"지원하지 않거나 설치 항목이 없으면 Safari를 이용하세요."},"desktop-chrome":{"label":"PC · Chrome","kind":"desktop-install","steps":[{"title":"주소창 오른쪽 설치 아이콘","body":"주소창 오른쪽, 즐겨찾기 별표 근처의 설치 아이콘(화면과 화살표)이 보이면 클릭하세요."},{"title":"설치","body":"아파트 시세표 설치 확인 창에서 설치를 누르세요."},{"title":"앱 실행","body":"설치된 시세표 앱을 시작 메뉴 또는 앱 목록에서 실행하세요."}],"note":"아이콘이 없으면 더보기 → 전송, 저장 및 공유 → 페이지를 앱으로 설치를 이용하세요. 이미 설치된 경우 열기 아이콘이 보일 수 있습니다."},"desktop-edge":{"label":"PC · Microsoft Edge","kind":"desktop-install-edge","steps":[{"title":"주소창 앱 설치 아이콘","body":"주소창 오른쪽에 앱 설치 아이콘이 나타나면 클릭하세요."},{"title":"설치","body":"설치 확인 창에서 설치를 선택하세요."},{"title":"앱 실행","body":"앱 목록이나 작업 표시줄에서 시세표를 실행하세요."}],"note":"아이콘이 없으면 더보기 → 기타 도구 → 앱 → 이 사이트를 앱으로 설치를 확인하세요. 메뉴는 버전에 따라 다릅니다."},"desktop-safari":{"label":"Mac · Safari","kind":"desktop-share","steps":[{"title":"공유 또는 파일 메뉴","body":"도구 막대의 공유 버튼 또는 파일 메뉴를 여세요."},{"title":"Dock에 추가","body":"Dock에 추가를 선택하세요."},{"title":"추가","body":"추가를 확인하고 Dock 또는 Spotlight에서 실행하세요."}],"note":"macOS Sonoma 14 이상에서 사용하세요."},"desktop-firefox":{"label":"Windows · Firefox","kind":"desktop-install-firefox","steps":[{"title":"주소창 웹 앱 아이콘","body":"지원되는 Firefox에서 주소창의 웹 앱 버튼을 누르세요."},{"title":"웹 앱 추가","body":"웹 앱으로 추가하고 필요하면 작업 표시줄에 고정하세요."},{"title":"앱 실행","body":"작업 표시줄 또는 시작 메뉴에서 시세표를 실행하세요."}],"note":"지원되는 Windows Firefox 버전에서 제공됩니다. 버튼이 없으면 Chrome이나 Edge를 이용하세요."},"desktop-other":{"label":"PC · 기타 브라우저","kind":"desktop-menu","steps":[{"title":"브라우저 메뉴","body":"브라우저 메뉴 또는 주소창을 확인하세요."},{"title":"앱 설치 항목 확인","body":"앱 설치 항목이 있는 경우 선택하세요."},{"title":"설치 또는 브라우저 변경","body":"설치가 없다면 Chrome·Edge 또는 Mac Safari에서 링크를 다시 열어 주세요."}],"note":"일부 브라우저 및 구버전은 별도 앱 설치를 지원하지 않습니다."},"inapp-android":{"label":"안드로이드 · 카카오톡 / 앱 내 브라우저","kind":"bottom-menu","steps":[{"title":"더보기 메뉴","body":"앱 내 브라우저의 더보기 메뉴를 여세요."},{"title":"외부 브라우저에서 열기","body":"외부 브라우저로 열기를 고르거나 아래 버튼으로 설치 링크를 복사하세요."},{"title":"Chrome / 삼성 인터넷","body":"Chrome 또는 삼성 인터넷에서 같은 링크를 열고 해당 설치 안내를 따르세요."}],"note":"공유받은 링크 그대로 외부 브라우저에서 열어야 기존 권한과 선택한 디자인을 전달할 수 있어요."},"inapp-ios":{"label":"iPhone / iPad · 카카오톡 / 앱 내 브라우저","kind":"share-bottom","steps":[{"title":"공유 / 더보기","body":"앱 내 브라우저의 공유 또는 더보기 메뉴를 확인하세요."},{"title":"Safari에서 열기","body":"Safari에서 열거나 아래 설치 링크 복사 버튼을 사용하세요."},{"title":"Safari 설치","body":"Safari 주소창에 붙여넣고 홈 화면에 추가를 진행하세요."}],"note":"홈 화면 앱과 브라우저의 저장 공간이 분리될 수 있습니다. 앱에서 설치 링크를 요청하는 경우 같은 링크를 다시 붙여넣으세요."}};

// Install guide: browser detection is advisory; the picker remains available.
function detectInstallGuide(ua,platform='',touch=0){
    const ipad=/iPad/i.test(ua)||(/Mac/i.test(platform)&&touch>1);
    const ios=/iPhone|iPod/i.test(ua)||ipad;
    const android=/Android/i.test(ua);
    const inApp=/KAKAOTALK|NAVER\(inapp|FBAN|FBAV|Instagram|\bLine\/|; wv\)/i.test(ua);
    if(inApp&&(ios||android))return ios?'inapp-ios':'inapp-android';
    if(ios){
        if(/CriOS/i.test(ua))return 'ios-chrome';
        if(/FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua))return 'ios-other';
        if(!/Safari/i.test(ua))return 'ios-other';
        if(ipad)return 'ios-ipad-safari';
        // Safari 26+ freezes the OS token at 18.6.x. Prefer the browser Version token.
        // Tab layout is user-configurable; this only suggests a guide, never detects the actual toolbar.
        const version=ua.match(/Version\/(\d+)/i)||ua.match(/(?:iPhone|CPU) OS (\d+)/i);
        return !version||Number(version[1])>=26?'ios-safari':'ios-safari-legacy';
    }
    if(android){
        if(/SamsungBrowser/i.test(ua))return 'android-samsung';
        if(/Firefox|Fennec/i.test(ua))return 'android-firefox';
        if(/EdgA|OPR|UCBrowser|YaBrowser|DuckDuckGo/i.test(ua))return 'android-other';
        return /Chrome|Chromium/i.test(ua)?'android-chrome':'android-other';
    }
    if(/Edg\//i.test(ua))return 'desktop-edge';
    if(/Firefox/i.test(ua))return /Windows/i.test(ua)?'desktop-firefox':'desktop-other';
    if(/Mac/i.test(ua)&&/Safari/i.test(ua)&&!/Chrome|Chromium|OPR/i.test(ua))return 'desktop-safari';
    return /Chrome|Chromium/i.test(ua)&&!/OPR|YaBrowser/i.test(ua)?'desktop-chrome':'desktop-other';
}
function currentInstallGuide(){return detectInstallGuide(navigator.userAgent,navigator.platform,navigator.maxTouchPoints);}
let installFinished=false;
function canShowInstallGuide(){
    return !isPWAInstalled()&&!installFinished&&!priceView&&!handoffOnly&&
        !window._blockPWA&&!window._shareInstallRestricted&&
        (!window._isShareRecipient||window._shareAllowPwa)&&accessValid();
}
function syncInstallGuideMenu(){
    const button=document.getElementById('installGuideOpen');
    if(button)button.hidden=!canShowInstallGuide();
}
function currentInstallLink(){
    const token=window._shareOrigUrl?new URL(window._shareOrigUrl,location.href).searchParams.get(SHARE_PARAM):null;
    if(token)return layoutInvite(token,document.querySelector('.sticky-header')?.dataset.layout)||appLink(token);
    return new URL(appDir,location.origin).href;
}
async function copyInstallLink(button,container){
    if(!canShowInstallGuide())return;
    const url=currentInstallLink();
    try{await navigator.clipboard.writeText(url);button.textContent='복사 완료';}
    catch{
        let field=container.querySelector('.install-copy-field');
        if(!field){field=document.createElement('input');field.className='install-copy-field';field.readOnly=true;field.setAttribute('aria-label','설치 링크 직접 복사');container.append(field);}
        field.value=url;field.focus();field.select();button.textContent='직접 복사';
    }
}
async function requestNativeInstall(){
    if(!canShowInstallGuide())return false;
    const dp=window._deferredInstallPrompt;
    if(!dp){openInstallGuide();return false;}
    window._deferredInstallPrompt=null;
    try{
        await dp.prompt();
        const {outcome}=await dp.userChoice;
        if(outcome==='accepted'){showToast('설치 요청을 완료했습니다. 홈 화면이나 앱 목록을 확인해 주세요.');return true;}
    }catch{}
    return false;
}
function openInstallGuide(selected=currentInstallGuide()){
    if(!canShowInstallGuide())return;
    document.getElementById('pwaInstallCard')?.remove();
    document.getElementById('appLayoutDialog')?.close();
    let dialog=document.getElementById('installGuideDialog');
    if(dialog?.open)return;
    if(!dialog){
        dialog=document.createElement('dialog');
        dialog.id='installGuideDialog';dialog.className='mobile-ui install-guide';
        dialog.setAttribute('aria-labelledby','installGuideTitle');
        dialog.innerHTML='<header><div><h2 id="installGuideTitle">앱 설치 안내</h2><p>현재 기기에 맞는 설치 방법을 확인하세요.</p></div><button type="button" class="dismiss" aria-label="닫기">×</button></header>'+
          '<div class="install-guide-body"><label for="installBrowser">사용 중인 브라우저</label><select id="installBrowser"></select><button type="button" class="install-layout-switch" hidden></button><figure><img alt="" width="760" height="638"><figcaption>설치 경로 이해를 위한 예시 그림 · 실제 메뉴는 버전에 따라 다를 수 있습니다.</figcaption></figure>'+
          '<ol class="install-steps"></ol><p class="install-note"></p><div class="install-guide-actions"><button type="button" class="install-native" hidden>앱 설치</button><button type="button" class="install-copy" hidden>설치 링크 복사</button><button type="button" class="install-done">확인</button></div></div>';
        document.body.append(dialog);
        dialog.querySelector('header button').onclick=()=>dialog.close();
        dialog.querySelector('.install-done').onclick=()=>dialog.close();
        dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
        dialog.querySelector('.install-native').onclick=async()=>{if(await requestNativeInstall())dialog.close();else renderInstallGuide(dialog,dialog.querySelector('select').value);};
        dialog.querySelector('.install-copy').onclick=e=>copyInstallLink(e.currentTarget,dialog.querySelector('.install-guide-actions'));
        const select=dialog.querySelector('select');
        for(const [id,entry] of Object.entries(installGuides)){
            const option=document.createElement('option');option.value=id;option.textContent=entry.label;select.append(option);
        }
        select.onchange=()=>renderInstallGuide(dialog,select.value);
        dialog.querySelector('.install-layout-switch').onclick=()=>{
            renderInstallGuide(dialog,select.value==='ios-safari'?'ios-safari-legacy':'ios-safari');
        };
    }
    renderInstallGuide(dialog,selected);
    dialog.showModal();
    dialog.scrollTop=0;
}
function renderInstallGuide(dialog,selected){
    if(!Object.prototype.hasOwnProperty.call(installGuides,selected))selected=currentInstallGuide();
    const entry=installGuides[selected];
    dialog.querySelector('select').value=selected;
    const image=dialog.querySelector('img');
    image.onerror=()=>{image.hidden=true;};
    image.onload=()=>{image.hidden=false;};
    image.alt=entry.label+' 설치 안내: '+entry.steps.map(step=>step.title).join(' → ');
    image.width=760;
    image.height=29+203*entry.steps.length;
    image.src='img/install/'+selected+'.png?v=1447';
    image.hidden=false;
    dialog.querySelector('.install-steps').replaceChildren(...entry.steps.map(step=>{
        const li=document.createElement('li');const b=document.createElement('strong');b.textContent=step.title;li.append(b,document.createTextNode(step.body));return li;
    }));
    dialog.querySelector('.install-note').textContent=entry.note;
    const layoutSwitch=dialog.querySelector('.install-layout-switch');
    layoutSwitch.hidden=!['ios-safari','ios-safari-legacy'].includes(selected);
    layoutSwitch.textContent=selected==='ios-safari'?'공유 버튼이 바로 보이나요? 공유 버튼형 보기':'페이지 메뉴부터 열어야 하나요? 페이지 메뉴형 보기';
    const actual=currentInstallGuide();
    dialog.querySelector('.install-native').hidden=!(window._deferredInstallPrompt&&selected===actual&&!actual.startsWith('inapp-'));
    dialog.querySelector('.install-copy').hidden=!actual.startsWith('inapp-');
    dialog.querySelector('.install-copy').textContent='설치 링크 복사';
}
function setupInstallGuide(){
    syncInstallGuideMenu();
    const button=document.getElementById('installGuideOpen');
    if(button)button.onclick=()=>openInstallGuide();
    if(!window._isShareRecipient){
        window.addEventListener('beforeinstallprompt',e=>{
            if(!canShowInstallGuide())return;
            e.preventDefault();window._deferredInstallPrompt=e;
        });
    }
    window.addEventListener('beforeinstallprompt',()=>{
        const card=document.getElementById('pwaInstallCard');
        const dialog=document.getElementById('installGuideDialog');
        if(card&&window._deferredInstallPrompt&&!currentInstallGuide().startsWith('inapp-'))card.querySelector('#picInstall').hidden=false;
        if(dialog?.open)renderInstallGuide(dialog,dialog.querySelector('select').value);
    });
    window.addEventListener('appinstalled',()=>{
        installFinished=true;window._deferredInstallPrompt=null;
        document.getElementById('pwaInstallCard')?.remove();
        document.getElementById('installGuideDialog')?.close();
        syncInstallGuideMenu();
    });
}
function showPwaInstallPromptForRecipient(){
    if(!canShowInstallGuide()||document.getElementById('pwaInstallCard')||document.querySelector('.invite-help'))return;
    if(document.querySelector('dialog[open],.apm-overlay.open'))return;
    const id=currentInstallGuide(),entry=installGuides[id];
    const card=document.createElement('div');
    card.id='pwaInstallCard';card.className='pwa-install-card';
    card.innerHTML='<div class="pic-header"><span class="pic-icon">📲</span><div class="pic-titles"><strong class="pic-title">앱처럼 빠르게 사용하세요</strong><span class="pic-desc"></span></div><button type="button" class="pic-close" id="picClose" aria-label="닫기">×</button></div>'+
        '<button type="button" class="pic-example" id="picGuide"><span class="pic-example-visual" aria-hidden="true">① → ② → ③</span><span><strong>그림으로 설치 방법</strong><small></small></span><span aria-hidden="true">›</span></button>'+
        '<div class="pic-btn-row"><button type="button" class="pic-btn pic-btn-install" id="picInstall">앱 설치</button><button type="button" class="pic-btn pic-btn-later" id="picLater">나중에</button></div>';
    const style=layoutNames[document.querySelector('.sticky-header')?.dataset.layout];
    card.querySelector('.pic-desc').textContent=(installHint&&!hadInstallation&&style?style+' 선택 완료 · ':'')+entry.label;
    card.querySelector('.pic-example small').textContent=entry.steps[0].body;
    if(entry.steps.length===4)card.querySelector('.pic-example-visual').textContent='4단계';
    card.querySelector('#picInstall').hidden=!window._deferredInstallPrompt||id.startsWith('inapp-');
    const close=()=>{card.classList.remove('visible');setTimeout(()=>card.remove(),250);};
    card.querySelector('#picClose').onclick=close;card.querySelector('#picLater').onclick=close;
    card.querySelector('#picGuide').onclick=()=>{card.remove();openInstallGuide(id);};
    card.querySelector('#picInstall').onclick=async()=>{if(await requestNativeInstall())close();else openInstallGuide(id);};
    document.body.append(card);requestAnimationFrame(()=>card.classList.add('visible'));
    setTimeout(()=>{if(card.isConnected)close();},30000);
}

/* ════════════════════════════════════════════
   CSV 업데이트 확인: 10초 HEAD, 변경 헤더에서만 GET + 콘텐츠 해시.
   접속 중 또는 다시 접속/화면 복귀 시 확인. 동일 파일당 한 번만 표시.
════════════════════════════════════════════ */
const POLL_INTERVAL = 10000;
let lastRevisionCheck = 0;
// A filled search box is a filter. Only active input, gestures and dialogs delay a refresh.
let csvIdleAfter=0, csvRetryTimer=0, csvComposing=false, csvPointer=false;
function csvBusy(){
    return document.hidden || manualRefresh || Date.now()<csvIdleAfter || csvComposing || csvPointer ||
        restoreCheckInFlight || document.querySelector('dialog[open],#shareModal.open,.apm-overlay.open');
}
function waitForCsvIdle(){
    clearTimeout(csvRetryTimer);
    if(!remoteCandidate || document.hidden || !accessValid())return;
    setDataStatus('새 시세 확인 · 작업 후 자동 반영');
    csvRetryTimer=setTimeout(()=>{
        if(!remoteCandidate || document.hidden)return;
        if(csvBusy() || dataLoading || revisionChecking)return waitForCsvIdle();
        lastRevisionCheck=0;
        void checkCsvRevision();
    },Math.max(900,csvIdleAfter-Date.now()+60));
}
function csvView(){
    const y=window.scrollY;
    const top=document.querySelector('.sticky-header')?.getBoundingClientRect().bottom||0;
    const list=document.getElementById('listBody');
    const key=node=>filteredGroups[node?.dataset.groupIndex]?.favoriteKey;
    const open=list.querySelector('.group-item.active');
    const items=list.getElementsByClassName('group-item');
    let lo=0,hi=items.length;
    while(lo<hi){
        const mid=(lo+hi)>>1;
        if(items[mid].getBoundingClientRect().bottom<=top)lo=mid+1;
        else hi=mid;
    }
    const node=items[lo];
    const tabs=['regionFilter','favoriteCities','favoriteDongs'].map(id=>document.getElementById(id)).filter(Boolean);
    return {y,key:y>0&&node?key(node):null,offset:node?.getBoundingClientRect().top,
        open:open?key(open):null,tabs:tabs.map(el=>[el,el.scrollLeft])};
}
function restoreCsvView(view){
    const find=k=>k?filteredGroups.findIndex(g=>g.favoriteKey===k):-1;
    const pos=find(view.key),expanded=find(view.open);
    // Bound extra DOM work if a price sort moves an apartment thousands of rows.
    const limit=Math.min(filteredGroups.length,loadedCount+LOAD_STEP*4);
    while(loadedCount<limit && loadedCount<=Math.max(pos,expanded))loadMore();
    const item=i=>document.querySelector('#listBody [data-group-index="'+i+'"]');
    const open=item(expanded);
    if(open){
        const panel=open.querySelector('.accordion-content');
        panel.innerHTML=createGroupDetails(filteredGroups[expanded]);
        panel.dataset.ready='1';
        open.classList.add('active');
        open.querySelector('.accordion-btn').setAttribute('aria-expanded','true');
    }
    for(const [tab,left] of view.tabs)tab.scrollLeft=left;
    const node=item(pos);
    const top=node?window.scrollY+node.getBoundingClientRect().top-view.offset:view.y;
    window.scrollTo({top,behavior:'instant'});
}

let lastFullRevisionCheck = 0;
async function checkCsvRevision() {
    if (!accessValid() || !dataReady || !initialLoadFinished || document.hidden || dataLoading || revisionChecking) return;
    if (Date.now() - lastRevisionCheck < 1500) return;
    revisionChecking = true;
    const shownAtStart = loadedContentId;
    const loadedHeaderAtStart = loadedSignature;
    lastRevisionCheck = Date.now();
    const stillValid = () => accessValid() && !document.hidden && !dataLoading
        && loadedContentId === shownAtStart && loadedSignature === loadedHeaderAtStart;
    try {
        let remote;
        try { remote = await fetchCsv('HEAD'); } catch (_) {}
        let candidate;
        if (!remote?.signature) {
            if (!remoteCandidate && Date.now() - lastFullRevisionCheck < 60000) return;
            lastFullRevisionCheck = Date.now();
            candidate = await fetchCsv();
        } else if (remote.signature === loadedHeaderAtStart) {
            candidate = {signature:loadedHeaderAtStart,contentId:shownAtStart};
        } else {
            // A changed ETag/Last-Modified alone is not a new CSV: verify file content.
            if (remoteCandidate?.signature === remote.signature) candidate = remoteCandidate;
            if (!candidate) {
                const stored = await dbGet('csvCandidate');
                if (stored?.signature === remote.signature && stored.buf && stored.contentId) candidate = stored;
            }
            if (!candidate) {
                candidate = await fetchCsv();
                // Save once so a revisit doesn't repeatedly download a known pending version.
                if (candidate.contentId !== shownAtStart) void dbPut('csvCandidate',candidate);
            }
        }
        if (!stillValid() || !candidate?.contentId) return;
        latestObservedContentId = candidate.contentId;
        if (candidate.contentId !== loadedContentId) {
            remoteCandidate = candidate.buf ? candidate : null;
            if(!candidate.buf)return;
            if(csvBusy()){waitForCsvIdle();return;}
            dataLoading=true;
            try {
                if(await parseAndRender(decodeCsv(candidate.buf),true)===false){
                    waitForCsvIdle();return;
                }
                if(!accessValid())return;
                loadedSignature=candidate.signature;
                loadedContentId=candidate.contentId;
                remoteCandidate=null;
                void dbPut('csv',candidate);
                setDataStatus('최신 시세 확인 완료');
            } catch (_) {
                remoteCandidate=null;
                setDataStatus('새 시세 확인 실패 · 기존 시세 유지');
                return;
            } finally {dataLoading=false;}
        } else {
            remoteCandidate = null;
            // Same bytes with a new deployment header: update the cache marker, but do not invent an alert.
            if (candidate.buf && candidate.signature !== loadedSignature) {
                loadedSignature = candidate.signature;
                void dbPut('csv',candidate);
            }
            setDataStatus('최신 시세 확인 완료');
        }
        clearTimeout(csvRetryTimer);
        const banner = document.getElementById('csvUpdateBanner');
        if (banner && banner.dataset.contentId !== candidate.contentId) banner.remove();
        await announceCsvOnce(candidate.contentId);
    } catch (_) {
        if (accessValid() && !document.hidden) setDataStatus('연결 확인 실패 · 현재 시세 유지');
    } finally { revisionChecking = false; }
}
function setupCsvPollingForRecipient() {
    const activity=()=>{csvIdleAfter=Date.now()+1800;};
    for(const event of ['keydown','input','wheel','touchmove','scroll'])
        window.addEventListener(event,activity,{passive:true});
    window.addEventListener('compositionstart',()=>{csvComposing=true;});
    window.addEventListener('compositionend',()=>{csvComposing=false;activity();});
    window.addEventListener('pointerdown',()=>{csvPointer=true;activity();},true);
    for(const event of ['pointerup','pointercancel','blur'])
        window.addEventListener(event,()=>{csvPointer=false;activity();},true);
    document.addEventListener('visibilitychange',()=>{
        if(document.hidden){csvPointer=csvComposing=false;clearTimeout(csvRetryTimer);}
    });
    setInterval(checkCsvRevision, POLL_INTERVAL);
    const resume = () => {
        if (!document.hidden) { lastRevisionCheck = 0; void checkCsvRevision();
            if(baseline&&Date.now()-baseline.checked>(baseline.failed?60000:1800000))ensureWeekly();
        }
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('online',()=>{resume();if(baseline?.failed)ensureWeekly();});
    window.addEventListener('pageshow', resume);
}

/* ════════════════════════════════════════════
   관리자 비밀번호 입력 모달
   ────────────────────────────────────────────
   검색창에 "관리자" 입력 시 표시.
   숫자만 입력 가능 (inputmode="numeric", 영문/한글 필터링).
   3회 연속 실패 시 30초 잠금.
════════════════════════════════════════════ */
function showAdminPinModal() {
    if (document.getElementById('adminPinModal')) return;

    const overlay = document.createElement('div');
    overlay.id = 'adminPinModal';
    overlay.className = 'apm-overlay';
    overlay.innerHTML = `
        <div class="apm-card">
            <div class="apm-header">
                <span class="apm-icon">🔐</span>
                <strong class="apm-title">관리자 인증</strong>
                <button class="apm-close" id="apmClose" aria-label="닫기">✕</button>
            </div>
            <p class="apm-desc">등록 기기는 인증 후 자동 접속됩니다. 공용 기기에서는 사용 후 메뉴에서 관리자 해제를 눌러 주세요.</p>
            <details class="device-info"><summary>기기 ID 확인</summary>
            <input readonly aria-label="기기 승인 ID" id="approvalId">
            <button type="button" id="copyApproval">ID 복사</button></details>
            <input type="password" id="apmInput" class="apm-input"
                   inputmode="numeric" pattern="[0-9]*" maxlength="20"
                   placeholder="숫자 비밀번호" autocomplete="off">
            <p class="apm-error" id="apmError"></p>
            <button class="apm-submit" id="apmSubmit">확인</button>
        </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    const input   = document.getElementById('apmInput');
    const errEl   = document.getElementById('apmError');
    const submitBtn = document.getElementById('apmSubmit');
    const idField=overlay.querySelector('#approvalId');
    deviceId().then(id=>idField.value=id).catch(()=>errEl.textContent='이 기기에서 저장소를 사용할 수 없습니다.');
    overlay.querySelector('#copyApproval').onclick=async e=>{
        if(!idField.value)return;
        const btn=e.currentTarget;
        try{await navigator.clipboard.writeText(idField.value);btn.textContent='복사 완료';}
        catch{idField.focus();idField.select();btn.textContent='선택된 ID를 복사하세요';}
    };
    let closed=false;
    const close=()=>{closed=true;input.value='';overlay.remove();};
    setTimeout(()=>{if(!closed)input.focus();},180);
    const tryLogin=async()=>{
        if(closed||submitBtn.disabled||!accessValid())return;
        const pin=input.value;
        if(!/^[0-9]{4,20}$/.test(pin)){errEl.textContent='숫자 4~20자리를 입력하세요.';return;}
        submitBtn.disabled=true;errEl.textContent='승인 상태 확인 중…';
        try{
            const result=await adminRequest('login',{pin});
            if(closed||!accessValid()){
                return;
            }
            const previousScope=getScope();
            migrateAdminView(result.id);
            grant=result;saveTabGrant();close();
            // Regional data and favorite tabs must be rebuilt for the restored admin view.
            if(getScope()!==previousScope){location.reload();return;}
            syncRates();syncFavoriteAccess();
            document.querySelector('.link-options')?.close();
            showAdminBadge();rebindShareBtn();
            if(!window._isShareRecipient)reclassifyToDirectVisit();
            showToast('관리자 모드가 활성화되었습니다.');
        }catch(e){errEl.textContent=e.message;input.value='';
            if(e.status===403)overlay.querySelector('details').open=true;}
        finally{submitBtn.disabled=false;}
    };

    submitBtn.addEventListener('click', tryLogin);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryLogin(); });
    document.getElementById('apmClose').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
}

/* ════════════════════════════════════════════
   관리자 비밀번호 변경 모달
   ────────────────────────────────────────────
   검색창에 "비밀번호변경" 입력 시 표시 (관리자 상태에서만).
   현재 비밀번호 → 새 비밀번호 → 새 비밀번호 확인 3단계.
   숫자만 입력 가능, 최소 4자리.
════════════════════════════════════════════ */
function showChangePinModal() {
    if (document.getElementById('changePinModal')) return;

    const overlay = document.createElement('div');
    overlay.id = 'changePinModal';
    overlay.className = 'apm-overlay';
    overlay.innerHTML = `
        <div class="apm-card">
            <div class="apm-header">
                <span class="apm-icon">🔑</span>
                <strong class="apm-title">비밀번호 변경</strong>
                <button class="apm-close" id="cpClose" aria-label="닫기">✕</button>
            </div>
            <p class="apm-desc">숫자만 입력 가능 · 최소 4자리</p>
            <div class="apm-fields">
                <input type="password" id="cpCurrent" class="apm-input"
                       inputmode="numeric" pattern="[0-9]*" maxlength="20"
                       placeholder="현재 비밀번호" autocomplete="off">
                <input type="password" id="cpNew" class="apm-input"
                       inputmode="numeric" pattern="[0-9]*" maxlength="20"
                       placeholder="새 비밀번호 (4자리 이상)" autocomplete="off">
                <input type="password" id="cpConfirm" class="apm-input"
                       inputmode="numeric" pattern="[0-9]*" maxlength="20"
                       placeholder="새 비밀번호 확인" autocomplete="off">
            </div>
            <p class="apm-error" id="cpError"></p>
            <button class="apm-submit" id="cpSubmit">변경</button>
        </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    const curInput  = document.getElementById('cpCurrent');
    const newInput  = document.getElementById('cpNew');
    const cfmInput  = document.getElementById('cpConfirm');
    const errEl     = document.getElementById('cpError');

    /* 숫자만 허용 — 모든 입력 필드 */
    [curInput, newInput, cfmInput].forEach(inp => {
        inp.addEventListener('input', () => {
            inp.value = inp.value.replace(/[^0-9]/g, '');
        });
    });

    setTimeout(() => curInput.focus(), 200);

    const close = () => {
        overlay.classList.remove('open');
        setTimeout(() => overlay.remove(), 250);
    };

    const tryChange = async () => {
        const btn=overlay.querySelector('#cpSubmit');
        if(btn.disabled || !isAdmin())return;
        const cur = curInput.value.trim();
        const nw  = newInput.value.trim();
        const cfm = cfmInput.value.trim();

        if (!cur) { errEl.textContent = '현재 비밀번호를 입력해 주세요'; curInput.focus(); return; }
        if (!/^\d+$/.test(cur)) { errEl.textContent = '숫자만 입력 가능합니다'; return; }

        if (!nw || nw.length < 4) {
            errEl.textContent = '새 비밀번호는 4자리 이상이어야 합니다';
            newInput.focus();
            return;
        }
        if (!/^\d+$/.test(nw)) { errEl.textContent = '숫자만 입력 가능합니다'; return; }
        if (nw !== cfm) {
            errEl.textContent = '새 비밀번호가 일치하지 않습니다';
            cfmInput.value = '';
            cfmInput.focus();
            return;
        }
        if (nw === cur) {
            errEl.textContent = '현재와 다른 비밀번호를 입력해 주세요';
            newInput.value = '';
            cfmInput.value = '';
            newInput.focus();
            return;
        }

        const old=grant;
        btn.disabled=true;
        try{
            const result=await adminRequest('change',{pin:cur,next:nw});
            if(old!==grant){return;}
            grant=result;saveTabGrant();close();showToast('이 기기의 비밀번호를 변경했습니다.');
        }catch(e){errEl.textContent=e.message;if(e.status===403)revokeAdmin(!!e.temporary);}
        finally{btn.disabled=false;}
    };

    document.getElementById('cpSubmit').addEventListener('click', tryChange);
    cfmInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryChange(); });
    document.getElementById('cpClose').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
}

/* 기기 간 즐겨찾기 이동. 인증·공유 데이터와 분리한다. */
const backupMetaKey='apt-backup:'+appDir;
const backupScopes=['nationwide','capital'];
const backupTime=t=>new Date(t).toLocaleString('ko-KR',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
function backupMeta(){
    try{return readSlot(localStorage,backupMetaKey)||{};}catch{return {};}
}
function backupChanged(){
    const meta=backupMeta();
    try{if(!meta.dirty)localStorage.setItem(backupMetaKey,JSON.stringify({...meta,dirty:true}));}catch{}
    syncBackupUI();
}
function syncBackupUI(){
    const bar=document.getElementById('backupBar');
    const visible=canFavorite()&&!window._accessExpired;
    bar.hidden=!visible||!activeFavOnly;
    if(!visible){document.getElementById('favBackup').close();return;}
    const {time,dirty,restored}=backupMeta();
    const due=dirty||!!favSet.size&&(!time||Date.now()-time>=30*86400000);
    document.querySelector('.fav-chip')?.classList.toggle('backup-due',due);
    bar.classList.toggle('due',due);
    const stamp=time?(restored?'복원한 파일 · ':'백업 요청 · ')+backupTime(time):'';
    document.getElementById('backupStatus').textContent=[
        due?(time&&dirty?'변경됨 · 다시 백업하세요':time?'30일 경과 · 백업 권장':'첫 백업을 권장합니다'):'',
        stamp||(!due?'이전 기기에서 가져오기':'')
    ].filter(Boolean).join('\n');
}
function backupView(scope){
    const v=readSlot(localStorage,favoriteViewKey(scope));
    return {active:!!v?.active,city:v?.city||'',dong:v?.dong||''};
}
function backupSnapshot(){
    return {type:'apt-kb-favorites',version:1,createdAt:new Date().toISOString(),
        favorites:readSlot(localStorage,FAV_KEY)||[],
        views:Object.fromEntries(backupScopes.map(s=>[s,backupView(s)])),
        preferences:{scope:getScope(),theme:document.documentElement.dataset.theme||'system',unit:areaUnit}};
}
function validateBackup(b){
    const string=s=>typeof s==='string'&&s.length<=512&&!/[\x00-\x1f]/.test(s);
    const p=b?.preferences;
    if(b?.type!=='apt-kb-favorites'||b.version!==1||!string(b.createdAt)||
       !Number.isFinite(Date.parse(b.createdAt))||!Array.isArray(b.favorites)||b.favorites.length>50000||
       !b.favorites.every(k=>string(k)&&/^[^|]+\|.+$/.test(k))||
       !backupScopes.includes(p?.scope)||!['system','light','dark'].includes(p.theme)||
       !['sqm','pyeong'].includes(p.unit))throw Error();
    for(const s of backupScopes){
        const v=b.views?.[s];
        if(typeof v?.active!=='boolean'||!string(v.city)||!string(v.dong))throw Error();
    }
    b.favorites=[...new Set(b.favorites)];
    return b;
}
function applyBackup(b,keys,prefs,dirty){
    const undo=[];
    function put(store,key,value){
        const old=store.getItem(key);
        store.setItem(key,value);
        undo.push(()=>old===null?store.removeItem(key):store.setItem(key,old));
    }
    try{
        put(localStorage,FAV_KEY,JSON.stringify(keys));
        if(prefs){
            for(const s of backupScopes){
                const {active,city,dong}=b.views[s];
                put(localStorage,favoriteViewKey(s),JSON.stringify({active,city,dong}));
            }
            const {scope,theme,unit}=b.preferences;
            put(localStorage,'apt:theme:'+appDir,theme);
            put(localStorage,'apt-unit:'+appDir,unit);
            if(isAdmin())put(localStorage,adminViewSlot,scope);
            else if(originalScope()==='nationwide'&&hasScopeControl()){
                if(directInstall)put(localStorage,'apt-direct-view:'+appDir,scope);
                else if(window._isDeputy)put(localStorage,window._deputyViewKey,scope);
                else put(generalViewStorage(),'apt-general-view:'+appDir,JSON.stringify({exp:window._shareExp,view:scope}));
            }
        }
        put(localStorage,backupMetaKey,JSON.stringify({time:Date.parse(b.createdAt),dirty,restored:true}));
    }catch(e){
        for(const revert of undo.reverse())try{revert();}catch{}
        throw e;
    }
}
function bindBackup(){
    const el=id=>document.getElementById('backup'+id);
    const dlg=document.getElementById('favBackup'),file=el('File'),msg=el('Message');
    const autoKey='apt-restore-auto:'+appDir;
    let pending=null,serial=0,locked='',retry=null,checking=false;
    const allowed=()=>accessValid()&&canFavorite()&&dataReady;
    const live=t=>t===serial&&dlg.open&&allowed();
    function mode(incoming){
        el('Export').hidden=el('Import').hidden=incoming;
        el('Back').hidden=!incoming;
        el('Title').textContent=incoming?'즐겨찾기 복원':'즐겨찾기 백업 · 복원';
        dlg.scrollTop=0;
    }
    function reset(){
        serial++;pending=retry=null;locked='';file.value='';msg.textContent='';
        for(const k of ['Preview','Unlock','Retry','Manual','Secret'])el(k).hidden=true;
        for(const k of ['Pass','Repeat','Key','Paste','Manual'])el(k).value='';
        for(const k of ['Decrypt','Save','Copy','Share','Retry'])el(k).disabled=false;
        el('Lock').checked=false;el('Privacy').hidden=false;
        dlg.querySelector('[value="merge"]').checked=true;el('Prefs').checked=true;
        mode(false);
    }
    function info(){
        el('Info').textContent='이 기기 전체 '+favSet.size+'개 · '+el('Status').textContent.replace('\n',' · ');
    }
    function open(){
        if(!allowed())return;
        reset();syncBackupUI();info();if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
    }
    el('Open').onclick=el('Back').onclick=open;
    el('Close').onclick=()=>dlg.close();
    dlg.addEventListener('close',reset);
    el('Lock').onchange=()=>{
        el('Secret').hidden=!el('Lock').checked;el('Privacy').hidden=el('Lock').checked;
        el('Pass').value=el('Repeat').value='';
        if(el('Lock').checked)el('Pass').focus();
    };
    function note(text){
        msg.textContent=text;
        msg.scrollIntoView({block:'nearest'});
    }
    function stamp(b){
        try{
            const latest=backupSnapshot();
            const dirty=['favorites','preferences','views'].some(k=>JSON.stringify(latest[k])!==JSON.stringify(b[k]));
            localStorage.setItem(backupMetaKey,JSON.stringify({time:Date.parse(b.createdAt),dirty}));
            syncBackupUI();info();
        }catch{}
    }
    async function deliver(data,t){
        if(!live(t))return;
        const {b,action,link,blob}=data;
        const name='Apt-favorites-'+b.createdAt.replace(/[:.]/g,'-');
        if(action==='save'){
            const a=document.createElement('a');
            a.href=URL.createObjectURL(blob);a.download=name+'.json';
            dlg.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
            stamp(b);note('저장을 요청했습니다. 다운로드한 파일이 있는지 확인하세요.');return;
        }
        if(action==='copy'||(!navigator.share&&link)){
            if(!link){note('링크가 길어 복사할 수 없습니다. 백업 파일 저장 또는 공유를 선택하세요.');return;}
            try{
                await navigator.clipboard.writeText(link);
                if(!live(t))return;
                await remember(link);
                if(live(t))note('복원 링크를 복사했습니다. 카카오톡 나와의 채팅에 붙여넣고 보관하세요.');
            }catch{
                if(!live(t))return;
                note('아래 링크를 길게 눌러 복사하세요.');
                el('Manual').value=link;el('Manual').hidden=false;el('Manual').select();
            }
            return;
        }
        let payload;
        if(link)payload={title:'아파트 시세표 즐겨찾기 백업',url:link};
        else{
            const files=[new File([blob],name+'.json',{type:'application/json'}),new File([blob],name+'.txt',{type:'text/plain'})];
            const item=files.find(f=>navigator.canShare?.({files:[f]}));
            if(!item||!navigator.share){note('링크가 길고 이 기기에서는 파일 공유를 지원하지 않습니다. 백업 파일 저장을 이용하세요.');return;}
            payload={files:[item]};
        }
        try{
            await navigator.share(payload);
            if(!live(t))return;
            stamp(b);note((link?'복원 링크':'백업 파일')+' 공유를 요청했습니다. 나와의 채팅에서 전송 결과를 확인하세요.');
        }catch(e){
            if(!live(t))return;
            if(e.name==='AbortError'){note('공유가 취소되었습니다.');return;}
            if(retry){note('공유창을 열 수 없습니다. 링크 복사 또는 파일 저장을 이용하세요.');return;}
            retry=data;el('Retry').hidden=false;
            note('공유할 백업이 준비되었습니다. 아래 버튼을 눌러 공유창을 열어 주세요.');
            el('Retry').scrollIntoView({block:'nearest'});
        }
    }
    function busy(flag){
        for(const k of ['Save','Copy','Share','Retry'])el(k).disabled=flag;
    }
    el('Retry').onclick=async()=>{
        const t=serial;busy(true);el('Retry').hidden=true;
        try{if(retry)await deliver(retry,t);}finally{if(t===serial){busy(false);retry=null;}}
    };
    el('Export').oninput=()=>{
        serial++;busy(false);retry=null;el('Retry').hidden=el('Manual').hidden=true;msg.textContent='';
    };
    async function send(action){
        if(!allowed())return;
        const t=++serial,pass=el('Lock').checked?el('Pass').value:'';
        retry=null;el('Retry').hidden=el('Manual').hidden=true;
        if(el('Lock').checked&&(pass.trim().length<10||pass!==el('Repeat').value)){
            note('비밀번호를 10자 이상으로 두 번 동일하게 입력하세요.');return;
        }
        busy(true);msg.textContent='백업을 준비하고 있습니다…';
        try{
            const b=validateBackup(backupSnapshot());
            const raw=JSON.stringify(b);
            if(new Blob([raw]).size>8388608)throw Error();
            const token=action==='save'&&!pass?'':await packFavorites(raw,pass);
            if(!live(t))return;
            const blob=new Blob([pass?JSON.stringify({type:'apt-kb-locked',version:1,token}):raw],{type:'application/json'});
            if(blob.size>8388608)throw Error();
            const link=token&&restoreBase.length+token.length<=1900?restoreBase+token:'';
            await deliver({b,action,link,blob},t);
        }catch{if(live(t))note('백업을 만들지 못했습니다. 파일 크기와 브라우저의 암호화 지원을 확인하세요.');}
        finally{if(t===serial)busy(false);}
    }
    for(const k of ['Share','Copy','Save'])el(k).onclick=()=>send(k.toLowerCase());
    function preview(b){
        const old=localStorage.getItem(FAV_KEY);
        const current=new Set(JSON.parse(old||'[]'));
        const merged=[...new Set([...current,...b.favorites])];
        const added=merged.length-current.size;
        mode(true);el('Unlock').hidden=true;locked='';el('Key').value='';
        msg.textContent=backupTime(b.createdAt)+' · 백업 '+b.favorites.length+'개\n기존과 중복 '+(b.favorites.length-added)+'개 · 새 단지 '+added+'개';
        for(const s of backupScopes){
            const v=b.views[s];msg.textContent+='\n'+scopeName(s)+' · '+(v.dong||v.city||'전체');
        }
        el('Merge').textContent='기존 유지 · 총 '+merged.length+'개';
        el('Replace').textContent='기존 '+(merged.length-b.favorites.length)+'개 삭제 · 총 '+b.favorites.length+'개';
        pending={b,old,merged};el('Preview').hidden=false;
    }
    async function receive(token,src){
        if(!allowed())return;
        open();mode(true);
        const t=serial;msg.textContent='백업을 확인하고 있습니다…';
        try{
            if(src){
                if(src.size>8388608)throw Error();
                const b=JSON.parse(await src.text());
                if(!live(t))return;
                if(b?.type!=='apt-kb-locked'){preview(validateBackup(b));return;}
                if(b.version!==1||typeof b.token!=='string'||!/^1[gr]e\./.test(b.token))throw Error();
                token=b.token;
            }
            if(!validFavToken(token))throw Error();
            if(token[2]==='e'){
                locked=token;el('Unlock').hidden=false;
                msg.textContent='암호화한 백업입니다. 백업할 때 정한 비밀번호를 입력하세요.';
                el('Key').focus();return;
            }
            const b=await unpackFavorites(token,'');
            if(live(t))preview(b);
        }catch{if(live(t))note('올바른 아파트 시세표 복원 링크 또는 백업 파일을 선택하세요. (최대 8MB)');}
    }
    el('Decrypt').onclick=async()=>{
        if(!allowed()||!locked||el('Decrypt').disabled)return;
        const t=serial;el('Decrypt').disabled=true;
        try{
            const b=await unpackFavorites(locked,el('Key').value);
            if(live(t))preview(b);
        }catch{if(live(t))note('비밀번호가 다르거나 백업이 손상되었습니다. 다시 확인하세요.');}
        finally{if(t===serial)el('Decrypt').disabled=false;}
    };
    el('Key').onkeydown=e=>{if(e.key==='Enter')el('Decrypt').click();};
    el('Choose').onclick=()=>{if(allowed()){file.value='';file.click();}};
    file.onchange=()=>{if(file.files[0])void receive('',file.files[0]);};
    el('Apply').onclick=()=>{
        if(!pending||!allowed())return;
        const {b,old,merged}=pending;
        const replace=dlg.querySelector('[value="replace"]').checked;
        const keys=replace?b.favorites:merged,prefs=el('Prefs').checked;
        if(!confirm((replace?'기존 목록을 지우고 파일의 '+keys.length+'개로 교체':'중복을 제외하고 총 '+keys.length+'개로 병합')+'할까요?'+(prefs?'\n지역별 탭과 화면 설정도 바뀝니다.':'')))return;
        if(!allowed())return;
        try{
            if(old!==localStorage.getItem(FAV_KEY)){preview(b);msg.textContent="기기 목록이 변경되었습니다. 다시 확인하세요.\n"+msg.textContent;return;}
            if(keys.length>50000)throw Error();
            applyBackup(b,keys,prefs,!prefs||keys.length!==b.favorites.length);
        }catch{msg.textContent='복원하지 못했습니다. 저장 공간과 파일을 확인하세요.';return;}
        dlg.close();location.reload();
    };
    const seenKey='apt-fav-seen:'+appDir;
    async function remember(link){
        try{localStorage.setItem(seenKey,await bufferSignature(new TextEncoder().encode(link)));}catch{}
    }
    function extract(text){
        if(typeof text!=='string'||text.length>6000)return '';
        for(const part of text.split(/\s+/)){
            if(part.startsWith(restoreBase)&&part.length<=1900&&validFavToken(part.slice(restoreBase.length)))return part;
        }
        return '';
    }
    function acceptText(text){
        const link=extract(text);
        if(!link){note('이 사이트에서 만든 복원 링크를 붙여넣으세요.');return;}
        void remember(link);void receive(link.slice(restoreBase.length));
    }
    el('Paste').oninput=()=>{if(el('Paste').value)acceptText(el('Paste').value);};
    el('Read').onclick=async()=>{
        const t=serial;
        try{const text=await navigator.clipboard.readText();if(live(t))acceptText(text);}
        catch{if(live(t)){note('클립보드를 읽지 못했습니다. 입력란에 직접 붙여넣으세요.');el('Paste').focus();}}
    };
    const installed=isPWAInstalled();
    el('AutoRow').hidden=el('AutoNote').hidden=!installed;
    // No stored choice means ON for installed apps. A saved OFF always wins.
    function autoEnabled(){
        if(!installed)return false;
        try{
            const value=localStorage.getItem(autoKey);
            return value===null||value==='1';
        }catch{return false;}
    }
    el('Auto').checked=autoEnabled();
    window.addEventListener('storage',e=>{
        if(e.key===autoKey||e.key===null)el('Auto').checked=autoEnabled();
    });
    el('Auto').onchange=async()=>{
        try{localStorage.setItem(autoKey,el('Auto').checked?'1':'0');}
        catch{el('Auto').checked=autoEnabled();note('자동 인식 설정을 저장하지 못했습니다.');return;}
        if(el('Auto').checked)el('Read').click();
    };
    let deniedHint=false,started=false;
    function canAuto(){
        return installed&&el('Auto').checked&&autoEnabled()&&!document.hidden&&
            document.hasFocus()&&!dlg.open&&allowed();
    }
    async function auto(){
        if(checking||!started||!canAuto())return;
        checking=restoreCheckInFlight=true;
        try{
            let link;
            try{link=extract(await navigator.clipboard.readText());}
            catch{
                if(!deniedHint&&canAuto()){
                    deniedHint=true;
                    showToast('복원 링크를 읽지 못했습니다.\n즐겨찾기 → 백업 · 복원에서 링크를 붙여넣으세요.',5500);
                }
                return;
            }
            if(!link)return;
            const signature=await bufferSignature(new TextEncoder().encode(link));
            if(!canAuto()||localStorage.getItem(seenKey)===signature)return;
            localStorage.setItem(seenKey,signature);
            void receive(link.slice(restoreBase.length));
        }catch{}finally{checking=restoreCheckInFlight=false;}
    }
    function start(){
        if(!dataReady||!accessValid())return;
        const first=!started;started=true;
        if(initialRestore!==null){
            const token=initialRestore;initialRestore=null;
            if(!canFavorite()){showToast('즐겨찾기가 허용된 앱에서 복원해 주세요.');return;}
            if(token.length+restoreBase.length>1900){showToast('복원 링크가 너무 깁니다. 파일을 이용하세요.');return;}
            void remember(restoreBase+token);void receive(token);
        }else if(first)void auto();
    }
    window.addEventListener('hashchange',()=>{
        if(!location.hash.startsWith('#fav='))return;
        initialRestore=location.hash.slice(5);
        history.replaceState(null,'',location.pathname+location.search);start();
    });
    document.addEventListener('apt-backup-ready',start);
    window.addEventListener('focus',auto);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dataReady){syncBackupUI();void auto();}});
}

// Token v1: gzip/raw, encrypted/plain. Encrypted packets contain salt, IV and authenticated ciphertext.
function validFavToken(token){
    return typeof token==='string'&&token.length<=8388608&&/^1[gr][ep]\.[a-zA-Z0-9_-]+$/.test(token);
}
async function transformFavorites(bytes,inflate){
    const stream=new Blob([bytes]).stream().pipeThrough(inflate?new DecompressionStream('gzip'):new CompressionStream('gzip'));
    const reader=stream.getReader(),parts=[];
    let size=0;
    for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.length;
        if(size>8388608){await reader.cancel();throw Error();}
        parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
}
async function favoriteAES(pass,salt){
    const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,
        {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function packFavorites(raw,pass){
    const enc=new TextEncoder();
    const gzip=typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
    const tag='1'+(gzip?'g':'r')+(pass?'e':'p')+'.';
    let bytes=enc.encode(raw);
    if(gzip)bytes=await transformFavorites(bytes,false);
    if(pass){
        const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
        const key=await favoriteAES(pass,salt);
        const protectedBytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(tag)},key,bytes);
        bytes=new Uint8Array(await new Blob([salt,iv,protectedBytes]).arrayBuffer());
    }
    let binary='';
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return tag+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function unpackFavorites(token,pass){return validateBackup(await decodePacket(token,pass));}
async function decodePacket(token,pass){
    if(!validFavToken(token))throw Error();
    const bin=atob(token.slice(4).replaceAll('-','+').replaceAll('_','/'));
    let bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    if(token[2]==='e'){
        if(!pass||bytes.length<45)throw Error();
        const key=await favoriteAES(pass,bytes.slice(0,16));
        bytes=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),
            additionalData:new TextEncoder().encode(token.slice(0,4))},key,bytes.subarray(28)));
    }
    if(token[1]==='g')bytes=await transformFavorites(bytes,true);
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function showBackupHandoff(){
    document.getElementById('splashOverlay')?.remove();
    const dlg=document.getElementById('favBackup');
    const link=restoreBase+initialRestore;
    dlg.innerHTML='<h2>즐겨찾기 복원</h2><p role="status"></p>';
    dlg.addEventListener('cancel',e=>e.preventDefault());
    dlg.showModal();
    const status=dlg.querySelector('p');
    if(!validFavToken(initialRestore)||link.length>1900){status.textContent='올바른 복원 링크를 다시 열어 주세요.';return;}
    status.textContent='이 창은 설치된 앱과 저장 공간이 다를 수 있습니다. 링크를 복사한 후 홈 화면의 아파트 시세표 앱을 열어 주세요.';
    const copy=document.createElement('button'),manual=document.createElement('textarea'),tip=document.createElement('p');
    copy.className='backup-primary';copy.textContent='복원 링크 복사';
    manual.readOnly=true;manual.hidden=true;manual.setAttribute('aria-label','직접 복사할 링크');
    tip.textContent='새 기기에는 먼저 이용 링크로 앱을 설치하세요. 복원 링크를 복사하고 앱을 열면 자동으로 확인합니다. 창이 뜨지 않으면 즐겨찾기 → 백업 · 복원 → 복사한 링크 인식을 누르세요.';
    dlg.append(copy,manual,tip);
    copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(link);copy.textContent='복사 완료 · 설치 앱을 열어 주세요';}
        catch{manual.hidden=false;manual.value=link;manual.select();copy.textContent='아래 링크를 길게 눌러 복사하세요';}
    };
}

// Device detection only affects the empty-storage recovery prompt. All screens share one layout controller.
function supportsMobileRecovery(){
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
        || (navigator.maxTouchPoints>0 && (navigator.platform==='MacIntel' ||
            matchMedia('(pointer: coarse) and (hover: none)').matches));
}
async function setupAppLayout(){
    const key=layoutKey;
    const descriptions={A:'검색창과 지역 탭을 항상 표시해요',B:'검색창 한 줄로 목록을 넓게 봐요',C:'금리와 지역 탭을 함께 볼 수 있어요'};
    const $=s=>document.querySelector(s);
    const header=$('.sticky-header');
    const sheet=$('#appLayoutDialog'),region=$('#regionFilter'),strip=$('.kb-strip');
    const navigation=$('.region-navigation'),sheetRegions=$('.sheet-regions'),sheetRates=$('.sheet-rates');
    const menu=$('#mobileMenu'),star=$('#quickStar');
    const input=$('#searchInput');
    const modal=document.createElement('dialog');
    modal.id='stylePicker';
    modal.className='mobile-ui';
    modal.setAttribute('aria-labelledby','mobileTitle');
    document.body.append(modal);
    const allowed=()=>canSeeRates()?['A','B','C']:['A','B'];
    let style;
    try{style=localStorage.getItem(key);}catch{}
    const existing=hadInstallation || (isPWAInstalled() && !window._isShareRecipient) || isAdmin();
    const transfer=installHint&&!existing&&window._isShareRecipient&&!window._isDeputy;
    const first=!Object.prototype.hasOwnProperty.call(layoutNames,style) && !existing&&!transfer;
    const token=window._shareOrigUrl?new URL(window._shareOrigUrl,location.href).searchParams.get(SHARE_PARAM):null;
    const handoff=()=>{if(token&&accessValid()&&!isAdmin())offerKakaoLink(token,style);};
    function save(value){
        try{localStorage.setItem(key,value);}
        catch{showToast('이 브라우저에서는 화면 설정을 저장할 수 없습니다.');}
    }
    function apply(value){
        style=allowed().includes(value)?value:'A';
        header.dataset.layout=style;
        syncStar();
        const rateParent=style==='C'?header:sheetRates;
        if(strip.parentNode!==rateParent){
            window.saveAptTicker?.(true);
            rateParent.prepend(strip);
        }
        $('.layout-change b').textContent=layoutNames[style]+'　›';
        requestAnimationFrame(()=>{syncScrollPadding();window.fitAptTicker?.();});
    }
    function restore(){
        let saved;
        try{saved=localStorage.getItem(key);}catch{}
        apply(saved||style);
        // Temporary browser previews must not overwrite the installed app's preference.
        if((!saved && existing) || (saved==='C'&&style==='A'&&(isPWAInstalled()||!hadInstallation)))save(style);
    }
    if(transfer){
        apply(installHint);
        save(style);
    }else restore();
    window.updateAppLayout=()=>{if(sheet.open)sheet.close();if(modal.open)modal.close();restore();};
    // Apply cross-window updates after the current dialog closes.
    let changedElsewhere=false;
    function syncWindow(){
        changedElsewhere=false;
        let next;
        try{next=localStorage.getItem(key);}catch{return;}
        apply(next);
    }
    window.addEventListener('storage',e=>{
        if(e.key!==key)return;
        if(modal.open||sheet.open)changedElsewhere=true;
        else syncWindow();
    });
    function reconcile(){if(changedElsewhere&&!sheet.open&&!modal.open)syncWindow();}
    modal.addEventListener('close',reconcile);
    sheet.addEventListener('beforetoggle',e=>{if(e.newState==='closed')window.saveAptTicker?.(strip.parentNode===sheetRates);});
    sheet.addEventListener('close',()=>{menu.setAttribute('aria-expanded',String(sheet.open));reconcile();});
    star.onclick=()=>{if(canFavorite())$('#regionFilter .fav-chip')?.click();};
    new ResizeObserver(syncScrollPadding).observe(header);
    function syncStar(){
        const active=region.classList.contains('saved-view');
        const target=style==='B'&&!active?sheetRegions:navigation;
        if(region.parentNode!==target)target.prepend(region);
        star.hidden=style!=='B'||!canFavorite()||active;
        menu.title=active?'즐겨찾기 설정':activeRegion==='전체'?'메뉴':activeRegion;
        input.placeholder=style!=='B'?(canSmartSearch()?'지역, 단지 또는 조건 검색':'지역 또는 아파트명 검색'):
            '지역, 아파트 검색';
    }
    new MutationObserver(syncStar).observe(region,{attributes:true,attributeFilter:['class'],childList:true});
    region.addEventListener('click',syncStar);
    function choose(initial){
        return new Promise(resolve=>{
            let draft=style;
            modal.className='mobile-ui layout-choice';
            modal.innerHTML=`<div class="choice-wrap">
                <div class="mobile-line"><b>아파트 시세표</b><small>${scopeName(getScope())} 조회</small>
                ${initial?'':'<button type="button" class="dismiss" aria-label="닫기">×</button>'}</div>
                <h2 id="mobileTitle">어떤 화면이 편하세요?</h2>
                <p>원하는 스타일을 눌러 상단 구성을 확인해 보세요.</p>
                <div class="mobile-line"><b>미리보기</b><strong id="styleName"></strong></div>
                <div id="styleSample" aria-hidden="true"></div>
                ${allowed().map(code=>`<button type="button" class="layout-option" data-style="${code}">
                 <span class="layout-icon">${'<i></i>'.repeat({A:2,B:1,C:3}[code])}</span>
                 <span><b>${layoutNames[code]}</b>${code==='A'?'<em>추천</em>':''}<small>${descriptions[code]}</small></span></button>`).join('')}
                <p>시작한 뒤에도 메뉴에서 변경할 수 있어요.</p>
                <button type="button" class="layout-go"></button></div>`;
            function preview(code){
                draft=code;
                const fav=canFavorite();
                const rate=code==='C'?'<div class="sample-rate">주택담보 · 금융채 5년 변동형</div>':'';
                const tabs=code==='B'?'':`<div class="sample-tabs">${fav?'<b>☆ 즐겨찾기</b>':''}${'<b>전체</b>'}<b>서울</b><b>경기</b><b>인천</b></div>`;
                $('#styleSample').innerHTML=rate+'<div class="mobile-line"><span>지역 또는 아파트명 검색</span>'+(fav&&code==='B'?'☆':'')+'<b>메뉴 ﹀</b></div>'+tabs+
                    '<div class="sample-card">'+(fav?'☆　':'')+'논현한빛　·　서울 강남구 논현동</div><div class="sample-card">공덕센트럴　·　서울 마포구 공덕동</div>';
                $('#styleName').textContent=layoutNames[code];
                modal.querySelectorAll('[data-style]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===code)));
                $('.layout-go').textContent=layoutNames[code]+(initial?'으로 시작하기':'으로 변경하기');
            }
            preview(style);
            const options=Array.from(modal.querySelectorAll('[data-style]'));
            options.forEach((button,index)=>{
                button.onkeydown=e=>{
                    if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;
                    e.preventDefault();
                    const step=['ArrowDown','ArrowRight'].includes(e.key)?1:-1;
                    const next=options[(index+step+options.length)%options.length];
                    next.focus();
                    preview(next.dataset.style);
                };
            });
            modal.oncancel=e=>{if(initial)e.preventDefault();};
            modal.onclick=e=>{
                const btn=e.target.closest('[data-style]');
                if(btn)preview(btn.dataset.style);
                else if(e.target.closest('.layout-go')&&accessValid()){
                    apply(draft);save(style);handoff();modal.close();aptMotion.enter(header);
                }else if(!initial&&(e.target===modal||e.target.closest('.dismiss')))modal.close();
            };
            modal.onclose=()=>{modal.innerHTML='';resolve();};
            modal.showModal();
            modal.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
            modal.scrollTop=0;
        });
    }
    // The sheet is permanent. Only the rate strip and region row change parents.
    menu.onclick=()=>{
        if(!accessValid()||modal.open||sheet.open)return;
        sheet.classList.toggle('as-admin',isAdmin());
        $('#sheetTitle').textContent=isAdmin()?'관리자 모드':'아파트 시세표';
        $('#shareBtnOpen .share-btn-text').textContent=isAdmin()||window._isDeputy?'공유 링크 발급':window._isShareRecipient?'받은 링크 공유':'공유하기';
        menu.setAttribute('aria-expanded','true');
        searchLab.menu();
        syncInstallGuideMenu();
        sheet.showModal();
        sheet.querySelector('.dismiss').focus({preventScroll:true});
        sheet.scrollTop=0;
        sheet.style.setProperty('--menu-height',Math.floor(window.visualViewport?.height||innerHeight)+'px');
        window.fitAptTicker?.();
    };
    sheet.addEventListener('click',e=>{
        window.saveAptTicker?.();
        if(e.target.closest('.sheet-actions button,.sheet-admin button'))sheet.close();
    },true);
    sheet.addEventListener('click',e=>{
        if(e.target.closest('.layout-change')){
            sheet.close();
            reconcile();
            if(accessValid())choose(false);
        }else if(e.target===sheet||e.target.closest('.dismiss,.region-chip'))aptMotion.close(sheet);
    });
    const fitMenu=()=>{if(sheet.open)sheet.style.setProperty('--menu-height',Math.floor(window.visualViewport?.height||innerHeight)+'px');};
    window.visualViewport?.addEventListener('resize',fitMenu);
    window.addEventListener('resize',fitMenu);
    sheet.addEventListener('cancel',e=>{window.saveAptTicker?.();if(aptMotion.enabled()){e.preventDefault();aptMotion.close(sheet);}});
    let startY=null;
    sheet.addEventListener('touchstart',e=>{
        startY=sheet.scrollTop<=0&&e.target.closest('.sheet-grip')?e.touches[0].clientY:null;
    },{passive:true});
    sheet.addEventListener('touchend',e=>{
        if(sheet.scrollTop<=0&&startY!==null&&e.changedTouches[0].clientY-startY>55)aptMotion.close(sheet);
        startY=null;
    },{passive:true});
    if(first)await choose(true);
    else handoff();
}

// Read-only search snapshots. Never import an access profile from a result link.
const resultLife=14*86400000;
const resultFields=['공급면적','전용면적','공급평형','전용평형','suffix','하한가Raw','일반가Raw','상한가Raw','diffLow','diffMid','diffHigh'];
const resultDate=t=>new Date(t).toLocaleString('ko-KR',{dateStyle:'medium',timeStyle:'short'});
async function copyResult(url,note){
    try{await navigator.clipboard.writeText(url);note.textContent='링크를 복사했어요. 대화창에 붙여넣어 주세요.';}
    catch{note.textContent='아래 링크를 길게 눌러 복사해 주세요.';
        const box=document.createElement('textarea');box.readOnly=true;box.value=url;note.append(box);box.select();}
}
async function openPriceShare(){
    if(!accessValid()||!canSmartSearch())return;
    const query=document.getElementById('searchInput').value.trim();
    if(!query){document.getElementById('smartGuide').click();return;}
    if(query.toLowerCase()!==lastAppliedSearch)applyFilters();
    const dlg=document.createElement('dialog');
    dlg.className='mobile-ui';
    dlg.setAttribute('aria-label','스마트 검색 공유');
    dlg.innerHTML=`<section class="result-box">
      <div class="mobile-line"><h2>✦ 스마트 검색 공유</h2><button class="dismiss" aria-label="닫기">×</button></div>
      <strong></strong><p role="status"></p><div hidden>
      <p class="result-info"></p><select aria-label="공유할 결과 구간"></select>
      <button class="layout-go">카카오톡 등으로 공유</button>
      <div class="result-actions"><a>문자 보내기</a><button>링크 복사</button></div>
      <p class="result-tip" aria-live="polite">공유 목록에서 카카오톡을 선택하세요. 링크를 받은 사람은 누구나 검색어와 해당 시세를 볼 수 있어요.</p>
      </div></section>`;
    document.body.append(dlg);
    const el=s=>dlg.querySelector(s);
    el('.dismiss').onclick=()=>dlg.close();
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
    el('strong').textContent=query;
    const msg=el('[role=status]');
    if(!filteredGroups.length||smartQuery?.error){msg.textContent='공유할 시세가 없어요. 검색 조건을 바꿔 주세요.';return;}
    const created=Date.now(),expiry=created+resultLife,first=firstHomeFor(smartQuery);
    const labels=[scopeName(getScope()),compareHint(smartQuery),activeFavOnly?['즐겨찾기',favoriteCity,favoriteDong].filter(Boolean).join(' '):activeRegion,
      first?'생애최초':'',document.getElementById('sortSelect').selectedOptions[0]?.textContent].filter(Boolean).join(' · ');
    const meta=['apt31',created,query,document.getElementById('baseDateLabel').textContent,labels,first,areaUnit,filteredGroups.length];
    const source=filteredGroups;
    const base=location.origin+appDir+'index.html?result='+created.toString(36)+'#sr=';
    msg.textContent='검색 결과를 링크로 만드는 중입니다…';
    try{
        if(query.length>500||labels.length>500)throw Error();
        const links=[],select=el('select');
        let whole='';
        if(source.length<=500&&source.reduce((n,g)=>n+g.rows.length,0)<=1600){
            const all=source.map(g=>[g.지역,g.아파트,g.regZone,g.rows.map(r=>resultFields.map(k=>r[k]))]);
            whole=base+await packFavorites(JSON.stringify([...meta,0,all]),'');
            if(whole.length>16000)whole='';
        }
        // Use whole groups whenever possible. Split a single oversized complex by floor plan.
        async function part(groups,start){
            if(!dlg.open)return;
            if(groups.length>32||groups.reduce((n,g)=>n+g.rows.length,0)>1600&&groups.length>1){
                const m=Math.floor(groups.length/2);
                await part(groups.slice(0,m),start);await part(groups.slice(m),start+m);return;
            }
            const data=groups.map(g=>[g.지역,g.아파트,g.regZone,g.rows.map(r=>resultFields.map(k=>r[k]))]);
            const url=base+await packFavorites(JSON.stringify([...meta,start,data]),'');
            if(url.length>1900||groups[0].rows.length>1600){
                if(groups.length>1){
                    const m=Math.floor(groups.length/2);
                    await part(groups.slice(0,m),start);await part(groups.slice(m),start+m);
                }else{
                    const g=groups[0],m=Math.floor(g.rows.length/2);
                    if(!m)throw Error();
                    await part([{...g,rows:g.rows.slice(0,m)}],start);await part([{...g,rows:g.rows.slice(m)}],start);
                }
                return;
            }
            links.push(url);
            select.add(new Option(links.length+'번 링크 · '+groups[0].아파트+(groups.length>1?' 외 '+(groups.length-1)+'개 단지':'')+' · '+data.reduce((n,g)=>n+g[3].length,0)+'개 평형'));
        }
        if(!whole||whole.length>1900)await part(source,0);
        if(whole){
            links.unshift(whole);
            select.prepend(new Option('전체 '+source.length+'개 단지 · 링크 1개'));
            select.selectedIndex=0;
        }
        if(!dlg.open||!accessValid()||!canSmartSearch())return;
        msg.textContent=source.length+'개 단지 · '+meta[3];
        el('.result-info').textContent=resultDate(expiry)+'까지 열람 가능'+(links.length>1?whole?'\n전체 링크가 길어요. 문자에서 잘리면 아래에서 구간별 링크를 선택해 보내세요.':'\n결과가 길어 '+links.length+'개 링크로 나눴어요. 구간을 선택해 각각 보내 주세요.':'');
        select.hidden=links.length===1;
        const tip=el('.result-tip');
        const current=()=>links[select.selectedIndex];
        const offset=whole?1:0;
        const title=()=>'아파트 시세표'+(links.length>1&&select.selectedIndex>=offset?' ('+(select.selectedIndex+1-offset)+'/'+(links.length-offset)+')':'');
        function valid(){return accessValid()&&canSmartSearch()&&Date.now()<expiry;}
        function setSms(){
            el('a').href='sms:'+(/iPhone|iPad|iPod/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(title()+'\n'+current());
            tip.textContent='링크를 받은 사람은 누구나 검색어와 해당 시세를 볼 수 있어요. 긴 문자는 일부 기기에서 잘릴 수 있어요.';
        }
        select.onchange=setSms;setSms();
        el('a').onclick=e=>{if(!valid())e.preventDefault();else searchLab.interact('share');};
        el('.result-actions button').onclick=()=>{if(valid()){searchLab.interact('share');copyResult(current(),tip);}};
        el('.layout-go').onclick=async()=>{
            if(!valid())return;
            searchLab.interact('share');
            try{if(navigator.share){await navigator.share({title:title(),text:title(),url:current()});return;}}
            catch(e){if(e.name==='AbortError')return;}
            await copyResult(current(),tip);
        };
        el('div[hidden]').hidden=false;
    }catch{msg.textContent='링크를 만들지 못했어요. 검색 범위를 좁혀 다시 시도해 주세요.';}
}
async function showPriceView(){
    const root=document.createElement('main');
    root.className='price-view';
    document.body.replaceChildren(root);
    document.title='공유받은 시세 · 아파트 시세표';
    const message=text=>{root.textContent=text;};
    message('공유받은 시세를 여는 중입니다…');
    try{
        const token=location.hash.slice(4);
        if(!location.hash.startsWith('#sr=')||token.length>16000||!/^1[gr]p\./.test(token))throw Error();
        const [v,t,q,date,labels,first,unit,total,start,data]=await decodePacket(token,'');
        const str=(s,n)=>typeof s==='string'&&s.length<=n;
        if(v!=='apt31'||!Number.isSafeInteger(t)||t>Date.now()+300000||
           t.toString(36)!==new URLSearchParams(location.search).get('result')||
           !str(q,500)||!str(date,120)||!str(labels,500)||typeof first!=='boolean'||
           !['sqm','pyeong'].includes(unit)||!Number.isSafeInteger(total)||!Number.isSafeInteger(start)||
           start<0||!Array.isArray(data)||!data.length||data.length>500||start+data.length>total)throw Error();
        const expiry=t+resultLife;
        let timer,ended=false;
        function check(){
            clearTimeout(timer);
            if(ended||Date.now()>=expiry){
                ended=true;message('14일의 열람 기간이 끝났어요. 보낸 분께 새 검색 결과를 요청해 주세요.');return false;
            }
            timer=setTimeout(check,expiry-Date.now()+1);return true;
        }
        if(!check())return;
        window.addEventListener('pageshow',check);
        document.addEventListener('visibilitychange',check);
        activeFirstHome=first;
        document.body.classList.toggle('pyeong-mode',unit==='pyeong');
        let rowCount=0;
        const groups=data.map(([지역,아파트,regZone,values])=>{
            if(!str(지역,200)||!str(아파트,200)||![null,'A','B'].includes(regZone)||!Array.isArray(values)||!values.length||(rowCount+=values.length)>1600)throw Error();
            const rows=values.map(a=>{
                if(!Array.isArray(a)||a.length!==resultFields.length||!a.every((x,i)=>i<5?str(x,80):
                  (i>=8&&x===null)||(Number.isFinite(x)&&Math.abs(x)<1e10&&(i>=8||x>=0))))throw Error();
                return Object.fromEntries(resultFields.map((key,i)=>[key,a[i]]));
            });
            return {지역,아파트,regZone,rows};
        });
        root.innerHTML=`<header><b>✦ 공유받은 시세 · 읽기 전용</b><h1></h1><p></p><strong></strong>
          <p class="result-dates"></p><div class="result-actions"><button>링크 복사</button></div><small role="status"></small></header>`;
        const el=s=>root.querySelector(s);
        el('h1').textContent=q;el('p').textContent=labels;
        el('strong').textContent=(total===groups.length?total+'개 단지':'전체 '+total+'개 중 '+(start+1)+'~'+(start+groups.length)+'번째 단지 · 일부 결과')+' · '+groups.reduce((n,g)=>n+g.rows.length,0)+'개 평형';
        el('.result-dates').textContent=date+'\n공유 시점의 시세 · '+resultDate(expiry)+'까지';
        el('button').onclick=()=>copyResult(location.href,el('small'));
        if(isPWAInstalled()){
            const btn=document.createElement('button');btn.textContent='내 시세표 열기';
            btn.onclick=()=>location.assign(appDir+'index.html');el('.result-actions').append(btn);
        }else if(/KAKAOTALK/i.test(navigator.userAgent)){
            if(/Android/i.test(navigator.userAgent)&&location.protocol==='https:'){
                const external=document.createElement('a');
                const target=location.origin+appDir+'index.html?result='+t.toString(36)+'#sr='+token;
                external.href='intent://'+target.slice(8)+'#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url='+encodeURIComponent(target)+';end';
                external.textContent='앱·브라우저 열기';
                el('.result-actions').prepend(external);
            }
            el('small').textContent='카카오톡 메뉴에서 외부 브라우저로 열거나 링크를 복사해 기본 브라우저에 붙여넣으세요.';
        }
        groups.forEach((g,i)=>{
            const card=document.createElement('details');
            const prices=g.rows.map(r=>r.일반가Raw).filter(Boolean),lo=Math.min(...prices),hi=Math.max(...prices);
            card.innerHTML='<summary><b></b><span></span><strong></strong></summary><div></div>';
            card.querySelector('b').textContent=g.아파트;
            card.querySelector('span').textContent=g.지역+' · '+g.rows.length+'개 평형';
            card.querySelector('strong').textContent=prices.length?'일반가 '+priceText(lo)+(hi!==lo?' ~ '+priceText(hi):'')+'만':'일반가 미제공';
            card.querySelector('div').innerHTML=createGroupDetails(g);
            card.open=i===0;root.append(card);
        });
    }catch{message('링크가 잘렸거나 올바르지 않아요. 전체 링크를 다시 받아 주세요.');}
}

// v14.41. IDs and vocabulary only. Search text never enters the network payload.
const searchLab=(()=>{
    const $=id=>document.getElementById(id);
    const pref='apt:improve:1:'+appDir,cache='apt:dict:1:'+appDir;
    const targets=['대출','생애최초','즐겨찾기','상승','하락','전용','공급','매매가','지난주 대비','낮은 순','높은 순'];
    const words={융자:'대출',주택대출:'대출',담보융자:'대출',첫집:'생애최초',첫구매:'생애최초',생첫:'생애최초',즐찾:'즐겨찾기',찜목록:'즐겨찾기',관심목록:'즐겨찾기',오름:'상승',떡상:'상승',오른단지:'상승',내림:'하락',떡락:'하락',실면적:'전용',실평수:'전용',분양면적:'공급',집값:'매매가',매맷값:'매매가',전주비:'지난주 대비',저가순:'낮은 순',고가순:'높은 순'};
    const kinds={loan:'대출',first:'생애최초',price:'가격',area:'면적',change:'등락',fav:'즐겨찾기',order:'정렬',other:'기타'};
    const results={empty:'결과 없음',invalid:'해석 오류',missing:'비교 자료 없음',one:'1개',few:'2~10개',many:'11개 이상'};
    const channel={web:'웹',app:'설치 앱'},screen={phone:'모바일',tablet:'태블릿',pc:'PC'};
    let key='',choice='',dict={revision:0,terms:{}},lastSync=0;
    let visitor=null,admin=null,timeout=0,pending=null,previous=null,consentEpoch=0,offer=false,sequence=0;
    let sending=false,queue=[],failed=false,lastStatus='',sheet=null;
    const root=FIREBASE_URL+'/aptSearch35/';
    const reasons={region:'지역 불일치',name:'단지명·검색어',loan:'대출 조건',price:'가격 조건',area:'면적 조건',mix:'복합 조건',change:'등락 조건',favorite:'즐겨찾기 범위',expression:'미인식 표현',parse:'조건 해석',missing:'비교 자료 부족',other:'기타·이전 기록'};
    const extension={"주담융자":"대출","주담론":"대출","주담대출":"대출","주담자금대출":"대출","주담대출금":"대출","주담대출한도":"대출","주담담보대출":"대출","주담융자금":"대출","주택융자":"대출","주택론":"대출","주택자금대출":"대출","주택대출금":"대출","주택대출한도":"대출","주택담보대출":"대출","주택융자금":"대출","주택담보융자":"대출","주택담보론":"대출","주택담보자금대출":"대출","주택담보대출금":"대출","주택담보대출한도":"대출","주택담보담보대출":"대출","주택담보융자금":"대출","담보론":"대출","담보대출":"대출","담보자금대출":"대출","담보대출금":"대출","담보대출한도":"대출","담보담보대출":"대출","담보융자금":"대출","은행융자":"대출","은행론":"대출","은행대출":"대출","은행자금대출":"대출","은행대출금":"대출","은행대출한도":"대출","은행담보대출":"대출","은행융자금":"대출","주택구입융자":"대출","주택구입론":"대출","주택구입대출":"대출","주택구입자금대출":"대출","주택구입대출금":"대출","주택구입대출한도":"대출","주택구입담보대출":"대출","주택구입융자금":"대출","내집마련융자":"대출","내집마련론":"대출","내집마련대출":"대출","내집마련자금대출":"대출","내집마련대출금":"대출","내집마련대출한도":"대출","내집마련담보대출":"대출","내집마련융자금":"대출","집융자":"대출","집론":"대출","집대출":"대출","집자금대출":"대출","집대출금":"대출","집대출한도":"대출","집담보대출":"대출","집융자금":"대출","매매융자":"대출","매매론":"대출","매매대출":"대출","매매자금대출":"대출","매매대출금":"대출","매매대출한도":"대출","매매담보대출":"대출","매매융자금":"대출","아파트융자":"대출","아파트론":"대출","아파트대출":"대출","아파트자금대출":"대출","아파트대출금":"대출","아파트대출한도":"대출","아파트담보대출":"대출","아파트융자금":"대출","매수융자":"대출","매수론":"대출","매수대출":"대출","매수자금대출":"대출","매수대출금":"대출","매수대출한도":"대출","매수담보대출":"대출","매수융자금":"대출","구입융자":"대출","구입론":"대출","구입대출":"대출","구입자금대출":"대출","구입대출금":"대출","구입대출한도":"대출","구입담보대출":"대출","구입융자금":"대출","부동산융자":"대출","부동산론":"대출","부동산대출":"대출","부동산자금대출":"대출","부동산대출금":"대출","부동산대출한도":"대출","부동산담보대출":"대출","부동산융자금":"대출","첫내집":"생애최초","첫내집마련":"생애최초","첫주택구매":"생애최초","첫집구매":"생애최초","첫주택구입":"생애최초","첫집장만":"생애최초","첫주택마련":"생애최초","첫매수":"생애최초","첫구입자":"생애최초","첫구매자":"생애최초","첫매수자":"생애최초","첫번째내집":"생애최초","첫번째내집마련":"생애최초","첫번째주택구매":"생애최초","첫번째집구매":"생애최초","첫번째주택구입":"생애최초","첫번째집장만":"생애최초","첫번째주택마련":"생애최초","첫번째매수":"생애최초","첫번째구입자":"생애최초","첫번째구매자":"생애최초","첫번째매수자":"생애최초","생애첫내집":"생애최초","생애첫내집마련":"생애최초","생애첫주택구매":"생애최초","생애첫집구매":"생애최초","생애첫주택구입":"생애최초","생애첫집장만":"생애최초","생애첫주택마련":"생애최초","생애첫매수":"생애최초","생애첫구입자":"생애최초","생애첫구매자":"생애최초","생애첫매수자":"생애최초","생애최초내집":"생애최초","생애최초내집마련":"생애최초","생애최초주택구매":"생애최초","생애최초집구매":"생애최초","생애최초주택구입":"생애최초","생애최초집장만":"생애최초","생애최초주택마련":"생애최초","생애최초매수":"생애최초","생애최초구입자":"생애최초","생애최초구매자":"생애최초","생애최초매수자":"생애최초","최초내집":"생애최초","최초내집마련":"생애최초","최초주택구매":"생애최초","최초집구매":"생애최초","최초주택구입":"생애최초","최초집장만":"생애최초","최초주택마련":"생애최초","최초매수":"생애최초","최초구입자":"생애최초","최초구매자":"생애최초","최초매수자":"생애최초","내생애첫내집":"생애최초","내생애첫내집마련":"생애최초","내생애첫주택구매":"생애최초","내생애첫집구매":"생애최초","내생애첫주택구입":"생애최초","내생애첫집장만":"생애최초","내생애첫주택마련":"생애최초","내생애첫매수":"생애최초","내생애첫구입자":"생애최초","내생애첫구매자":"생애최초","내생애첫매수자":"생애최초","관심단지":"즐겨찾기","관심아파트":"즐겨찾기","관심매물":"즐겨찾기","관심리스트":"즐겨찾기","찜단지":"즐겨찾기","찜아파트":"즐겨찾기","찜매물":"즐겨찾기","찜리스트":"즐겨찾기","찜한단지":"즐겨찾기","찜한아파트":"즐겨찾기","찜한매물":"즐겨찾기","찜한목록":"즐겨찾기","찜한리스트":"즐겨찾기","저장한단지":"즐겨찾기","저장한아파트":"즐겨찾기","저장한매물":"즐겨찾기","저장한목록":"즐겨찾기","저장한리스트":"즐겨찾기","즐찾단지":"즐겨찾기","즐찾아파트":"즐겨찾기","즐찾매물":"즐겨찾기","즐찾목록":"즐겨찾기","즐찾리스트":"즐겨찾기","즐겨찾는단지":"즐겨찾기","즐겨찾는아파트":"즐겨찾기","즐겨찾는매물":"즐겨찾기","즐겨찾는목록":"즐겨찾기","즐겨찾는리스트":"즐겨찾기","북마크한단지":"즐겨찾기","북마크한아파트":"즐겨찾기","북마크한매물":"즐겨찾기","북마크한목록":"즐겨찾기","북마크한리스트":"즐겨찾기","전용넓이":"전용","전용크기":"전용","전용면적":"전용","전용평수":"전용","전용평형":"전용","실제넓이":"전용","실제크기":"전용","실제면적":"전용","실제평수":"전용","실제평형":"전용","실넓이":"전용","실크기":"전용","실평형":"전용","실사용넓이":"전용","실사용크기":"전용","실사용면적":"전용","실사용평수":"전용","실사용평형":"전용","실거주넓이":"전용","실거주크기":"전용","실거주면적":"전용","실거주평수":"전용","실거주평형":"전용","내부넓이":"전용","내부크기":"전용","내부면적":"전용","내부평수":"전용","내부평형":"전용","분양넓이":"공급","분양크기":"공급","분양평수":"공급","분양평형":"공급","공급넓이":"공급","공급크기":"공급","공급평수":"공급","공급면적":"공급","공급평형":"공급","매매가격":"매매가","매매값":"매매가","매매금액":"매매가","매매시세":"매매가","매매가액":"매매가","매수가격":"매매가","매수값":"매매가","매수금액":"매매가","매수시세":"매매가","매수가액":"매매가","아파트가격":"매매가","아파트값":"매매가","아파트금액":"매매가","아파트시세":"매매가","아파트가액":"매매가","주택가격":"매매가","주택값":"매매가","주택금액":"매매가","주택시세":"매매가","주택가액":"매매가","시장가격":"매매가","시장값":"매매가","시장금액":"매매가","시장시세":"매매가","시장가액":"매매가","집가격":"매매가","집금액":"매매가","집시세":"매매가","집가액":"매매가","부동산가격":"매매가","부동산값":"매매가","부동산금액":"매매가","부동산시세":"매매가","부동산가액":"매매가","값이올라간":"상승","값이뛴":"상승","값이오른":"상승","값이상승한":"상승","값이급등한":"상승","가격이올라간":"상승","가격이뛴":"상승","가격이오른":"상승","가격이상승한":"상승","가격이급등한":"상승","시세가올라간":"상승","시세가뛴":"상승","시세가오른":"상승","시세가상승한":"상승","시세가급등한":"상승","많이올라간":"상승","많이뛴":"상승","많이오른":"상승","많이상승한":"상승","많이급등한":"상승","크게올라간":"상승","크게뛴":"상승","크게오른":"상승","크게상승한":"상승","크게급등한":"상승","급격히올라간":"상승","급격히뛴":"상승","급격히오른":"상승","급격히상승한":"상승","급격히급등한":"상승","껑충올라간":"상승","껑충뛴":"상승","껑충오른":"상승","껑충상승한":"상승","껑충급등한":"상승","값이떨어진":"하락","값이하락한":"하락","값이급락한":"하락","값이내린":"하락","값이빠진":"하락","가격이떨어진":"하락","가격이하락한":"하락","가격이급락한":"하락","가격이내린":"하락","가격이빠진":"하락","시세가떨어진":"하락","시세가하락한":"하락","시세가급락한":"하락","시세가내린":"하락","시세가빠진":"하락","많이떨어진":"하락","많이하락한":"하락","많이급락한":"하락","많이내린":"하락","많이빠진":"하락","크게떨어진":"하락","크게하락한":"하락","크게급락한":"하락","크게내린":"하락","크게빠진":"하락","급격히떨어진":"하락","급격히하락한":"하락","급격히급락한":"하락","급격히내린":"하락","급격히빠진":"하락","싼순":"낮은 순","싼순서":"낮은 순","싼순으로":"낮은 순","저렴한순":"낮은 순","저렴한순서":"낮은 순","저렴한순으로":"낮은 순","최저가순":"낮은 순","최저가순서":"낮은 순","최저가순으로":"낮은 순","가격낮은순":"낮은 순","가격낮은순서":"낮은 순","가격낮은순으로":"낮은 순","시세낮은순":"낮은 순","시세낮은순서":"낮은 순","시세낮은순으로":"낮은 순","비싼순":"높은 순","비싼순서":"높은 순","비싼순으로":"높은 순","고가순서":"높은 순","고가순으로":"높은 순","최고가순":"높은 순","최고가순서":"높은 순","최고가순으로":"높은 순","가격높은순":"높은 순","가격높은순서":"높은 순","가격높은순으로":"높은 순","시세높은순":"높은 순","시세높은순서":"높은 순","시세높은순으로":"높은 순","지난주비교":"지난주 대비","지난주기준":"지난주 대비","지난주보다":"지난주 대비","지난주차이":"지난주 대비","지난주에비해":"지난주 대비","지난주와비교":"지난주 대비","전주비교":"지난주 대비","전주기준":"지난주 대비","전주보다":"지난주 대비","전주차이":"지난주 대비","전주에비해":"지난주 대비","전주와비교":"지난주 대비","저번주비교":"지난주 대비","저번주기준":"지난주 대비","저번주보다":"지난주 대비","저번주차이":"지난주 대비","저번주에비해":"지난주 대비","저번주와비교":"지난주 대비","일주일전비교":"지난주 대비","일주일전기준":"지난주 대비","일주일전보다":"지난주 대비","일주일전차이":"지난주 대비","일주일전에비해":"지난주 대비","일주일전와비교":"지난주 대비","주담대":"대출","주담금":"대출","융자한도":"대출","대출여력":"대출","대출가능액":"대출","대출한도액":"대출","담보한도":"대출","생초자":"생애최초","첫주택":"생애최초","관심단지들":"즐겨찾기","실평":"전용","매맷가격":"매매가","급등주택":"상승","급락주택":"하락"};
    const vocabulary={...words,...extension};
    // Only domain-specific morphemes, never arbitrary Korean text.
    const compound=/^(주택|아파트|은행|매매|내집|부동산|주담|주담대|담보|매수|구입|주거|주택담보|생애|첫집|최초|실거주|분양|전용|공급|관심|찜|매물|시세|집값|거래|가격|일반가|주간|전주|지난주|저번주|융자|대출|한도|최저|최고|급등|급락|상승|하락|자금|금액|매매가|기준|면적|평수|순위|변동|비교|가능액|리스트|목록|한도액|대비|순서|조회|조건|순){2,4}$/;
    function expression(text){
        if(!['terms','wide'].includes(choice))return '-';
        const tokens=text.normalize('NFC').split(/[\s,?!·()]+/);
        const known=(text.match(/[가-힣]+/g)||[]).find(t=>Object.hasOwn(words,t));
        if(choice!=='wide')return known||'-';
        return tokens.find(t=>(Object.hasOwn(extension,t)||t.length>=3&&t.length<=14&&compound.test(t))&&!targets.includes(t)&&!allGroups.some(g=>matchesKeyword(g,t)))||known||'-';
    }
    function diagnosis(q,text,outcome){
        if(outcome==='missing')return 'missing';
        if(q?.fav&&(!canFavorite()||!favSet.size))return 'favorite';
        if(q?.terms?.some(t=>Object.hasOwn(vocabulary,t)||compound.test(t))&&q?.error&&!q.fav&&!q.noComparison&&!q.waiting)return 'expression';
        if(q?.error)return /겹치지/.test(q.error)?'mix':'parse';
        if(outcome!=='empty')return 'ok';
        const terms=q?.terms||text.split(/\s+/);
        const locations=searchLocations;
        const geo=terms.filter(t=>locations.has(t)||t==='수도권'||/[시군구동읍면리]$/.test(t));
        const groups=q?.fav?allGroups.filter(g=>favSet.has(g.favoriteKey)):allGroups;
        const matched=terms.length?groups.filter(g=>smartLocationMatch(g,{terms},locations)):groups;
        if(!matched.length){
            if(q?.fav&&allGroups.some(g=>smartLocationMatch(g,{terms},locations)))return 'favorite';
            if(geo.length&&(geo.length===terms.length||!groups.some(g=>smartLocationMatch(g,{terms:geo},locations))))return 'region';
            if(terms.some(t=>Object.hasOwn(vocabulary,t)||compound.test(t)))return 'expression';
            return 'name';
        }
        const parts=new Map();
        for(const test of q?.tests||[]){
            const k=test.field==='대출'?'loan':/평|㎡/.test(test.field)?'area':'price';
            if(!parts.has(k))parts.set(k,[]);
            parts.get(k).push(test);
        }
        if(q?.change)parts.set('change',[]);
        if(parts.size<=1)return parts.keys().next().value||'other';
        // Identify a single blocking family, or conditions that only fail together.
        const failed=[];
        for(const [kind,tests] of parts){
            // Only check existence. Avoid materializing groups and price ranges per condition.
            const found=matched.some(g=>g.rows.some(row=>kind==='change'
                ? comparableRow(row)&&matchesChange(row,q)
                : matchesRowTests(row,g,q,tests)));
            if(!found)failed.push(kind);
            if(failed.length>1)return 'mix';
        }
        return failed.length===1?failed[0]:'mix';
    }
    function rejected(text,q){
        if(!allowed()||!text||text.length>256||/관리자|비밀번호|투데이|알림|https?:|@|#sr=|#fav=/.test(text))return;
        pending=null;
        if(previous?.text===text&&Date.now()-previous.at<1500)return;
        record(text,q,0,expression(text));
    }
    function searchId(){
        return Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
    }
    function breakdown(rows,all){
        const linked=new Map();
        for(const r of all)if(r.sid)linked.set(r.sid,new Set());
        for(const r of rows)if(r.action!=='search')linked.get(r.sid)?.add(r.action);
        function stats(list){
            const total=list.length,joined=list.filter(x=>linked.has(x.sid));
            const hits=list.filter(x=>['one','few','many'].includes(x.outcome)).length;
            const retry=list.filter(x=>x.retry).length;
            const actions=type=>joined.filter(x=>linked.get(x.sid).has(type)).length;
            return [[hits,total],[actions('detail'),joined.length],[actions('share'),joined.length],[retry,total]];
        }
        const revisions=[...new Set(all.map(r=>r.revision))].filter(Number.isSafeInteger).sort((a,b)=>b-a).slice(0,10);
        return {stats,revisions};
    }
    function insights(box,rows,all,report){
        const {stats,revisions}=breakdown(rows,all);
        const el=(tag,text,parent=box,cls='')=>{
            const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n;
        };
        const ratio=([n,d])=>d?(100*n/d).toFixed(1)+'%':'집계 전';
        const fields=['결과 발견율','상세 조회율','공유 시도율','재검색률'];
        function card(title,values,prior){
            const panel=el('section','',box,'impact36');
            el('b',title,panel);
            values.forEach((v,i)=>{
                const row=el('div','',panel,'rate36');
                el('span',fields[i],row);
                el('strong',ratio(v),row);
                el('small',v[0]+' / '+v[1]+'회',row);
                report.push([title,fields[i]+' 분자',v[0]],[title,fields[i]+' 분모',v[1]],[title,fields[i],ratio(v)]);
                const prev=prior?.[i];
                if(prev?.[1]&&v[1]){
                    const delta=100*(v[0]/v[1]-prev[0]/prev[1]);
                    const display=(delta>0?'+':'')+delta.toFixed(1)+'%p';
                    el('em',display,row);report.push([title,fields[i]+' 증감',display]);
                }
            });
        }
        el('h3','검색 후 행동');
        const current=stats(all);
        card('선택 기간 전체',current);
        el('p','상세·공유는 일회용 번호로 연결된 검색만 집계합니다. 검색당 각 1회이며 공유 완료 여부는 알 수 없습니다. 재검색은 60초 안에 검색어를 바꾼 비율입니다.');
        const miss=all.filter(x=>['empty','invalid','missing'].includes(x.outcome));
        el('h3','검색 실패 원인 추정 · '+miss.length+'건');
        const top={};
        for(const x of miss){
            const key=Object.hasOwn(reasons,x.reason)?x.reason:x.outcome==='missing'?'missing':x.outcome==='invalid'?'parse':'other';
            top[key]=(top[key]||0)+1;
        }
        const ranking=Object.entries(top).sort((a,b)=>b[1]-a[1]);
        const tips={region:'지역 별칭과 조회 범위를 확인하세요.',name:'단지명 띄어쓰기와 검색 표현을 확인하세요.',price:'가격 범위와 금액 단위를 점검하세요.',loan:'대출 한도와 생애최초 조건을 확인하세요.',area:'공급·전용과 평·㎡ 구분을 확인하세요.',mix:'조건을 하나씩 풀어 같은 평형에서 충족되는지 확인하세요.',expression:'아래 표현 후보에서 실패가 많은 단어부터 비교하세요.',change:'변동 방향과 금액 기준을 확인하세요.',favorite:'관심 단지 등록과 권한을 확인하세요.',missing:'지난주 비교 자료를 다시 확인하세요.',parse:'조건 충돌 또는 단위 누락을 확인하세요.'};
        const priority=ranking.find(([k])=>tips[k]);
        el('p',priority?'우선 확인 · '+reasons[priority[0]]+' '+priority[1]+'건\n'+tips[priority[0]]:miss.length?'이전 검색은 원인을 구분할 수 없습니다.':'이 기간에는 실패 기록이 없습니다.',box,'tip36');
        for(const [k,n] of ranking){
            const r=el('div','',box,'lab-bar');
            el('span',reasons[k],r);const bar=el('progress','',r);bar.max=miss.length;bar.value=n;
            el('span',String(n),r);report.push(['실패 원인 추정',reasons[k],n]);
        }
        el('h3','사전별 학습 효과');
        el('p','조회 기간에 기록된 검색을 사전 버전별로 비교합니다. 증감은 바로 아래 버전과의 차이입니다. 검색 조건과 참여자가 달라질 수 있어 효과를 단정할 수 없습니다.');
        const sets=revisions.map(v=>stats(all.filter(x=>x.revision===v)));
        revisions.forEach((rev,i)=>card('사전 v'+rev+' · '+sets[i][0][1]+'건'+(sets[i][0][1]<20?' · 표본 적음':''),sets[i],sets[i+1]));
        if(!sets.length)el('p','참여한 검색이 쌓이면 비교할 수 있습니다.');
        const wordsSeen=new Map();
        for(const r of all){
            if(!r.alias||r.alias==='-')continue;
            if(!wordsSeen.has(r.alias))wordsSeen.set(r.alias,new Map());
            const versions=wordsSeen.get(r.alias);
            if(!versions.has(r.revision))versions.set(r.revision,[0,0]);
            const pair=versions.get(r.revision);pair[1]++;
            if(['one','few','many'].includes(r.outcome))pair[0]++;
        }
        const pairs=[...wordsSeen].filter(([,v])=>v.size>=2);
        if(pairs.length){
            el('h3','같은 표현의 결과 발견율');
            for(const [word,vs] of pairs){
                const [a,b]=[...vs.keys()].sort((x,y)=>y-x),now=vs.get(a),old=vs.get(b);
                const d=100*(now[0]/now[1]-old[0]/old[1]);
                const change=(d>0?'+':'')+d.toFixed(1)+'%p';
                el('p',word+' · '+change+'\nv'+b+' '+old.join('/')+'회 → v'+a+' '+now.join('/')+'회',box,'tip36');
                report.push(['표현별 발견율',word+' v'+b,ratio(old)],['표현별 발견율',word+' v'+a,ratio(now)],['표현별 차이',word,change]);
            }
        }
    }
    function read(k){try{return localStorage.getItem(k)||'';}catch{return '';}}
    const allowed=()=>!!key&&accessValid()&&canSmartSearch()&&['basic','terms','wide'].includes(choice)&&read(pref)===choice;
    const eligible=()=>!!key&&accessValid()&&isAdmin()&&admin&&admin.until>Date.now();
    function checkDoc(doc){
        if(!doc||!Number.isSafeInteger(doc.revision)||doc.revision<0)throw Error('사전 버전 오류');
        function checked(obj={}){
            if(!obj||Array.isArray(obj)||typeof obj!=='object'||Object.keys(obj).length>120)throw Error('사전 형식 오류');
            for(const [word,to] of Object.entries(obj)){
                if(!/^[가-힣]{2,14}$/.test(word)||!targets.includes(to)||targets.includes(word)||/^(관리자|관리자해제|비밀번호변경|투데이|알림구독)$/.test(word))throw Error('허용되지 않는 표현입니다.');
            }
            return obj;
        }
        return {revision:doc.revision,terms:checked(doc.terms),previous:checked(doc.previous)};
    }
    // One pass, whole Korean tokens only. No patterns, code or numeric substitutions from the server.
    function normalize(text,terms=dict.terms){
        if(typeof text!=='string'||text.length>256)return text;
        return text.replace(/[가-힣]+/g,w=>Object.hasOwn(terms,w)?terms[w]:w);
    }
    async function request(url,opts={}){
        const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
        try{
            return await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',...opts,signal:ctrl.signal});
        }finally{clearTimeout(timer);}
    }
    async function json(url,opts){
        const r=await request(url,opts);
        if(!r.ok)throw Error('연결 또는 접근 권한을 확인하세요.');
        return r.json();
    }
    function accept(doc,force=false){
        const next=checkDoc(doc);
        if(!force&&next.revision<=dict.revision)return;
        dict=next;
        if(!canFavorite())syncSmartFavoriteGuide(true);
        try{localStorage.setItem(cache,JSON.stringify({revision:next.revision,terms:next.terms}));}catch{}
    }
    async function sync(){
        if(!accessValid()||Date.now()-lastSync<60000)return;
        lastSync=Date.now();
        const sources=['data/search-dictionary.json'];
        if(key)sources.push(root+'published.json');
        await Promise.all(sources.map(async url=>{try{accept(await json(url));}catch{}}));
    }
    function menu(){
        $('learnPrefs').hidden=!key||!canSmartSearch();
        $('learnPrefs').querySelector('b').textContent=allowed()?(failed?'전송 확인 필요':'참여 중'):'꺼짐';
        $('learnAdmin').hidden=!isAdmin();
    }
    function close(){if(sheet){sheet.close();sheet.remove();sheet=null;}}
    function modal(title,markup){
        close();
        const dlg=document.createElement('dialog');
        dlg.className='mobile-ui lab35';dlg.setAttribute('aria-label',title);
        dlg.innerHTML='<section><div class="mobile-line"><h2></h2><button type="button" class="dismiss" aria-label="닫기">×</button></div>'+markup+'<p role="status" class="lab-msg"></p></section>';
        dlg.querySelector('h2').textContent=title;dlg.querySelector('.dismiss').onclick=close;
        dlg.addEventListener('close',()=>{dlg.remove();if(sheet===dlg)sheet=null;});
        document.body.append(dlg);sheet=dlg;dlg.showModal();return dlg;
    }
    function setChoice(value){
        consentEpoch++;queue=[];visitor=null;pending=previous=null;choice=value;failed=false;lastStatus='';
        try{localStorage.setItem(pref,value);}catch{choice='off';showToast('저장할 수 없어 참여가 꺼졌어요.');}
        menu();close();
    }
    function preferences(){
        if(!key||!canSmartSearch()||!accessValid())return;
        const dlg=modal('검색 개선 참여',`
        <p>선택 사항입니다. 참여하지 않아도 모든 검색 기능을 이용할 수 있습니다.</p>
        <h3>어떤 검색이 잘 안 되나요?</h3>
        <p>운영자가 검색 규칙을 개선하도록 확정한 검색의 조건 유형, 결과 수 구간, 실패 원인 분류와 검색마다 새로 만드는 일회용 번호, 재검색 여부, 상세 열기와 공유 시도, 앱·웹 구분, 화면 크기 구간, 발생 시각 및 버전을 Firebase에 보냅니다.</p>
        <p>검색 원문, 주소, 금액, 기기 ID, 공유 링크는 통계에 넣지 않습니다. 일회용 번호로 같은 검색의 상세 열기와 공유 시도만 연결합니다. 전송 시 Firebase 익명 인증을 사용합니다.</p>
        <label><input type="checkbox" id="labTerms"> 선택 · 표현 개선에도 참여</label>
        <p>미리 정한 표현과 일치하면 해당 표현도 전송합니다. 예를 들어 ‘융자’, ‘즐찾’입니다.</p><details><summary>전체 표현 보기</summary><p id="labWords"></p></details>
        <label><input type="checkbox" id="labWide"> 선택 · 확장 표현 개선 참여</label>
        <p>기본 표현에 더해 ‘은행융자’, ‘주택융자한도’처럼 부동산 용어 목록 또는 지정 어근 조합에 맞는 한 단어만 전송합니다. 검색당 최대 1개이며 관리자가 승인하면 공개 사전에 표시됩니다. 지역명·단지명과 일치하는 추가 후보는 제외합니다.</p>
        <details><summary>추가 표현과 조합 기준</summary><p id="wideWords"></p></details>
        <p>통계 화면은 최근 30일을 표시합니다. 자료는 운영자가 삭제할 때까지 보관됩니다. 메뉴에서 철회하면 새 전송을 중단합니다. 이미 전송한 기록은 기기별로 식별할 수 없습니다.</p>
        <div class="lab-actions"><button id="labOff"></button><button class="primary" id="labYes"></button></div>`);
        $('labTerms').checked=['terms','wide'].includes(choice);
        $('labWide').checked=choice==='wide';
        $('labWide').onchange=()=>{if($('labWide').checked)$('labTerms').checked=true;};
        $('labTerms').onchange=()=>{if(!$('labTerms').checked)$('labWide').checked=false;};
        $('wideWords').textContent='3~14자 어근 2~4개 조합 · '+compound.source.split('(')[1].split(')')[0].replaceAll('|',' · ')+'\n추가 목록 · '+Object.keys(extension).join(' · ');
        $('labWords').textContent=Object.keys(words).join(' · ');
        $('labOff').textContent=allowed()?'참여 철회':'참여 안 함';
        $('labYes').textContent=allowed()?'변경 저장':'동의하고 참여';
        $('labOff').onclick=()=>setChoice('off');
        $('labYes').onclick=()=>setChoice($('labWide').checked?'wide':$('labTerms').checked?'terms':'basic');
        dlg.querySelector('.lab-msg').textContent=lastStatus;
    }
    function offerOnce(){
        if(choice||offer||!key||!canSmartSearch()||!accessValid())return;
        offer=true;
        setTimeout(()=>{if(!choice&&!document.hidden&&$('smartHelp').open&&!sheet)preferences();},220);
    }
    async function auth(account){
        const op=account?'signInWithPassword':'signUp';
        const data=await json('https://identitytoolkit.googleapis.com/v1/accounts:'+op+'?key='+encodeURIComponent(key),
            {referrerPolicy:"origin",method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...account,returnSecureToken:true})});
        if(!data.idToken)throw Error('인증 실패');
        return {token:data.idToken,until:Date.now()+(account?900000:3300000)};
    }
    function url(path,session,query=''){
        return root+path+'.json?auth='+encodeURIComponent(session.token)+query;
    }
    async function flush(){
        if(sending||!allowed())return;
        sending=true;const epoch=consentEpoch;
        try{
            if(!visitor||visitor.until<Date.now()){
                const session=await auth(null);
                if(epoch!==consentEpoch||!allowed())return;
                // Fail closed if a broad parent rule lets regular clients read analytics.
                const test=await request(url('events/probe',session));
                if(test.status!==401&&test.status!==403)throw Error();
                if(epoch!==consentEpoch||!allowed())return;
                visitor=session;
            }
            while(epoch===consentEpoch&&allowed()&&queue.length){
                const event=queue.shift();
                const res=await request(url('events',visitor,'&print=silent'),{method:'POST',body:JSON.stringify(event)});
                if(!res.ok)throw Error();
                if(epoch===consentEpoch){failed=false;lastStatus='최근 통계 전송 완료';}
            }
        }catch{
            if(epoch===consentEpoch){queue=[];failed=true;lastStatus='통계 전송 실패 · 검색은 계속 이용할 수 있습니다.';}
        }finally{sending=false;if(queue.length&&allowed())void flush();}
    }
    function enqueue(data,action){
        if(!allowed()||queue.length>=12)return;
        queue.push({...data,action,ts:{'.sv':'timestamp'}});void flush();
    }
    function commit(explicit=false){
        if(!allowed())return;
        const text=$('searchInput').value.trim().toLowerCase();
        if(!text||text.length>256||/관리자|비밀번호|투데이|알림|https?:|@|#sr=|#fav=/.test(text))return;
        if(previous?.text===text&&Date.now()-previous.at<1500)return;
        pending={text,explicit,at:Date.now()};rendered();
    }
    function rendered(){
        if(!pending||!allowed()||!dataReady)return;
        const {text,explicit}=pending;
        if(text!==$('searchInput').value.trim().toLowerCase()){pending=null;return;}
        if(text!==lastAppliedSearch)return;
        const q=smartQuery;
        if(q?.waiting&&baseline?.loading)return;
        pending=null;
        const alias=expression(text);
        if(!q&&!explicit&&alias==='-')return;
        record(text,q,filteredGroups.length,alias);
    }
    function record(text,q,n,alias){
        const kind=q?.fav?'fav':q?.firstHome?'first':q?.loan?'loan':q?.change?'change':q?.tests?.some(t=>/평|㎡/.test(t.field))?'area':q?.tests?.length?'price':q?.sort?'order':'other';
        const outcome=(q?.waiting||q?.noComparison)?'missing':q?.error?'invalid':!n?'empty':n===1?'one':n<=10?'few':'many';
        const data={kind,outcome,sid:searchId(),reason:diagnosis(q,text,outcome),channel:isPWAInstalled()?'app':'web',screen:innerWidth<600?'phone':innerWidth<1024?'tablet':'pc',
            retry:!!previous&&previous.text!==text&&Date.now()-previous.at<60000,alias:alias||'-',revision:dict.revision,version:APP_VERSION};
        previous={text,at:Date.now(),data,seen:new Set()};
        enqueue(data,'search');
    }
    function interact(action){
        if(!allowed())return;
        if(!previous||previous.text!==lastAppliedSearch)commit();
        if(!previous||previous.text!==lastAppliedSearch||previous.seen.has(action)||Date.now()-previous.at>600000)return;
        previous.seen.add(action);enqueue(previous.data,action);
    }
    function lock(){
        // Only revoke the Firebase analysis session. App administrator approval is independent.
        admin=null;clearTimeout(timeout);timeout=null;sequence++;
        if(sheet?.dataset.private)close();
        if($('learnAdmin'))$('learnAdmin').hidden=!isAdmin();
    }
    function logoutAnalysis(){
        lock();
        showToast(isAdmin()?'스마트 검색 분석에서만 로그아웃했습니다. 관리자 모드는 유지됩니다.':'스마트 검색 분석에서 로그아웃했습니다.');
    }
    async function start(){
        choice=read(pref);
        try{accept(JSON.parse(read(cache)));}catch{}
        $('learnPrefs').onclick=()=>{$('appLayoutDialog').close();preferences();};
        $('learnAdmin').onclick=()=>{$('appLayoutDialog').close();void openAdmin();};
        $('smartGuide').addEventListener('click',offerOnce);
        $('smartStatus').addEventListener('click',offerOnce);
        window.addEventListener('storage',e=>{
            if(e.key===pref||!e.key){choice=read(pref);consentEpoch++;pending=previous=visitor=null;queue=[];menu();}
        });
        try{
            const config=await json('data/search-config.json');
            if(config.enabled===true&&/^AIza[\w-]{30,50}$/.test(config.apiKey))key=config.apiKey;
        }catch{}
        menu();void sync();
        document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync();});
        setInterval(()=>{if(!document.hidden)void sync();},300000);
    }
    function download(name,text,type){
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    function verified(who){return who===admin&&eligible()&&sheet?.dataset.private==='1';}
    async function openAdmin(){
        if(!await checkAdmin())return;
        if(!key){modal('스마트 검색 분석','<p>Firebase 설정이 필요합니다. ZIP의 setup 폴더에서 설정 도우미를 열어 주세요.</p>');return;}
        if(eligible())return dashboard();
        const dlg=modal('분석 관리자 인증',`
            <p>등록된 Firebase 관리자 계정으로 로그인하세요. 분석 인증은 앱 관리자 인증과 별개이며 최대 15분간 유지됩니다.</p>
            <label>이메일<input id="labEmail" type="email" autocomplete="off"></label>
            <label>비밀번호<input id="labPassword" type="password" autocomplete="off"></label>
            <button id="labLogin" class="primary">인증하고 열기</button>`);
        dlg.dataset.private='1';
        const btn=$('labLogin');
        $('labPassword').onkeydown=e=>{if(e.key==='Enter')btn.click();};
        btn.onclick=async()=>{
            const task=++sequence;
            btn.disabled=true;
            const status=dlg.querySelector('.lab-msg');
            status.textContent='접근 권한을 확인하고 있어요.';
            try{
                const account={email:$('labEmail').value.trim(),password:$('labPassword').value};
                $('labPassword').value='';
                const session=await auth(account);
                // Fail closed when the parent database has an unrestricted read grant.
                const probe=await request(root+'events/probe.json');
                if(![401,403].includes(probe.status))throw Error();
                await json(url('events/probe',session));
                if(sheet!==dlg||task!==sequence||!await checkAdmin()||sheet!==dlg||task!==sequence)return;
                admin=session;
                clearTimeout(timeout);timeout=setTimeout(lock,900000);
                dashboard();
            }catch{status.textContent='로그인 실패 · 이메일, 비밀번호, 관리자 UID와 데이터베이스 규칙을 확인하세요.';}
            finally{btn.disabled=false;}
        };
    }
    const day=86400000;
    function dayStart(n){
        const offset=9*3600000;
        return Math.floor((Date.now()+offset)/day)*day-offset-(n-1)*day;
    }
    function dashboard(){
        if(!eligible())return;
        const who=admin;
        const dlg=modal('스마트 검색 분석',`
        <div class="lab-actions"><select id="labRange" aria-label="집계 기간"><option value="1">오늘</option><option value="7" selected>최근 7일</option><option value="30">최근 30일</option></select>
        <button id="labLoad">새로고침</button><button id="labLogout">분석 로그아웃</button></div>
        <p id="labStatus" role="status"></p>
        <div id="labStats"></div>
        <div class="lab-actions"><button id="labCsv" disabled>집계 CSV</button><button id="labClean">30일 이전 정리</button></div>
        <h3>표현 학습 <small id="labRev"></small></h3>
        <p>실패가 많은 미승인 표현부터 표시합니다. 표준 검색어는 추천값입니다. 예문과 결과를 확인한 뒤 승인하세요. 승인한 표현은 공개됩니다.</p>
        <div id="labChips" class="lab-actions"></div>
        <label>바꿀 표현<input id="labFrom" maxlength="14" placeholder="예) 융자"></label>
        <label>표준 검색어<select id="labTo"></select></label>
        <label>테스트 검색어<input id="labExample" maxlength="160" placeholder="예) 서울 장안동 융자 4억"></label>
        <div class="lab-actions"><button id="labCheck">결과 비교</button><button class="primary" id="labPublish" disabled>승인 후 적용</button></div>
        <p id="labPreview" role="status"></p>
        <h3>승인 사전</h3><div id="labMap"></div>
        <div class="lab-actions"><button id="labUndo" disabled>직전 사전 복원</button><button id="labJson">GitHub용 사전 저장</button></div>
        <p>새 사전은 다른 기기의 다음 실행이나 동기화 후 새 검색부터 적용됩니다. 복원과 삭제도 공개 사전에 반영됩니다.</p>`);
        dlg.dataset.private='1';
        const status=$('labStatus'),preview=$('labPreview'),controls=['labLoad','labRange','labClean','labUndo','labCheck','labJson'];
        let report=[],tag='',snapshot=null,rollback=false,approved=null,busy=false;
        const here=()=>verified(who)&&sheet===dlg;
        const note=t=>{status.textContent=t;};
        const setBusy=flag=>{
            busy=flag;
            if(!here())return;
            for(const id of controls)$(id).disabled=flag||(!snapshot&&id!=='labLoad');
            $('labUndo').disabled=flag||!rollback;
            $('labPublish').disabled=flag||!approved;
        };
        for(const v of targets)$('labTo').add(new Option(v,v));
        function reset(){approved=null;preview.textContent='';$('labPublish').disabled=true;}
        for(const id of ['labFrom','labTo','labExample'])$(id).oninput=reset;
        function suggest(w,to){
            reset();$('labFrom').value=w;$('labTo').value=to;
            const extra={'대출':' 4억','생애최초':' 대출 6억','전용':' 84㎡','공급':' 30평대','매매가':' 10억 이하','지난주 대비':' 500만원 이상 상승'};
            $('labExample').value='서울 장안동 '+w+(extra[to]||'');
        }
        function button(parent,title,fn){
            const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;parent.append(b);
        }
        function metrics(raw){
            const rows=Object.values(raw||{}).filter(x=>x&&Object.hasOwn(kinds,x.kind)&&Object.hasOwn(results,x.outcome)&&Object.hasOwn(channel,x.channel)&&Object.hasOwn(screen,x.screen));
            const all=rows.filter(x=>x.action==='search'),ok=all.filter(x=>['one','few','many'].includes(x.outcome)).length;
            const count=(list,k,v)=>list.filter(x=>x[k]===v).length;
            const total=all.length,box=$('labStats');
            box.replaceChildren();report=[['항목','분류','값']];
            const summary=document.createElement('div');summary.className='lab-metrics';box.append(summary);
            for(const [label,val] of [['검색',total],['결과 있음',ok],['결과 없음',count(all,'outcome','empty')],['해석 오류',count(all,'outcome','invalid')],['자료 대기·누락',count(all,'outcome','missing')],['재검색',count(all,'retry',true)],['상세 열기',count(rows,'action','detail')],['공유 시도',count(rows,'action','share')]]){
                const d=document.createElement('div'),b=document.createElement('b');b.textContent=val.toLocaleString();d.append(label,b);summary.append(d);report.push(['요약',label,val]);
            }
            function bars(title,items){
                const head=document.createElement('h3');head.textContent=title;box.append(head);
                for(const [name,n] of items.sort((a,b)=>b[1]-a[1])){
                    const row=document.createElement('div');row.className='lab-bar';
                    const m=document.createElement('progress');m.max=Math.max(1,total);m.value=n;
                    row.append(name,m,String(n));box.append(row);report.push([title,name,n]);
                }
            }
            for(const [title,k,obj] of [['검색 유형','kind',kinds],['접속 방식','channel',channel],['화면 크기','screen',screen],['결과 구간','outcome',results]]){
                bars(title,Object.entries(obj).map(([code,label])=>[label,count(all,k,code)]));
            }
            insights(box,rows,all,report);
            const chips=$('labChips');chips.replaceChildren();
            const grouped=new Map();
            for(const r of all){
                const w=r.alias;
                if(!w||w==='-'||!(Object.hasOwn(vocabulary,w)||w.length>=3&&w.length<=14&&compound.test(w)))continue;
                if(!grouped.has(w))grouped.set(w,[w,0,0]);
                const stat=grouped.get(w);stat[1]++;
                if(['invalid','empty'].includes(r.outcome))stat[2]++;
            }
            const options=Array.from(grouped.values()).sort((a,b)=>b[2]-a[2]||b[1]-a[1]);
            for(const [w,n,miss] of options){
                report.push(['표현',w,n],['결과 없음·오류',w,miss]);
                if(!snapshot.terms[w]&&!targets.includes(w)&&(miss||Object.hasOwn(words,w))&&!['주담대','주택담보대출','담보대출','대출금','관심단지','관심아파트'].includes(w))button(chips,w+' · 실패 '+miss+'/'+n,()=>{
                    const to=vocabulary[w]||(/융자|대출|주담|한도|담보/.test(w)?'대출':/면적|평수/.test(w)?'전용':/관심|찜/.test(w)?'즐겨찾기':'매매가');
                    suggest(w,to);$('labFrom').scrollIntoView({block:'center'});
                });
            }
            if(!chips.childElementCount)chips.textContent='새 후보가 없습니다. 아래에 직접 입력해 보세요.';
            $('labCsv').disabled=!rows.length;
            note('한국 시간 기준 · '+rows.length+'건'+(rows.length>=5000?' · 최근 5,000건만 집계':'')+' · 재검색은 60초 안에 변경한 검색입니다. 상세·공유는 검색당 한 번만 셉니다.');
        }
        function drawMap(){
            const box=$('labMap');box.replaceChildren();
            $('labRev').textContent='v'+snapshot.revision;
            for(const [w,to] of Object.entries(snapshot.terms)){
                const row=document.createElement('div');row.className='lab-actions';
                row.append(w+' → '+to);button(row,'삭제',()=>{
                    const next={...snapshot.terms};delete next[w];void publish(next,w+' 표현을 삭제할까요?');
                });box.append(row);
            }
            if(!box.childElementCount)box.textContent='승인된 표현이 없습니다.';
        }
        async function load(){
            if(!here()||busy)return;
            reset();setBusy(true);note('통계를 확인하고 있어요.');$('labCsv').disabled=true;
            try{
                if(!await checkAdmin()||!here())return;
                const n=Number($('labRange').value);
                const events=await json(url('events',who,'&orderBy=%22ts%22&startAt='+dayStart(n)+'&limitToLast=5000'));
                const res=await request(root+'published.json',{headers:{'X-Firebase-ETag':'true'}});
                if(!res.ok||!res.headers.get('ETag'))throw Error();
                const doc=await res.json();
                if(!here())return;
                tag=res.headers.get('ETag');
                snapshot=doc?checkDoc(doc):dict;
                rollback=!!doc?.canUndo;
                if(snapshot.revision<dict.revision)throw Error();
                if(doc)accept(snapshot);
                metrics(events);drawMap();
                if(snapshot.terms['융자']&&$('labFrom').value==='융자'&&!approved)suggest('은행융자','대출');
            }catch{
                if(here()){snapshot=null;rollback=false;note('조회 실패 · 관리자 권한, ts 인덱스와 사전 버전을 확인하세요.');}
            }finally{setBusy(false);}
        }
        async function publish(terms,text){
            if(!here()||busy||!snapshot||!confirm(text))return;
            setBusy(true);
            try{
                if(!await checkAdmin()||!here())return;
                const doc={...checkDoc({revision:snapshot.revision+1,terms,previous:snapshot.terms}),canUndo:true};
                const res=await request(url('published',who),{method:'PUT',headers:{'If-Match':tag},body:JSON.stringify(doc)});
                if(!here())return;
                if(res.status===412){preview.textContent='다른 관리자가 먼저 변경했습니다. 새로고침 후 다시 검토하세요.';reset();note('사전 충돌 · 새로고침이 필요합니다.');return;}
                if(!res.ok)throw Error();
                accept(doc,true);reset();setBusy(false);await load();
                preview.textContent='사전 v'+doc.revision+' 적용 완료 · 다음 검색부터 사용됩니다.';
            }catch{preview.textContent='적용 실패 · 권한과 연결을 확인하고 새로고침하세요.';}
            finally{setBusy(false);}
        }
        $('labCheck').onclick=()=>{
            if(!here()||busy||!snapshot)return;
            reset();
            const from=$('labFrom').value.trim(),to=$('labTo').value,example=$('labExample').value.trim();
            try{
                const terms={...snapshot.terms,[from]:to};checkDoc({revision:1,terms});
                if(snapshot.terms[from]===to||!example||example.length>160||!example.match(/[가-힣]+/g)?.includes(from))throw Error();
                const next=normalize(example,terms),before=normalize(example,snapshot.terms);
                if(next===before||!dataReady||allGroups.some(g=>[g.시도,g.시군구,g.동,g.아파트].includes(from)))throw Error();
                function inspect(t){
                    const q=parseBaseQuery(t);
                    const groups=q?smartResults(allGroups,q):allGroups.filter(g=>t.split(/\s+/).every(k=>matchesKeyword(g,k)));
                    return {q,groups};
                }
                const a=inspect(before),b=inspect(next);
                preview.textContent='현재 '+a.groups.length+'개 → 변경 '+b.groups.length+'개 단지\n'+next+'\n'+(b.q?.error||b.groups.slice(0,3).map(g=>g.아파트).join(' · '));
                if(!b.q||b.q.error||!b.groups.length){preview.textContent+='\n결과가 있는 예문으로 다시 검사하세요.';return;}
                approved=terms;$('labPublish').disabled=false;
            }catch{preview.textContent='한글 2~14글자 표현을 예문에 독립된 단어로 넣으세요. 지역·단지명은 사용하지 마세요.';}
        };
        $('labPublish').onclick=()=>{if(approved)void publish(approved,'검토한 표현을 전체 사용자에게 적용할까요?');};
        $('labUndo').onclick=()=>{if(rollback)void publish(snapshot.previous,'직전 사전으로 복원할까요?');};
        $('labJson').onclick=()=>{if(here()&&snapshot)download('search-dictionary.json',JSON.stringify({revision:snapshot.revision,terms:snapshot.terms},null,2),'application/json');};
        $('labCsv').onclick=()=>{if(here())download('search-'+getTodayKey()+'.csv','\ufeff'+report.map(a=>a.join(',')).join('\r\n'),'text/csv');};
        $('labClean').onclick=async()=>{
            if(!here()||busy||!confirm('최근 30일보다 오래된 통계를 최대 500건 영구 삭제할까요?'))return;
            setBusy(true);
            try{
                if(!await checkAdmin()||!here())return;
                const old=await json(url('events',who,'&orderBy=%22ts%22&endAt='+(dayStart(30)-1)+'&limitToFirst=500'));
                const keys=Object.keys(old||{}).filter(k=>/^[-_a-zA-Z0-9]{20}$/.test(k));
                if(!here())return;
                if(keys.length)await json(url('events',who),{method:'PATCH',body:JSON.stringify(Object.fromEntries(keys.map(k=>[k,null])))});
                note(keys.length+'건 정리 완료'+(keys.length===500?' · 남은 기록은 다시 정리하세요.':''));
            }catch{note('정리 실패 · 권한과 연결을 확인하세요.');}
            finally{setBusy(false);}
        };
        $('labLogout').onclick=logoutAnalysis;$('labRange').onchange=load;$('labLoad').onclick=load;
        suggest('융자','대출');void load();
    }
    return {start,normalize,menu,lock,commit,rejected,rendered,interact};
})();
