// Горизонтальный вид. Телефон боком — игра на весь экран; кнопка ⟳ в меню поворачивает сама.
// На компьютере та же кнопка переключает колонку и полную ширину.
import { t } from './i18n.js';
const KEY = 'astanaScooter.wide', phone = matchMedia('(pointer: coarse)');
let on = false; try { on = localStorage.getItem(KEY) === '1'; } catch { /* приватный режим */ }
export const wideView = () => phone.matches || on;
const css = `
#menu .turnBtn {position:absolute;top:10px;left:62px;height:44px;padding:0 13px;border:1px solid #ffffff35;border-radius:14px;background:#0b2949cc;color:#fff;display:flex;align-items:center;gap:7px;font:800 14px/1 system-ui,sans-serif;pointer-events:auto;cursor:pointer;z-index:2}
#menu .turnBtn svg {width:23px;height:23px;fill:none;stroke:#65f3e0;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#turnTip {position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:9;padding:9px 15px;border-radius:13px;background:#082a49f5;color:#fff;font:700 15px/1.25 system-ui,sans-serif;text-align:center;width:max-content;max-width:88%;pointer-events:none}
#game.wide #runBar,#game.wide #statusRow {left:50%;right:auto;transform:translateX(-50%);width:min(78%,560px)}
#game.wide #place {top:74px} #game.wide #bonus,#game.wide #dvHint {top:72px}
#game.wide #hint {bottom:5%;font-size:14px;line-height:1.25}
#game.wide.menu #menu {display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;justify-items:center;gap:0 12px;padding:10px max(18px,env(safe-area-inset-right)) 8px max(18px,env(safe-area-inset-left));background:linear-gradient(90deg,#061b37c0,#063b6230 36% 58%,#061a35d8)}
#game.wide #menu>div {margin:0;align-self:center;width:100%;max-width:380px}
#game.wide #menu h1 {font-size:clamp(34px,13vh,64px)} #game.wide #menu .sub {margin-top:8px}
#game.wide #menu .menuActions {display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px}
#game.wide #menu .menuActions>* {margin-top:0;margin-bottom:0}
#game.wide #menu .menuBtns button {min-height:54px;font-size:12px} #game.wide #menu #start {min-height:54px}
#game.wide #menu .menuContact a {min-height:26px} #game.wide #menu .ctrl {margin:0}
#game.wide #menu #ridePick {width:min(94%,354px)} #game.wide #menu #ridePick button {flex:1}
#game.wide #over #again {position:sticky;bottom:8px;z-index:2}
`;
export function createTurn(root, resize) {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'turnBtn'; b.setAttribute('aria-label', t('Повернуть экран'));
  b.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="11" rx="2.5"/><path d="M7 5.500q5-4 10 0M17 2v3.500h-3.500"/></svg>';
  root.querySelector('#menu').append(b);
  const say = text => { const p = document.createElement('div'); p.id = 'turnTip'; p.textContent = text; root.querySelector('#turnTip')?.remove(); root.append(p); setTimeout(() => p.remove(), 3500); };
  b.addEventListener('click', async () => {
    if (!phone.matches) { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* */ } resize(); return; }
    const want = innerWidth > innerHeight ? 'portrait' : 'landscape', de = document.documentElement;
    try {
      if (!document.fullscreenElement) await de.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock(want);
    } catch { say(want === 'landscape' ? t('Поверни телефон боком (автоповорот должен быть включён)') : t('Поверни телефон прямо')); }
  });
}
