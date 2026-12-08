// Rosto do avatar: desenhado num canvas 512x512 que vai como decalque na frente da cabeça.
// Escala: 512 px = 0,38 unidade do modelo. Olhos em y≈240, nariz ≈322, boca ≈404.

const EYE_Y = 240, EYE_DX = 92, NOSE_Y = 322, MOUTH_Y = 404, BROW_Y = 170;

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
function eye(g, L, sx, closed) {
  const x = 256 + sx * EYE_DX, y = EYE_Y;
  const dark = '#1a110c';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const style = L.eyes;
  const shut = closed || (style === 'piscando' && sx > 0);
  if (shut || style === 'feliz') {
    g.strokeStyle = dark; g.lineWidth = 9;
    g.beginPath();
    if (style === 'feliz' && !closed) g.arc(x, y + 10, 22, Math.PI * 1.15, Math.PI * 1.85);
    else g.arc(x, y - 6, 22, Math.PI * 0.18, Math.PI * 0.82);
    g.stroke();
    if (style === 'cilios') { g.lineWidth = 5; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x + k * 14 + sx * 4, y + 12); g.lineTo(x + k * 18 + sx * 6, y + 22); g.stroke(); } }
    return;
  }
  if (style === 'pontinho') { g.fillStyle = dark; ell(g, x, y, 9, 12); g.fill(); return; }
  const big = style === 'grande';
  const rx = big ? 30 : 24, ry = big ? 38 : 31;
  // branco do olho
  g.fillStyle = '#fbf8f2'; ell(g, x, y, rx, ry); g.fill();
  g.strokeStyle = 'rgba(40,20,10,0.55)'; g.lineWidth = 3; g.stroke();
  // íris + pupila
  g.save(); ell(g, x, y, rx, ry); g.clip();
  const ir = big ? 21 : 15, iy = y + (big ? 4 : 3);
  const grd = g.createRadialGradient(x, iy, 2, x, iy, ir);
  grd.addColorStop(0, shade(L.eyeColor, 50)); grd.addColorStop(0.7, L.eyeColor); grd.addColorStop(1, shade(L.eyeColor, -40));
  g.fillStyle = grd; ell(g, x, iy, ir, ir * 1.08); g.fill();
  g.fillStyle = '#0b0705'; ell(g, x, iy, ir * 0.45, ir * 0.5); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.95)'; ell(g, x - ir * 0.35, iy - ir * 0.4, ir * 0.28, ir * 0.3); g.fill();
  if (big) { ell(g, x + ir * 0.35, iy + ir * 0.35, ir * 0.14, ir * 0.14); g.fill(); }
  // pálpebra (sono / bravo)
  g.fillStyle = shade(L.skin, -18);
  if (style === 'sono') { g.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 0.95); }
  if (style === 'bravo') { g.beginPath(); g.moveTo(x - rx - 2, y - ry - 2 + (sx > 0 ? ry * 0.9 : 0)); g.lineTo(x + rx + 2, y - ry - 2 + (sx > 0 ? 0 : ry * 0.9)); g.lineTo(x + rx + 2, y - ry - 4); g.lineTo(x - rx - 2, y - ry - 4); g.fill(); }
  g.restore();
  // linha da pálpebra
  g.strokeStyle = dark; g.lineWidth = style === 'cilios' ? 7 : 4.5;
  g.beginPath();
  if (style === 'sono') { g.moveTo(x - rx, y - ry * 0.05); g.lineTo(x + rx, y - ry * 0.05); }
  else if (style === 'bravo') { const a = sx > 0 ? 1 : -1; g.moveTo(x - rx, y - ry * (a > 0 ? 0.05 : 0.95)); g.lineTo(x + rx, y - ry * (a > 0 ? 0.95 : 0.05)); }
  else g.ellipse(x, y, rx, ry, 0, Math.PI * 1.12, Math.PI * 1.88);
  g.stroke();
  if (style === 'cilios') {
    g.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const a = Math.PI * (1.62 + i * 0.13) + (sx < 0 ? -Math.PI * 0.24 : 0);
      const ex = x + Math.cos(a) * rx, ey = y + Math.sin(a) * ry;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(a) * 13 + sx * 4, ey + Math.sin(a) * 13); g.stroke();
    }
  }
}

// ---------------------------------------------------------------- sobrancelhas
function brows(g, L) {
  const st = L.brows;
  if (st === 'nenhuma') return;
  const col = L.hairColor === '#e8e8e8' || L.hairColor === '#e8d9a8' ? shade(L.hairColor, -70) : shade(L.hairColor, -10);
  g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
  const w = st === 'grossa' ? 15 : st === 'fina' ? 5 : st === 'monocelha' ? 13 : 9;
  g.lineWidth = w;
  if (st === 'monocelha') {
    g.beginPath(); g.moveTo(256 - EYE_DX - 30, BROW_Y + 4); g.quadraticCurveTo(256, BROW_Y - 8, 256 + EYE_DX + 30, BROW_Y + 4); g.stroke();
    return;
  }
  for (const sx of [-1, 1]) {
    const x = 256 + sx * EYE_DX;
    g.beginPath();
    if (st === 'brava') { g.moveTo(x - sx * 30, BROW_Y + 14); g.lineTo(x + sx * 28, BROW_Y - 6); }
    else if (st === 'preocupada') { g.moveTo(x - sx * 30, BROW_Y - 8); g.lineTo(x + sx * 28, BROW_Y + 8); }
    else { g.moveTo(x - 30, BROW_Y + 4); g.quadraticCurveTo(x, BROW_Y - 10, x + 30, BROW_Y + 4); }
    g.stroke();
  }
}

// ---------------------------------------------------------------- nariz
function nose(g, L) {
  const st = L.nose, y = NOSE_Y;
  const d = shade(L.skin, -40), hl = shade(L.skin, 30);
  g.lineCap = 'round';
  if (st === 'nenhum') return;
  if (st === 'risco') { g.strokeStyle = d; g.lineWidth = 5; g.beginPath(); g.moveTo(250, y - 22); g.quadraticCurveTo(262, y + 4, 246, y + 8); g.stroke(); return; }
  if (st === 'pontudo') {
    g.strokeStyle = d; g.lineWidth = 5; g.beginPath(); g.moveTo(256, y - 36); g.lineTo(272, y + 6); g.lineTo(252, y + 10); g.stroke(); return;
  }
  const r = st === 'batata' ? 25 : 14;
  const grd = g.createRadialGradient(256 - r * 0.3, y - r * 0.4, 1, 256, y, r * 1.2);
  grd.addColorStop(0, hl); grd.addColorStop(0.6, shade(L.skin, -8)); grd.addColorStop(1, d);
  g.fillStyle = grd; ell(g, 256, y, r * 1.1, r); g.fill();
  g.fillStyle = 'rgba(60,25,15,0.45)';
  for (const s of [-1, 1]) { ell(g, 256 + s * r * 0.45, y + r * 0.55, r * 0.2, r * 0.13); g.fill(); }
}

// ---------------------------------------------------------------- boca
function mouth(g, L) {
  const st = L.mouth, y = MOUTH_Y;
  const lip = L.marks === 'batom' ? '#c0182f' : shade(L.skin, -70);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = lip; g.lineWidth = L.marks === 'batom' ? 10 : 7;
  const inner = '#5a1414', teeth = '#fbf6ec', tongue = '#e0606a';
  if (st === 'sorriso') { g.beginPath(); g.arc(256, y - 30, 42, Math.PI * 0.25, Math.PI * 0.75); g.stroke(); }
  else if (st === 'neutra') { g.beginPath(); g.moveTo(226, y); g.lineTo(286, y); g.stroke(); }
  else if (st === 'triste') { g.beginPath(); g.arc(256, y + 34, 38, Math.PI * 1.28, Math.PI * 1.72); g.stroke(); }
  else if (st === 'deLado') { g.beginPath(); g.moveTo(228, y + 2); g.quadraticCurveTo(262, y + 10, 290, y - 12); g.stroke(); }
  else if (st === 'o') { g.fillStyle = inner; ell(g, 256, y, 15, 19); g.fill(); g.stroke(); }
  else {
    // boca aberta: sorrisão, língua, dentuça
    g.fillStyle = inner;
    g.beginPath(); g.moveTo(214, y - 12); g.quadraticCurveTo(256, y - 4, 298, y - 12); g.quadraticCurveTo(290, y + 40, 256, y + 42); g.quadraticCurveTo(222, y + 40, 214, y - 12); g.closePath(); g.fill();
    g.save(); g.clip();
    if (st === 'dentuca') { g.fillStyle = teeth; g.fillRect(240, y - 12, 32, 30); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(256, y - 10); g.lineTo(256, y + 16); g.stroke(); }
    else { g.fillStyle = teeth; g.fillRect(200, y - 14, 112, 16); }
    if (st === 'lingua') { g.fillStyle = tongue; ell(g, 262, y + 34, 26, 20); g.fill(); }
    g.restore();
    g.strokeStyle = lip; g.lineWidth = L.marks === 'batom' ? 8 : 5;
    g.beginPath(); g.moveTo(214, y - 12); g.quadraticCurveTo(256, y - 4, 298, y - 12); g.quadraticCurveTo(290, y + 40, 256, y + 42); g.quadraticCurveTo(222, y + 40, 214, y - 12); g.stroke();
    if (st === 'lingua') { g.fillStyle = tongue; ell(g, 264, y + 42, 18, 14); g.fill(); }
  }
}

// ---------------------------------------------------------------- barba (desenhada, na cor do cabelo)
function beard(g, L) {
  const st = L.beard;
  if (st === 'nenhuma') return;
  const col = L.hairColor;
  const R = rnd(7);
  g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
  const stache = (big) => {
    g.beginPath();
    g.moveTo(256, MOUTH_Y - 26);
    g.bezierCurveTo(236, MOUTH_Y - 34, 210, MOUTH_Y - 24, big ? 196 : 210, MOUTH_Y - (big ? 26 : 6));
    g.bezierCurveTo(big ? 210 : 224, MOUTH_Y - 10, 240, MOUTH_Y - 14, 256, MOUTH_Y - 16);
    g.bezierCurveTo(272, MOUTH_Y - 14, big ? 302 : 288, MOUTH_Y - 10, big ? 316 : 302, MOUTH_Y - (big ? 26 : 6));
    g.bezierCurveTo(302, MOUTH_Y - 24, 276, MOUTH_Y - 34, 256, MOUTH_Y - 26);
    g.fill();
    if (big) { g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * 58, MOUTH_Y - 24); g.quadraticCurveTo(256 + s * 74, MOUTH_Y - 34, 256 + s * 66, MOUTH_Y - 48); g.stroke(); } }
  };
  if (st === 'porFazer') {
    for (let i = 0; i < 1400; i++) {
      const a = R() * Math.PI, r = 90 + R() * 150;
      const x = 256 + Math.cos(a) * r * 1.05, y = 300 + Math.sin(a) * r * 1.0;
      if (y < MOUTH_Y - 50 || Math.hypot(x - 256, (y - MOUTH_Y) * 1.6) < 46) continue;
      g.fillStyle = rgba(col, 0.25 + R() * 0.25); g.fillRect(x, y, 2.5, 2.5);
    }
    return;
  }
  if (st === 'bigode') { stache(false); return; }
  if (st === 'bigodao') { stache(true); return; }
  if (st === 'costeleta') {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * 200, 200); g.lineTo(256 + s * 240, 210); g.lineTo(256 + s * 236, 360); g.quadraticCurveTo(256 + s * 200, 380, 256 + s * 190, 330); g.closePath(); g.fill(); }
    return;
  }
  if (st === 'cavanhaque') {
    stache(false);
    g.beginPath(); g.moveTo(228, MOUTH_Y + 30); g.quadraticCurveTo(256, MOUTH_Y + 96, 284, MOUTH_Y + 30); g.quadraticCurveTo(256, MOUTH_Y + 44, 228, MOUTH_Y + 30); g.fill();
    return;
  }
  // cheia: vai das costeletas ao queixo, com um buraco pra boca
  g.beginPath();
  g.moveTo(256 - 236, 230);
  g.lineTo(256 - 200, 230);
  g.quadraticCurveTo(256 - 190, MOUTH_Y - 30, 256 - 80, MOUTH_Y - 30);
  g.quadraticCurveTo(256, MOUTH_Y - 50, 256 + 80, MOUTH_Y - 30);
  g.quadraticCurveTo(256 + 190, MOUTH_Y - 30, 256 + 200, 230);
  g.lineTo(256 + 236, 230);
  g.bezierCurveTo(256 + 250, 520, 256 - 250, 520, 256 - 236, 230);
  g.closePath();
  g.save(); g.clip();
  g.fillStyle = col; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { g.fillStyle = rgba('#ffffff', R() * 0.06); g.fillRect(R() * 512, 200 + R() * 312, 2, 4); }
  g.restore();
  // abre a boca
  g.save(); g.globalCompositeOperation = 'destination-out';
  ell(g, 256, MOUTH_Y + 6, 52, 30); g.fill();
  g.restore();
  stache(false);
}

// ---------------------------------------------------------------- detalhes
function marks(g, L) {
  const st = L.marks;
  const R = rnd(13);
  if (st === 'bochechas' || st === 'batom') {
    for (const s of [-1, 1]) {
      const grd = g.createRadialGradient(256 + s * 120, 330, 2, 256 + s * 120, 330, 42);
      grd.addColorStop(0, st === 'batom' ? 'rgba(230,90,110,0.38)' : 'rgba(240,80,90,0.55)'); grd.addColorStop(1, 'rgba(240,80,90,0)');
      g.fillStyle = grd; ell(g, 256 + s * 120, 330, 46, 34); g.fill();
    }
    if (st === 'batom') { g.strokeStyle = '#1a110c'; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * (EYE_DX + 24), EYE_Y - 4); g.lineTo(256 + s * (EYE_DX + 38), EYE_Y - 14); g.stroke(); } }
  }
  if (st === 'sardas') {
    g.fillStyle = rgba('#7a3a1a', 0.55);
    for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; ell(g, 256 + s * (70 + R() * 80), 300 + R() * 50, 3 + R() * 2.5, 3 + R() * 2.5); g.fill(); }
  }
  if (st === 'pinta') { g.fillStyle = '#2a140a'; ell(g, 256 + 66, MOUTH_Y - 24, 5, 5); g.fill(); }
  if (st === 'cicatriz') {
    g.strokeStyle = 'rgba(150,50,50,0.7)'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(256 - EYE_DX - 10, BROW_Y - 10); g.lineTo(256 - EYE_DX + 24, EYE_Y + 50); g.stroke();
    g.lineWidth = 3; for (let i = 0; i < 4; i++) { const k = i / 3; const x = 256 - EYE_DX - 10 + k * 34, y = BROW_Y - 10 + k * 120; g.beginPath(); g.moveTo(x - 9, y + 3); g.lineTo(x + 9, y - 3); g.stroke(); }
  }
  if (st === 'olheiras') {
    for (const s of [-1, 1]) { g.strokeStyle = 'rgba(80,40,90,0.35)'; g.lineWidth = 6; g.beginPath(); g.arc(256 + s * EYE_DX, EYE_Y + 6, 30, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); }
  }
}

export function drawFace(canvas, L, closed = false) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.scale(canvas.width / 512, canvas.height / 512);
  // traços maiores (estilo boneco): amplia em volta do meio do rosto
  g.translate(256, 282); g.scale(1.32, 1.32); g.translate(-256, -282);
  marks(g, L);
  beard(g, L);
  nose(g, L);
  mouth(g, L);
  for (const sx of [-1, 1]) eye(g, L, sx, closed);
  brows(g, L);
  g.restore();
}
