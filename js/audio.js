// Áudio: samples gravados (cartas do trutec; passos, vidro, madeira, líquido, arroto,
// tosse, isqueiro, burburinho do bar... dos pacotes CC0 do Kenney e outros, e do
// Oculus Audio Pack, CC BY 4.0 — créditos em assets/sons/CREDITOS.md) + sons sintetizados
// (bolas de sinuca, caçapa, taco) e uma musiquinha da jukebox feita no WebAudio.
// Se um sample não carregar, o som sintetizado antigo entra no lugar.

let ctx = null;
let master = null;
const buffers = new Map();

const FILES = {
  play1: 'assets/card-play-1.wav', play2: 'assets/card-play-2.wav', play3: 'assets/card-play-3.wav', play4: 'assets/card-play-4.wav',
  deal1: 'assets/card-deal-1.wav', deal2: 'assets/card-deal-2.wav', deal3: 'assets/card-deal-3.wav', deal4: 'assets/card-deal-4.wav',
  click: 'assets/sons/clique-suave.wav', ok: 'assets/sons/confirmar.wav', err: 'assets/sons/erro.wav'
};
// grupos com variações: nome-1.mp3 ... nome-N.mp3
const GROUPS = { 'step-wood': 5, 'step-tile': 5, burp: 3, cough: 3, gulp: 2, 'glass-place': 3, creak: 3, wood: 4, domino: 3 };
for (const [g, n] of Object.entries(GROUPS)) for (let i = 1; i <= n; i++) FILES[`${g}-${i}`] = `assets/sons/${g}-${i}.mp3`;
for (const k of ['pour', 'shake', 'sink', 'faucet-on', 'cork', 'cup-place', 'coin', 'ignite', 'lighter-click', 'amb-bar', 'amb-fridge']) FILES[k] = `assets/sons/${k}.mp3`;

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

export function play(name, vol = 1, rate = 1, { when = 0, dur = 0 } = {}) {
  if (!ctx) return false;
  const buf = buffers.get(name);
  if (!buf) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  const t0 = ctx.currentTime + when;
  g.gain.setValueAtTime(vol, t0);
  src.connect(g).connect(master);
  src.start(t0);
  if (dur) { g.gain.setValueAtTime(vol, t0 + Math.max(0, dur - 0.15)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur); src.stop(t0 + dur + 0.02); }
  return true;
}
// uma variação qualquer do grupo, com o tom um pouquinho diferente (não fica repetitivo)
let lastVar = {};
export function sfx(group, vol = 1, pitch = 0.06) {
  const n = GROUPS[group] || 1;
  let i = 1 + Math.floor(Math.random() * n);
  if (n > 1 && i === lastVar[group]) i = (i % n) + 1;
  lastVar[group] = i;
  return play(`${group}-${i}`, vol, 1 + (Math.random() * 2 - 1) * pitch);
}
// som contínuo (loop) com volume e filtro ajustáveis: burburinho, geladeira, coqueteleira
export function loop(name, vol = 1) {
  if (!ctx || !buffers.get(name)) return null;
  const src = ctx.createBufferSource();
  src.buffer = buffers.get(name);
  src.loop = true;
  // pula o "respiro" que o MP3 põe no começo/fim pra emenda não estalar
  src.loopStart = Math.min(0.06, src.buffer.duration * 0.1); src.loopEnd = src.buffer.duration - 0.06;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(lp).connect(g).connect(master);
  src.start(0, src.loopStart);
  const h = {
    set(v, cutoff = 20000, k = 0.15) { const t = ctx.currentTime; g.gain.setTargetAtTime(v, t, k); lp.frequency.setTargetAtTime(cutoff, t, k); },
    stop(fade = 0.15) { const t = ctx.currentTime; g.gain.setTargetAtTime(0, t, fade / 3); try { src.stop(t + fade + 0.05); } catch (e) { /* já parou */ } }
  };
  h.set(vol);
  return h;
}
// ambiente: burburinho do salão (abafado na cozinha) e o zumbido da geladeira
let amb = null;
export function ambience(where, fridgeDist = 99, muted = false) {
  if (!ctx) return;
  if (!amb) {
    const bar = loop('amb-bar', 0);
    if (!bar) return; // ainda carregando
    amb = { bar, fridge: null };
  }
  if (!amb.fridge) amb.fridge = loop('amb-fridge', 0);
  if (muted) { amb.bar.set(0.04, 1200, 0.5); amb.fridge && amb.fridge.set(0, 20000, 0.5); return; }
  if (where === 'kitchen') amb.bar.set(0.1, 650, 0.6);
  else amb.bar.set(0.22, 20000, 0.6);
  if (amb.fridge) amb.fridge.set(where === 'kitchen' ? Math.max(0, 0.32 - fridgeDist * 0.05) : 0, 20000, 0.6);
}
// passos: madeira no salão, piso frio na cozinha e no xadrez do balcão
export function step(surface, run = false) { sfx(surface === 'tile' ? 'step-tile' : 'step-wood', run ? 0.55 : 0.38, 0.08); }
export function burp(vol = 0.7) { sfx('burp', vol, 0.08); }
export function cough(vol = 0.6) { sfx('cough', vol, 0.05); }
export function coin() { play('coin', 0.5); }
export function cork() { play('cork', 0.55, 0.95 + Math.random() * 0.1); }
export function creak(vol = 0.4) { sfx('creak', vol, 0.1); }
export function woodPiece() { sfx('wood', 0.6, 0.08); }
export function dominoClack() { sfx('domino', 0.55, 0.1); }
export function lighter() { play('lighter-click', 0.5); play('ignite', 0.45, 1.15, { when: 0.12 }); }
export function sink() { play('faucet-on', 0.45); play('sink', 0.5, 1, { when: 0.25, dur: 2.2 }); }
export function placeItem(kind) {
  if (kind === 'copao') return play('cup-place', 0.5, 0.95 + Math.random() * 0.1) || clink(0.12);
  if (kind === 'soft') return sfx('wood', 0.3, 0.1);
  return sfx('glass-place', 0.45) || clink(0.18);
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

// Ping pong: "toc" seco da bolinha na raquete (borracha + madeira) e "poc" agudo na mesa
let lastPing = 0;
function pingTone(freq, decay, vol, noiseVol, noiseHz) {
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastPing < 0.02) return;
  lastPing = now;
  const o = ctx.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(freq * (0.96 + Math.random() * 0.08), now);
  o.frequency.exponentialRampToValueAtTime(freq * 0.7, now + decay);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + decay);
  o.connect(g).connect(master); o.start(now); o.stop(now + decay + 0.01);
  const n = ctx.createBufferSource(); n.buffer = noise();
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = noiseHz; f.Q.value = 1.2;
  const g2 = ctx.createGain(); g2.gain.setValueAtTime(noiseVol, now); g2.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
  n.connect(f).connect(g2).connect(master); n.start(now, Math.random() * 0.5, 0.03);
}
export function pingPaddle(power = 0.5) { const v = 0.25 + Math.min(1, power) * 0.4; pingTone(620 + power * 220, 0.07, v, v * 0.9, 2600); }
export function pingTable(speed = 4) { const v = Math.min(0.55, 0.12 + speed * 0.05); pingTone(1350, 0.05, v, v * 0.7, 4200); }
export function pingNet() { if (!ctx) return; pingTone(240, 0.09, 0.12, 0.25, 900); }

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
  if (sfx('gulp', 0.75, 0.06)) return;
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
  if (play('pour', 0.55, 0.95 + Math.random() * 0.1, { dur: Math.min(2.3, sec + 0.15) })) return;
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
  if (sfx('glass-place', Math.min(0.8, vol * 2.2))) return;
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
