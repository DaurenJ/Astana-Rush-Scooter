// Патрульная полиция Казахстана, схема МВД 2019 года: белый кузов, голубые капот и крышка багажника, голубая полоса
// с надписью PATRÚLDIK POLISIA, бортовой номер на задней двери и багажнике, эмблема на передней двери, «102» на крыле.
// Раскраска накладывается в шейдере по месту на кузове, поэтому у машины те же блеск, вмятины и дальняя модель.
import * as THREE from 'three';

const BLUE = '#0b9fd3', GOLD = '#e3b02f', W = 1024, H = 1024, ROW = 288;   // строки: правый борт, левый борт, потом капот и багажник
const Z0 = -2.3, Z1 = 2.3, Y0 = .2, Y1 = 1.2, HOOD = [.72, 2.3], LID = [-2.3, -1.3];
const NUMBERS = ['022', '045', '117'];
const px = (z) => (z - Z0) / (Z1 - Z0) * W, py = (y) => (Y1 - y) / (Y1 - Y0) * ROW;

function emblem(g, x, y, r, ring) {
  g.save(); g.translate(x, y);
  if (ring) { g.fillStyle = BLUE; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#9fd6c4'; g.beginPath(); g.arc(0, 0, r * .84, 0, 7); g.fill(); }
  const k = ring ? r * .68 : r; g.fillStyle = GOLD;
  for (let i = -8; i <= 8; i++) { if (Math.abs(i) < 2) continue; const a = -Math.PI / 2 + Math.PI + i * .3 + (i < 0 ? .15 : -.15); g.save(); g.rotate(a); g.translate(k * .82, 0); g.rotate(.5 * Math.sign(i)); g.beginPath(); g.ellipse(0, 0, k * .2, k * .09, 0, 0, 7); g.fill(); g.restore(); }
  g.beginPath(); g.moveTo(-k * .42, -k * .4); g.lineTo(k * .42, -k * .4); g.lineTo(k * .4, k * .12); g.quadraticCurveTo(k * .25, k * .5, 0, k * .62); g.quadraticCurveTo(-k * .25, k * .5, -k * .4, k * .12); g.closePath(); g.fill();
  g.fillStyle = BLUE; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? .13 : .3) * k; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill();
  g.restore();
}
function side(g, right, no) {
  // правый борт: вперёд — вправо; левый: вперёд — влево. Буквы читаются с обеих сторон
  const at = (z) => right ? px(z) : W - px(z);
  g.fillStyle = BLUE; const top = py(.895), low = py(.725);
  g.beginPath(); g.moveTo(at(-2.3), py(.97)); g.lineTo(at(-1.75), top); g.lineTo(at(1.1), top); g.lineTo(at(2.3), py(.8)); g.lineTo(at(2.3), py(.73)); g.lineTo(at(1.1), low); g.lineTo(at(-1.55), low); g.lineTo(at(-2.3), py(.9)); g.closePath(); g.fill();
  const text = (s, z, y, size, colour, style = 'italic 900') => { g.fillStyle = colour; g.font = `${style} ${size}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, at(z), py(y)); };
  const [a, b] = right ? [-.66, .36] : [.36, -.66]; text('PATRÚLDIK', a, .806, 33, '#fff'); text('POLISIA', b, .806, 33, '#fff');
  text(no, -.62, .58, 62, BLUE, '900'); emblem(g, at(.42), py(.545), 46, true); text('102', -1.72, .98, 30, BLUE, '900');
}
function paint(no) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
  for (const right of [true, false]) { g.save(); g.translate(0, right ? 0 : ROW); g.beginPath(); g.rect(0, 0, W, ROW); g.clip(); side(g, right, no); g.restore(); }
  // капот: герб читается спереди. багажник: номер читается сзади, с места игрока
  const y = ROW * 2, h = H - y; g.fillStyle = BLUE; g.beginPath(); g.moveTo(34, y + 4); g.lineTo(478, y + 4); g.lineTo(452, H - 8); g.lineTo(60, H - 8); g.closePath(); g.fill(); emblem(g, 256, y + h * .56, 78, false);
  g.fillStyle = BLUE; g.fillRect(512 + 34, y, 444, h); g.fillStyle = '#fff'; g.font = '900 150px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(768, y + h * .69); g.scale(1, 1.35); g.fillText(no, 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const f = (v) => v.toFixed(4), made = [];
// base — общий лаковый материал машин; возвращает такой же, но с раскраской патруля
export function policePaint(base) {
  const i = Math.floor(Math.random() * NUMBERS.length); if (made[i]) return made[i];
  const m = base.clone(), old = base.onBeforeCompile, map = { value: paint(NUMBERS[i]) };
  m.onBeforeCompile = function (s, r) {
    old.call(this, s, r); s.uniforms.uPatrol = map;
    s.vertexShader = 'varying vec3 vPat, vPatN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = position; vPatN = normal;');
    s.fragmentShader = 'uniform sampler2D uPatrol; varying vec3 vPat, vPatN;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  #ifdef USE_COLOR_ALPHA
  if (vColor.a > .5) {
    vec3 p = vPat, n = normalize(vPatN); vec2 uv; float on = 1.;
    if (n.y > .62 && p.y < 1.12) {
      if (p.z > ${f(HOOD[0])}) uv = vec2((p.x / 1.9 + .5) * .5, ${f((H - ROW * 2) / H)} * (p.z - ${f(HOOD[0])}) / ${f(HOOD[1] - HOOD[0])});
      else if (p.z < ${f(LID[1])}) uv = vec2(.5 + (.5 - p.x / 1.9) * .5, ${f((H - ROW * 2) / H)} * (1. - (p.z - ${f(LID[0])}) / ${f(LID[1] - LID[0])}));
      else on = 0.;
      uv.y = ${f((H - ROW * 2) / H)} - uv.y;
    } else if (abs(n.x) > .45 && p.y < 1.12) {
      float z = (p.z - ${f(Z0)}) / ${f(Z1 - Z0)}, y = (p.y - ${f(Y0)}) / ${f(Y1 - Y0)}; if (p.x > 0.) z = 1. - z;
      uv = vec2(z, 1. - ((p.x > 0. ? 1. : 0.) + 1. - y) * ${f(ROW / H)});
    } else on = 0.;
    vec4 t = textureLod(uPatrol, uv, clamp(log2(max(length(dFdx(p)), length(dFdy(p))) * 223.), 0., 5.)); diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb, t.a * on);
  }
  #endif`);
  };
  m.customProgramCacheKey = () => 'patrolKZ1'; return made[i] = m;
}

// Светобалка на крыше: красная и синяя половины, между ними белый бокс.
const dark = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: .5 });
export function lightBar() {
  const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xc8141c, emissive: 0xff1010, emissiveIntensity: .12, roughness: .25 }), blue = new THREE.MeshStandardMaterial({ color: 0x1450d8, emissive: 0x1048ff, emissiveIntensity: .12, roughness: .25 });
  const put = (w, h, d, m, x, y, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  put(1.16, .035, .25, dark, 0, .035); put(.44, .095, .23, red, -.33, .1).castShadow = true; put(.44, .095, .23, blue, .33, .1).castShadow = true; put(.2, .08, .2, dark, 0, .09);
  for (const x of [-.45, .45]) put(.05, .05, .16, dark, x, .005);
  g.userData.cut = true; g.userData.flash = (t, on) => { const k = on && Math.sin(t * 10) > 0; blue.emissiveIntensity = on ? k ? 3 : .1 : .12; red.emissiveIntensity = on ? k ? .1 : 3 : .12; };
  return g;
}
