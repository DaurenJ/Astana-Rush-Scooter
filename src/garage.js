// Гараж: машина стоит на улице за карточкой, листаешь стрелками или пальцем, покупаешь за тенге.
import { t, th } from './i18n.js';
import { TUNING, STOCK_PLATE, cleanPlate, fullPlate, showPlate } from './tuning.js';
import { RIDES, GARAGE, ESCAPES, rideId, tryRide, chooseRide, lastCar } from './rides.js';
import { progress } from './progress.js';

const css = `
#garage {position:absolute;inset:0;z-index:8;touch-action:none;color:#fff}
#garage[hidden] {display:none}
#game.garage #menu {visibility:hidden}
#garage .gTune {width:100%;min-height:46px;margin-top:8px;border-radius:15px;background:#ffffff1f;font-size:16px;font-weight:800} #garage .gTune[hidden],#garage .tCard[hidden],#garage.tuning .gCard,#garage.tuning .gArr {display:none!important}
#garage .tCard {position:absolute;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(94%,400px);box-sizing:border-box;padding:12px 14px;border-radius:22px;background:#0b2036ee;border:1px solid #ffffff26}
#garage .tTabs {display:grid;grid-template-columns:repeat(4,1fr);gap:6px} #garage .tTabs button {min-height:44px;border-radius:12px;background:#ffffff17;font-size:14.5px;font-weight:800} #garage .tTabs button[aria-pressed=true] {background:#fff;color:#0d3a63}
#garage .tList {display:flex;gap:9px;overflow-x:auto;padding:12px 2px 8px;min-height:62px;box-sizing:content-box;touch-action:pan-x;scrollbar-width:none} #garage .tList::-webkit-scrollbar {display:none}
#garage .tList button {position:relative;flex:none;width:50px;height:50px;border-radius:50%;border:2px solid #ffffff3d} #garage .tList button[aria-pressed=true] {outline:3px solid #f6c21c;outline-offset:2px} #garage .tList button.own::after {content:'✓';position:absolute;right:-4px;bottom:-4px;width:19px;height:19px;border-radius:50%;background:#3ddc97;color:#06342a;font-size:12px;font-weight:900;line-height:19px}
#garage .tName {display:flex;justify-content:space-between;gap:8px;font-size:17px;font-weight:800;min-height:24px} #garage .tName small {white-space:nowrap;font-size:15px;color:#9fc3dc;font-weight:700}
#garage .tList input {width:100%;box-sizing:border-box;min-height:52px;border:3px solid #0a0c0e;border-radius:10px;background:#f5f7f8;color:#0a0c0e;font:900 26px/1 Arial,sans-serif;letter-spacing:2px;text-align:center;text-transform:uppercase;touch-action:manipulation}
#game.wide #garage .tCard {left:auto;right:max(14px,env(safe-area-inset-right));bottom:50%;transform:translateY(50%);width:min(44%,360px)}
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
const SAY = { mini: 'Простая и послушная, есть у всех', baby: 'Узкий и вёрткий, но хрупкий', van: 'Платят на 40% больше', jeep: 'Крепкий: держит сильные удары', car: 'Быстрее и ровно держит дорогу', suv: 'Самый крепкий, платят на 15% больше', sport: 'Самая быстрая и резкая', police: 'С маячками. Платят на 25% больше, за встречку не гонятся' };
const BARS = [['Скорость', (r) => (r.speed - 1.1) / .46], ['Манёвр', (r) => (r.topSpeed - 8.2) / 4.2 - (r.half - .86) * 1.1], ['Прочность', (r) => (58 - r.harm) / 39]];

export function createGarage(root, { onShow, onMoney, onBuy, click, onTune = () => {} }) {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'garage'; box.hidden = true;
  box.innerHTML = `<div class="gTop"><b>${th('Гараж')}</b><span class="gWal"></span></div><button class="gArr gL" type="button" aria-label="${t('Назад')}">‹</button><button class="gArr gR" type="button" aria-label="${t('Дальше')}">›</button>
    <div class="gCard"><h2><span></span><small></small></h2><p class="gSay"></p>${BARS.map(([n]) => `<div class="gBar"><span>${t(n)}</span><i><b></b></i></div>`).join('')}<button class="gGo" type="button"></button><button class="gTune" type="button" hidden>🎨 ${t('Тюнинг')}</button><button class="gBack" type="button">${t('Назад в меню')}</button></div>
    <div class="tCard" hidden><div class="tTabs">${Object.entries(TUNING).map(([k, v]) => `<button type="button" data-tab="${k}">${t(v.name)}</button>`).join('')}</div><div class="tList"></div><div class="tName"><span></span><small></small></div><button class="gGo tGo" type="button"></button><button class="gBack tBack" type="button">${t('Готово')}</button></div>`;
  root.appendChild(box);
  const $ = (s) => box.querySelector(s); let at = 0, was = 'kick';
  function render() {
    const [id, price] = GARAGE[at]; if (id === 'police' && !progress.ownsCar(id)) { locked(); return; }
    const r = RIDES[id], own = progress.ownsCar(id), go = $('.gGo'), left = price - progress.wallet;
    $('.gWal').textContent = progress.fmt(progress.wallet); $('h2 span').textContent = t(r.name); $('h2 small').textContent = own ? '✓ ' + t('твоя') : progress.fmt(price); $('.gSay').textContent = t(SAY[id]);
    box.querySelectorAll('.gBar i b').forEach((b, i) => { b.style.width = Math.round(100 * Math.max(.12, Math.min(1, BARS[i][1](r)))) + '%'; });
    $('.gTune').hidden = !(own && id === 'car'); go.className = 'gGo' + (own ? ' own' : ''); go.disabled = !own && left > 0;
    go.textContent = own ? t('Ехать на этой') : left > 0 ? t('Не хватает {0}', progress.fmt(left)) : t('Купить за {0}', progress.fmt(price));
    go.style.background = own || left <= 0 ? '' : `linear-gradient(90deg,#1f7a6b ${Math.round(100 * progress.wallet / price)}%,#33485c 0)`;   // сколько уже накоплено
  }
  // патрульную не купить: её дают за уходы от погони
  function locked() {
    const r = RIDES.police, n = Math.min(ESCAPES, progress.escapes), go = $('.gGo'); $('.gWal').textContent = progress.fmt(progress.wallet); $('h2 span').textContent = t(r.name); $('h2 small').textContent = `🚨 ${n} / ${ESCAPES}`; $('.gSay').textContent = t(SAY.police); $('.gTune').hidden = true;
    box.querySelectorAll('.gBar i b').forEach((b, i) => { b.style.width = Math.round(100 * Math.max(.12, Math.min(1, BARS[i][1](r)))) + '%'; });
    go.className = 'gGo'; go.disabled = true; go.textContent = t('Уйди от погони · осталось {0}', ESCAPES - n); go.style.background = `linear-gradient(90deg,#1f5f9a ${100 * n / ESCAPES}%,#33485c 0)`;
  }
  // ---------- тюнинг ----------
  const CAR = 'car'; let tab = 'paint', look = {}, number = '';
  const key = () => tab === 'plate' ? 'plate' : tab + ':' + (look[tab] || '');
  const item = () => TUNING[tab].items.find(([k]) => k === (look[tab] || '')) || TUNING[tab].items[0];
  function preview() { onTune(tab === 'plate' && fullPlate(number) ? { ...look, plate: number } : look); }
  function tuneList() {
    const list = $('.tList'); box.querySelectorAll('.tTabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    if (tab === 'plate') {
      list.innerHTML = '<input type="text" maxlength="11" autocomplete="off" autocapitalize="characters" spellcheck="false">'; const f = list.firstChild; f.setAttribute('aria-label', t('Номер')); f.placeholder = showPlate(STOCK_PLATE); f.value = showPlate(number);
      f.addEventListener('input', () => { number = cleanPlate(f.value); f.value = showPlate(number); tuneBar(); preview(); }); f.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') f.blur(); });
    } else list.innerHTML = TUNING[tab].items.map(([k, name, , c]) => `<button type="button" data-k="${k}" aria-label="${t(name)}" style="background:${typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c}"></button>`).join('');
  }
  function tuneBar() {
    const on = progress.tuneOf(CAR), go = $('.tGo'), plate = tab === 'plate', it = plate ? null : item(), price = plate ? TUNING.plate.price : it[2], own = !price || progress.ownsTune(CAR, key());
    const ready = !plate || fullPlate(number), same = plate ? number === (on.plate || '') : (on[tab] || '') === (look[tab] || ''), left = price - progress.wallet;
    $('.gWal').textContent = progress.fmt(progress.wallet); $('.tName span').textContent = plate ? t('Три цифры, три буквы, регион 01–20') : t(it[1]); $('.tName small').textContent = own ? plate ? t('менять бесплатно') : '' : progress.fmt(price);
    if (!plate) box.querySelectorAll('.tList button').forEach((b, i) => { b.setAttribute('aria-pressed', String(b.dataset.k === (look[tab] || ''))); b.classList.toggle('own', !TUNING[tab].items[i][2] || progress.ownsTune(CAR, tab + ':' + b.dataset.k)); });
    go.className = 'gGo tGo' + (own ? ' own' : ''); go.disabled = !ready || same || !own && left > 0;
    go.textContent = same && ready && (!plate || number) ? t('Стоит на машине') : !ready ? t('Введи номер') : own ? t('Поставить') : left > 0 ? t('Не хватает {0}', progress.fmt(left)) : t('Купить за {0}', progress.fmt(price));
  }
  function tuning(on) { box.classList.toggle('tuning', on); $('.tCard').hidden = !on; look = progress.tuneOf(CAR); number = look.plate || ''; onTune(look); if (on) { tuneList(); tuneBar(); } else render(); }
  $('.gTune').onclick = () => { click?.(); tab = 'paint'; tuning(true); }; $('.tBack').onclick = () => { click?.(); tuning(false); };
  // примеренное, но не купленное снимается при переходе на другую вкладку
  $('.tTabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; click?.(); tab = b.dataset.tab; look = progress.tuneOf(CAR); number = look.plate || ''; tuneList(); tuneBar(); preview(); };
  $('.tList').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; click?.(); look = { ...look, [tab]: b.dataset.k }; tuneBar(); preview(); };
  $('.tGo').onclick = () => {
    const plate = tab === 'plate', price = plate ? TUNING.plate.price : item()[2], bought = price && !progress.ownsTune(CAR, key());
    if (bought && !progress.buyTune(CAR, key(), price)) return; if (plate) look = { ...look, plate: number }; progress.setTune(CAR, look); onTune(look); if (bought) { onBuy?.(CAR); onMoney(); } else click?.(); tuneBar();
  };
  function turn(d) { at = (at + d + GARAGE.length) % GARAGE.length; click?.(); tryRide(GARAGE[at][0]); onShow(); render(); }
  function close(pick) { if (box.classList.contains('tuning')) tuning(false); if (pick) chooseRide(pick); else tryRide(was); box.hidden = true; root.classList.remove('garage'); onShow(); }
  $('.gL').onclick = () => turn(-1); $('.gR').onclick = () => turn(1); $('.gBack').onclick = () => { click?.(); close(); };
  $('.gGo').onclick = () => { const [id, price] = GARAGE[at]; if (progress.ownsCar(id)) { click?.(); close(id); return; } if (progress.buyCar(id, price)) { was = id; chooseRide(id); onBuy?.(id); onMoney(); render(); } };
  let x0 = null;
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'click', 'touchstart']) box.addEventListener(n, (e) => e.stopPropagation());
  box.addEventListener('pointerdown', (e) => { x0 = e.target.closest('button,input,.tCard') ? null : e.clientX; });
  box.addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) turn(e.clientX < x0 ? 1 : -1); x0 = null; });
  addEventListener('keydown', (e) => { if (box.hidden || box.classList.contains('tuning')) return; if (e.code === 'ArrowLeft') turn(-1); else if (e.code === 'ArrowRight') turn(1); else if (e.code === 'Escape') close(); });
  return {
    get open_() { return !box.hidden; },
    // открывается на следующей машине, на которую копишь, если её уже можно купить; иначе — на своей
    open(id) { was = rideId(); const ready = GARAGE.find(([k, p]) => !progress.ownsCar(k) && p <= progress.wallet); at = Math.max(0, GARAGE.findIndex(([k]) => k === (id || ready?.[0] || lastCar()))); box.hidden = false; root.classList.add('garage'); tryRide(GARAGE[at][0]); onShow(); render(); },
  };
}
