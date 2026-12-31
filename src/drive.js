// Целость транспорта — полоска внизу. У машины кнопки: слева повороты, справа тормоз и газ. Самокат и скутер ведём пальцем (input.js).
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
.pad {position:absolute;bottom:calc(30px + env(safe-area-inset-bottom,0px));z-index:2;display:none;gap:10px;align-items:flex-end;touch-action:none;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pad.on {display:flex} #padL {left:max(12px,env(safe-area-inset-left,0px))} #padR {right:max(12px,env(safe-area-inset-right,0px))}
.pad::before {content:'';position:absolute;inset:-26px -12px -30px}
.pad>b {position:relative;display:grid;place-items:center;align-content:center;gap:3px;box-sizing:border-box;width:72px;height:76px;border-radius:20px;border:2px solid #ffffff66;background:#0b2036a8;color:#fff;font:800 11px/1 system-ui,sans-serif;letter-spacing:.3px;transition:transform .07s,background .07s;pointer-events:none}
.pad svg {width:36px;height:36px;fill:none;stroke:currentColor;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}
.pad>.gas {height:104px;background:#0f7a4cb8;border-color:#8dffc8a0} .pad>.brk {width:66px;background:#8c1f22b0;border-color:#ffb3a8a0}
.pad>b.down {transform:translateY(4px) scale(.95);background:#ffc62ee6;color:#0b2036;border-color:#fff} .pad>.gas.down {background:#2fd98cf0} .pad>.brk.down {background:#ff5244f0;color:#fff}
.pad>.gas.ask {animation:padAsk .8s infinite alternate} @keyframes padAsk {to {box-shadow:0 0 0 7px #43ffb066;transform:scale(1.05)}}
#game.wide .pad {bottom:calc(14px + env(safe-area-inset-bottom,0px))} #game.wide .pad>b {width:84px;height:80px} #game.wide .pad>.gas {height:108px} #game.wide .pad>.brk {width:78px}
#game.wide #padL {left:max(20px,env(safe-area-inset-left,0px))} #game.wide #padR {right:max(20px,env(safe-area-inset-right,0px))}
@media (max-width:350px) {#game:not(.wide) .pad>b {width:60px} #game:not(.wide) .pad>.brk {width:56px}}
`;
export function createDrive(root) {
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const box = document.createElement('div'); box.id = 'drive'; box.innerHTML = '<i></i>'; root.appendChild(box);
  const bar = box.firstChild; let on = false, hp = -1, pads = false, idle = 0;
  // Площадка из двух кнопок: палец можно не отрывать, а перевести с одной на другую. Каждую держит свой палец.
  const held = {}, keys = new Set();
  function pad(id, items) {
    const el = document.createElement('div'); el.id = id; el.className = 'pad';
    el.innerHTML = items.map(([k, cls, svg, name]) => `<b class="${cls}" data-k="${k}"><svg viewBox="0 0 24 24">${svg}</svg>${name ? `<span>${t(name)}</span>` : ''}</b>`).join('');
    root.appendChild(el);
    const [a, b] = el.children; let finger = null;
    const set = k => { for (const e of [a, b]) { const v = e.dataset.k === k; if (v && !held[e.dataset.k]) feel('grab'); held[e.dataset.k] = v; e.classList.toggle('down', v); } };
    const at = e => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return e.clientX < (p.right + q.left) / 2 ? a.dataset.k : b.dataset.k; };
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (finger !== null || e.button) return; finger = e.pointerId; try { el.setPointerCapture(finger); } catch { /* */ } set(at(e)); });
    el.addEventListener('pointermove', e => { if (e.pointerId === finger) set(at(e)); });
    const up = e => { if (e.pointerId === finger) { finger = null; set(''); } };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
    return { el, free() { finger = null; set(''); } };
  }
  const left = pad('padL', [['left', '', '<path d="M15 4 7 12l8 8"/>', ''], ['right', '', '<path d="m9 4 8 8-8 8"/>', '']]);
  const right = pad('padR', [['brake', 'brk', '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 12h7"/>', 'Тормоз'], ['gas', 'gas', '<path d="M12 20V5M5.500 11 12 4.500l6.500 6.500"/>', 'Газ']]);
  const gasEl = right.el.lastChild, free = () => { left.free(); right.free(); keys.clear(); };
  const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' };
  addEventListener('keydown', e => { if (KEYS[e.code]) keys.add(KEYS[e.code]); });
  addEventListener('keyup', e => { if (KEYS[e.code]) keys.delete(KEYS[e.code]); });
  addEventListener('blur', free);
  return {
    // что нажато; зовём каждый кадр езды на машине
    read(dt, slow) {
      const gas = !!held.gas || keys.has('gas'), brake = !!held.brake || keys.has('brake');
      idle = gas || brake ? 0 : idle + dt; gasEl.classList.toggle('ask', !gas && (slow || idle > 2.5));
      return { gas: gas && !brake, brake, turn: (held.right ? 1 : 0) - (held.left ? 1 : 0) };
    },
    hold(k, v) { held[k] = v; },
    show(v) { const p = v && !!ride().road; if (p !== pads) { pads = p; left.el.classList.toggle('on', p); right.el.classList.toggle('on', p); free(); idle = 9; } if (v === on) return; on = v; box.classList.toggle('on', v); root.classList.toggle('driving', v); },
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
