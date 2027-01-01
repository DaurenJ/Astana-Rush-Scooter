// Лужи. Маска одна на всю дорогу: бесшовный шум в метрах трассы, поэтому лужа стоит на своём месте и не плывёт.
// В воде асфальт темнее, разметка проступает сквозь неё, а сверху — отражение: небо, дома по сторонам, солнце, машины
// с горящими фонарями. Отражения считаются по геометрии в самом шейдере дороги, вторая картинка не рисуется.
import * as THREE from 'three';
import { skyReflection } from './lighting.js';
import { avenue, CFG } from './config.js';
import { ride } from './rides.js';

const N = 256, CARS = 7, A = 31, B = 17, THIN = .62, WRAP = A * B;   // два слоя маски: 31 и 17 м, вместе не повторяются 527 м; THIN — лужи вытянуты вдоль дороги
// бесшовный шум: сумма решёток с целым числом клеток
const field = new Float32Array(N * N);
{
  let seed = 4177; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const [cells, k] of [[5, .5], [11, .28], [23, .15], [47, .07]]) {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * cells, v = y / N * cells, i = u | 0, j = v | 0, a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      field[y * N + x] += k * ((g[j * cells + i] * (1 - p) + g[j * cells + i1] * p) * (1 - q) + (g[j1 * cells + i] * (1 - p) + g[j1 * cells + i1] * p) * q);
    }
  }
}
const map = new THREE.DataTexture(Uint8Array.from(field, (v) => Math.max(0, Math.min(255, v * 255))), N, N, THREE.RedFormat);
map.wrapS = map.wrapT = THREE.RepeatWrapping; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
const sample = (u, v) => field[((v - Math.floor(v)) * N | 0) * N + ((u - Math.floor(u)) * N | 0)];

const U = {
  uPud: { value: map }, uWet: { value: 0 }, uFilm: { value: 0 }, uRoll: { value: 0 }, uTime: { value: 0 }, uDark: { value: 0 }, uSides: { value: new THREE.Vector2(-20, 13) },
  uCar: { value: Array.from({ length: CARS }, () => new THREE.Vector4()) }, uCarC: { value: Array.from({ length: CARS }, () => new THREE.Vector4()) }, uCars: { value: 0 },
};
// сколько воды: одинаково на экране и в коде (для брызг). Порог зависит от погоды
const LOW = (wet) => .635 - .1 * wet;
export function waterAt(x, s) {
  const wet = U.uWet.value; if (wet <= 0) return 0;
  const m = sample(x / A / THIN, s / A) * .55 + sample(x / B / THIN + .37, s / B) * .45; return THREE.MathUtils.smoothstep(m, LOW(wet), LOW(wet) + .035);
}
const HEAD = `
uniform sampler2D uPud; uniform float uWet, uFilm, uTime, uDark, uEnvStrength, uSunGlint; uniform int uCars; uniform vec2 uSides; uniform vec4 uCar[${CARS}], uCarC[${CARS}];
uniform vec3 uEnvTop, uEnvHorizon, uZenith, uSunDir, uSunColor; varying vec3 vRoad;
float pudHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.55); }
// круги от капель: в каждой клетке своя капля в своё время
vec2 pudRings(vec2 p) {
  vec2 c = floor(p), f = fract(p) - .5, o = vec2(0.);
  float h = pudHash(c), t = fract(uTime * (.9 + h * .6) + h * 7.); vec2 q = f - (vec2(h, fract(h * 17.3)) - .5) * .5; float r = length(q);
  return q / max(r, .02) * sin((r - t * .42) * 46.) * smoothstep(.09, 0., abs(r - t * .42)) * (1. - t);
}
vec3 pudMirror(vec3 p, vec3 r) {
  vec3 c = mix(mix(uEnvHorizon, uEnvTop, smoothstep(0., .14, r.y)), uZenith, smoothstep(.1, .42, r.y)) * 1.12;
  // дома по сторонам: где луч встречает линию застройки
  float side = r.x > 0. ? uSides.y : uSides.x, t = (side - p.x) / (abs(r.x) < .002 ? .002 : r.x), h = r.y * t, along = p.y - r.z * t;
  if (t > 0. && t < 150.) {
    float lot = floor(along / 26.), top = 13. + 12. * pudHash(vec2(lot, side)), gap = step(.06, fract(along / 26.));
    float inside = smoothstep(top, top - 1., h) * gap * smoothstep(150., 90., t);
    vec2 w = vec2(fract(along / 3.1), fract(h / 3.2)); float glass = smoothstep(.2, .34, w.x) * smoothstep(.82, .68, w.x) * smoothstep(.16, .4, w.y) * smoothstep(.94, .7, w.y);
    float on = step(.52, pudHash(floor(vec2(along / 3.1, h / 3.2)) + lot));
    vec3 wall = mix(vec3(.30, .25, .21), vec3(.42, .37, .31), pudHash(vec2(lot, 3.))) * mix(1., .12, uDark);
    c = mix(c, mix(wall * (.45 + .55 * uEnvHorizon), mix(uEnvTop * .5, vec3(.95, .6, .3) * on, uDark), glass * .85), inside * .92);
  }
  float sun = max(dot(r, uSunDir), 0.);
  c += uSunColor * uSunGlint * (pow(sun, 900.) * 5. + pow(sun, 90.) * .35 + pow(sun, 12.) * .05);
  for (int i = 0; i < ${CARS}; i++) {
    if (i >= uCars) break;
    vec4 k = uCar[i]; float dz = k.y + p.z;                 // p.z — метры вперёд от игрока, k.y — где торец машины по z
    float q = dz / r.z; if (q <= 0. || r.z > -.001) continue;
    vec2 e = vec2(p.x + r.x * q - k.x, r.y * q), a = abs(e); if (a.x > k.z || e.y > k.w) continue;
    float cab = smoothstep(k.w * .56, k.w * .66, e.y), slim = k.z * (k.w < 2. ? 1. - .24 * cab : 1.);
    float shape = smoothstep(slim, slim - .09, a.x) * smoothstep(k.w, k.w - .12, e.y); if (shape < .02) continue; vec3 behind = c;
    vec3 body = uCarC[i].rgb * mix(.5 + .6 * uEnvHorizon, vec3(.16), uDark);
    c = mix(body, vec3(.07, .08, .1) + .22 * uEnvTop * (1. - uDark), cab * smoothstep(slim - .08, slim - .2, a.x));
    c *= smoothstep(.1, .34, e.y) * .92 + .08;              // под бампером темно
    float lamp = smoothstep(.34, .0, length((e - vec2(sign(e.x) * k.z * .76, min(.82, k.w * .5))) * vec2(1., 1.9)));
    c += (uCarC[i].a > .5 ? vec3(1.9, 1.75, 1.4) : vec3(1.5, .07, .04)) * lamp * (uCarC[i].a > .5 ? .5 + uDark * 1.6 : .55 + uDark);
    c = mix(behind, c, shape); break;
  }
  return c;
}
`;
export function puddled(material) {
  if (material.userData.puddled) return material; material.userData.puddled = true;
  const old = material.onBeforeCompile, key = material.customProgramCacheKey?.() || '';
  material.onBeforeCompile = (s, r) => {
    old?.call(material, s, r);
    Object.assign(s.uniforms, U); for (const k of ['uZenith', 'uEnvTop', 'uEnvHorizon', 'uSunDir', 'uSunColor', 'uSunGlint', 'uEnvStrength']) s.uniforms[k] = skyReflection[k];
    s.vertexShader = 'varying vec3 vRoad; uniform float uRoll;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 w = modelMatrix * vec4(transformed, 1.); vRoad = vec3(w.x, uRoll - w.z, -w.z); }');
    s.fragmentShader = HEAD + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float pud = 0., film = uFilm;
  if (uWet > 0.) {
    vec2 m = vRoad.xy * vec2(${(1 / THIN).toFixed(4)}, 1.); float n = texture2D(uPud, m / ${A}.).r * .55 + texture2D(uPud, m / ${B}. + vec2(.37, 0.)).r * .45, low = .635 - .1 * uWet;
    pud = smoothstep(low, low + .035, n); float damp = smoothstep(low - .07, low + .01, n);
    diffuseColor.rgb *= mix(1., .6, damp * (1. - film * .5)) * mix(1., .42, pud);
  }`)
      .replace('#include <opaque_fragment>', `if (pud + film > .004) {
    vec3 vr = normalize(vViewPosition), look = -(vec4(vr, 0.) * viewMatrix).xyz; float near = smoothstep(34., 12., vRoad.z);
    vec2 bump = film > .5 ? (pudRings(vRoad.xy * 1.7) + pudRings(vRoad.xy * 2.3 + 9.)) * .05 * near : (sin(vRoad.yx * vec2(2.1, 2.7) + uTime * vec2(1.3, 1.7)) + sin(vRoad.yx * vec2(7.3, 9.1) - uTime * vec2(2.3, 1.9)) * .6) * .004;
    vec3 nrm = normalize(vec3(bump.x, 1., bump.y)), ref = reflect(look, nrm); ref.y = max(ref.y, .012);
    float face = clamp(-look.y, 0., 1.), fres = .05 + .95 * pow(1. - face, 4.);
    vec3 mir = pudMirror(vRoad, ref);
    outgoingLight = mix(outgoingLight, mir, clamp(pud * (.24 + .95 * fres) + (1. - pud) * film * .4 * fres, 0., .93));
  }
  #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'puddle' + key; material.needsUpdate = true; return material;
}

// ---- цвет машины для отражения: самый частый цвет кузова
const known = new WeakMap(), tone = new THREE.Color();
export function colourOf(obj) {
  const had = known.get(obj); if (had) return had;
  let best = null, size = 0; obj.traverse((o) => { const c = o.isMesh && o.geometry.attributes.position?.count || 0; if (c > size && o.geometry.attributes.color) { size = c; best = o; } });
  const out = new THREE.Color(.5, .5, .5);
  if (obj.userData.livery) out.set(obj.userData.livery === 'blue' ? 0x2a93c9 : 0xdfe3e2);
  else if (best) {
    const P = best.geometry.attributes.position, C = best.geometry.attributes.color, bag = new Map();
    for (let i = 0; i < P.count; i += 3) { const k = [C.getX(i), C.getY(i), C.getZ(i)].map((v) => Math.round(v * 24)).join(); const lum = C.getX(i) + C.getY(i) + C.getZ(i); bag.set(k, (bag.get(k) || 0) + (lum > .12 ? 1 : .35)); }
    const [k] = [...bag].sort((a, b) => b[1] - a[1])[0]; out.setRGB(...k.split(',').map((v) => v / 24));
  }
  known.set(obj, out); return out;
}

// ---- брызги из-под колёс
function createSpray(scene) {
  const MAX = 180, pos = new Float32Array(MAX * 3).fill(-99), fade = new Float32Array(MAX), drops = Array.from({ length: MAX }, () => ({ t: 1, life: 1, v: new THREE.Vector3() })); let next = 0, live = false;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aFade', new THREE.BufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTint: { value: new THREE.Color(0xdfe8ee) }, uSize: { value: 300 } },
    vertexShader: 'attribute float aFade; varying float vF; uniform float uSize; void main(){ vF = aFade; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(70., uSize * (.26 - .16 * aFade) / -p.z); }',
    fragmentShader: 'varying float vF; uniform vec3 uTint; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .08, d) * vF * .62; if (a < .01) discard; gl_FragColor = vec4(uTint, a); }' });
  const cloud = new THREE.Points(geo, mat); cloud.frustumCulled = false; cloud.visible = false; cloud.name = 'Puddle spray'; cloud.userData.cut = true; scene.add(cloud);
  return {
    tint: mat.uniforms.uTint.value,
    spray(x, z, side, speed, k) {
      for (let n = 0; n < 4; n++) { const i = next++ % MAX, p = drops[i]; p.t = 0; p.life = .32 + Math.random() * .3; p.v.set(side * (1.4 + Math.random() * 2.6) * (.5 + speed / 22), 1.3 + Math.random() * 2 * (.5 + speed / 22), 1 + Math.random() * 2); p.k = k; pos[i * 3] = x + side * .1; pos[i * 3 + 1] = .08; pos[i * 3 + 2] = z + Math.random() * .5; }
      live = true;
    },
    update(dt, dz, height) {
      if (!live) return; let any = false; mat.uniforms.uSize.value = height * .62;
      for (let i = 0; i < MAX; i++) { const p = drops[i]; if (p.t >= 1) { fade[i] = 0; continue; } any = true; p.t = Math.min(1, p.t + dt / p.life); p.v.y -= 9 * dt; pos[i * 3] += p.v.x * dt; pos[i * 3 + 1] = Math.max(.03, pos[i * 3 + 1] + p.v.y * dt); pos[i * 3 + 2] += p.v.z * dt + dz; fade[i] = (1 - p.t) * p.k; }
      cloud.visible = live = any; geo.attributes.position.needsUpdate = geo.attributes.aFade.needsUpdate = true;
    },
  };
}

export function createPuddles(scene, materials) {
  materials.forEach(puddled); const spray = createSpray(scene), list = []; let last = 0, time = 0, film = 0;
  return {
    get wet() { return U.uWet.value; },
    // wet — сколько воды 0…1; rain — идёт дождь: весь асфальт блестит, по лужам круги
    set(wet, rain, night) { U.uWet.value = wet; film = U.uFilm.value = rain ? 1 : 0; U.uDark.value = night ? 1 : 0; spray.tint.setHex(night ? 0x8f8d90 : 0xdfe8ee); },
    // возвращает, насколько сильно колёса игрока попали в воду (для звука)
    update(dt, d, px, speed, own, obstacles, quality, running, air) {
      if (U.uWet.value <= 0) { spray.update(dt, d - last, innerHeight); last = d; return 0; }
      U.uFilm.value = quality < 3 ? film : 0;             // слабый телефон: блестят только лужи
      time += dt; U.uTime.value = time % 600; U.uRoll.value = d % WRAP; U.uSides.value.set(avenue.wide ? avenue.left - 7.5 : -24, CFG.roadHalf + 9.5);
      list.length = 0; const R = ride();
      if (quality < 3) { for (const o of obstacles) if (o.obj.visible && o.obj.userData.vehicle && o.s > d - 9 && o.s < d + 46 && !(o.turn && o.turn.run > 2)) list.push(o); list.sort((a, b) => a.s - b.s); }
      let n = 0; const put = (x, z, half, top, c, front) => { if (n >= CARS) return; U.uCar.value[n].set(x, z, half, top); U.uCarC.value[n].set(c.r, c.g, c.b, front ? 1 : 0); n++; };
      if (quality < 3 && R.road && own) put(px, R.back + .25, R.half || .9, 1.42, colourOf(own), false);
      for (const o of list) put(o.x, -(o.s - d), o.p.w / 2, o.type === 'car' ? 1.45 : 3, colourOf(o.obj), Math.cos(o.obj.rotation.y) > 0);
      U.uCars.value = n;
      // брызги: своя машина и соседние
      let hit = 0;
      if (running && !air && speed > 4) {
        for (const e of R.road ? [-1, 1] : [0]) { const k = waterAt(px + e * .78, d - 1.2); if (k > .4) { hit = Math.max(hit, k); if (px < CFG.roadHalf) for (const q of e ? [e] : [-1, 1]) spray.spray(px + e * .85, 1.5, q, speed, k); } }
        if (quality < 2) for (const o of list) { const v = Math.abs(o.vs || 0); if (v > 5 && o.s > d + 2 && o.s < d + 26 && Math.random() < .5) for (const e of [-1, 1]) if (waterAt(o.x + e * .8, o.s + .8) > .5) spray.spray(o.x + e * .85, -(o.s - d) - .3, e, v, .8); }
      }
      spray.update(dt, d - last, innerHeight); last = d; return hit;
    },
  };
}
