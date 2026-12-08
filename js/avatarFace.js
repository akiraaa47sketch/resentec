// Rosto do avatar, cartoon "de gente": olho com branco, íris e pálpebra (que pisca), sobrancelha
// com volume, nariz com narinas e boca com lábio.
// Desenhado num canvas 512x512 que vai como decalque na frente da cabeça (avatar.js).
// Escala: 512 px = FACE_W metros; o meio do canvas fica FACE_CY acima do osso da cabeça.
export const FACE_W = 0.56;
export const FACE_CY = 0.30;

const EYE_Y = 238, EYE_DX = 98, NOSE_Y = 300, MOUTH_Y = 356, BROW_Y = 172;
const INK = '#2a1610';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
const lerp = (a, b, t) => a + (b - a) * t;
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- olhos
// Olho de desenho "de gente": branco amendoado, íris colorida, pupila, brilho pequeno,
// pálpebra de cima com traço grosso (linha dos cílios) e um risquinho embaixo.
// lid = quanto a pálpebra de cima desce (0 aberto .. 1 fechado); usado no piscar.
const EYE_W = 41;
function eyeShape(style, sx) {
  // devolve funções top(t)/bot(t) em t∈[0,1] (0 = canto de dentro, 1 = canto de fora)
  const big = style === 'grande';
  const ht = big ? 36 : 30, hb = big ? 27 : 21, tilt = -6;       // canto de fora um pouco mais alto
  const x = (t) => 256 + sx * EYE_DX + sx * (t * 2 - 1) * (big ? EYE_W + 3 : EYE_W);
  const bump = (t) => Math.pow(Math.sin(Math.PI * t), 0.85);
  return {
    x, big,
    top: (t) => EYE_Y - ht * bump(t) * (1 - 0.18 * t) + tilt * t,
    bot: (t) => EYE_Y + hb * bump(t) * (0.85 + 0.15 * t) + tilt * t
  };
}
function curve(g, x, f, t0 = 0, t1 = 1, n = 16, first = true) {
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * i / n;
    if (i === 0 && first) g.moveTo(x(t), f(t)); else g.lineTo(x(t), f(t));
  }
}
function eye(g, L, sx, blink) {
  const style = L.eyes;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (style === 'pontinho') { // olhinho simples (sem branco), mas sem brilho de fofura
    const x = 256 + sx * EYE_DX, y = EYE_Y;
    if (blink > 0.6) { g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 14, y + 2); g.quadraticCurveTo(x, y + 8, x + 14, y + 2); g.stroke(); return; }
    g.fillStyle = INK; ell(g, x, y, 11, 14 * (1 - blink * 0.8)); g.fill();
    return;
  }
  const E = eyeShape(style, sx);
  // pálpebra de cima: base de cada estilo (+ piscar por cima)
  let lidIn = 0.12, lidOut = 0.12;                                  // em repouso já cobre um tiquinho
  if (style === 'grande') { lidIn = lidOut = 0.03; }
  if (style === 'sono') { lidIn = lidOut = 0.52; }
  if (style === 'bravo') { lidIn = 0.5; lidOut = 0.1; }
  if (style === 'piscando' && sx > 0) blink = 1;
  const lowLid = style === 'feliz' ? 0.42 : 0;                     // feliz: bochecha empurra a pálpebra de baixo
  const lid = (t) => { const b = lerp(lidIn, lidOut, t); return b + (1 - b) * blink; };
  const lidY = (t) => E.top(t) + (E.bot(t) - E.top(t)) * lid(t);
  const lowY = (t) => E.bot(t) - (E.bot(t) - E.top(t)) * lowLid;
  const closed = blink > 0.97;

  if (!closed) {
    // branco do olho
    g.save();
    g.beginPath(); curve(g, E.x, E.top); curve(g, E.x, E.bot, 1, 0, 16, false); g.closePath();
    g.clip();
    g.fillStyle = '#f7f1e8'; g.fillRect(0, 0, 512, 512);
    // sombra da pálpebra no branco
    const sg = g.createLinearGradient(0, EYE_Y - 30, 0, EYE_Y + 10);
    sg.addColorStop(0, 'rgba(120,80,60,0.35)'); sg.addColorStop(1, 'rgba(120,80,60,0)');
    g.fillStyle = sg; g.fillRect(0, 0, 512, 512);
    // íris + pupila (olhando um tiquinho pro centro)
    const ix = 256 + sx * EYE_DX - sx * 3, iy = EYE_Y + (E.big ? 0 : 2), ir = E.big ? 21 : 18.5;
    const ig = g.createRadialGradient(ix, iy, 2, ix, iy, ir);
    ig.addColorStop(0, shade(L.eyeColor, 40)); ig.addColorStop(0.7, L.eyeColor); ig.addColorStop(1, shade(L.eyeColor, -45));
    g.fillStyle = ig; ell(g, ix, iy, ir, ir); g.fill();
    g.lineWidth = 2.5; g.strokeStyle = shade(L.eyeColor, -70); g.stroke();
    g.fillStyle = '#0b0605'; ell(g, ix, iy, ir * 0.45, ir * 0.45); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.92)'; ell(g, ix - ir * 0.35, iy - ir * 0.4, ir * 0.2, ir * 0.17); g.fill();
    // pálpebra de cima (pele) descendo até lidY
    g.fillStyle = shade(L.skin, -14);
    g.beginPath(); curve(g, E.x, (t) => E.top(t) - 40); curve(g, E.x, lidY, 1, 0, 16, false); g.closePath(); g.fill();
    // pálpebra de baixo (feliz)
    if (lowLid) { g.beginPath(); curve(g, E.x, (t) => E.bot(t) + 40); curve(g, E.x, lowY, 1, 0, 16, false); g.closePath(); g.fill(); }
    g.restore();
    // contorno de baixo, fininho
    g.strokeStyle = rgba(INK, 0.45); g.lineWidth = 3.5;
    g.beginPath(); curve(g, E.x, lowLid ? lowY : E.bot, 0.12, 0.92); g.stroke();
  }
  // linha dos cílios na borda da pálpebra (o traço forte do olho)
  g.strokeStyle = INK; g.lineWidth = closed ? 7 : 8;
  // fechado: traço quase reto, levemente pra baixo (não vira "sorrisinho")
  const shutY = (t) => E.top(t) + ((lowLid ? lowY(t) : E.bot(t)) - E.top(t)) * 0.8;
  g.beginPath(); curve(g, E.x, closed ? shutY : lidY, 0, 1); g.stroke();
  // vinco da pálpebra (dobra em cima do olho)
  if (!closed && style !== 'sono') {
    g.strokeStyle = rgba('#2a1610', 0.28); g.lineWidth = 3;
    g.beginPath(); curve(g, E.x, (t) => E.top(t) - 9 * Math.sin(Math.PI * t), 0.2, 0.9); g.stroke();
  }
  // rabinho no canto de fora + cílios
  const tx = E.x(1), ty = closed ? shutY(1) : lidY(1);
  g.strokeStyle = INK; g.lineWidth = 6;
  g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + sx * 7, ty - 4); g.stroke();
  if (style === 'cilios') {
    g.lineWidth = 4.5;
    for (let i = 0; i < 3; i++) {
      const t = 0.62 + i * 0.17, px = E.x(t), py = closed ? shutY(t) : lidY(t);
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + sx * (6 + i * 3), py - 9 + (closed ? 14 : 0)); g.stroke();
    }
  }
}

// ---------------------------------------------------------------- sobrancelhas (traço afinando, com volume)
function browStroke(g, pts, w0, w1) {
  // pts: [x,y] ao longo da sobrancelha (de dentro pra fora); desenha uma faixa que afina
  const top = [], bot = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    const w = lerp(w0, w1, i / (pts.length - 1)) / 2;
    top.push([pts[i][0] + ty / l * w, pts[i][1] - tx / l * w]); bot.push([pts[i][0] - ty / l * w, pts[i][1] + tx / l * w]);
  }
  g.beginPath(); g.moveTo(top[0][0], top[0][1]);
  for (const p of top) g.lineTo(p[0], p[1]);
  for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
  g.closePath(); g.fill();
  g.lineJoin = 'round'; g.lineWidth = 2; g.stroke();
}
function brows(g, L, blink) {
  const st = L.brows;
  if (st === 'nenhuma') return;
  const col = ['#e8e8e8', '#e8d9a8', '#d9b26a'].includes(L.hairColor) ? shade(L.hairColor, -80) : shade(L.hairColor, -6);
  g.fillStyle = col; g.strokeStyle = col;
  const k = st === 'grossa' ? 1.5 : st === 'fina' ? 0.55 : st === 'monocelha' ? 1.25 : 1;
  const drop = blink * 4;                                           // sobrancelha desce um tiquinho ao piscar
  for (const sx of [-1, 1]) {
    const x = 256 + sx * EYE_DX, y = BROW_Y + 8 + drop;
    let pts;
    if (st === 'brava') pts = [[x - sx * 30, y + 16], [x - sx * 8, y + 6], [x + sx * 14, y - 4], [x + sx * 34, y - 6]];
    else if (st === 'preocupada') pts = [[x - sx * 30, y - 12], [x - sx * 8, y - 6], [x + sx * 14, y + 2], [x + sx * 34, y + 10]];
    else pts = [[x - sx * 36, y + 4], [x - sx * 12, y - 7], [x + sx * 16, y - 9], [x + sx * 42, y + 2]];
    if (st === 'monocelha' && sx < 0) pts.unshift([256, y - 2]);
    if (st === 'monocelha' && sx > 0) pts.unshift([256, y - 2]);
    browStroke(g, pts.map(p => p.slice()), 17 * k, 6.5 * k);
  }
}

// ---------------------------------------------------------------- nariz (sombra de um lado + narinas)
function nose(g, L) {
  const st = L.nose, y = NOSE_Y;
  if (st === 'nenhum') return;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const d = shade(L.skin, -55);
  if (st === 'risco') { g.strokeStyle = d; g.lineWidth = 5; g.beginPath(); g.moveTo(262, y - 30); g.quadraticCurveTo(272, y - 2, 256, y + 4); g.stroke(); return; }
  if (st === 'pontudo') {
    g.strokeStyle = d; g.lineWidth = 5; g.beginPath(); g.moveTo(262, y - 40); g.lineTo(276, y + 2); g.quadraticCurveTo(266, y + 10, 252, y + 4); g.stroke();
    return;
  }
  const r = st === 'batata' ? 22 : 15;
  // volume: sombra suave embaixo/do lado e luz em cima
  const sh = g.createRadialGradient(256 + 4, y + 4, r * 0.3, 256 + 4, y + 4, r * 1.6);
  sh.addColorStop(0, rgba('#5a2a18', 0.0)); sh.addColorStop(0.55, rgba('#5a2a18', 0.18)); sh.addColorStop(1, rgba('#5a2a18', 0));
  g.fillStyle = sh; ell(g, 256 + 4, y + 4, r * 1.6, r * 1.3); g.fill();
  g.fillStyle = 'rgba(255,240,225,0.28)'; ell(g, 252, y - r * 0.45, r * 0.4, r * 0.3); g.fill();
  // narinas e asa do nariz
  g.strokeStyle = d; g.lineWidth = 4.5;
  g.beginPath(); g.arc(256 - r * 0.75, y + 2, r * 0.42, Math.PI * 0.55, Math.PI * 1.35); g.stroke();
  g.beginPath(); g.arc(256 + r * 0.75, y + 2, r * 0.42, -Math.PI * 0.35, Math.PI * 0.45); g.stroke();
  g.fillStyle = shade(L.skin, -70);
  ell(g, 256 - r * 0.38, y + r * 0.42, 4, 2.6, 0.3); g.fill(); ell(g, 256 + r * 0.38, y + r * 0.42, 4, 2.6, -0.3); g.fill();
}

// ---------------------------------------------------------------- boca (com lábio de baixo e cantinhos)
function mouth(g, L) {
  const st = L.mouth, y = MOUTH_Y;
  const lip = L.marks === 'batom' ? '#b81f36' : INK;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = lip; g.lineWidth = L.marks === 'batom' ? 9 : 6.5;
  const inner = '#5a1818', teeth = '#fbf6ea', tongue = '#d8606a';
  const lowerLip = (w, yy) => { // sombrinha do lábio de baixo
    g.save(); g.strokeStyle = L.marks === 'batom' ? '#c8243c' : rgba('#6a2a20', 0.28); g.lineWidth = L.marks === 'batom' ? 8 : 5;
    g.beginPath(); g.moveTo(256 - w, yy); g.quadraticCurveTo(256, yy + 9, 256 + w, yy); g.stroke(); g.restore();
  };
  const corners = (xl, yl, xr, yr, up) => { g.save(); g.lineWidth = 4; g.beginPath(); g.moveTo(xl - 2, yl - up); g.lineTo(xl + 3, yl + up * 0.4); g.moveTo(xr + 2, yr - up); g.lineTo(xr - 3, yr + up * 0.4); g.stroke(); g.restore(); };
  if (st === 'sorriso') {
    g.beginPath(); g.moveTo(226, y - 8); g.quadraticCurveTo(256, y + 14, 286, y - 8); g.stroke();
    corners(226, y - 8, 286, y - 8, 5); lowerLip(14, y + 16);
  } else if (st === 'neutra') {
    g.beginPath(); g.moveTo(234, y + 1); g.quadraticCurveTo(256, y + 4, 278, y + 1); g.stroke(); lowerLip(12, y + 13);
  } else if (st === 'triste') {
    g.beginPath(); g.moveTo(230, y + 8); g.quadraticCurveTo(256, y - 10, 282, y + 8); g.stroke(); lowerLip(11, y + 15);
  } else if (st === 'deLado') {
    g.beginPath(); g.moveTo(236, y + 4); g.quadraticCurveTo(262, y + 8, 284, y - 8); g.stroke(); corners(236, y + 4, 284, y - 8, 0); lowerLip(10, y + 15);
  } else if (st === 'o') {
    g.fillStyle = inner; ell(g, 256, y + 2, 12, 15); g.fill(); g.lineWidth = 5; g.stroke();
  } else {
    // boca aberta: sorrisão, língua, dentuça
    const path = () => { g.beginPath(); g.moveTo(224, y - 8); g.quadraticCurveTo(256, y - 2, 288, y - 8); g.quadraticCurveTo(282, y + 30, 256, y + 31); g.quadraticCurveTo(230, y + 30, 224, y - 8); g.closePath(); };
    g.fillStyle = inner; path(); g.fill();
    g.save(); path(); g.clip();
    g.fillStyle = teeth;
    if (st === 'dentuca') g.fillRect(244, y - 12, 24, 22); else g.fillRect(214, y - 12, 84, 13);
    g.fillStyle = tongue; ell(g, 258, y + 30, 20, 13); g.fill();
    g.restore();
    g.lineWidth = L.marks === 'batom' ? 7 : 5; path(); g.stroke();
    corners(224, y - 8, 288, y - 8, 5);
    if (st === 'lingua') { g.fillStyle = tongue; ell(g, 262, y + 36, 13, 12); g.fill(); g.lineWidth = 3.5; g.strokeStyle = shade('#d8606a', -60); g.stroke(); }
  }
}

// ---------------------------------------------------------------- barba (na cor do cabelo, forma lisinha de boneco)
function beard(g, L) {
  const st = L.beard;
  if (st === 'nenhuma') return;
  // barba um tom acima do cabelo (preto chapado virava máscara) e com fios desenhados por cima
  const col = shade(L.hairColor, 22);
  g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
  const stache = (big) => {
    const y = MOUTH_Y - 22;
    g.beginPath();
    g.moveTo(256, y - 6);
    g.bezierCurveTo(236, y - 18, big ? 196 : 212, y - 10, big ? 190 : 210, y + (big ? -8 : 14));
    g.bezierCurveTo(224, y + 8, 240, y + 6, 256, y + 4);
    g.bezierCurveTo(272, y + 6, 288, y + 8, big ? 322 : 302, y + (big ? -8 : 14));
    g.bezierCurveTo(big ? 316 : 300, y - 10, 276, y - 18, 256, y - 6);
    g.fill();
  };
  if (st === 'porFazer') {
    g.save();
    g.beginPath(); g.ellipse(256, 330, 200, 190, 0, 0, Math.PI); g.closePath(); g.clip();
    g.fillStyle = rgba(col, 0.3); g.fillRect(0, 300, 512, 212);
    g.restore();
    return;
  }
  if (st === 'bigode') { stache(false); return; }
  if (st === 'bigodao') { stache(true); return; }
  if (st === 'costeleta') {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * 196, 190); g.lineTo(256 + s * 240, 200); g.lineTo(256 + s * 236, 330); g.quadraticCurveTo(256 + s * 200, 350, 256 + s * 186, 300); g.closePath(); g.fill(); }
    return;
  }
  if (st === 'cavanhaque') {
    stache(false);
    g.beginPath(); g.moveTo(232, MOUTH_Y + 28); g.quadraticCurveTo(256, MOUTH_Y + 80, 280, MOUTH_Y + 28); g.quadraticCurveTo(256, MOUTH_Y + 38, 232, MOUTH_Y + 28); g.fill();
    return;
  }
  // cheia: das costeletas ao queixo, com a boca de fora
  g.beginPath();
  g.moveTo(256 - 240, 250); g.lineTo(256 - 200, 262);
  g.quadraticCurveTo(256 - 180, MOUTH_Y - 34, 256 - 80, MOUTH_Y - 26);
  g.quadraticCurveTo(256, MOUTH_Y - 44, 256 + 80, MOUTH_Y - 26);
  g.quadraticCurveTo(256 + 180, MOUTH_Y - 34, 256 + 200, 262);
  g.lineTo(256 + 240, 250);
  g.bezierCurveTo(256 + 250, 560, 256 - 250, 560, 256 - 240, 250);
  g.closePath(); g.fill();
  // fios: risquinhos mais escuros e mais claros dentro da barba
  g.save(); g.globalCompositeOperation = 'source-atop';
  const R = rnd(7);
  for (let i = 0; i < 260; i++) {
    const x = 30 + R() * 452, y = 250 + R() * 260, a = Math.PI / 2 + (x - 256) / 300 + (R() - 0.5) * 0.5;
    g.strokeStyle = i % 3 ? rgba('#000000', 0.22) : 'rgba(255,255,255,0.12)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); g.stroke();
  }
  g.restore();
  g.save(); g.globalCompositeOperation = 'destination-out';
  ell(g, 256, MOUTH_Y + 8, 46, 28); g.fill();
  g.restore();
  stache(false);
}

// ---------------------------------------------------------------- detalhes
function blush(g, a) {
  for (const s of [-1, 1]) {
    const x = 256 + s * 138, y = 300;
    const grd = g.createRadialGradient(x, y, 2, x, y, 40);
    grd.addColorStop(0, `rgba(255,105,120,${a})`); grd.addColorStop(1, 'rgba(255,105,120,0)');
    g.fillStyle = grd; ell(g, x, y, 44, 32); g.fill();
  }
}
function marks(g, L) {
  const st = L.marks;
  const R = rnd(13);
  if (st === 'bochechas') blush(g, 0.7);
  else if (st === 'batom') blush(g, 0.45);
  else if (L.eyes !== 'nenhum') blush(g, 0.04); // só um calorzinho na bochecha (sem cara de fofura)
  if (st === 'sardas') {
    g.fillStyle = rgba('#7a3a1a', 0.6);
    for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1; ell(g, 256 + s * (90 + R() * 70), 282 + R() * 36, 3.5 + R() * 2, 3.5 + R() * 2); g.fill(); }
  }
  if (st === 'pinta') { g.fillStyle = INK; ell(g, 256 + 62, MOUTH_Y - 22, 5, 5); g.fill(); }
  if (st === 'cicatriz') {
    g.strokeStyle = 'rgba(150,50,50,0.75)'; g.lineWidth = 5; g.lineCap = 'round';
    const x0 = 256 + EYE_DX + 8;
    g.beginPath(); g.moveTo(x0 - 16, BROW_Y - 14); g.lineTo(x0 + 18, EYE_Y + 48); g.stroke();
    g.lineWidth = 3; for (let i = 0; i < 4; i++) { const k = i / 3; const x = x0 - 16 + k * 34, y = BROW_Y - 14 + k * 114; g.beginPath(); g.moveTo(x - 9, y + 3); g.lineTo(x + 9, y - 3); g.stroke(); }
  }
  if (st === 'olheiras') {
    for (const s of [-1, 1]) { g.strokeStyle = 'rgba(90,40,100,0.35)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(256 + s * EYE_DX, EYE_Y + 4, 32, Math.PI * 0.22, Math.PI * 0.78); g.stroke(); }
  }
}

// blink: 0 = olho aberto .. 1 = fechado (true também vale como fechado)
export function drawFace(canvas, L, blink = 0) {
  if (blink === true) blink = 1; else if (!blink) blink = 0;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.scale(canvas.width / 512, canvas.height / 512);
  const blank = L.eyes === 'nenhum'; // "sem rosto", igual boneco de vitrine
  marks(g, L);
  beard(g, L);
  if (!blank) {
    const around = (cx, cy, k, fn) => { g.save(); g.translate(cx, cy); g.scale(k, k); g.translate(-cx, -cy); fn(); g.restore(); };
    around(256, NOSE_Y, 1.15, () => nose(g, L));
    around(256, MOUTH_Y, 1.22, () => mouth(g, L));
    for (const sx of [-1, 1]) eye(g, L, sx, blink);
    brows(g, L, blink);
  }
  g.restore();
}
