// Áudio: samples gravados (cartas do trutec; passos, vidro, madeira, líquido, arroto,
// tosse, isqueiro, burburinho do bar... dos pacotes CC0 do Kenney e outros, e do
// Oculus Audio Pack, CC BY 4.0; sinuca e ping pong do Freesound, CC0 — créditos em assets/sons/CREDITOS.md)
// + uma musiquinha da jukebox feita no WebAudio.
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
const GROUPS = { 'step-wood': 5, 'step-tile': 5, burp: 3, cough: 3, 'glass-place': 3, creak: 3, wood: 4, domino: 3, pour: 2, bottles: 3 };
for (const [g, n] of Object.entries(GROUPS)) for (let i = 1; i <= n; i++) FILES[`${g}-${i}`] = `assets/sons/${g}-${i}.mp3`;
// batidas curtas (sinuca, ping pong, peças, copos) e loops: WAV — o MP3 põe um respiro no começo,
// que atrasaria o estalo e quebraria a emenda do loop
const WAV_GROUPS = {
  'pool-ball': 5, 'pool-cue': 3, 'pool-rail': 3, 'pool-pocket': 2, 'pingpong-paddle': 3, 'pingpong-table': 5,
  'piece-move': 6, 'piece-capture': 2, 'drink-clink': 4
};
for (const [g, n] of Object.entries(WAV_GROUPS)) { GROUPS[g] = n; for (let i = 1; i <= n; i++) FILES[`${g}-${i}`] = `assets/sons/${g}-${i}.wav`; }
for (const k of ['pool-break', 'pool-roll', 'piece-lift', 'piece-tray', 'shaker']) FILES[k] = `assets/sons/${k}.wav`;
for (const k of ['sink', 'faucet-on', 'cork', 'cup-place', 'coin', 'ignite', 'lighter-click', 'amb-bar', 'amb-fridge', 'board-setup', 'ice-glass', 'drink-gulp']) FILES[k] = `assets/sons/${k}.mp3`;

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

export function play(name, vol = 1, rate = 1, { when = 0, dur = 0, cutoff = 0 } = {}) {
  if (!ctx) return false;
  const buf = buffers.get(name);
  if (!buf) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  const t0 = ctx.currentTime + when;
  g.gain.setValueAtTime(vol, t0);
  // cutoff: passa-baixa (batida fraca soa mais abafada que batida forte)
  if (cutoff && cutoff < 18000) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.5;
    src.connect(lp).connect(g).connect(master);
  } else src.connect(g).connect(master);
  src.start(t0);
  if (dur) { g.gain.setValueAtTime(vol, t0 + Math.max(0, dur - 0.15)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur); src.stop(t0 + dur + 0.02); }
  return true;
}
// uma variação qualquer do grupo, com o tom um pouquinho diferente (não fica repetitivo)
let lastVar = {};
function pick(group) {
  const n = GROUPS[group] || 1;
  let i = 1 + Math.floor(Math.random() * n);
  if (n > 1 && i === lastVar[group]) i = (i % n) + 1;
  lastVar[group] = i;
  return `${group}-${i}`;
}
// rate: tom base (antes da variação aleatória)
export function sfx(group, vol = 1, pitch = 0.06, opts, rate = 1) {
  return play(pick(group), vol, rate * (1 + (Math.random() * 2 - 1) * pitch), opts);
}
// som contínuo (loop) com volume e filtro ajustáveis: burburinho, geladeira, coqueteleira.
// trim: quanto pular nas pontas (o MP3 tem um respiro lá); 0 pra WAV que já emenda certinho
export function loop(name, vol = 1, trim = 0.06) {
  if (!ctx || !buffers.get(name)) return null;
  const src = ctx.createBufferSource();
  src.buffer = buffers.get(name);
  src.loop = true;
  // pula o "respiro" que o MP3 põe no começo/fim pra emenda não estalar
  src.loopStart = Math.min(trim, src.buffer.duration * 0.1); src.loopEnd = src.buffer.duration - trim;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(lp).connect(g).connect(master);
  src.start(0, src.loopStart);
  const h = {
    set(v, cutoff = 20000, k = 0.15, rate = 0) {
      const t = ctx.currentTime; g.gain.setTargetAtTime(v, t, k); lp.frequency.setTargetAtTime(cutoff, t, k);
      if (rate) src.playbackRate.setTargetAtTime(rate, t, k);
    },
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
// xadrez e damas: peças de madeira de verdade num tabuleiro (Freesound, CC0). rate > 1 = peça mais leve (damas)
export function pieceMove(rate = 1, when = 0) { return sfx('piece-move', 0.75, 0.05, { when }, rate) || woodPiece(); }
export function pieceCapture(rate = 1) { return sfx('piece-capture', 0.75, 0.04, undefined, rate) || woodPiece(); }
export function pieceLift() { return play('piece-lift', 0.45, 0.95 + Math.random() * 0.1) || play('click', 0.4); }
export function pieceTray(when = 0) { return play('piece-tray', 0.45, 0.95 + Math.random() * 0.1, { when }); }
export function boardSetup() { return play('board-setup', 0.5); }
// bebidas
export function bottles() { return sfx('bottles', 0.4, 0.05); }
export function ice() { return play('ice-glass', 0.45, 0.95 + Math.random() * 0.1); }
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

// ------------------------------------------------------------------ sinuca
// Gravações reais (Freesound, CC0 — ver assets/sons/CREDITOS.md). Volume, brilho e tom acompanham a
// força do impacto; se o arquivo não carregou, entra o som sintetizado antigo.

// Batida bola-bola. Na saída saem dezenas de choques quase juntos: deixa tocar uns poucos por vez,
// senão vira chiado.
let clackTimes = [];
// when: atraso (s) pra cair no instante certo do passo de física dentro do quadro
export function ballClack(speed, when = 0) {
  if (!ctx) return;
  const now = ctx.currentTime + when;
  const v = Math.min(1, speed / 3.5);
  if (v < 0.012) return;
  clackTimes = clackTimes.filter(t => now - t < 0.06);
  if (clackTimes.length >= 4 || (clackTimes.length && now - clackTimes[clackTimes.length - 1] < 0.008)) return;
  clackTimes.push(now);
  const vol = 0.95 * Math.pow(v, 0.75);
  // batida fraca: mais grave e abafada; forte: estalo seco e brilhante
  if (sfx('pool-ball', vol, 0.05, { when, cutoff: 2200 + 16000 * Math.pow(v, 0.6) })) return;
  synthClack(v, now);
}
function synthClack(v, now) {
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

// Ping pong: gravações reais (Freesound, CC0 — ver assets/sons/CREDITOS.md). O "toc" da raquete
// (borracha + madeira) e o "poc" da bolinha na mesa; volume e brilho seguem a força.
// Se o arquivo não carregou, entra o som sintetizado antigo.
let lastPing = -1;
function pingTone(freq, decay, vol, noiseVol, noiseHz) {
  if (!ctx) return;
  const now = ctx.currentTime;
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
// dois sons colados (ex.: rede + mesa no mesmo passo) viram um só
function pingGate() {
  if (!ctx) return false;
  if (ctx.currentTime - lastPing < 0.02) return false;
  lastPing = ctx.currentTime;
  return true;
}
// raquete: power 0..1 (devolução fraquinha soa abafada; a pancada estala)
export function pingPaddle(power = 0.5) {
  if (!pingGate()) return;
  const p = Math.max(0, Math.min(1, power));
  if (sfx('pingpong-paddle', 0.4 + 0.5 * p, 0.05, { cutoff: 3000 + 15000 * p }, 0.96 + 0.08 * p)) return;
  const v = 0.25 + p * 0.4; pingTone(620 + p * 220, 0.07, v, v * 0.9, 2600);
}
// quique na mesa: speed = velocidade vertical (m/s)
export function pingTable(speed = 4) {
  if (!pingGate()) return;
  const v = Math.min(1, speed / 6);
  if (sfx('pingpong-table', 0.25 + 0.65 * v, 0.05, { cutoff: 3500 + 14000 * v })) return;
  const vol = Math.min(0.55, 0.12 + speed * 0.05); pingTone(1350, 0.05, vol, vol * 0.7, 4200);
}
// bola morta quicando no chão: mais grave e abafado que na mesa
export function pingFloor(speed = 2) {
  if (!pingGate()) return;
  const v = Math.min(1, speed / 5);
  if (sfx('pingpong-table', 0.15 + 0.45 * v, 0.06, { cutoff: 1800 + 3500 * v }, 0.78)) return;
  const vol = Math.min(0.3, 0.06 + speed * 0.04); pingTone(900, 0.05, vol, vol * 0.5, 2500);
}
// rede: "tup" surdo da bolinha na malha
export function pingNet() {
  if (!pingGate()) return;
  if (sfx('pingpong-table', 0.3, 0.05, { cutoff: 800 }, 0.55)) return;
  pingTone(240, 0.09, 0.12, 0.25, 900);
}

// Tabela (borda): a borracha da tabela + um baque grave pra dar corpo à madeira da mesa
let lastRail = 0;
export function cushionThud(speed, when = 0) {
  if (!ctx) return;
  const v = Math.min(1, speed / 4);
  if (v < 0.025) return;
  const now = ctx.currentTime + when;
  if (now - lastRail < 0.012) return;
  lastRail = now;
  const got = sfx('pool-rail', 0.8 * Math.pow(v, 0.8), 0.06, { when, cutoff: 1400 + 9000 * v });
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(150, now); o.frequency.exponentialRampToValueAtTime(65, now + 0.1);
  const g = ctx.createGain(); g.gain.setValueAtTime((got ? 0.18 : 0.35) * v, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  o.connect(g).connect(master); o.start(now); o.stop(now + 0.13);
}

// Bola caindo na caçapa: o "tum" da boca e a bola rolando pro fundo do saquinho
export function pocketDrop() {
  if (!ctx) return;
  if (sfx('pool-pocket', 0.75, 0.05)) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const t = now + i * 0.07;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(260 - i * 40, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.1);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.3 / (i + 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.13);
  }
}

// Tacada: couro do taco na branca. Tacada fraca é um "tic" abafado; a saída forte estala.
export function cueHit(power, brk = false) {
  if (!ctx) return;
  const p = Math.max(0, Math.min(1, power));
  const vol = 0.3 + 0.6 * p;
  if (brk && p > 0.55) play('pool-break', 0.9, 0.97 + Math.random() * 0.06);
  if (sfx('pool-cue', vol, 0.04, { cutoff: 1800 + 14000 * p })) return;
  const now = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noise();
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.6 * (0.3 + p), now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  n.connect(f).connect(g).connect(master); n.start(now, 0, 0.06);
}

// Bolas rolando no feltro: um loop que sobe e desce com a velocidade das bolas (0 = silêncio)
let roll = null, rollQuiet = true;
export function poolRoll(speed) {
  if (!ctx) return;
  if (speed <= 0.01) { if (rollQuiet) return; rollQuiet = true; } else rollQuiet = false;
  if (!roll) { if (rollQuiet) return; roll = loop('pool-roll', 0, 0); if (!roll) return; }
  const v = Math.min(1, speed / 3);
  roll.set(0.3 * Math.pow(v, 0.8), 500 + 5000 * v, 0.06, 0.8 + 0.4 * v);
}

// ------------------------------------------------------------------ cozinha / bebida
// gole: dois "glup" graves
export function gulp() {
  if (!ctx) return;
  if (play('drink-gulp', 0.7, 0.95 + Math.random() * 0.1)) return;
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
  if (play(pick('pour'), 0.6, 0.95 + Math.random() * 0.1, { dur: Math.min(2.1, sec + 0.2) })) return;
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
  if (sfx('drink-clink', Math.min(0.75, vol * 2.4), 0.05) || sfx('glass-place', Math.min(0.8, vol * 2.2))) return;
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
