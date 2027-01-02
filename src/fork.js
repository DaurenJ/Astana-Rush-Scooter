// Развилка: проспект раздваивается буквой Y, куда взял — туда и едешь, в свой район.
// Оба рукава, островок и дома между ними собраны заранее по изогнутым осям: правый и левый — зеркальные.
// Обычная улица (полосы, тротуары, дома) на этом отрезке убрана, поэтому в момент выбора ничего не прыгает:
// основной мир просто начинает изгибаться в выбранную сторону, а готовые рукава остаются на месте.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG, avenue, laneX } from './config.js';
import { armX, armTilt, setFork, cutRange, LIFT, TURNS, LAP } from './bend.js';
import { SPREAD, limits } from './rides.js';
import { createSteppe } from './steppe.js';
import { createTunnel, LEN } from './tunnel.js';
import { t } from './i18n.js';

export const ARM = 174;                                    // длина готовых рукавов, м; дальше — снова обычная улица
// улицы маршрута: что написать на указателе
const NAMES = { bulvar: ['НҰРЖОЛ', 'бульвар Нұржол'], square: ['ТӘУЕЛСІЗДІК', 'площадь Независимости'], avenue: ['МӘҢГІЛІК ЕЛ', 'проспект Мәңгілік Ел'], turan: ['ТҰРАН', 'проспект Тұран'], old: ['ОҢ ЖАҒАЛАУ', 'правый берег'], steppe: ['ҚАРАҒАНДЫ', 'трасса · степь'] };
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0];
const L0 = avenue.left, R0 = CFG.roadHalf, SW = CFG.sidewalk, H = CFG.curbHeight, GORE = 92;

const css = `#fork {position:absolute;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translate(-50%,-12px);z-index:3;display:flex;gap:8px;width:min(86%,430px);opacity:0;transition:opacity .3s,transform .3s;pointer-events:none}
#fork.on {opacity:1;transform:translate(-50%,0)} #game:not(.wide) #fork {top:calc(66px + env(safe-area-inset-top,0px));width:94%}
#fork div {flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:8px 11px;border-radius:13px;background:#0d4f93d9;color:#fff;border:2px solid #ffffff59;font:800 15px/1.15 system-ui,sans-serif;transition:background .15s,transform .15s}
#fork div+div {flex-direction:row-reverse;text-align:right} #fork b {font-size:25px;line-height:1} #fork span {min-width:0;overflow-wrap:anywhere} #fork small {display:block;font-size:11.5px;font-weight:600;opacity:.85}
#fork .pick {background:#12a15a;border-color:#fff;transform:scale(1.05)} #fork .lost {opacity:.25}
#game:has(#fork.on) #place {opacity:0} #game:has(#sms.show) #fork {top:calc(132px + env(safe-area-inset-top,0px))}`;

export function createFork(scene, root, { world, landmarks, audio, feel, lighting }) {
  const steppe = createSteppe(scene, { world, lighting }); const tunnel = createTunnel(scene, { world, landmarks, audio }); let free = () => true, wild = null, count = 0;      // wild — отрезок трассы за городом
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const hud = document.createElement('div'); hud.id = 'fork'; hud.innerHTML = '<div><b>←</b><span></span></div><div><b>→</b><span></span></div>'; root.appendChild(hud);
  const pills = [...hud.children], S = world.samples;
  // at — место развилки (м), side — выбранная сторона (0 — ещё не решил), names — улицы слева и справа
  // turn — куда сейчас повёрнут мир: −1 левый рукав … 1 правый; hold — сколько секунд держат руль, want — куда крутили последний раз
  const st = { at: null, side: 0, names: [], turn: 0, bend: 0, lean: 0, hold: 0, dir: 0, want: 0, px: 0, shift: 0 };
  // До LAST метров после развилки решает руль: передумал — переходишь на другой рукав. Дальше начинается островок.
  const LAST = 84, HOLD = .24, EXTRA = 5, soft = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, spare = (u) => EXTRA * (1 - soft((u - 62) / 38));
  const bendOf = (q) => Math.sin(Math.max(-1, Math.min(1, q)) * Math.PI / 2);
  // выбрать рукав или сменить выбор
  function choose(side, px) {
    const again = st.side !== 0, was = again && st.names[st.side > 0 ? 1 : 0], to = st.names[side > 0 ? 1 : 0]; st.side = st.lean = side; shown = '';
    if (again) landmarks.split(st.at); landmarks.branch(to, st.at);
    if (to === 'steppe') { wild = { from: st.at + ARM, to: Infinity }; back = false; steppe.begin(wild.from); }
    else if (was === 'steppe') { wild = null; back = false; steppe.end(); } else if (!again) back = !!wild;
    if (again && (was === 'steppe') !== (to === 'steppe')) world.refresh(last);
    audio.click?.(); feel(again ? 'line' : 'curb');
  }
  let set = null, last = 0, shown = '', back = false;

  // ---------- геометрия ----------
  const mat = (o) => new THREE.MeshStandardMaterial(o), own = (tex, rx = 1, ry = 1) => { const c = tex.clone(); c.repeat.set(rx, ry); c.offset.set(0, 0); c.needsUpdate = true; return c; };
  // гладкий асфальт без разметки: узкая полоска из середины ряда нашей же текстуры
  const plain = (() => { const src = S.road.image, c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'); g.drawImage(src, src.width * (2.14 / 6), 0, src.width * .11, src.height, 0, 0, 128, 512); g.save(); g.translate(256, 0); g.scale(-1, 1); g.drawImage(src, src.width * (2.14 / 6), 0, src.width * .11, src.height, 0, 0, 128, 512); g.restore(); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 4; return q; })();
  const tiles = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#8f8a81'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const v = 176 + Math.random() * 34 | 0; g.fillStyle = `rgb(${v},${v - 5},${v - 14})`; g.fillRect((x * 64 + (y % 2) * 32) % 256 + 1, y * 32 + 1, 62, 30); if (y % 2 && x === 3) g.fillRect(0, y * 32 + 1, 31, 30); } const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 4; return q; })();
  const M = {
    gravel: mat({ color: 0xaa9e88, roughness: 1 }), dry: mat({ map: own(S.turf), roughness: 1, color: new THREE.Color(...world.dryTone) }),
    marked: mat({ map: own(S.road), roughness: .92 }), plain: mat({ map: plain, roughness: .92 }), walk: mat({ map: tiles, roughness: .9 }), curb: mat({ color: 0xcfccc2, roughness: .9, side: THREE.DoubleSide }),
    yard: mat({ map: own(S.frontage), roughness: 1 }), grass: mat({ map: own(S.turf), roughness: 1, color: new THREE.Color(.95, 1.5, .8) }), white: mat({ color: 0xf1f1ea, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }),
    steel: mat({ color: 0x8f979e, roughness: .45, metalness: .5 }),
  };
  const asphalt = [M.marked, M.plain];
  // лента вдоль рукава side: от x0 до x1 поперёк, от u0 до u1 вдоль; края могут идти по разным рукавам
  function ribbon(a, x0, b, x1, u0, u1, y, tile, step = 4, y1 = y) {
    const pos = [], uv = [], idx = [], n = Math.ceil((u1 - u0) / step);
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, p = x0 + armX(a, u), q = x1 + armX(b, u); pos.push(p, y, -u, q, y1, -u); uv.push(...tile(p, q, u, x0, x1)); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    if (y1 === y) g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array((n + 1) * 2).fill([0, 1, 0]).flat(), 3)); else g.computeVertexNormals(); return g;
  }
  const flat = (s) => (p, q, u) => [p / s, u / s, q / s, u / s], lanes = (p, q, u, x0, x1) => [(x0 - L0) / (R0 - L0), (u + 18) / 12, (x1 - L0) / (R0 - L0), (u + 18) / 12];

  function texture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; return q; }
  function arrow(g, x, y, s, dir) { g.save(); g.translate(x, y); g.scale(dir * s, s); g.beginPath(); g.moveTo(-34, 44); g.lineTo(-34, 24); g.quadraticCurveTo(-30, -6, 2, -14); g.lineTo(-6, -34); g.lineTo(44, -24); g.lineTo(16, 18); g.lineTo(9, 1); g.quadraticCurveTo(-15, 7, -17, 28); g.lineTo(-17, 44); g.closePath(); g.fill(); g.restore(); }
  const board = [-1, 1].map(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 216; const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; return { c, q, m: mat({ map: q, roughness: .5, emissive: 0xffffff, emissiveMap: q, emissiveIntensity: .12 }) }; });
  function write(i, name) {
    const { c, q } = board[i], g = c.getContext('2d'), w = c.width, h = c.height, dir = i ? 1 : -1, [kk, ru] = NAMES[name] || NAMES.bulvar, x = i ? 196 : 316;
    g.fillStyle = '#0b57a4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#fff'; arrow(g, i ? w - 78 : 78, h / 2, 1.5, dir);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 54px Arial, sans-serif'; g.fillText(kk, x, 84, 318); g.font = '600 32px Arial, sans-serif'; g.fillText(t(ru), x, 148, 318); q.needsUpdate = true;
  }
  const chevron = mat({ map: texture(512, 128, (g, w, h) => { g.fillStyle = '#c8161d'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) for (const d of [-1, 1]) { const x = w / 2 + d * (46 + i * 76); g.beginPath(); g.moveTo(x - d * 24, 14); g.lineTo(x + d * 8, 14); g.lineTo(x + d * 42, h / 2); g.lineTo(x + d * 8, h - 14); g.lineTo(x - d * 24, h - 14); g.lineTo(x + d * 10, h / 2); g.closePath(); g.fill(); } }), roughness: .5 });
  const paintArrow = [-1, 1].map((d) => mat({ map: texture(128, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f2ea'; g.save(); g.scale(1, 2); arrow(g, w / 2 - d * 2, h / 4, 1.1, d); g.restore(); }), transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3 }));

  // много одинаковых предметов одним вызовом на каждую деталь
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), quat = new THREE.Quaternion();
  function scatter(model, spots) {
    const g = new THREE.Group(); model.updateMatrixWorld(true); const back = model.matrixWorld.clone().invert();
    model.traverse((o) => { let see = o.visible; for (let p = o.parent; see && p && o !== model; p = p === model ? null : p.parent) see = p.visible; if (!o.isMesh || !see) return; const local = back.clone().multiply(o.matrixWorld), I = new THREE.InstancedMesh(o.geometry, o.material, spots.length); spots.forEach(([x, u, yaw = 0, s = 1], i) => I.setMatrixAt(i, m4.compose(new THREE.Vector3(x, H, -u), quat.setFromAxisAngle(up, yaw), one.clone().multiplyScalar(s)).multiply(local))); g.add(I); });
    return g;
  }

  function build() {
    const g = new THREE.Group(); g.name = 'Road fork'; const add = (geo, m, order = 0) => { const o = new THREE.Mesh(geo, m); o.renderOrder = order; g.add(o); return o; };
    const join = (list) => mergeGeometries(list);
    const roads = [], marks = []; g.userData.sides = {};
    for (const a of [-1, 1]) {
      const walks = [], curbs = [], yards = [];
      const y = a < 0 ? .016 : .012;
      roads.push(ribbon(a, L0, a, R0, -7, GORE, y, flat(6))); marks.push(ribbon(a, L0, a, R0, GORE, ARM + 7, .012, lanes));
      for (const s of [-1, 1]) {                            // тротуар с бордюром: снаружи — сразу, внутри — от островка
        const u0 = a === s ? -7 : GORE, e = s > 0 ? R0 : L0, o = e + s * SW, l = Math.min(e, o), r = Math.max(e, o);
        walks.push(ribbon(a, l, a, r, u0, ARM + 7, H + .006, flat(2.5)));
        curbs.push(ribbon(a, Math.min(e, e + s * .2), a, Math.max(e, e + s * .2), u0, ARM + 7, H + .014, flat(1)), ribbon(a, e, a, e + s * .001, u0, ARM + 7, 0, flat(1), 4, H + .014));
        if (a === s) yards.push(ribbon(a, s > 0 ? o - .4 : o - 46, a, s > 0 ? o + 46 : o + .4, u0, ARM + 7, H - .03, flat(4)));
      }
      g.userData.sides[a] = { walk: add(join(walks), M.walk), curb: add(join(curbs), M.curb), yard: add(join(yards), M.yard) };
      // сплошная линия по внешнему краю, пока полос ещё нет
      const e = a > 0 ? R0 - .3 : L0 + .2; lines.push(ribbon(a, e, a, e + .12, -7, GORE, y + .006, flat(1)));
    }
    add(join(roads), M.plain); add(join(marks), M.marked); add(join(lines), M.white, 1);
    // островок между рукавами
    add(ribbon(-1, R0 + SW - .2, 1, L0 - SW + .2, GORE + 8, ARM + 7, H - .002, flat(6)), M.grass);
    // стрелки на асфальте: левая полоса — налево, правая — направо
    for (const u of [-62, -34, -8]) for (const l of [-1, 0, 1]) for (const d of l ? [l] : [-1, 1]) { const o = add(new THREE.PlaneGeometry(1.5, 4.2), paintArrow[d > 0 ? 1 : 0], 2); o.rotation.x = -Math.PI / 2; o.position.set(laneX(l) + (l ? 0 : d * .62), .03, -u); if (!l) o.scale.x = .72; }
    // указатель над нашими полосами
    for (const u of [-70, -6]) {
      for (const x of [avenue.center - .1, R0 + .6]) { const p = add(new THREE.CylinderGeometry(.1, .12, 7.4, 10), M.steel); p.position.set(x, 3.7, -u); }
      for (const y of [5.5, 7.1]) { const b = add(new THREE.BoxGeometry(R0 + .8 - avenue.center, .14, .14), M.steel); b.position.set((R0 + .5 + avenue.center) / 2, y, -u); }
      board.forEach((b, i) => { const p = add(new THREE.PlaneGeometry(4.15, 1.9), b.m); p.position.set(-.7 + (i ? 2.13 : -2.13), 6.3, -u + .1); });
    }
    // нос островка: красная стрела в обе стороны и клумба
    { const u = GORE + 9, c = add(new THREE.PlaneGeometry(5.2, 1.3), chevron); c.position.set((armX(1, u) + L0 + armX(-1, u) + R0) / 2, 1.75, -u); for (const x of [-2, 2]) { const p = add(new THREE.CylinderGeometry(.06, .06, 1.9, 8), M.steel); p.position.set(c.position.x + x, .95, -u - .06); } }
    return g;
  }
  let lines = [];
  // дома, фонари и деревья: собираются заново на каждую развилку, из тех же моделей, что стоят на улице
  function furnish(g, names) {
    for (const o of g.userData.extra || []) o.removeFromParent(); const extra = g.userData.extra = [], put = (o) => { g.add(o); extra.push(o); };
    const lamps = [], trees = [], bank = (i) => names[i] === 'old' ? 'right' : 'left', used = new Set();
    const house = (b, x, u, yaw) => { const box = b.userData.forkBox ||= new THREE.Box3().setFromObject(b), o = b.clone(); o.position.set(x, H - .03 - Math.max(-.25, box.min.y), -u); o.rotation.y = yaw; o.scale.set(1, 1, 1); o.visible = true; put(o); };
    for (const a of [-1, 1]) {
      // рукав за город: домов нет, вместо тротуара — обочина, вместо мостовой — степь
      const out = names[a > 0 ? 1 : 0] === 'steppe', q0 = g.userData.sides[a]; q0.walk.material = out ? M.gravel : M.walk; q0.yard.material = out ? M.dry : M.yard; q0.walk.position.y = out ? .012 - H : 0; q0.yard.position.y = out ? .04 - H : 0; q0.curb.visible = !out;
      const models = out ? [] : S.houses(bank(a > 0 ? 1 : 0), 7, used);
      let u = 4; for (const b of models) { const w = b.userData.frontWidth, mid = u + w / 2 + 1; if (mid + w / 2 > ARM + 3) break; const depth = S.depth(b), e = a > 0 ? R0 + SW + 4 : L0 - SW - 4; house(b, e + a * depth / 2 + armX(a, mid), mid, -a * Math.PI / 2 - a * Math.atan(armTilt(mid)) * .9); u += w + 2.5; }
      for (let q = 6; q < (out ? 60 : ARM); q += 24) { lamps.push([(a > 0 ? R0 + SW - .35 : L0 - SW + .35) + armX(a, q), q, (a > 0 ? 0 : Math.PI) - a * Math.atan(armTilt(q))]); }
      for (let q = 12; q < (out ? 50 : ARM); q += 9) if (Math.abs((q - 6) % 24) > 3) trees.push([(a > 0 ? R0 + SW - .7 : L0 - SW + .7) + armX(a, q), q, Math.random() * 6, rnd(.85, 1.1)]);
    }
    for (let q = GORE + 20; q < ARM - 34; q += 8) { const room = armX(1, q) * 2 + L0 - R0 - SW * 2; for (const k of room > 16 ? [-.32, .32] : [0]) trees.push([avenue.center + room * k, q + rnd(-1.5, 1.5), Math.random() * 6, rnd(.9, 1.15)]); }
    { const b = S.houses('left', 1, used, 30)[0]; if (b) house(b, avenue.center, ARM - 14, 0); }      // высотка посередине смотрит на нас
    put(scatter(S.mast(), lamps)); const half = trees.length >> 1; put(scatter(S.tree(), trees.slice(0, half))); put(scatter(S.tree(), trees.slice(half)));
    if (trees.length < 2) trees.push([0, -900], [0, -900]);
    g.traverse((o) => { o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.userData.cut = true; });
    g.userData.names = names.join();
  }

  // ---------- место ----------
  const calmTurn = (s) => TURNS.every(([q]) => [-LAP, 0, LAP].every((k) => { const a = q + Math.floor(s / LAP) * LAP + k; return s < a - 390 || s > a + 390; }));
  function plan(from, d) {
    let s = Math.ceil(from / 12) * 12; for (let i = 0; i < 90 && !(calmTurn(s) && landmarks.forkFree(s)); i++) s += 12;
    const now = landmarks.streetName(s), pool = ['bulvar', 'square', 'avenue', 'turan', 'old'].filter((n) => n !== now); let a = pick(pool), b = pick(pool.filter((n) => n !== a));
    // за город можно свернуть на первой развилке, дальше — через раз; из степи одна из дорог всегда ведёт обратно
    if (wild ? Math.random() < .3 : count++ % 2 === 0) { if (Math.random() < .5) a = 'steppe'; else b = 'steppe'; }
    if (wild) { wild.to = s; steppe.until(s); }
    Object.assign(st, { at: s, side: 0, turn: 0, bend: 0, lean: 0, want: 0, names: [a, b] }); landmarks.split(s); shown = '';
    // туннель: по дороге к первой развилке и на трассе — всегда, в городе дальше — через раз
    if (wild) tunnel.plan(wild.from + 500, wild.to, true); else if (d < 1 || Math.random() < .55) tunnel.plan(d + 270, s - 200, false, free); else tunnel.drop();
  }
  const label = (i) => { const [kk, ru] = NAMES[st.names[i]]; pills[i].lastChild.innerHTML = ''; const n = document.createElement('small'); n.textContent = t(ru); pills[i].lastChild.append(kk, n); };
  function paint(d, px) {
    const on = st.at !== null && d > st.at - 190 && d < st.at + LAST; hud.classList.toggle('on', on); if (!on) return;
    const side = st.side || st.lean, sure = !!st.side && d > st.at + LAST - 12, key = side + '/' + sure; if (key === shown) return; shown = key;
    pills.forEach((p, i) => { const mine = (i ? 1 : -1) === side; p.classList.toggle('pick', mine); p.classList.toggle('lost', sure && !mine); });
  }

  return {
    get at() { return st.at; }, get side() { return st.side; }, get names() { return st.names; }, asphalt,
    near(s, before, after) { return tunnel.covers(s, before, 20) || st.at !== null && s > st.at - before && s < st.at + after; },
    // для улицы: что нельзя ставить на отрезке развилки
    wild: (s) => !!wild && s > wild.from && s < wild.to, steppe, tunnel, set free(f) { free = f; },
    flat: (s) => !!wild && s > wild.from && s < wild.to || tunnel.covers(s) || st.at !== null && s > st.at && s < st.at + GORE && (st.px - avenue.center) * (st.side || st.lean) < 0,
    // на сколько сдвинулась ось дороги под машиной за этот кадр: сама машина при этом остаётся на месте
    get shift() { return st.shift; },
    gone: (s) => !!wild && s > wild.from - 20 && s < wild.to || tunnel.covers(s, 34, 34),
    // ни тротуарных предметов, ни камер: за городом и на самой развилке
    bare: (s) => tunnel.covers(s, 28, 3) || !!wild && s > wild.from && s < wild.to || st.at !== null && s > st.at - 3 && s < st.at + ARM,
    clearAt(side, s, kind, from = s, to = s) { if (wild && to > wild.from && from < wild.to || tunnel.clearAt(kind, from, to)) return true; if (st.at === null) return false; if (kind === 'building') return to > st.at + 3 && from < st.at + ARM; return s > st.at - (kind === 'stop' ? 70 : kind === 'banner' ? 30 : 2) && s < st.at + ARM + (kind === 'stop' ? 40 : 3); },
    reset(on) { SPREAD.lo = SPREAD.hi = 0; st.shift = st.hold = 0; tunnel.drop(); wild = null; count = 0; steppe.reset(); steppe.update(0, 0, 0, false); if (on) { steppe.build(); set ||= (lines = [], build()); } st.at = null; st.side = 0; setFork(null); hud.classList.remove('on'); cutRange(-1e6, -1e6); if (set) set.visible = false; last = 0; if (on) plan(rnd(720, 860), 0); },
    // d — путь, px — место поперёк, steer — куда крутят руль
    // возвращает true, когда заехал на заправку
    update(dt, d, px, steer, busy) {
      const fuel = steppe.update(dt, d, px, !!wild && (d > wild.from - ARM + 12 && d < wild.to + (st.at === null ? 0 : 20)) || st.side !== 0 && st.names[st.side > 0 ? 1 : 0] === 'steppe');
      this.move(dt, d, px, steer, busy); return fuel;
    },
    move(dt, d, px, steer, busy) {
      st.shift = 0; st.px = px; if (st.at === null) { last = d; return; }
      const u = d - st.at;
      if (u > -420 && !busy) { set ||= (lines = [], build()); if (!set.parent) { scene.add(set); set.visible = false; } if (set.userData.names !== st.names.join()) { st.names.forEach((n, i) => { write(i, n); label(i); }); furnish(set, st.names); } }
      // пока не доехал — подсказываем, куда сейчас попадёшь; на самой развилке решает место на дороге
      const way = Math.sign(steer || 0); st.hold = way && way === st.dir ? st.hold + dt : 0; st.dir = way; if (u > -60 && st.hold > HOLD) st.want = way;
      if (!st.side) { const off = px - laneX(0); if (st.want) st.lean = st.want; else if (Math.abs(off) > .55) st.lean = Math.sign(off); else if (way) st.lean = way; else st.lean ||= 1; }
      const a = u > 0 ? armX(1, u) : 0;
      if (!st.side && u >= 0) choose(st.lean, px);
      // держит руль в другую сторону и туда ещё можно доехать — меняем рукав
      else if (st.side && u < LAST && st.hold > HOLD && way !== st.side) { SPREAD.lo = SPREAD.hi = spare(u); const [lo, hi] = limits(d), x = px + st.bend * a - way * a; if (x > lo - .3 && x < hi + .3) choose(way, px); }
      if (st.side) { st.turn += Math.max(-dt * 2, Math.min(dt * 2, st.side - st.turn)); const b = bendOf(st.turn); st.shift = (st.bend - b) * a; st.bend = b; st.px += st.shift; }
      { const e = u > 0 && u < 100 ? spare(u) * Math.min(1, u / 30) : 0, mid = Math.abs(st.turn) < .999; SPREAD.lo = st.side > 0 || mid ? e : 0; SPREAD.hi = st.side < 0 || mid ? e : 0; }
      setFork({ at: st.at, side: 1, k: st.bend }); paint(d, px);
      if (set) { set.visible = u > (wild && !st.side ? -400 : -CFG.viewDistance - 75) && u < ARM + 30; set.position.set(0, LIFT, u); }
      cutRange(-u - .5, -u + ARM - 1);
      if (back && u > 45) { back = false; wild = null; steppe.end(); }
      if (u > ARM + 75) { setFork({ done: st.side }); st.at = null; if (set) set.visible = false; cutRange(-1e6, -1e6); plan(d + rnd(900, 1150), d); }
      last = d;
    },
    // ---------- машины ----------
    // на сколько сдвинуть машину вбок, чтобы она ехала по своему рукаву; away — она на другом рукаве
    place(o, d) {
      const u = st.at === null ? -1 : o.s + o.p.len / 2 - st.at;
      if (u < 0 || st.at === null) { o.arm = undefined; o.away = false; o.armX = o.armYaw = 0; return; }
      if (o.arm === undefined) o.arm = st.side && d > st.at + LAST && u > ARM * .7 ? st.side : o.lane < 0 ? -1 : o.lane === 1 ? 1 : Math.random() < .6 ? 1 : -1;      // встречные — с левого рукава: так они не пересекают тех, кто уходит налево
      const k = o.arm - st.bend; o.armX = k * armX(1, u); o.away = !!st.side && Math.abs(o.armX) > 1.2;     // пока рукава не разошлись, машины другого рукава такие же твёрдые
      o.armYaw = -Math.atan(k * armTilt(u)); o.hidden = !!st.side && o.arm !== st.side && u > ARM;
    },
    setSeason(winter, night) { steppe.look(night, winter); tunnel.look(night, winter); M.dry.map = own(winter ? S.snow : S.turf); winter ? M.dry.color.setRGB(1, 1, 1) : M.dry.color.setRGB(...world.dryTone); M.dry.needsUpdate = true; M.grass.map = own(winter ? S.snow : S.turf); winter ? M.grass.color.setRGB(1, 1, 1) : M.grass.color.setRGB(.95, 1.5, .8); M.yard.map = own(winter ? S.frontageSnow : S.frontage); M.grass.needsUpdate = M.yard.needsUpdate = true; },
    warm() { set ||= (lines = [], build()); return set; }, state: st,
  };
}
