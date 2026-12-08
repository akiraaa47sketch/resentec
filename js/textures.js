// Texturas procedurais (canvas): madeira, tijolo, reboco, feltro, couro, tecido,
// azulejo, teto de lata... Cada gerador desenha a cor e, quando faz sentido, um mapa
// de altura (c._h) que vira normal map e um mapa de rugosidade (c._r).
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rnd(a, b) { return a + Math.random() * (b - a); }
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;

// ---------------------------------------------------------------- ruído (value noise periódico)
function makeNoise(seed = Math.random() * 1e4) {
  const P = 256, tab = new Float32Array(P * P);
  let s = seed | 0 || 1;
  for (let i = 0; i < tab.length; i++) { s = (s * 16807) % 2147483647; tab[i] = (s % 10000) / 10000; }
  // n(x, y) com período px, py (em células)
  return function noise(x, y, px = 256, py = 256) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py;
    const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const a = tab[(y0 & 255) * P + (x0 & 255)], b = tab[(y0 & 255) * P + (x1 & 255)];
    const c = tab[(y1 & 255) * P + (x0 & 255)], d = tab[(y1 & 255) * P + (x1 & 255)];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
// fbm periódico: x,y em [0,1) * freq
function fbm(noise, x, y, freq, oct = 4) {
  let sum = 0, amp = 0.5, f = freq, norm = 0;
  for (let o = 0; o < oct; o++) { sum += amp * noise(x * f, y * f, f, f); norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}
function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

// percorre pixel a pixel: fn(u, v, x, y) -> [r,g,b, height(0..1), rough(0..1)]
function paint(w, h, fn, { height = true, rough = true } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const hc = height ? canvas(w, h) : null, hi = height ? hc.getContext('2d').createImageData(w, h) : null;
  const rc = rough ? canvas(w, h) : null, ri = rough ? rc.getContext('2d').createImageData(w, h) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = fn(x / w, y / h, x, y);
    const k = (y * w + x) * 4;
    img.data[k] = o[0]; img.data[k + 1] = o[1]; img.data[k + 2] = o[2]; img.data[k + 3] = 255;
    if (hi) { const hv = clamp01(o[3] ?? 0.5) * 255; hi.data[k] = hi.data[k + 1] = hi.data[k + 2] = hv; hi.data[k + 3] = 255; }
    if (ri) { const rv = clamp01(o[4] ?? 0.7) * 255; ri.data[k] = ri.data[k + 1] = ri.data[k + 2] = rv; ri.data[k + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  if (hc) { hc.getContext('2d').putImageData(hi, 0, 0); c._h = hc; }
  if (rc) { rc.getContext('2d').putImageData(ri, 0, 0); c._r = rc; }
  return c;
}

// mapa de altura -> normal map (sobel, com wrap)
export function heightToNormal(hc, strength = 2) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h), og = out.getContext('2d'), img = og.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (y * w + x) * 4;
    img.data[k] = (nx * 0.5 + 0.5) * 255; img.data[k + 1] = (ny * 0.5 + 0.5) * 255; img.data[k + 2] = (nz * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  og.putImageData(img, 0, 0);
  return out;
}

export function toTexture(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// parâmetros de material prontos (map + normalMap + roughnessMap) a partir de um canvas gerado aqui
const normalCache = new WeakMap();
export function pbr(c, repeat = [1, 1], { normal = 2, normalScale = 1, roughness = 1, metalness = 0 } = {}) {
  const p = { map: toTexture(c, repeat), roughness, metalness };
  if (c._h) {
    let n = normalCache.get(c);
    if (!n) { n = heightToNormal(c._h, normal); normalCache.set(c, n); }
    p.normalMap = toTexture(n, repeat, false);
    p.normalScale = new THREE.Vector2(normalScale * 0.45, normalScale * 0.45); // relevo discreto: visual de desenho
  }
  if (c._r) p.roughnessMap = toTexture(c._r, repeat, false);
  return p;
}
export function pbrMaterial(c, repeat, opts = {}) {
  const { normal, normalScale, roughness, metalness, ...rest } = opts;
  return new THREE.MeshStandardMaterial({ ...pbr(c, repeat, { normal, normalScale, roughness, metalness }), ...rest });
}

// ---------------------------------------------------------------- madeira (estilo desenho: tons chapados + traço)
// Tudo aqui é pintado "à mão": cada tábua tem um tom chapado, o veio vira risquinhos ondulados escuros,
// as emendas ganham um traço de nanquim e um fio de luz do lado de cima (como em ilustração de bar cartoon).
function fbm2(noise, x, y, fu, fv, oct = 2) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++) { sum += amp * noise(x * fu, y * fv, fu, fv); norm += amp; amp *= 0.5; fu *= 2; fv *= 2; }
  return sum / norm;
}
const INK = [52, 28, 18];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
// veio estilizado: linhas finas onduladas ao longo de u. Devolve 0..1 (1 = em cima do risco).
// px = altura em pixels de uma unidade de v (pra o risco ter espessura em pixel, não em fração).
function grainLines(noise, u, v, seed, lines, px, wid = 0.9) {
  const d = fbm(noise, u + seed, v * 0.5 + seed * 0.3, 3, 3);
  const t = v * lines + d * 2.2 + seed;
  const f = Math.abs(t - Math.round(t)) / lines * px;            // distância em pixels até o risco
  const gap = fbm(noise, u * 1.0 + seed * 1.7, v + seed, 6, 2);   // risco some em trechos (traço solto)
  return (1 - smooth(wid * 0.6, wid * 1.4, f)) * smooth(0.38, 0.5, gap);
}
// legacy: alguns lugares ainda querem o anel contínuo
function grainAt(noise, u, v, seed, rings = 4, warp = 2) {
  const d = fbm(noise, u + seed, v + seed * 0.3, 4, 4);
  const ring = Math.sin((v * rings + d * warp + seed) * Math.PI * 2);
  return { ring: ring * 0.5 + 0.5, fine: 0, d };
}
// borda com traço de nanquim e brilho: e = distância em px até a emenda; hiSide = 1 do lado que pega luz
function inkEdge(col, e, hiSide = 0, ink = 1.6, hi = 2.2) {
  if (e < ink) return mixc(col, INK, 0.9);
  if (e < ink + 1) return mixc(col, INK, 0.45 * (ink + 1 - e));
  if (hiSide && e < ink + 1 + hi) return mixc(col, [255, 236, 200], 0.22);
  return col;
}

export function woodPlanks(base = '#6b3e22', w = 512, h = 512, planks = 6) {
  const noise = makeNoise();
  const B = hexRgb(base);
  const ph = 1 / planks;
  const tones = [0.86, 0.96, 1.06, 1.14];
  const plankTone = Array.from({ length: planks * 2 }, () => tones[Math.floor(Math.random() * tones.length)]);
  const joint = Array.from({ length: planks }, () => 0.15 + Math.random() * 0.7);
  const seeds = Array.from({ length: planks * 2 }, () => rnd(0, 50));
  const knots = Array.from({ length: planks * 2 }, () => ({ u: Math.random(), v: 0.3 + Math.random() * 0.4, r: Math.random() < 0.45 ? 0 : rnd(5, 9) }));
  const ppx = ph * h;
  return paint(w, h, (u, v, x) => {
    const pi = Math.min(planks - 1, Math.floor(v / ph));
    const lv = (v - pi * ph) / ph;
    const half = u < joint[pi] ? 0 : 1;
    const id = pi * 2 + half;
    let col = mul(B, plankTone[id]);
    // faixa de luz e de sombra bem marcadas dentro da tábua (sombreamento de desenho)
    const band = fbm(noise, u + seeds[id], lv * 0.3, 2, 2);
    if (band > 0.6) col = mul(col, 1.07); else if (band < 0.36) col = mul(col, 0.93);
    const gl = grainLines(noise, u, lv, seeds[id], 3.2, ppx, 0.85);
    col = mixc(col, mul(B, 0.58), gl * 0.75);
    // nó: olho oval com contorno
    const kn = knots[id];
    if (kn.r) {
      const du = (u - kn.u) * w, dv = (lv - kn.v) * ppx;
      const kd = Math.hypot(du * 0.55, dv);
      if (kd < kn.r) col = mixc(col, mul(B, 0.62), 0.8);
      else if (kd < kn.r + 1.4) col = mixc(col, INK, 0.7);
      else if (kd < kn.r * 1.9 && Math.abs(Math.sin(kd * 0.9)) < 0.18) col = mixc(col, mul(B, 0.6), 0.6);
    }
    const ev = Math.min(lv * ppx, (1 - lv) * ppx);
    const eu = Math.min(Math.abs(u - joint[pi]), 1 - Math.abs(u - joint[pi])) * w;
    const e = Math.min(ev, eu);
    col = inkEdge(col, e, lv * ppx < 6 && ev < eu ? 1 : 0);
    const height = e < 1.6 ? 0.1 : e < 3 ? 0.6 : 0.9;
    return [col[0], col[1], col[2], height, 0.72 + gl * 0.1];
  });
}

export function woodGrain(base = '#5a3018', w = 256, h = 256) {
  const noise = makeNoise();
  const B = hexRgb(base);
  const sd = rnd(0, 50);
  return paint(w, h, (u, v) => {
    let col = B;
    const band = fbm(noise, u + sd, v * 0.4, 2, 2);
    if (band > 0.58) col = mul(B, 1.1); else if (band < 0.38) col = mul(B, 0.92);
    const gl = grainLines(noise, u, v, sd, 5, h, 0.8);
    col = mixc(col, mul(B, 0.6), gl * 0.7);
    return [col[0], col[1], col[2], 0.6, 0.55];
  }, { height: false });
}

// lambri (tábuas verticais com friso)
export function wainscot(base = '#5a3219', w = 512, h = 256, boards = 8) {
  const noise = makeNoise();
  const B = hexRgb(base);
  const seeds = Array.from({ length: boards }, () => rnd(0, 50));
  const tone = Array.from({ length: boards }, (_, i) => [0.92, 1.04, 0.98, 1.1][i % 4]);
  const bpx = w / boards;
  return paint(w, h, (u, v) => {
    const bi = Math.min(boards - 1, Math.floor(u * boards));
    const lu = u * boards - bi;
    let col = mul(B, tone[bi]);
    const gl = grainLines(noise, v, lu, seeds[bi], 2.4, bpx, 0.8);
    col = mixc(col, mul(B, 0.62), gl * 0.65);
    // moldura em cima e rodapé: faixa mais escura com traço
    const top = (1 - v) * h, bot = v * h;
    if (v > 0.9 || v < 0.06) col = mul(col, 0.82);
    const eb = Math.min(Math.abs(v - 0.9) * h, Math.abs(v - 0.06) * h, top, bot);
    const e = Math.min(lu * bpx, (1 - lu) * bpx, eb);
    col = inkEdge(col, e, lu * bpx < 5 ? 1 : 0, 1.4, 2);
    return [col[0], col[1], col[2], e < 1.5 ? 0.15 : 0.9, 0.62];
  });
}

// ---------------------------------------------------------------- tijolo
export function bricks(w = 512, h = 512) {
  const noise = makeNoise();
  const rows = 16, cols = 7;
  const bh = 1 / rows, bw = 1 / cols;
  const PAL = [[176, 78, 52], [160, 66, 44], [190, 92, 60], [146, 60, 42], [182, 86, 50]];
  const tint = {};
  const tintOf = (r, c) => tint[r * 100 + c] || (tint[r * 100 + c] = PAL[Math.floor(Math.random() * PAL.length)]);
  const MORTAR = [196, 178, 150];
  return paint(w, h, (u, v) => {
    const row = Math.floor(v / bh);
    const off = row % 2 ? bw / 2 : 0;
    const uu = (u + off) % 1;
    const col = Math.floor(uu / bw);
    const lu = (uu - col * bw) / bw, lv = (v - row * bh) / bh;
    const wob = (fbm(noise, u, v, 24, 2) - 0.5) * 2.2;          // borda de pincel, levemente torta
    const ex = Math.min(lu, 1 - lu) * bw * w, ey = Math.min(lv, 1 - lv) * bh * h;
    const edge = Math.min(ex, ey) + wob;
    const mortar = 2.4;
    if (edge < mortar) {
      const m = fbm(noise, u, v, 6, 2) > 0.55 ? 0.92 : 1;
      return [MORTAR[0] * m, MORTAR[1] * m, MORTAR[2] * m, 0.1, 0.95];
    }
    let c = tintOf(row, col).slice();
    // sombreado chapado: metade de baixo do tijolo um tom mais escura, fio de luz em cima
    if (lv > 0.62) c = mul(c, 0.88);
    const spot = fbm(noise, u + 3.1, v + 7.7, 10, 2);
    if (spot > 0.66) c = mul(c, 0.86);                           // manchinhas
    if (lv * bh * h - mortar < 3.2 && lv < 0.5 && ex > mortar + 3) c = mixc(c, [255, 214, 170], 0.28);
    // traço de contorno do tijolo
    const ce = edge - mortar;
    if (ce < 1.3) c = mixc(c, INK, 0.75);
    // fuligem só perto do teto/canto, em manchas grandes e chapadas
    const soot = fbm(noise, u, v, 2, 2);
    if (soot > 0.64) c = mul(c, 0.88);
    return [c[0], c[1], c[2], ce < 1.3 ? 0.4 : 0.85, 0.9];
  });
}

// ---------------------------------------------------------------- reboco pintado (manchas largas, chapadas)
export function plaster(base = '#2d4a3e', w = 256, h = 256) {
  const noise = makeNoise();
  const B = hexRgb(base);
  return paint(w, h, (u, v) => {
    const big = fbm(noise, u, v, 3, 3);
    const k = big > 0.62 ? 1.04 : big < 0.36 ? 0.97 : 1;
    const dab = fbm(noise, u + 5, v + 2, 12, 2) > 0.7 ? 0.97 : 1;   // pinceladas
    return [B[0] * k * dab, B[1] * k * dab, B[2] * k * dab, 0.5 + (dab < 1 ? -0.05 : 0), 0.9];
  });
}

// ---------------------------------------------------------------- papel de parede de bar antigo
// listras largas em dois tons quentes + um arabesco (losango com florzinha) em dourado apagado
export function wallpaper(base = '#7a3624', stripe = '#6a2c1d', motif = '#c08a45', w = 256, h = 256) {
  const noise = makeNoise();
  const B = hexRgb(base), S = hexRgb(stripe), M = hexRgb(motif);
  return paint(w, h, (u, v, x, y) => {
    // 4 listras por tile: larga (base) / estreita (stripe) com filete dourado
    const su = (u * 4) % 1;
    let c = su < 0.62 ? B : S;
    const fil = Math.min(Math.abs(su - 0.62), Math.abs(su - 0.97), su) * (w / 4);
    if (fil < 1.2) c = mixc(c, M, 0.55);
    // arabesco no meio da listra larga
    if (su < 0.62) {
      const cx = (su - 0.31) / 0.31, cy = ((v * 4) % 1 - 0.5) * 2;
      const dia = Math.abs(cx) * 0.9 + Math.abs(cy) * 0.7;
      const ring = Math.abs(dia - 0.55);
      const petal = Math.hypot(cx * 1.2, cy) < 0.16;
      if (ring < 0.035 || petal) c = mixc(c, M, 0.42);
    }
    // papel envelhecido
    const n = fbm(noise, u, v, 4, 3);
    const k = n > 0.6 ? 1.05 : n < 0.38 ? 0.94 : 1;
    return [c[0] * k, c[1] * k, c[2] * k, 0.5, 0.85];
  }, { height: false });
}

// tricô (manta do sofá): trancinhas verticais
export function knit(base = '#c9a14a', w = 128, h = 128) {
  const B = hexRgb(base);
  return paint(w, h, (u, v, x, y) => {
    const col = Math.floor(x / 8), lx = (x % 8) / 8, ly = ((y + (col % 2) * 4) % 8) / 8;
    const vshape = Math.abs(lx - 0.5) * 2 - Math.abs(ly - 0.5) * 0.8;
    const hgt = 0.5 + (0.5 - Math.abs(vshape)) * 0.6;
    const k = 0.82 + hgt * 0.3;
    const cable = Math.floor(x / 32) % 2 ? 0.94 : 1;
    return [B[0] * k * cable, B[1] * k * cable, B[2] * k * cable, hgt, 0.95];
  });
}

// ---------------------------------------------------------------- feltro (sinuca / truco): liso, com leve mancha
export function felt(base = '#0f6b3a', w = 256, h = 256) {
  const noise = makeNoise();
  const B = hexRgb(base);
  return paint(w, h, (u, v) => {
    const m = fbm(noise, u, v, 4, 2), f = fbm(noise, u, v, 64, 2);
    const k = (m > 0.58 ? 1.04 : m < 0.4 ? 0.97 : 1) + (f - 0.5) * 0.05;
    return [B[0] * k, B[1] * k, B[2] * k, f * 0.4 + 0.3, 0.95];
  });
}

// ---------------------------------------------------------------- couro (banquetas, sofá): brilho em gota + vincos
export function leather(base = '#6b1f2a', w = 256, h = 256) {
  const noise = makeNoise();
  const B = hexRgb(base);
  return paint(w, h, (u, v) => {
    const wear = fbm(noise, u, v, 3, 3);
    let c = wear > 0.6 ? mul(B, 1.12) : wear < 0.38 ? mul(B, 0.9) : B;
    // vincos: linhas finas soltas
    const cr = fbm(noise, u * 2 + 9, v + 4, 6, 3);
    const line = Math.abs(cr - 0.5) * h;
    if (line < 0.9) c = mixc(c, mul(B, 0.6), 0.6);
    return [c[0], c[1], c[2], line < 0.9 ? 0.35 : 0.6, wear > 0.6 ? 0.35 : 0.5];
  });
}

// ---------------------------------------------------------------- tecido (roupas)
export function fabric(w = 128, h = 128, kind = 'weave') {
  const noise = makeNoise();
  return paint(w, h, (u, v, x, y) => {
    let hgt;
    if (kind === 'knit') { // malha de camiseta
      const a = Math.sin((x + (y % 4 < 2 ? 0 : 1)) * Math.PI / 2), b = Math.sin(y * Math.PI / 2);
      hgt = 0.5 + a * b * 0.35;
    } else if (kind === 'denim') {
      hgt = 0.5 + Math.sin((x + y) * Math.PI / 2) * 0.35;
    } else {
      const over = ((x >> 1) + (y >> 1)) % 2;
      hgt = over ? 0.5 + Math.sin((x % 2) * Math.PI) * 0.4 : 0.5 + Math.sin((y % 2) * Math.PI) * 0.4;
    }
    const n = fbm(noise, u, v, 8, 2);
    const k = 225 + (hgt - 0.5) * 50 + (n - 0.5) * 30;
    return [k, k, k, hgt * 0.8 + n * 0.2, 0.9];
  });
}

// estampas de roupa (canvas de cor, para usar como map)
export function shirtPattern(kind, colorA, colorB = '#ffffff', w = 256, h = 256) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = colorA; g.fillRect(0, 0, w, h);
  if (kind === 'plaid') {
    g.globalAlpha = 0.45;
    for (let i = 0; i < 8; i++) { g.fillStyle = colorB; g.fillRect(i * 32, 0, 12, h); g.fillRect(0, i * 32, w, 12); }
    g.globalAlpha = 0.6; g.fillStyle = '#111';
    for (let i = 0; i < 8; i++) { g.fillRect(i * 32 + 20, 0, 3, h); g.fillRect(0, i * 32 + 20, w, 3); }
  } else if (kind === 'stripes') {
    g.fillStyle = colorB;
    for (let i = 0; i < 8; i++) g.fillRect(0, i * 32, w, 14);
  } else if (kind === 'floral') {
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rnd(10, 18);
      g.fillStyle = ['#ffe14d', '#ff5a7a', '#ffffff', '#ff9a3c'][i % 4];
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); g.ellipse(x + ox + Math.cos(a) * r * 0.7, y + oy + Math.sin(a) * r * 0.7, r * 0.55, r * 0.35, a, 0, Math.PI * 2); g.fill(); }
      }
      g.fillStyle = '#5a2a00'; g.beginPath(); g.arc(x, y, r * 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1f7a3a';
      g.beginPath(); g.ellipse(x + r * 1.3, y + r, r * 0.6, r * 0.25, 0.6, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === 'jersey') { // camisa de time: faixas na manga e gola
    g.fillStyle = colorB;
    g.fillRect(0, 0, w, 18); g.fillRect(0, h - 30, w, 10);
    g.fillRect(w * 0.47, 40, 14, 60);
  }
  return c;
}

// cabelo: fios
export function hairTex(base = '#1c1310', w = 128, h = 128) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  return paint(w, h, (u, v) => {
    const s = fbm(noise, u * 1, v, 48, 2);
    const line = Math.sin((u * 140 + fbm(noise, u, v, 4, 2) * 3) * Math.PI) * 0.5 + 0.5;
    const k = 0.82 + line * 0.22 + (s - 0.5) * 0.18;
    return [Math.min(255, br * k + 8 * line), Math.min(255, bg * k + 6 * line), Math.min(255, bb * k + 4 * line), line * 0.7 + s * 0.3, 0.55 + (1 - line) * 0.3];
  });
}

// ---------------------------------------------------------------- piso xadrez (cerâmica)
export function checker(w = 512, h = 512, n = 8) {
  const noise = makeNoise();
  const s = 1 / n, spx = s * w;
  const DARK = [34, 30, 34], LIGHT = [226, 214, 186];
  return paint(w, h, (u, v) => {
    const i = Math.floor(u / s), j = Math.floor(v / s);
    const lu = (u - i * s) / s, lv = (v - j * s) / s;
    const e = Math.min(lu, 1 - lu, lv, 1 - lv) * spx;
    const dark = (i + j) % 2;
    let c = dark ? DARK : LIGHT;
    // reflexo de desenho: uma faixa diagonal mais clara em cada ladrilho
    const diag = (lu + lv) * 0.5;
    if (diag > 0.18 && diag < 0.3) c = mixc(c, [255, 250, 235], dark ? 0.12 : 0.35);
    if (fbm(noise, u, v, 8, 2) > 0.66) c = mul(c, 0.94);
    c = inkEdge(c, e, 0, 1.4, 0);
    return [c[0], c[1], c[2], e < 1.4 ? 0.1 : 0.9, dark ? 0.35 : 0.45];
  });
}

// ---------------------------------------------------------------- azulejo de cozinha (branco com florzinha azul, tipo vó)
export function azulejo(w = 256, h = 256, n = 4, ink = '#2c5aa0') {
  const noise = makeNoise();
  const s = 1 / n, spx = s * w;
  const BASE = [238, 234, 222], INK = hexRgb(ink), GROUT = [170, 160, 140];
  return paint(w, h, (u, v) => {
    const i = Math.floor(u / s), j = Math.floor(v / s);
    const lu = (u - i * s) / s - 0.5, lv = (v - j * s) / s - 0.5;
    const e = (0.5 - Math.max(Math.abs(lu), Math.abs(lv))) * spx;
    if (e < 1.2) return [GROUT[0], GROUT[1], GROUT[2], 0.05, 0.9];
    let c = BASE;
    const r = Math.hypot(lu, lv), a = Math.atan2(lv, lu);
    const petal = 0.2 + 0.12 * Math.cos(a * 4);
    if (r < petal && r > 0.05) c = mixc(BASE, INK, 0.85);
    if (r < 0.04) c = [230, 190, 60];
    // cantinhos: um quarto de círculo azul que fecha o desenho com o vizinho
    const cr = Math.hypot(Math.abs(lu) - 0.5, Math.abs(lv) - 0.5);
    if (cr < 0.17 && cr > 0.11) c = mixc(BASE, INK, 0.8);
    if (Math.abs(Math.abs(lu) - Math.abs(lv)) < 0.025 && r > 0.26 && r < 0.42) c = mixc(BASE, INK, 0.6);
    if (fbm(noise, u, v, 6, 2) > 0.68) c = mul(c, 0.95);
    const diag = (lu + lv + 1) * 0.5;
    if (diag > 0.12 && diag < 0.2) c = mixc(c, [255, 255, 255], 0.35);
    return [c[0], c[1], c[2], 0.9, 0.25];
  });
}

// ---------------------------------------------------------------- teto de lata estampada (relevo desenhado com traço)
export function tinCeiling(base = '#6b5644', w = 256, h = 256) {
  const B = hexRgb(base);
  return paint(w, h, (u, v) => {
    const x = u * 2 % 1 - 0.5, y = v * 2 % 1 - 0.5;
    const r = Math.hypot(x, y);
    const sq = Math.max(Math.abs(x), Math.abs(y));
    const px = w / 2;                                   // pixels por placa
    let hgt = 0.5, c = B, e = 99;
    if (sq > 0.46) { hgt = 0.25; c = mul(B, 0.72); e = (sq - 0.46) * px; }
    else if (sq > 0.39) { hgt = 0.7; c = mul(B, 1.14); e = Math.min(0.46 - sq, sq - 0.39) * px; }
    else if (r < 0.12) { hgt = 0.85; c = mul(B, 1.2); e = (0.12 - r) * px; }
    else if (Math.abs(r - 0.25) < 0.028) { hgt = 0.75; c = mul(B, 1.12); e = (0.028 - Math.abs(r - 0.25)) * px; }
    else { e = Math.min(0.39 - sq, r - 0.12, Math.abs(Math.abs(r - 0.25) - 0.028)) * px; }
    if (y > 0.05 && sq < 0.39 && r > 0.12) c = mul(c, 0.94); // metade de baixo na sombra
    if (e < 1.1) c = mixc(c, INK, 0.7);
    return [c[0], c[1], c[2], hgt, 0.55];
  });
}

// porta de madeira com almofadas
export function doorPanel(base = '#4a2a16', w = 256, h = 512) {
  const noise = makeNoise();
  const B = hexRgb(base);
  const panels = [[0.12, 0.08, 0.88, 0.44], [0.12, 0.52, 0.88, 0.92]];
  return paint(w, h, (u, v) => {
    let c = B, hgt = 0.8, e = 99;
    const gl = grainLines(noise, v, u, 3, 4, w, 0.8);
    for (const [x0, y0, x1, y1] of panels) {
      if (u > x0 && u < x1 && v > y0 && v < y1) {
        const d = Math.min((u - x0) * w, (x1 - u) * w, (v - y0) * h, (y1 - v) * h);
        if (d < 8) { hgt = 0.4; c = mul(B, (u - x0) * w < 8 || (v - y0) * h < 8 ? 0.78 : 1.12); }
        else hgt = 0.65;
        e = Math.min(d, Math.abs(d - 8));
      }
    }
    c = mixc(c, mul(B, 0.62), gl * 0.6);
    if (e < 1.3) c = mixc(c, INK, 0.75);
    return [c[0], c[1], c[2], hgt, 0.6];
  });
}

// folha (com alpha) para as plantas
export function leafTex(w = 128, h = 256) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  const grd = g.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, '#1f5e24'); grd.addColorStop(0.5, '#3f9a3a'); grd.addColorStop(1, '#1f5e24');
  g.fillStyle = grd;
  g.beginPath(); g.moveTo(w / 2, 4);
  g.bezierCurveTo(w * 1.05, h * 0.3, w * 0.9, h * 0.75, w / 2, h - 4);
  g.bezierCurveTo(w * 0.1, h * 0.75, -w * 0.05, h * 0.3, w / 2, 4);
  g.fill();
  g.strokeStyle = '#a6d98a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, h - 8); g.stroke();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(166,217,138,0.6)';
  for (let i = 1; i < 9; i++) { const y = i * h / 10; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w * 0.12, y - 22); g.moveTo(w / 2, y); g.lineTo(w * 0.88, y - 22); g.stroke(); }
  return c;
}

// rótulo de garrafa
export function bottleLabel(text, bg, fg, w = 256, h = 128) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 900 34px Georgia, serif'; g.fillText(text, w / 2, h / 2 - 8);
  g.font = '700 16px Georgia, serif'; g.fillText('— 1987 —', w / 2, h / 2 + 26);
  return c;
}

// ---------------------------------------------------------------- neon, pôster, placa
export function neonText(text, color = '#ff2e88', w = 1024, h = 256, font = '900 150px "Trebuchet MS", sans-serif') {
  const c = canvas(w, h), g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font;
  for (const [blur, alpha] of [[40, 0.9], [20, 1], [8, 1]]) {
    g.shadowColor = color; g.shadowBlur = blur; g.globalAlpha = alpha;
    g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  }
  g.shadowBlur = 0; g.globalAlpha = 1;
  g.fillStyle = '#fff6fb';
  g.font = font.replace(/(\d+)px/, (m, n) => (n * 0.97 | 0) + 'px');
  g.fillText(text, w / 2, h / 2);
  return c;
}

export function poster(title, sub, bg = '#c0392b', fg = '#ffe9b0', w = 384, h = 540) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(w / 2, h * 0.42, 40 + i * 22, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = `rgba(0,0,0,${0.08 + (i % 2) * 0.05})`; g.stroke(); }
  g.fillStyle = fg; g.textAlign = 'center';
  g.font = '900 64px "Trebuchet MS", sans-serif';
  const lines = title.split('\n');
  lines.forEach((l, i) => g.fillText(l, w / 2, 110 + i * 70));
  g.font = '700 28px "Trebuchet MS", sans-serif';
  sub.split('\n').forEach((l, i) => g.fillText(l, w / 2, h - 110 + i * 36));
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
  // papel velho: manchas e dobras
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0, 0.05)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
  const grd = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.75);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(60,30,0,0.35)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(w / 2 - 1, 0, 2, h); g.fillRect(0, h / 2 - 1, w, 2);
  return c;
}

export function label(text, { w = 512, h = 128, font = '800 64px "Trebuchet MS", sans-serif', fg = '#fff', bg = 'rgba(0,0,0,0.55)', radius = 40 } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.font = font;
  const tw = Math.min(w - 20, g.measureText(text).width + 60);
  const x = (w - tw) / 2;
  g.fillStyle = bg;
  g.beginPath(); g.roundRect(x, 10, tw, h - 20, radius); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 3);
  return c;
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
