// Степь за городом: трасса без домов и тротуаров, ковыль, столбы с проводами, сопки на горизонте,
// АЗС, стоянка с фурами, юрта с лошадьми и ветряки. Сюда сворачивают на развилке (fork.js), обратно — тоже через неё.
import { setOpenSky } from './lighting.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG, avenue } from './config.js';
import { straight, wildOnly, WILD, PADS, heading } from './bend.js';
import { makeFleetCar } from './fleet.js';
import { t } from './i18n.js';

const TILE = 120, TILES = 3, R = CFG.roadHalf, L = avenue.left, rnd = (a, b) => a + Math.random() * (b - a);
const seeded = (s) => () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) >>> 8) / 16777216;

// ---------- простые детали одного цвета, потом всё одним мешем ----------
function kit() {
  const list = [], tint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const api = {
    add(g, hex, x = 0, y = 0, z = 0, ry = 0) { if (ry) g.rotateY(ry); g.translate(x, y, z); list.push(tint(g, hex)); return api; },
    box: (w, h, d, hex, x, y, z, ry) => api.add(new THREE.BoxGeometry(w, h, d), hex, x, y, z, ry),
    cyl: (r, h, hex, x, y, z, r2 = r, n = 10) => api.add(new THREE.CylinderGeometry(r2, r, h, n), hex, x, y, z),
    wheel: (r, w, hex, x, y, z) => { const g = new THREE.CylinderGeometry(r, r, w, 14); g.rotateZ(Math.PI / 2); return api.add(g, hex, x, y, z); },
    geo: () => mergeGeometries(list),
  };
  return api;
}
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; return q; }

export function createSteppe(scene, { world, lighting }) {
  const root = new THREE.Group(); root.name = 'Steppe'; root.visible = false; scene.add(root);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), glow = [];
  const sign = (tex, k = .25) => { const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: k, roughness: .6 }); m.userData.k = k; glow.push(m); return m; };
  const mesh = (g, m, parent, shadow = false) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
  const plane = (w, h, m, parent, x, y, z, ry = 0) => { const o = mesh(new THREE.PlaneGeometry(w, h), m, parent); o.position.set(x, y, z); o.rotation.y = ry; return o; };

  // ---------- то, что повторяется вдоль трассы ----------
  const wildPaint = wildOnly(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })), strawM = wildOnly(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  const gravelT = canvas(256, 256, (g) => { g.fillStyle = '#a89c86'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 5200; i++) { const v = 120 + Math.random() * 100 | 0; g.fillStyle = `rgba(${v},${v - 8},${v - 24},.75)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } });
  gravelT.wrapS = gravelT.wrapT = THREE.RepeatWrapping; const gravel = wildOnly(new THREE.MeshStandardMaterial({ map: gravelT, roughness: 1 }));
  function tuft() {                                          // пучок ковыля: несколько тонких наклонённых стеблей
    const pos = [], col = [], r = seeded(7), low = new THREE.Color(0x7d6b35), tip = new THREE.Color(0xe7d79b);
    for (let i = 0; i < 15; i++) { const a = i * 2.4, l = .32 + r() * .42, dx = Math.cos(a) * (.08 + r() * .16), dz = Math.sin(a) * (.08 + r() * .16), w = .014; pos.push(-Math.sin(a) * w + dx * .2, 0, Math.cos(a) * w + dz * .2, Math.sin(a) * w + dx * .2, 0, -Math.cos(a) * w + dz * .2, dx * (1 + l), l, dz * (1 + l)); col.push(...low.toArray(), ...low.toArray(), ...tip.toArray()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(45).fill([0, 1, 0]).flat(), 3)); return g;
  }
  const shrub = (() => { const k = kit(); for (const [x, y, z, s] of [[0, .22, 0, .42], [.34, .16, .1, .3], [-.28, .15, -.16, .3]]) { const g = new THREE.IcosahedronGeometry(s, 0); g.scale(1, .7, 1); k.add(g, 0x7f8453, x, y, z); } return k.geo(); })();
  const stone = (() => { const g = new THREE.DodecahedronGeometry(.4, 0); g.scale(1.3, .6, 1); return kit().add(g, 0x9a9184, 0, .12, 0).geo(); })();
  const poles = (() => {                                     // деревянная линия слева, столбики по обочинам
    const k = kit();
    for (let z = -20; z > -TILE; z -= 40) { k.cyl(.15, 9, 0x6b5842, -25, 4.5, z, .1, 7); k.box(2.3, .14, .14, 0x6b5842, -25, 8.3, z); for (const x of [-1, 0, 1]) { k.cyl(.05, .22, 0xdfe7ea, -25 + x, 8.5, z, .05, 6); k.box(.03, .03, 40, 0x2c2f33, -25 + x, 8.6, z); } }
    for (let z = -10; z > -TILE; z -= 20) for (const x of [R + 3.3, L - 3.3]) { k.box(.13, .95, .07, 0xf2f2ee, x, .47, z); k.box(.135, .16, .075, 0x17191c, x, .78, z); k.box(.07, .06, .09, 0xe2461f, x, .78, z); }
    return k.geo();
  })();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), tuftG = tuft(), tiles = [];
  for (let i = 0; i < TILES; i++) {
    const g = new THREE.Group(), r = seeded(31 + i * 17), many = (geo, m, n, near, far, s0, s1) => { const I = new THREE.InstancedMesh(geo, m, n); for (let j = 0; j < n; j++) { const side = r() < .5 ? -1 : 1, off = near + (far - near) * r() ** 1.7, s = s0 + (s1 - s0) * r(); I.setMatrixAt(j, m4.compose(v.set(side > 0 ? R + off : L - off, 0, -r() * TILE), q.setFromAxisAngle(up, r() * 6.3), sc.setScalar(s))); } I.frustumCulled = false; g.add(I); return I; };
    many(tuftG, strawM, 620, 3.4, 42, .8, 1.6); many(shrub, wildPaint, 46, 5, 60, .7, 1.7); many(stone, wildPaint, 16, 6, 60, .6, 1.8);
    mesh(poles, wildPaint, g); for (const x of [R + 1.6, L - 1.6]) { const o = mesh(new THREE.PlaneGeometry(3.2, TILE, 1, 24), gravel, g), uv = o.geometry.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 1.4, uv.getY(j) * TILE / 2.5); o.rotation.x = -Math.PI / 2; o.position.set(x, .006, -TILE / 2); }
    g.traverse((o) => { o.userData.cut = o.isInstancedMesh || o.geometry === poles ? undefined : true; }); root.add(g); tiles.push(g);
  }
  // дорога дальше обычной видимости: в степи её конец ничем не закрыт
  const farRoad = mesh(new THREE.PlaneGeometry(R - L, 660, 1, 66), wildOnly(new THREE.MeshStandardMaterial({ color: 0x77797a, roughness: 1 })), root); farRoad.rotation.x = -Math.PI / 2; farRoad.position.set(avenue.center, -.012, -CFG.viewDistance + 6 - 330); farRoad.userData.cut = true; farRoad.frustumCulled = false;
  // сопки на горизонте
  const hills = new THREE.Group(); root.add(hills); const hillM = [];
  for (const [rad, h, hex, s] of [[620, 30, 0xb9b08f, 3], [520, 17, 0xb3a06a, 9]]) { const r = seeded(s), pos = [], idx = [], N = 90, hs = Array.from({ length: 14 }, () => .25 + r() * .75); for (let i = 0; i <= N; i++) { const a = -Math.PI * .62 + Math.PI * 1.24 * i / N, p = i / N * 12, k = p | 0, f = p - k, y = h * (hs[k] + (hs[k + 1] - hs[k]) * f * f * (3 - 2 * f)); pos.push(Math.sin(a) * rad, -3, -Math.cos(a) * rad, Math.sin(a) * rad, y, -Math.cos(a) * rad); if (i) { const b = i * 2; idx.push(b - 2, b, b + 1, b - 2, b + 1, b - 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = straight(new THREE.MeshBasicMaterial({ color: hex, fog: false, side: THREE.DoubleSide })); m.userData.hex = new THREE.Color(hex); hillM.push(m); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.cut = true; o.renderOrder = -60; hills.add(o); }

  // ---------- места ----------
  const pad = new THREE.MeshStandardMaterial({ color: 0x66686b, roughness: .95, polygonOffset: true, polygonOffsetFactor: -1 }), glassM = new THREE.MeshStandardMaterial({ color: 0x9fd2e6, emissive: 0xffe2a8, emissiveIntensity: .1, roughness: .2 }); glassM.userData.k = .1; glow.push(glassM);
  const ground = (w, d, parent, x, z) => { const o = mesh(new THREE.PlaneGeometry(w, d, 4, Math.ceil(d / 5)), pad, parent); o.rotation.x = -Math.PI / 2; o.position.set(x, .018, z); };
  const park = (parent, key, x, z, ry) => { const c = makeFleetCar(key); if (!c) return; if (c.userData.fleet.far) c.userData.fleet.far.visible = false; c.position.set(x, 0, z); c.rotation.y = ry; parent.add(c); };
  // ночью: свет под навесом и на площадке
  const lampsM = new THREE.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false }), lit = [];
  const poolM = new THREE.MeshBasicMaterial({ map: canvas(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, 'rgb(150,136,108)'); q.addColorStop(.55, 'rgb(70,62,46)'); q.addColorStop(1, 'rgb(0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  function shine(g, x, z, w, l) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l, 6, 6), poolM); o.rotation.x = -Math.PI / 2; o.position.set(x, .06, z); g.add(o); lit.push(o); o.visible = night; }
  function lamp(g, x, y, z, w, l) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, .06, l), lampsM); o.position.set(x, y, z); g.add(o); lit.push(o); o.visible = night; }
  function station(brand, hue) {
    const g = new THREE.Group(), k = kit(), css = '#' + hue.toString(16).padStart(6, '0'); ground(30, 52, g, R + 15, 0);
    for (const x of [14.5, 21.5]) for (const z of [-6, 6]) k.cyl(.2, 5, 0xe8ebec, x, 2.5, z);
    k.box(12, .75, 19, 0xf4f6f6, 18, 5.35, 0).box(12.1, .3, 19.1, hue, 18, 5.25, 0);
    for (const x of [15.6, 20.4]) for (const z of [-4.2, 4.2]) { k.box(1.2, .2, 3, 0xd9d6cb, x, .1, z).box(.75, 1.75, 1.15, 0xf2f4f4, x, 1.05, z).box(.77, .45, 1.17, hue, x, 1.72, z).box(.79, .34, .7, 0x1c2227, x, 1.33, z); for (const e of [-.42, .42]) k.box(.06, .7, .06, 0x17191b, x + e, .95, z + .35); }
    k.box(7, 3.9, 17, 0xeceae4, 31, 1.95, 0).box(7.3, .5, 17.3, hue, 31, 4, 0).box(1.4, .15, 15, 0xd5d3cb, 26.9, 3.2, 0);
    k.box(.34, 7.4, .34, 0xc9cdd0, 7.2, 3.7, 22).box(.34, 7.4, .34, 0xc9cdd0, 9.2, 3.7, 22);
    k.cyl(.35, .9, 0x2f7d4e, 25.6, .45, 6.4).box(1.1, 1.5, .8, 0xc23a2e, 25.8, .75, -6.4);
    mesh(k.geo(), paint, g, true); plane(13, 2.3, glassM, g, 27.47, 1.6, 0, -Math.PI / 2);
    const fascia = sign(canvas(512, 64, (c, w, h) => { c.fillStyle = css; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 46px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(brand, w / 2, h / 2 + 3); }), .5);
    plane(8, 1, fascia, g, 18, 5.32, 9.62); plane(10, 1, fascia, g, 11.94, 5.32, 0, -Math.PI / 2); plane(9, 1, fascia, g, 27.3, 3.95, 0, -Math.PI / 2);
    const total = sign(canvas(256, 512, (c, w, h) => { c.fillStyle = css; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 50px Arial, sans-serif'; c.fillText(brand, w / 2, 62, w - 24); c.font = '800 36px Arial, sans-serif'; c.fillText('АЗС · ЖҚС', w / 2, 120); ['АИ-92', 'АИ-95', 'ДТ', 'ГАЗ'].forEach((n, i) => { c.fillStyle = '#10161b'; c.fillRect(14, 160 + i * 86, w - 28, 74); c.fillStyle = '#fff'; c.font = '800 42px Arial, sans-serif'; c.textAlign = 'left'; c.fillText(n, 26, 198 + i * 86); c.fillStyle = '#7dff9a'; c.textAlign = 'right'; c.fillText('●', w - 30, 198 + i * 86); c.textAlign = 'center'; }); }), .55);
    plane(2.6, 5.2, total, g, 8.2, 4.9, 22.2);
    shine(g, 18, 0, 29, 40); for (const x of [15, 21]) for (const z of [-5, 0, 5]) lamp(g, x, 5.08, z, .7, 2);
    park(g, 'cobalt', 13.4, 3.6, Math.PI); park(g, 'tucson', 22.7, -4, Math.PI); park(g, 'camry', 25, -12, -Math.PI / 2); return g;
  }
  function truckStop() {
    const g = new THREE.Group(), k = kit(), lorries = []; ground(32, 64, g, R + 16, 0);
    const big = (x, z, cab, box, ry) => { const p = kit(); p.box(2.5, 2.75, 11.6, box, 0, 2.55, 1.6).box(2.52, .28, 11.62, 0xd7dadc, 0, 1.25, 1.6).box(2.2, .3, 15.4, 0x22262a, 0, .95, 0).box(2.45, 2.5, 2.4, cab, 0, 2.05, -6.2).box(2.3, .55, 1.6, cab, 0, 3.5, -5.8).box(2.2, .95, .06, 0x24323d, 0, 2.55, -7.42).box(2.47, .7, 1, 0x24323d, 0, 2.5, -6.6).box(2.4, .55, .12, 0x2b2f33, 0, 1.05, -7.42); for (const wz of [-6.1, -3.6, 4.2, 5.5, 6.8]) for (const s of [-1, 1]) p.wheel(.5, .36, 0x17181a, s * 1.07, .5, wz).wheel(.24, .38, 0xaeb4b8, s * 1.07, .5, wz); const o = p.geo(); o.rotateY(ry); o.translate(x, 0, z); lorries.push(o); };
    big(11.5, 15, 0xc8281f, 0xf1f2f0, .5); big(17.5, 15, 0x1f5fae, 0xdfe3e6, .5); big(23.5, 15, 0xf2c12e, 0x2c6fae, .5); big(14, -17, 0xeef0f0, 0x3c8d57, .5);
    k.box(7, 3.5, 16, 0xe7d8b8, 31, 1.75, -14).box(7.8, .35, 16.8, 0x9c3b2a, 31, 3.65, -14).box(2.2, .12, 13, 0x9c3b2a, 26.6, 2.9, -14); for (const z of [-19.5, -8.5]) k.cyl(.07, 2.9, 0x6b4a33, 25.7, 1.45, z);
    for (const z of [-18, -14.5, -11]) { k.box(.8, .08, 1.7, 0x8a5c3a, 24.2, .76, z).box(.34, .06, 1.7, 0x8a5c3a, 23.4, .46, z).box(.34, .06, 1.7, 0x8a5c3a, 25, .46, z).box(.1, .76, 1, 0x55595c, 24.2, .38, z); }
    k.cyl(.07, 3.4, 0x9aa0a5, 7.1, 1.7, 29); mesh(k.geo(), paint, g, true); mesh(mergeGeometries(lorries), paint, g, true); plane(11, 1.7, glassM, g, 27.47, 1.5, -14, -Math.PI / 2);
    plane(1.5, 2, sign(canvas(192, 256, (c, w, h) => { c.fillStyle = '#0b57a4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(7, 7, w - 14, h - 14); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '900 150px Arial, sans-serif'; c.fillText('P', w / 2, 158); c.font = '800 30px Arial, sans-serif'; c.fillText('ТҰРАҚ', w / 2, 204); c.font = '600 24px Arial, sans-serif'; c.fillText(t('стоянка'), w / 2, 234); })), g, 7.1, 3.5, 29.1);
    plane(9, 1.1, sign(canvas(512, 64, (c, w, h) => { c.fillStyle = '#9c3b2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe9b0'; c.font = '900 40px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('АСХАНА · КӘУАП', w / 2, h / 2 + 3); }), .5), g, 27.05, 3.95, -14, -Math.PI / 2);
    shine(g, 21, -12, 24, 34); lamp(g, 26.6, 2.8, -14, .3, 9);
    park(g, 'cruiser', 25.5, -3, -Math.PI / 2); return g;
  }
  function horse(k, x, z, ry, hex, grazing) {
    const p = (w, h, d, dx, y, dz, c = hex) => { const a = ry, X = dx * Math.cos(a) + dz * Math.sin(a), Z = -dx * Math.sin(a) + dz * Math.cos(a); k.box(w, h, d, c, x + X, y, z + Z, ry); };
    p(.5, .58, 1.5, 0, 1.2, 0); p(.46, .5, .5, 0, 1.28, -.7); for (const [dx, dz] of [[-.16, -.6], [.16, -.6], [-.16, .6], [.16, .6]]) p(.12, .95, .13, dx, .47, dz);
    if (grazing) { p(.24, .8, .3, 0, .95, -1.1); p(.22, .28, .56, 0, .42, -1.3); } else { p(.24, .8, .32, 0, 1.75, -1); p(.22, .28, .6, 0, 2.15, -1.28); } p(.1, .8, .12, 0, 1, .82, 0x2b211b); p(.1, .5, .12, 0, grazing ? 1.25 : 2, grazing ? -.95 : -.82, 0x2b211b);
  }
  function camp() {
    const g = new THREE.Group(), k = kit();
    for (const [x, z, s] of [[-33, 0, 1], [-41, -12, .85]]) { k.cyl(3.4 * s, 2.1 * s, 0xf3efe4, x, 1.05 * s, z, 3.3 * s, 22); const c = new THREE.ConeGeometry(3.55 * s, 1.9 * s, 22, 1, true); k.add(c, 0xfbf8ef, x, 3.02 * s, z); k.cyl(.75 * s, .3 * s, 0xa63427, x, 3.9 * s, z, .55 * s, 14); for (const [y, h, hex] of [[1.95, .3, 0xb5342a], [1.6, .1, 0x1f6fa8], [.25, .14, 0xb5342a]]) k.cyl(3.44 * s, h * s, hex, x, y * s, z, 3.44 * s, 22); k.box(1.1 * s, 1.7 * s, .16, 0x8b2f22, x + 3.36 * s, .85 * s, z, Math.PI / 2); }
    for (const z of [5, 9]) k.cyl(.07, 1.3, 0x6b4a33, -27, .65, z); k.box(.08, .08, 4.2, 0x6b4a33, -27, 1.25, 7);
    horse(k, -28.4, 6, 1.5, 0x7a4527, false); horse(k, -28.2, 8.4, 1.7, 0x3a2a22, false); horse(k, -36, -26, .7, 0x9a6a3d, true); horse(k, -31, -31, 2.4, 0x5b3623, true); horse(k, -44, -34, 1.1, 0xc9b79a, true); horse(k, -39, 17, 3.6, 0x7a4527, true); horse(k, -48, 22, .3, 0x3a2a22, true);
    for (const x of [-19.6, -17.4]) k.cyl(.06, 2.4, 0x6b4a33, x, 1.2, 24); mesh(k.geo(), paint, g, true);
    plane(3, 1.3, sign(canvas(384, 166, (c, w, h) => { c.fillStyle = '#7b2a1d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd98a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#ffe9b0'; c.textAlign = 'center'; c.font = '900 52px Arial, sans-serif'; c.fillText('ҚЫМЫЗ', w / 2, 72); c.font = '800 38px Arial, sans-serif'; c.fillText('БАУЫРСАҚ', w / 2, 126); })), g, -18.5, 2.1, 24.1); return g;
  }
  const turbineM = new THREE.MeshStandardMaterial({ color: 0xf3f6f8, roughness: .6, fog: false }); let blades = [];
  function turbines() {
    const g = new THREE.Group(), k = kit(), spots = [[74, 0, 1], [118, -58, 1], [150, 30, 1.1], [-96, -40, 1], [-150, 24, 1.1], [-128, -110, 1]];
    for (const [x, z, s] of spots) { k.cyl(1.5 * s, 52 * s, 0xffffff, x, 26 * s, z, .8 * s, 12); k.box(1.9 * s, 1.9 * s, 5 * s, 0xffffff, x, 52.6 * s, z + .4); }
    mesh(k.geo(), turbineM, g); const b = kit(); b.add(new THREE.SphereGeometry(1.1, 10, 8), 0xffffff); for (let i = 0; i < 3; i++) { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.95, 2.5); s.lineTo(.35, 25); s.lineTo(-.05, 25); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: .25, bevelEnabled: false }); e.rotateZ(i * Math.PI * 2 / 3); b.add(e, 0xffffff); } const geo = b.geo();
    for (const [x, z, s] of spots) { const o = mesh(geo, turbineM, g); o.scale.setScalar(s); o.position.set(x, 52.6 * s, z + 3.4 * s); o.rotation.z = Math.random() * 6; blades.push(o); } return g;
  }
  function guide(rows, colour, h) {
    const g = new THREE.Group(), k = kit(); for (const x of [7.2, 10.6]) k.cyl(.08, 3.8, 0x9aa0a5, x, 1.9, 0); mesh(k.geo(), paint, g, true);
    plane(4.6, h, sign(canvas(512, Math.round(512 * h / 4.6), (c, w, H) => { c.fillStyle = colour; c.fillRect(0, 0, w, H); c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(9, 9, w - 18, H - 18); c.fillStyle = '#fff'; c.textBaseline = 'middle'; const n = rows.length; rows.forEach(([a, b], i) => { const y = H * (i + .5) / n; c.font = `800 ${Math.min(62, H / n * .62)}px Arial, sans-serif`; c.textAlign = b ? 'left' : 'center'; c.fillText(a, b ? 34 : w / 2, y, b ? 330 : w - 50); if (b) { c.textAlign = 'right'; c.fillText(b, w - 34, y); } }); }), .2), g, 8.9, 4.1, .1); return g;
  }
  function limit(out) {                                      // въезд в город и выезд (перечёркнуто)
    const g = new THREE.Group(), k = kit(); for (const x of [6.9, 9.3]) k.cyl(.07, 2.6, 0x9aa0a5, x, 1.3, 0); mesh(k.geo(), paint, g, true);
    plane(3.2, 1.05, sign(canvas(384, 126, (c, w, h) => { c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#14181c'; c.lineWidth = 5; c.strokeRect(7, 7, w - 14, h - 14); c.fillStyle = '#14181c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 66px Arial, sans-serif'; c.fillText('АСТАНА', w / 2, h / 2 + 4); if (out) { c.strokeStyle = '#d3222a'; c.lineWidth = 13; c.beginPath(); c.moveTo(20, h - 16); c.lineTo(w - 20, 16); c.stroke(); } }), .2), g, 8.1, 2.5, .08); return g;
  }

  let things = null, leg = null, tone = 0, night = false, winter = false, fuelled = new Set(), last = 0;
  const lawn = world.lawn, base = new THREE.Color(), dry = new THREE.Color();
  function build() {
    if (things) return;
    // [что, сколько метров от начала трассы или (−) до конца]
    things = [[limit(true), 24], [guide([['Теміртау', '170'], ['Қарағанды', '205'], ['Алматы', '1215']], '#16713c', 2.4), 95], [turbines(), 250], [station('DALA OIL', 0x0f8f6e), 250, 'fuel'], [camp(), 430], [truckStop(), 560], [turbines(), 760], [guide([['Астана', '5']], '#0b57a4', 1.3), -310], [limit(false), -215]].map(([obj, at, kind]) => { obj.visible = false; root.add(obj); return { obj, at, kind }; });
  }
  return {
    build, root, get tone() { return tone; },
    begin(from) { build(); leg = { from, to: Infinity }; fuelled.clear(); }, until(s) { if (leg) leg.to = s; }, end() { leg = null; }, reset() { leg = null; tone = 0; },
    look(n, w) { night = n; winter = w; for (const m of glow) m.emissiveIntensity = n ? Math.max(.75, m.userData.k * 1.8) : m.userData.k; for (const o of lit) o.visible = !!n; },
    // wild — сейчас ли мы в степи; возвращает true, когда заехал на АЗС
    update(dt, d, px, wild) {
      tone += ((wild ? 1 : 0) - tone) * (1 - Math.exp(-dt * .9)); if (!wild && tone < .004) tone = 0; lighting.backdrop.show(1 - tone); setOpenSky(tone > .35);
      if (lawn) { const c = lawn.material.color; if (tone > 0 || last) { base.copy(world.lawnTone()); dry.copy(base); if (!winter) dry.setRGB(...world.dryTone); c.copy(base).lerp(dry, tone); last = tone; } }
      root.visible = !!leg && d > leg.from - 260; if (!leg) { WILD[0] = 1e6; WILD[1] = -1e6; return false; }
      WILD[0] = leg.from - d; WILD[1] = Math.min(1e6, leg.to - d); if (!root.visible) return false;
      { const a = leg.from + 250 - d, b = leg.from + 560 - d; PADS[0] = a - 27; PADS[1] = a + 27; PADS[2] = b - 33; PADS[3] = b + 33; }
      const first = Math.floor((d - 20) / TILE); for (let i = 0; i < TILES; i++) { const k = first + i; tiles[((k % TILES) + TILES) % TILES].position.z = d - k * TILE; }
      hills.rotation.y = -heading() * .9; const haze = scene.fog.color; hillM.forEach((m, i) => { m.color.copy(m.userData.hex); if (winter) m.color.setRGB(.86, .9, .95); m.color.multiplyScalar(night ? .1 : 1).lerp(haze, i ? .42 : .7); }); hills.visible = tone > .02; hills.position.y = -40 * (1 - tone);
      turbineM.color.setHex(0xffffff).lerp(haze, .35); for (const o of blades) o.rotation.z -= dt * .9;
      let fuel = false;
      for (const q of things) { const s = q.at >= 0 ? leg.from + q.at : leg.to + q.at, a = s - d; q.obj.visible = Number.isFinite(s) && s > leg.from && s < leg.to - 30 && a < (q.obj === things[2].obj || q.obj === things[6].obj ? 420 : 230) && a > -70; if (q.obj.visible) q.obj.position.z = -a; if (q.kind === 'fuel' && Math.abs(a) < 20 && px > R + .5 && !fuelled.has(s)) { fuelled.add(s); fuel = true; } }
      return fuel;
    },
  };
}
