// Погоня. Задел патруль или долго едешь по встречке — полиция включает сирену и едет следом.
// Расстояние до неё: быстро едешь и обгоняешь — растёт (патруль застревает за теми же машинами), тормозишь и бьёшься — тает.
// Догнал — встаёт рядом: пара секунд бок о бок, и тебя останавливают, штраф. Его можно оттолкнуть бортом
// или проехать впритирку к машине: он будет вынужден отстать. Ушёл — деньги и следующая ступень:
// 1 — один патруль, 2 — два сразу, 3 — два и перекрытая дорога впереди. После третьей отстают совсем.
import * as THREE from 'three';
import { makeFleetCar } from './fleet.js';
import { roll, bounce } from './vehicleFx.js';
import { laneX, CFG, avenue } from './config.js';
import { ride } from './rides.js';

const LEVELS = 3, BREAK = 4.5, FAR = 64, LONG = 36, SIDE = 2.55, clamp = THREE.MathUtils.clamp;   // ушёл на FAR м или продержался LONG с — оторвался; HOLD — сколько рядом до остановки, по ступеням
const HOLDS = [4, 3.6, 3.2], PUSH = [1.1, 1.6, 1.7], OVER = [1.8, 1.6, 1.5];      // PUSH — насколько резвее игрока, OVER — сколько метров даёт обгон

export function createChase(scene, root, on) {
  let mode = 'off', level = 0, nextBlock = 0, gap = 0, v = 0, top = 0, t = 0, near = 0, side = 1, wrong = 0, calm = 0, passes = 0, tight = 0, rammed = 0, wail = 0, last = 0, shown = '';
  // две патрульные: lag — насколько каждая отстала от общей погони
  const units = [0, 1].map(() => ({ car: null, x: 0, z: 0, was: 0, lag: 0, free: 0 }));
  const box = document.createElement('div'); box.id = 'chase'; box.innerHTML = '<i></i><i></i><p><b></b><span></span><em><u></u></em></p>'; root.appendChild(box);
  const text = box.querySelector('span'), stars = box.querySelector('b'), bar = box.querySelector('u'), list = [];
  const css = document.createElement('style'); css.textContent = `
#chase{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .35s;z-index:3}#chase.on{opacity:1}
#chase i{position:absolute;bottom:0;width:46%;height:38%;opacity:var(--k,.3);animation:chaseFlash .5s steps(1) infinite}
#chase i:first-child{left:0;background:radial-gradient(ellipse at 0 100%,#1c5bffcc,transparent 68%)}#chase i:nth-child(2){right:0;background:radial-gradient(ellipse at 100% 100%,#ff2230cc,transparent 68%);animation-delay:-.25s}
@keyframes chaseFlash{0%{visibility:visible}50%{visibility:hidden}}
#chase p{position:absolute;left:calc(18px + env(safe-area-inset-left));bottom:calc(134px + env(safe-area-inset-bottom));margin:0;display:flex;align-items:center;gap:8px;background:#071a33d9;color:#fff;border-radius:14px;padding:7px 12px;font:800 15px/1 Inter,system-ui,sans-serif;white-space:nowrap}
#chase p b{font-size:15px;letter-spacing:1px;color:#ffd33a}#chase span{min-width:38px;text-align:right;font-variant-numeric:tabular-nums}#chase em{width:74px;height:6px;border-radius:4px;background:#ffffff2e;overflow:hidden}#chase u{display:block;height:100%;width:0;background:#3fd07a;border-radius:4px}
#chase.close u{background:#ff4a3d}
@media (prefers-reduced-motion:reduce){#chase i{animation:none;opacity:.15}}`; document.head.appendChild(css);

  const hide = () => { for (const u of units) if (u.car) u.car.visible = false; list.length = 0; };
  function end(how) { mode = 'off'; calm = how === 'caught' ? 45 : 30; wrong = 0; hide(); box.classList.remove('on', 'close'); }
  function ready(u) {
    u.car ||= makeFleetCar('police'); if (!u.car) return false; if (!u.car.parent) scene.add(u.car);
    u.car.userData.siren = true; u.car.userData.vehicle.beacon = 1.53; u.car.visible = false; u.car.rotation.set(0, Math.PI, 0); return true;
  }
  function stage(n, from) {
    level = n; mode = 'run'; gap = from; v = 0; t = near = rammed = wail = 0; passes = on.passed(); tight = on.close(); side = Math.random() < .5 ? -1 : 1; top = 0; shown = ''; nextBlock = 0;
    units.forEach((u, i) => { u.lag = i * 5; u.z = gap + u.lag; }); stars.textContent = '★'.repeat(n) + '☆'.repeat(LEVELS - n);
  }
  function start(why) {
    if (mode !== 'off' || !ride().road || !units.every(ready)) return false;
    stage(1, why === 'hit' ? 26 : 34); box.classList.add('on'); on.start(why); return true;
  }
  // ушёл: деньги, передышка и следующая ступень; после последней — всё
  function away() { const last = level >= LEVELS; on.escape(level, last); hide(); if (last) { end('away'); return; } mode = 'break'; t = 0; }
  // место рядом с игроком: в пределах дороги и без машин вплотную
  function room(s, px, d, obstacles) {
    const at = px + s * SIDE, left = avenue.wide ? avenue.left + 1 : laneX(-1) - .6; if (at < left || at > CFG.roadHalf + 1.3) return 0;
    let front = 60; for (const o of obstacles) { if (o.hurt || o.away || o.type === 'walker' || Math.abs(o.x - at) > o.p.w / 2 + 1) continue; const a = o.s - d; if (a > -o.p.len - 4.5 && a < front) front = a; }
    return front > 3.5 ? front : 0;
  }
  return {
    shift(q) { for (const u of units) if (Number.isFinite(u.x)) u.x += q; },
    get on() { return mode !== 'off'; }, get mode() { return mode; }, get level() { return level; }, get gap() { return gap; }, get near() { return near; }, get side() { return side; }, get x() { return units[0].x; }, get units() { return units; }, get list() { return list; }, start, stage,
    reset() { end(''); calm = 0; },
    // true — игрока останавливают: держать тормоз
    update(dt, d, st, speed, obstacles, running) {
      const dz = d - last; last = d; const px = st.x, R = ride();
      if (mode === 'off') {
        if (!running || !R.road) return false;
        calm -= dt;
        // встречка: если это видит патруль — хватит двух секунд, иначе двенадцати; патрульной машине можно
        const against = !R.patrol && avenue.wide && px < (laneX(-1) + laneX(-2)) / 2 - .3 && speed > 6; wrong = against ? wrong + dt : Math.max(0, wrong - dt * .7);
        if (calm <= 0 && d > 350 && wrong > 2 && (wrong > 12 || obstacles.some((o) => o.obj.userData.model === 'police' && o.s > d - 12 && o.s < d + 48))) start('wrong');
        return false;
      }
      if (!running) { if (mode !== 'leave') return false; }
      t += dt; wail -= dt;
      if (wail <= 0 && mode !== 'leave') { wail = .5; on.siren(mode === 'stop' ? .35 : mode === 'break' ? .15 : clamp(1.15 - gap / 50, .22, 1)); }
      if (mode === 'break') {
        if (t > BREAK) { stage(level + 1, 38); on.stage(level); }
        box.classList.remove('close'); box.style.setProperty('--k', '.1'); if (shown) { shown = ''; text.textContent = ''; } bar.style.width = '100%';
        return false;
      }
      const HOLD = HOLDS[level - 1] || 3.6, team = level > 1 ? units : units.slice(0, 1), A = units[0];

      if (mode === 'run') {
        // патруль едет в том же потоке: держит нашу среднюю скорость и понемногу подбирается. Встал или врезался — он рядом.
        top = top ? top + (speed - top) * (1 - Math.exp(-dt / 6)) : speed;
        const goal = clamp(top * 1.01 + .9 * PUSH[level - 1], 9, 75); v = v ? v + clamp(goal - v, -9 * dt, 6 * dt) : speed + 2;
        gap += (speed - v) * dt;
        const n = on.passed(), c = on.close(), ease = clamp(26 / Math.max(1, speed), .45, 1); if (n > passes) { gap += (n - passes) * OVER[level - 1] * ease; passes = n; }      // обогнал — он за этой машиной притормозил
        if (c > tight) { gap += (c - tight) * 4.5 * ease; tight = c; }                                        // проскочил впритирку — застрял всерьёз
        rammed -= dt;
        // сторона: меняем, только если своя занята
        let free = room(side, px, d, obstacles); if (!free && gap > 5.6) { const other = room(-side, px, d, obstacles); if (other) { side = -side; free = other; } }
        if (!free) gap = Math.max(gap, Math.min(6.8, gap + 9 * dt)); else if (free < 5 && gap < 6) gap += 7 * dt;
        gap = Math.max(-.4, gap); A.lag = 0; A.free = free;
        // вторая заходит с другого борта; нет места — держится сзади
        const B = units[1]; if (team.length > 1) { B.free = room(-side, px, d, obstacles); const rest = B.free > 5 ? .6 : Math.max(0, (A.free ? 6.8 : 12.2) - gap); B.lag += clamp(rest - B.lag, -4.5 * dt, 9 * dt); }
        team.forEach((u, i) => {
          const s = i ? -side : side; u.z += (gap + u.lag + .2 - u.z) * (1 - Math.exp(-dt * 5)); if (u.z > 12) u.was = u.x = px + s * SIDE;
          const want = u.free ? px + s * (SIDE - .25 * clamp(near / HOLD, 0, 1)) : px + s * .2; u.x += clamp(want - u.x, -5.5 * dt, 5.5 * dt);
          // толкнули бортом — отлетает и отстаёт
          const off = u.x - px;
          if (u.free && rammed <= 0 && Math.sign(off) === s && Math.abs(u.z) < 3.6 && Math.abs(off) < 1.92) { rammed = 1.3; if (i) u.lag += 13; else gap += 13; near = Math.max(0, near - 1.4); u.x += s * .9; on.ram({ x: u.x, s: d - u.z - 2.25, p: u.car.userData.p, obj: u.car, vs: v, hurt: false }); }
          if (Math.abs(u.z) < 4.5 && Math.abs(u.x - px) < R.half + .93) u.x = px + (Math.sign(u.x - px) || s) * (R.half + .93);      // кузов в кузов не заходит
        });
        const beside = team.filter((u) => u.free > 0 && gap + u.lag < 3.2).length;
        // встал — оформят и сзади; вдвоём прижимают быстрее
        near = clamp(near + (beside || speed < 4 && gap < 9.5 ? dt * (beside > 1 ? 1.35 : 1) : -dt * .5), 0, HOLD);
        // третья ступень: впереди ставят машину поперёк дороги
        if (level === LEVELS && d > nextBlock && t < LONG - 4 && on.block(d)) nextBlock = d + 260;
        if (near >= HOLD) { mode = 'stop'; t = 0; on.stop(); }
        else if (gap > FAR || t > LONG && gap > 4 || t > LONG * 1.4) { away(); return false; }
      } else if (mode === 'stop') {
        // первая обгоняет, встаёт впереди и тормозит вместе с игроком; вторая подпирает сзади
        A.z += (-7.4 - A.z) * (1 - Math.exp(-dt * 2.1)); A.x += (clamp(px, avenue.wide ? avenue.left + 1 : -4, CFG.roadHalf) - A.x) * (1 - Math.exp(-dt * (A.z < -4.7 ? 3.2 : .05)));
        if (team[1]) { const B = team[1]; B.z += (6.6 - B.z) * (1 - Math.exp(-dt * 2.4)); if (B.z > 4.7) B.x += (px - B.x) * (1 - Math.exp(-dt * 2)); }
        v = speed; if (speed < .5 && t > 1.9) { mode = 'leave'; t = 0; v = 0; on.caught(); }
      } else {
        v = Math.min(24, v + 7 * dt); A.z += dz - v * dt;
        if (team[1]) { const B = team[1]; B.z += dz; }                  // вторая остаётся на месте
        if (A.z < -120 || A.z > 14 || t > 9) { end('caught'); return false; }
      }

      list.length = 0;
      for (const u of team) {
        const show = u.z < 4.4 && (Math.abs(u.x - px) > 1.5 || u.z < 0) || mode !== 'run' && u.z < 14; u.car.visible = show;
        if (show) {
          const slip = (u.x - u.was) / Math.max(dt, .001); u.car.position.set(u.x, 0, u.z); u.car.rotation.y = Math.PI - clamp(slip * .045, -.16, .16);
          bounce(u.car, mode === 'stop' ? -6 : 0, -slip * .6, dt); roll(u.car, u !== A && mode === 'leave' ? 0 : Math.max(0, v) * dt, mode === 'stop'); list.push({ obj: u.car });
        }
        u.was = u.x;
      }
      const label = mode === 'run' ? Math.max(0, Math.round(gap)) + on.m : ''; if (label !== shown) { shown = label; text.textContent = label; }
      box.classList.toggle('on', mode !== 'leave'); box.classList.toggle('close', gap < 10 || mode === 'stop'); bar.style.width = (mode === 'run' ? clamp(gap / FAR, .04, 1) * 100 : 4) + '%'; box.style.setProperty('--k', mode === 'run' ? clamp(.75 - gap / 70, .12, .7).toFixed(2) : '.5');
      return mode === 'stop';
    },
  };
}
