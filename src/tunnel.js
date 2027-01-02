// Туннель: в городе улица ныряет под квартал, в степи трасса проходит сквозь холм.
// Полумрак внутри считает видеокарта (bend.js, uTun): темнеет всё, что внутри, — дорога, машины, стены, — и по всему бегут полосы света от ламп.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG, avenue } from './config.js';
import { TUN, TUNX, tunnelWall, tunnelLamp } from './bend.js';
import { NARROW, ride } from './rides.js';

export const LEN = 150;                                    // длина, м
const R = CFG.roadHalf, L = avenue.left, WR = R + 1.3, WL = L - 1.3, TOP = 6.6, MID = (WL + WR) / 2, WIDE = WR - WL, STEP = 5;
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; return q; };
// завиток «қошқар мүйіз»: два рога в обе стороны от середины
function horns(g, x, y, s) {
  g.lineWidth = s * .2; g.lineCap = 'round'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x, y + s * .62); g.bezierCurveTo(x, y - s * .1, x + d * s * .1, y - s * .62, x + d * s * .5, y - s * .55); g.bezierCurveTo(x + d * s * .95, y - s * .46, x + d * s * .86, y + s * .2, x + d * s * .48, y + s * .12); g.stroke(); }
  g.beginPath(); g.moveTo(x - s * .34, y + s * .62); g.lineTo(x + s * .34, y + s * .62); g.stroke();
}

export function createTunnel(scene, { world, landmarks, audio }) {
  let set = null, from = null, wild = false, night = false, winter = false, k = 0; const open = 1e6;
  const S = world.samples;

  function build() {
    const g = new THREE.Group(); g.name = 'Tunnel'; g.visible = false; const add = (geo, m, parent = g) => { const o = new THREE.Mesh(geo, m); parent.add(o); return o; };
    // лента вдоль дороги: профиль [x, y, v] продолжен на всю длину, v — место по высоте рисунка
    const strip = (rows, z0, z1, tile) => {
      const pos = [], uv = [], idx = [], n = Math.ceil((z1 - z0) / STEP), w = rows.length; for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; rows.forEach(([x, y, v]) => { pos.push(x, y, -z); uv.push(z / tile, v); }); if (i) for (let j = 1; j < w; j++) { const a = i * w + j, b = a - w; idx.push(b - 1, b, a, b - 1, a, a - 1); } }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals(); return q;
    };
    // ---------- стены ----------
    const tiles = canvas(1024, 512, (c, w, h) => {
      c.fillStyle = '#e9e6dd'; c.fillRect(0, 0, w, h); const Y = (m) => h - h * m / TOP;
      c.fillStyle = '#5d6063'; c.fillRect(0, Y(1.05), w, h); c.fillStyle = '#d9a72c'; c.fillRect(0, Y(1.16), w, 9);
      c.fillStyle = '#138a97'; c.fillRect(0, Y(4.1), w, Y(2.9) - Y(4.1)); c.strokeStyle = '#f5d77a'; for (let i = 0; i < 8; i++) horns(c, 64 + i * 128, Y(3.5) - 1, 62);
      c.fillStyle = '#f5d77a'; c.fillRect(0, Y(4.16), w, 4); c.fillRect(0, Y(2.9), w, 4);
      c.fillStyle = 'rgba(60,64,68,.34)'; for (let x = 0; x < w; x += 128) c.fillRect(x, 0, 3, Y(4.16)); for (let x = 0; x < w; x += 128) c.fillRect(x, Y(2.86), 3, Y(1.18) - Y(2.86)); c.fillRect(0, Y(5.2), w, 3); c.fillRect(0, Y(2), w, 3);
      const sh = c.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(20,22,26,.5)'); sh.addColorStop(.3, 'rgba(20,22,26,0)'); sh.addColorStop(.8, 'rgba(20,22,26,0)'); sh.addColorStop(1, 'rgba(20,22,26,.45)'); c.fillStyle = sh; c.fillRect(0, 0, w, h);
    }); tiles.wrapS = THREE.RepeatWrapping;
    const side = (x) => [[x, 0, 0], [x, TOP * .5, .5], [x, TOP, 1]];
    add(mergeGeometries([strip(side(WL), 0, LEN, 12), strip(side(WR), 0, LEN, 12)]), tunnelWall(new THREE.MeshBasicMaterial({ map: tiles, side: THREE.DoubleSide })));
    // ---------- потолок, обочины, вентиляторы, короба ----------
    const list = [], dye = (q, hex) => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); const c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(q); };
    dye(strip([[WL, TOP, 0], [WL + 1, TOP + .5, 0], [WR - 1, TOP + .5, 0], [WR, TOP, 0]], 0, LEN, 9), 0x4b4f54);
    dye(strip([[R - .02, .012, 0], [WR, .012, 0]], -1, LEN + 1, 9), 0x606468); dye(strip([[WL, .012, 0], [L + .02, .012, 0]], -1, LEN + 1, 9), 0x606468);
    for (const x of [WL + .35, WR - .35]) dye(strip([[x - .14, 5.5, 0], [x + .14, 5.5, 0], [x + .14, 5.75, 0]], 0, LEN, 9), 0x33373b);
    for (let z = 24; z < LEN; z += 48) for (const x of [MID - 4.6, MID + 4.6]) { const f = new THREE.CylinderGeometry(.52, .52, 3.2, 14); f.rotateX(Math.PI / 2); f.translate(x, TOP - .2, -z); dye(f, 0x8d9499); for (const e of [-1.62, 1.62]) { const r = new THREE.CircleGeometry(.44, 14); if (e < 0) r.rotateY(Math.PI); r.translate(x, TOP - .2, -z + e); dye(r, 0x181b1e); } }
    add(mergeGeometries(list), tunnelWall(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    // ---------- лампы: два ряда на потолке, светятся сами ----------
    const lamps = []; for (let z = 4; z < LEN; z += 8) for (const x of [MID - 4.7, MID + 4.7]) { const q = new THREE.PlaneGeometry(.42, 3.4); q.rotateX(Math.PI / 2); q.translate(x, TOP + .44, -z); lamps.push(q); }
    for (let z = 8; z < LEN; z += 16) for (const x of [WL + .04, WR - .04]) { const q = new THREE.PlaneGeometry(.5, .16); q.rotateY(x < MID ? Math.PI / 2 : -Math.PI / 2); q.translate(x, .8, -z); lamps.push(q); }
    add(mergeGeometries(lamps), tunnelLamp(new THREE.MeshBasicMaterial({ color: 0xffe9c4, toneMapped: false })));
    const way = canvas(256, 96, (c, w, h) => { c.fillStyle = '#0c8f4a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 46px Arial, sans-serif'; c.fillText('ШЫҒУ →', w / 2, h / 2 + 3); });
    const exits = []; for (let z = 36; z < LEN; z += 40) for (const x of [WL + .05, WR - .05]) { const q = new THREE.PlaneGeometry(1.7, .64); q.rotateY(x < MID ? Math.PI / 2 : -Math.PI / 2); q.translate(x, 2.3, -z); exits.push(q); }
    add(mergeGeometries(exits), tunnelLamp(new THREE.MeshBasicMaterial({ map: way })));

    // ---------- въезд ----------
    const face = (w, h) => canvas(w, h, (c) => { c.fillStyle = '#b9b3a6'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 150 + Math.random() * 60 | 0; c.fillStyle = `rgba(${v},${v - 5},${v - 15},.5)`; c.fillRect(Math.random() * w, Math.random() * h, 3, 2); } c.strokeStyle = 'rgba(70,66,60,.45)'; c.lineWidth = 2; for (let y = 0; y < h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); for (let x = y / 64 % 2 * 64; x < w; x += 128) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 64); c.stroke(); } } });
    const stoneT = face(512, 512); stoneT.wrapS = stoneT.wrapT = THREE.RepeatWrapping; const stone = new THREE.MeshStandardMaterial({ map: stoneT, roughness: .95, side: THREE.DoubleSide });
    const wall = (x0, x1, y0, y1, z = .05) => { const q = new THREE.PlaneGeometry(x1 - x0, y1 - y0), u = q.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x0 + u.getX(i) * (x1 - x0)) / 5, (y0 + u.getY(i) * (y1 - y0)) / 5); q.translate((x0 + x1) / 2, (y0 + y1) / 2, z); return q; };
    const H = 9.6, title = (word) => { const w = 1536, o = add(new THREE.PlaneGeometry(WIDE + 1.6, 2.2), new THREE.MeshStandardMaterial({ roughness: .7, emissive: 0xffffff, emissiveIntensity: .12, map: canvas(w, 180, (c, _, h) => { c.fillStyle = '#0f7c89'; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#f5d77a'; c.fillRect(0, 8, w, 5); c.fillRect(0, h - 13, w, 5); for (let i = 0; i < 4; i++) for (const d of [-1, 1]) horns(c, w / 2 + d * (370 + i * 112), h / 2 - 2, 84); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 104px Arial, sans-serif'; c.fillText(word, w / 2, h / 2 + 6, 560); }) })); o.material.emissiveMap = o.material.map; o.position.set(MID, TOP + 1.75, .14); return o; };
    const rim = (() => { const q = []; for (const [w, h, x, y] of [[.7, TOP + .5, WL - .35, TOP / 2 + .25], [.7, TOP + .5, WR + .35, TOP / 2 + .25]]) { const b = new THREE.BoxGeometry(w, h, .8); b.translate(x, y, .1); q.push(b); } const c = new THREE.BoxGeometry(WIDE + 2.2, .35, 1.1); c.translate(MID, H + .1, .2); q.push(c); return mergeGeometries(q); })();
    add(rim, new THREE.MeshStandardMaterial({ color: 0xd8d3c7, roughness: .9 }));
    const head = [wall(WL - .8, WR + .8, TOP, H)], town = new THREE.Group(), steppe = new THREE.Group(); g.add(town, steppe);
    add(mergeGeometries(head), stone);
    add(mergeGeometries([wall(WL - 34, WL - .7, 0, H - .9), wall(WR + .7, WR + 34, 0, H - .9)]), stone, town);
    // отбойники: от тротуара плавно к стене — понятно, почему прижимает к дороге
    { const q = [], tint = (b, hex) => { b = b.toNonIndexed(); b.deleteAttribute('uv'); const c = new THREE.Color(hex), n = b.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); b.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.push(b); };
      for (const d of [-1, 1]) { const far = (d > 0 ? WR : WL) + d * 4.4, near = (d > 0 ? WR : WL) + d * .15, n = 10, dz = 2, run = (far - near) / n; for (let i = 0; i < n; i++) { const b = new THREE.BoxGeometry(.34, .95, Math.hypot(dz, run) + .04); b.rotateY(-Math.atan2(run, -dz) + Math.PI); b.translate(near + run * (i + .5), .47, .8 + dz * (i + .5)); tint(b, i % 2 ? 0xf2f2ee : 0xd02a22); } }
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }); add(mergeGeometries(q), m).name = 'rails'; }
    // ---------- холм над трассой ----------
    {
      const pos = [], uv = [], idx = [], top = H - .2, soft = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, bump = (x, z) => .8 * Math.sin(x * .13 + 1) * Math.sin(z * .07 + x * .05);
      const sheet = (xs, zs, h) => { const b = pos.length / 3, w = xs.length; zs.forEach((z, i) => xs.forEach((x, j) => { pos.push(x, h(x, z), -z); uv.push(x / 9, z / 9); if (i && j) { const a = b + i * w + j, c = a - w; idx.push(c - 1, c, a, c - 1, a, a - 1); } })); };
      const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), over = (x, z) => { const e = x > MID ? x - WR : WL - x, s = soft((z + 16) / 17) * soft((LEN + 16 - z) / 17); return Math.max(-.3, (top + bump(x, z) * soft(e / 14)) * (1 - soft(e / 62)) * s - .25 * (1 - s)); };
      sheet(line(WR + .5, WR + 64, 14), line(-16, LEN + 16, 36), over); sheet(line(WL - 64, WL - .5, 14), line(-16, LEN + 16, 36), over); sheet(line(WL - .5, WR + .5, 4), line(0, LEN, 20), () => top);
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals();
      const turf = S.turf.clone(); turf.repeat.set(1, 1); turf.needsUpdate = true; g.userData.hill = new THREE.MeshStandardMaterial({ map: turf, roughness: 1, side: THREE.DoubleSide }); add(q, g.userData.hill, steppe);
      // подпорные стенки по бокам въезда: держат склон
      const wing = (x, out) => { const p = [], t = [], ix = [], n = 8; for (let i = 0; i <= n; i++) { const z = out ? LEN + 16 * i / n : -16 + 16 * i / n, y = Math.max(.05, over(x > MID ? WR + .5 : WL - .5, z) + .5); p.push(x, 0, -z, x, y, -z); t.push(z / 5, 0, z / 5, y / 5); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } } const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); w.setIndex(ix); w.computeVertexNormals(); return w; };
      add(mergeGeometries([wing(WR + .5), wing(WL - .5), wing(WR + .5, true), wing(WL - .5, true)]), stone, steppe);
    }
    g.userData.names = [title('АСТАНА'), title('ҰЛЫ ДАЛА')]; g.userData.town = town; g.userData.steppe = steppe;
    g.traverse((o) => { o.frustumCulled = false; o.userData.cut = true; }); scene.add(g); return g;
  }
  function paint() {
    if (!set) return; const { town, steppe, names, hill } = set.userData; town.visible = names[0].visible = !wild; steppe.visible = names[1].visible = wild;
    for (const o of set.children) if (o.name === 'rails') o.visible = !wild; for (const o of names) o.material.emissiveIntensity = night ? .8 : .12;
    const map = winter ? S.snow : S.turf; if (hill.userData.src !== map) { hill.userData.src = map; hill.map = map.clone(); hill.map.repeat.set(1, 1); hill.map.needsUpdate = true; } winter ? hill.color.setRGB(1, 1, 1) : hill.color.setRGB(...world.dryTone);
  }
  function drop() { from = null; TUN[0] = open; TUN[1] = -open; NARROW.from = open; NARROW.to = -open; if (set) set.visible = false; }
  const covers = (s, a = 0, b = 0) => from !== null && s > from - a && s < from + LEN + b;
  return {
    get from() { return from; }, covers, warm() { return set ||= build(); },
    // ищем место от lo до hi; free — ничего ли не мешает: ни мостов, ни арок, ни переездов
    plan(lo, hi, steppe, free = () => true) { drop(); for (let s = Math.ceil(lo / 6) * 6; s + LEN <= hi; s += 6) if (steppe || landmarks.tunnelFree(s, s + LEN) && free(s)) { from = s; wild = !!steppe; set ||= build(); paint(); return s; } return null; },
    drop,
    look(n, w) { night = n; winter = w; paint(); },
    clearAt(kind, a, b) { if (from === null) return false; if (kind === 'building') return b > from - 8 && a < from + 14; const pad = kind === 'stop' ? 75 : kind === 'banner' ? 32 : kind === 'cross' || kind === 'street' ? 30 : 0; return b > from - Math.max(pad, 26) && a < from + LEN + Math.max(pad, 4); },
    // возвращает, насколько мы внутри (0…1)
    update(dt, st, turn) {
      if (from === null) { if (k) { k = 0; audio.tunnel?.(0); } return 0; }
      const d = st.distance, a = from - d; if (a + LEN < -45) { drop(); k = 0; audio.tunnel?.(0); return 0; }
      set.visible = a < CFG.viewDistance + 90; set.position.z = -a;
      TUN[0] = set.visible ? a : open; TUN[1] = set.visible ? a + LEN : -open; TUN[2] = night ? 0 : 1; TUN[3] = night ? 1.75 : 1; TUNX[0] = WL - .5; TUNX[1] = WR + .5; TUNX[2] = TOP + 1;
      const half = ride().half || 1; NARROW.from = from; NARROW.to = from + LEN; NARROW.lo = WL + half + .12; NARROW.hi = WR - half - .12;
      const now = Math.max(0, Math.min(1, Math.min(d - from + 3, from + LEN - d + 1) / 8)); if (Math.abs(now - k) > .04 || now !== k && (now === 0 || now === 1)) { k = now; audio.tunnel?.(k); }
      // трёмся бортом о стену
      if (k > 0 && turn && (turn > 0 ? st.x > NARROW.hi - .04 : st.x < NARROW.lo + .04)) st.scrape = 3;
      return k;
    },
  };
}
