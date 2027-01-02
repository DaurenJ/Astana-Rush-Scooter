// Целость транспорта — полоска внизу. У машины стрелка влево слева и вправо справа, быстрее — двойным нажатием, медленнее — свайпом вниз: выбранную скорость держит сама. Самокат и скутер ведём пальцем (input.js).
import * as THREE from 'three';
import { ride } from './rides.js';
import { t } from './i18n.js';
import { CFG } from './config.js';
import { feel } from './feel.js';
import { swipeSense } from './input.js';

// Руль машины: 'arrows' — стрелки внизу по краям (основной), 'finger' — машина едет за пальцем. Переключается в настройках.
const CTL = 'astanaScooter.ctl2', REACH = 14;            // REACH — метров за ход пальца через весь экран
let way = 'arrows'; try { if (localStorage.getItem(CTL) === 'finger') way = 'finger'; } catch { /* */ }
export const steerWay = () => way;
export function setSteerWay(v) { way = v === 'finger' ? 'finger' : 'arrows'; try { localStorage.setItem(CTL, way); } catch { /* */ } }
const css = `
#drive {position:absolute;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:1;pointer-events:none;display:none;width:min(34%,140px);height:9px;border-radius:9px;background:#0009;border:1px solid #ffffff80;overflow:hidden}
#drive.on {display:block}
#drive i {display:block;height:100%;width:100%;background:#43d68c;transform-origin:left;transition:transform .25s,background .25s}
#game.driving #guard {display:none!important}
#ovt {display:none;position:absolute;z-index:1;left:10px;top:calc(66px + env(safe-area-inset-top,0px));padding:6px 11px;border-radius:12px;background:#0b2036d0;color:#fff;font:800 17px/1.1 system-ui,sans-serif;font-variant-numeric:tabular-nums;pointer-events:none}
#game:has(#gear.on) #ovt {display:block} #game.wide #ovt {left:max(20px,env(safe-area-inset-left,0px));top:12px;font-size:19px}
#ovt.up {animation:ovtUp .3s} @keyframes ovtUp {40% {transform:scale(1.22);background:#1c9c63}}
#game:has(#gear.on) #ctlHint {display:none}
#pause:not([hidden])~#drive,#pause:not([hidden])~.pad {display:none}
.pad {position:absolute;bottom:calc(22px + env(safe-area-inset-bottom,0px));z-index:2;display:none;touch-action:none;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pad.on {display:block} #padL {left:max(12px,env(safe-area-inset-left,0px))} #padR {right:max(12px,env(safe-area-inset-right,0px))}
.pad::before {content:'';position:absolute;inset:-34px -26px -24px}
.pad>b {position:relative;display:grid;place-items:center;box-sizing:border-box;width:98px;height:98px;border-radius:26px;border:2px solid #ffffff66;background:#0b2036a0;color:#fff;transition:transform .07s,background .07s;pointer-events:none}
.pad svg {width:50px;height:50px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.pad.down>b {transform:translateY(4px) scale(.95);background:#ffc62ee6;color:#0b2036;border-color:#fff}
#game.wide #padL {left:max(20px,env(safe-area-inset-left,0px))} #game.wide #padR {right:max(20px,env(safe-area-inset-right,0px))}
#padB {left:50%;margin-left:-44px} #padB::before {inset:-16px -12px -24px}
#padB>b {width:88px;height:74px;border-radius:22px;background:#b3262ab8;border-color:#ffb9b0a8;font:900 13px/1 system-ui,sans-serif;letter-spacing:.4px;align-content:center;gap:5px}
#padB>b::before {content:'';width:34px;height:20px;border-radius:5px;background:repeating-linear-gradient(90deg,#fff 0 4px,transparent 4px 8px);opacity:.92}
#padB.down>b {background:#ff4a3df0;color:#fff;border-color:#fff}
#game.wide #padB {margin-left:-66px} #game.wide #padB>b {width:132px;height:50px;border-radius:18px;grid-auto-flow:column;justify-content:center;gap:9px;background:#b3262a8c} #game.wide #padB.down>b {background:#ff4a3dd8}
@media (max-width:350px) {#game:not(.wide) #padL>b,#game:not(.wide) #padR>b {width:84px} #game:not(.wide) #padB {margin-left:-38px} #game:not(.wide) #padB>b {width:76px}}
#gear {position:absolute;z-index:1;right:max(12px,env(safe-area-inset-right,0px));bottom:calc(150px + env(safe-area-inset-bottom,0px));display:none;width:62px;padding:7px 6px 6px;border-radius:14px;background:#0b2036b8;color:#fff;text-align:center;font:900 21px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;pointer-events:none}
#game.autogas #gear div {display:none}
/* шкала скорости: ведёшь вверх или вниз, как громкость; машина сама набирает столько и держит */
#spd {display:none;position:absolute;z-index:2;right:max(12px,env(safe-area-inset-right,0px));bottom:calc(206px + env(safe-area-inset-bottom,0px));width:62px;height:min(200px,30vh);touch-action:none;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
#spd.on {display:block} #spd::before {content:'';position:absolute;inset:-16px -12px -8px -26px}
#spd .bar {position:absolute;inset:0 19px;border-radius:12px;background:#0b2036c4;border:2px solid #ffffff5c;overflow:hidden} #spd .bar i {position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#ff7a3c,#ffc22e 45%,#43d68c)} #spd .bar u {position:absolute;left:0;right:0;height:3px;margin-bottom:-1px;background:#fff;box-shadow:0 0 4px #000a}
#spd b {position:absolute;right:6px;width:50px;height:26px;margin-bottom:-13px;box-sizing:border-box;border-radius:11px;background:#fff;color:#0b2036;font:900 15px/26px system-ui,sans-serif;text-align:center;font-variant-numeric:tabular-nums;box-shadow:0 2px 6px #0007} #spd.down b {background:#ffc62e;transform:scale(1.12)}
#game.wide #spd {right:max(24px,env(safe-area-inset-right,0px));bottom:calc(200px + env(safe-area-inset-bottom,0px));height:min(170px,34vh)}
#pause:not([hidden])~#spd {display:none} #gear.brk {background:#d93025d9}
#gear.on {display:block} #gear small {display:block;font-size:10px;font-weight:700;opacity:.8;margin-top:2px}
#gear div {display:flex;flex-direction:column-reverse;gap:3px;margin-bottom:6px} #gear div i {height:9px;border-radius:4px;background:#ffffff2e;transition:background .12s}
#gear div i.lit {background:#43d68c} #gear div i.lit:nth-child(n+4) {background:#ffc22e} #gear div i.lit:nth-child(5) {background:#ff5a3c}
#gear.pop {animation:gearPop .22s} @keyframes gearPop {45% {transform:scale(1.14)}}
#game.wide #gear {right:max(24px,env(safe-area-inset-right,0px));bottom:calc(138px + env(safe-area-inset-bottom,0px))}
#near {position:absolute;z-index:2;left:50%;top:74px;transform:translateX(-50%);opacity:0;padding:6px 14px;border-radius:13px;background:#ff9d1fe8;color:#1d1200;font:900 18px/1.1 system-ui,sans-serif;white-space:nowrap;pointer-events:none}
#near.go {animation:nearGo 1.1s ease-out} @keyframes nearGo {0% {opacity:0;transform:translate(-50%,14px) scale(.7)} 14% {opacity:1;transform:translate(-50%,0) scale(1.12)} 24% {transform:translate(-50%,0) scale(1)} 75% {opacity:1} 100% {opacity:0;transform:translate(-50%,-14px)}}
#gearTip {position:absolute;z-index:2;right:calc(84px + env(safe-area-inset-right,0px));bottom:calc(176px + env(safe-area-inset-bottom,0px));display:none;padding:9px 13px;border-radius:14px;background:#0b2036d8;color:#fff;font:800 14px/1.45 system-ui,sans-serif;white-space:nowrap;pointer-events:none}
#game.wide #gearTip {right:calc(98px + env(safe-area-inset-right,0px));bottom:calc(160px + env(safe-area-inset-bottom,0px))}
#game:not(.wide) #gearTip {right:auto;bottom:auto;left:42%;top:calc(168px + env(safe-area-inset-top,0px));transform:translateX(-50%);white-space:nowrap}
#gearTip.on {display:block} #gearTip b {display:inline-block;width:24px;font-size:18px;color:#43d68c} #gearTip b:first-child {animation:gearUp .7s infinite alternate} @keyframes gearUp {to {transform:translateY(-5px)}}
#game.finger #padB {left:max(14px,env(safe-area-inset-left,0px));margin-left:0} #game.finger #padB>b,#game.wide.finger #padB>b {width:112px;height:92px;border-radius:26px;grid-auto-flow:row;gap:7px}
#game.wide.finger #padB {left:max(22px,env(safe-area-inset-left,0px))} #game.finger #padB::before {inset:-24px -22px -24px}
#pause:not([hidden])~#gear,#pause:not([hidden])~#gearTip {display:none}
`;
export function createDrive(root) {
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const box = document.createElement('div'); box.id = 'drive'; box.innerHTML = '<i></i>'; root.appendChild(box);
  const bar = box.firstChild; let on = false, hp = -1, pads = false;
  const held = {};
  // ---------- скорость: ступени 0…5: двойное нажатие (или свайп вверх) +1, свайп вниз −1; машина сама держит выбранную ----------
  // Сам разгоняется с PACE0 до скорости на шкале и держит её
  const PACE0 = .55; let pace = PACE0, markY = -9, born = 0, braking = false, halted = false;
  const TOP = 5, STEP = [0, .3, .58, .84, 1.1, 1.34], FLICK = 20, HOLD = 320, REPEAT = 170;
  let shownArrows = false, shownWay = '', cap = 9, tipT = 0, gear = 2, swipes = 0, still = 0, shown = -1;
  const meter = document.createElement('div'); meter.id = 'gear'; meter.innerHTML = '<div>' + '<i></i>'.repeat(TOP) + '</div><span>0</span><small></small>'; root.appendChild(meter);
  const tip = document.createElement('div'); tip.id = 'gearTip'; root.appendChild(tip);
  const nearBox = document.createElement('div'); nearBox.id = 'near'; root.appendChild(nearBox);
  const lamps = meter.firstChild.children, digits = meter.children[1];
  function shift(n, own = true) {
    const g = Math.max(0, Math.min(TOP, gear + n)); if (own) swipes++;
    if (g === gear) return; gear = g; if (own) feel(n > 0 ? 'line' : 'slip');
    for (let i = 0; i < TOP; i++) lamps[i].classList.toggle('lit', i < gear);
    meter.classList.remove('pop'); void meter.offsetWidth; meter.classList.add('pop');
  }
  // ---------- шкала скорости ----------
  const WISH = 'astanaScooter.speed', LOW = 20; let wish = 80; try { const v = +localStorage.getItem(WISH); if (v >= LOW && v <= 200) wish = v; } catch { /* */ }
  const ceiling = () => Math.round(ride().speed * 11.5) * 10;       // у быстрой машины шкала выше
  const spd = document.createElement('div'); spd.id = 'spd'; spd.innerHTML = '<div class="bar"><i></i><u></u></div><b></b>'; root.appendChild(spd);
  const [fill, nowMark, knob] = ['i', 'u', 'b'].map((q) => spd.querySelector(q)), share = (v) => 100 * Math.max(0, Math.min(1, (v - LOW) / (ceiling() - LOW)));
  spd.setAttribute('role', 'slider'); spd.setAttribute('aria-label', t('Скорость')); spd.setAttribute('aria-valuemin', LOW);
  function setWish(v, save = true) {
    v = Math.max(LOW, Math.min(ceiling(), Math.round(v / 5) * 5)); if (v !== wish && save) { if (Math.floor(v / 10) !== Math.floor(wish / 10)) feel('line'); }
    wish = v; fill.style.height = knob.style.bottom = share(v) + '%'; knob.textContent = v; spd.setAttribute('aria-valuemax', ceiling()); spd.setAttribute('aria-valuenow', v);
    if (save) try { localStorage.setItem(WISH, v); } catch { /* */ }
  }
  let holdSpd = null;
  const reach = (e) => { const r = spd.getBoundingClientRect(); setWish(LOW + (ceiling() - LOW) * (r.bottom - e.clientY) / r.height); };
  spd.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (holdSpd !== null || e.button) return; holdSpd = e.pointerId; try { spd.setPointerCapture(holdSpd); } catch { /* */ } spd.classList.add('down'); moved = true; reach(e); });
  spd.addEventListener('pointermove', (e) => { e.stopPropagation(); if (e.pointerId === holdSpd) reach(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) spd.addEventListener(n, (e) => { e.stopPropagation(); if (e.pointerId === holdSpd) { holdSpd = null; spd.classList.remove('down'); } });
  let moved = false;
  // Один свайп — одна ступень. Не отпускаешь палец после свайпа — ступени идут дальше сами (вниз — до остановки).
  const fingers = new Map();
  const press = e => fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, dir: 0, timer: 0, at: e.timeStamp, steer: 0, way: 0, arrow: !!e.target.closest('.pad'), stop: way === 'arrows' && !e.target.closest('.pad') });   // stop — палец на пустом месте: тормоз
  // Двойное нажатие где угодно, кроме стрелок. Стучишь дальше — каждое следующее ещё +1.
  let tapAt = -1e9;
  const tapped = (e, f) => { if (CFG.autoGas) return;
    if (f.dir || f.arrow || f.steer || e.type !== 'pointerup' || e.timeStamp - f.at > 350 || Math.hypot(e.clientX - f.x, e.clientY - f.y) > 18) return; if (e.timeStamp - tapAt < 430) shift(1); tapAt = e.timeStamp; };
  const lift = e => { const f = fingers.get(e.pointerId); if (f) { tapped(e, f); clearInterval(f.timer); clearTimeout(f.timer); fingers.delete(e.pointerId); } };
  // Руль пальцем: сколько метров прошёл палец с прошлого кадра. Дрожь в обратную сторону до 2 точек не считаем.
  let slid = 0;
  function steerBy(e, f) {
    const dx = e.clientX - f.x, dir = Math.sign(dx); if (!dir || dir !== f.way && Math.abs(dx) < 2) return;
    const w = root.clientWidth, h = root.clientHeight, span = w > h ? Math.max(360, h * .9) : Math.min(w, h * .65);
    slid += dx / span * REACH * ({ low: .65, mid: 1, high: 1.35 }[swipeSense()] || 1); f.x = e.clientX; f.way = dir;
  }
  function drag(e) {                                   // true — это свайп скорости, а не удержание стрелки
    const f = fingers.get(e.pointerId); if (!f) return false;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, dir = dy < 0 ? 1 : -1;
    if (CFG.autoGas) { if (way === 'finger' && !f.arrow) { if (!f.steer && Math.abs(dx) >= 5) f.steer = 1; if (f.steer) steerBy(e, f); } return false; }
    if (way === 'finger' && !f.dir) {                  // повёл вбок — этот палец до отрыва только рулит; скорость меняет явный свайп вниз или вверх
      if (!f.steer && (f.brake || Math.abs(dx) >= 4 && Math.abs(dx) > Math.abs(dy) * .6)) { f.steer = 1; }
      if (f.steer) { steerBy(e, f); return false; }
      if (Math.abs(dy) >= FLICK && Math.abs(dy) < Math.abs(dx) * 1.7) { f.steer = 1; steerBy(e, f); return false; }
    }
    if (f.dir) {                                       // повёл обратно не отрывая — новый свайп
      if (dir === f.dir) { f.x = e.clientX; f.y = e.clientY; return true; }
      if (Math.abs(dy) < FLICK) return true;
    } else if (Math.abs(dy) < FLICK || Math.abs(dy) < Math.abs(dx) * 1.2) return false;
    f.x = e.clientX; f.y = e.clientY; f.dir = dir; shift(dir);
    clearTimeout(f.timer); f.timer = setTimeout(() => { f.timer = setInterval(() => shift(dir), REPEAT); }, HOLD);
    return true;
  }
  const drop = () => { for (const f of fingers.values()) { clearTimeout(f.timer); clearInterval(f.timer); } fingers.clear(); };
  for (let i = 0; i < gear; i++) lamps[i].classList.add('lit');
  root.addEventListener('pointerdown', e => { if (pads && !e.button && !e.target.closest('button,input,textarea,select,a')) press(e); });
  root.addEventListener('pointermove', drag);
  for (const n of ['pointerup', 'pointercancel']) { root.addEventListener(n, lift); addEventListener(n, lift); }

  function pad(id, k, path) {
    const el = document.createElement('div'); el.id = id; el.className = 'pad'; el.innerHTML = `<b><svg viewBox="0 0 24 24"><path d="${path}"/></svg></b>`; root.appendChild(el);
    let finger = null; const set = v => { if (v && !held[k]) feel('grab'); held[k] = v; el.classList.toggle('down', v); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (finger !== null || e.button) return; finger = e.pointerId; try { el.setPointerCapture(finger); } catch { /* */ } press(e); set(true); });
    el.addEventListener('pointermove', e => { e.stopPropagation(); if (e.pointerId === finger && drag(e)) set(false); });   // свайп можно начать и со стрелки
    const up = e => { if (e.pointerId === finger) { finger = null; lift(e); set(false); } };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
    return { el, free() { finger = null; set(false); } };
  }
  const left = pad('padL', 'left', 'M15.500 4 7.500 12l8 8'), right = pad('padR', 'right', 'm8.500 4 8 8-8 8');
  // тормоз посередине: держишь — тормозит до остановки, отпустил — сама возвращается к выбранной скорости
  const brake = (() => {
    const el = document.createElement('div'); el.id = 'padB'; el.className = 'pad'; el.innerHTML = '<b></b>'; root.appendChild(el);
    let finger = null; const set = v => { if (v && !held.brake) feel('slip'); held.brake = v; el.classList.toggle('down', v); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (finger !== null || e.button) return; finger = e.pointerId; try { el.setPointerCapture(finger); } catch { /* */ } set(true); if (way === 'finger') { press(e); fingers.get(finger).brake = true; } });
    el.addEventListener('pointermove', e => { if (way === 'finger' && e.pointerId === finger) { e.stopPropagation(); drag(e); } });   // держишь тормоз и ведёшь вбок — занос
    const up = e => { if (e.pointerId === finger) { finger = null; lift(e); set(false); } };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
    return { el, set, free() { finger = null; set(false); } };
  })();
  const free = () => { left.free(); right.free(); brake.free(); drop(); };
  const KEYS = { ArrowUp: 1, KeyW: 1, ArrowDown: -1, KeyS: -1 };
  addEventListener('keydown', e => { if (!pads || e.target.closest?.('input,textarea')) return; if (KEYS[e.code]) { if (CFG.autoGas) setWish(wish + 10 * KEYS[e.code]); else shift(KEYS[e.code]); } else if (e.code === 'Space') brake.set(true); });
  addEventListener('keyup', e => { if (e.code === 'Space') brake.set(false); });
  addEventListener('blur', free);
  // обе стрелки сразу — слушаемся той, что нажали последней: при перехвате пальцами руль не замирает
  let wasL = false, wasR = false, last = 0;
  function steering() {
    const l = !!held.left, r = !!held.right; if (l && !wasL) last = -1; if (r && !wasR) last = 1; wasL = l; wasR = r;
    return l && r ? last : r ? 1 : l ? -1 : 0;
  }
  return {
    // что выбрано; зовём каждый кадр езды на машине. target — доля полного хода
    // ahead — сколько метров до машины впереди
    // сама машина не тормозит: только палец на пустом месте (или кнопка, если рулим пальцем)
    // k — доля хода сейчас: затормозил — скорость потеряна, потом набирается заново с того места, где отпустил тормоз
    // full — м/с, когда доля хода равна 1: по ней шкала в км/ч переводится в долю
    read(dt, speed, ahead = 99, k = 9, full = 20) {
      let stop = !!held.brake || halted; for (const f of fingers.values()) if (f.stop) stop = true;
      if (stop !== braking) { braking = stop; meter.classList.toggle('brk', stop); if (stop) feel('slip'); }
      if (cap < 9 && ahead > 9) cap = 9;             // дорога открылась — снова своя скорость
      still = gear ? 0 : still + dt; const v = Math.round(speed * 3.6);
      if (v !== shown) { shown = v; digits.textContent = v; }
      tipT += dt; if (!CFG.autoGas) tip.classList.toggle('on', swipes < 3 && tipT < 12 || still > 3);
      const dx = slid; slid = 0;
      if (CFG.autoGas) tip.classList.toggle('on', (born += dt) < 9);
      if (CFG.autoGas) { const y = share(v); if (Math.abs(y - markY) > .4) { markY = y; nowMark.style.bottom = y + '%'; } }
      if (CFG.autoGas && !stop) {
        // набирает столько, сколько на шкале: с места бодро, к пределу машины всё медленнее; шкалу опустили — плавно сбрасывает
        const unit = full * 3.6, goal = wish / unit, kmh = pace * unit, top = ceiling() * 1.12;
        if (pace < goal) pace = Math.min(goal, pace + (4 + 17 * ride().pull * Math.max(0, 1 - kmh / top)) * dt / unit); else pace = Math.max(goal, pace - 26 * dt / unit);
        return { dx, brake: false, target: Math.min(cap, pace), turn: steering() };
      }
      if (stop) pace = Math.min(pace, k);
      return { dx, brake: stop, target: stop ? 0 : Math.min(cap, STEP[gear] * 1.1), turn: steering() };
    },
    hold(k, v) { held[k] = v; }, halt(v) { halted = v; }, slide(m) { slid += m; },      // halt — машину останавливает полиция
    get gear() { return gear; }, set gear(v) { shift(v - gear, false); },
    // догнали машину: держим её скорость, а не долбим бампер; выбранная ступень остаётся
    // сильный удар: разгоняться приходится заново, но не с нуля
    hurt() { pace = Math.min(pace, .5); },
    match(k) { cap = Math.min(cap, Math.max(0, k)); pace = Math.min(pace, Math.max(.3, k)); },
    near(text) { nearBox.textContent = text; nearBox.classList.remove('go'); void nearBox.offsetWidth; nearBox.classList.add('go'); },
    reset() { gear = 0; shift(2, false); still = 0; cap = 9; tipT = 0; slid = 0; pace = PACE0; markY = -9; setWish(wish, false); born = 0; halted = false; },
    show(v) { const p = v && !!ride().road, arrows = p && way === 'arrows'; if (arrows !== shownArrows) { shownArrows = arrows; left.el.classList.toggle('on', arrows); right.el.classList.toggle('on', arrows); if (!arrows) { left.free(); right.free(); } } if (way !== shownWay) { shownWay = way; root.classList.toggle('finger', way === 'finger'); } if (p !== pads) { pads = p; brake.el.classList.toggle('on', p && (!CFG.autoGas || way === 'finger')); root.classList.toggle('autogas', CFG.autoGas); brake.el.firstChild.textContent = t('ТОРМОЗ'); meter.classList.toggle('on', p); spd.classList.toggle('on', p && CFG.autoGas); if (p) setWish(wish, false); if (!p) tip.classList.remove('on'); else { tip.innerHTML = CFG.autoGas ? '<b>↔</b>' + t(way === 'finger' ? 'веди пальцем — руль' : 'стрелки — руль') + (way === 'finger' ? '' : '<br><b>▣</b>' + t('пустое место — тормоз')) + '<br><b>⇕</b>' + t('шкала — скорость') + '<br><b>⚡</b>' + t('N₂O — рывок') : (way === 'finger' ? '<b>↔</b>' + t('веди пальцем — руль') + '<br>' : '') + '<b>⇈</b>' + t('двойное нажатие — быстрее') + '<br><b>↓</b>' + t('свайп вниз — медленнее'); meter.lastChild.textContent = t('км/ч'); } free(); } if (v === on) return; on = v; box.classList.toggle('on', v); root.classList.toggle('driving', v); },
    draw(health) { const h = Math.max(0, Math.round(health)); if (h !== hp) { hp = h; bar.style.transform = `scaleX(${h / 100})`; bar.style.background = h > 55 ? '#43d68c' : h > 28 ? '#ffc22e' : '#ff4d40'; } },
  };
}

// Следы шин и дым в заносе
export function createSkid(scene, emit) {
  const N = 140, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x08090a, transparent: true, opacity: .42, depthWrite: false }), N);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1; scene.add(mesh);
  const marks = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), size = new THREE.Vector3(); let last = 0, next = 0;
  return {
    reset() { marks.length = 0; mesh.count = 0; },
    update(dt, st, speed) {
      const R = ride(), d = st.distance, back = R.back * (R.road ? .56 : .72), wide = R.road ? .74 : 0, hot = (st.slip || 0) > .32 && !st.air && st.ground < .3 && speed > 5;
      if (hot && d - last > .42) {
        if (d - last > 2.4) last = d - .5;
        const run = Math.min(2.4, d - last) + .12; last = d; const y = st.ground + .022;
        for (const e of wide ? [-1, 1] : [0]) { marks.push([d - Math.cos(st.psi) * back, st.x - Math.sin(st.psi) * back + e * wide, y, -Math.atan2(st.vx, speed), R.road ? .19 : .07, run]); if (marks.length > N) marks.shift(); }
      }
      next -= dt;
if (hot && next <= 0) { next = R.road ? .035 : .07; for (const e of R.road ? [-1, 1] : [0]) emit('tyre', st.x - Math.sin(st.psi) * back + e * wide, .16, Math.cos(st.psi) * back, (R.road ? .55 : .3) + .45 * Math.min(1, (st.slip || 0)), st.vx * .25); }
      while (marks.length && d - marks[0][0] > 14) marks.shift();
      mesh.count = marks.length; mesh.visible = marks.length > 0;
      if (marks.length) { marks.forEach(([s, x, y, a, w, n], i) => mesh.setMatrixAt(i, m.compose(pos.set(x, y, d - s), q.setFromAxisAngle(up, a), size.set(w, 1, n)))); mesh.instanceMatrix.needsUpdate = true; }
    },
  };
}
