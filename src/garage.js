// Гараж: машина стоит на улице за карточкой, листаешь стрелками или пальцем, покупаешь за тенге.
import { t, th } from './i18n.js';
import { RIDES, GARAGE, rideId, tryRide, chooseRide, lastCar } from './rides.js';
import { progress } from './progress.js';

const css = `
#garage {position:absolute;inset:0;z-index:8;touch-action:none;color:#fff}
#garage[hidden] {display:none}
#game.garage #menu {visibility:hidden}
#garage .gTop {position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:max(12px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) 30px max(14px,env(safe-area-inset-left));background:linear-gradient(#061b37d9,transparent)}
#garage .gTop b {font-size:24px;font-weight:900;text-shadow:0 2px 6px #001a} #garage .gTop b .l2 {display:none}
#garage .gWal {padding:8px 13px;border-radius:13px;background:#0b2036e0;color:#ffe27a;font-weight:800;font-size:17px}
#garage button {font:inherit;color:inherit;border:0;cursor:pointer;touch-action:manipulation}
#garage .gArr {position:absolute;top:40%;width:54px;height:64px;border-radius:18px;background:#0b2036c9;font-size:30px;font-weight:900;line-height:1}
#garage .gL {left:max(10px,env(safe-area-inset-left))} #garage .gR {right:max(10px,env(safe-area-inset-right))}
#garage .gCard {position:absolute;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(94%,400px);box-sizing:border-box;padding:14px 16px;border-radius:22px;background:#0b2036ee;border:1px solid #ffffff26}
#garage h2 {margin:0;font-size:25px;font-weight:900;display:flex;justify-content:space-between;align-items:center;gap:8px} #game #menu #menuGarage {position:relative} #game #menu #menuGarage .dot {right:6px;top:-3px;background:#e0453a;color:#fff;border-radius:10px;font-size:12px;font-weight:800}
#garage h2 small {font-size:17px;font-weight:700;color:#9fc3dc}
#garage .gSay {margin:3px 0 9px;font-size:14.5px;line-height:1.3;color:#d3e6f4}
#garage .gBar {display:grid;grid-template-columns:86px 1fr;align-items:center;gap:8px;margin:6px 0;font-size:13.5px;font-weight:700}
#garage .gBar i {height:9px;border-radius:5px;background:#ffffff24;overflow:hidden} #garage .gBar i b {display:block;height:100%;border-radius:5px;background:#3ddc97;transition:width .25s}
#garage .gGo {width:100%;min-height:52px;margin-top:10px;border-radius:16px;background:#f6c21c;color:#0d3a63;font-size:18px;font-weight:900}
#garage .gGo:disabled {background:#33485c;color:#eaf3f9;cursor:default} #garage .gGo.own {background:#3ddc97;color:#06342a}
#garage .gBack {width:100%;min-height:42px;margin-top:6px;background:none;color:#cfe3f1;font-size:15px;font-weight:700}
#game.wide #garage .gCard {left:auto;right:max(14px,env(safe-area-inset-right));bottom:50%;transform:translateY(50%);width:min(40%,340px);padding:10px 14px}
#game.wide #garage .gR {right:calc(min(40%,340px) + max(26px,env(safe-area-inset-right)))} #game.wide #garage .gBack {min-height:36px;margin-top:2px} #game.wide #garage .gGo {min-height:46px;margin-top:7px}
#game.wide #garage .gTop {right:auto;background:none} #game.wide #garage .gBar {margin:4px 0}
`;
const SAY = { mini: 'Простая и послушная, есть у всех', baby: 'Узкий и вёрткий, но хрупкий', van: 'Платят на 40% больше', jeep: 'Крепкий: держит сильные удары', car: 'Быстрее и ровно держит дорогу', suv: 'Самый крепкий, платят на 15% больше', sport: 'Самая быстрая и резкая' };
const BARS = [['Скорость', (r) => (r.speed - 1.1) / .46], ['Манёвр', (r) => (r.topSpeed - 8.2) / 4.2 - (r.half - .86) * 1.1], ['Прочность', (r) => (58 - r.harm) / 39]];

export function createGarage(root, { onShow, onMoney, onBuy, click }) {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'garage'; box.hidden = true;
  box.innerHTML = `<div class="gTop"><b>${th('Гараж')}</b><span class="gWal"></span></div><button class="gArr gL" type="button" aria-label="${t('Назад')}">‹</button><button class="gArr gR" type="button" aria-label="${t('Дальше')}">›</button>
    <div class="gCard"><h2><span></span><small></small></h2><p class="gSay"></p>${BARS.map(([n]) => `<div class="gBar"><span>${t(n)}</span><i><b></b></i></div>`).join('')}<button class="gGo" type="button"></button><button class="gBack" type="button">${t('Назад в меню')}</button></div>`;
  root.appendChild(box);
  const $ = (s) => box.querySelector(s); let at = 0, was = 'kick';
  function render() {
    const [id, price] = GARAGE[at], r = RIDES[id], own = progress.ownsCar(id), go = $('.gGo'), left = price - progress.wallet;
    $('.gWal').textContent = progress.fmt(progress.wallet); $('h2 span').textContent = t(r.name); $('h2 small').textContent = own ? '✓ ' + t('твоя') : progress.fmt(price); $('.gSay').textContent = t(SAY[id]);
    box.querySelectorAll('.gBar i b').forEach((b, i) => { b.style.width = Math.round(100 * Math.max(.12, Math.min(1, BARS[i][1](r)))) + '%'; });
    go.className = 'gGo' + (own ? ' own' : ''); go.disabled = !own && left > 0;
    go.textContent = own ? t('Ехать на этой') : left > 0 ? t('Не хватает {0}', progress.fmt(left)) : t('Купить за {0}', progress.fmt(price));
    go.style.background = own || left <= 0 ? '' : `linear-gradient(90deg,#1f7a6b ${Math.round(100 * progress.wallet / price)}%,#33485c 0)`;   // сколько уже накоплено
  }
  function turn(d) { at = (at + d + GARAGE.length) % GARAGE.length; click?.(); tryRide(GARAGE[at][0]); onShow(); render(); }
  function close(pick) { if (pick) chooseRide(pick); else tryRide(was); box.hidden = true; root.classList.remove('garage'); onShow(); }
  $('.gL').onclick = () => turn(-1); $('.gR').onclick = () => turn(1); $('.gBack').onclick = () => { click?.(); close(); };
  $('.gGo').onclick = () => { const [id, price] = GARAGE[at]; if (progress.ownsCar(id)) { click?.(); close(id); return; } if (progress.buyCar(id, price)) { was = id; chooseRide(id); onBuy?.(id); onMoney(); render(); } };
  let x0 = null;
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'click', 'touchstart']) box.addEventListener(n, (e) => e.stopPropagation());
  box.addEventListener('pointerdown', (e) => { x0 = e.target.closest('button') ? null : e.clientX; });
  box.addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) turn(e.clientX < x0 ? 1 : -1); x0 = null; });
  addEventListener('keydown', (e) => { if (box.hidden) return; if (e.code === 'ArrowLeft') turn(-1); else if (e.code === 'ArrowRight') turn(1); else if (e.code === 'Escape') close(); });
  return {
    get open_() { return !box.hidden; },
    // открывается на следующей машине, на которую копишь, если её уже можно купить; иначе — на своей
    open(id) { was = rideId(); const ready = GARAGE.find(([k, p]) => !progress.ownsCar(k) && p <= progress.wallet); at = Math.max(0, GARAGE.findIndex(([k]) => k === (id || ready?.[0] || lastCar()))); box.hidden = false; root.classList.add('garage'); tryRide(GARAGE[at][0]); onShow(); render(); },
  };
}
