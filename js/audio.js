// Áudio: samples (cartas, vindos do trutec) + sons sintetizados
// (bolas de sinuca, caçapa, taco) e uma musiquinha da jukebox feita no WebAudio.

let ctx = null;
let master = null;
const buffers = new Map();

const FILES = {
  play1: 'assets/card-play-1.wav', play2: 'assets/card-play-2.wav', play3: 'assets/card-play-3.wav', play4: 'assets/card-play-4.wav',
  deal1: 'assets/card-deal-1.wav', deal2: 'assets/card-deal-2.wav', deal3: 'assets/card-deal-3.wav', deal4: 'assets/card-deal-4.wav',
  click: 'assets/sons/clique-suave.wav', ok: 'assets/sons/confirmar.wav', err: 'assets/sons/erro.wav'
};

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  for (const [k, url] of Object.entries(FILES)) {
    fetch(url).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => buffers.set(k, buf)).catch(() => {});
  }
}

export function play(name, vol = 1, rate = 1) {
  if (!ctx) return;
  const buf = buffers.get(name);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(g).connect(master);
  src.start();
}

export function playCard() { play('play' + (1 + Math.floor(Math.random() * 4)), 0.7); }
export function dealCard() { play('deal' + (1 + Math.floor(Math.random() * 4)), 0.5); }

function noiseBuffer(sec) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
let _noise = null;
function noise() { if (!_noise) _noise = noiseBuffer(1); return _noise; }

// Batida bola-bola: clique curto e agudo (volume ~ velocidade do impacto)
let lastClack = 0;
export function ballClack(speed) {
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastClack < 0.015) return;
  lastClack = now;
  const v = Math.min(1, speed / 3.5);
  if (v < 0.02) return;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(2400 + Math.random() * 600, now);
  o.frequency.exponentialRampToValueAtTime(1200, now + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.5 * v, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  o.connect(g).connect(master);
  o.start(now); o.stop(now + 0.07);
  const n = ctx.createBufferSource(); n.buffer = noise();
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
  const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.25 * v, now); g2.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
  n.connect(f).connect(g2).connect(master); n.start(now, Math.random() * 0.5, 0.03);
}

// Tabela (borda): baque abafado
export function cushionThud(speed) {
  if (!ctx) return;
  const v = Math.min(1, speed / 4);
  if (v < 0.03) return;
  const now = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(180, now); o.frequency.exponentialRampToValueAtTime(70, now + 0.12);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.35 * v, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  o.connect(g).connect(master); o.start(now); o.stop(now + 0.15);
}

// Bola caindo na caçapa
export function pocketDrop() {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const t = now + i * 0.07;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(260 - i * 40, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.1);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.3 / (i + 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.13);
  }
}

// Tacada: "toc" de couro
export function cueHit(power) {
  if (!ctx) return;
  const now = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noise();
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.6 * (0.3 + power), now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  n.connect(f).connect(g).connect(master); n.start(now, 0, 0.06);
}

// ------------------------------------------------------------------ cozinha / bebida
// gole: dois "glup" graves
export function gulp() {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 2; i++) {
    const t = now + i * 0.22;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(320, t + 0.06); o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.15);
  }
}
// despejando: chiado borbulhante
export function pour(sec = 0.6) {
  if (!ctx) return;
  const now = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noise(); n.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(700, now); f.frequency.linearRampToValueAtTime(1300, now + sec); f.Q.value = 3;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 18; const lg = ctx.createGain(); lg.gain.value = 0.12;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.22, now + 0.05); g.gain.setValueAtTime(0.22, now + sec - 0.1); g.gain.exponentialRampToValueAtTime(0.001, now + sec);
  lfo.connect(lg).connect(g.gain);
  n.connect(f).connect(g).connect(master);
  n.start(now); n.stop(now + sec); lfo.start(now); lfo.stop(now + sec);
}
// gelo batendo na coqueteleira
export function rattle() {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const t = now + i * 0.03 + Math.random() * 0.02;
    const n = ctx.createBufferSource(); n.buffer = noise();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500 + Math.random() * 2500; f.Q.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    n.connect(f).connect(g).connect(master); n.start(t, Math.random() * 0.5, 0.05);
  }
}
// tlim de vidro (pousar/pegar)
export function clink(vol = 0.25) {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const fr of [2900, 4400]) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr * (0.95 + Math.random() * 0.1);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    o.connect(g).connect(master); o.start(now); o.stop(now + 0.26);
  }
}

// ------------------------------------------------------------------ jukebox
// Um loop de bossa/lo-fi gerado na hora: acordes macios + baixo + chimbal.
let juke = null;
export function jukeboxOn() { return !!juke; }
export function toggleJukebox() {
  if (!ctx) return false;
  if (juke) { juke.stop(); juke = null; return false; }
  juke = startLoop();
  return true;
}

function startLoop() {
  const out = ctx.createGain(); out.gain.value = 0.22; out.connect(master);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(out);
  // Dm9 - G13 - Cmaj9 - A7(b9)
  const chords = [
    [50, 57, 60, 64, 65], [43, 53, 57, 59, 64], [48, 55, 59, 62, 64], [45, 55, 58, 61, 64]
  ];
  const bpm = 92, beat = 60 / bpm;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let bar = 0;
  let next = ctx.currentTime + 0.1;
  let alive = true;
  function note(m, t, dur, type, vol, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function hat(t, vol) {
    const n = ctx.createBufferSource(); n.buffer = noise();
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 0.5, 0.06);
  }
  function schedule() {
    if (!alive) return;
    while (next < ctx.currentTime + 0.6) {
      const ch = chords[bar % chords.length];
      const t = next;
      // baixo bossa: 1 e "3-and"
      note(ch[0] - 12, t, beat * 1.4, 'triangle', 0.5, lp);
      note(ch[0] - 5, t + beat * 1.5, beat * 1.2, 'triangle', 0.4, lp);
      note(ch[0] - 12, t + beat * 2, beat * 1.4, 'triangle', 0.45, lp);
      note(ch[0] - 5, t + beat * 3.5, beat * 0.6, 'triangle', 0.35, lp);
      // acordes sincopados
      for (const off of [0.5, 1.5, 2.5, 3.0]) {
        for (const m of ch.slice(1)) note(m, t + beat * off, beat * 0.8, 'sine', 0.07, lp);
      }
      for (let i = 0; i < 8; i++) hat(t + i * beat / 2, i % 2 ? 0.05 : 0.09);
      next += beat * 4;
      bar++;
    }
    setTimeout(schedule, 200);
  }
  schedule();
  return { stop() { alive = false; out.gain.setTargetAtTime(0, ctx.currentTime, 0.2); setTimeout(() => out.disconnect(), 1500); } };
}
