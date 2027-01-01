// Свои машины для гаража: «Малыш», «Микрик», «Вездеход». Кузова собственные, без марок и чужих эмблем.
// Кузов — боковой силуэт с вырезанными арками, вытянутый по ширине со скруглением; сверху — салон, сужающийся к крыше.
// Оси как у машин потока: x — вбок, y — вверх, z — вперёд (нос на +z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyGloss } from './fleet.js';
import { equip } from './vehicleFx.js';
import { wheelGeo } from './carkit.js';

const GLASS = 0x0a1119, SEAL = 0x17181a, DARK = 0x1b1d20, CHROME = 0xbcc3c9;
const SPEC = {
  baby: { paint: 0xf2b90c, len: 3.45, w: 1.48, h: 1.49, r: .275, rw: .085, axles: [-1.1, 1.12], sill: .21, bevel: .12, k: .2, belt: .92,
    body: [[-1.69, .21, .06], [-1.725, .5, .1], [-1.67, .95, .1], [.95, .97, .05], [1.42, .82, .22], [1.68, .6, .14], [1.725, .36, .1], [1.66, .21, .06]],
    cab: [[-1.63, .88, .02], [-1.38, 1.45, .17], [-.35, 1.5, .5], [.22, 1.455, .22], [1.06, .86, .02]] },
  van: { paint: 0xe9eef0, band: 0x2f8fd0, len: 3.5, w: 1.48, h: 1.86, r: .28, rw: .085, axles: [-1.12, 1.06], sill: .24, bevel: .085, k: .1, belt: .98,
    body: [[-1.72, .24, .05], [-1.74, .6, .08], [-1.735, 1.02, .04], [1.44, 1.02, .05], [1.66, .84, .16], [1.74, .55, .1], [1.72, .24, .06]],
    cab: [[-1.725, .96, .02], [-1.66, 1.83, .12], [-.4, 1.865, .6], [.98, 1.82, .17], [1.53, .94, .02]] },
  jeep: { paint: 0x4f6b3a, len: 3.8, w: 1.68, h: 1.74, r: .355, rw: .115, axles: [-1.12, 1.14], sill: .42, bevel: .06, k: .13, belt: 1.03,
    body: [[-1.8, .42, .04], [-1.82, .75, .05], [-1.8, 1.07, .05], [.6, 1.07, .03], [1.68, 1.01, .1], [1.8, .9, .07], [1.82, .44, .05]],
    cab: [[-1.79, 1, .02], [-1.7, 1.69, .08], [-.5, 1.72, .5], [.12, 1.7, .08], [.66, 1, .02]] },
};

// Нормали с весом по площади: большие панели остаются ровными, скругления — гладкими, острые углы — острыми.
function smooth(g, angle) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, F = [], at = new Map(), out = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), lim = Math.cos(angle);
  const key = (i) => Math.round(p.getX(i) * 4000) + ',' + Math.round(p.getY(i) * 4000) + ',' + Math.round(p.getZ(i) * 4000);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); const v = new THREE.Vector3().crossVectors(b, c), u = v.clone().normalize(); F.push([v, u]); for (let j = 0; j < 3; j++) { const k = key(i + j); let l = at.get(k); if (!l) at.set(k, l = []); l.push(i / 3); } }
  for (let i = 0; i < n; i++) { const [, u] = F[i / 3 | 0]; a.set(0, 0, 0); for (const f of at.get(key(i))) if (F[f][1].dot(u) > lim) a.add(F[f][0]); a.normalize().toArray(out, i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
let lacquer = -1;                                      // цвет краски текущей машины: на неё ложится лак (fleet.js)
const tint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c.toArray(a, i * 4); a[i * 4 + 3] = hex === lacquer ? 1 : 0; } g.setAttribute('color', new THREE.BufferAttribute(a, 4)); return g; };
// контур со скруглёнными углами: точка [z, y, радиус]
function outline(S, pts, close = true) {
  const at = (i) => pts[(i + pts.length) % pts.length];
  pts.forEach((p, i) => {
    const a = at(i - 1), b = at(i + 1), cut = (q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(p[2], d * .48) / d; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    const u = cut(a), v = cut(b); if (i) S.lineTo(...u); else S.moveTo(...u);
    S.quadraticCurveTo(p[0], p[1], v[0], v[1]);
  });
  if (close) S.closePath(); return S;
}
const rounded = (w, h, r, x = 0, y = 0) => outline(new THREE.Shape(), [[x - w / 2, y - h / 2, r], [x + w / 2, y - h / 2, r], [x + w / 2, y + h / 2, r], [x - w / 2, y + h / 2, r]]);

const cache = {};
function build(kind) {
  const C = SPEC[kind], W = C.w / 2, parts = []; lacquer = C.paint;
  const put = (g, hex) => parts.push(tint(g, hex)), box = (w, h, d, x, y, z, hex, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); put(g, hex); };
  const swell = (shape, width, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 10 }); g.translate(0, 0, -width / 2 + bevel); g.rotateY(-Math.PI / 2); return g; };
  // низ кузова: контур по часовой сверху, снизу — арки
  const B = C.body, S = new THREE.Shape(), ra = C.r + .055, dip = Math.min(.9, Math.max(-.2, (C.r - C.sill) / ra)), a0 = Math.asin(dip), half = Math.cos(a0) * ra;
  outline(S, B, false);
  for (const z of [...C.axles].sort((a, b) => b - a)) { S.lineTo(z + half, C.sill); S.absarc(z, C.r, ra, -a0, Math.PI + a0, false); }
  S.closePath();
  put(smooth(swell(S, C.w, C.bevel), .75), C.paint);
  // салон
  const y0 = C.cab[0][1], y1 = C.h, K = (y) => 1 - C.k * Math.max(0, (y - y0) / (y1 - y0)), CW = W - .045;
  const cab = swell(outline(new THREE.Shape(), C.cab), CW * 2, Math.min(.1, C.bevel)), p = cab.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * K(p.getY(i)));
  put(smooth(cab, .75), C.paint);
  // тёмные ниши колёс и днище
  box(C.w - .12, .34, C.len - .5, 0, C.sill + .2, 0, 0x0b0c0d);

  // плоские детали на боку: контур в (z, y)
  const sideX = (y) => y > y0 + .06 ? CW * K(y) : W;
  const flank = (shape, hex, lift) => { for (const s of [-1, 1]) { const g = new THREE.ShapeGeometry(shape, 8), q = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < q.count; i++) { const z = q.getX(i), y = q.getY(i); q.setXYZ(i, s * (sideX(y) + lift), y, z); n.setXYZ(i, s * .985, .17, 0); } if (s > 0) turn(g); put(g, hex); } };
  // на корме и передке: контур в (x, y), z — по наклону панели
  const end = (shape, hex, lift, [za, ya], [zb, yb], dir) => { const g = new THREE.ShapeGeometry(shape, 8), q = g.attributes.position, n = g.attributes.normal, l = Math.hypot(zb - za, yb - ya), nz = dir * Math.abs(yb - ya) / l, ny = Math.abs(zb - za) / l;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), t = (y - ya) / (yb - ya); q.setXYZ(i, x, y + ny * lift, za + (zb - za) * t + nz * lift); n.setXYZ(i, 0, ny, nz); } if (dir < 0) turn(g); put(g, hex); };
  const turn = (g) => { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } };
  const grow = (pts, d) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, y, r]) => [x + Math.sign(x - cx) * d, y + Math.sign(y - cy) * d, r + d]); };
  const pane = (fn, pts, ...rest) => { fn(outline(new THREE.Shape(), grow(pts, .022)), SEAL, .004, ...rest); fn(outline(new THREE.Shape(), pts), GLASS, .009, ...rest); };
  const seam = (z, a, b) => (b = Math.min(b, y0 + .05)) && flank(rounded(.012, b - a, .004, z, (a + b) / 2), 0x202326, .004);
  const handle = (z, y) => { for (const s of [-1, 1]) box(.03, .03, .15, s * (W + .008), y, z, DARK); };
  const lamp = (x, y, z, r, hex, depth = .05, rim = CHROME) => { for (const s of [-1, 1]) { for (const [R, d, c] of [[r * 1.16, depth, rim], [r, depth + .012, hex]]) { const g = new THREE.CylinderGeometry(R, R, d, 22); g.rotateX(Math.PI / 2); g.translate(s * x, y, z); put(g, c); } if (z > 0) { const g = new THREE.CircleGeometry(r * .62, 20); g.translate(s * x, y, z + depth / 2 + .01); put(g, 0xffffff); } } };
  const mirror = (z, y) => { for (const s of [-1, 1]) { const g = new THREE.CapsuleGeometry(.062, .1, 4, 10); g.rotateZ(Math.PI / 2); g.scale(1, 1.05, .7); g.translate(s * (W + .1), y, z); put(g, kind === 'baby' ? C.paint : DARK); box(.1, .03, .05, s * (W + .01), y - .03, z, DARK); } };
  const bumper = (z, y, h, d, hex, w = C.w + .02) => { const g = new THREE.ExtrudeGeometry(rounded(w - .06, h - .06, .03), { depth: d, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3, curveSegments: 4 }); g.translate(0, y, z - d / 2); put(smooth(g, .7), hex); };
  const tails = {}, c0 = C.cab, rear = [[c0[0][0], c0[0][1]], [c0[1][0], c0[1][1]]], screen = [[c0[4][0], c0[4][1]], [c0[3][0], c0[3][1]]];
  const plate = (y, z) => { box(.5, .125, .016, 0, y, z, 0x26292c); };

  if (kind === 'baby') {
    pane(flank, [[-1.28, 1.02, .07], [-.42, 1.02, .04], [-.42, 1.36, .05], [-1.16, 1.34, .12]]);
    pane(flank, [[-.34, 1.02, .04], [.7, 1.02, .06], [.22, 1.35, .08], [-.34, 1.37, .04]]);
    pane(end, [[-.5, 1.02, .08], [.5, 1.02, .08], [.44, 1.36, .1], [-.44, 1.36, .1]], ...rear, -1);
    pane(end, [[-.56, .97, .07], [.56, .97, .07], [.47, 1.38, .1], [-.47, 1.38, .1]], ...screen, 1);
    seam(-.38, .34, 1.0); seam(.66, .42, .98); seam(-1.2, .62, 1); handle(-.25, .83); handle(-1.02, .83); mirror(.62, 1.02);
    flank(rounded(1.86, .05, .02, 0, .5), DARK, .01);
    lamp(.53, .69, 1.585, .125, 0xaebac2, .1); lamp(.5, .44, 1.69, .05, 0xffa632, .05, DARK);
    for (const [y, r, c] of [[.86, .085, 0xc4101a], [.67, .07, 0xd8311c], [.53, .045, 0xe8e6de]]) lamp(.58, y, -1.69, r, c, .05, 0x3a3d40);
    bumper(-1.7, .335, .2, .07, C.paint); bumper(1.69, .34, .2, .07, C.paint); end(rounded(.6, .07, .03, 0, .335), DARK, .075, [1.68, .2], [1.68, .5], 1); end(rounded(.34, .05, .02, 0, .68), DARK, .012, [1.69, .6], [1.56, .76], 1);
    plate(.56, -1.735); box(.28, .03, .03, 0, .68, -1.72, DARK); box(.34, .016, .02, .1, 1.045, -1.62, DARK, 0);
    const sp = new THREE.BoxGeometry(.86, .025, .16); sp.translate(0, 1.44, -1.43); put(sp, C.paint);
    Object.assign(tails, { tail: [.58, .78, -1.76], head: [.53, .69, 1.72], top: [0, 1.425, -1.515] });
  }
  if (kind === 'van') {
    pane(flank, [[-1.56, 1.13, .05], [-.62, 1.13, .03], [-.62, 1.62, .04], [-1.53, 1.62, .07]]);
    pane(flank, [[-.54, 1.13, .03], [.36, 1.13, .03], [.36, 1.62, .04], [-.54, 1.62, .04]]);
    pane(flank, [[.47, 1.13, .03], [1.24, 1.13, .05], [.96, 1.62, .08], [.47, 1.62, .04]]);
    pane(end, [[-.58, 1.14, .05], [.58, 1.14, .05], [.55, 1.64, .07], [-.55, 1.64, .07]], ...rear, -1);
    pane(end, [[-.62, 1.07, .05], [.62, 1.07, .05], [.57, 1.7, .1], [-.57, 1.7, .1]], ...screen, 1);
    flank(rounded(3.1, .085, .02, -.04, .8), C.band, .005); flank(rounded(3.1, .022, .01, -.04, .725), C.band, .005);
    seam(-.58, .32, 1.66); seam(.415, .32, 1.66); seam(1.3, .5, 1.1); handle(.56, .93); handle(-.44, .93); flank(rounded(1.02, .02, .008, -1.12, .93), 0x6b7378, .008); mirror(1.28, 1.16);
    lamp(.55, .7, 1.665, .115, 0xaebac2, .1); end(rounded(.16, .06, .02, -.53, .5), 0xffa632, .01, [1.74, .4], [1.74, .6], 1); end(rounded(.16, .06, .02, .53, .5), 0xffa632, .01, [1.74, .4], [1.74, .6], 1);
    end(rounded(.62, .07, .025, 0, .7), DARK, .02, [1.74, .55], [1.66, .84], 1);
    for (const s of [-1, 1]) for (const [y, h, c] of [[.86, .17, 0xc4101a], [.72, .09, 0xf0902a], [.64, .06, 0xe8e6de]]) end(rounded(.1, h, .015, s * .655, y), c, .012, [-1.74, .6], [-1.735, 1.02], -1);
    bumper(-1.74, .345, .17, .07, 0x33373b); bumper(1.73, .345, .17, .07, 0x33373b); plate(.62, -1.752); box(.34, .03, .03, 0, .73, -1.75, DARK);
    end(rounded(.014, .5, .004, 0, .74), 0x202326, .006, [-1.74, .6], [-1.735, 1.02], -1); box(.42, .016, .02, .14, 1.135, -1.735, DARK);
    for (const x of [-.36, -.12, .12, .36]) { const g = new THREE.CapsuleGeometry(.014, 1.9, 2, 6); g.rotateX(Math.PI / 2); g.translate(x, 1.862, -.4); put(g, 0xd3dadd); }
    Object.assign(tails, { tail: [.655, .84, -1.79], head: [.55, .7, 1.8], top: [0, 1.73, -1.69] });
  }
  if (kind === 'jeep') {
    pane(flank, [[-1.6, 1.16, .04], [-.66, 1.16, .03], [-.66, 1.55, .04], [-1.56, 1.55, .05]]);
    pane(flank, [[-.56, 1.16, .03], [.42, 1.16, .05], [.12, 1.55, .06], [-.56, 1.55, .04]]);
    pane(end, [[-.56, 1.2, .05], [.56, 1.2, .05], [.53, 1.56, .06], [-.53, 1.56, .06]], ...rear, -1);
    pane(end, [[-.68, 1.13, .04], [.68, 1.13, .04], [.62, 1.6, .06], [-.62, 1.6, .06]], ...screen, 1);
    seam(-.61, .52, 1.1); seam(.5, .52, 1.06); handle(-.46, .95); mirror(.46, 1.2);
    // расширители арок и порог
    for (const z of C.axles) { const A = new THREE.Shape(); A.absarc(z, C.r, ra + .075, -.12, Math.PI + .12, false); A.absarc(z, C.r, ra - .004, Math.PI + .12, -.12, true); A.closePath();
      for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(A, { depth: .06, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 16 }); g.rotateY(-Math.PI / 2); g.translate(s > 0 ? W + .06 : -W, 0, 0); put(g, DARK); } }
    for (const s of [-1, 1]) box(.1, .05, 1.34, s * (W - .01), .42, .01, 0x101214);
    flank(rounded(1.36, .07, .02, .01, .66), DARK, .012);
    lamp(.6, .8, 1.8, .125, 0xaebac2, .08); for (const s of [-1, 1]) box(.2, .05, .03, s * .6, .985, 1.76, 0xffa632);
    end(rounded(.78, .24, .03, 0, .8), DARK, .012, [1.82, .6], [1.805, .9], 1); for (let i = -3; i <= 3; i++) box(.045, .2, .03, i * .1, .8, 1.825, C.paint);
    bumper(1.86, .52, .17, .12, 0x22262a, C.w + .06); bumper(-1.86, .52, .17, .12, 0x22262a, C.w + .06);
    for (const s of [-1, 1]) { const g = new THREE.TorusGeometry(.045, .016, 8, 16); g.translate(s * .42, .5, 1.965); put(g, 0xd63a2a); }
    for (const s of [-1, 1]) for (const [y, h, c] of [[.93, .13, 0xc4101a], [.82, .07, 0xf0902a], [.75, .05, 0xe8e6de]]) end(rounded(.11, h, .015, s * .73, y), c, .014, [-1.82, .75], [-1.8, 1.07], -1);
    // запаска в чехле
    { const g = new THREE.CylinderGeometry(.325, .325, .17, 30), b = new THREE.CylinderGeometry(.27, .3, .03, 30); g.rotateX(Math.PI / 2); g.translate(.02, .93, -1.93); put(g, 0x191b1e); b.rotateX(-Math.PI / 2); b.translate(.02, .93, -2.025); put(b, C.paint); const h = new THREE.CylinderGeometry(.09, .09, .02, 18); h.rotateX(Math.PI / 2); h.translate(.02, .93, -2.045); put(h, 0xe7ecee); }
    plate(.56, -1.955);
    // багажник на крыше и фары на нём
    for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(.018, .018, 1.5, 8); g.rotateX(Math.PI / 2); g.translate(s * .6, 1.82, -.75); put(g, 0x1b1d20); for (const z of [-1.42, -.75, -.08]) box(.03, .12, .04, s * .6, 1.765, z, DARK); }
    for (const z of [-1.5, -1.12, -.75, -.38, 0]) { const g = new THREE.CylinderGeometry(.014, .014, 1.2, 8); g.rotateZ(Math.PI / 2); g.translate(0, 1.82, z); put(g, 0x1b1d20); }
    for (const x of [-.42, -.14, .14, .42]) { const g = new THREE.CylinderGeometry(.075, .065, .07, 18); g.rotateX(Math.PI / 2); g.translate(x, 1.86, .03); put(g, DARK); const l = new THREE.CircleGeometry(.064, 18); l.translate(x, 1.86, .068); put(l, 0xf4f0d8); }
    Object.assign(tails, { tail: [.73, .9, -1.87], head: [.6, .8, 1.92], top: [0, 1.64, -1.72] });
  }
  const g = mergeGeometries(parts); g.userData.shared = true;
  return { g, tails, plateAt: { baby: [.56, -1.746], van: [.62, -1.763], jeep: [.56, -1.966] }[kind] };
}

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
let bodyMat, plateMat, tyreMat, halo;
export function makeOwnCar(kind) {
  const C = SPEC[kind], D = cache[kind] ||= build(kind), root = new THREE.Group(), near = new THREE.Group();
  bodyMat ||= skyGloss(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .16, side: THREE.DoubleSide }));
  tyreMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35 });
  plateMat ||= new THREE.MeshStandardMaterial({ roughness: .5, map: canvas(256, 64, (c, w, h) => { c.fillStyle = '#f5f6f4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#15181b'; c.lineWidth = 4; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#1aa6c4'; c.fillRect(8, 8, 26, 24); c.fillStyle = '#15181b'; c.font = '800 40px sans-serif'; c.textBaseline = 'middle'; c.fillText('777 AST', 44, 35); c.fillRect(212, 6, 3, 52); c.font = '800 24px sans-serif'; c.fillText('01', 219, 35); }) });
  const body = new THREE.Mesh(D.g, bodyMat); body.castShadow = true; near.add(body);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(.46, .1), plateMat); pl.rotation.y = Math.PI; pl.position.set(0, ...D.plateAt); near.add(pl);
  const wheels = [];
  for (const z of C.axles) for (const s of [-1, 1]) { const w = new THREE.Mesh(wheelGeo(C.r, C.rw, s), tyreMat); w.position.set(s * (C.w / 2 - C.rw - .012), C.r, z); near.add(w); wheels.push(w); }
  near.userData.keep = true; root.add(near);
  root.userData.model = kind; root.userData.fleet = { near, far: null, wheels, tint: 0 };
  root.userData.p = { len: C.len, w: C.w, y0: 0, y1: C.h, block: true, top: [[0, C.len, C.h]] };
  equip(root, C.len / 2, [], C.r, 0, D.tails.tail[0], D.tails.head[1], D.tails.tail[1], 0);
  root.userData.lamps = D.tails;
  return root;
}
// Свет своей машины: стоп-сигналы и фары ночью. at — где лампы: {head,tail,top} = [x, y, z]
export function carLights(at) {
  halo ||= canvas(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.42)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
  const group = new THREE.Group(), glow = (hex, x, [, y, z], w, h) => { const m = new THREE.MeshBasicMaterial({ map: halo, color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); if (z < 0) o.rotation.y = Math.PI; o.position.set(x, y, z); o.renderOrder = 2; group.add(o); return m; };
  const heads = [-1, 1].map((s) => glow(0xfff2d8, s * at.head[0], at.head, .75, .5)), tails = [-1, 1].map((s) => glow(0xff2010, s * at.tail[0], at.tail, .7, .5));
  let top = null; if (at.top) { top = new THREE.Mesh(new THREE.BoxGeometry(.28, .016, .014), new THREE.MeshBasicMaterial({ color: 0x5a0a0a })); top.position.set(...at.top); group.add(top); }
  let k = 0;
  return { group, update(dt, night, brake) { k += ((brake ? 1 : 0) - k) * (1 - Math.exp(-dt * (brake ? 24 : 7))); for (const m of tails) m.opacity = (night ? .42 : .04) + .58 * k; for (const m of heads) m.opacity = night ? .85 : 0; top?.material.color.setRGB(.3 + .7 * k, .03 + .03 * k, .03); } };
}
