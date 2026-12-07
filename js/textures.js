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
    p.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  if (c._r) p.roughnessMap = toTexture(c._r, repeat, false);
  return p;
}
export function pbrMaterial(c, repeat, opts = {}) {
  const { normal, normalScale, roughness, metalness, ...rest } = opts;
  return new THREE.MeshStandardMaterial({ ...pbr(c, repeat, { normal, normalScale, roughness, metalness }), ...rest });
}

// ---------------------------------------------------------------- madeira
// veio de madeira: anéis distorcidos por ruído, ao longo de x (tudo periódico em u e v)
function fbm2(noise, x, y, fu, fv, oct = 2) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++) { sum += amp * noise(x * fu, y * fv, fu, fv); norm += amp; amp *= 0.5; fu *= 2; fv *= 2; }
  return sum / norm;
}
function grainAt(noise, u, v, seed, rings = 4, warp = 2) {
  const d = fbm(noise, u + seed, v + seed * 0.3, 4, 4);
  const ring = Math.sin((v * rings + d * warp + seed) * Math.PI * 2);
  const fine = fbm2(noise, u + seed, v + seed, 4, 64, 2);
  return { ring: ring * 0.5 + 0.5, fine, d };
}

export function woodPlanks(base = '#6b3e22', w = 512, h = 512, planks = 6) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  const ph = 1 / planks;
  const plankTone = Array.from({ length: planks }, () => rnd(-0.12, 0.12));
  const joint = Array.from({ length: planks }, () => Math.random());
  const seeds = Array.from({ length: planks * 2 }, () => rnd(0, 50));
  const knots = Array.from({ length: planks * 2 }, () => ({ u: Math.random(), v: 0.3 + Math.random() * 0.4, r: Math.random() < 0.5 ? 0 : rnd(0.004, 0.009) }));
  return paint(w, h, (u, v) => {
    const pi = Math.min(planks - 1, Math.floor(v / ph));
    const lv = (v - pi * ph) / ph;           // 0..1 dentro da tábua
    const half = u < joint[pi] ? 0 : 1;      // duas peças por fileira (emenda)
    const sd = seeds[pi * 2 + half];
    let { ring, fine } = grainAt(noise, u, lv * 0.6 + pi * 0.37, sd, 3, 1.5);
    // nó
    const kn = knots[pi * 2 + half];
    const kd = Math.hypot((u - kn.u) * 1.0, (lv - kn.v) * ph * 1.8);
    let knot = 0;
    if (kn.r && kd < kn.r * 3) { knot = clamp01(1 - kd / (kn.r * 3)); ring = ring * (1 - knot * 0.6) + (Math.sin(kd * 900) * 0.5 + 0.5) * knot * 0.6; }
    const tone = 1 + plankTone[pi] - ring * 0.2 - fine * 0.12 - knot * knot * 0.4;
    // frestas
    const edgeV = Math.min(lv, 1 - lv) * ph * h;             // em pixels
    const edgeU = Math.abs(u - joint[pi]) * w;
    const seam = Math.min(edgeV, edgeU);
    const gap = seam < 1.2 ? 0.25 : seam < 3 ? 0.7 + seam * 0.08 : 1;
    const k = tone * gap;
    const height = (seam < 1.5 ? 0.05 : seam < 4 ? 0.3 + seam * 0.15 : 0.92) - ring * 0.05 - fine * 0.04;
    return [br * k, bg * k, bb * k, height, 0.55 + fine * 0.2 + (seam < 2 ? 0.25 : 0) - ring * 0.08];
  });
}

export function woodGrain(base = '#5a3018', w = 256, h = 256) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  const sd = rnd(0, 50);
  return paint(w, h, (u, v) => {
    const { ring, fine } = grainAt(noise, u, v, sd, 5);
    const k = 1.05 - ring * 0.2 - fine * 0.14;
    // brilho levemente mais quente nos veios claros
    return [br * k + (1 - ring) * 6, bg * k + (1 - ring) * 3, bb * k, 0.6 - ring * 0.1 - fine * 0.06, 0.45 + fine * 0.2];
  });
}

// lambri (tábuas verticais com friso)
export function wainscot(base = '#5a3219', w = 512, h = 256, boards = 8) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  const seeds = Array.from({ length: boards }, () => rnd(0, 50));
  const tone = Array.from({ length: boards }, () => rnd(-0.08, 0.08));
  return paint(w, h, (u, v) => {
    const bi = Math.min(boards - 1, Math.floor(u * boards));
    const lu = u * boards - bi;
    const { ring, fine } = grainAt(noise, v, lu * 0.5 + bi * 0.21, seeds[bi], 3, 1);
    const e = Math.min(lu, 1 - lu) * (w / boards);
    const groove = e < 1.5 ? 0.15 : e < 4 ? 0.55 : 1;
    const k = (1 + tone[bi] - ring * 0.12 - fine * 0.12) * (0.6 + groove * 0.4);
    // faixa de rodapé e de cima (moldura)
    const band = v > 0.93 || v < 0.05 ? 0.85 : 1;
    return [br * k * band, bg * k * band, bb * k * band, groove * 0.9 - ring * 0.05 + (v > 0.93 ? 0.08 : 0), 0.5 + fine * 0.2];
  });
}

// ---------------------------------------------------------------- tijolo
export function bricks(w = 512, h = 512) {
  const noise = makeNoise();
  const rows = 16, cols = 7;           // tijolos por textura
  const bh = 1 / rows, bw = 1 / cols;
  const tint = {};
  const tintOf = (r, c) => tint[r * 100 + c] || (tint[r * 100 + c] = [rnd(-28, 22), rnd(-10, 10), Math.random() < 0.12 ? -35 : 0]);
  return paint(w, h, (u, v) => {
    const row = Math.floor(v / bh);
    const off = row % 2 ? bw / 2 : 0;
    const uu = (u + off) % 1;
    const col = Math.floor(uu / bw);
    const lu = (uu - col * bw) / bw, lv = (v - row * bh) / bh;
    const n = fbm(noise, u, v, 16, 4);
    const chip = fbm(noise, u + 3.1, v + 7.7, 64, 2);
    // distância até a argamassa (em fração), com borda irregular
    const ex = Math.min(lu, 1 - lu) * bw * w, ey = Math.min(lv, 1 - lv) * bh * h;
    const edge = Math.min(ex, ey) - (chip - 0.5) * 3.5;
    const mortar = 2.6;
    if (edge < mortar) {
      const m = 0.55 + n * 0.25;
      return [150 * m, 140 * m, 128 * m, 0.08 + n * 0.1, 0.95];
    }
    const t = tintOf(row, col);
    const bevel = clamp01((edge - mortar) / 3);
    const k = 0.78 + n * 0.35 + t[2] / 255;
    const soot = fbm(noise, u, v, 2, 3) * 0.25;
    return [(150 + t[0]) * k * (1 - soot), (68 + t[1]) * k * (1 - soot), (48 + t[1] * 0.5) * k * (1 - soot), 0.45 + bevel * 0.4 + (n - 0.5) * 0.25 + (chip > 0.72 ? -0.2 : 0), 0.85 + n * 0.1];
  });
}

// ---------------------------------------------------------------- reboco pintado
export function plaster(base = '#2d4a3e', w = 256, h = 256) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  return paint(w, h, (u, v) => {
    const big = fbm(noise, u, v, 3, 3);
    const fine = fbm(noise, u, v, 48, 3);
    const k = 0.9 + big * 0.18 + (fine - 0.5) * 0.1;
    return [br * k, bg * k, bb * k, big * 0.3 + fine * 0.7, 0.85 + fine * 0.1];
  });
}

// ---------------------------------------------------------------- feltro (sinuca / truco)
export function felt(base = '#0f6b3a', w = 256, h = 256) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  return paint(w, h, (u, v) => {
    const f = fbm(noise, u, v, 64, 3), m = fbm(noise, u, v, 4, 2);
    const k = 0.9 + (f - 0.5) * 0.25 + (m - 0.5) * 0.1;
    return [br * k, bg * k, bb * k, f, 0.95];
  });
}

// ---------------------------------------------------------------- couro (banquetas, sofá)
export function leather(base = '#6b1f2a', w = 256, h = 256) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  // células (voronoi simplificado em grade periódica)
  const N = 24, pts = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push([(i + Math.random()) / N, (j + Math.random()) / N]);
  return paint(w, h, (u, v) => {
    const ci = Math.floor(u * N), cj = Math.floor(v * N);
    let d1 = 9, d2 = 9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = (ci + di + N) % N, jj = (cj + dj + N) % N;
      const p = pts[jj * N + ii];
      const px = p[0] + (ci + di < 0 ? -1 : ci + di >= N ? 1 : 0), py = p[1] + (cj + dj < 0 ? -1 : cj + dj >= N ? 1 : 0);
      const d = Math.hypot(u - px, v - py);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const crease = clamp01((d2 - d1) * N * 2.2);
    const wear = fbm(noise, u, v, 3, 3);
    const k = 0.75 + crease * 0.25 + (wear - 0.5) * 0.35;
    return [br * k, bg * k, bb * k, crease * 0.8 + wear * 0.2, 0.42 + (1 - crease) * 0.25 + wear * 0.15];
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
  const s = 1 / n;
  return paint(w, h, (u, v) => {
    const i = Math.floor(u / s), j = Math.floor(v / s);
    const lu = (u - i * s) / s, lv = (v - j * s) / s;
    const e = Math.min(lu, 1 - lu, lv, 1 - lv) * s * w;
    const dark = (i + j) % 2;
    const n1 = fbm(noise, u, v, 8, 3), scratch = fbm(noise, u * 3, v * 0.2, 32, 2);
    if (e < 1.6) return [70, 64, 58, 0.05, 1];
    const base = dark ? [28, 22, 20] : [214, 200, 172];
    const k = 0.92 + n1 * 0.14 - (scratch > 0.68 ? 0.06 : 0);
    const bev = clamp01((e - 1.6) / 3);
    return [base[0] * k, base[1] * k, base[2] * k, 0.4 + bev * 0.5, 0.18 + n1 * 0.25 + (scratch > 0.68 ? 0.2 : 0)];
  });
}

// ---------------------------------------------------------------- teto de lata estampada
export function tinCeiling(base = '#6b5644', w = 256, h = 256) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  return paint(w, h, (u, v) => {
    const x = u * 2 % 1 - 0.5, y = v * 2 % 1 - 0.5;   // 2x2 placas
    const r = Math.hypot(x, y);
    const sq = Math.max(Math.abs(x), Math.abs(y));
    let hgt = 0.5;
    if (sq > 0.47) hgt = 0.25;                      // junta
    else if (sq > 0.4) hgt = 0.7;                   // moldura
    else if (r < 0.12) hgt = 0.85;                  // botão central
    else if (Math.abs(r - 0.25) < 0.025) hgt = 0.75; // anel
    else if (Math.abs(Math.abs(x) - Math.abs(y)) < 0.02 && sq < 0.38) hgt = 0.68; // diagonais
    const n = fbm(noise, u, v, 6, 3);
    const k = 0.75 + hgt * 0.35 + (n - 0.5) * 0.2;
    return [br * k, bg * k, bb * k, hgt, 0.45 + n * 0.3];
  });
}

// porta de madeira com almofadas
export function doorPanel(base = '#4a2a16', w = 256, h = 512) {
  const noise = makeNoise();
  const [br, bg, bb] = hexRgb(base);
  const panels = [[0.12, 0.08, 0.88, 0.44], [0.12, 0.52, 0.88, 0.92]];
  return paint(w, h, (u, v) => {
    const { ring, fine } = grainAt(noise, v, u, 3, 2);
    let hgt = 0.8;
    for (const [x0, y0, x1, y1] of panels) {
      if (u > x0 && u < x1 && v > y0 && v < y1) {
        const e = Math.min(u - x0, x1 - u, (v - y0) * 0.5, (y1 - v) * 0.5);
        hgt = e < 0.02 ? 0.3 + e * 15 : 0.65;
      }
    }
    const k = 1 - ring * 0.2 - fine * 0.1 - (hgt < 0.6 ? 0.12 : 0);
    return [br * k, bg * k, bb * k, hgt, 0.5 + fine * 0.2];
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
