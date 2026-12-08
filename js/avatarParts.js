// Peças do avatar montadas em volta da cabeça/tronco do boneco: cabelos, chapéus, óculos,
// brincos, acessórios e golas. A cabeça é um elipsoide descrito em avatar.js (raio por direção,
// fatias, frente), então tudo "veste" certinho.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { roundedBox } from './geo.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ruído 3D simples (valor), pra dar volume irregular no cabelo
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ---------------------------------------------------------------- texturas compartilhadas
let shared = null;
function S() {
  if (shared) return shared;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  for (let x = 0; x < 256; x++) {
    const k = 0.78 + 0.22 * Math.abs(Math.sin(x * 1.7) * Math.sin(x * 0.37 + 1));
    g.fillStyle = `rgb(${k * 255 | 0},${k * 255 | 0},${k * 255 | 0})`;
    g.fillRect(x, 0, 1, 64);
  }
  const strand = TX.toTexture(c, [6, 1]);
  const strandN = TX.toTexture(TX.heightToNormal(c, 2.5), [6, 1], false);
  const knit = TX.toTexture(TX.heightToNormal(TX.fabric(128, 128, 'knit')._h, 3), [10, 6], false);
  const weave = TX.toTexture(TX.heightToNormal(TX.fabric(128, 128, 'weave')._h, 3), [14, 4], false);
  for (const t of [strand, strandN, knit, weave]) t.userData.shared = true;
  shared = { strand, strandN, knit, weave };
  return shared;
}

export function disposeTree(group) {
  for (const ch of [...group.children]) {
    ch.traverse((m) => {
      if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
      if (m.material) for (const mt of [].concat(m.material)) {
        if (mt.userData.keep) continue;
        if (mt.map && !mt.map.userData.shared) mt.map.dispose();
        mt.dispose();
      }
    });
    group.remove(ch);
  }
}

// ---------------------------------------------------------------- casca justa na cabeça
// fn(d) -> [cobertura 0..1, espessura em m]. Onde não cobre, a casca afunda pra dentro da pele.
function shellGeo(H, fn, segW = 104, segH = 68, sink = 0.018) {
  const s = new THREE.SphereGeometry(1, segW, segH);
  s.deleteAttribute('uv'); s.deleteAttribute('normal');
  const g = mergeVertices(s);
  s.dispose();
  const p = g.attributes.position;
  const cov = new Float32Array(p.count), uv = new Float32Array(p.count * 2);
  const d = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const [c, th] = fn(d);
    cov[i] = c;
    H.surf(d, c * th - (1 - c) * sink, q);
    p.setXYZ(i, q.x, q.y, q.z);
    uv[i * 2] = Math.abs(Math.atan2(d.x, d.z)) / Math.PI;
    uv[i * 2 + 1] = 1 - Math.acos(Math.max(-1, Math.min(1, d.y))) / Math.PI;
  }
  const idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    if (Math.max(cov[idx[t]], cov[idx[t + 1]], cov[idx[t + 2]]) > 0.01) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  g.setIndex(keep);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
const horiz = (d) => { const h = Math.hypot(d.x, d.z) || 1e-6; return [d.x / h, d.z / h]; };
// linha do cabelo: frente (testa), lados e nuca
function hairline(d, front, side, back) {
  const [, fz] = horiz(d);
  return fz > 0 ? lerp(side, front, Math.pow(fz, 1.4)) : lerp(side, back, -fz);
}

// ---------------------------------------------------------------- cabelo
// cabelo de boneco: liso e fosco, o volume vem da forma (mechas esculpidas)
function hairMaterial(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.62, ...opts });
}
function ellipsoidChain(points, radii, mat, stretch = 1.35) {
  const geos = [];
  const base = new THREE.SphereGeometry(1, 14, 10);
  for (let i = 0; i < points.length; i++) {
    const g = base.clone();
    const dir = (i < points.length - 1 ? points[i + 1].clone().sub(points[i]) : points[i].clone().sub(points[i - 1])).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const r = radii[i];
    g.applyMatrix4(new THREE.Matrix4().compose(points[i], q, new THREE.Vector3(r, r * stretch, r)));
    geos.push(g);
  }
  base.dispose();
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  geos.forEach(g => g.dispose());
  return m;
}
// cabelo comprido caindo atrás e dos lados (folha dupla face). opt: wave (ondas), curl (cachos)
function drapeGeo(H, thick, len, opt = {}) {
  const wave = opt.wave || 0, curl = opt.curl || 0;
  const nP = 40, nS = 26, phi0 = 0.3 * Math.PI, phi1 = 1.7 * Math.PI, th0 = 0.45 * Math.PI;
  const pos = [], uv = [], idx = [];
  const C = H.C, d = new THREE.Vector3(), P0 = new THREE.Vector3();
  for (let i = 0; i <= nP; i++) {
    const phi = lerp(phi0, phi1, i / nP);
    const sx = Math.sin(phi), cz = Math.cos(phi);
    d.set(sx * Math.sin(th0), Math.cos(th0), cz * Math.sin(th0)).normalize();
    H.surf(d, thick * 0.6, P0);
    const r0 = Math.hypot(P0.x - C.x, P0.z - C.z);
    const back = (1 - cz) / 2;
    const L = len * (0.7 + 0.3 * back) * (0.94 + 0.12 * noise3(i * 0.6, 3, 1));
    for (let j = 0; j <= nS; j++) {
      const s = j / nS, y = P0.y - s * L;
      const sec = H.section(y);
      const rHead = sec.rx > 0 ? 1 / Math.hypot(sx / sec.rx, cz / Math.max(0.01, sec.rz)) : 0;
      let r = r0 + 0.04 * s * s;
      r += wave * s * Math.sin(s * L * 26 + i * 0.35) ;
      r += curl * (noise3(i * 0.9, s * L * 22, 4) - 0.35) * Math.min(1, s * 3);
      r = Math.max(r, rHead + thick * 0.6);
      pos.push(C.x + sx * r, y, C.z + cz * r);
      uv.push(i / nP * 3, 1 - s);
    }
  }
  for (let i = 0; i < nP; i++) for (let j = 0; j < nS; j++) {
    const a = i * (nS + 1) + j, b = a + nS + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// mecha solta (tubo afinando), pra moldurar o rosto
function lock(pts, r0, mat) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 20, r0, 8, false);
  const p = g.attributes.position;
  // afina na ponta
  const n = 21, ring = 9;
  for (let i = 0; i < n; i++) {
    const c = curve.getPointAt(i / 20), k = 1 - 0.75 * (i / 20);
    for (let j = 0; j < ring; j++) {
      const v = i * ring + j;
      p.setXYZ(v, c.x + (p.getX(v) - c.x) * k, c.y + (p.getY(v) - c.y) * k, c.z + (p.getZ(v) - c.z) * k);
    }
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

export function buildHair(H, L, hat) {
  const st = L.hair;
  if (st === 'careca') return null;
  const grp = new THREE.Group();
  const col = L.hairColor;
  const n4 = (d, f) => noise3(d.x * f + 7, d.y * f + 3, d.z * f + 11);
  const clampHat = (d, th) => {
    if (!hat) return th;
    const hc = hat.cov(d);
    return th * (1 - hc) + Math.min(th, 0.006) * hc;
  };
  const big = ['black', 'moicano', 'topete', 'coque'].includes(st);
  const style = hat && big ? 'curto' : st;
  // mechas esculpidas: ondulação grossa na espessura + linha da testa recortada
  const scallop = (d, amt, n) => { const [fx, fz] = horiz(d); return fz > 0 ? amt * Math.abs(Math.sin(Math.atan2(fx, fz) * n)) * fz : 0; };
  const base = (front, side, back, th, lump = 0.35, soft = 0.07) => (d) => {
    const cut = hairline(d, front, side, back) + scallop(d, 0.05, 5);
    return [smooth(cut - 0.03, cut + soft, d.y), clampHat(d, th * (1 - lump * 0.5 + lump * n4(d, 6)))];
  };
  let fn;
  switch (style) {
    case 'raspado': fn = (d) => {
      const cut = hairline(d, 0.52, 0.0, -0.4);
      return [smooth(cut - 0.02, cut + 0.03, d.y), 0.006];
    }; break;
    case 'curto': fn = (d) => {
      const cut = hairline(d, 0.45, 0.02, -0.42) + scallop(d, 0.07, 6);
      const tuft = 0.022 * smooth(-0.1, 0.6, d.y) * Math.pow(n4(d, 5.5), 1.5);
      return [smooth(cut - 0.03, cut + 0.06, d.y), clampHat(d, 0.034 + tuft * 2.2 + 0.01 * n4(d, 13))];
    }; break;
    case 'topete': fn = (d) => {
      const [c, th] = base(0.5, 0.06, -0.4, 0.026, 0.25)(d);
      const [, fz] = horiz(d);
      const q = smooth(0.4, 0.9, fz) * smooth(0.35, 0.75, d.y);
      return [c, clampHat(d, th + 0.08 * q)];
    }; break;
    case 'franja': fn = (d) => { // risca no meio e mechas caindo pros lados
      const [fx, fz] = horiz(d);
      let cut = hairline(d, 0.3, -0.08, -0.48);
      if (fz > 0) cut -= 0.12 * smooth(0.15, 0.5, Math.abs(fx)) * fz;
      cut += scallop(d, 0.06, 4);
      const part = fz > 0 ? 0.012 * (1 - smooth(0.0, 0.08, Math.abs(d.x))) : 0;
      const th = 0.036 + 0.014 * smooth(0.2, 0.8, Math.abs(fx)) - part;
      return [smooth(cut - 0.03, cut + 0.05, d.y), clampHat(d, th * (0.85 + 0.3 * n4(d, 6)))];
    }; break;
    case 'cacheado': fn = (d) => {
      const cut = hairline(d, 0.4, -0.05, -0.55);
      const bump = Math.pow(n4(d, 9), 2) * 0.05 + 0.02 * n4(d, 19);
      return [smooth(cut - 0.04, cut + 0.06, d.y), clampHat(d, 0.045 + bump)];
    }; break;
    case 'black': fn = (d) => {
      const cut = hairline(d, 0.36, -0.12, -0.45);
      const th = 0.16 * (0.55 + 0.45 * smooth(-0.4, 0.7, d.y)) + 0.025 * Math.pow(n4(d, 10), 2);
      return [smooth(cut - 0.06, cut + 0.12, d.y), clampHat(d, th)];
    }; break;
    case 'moicano': fn = (d) => {
      const cutB = hairline(d, 0.5, 0.06, -0.38);
      const buzz = smooth(cutB - 0.03, cutB + 0.03, d.y);
      const m = (1 - smooth(0.09, 0.17, Math.abs(d.x))) * smooth(-0.4, -0.2, d.y);
      const th = Math.max(0.005, m * 0.12 * (0.65 + 0.35 * d.y) * (0.8 + 0.4 * n4(d, 7)));
      return [Math.max(buzz, m), clampHat(d, th)];
    }; break;
    case 'longo': case 'ondulado': fn = (d) => {
      const [fx, fz] = horiz(d);
      let cut = hairline(d, 0.42, -0.25, -0.6);
      if (fz > 0) cut -= 0.1 * smooth(0.2, 0.55, Math.abs(fx)) * fz;
      const part = fz > 0 ? 0.01 * (1 - smooth(0.0, 0.06, Math.abs(d.x))) : 0;
      return [smooth(cut - 0.03, cut + 0.06, d.y), clampHat(d, (st === 'ondulado' ? 0.04 : 0.03) * (0.85 + 0.3 * n4(d, 5)) - part)];
    }; break;
    case 'cacheadoLongo': fn = (d) => {
      const cut = hairline(d, 0.4, -0.3, -0.6);
      return [smooth(cut - 0.04, cut + 0.06, d.y), clampHat(d, 0.045 + Math.pow(n4(d, 10), 2) * 0.05)];
    }; break;
    case 'calvo': fn = (d) => {
      const [, fz] = horiz(d);
      const c = smooth(0.12, 0.02, d.y) * smooth(-0.4, -0.28, d.y) * smooth(0.45, 0.15, fz);
      return [c, 0.012 * (0.8 + 0.4 * n4(d, 6))];
    }; break;
    case 'dread': fn = base(0.48, 0.0, -0.45, 0.032, 0.5); break;
    case 'rabo': case 'chiquinha': fn = (d) => {
      const cut = hairline(d, 0.5, 0.0, -0.42);
      const part = horiz(d)[1] > 0 ? 0.008 * (1 - smooth(0.0, 0.05, Math.abs(d.x))) : 0;
      return [smooth(cut - 0.03, cut + 0.05, d.y), clampHat(d, 0.026 * (0.9 + 0.2 * n4(d, 6)) - part)];
    }; break;
    case 'coque': fn = (d) => {
      const cut = hairline(d, 0.48, -0.02, -0.42);
      return [smooth(cut - 0.03, cut + 0.05, d.y), clampHat(d, 0.028 * (0.85 + 0.3 * n4(d, 7)))];
    }; break;
    default: fn = base(0.5, 0.06, -0.4, 0.03);
  }
  let mat;
  const g = shellGeo(H, fn);
  if (st === 'raspado') { // degradê: escuro no alto, sumindo na pele dos lados
    const p = g.attributes.position, cols = new Float32Array(p.count * 3);
    const ch = new THREE.Color(col), cs = new THREE.Color(L.skin), c = new THREE.Color(), dd = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      dd.fromBufferAttribute(p, i).sub(H.C).normalize();
      c.copy(cs).lerp(ch, 0.35 + 0.65 * smooth(-0.1, 0.45, dd.y));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  } else mat = hairMaterial(col);
  grp.add(new THREE.Mesh(g, mat));

  const up = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
  const side2 = hairMaterial(col, { side: THREE.DoubleSide });
  if (style === 'longo') grp.add(new THREE.Mesh(drapeGeo(H, 0.03, 0.55), side2));
  if (style === 'ondulado') grp.add(new THREE.Mesh(drapeGeo(H, 0.04, 0.58, { wave: 0.03 }), side2));
  if (style === 'cacheadoLongo') grp.add(new THREE.Mesh(drapeGeo(H, 0.045, 0.62, { curl: 0.09 }), side2));
  if (st === 'rabo') {
    const b = H.surf(up(0, hat ? 0.05 : 0.3, -1), 0.015);
    const pts = [], rad = [];
    for (let k = 0; k < 7; k++) { pts.push(b.clone().add(new THREE.Vector3(0, -0.07 * Math.pow(k, 1.2), -0.04 - 0.035 * k))); rad.push(0.085 * (1 - k / 9)); }
    grp.add(ellipsoidChain(pts, rad, mat));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 20), new THREE.MeshStandardMaterial({ color: '#e0405a', roughness: 0.5 }));
    band.position.copy(b).add(new THREE.Vector3(0, 0, -0.025)); band.rotation.x = 0.4;
    grp.add(band);
  }
  if (style === 'coque') { // coque bagunçado no alto + mechinhas soltas
    const b = H.surf(up(0, 1, -0.25), 0.06);
    const geos = [];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, rr = i ? 0.06 : 0;
      const s = new THREE.SphereGeometry(i ? 0.065 : 0.1, 16, 12);
      s.translate(b.x + Math.cos(a) * rr, b.y + 0.02 + (i % 3) * 0.02, b.z + Math.sin(a) * rr);
      geos.push(s);
    }
    grp.add(new THREE.Mesh(mergeGeometries(geos), mat));
    geos.forEach(x => x.dispose());
    for (const s of [-1, 1]) {
      const p0 = H.surf(up(s * 0.88, 0.3, 0.4), 0.012);
      const o = new THREE.Vector3(s, 0, 0.25).normalize();
      grp.add(lock([p0, p0.clone().addScaledVector(o, 0.025).add(new THREE.Vector3(0, -0.1, 0)), p0.clone().addScaledVector(o, 0.03).add(new THREE.Vector3(0, -0.2, 0.01)), p0.clone().addScaledVector(o, 0.05).add(new THREE.Vector3(0, -0.28, -0.01))], 0.02, mat));
    }
  }
  if (st === 'chiquinha') {
    for (const s of [-1, 1]) {
      const b = H.surf(up(s, 0.3, -0.25), 0.015);
      const pts = [], rad = [];
      for (let k = 0; k < 6; k++) { pts.push(b.clone().add(new THREE.Vector3(s * (0.04 + 0.04 * k), -0.08 * Math.pow(k, 1.15), -0.012 * k))); rad.push(0.075 * (1 - k / 8)); }
      grp.add(ellipsoidChain(pts, rad, mat));
    }
  }
  if (st === 'dread') {
    const geos = [];
    for (let i = 0; i < 20; i++) {
      const phi = lerp(0.36 * Math.PI, 1.64 * Math.PI, i / 19);
      const th = 0.44 * Math.PI + (i % 2) * 0.06;
      const d = up(Math.sin(phi) * Math.sin(th), Math.cos(th), Math.cos(phi) * Math.sin(th));
      const s0 = H.surf(d, 0.015);
      const out = new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi));
      const len = 0.34 + 0.12 * noise3(i, 2, 5);
      const curve = new THREE.CatmullRomCurve3([s0, s0.clone().addScaledVector(out, 0.04).add(new THREE.Vector3(0, -len * 0.35, 0)), s0.clone().addScaledVector(out, 0.06).add(new THREE.Vector3(0, -len * 0.7, 0)), s0.clone().addScaledVector(out, 0.07).add(new THREE.Vector3(0, -len, 0))]);
      geos.push(new THREE.TubeGeometry(curve, 10, 0.024, 7, false));
    }
    grp.add(new THREE.Mesh(mergeGeometries(geos), mat));
    geos.forEach(g2 => g2.dispose());
  }
  return grp;
}

// ---------------------------------------------------------------- chapéus
function crescent(rIn, zIn, rOut, zOut, cz, n = 32) {
  const sh = new THREE.Shape();
  for (let i = 0; i <= n; i++) { const t = Math.PI * i / n; const x = Math.cos(t) * rOut, y = cz + Math.sin(t) * zOut; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const t = Math.PI * i / n; sh.lineTo(Math.cos(t) * rIn, cz + Math.sin(t) * zIn); }
  return sh;
}
export function buildHat(H, L) {
  const st = L.hat;
  if (!st || st === 'nenhum') return null;
  const grp = new THREE.Group();
  const sh = S();
  const col = L.hatColor;
  let cov;
  const shellHat = (cut, th, mat, extra) => {
    cov = (d) => smooth(cut(d) - 0.015, cut(d) + 0.015, d.y);
    grp.add(new THREE.Mesh(shellGeo(H, (d) => [cov(d), th + (extra ? extra(d) : 0)], 104, 68, 0.016), mat));
  };
  if (st === 'bone' || st === 'boneTras') {
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, normalMap: sh.knit, normalScale: new THREE.Vector2(0.4, 0.4) });
    const cutF = (d) => { const [, fz] = horiz(d); return 0.2 + 0.22 * Math.max(0, fz) - 0.04 * Math.max(0, -fz); };
    shellHat(cutF, 0.032, mat);
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), mat);
    btn.position.copy(H.surf(new THREE.Vector3(0, 1, 0), 0.032)); btn.scale.y = 0.5;
    grp.add(btn);
    // aba
    const pe = H.surf(new THREE.Vector3(0, 0.42, 1).normalize(), 0.03);
    const sec = H.section(pe.y);
    const shape = crescent(sec.rx * 1.03, sec.zf - sec.cz + 0.012, sec.rx * 1.03, sec.zf - sec.cz + 0.24, 0);
    const brimGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 24 });
    const brim = new THREE.Mesh(brimGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(0.85), roughness: 0.8 }));
    brim.rotation.x = Math.PI / 2 + 0.12;
    const piv = new THREE.Group();
    piv.position.set(0, pe.y - 0.01, sec.cz);
    piv.add(brim);
    if (st === 'boneTras') piv.rotation.y = Math.PI;
    grp.add(piv);
  } else if (st === 'gorro') {
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, normalMap: sh.knit, normalScale: new THREE.Vector2(1.2, 1.2) });
    const cutF = (d) => { const [, fz] = horiz(d); return 0.02 + 0.36 * Math.max(0, fz) - 0.12 * Math.max(0, -fz); };
    shellHat(cutF, 0.04, mat, (d) => 0.014 * (1 - smooth(cutF(d) + 0.08, cutF(d) + 0.12, d.y)));
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 14), new THREE.MeshStandardMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.5), roughness: 1, normalMap: sh.knit, normalScale: new THREE.Vector2(2, 2) }));
    pom.position.copy(H.surf(new THREE.Vector3(0, 1, 0), 0.1));
    grp.add(pom);
  } else if (st === 'bandana') {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = col; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 9; i++) { const x = (i % 3) * 43 + 20, y = Math.floor(i / 3) * 43 + 20; g.beginPath(); g.ellipse(x, y, 9, 6, 0.6, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x + 12, y - 10, 3, 0, Math.PI * 2); g.fill(); }
    const tex = TX.toTexture(c, [5, 3]);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tex, roughness: 0.8 });
    const cutF = (d) => { const [, fz] = horiz(d); return 0.3 + 0.18 * Math.max(0, fz) - 0.08 * Math.max(0, -fz); };
    shellHat(cutF, 0.016, mat);
    const k = H.surf(new THREE.Vector3(0, 0.2, -1).normalize(), 0.02);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), mat);
    knot.position.copy(k); grp.add(knot);
    for (const s of [-1, 1]) {
      const tail = new THREE.Mesh(roundedBox(0.05, 0.14, 0.012, 0.005), mat);
      tail.position.copy(k).add(new THREE.Vector3(s * 0.025, -0.07, -0.02)); tail.rotation.z = s * 0.35; tail.rotation.x = -0.25;
      grp.add(tail);
    }
  } else {
    // chapéus de aba (torneados): palha, fedora, cartola
    const k = st === 'palha' ? 0.62 : st === 'fedora' ? 0.57 : st === 'balde' ? 0.6 : 0.5;
    const top = H.surf(new THREE.Vector3(0, 1, 0), 0);
    const ys = top.y - k * (top.y - H.C.y);
    const sec = H.section(ys);
    let prof, band = null, mat;
    if (st === 'palha') {
      prof = [[1.0, -0.004], [1.55, -0.022], [1.57, -0.008], [1.5, 0.004], [1.06, 0.012], [1.01, 0.03], [0.97, 0.15], [0.86, 0.19], [0.0001, 0.2]];
      mat = new THREE.MeshStandardMaterial({ color: '#e2c47a', roughness: 0.95, normalMap: sh.weave, normalScale: new THREE.Vector2(1.2, 1.2), side: THREE.DoubleSide });
      band = [[1.012, 0.03], [1.0, 0.065]];
    } else if (st === 'fedora') {
      prof = [[1.0, -0.004], [1.36, -0.012], [1.4, 0.012], [1.33, 0.004], [1.05, 0.008], [1.0, 0.03], [0.95, 0.15], [0.78, 0.19], [0.45, 0.17], [0.0001, 0.18]];
      mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.92, side: THREE.DoubleSide });
      band = [[1.012, 0.03], [0.995, 0.07]];
    } else if (st === 'balde') {
      prof = [[1.0, -0.004], [1.32, -0.075], [1.35, -0.07], [1.33, -0.058], [1.03, 0.0], [1.0, 0.03], [0.96, 0.17], [0.82, 0.205], [0.0001, 0.212]];
      mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.92, side: THREE.DoubleSide });
      band = null;
    } else {
      prof = [[1.0, -0.004], [1.25, -0.01], [1.3, 0.02], [1.2, 0.002], [1.02, 0.01], [1.0, 0.04], [1.03, 0.3], [1.06, 0.34], [0.0001, 0.345]];
      mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, side: THREE.DoubleSide });
      band = [[1.012, 0.04], [1.02, 0.1]];
    }
    const lat = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 48);
    const m = new THREE.Mesh(lat, mat);
    const wrap = new THREE.Group();
    wrap.position.set(0, ys, sec.cz);
    wrap.scale.set(sec.rx * 1.05, 1, sec.rz * 1.05);
    wrap.add(m);
    if (band) {
      const bcol = st === 'palha' ? '#3a2416' : st === 'fedora' ? '#1a1a1a' : '#a01f2a';
      wrap.add(new THREE.Mesh(new THREE.LatheGeometry(band.map(([r, y]) => new THREE.Vector2(r, y)), 48), new THREE.MeshStandardMaterial({ color: bcol, roughness: 0.6, side: THREE.DoubleSide })));
    }
    grp.add(wrap);
    const tmp = new THREE.Vector3();
    cov = (d) => smooth(ys - 0.03, ys + 0.01, H.surf(d, 0, tmp).y);
  }
  return { object: grp, cov };
}

// ---------------------------------------------------------------- óculos
const GS = 1.25; // óculos de boneco: lentes maiores
function lensOutline(style) {
  const pts = [];
  const N = 40;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    let x, y;
    if (style === 'redondo' || style === 'monoculo') { x = c * 0.054; y = s * 0.054; }
    else if (style === 'quadrado' || style === 'nerd') {
      const w = style === 'nerd' ? 0.066 : 0.062, h = style === 'nerd' ? 0.05 : 0.044, p = 6;
      x = Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * w; y = Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * h;
    } else if (style === 'escuro') {
      const w = 0.07, h = 0.036, p = 5;
      x = Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * w; y = Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * h - (s < 0 ? Math.abs(c) * 0.006 : 0);
    } else if (style === 'aviador') {
      x = c * 0.064; y = s >= 0 ? s * 0.04 : s * 0.056 * (1 + 0.3 * -c);
    } else if (style === 'gatinho') {
      x = c * 0.064; y = s * 0.042 + Math.max(0, c) * Math.max(0, s) * 0.035;
    } else { // coração
      const k = 0.0036;
      x = 16 * Math.pow(Math.sin(t), 3) * k; y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k + 0.008;
    }
    pts.push(new THREE.Vector2(x * GS, y * GS));
  }
  return pts;
}
function offsetOutline(pts, t) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
    // normal pra fora (contorno anti-horário)
    return new THREE.Vector2(p.x + (ty / l) * t, p.y - (tx / l) * t);
  });
}
export function buildGlasses(H, L) {
  const st = L.glasses;
  if (!st || st === 'nenhum') return null;
  const grp = new THREE.Group();
  const metal = ['redondo', 'aviador', 'monoculo'].includes(st);
  const frameMat = new THREE.MeshStandardMaterial({ color: L.glassesColor, roughness: metal ? 0.3 : 0.4, metalness: metal ? 0.85 : 0.05 });
  const dark = st === 'aviador' || st === 'escuro', pink = st === 'coracao';
  const lensMat = new THREE.MeshStandardMaterial({
    color: dark ? '#1a1a1a' : pink ? '#ff5aa0' : '#ffffff', roughness: 0.05, metalness: 0.2,
    transparent: true, opacity: dark ? 0.88 : pink ? 0.65 : 0.14, depthWrite: false
  });
  const thick = st === 'nerd' || st === 'escuro' ? 0.015 : st === 'coracao' || st === 'gatinho' ? 0.012 : 0.008;
  const outline = lensOutline(st);
  const sides = st === 'monoculo' ? [-1] : [-1, 1];
  const edges = {};
  for (const sx of sides) {
    const pts = outline.map(p => new THREE.Vector2(p.x * sx, p.y));
    if (sx < 0) pts.reverse();
    const outer = offsetOutline(pts, thick);
    const shape = new THREE.Shape(outer);
    shape.holes.push(new THREE.Path(pts));
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false, curveSegments: 4 }), frameMat);
    const lens = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), lensMat);
    lens.position.z = 0.004;
    lens.renderOrder = 2;
    const E = H.eye(sx);
    const lg = new THREE.Group();
    lg.position.set(E.x, E.y + 0.004, E.z + 0.03);
    lg.rotation.y = sx * 0.28;
    lg.add(frame, lens);
    grp.add(lg);
    lg.updateMatrix();
    const xs = outer.map(p => p.x);
    const inner = new THREE.Vector3(sx > 0 ? Math.min(...xs) : Math.max(...xs), 0.008, 0.004).applyMatrix4(lg.matrix);
    const out = new THREE.Vector3(sx > 0 ? Math.max(...xs) : Math.min(...xs), 0.012, 0.004).applyMatrix4(lg.matrix);
    edges[sx] = { inner, out, E };
  }
  const tube = (pts, r) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 6, false), frameMat);
  if (sides.length === 2) {
    const a = edges[1].inner, b = edges[-1].inner;
    const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.012, 0.012));
    grp.add(tube([a, mid, b], 0.0045));
  }
  // hastes pelas laterais da cabeça
  for (const sx of sides) {
    const o = edges[sx].out;
    const sec = H.section(o.y);
    const pts = [o.clone()];
    const a0 = Math.atan2(o.x, o.z - sec.cz);
    for (let k = 1; k <= 6; k++) {
      const a = lerp(a0, sx * Math.PI * 0.62, k / 6);
      const r = 1 / Math.hypot(Math.sin(a) / sec.rx, Math.cos(a) / sec.rz) + 0.012 * (1 - k / 7);
      pts.push(new THREE.Vector3(Math.sin(a) * r, o.y + 0.005 * k, sec.cz + Math.cos(a) * r));
    }
    grp.add(tube(pts, 0.0045));
  }
  if (st === 'monoculo') {
    const e = edges[-1];
    const p0 = e.E.clone().add(new THREE.Vector3(-0.03, -0.05, 0.03));
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p0.clone().add(new THREE.Vector3(-0.03, -0.1, 0.02)), p0.clone().add(new THREE.Vector3(-0.08, -0.18, -0.04))]), 16, 0.0025, 5), new THREE.MeshStandardMaterial({ color: '#d8a93a', metalness: 1, roughness: 0.3 })));
  }
  return grp;
}

// ---------------------------------------------------------------- acessórios
const hairOut = (L) => ({ black: 0.19, cacheado: 0.08, cacheadoLongo: 0.08, dread: 0.05, moicano: 0.03, topete: 0.05, franja: 0.05, curto: 0.06, ondulado: 0.05, careca: 0.01, raspado: 0.015 }[L.hair] ?? 0.04);
export function buildAccessory(H, T, L) {
  const st = L.acc;
  if (!st || st === 'nenhum') return null;
  const grp = new THREE.Group();
  const ny = T.neckY;
  const zTop = T.frontZ(ny - 0.03);
  if (st === 'corrente' || st === 'perolas' || st === 'crucifixo') {
    const tilt = 0.55;
    const ring = new THREE.Group();
    ring.position.set(0, ny - 0.01, 0);
    ring.rotation.x = tilt;
    const R1 = T.width(ny - 0.01) + 0.012, R2 = (T.frontZ(ny - 0.09) + 0.014) / Math.cos(tilt);
    if (st === 'corrente' || st === 'crucifixo') {
      const thin = st === 'crucifixo';
      const gold = new THREE.MeshStandardMaterial({ color: thin ? '#d9d9d9' : '#e0b040', metalness: 1, roughness: 0.28 });
      const tor = new THREE.Mesh(new THREE.TorusGeometry(1, thin ? 0.02 : 0.05, 8, 64), gold);
      tor.rotation.x = Math.PI / 2; tor.scale.set(R1, R1, R1);
      const sq = new THREE.Group(); sq.scale.set(1, 1, R2 / R1); sq.add(tor);
      ring.add(sq);
      if (thin) {
        const cross = new THREE.Group();
        const a = new THREE.Mesh(roundedBox(0.012, 0.06, 0.008, 0.003), gold), b = new THREE.Mesh(roundedBox(0.038, 0.012, 0.008, 0.003), gold);
        b.position.y = 0.012; cross.add(a, b);
        cross.position.set(0, -0.035, R2 + 0.002); cross.rotation.x = -tilt;
        ring.add(cross);
      } else {
        const med = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 20), gold);
        med.position.set(0, -0.032, R2 + 0.004); med.rotation.x = Math.PI / 2 - tilt;
        ring.add(med);
      }
    } else {
      const pearl = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.2, metalness: 0.1 });
      const geos = [];
      for (let i = 0; i < 34; i++) {
        const a = i / 34 * Math.PI * 2;
        const g = new THREE.SphereGeometry(0.014, 10, 8);
        g.translate(Math.sin(a) * R1, 0, Math.cos(a) * R2);
        geos.push(g);
      }
      ring.add(new THREE.Mesh(mergeGeometries(geos), pearl));
      geos.forEach(g => g.dispose());
    }
    grp.add(ring);
  } else if (st === 'gravata' || st === 'borboleta') {
    const mat = new THREE.MeshStandardMaterial({ color: L.accColor, roughness: 0.55 });
    const kz = zTop + 0.012;
    const knot = new THREE.Mesh(roundedBox(0.04, 0.034, 0.03, 0.01), mat);
    knot.position.set(0, ny - 0.02, kz);
    grp.add(knot);
    if (st === 'gravata') {
      const s = new THREE.Shape();
      s.moveTo(-0.017, 0); s.lineTo(0.017, 0); s.lineTo(0.036, -0.17); s.lineTo(0, -0.215); s.lineTo(-0.036, -0.17); s.closePath();
      const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: false }), mat);
      const zb = T.frontZ(ny - 0.25);
      const ang = Math.atan2(zb - zTop, 0.2);
      const piv = new THREE.Group();
      piv.position.set(0, ny - 0.035, kz - 0.008);
      piv.rotation.x = -ang;
      piv.add(blade);
      grp.add(piv);
    } else {
      for (const sx of [-1, 1]) {
        const s = new THREE.Shape();
        s.moveTo(0, 0); s.lineTo(sx * 0.065, 0.035); s.lineTo(sx * 0.07, -0.035); s.closePath();
        const w = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), mat);
        w.position.set(0, ny - 0.02, kz - 0.01);
        grp.add(w);
      }
    }
  } else if (st === 'cachecol') {
    const mat = new THREE.MeshStandardMaterial({ color: L.accColor, roughness: 0.95, normalMap: S().knit, normalScale: new THREE.Vector2(1.4, 1.4) });
    const tor = new THREE.Mesh(new THREE.TorusGeometry(1, 0.3, 12, 40), mat);
    const k = T.neckRX * 1.08;
    tor.rotation.x = Math.PI / 2;
    const sq = new THREE.Group(); sq.position.set(0, ny - 0.005, 0); sq.scale.set(k, k, T.neckRZ * 1.12); sq.add(tor);
    grp.add(sq);
    const tail = new THREE.Mesh(roundedBox(0.075, 0.24, 0.03, 0.012), mat);
    tail.position.set(T.neckRX * 0.45, ny - 0.13, T.frontZ(ny - 0.13) + 0.03); tail.rotation.set(-0.15, 0, 0.12);
    grp.add(tail);
  } else if (st === 'fone') {
    const band = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.4, metalness: 0.3 });
    const cup = new THREE.MeshStandardMaterial({ color: L.accColor, roughness: 0.35, metalness: 0.2 });
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const a = lerp(-1.32, 1.32, k / 12);
      pts.push(H.surf(new THREE.Vector3(Math.sin(a), Math.cos(a), -0.06).normalize(), hairOut(L)));
    }
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.013, 8), band));
    for (const sx of [-1, 1]) {
      const p = H.surf(new THREE.Vector3(sx, 0.02, -0.05).normalize(), hairOut(L) - 0.01);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 28), cup);
      c.position.copy(p); c.rotation.z = Math.PI / 2;
      grp.add(c);
      const cush = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 24), band);
      cush.position.copy(p).add(new THREE.Vector3(-sx * 0.025, 0, 0)); cush.rotation.y = Math.PI / 2;
      grp.add(cush);
    }
    return { object: grp, onHead: true };
  } else if (st === 'bolsa') { // bolsinha transversal
    const strapMat = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.6 });
    const tilt = 0.62;
    const tor = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 64), strapMat);
    tor.rotation.x = Math.PI / 2;
    const sq = new THREE.Group(); sq.position.set(0, -0.02, 0); sq.rotation.z = tilt;
    sq.scale.set((T.width(0) + 0.012) / Math.cos(tilt), 1, T.frontZ(-0.05) + 0.016);
    sq.add(tor); grp.add(sq);
    const bagMat = new THREE.MeshStandardMaterial({ color: L.accColor, roughness: 0.5 });
    const bag = new THREE.Group();
    const body = new THREE.Mesh(roundedBox(0.13, 0.1, 0.05, 0.02), bagMat);
    const flap = new THREE.Mesh(roundedBox(0.134, 0.05, 0.054, 0.016), new THREE.MeshStandardMaterial({ color: new THREE.Color(L.accColor).multiplyScalar(0.8), roughness: 0.5 }));
    flap.position.y = 0.03;
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), new THREE.MeshStandardMaterial({ color: '#d8a93a', metalness: 1, roughness: 0.3 }));
    clasp.position.set(0, 0.008, 0.028);
    bag.add(body, flap, clasp);
    const bx = -T.width(-0.17) * 0.78;
    bag.position.set(bx, -0.19, T.frontZ(-0.19) * 0.55 + 0.03); bag.rotation.y = -0.7;
    grp.add(bag);
  }
  return { object: grp, onHead: false };
}

// golas e capuz que acompanham a parte de cima
export function buildTopExtras(T, L) {
  const st = L.top;
  const rx = T.neckRX, rz = T.neckRZ, ny = T.neckY;
  if (st === 'avental') return null; // o avental é peça do corpo (avatar.js)
  const ring = (tube, color, y = 0, k = 1.04) => {
    const tor = new THREE.Mesh(new THREE.TorusGeometry(1, tube, 8, 40), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    tor.rotation.x = Math.PI / 2;
    const g = new THREE.Group(); g.position.set(0, ny + y, 0); g.scale.set(rx * k, rx * k, rz * k); g.add(tor);
    return g;
  };
  if (st === 'social') {
    const grp = new THREE.Group();
    grp.add(ring(0.12, L.topColor, 0.005));
    const mat = new THREE.MeshStandardMaterial({ color: L.topColor, roughness: 0.8, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const s = new THREE.Shape();
      s.moveTo(0, 0); s.lineTo(sx * 0.07, 0.01); s.lineTo(sx * 0.02, -0.06); s.closePath();
      const f = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
      f.position.set(sx * 0.006, ny, rz + 0.006); f.rotation.x = -0.35;
      grp.add(f);
    }
    return grp;
  }
  if (st === 'time') return ring(0.09, L.topColor2, 0.0);
  if (st === 'jaqueta') return ring(0.2, L.topColor, 0.01, 1.1);
  if (st === 'moletom') {
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: L.topColor, roughness: 0.92, normalMap: S().knit, normalScale: new THREE.Vector2(0.8, 0.8) });
    const hood = new THREE.Mesh(new THREE.TorusGeometry(1, 0.42, 10, 24, Math.PI * 1.2), mat);
    hood.rotation.x = Math.PI / 2; hood.rotation.z = Math.PI * 0.9;
    const g = new THREE.Group(); g.position.set(0, ny + 0.02, -0.01); g.scale.set(rx * 1.25, rx * 1.25, rz * 1.4); g.add(hood);
    grp.add(g);
    const cord = new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.6 });
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), cord);
      c.position.set(sx * 0.035, ny - 0.08, T.frontZ(ny - 0.08) + 0.006);
      grp.add(c);
    }
    return grp;
  }
  return null;
}

// ---------------------------------------------------------------- brincos
export function buildEarrings(H, L) {
  const st = L.earrings;
  if (!st || st === 'nenhum') return null;
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: L.earColor || '#d8a93a', metalness: st === 'perola' ? 0.1 : 1, roughness: st === 'perola' ? 0.2 : 0.25 });
  if (st === 'perola') mat.color.set('#f4efe6');
  for (const sx of [-1, 1]) {
    const p = H.surf(new THREE.Vector3(sx, -0.22, -0.02).normalize(), 0.004);
    if (st === 'argola') {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 28), mat);
      t.position.copy(p).add(new THREE.Vector3(sx * 0.006, -0.034, 0)); t.rotation.y = Math.PI / 2;
      grp.add(t);
    } else {
      const b = new THREE.Mesh(new THREE.SphereGeometry(st === 'perola' ? 0.016 : 0.012, 12, 10), mat);
      b.position.copy(p).add(new THREE.Vector3(sx * 0.008, -0.01, 0));
      grp.add(b);
    }
  }
  return grp;
}
