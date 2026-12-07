// Texturas procedurais (canvas): madeira, tijolo, feltro, pôster, neon...
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rnd(a, b) { return a + Math.random() * (b - a); }

export function toTexture(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function woodPlanks(base = '#6b3e22', w = 512, h = 512, planks = 6) {
  const c = canvas(w, h), g = c.getContext('2d');
  const ph = h / planks;
  for (let i = 0; i < planks; i++) {
    const l = rnd(-14, 14);
    g.fillStyle = shade(base, l);
    g.fillRect(0, i * ph, w, ph);
    for (let k = 0; k < 40; k++) {
      g.strokeStyle = `rgba(0,0,0,${rnd(0.03, 0.12)})`;
      g.lineWidth = rnd(0.5, 2);
      g.beginPath();
      const y = i * ph + rnd(0, ph);
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + k) * rnd(0.5, 3));
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(0, i * ph, w, 2);
    const off = rnd(0, w);
    g.fillRect(off, i * ph, 2, ph);
  }
  return c;
}

export function woodGrain(base = '#5a3018', w = 256, h = 256) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 70; k++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,180'},${rnd(0.03, 0.09)})`;
    g.lineWidth = rnd(0.5, 2.5);
    g.beginPath();
    const y = rnd(0, h);
    g.moveTo(0, y);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.02 + k) * 4);
    g.stroke();
  }
  return c;
}

export function bricks(w = 512, h = 512) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#3a2a22'; g.fillRect(0, 0, w, h);
  const bw = 64, bh = 28;
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < w + bw; x += bw) {
      const r = 120 + rnd(-25, 25), gg = 58 + rnd(-12, 12), b = 42 + rnd(-10, 10);
      g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
      g.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
      for (let k = 0; k < 18; k++) {
        g.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.18)})`;
        g.fillRect(x + off + rnd(2, bw - 4), row * bh + rnd(2, bh - 4), rnd(1, 4), rnd(1, 3));
      }
    }
  }
  return c;
}

export function plaster(base = '#2d4a3e', w = 256, h = 256) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${rnd(0.01, 0.05)})`;
    g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3));
  }
  return c;
}

export function felt(base = '#0f6b3a', w = 256, h = 256) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${rnd(0.01, 0.04)})`;
    g.fillRect(rnd(0, w), rnd(0, h), 1, 1);
  }
  return c;
}

export function checker(w = 512, h = 512, n = 8) {
  const c = canvas(w, h), g = c.getContext('2d');
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    g.fillStyle = (i + j) % 2 ? '#1d1512' : '#c9b79a';
    g.fillRect(i * s, j * s, s, s);
  }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.02, 0.07)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); }
  return c;
}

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
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(w / 2, h * 0.42, 40 + i * 22, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = `rgba(0,0,0,${0.08 + (i % 2) * 0.05})`; g.stroke(); }
  g.fillStyle = fg; g.textAlign = 'center';
  g.font = '900 64px "Trebuchet MS", sans-serif';
  const lines = title.split('\n');
  lines.forEach((l, i) => g.fillText(l, w / 2, 110 + i * 70));
  g.font = '700 28px "Trebuchet MS", sans-serif';
  sub.split('\n').forEach((l, i) => g.fillText(l, w / 2, h - 110 + i * 36));
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0, 0.05)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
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
