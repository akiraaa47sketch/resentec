// Rosto do avatar, estilo boneco: olhinhos escuros e brilhantes, traço grosso, bochecha rosada.
// Desenhado num canvas 512x512 que vai como decalque na frente da cabeça (avatar.js).
// Escala: 512 px = FACE_W metros; o meio do canvas fica FACE_CY acima do osso da cabeça.
export const FACE_W = 0.56;
export const FACE_CY = 0.30;

const EYE_Y = 238, EYE_DX = 92, NOSE_Y = 300, MOUTH_Y = 356, BROW_Y = 172;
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
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- olhos
function glossyEye(g, L, x, y, rx, ry) {
  // olho escuro com a cor da íris embaixo e brilhos (estilo boneco)
  const grd = g.createLinearGradient(x, y - ry, x, y + ry);
  grd.addColorStop(0, '#120a07'); grd.addColorStop(0.55, '#1c120d'); grd.addColorStop(1, shade(L.eyeColor, 20));
  g.fillStyle = grd; ell(g, x, y, rx, ry); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.97)';
  ell(g, x - rx * 0.32, y - ry * 0.38, rx * 0.34, ry * 0.3); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)';
  ell(g, x + rx * 0.3, y + ry * 0.4, rx * 0.15, ry * 0.13); g.fill();
}
function eye(g, L, sx, closed) {
  const x = 256 + sx * EYE_DX, y = EYE_Y;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = INK; g.fillStyle = INK;
  const style = L.eyes;
  const shut = closed || (style === 'piscando' && sx > 0);
  if (shut) { // fechado: arquinho pra baixo
    g.lineWidth = 9; g.beginPath(); g.arc(x, y - 8, 22, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    if (style === 'cilios') { g.lineWidth = 5; g.beginPath(); g.moveTo(x + sx * 18, y + 4); g.lineTo(x + sx * 28, y + 10); g.stroke(); }
    return;
  }
  if (style === 'feliz') { g.lineWidth = 10; g.beginPath(); g.arc(x, y + 12, 22, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); return; }
  if (style === 'pontinho') { ell(g, x, y, 10, 13); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; ell(g, x - 3, y - 5, 3, 3); g.fill(); return; }
  const big = style === 'grande';
  const rx = big ? 30 : 23, ry = big ? 37 : 30;
  if (big) { // grandão: com branquinho em volta
    g.fillStyle = '#fffaf2'; ell(g, x, y, rx + 6, ry + 5); g.fill();
    g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
  }
  glossyEye(g, L, x, y + (big ? 2 : 0), rx, ry);
  // pálpebra (sono / bravo)
  g.fillStyle = shade(L.skin, -10);
  if (style === 'sono') {
    g.fillRect(x - rx - 8, y - ry - 8, rx * 2 + 16, ry + 8);
    g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(x - rx - 2, y); g.lineTo(x + rx + 2, y); g.stroke();
  }
  if (style === 'bravo') {
    g.beginPath();
    g.moveTo(x - sx * (rx + 8), y - ry - 10); g.lineTo(x + sx * (rx + 8), y - ry - 10);
    g.lineTo(x + sx * (rx + 8), y - ry * 0.05); g.lineTo(x - sx * (rx + 8), y - ry * 0.75); g.closePath(); g.fill();
    g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(x - sx * (rx + 4), y - ry * 0.72); g.lineTo(x + sx * (rx + 4), y - ry * 0.08); g.stroke();
  }
  if (style === 'cilios') {
    g.strokeStyle = INK; g.lineWidth = 6;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + sx * (0.55 + i * 0.32);
      const ex = x + Math.cos(a) * rx, ey = y + Math.sin(a) * ry;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(a) * 13, ey + Math.sin(a) * 13); g.stroke();
    }
  }
}

// ---------------------------------------------------------------- sobrancelhas
function brows(g, L) {
  const st = L.brows;
  if (st === 'nenhuma') return;
  const col = ['#e8e8e8', '#e8d9a8', '#d9b26a'].includes(L.hairColor) ? shade(L.hairColor, -80) : shade(L.hairColor, -6);
  g.strokeStyle = col; g.lineCap = 'round';
  g.lineWidth = st === 'grossa' ? 16 : st === 'fina' ? 6 : st === 'monocelha' ? 13 : 10;
  if (st === 'monocelha') {
    g.beginPath(); g.moveTo(256 - EYE_DX - 26, BROW_Y + 6); g.quadraticCurveTo(256, BROW_Y - 8, 256 + EYE_DX + 26, BROW_Y + 6); g.stroke();
    return;
  }
  for (const sx of [-1, 1]) {
    const x = 256 + sx * EYE_DX;
    g.beginPath();
    if (st === 'brava') { g.moveTo(x - sx * 24, BROW_Y + 16); g.lineTo(x + sx * 24, BROW_Y - 2); }
    else if (st === 'preocupada') { g.moveTo(x - sx * 24, BROW_Y - 6); g.lineTo(x + sx * 24, BROW_Y + 10); }
    else { g.moveTo(x - 22, BROW_Y + 6); g.quadraticCurveTo(x, BROW_Y - 6, x + 22, BROW_Y + 6); }
    g.stroke();
  }
}

// ---------------------------------------------------------------- nariz
function nose(g, L) {
  const st = L.nose, y = NOSE_Y;
  if (st === 'nenhum') return;
  g.lineCap = 'round';
  const d = shade(L.skin, -45);
  if (st === 'risco') { g.strokeStyle = d; g.lineWidth = 6; g.beginPath(); g.arc(256, y - 4, 10, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); return; }
  if (st === 'pontudo') { g.strokeStyle = d; g.lineWidth = 6; g.beginPath(); g.moveTo(258, y - 22); g.lineTo(268, y + 4); g.lineTo(252, y + 6); g.stroke(); return; }
  const r = st === 'batata' ? 20 : 11;
  g.fillStyle = shade(L.skin, -22); ell(g, 256, y, r * 1.2, r * 0.9); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; ell(g, 256 - r * 0.35, y - r * 0.3, r * 0.35, r * 0.25); g.fill();
}

// ---------------------------------------------------------------- boca
function mouth(g, L) {
  const st = L.mouth, y = MOUTH_Y;
  const lip = L.marks === 'batom' ? '#c8243c' : INK;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = lip; g.lineWidth = L.marks === 'batom' ? 11 : 8;
  const inner = '#6a1c1c', teeth = '#fffaf0', tongue = '#f0707a';
  if (st === 'sorriso') { g.beginPath(); g.arc(256, y - 26, 32, Math.PI * 0.25, Math.PI * 0.75); g.stroke(); }
  else if (st === 'neutra') { g.beginPath(); g.moveTo(236, y); g.lineTo(276, y); g.stroke(); }
  else if (st === 'triste') { g.beginPath(); g.arc(256, y + 28, 28, Math.PI * 1.25, Math.PI * 1.75); g.stroke(); }
  else if (st === 'deLado') { g.beginPath(); g.moveTo(234, y + 2); g.quadraticCurveTo(262, y + 10, 284, y - 10); g.stroke(); }
  else if (st === 'o') { g.fillStyle = inner; ell(g, 256, y, 13, 16); g.fill(); g.lineWidth = 6; g.stroke(); }
  else {
    // boca aberta (D deitado): sorrisão, língua, dentuça
    const path = () => { g.beginPath(); g.moveTo(222, y - 10); g.quadraticCurveTo(256, y - 2, 290, y - 10); g.quadraticCurveTo(286, y + 34, 256, y + 36); g.quadraticCurveTo(226, y + 34, 222, y - 10); g.closePath(); };
    g.fillStyle = inner; path(); g.fill();
    g.save(); path(); g.clip();
    g.fillStyle = teeth;
    if (st === 'dentuca') g.fillRect(242, y - 12, 28, 24); else g.fillRect(210, y - 14, 92, 15);
    g.fillStyle = tongue; ell(g, 260, y + 32, 22, 16); g.fill();
    g.restore();
    g.lineWidth = L.marks === 'batom' ? 8 : 6; path(); g.stroke();
    if (st === 'lingua') { g.fillStyle = tongue; ell(g, 262, y + 40, 15, 14); g.fill(); g.lineWidth = 4; g.strokeStyle = shade('#f0707a', -60); g.stroke(); }
  }
}

// ---------------------------------------------------------------- barba (na cor do cabelo, forma lisinha de boneco)
function beard(g, L) {
  const st = L.beard;
  if (st === 'nenhuma') return;
  const col = L.hairColor;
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
  else if (L.eyes !== 'nenhum') blush(g, 0.22); // um rosadinho leve sempre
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

export function drawFace(canvas, L, closed = false) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.scale(canvas.width / 512, canvas.height / 512);
  const blank = L.eyes === 'nenhum'; // "sem rosto", igual boneco de vitrine
  marks(g, L);
  beard(g, L);
  if (!blank) {
    nose(g, L);
    mouth(g, L);
    for (const sx of [-1, 1]) eye(g, L, sx, closed);
    brows(g, L);
  }
  g.restore();
}
