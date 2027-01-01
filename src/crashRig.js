// Авария. Кузов по-настоящему мнётся: вершины в месте удара уходят внутрь, краска сдирается. Отлетают осколки стекла,
// куски пластика и искры, из-под капота идёт пар, потом дым. Мнётся и чужая машина. Новый заезд — машина снова целая.
import * as THREE from 'three';
import { colourOf } from './puddles.js';
import { ride } from './rides.js';
import { CFG } from './config.js';

const rnd = (a, b) => a + Math.random() * (b - a), v = new THREE.Vector3(), n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const DEEP = .3;                                            // глубже этого, м, кузов не мнётся: колёса и салон не вылезают

// ---- вмятина. part: { mesh, m } — меш и его матрица в осях машины: x влево, y вверх, z вперёд, метры
function soften(part) {                                    // своя копия формы: у машин одной модели она общая
  if (part.was) return; const g = part.mesh.geometry, own = new THREE.BufferGeometry(); part.was = g;
  for (const k in g.attributes) own.setAttribute(k, g.attributes[k]); own.setIndex(g.index); for (const q of g.groups) own.addGroup(q.start, q.count, q.materialIndex);
  for (const k of ['position', 'normal', 'color']) { const s = g.attributes[k]; if (!s) continue; const o = new THREE.BufferAttribute(new Float32Array(s.count * s.itemSize), s.itemSize); for (let i = 0; i < s.count; i++) for (let j = 0; j < s.itemSize; j++) o.setComponent(i, j, s.getComponent(i, j)); own.setAttribute(k, o); }
  own.userData = { cut: true }; part.back = part.m.clone().invert(); part.turn = new THREE.Matrix3().getNormalMatrix(part.m); part.unturn = part.turn.clone().invert(); part.base = own.attributes.position.array.slice(); part.mesh.geometry = own;
}
export function restore(parts) { for (const p of parts || []) if (p.was) { p.mesh.geometry.dispose(); p.mesh.geometry = p.was; p.was = null; } }
export function dent(parts, at, dir, deep, wide) {
  // насколько сдвинуть точку p: плавная ямка и мелкие складки
  const push = (p, out) => {
    const x = (p.x - at.x) / wide, y = (p.y - at.y) / (wide * .75), z = (p.z - at.z) / wide, r = x * x + y * y + z * z; if (r >= 1) return out.set(0, 0, 0);
    const f = (1 - r) * (1 - r), fold = .72 + .3 * Math.sin(p.x * 13 + p.y * 9 + at.z * 7) * Math.cos(p.z * 11 - p.y * 15 + at.x * 5); return out.copy(dir).multiplyScalar(deep * f * fold);
  };
  const d0 = new THREE.Vector3(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), from = new THREE.Vector3();
  for (const part of parts) {
    soften(part); const g = part.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color; let hit = false;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(part.m); push(v, d0); if (d0.lengthSq() < 1e-8) continue; hit = true;
      if (N) {                                              // новая нормаль — по двум соседним точкам поверхности
        n.fromBufferAttribute(N, i).applyMatrix3(part.turn).normalize(); t1.set(Math.abs(n.y) > .8 ? 1 : 0, Math.abs(n.y) > .8 ? 0 : 1, 0).cross(n).normalize(); t2.copy(n).cross(t1);
        a.copy(v).addScaledVector(t1, .03); push(a, d1); a.add(d1).sub(v).sub(d0); b.copy(v).addScaledVector(t2, .03); push(b, d2); b.add(d2).sub(v).sub(d0); c.copy(a).cross(b).normalize(); if (c.dot(n) < 0) c.negate(); c.applyMatrix3(part.unturn).normalize(); N.setXYZ(i, c.x, c.y, c.z);
      }
      const scar = d0.length() / DEEP;
      v.add(d0); from.fromArray(part.base, i * 3).applyMatrix4(part.m); a.copy(v).sub(from); if (a.length() > DEEP) v.copy(from).addScaledVector(a.normalize(), DEEP);
      v.applyMatrix4(part.back); P.setXYZ(i, v.x, v.y, v.z);
      if (C && scar > .22 && Math.random() < scar * .9) { const k = Math.min(.8, scar), grey = .09 + Math.random() * .1; C.setX(i, C.getX(i) * (1 - k) + grey * k); C.setY(i, C.getY(i) * (1 - k) + grey * k); C.setZ(i, C.getZ(i) * (1 - k) + grey * k); }
    }
    if (hit) { P.needsUpdate = true; if (N) N.needsUpdate = true; if (C) C.needsUpdate = true; }
  }
}
// части чужой машины: кузов без колёс (у автобусов и грузовиков не мнём)
function partsOf(obj) {
  const f = obj.userData.fleet; if (!f) return null; if (obj.userData.wreck) return obj.userData.wreck;
  const body = f.near.children.find((o) => !f.wheels.includes(o)); if (!body?.geometry) return null; const q = body.quaternion.clone(); body.quaternion.identity(); body.updateMatrix(); f.near.updateMatrix(); const m = new THREE.Matrix4().makeScale(1, 1, obj.scale.z).multiply(f.near.matrix).multiply(body.matrix); body.quaternion.copy(q); body.updateMatrix();
  return obj.userData.wreck = [{ mesh: body, m }];
}
export function mend(obj) { if (obj.userData.wreck) { restore(obj.userData.wreck); obj.userData.wreck = null; } }

export function createCrashRig(scene) {
  // ---- осколки: один вызов на все
  const MAX = 130, shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .45, metalness: .1 }), MAX), bits = Array.from({ length: MAX }, () => ({ t: 9, life: 0 })); let next = 0, any = false;
  shards.count = 0; shards.visible = false; shards.frustumCulled = false; shards.castShadow = true; shards.name = 'Crash shards'; shards.userData.cut = true; shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shards.setColorAt(0, new THREE.Color()); scene.add(shards);
  // искры: яркие чёрточки
  const SP = 46, sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(.018, .018, .2), new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), SP), fire = Array.from({ length: SP }, () => ({ t: 9, life: 0 })); let spark = 0;
  sparks.count = 0; sparks.visible = false; sparks.frustumCulled = false; sparks.userData.cut = true; scene.add(sparks);
  // дым
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; { const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(.5, 'rgba(255,255,255,.32)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const map = new THREE.CanvasTexture(cv), puffs = Array.from({ length: 18 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); return { s, t: 9, life: 1 }; }); let puff = 0, wait = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), size = new THREE.Vector3(), fwd = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3(), tint = new THREE.Color();
  const GLASS = new THREE.Color(0xa9c4cf), DARK = new THREE.Color(0x15171a);
  let last = 0, mine = null;

  function scatter(x, y, z, count, colours, power, side) {
    for (let i = 0; i < count; i++) {
      const p = bits[next++ % MAX], big = i % 7 === 0; p.t = 0; p.life = rnd(1.5, 2.6); p.p = [x + rnd(-.35, .35), y + rnd(-.2, .25), z + rnd(-.25, .25)]; p.v = [side * rnd(.5, 3.5) + rnd(-2, 2), rnd(1.5, 4.8) * power, rnd(-2.5, 4) * power]; p.r = [rnd(0, 6), rnd(0, 6), rnd(0, 6)]; p.w = [rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)];
      p.s = big ? [rnd(.16, .38), .018, rnd(.1, .24)] : [rnd(.03, .1), rnd(.008, .02), rnd(.03, .09)]; p.c = (p.c || new THREE.Color()).copy(big ? colours[0] : colours[i % colours.length]);
    }
    any = true;
  }
  function flash(x, y, z, count, side, speed) { for (let i = 0; i < count; i++) { const p = fire[spark++ % SP]; p.t = 0; p.life = rnd(.18, .5); p.p = [x, y + rnd(-.1, .1), z]; p.v = [side * rnd(0, 4) + rnd(-3, 3), rnd(.5, 4.5), rnd(0, 7) + speed * .25]; } any = true; }

  return {
    // удар. hit — во что, side — боком, power 0…1, x, d — место игрока, speed — м/с
    strike(car, hit, side, power, x, d, speed, quality) {
      const R = ride(), to = Math.sign(hit.x - x) || 1, rel = hit.s + hit.p.len / 2 - d, soft = hit.p.y1 < 1.2, few = quality >= 2 ? .5 : 1;
      // место удара в осях своей машины: x влево, z вперёд
      const edge = R.half + .08, lx = side ? -to * edge : -THREE.MathUtils.clamp((Math.max(hit.x - hit.p.w / 2, x - edge) + Math.min(hit.x + hit.p.w / 2, x + edge)) / 2 - x, -edge, edge), lz = side ? THREE.MathUtils.clamp(rel, -R.back, R.front) : R.front + .05, y = side ? .62 : .58;
      const mineParts = car?.userData.parts; mine = mineParts || mine;
      if (mineParts) { dent(mineParts, { x: lx, y, z: lz }, side ? dir.set(to, -.05, 0) : dir.set(0, .12, -1).normalize(), (side ? .07 : .1) + .2 * power, side ? .75 : .85 + .35 * power); car.userData.rig?.hurt?.(side ? -to * .006 * power : 0, side ? 0 : .012 * power); }
      const theirs = hit.obj.userData.vehicle && partsOf(hit.obj), wx = x - lx, wz = -lz;
      if (theirs) { const own = Math.cos(hit.obj.rotation.y) < 0 ? 1 : -1, len = hit.p.len; // его оси: own = 1 — едет туда же
        const ox = -own * (wx - hit.x), oz = own * (d + lz - hit.s - len / 2); dent(theirs, { x: THREE.MathUtils.clamp(ox, -hit.p.w / 2, hit.p.w / 2), y: .66, z: THREE.MathUtils.clamp(oz, -len / 2, len / 2) }, side ? dir.set(-own * to, 0, 0) : dir.set(0, .1, own).normalize(), .1 + .2 * power, .95); }
      const body = car ? colourOf(car) : DARK, other = soft ? DARK : hit.obj.userData.vehicle ? colourOf(hit.obj) : DARK;
      scatter(wx, y, wz, Math.round((side ? 10 : 16 + 26 * power) * few), side ? [body, DARK, other] : [body, GLASS, DARK, other, GLASS], .6 + .6 * power, side ? -to : 0);
      if (!soft || side) flash(wx, y - .1, wz, Math.round((side ? 12 : 10 + 14 * power) * few), side ? -to : 0, speed);
    },
    repair() { restore(mine); mine = null; for (const p of [...bits, ...fire, ...puffs]) p.t = 9; for (const p of puffs) p.s.visible = false; shards.visible = sparks.visible = any = false; },
    update(dt, d, st, health, night, quality, road) {
      const dz = d - last; last = d;
      // пар и дым из-под капота: чем хуже машина, тем гуще и темнее
      if (road && health < 50) {
        wait -= dt; if (wait <= 0) { const k = 1 - health / 50; wait = (quality >= 2 ? .2 : .11) - .05 * k; const p = puffs[puff++ % puffs.length], R = ride(); p.t = 0; p.life = .8 + .7 * k; p.k = .48 + .34 * k; p.s.material.color.setHex(health < 24 ? night ? 0x3c3e44 : 0x77797d : night ? 0x6a6d74 : 0xe2e5e8); p.s.position.set(st.x + rnd(-.3, .3), st.y + .85, -R.front * .72); p.big = .6 + .55 * k; p.s.visible = true; }
      }
      for (const p of puffs) { if (p.t > 2) continue; p.t += dt / p.life; if (p.t >= 1) { p.s.visible = false; p.t = 9; continue; } p.s.position.y += (1.5 - p.t) * dt * 1.5; p.s.position.z += dz * .3 + dt * .4; p.s.scale.setScalar(p.big * (.5 + 2 * p.t)); p.s.material.opacity = p.k * Math.min(1, p.t * 6) * Math.pow(1 - p.t, .8); }
      if (!any) return; any = false; let k = 0, s = 0; const h = Math.min(dt, .04);
      for (const p of bits) {
        if (p.t >= p.life) continue; p.t += h; if (p.p[2] + dz > 9) { p.t = 9; continue; } any = true; const ground = p.p[0] > CFG.roadHalf ? CFG.curbHeight + .01 : .012;
        p.v[1] -= 15 * h; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * h; p.p[2] += dz;
        if (p.p[1] < ground) { p.p[1] = ground; if (Math.abs(p.v[1]) > 1.1) { p.v[1] *= -.32; } else { p.v[1] = 0; p.r[0] = p.r[2] = 0; } p.v[0] *= .7; p.v[2] *= .7; for (let i = 0; i < 3; i++) p.w[i] *= .55; }
        for (let i = 0; i < 3; i++) p.r[i] += p.w[i] * h; const fade = Math.min(1, (p.life - p.t) * 3);
        shards.setMatrixAt(k, m4.compose(pos.fromArray(p.p), q.setFromEuler(e.set(...p.r)), size.fromArray(p.s).multiplyScalar(fade))); shards.setColorAt(k++, p.c);
      }
      shards.count = k; shards.visible = k > 0; if (k) { shards.instanceMatrix.needsUpdate = true; shards.instanceColor.needsUpdate = true; }
      for (const p of fire) {
        if (p.t >= p.life) continue; any = true; p.t += h; p.v[1] -= 11 * h; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * h; p.p[2] += dz; if (p.p[1] < .03) { p.p[1] = .03; p.v[1] *= -.4; }
        dir.fromArray(p.v); const len = dir.length() || 1; sparks.setMatrixAt(s++, m4.compose(pos.fromArray(p.p), q.setFromUnitVectors(fwd, dir.divideScalar(len)), size.set(1, 1, (.4 + len * .16) * (1 - p.t / p.life))));
      }
      sparks.count = s; sparks.visible = s > 0; if (s) sparks.instanceMatrix.needsUpdate = true;
    },
  };
}
