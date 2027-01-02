import {taxiLook} from "./taxiLook.js";
import { skipHiddenTransforms } from './perf.js';
// Mobile GLBs retain the separate wheel pivots. The far meshes are pre-merged.
import * as THREE from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';
// распаковка силами браузера, вне основного потока; старый браузер — прежним способом
async function gunzip(data) {
  if (typeof DecompressionStream === 'function') try {
    return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  } catch { /* ниже запасной путь */ }
  return gunzipSync(data);
}
import { equip } from './vehicleFx.js';
import { policePaint, lightBar } from './policeLook.js';
import { skyReflection } from './lighting.js';

// Length, roof height, rear deck length, hood length, front and rear lamp heights.
// Glass, rails, roof signs and mirrors are cosmetic. The solid body spans ~1.82 m.
const sizes = {
  camry:     [4.50,1.44,0.98,1.16,.67,.80],
  cobalt:    [4.28,1.52,0.90,1.06,.61,.76],
  taxi:      [4.28,1.52,0.90,1.06,.61,.76],
  sonata:    [4.50,1.42,0.87,1.14,.62,.81],
  k5:        [4.50,1.42,0.94,1.14,.62,.81],
  tucson:    [4.37,1.63,0.33,1.06,.56,.87],
  cruiser:   [4.50,1.77,0.24,1.07,.85,.89],
  crossover: [4.39,1.59,0.34,1.08,.75,.85],
  byd:       [4.50,1.61,0.39,1.12,.76,.86],
  changan:   [4.40,1.60,0.34,1.08,.84,.89],
  police:    [4.50,1.44,0.98,1.16,.67,.80],
  govcar:    [4.50,1.77,0.24,1.07,.85,.89],
  wcar:      [4.50,1.44,0.98,1.16,.67,.80],
  limo:      [7.00,1.46,0.98,1.16,.68,.81],
};
const colors = {
  camry: [[207,217,225],0x252934,0xadb4be],
  cobalt: [[137,151,165],0xf0f0eb,0x434e61],
  k5: [[97,5,12],0xe3e8ee,0x272d32],
  sonata: [[7,17,35],0xb6bfcb,0xf5f4ed],
  cruiser: [[4,5,7],0xf3f3ef],
  tucson: [[15,49,51],0x9ba2a7],
  crossover: [[63,81,97],0x2e405b],
  changan: [[67,113,171],0x5a6068,0xf1f2ef,0xb9c0c7],
};
const models = new Map(), distant = new Map();
const variants = new WeakMap();
export const paint = new THREE.MeshStandardMaterial({
  vertexColors:true, roughness:0.34, metalness:0.19, side:THREE.DoubleSide,
});
// Лак и стёкла без карты окружения: отражаем градиент неба по вектору
// отражения, с резкой линией горизонта и эффектом Френеля. Одна программа
// на весь поток машин, несколько операций на пиксель, ни одной текстуры.
// Почти чёрные части (шины, решётки) почти не блестят.
function glossShader(shader) {
  Object.assign(shader.uniforms, skyReflection);
  shader.vertexShader='varying vec3 vCar;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCar=position;');
  shader.fragmentShader = 'varying vec3 vCar; uniform vec3 uEnvTop, uEnvHorizon, uEnvGround, uSunDir, uSunColor; uniform float uEnvStrength, uSunGlint, uEnvShift, uLamps;\n' +
    shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      // стёкла — тёмные и гладкие, лак — полуглянец: в них отражается фото неба
      { vec3 c0 = diffuseColor.rgb; float mx = max(c0.r, max(c0.g, c0.b));
        float pane = step(mx,.075) * step(c0.r*1.25,c0.b) * smoothstep(.86,.95,vCar.y);
        roughnessFactor = mix(max(.2, roughnessFactor*.55), .04, pane);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.022,.032,.044), pane); }`).replace('#include <opaque_fragment>', `
      {
        vec3 viewDir = normalize(vViewPosition);
        vec3 ref = inverseTransformDirection(reflect(-viewDir, normal), viewMatrix);
        float f1 = 1.0 - clamp(dot(normal, viewDir), 0.0, 1.0); float f2 = f1 * f1; float fres = f2 * f2 * f1;
        vec3 sky = mix(uEnvHorizon, uEnvTop, smoothstep(0.02, 0.7, ref.y));
        vec3 env = mix(uEnvGround, sky, smoothstep(-0.03, 0.03, ref.y));
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float k = .45 * uEnvStrength * (0.03 + 0.7 * fres) * smoothstep(0.003, 0.03, lum);
        // стекло отражает небо сильнее лака и не бывает угольно-чёрным
        if (roughnessFactor < .06) {
          k = uEnvStrength * (.17 + .62 * fres);
          // в стекле видны мягкие облака и силуэт домов по сторонам улицы
          vec2 cl = ref.xz * 3.1 / (.35 + abs(ref.y));
          float cloud = .5 + .25 * sin(cl.x * 1.7 + 1.3 * sin(cl.y * 1.1)) + .25 * sin(cl.y * 2.3 + cl.x * .8);
          env *= .72 + .62 * smoothstep(.35, .85, cloud);
          float az = ref.x / (.25 + abs(ref.z)) * 5.0, hc = fract(sin(floor(az) * 12.98) * 43758.5);
          env *= 1.0 - .55 * (1.0 - smoothstep(-.02, .02, ref.y - (.08 + .26 * hc) * smoothstep(.12, .5, abs(ref.x))));
        }
        #ifdef USE_COLOR_ALPHA
        k *= 1.0 - .8 * step(.5, vColor.a);
        #endif
        outgoingLight = outgoingLight * (1.0 - 0.3 * k) + env * k;
      }
      #include <opaque_fragment>
      // Прозрачный лак поверх краски (краска помечена альфой цвета): острое отражение улицы и блик солнца.
      // Стоит после opaque_fragment, чтобы ложиться и на такси со своей раскраской.
      #ifdef USE_COLOR_ALPHA
      if (vColor.a > .5) {
        vec3 cv = normalize(vViewPosition), cr = inverseTransformDirection(reflect(-cv, normal), viewMatrix);
        float cf = 1.0 - clamp(dot(normal, cv), 0.0, 1.0); cf = cf * cf * cf * cf; float F = .07 + .78 * cf;
        vec3 ce = mix(uEnvHorizon, uEnvTop, smoothstep(.02, .6, cr.y));
        ce = mix(vec3(dot(ce, vec3(.3, .6, .1))), ce, .3);      // отражение почти нейтральное: синева неба портит красный и чёрный
        vec2 cc = cr.xz * 1.5 / (.3 + abs(cr.y)); cc.y += uEnvShift * .035;
        float cl2 = .5 + .25 * sin(cc.x * 1.9 + 1.2 * sin(cc.y * 1.3)) + .25 * sin(cc.y * 2.6 + cc.x * .9);
        float sheen = smoothstep(.56, .66, cl2) * smoothstep(.1, .24, cr.y);      // светлые облака с чётким краем плывут по лаку
        // дома по сторонам улицы: бегут назад вместе с дорогой
        float cz = (cr.z / max(abs(cr.x), .12) * 16.0 - uEnvShift) / 11.0, ch = fract(sin(floor(cz) * 12.98 + sign(cr.x) * 3.7) * 43758.5);
        float cb = (1.0 - smoothstep(-.015, .015, cr.y - (.14 + .5 * ch) * smoothstep(.12, .5, abs(cr.x)))) * smoothstep(0., .08, fract(cz)) ;
        ce = mix(ce, uEnvGround * 1.5 + uEnvHorizon * (.1 + .12 * ch), cb * .8);
        ce = mix(uEnvGround, ce, smoothstep(-.012, .012, cr.y));
        // ночью по крыше и капоту проплывают фонари
        float lz = fract((cr.z / max(cr.y, .1) * 7.0 - uEnvShift) / 24.0) - .5, lx = abs(cr.x / max(cr.y, .1) * 7.0) - 6.0;
        vec3 lamp = vec3(1.0, .74, .42) * uLamps * smoothstep(.15, .3, cr.y) * exp(-lz * lz * 900.0 - lx * lx * .9) * 1.1;
        float cs = max(dot(cr, uSunDir), 0.0);
        vec3 sunny = uSunColor * uSunGlint * (pow(cs, 1100.0) * 7.0 + pow(cs, 180.0) * .55 + pow(cs, 26.0) * .09);
        // под лаком цвет гуще: серую дымку убираем, насыщенность чуть вверх
        vec3 pc = gl_FragColor.rgb; float pl = dot(pc, vec3(.2126, .7152, .0722)); pc = max(vec3(0.), mix(vec3(pl), pc, 1.25)) * .86;
        gl_FragColor.rgb = pc * (1.0 - F) + ce * F * uEnvStrength * 1.5 + vec3(1.0, .985, .95) * sheen * (.17 + 1.1 * cf) * uEnvStrength * (1.0 - uLamps) * 1.5 + lamp + sunny;
      }
      #endif`);
}
const glossKey = () => 'skyGloss10';
// Тот же блеск для кузовов из props.js (автобусы, грузовики, спецтехника).
export function skyGloss(material) {
  if (!material?.isMeshStandardMaterial || material.transparent) return material;
  if (material.onBeforeCompile === glossShader) return material;
  if (material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return material;
  material.onBeforeCompile = glossShader;
  material.customProgramCacheKey = glossKey;
  return material;
}
skyGloss(paint);
const traffic = ['camry','cobalt','k5','sonata','byd','taxi','tucson','cruiser','crossover',
  'camry','cobalt','taxi','camry','byd','cruiser','sonata','changan','changan','police'];
const bag = [];
export function nextCar() {
  if(!bag.length) {
    bag.push(...traffic);
    for(let i=bag.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [bag[i],bag[j]]=[bag[j],bag[i]];
    }
  }
  return bag.pop();
}

export async function loadFleet(loader,base=location.href) {
  const q=new URLSearchParams(location.search);
  if(q.get('carsprites')==='1'||q.get('carart')==='1') return;
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),12000);
  try {
    await Promise.all(['distant',...Object.keys(sizes)].map(async key=>{
      try {
        const url=new URL('assets/fleet45/'+key+'.glb.bin?v=3',base);
        const res=await fetch(url.href,{signal:abort.signal});
        if(!res.ok) throw Error('HTTP '+res.status);
        const data=new Uint8Array(await res.arrayBuffer());
        const raw=data[0]===31?await gunzip(data):data;
        const {scene}=await loader.parseAsync(raw.buffer,'');
        if(key==='distant') {
          for(const mesh of scene.children) {
            if(!mesh.isMesh || !mesh.geometry.attributes.color) continue;
            if(!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
            markPaint(mesh.geometry);distant.set(mesh.name,mesh.geometry);
          }
          return;
        }
        const wheels=scene.children.filter(o=>o.name.startsWith('wheel'));
        const body=scene.children.find(o=>!wheels.includes(o));
        if(wheels.length!==4 || !body?.geometry?.attributes.color ||
            wheels.some(o=>!o.isMesh || o.position.y<=0)) throw Error('Invalid vehicle');
        for(const o of scene.children) {
          o.material=paint;
          o.castShadow=o===body;
          o.geometry.userData.shared=true;
        }
        markPaint(body.geometry);body.geometry.computeBoundingBox();
        const bounds=body.geometry.boundingBox;
        const scale=sizes[key][0]/(bounds.max.z-bounds.min.z);
        models.set(key,{scene,bodyName:body.name,scale,offset:-(bounds.max.z+bounds.min.z)/2});
      } catch(e) { console.warn('Fleet fallback:',key,e.message); }
    }));
    await loadKit(base,abort.signal).catch(e=>console.warn('Traffic kit:',e.message));   // без набора машины просто остаются прежними
  } finally { clearTimeout(timer); }
}

// Детали поверх кузова (бампер, диффузор, швы, арки, фонари): tools/bake-trafkit.mjs прижал их к поверхности заранее.
const kitted = new Map();
async function loadKit(base,signal) {
  if(new URLSearchParams(location.search).get('trafkit')==='0') return;
  const res=await fetch(new URL('assets/trafkit.bin?v=1',base).href,{signal});
  if(!res.ok) throw Error('HTTP '+res.status);
  let d=new Uint8Array(await res.arrayBuffer()); if(d[0]===31) d=await gunzip(d);
  const buf=d.byteOffset%4?d.slice().buffer:d.buffer, from=d.byteOffset%4?0:d.byteOffset, n=new DataView(buf,from).getUint32(0,true);
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,from+4,n))), at=from+4+n;
  for(const [key,h] of Object.entries(head)) {
    const asset=models.get(key); if(!asset) continue;
    const g=asset.scene.getObjectByName(asset.bodyName).geometry, A=g.attributes, V=A.position.count;
    if(!(A.position.array instanceof Float32Array) || !(A.normal?.array instanceof Float32Array) || !(A.color.array instanceof Uint8Array)) continue;
    const P=new Int16Array(buf,at+h.p,h.v*3), N=new Int8Array(buf,at+h.n,h.v*3), C=new Uint8Array(buf,at+h.c,h.v*3), X=new Uint16Array(buf,at+h.x,h.i), cs=A.color.itemSize;
    const pos=new Float32Array((V+h.v)*3), nor=new Float32Array((V+h.v)*3), col=new Uint8Array((V+h.v)*cs), ix=new (V+h.v>65535?Uint32Array:Uint16Array)(g.index.count+h.i);
    pos.set(A.position.array);nor.set(A.normal.array);col.set(A.color.array);ix.set(g.index.array);
    for(let i=0;i<h.v;i++) {
      const q=(V+i)*3;
      pos[q]=P[i*3]/8000;pos[q+1]=P[i*3+1]/8000;pos[q+2]=P[i*3+2]/8000/asset.scale-asset.offset;
      for(let j=0;j<3;j++){nor[q+j]=N[i*3+j]/127;col[(V+i)*cs+j]=C[i*3+j];}
    }
    for(let i=0;i<h.i;i++)ix[g.index.count+i]=X[i]+V;
    const out=new THREE.BufferGeometry();
    out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('normal',new THREE.BufferAttribute(nor,3));
    out.setAttribute('color',new THREE.BufferAttribute(col,cs,true));out.setIndex(new THREE.BufferAttribute(ix,1));
    out.userData.shared=true;kitted.set(key,out);
  }
}

// Альфа цвета вершины: 255 — краска (на ней лак), 0 — стёкла, пластик, резина, фонари. Краска — самый частый цвет кузова.
function markPaint(g) {
  const c=g.attributes.color; if(!c || c.itemSize!==4) return;
  const a=c.array, n=new Map(), key=i=>a[i]<<16|a[i+1]<<8|a[i+2];
  // считаем по площади треугольников: мелких деталей много, но места они занимают мало
  const p=g.attributes.position, x=g.index?.array, cnt=x?x.length:p.count, at=i=>x?x[i]:i, A=new THREE.Vector3(), B=new THREE.Vector3(), C=new THREE.Vector3();
  for(let i=0;i<cnt;i+=3){A.fromBufferAttribute(p,at(i));B.fromBufferAttribute(p,at(i+1)).sub(A);C.fromBufferAttribute(p,at(i+2)).sub(A);const k=key(at(i)*4);n.set(k,(n.get(k)||0)+B.cross(C).length());}
  const main=[...n].sort((q,w)=>w[1]-q[1])[0][0];
  for(let i=0;i<a.length;i+=4)a[i+3]=key(i)===main?255:0;
}
// Vary body paint only. All instances share positions, normals, indices and wheels.
export function recolor(geo,key,tint) {
  if(!tint) return geo;
  let cache=variants.get(geo);
  if(!cache) variants.set(geo,cache=new Map());
  if(cache.has(tint)) return cache.get(tint);
  const result=new THREE.BufferGeometry();
  result.setIndex(geo.index);
  for(const [name,a] of Object.entries(geo.attributes)) result.setAttribute(name,a);
  const color=geo.attributes.color.clone(), a=color.array, base=colors[key][0];
  const c=new THREE.Color(tint);
  for(let i=0;i<a.length;i+=color.itemSize) {
    if(a[i]===base[0] && a[i+1]===base[1] && a[i+2]===base[2])
      color.setXYZ(i/color.itemSize,c.r,c.g,c.b);
  }
  result.setAttribute('color',color);
  result.userData.shared=true;
  cache.set(tint,result);
  return result;
}

// Компактный хэтчбек игрока: пропорции маленькой городской машины (3,6 × 1,6 × 1,47 м) из того же набора кузовов.
// Рейлинги и чужие надписи убираем, базовый цвет — белый.
const MINI={from:'changan',x:.88,y:.92,z:.82,wheel:.88,paint:0xf0f1ee};
let miniBody=null;
export function makeCompactCar() {
  const asset=models.get(MINI.from);
  if(!asset) return null;
  const root=new THREE.Group(), near=asset.scene.clone(), body=near.getObjectByName(asset.bodyName);
  const wheels=near.children.filter(o=>o!==body), sz=MINI.z*asset.scale;
  if(!miniBody) {
    body.updateMatrix();
    const g=recolor(body.geometry,MINI.from,MINI.paint).clone();
    g.applyMatrix4(body.matrix);g.translate(0,0,asset.offset/asset.scale);
    dropParts(g);
    g.scale(MINI.x,MINI.y,sz);                          // нормали three пересчитает сам
    g.userData={shared:true};miniBody=g;
  }
  body.geometry=miniBody;body.position.set(0,0,0);body.rotation.set(0,0,0);body.scale.set(1,1,1);
  for(const w of wheels) {
    const y=w.position.y*MINI.wheel;
    w.geometry=w.geometry.clone().scale(MINI.wheel,MINI.wheel,MINI.wheel);
    w.position.set(w.position.x*MINI.x,y,(w.position.z+asset.offset/asset.scale)*sz);
  }
  near.userData.keep=true;root.add(near);
  root.userData.model='mini';
  root.userData.fleet={near,far:null,wheels,tint:0};
  root.userData.p={len:3.6,w:1.6,y0:0,y1:1.47,block:true,top:[[0,.4,1.47],[.4,2.7,1.47],[2.7,3.6,.95]]};
  equip(root,1.8,[],wheels[0].position.y,0,.53,.77,.8,0);
  return root;
}
// Отдельные куски кузова (связные по вершинам): рейлинги — длинные узкие и выше крыши.
function dropParts(g) {
  const p=g.attributes.position, ix=g.index?g.index.array:Uint32Array.from({length:p.count},(_,i)=>i), up=new Map(), id=new Int32Array(p.count);
  const par=[], find=a=>{while(par[a]!==a)a=par[a]=par[par[a]];return a;};
  for(let i=0;i<p.count;i++){const k=Math.round(p.getX(i)*2000)+','+Math.round(p.getY(i)*2000)+','+Math.round(p.getZ(i)*2000);let n=up.get(k);if(n===undefined){n=par.length;par.push(n);up.set(k,n);}id[i]=n;}
  for(let i=0;i<ix.length;i+=3){const a=find(id[ix[i]]);par[find(id[ix[i+1]])]=a;par[find(id[ix[i+2]])]=a;}
  const box=new Map();
  for(let i=0;i<ix.length;i++){const v=ix[i],k=find(id[v]);let b=box.get(k);if(!b)box.set(k,b={min:[9,9,9],max:[-9,-9,-9],n:0});b.n++;[p.getX(v),p.getY(v),p.getZ(v)].forEach((c,j)=>{b.min[j]=Math.min(b.min[j],c);b.max[j]=Math.max(b.max[j],c);});}
  const bad=new Set();
  for(const [k,b] of box){const s=b.max.map((v,j)=>v-b.min[j]), side=Math.min(Math.abs(b.min[0]),Math.abs(b.max[0]))+.0, letter=s[0]<.07&&s[1]<.07;
    if(b.min[1]>1.38 && s[0]<.3 && Math.abs(b.min[0]+b.max[0])>.7)bad.add(k);                  // рейлинги
    if(letter && b.max[2]<-2.05 && (b.min[1]>.89 || b.min[1]>.7&&side>.3))bad.add(k);      // надписи сзади
    if(b.min[2]>1.7 && (b.max[1]<.79 && b.min[1]>.335 && !(b.min[0]>-.27&&b.max[0]<.27&&b.max[1]<.54) || letter && b.min[1]>.76))bad.add(k);   // большая решётка и надпись спереди
  }
  g.setIndex([...ix].filter((_,i)=>!bad.has(find(id[ix[i-i%3]]))));
}

export function makeFleetCar(key,plain=false) {
  // патруль — белый K5 в раскраске МВД: именно такие закупают для полиции Астаны
  const patrol=key==='police', model=key; if(patrol && models.get('k5'))key='k5';
  const asset=models.get(key);
  if(!asset) return null;
  const [len,roof,deck,hood,headY,tailY]=sizes[key];
  const palette=colors[key];
  const tint=patrol && palette ? 0xf3f5f5 : palette && !plain && Math.random()<0.48 ? palette[1+Math.floor(Math.random()*(palette.length-1))] : 0;
  const root=new THREE.Group(), near=asset.scene.clone();
  const body=near.getObjectByName(asset.bodyName);
  // «Седан» игрока (camry без покраски) собирается своим набором — carkit.js
  body.geometry=recolor(plain && key==='camry' ? body.geometry : kitted.get(key)||body.geometry,key,tint);
  if(key==="taxi") taxiLook(body);
  const livery=patrol && key==='k5' ? policePaint(paint) : null;if(livery)body.material=livery;
  const wheels=near.children.filter(o=>o!==body);
  const far=distant.has(key)?new THREE.Mesh(recolor(distant.get(key),key,tint),livery||paint):null;
  root.scale.z=asset.scale;
  for(const o of [near,far]) if(o) {
    if (far && o === near) skipHiddenTransforms(o);
    o.position.z=asset.offset;
    o.userData.keep=true;
    root.add(o);
  }
  if(far) far.visible=false;
  if(livery){
    const bar=lightBar(), on=Math.random()<.6;bar.position.set(0,1.395,-.28);bar.userData.keep=true;root.add(bar);root.userData.bar=bar;root.userData.siren=on;
  }
  root.userData.model=model;
  root.userData.fleet={near,far,wheels,tint};
  const top=[[0,deck,roof>1.7?1.10:1.0],[deck,len-hood,roof],[len-hood,len,roof>1.6?1.08:.91]];
  root.userData.p={len,w:1.82,y0:0,y1:roof,block:true,top};
  equip(root,len/2,[],wheels[0].position.y,0,.60,headY,tailY,patrol && (!livery || root.userData.siren)?1.53:0);
  return root;
}
