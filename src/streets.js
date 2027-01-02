// Боковые улицы: проём между домами, асфальт через тротуар, «зебра» и разметка.
// Здесь только место и вид; кто и как туда сворачивает — в track.js (turnOff, comeOut).
// Место улицы решается один раз за заезд, заранее, пока оно за туманом: там не ставятся дома, деревья и фонари.
import * as THREE from 'three';
import { CFG, avenue } from './config.js';

const BLOCK = 196, LOTS = [60, 86, 158, 184];              // повтор квартала и середины участков по 26 м (см. lotWidths в world.js)
export const SIDE = { half: 4.6, mouth: 7.4, lane: 2.4, radius: 5, len: 64 };   // половина ширины, половина въезда, полоса от оси, радиус поворота машины
const Y = CFG.curbHeight + .026;
// половина ширины асфальта на расстоянии e от бордюра
const wide = (e) => e < .8 ? SIDE.mouth : e < 3.6 ? SIDE.mouth - Math.sqrt(Math.max(0, 2.8 ** 2 - (3.6 - e) ** 2)) : SIDE.half;

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function createStreets(scene, { free, gone = () => false }) {
  const memo = new Map(); let busy = false;
  // улица квартала n на стороне side: метр оси или null
  function at(side, n) {
    const key = side + '/' + n; if (memo.has(key)) { const S = memo.get(key); return S !== null && gone(S) ? null : S; }
    if (n < 1 || (n + (side > 0 ? 1 : 0)) % 2) return null;      // на каждой стороне — через квартал, по очереди
    const order = [...LOTS].sort(() => Math.random() - .5); let found = null;
    busy = true; for (const c of order) if (free(side, c + n * BLOCK)) { found = c + n * BLOCK; break; } busy = false;
    memo.set(key, found); return found;
  }
  function near(side, s, pad) {
    if (!avenue.wide || busy) return null;
    const n = Math.floor(s / BLOCK);
    for (const k of [n - 1, n, n + 1]) { const S = at(side, k); if (S !== null && Math.abs(S - s) < pad) return S; }
    return null;
  }
  // где нельзя ставить дома и мебель
  function clearAt(side, s, kind, footprint) {
    if (kind === 'building') { const f = footprint || { from: -10, to: 10 }, mid = s + (f.from + f.to) / 2, S = near(side, mid, (f.to - f.from) / 2 + SIDE.half + 2); return S !== null; }
    return near(side, s, kind === 'stop' ? 38 : kind === 'banner' ? 15 : kind === 'stroll' ? 14 : 9.5) !== null;
  }

  // ---- вид: по одной модели на сторону, переезжает к ближайшей улице
  const crossMap = paint(512, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(244,244,238,.94)'; for (let x = 12; x < w; x += 50) g.fillRect(x, 0, 26, h); });
  const asphalt = new THREE.MeshStandardMaterial({ roughness: .92, map: paint(256, 256, (g) => {
    g.fillStyle = '#55565a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { const v = 60 + Math.random() * 62 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.5)`; g.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6); }
  }) });
  asphalt.map.wrapS = asphalt.map.wrapT = THREE.RepeatWrapping;
  const line = new THREE.MeshStandardMaterial({ color: 0xeeeee6, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3 });
  const stripes = new THREE.MeshStandardMaterial({ map: crossMap, transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xc9c6bc, roughness: .9 }), walk = new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 1 });
  const signMap = paint(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.lineJoin = 'round'; g.beginPath(); g.moveTo(10, 16); g.lineTo(118, 16); g.lineTo(64, 112); g.closePath(); g.fillStyle = '#f6f6f2'; g.fill(); g.lineWidth = 15; g.strokeStyle = '#cf2027'; g.stroke(); });
  const sign = new THREE.MeshStandardMaterial({ map: signMap, alphaTest: .5, roughness: .5, side: THREE.DoubleSide }), pole = new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: .5, metalness: .4 });
  function build(side) {
    const g = new THREE.Group(), pos = [], uv = [], idx = [], rows = [[-.28, .012], [-.02, Y], [.3, Y], [.8, Y], [1.3, Y], [1.8, Y], [2.3, Y], [2.8, Y], [3.2, Y], [3.6, Y], [8, Y], [20, Y], [40, Y], [SIDE.len, Y]], N = 8;
    rows.forEach(([e, y], r) => { const w = wide(e); for (let i = 0; i <= N; i++) { const z = (i / N * 2 - 1) * w; pos.push(side * e, y, z); uv.push(z / 5.6, e / 9); if (r && i) { const a = r * (N + 1) + i, b = a - 1, c = a - N - 1, d = c - 1; idx.push(...(side > 0 ? [a, b, c, c, b, d] : [a, c, b, c, d, b])); } } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, asphalt); road.receiveShadow = true; g.add(road);
    const flat = (w, d, m, x, z, y = Y + .008) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(side * x, y, z); o.receiveShadow = true; g.add(o); return o; };
    { const z = new THREE.Mesh(new THREE.PlaneGeometry(SIDE.half * 2, 2.6), stripes); z.rotation.order = 'YXZ'; z.rotation.set(-Math.PI / 2, Math.PI / 2, 0); z.position.set(side * 3, Y + .008, 0); g.add(z); }
    for (let x = 8; x < SIDE.len; x += 6) flat(3, .13, line, x + 1.5, 0);      // осевая
    const own = side > 0 ? -1 : 1;                           // сторона выезда: у машины, едущей к проспекту, правая половина
    for (let i = 0; i < 6; i++) { const t = flat(.34, .46, line, 5.1, own * (.55 + i * .72)); t.scale.x = 1; }   // «уступи дорогу»
    for (const z of [-1, 1]) {                                // бордюр и тротуар вдоль улицы
      const b = new THREE.Mesh(new THREE.BoxGeometry(SIDE.len - 5, .14, .2), edge); b.position.set(side * (SIDE.len / 2 + 2.5), Y + .05, z * (SIDE.half + .1)); b.receiveShadow = true; g.add(b);
      const w = new THREE.Mesh(new THREE.BoxGeometry(SIDE.len - 5, .1, 2), walk); w.position.set(side * (SIDE.len / 2 + 2.5), Y + .05, z * (SIDE.half + 1.2)); w.receiveShadow = true; g.add(w);
    }
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.04, .045, 2.7, 8), pole); p.position.set(side * 5.3, 1.5, own * (SIDE.half + .75)); p.castShadow = true;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(.78, .78), sign); s.position.set(side * 5.36, 2.6, own * (SIDE.half + .75)); s.rotation.y = side * Math.PI / 2; g.add(p, s);
    g.visible = false; g.name = 'Side street'; scene.add(g); return g;
  }
  const models = { 1: build(1), '-1': build(-1) }, now = { 1: null, '-1': null };
  function update(d) {
    for (const side of [1, -1]) {
      let S = null; if (avenue.wide) { const n = Math.floor(d / BLOCK); for (const k of [n - 1, n, n + 1]) { const q = at(side, k); if (q !== null && q > d - 26 && q < d + CFG.viewDistance + 62 && (S === null || q < S)) S = q; } }
      now[side] = S; const g = models[side]; g.visible = S !== null; if (S !== null) g.position.set(side > 0 ? CFG.roadHalf : avenue.left, 0, d - S);
    }
  }
  return { clearAt, near, update, setRain(on) { asphalt.roughness = on ? .4 : .92; asphalt.color.setHex(on ? 0x9cb0c3 : 0xffffff); }, now, reset() { memo.clear(); now[1] = now[-1] = null; } };
}
