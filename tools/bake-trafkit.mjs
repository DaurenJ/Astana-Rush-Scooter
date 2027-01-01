// Набор деталей для машин потока: бампер, диффузор, швы, выхлоп, арки, фонари — прижаты к настоящей поверхности кузова.
// Запуск: сервер в корне игры на :8140, затем  node tools/bake-trafkit.mjs  → assets/trafkit.bin
import { createRequire } from 'node:module';
import fs from 'node:fs';
import zlib from 'node:zlib';
const { chromium } = createRequire(process.env.PW || '/tmp/t/x.js')('playwright-core');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.stack.slice(0, 400)));
await p.goto('http://localhost:8140/?q=0&debug=1&runs=9&ny=0&ride=mini&trafkit=0');
await p.waitForFunction(() => !document.getElementById('loader') && window.__game, null, { timeout: 90000 });
const out = await p.evaluate(async () => {
  window.requestAnimationFrame = () => 0;
  const T = await import('three'), F = await import('./src/fleet.js');
  const SEDAN = ['camry', 'cobalt', 'sonata', 'k5', 'taxi', 'police', 'wcar', 'limo'], SUV = ['tucson', 'crossover', 'byd', 'changan', 'cruiser', 'govcar'];
  const BLACK = [22, 23, 25], GREY = [40, 42, 45], SEAM = [14, 15, 16], SILVER = [150, 155, 160], CHROME = [198, 204, 209], RED = [150, 6, 12], HOT = [214, 18, 16], WHITE = [226, 228, 226], AMBER = [226, 104, 14];
  const all = {}, V = (x, y, z) => new T.Vector3(x, y, z), RAD = Math.PI / 180, both = f => { f(-1); f(1); };
  for (const key of [...SEDAN, ...SUV]) {
    const car = F.makeFleetCar(key, true); car.updateMatrixWorld(true);
    const { near, wheels } = car.userData.fleet, body = near.children.find(o => !wheels.includes(o)), ray = new T.Raycaster();
    const bb = new T.Box3().setFromObject(body), L = (bb.max.z - bb.min.z) / 2, suv = SUV.includes(key), taxi = key === 'cobalt' || key === 'taxi', low = bb.min.y + .03;
    const P = [], N = [], C = [], I = [];
    const hit = (o, d) => {
      ray.set(o, d.normalize()); const h = ray.intersectObject(body, false).find(h => h.face); if (!h) return null;
      const n = (h.normal || h.face.normal).clone().transformDirection(body.matrixWorld); if (n.dot(d) > 0) n.negate(); return { p: h.point, n };
    };
    // лоскут: cast(u, v) → точка кузова; края опущены внутрь, чтобы у детали была толщина
    const patch = (cast, nu, nv, color, lift, thick = true) => {
      const G = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(cast(i / nu, j / nv));
      const at = (i, j) => G[j * (nu + 1) + i], id = new Map();
      const v = (i, j, sunk) => { const k = i + ',' + j + ',' + sunk; if (id.has(k)) return id.get(k); const h = at(i, j), q = h.p.clone().addScaledVector(h.n, sunk ? -.02 : lift); P.push(q.x, q.y, q.z); N.push(h.n.x, h.n.y, h.n.z); C.push(...color); id.set(k, P.length / 3 - 1); return P.length / 3 - 1; };
      const quad = (a, b, c, d) => { const A = V().fromArray(P, a * 3), B = V().fromArray(P, b * 3), D = V().fromArray(P, c * 3), n = B.sub(A).cross(D.sub(A)); if (n.dot(V().fromArray(N, a * 3)) < 0) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        if (q.some(h => !h) || q.some((h, k) => h.p.distanceTo(q[(k + 1) % 4].p) > .3)) continue;
        quad(v(i, j, 0), v(i + 1, j, 0), v(i + 1, j + 1, 0), v(i, j + 1, 0));
        if (thick) for (const [a, b, edge] of [[[i, j], [i + 1, j], j === 0], [[i, j + 1], [i + 1, j + 1], j === nv - 1], [[i, j], [i, j + 1], i === 0], [[i + 1, j], [i + 1, j + 1], i === nu - 1]]) if (edge) quad(v(...a, 0), v(...b, 0), v(...b, 1), v(...a, 1));
      }
    };
    // вокруг торца: угол от оси машины, 45° — угол бампера. s: −1 корма, +1 перед
    const polar = (s, a, y) => { const d = V(Math.sin(a * RAD), 0, s * Math.cos(a * RAD)); return hit(V(0, y, s * (L - .9)).addScaledVector(d, 3), d.clone().negate()); };
    const val = (f, u) => typeof f === 'function' ? f(u) : f;
    const band = (s, a0, a1, y0, y1, color, lift = .012, n = 0) => patch((u, v) => polar(s, a0 + (a1 - a0) * u, val(y0, u) + (val(y1, u) - val(y0, u)) * v), n || Math.max(2, Math.round(Math.abs(a1 - a0) / 5)), Math.max(1, Math.round(Math.abs(val(y1, .5) - val(y0, .5)) / .07)), color, lift);
    const side = (s, z, y) => hit(V(s * 3, y, z), V(-s, 0, 0)), top = (x, z) => hit(V(x, 4, z), V(0, -1, 0));

    // ---- корма: бампер, диффузор, выхлоп, швы двери багажника
    if (suv) {
      band(-1, -62, 62, low, .45, BLACK, .016); band(-1, -25, 25, low + .03, .33, SILVER, .03);
      for (const a of [-14, 0, 14]) band(-1, a - .9, a + .9, low + .03, .33, GREY, .042, 1);
      band(-1, -62, 62, .452, .464, SEAM, .006);
      both(s => { band(-1, s * 31, s * 41, low + .06, .3, CHROME, .034); band(-1, s * 32, s * 40, low + .085, .275, SEAM, .039); band(-1, s * 44, s * 55, .36, .41, HOT, .026); });
    } else {
      band(-1, -38, 38, low, .37, BLACK, .018); both(s => band(-1, s * 38, s * 46, low, u => .37 - .16 * u, BLACK, .018, 2));
      for (const a of [-16, -5.5, 5.5, 16]) band(-1, a - .8, a + .8, low + .02, .33, GREY, .04, 1);
      both(s => { band(-1, s * 25, s * 36, low + .03, .3, CHROME, .032); band(-1, s * 26, s * 35, low + .055, .275, SEAM, .037); band(-1, s * 43, s * 54, .41, .45, HOT, .016); });
      band(-1, -60, 60, .497, .508, SEAM, .006);
    }
    const A = suv ? 35 : 31; both(s => band(-1, s * A - .35, s * A + .35, suv ? .47 : .51, taxi ? .66 : suv ? .98 : .9, SEAM, .006, 1));
    // «Кобальт» и такси: многослойные фонари вместо плоских кирпичей
    if (taxi) both(s => { band(-1, s * 27, s * 57, .655, .865, RED, .02); band(-1, s * 29, s * 55, .81, .845, HOT, .03); band(-1, s * 29, s * 55, .675, .71, HOT, .03); band(-1, s * 29, s * 40, .728, .792, WHITE, .03); band(-1, s * 41, s * 55, .728, .792, AMBER, .03); });
    // тонкие фонари «К5» и «Сонаты» терялись на красном и белом: чёрная вставка во всю ширину, на ней яркая полоса
    if (key === 'k5' || key === 'sonata') { band(-1, -58, 58, .715, .835, BLACK, .016); band(-1, -57, 57, .785, .812, HOT, .028); both(s => band(-1, s * 36, s * 57, .735, .765, HOT, .028)); }
    // ---- бока: арки, порог
    const wp = wheels.map(w => w.getWorldPosition(V())), wz = [...new Set(wp.map(q => q.z.toFixed(2)))].map(Number).sort((a, b) => a - b), wy = wp[0].y, wr = new T.Box3().setFromObject(wheels[0]), R = (wr.max.y - wr.min.y) / 2;
    both(s => {
      for (const z of wz) patch((u, v) => { const a = (-4 + 188 * u) * RAD, q = R + .018 + (suv ? .085 : .032) * v; return side(s, z + Math.cos(a) * q, wy + Math.sin(a) * q); }, 22, 1, suv ? BLACK : SEAM, suv ? .016 : .006, suv);
      const z0 = wz[0] + R + .12, z1 = wz.at(-1) - R - .12;
      patch((u, v) => side(s, z0 + (z1 - z0) * u, low + .02 + (suv ? .17 : .085) * v), 14, 1, BLACK, .014);
      if (suv) patch((u, v) => side(s, z0 + (z1 - z0) * u, low + .2 + .018 * v), 14, 1, CHROME, .012);
    });
    // ---- перед: губа, швы капота, дворники
    band(1, -46, 46, low, low + .07, BLACK, .02);
    both(s => patch((u, v) => top(s * (.64 - .1 * u) + .012 * (v - .5), L * .56 + (L * .44 - .2) * u), 8, 1, SEAM, .005, false));
    for (const [x0, x1] of [[-.52, .02], [.04, .56]]) patch((u, v) => top(x0 + (x1 - x0) * u, L * .5 - .05 * u + .024 * (v - .5)), 5, 1, SEAM, .02, false);
    // плавник антенны
    if (!['taxi', 'police', 'wcar', 'limo'].includes(key)) {
      const q = top(0, -L * .36);
      if (q) { const b0 = P.length / 3; for (const [x, y, z] of [[-.035, -.01, -.09], [.035, -.01, -.09], [0, -.01, .1], [0, .065, -.075]]) { P.push(x, q.p.y + y, q.p.z + z); N.push(x * 20, .5, z > 0 ? .6 : -.4); C.push(...BLACK); } I.push(b0, b0 + 3, b0 + 1, b0, b0 + 2, b0 + 3, b0 + 1, b0 + 3, b0 + 2); }
    }
    all[key] = { P: P.map(x => Math.round(x * 8000)), N: N.map(x => Math.round(Math.max(-1, Math.min(1, x)) * 127)), C, I };
  }
  return all;
});
await b.close();
// файл (gzip): длина JSON, JSON с размерами, затем позиции i16, нормали i8, цвета u8, индексы u16 каждой модели
const head = {}, bufs = []; let off = 0;
const add = (arr, Type) => { const B = Buffer.from(new Type(arr).buffer), pad = (4 - B.length % 4) % 4, at = off; bufs.push(B, Buffer.alloc(pad)); off += B.length + pad; return at; };
for (const [k, m] of Object.entries(out)) {
  head[k] = { v: m.P.length / 3, i: m.I.length, p: add(m.P, Int16Array), n: add(m.N, Int8Array), c: add(m.C, Uint8Array), x: add(m.I, Uint16Array) };
  console.log(k, m.P.length / 3, 'вершин', m.I.length / 3, 'треугольников');
}
let j = JSON.stringify(head); while (j.length % 4) j += ' ';
const len = Buffer.alloc(4); len.writeUInt32LE(j.length);
const file = new URL('../assets/trafkit.bin', import.meta.url);
fs.writeFileSync(file, zlib.gzipSync(Buffer.concat([len, Buffer.from(j), ...bufs]), { level: 9 }));
console.log('файл', fs.statSync(file).size, 'байт');
