// Толпа на тротуарах. Движения каждого облика (шаг, стойка, бег) заранее сняты в картинку: строка — кадр,
// столбец — вершина. Видеокарта сама берёт оттуда позу, поэтому у каждого прохожего свой шаг, а весь облик
// рисуется одним вызовом. Чем дальше человек, тем проще фигура (три уровня).
// Люди ходят парами и поодиночке, стоят компаниями, расходятся друг с другом и отбегают от машины на тротуаре.
// Только вид: на столкновения не влияет.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePed } from './people.js';
import { ride } from './rides.js';
import { CFG } from './config.js';

const LOOKS = [['man', 'Business_Male_02'], ['woman', 'Female_Adult_03'], ['youth', 'Male_Adult_09'], ['woman', 'Business_Female_03'], ['man', 'Male_Adult_07'],
  ['girl', 'Female_Adult_12'], ['elder', 'Female_Adult_06'], ['man', 'Male_Adult_02'], ['woman', 'Female_Adult_02'], ['man', 'Male_Adult_20'],
  ['schoolgirl'], ['girl', 'Female_Adult_05'], ['man', 'Business_Male_06'], ['elder', 'Male_Adult_14'], ['schoolboy']];
const CLIPS = [['Walk', 16], ['Idle', 16], ['Run', 12]], ROWS = CLIPS.reduce((n, c) => n + c[1], 0);
const ROW = { walk: [0, 16], idle: [16, 16], run: [32, 12] };
const STRIDE = { walk: 1.4, run: 2.7 };                    // метров за цикл
const AMOUNT = [150, 130, 100, 64], KINDS = [15, 15, 10, 7];  // сколько людей и обликов при каждом качестве графики
const MAX = 172, REACH = 128, LOD = [14, 36, REACH];       // границы уровней, м
const SIZE = [[1900, .012], [750, .035], [260, .12]];      // треугольников в фигуре и допустимая погрешность
// куртки и рубашки: первый ноль — одежда как в модели
const CLOTH = [0x2b3f5c, 0x7c2f33, 0x35594a, 0xc9b48c, 0x4b4f57, 0xb8793a, 0x5a4570, 0xd9d6cd, 0x27707a, 0x1f2328].map((c) => new THREE.Color(c));

const HEAD = `
uniform highp sampler2D uPose; uniform sampler2D uPoseN;
attribute vec4 aAnim;
vec3 crowdAt() { float f = aAnim.z * aAnim.y; int a = int(aAnim.x + floor(f)), b = int(aAnim.x + mod(floor(f) + 1.0, aAnim.y));
  return mix(texelFetch(uPose, ivec2(gl_VertexID, a), 0).xyz, texelFetch(uPose, ivec2(gl_VertexID, b), 0).xyz, fract(f)); }
`;
function dressed(source, pose) {
  const m = source.clone(), old = source.onBeforeCompile, key = source.customProgramCacheKey?.() || '';
  m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r);
    s.uniforms.uPose = { value: pose[0] }; s.uniforms.uPoseN = { value: pose[1] };
    s.vertexShader = HEAD + `attribute vec4 aPaint; attribute float aTop; attribute vec4 aCloth; varying vec4 vPaint, vCloth; varying float vTop;\n` + s.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = texelFetch(uPoseN, ivec2(gl_VertexID, int(aAnim.x + floor(aAnim.z * aAnim.y))), 0).xyz * 2.0 - 1.0;
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(1.0, 0.0, 0.0);
#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = crowdAt(); vPaint = aPaint; vCloth = aCloth; vTop = aTop;');
    s.fragmentShader = 'varying vec4 vPaint, vCloth; varying float vTop;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { // перекрашиваем верх одежды, кожу узнаём по тёплому оттенку и не трогаем
    vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .59, .11)), warm = smoothstep(.16, .34, (c.r - c.b) / (c.r + .02)) * step(c.g, c.r);
    diffuseColor.rgb = mix(c, vCloth.rgb * (.35 + 2.2 * sqrt(l)) * .8, vCloth.a * smoothstep(.35, .65, vTop) * (1.0 - warm));
    diffuseColor.rgb = mix(diffuseColor.rgb, vPaint.rgb, vPaint.a);
  }`);
  };
  m.customProgramCacheKey = () => 'crowd' + key;
  return m;
}
function shade(pose) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => { s.uniforms.uPose = { value: pose[0] }; s.uniforms.uPoseN = { value: pose[1] }; s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = crowdAt();'); };
  m.customProgramCacheKey = () => 'crowdShade';
  return m;
}

export function createCrowd(scene) {
  const looks = [], ready = [], people = [], v = new THREE.Vector3(), w = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const rnd = (a, b) => a + Math.random() * (b - a), toHalf = THREE.DataUtils.toHalfFloat;
  let job = 0, tick = 0, on = false, simplify = false, mood = 1, wet = false;
  const far = { '-1': 0, 1: 0 };
  MeshoptSimplifier.ready?.then(() => { simplify = MeshoptSimplifier.supported !== false; }).catch(() => {});

  // ---- подготовка облика: собрать части в одну фигуру, упростить, снять движения
  function begin(i) {
    const [kind, model] = LOOKS[i], ped = makePed({ kind, model }), L = looks[i] = { ped, kind };
    if (!ped) return;
    const src = []; let body = null;
    ped.userData.ped.shot?.('Walk', 0); ped.updateMatrixWorld(true);
    ped.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position || o.userData.cold && !CFG.snow || !o.visible && !o.userData.cold) return;
      if (o.material.map && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o;
      src.push(o);
    });
    if (!body) body = src[0];
    const from = [], pos = [], index = [];                   // from: [часть, её вершина]
    for (const o of src) {
      const P = o.geometry.attributes.position, I = o.geometry.index, base = from.length; if (o.isSkinnedMesh) o.skeleton.update();
      for (let k = 0; k < P.count; k++) { from.push([o, k]); corner(o, k, v); pos.push(v.x, v.y, v.z); }
      for (let k = 0, n = I ? I.count : P.count; k < n; k++) index.push(base + (I ? I.getX(k) : k));
    }
    const P = new Float32Array(pos), lods = []; let cur = new Uint32Array(index);
    for (const [want, error] of SIZE) {
      if (simplify && cur.length > want * 3) { const [r] = MeshoptSimplifier.simplify(cur, P, 3, want * 3, error); if (r.length > 90 && r.length < cur.length) cur = r; }
      lods.push(cur);
    }
    // оставляем только вершины, которые нужны самой подробной фигуре
    const map = new Map(), keep = []; for (const k of lods[0]) if (!map.has(k)) { map.set(k, keep.length); keep.push(k); }
    const n = keep.length, uv = new Float32Array(n * 2), paint = new Float32Array(n * 4), top = new Float32Array(n), rest = new Float32Array(n * 3);
    let tall = 0; for (const k of keep) tall = Math.max(tall, pos[k * 3 + 1]);
    const c = new THREE.Color();
    keep.forEach((k, j) => {
      const [o, a] = from[k], G = o.geometry.attributes, y = pos[k * 3 + 1] / tall;
      if (G.uv) { uv[j * 2] = G.uv.getX(a); uv[j * 2 + 1] = G.uv.getY(a); }
      if (o.material !== body.material) { c.copy(o.material.color); if (G.color) { c.r *= G.color.getX(a); c.g *= G.color.getY(a); c.b *= G.color.getZ(a); } paint.set([c.r, c.g, c.b, 1], j * 4); }
      top[j] = y > (/Business/.test(model) ? .49 : .56) && y < .835 ? 1 : 0; rest.set([pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]], j * 3);
    });
    L.verts = keep.map((k) => from[k]); L.n = n;
    L.at = new Uint16Array(n * ROWS * 4); L.no = new Uint8Array(n * ROWS * 4);
    const tex = (data, type) => { const t = new THREE.DataTexture(data, n, ROWS, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    L.pose = [tex(L.at, THREE.HalfFloatType), tex(L.no, THREE.UnsignedByteType)];
    const mat = dressed(body.material, L.pose), dark = shade(L.pose);
    const same = { position: new THREE.BufferAttribute(rest, 3), normal: new THREE.BufferAttribute(new Float32Array(n * 3), 3), uv: new THREE.BufferAttribute(uv, 2), aPaint: new THREE.BufferAttribute(paint, 4), aTop: new THREE.BufferAttribute(top, 1) };
    L.lods = lods.map((idx, level) => {
      const g = new THREE.BufferGeometry(); for (const k in same) g.setAttribute(k, same[k]);
      g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx, (k) => map.get(k)), 1)); g.userData.cut = true;
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage), cloth = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aAnim', anim); g.setAttribute('aCloth', cloth);
      const mesh = new THREE.InstancedMesh(g, mat, MAX); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = dark; mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.name = 'Crowd'; mesh.userData.cut = true;
      return { mesh, anim, cloth, n: 0, level };
    });
  }
  function corner(o, k, out, push) {
    out.fromBufferAttribute(o.geometry.attributes.position, k);
    if (push) { w.fromBufferAttribute(o.geometry.attributes.normal, k); out.addScaledVector(w, push); }
    if (o.isSkinnedMesh) o.applyBoneTransform(k, out);
    return out.applyMatrix4(o.matrixWorld);
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  function shoot(L, row) {
    let r = row, k = 0; while (r >= CLIPS[k][1]) r -= CLIPS[k++][1];
    L.ped.userData.ped.shot(CLIPS[k][0], r / CLIPS[k][1]); L.ped.updateMatrixWorld(true);
    const seen = new Set();
    L.verts.forEach(([o, i], j) => {
      if (o.isSkinnedMesh && !seen.has(o)) { seen.add(o); o.skeleton.update(); }
      const at = (row * L.n + j) * 4; corner(o, i, a);
      L.at[at] = toHalf(a.x); L.at[at + 1] = toHalf(a.y); L.at[at + 2] = toHalf(a.z); L.at[at + 3] = 15360;
      if (o.geometry.attributes.normal) { corner(o, i, b, .02).sub(a).normalize(); L.no[at] = b.x * 127 + 128; L.no[at + 1] = b.y * 127 + 128; L.no[at + 2] = b.z * 127 + 128; } else L.no[at + 1] = 255;
    });
  }
  // маленькая порция работы за кадр: облик готов через ROWS порций
  function bakeNext() {
    if (job >= LOOKS.length * ROWS) return;
    const i = Math.floor(job / ROWS), row = job % ROWS;
    if (!looks[i]) { begin(i); if (!looks[i].ped?.userData.ped.shot) { job = (i + 1) * ROWS; return; } return; }
    const L = looks[i]; shoot(L, row); job++;
    if (row === ROWS - 1) {
      for (const t of L.pose) t.needsUpdate = true;
      for (const l of L.lods) scene.add(l.mesh);
      L.ped.userData.ped.mixer.stopAllAction(); L.ped = L.verts = null; ready.push(i);
    }
  }

  // ---- зонты в дождь
  const top = new THREE.SphereGeometry(.56, 10, 3, 0, Math.PI * 2, 0, 1.15), stick = new THREE.CylinderGeometry(.011, .011, 1.05, 4);
  top.scale(1, .62, 1); top.translate(0, 1.8, 0); stick.translate(0, 1.6, 0); const dome = mergeGeometries([top, stick]); dome.translate(-.14, 0, .16); dome.userData.cut = true;
  const brolly = new THREE.InstancedMesh(dome, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .5 }), MAX);
  brolly.count = 0; brolly.visible = false; brolly.frustumCulled = false; brolly.userData.cut = true; brolly.name = 'Umbrellas'; brolly.setColorAt(0, CLOTH[0]); scene.add(brolly);

  // ---- люди
  function person(s, side, x, dir, pace, act) {
    const p = people.find((q) => !q.live) || (people.length < MAX ? (people.push({}), people.at(-1)) : null); if (!p) return null;
    return Object.assign(p, { live: true, s, side, line: x, off: x, offV: 0, push: 0, dir, pace, act, look: -1, phase: Math.random(), size: rnd(.95, 1.05), turn: act === 'idle' ? 0 : dir > 0 ? Math.PI : 0,
      calm: act, scared: false, stare: 0, stop: null, ready: 0, bus: null, space: Math.random(), cloth: Math.random() < .3 ? null : CLOTH[(Math.random() * CLOTH.length) | 0], wet: Math.random() < .6 });
  }
  let crew = 0;
  // off — метры от линии прогулки: плюс к домам, минус к дороге; room — докуда можно, дальше клумбы
  let room = .65;
  function band() { const edge = ride().road ? -1.35 : -.15, u = Math.random(); return edge + (room - edge) * (ride().road ? Math.sqrt(u) : u); }
  function group(s, side, free, blocked) {
    if (api.street?.(side, s, 8)) return 0;
    const kind = Math.random(), dir = Math.random() < .5 ? -1 : 1, pace = rnd(.95, 1.6), id = ++crew;
    if ((kind < .2 ? [0] : [0, 7, 14]).some((u) => blocked(side, s + dir * u))) return 0;
    const made = [];
    if (kind < .2 && free >= 3) {                            // компания стоит и разговаривает
      const n = Math.random() < .5 ? 3 : 2, x = Math.max(ride().road ? -1 : .1, room - rnd(.45, 1)), a0 = Math.random() * 7;
      for (let i = 0; i < n; i++) { const q = a0 + i / n * Math.PI * 2, p = person(s + Math.cos(q) * .52, side, x + Math.sin(q) * .5, 1, 0, 'idle'); if (p) { p.turn = Math.atan2(-Math.sin(q) * side, Math.cos(q)); p.rest = p.turn; made.push(p); } }
    } else if (kind < .5 && free >= 2) {                     // пара рядом
      const x = Math.max(ride().road ? -1 : .1, Math.min(room, band()) - .3); for (const e of [-.3, .3]) { const p = person(s + rnd(-.12, .12), side, x + e, dir, pace, 'walk'); if (p) made.push(p); }
    } else { const p = person(s, side, band(), dir, pace, 'walk'); if (p) made.push(p); }
    for (const p of made) p.crew = id;
    return made.length;
  }
  // где-то людно, где-то почти пусто
  const busy = (s, side) => Math.max(.25, 1 + .55 * Math.sin(s / 47 + side * 2) + .4 * Math.sin(s / 19 + side));
  function fill(d, amount, blocked) {
    let live = 0; for (const p of people) if (p.live && p.stop === null) live++;
    for (const side of [-1, 1]) {
      far[side] = Math.max(far[side], d + 4);
      for (let i = 0; i < 40 && far[side] < d + REACH * .97 && live < amount; i++) { const n = group(far[side], side, amount - live, blocked); live += n; far[side] += n ? n * REACH * 2 / amount / mood / busy(far[side], side) * rnd(.5, 1.5) : 5; }
    }
  }
  // ---- остановка: люди ждут под навесом и рядом с ним, а когда автобус стоит с открытыми дверями — идут садиться
  // место: вдоль тротуара от середины навеса (плюс — навстречу игроку) и поперёк (плюс — к дороге)
  const PLACES = [[1.3, -.2], [3.7, .1], [-1.9, -.1], [4.6, -.5], [-3.5, .2], [7.3, .55], [8, .95], [9.1, .7], [7.9, .35], [-4.3, -.5], [9.9, .75]];
  const served = { '-1': null, 1: null };
  function wait(d, amount, xOf, list) {
    for (const side of [-1, 1]) for (const stop of list(side)) {
      const at = d - stop.obj.position.z; if (at < d + 2 || at > d + REACH || served[side] !== null && Math.abs(served[side] - at) < 20) continue;
      served[side] = at;
      const spots = [...PLACES].sort(() => Math.random() - .5).slice(0, Math.round((4 + Math.random() * 5) * Math.min(1, amount / 110)));
      for (const [along, across] of spots) {
        const x = stop.obj.position.x - side * (across + rnd(-.12, .12)), p = person(at - along + rnd(-.15, .15), side, side * (x - xOf(side)), 1, 0, 'idle'); if (!p) return;
        // смотрят на дорогу или туда, откуда придёт автобус
        p.turn = p.rest = Math.atan2(-side * rnd(.25, 1), side * rnd(-.2, 1)); p.crew = ++crew; p.stop = at; p.ready = Math.random() < .65 ? rnd(.2, 4.5) : Infinity;
      }
    }
  }
  // дверь ближе всего к человеку у стоящего автобуса
  function door(p, buses, xOf) {
    let best = null, near = 16;
    for (const o of buses) if ((o.type === 'bus' || !o.taken) && (o.x * p.side > 0 || p.side < 0 && o.x < -8)) for (const u of o.type === 'bus' ? [.2, .52, .84] : [.4]) { const s = o.s + o.p.len * u, e = Math.abs(s - p.s); if (e < near) { near = e; best = { o, s, off: p.side * (o.x + p.side * 1.3 - xOf(p.side)) }; } }
    return best;
  }
  function reset(d) { served[1] = served[-1] = null; for (const p of people) p.live = false; far[1] = far[-1] = d + 3; on = true; }

  // встречные расходятся: каждый чуть сторонится
  function part() {
    for (const p of people) if (p.live) p.push *= .8;
    for (let i = 0; i < people.length; i++) {
      const p = people[i]; if (!p.live) continue;
      for (let j = i + 1; j < people.length; j++) {
        const q = people[j]; if (!q.live || q.side !== p.side || q.crew === p.crew || Math.abs(q.s - p.s) > 2.2) continue;
        const dx = q.off - p.off, gap = .72 - Math.abs(dx); if (gap <= 0) continue;
        const e = gap * .28 * (dx < 0 || dx === 0 && p.s < q.s ? 1 : -1); if (p.act !== 'idle') p.push += e; if (q.act !== 'idle') q.push -= e;
      }
    }
  }

  // xOf(side) — где на этой улице гуляют; d — дистанция игрока, px — где он на дороге, speed — м/с
  function update(dt, d, quality, xOf, blocked, moving, px = 0, speed = 0) {
    tick++;
    if (!moving) { bakeNext(); bakeNext(); } else if (tick % 2 === 0) bakeNext();
    for (const i of ready) for (const l of looks[i].lods) l.n = 0;
    if (!on) reset(d);
    const q = Math.min(3, Math.max(0, quality | 0)), amount = Math.round(AMOUNT[q] * mood), kinds = ready.filter((i) => i < KINDS[q]);
    for (const p of people) if (p.live && (p.s < d - 7 || p.s > d + REACH + 20)) p.live = false;
    room = xOf.room ?? .65; if (api.stops) wait(d, amount, xOf, api.stops);
    fill(d, amount, blocked);
    if (moving && tick % 2 === 0) part();
    const road = ride().road; let drops = 0;
    if (kinds.length) for (const p of people) {
      if (!p.live) continue;
      if (p.look < 0) { const mates = people.filter((m) => m.live && m.crew === p.crew && m.look >= 0).map((m) => m.look); for (let t = 0; t < 6 && (p.look < 0 || mates.includes(p.look)); t++) p.look = kinds[(Math.random() * kinds.length) | 0];   // в паре не бывает близнецов
        if (LOOKS[p.look][0].startsWith('school')) { p.cloth = null; } }
      const ahead = p.s - d, base = xOf(p.side), x = base + p.side * p.off, L = looks[p.look];
      // машина едет по тротуару — отбегаем к домам, потом стоим и смотрим ей вслед
      const danger = road && moving && speed > 3 && ahead > -4 && ahead < Math.max(13, speed * 1.5) && p.side * (x - px) < (p.stop === null ? 1.9 : 1.5) && !(p.stop !== null && p.off >= p.line - .3) && p.side * px > p.side * base - 3.2;
      if (danger) { p.scared = true; p.stare = rnd(1, 2.4); } else if (p.scared) { p.stare -= dt; if (p.stare < 0) { p.scared = false; p.act = p.calm; } }
      if (p.stop !== null && moving && !p.scared && p.ready < 99 && ahead < 100) {
        if (p.bus && !api.buses.includes(p.bus.o)) { p.bus = null; p.calm = 'idle'; p.ready = Infinity; }   // уехал без него
        if (!p.bus) { const at = door(p, api.buses, xOf); if (at && (p.ready -= dt) < 0) { if (at.o.type !== 'bus') at.o.taken = true; p.bus = at; p.calm = 'walk'; } }
        else {
          p.bus.o.boarding = .3;
          const ds = p.bus.s - p.s, dx = p.bus.off - p.off, way = Math.hypot(ds, dx);
          if (way < .3) { p.live = false; continue; }          // вошёл
          const go = Math.min(1, 1.25 * dt / way); p.s += ds * go; p.off += dx * go; p.offV = 0; p.turn += Math.atan2(Math.sin(Math.atan2(p.side * dx, -ds) - p.turn), Math.cos(Math.atan2(p.side * dx, -ds) - p.turn)) * (1 - Math.exp(-dt * 6));
        }
      }
      const boards = p.bus && !p.scared;
      const goal = boards ? p.off : p.scared ? p.stop === null ? Math.max(p.line, room * (.25 + .75 * p.space)) : p.line : p.line + THREE.MathUtils.clamp(p.push, -.7, .7), k = danger ? 5.5 : p.scared ? 3 : 2;
      const h = Math.min(.033, dt); p.offV += (k * k * (goal - p.off) - 2 * k * p.offV) * h; p.offV = Math.max(-4.2, Math.min(4.2, p.offV)); p.off += p.offV * h;
      const rush = Math.abs(p.offV);
      p.act = p.scared ? rush > 1.3 ? 'run' : rush > .25 ? 'walk' : 'idle' : p.calm === 'idle' && rush > .25 ? 'walk' : p.calm;
      if (boards) p.act = 'walk';
      // въезд на боковую улицу: пока машина сворачивает — ждём у края, кто уже на «зебре» — поторапливается
      let hold = false, hurry = 1;
      if (moving && p.stop === null && !p.scared && p.calm === 'walk' && ahead < 90 && api.turning?.size) { const S = api.turning.get(p.side); if (S !== undefined) { const e = (S - p.s) * p.dir; if (e > 4.9 && e < 6.6) hold = true; else if (Math.abs(S - p.s) <= 4.9) hurry = 1.9; } }
      if (hold) p.act = 'idle'; else if (hurry > 1) p.act = 'run';
      const step = moving && !p.scared && !hold ? p.pace * hurry : 0; p.s += p.dir * step * dt;
      // модель смотрит на +z, вперёд по улице — это −z
      const face = p.scared && p.act === 'idle' ? Math.atan2(px - x, d - p.s > 0 ? 3 : 6) : p.calm === 'idle' && p.act === 'idle' ? p.rest : Math.atan2(p.side * p.offV, -p.dir * step || .001);
      if (!boards) p.turn += Math.atan2(Math.sin(face - p.turn), Math.cos(face - p.turn)) * (1 - Math.exp(-dt * (p.scared ? 11 : 5)));
      const pace = boards ? 1.25 : Math.hypot(step, rush);
      if (moving) p.phase = (p.phase + dt * (p.act === 'idle' ? .16 : p.act === 'run' ? Math.max(2.4, pace) / STRIDE.run : pace / STRIDE.walk / p.size)) % 1;
      if (ahead > REACH || ahead < -6) continue;
      const l = L.lods[ahead < LOD[0] ? 0 : ahead < LOD[1] ? 1 : 2], n = l.n++;
      m4.makeRotationY(p.turn); m4.scale(v.setScalar(p.size)); m4.setPosition(base + p.side * p.off, xOf.y, -ahead);
      l.mesh.setMatrixAt(n, m4); l.anim.setXYZW(n, ROW[p.act][0], ROW[p.act][1], p.phase, 0);
      if (p.cloth) l.cloth.setXYZW(n, p.cloth.r, p.cloth.g, p.cloth.b, 1); else l.cloth.setXYZW(n, 0, 0, 0, 0);
      if (wet && p.wet && ahead < 70 && p.act !== 'run') { brolly.setMatrixAt(drops, m4); brolly.setColorAt(drops++, p.cloth || CLOTH[9]); }
    }
    brolly.count = drops; brolly.visible = drops > 0; if (drops) { brolly.instanceMatrix.needsUpdate = true; brolly.instanceColor.needsUpdate = true; }
    for (const i of ready) for (const l of looks[i].lods) {
      const mesh = l.mesh; mesh.count = l.n; mesh.visible = l.n > 0; mesh.castShadow = l.level === 0 && quality < 2;
      if (!l.n) continue;
      for (const at of [mesh.instanceMatrix, l.anim, l.cloth]) { at.clearUpdateRanges(); at.addUpdateRange(0, l.n * at.itemSize); at.needsUpdate = true; }
    }
  }
  // в дождь и ночью людей меньше
  const weather = (rain, night) => { wet = rain; mood = (rain ? .65 : 1) * (night ? .8 : 1); };
  const api = { stops: null, buses: [], street: null, turning: null, update, reset, weather, get looks() { return looks; }, get people() { return people; } };
  return api;
}
