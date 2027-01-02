// Китбаш машины игрока: набор деталей поверх кузова из потока. Накладки повторяют форму кузова —
// точки на нём сняты лучами заранее (SURF), в игре лучей нет.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyGloss } from './fleet.js';
import { CFG } from './config.js';
import { SURF } from './carkit-surf.js';

const TEAL = 0x18b6c2;
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const colored = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const dump = {};

// где у какой машины что стоит (метры; z вперёд, машина смотрит на +z)
const SIGNALS = false;   // поворотники на своей машине выключены (1.01.2027); true — вернуть
const FIT = {
  camry: { roof: [.54, -.72, 1.28], fin: -.86, sport: true, skirt: 1.72, skirtY: .2, side: [.3, .56, .9], glass: [.56, 1.06, .25], top: 1.335, head: [.68, .67, 2.12], tail: [.62, .83, -2.3], blink: [.82, .84, -2.16], sign: [.8, .02] },
  mini: { roof: [.44, -.86, 1.12], fin: -1.02, sport: false, skirt: 1.34, skirtY: .185, side: [.3, .5, .74], glass: [.5, .99, .36], top: 0, nose: true, head: [.6, .74, 1.8], tail: [.57, .8, -1.88], blink: [.7, .8, -1.8], sign: [.7, -.1] },
};
export function kitCar(inner, body, wheels, model = 'camry') {
  const F = FIT[model], tag = model === 'camry' ? '' : model + '_';
  const K = new THREE.Group(); inner.updateMatrixWorld(true);
  let ray = null;
  const probe = (name, i, o, d) => { name = tag + name;
    if (SURF[name]) { const p = SURF[name][i]; return p ? new THREE.Vector3(...p) : null; }
    ray ||= new THREE.Raycaster(); ray.set(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize());
    const p = ray.intersectObject(body, false)[0]?.point; (dump[name] ||= [])[i] = p ? p.toArray().map(v => +v.toFixed(3)) : 0; return p || null;
  };
  // накладка: сетка точек на кузове, приподнятая на lift; (u вправо, v вверх, если смотреть снаружи)
  function patch(name, nx, ny, from, dir, lift = .006) {
    const pos = [], uv = [], idx = []; let last = null; const D = new THREE.Vector3(...dir).normalize();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const o = from(i / nx, j / ny), p = probe(name, j * (nx + 1) + i, o, dir) || last || new THREE.Vector3(...o).addScaledVector(D, 2); last = p;
      pos.push(p.x - D.x * lift, p.y - D.y * lift, p.z - D.z * lift); uv.push(i / nx, j / ny);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; idx.push(a, b, c + 1, a, c + 1, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const add = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; K.add(o); return o; };
  const gloss = skyGloss(new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: .12, metalness: .1, alphaTest: .5 }));
  const solid = [], put = (g, hex, x = 0, y = 0, z = 0) => { g.translate(x, y, z); solid.push(colored(g, hex)); };

  // 1. панорамная крыша
  gloss.map = tex(256, 256, (c, w, h) => { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(3, 3, w - 6, h - 6, 44); c.fill(); });
  add(patch('roof', 8, 8, (u, v) => [F.roof[0] * (1 - 2 * u), 3, F.roof[1] + F.roof[2] * v], [0, -1, 0]), gloss);
  // 2. плавник антенны
  { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.2, 0); s.quadraticCurveTo(.08, .03, .02, .085); s.quadraticCurveTo(0, .06, 0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 1, curveSegments: 5 }); g.rotateY(-Math.PI / 2);
    const p = probe('fin', 0, [0, 3, F.fin], [0, -1, 0]); put(g, 0x14181d, .006, p.y - .012, p.z); }
  // 3. спойлер по кромке багажника (у хэтчбека свой, под крышей)
  if (F.sport) { const pos = [], idx = [], n = 14, xs = i => .74 - 1.48 * i / n;
    for (let i = 0; i <= n; i++) {
      const x = xs(i), e = probe('edge', i, [x, .875 - .04 * x * x, -4], [0, 0, 1]), z = e.z + .035, t = probe('deck', i, [x, 3, z + .05], [0, -1, 0]), k = Math.min(1, (1 - Math.abs(x) / .76) * 5) , y = t.y;
      pos.push(x, y + .004, z + .2, x, y + .012 + .045 * k, z - .035, x, y + .012 + .02 * k, z - .05, x, y - .03, z - .005);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); solid.push(colored(g, 0x11151a)); }
  // 4. юбки, диффузор с рёбрами, выхлоп
  for (const s of [-1, 1]) {
    const p = probe('skirt', s > 0 ? 1 : 0, [s * 3, .27, 0], [-s, 0, 0]);
    put(new THREE.BoxGeometry(.05, .075, F.skirt), 0x14181c, p.x + s * .004, F.skirtY, 0);
    if (!F.sport) continue;
    const e = probe('pipe', s > 0 ? 1 : 0, [s * .5, .33, -4], [0, 0, 1]);
    const pipe = new THREE.CylinderGeometry(.047, .047, .16, 16, 1, true); pipe.rotateX(Math.PI / 2); pipe.scale(1.35, .9, 1); put(pipe, 0xc6ccd1, s * .5, .275, e.z + .045);
    const hole = new THREE.CircleGeometry(.041, 16); hole.rotateY(Math.PI); hole.scale(1.35, .9, 1); put(hole, 0x050608, s * .5, .275, e.z - .015);
    const lip = new THREE.TorusGeometry(.046, .006, 6, 18); lip.scale(1.35, .9, 1); put(lip, 0xe2e6e9, s * .5, .275, e.z - .035);
  }
  if (F.sport) { const g = patch('diff', 12, 2, (u, v) => [.6 - 1.2 * u, .19 + .17 * v, -4], [0, 0, 1], .014); solid.push(colored(g, 0x101317)); }
  if (F.sport) { const e = probe('mid', 0, [0, .3, -4], [0, 0, 1]); for (const x of [-.27, -.09, .09, .27]) put(new THREE.BoxGeometry(.014, .11, .1), 0x1d2228, x, .245, e.z - .012); }

  // простой городской передок: узкая прорезь между фарами, знак доставки и воздухозаборник снизу
  if (F.nose) {
    gloss.map.needsUpdate = true;
    add(patch('slot', 12, 2, (u, v) => [-.4 + .8 * u, .62 + .065 * v, 4], [0, 0, -1], .008), skyGloss(new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: .15, side: THREE.DoubleSide })));
    if (CFG.branded) add(patch('badge', 4, 4, (u, v) => [-.075 + .15 * u, .58 + .15 * v, 4], [0, 0, -1], .016), new THREE.MeshStandardMaterial({ transparent: true, roughness: .3, side: THREE.DoubleSide, map: tex(128, 128, c => { c.fillStyle = '#18b6c2'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); parcel(c, 64, 64, 34, '#ffffff', '#0f97a4'); }) }), 1);
  }
  // 5. колёса: шина с боковиной, полированный обод, пять двойных спиц, диск; суппорт не вращается
  const R = {}; let tyre = null;
  for (const w of wheels) {
    w.geometry.computeBoundingBox(); const b = w.geometry.boundingBox, r = (b.max.y - b.min.y) / 2, half = (b.max.x - b.min.x) / 2, side = Math.sign(w.position.x) || 1;
    R[side] ||= wheelGeo(r, half, side);
    tyre ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35 });
    w.geometry = R[side]; w.material = tyre; w.castShadow = false;
    const at = new THREE.Vector3().setFromMatrixPosition(w.matrixWorld), cal = new THREE.TorusGeometry(r * .47, .028, 6, 6, .95); cal.rotateY(Math.PI / 2); cal.rotateX(side > 0 ? 2.5 : 2.5); cal.scale(1.6, 1, 1);
    put(cal, TEAL, at.x + side * half * .28, at.y, at.z);
  }
  const trim = skyGloss(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .25, side: THREE.DoubleSide }));
  const shell = add(mergeGeometries(solid.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; })), trim); shell.castShadow = true;

  // 6. наклейка на двери: бирюзовая волна, шаңырақ и надпись
  const wrap = new THREE.MeshStandardMaterial({ map: tex(1024, 320, livery), transparent: true, depthWrite: false, roughness: .35, polygonOffset: true, polygonOffsetFactor: -2 });
  if (CFG.branded) add(patch('left', 20, 5, (u, v) => [3, F.side[0] + F.side[1] * v, F.side[2] * (1 - 2 * u)], [-1, 0, 0], .005), wrap, 1);
  if (CFG.branded) add(patch('right', 20, 5, (u, v) => [-3, F.side[0] + F.side[1] * v, F.side[2] * (2 * u - 1)], [1, 0, 0], .005), wrap, 1);
  // 7. заднее стекло: кант и нити обогрева
  add(patch('glass', 10, 5, (u, v) => [F.glass[0] * (1 - 2 * u), F.glass[1] + F.glass[2] * v, -4], [0, 0, 1], .014), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(512, 256, (c, w, h) => {
    const q = c.createLinearGradient(0, 0, 0, 60); q.addColorStop(0, 'rgba(4,6,8,.9)'); q.addColorStop(1, 'rgba(4,6,8,0)'); c.fillStyle = q; c.fillRect(0, 0, w, 60);
    c.fillStyle = 'rgba(150,92,60,.42)'; for (let i = 0; i < 10; i++) c.fillRect(26, 52 + i * 19, w - 52, 2); c.fillRect(24, 50, 5, 178); c.fillRect(w - 29, 50, 5, 178);
  }) }), 1);
  // 8. огни: полоса между фонарями, стоп-сигнал под крышей, свечение ламп, поворотники
  const bar = new THREE.MeshStandardMaterial({ color: 0xc3121a, emissive: 0xff0804, roughness: .2, side: THREE.DoubleSide });
  if (F.sport) { const line = (y0, y1, off) => { const pos = [], idx = [], n = 10; for (let i = 0; i <= n; i++) { const x = .47 - .94 * i / n, z = probe('bar', i, [x, .862 - .02 * Math.abs(x), -4], [0, 0, 1]).z - off, d = -.055 * x * x; pos.push(x, y0 + d, z, x, y1 + d, z); if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    add(line(.812, .85, .021), new THREE.MeshStandardMaterial({ color: 0x0a0d11, roughness: .25, side: THREE.DoubleSide })); add(line(.822, .84, .025), bar); }
  const top = add(new THREE.BoxGeometry(.3, .016, .012), new THREE.MeshBasicMaterial({ color: 0x5a0a0a }));
  top.visible = !!F.top; if (F.top) { const p = probe('top', 0, [0, F.top, -4], [0, 0, 1]); top.position.set(0, F.top, p.z - .012); }
  const halo = tex(64, 64, (c, w) => { const q = c.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.42)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, w, w); });
  const glow = (hex, x, y, w, h, z = -2.3) => { const m = new THREE.MeshBasicMaterial({ map: halo, color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); const g = new THREE.PlaneGeometry(w, h); if (z < 0) g.rotateY(Math.PI); const o = add(g, m, 3); o.position.set(x, y, z); return m; };
  const heads = [1, -1].map(s => glow(0xfff2d8, s * F.head[0], F.head[1], .75, .5, F.head[2]));
  const tails = [1, -1].map(s => glow(0xff2010, s * F.tail[0], F.tail[1], F.sport ? .8 : .66, F.sport ? .5 : .46, F.tail[2])), blink = { 1: glow(0xffa51e, F.blink[0], F.blink[1], .42, .36, F.blink[2]), '-1': glow(0xffa51e, -F.blink[0], F.blink[1], .42, .36, F.blink[2]) };
  // 9. светящийся короб доставки на крыше
  const face = tex(512, 128, sign), box = new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: .25, roughness: .4 });
  const caps = new THREE.MeshStandardMaterial({ color: 0x0f8f9b, roughness: .4 }), base = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: .5 });
  if (CFG.branded) {
  const p = probe('sign', 0, [0, 3, F.sign[1]], [0, -1, 0]), lamp = add(new THREE.BoxGeometry(F.sign[0], .19, .17), [caps, caps, caps, caps, box, box]); lamp.position.set(0, p.y + .135, F.sign[1]); lamp.castShadow = true;
  add(new THREE.BoxGeometry(F.sign[0] - .1, .05, .14), base).position.set(0, p.y + .02, F.sign[1]);
  }

  let brakeK = 0, blinkT = 0, turn = 0;
  function update(dt, night, brake, wheel) {
    brakeK += ((brake ? 1 : 0) - brakeK) * (1 - Math.exp(-dt * (brake ? 24 : 7)));
    bar.emissiveIntensity = (night ? .95 : .4) + 1.5 * brakeK; top.material.color.setRGB(.3 + .7 * brakeK, .03 + .03 * brakeK, .03);
    for (const m of tails) m.opacity = (night ? .42 : .05) + .55 * brakeK;
    for (const m of heads) { m.opacity = night ? .85 : 0; }
    if (Math.abs(wheel) > .42) turn = Math.sign(wheel); else if (Math.abs(wheel) < .12) turn = 0;
    blinkT = turn ? (blinkT + dt) % .62 : 0;
    for (const s of [1, -1]) blink[s].opacity = SIGNALS && turn === -s && blinkT < .34 ? .95 : 0;    // кузов развёрнут: +x модели — левый борт
    box.emissiveIntensity = night ? .95 : .3;
  }
  update(0, false, false, 0);
  return { group: K, update };
}

// style: n — сколько спиц, lean — наклон, thin — ширина, face/ring — цвет, dark — всё чёрное
export function wheelGeo(r, half, side, style = {}) {
  const shine = style.dark ? 0x17191c : style.face || 0xb7bdc3, hoop = style.dark ? 0x202327 : style.ring || 0xc9ced3;
  const parts = [], out = (g, hex) => parts.push(colored(g, hex));
  // шина: профиль вокруг оси X
  const ri = r * .735, h = half, pts = [[ri, -h * .86], [r * .9, -h], [r * .975, -h * .86], [r, -h * .6], [r, h * .6], [r * .975, h * .86], [r * .9, h], [ri, h * .86]].map(([a, b]) => new THREE.Vector2(a, b));
  const lay = g => { g.rotateZ(-Math.PI / 2); return g; };                              // ось Y → X
  out(lay(new THREE.LatheGeometry(pts, 36)), 0x17181b);
  out(lay(new THREE.CylinderGeometry(ri, ri * .96, h * 1.7, 30, 1, true).scale(1, 1, 1)), 0x2a2e33);
  out(turnIn(lay(new THREE.CylinderGeometry(ri * .99, ri * .95, h * 1.7, 30, 1, true))), 0x1b1e22);
  const x = side * h * .84;
  const ring = new THREE.TorusGeometry(ri * .965, r * .028, 6, 36); ring.rotateY(Math.PI / 2); ring.translate(x, 0, 0); out(ring, hoop);
  const disc = lay(new THREE.CylinderGeometry(r * .5, r * .5, .02, 26)); disc.translate(side * h * .1, 0, 0); out(disc, 0x565c62);
  const back = lay(new THREE.CylinderGeometry(ri, ri, .01, 26)); back.translate(-side * h * .35, 0, 0); out(back, 0x0b0c0e);
  if (style.n) for (let i = 0; i < style.n; i++) {
    const S = new THREE.Shape(), a = style.lean * ri, k = r * .034 * style.thin, e = 1 + style.lean; S.moveTo(-k * .7, r * .1); S.lineTo(k * .7, r * .1); S.quadraticCurveTo(k + a * .2, ri * .55, a + k * e, Math.sqrt(ri * ri * .94 - a * a)); S.lineTo(a - k * e, Math.sqrt(ri * ri * .94 - a * a)); S.quadraticCurveTo(-k + a * .2, ri * .55, -k * .7, r * .1);
    for (const [d, hex] of [[.034, 0x23272c], [.003, shine]]) { const g = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: false, curveSegments: 4 }); g.rotateY(side * Math.PI / 2); g.translate(x - side * (d < .01 ? .001 : .036), 0, 0); g.rotateX(i * Math.PI * 2 / style.n); out(g, hex); }
  }
  else for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const S = new THREE.Shape(); const a0 = s * r * .035, a1 = s * r * .2; S.moveTo(a0 - r * .03, r * .1); S.lineTo(a0 + r * .03, r * .1); S.lineTo(a1 + r * .038, ri * .97); S.lineTo(a1 - r * .038, ri * .97);
    for (const [d, w, hex] of [[.035, 1, 0x2b3036], [.004, .55, shine]]) {
      const g = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: false }); if (w < 1) { g.translate(-(a0 + a1) / 2, 0, 0); g.scale(w, 1, 1); g.translate((a0 + a1) / 2, 0, 0); }
      g.rotateY(side * Math.PI / 2); g.translate(side > 0 ? x - (w < 1 ? .001 : .036) : x + (w < 1 ? .001 : .036), 0, 0); g.rotateX(i * Math.PI * .4); out(g, hex);
    }
  }
  const hub = lay(new THREE.CylinderGeometry(r * .13, r * .15, .03, 16)); hub.translate(x, 0, 0); out(hub, 0x2b3036);
  const cap = lay(new THREE.CylinderGeometry(r * .075, r * .075, .034, 14)); cap.translate(x, 0, 0); out(cap, TEAL);
  return mergeGeometries(parts);
}
// грани внутрь: видна изнанка цилиндра
const turnIn = g => { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } const m = g.attributes.normal; for (let i = 0; i < m.count; i++) m.setXYZ(i, -m.getX(i), -m.getY(i), -m.getZ(i)); return g; };

function parcel(c, x, y, s, a, b) { c.fillStyle = a; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y - s * .5); c.lineTo(x + s, y + s * .5); c.lineTo(x, y + s); c.lineTo(x - s, y + s * .5); c.lineTo(x - s, y - s * .5); c.fill(); c.strokeStyle = b; c.lineWidth = s * .13; c.beginPath(); c.moveTo(x - s, y - s * .5); c.lineTo(x, y); c.lineTo(x + s, y - s * .5); c.moveTo(x, y); c.lineTo(x, y + s); c.stroke(); }
function livery(c, w, h) {
  c.fillStyle = '#18b6c2'; c.beginPath(); c.moveTo(0, h * .97); c.bezierCurveTo(w * .25, h * .97, w * .42, h * .9, w * .62, h * .62); c.bezierCurveTo(w * .75, h * .44, w * .88, h * .36, w, h * .34); c.lineTo(w, h * .97); c.fill();
  c.fillStyle = '#ffc62e'; c.beginPath(); c.moveTo(w * .3, h * .9); c.bezierCurveTo(w * .46, h * .84, w * .54, h * .68, w * .64, h * .54); c.bezierCurveTo(w * .76, h * .38, w * .88, h * .3, w, h * .28); c.lineTo(w, h * .32); c.bezierCurveTo(w * .88, h * .34, w * .76, h * .43, w * .64, h * .59); c.bezierCurveTo(w * .54, h * .73, w * .46, h * .87, w * .3, h * .9); c.fill();
  // ою: ряд завитков по волне
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 5; for (let i = 0; i < 4; i++) { const x = w * .7 + i * 76, y = h * .8; c.beginPath(); c.arc(x - 13, y, 12, 0, 4.6); c.stroke(); c.beginPath(); c.arc(x + 13, y, 12, Math.PI, Math.PI - 4.6, true); c.stroke(); }
  parcel(c, w * .085, h * .47, 40, '#18b6c2', '#ffffff');
  c.fillStyle = '#122033'; c.font = 'italic 800 56px sans-serif'; c.textBaseline = 'middle'; c.fillText('ASTANA', w * .14, h * .38); c.fillStyle = '#0f8f9b'; c.fillText('RUSH', w * .14, h * .59);
}
function sign(c, w, h) {
  const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1cc3d0'); q.addColorStop(1, '#0f97a4'); c.fillStyle = q; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ffffffcc'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); parcel(c, 62, h / 2, 32, '#ffffff', '#0f97a4');
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = 'italic 800 50px sans-serif'; c.fillText('ASTANA RUSH', w * .59, h * .53, w * .74);
}
