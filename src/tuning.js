// Тюнинг Camry: цвет, диски, стёкла, номер. Что есть и сколько стоит — здесь; куплено и выбрано — в progress.js.
import * as THREE from 'three';
import { wheelGeo } from './carkit.js';
import { recolor, paint } from './fleet.js';

export const TUNING = {
  paint: { name: 'Цвет', items: [['', 'Белый', 0, 0xe9edf0], ['black', 'Чёрный', 5000, 0x0b0c0f], ['silver', 'Серебро', 5000, 0xa9b1b9], ['graphite', 'Графит', 6000, 0x3a4048], ['red', 'Красный', 7000, 0xa80c14], ['blue', 'Синий', 7000, 0x0d3f9e], ['sky', 'Бирюзовый', 9000, 0x0aa3b8], ['green', 'Изумруд', 9000, 0x0b5a3c], ['gold', 'Золотой', 15000, 0xb98a2a]] },
  rim: { name: 'Диски', items: [['', 'Заводские', 0, 'linear-gradient(#dfe3e7,#7d858d)'], ['black', 'Чёрные', 8000, 'linear-gradient(#3a3f45,#0c0e11)'], ['spokes', 'Десять спиц', 12000, 'repeating-conic-gradient(#e4e8eb 0 12deg,#2a2f35 12deg 36deg)'], ['turbine', 'Турбина', 15000, 'repeating-conic-gradient(#cfd5da 0 30deg,#23282d 30deg 51.43deg)'], ['gold', 'Золотые', 20000, 'repeating-conic-gradient(#e0b445 0 12deg,#1d1f22 12deg 36deg)']] },
  glass: { name: 'Стёкла', items: [['', 'Заводские', 0, '#3c4856'], ['light', 'Светлые', 4000, '#8ba0b0'], ['dark', 'Глухие', 8000, '#07080a'], ['mirror', 'Зеркальные', 14000, 'linear-gradient(#bfe3ff,#4f7fb0 55%,#20364e)'], ['amber', 'Янтарные', 14000, 'linear-gradient(#ffd890,#a7601a 60%,#3a1e08)']] },
  plate: { name: 'Номер', price: 10000 },
};
export const STOCK_PLATE = '707ARA01';
// только то, что бывает на номере: три цифры, три латинские буквы, регион; похожую кириллицу меняем на латиницу
const CYR = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Б: 'B', Г: 'G', Д: 'D', Ж: 'J', З: 'Z', И: 'I', Й: 'I', Қ: 'Q', Л: 'L', П: 'P', У: 'U', Ф: 'F', Ш: 'W', Э: 'E', Ю: 'U', Я: 'Y' };
export function cleanPlate(s) {
  const src = [...String(s || '').toUpperCase()].map((c) => CYR[c] || c); let out = '';
  for (const c of src) { const n = out.length, digit = n < 3 || n > 5; if (n < 8 && (digit ? /\d/ : /[A-Z]/).test(c)) out += c; }
  return out;
}
export const fullPlate = (s) => s.length === 8 && +s.slice(6) >= 1 && +s.slice(6) <= 20;
export const showPlate = (s) => [s.slice(0, 3), s.slice(3, 6), s.slice(6)].filter(Boolean).join(' ');

const RIMS = {
  '': {}, black: { dark: true }, spokes: { n: 10, lean: 0, thin: .8 }, turbine: { n: 7, lean: .34, thin: 1.9 }, gold: { n: 10, lean: 0, thin: .9, face: 0xd9a632, ring: 0xe8bd55 },
};
// стекло: цвет, сила отражения, оттенок отражения
const GLASS = { light: [0x5d7282, .8, 0xffffff], dark: [0x010102, .42, 0xffffff], mirror: [0x1a2b3a, 2.5, 0xbfe0ff], amber: [0x2a1405, 1.9, 0xffb55e] }, glassMade = {};
function glassPaint(id) {
  if (!GLASS[id]) return paint; if (glassMade[id]) return glassMade[id];
  const [hex, power, tone] = GLASS[id], m = paint.clone(), old = paint.onBeforeCompile, body = { value: new THREE.Color(hex) }, shine = { value: new THREE.Color(tone).multiplyScalar(power) };
  m.onBeforeCompile = function (s, r) {
    old.call(this, s, r); s.uniforms.uPane = body; s.uniforms.uShine = shine;
    s.fragmentShader = 'uniform vec3 uPane, uShine;\n' + s.fragmentShader.replace('vec3(.022,.032,.044)', 'uPane').replace('env *= .72 + .62', 'env *= uShine; env *= .72 + .62');
  };
  m.customProgramCacheKey = () => 'tunedGlass1'; return glassMade[id] = m;
}

function plateFace(c, text) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.fillStyle = '#0a0c0e'; g.beginPath(); g.roundRect(0, 0, w, h, 14); g.fill();
  g.fillStyle = '#f5f7f8'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 10); g.fill();
  g.fillStyle = '#00a3bd'; g.fillRect(22, 24, 58, 38); g.fillStyle = '#ffd33a'; g.beginPath(); g.arc(51, 42, 9, 0, 7); g.fill();
  g.fillStyle = '#0a0c0e'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 30px Arial, sans-serif'; g.fillText('KZ', 51, 84);
  g.font = '800 86px Arial, sans-serif'; g.fillText(text.slice(0, 3), 168, h / 2 + 4); g.fillText(text.slice(3, 6), 322, h / 2 + 4, 150); g.fillRect(408, 12, 5, h - 24); g.font = '800 74px Arial, sans-serif'; g.fillText(text.slice(6), 457, h / 2 + 4, 78);
}

// body — кузов, wheels — четыре колеса, K — группа навесных деталей (carkit.js)
export function createTuner(body, wheels, K) {
  const stock = body.geometry, rims = wheels.map((w) => ({ w, geo: w.geometry })), made = {}; let now = {};
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 118;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: .5 }), edge = new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: .6 }), plates = [];
  // табличка встаёт поверх заводской: самая выступающая точка под ней
  const ray = new THREE.Raycaster(), at = new THREE.Vector3(), to = new THREE.Vector3();
  function mount(y, s) {
    let far = 0; body.updateWorldMatrix(true, false); K.updateWorldMatrix(true, false); const M = K.matrixWorld, back = M.clone().invert();
    for (const x of [-.22, -.11, 0, .11, .22]) for (const dy of [-.045, 0, .045]) { ray.set(at.set(x, y + dy, s * 4).applyMatrix4(M), to.set(0, 0, -s).transformDirection(M)); const p = ray.intersectObject(body, false)[0]; if (p) far = Math.max(far, p.point.applyMatrix4(back).z * s); }
    if (!far) return; const o = new THREE.Mesh(new THREE.BoxGeometry(.505, .122, .012), [edge, edge, edge, edge, s > 0 ? face : edge, s > 0 ? edge : face]);
    o.position.set(0, y, s * (far + .004)); o.visible = false; K.add(o); plates.push(o);
  }
  mount(.45, 1); mount(.65, -1);
  function rimOf(id, w, geo) {
    if (!id) return geo; const side = Math.sign(w.position.x) || 1, key = id + side; if (made[key]) return made[key];
    geo.computeBoundingBox(); const b = geo.boundingBox; return made[key] = wheelGeo((b.max.y - b.min.y) / 2, (b.max.x - b.min.x) / 2, side, RIMS[id]);
  }
  return {
    get now() { return now; },
    set(t = {}) {
      now = t; const c = TUNING.paint.items.find(([id]) => id === (t.paint || ''));
      body.geometry = t.paint && c ? recolor(stock, 'camry', c[3]) : stock; body.material = glassPaint(t.glass);
      for (const { w, geo } of rims) w.geometry = rimOf(t.rim in RIMS ? t.rim : '', w, geo);
      const own = t.plate && fullPlate(t.plate); for (const o of plates) o.visible = !!own; if (own) { plateFace(canvas, t.plate); tex.needsUpdate = true; }
    },
  };
}
