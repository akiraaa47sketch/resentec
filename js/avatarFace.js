// Rosto do avatar no estilo "bonequinho fofo": olho oval escuro com brilho, sobrancelha de
// traço fino e boca pequena, com rostos prontos (risonho, invocado, chorão, tonto, deslumbrado...).
// Desenhado num canvas 512x512 que vai como decalque na frente da cabeça (avatar.js).
// Escala: 512 px = FACE_W metros; o meio do canvas fica FACE_CY acima do osso da cabeça.
export const FACE_W = 0.56;
export const FACE_CY = 0.30;

const EYE_Y = 248, EYE_DX = 100, NOSE_Y = 304, MOUTH_Y = 340, BROW_Y = 176;
const INK = '#24140e';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function mix(a, b, t) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const f = (sh) => Math.round(((A >> sh) & 255) * (1 - t) + ((B >> sh) & 255) * t);
  return `rgb(${f(16)},${f(8)},${f(0)})`;
}
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
const lerp = (a, b, t) => a + (b - a) * t;
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- rostos prontos
// Cada um define olho, sobrancelha e boca (e lágrima, vergonha, suor...).
// 'montar' (ou nenhum) usa as peças escolhidas uma a uma (olhos, sobrancelha, boca).
export const FACES = {
  fofo: { eyes: 'oval', brows: 'normal', mouth: 'smile' },
  risonho: { eyes: 'happy', brows: 'normal', mouth: 'open' },
  espantado: { eyes: 'wide', brows: 'raised', mouth: 'o' },
  invocado: { eyes: 'oval', brows: 'angry', mouth: 'frown' },
  tristinho: { eyes: 'oval', brows: 'worried', mouth: 'frown' },
  chorao: { eyes: 'x', brows: 'worried', mouth: 'cry', tears: true },
  piscadinha: { eyes: 'oval', wink: true, brows: 'normal', mouth: 'smile' },
  zoeiro: { eyes: 'oval', wink: true, brows: 'mischief', mouth: 'tongue' },
  timido: { eyes: 'oval', brows: 'worried', mouth: 'flat', blush: true },
  nervoso: { eyes: 'oval', brows: 'worried', mouth: 'grit', sweat: true },
  entediado: { eyes: 'half', brows: 'flat', mouth: 'o' },
  deBoa: { eyes: 'closed', brows: 'normal', mouth: 'smile' },
  confuso: { eyes: 'oval', brows: 'confused', mouth: 'o' },
  tonto: { eyes: 'spiral', brows: 'none', mouth: 'O' },
  serio: { eyes: 'half', brows: 'flat', mouth: 'flat' },
  deslumbrado: { eyes: 'star', brows: 'normal', mouth: 'open' }
};
// o que o personagem escolheu vira o mesmo vocabulário das expressões
const LOOK_EYES = { normal: 'oval', grande: 'big', feliz: 'happy', sono: 'half', bravo: 'angryEye', pontinho: 'dot', cilios: 'lash', piscando: 'oval' };
const LOOK_BROWS = { normal: 'normal', grossa: 'normal', fina: 'normal', brava: 'angry', preocupada: 'worried', monocelha: 'mono', nenhuma: 'none' };
const LOOK_MOUTH = { sorriso: 'smile', sorrisao: 'open', neutra: 'flat', deLado: 'smirk', o: 'o', lingua: 'tongue', triste: 'frown', dentuca: 'buck' };

// ---------------------------------------------------------------- olhos
// olho oval escuro (puxado pra cor escolhida) com brilho em cima e pontinho embaixo
function ovalEye(g, x, y, rx, ry, col, blink, big) {
  if (blink > 0.85) { closedEye(g, x, y + 4, rx + 3); return; }
  const k = 1 - blink * 0.75;
  g.fillStyle = col; ell(g, x, y + ry * (1 - k) * 0.5, rx, ry * k); g.fill();
  if (k < 0.5) return;
  g.fillStyle = '#ffffff';
  ell(g, x + rx * 0.3, y - ry * 0.42, rx * (big ? 0.42 : 0.36), rx * (big ? 0.42 : 0.36)); g.fill();
  ell(g, x - rx * 0.32, y + ry * 0.42, rx * 0.16, rx * 0.16); g.fill();
}
function closedEye(g, x, y, w) { // fechado relaxado: curvinha pra baixo (‿)
  g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - w, y - 3); g.quadraticCurveTo(x, y + 13, x + w, y - 3); g.stroke();
}
function happyEye(g, x, y, w) { // ^
  g.strokeStyle = INK; g.lineWidth = 6.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - w, y + 7); g.quadraticCurveTo(x, y - 20, x + w, y + 7); g.stroke();
}
function eye(g, kind, sx, col, blink, L) {
  const x = 256 + sx * EYE_DX, y = EYE_Y;
  g.lineCap = 'round'; g.lineJoin = 'round';
  switch (kind) {
    case 'oval': ovalEye(g, x, y, 15, 21, col, blink); break;
    case 'big': ovalEye(g, x, y, 19, 26, col, blink, true); break;
    case 'wide': ovalEye(g, x, y - 3, 17, 24, col, blink, true); break;
    case 'dot': if (blink > 0.85) closedEye(g, x, y, 12); else { g.fillStyle = col; ell(g, x, y, 10, 11 * (1 - blink * 0.8)); g.fill(); } break;
    case 'lash':
      ovalEye(g, x, y, 15, 21, col, blink);
      g.strokeStyle = INK; g.lineWidth = 4;
      for (let i = 0; i < 2; i++) { const a = -0.9 + i * 0.45; g.beginPath(); g.moveTo(x + sx * 13 * Math.cos(a * sx), y - 14 + i * 6); g.lineTo(x + sx * (24 + i * 2), y - 22 + i * 9); g.stroke(); }
      break;
    case 'angryEye': // oval com a pálpebra cortando em diagonal (cara de invocado)
      ovalEye(g, x, y, 15, 21, col, blink);
      if (blink < 0.85) { g.fillStyle = L.skin; g.beginPath(); g.moveTo(x - 30, y - 30); g.lineTo(x + 30, y - 30); g.lineTo(x + sx * 22, y - 30); g.lineTo(x - sx * 22, y - 2); g.lineTo(x - sx * 30, y - 2); g.closePath(); g.fill();
        g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x - sx * 20, y - 4); g.lineTo(x + sx * 18, y - 22); g.stroke(); }
      break;
    case 'half': // pálpebra pesada: metade de cima coberta por um traço reto
      if (blink > 0.85) { closedEye(g, x, y + 4, 17); break; }
      g.save(); g.beginPath(); g.rect(x - 30, y - 2, 60, 40); g.clip();
      g.fillStyle = col; ell(g, x, y, 15, 19); g.fill();
      g.fillStyle = '#ffffff'; ell(g, x + 5, y + 4, 4, 4); g.fill();
      g.restore();
      g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 20, y - 3); g.lineTo(x + 20, y - 3); g.stroke();
      break;
    case 'happy': happyEye(g, x, y, 17); break;
    case 'closed': closedEye(g, x, y, 18); break;
    case 'wink': // a piscada: ^ com rabinho de cílio
      happyEye(g, x, y + 2, 16);
      g.lineWidth = 3.5; g.beginPath(); g.moveTo(x + sx * 14, y - 2); g.lineTo(x + sx * 21, y - 8); g.moveTo(x + sx * 16, y + 4); g.lineTo(x + sx * 24, y + 1); g.stroke();
      break;
    case 'x': // >  <
      g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.moveTo(x + sx * 16, y - 16); g.lineTo(x - sx * 14, y); g.lineTo(x + sx * 16, y + 16); g.stroke();
      break;
    case 'spiral':
      g.strokeStyle = INK; g.lineWidth = 4.5;
      g.beginPath();
      for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 5.2 * sx, r = 2 + i / 80 * 20; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
      g.stroke();
      g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.stroke();
      break;
    case 'star': { // estrela de 4 pontas dourada
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? 8 : 25; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath();
      g.fillStyle = '#f5c533'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4.5; g.stroke();
      g.fillStyle = '#fff6c8'; ell(g, x - 3, y - 6, 3.5, 5); g.fill();
    } break;
  }
}

// ---------------------------------------------------------------- sobrancelhas (traço fino)
function brows(g, kind, L, blink, weight) {
  if (kind === 'none') return;
  const light = ['#e8e8e8', '#e8d9a8', '#d9b26a'].includes(L.hairColor);
  g.strokeStyle = light ? shade(L.hairColor, -90) : mix(L.hairColor, INK, 0.55);
  g.lineCap = 'round'; g.lineWidth = 7.5 * weight;
  const drop = blink * 3;
  for (const sx of [-1, 1]) {
    const x = 256 + sx * EYE_DX, y = BROW_Y + drop;
    let k = kind;
    if (k === 'mischief') k = sx < 0 ? 'angry' : 'normal';
    if (k === 'confused') k = sx < 0 ? 'flat' : 'raised';
    g.beginPath();
    switch (k) {
      case 'raised': g.moveTo(x - 28, y - 4); g.quadraticCurveTo(x, y - 34, x + 28, y - 4); break;
      case 'angry': g.moveTo(x - sx * 30, y + 26); g.quadraticCurveTo(x - sx * 2, y + 10, x + sx * 28, y - 2); break;
      case 'worried': g.moveTo(x - sx * 30, y - 6); g.quadraticCurveTo(x - sx * 4, y - 8, x + sx * 28, y + 16); break;
      case 'flat': g.moveTo(x - 28, y + 14); g.lineTo(x + 28, y + 12); break;
      case 'mono': g.moveTo(256, y + 6); g.quadraticCurveTo(x - sx * 14, y - 12, x + sx * 30, y + 8); break;
      default: g.moveTo(x - 28, y + 8); g.quadraticCurveTo(x, y - 16, x + 28, y + 8);
    }
    g.stroke();
  }
}

// ---------------------------------------------------------------- nariz (bem discreto, como nas referências)
function nose(g, L) {
  const st = L.nose, y = NOSE_Y;
  if (st === 'nenhum') return;
  g.lineCap = 'round';
  const d = rgba(INK, 0.35);
  if (st === 'risco') { g.strokeStyle = d; g.lineWidth = 4; g.beginPath(); g.moveTo(250, y); g.quadraticCurveTo(256, y + 5, 262, y); g.stroke(); return; }
  if (st === 'pontudo') { g.strokeStyle = d; g.lineWidth = 4; g.beginPath(); g.moveTo(258, y - 14); g.lineTo(264, y + 2); g.lineTo(254, y + 4); g.stroke(); return; }
  const r = st === 'batata' ? 13 : 8;
  const sh = g.createRadialGradient(256, y, 1, 256, y, r * 1.6);
  sh.addColorStop(0, rgba('#8a3a28', 0.28)); sh.addColorStop(1, rgba('#8a3a28', 0));
  g.fillStyle = sh; ell(g, 256, y, r * 1.6, r * 1.2); g.fill();
}

// ---------------------------------------------------------------- boca (pequena, traço fino)
function mouth(g, kind, L) {
  const y = MOUTH_Y;
  const batom = L.marks === 'batom';
  const lip = batom ? '#b81f36' : INK;
  const inner = '#8c2630', tongue = '#e2707a';
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = lip; g.lineWidth = batom ? 7.5 : 5;
  const open = (w, h, flatTop = true) => { g.beginPath(); g.moveTo(256 - w, y - 6); g.quadraticCurveTo(256, flatTop ? y - 2 : y - 10, 256 + w, y - 6); g.quadraticCurveTo(256 + w * 0.9, y + h, 256, y + h); g.quadraticCurveTo(256 - w * 0.9, y + h, 256 - w, y - 6); g.closePath(); };
  switch (kind) {
    case 'smile': g.beginPath(); g.moveTo(236, y - 4); g.quadraticCurveTo(256, y + 14, 276, y - 4); g.stroke(); break;
    case 'flat': g.beginPath(); g.moveTo(244, y + 2); g.lineTo(268, y + 2); g.stroke(); break;
    case 'frown': g.beginPath(); g.moveTo(240, y + 8); g.quadraticCurveTo(256, y - 8, 272, y + 8); g.stroke(); break;
    case 'smirk': g.beginPath(); g.moveTo(240, y + 2); g.quadraticCurveTo(262, y + 8, 276, y - 8); g.stroke(); break;
    case 'o': g.fillStyle = inner; ell(g, 256, y + 4, 9, 11); g.fill(); g.lineWidth = 4.5; g.stroke(); g.fillStyle = tongue; ell(g, 256, y + 10, 5, 3.5); g.fill(); break;
    case 'O': g.fillStyle = inner; ell(g, 256, y + 6, 20, 16); g.fill(); g.lineWidth = 5; g.stroke(); g.save(); ell(g, 256, y + 6, 20, 16); g.clip(); g.fillStyle = tongue; ell(g, 256, y + 22, 13, 9); g.fill(); g.restore(); break;
    case 'open': case 'cry': case 'buck': {
      const w = kind === 'cry' ? 26 : 22, h = kind === 'cry' ? 30 : 28;
      g.fillStyle = inner; open(w, h); g.fill();
      g.save(); open(w, h); g.clip();
      g.fillStyle = tongue; ell(g, 256, y + h, w * 0.7, 12); g.fill();
      if (kind === 'buck') { g.fillStyle = '#fbf6ea'; g.fillRect(244, y - 10, 24, 16); g.strokeStyle = rgba(INK, 0.4); g.lineWidth = 2; g.beginPath(); g.moveTo(256, y - 8); g.lineTo(256, y + 6); g.stroke(); }
      g.restore();
      g.strokeStyle = lip; g.lineWidth = batom ? 6.5 : 5; open(w, h); g.stroke();
    } break;
    case 'tongue':
      g.beginPath(); g.moveTo(236, y - 4); g.quadraticCurveTo(256, y + 12, 276, y - 4); g.stroke();
      g.fillStyle = tongue; g.beginPath(); g.moveTo(250, y + 4); g.lineTo(272, y + 2); g.quadraticCurveTo(274, y + 24, 262, y + 24); g.quadraticCurveTo(250, y + 22, 250, y + 4); g.fill();
      g.strokeStyle = INK; g.lineWidth = 3.5; g.stroke();
      g.strokeStyle = shade('#e2707a', -50); g.lineWidth = 2.5; g.beginPath(); g.moveTo(261, y + 8); g.lineTo(261, y + 17); g.stroke();
      break;
    case 'grit': { // dentes cerrados
      const rx = 232, rw = 48, ry = y - 10, rh = 22;
      g.fillStyle = '#fbf6ea'; g.beginPath(); g.roundRect(rx, ry, rw, rh, 9); g.fill();
      g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
      g.lineWidth = 2.5; g.beginPath(); g.moveTo(rx + 3, ry + rh / 2); g.lineTo(rx + rw - 3, ry + rh / 2);
      for (let i = 1; i < 5; i++) { g.moveTo(rx + rw * i / 5, ry + 2); g.lineTo(rx + rw * i / 5, ry + rh - 2); }
      g.stroke();
    } break;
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
function blushSoft(g, a) {
  for (const s of [-1, 1]) {
    const x = 256 + s * 134, y = 306;
    const grd = g.createRadialGradient(x, y, 2, x, y, 36);
    grd.addColorStop(0, `rgba(255,105,120,${a})`); grd.addColorStop(1, 'rgba(255,105,120,0)');
    g.fillStyle = grd; ell(g, x, y, 40, 28); g.fill();
  }
}
function blushLines(g) { // vergonha: ///
  g.strokeStyle = 'rgba(232,96,100,0.85)'; g.lineWidth = 4.5; g.lineCap = 'round';
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = 256 + s * 134 + (i - 1) * 17, y = 306;
    g.beginPath(); g.moveTo(x - 5, y + 10); g.lineTo(x + 5, y - 10); g.stroke();
  }
}
function tears(g) { // duas cachoeiras azuis saindo dos olhos
  for (const s of [-1, 1]) {
    const x = 256 + s * EYE_DX, y = EYE_Y + 22;
    const grd = g.createLinearGradient(0, y, 0, y + 150);
    grd.addColorStop(0, 'rgba(110,185,240,0.95)'); grd.addColorStop(1, 'rgba(110,185,240,0.55)');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x + 16, y);
    g.quadraticCurveTo(x + 18, y + 90, x + 26, y + 150); g.lineTo(x - 26, y + 150); g.quadraticCurveTo(x - 18, y + 90, x - 16, y);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x - 5, y + 10, 4, 110);
  }
}
function sweat(g) { // gotinha de nervoso na testa
  const x = 256 + 158, y = 150;
  g.fillStyle = 'rgba(130,200,245,0.95)'; g.strokeStyle = 'rgba(40,110,170,0.9)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x, y - 22); g.quadraticCurveTo(x + 16, y + 2, x, y + 10); g.quadraticCurveTo(x - 16, y + 2, x, y - 22); g.fill(); g.stroke();
}
function marks(g, L) {
  const st = L.marks;
  const R = rnd(13);
  if (st === 'bochechas') { blushSoft(g, 0.55); blushLines(g); }
  else if (st === 'batom') blushSoft(g, 0.35);
  if (st === 'sardas') {
    g.fillStyle = rgba('#7a3a1a', 0.55);
    for (let i = 0; i < 20; i++) { const s = i % 2 ? 1 : -1; ell(g, 256 + s * (90 + R() * 66), 280 + R() * 34, 3 + R() * 2, 3 + R() * 2); g.fill(); }
  }
  if (st === 'pinta') { g.fillStyle = INK; ell(g, 256 + 52, MOUTH_Y - 14, 4.5, 4.5); g.fill(); }
  if (st === 'cicatriz') {
    g.strokeStyle = 'rgba(150,50,50,0.7)'; g.lineWidth = 4.5; g.lineCap = 'round';
    const x0 = 256 + EYE_DX + 6;
    g.beginPath(); g.moveTo(x0 - 14, BROW_Y - 18); g.lineTo(x0 + 16, EYE_Y + 44); g.stroke();
    g.lineWidth = 3; for (let i = 0; i < 4; i++) { const k = i / 3; const x = x0 - 14 + k * 30, y = BROW_Y - 18 + k * 98; g.beginPath(); g.moveTo(x - 8, y + 3); g.lineTo(x + 8, y - 3); g.stroke(); }
  }
  if (st === 'olheiras') {
    for (const s of [-1, 1]) { g.strokeStyle = 'rgba(90,40,100,0.3)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.arc(256 + s * EYE_DX, EYE_Y + 2, 28, Math.PI * 0.25, Math.PI * 0.75); g.stroke(); }
  }
}

// blink: 0 = olho aberto .. 1 = fechado (true também vale como fechado)
// L.face: nome em FACES (rosto pronto) ou 'montar' (peças escolhidas uma a uma)
export function drawFace(canvas, L, blink = 0) {
  if (blink === true) blink = 1; else if (!blink) blink = 0;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.scale(canvas.width / 512, canvas.height / 512);
  const E = FACES[L.face] || null;
  const blank = L.eyes === 'nenhum' && !E; // "sem rosto", igual boneco de vitrine
  marks(g, L);
  beard(g, L);
  if (!blank) {
    if (E && E.blush) { blushSoft(g, 0.5); blushLines(g); }
    nose(g, L);
    const around = (cx, cy, k, fn) => { g.save(); g.translate(cx, cy); g.scale(k, k); g.translate(-cx, -cy); fn(); g.restore(); };
    around(256, MOUTH_Y, 1.6, () => mouth(g, E ? E.mouth : (LOOK_MOUTH[L.mouth] || 'smile'), L));
    const col = mix(L.eyeColor, '#0d0806', 0.6);
    const kind = E ? E.eyes : (LOOK_EYES[L.eyes] || 'oval');
    const winkR = E ? E.wink : L.eyes === 'piscando';
    for (const sx of [-1, 1]) around(256 + sx * EYE_DX, EYE_Y, 1.65, () => eye(g, winkR && sx > 0 ? 'wink' : kind, sx, col, blink, L));
    const bw = L.brows === 'grossa' ? 1.7 : L.brows === 'fina' ? 0.7 : 1;
    brows(g, E ? (L.brows === 'nenhuma' ? 'none' : E.brows) : (LOOK_BROWS[L.brows] || 'normal'), L, E && !['oval', 'big', 'wide', 'half'].includes(E.eyes) ? 0 : blink, bw);
    if (E && E.tears) tears(g);
    if (E && E.sweat) sweat(g);
  }
  g.restore();
}

// retratinho redondo (cabeça + rosto + calota de cabelo), usado nos botões da personalização
const big = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (big) big.width = big.height = 512;
export function drawPortrait(c, L) {
  const g = c.getContext('2d'), w = c.width;
  const cx = w / 2, cy = w * 0.53, r = w * 0.45;
  g.clearRect(0, 0, w, w);
  g.fillStyle = L.skin; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  drawFace(big, L, 0);
  // o decalque do rosto tem 0.56 m numa cabeça de 0.67 m, com o meio 5 cm abaixo do centro
  // (com zoom: no ícone pequeno os traços precisam aparecer)
  const Z = 1.4, s = 2 * r * (0.56 / 0.67) * Z;
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.drawImage(big, cx - s / 2, cy + 2 * r * (0.05 / 0.67) * Z - s / 2, s, s);
  g.restore();
  if (L.hair !== 'careca' && L.hair !== 'raspado' && L.hair !== 'calvo') {
    g.fillStyle = L.hairColor;
    g.beginPath(); g.moveTo(cx - r * 1.05, cy + r * 0.05);
    g.arc(cx, cy, r * 1.06, Math.PI, Math.PI * 2);
    g.lineTo(cx + r * 1.05, cy + r * 0.05);
    g.quadraticCurveTo(cx + r * 0.85, cy - r * 0.95, cx, cy - r * 0.78);
    g.quadraticCurveTo(cx - r * 0.85, cy - r * 0.95, cx - r * 1.05, cy + r * 0.05);
    g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(1, w / 40);
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
}
