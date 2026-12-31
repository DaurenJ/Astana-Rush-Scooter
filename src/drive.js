// Целость транспорта — полоска внизу. У машины стрелка влево слева и вправо справа, скорость — свайпами вверх и вниз: выбранную держит сама. Самокат и скутер ведём пальцем (input.js).
import * as THREE from 'three';
import { ride } from './rides.js';
import { t } from './i18n.js';
import { feel } from './feel.js';
const css = `
#drive {position:absolute;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:1;pointer-events:none;display:none;width:min(34%,140px);height:9px;border-radius:9px;background:#0009;border:1px solid #ffffff80;overflow:hidden}
#drive.on {display:block}
#drive i {display:block;height:100%;width:100%;background:#43d68c;transform-origin:left;transition:transform .25s,background .25s}
#game.driving #guard {display:none!important}
#ovt {display:none;position:absolute;z-index:1;left:10px;top:calc(66px + env(safe-area-inset-top,0px));padding:6px 11px;border-radius:12px;background:#0b2036d0;color:#fff;font:800 17px/1.1 system-ui,sans-serif;font-variant-numeric:tabular-nums;pointer-events:none}
#game:has(#padL.on) #ovt {display:block} #game.wide #ovt {left:max(20px,env(safe-area-inset-left,0px));top:12px;font-size:19px}
#ovt.up {animation:ovtUp .3s} @keyframes ovtUp {40% {transform:scale(1.22);background:#1c9c63}}
#game:has(#padL.on) #ctlHint {display:none}
#pause:not([hidden])~#drive,#pause:not([hidden])~.pad {display:none}
.pad {position:absolute;bottom:calc(22px + env(safe-area-inset-bottom,0px));z-index:2;display:none;touch-action:none;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pad.on {display:block} #padL {left:max(12px,env(safe-area-inset-left,0px))} #padR {right:max(12px,env(safe-area-inset-right,0px))}
.pad::before {content:'';position:absolute;inset:-34px -26px -24px}
.pad>b {position:relative;display:grid;place-items:center;box-sizing:border-box;width:98px;height:98px;border-radius:26px;border:2px solid #ffffff66;background:#0b2036a0;color:#fff;transition:transform .07s,background .07s;pointer-events:none}
.pad svg {width:50px;height:50px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.pad.down>b {transform:translateY(4px) scale(.95);background:#ffc62ee6;color:#0b2036;border-color:#fff}
#game.wide #padL {left:max(20px,env(safe-area-inset-left,0px))} #game.wide #padR {right:max(20px,env(safe-area-inset-right,0px))}
#gear {position:absolute;z-index:1;right:max(12px,env(safe-area-inset-right,0px));bottom:calc(150px + env(safe-area-inset-bottom,0px));display:none;width:62px;padding:7px 6px 6px;border-radius:14px;background:#0b2036b8;color:#fff;text-align:center;font:900 21px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;pointer-events:none}
#gear.on {display:block} #gear small {display:block;font-size:10px;font-weight:700;opacity:.8;margin-top:2px}
#gear div {display:flex;flex-direction:column-reverse;gap:3px;margin-bottom:6px} #gear div i {height:7px;border-radius:4px;background:#ffffff2e;transition:background .12s}
#gear div i.lit {background:#43d68c} #gear div i.lit:nth-child(n+5) {background:#ffc22e} #gear div i.lit:nth-child(6) {background:#ff5a3c}
#gear.pop {animation:gearPop .22s} @keyframes gearPop {45% {transform:scale(1.14)}}
#game.wide #gear {right:max(24px,env(safe-area-inset-right,0px));bottom:calc(138px + env(safe-area-inset-bottom,0px))}
#gearTip {position:absolute;z-index:2;left:50%;top:27%;transform:translateX(-50%);display:none;padding:12px 18px;border-radius:16px;background:#0b2036e0;color:#fff;font:800 17px/1.35 system-ui,sans-serif;text-align:center;white-space:nowrap;pointer-events:none}
#gearTip.on {display:block} #gearTip b {display:block;font-size:30px;line-height:1;color:#43d68c;animation:gearUp .8s infinite alternate} @keyframes gearUp {to {transform:translateY(-9px)}}
#pause:not([hidden])~#gear,#pause:not([hidden])~#gearTip {display:none}
`;
export function createDrive(root) {
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const box = document.createElement('div'); box.id = 'drive'; box.innerHTML = '<i></i>'; root.appendChild(box);
  const bar = box.firstChild; let on = false, hp = -1, pads = false;
  const held = {};
  // ---------- скорость: ступени 0…6, свайп вверх +1, вниз −1; машина сама держит выбранную ----------
  const STEP = [0, .2, .38, .56, .76, 1, 1.3], FLICK = 26, HOLD = 320, REPEAT = 170;
  let gear = 1, swipes = 0, still = 0, shown = -1;
  const meter = document.createElement('div'); meter.id = 'gear'; meter.innerHTML = '<div>' + '<i></i>'.repeat(6) + '</div><span>0</span><small></small>'; root.appendChild(meter);
  const tip = document.createElement('div'); tip.id = 'gearTip'; root.appendChild(tip);
  const lamps = meter.firstChild.children, digits = meter.children[1];
  function shift(n, own = true) {
    const g = Math.max(0, Math.min(6, gear + n)); if (own) swipes++;
    if (g === gear) return; gear = g; if (own) feel(n > 0 ? 'line' : 'slip');
    for (let i = 0; i < 6; i++) lamps[i].classList.toggle('lit', i < gear);
    meter.classList.remove('pop'); void meter.offsetWidth; meter.classList.add('pop');
  }
  // Один свайп — одна ступень. Не отпускаешь палец после свайпа — ступени идут дальше сами (вниз — до остановки).
  const fingers = new Map();
  const press = e => fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, dir: 0, timer: 0 });
  const lift = e => { const f = fingers.get(e.pointerId); if (f) { clearInterval(f.timer); clearTimeout(f.timer); fingers.delete(e.pointerId); } };
  function drag(e) {                                   // true — это свайп скорости, а не удержание стрелки
    const f = fingers.get(e.pointerId); if (!f) return false;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, dir = dy < 0 ? 1 : -1;
    if (f.dir) {                                       // повёл обратно не отрывая — новый свайп
      if (dir === f.dir) { f.x = e.clientX; f.y = e.clientY; return true; }
      if (Math.abs(dy) < FLICK) return true;
    } else if (Math.abs(dy) < FLICK || Math.abs(dy) < Math.abs(dx) * 1.2) return false;
    f.x = e.clientX; f.y = e.clientY; f.dir = dir; shift(dir);
    clearTimeout(f.timer); f.timer = setTimeout(() => { f.timer = setInterval(() => shift(dir), REPEAT); }, HOLD);
    return true;
  }
  const drop = () => { for (const f of fingers.values()) { clearTimeout(f.timer); clearInterval(f.timer); } fingers.clear(); };
  lamps[0].classList.add('lit');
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
  const free = () => { left.free(); right.free(); drop(); };
  const KEYS = { ArrowUp: 1, KeyW: 1, ArrowDown: -1, KeyS: -1 };
  addEventListener('keydown', e => { if (!pads || e.target.closest?.('input,textarea')) return; if (KEYS[e.code]) shift(KEYS[e.code]); else if (e.code === 'Space') shift(-6); });
  addEventListener('blur', free);
  return {
    // что выбрано; зовём каждый кадр езды на машине. target — доля полного хода
    read(dt, speed) {
      still = gear ? 0 : still + dt; const v = Math.round(speed * 3.6);
      if (v !== shown) { shown = v; digits.textContent = v; }
      tip.classList.toggle('on', swipes < 3 || still > 3);
      return { target: STEP[gear] * 1.1, turn: (held.right ? 1 : 0) - (held.left ? 1 : 0) };
    },
    hold(k, v) { held[k] = v; },
    get gear() { return gear; }, set gear(v) { shift(v - gear, false); },
    // уткнулись в машину: держим её скорость, а не долбим бампер
    match(k) { let g = 0; while (g < 6 && STEP[g + 1] * 1.1 <= k + .04) g++; if (g < gear) shift(g - gear, false); },
    reset() { gear = 0; shift(1, false); still = 0; },
    show(v) { const p = v && !!ride().road; if (p !== pads) { pads = p; left.el.classList.toggle('on', p); right.el.classList.toggle('on', p); meter.classList.toggle('on', p); if (!p) tip.classList.remove('on'); else { tip.innerHTML = '<b>↑</b>' + t('Свайп вверх — быстрее') + '<br>' + t('вниз — медленнее'); meter.lastChild.textContent = t('км/ч'); } free(); } if (v === on) return; on = v; box.classList.toggle('on', v); root.classList.toggle('driving', v); },
    draw(health) { const h = Math.max(0, Math.round(health)); if (h !== hp) { hp = h; bar.style.transform = `scaleX(${h / 100})`; bar.style.background = h > 55 ? '#43d68c' : h > 28 ? '#ffc22e' : '#ff4d40'; } },
  };
}

// Следы шин и дым в заносе
export function createSkid(scene) {
  const N = 140, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x08090a, transparent: true, opacity: .42, depthWrite: false }), N);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1; scene.add(mesh);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(235,238,242,.75)'); r.addColorStop(1, 'rgba(235,238,242,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c), puffs = Array.from({ length: 16 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); return { s, t: 9, d: 0 }; });
  const marks = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), size = new THREE.Vector3(); let last = 0, next = 0, k = 0;
  return {
    reset() { marks.length = 0; mesh.count = 0; for (const p of puffs) { p.t = 9; p.s.visible = false; } },
    update(dt, st, speed) {
      const R = ride(), d = st.distance, back = R.back * .72, wide = R.road ? .74 : 0, hot = (st.slip || 0) > .32 && !st.air && st.ground < .3 && speed > 5;
      if (hot && d - last > .42) {
        if (d - last > 2.4) last = d - .5;
        const run = Math.min(2.4, d - last) + .12; last = d; const y = st.ground + .022;
        for (const e of wide ? [-1, 1] : [0]) { marks.push([d - Math.cos(st.psi) * back, st.x - Math.sin(st.psi) * back + e * wide, y, -Math.atan2(st.vx, speed), R.road ? .19 : .07, run]); if (marks.length > N) marks.shift(); }
      }
      next -= dt;
      if (hot && next <= 0) { next = .05; const p = puffs[k++ % puffs.length]; p.t = 0; p.d = d - back; p.s.position.set(st.x - Math.sin(st.psi) * back + (Math.random() - .5) * wide * 2, .25, 0); p.s.visible = true; }
      while (marks.length && d - marks[0][0] > 14) marks.shift();
      mesh.count = marks.length; mesh.visible = marks.length > 0;
      if (marks.length) { marks.forEach(([s, x, y, a, w, n], i) => mesh.setMatrixAt(i, m.compose(pos.set(x, y, d - s), q.setFromAxisAngle(up, a), size.set(w, 1, n)))); mesh.instanceMatrix.needsUpdate = true; }
      for (const p of puffs) { if (p.t > .7) { p.s.visible = false; continue; } p.t += dt; const u = p.t / .7; p.s.position.z = d - p.d; p.s.position.y = .25 + u * .7; p.s.scale.setScalar((R.road ? .7 : .35) + u * 1.5); p.s.material.opacity = .42 * (1 - u); }
    },
  };
}
