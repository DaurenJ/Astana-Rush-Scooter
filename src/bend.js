// Дорога поворачивает. Вся игра по-прежнему считает мир прямым (полосы, столкновения), а на экране всё изгибается:
// каждая вершина сдвигается вбок на столько, на сколько ушла ось дороги на её расстоянии. Это делает видеокарта.
// Ось дороги — сумма двух плавных волн, поэтому дома и деревья стоят на своих местах, а не «гуляют».
import * as THREE from 'three';

// [длина волны, м; кривизна 1/м]. Самый крутой изгиб — радиус около 125 м. Поставь кривизну 0 — дорога снова прямая.
export const WAVES = [[690, .0050], [430, .0030]];
const W = WAVES.map(([l]) => Math.PI * 2 / l), A = WAVES.map(([, k], i) => k / W[i] ** 2), PHASE = [.35, 2.1];
// Float32Array нужен намеренно: three копирует uniform-объекты материалов, а типизированный массив оставляет общим
export const U = new Float32Array(4);


const f = (x) => x.toFixed(8);
export const BEND = `float bendS = clamp(-bendW.z, -60.0, 420.0);
  float bendX = uBend.x * (cos(bendS * ${f(W[0])}) - 1.0) + uBend.y * (sin(bendS * ${f(W[0])}) - bendS * ${f(W[0])})
    + uBend.z * (cos(bendS * ${f(W[1])}) - 1.0) + uBend.w * (sin(bendS * ${f(W[1])}) - bendS * ${f(W[1])});`;
{
  const C = THREE.ShaderChunk, from = 'mvPosition = modelViewMatrix * mvPosition;';
  if (!C.project_vertex.includes(from)) console.warn('bend: project_vertex changed');
  C.project_vertex = C.project_vertex.replace(from, `#if defined( BENDY ) && ! defined( NO_BEND )
  vec4 bendW = modelMatrix * mvPosition;
  ${BEND}
  mvPosition = modelViewMatrix * mvPosition;
  mvPosition.xyz += viewMatrix[0].xyz * bendX;
#else
  ${from}
#endif`);
  // тени не трогаем: и тень, и то, на что она падает, ищут друг друга в прямом мире
  const head = '#define BENDY\nuniform vec4 uBend;\n';
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap', 'points', 'sprite']) {
    const s = THREE.ShaderLib[k]; if (!s) continue;
    s.uniforms.uBend = { value: U };
    if (k === 'sprite') {
      const at = 'gl_Position = projectionMatrix * mvPosition;';
      if (!s.vertexShader.includes(at)) console.warn('bend: sprite changed');
      s.vertexShader = head + s.vertexShader.replace(at, `#ifndef NO_BEND\n  vec4 bendW = modelMatrix[3];\n  ${BEND}\n  mvPosition.xyz += viewMatrix[0].xyz * bendX;\n#endif\n  ${at}`);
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
  return U[0] * (Math.cos(s * W[0]) - 1) + U[1] * (Math.sin(s * W[0]) - s * W[0]) + U[2] * (Math.cos(s * W[1]) - 1) + U[3] * (Math.sin(s * W[1]) - s * W[1]);
}
const OFF = new URLSearchParams(location.search).get('bend') === '0';     // ?bend=0 — прямая дорога, для сравнения
export function setBend(d, k = 1) {
  if (OFF) k = 0;

  for (let i = 0; i < 2; i++) { const p = PHASE[i] + d * W[i] % (Math.PI * 2); U[i * 2] = A[i] * Math.sin(p) * k; U[i * 2 + 1] = A[i] * Math.cos(p) * k; }
}
// Куда сейчас смотрит дорога относительно «прямо», рад: на столько проплывает дальний город
export const heading = () => -(U[1] * W[0] + U[3] * W[1]);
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
