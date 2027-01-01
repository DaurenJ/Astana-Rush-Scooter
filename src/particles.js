// Частицы. Две системы, по одному вызову каждая:
//  воздух — тополиный пух летом, листья осенью, лепестки весной, золотая пыль на закате; всё считает видеокарта;
//  клубы — дым шин, пыль с тротуара, выхлоп, водяная взвесь за машинами, пар и дым разбитого мотора.
// Ничего не закрывает дорогу и не влияет на игру.
import * as THREE from 'three';
import { BEND, U as BENT, straight } from './bend.js';
import { ride } from './rides.js';
import { CFG, avenue } from './config.js';

const rnd = (a, b) => a + Math.random() * (b - a), LIGHT = new THREE.Color(1, 1, 1);
const scale = { value: 800 };                               // высота кадра в точках экрана
const BEND_IN = `vec4 bendW = vec4(p, 1.);\n  ${BEND}\n  vec4 mv = viewMatrix * vec4(p, 1.); mv.xyz += viewMatrix[0].xyz * bendX;`;

// ---------- воздух ----------
const KIND = { none: -1, fluff: 0, leaf: 1, petal: 2, gold: 3 };
function createAir(scene) {
  const N = 300, seed = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) seed[i] = Math.random();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const u = { uBend: { value: BENT }, uTime: { value: 0 }, uRoll: { value: 0 }, uX: { value: 0 }, uSpeed: { value: 0 }, uKind: { value: 0 }, uH: scale, uLit: { value: LIGHT }, uSun: { value: new THREE.Color(0xffc070) } };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `
attribute vec4 aSeed; uniform vec4 uBend; uniform float uTime, uRoll, uX, uSpeed, uH; uniform int uKind; varying vec4 vC; varying vec3 vT;
void main() {
  float t = uTime, fall = uKind == 1 ? .75 + .5 * aSeed.w : uKind == 2 ? .5 + .3 * aSeed.w : uKind == 3 ? -.05 : .12 + .2 * aSeed.w, high = uKind == 3 ? 4.5 : 7.5;
  float sway = uKind == 1 ? .55 : uKind == 3 ? .25 : .8, wind = uKind == 3 ? .25 : .9;
  vec3 p;
  p.x = mod(aSeed.x * 36. + t * wind + sin(t * (.6 + aSeed.w) + aSeed.y * 40.) * sway - uX, 36.) - 18. + uX;
  p.y = mod(aSeed.y * high - t * fall, high) + .08 + .18 * sin(t * 1.7 + aSeed.x * 30.);
  p.z = mod(aSeed.z * 46. + uRoll + t * .3 + cos(t * .8 + aSeed.w * 20.) * sway * .6, 46.) - 44.;
  // машина разгоняет воздух: всё лёгкое разлетается в стороны и вверх
  float side = p.x - uX, gust = smoothstep(3.2, .4, abs(side)) * smoothstep(-5.5, -1., p.z) * smoothstep(2.6, .2, p.y) * min(1., uSpeed / 14.);
  p.x += sign(side) * gust * 1.9; p.y += gust * (.8 + aSeed.w);
  ${BEND_IN}
  gl_Position = projectionMatrix * mv; float far = -mv.z;
  float size = uKind == 1 ? .2 + .1 * aSeed.w : uKind == 2 ? .11 : uKind == 3 ? .07 + .07 * aSeed.w : .08 + .08 * aSeed.w;
  gl_PointSize = clamp(size * uH * .5 * projectionMatrix[1][1] / far, 1.5, 46.);
  vC.a = smoothstep(44., 24., far) * smoothstep(1.2, 3.5, far); vT = vec3(t * (1.2 + 2. * aSeed.w) + aSeed.x * 6.3, t * (2. + 3. * aSeed.y) + aSeed.z * 6.3, aSeed.w);
  float h = fract(aSeed.w * 7.3);
  vC.rgb = uKind == 1 ? (h < .4 ? vec3(.86, .52, .07) : h < .7 ? vec3(.74, .24, .05) : vec3(.5, .33, .1)) : uKind == 2 ? mix(vec3(1., .82, .88), vec3(1.), h) : vec3(1.);
  if (uKind == 3) vC.a *= .45 + .55 * sin(t * 2.2 + aSeed.x * 50.);
}`, fragmentShader: `
uniform int uKind; uniform vec3 uLit, uSun; varying vec4 vC; varying vec3 vT;
void main() {
  vec2 q = gl_PointCoord - .5; float a;
  if (uKind == 1 || uKind == 2) {                            // лист: поворачивается и переворачивается на лету
    float c = cos(vT.x), s = sin(vT.x); q = mat2(c, -s, s, c) * q; q.y /= max(.22, abs(cos(vT.y)));
    float w = .3 * (1. - pow(abs(q.x) * 2.1, 2.)); a = smoothstep(.03, -.02, abs(q.y) - max(0., w)) * step(abs(q.x), .48);
    a *= 1. - .35 * smoothstep(.03, .0, abs(q.y)) * float(uKind == 1);
  } else { float r = length(q); a = uKind == 3 ? smoothstep(.5, .0, r) : smoothstep(.5, .12, r) * .75; }
  a *= vC.a; if (a < .02) discard;
  vec3 col = uKind == 3 ? uSun * 1.25 : vC.rgb * uLit * (.82 + .25 * abs(sin(vT.y)));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}` });
  const points = new THREE.Points(geo, straight(mat)); points.frustumCulled = false; points.visible = false; points.name = 'Air'; points.userData.cut = true; points.renderOrder = 3; scene.add(points);
  let kind = -1, roll = 0;
  return {
    set(k) { kind = k; u.uKind.value = k; mat.blending = k === KIND.gold ? THREE.AdditiveBlending : THREE.NormalBlending; },
    update(dt, d, px, speed, quality) {
      points.visible = kind >= 0; if (!points.visible) return;
      geo.setDrawRange(0, Math.round(N * (kind === KIND.leaf || kind === KIND.petal ? .55 : 1) * (quality >= 3 ? .25 : quality >= 2 ? .45 : 1)));
      u.uTime.value = (u.uTime.value + dt) % 3600; u.uRoll.value = d % 46; u.uX.value += (px - u.uX.value) * Math.min(1, dt * 12); u.uSpeed.value = speed;
    },
  };
}

// ---------- клубы ----------
function puffMap() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 34; i++) { const a = r() * 6.28, k = Math.sqrt(r()) * 34, x = 64 + Math.cos(a) * k, y = 64 + Math.sin(a) * k, w = 14 + r() * 16, q = g.createRadialGradient(x, y, 0, x, y, w), l = 205 + r() * 50 | 0; q.addColorStop(0, `rgba(${l},${l},${l},.34)`); q.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
  return new THREE.CanvasTexture(c);
}
// life — секунд, size — от и до, м; a — плотность; rise — м/с вверх; stick — 1: остаётся на месте, 0: едет с машиной
const SORT = {
  tyre: { life: [.55, .95], size: [.45, 2.1], a: .5, rise: .75, stick: 1, color: 0xe8ebee },
  dust: { life: [.6, 1.1], size: [.35, 1.9], a: .34, rise: .55, stick: 1, color: 0xc9b596 },
  exhaust: { life: [.5, .9], size: [.14, .75], a: .22, rise: .4, stick: .9, color: 0xc4c8cc },
  diesel: { life: [.8, 1.4], size: [.3, 1.7], a: .36, rise: .8, stick: .9, color: 0x4a4b4e },
  mist: { life: [.4, .75], size: [.6, 2.6], a: .3, rise: .35, stick: .75, color: 0xdfe7ee },
  steam: { life: [.8, 1.5], size: [.35, 1.7], a: .5, rise: 1.6, stick: .3, color: 0xe6e9ec },
  smoke: { life: [.9, 1.6], size: [.4, 2.2], a: .62, rise: 1.6, stick: .3, color: 0x6d6f73 },
};
function createPuffs(scene) {
  const MAX = 190, pos = new Float32Array(MAX * 3), look = new Float32Array(MAX * 3), tint = new Float32Array(MAX * 3), list = []; const spare = [], colour = new THREE.Color();
  const geo = new THREE.BufferGeometry(), at = { position: new THREE.BufferAttribute(pos, 3), aLook: new THREE.BufferAttribute(look, 3), aTint: new THREE.BufferAttribute(tint, 3) }; for (const k in at) geo.setAttribute(k, at[k].setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uBend: { value: BENT }, uMap: { value: puffMap() }, uH: scale, uLit: { value: LIGHT } },
    vertexShader: `attribute vec3 aLook, aTint; uniform vec4 uBend; uniform float uH; varying vec3 vT; varying vec2 vR; varying float vA;
void main() { vec3 p = position; ${BEND_IN} gl_Position = projectionMatrix * mv; gl_PointSize = min(430., aLook.x * uH * .5 * projectionMatrix[1][1] / -mv.z); vT = aTint; vR = vec2(cos(aLook.z), sin(aLook.z)); vA = aLook.y * smoothstep(.8, 3.6, -mv.z); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uLit; varying vec3 vT; varying vec2 vR; varying float vA;
void main() { vec2 q = gl_PointCoord - .5; if (dot(q, q) > .25) discard; vec4 t = texture2D(uMap, mat2(vR.x, -vR.y, vR.y, vR.x) * q + .5); float a = t.a * vA; if (a < .006) discard; gl_FragColor = vec4(vT * uLit * (.72 + .3 * t.r + .14 * (.5 - gl_PointCoord.y)), a);
  #include <colorspace_fragment>
}` });
  const points = new THREE.Points(geo, straight(mat)); points.frustumCulled = false; points.visible = false; points.name = 'Puffs'; points.userData.cut = true; points.renderOrder = 2; scene.add(points);
  return {
    clear() { spare.push(...list.splice(0)); points.visible = false; },
    emit(sort, x, y, z, k = 1, vx = 0, vz = 0) {
      const S = SORT[sort]; if (list.length >= MAX) spare.push(list.shift()); const p = spare.pop() || { c: new THREE.Color() };
      p.S = S; p.x = x; p.y = y; p.z = z; p.vx = vx + rnd(-.25, .25); p.vz = vz; p.t = 0; p.life = rnd(...S.life); p.k = k; p.r = rnd(0, 6.28); p.w = rnd(-.9, .9); p.big = rnd(.85, 1.2); p.c.copy(colour.setHex(S.color)); list.push(p);
    },
    update(dt, dz) {
      let n = 0, keep = 0;
      for (const p of list) {
        p.t += dt / p.life; if (p.t >= 1 || p.z > 6) { spare.push(p); continue; } list[keep++] = p;
        const S = p.S, slow = Math.exp(-dt * 2.6); p.vx *= slow; p.vz *= slow; p.x += p.vx * dt; p.y += S.rise * (1.15 - p.t * .6) * dt; p.z += dz * S.stick + p.vz * dt; p.r += p.w * dt;
        const grow = 1 - (1 - p.t) * (1 - p.t), i = n * 3; pos[i] = p.x; pos[i + 1] = p.y; pos[i + 2] = p.z; look[i] = (S.size[0] + (S.size[1] - S.size[0]) * grow) * p.big * 1.25; look[i + 1] = S.a * p.k * Math.min(1, p.t * 9) * Math.pow(1 - p.t, 1.25); look[i + 2] = p.r; tint[i] = p.c.r; tint[i + 1] = p.c.g; tint[i + 2] = p.c.b; n++;
      }
      list.length = keep; points.visible = n > 0; geo.setDrawRange(0, n); if (n) for (const k in at) { at[k].clearUpdateRanges(); at[k].addUpdateRange(0, n * 3); at[k].needsUpdate = true; }
    },
  };
}

export function createParticles(scene, renderer) {
  const air = createAir(scene), puffs = createPuffs(scene), size = new THREE.Vector2(), owed = new Map(); let last = 0, rain = false, wasUp = false, vWas = 0;
  // rate клубов в секунду, без привязки к частоте кадров
  const due = (key, rate, dt) => { const v = (owed.get(key) || 0) + rate * dt, n = Math.floor(v); owed.set(key, v - n); return n; };
  return {
    emit: puffs.emit, clear() { puffs.clear(); owed.clear(); wasUp = false; },
    // погода и время суток решают, что летает в воздухе и каким светом освещены клубы
    set({ rain: wet, night, period, season, winter }) {
      rain = wet; const warm = period === 'sunset' || period === 'dawn';
      air.set(wet || winter ? KIND.none : season === 'autumn' ? KIND.leaf : season === 'spring' && !night ? KIND.petal : warm && !night ? KIND.gold : season === 'summer' && !night ? KIND.fluff : KIND.none);
      LIGHT.setHex(night ? 0x5f6470 : wet ? 0xb4bac0 : period === 'sunset' ? 0xffdcb4 : period === 'dawn' ? 0xf3e2d6 : 0xffffff);
    },
    update(dt, d, st, speed, obstacles, quality, running) {
      renderer.getDrawingBufferSize(size); scale.value = size.y; const dz = THREE.MathUtils.clamp(d - last, -1, 6); last = d; if (!(dt > 0)) return;
      const R = ride(), few = quality >= 2 ? .4 : 1, back = R.back, px = st.x, gas = (speed - vWas) / dt; vWas = speed;
      if (running && R.road && !st.air) {
        const up = px > CFG.roadHalf + .2 || avenue.wide && px < avenue.left - .2;
        if (up !== wasUp) { wasUp = up; if (speed > 5 && !rain) for (let i = 0; i < 7 * few; i++) puffs.emit('dust', px + rnd(-.8, .8), .15, rnd(-1, back), .9, rnd(-1.5, 1.5)); }
        if (up && !rain && speed > 5) for (let n = due('dust', 20 * few, dt); n--;) puffs.emit('dust', px + (n % 2 ? .65 : -.65), .28, back - .1, .35 + .5 * Math.min(1, speed / 20), rnd(-.6, .6));
        // разгон с малой скорости — выхлоп виден
        if (speed < 11 && gas > .2) for (let n = due('exhaust', 15 * few, dt); n--;) puffs.emit('exhaust', px + (n % 2 ? .42 : -.42), .3, back + .1, 1, 0, 1.2);
        if (rain && speed > 7) for (let n = due('mist', 16 * few, dt); n--;) puffs.emit('mist', px + (n % 2 ? .75 : -.75), .25, back, .55 * Math.min(1, speed / 22), rnd(-.5, .5));
      }
      if (quality < 3) for (const o of obstacles) {
        const z = -(o.s - d); if (z < -46 || z > 3 || !o.obj.userData.vehicle || o.hurt || !o.obj.visible || o.turn) continue;
        const v = Math.abs(o.vs || 0), own = Math.cos(o.obj.rotation.y) < 0, tail = own ? z + .15 : z - o.p.len - .15;
        if (rain && v > 6) { if (Math.random() < dt * 11 * few) puffs.emit('mist', o.x + (Math.random() < .5 ? -.75 : .75), .28, tail, Math.min(1, v / 16), 0); }
        else if (o.bay && v < 6.5 && v > .1) { if (Math.random() < dt * 15 * few) puffs.emit(o.type === 'bus' ? 'diesel' : 'exhaust', o.x + .7, .4, tail, 1, 0, .8); }
        else if (!rain && v < 3 && z > -28 && o.crowd && Math.random() < dt * 5 * few) puffs.emit('exhaust', o.x + .5, .3, tail, .8, 0, .5);
      }
      puffs.update(dt, dz);
    },
  };
}
