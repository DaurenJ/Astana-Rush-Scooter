// Подвеска машины. Колёса идут по дороге каждое само, кузов висит над ними на пружинах с амортизаторами:
// клюёт носом при торможении, приседает при разгоне, кренится наружу в повороте, переваливается через бордюр
// и покачивается на неровностях. Только вид: на скорость, руль и столкновения не влияет.
import { CFG, avenue, bayOffset } from './config.js';
import { waterAt } from './puddles.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// высота дороги под колесом: тротуар выше на бордюр, в луже ямка, по асфальту мелкая волна и стыки
function roadAt(x, s) {
  const right = CFG.roadHalf + bayOffset(1, s), up = x > right ? 1 : x > right - .3 ? (x - right + .3) / .3 : 0;
  let left = 0; if (avenue.wide) { const e = avenue.left - bayOffset(-1, s); left = x < e ? 1 : x < e + .3 ? (e + .3 - x) / .3 : 0; }
  const k = Math.max(up, left), joint = ((s % 23) + 23) % 23 - 11.5;
  return k * CFG.curbHeight + (1 - k) * (.007 * Math.sin(s * .55 + x * .8) + .0045 * Math.sin(s * 1.7 - x * 2.1) + .016 * Math.exp(-joint * joint * 5) - .022 * waterAt(x, s));
}
// пружина: value тянется к цели, качается и затухает
const spring = (hz, damp) => ({ v: 0, d: 0, w: hz * 6.283, z: damp, step(goal, speed, dt) { this.d += (this.w * this.w * (goal - this.v) + 2 * this.z * this.w * (speed - this.d)) * dt; this.v += this.d * dt; }, set(v) { this.v = v; this.d = 0; } });
export const TUNE = { dive: .0062, squat: .0105, lean: .0031, maxDive: .062, maxSquat: .034, maxLean: .092, travel: .085 };

// wheels: [x влево, z вперёд] каждого колеса в метрах; soft — мягкость кузова (джип мягче, спорт жёстче)
export function createSuspension(wheels, soft = 1) {
  const heave = spring(1.75 / soft, .34), pitch = spring(1.9 / soft, .36), roll = spring(1.85 / soft, .34), hub = wheels.map(() => 0), was = wheels.map(() => 0);
  const front = Math.max(...wheels.map((w) => w[1])), rear = Math.min(...wheels.map((w) => w[1])), base = Math.max(1, front - rear), track = Math.max(.8, 2 * Math.max(...wheels.map((w) => Math.abs(w[0]))));
  let sagR = 0, sagP = 0, speedWas = null, ax = 0, fresh = true;
  const out = { y: 0, pitch: 0, roll: 0, hub: wheels.map(() => 0) };
  return {
    out, kick(up, nose, side) { heave.d += up; pitch.d += nose; roll.d += side; }, reset() { fresh = true; sagR = sagP = 0; },
    // после аварии машина сидит криво
    hurt(side, nose) { sagR = clamp(sagR + side, -.035, .035); sagP = clamp(sagP + nose, 0, .03); },
    // x, d — место на дороге; y — высота, на которой игра рисует машину; push — боковое ускорение, вправо плюс
    update(dt, x, d, y, speed, push) {
      if (!(dt > 0)) return out; dt = Math.min(dt, .05);
      const a = speedWas === null ? 0 : clamp((speed - speedWas) / dt, -14, 7); speedWas = speed; ax += (a - ax) * (1 - Math.exp(-dt * 11));
      const goal = wheels.map(([wx, wz]) => roadAt(x - wx, d + wz));
      { const over = y - Math.max(...goal) - .03; if (over > 0) for (let i = 0; i < goal.length; i++) goal[i] += over; }   // газон и другие насыпи, про которые здесь не знают
      if (fresh || Math.abs(heave.v - y) > .6) { fresh = false; goal.forEach((g, i) => { hub[i] = was[i] = g; }); heave.set(goal.reduce((p, q) => p + q, 0) / goal.length); pitch.set(0); roll.set(0); ax = 0; }
      const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n;
      for (let i = 0; i < n; i++) {
        let sum = 0, vsum = 0, nose = 0, vnose = 0, side = 0, vside = 0;
        for (let j = 0; j < hub.length; j++) { was[j] = hub[j]; hub[j] += (goal[j] - hub[j]) * (1 - Math.exp(-h * 46)); const v = (hub[j] - was[j]) / h, f = wheels[j][1] > (front + rear) / 2 ? -1 : 1, s = Math.sign(wheels[j][0]); sum += hub[j]; vsum += v; nose += f * hub[j]; vnose += f * v; side += s * hub[j]; vside += s * v; }
        const q = hub.length, load = ax < 0 ? Math.min(TUNE.maxDive, -ax * TUNE.dive) : -Math.min(TUNE.maxSquat, ax * TUNE.squat);
        // скорость колеса через амортизатор ограничена: об бордюр кузов толкает, но не подбрасывает
        heave.step(sum / q, clamp(vsum / q, -.5, .5), h);
        pitch.step(nose / q * 2 / base + sagP + load * soft, clamp(vnose / q * 2 / base, -.45, .45), h);                     // плюс — нос вниз
        roll.step(side / q * 2 / track + sagR - clamp(push * TUNE.lean, -TUNE.maxLean, TUNE.maxLean) * soft, clamp(vside / q * 2 / track, -.5, .5), h);   // плюс — левый борт вверх
      }
      out.y = heave.v - y; out.pitch = clamp(pitch.v, -.11, .11); out.roll = clamp(roll.v, -.17, .17);
      // колесо: по дороге, но не дальше хода подвески от кузова
      for (let j = 0; j < hub.length; j++) { const [wx, wz] = wheels[j], body = heave.v + wx * out.roll - wz * out.pitch; out.hub[j] = clamp(hub[j], body - TUNE.travel * 1.25, body + TUNE.travel) - y; }
      return out;
    },
  };
}
