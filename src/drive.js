// Целость транспорта: одна полоска внизу. Руля и педалей нет — ведём пальцем (input.js), газ сам.
import * as THREE from 'three';
import { ride } from './rides.js';
const css = `
#drive {position:absolute;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:1;pointer-events:none;display:none;width:min(34%,140px);height:9px;border-radius:9px;background:#0009;border:1px solid #ffffff80;overflow:hidden}
#drive.on {display:block}
#drive i {display:block;height:100%;width:100%;background:#43d68c;transform-origin:left;transition:transform .25s,background .25s}
#game.driving #guard {display:none!important}
#pause:not([hidden])~#drive {display:none}
`;
export function createDrive(root) {
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const box = document.createElement('div'); box.id = 'drive'; box.innerHTML = '<i></i>'; root.appendChild(box);
  const bar = box.firstChild; let on = false, hp = -1;
  return {
    show(v) { if (v === on) return; on = v; box.classList.toggle('on', v); root.classList.toggle('driving', v); },
    draw(health) { const h = Math.max(0, Math.round(health)); if (h !== hp) { hp = h; bar.style.transform = `scaleX(${h / 100})`; bar.style.background = h > 55 ? '#43d68c' : h > 28 ? '#ffc22e' : '#ff4d40'; } },
  };
}

// Следы шин и дым в заносе
export function createSkid(scene) {
  const N = 140, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x08090a, transparent: true, opacity: .42, depthWrite: false }), N);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1; scene.add(mesh);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(235,238,242,.75)'); r.addColorStop(1, 'rgba(235,238,242,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c), puffs = Array.from({ length: 16 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); return { s, t: 9, d: 0 }; });
  const marks = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), size = new THREE.Vector3(); let last = 0, next = 0, k = 0;
  return {
    reset() { marks.length = 0; mesh.count = 0; for (const p of puffs) { p.t = 9; p.s.visible = false; } },
    update(dt, st, speed) {
      const R = ride(), d = st.distance, back = R.back * .72, wide = R.road ? .74 : 0, hot = (st.slip || 0) > .32 && !st.air && st.ground < .3 && speed > 5;
      if (hot && d - last > .42) {
        if (d - last > 2.4) last = d - .5;
        const run = Math.min(2.4, d - last) + .12; last = d; const y = st.ground + .022;
        for (const e of wide ? [-1, 1] : [0]) { marks.push([d - Math.cos(st.psi) * back, st.x - Math.sin(st.psi) * back + e * wide, y, -Math.atan2(st.vx, speed), R.road ? .19 : .07, run]); if (marks.length > N) marks.shift(); }
      }
      next -= dt;
      if (hot && next <= 0) { next = .05; const p = puffs[k++ % puffs.length]; p.t = 0; p.d = d - back; p.s.position.set(st.x - Math.sin(st.psi) * back + (Math.random() - .5) * wide * 2, .25, 0); p.s.visible = true; }
      while (marks.length && d - marks[0][0] > 14) marks.shift();
      mesh.count = marks.length; mesh.visible = marks.length > 0;
      if (marks.length) { marks.forEach(([s, x, y, a, w, n], i) => mesh.setMatrixAt(i, m.compose(pos.set(x, y, d - s), q.setFromAxisAngle(up, a), size.set(w, 1, n)))); mesh.instanceMatrix.needsUpdate = true; }
      for (const p of puffs) { if (p.t > .7) { p.s.visible = false; continue; } p.t += dt; const u = p.t / .7; p.s.position.z = d - p.d; p.s.position.y = .25 + u * .7; p.s.scale.setScalar((R.road ? .7 : .35) + u * 1.5); p.s.material.opacity = .42 * (1 - u); }
    },
  };
}
