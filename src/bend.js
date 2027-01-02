// Дорога поворачивает. Вся игра по-прежнему считает мир прямым (полосы, столкновения), а на экране всё изгибается:
// каждая вершина сдвигается вбок на столько, на сколько ушла ось дороги на её расстоянии. Это делает видеокарта.
// Дорога в основном прямая, изредка — плавный поворот. Дома и деревья стоят на своих местах, а не «гуляют».
import * as THREE from 'three';

// Повороты по кругу: [где начинается, м; сила и сторона (вправо — плюс)]. Сумма сил — ноль, чтобы город не закручивало.
// Между началами не меньше 650 м: на экране помещается только один поворот.
export const TURNS = [[1500, 1], [4200, -1]], LAP = 5400;      // остальные повороты — развилки (fork.js)
const L = 170, K = .0055;                                   // длина поворота, м; самая большая кривизна (радиус около 180 м)
const Q = Math.PI * 2 / L;
// Float32Array нужен намеренно: three копирует uniform-объекты материалов, а типизированный массив оставляет общим
export const U = new Float32Array(4);                       // начало поворота впереди игрока, кривизна, сдвиг и наклон под игроком
// ось и её наклон через u метров от начала поворота: кривизна плавно растёт и плавно спадает, дальше — прямая
const side = (u) => { const v = Math.max(0, Math.min(L, u)); return .5 * (v * v / 2 + (Math.cos(v * Q) - 1) / Q ** 2) + L / 2 * Math.max(0, u - L); };
const tilt = (u) => { const v = Math.max(0, Math.min(L, u)); return .5 * (v - Math.sin(v * Q) / Q); };

// ---- развилка: рукав уходит от оси на armX, наклон к ней armTilt (side: 1 — правый, −1 — левый)
const KF = .0072; export const LIFT = 4096;                 // готовые рукава помечены большой высотой: их вершины уже изогнуты
export const armX = (s, u) => s * KF * side(u), armTilt = (u) => KF * tilt(u);
let fork = null, forkPast = 0, lastD = 0; export const CUT = new Float32Array([-1e6, -1e6]);
export const cutRange = (from, to) => { CUT[0] = from; CUT[1] = to; };
export function setFork(v) { if (!v) { fork = null; forkPast = 0; } else if (v.done) { forkPast += v.done * KF * L / 2; fork = null; } else fork = v; }
// улица (асфальт, тротуары, бордюры) на отрезке развилки опускается под землю
// за городом (steppe.js): CITY — тротуары и бордюры, их в степи нет; WILD — обочины и ковыль, их нет в городе
export const WILD = new Float32Array([1e6, -1e6]);
export const PADS = new Float32Array([1e6, 1e6, 1e6, 1e6]);   // площадки справа от трассы: [от, до] × 2, на них трава не растёт
// туннель (tunnel.js): [начало, конец, есть ли дневной свет у порталов, добавка света ночью] и [левая стена, правая, потолок]
export const TUN = new Float32Array([1e6, -1e6, 1, 1]), TUNX = new Float32Array([0, 0, 0]);
export const tunnelWall = (material) => { material.defines = { ...material.defines, TUNWALL: 1 }; return material; };
export const tunnelLamp = (material) => { material.defines = { ...material.defines, TUNLAMP: 1 }; return material; };
export const cityOnly = (material) => { material.defines = { ...material.defines, CITY: 1 }; return material; };
export const wildOnly = (material) => { material.defines = { ...material.defines, WILD: 1 }; return material; };
export function street(material) { material.defines = { ...material.defines, STREET: 1 }; return material; }

const f = (x) => x.toFixed(8);
export const BEND = `float bendS = clamp(-bendW.z, -60.0, 420.0);
  float bendO = bendS - uBend.x, bendV = clamp(bendO, 0.0, ${f(L)});
  float bendX = uBend.y * (0.25 * bendV * bendV + ${f(.5 / Q ** 2)} * (cos(bendV * ${f(Q)}) - 1.0) + ${f(L / 2)} * max(0.0, bendO - ${f(L)})) - uBend.z - uBend.w * bendS;`;
{
  const C = THREE.ShaderChunk, from = 'mvPosition = modelViewMatrix * mvPosition;';
  if (!C.project_vertex.includes(from)) console.warn('bend: project_vertex changed');
  C.project_vertex = C.project_vertex.replace(from, `#if defined( BENDY ) && ! defined( NO_BEND )
  vec4 bendW = modelMatrix * mvPosition;
  ${BEND}
  vTun = vec3(bendW.xy, -bendW.z);
  if (bendW.y > 2048.0) {
    bendW.y -= ${LIFT}.0; bendW.x -= uBend.z + uBend.w * bendS; mvPosition = viewMatrix * bendW;
  } else {
    mvPosition = modelViewMatrix * mvPosition;
    mvPosition.xyz += viewMatrix[0].xyz * bendX;
    #ifdef STREET
    mvPosition.xyz -= viewMatrix[1].xyz * 6.0 * step(uCut.x, bendS) * step(bendS, uCut.y);
    #endif
    #if defined( CITY ) || defined( WILD )
    float tunK = step(uTun.x + .5, bendS) * step(bendS, uTun.y - .5);
    float wildK = step(uWild.x, bendS) * step(bendS, uWild.y);
    #ifdef WILD
    wildK = 1.0 - wildK;
    if (bendW.x > 3.6 && (bendS > uPads.x && bendS < uPads.y || bendS > uPads.z && bendS < uPads.w)) wildK = 1.0;
    #endif
    if (abs(bendW.x + 4.9) < 13.0) wildK = max(wildK, tunK);
    mvPosition.xyz -= viewMatrix[1].xyz * 14.0 * wildK;
    #endif
  }
#else
  #ifdef BENDY
  vTun = vec3(0.0, 99.0, 0.0);
  #endif
  ${from}
#endif`);
  // тени не трогаем: и тень, и то, на что она падает, ищут друг друга в прямом мире
  const head = '#define BENDY\nuniform vec4 uBend;\nuniform vec2 uCut, uWild;\nuniform vec4 uPads, uTun;\nvarying vec3 vTun;\n';
  const fhead = '#define BENDY_F\nuniform vec4 uTun;\nuniform vec3 uTunX;\nvarying vec3 vTun;\n';
  // внутри туннеля: полумрак, полосы света от ламп, у порталов — дневной свет
  C.fog_fragment += `
#if defined( BENDY_F ) && ! defined( TUNLAMP )
  if (vTun.z > uTun.x && vTun.z < uTun.y && vTun.x > uTunX.x && vTun.x < uTunX.y && vTun.y < uTunX.z) {
    float tunIn = min(vTun.z - uTun.x, uTun.y - vTun.z), tunDay = exp(-tunIn / mix(2.2, 7.0, uTun.z));
    vec3 tunLit = vec3(1.0, .88, .70) * (.62 + .17 * cos((vTun.z - uTun.x - 4.0) * .3926991));
    #ifndef TUNWALL
    tunLit *= uTun.w;
    #endif
    gl_FragColor.rgb *= mix(tunLit, vec3(1.0), tunDay);
  }
#endif`;
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap', 'points', 'sprite']) {
    const s = THREE.ShaderLib[k]; if (!s) continue;
    s.uniforms.uBend = { value: U }; s.uniforms.uCut = { value: CUT }; s.uniforms.uWild = { value: WILD }; s.uniforms.uPads = { value: PADS }; s.uniforms.uTun = { value: TUN }; s.uniforms.uTunX = { value: TUNX };
    if (!s.fragmentShader.includes('#include <fog_fragment>')) console.warn('bend: no fog chunk in', k); s.fragmentShader = fhead + s.fragmentShader;
    if (k === 'sprite') {
      const at = 'gl_Position = projectionMatrix * mvPosition;';
      if (!s.vertexShader.includes(at)) console.warn('bend: sprite changed');
      s.vertexShader = head + s.vertexShader.replace(at, `vTun = vec3(0.0, 99.0, 0.0);\n#ifndef NO_BEND\n  vec4 bendW = modelMatrix[3];\n  ${BEND}\n  vTun = vec3(bendW.xy, -bendW.z);\n  mvPosition.xyz += viewMatrix[0].xyz * bendX;\n#endif\n  ${at}`);
    } else s.vertexShader = head + s.vertexShader;
  }
  // отсечение: то, что на экране сдвинуто, нужно проверять на сдвинутом месте
  const old = THREE.Frustum.prototype.intersectsSphere, moved = new THREE.Sphere();
  THREE.Frustum.prototype.intersectsSphere = function (s) {
    if (old.call(this, s)) return true;
    const x = bendAt(-s.center.z); if (Math.abs(x) < .5) return false;
    moved.copy(s); moved.center.x += x; moved.radius += Math.min(12, s.radius * .25); return old.call(this, moved);
  };
}
// Сдвиг вбок на расстоянии s впереди игрока, м (вправо — плюс)
export function bendAt(s) {
  s = Math.max(-60, Math.min(420, s));
  return U[1] * side(s - U[0]) - U[2] - U[3] * s;
}
const OFF = new URLSearchParams(location.search).get('bend') === '0';     // ?bend=0 — прямая дорога, для сравнения
let past = 0;                                               // на сколько дорога уже повернула до этого поворота
export function setBend(d, k = 1) {
  const ran = Math.max(0, Math.min(60, d - lastD)); lastD = d;
  if (fork && d > fork.at - 150) {
    const c = OFF ? 0 : KF * fork.side * fork.k, s = fork.at - d; past = lapPast(d);
    U[0] = s; U[1] = c; U[2] = c * side(-s); U[3] = c * tilt(-s); return;
  }
  forkPast *= Math.exp(-ran / 420);                         // небо потихоньку возвращается, чтобы город не закручивало
  d %= LAP; let i = TURNS.findIndex(([at]) => d < at + L + 60), at = TURNS[Math.max(0, i)][0];
  if (i < 0) { i = 0; at += LAP; }                          // последний пройден — впереди первый поворот нового круга
  past = 0; for (let j = 0; j < i; j++) past += TURNS[j][1] * K * L / 2;
  const c = OFF ? 0 : K * TURNS[i][1] * k, s = at - d;
  U[0] = s; U[1] = c; U[2] = c * side(-s); U[3] = c * tilt(-s);
}
// Куда сейчас смотрит дорога относительно «прямо», рад: на столько проплывает дальний город
export const heading = () => OFF ? 0 : -(past + forkPast + U[3]);
function lapPast(d) { d %= LAP; let p = 0; for (const [at, w] of TURNS) if (d > at + L) p += w * K * L / 2; return p; }
// Небо и дальний фон не гнём
export function straight(material) { material.defines = { ...material.defines, NO_BEND: 1 }; return material; }

// ---- длинные треугольники режем поперёк дороги: иначе стена в сорок метров останется прямой, а окна на ней изогнутся
const STEP = 5, m4 = new THREE.Matrix4();
function split(g, dir) {
  const names = Object.keys(g.attributes), P = g.attributes.position, n0 = P.count; let I = g.index ? Array.from(g.index.array) : Array.from({ length: n0 }, (_, i) => i);
  const proj = new Float64Array(n0); let lo = 1e9, hi = -1e9; for (let i = 0; i < n0; i++) { const v = proj[i] = P.getX(i) * dir[0] + P.getY(i) * dir[1] + P.getZ(i) * dir[2]; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo <= STEP) return null;
  const z = Array.from(proj), pairs = [], mid = new Map(); let any = false;
  const half = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let i = mid.get(k); if (i === undefined) { i = z.length; z.push((z[a] + z[b]) / 2); pairs.push([a, b]); mid.set(k, i); } return i; };
  for (let pass = 0; pass < 10; pass++) {
    const out = []; let cut = false;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2], ab = Math.abs(z[a] - z[b]) > STEP, bc = Math.abs(z[b] - z[c]) > STEP, ca = Math.abs(z[c] - z[a]) > STEP, k = ab + bc + ca;
      if (!k) { out.push(a, b, c); continue; }
      cut = any = true;
      if (k === 3) { const p = half(a, b), q = half(b, c), r = half(c, a); out.push(a, p, r, p, b, q, r, q, c, p, q, r); }
      else if (k === 2) { const [x, y, w] = !ab ? [a, b, c] : !bc ? [b, c, a] : [c, a, b], p = half(y, w), q = half(w, x); out.push(x, y, p, x, p, q, q, p, w); }
      else { const [x, y, w] = ab ? [a, b, c] : bc ? [b, c, a] : [c, a, b], p = half(x, y); out.push(x, p, w, p, y, w); }
    }
    I = out; if (!cut) break;
    if (I.length > 900000) break;
  }
  if (!any) return null;
  const g2 = new THREE.BufferGeometry(), total = z.length;
  for (const name of names) {
    const at = g.attributes[name], s = at.itemSize, Type = at.array.constructor, arr = new Type(total * s), to = new THREE.BufferAttribute(arr, s, at.normalized);
    for (let i = 0; i < n0; i++) for (let c = 0; c < s; c++) to.setComponent(i, c, at.getComponent(i, c));
    pairs.forEach(([a, b], i) => { for (let c = 0; c < s; c++) to.setComponent(n0 + i, c, (to.getComponent(a, c) + to.getComponent(b, c)) / 2); });
    g2.setAttribute(name, to);
  }
  g2.setIndex(total > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1));
  g2.name = g.name; g2.userData = { ...g.userData, cut: true }; return g2;
}
const done = new WeakMap();                                // исходная геометрия → разрезанная (или сама, если резать нечего)
export function cutLong(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.cut || Array.isArray(o.material) && !o.geometry) return;
    const g = o.geometry; if (!g?.attributes.position || g.morphAttributes.position || [].concat(o.material).some((m) => m.defines?.NO_BEND || m.isShaderMaterial)) { o.userData.cut = true; return; }
    o.userData.cut = true; if (g.userData.cut || g.groups.length > 1) return;
    let r = done.get(g);
    if (!r) {
      o.updateWorldMatrix(true, false); m4.copy(o.matrixWorld); if (o.isInstancedMesh && o.instanceMatrix.count) { const i = new THREE.Matrix4(); o.getMatrixAt(0, i); if (Math.abs(i.determinant()) > 1e-9) m4.multiply(i); }
      const e = m4.elements; r = split(g, [e[2], e[6], e[10]]) || g;
      if (o.isInstancedMesh) r = split(r, [e[0], e[4], e[8]]) || r;      // копии бывают повёрнуты — режем и поперёк
      done.set(g, r);
    }
    if (r !== g) o.geometry = r;
  });
}
