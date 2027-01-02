// Погоня. Задел патруль или долго едешь по встречке — полиция включает сирену и едет следом.
// Расстояние до неё: быстро едешь и обгоняешь — растёт (патруль застревает за теми же машинами), тормозишь и бьёшься — тает.
// Догнал — встаёт рядом: пара секунд бок о бок, и тебя останавливают, штраф. Его можно оттолкнуть бортом
// или проехать впритирку к машине: он будет вынужден отстать. Оторвался — небольшая награда.
import * as THREE from 'three';
import { makeFleetCar } from './fleet.js';
import { roll, bounce } from './vehicleFx.js';
import { laneX, CFG, avenue } from './config.js';
import { ride } from './rides.js';

const FAR = 64, LONG = 36, HOLD = 2.6, SIDE = 2.55, clamp = THREE.MathUtils.clamp;   // ушёл на FAR м или продержался LONG с — оторвался; HOLD — сколько рядом до остановки

export function createChase(scene, root, on) {
  let car = null, mode = 'off', gap = 0, v = 0, top = 0, t = 0, near = 0, side = 1, x = 0, z = 0, wrong = 0, calm = 0, passes = 0, tight = 0, rammed = 0, wail = 0, last = 0, shown = '', xWas = 0;
  const box = document.createElement('div'); box.id = 'chase'; box.innerHTML = '<i></i><i></i><p><b>🚓</b><span></span><em><u></u></em></p>'; root.appendChild(box);
  const text = box.querySelector('span'), bar = box.querySelector('u'), list = [];
  const css = document.createElement('style'); css.textContent = `
#chase{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .35s;z-index:3}#chase.on{opacity:1}
#chase i{position:absolute;bottom:0;width:46%;height:38%;opacity:var(--k,.3);animation:chaseFlash .5s steps(1) infinite}
#chase i:first-child{left:0;background:radial-gradient(ellipse at 0 100%,#1c5bffcc,transparent 68%)}#chase i:nth-child(2){right:0;background:radial-gradient(ellipse at 100% 100%,#ff2230cc,transparent 68%);animation-delay:-.25s}
@keyframes chaseFlash{0%{visibility:visible}50%{visibility:hidden}}
#chase p{position:absolute;left:calc(18px + env(safe-area-inset-left));bottom:calc(134px + env(safe-area-inset-bottom));margin:0;display:flex;align-items:center;gap:8px;background:#071a33d9;color:#fff;border-radius:14px;padding:7px 12px;font:800 15px/1 Inter,system-ui,sans-serif;white-space:nowrap}
#chase p b{font-size:18px}#chase span{min-width:38px;text-align:right;font-variant-numeric:tabular-nums}#chase em{width:74px;height:6px;border-radius:4px;background:#ffffff2e;overflow:hidden}#chase u{display:block;height:100%;width:0;background:#3fd07a;border-radius:4px}
#chase.close u{background:#ff4a3d}
@media (prefers-reduced-motion:reduce){#chase i{animation:none;opacity:.15}}`; document.head.appendChild(css);

  const hide = () => { if (car) car.visible = false; box.classList.remove('on', 'close'); list.length = 0; };
  function end(how) { mode = 'off'; calm = how === 'caught' ? 45 : 30; wrong = 0; hide(); }
  function start(why) {
    if (mode !== 'off' || !ride().road) return false;
    car ||= makeFleetCar('police'); if (!car) return false;
    if (!car.parent) scene.add(car);
    car.userData.siren = true; car.userData.vehicle.beacon = 1.53; car.visible = false; car.rotation.set(0, Math.PI, 0);
    mode = 'run'; gap = why === 'hit' ? 26 : 34; v = 0; t = near = rammed = wail = 0; passes = on.passed(); tight = on.close(); side = Math.random() < .5 ? -1 : 1; z = gap; top = 0; shown = ''; box.classList.add('on'); on.start(why); return true;
  }
  // место рядом с игроком: в пределах дороги и без машин вплотную
  function room(s, px, d, obstacles) {
    const at = px + s * SIDE, left = avenue.wide ? avenue.left + 1 : laneX(-1) - .6; if (at < left || at > CFG.roadHalf + 1.3) return 0;
    let front = 60; for (const o of obstacles) { if (o.hurt || o.type === 'walker' || Math.abs(o.x - at) > o.p.w / 2 + 1) continue; const a = o.s - d; if (a > -o.p.len - 4.5 && a < front) front = a; }
    return front > 3.5 ? front : 0;
  }
  return {
    get on() { return mode !== 'off'; }, get mode() { return mode; }, get gap() { return gap; }, get near() { return near; }, get side() { return side; }, get x() { return x; }, get list() { return list; }, start,
    reset() { end(''); calm = 0; },
    // true — игрока останавливают: держать тормоз
    update(dt, d, st, speed, obstacles, running) {
      const dz = d - last; last = d; const px = st.x, R = ride();
      if (mode === 'off') {
        if (!running || !R.road) return false;
        calm -= dt;
        // встречка: если это видит патруль — хватит двух секунд, иначе двенадцати
        const against = avenue.wide && px < (laneX(-1) + laneX(-2)) / 2 - .3 && speed > 6; wrong = against ? wrong + dt : Math.max(0, wrong - dt * .7);
        if (calm <= 0 && d > 350 && wrong > 2 && (wrong > 12 || obstacles.some((o) => o.obj.userData.model === 'police' && o.s > d - 12 && o.s < d + 48))) start('wrong');
        return false;
      }
      if (!running) { if (mode !== 'leave') return false; }
      t += dt; wail -= dt;
      if (wail <= 0 && mode !== 'leave') { wail = .5; on.siren(mode === 'stop' ? .35 : clamp(1.15 - gap / 50, .22, 1)); }

      if (mode === 'run') {
        top = Math.max(speed, top - .35 * dt);
        const goal = clamp(Math.min(top * 1.035 + 1.7, speed + 8.5), 12, 75); v = v ? v + clamp(goal - v, -9 * dt, 6 * dt) : speed + 2;
        gap += (speed - v) * dt;
        const n = on.passed(), c = on.close(), ease = clamp(26 / Math.max(1, speed), .45, 1); if (n > passes) { gap += (n - passes) * .45 * ease; passes = n; }      // обогнал — он за этой машиной притормозил
        if (c > tight) { gap += (c - tight) * 3.4 * ease; tight = c; }                                        // проскочил впритирку — застрял всерьёз
        rammed -= dt;
        // сторона: меняем, только если своя занята
        let free = room(side, px, d, obstacles); if (!free && gap > 5.6) { const other = room(-side, px, d, obstacles); if (other) { side = -side; free = other; } }
        if (!free) gap = Math.max(gap, Math.min(6.8, gap + 9 * dt)); else if (free < 5 && gap < 6) gap += 7 * dt;
        gap = Math.max(-.4, gap);
        const beside = gap < 3.2 && free > 0 || speed < 4 && gap < 9.5;
        // встал — оформят и сзади
        near = clamp(near + (beside ? dt : -dt * .25), 0, HOLD);
        z += (gap + .2 - z) * (1 - Math.exp(-dt * 5)); if (z > 12) { x = px + side * SIDE; xWas = x; }
        const want = free ? px + side * (SIDE - .25 * clamp(near / HOLD, 0, 1)) : px + side * .2; x += clamp(want - x, -5.5 * dt, 5.5 * dt);
        // толкнули бортом — отлетает и отстаёт
        if (free && rammed <= 0 && Math.sign(x - px) === side && Math.abs(z) < 3.6 && Math.abs(x - px) < 1.92) { rammed = 1.3; gap += 13; near = Math.max(0, near - 1.4); x += side * .9; on.ram({ x, s: d - z - 2.25, p: car.userData.p, obj: car, vs: v, hurt: false }); }
        if (near >= HOLD) { mode = 'stop'; t = 0; on.stop(); }
        else if (gap > FAR || t > LONG && gap > 8 || t > LONG * 1.4) { on.escape(); end('away'); return false; }
      } else if (mode === 'stop') {
        // обгоняет, встаёт впереди и тормозит вместе с игроком
        z += (-7.4 - z) * (1 - Math.exp(-dt * 2.1)); x += (clamp(px, avenue.wide ? avenue.left + 1 : -4, CFG.roadHalf) - x) * (1 - Math.exp(-dt * (z < -3.2 ? 3.2 : .2)));
        v = speed; if (speed < .5 && t > 1.9) { mode = 'leave'; t = 0; v = 0; on.caught(); }
      } else {
        v = Math.min(24, v + 7 * dt); z += dz - v * dt; if (z < -120 || z > 14 || t > 9) { end('caught'); return false; }
      }

      const show = z < 4.4 && (Math.abs(x - px) > 1.5 || z < 0); car.visible = show; list.length = 0;
      if (show) {
        const slip = (x - xWas) / Math.max(dt, .001); car.position.set(x, 0, z); car.rotation.y = Math.PI - clamp(slip * .045, -.16, .16);
        bounce(car, mode === 'stop' ? -6 : 0, -slip * .6, dt); roll(car, Math.max(0, v) * dt, mode === 'stop'); list.push({ obj: car });
      }
      xWas = x;
      const label = mode === 'run' ? Math.max(0, Math.round(gap)) + on.m : ''; if (label !== shown) { shown = label; text.textContent = label; }
      box.classList.toggle('on', mode !== 'leave'); box.classList.toggle('close', gap < 10 || mode === 'stop'); bar.style.width = (mode === 'run' ? clamp(gap / FAR, .04, 1) * 100 : 4) + '%'; box.style.setProperty('--k', mode === 'run' ? clamp(.75 - gap / 70, .12, .7).toFixed(2) : '.5');
      return mode === 'stop';
    },
  };
}
