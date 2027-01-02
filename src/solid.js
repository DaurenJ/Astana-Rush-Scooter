// Кузов твёрдый: машины не входят друг в друга — ни наша в чужую, ни сбитая в поток.
// Урон считает main.js (crash), здесь только геометрия: кто, куда и насколько сдвигается.
import { ride, limits } from './rides.js';
const GAP = .02, seen = new WeakMap();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const solid = (o) => !o.away && o.obj?.userData.vehicle && o.p.block && !o.hurt?.light && o.type !== 'railgate';
// половины кузова с учётом разворота: развёрнутая машина занимает больше места вбок
function halves(o) {
  const w = o.p.w / 2, l = o.p.len / 2; if (!o.hurt && !o.turn) return [w, l];
  const yaw = o.obj.rotation.y - (o.cross ? Math.PI / 2 : 0), s = Math.abs(Math.sin(yaw)) * .8, c = Math.abs(Math.cos(yaw)); return [Math.max(w, w * c + l * s), Math.max(w, l * c + w * s)];
}
const place = (o, d) => { o.obj.position.x = o.x + (o.armX || 0); o.obj.position.z = d - o.s - o.p.len / 2; };

// touch(o, rel) — упёрлись носом: rel — скорость той машины
export function keepApart(st, speed, dt, obstacles, touch) {
  const R = ride(), d = st.distance, [lo, hi] = limits(d), list = [];
  for (const o of obstacles) { if (o.pushed > 0) o.pushed -= dt; if (solid(o) && o.s < d + 60 && o.s + o.p.len > d - 16) list.push(o); }
  // ---------- наша машина ----------
  let moved = false;
  const mine = (pass) => { for (const o of list) {
    const [w, l] = halves(o), mid = o.s + o.p.len / 2, dx = st.x - o.x, px = w + R.half - Math.abs(dx), front = d + R.front - (mid - l), rear = mid + l - (d - R.back);
    const ps = Math.min(front, rear);
    if (px <= 0 || ps <= 0) { if (!pass) seen.set(o, px > 0 ? 's' : ps > 0 ? 'x' : ''); continue; }
    // с какой стороны сошлись: были друг за другом — толкаем вдоль дороги, ехали рядом — вбок
    const was = seen.get(o), side = was === 'x' || was !== 's' && px < ps;
    if (side) {
      const to = Math.sign(dx) || 1, x = clamp(st.x + to * (px + GAP), lo, hi), left = px + GAP - Math.abs(x - st.x);
      st.x = x; moved = true; if (st.vx * to < 0) st.vx = 0; if ((st.aim - x) * to < 0) st.aim = x;
      if (left > .01) { o.x -= to * left; place(o, d); }                 // прижаты к краю — подвинется она
      if (o.hurt && o.hurt.vx * to > 0) o.hurt.vx = -to * .6;
    } else if (front < rear) {                                          // носом: толкаем её перед собой
      o.s += front + GAP; o.pushed = .4; touch(o, o.hurt ? Math.max(0, o.hurt.vs) : o.vs || 0);
      if (o.hurt) { o.hurt.vs = Math.max(o.hurt.vs, speed * .98); o.hurt.vx += (-Math.sign(dx) || 1) * 9 * dt; }
      else if (o.k > 0) o.soft = 0; else o.vs = Math.max(o.vs || 0, speed);
      place(o, d);
    } else { o.s -= rear + GAP; if (o.hurt) o.hurt.vs = Math.min(o.hurt.vs, speed); else if (!(o.k > 0)) o.vs = Math.min(o.vs || 0, speed); place(o, d); }   // догнала сзади — упёрлась
  } };
  mine(0); mine(1);
  // ---------- сбитые и те, кого толкаем, — с остальными ----------
  for (let pass = 0; pass < 2; pass++) for (const a of list) {
    if (!a.hurt && !(a.pushed > 0) && !(a.k > 0 && a.soft < .8)) continue;       // и за встречной, что остановилась перед нами, никто не въезжает ей в багажник
    const [aw, al] = halves(a);
    for (const b of list) {
      if (b === a) continue;
      const [bw, bl] = halves(b), am = a.s + a.p.len / 2, bm = b.s + b.p.len / 2, dx = a.x - b.x, px = aw + bw - Math.abs(dx), ps = al + bl - Math.abs(am - bm);
      if (px <= 0 || ps <= 0) continue;
      if (px < ps && a.hurt) { const to = Math.sign(dx) || 1; a.x += to * (px + GAP); if (a.hurt.vx * to < 0) a.hurt.vx *= -.25; place(a, d); continue; }
      if (px < .3) continue;
      const va = a.hurt ? a.hurt.vs : a.vs || 0;
      if (bm > am) { b.s += ps + GAP; if (b.hurt) b.hurt.vs = Math.max(b.hurt.vs, va); else if (b.k > 0) b.soft = 0; else { b.vs = Math.max(b.vs || 0, va); b.pushed = .3; } }
      else { b.s -= ps + GAP; if (b.hurt) b.hurt.vs = Math.min(b.hurt.vs, va); else if (!(b.k > 0)) b.vs = Math.min(b.vs || 0, Math.max(0, va)); }
      place(b, d);
    }
  }
  mine(1);
  return moved;
}
