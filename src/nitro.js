// Нитро: баллон копится за обгоны впритирку, занос и просто обгоны; нажал кнопку — рывок, пока не кончится или не нажал ещё раз.
import * as THREE from 'three';
import { ride } from './rides.js';
import { tunnelLamp } from './bend.js';
import { feel } from './feel.js';
import { t } from './i18n.js';

const START = .5, BURN = .27, LEAST = .12;                  // запас на старте, расход в секунду, меньше этого не включается
const css = `
#nos {position:absolute;z-index:2;display:none;left:max(20px,calc(env(safe-area-inset-left,0px) + 8px));bottom:calc(150px + env(safe-area-inset-bottom,0px));width:82px;height:82px;border:0;padding:0;border-radius:50%;background:none;color:#fff;touch-action:none;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent;--k:0}
#nos.on {display:block} #nos::before {content:'';position:absolute;inset:-12px}
#nos i {position:absolute;inset:0;border-radius:50%;background:conic-gradient(#35c8ff calc(var(--k)*360deg),#ffffff33 0);-webkit-mask:radial-gradient(closest-side,#0000 calc(100% - 9px),#000 calc(100% - 8px));mask:radial-gradient(closest-side,#0000 calc(100% - 9px),#000 calc(100% - 8px))}
#nos b {position:absolute;inset:11px;border-radius:50%;display:grid;place-content:center;justify-items:center;background:#0b2036c4;font:900 19px/1 system-ui,sans-serif;letter-spacing:.3px;transition:transform .08s,background .15s;opacity:.55}
#nos b small {font:800 9px/1 system-ui,sans-serif;letter-spacing:.8px;margin-top:4px;opacity:.85} #nos sub {font-size:12px;line-height:0;vertical-align:-3px}
#nos.ready b {opacity:1;background:#0d5f8fe0} #nos.full b {background:#0a8fd6;box-shadow:0 0 18px #35c8ffcc}
#nos.fire b {opacity:1;background:#35c8ff;color:#06243a;transform:scale(.93);box-shadow:0 0 26px #35c8ff} #nos.plus i {animation:nosPlus .35s} @keyframes nosPlus {40% {transform:scale(1.12);filter:brightness(1.5)}}
#game.wide #nos {left:max(28px,calc(env(safe-area-inset-left,0px) + 8px));bottom:calc(138px + env(safe-area-inset-bottom,0px))}
#pause:not([hidden])~#nos {display:none}
#nosEdge {position:absolute;inset:0;z-index:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 46%,#0000 46%,#1aa7ff2e 76%,#0b6fd68c 100%)}
@media (prefers-reduced-motion:reduce) {#nos.plus i {animation:none}}`;

function flameMap() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'), img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const v = y / 255, w = .16 + .3 * Math.sin(Math.min(1, v * 2.6) * 1.57) * (1 - v * .85), q = Math.max(0, 1 - Math.abs(x / 63 - .5) / w), a = q * q * (3 - 2 * q) * (1 - v) ** 1.15, core = Math.max(0, q - .35) * 1.5 * Math.max(0, 1 - v * 2.1), i = (y * 64 + x) * 4;
    img.data[i] = 255 * Math.min(1, a * (.16 + .5 * v) + core); img.data[i + 1] = 255 * Math.min(1, a * .55 + core); img.data[i + 2] = 255 * Math.min(1, a * 1.25 + core); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; return q;
}

export function createNitro(scene, root, { audio }) {
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const edge = document.createElement('div'); edge.id = 'nosEdge'; const el = document.createElement('button'); el.id = 'nos'; el.type = 'button'; el.innerHTML = '<i></i><b><span>N<sub>2</sub>O</span><small></small></b>'; root.append(edge, el);
  let tank = START, fire = false, k = 0, shown = '', drawn = -1, seen = false, edgeK = -1, time = 0;
  // пламя: скрещённые листы из двух труб, светится и в туннеле
  const flames = new THREE.Group(), blade = new THREE.PlaneGeometry(.5, 1, 1, 6); blade.rotateX(-Math.PI / 2); blade.translate(0, 0, .5);
  const fm = tunnelLamp(new THREE.MeshBasicMaterial({ map: flameMap(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  const jets = [-1, 1].map((e) => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(blade, fm); o.rotation.z = i * Math.PI / 3; o.frustumCulled = false; g.add(o); } g.position.x = e * .46; flames.add(g); return g; });
  flames.visible = false; flames.name = 'Nitro'; flames.traverse((o) => { o.renderOrder = 3; }); scene.add(flames);

  function stop() { fire = false; }
  function press() { if (!seen) return; if (fire) { stop(); feel('slip'); return; } if (tank < LEAST) { feel('slip'); return; } fire = true; feel('curb'); audio.nitro(); }
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!e.button) press(); });
  for (const n of ['pointermove', 'pointerup', 'pointercancel', 'click']) el.addEventListener(n, (e) => e.stopPropagation());
  addEventListener('keydown', (e) => { if (seen && !e.repeat && (e.code === 'KeyN' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.target.closest?.('input,textarea')) press(); });
  return {
    get k() { return k; }, get tank() { return tank; }, set tank(v) { tank = v; }, get on() { return fire; }, press, stop,
    gain(v) { const was = tank; tank = Math.min(1, tank + (fire ? v * .4 : v)); if (v >= .1 && tank > was && !fire) { el.classList.remove('plus'); void el.offsetWidth; el.classList.add('plus'); } },
    reset() { tank = START; fire = false; k = 0; },
    // сколько м/с едем с нитро: рывок заметен и на восьмидесяти, но не бесконечен
    speed(v) { return k ? Math.max(v, Math.min(v * (1 + .32 * k) + 7 * k * Math.min(1, v / 10), ride().speed * 115 * 1.25 / 3.6)) : v; },
    step(dt, st, speed, braking) {
      if (fire && (braking || tank <= 0)) stop();
      if (fire) tank = Math.max(0, tank - BURN * dt); else tank = Math.min(1, tank + dt * (.01 + ((st.slip || 0) > .3 && speed > 8 && !st.scrape ? .16 : 0)));
      k += ((fire ? 1 : 0) - k) * (1 - Math.exp(-dt * (fire ? 5 : braking ? 7 : 1.9))); if (k < .004 && !fire) k = 0;
    },
    show(on, st, dt) {
      time += dt; if (on !== seen) { seen = on; el.classList.toggle('on', on); if (!on) { stop(); } el.querySelector('small').textContent = t('НИТРО'); el.setAttribute('aria-label', t('НИТРО')); }
      if (!on && k) k = Math.max(0, k - dt * 3);
      const q = Math.round(tank * 100) / 100; if (q !== drawn) { drawn = q; el.style.setProperty('--k', q); }
      const state = fire ? 'fire' : tank >= .995 ? 'ready full' : tank >= LEAST ? 'ready' : ''; if (state !== shown) { shown = state; for (const n of ['fire', 'full', 'ready']) el.classList.toggle(n, state.includes(n)); }
      const e = Math.round(k * 20) / 20; if (e !== edgeK) { edgeK = e; edge.style.opacity = e; }
      flames.visible = k > .05 && (fire || k > .45); if (!flames.visible) return;
      const back = ride().back - .05, psi = st.psi || 0; flames.position.set(st.x - Math.sin(psi) * back, (st.ground || 0) + .3, Math.cos(psi) * back); flames.rotation.y = -psi;
      jets.forEach((g, i) => { const f = .82 + .18 * Math.sin(time * 61 + i * 2) + .12 * Math.sin(time * 97 + i), s = fire ? 1 : (k - .45) * 1.4; g.scale.set(.8 + .3 * f, .8 + .3 * f, Math.max(.05, (1.15 + .75 * k) * f * s)); });
    },
  };
}
