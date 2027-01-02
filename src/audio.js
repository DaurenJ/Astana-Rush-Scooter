// Game effects. Background music and continuous street noise are disabled.
import { MOTION_PCM, MOTION_SAMPLE_RATE } from "./motion-sfx.js";
const KEY = 'astanaScooter.sound';
let nextHorn = 0;
function allowHorn(){
  if (!ctx || ctx.currentTime < nextHorn) return false;
  nextHorn = ctx.currentTime + 5;
  return true;
}
let ctx = null, master, sfxBus, comp;
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* */ }

// ---------- ноты ----------
const A4 = 440;
const hz = (semi) => A4 * Math.pow(2, semi / 12);      // полутона от A4
// лад: ре-дорийский / минорная пентатоника — звучит «по-степному»
const D3 = -19, NOTE = { D3, E3: -17, F3: -16, G3: -14, A3: -12, C4: -9, D4: -7, E4: -5, F4: -4, G4: -2, A4: 0, C5: 3, D5: 5 };

const pluckCache = new Map();
// струна домбры: короткий шумовой импульс в линии задержки с затуханием
function pluckBuffer(freq, dur = 1.1, bright = 0.5) {
  const key = freq.toFixed(1) + bright;
  if (pluckCache.has(key)) return pluckCache.get(key);
  const sr = ctx.sampleRate, n = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, n, sr);
  const out = buf.getChannelData(0);
  const N = Math.max(2, Math.round(sr / freq));
  const line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = (Math.random() * 2 - 1) * (1 - bright * 0.5) + (i < N / 2 ? bright : -bright) * 0.5;
  let idx = 0, prev = 0;
  const damp = 0.996 - 0.004 * (1 - bright);
  for (let i = 0; i < n; i++) {
    const cur = line[idx];
    const nxt = line[(idx + 1) % N];
    const v = damp * (cur + nxt) * 0.5;
    line[idx] = v;
    out[i] = cur * 0.8 + prev * 0.2;        // лёгкое сглаживание — «деревянный» тембр
    prev = cur;
    idx = (idx + 1) % N;
  }
  // мягкая атака, чтобы не щёлкало
  for (let i = 0; i < 64 && i < n; i++) out[i] *= i / 64;
  pluckCache.set(key, buf);
  return buf;
}

function playBuf(buf, t, vol, bus, rate = 1, pan = 0) {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vol;
  let node = g;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  s.connect(g);
  node.connect(bus);
  s.start(t);
  return s;
}

function tone(freq, t, dur, { type = 'sine', vol = 0.3, to = null, attack = 0.005, bus = sfxBus } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.onended=()=>{o.disconnect();g.disconnect();};
  o.start(t); o.stop(t + dur + 0.02);
}

// Short mono Foley buffers. Render each variation once, then play one source per action.
const movementClips = new Map();
let strideIndex = 0;
function movement(key, volume, rate = 1) {
  if (!ctx || paused || !enabled) return;
  let clip = movementClips.get(key);
  if (!clip && Object.hasOwn(MOTION_PCM, key)) {
    // Decode once per recording, without loading or decoding files during play.
    const bytes = atob(MOTION_PCM[key]);
    clip = ctx.createBuffer(1, bytes.length / 2, MOTION_SAMPLE_RATE);
    const data = clip.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const pcm = bytes.charCodeAt(i*2) | (bytes.charCodeAt(i*2+1) << 8);
      data[i] = (pcm >= 32768 ? pcm - 65536 : pcm) / 32768;
    }
    movementClips.set(key, clip);
  }
  if (!clip) {
    const sr = 24000;
    const boost = key === 'boost', lift = boost || key === 'jump';
    const land = key === 'land', turn = key === 'turn';
    const duration = boost ? .39 : lift ? .265 : turn ? .145 : land ? .19 : .135;
    clip = ctx.createBuffer(1, Math.ceil(duration * sr), sr);
    const data = clip.getChannelData(0);
    const pitch = [1, .89, 1.07, .95][key] ?? (land ? .79 : 1);
    const roll = land ? .032 : lift ? .019 : .022 * pitch;
    let low = 0, mid = 0, high = 0, phase = 0, peak = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / sr, u = t / duration;
      const white = Math.random() * 2 - 1;
      low += .063 * pitch * (white - low);
      mid += .23 * pitch * (white - mid);
      high += .57 * (white - high);
      // Heel impact followed by a quieter forefoot contact.
      const heel = Math.min(1,t/.003) * Math.exp(-t/(land ? .041 : .023));
      const toe = t < roll ? 0 : Math.min(1,(t-roll)/.005) * Math.exp(-(t-roll)/.023);
      phase += 2*Math.PI * pitch * (126 + 135*Math.exp(-t/.012)) / sr;
      const body = .48*Math.sin(phase) + .21*Math.sin(phase*2.28) + low;
      let sample = turn ? 0 : body*(heel + .46*toe) + (mid-low)*(.81*heel + toe);
      sample += (high-mid)*(.19*heel + .39*toe);
      // Cloth and air movement swell after push-off and taper to silence.
      if (lift || turn) {
        const sweep = Math.sin(Math.PI*Math.pow(u,.70)) ** 2;
        sample += sweep*((mid-low)*.86 + (high-mid)*(.12 + u*(boost ? .95 : .38)));
      }
      data[i] = sample * Math.min(1,(duration-t)/.012);
      peak = Math.max(peak, Math.abs(data[i]));
    }
    for (let i=0; i<data.length; i++) data[i] /= Math.max(.01,peak);
    movementClips.set(key, clip);
  }
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  source.buffer = clip;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain); gain.connect(sfxBus);
  source.onended=()=>{source.disconnect();gain.disconnect();};
  source.start();
}

let noiseBuf = null;
function noise(t, dur, { scrape = false, vol = 0.3, freq = 1200, q = 0.8, type = 'bandpass', to = null, bus = sfxBus } = {}) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  if (scrape) {
    // Contact, sustained friction, then release as the courier slows down.
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * .55, t + .045);
    g.gain.linearRampToValueAtTime(vol, t + .17);
    g.gain.linearRampToValueAtTime(vol * .42, t + .28);
    g.gain.linearRampToValueAtTime(0, t + dur);
  } else {
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

let paused=false;
let lastHit=-9, lastSkid=-9, lastPass=-9;
// глухой удар: низкочастотный шум с мягким началом
function thud(t, dur, vol, freq) {
  if (!noiseBuf) noise(t, .02, { vol: .0001 });
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.Q.value = .3;
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * .35, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + .014); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus);
  s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  s.start(t, Math.random() * .5); s.stop(t + dur + .02);
}
let carBuffer = null;
// Auto24 by ArttuSal (CC0), one-second excerpt, https://freesound.org/s/773809/
async function loadCarPass() {
  try {
    const response = await fetch(new URL('../Single-Car-1s.mp3', import.meta.url));
    if (response.ok) carBuffer = await ctx.decodeAudioData(await response.arrayBuffer());
  } catch { /* Optional sound: never block gameplay. */ }
}

// Записанные звуки, выбранные владельцем игры на слух (источники — SOUND_LICENSE.md)
const clips = {}, lastClip = {};
function loadClips() {
  for (const name of ['moped', 'kick', 'skid', 'pass', 'horn', 'bus', 'whistle', 'money', 'click', 'doors', 'crossing', 'river', 'wind', 'wedding', 'motorcade', 'trainhorn', 'train', 'salute', 'chase'])
    fetch(new URL(`../assets/snd/${name}.mp3`, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ctx.decodeAudioData(b)).then(b => { clips[name] = b; }).catch(() => {});
}
// gap — не чаще, чем раз в столько секунд; spread — разброс тона, чтобы повторы не звучали одинаково
function clip(name, { vol = 1, gap = .1, rate = 1, spread = 0, at = 0 } = {}) {
  if (!ctx || paused || !enabled || !clips[name]) return;
  const t = ctx.currentTime + at;
  if (t - (lastClip[name] ?? -99) < gap) return;
  lastClip[name] = t;
  const s = playBuf(clips[name], t, vol, sfxBus, rate * (1 + (Math.random() - .5) * spread));
  s.onended = () => s.disconnect();
}
// петля: файл записан три раза подряд, играет средняя треть — без щелчка на стыке
function loopClip(name) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), T = clips[name].duration / 3;
  s.buffer = clips[name]; s.loop = true; s.loopStart = T; s.loopEnd = T * 2; g.gain.value = 0;
  s.connect(g); g.connect(sfxBus); s.start(0, T);
  return { s, g };
}
let chase = null, motor = null, hall = null, hallK = 0;
function motorSet(name, on, k = 0) {
  if (motor && (!on || motor.name !== name)) { const m = motor; motor = null; m.g.gain.setTargetAtTime(0, ctx.currentTime, .08); m.s.onended = () => { m.s.disconnect(); m.g.disconnect(); }; m.s.stop(ctx.currentTime + .45); }
  if (!on || !clips[name]) return;
  if (!motor) { motor = { ...loopClip(name), name, last: -1 }; motor.g.gain.setTargetAtTime(name === 'kick' ? .7 : .55, ctx.currentTime, .12); }
  if (ctx.currentTime - motor.last >= .1) { motor.last = ctx.currentTime; motor.s.playbackRate.setTargetAtTime(.85 + .7 * Math.max(0, Math.min(1, k)), ctx.currentTime, .25); }
}

// Quiet synthetic motor hum; fade and disconnect every completed ride.
let ride = null;
let hum = 1;
function rideSet(on, k) {
  if (!ctx) return;
  if (on && !ride) {
    const src = ctx.createOscillator(), g = ctx.createGain(), filter = ctx.createBiquadFilter();
    src.type = hum < .6 ? 'sawtooth' : 'triangle'; src.frequency.value = 84 * hum;
    filter.type='lowpass';filter.frequency.value=260;filter.Q.value=.5;
    src.connect(filter);filter.connect(g);g.connect(sfxBus);
    g.gain.value=0;g.gain.setTargetAtTime(.034,ctx.currentTime,.08);
    src.start();ride={src,g,filter,lastRate:-Infinity};
  } else if (!on && ride) {
    const r=ride;ride=null;
    r.g.gain.setTargetAtTime(0,ctx.currentTime,.08);
    r.src.onended=()=>{r.src.disconnect();r.filter.disconnect();r.g.disconnect();};
    r.src.stop(ctx.currentTime+.45);
  }
  if(ride && k!==undefined && ctx.currentTime-ride.lastRate>=.1){
    ride.lastRate=ctx.currentTime;
    ride.src.frequency.setTargetAtTime(hum*(78+38*Math.max(0,Math.min(1,k))),ctx.currentTime,.2);
  }
}

// ---------- публичное ----------
export const audio = {
  get enabled() { return enabled; },

  // первое касание/клик: создать звук
  unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.9 : 0;
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8;
      sfxBus.connect(master);
      hall = null; if (hallK) this.tunnel(hallK);
      master.connect(comp); comp.connect(ctx.destination);
      loadCarPass(); loadClips();
    }
    if (ctx.state === 'suspended' && !paused && !document.hidden) ctx.resume().catch(() => {});
  },

  setEnabled(on) {
    enabled = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* */ }
    if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
  },

  // туннель: гулкое эхо от всех звуков дороги
  tunnel(k) {
    hallK = k; if (!ctx || !sfxBus) return;
    if (!hall) {
      if (!k) return; const n = ctx.sampleRate * 1.5 | 0, buf = ctx.createBuffer(2, n, ctx.sampleRate), c = ctx.createConvolver(), g = ctx.createGain(), low = ctx.createBiquadFilter();
      for (let ch = 0; ch < 2; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.6; }
      c.buffer = buf; low.type = 'lowpass'; low.frequency.value = 2600; g.gain.value = 0; sfxBus.connect(c); c.connect(low); low.connect(g); g.connect(master); hall = g;
    }
    hall.gain.setTargetAtTime(k * .55, ctx.currentTime, .12);
  },

  // Reserved lifecycle hook for a future user-supplied soundtrack.
  music() {},
  suspend(on) { paused=!!on; if (ctx && ctx.state !== 'closed') (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },

  // самокат: on — едет (k 0..1 — насколько быстро), off — слез
  // record — имя записанного мотора (мопед, самокат); у машин гул синтезирован
  ride(on, k, pitch = 1, record = '') {
    if (!ctx) return;
    motorSet(record, on && !!record, k);
    if (pitch !== hum) { rideSet(false); hum = pitch; } rideSet(on && !record, k);
  },
  // NOMAD ENERGY: открыл банку и выпил; высокий прыжок
  energyDrink() { if (!ctx) return; this.scooterOn(); },
  energyJump() { movement('boost', .37); },
  get riding() { return !!ride || !!motor; },

  // ---------- эффекты ----------
  step(vol = 1) {
    const foot = strideIndex++ % 5;
    movement(foot, vol * (foot % 2 ? .153 : .17), .96 + Math.random() * .08);
  },
  coin() { clip('money', { vol: .8, gap: .25, spread: .06 }); },
  jump() { movement('jump', .32); },
  land() { movement('land', .31, .96 + Math.random() * .08); },
  // шины в заносе: мягкое низкое шуршание, не чаще раза в секунду и не поверх удара
  skid() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    if (t - lastSkid < 1.3 || t - lastHit < .7) return;
    lastSkid = t;
    clip('skid', { vol: .6, spread: .14 });
  },
  slide() {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, .40, { scrape: true, vol: .48, freq: 1250, to: 480, q: 1.05 });
    noise(t, .095, { vol: .16, freq: 2300, to: 1050, q: .85 });
  },
  lane() { movement('turn', .135); },
  carPass(dx, eta) {
    if (!carBuffer || paused || !enabled || ctx.state !== 'running') return;
    if (ctx.currentTime - lastPass < 1.1 || ctx.currentTime - lastHit < .5) return;   // в плотном потоке — не от каждой машины
    lastPass = ctx.currentTime;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    source.buffer = carBuffer;
    const now = ctx.currentTime, peak = now + Math.max(.06, eta);
    const volume = .4 - .06 * Math.abs(dx);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(volume * .32, (now + peak) / 2);
    level.gain.linearRampToValueAtTime(volume, peak);
    level.gain.linearRampToValueAtTime(volume * .32, (peak + now + 1) / 2);
    level.gain.linearRampToValueAtTime(0, now + 1);
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1500; soft.Q.value = .4;
    source.connect(soft); soft.connect(level);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = dx * .18;
      level.connect(pan); pan.connect(sfxBus);
    } else level.connect(sfxBus);
    source.start(now, 0, 1);
  },

  horn(big = false) { if (allowHorn()) clip(big ? 'bus' : 'horn', { vol: .8, spread: .06 }); },
  // SMS на телефон: два коротких «дзынь»
  sms() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(hz(19), t, 0.09, { type: 'sine', vol: 0.18 });
    tone(hz(24), t + 0.12, 0.14, { type: 'sine', vol: 0.18 });
    tone(hz(19), t + 0.45, 0.09, { type: 'sine', vol: 0.18 });
    tone(hz(24), t + 0.57, 0.14, { type: 'sine', vol: 0.18 });
  },
  // порыв ветра: шум, нарастает и уходит, фильтр «завывает»
  blizzard() { this.wind(); },
  firework() { clip('salute', { vol: .8, gap: 2 }); },
  wind(dur = 1.2) { clip('wind', { gap: 1.5 }); if (dur > 3) clip('wind', { gap: 1.5, at: 1.9, rate: .92 }); },
  // бауырсақ: время «вязнет» — тон плавно уходит вниз; конец — обратно вверх
  slowOn() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    tone(620, t, .62, { type: 'triangle', vol: .17, to: 150, attack: .02 });
    tone(930, t, .55, { vol: .07, to: 230, attack: .02 });
    noise(t, .55, { scrape: true, vol: .13, freq: 1500, to: 260, q: .9 });
  },
  slowOff() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    tone(180, t, .34, { type: 'triangle', vol: .13, to: 620, attack: .02 });
    noise(t, .32, { scrape: true, vol: .08, freq: 320, to: 1500, q: .9 });
  },
  // второй шанс: три ноты вверх
  revive() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    [392, 523, 784].forEach((f, i) => tone(f, t + i * .09, i === 2 ? .42 : .16, { type: 'triangle', vol: .2, attack: .008 }));
  },
  // рация строителя: щелчок тангенты, короткое «пш-ш», отбой
  radio() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    noise(t, .03, { vol: .11, freq: 2600, q: 1.4 });
    noise(t + .03, .30, { scrape: true, vol: .13, freq: 1900, to: 1500, q: 1.1 });
    tone(1150, t + .31, .07, { type: 'square', vol: .016 });
  },
  // затвор фотокамеры «Сергек»
  shutter() {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.04, { vol: 0.3, freq: 3500, q: 1, type: 'highpass' });
    noise(t + 0.07, 0.05, { vol: 0.25, freq: 2500, q: 1, type: 'highpass' });
    tone(1800, t + 0.15, 0.12, { type: 'square', vol: 0.04 });
  },
  // голуби взлетели: хлопанье крыльев
  // голуби: прежний звук не понравился, новые тоже — пока без звука
  flutter() {},
  // той: кортеж сигналит «та-та-та»
  weddingHorn() { if (allowHorn()) clip('wedding', { vol: .8 }); },
  // короткий кюй на тойе: пара тактов домбры
  dombra() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime, tune = [NOTE.D4, NOTE.D4, NOTE.F4, NOTE.G4, NOTE.A4, NOTE.G4, NOTE.F4, NOTE.G4, NOTE.D4, NOTE.D4];
    tune.forEach((n, i) => { const at = t + i * .17; playBuf(pluckBuffer(hz(n), .7, .6), at, .3, sfxBus); playBuf(pluckBuffer(hz(NOTE.D3), .6, .5), at + .012, i % 2 ? .1 : .2, sfxBus); });
  },
  // машина просвистела рядом
  // рывок нитро: те же записи — свист обгона пониже и порыв ветра
  nitro() { clip('pass', { vol: 1, rate: .58, gap: 0 }); clip('wind', { vol: .55, rate: 1.5, gap: .4 }); },
  whoosh() { clip('pass', { vol: .9, gap: .5, spread: .1 }); },
  // асық об асық: сухие щелчки кости
  asyk(hits = 1) {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    for (let i = 0; i < hits; i++) { tone(1500 + i * 170, t + i * .045, .05, { type: 'triangle', vol: .2, attack: .002 }); noise(t + i * .045, .03, { vol: .2, freq: 2400, q: 2 }); }
  },
  // сирена кортежа: «вой» вверх-вниз
  siren() { clip('motorcade', { gap: 4 }); },
  // полицейская сирена погони: воет, пока едет за игроком, громкость по расстоянию
  wail(k = 1) {
    if (!ctx || paused || !enabled || !clips.chase) return;
    const t = ctx.currentTime;
    if (!chase) { const c = chase = loopClip('chase'); c.s.onended = () => { c.s.disconnect(); c.g.disconnect(); if (chase === c) chase = null; }; }
    // зовут каждые полсекунды; перестали звать — сирена сама затихает
    const g = chase.g.gain; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, .12); g.setTargetAtTime(0, t + .7, .15); chase.s.stop(t + 1.6);
  },
  // свисток инспектора: две трели
  whistle() { clip('whistle', { gap: .8 }); },
  // ---------- город ----------
  // железнодорожный переезд: звонок, гудок тепловоза, стук колёс
  railBell(vol = 1) {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    tone(1180, t, .3, { type: 'sine', vol: .07 * vol, attack: .002 }); tone(2790, t, .16, { type: 'sine', vol: .03 * vol, attack: .002 });
  },
  trainHorn() { clip('trainhorn'); },
  trainRoll() { clip('train'); },
  // светофор для пешеходов: частый писк, пока горит зелёный
  crossing() { clip('crossing'); },
  // станция LRT: мягкий перезвон из трёх нот и шум дверей поезда
  station() {
    if (!ctx || paused || !enabled) return;
    const t = ctx.currentTime;
    [659, 523, 784].forEach((f, i) => { tone(f, t + i * .24, .7, { vol: .1, attack: .01 }); tone(f * 2, t + i * .24, .4, { vol: .025, attack: .01 }); });
    noise(t + .95, .5, { scrape: true, vol: .07, freq: 2600, to: 1500, q: .7 });
  },
  // двери автобуса: пневматика «пш-ш» и стук
  busDoor() { clip('doors', { vol: .8 }); },
  // мост через Есиль: ветер и плеск воды
  river() { clip('river'); },
  // скутер: подобрал — электрический разгон, кончился — затихание
  scooterOn() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(260, t, 0.5, { type: 'sawtooth', vol: 0.05, to: 900 });
    tone(hz(19), t + 0.1, 0.25, { type: 'triangle', vol: 0.15 });
    tone(hz(26), t + 0.22, 0.35, { type: 'triangle', vol: 0.13 });
  },
  scooterOff() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(700, t, 0.45, { type: 'sawtooth', vol: 0.045, to: 180 });
  },
  bonk() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(300, t, 0.18, { type: 'triangle', vol: 0.25, to: 160 });
    noise(t, 0.1, { vol: 0.15, freq: 800 });
  },
  // Удары глухие и низкие: без резкого высокого шума, который слышался как хлыст.
  impact(kind,force,fatal) {
    if (!ctx) return;
    const t=ctx.currentTime, level=force*(fatal?1:.72);
    if(!fatal && t-lastHit<.16)return;
    lastHit=t;
    if(kind==='walker'||kind==='side'){
      tone(118,t,.16,{vol:.2*level,to:62,attack:.012});
      thud(t,.2,.16*level,420);
    }else if(kind==='trip'){
      tone(132,t,.17,{vol:.24*level,to:60,attack:.01});
      thud(t,.18,.17*level,560);
    }else{
      const heavy=kind==='heavy';
      tone(heavy?92:124,t,heavy ? .42 : .3,{vol:.4*level,to:heavy?36:48,attack:.008});
      thud(t,heavy ? .36 : .27,.34*level,heavy?380:620);
      tone(heavy?210:265,t+.02,.16,{type:'triangle',vol:.055*level,to:150,attack:.014});   // кузов
    }
    if(fatal){
      tone(95,t+.32,.26,{vol:.19*level,to:42});
      this.music('off');
    }
  },
  crash() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(110, t, 0.5, { vol: 0.5, to: 40 });
    noise(t, 0.45, { vol: 0.4, freq: 1500, to: 300, q: 0.5 });
    noise(t + 0.03, 0.3, { vol: 0.15, freq: 5000, q: 2 }); // «звяк»
    this.music('off');
  },
  delivery() {
    if (!ctx) return;
    const t = ctx.currentTime;
    // домбровый «перебор» вверх и колокольчик
    ['D4', 'F4', 'A4', 'D5'].forEach((n, i) => playBuf(pluckBuffer(hz(NOTE[n]), 1.1, 0.7), t + i * 0.07, 0.4, sfxBus));
    tone(hz(17), t + 0.3, 0.6, { type: 'sine', vol: 0.15 });
    tone(hz(24), t + 0.3, 0.5, { type: 'sine', vol: 0.08 });
  },
  tickLow() {
    if (!ctx) return;
    tone(1200, ctx.currentTime, 0.05, { type: 'square', vol: 0.05 });
  },
  timeUp() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(440, t, 0.35, { type: 'sawtooth', vol: 0.12, to: 330 });
    tone(330, t + 0.35, 0.6, { type: 'sawtooth', vol: 0.12, to: 196 });
    this.music('off');
  },
  record() {
    if (!ctx) return;
    const t = ctx.currentTime;
    ['D4', 'A4', 'D5', 'F4', 'A4', 'D5'].forEach((n, i) => playBuf(pluckBuffer(hz(NOTE[n]), 1.1, 0.75), t + 0.2 + i * 0.1, 0.45, sfxBus));
    tone(hz(5), t + 0.8, 0.9, { type: 'triangle', vol: 0.16 });
    tone(hz(9), t + 0.8, 0.9, { type: 'triangle', vol: 0.12 });
  },
  // для проверки: уровень сигнала на выходе за последние ~50 мс
  level() {
    if (!ctx) return null;
    if (!this._an) { this._an = ctx.createAnalyser(); this._an.fftSize = 2048; comp.connect(this._an); }
    const d = new Float32Array(this._an.fftSize);
    this._an.getFloatTimeDomainData(d);
    let peak = 0, sum = 0;
    for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    return { state: ctx.state, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), nan: d.some((v) => Number.isNaN(v)) };
  },
  click() { clip('click', { gap: .04 }); },
};
