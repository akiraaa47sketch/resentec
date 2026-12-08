// Avatar: o corpo de assets/models/base.glb com esqueleto gerado na hora (o modelo vem sem rig),
// roupas pintadas no shader (por região da textura + posição no corpo), rosto desenhado e
// cabelo/chapéu/óculos/acessórios montados em volta da cabeça.
// Frente = +z local. Pés no chão (y = 0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { DEFAULT_LOOK } from './avatarOptions.js';
import { drawFace } from './avatarFace.js';
import { buildHair, buildHat, buildGlasses, buildAccessory, buildTopExtras, disposeTree } from './avatarParts.js';

export const HEIGHT = 1.65;              // altura do boneco em pé (escala média)
export const U = HEIGHT / 0.981;         // unidade do modelo -> metro
const Y0 = 0.4905;                       // o modelo vai de y=-0.49 a 0.49
const mv = (x, y, z = 0) => new THREE.Vector3(x * U, (y + Y0) * U, z * U);

// ossos: nome, pai, junta, ponta (pra medir distância), raio — tudo em unidades do modelo
// L = +x (esquerda do boneco, que olha pra +z)
const BONE_DEFS = [];
function bone(name, parent, j, tip, r, side = 0) { BONE_DEFS.push({ name, parent, j, tip, r, side }); }
bone('hips', null, [0, -0.17], [0, -0.115], 0.075);
bone('spine', 'hips', [0, -0.115], [0, -0.05], 0.08);
bone('chest', 'spine', [0, -0.05], [0, 0.03], 0.075);
bone('head', 'chest', [0, 0.035], [0, 0.3], 0.2);
for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
  bone('uArm' + n, 'chest', [0.058 * s, -0.008], [0.108 * s, -0.088], 0.03, s);
  bone('fArm' + n, 'uArm' + n, [0.108 * s, -0.088], [0.15 * s, -0.168], 0.028, s);
  bone('hand' + n, 'fArm' + n, [0.15 * s, -0.168], [0.168 * s, -0.27], 0.045, s);
}
for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
  bone('thigh' + n, 'hips', [0.047 * s, -0.18], [0.047 * s, -0.3], 0.045, s);
  bone('shin' + n, 'thigh' + n, [0.047 * s, -0.3], [0.047 * s, -0.41], 0.04, s);
  bone('foot' + n, 'shin' + n, [0.047 * s, -0.41], [0.047 * s, -0.485, 0.03], 0.05, s);
}
const BI = Object.fromEntries(BONE_DEFS.map((b, i) => [b.name, i]));

let BASE = null, loading = null;
export function avatarBase() { return BASE; }
export function loadAvatarBase(url = 'assets/models/base.glb') {
  if (BASE) return Promise.resolve(BASE);
  if (!loading) loading = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then(processBase);
  return loading;
}

// ---------------------------------------------------------------- preparo do modelo (uma vez)
const s2l = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
function segDist(px, py, pz, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = (b[2] || 0) - (a[2] || 0);
  const apx = px - a[0], apy = py - a[1], apz = pz - (a[2] || 0);
  const l2 = abx * abx + aby * aby + abz * abz;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / l2));
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return [Math.sqrt(dx * dx + dy * dy + dz * dz), t];
}

function processBase(gltf) {
  let src = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
  const g0 = src.geometry.clone();
  g0.applyMatrix4(src.matrixWorld);
  const mat0 = src.material;
  const n = g0.attributes.position.count;
  const P0 = g0.attributes.position, N0 = g0.attributes.normal, T0 = g0.attributes.uv;

  // modelo original olha pra +x: gira pra frente = +z e põe os pés no chão
  const M = new Float32Array(n * 3), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = P0.getX(i), y = P0.getY(i), z = P0.getZ(i);
    M[i * 3] = -z; M[i * 3 + 1] = y; M[i * 3 + 2] = x;
    pos[i * 3] = -z * U; pos[i * 3 + 1] = (y + Y0) * U; pos[i * 3 + 2] = x * U;
    nor[i * 3] = -N0.getZ(i); nor[i * 3 + 1] = N0.getY(i); nor[i * 3 + 2] = N0.getX(i);
    uv[i * 2] = T0.getX(i); uv[i * 2 + 1] = T0.getY(i);
  }

  // vértices repetidos nas emendas de UV: mesma posição = mesmo vértice pra normal e pesos
  const canon = new Int32Array(n);
  {
    const keyMap = new Map();
    for (let i = 0; i < n; i++) {
      const k = Math.round(M[i * 3] * 2e4) + '_' + Math.round(M[i * 3 + 1] * 2e4) + '_' + Math.round(M[i * 3 + 2] * 2e4);
      if (!keyMap.has(k)) keyMap.set(k, i);
      canon[i] = keyMap.get(k);
    }
    const acc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const c = canon[i]; acc[c * 3] += nor[i * 3]; acc[c * 3 + 1] += nor[i * 3 + 1]; acc[c * 3 + 2] += nor[i * 3 + 2]; }
    for (let i = 0; i < n; i++) {
      const c = canon[i]; const l = Math.hypot(acc[c * 3], acc[c * 3 + 1], acc[c * 3 + 2]) || 1;
      nor[i * 3] = acc[c * 3] / l; nor[i * 3 + 1] = acc[c * 3 + 1] / l; nor[i * 3 + 2] = acc[c * 3 + 2] / l;
    }
  }
  // normais suavizadas (pelo vértice soldado)
  const smoothNormals = (sel, iters) => {
    const idx = g0.index.array;
    const acc = new Float32Array(n * 3);
    for (let it = 0; it < iters; it++) {
      acc.fill(0);
      for (let t = 0; t < idx.length; t += 3) {
        const a = canon[idx[t]], b = canon[idx[t + 1]], c = canon[idx[t + 2]];
        for (const [v, w1, w2] of [[a, b, c], [b, c, a], [c, a, b]]) {
          acc[v * 3] += nor[w1 * 3] + nor[w2 * 3]; acc[v * 3 + 1] += nor[w1 * 3 + 1] + nor[w2 * 3 + 1]; acc[v * 3 + 2] += nor[w1 * 3 + 2] + nor[w2 * 3 + 2];
        }
      }
      for (let i = 0; i < n; i++) {
        if (canon[i] !== i || !sel(i)) continue;
        let x = nor[i * 3] * 2 + acc[i * 3], y = nor[i * 3 + 1] * 2 + acc[i * 3 + 1], z = nor[i * 3 + 2] * 2 + acc[i * 3 + 2];
        const l = Math.hypot(x, y, z) || 1;
        nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l;
      }
      for (let i = 0; i < n; i++) { const c = canon[i]; if (c !== i) { nor[i * 3] = nor[c * 3]; nor[i * 3 + 1] = nor[c * 3 + 1]; nor[i * 3 + 2] = nor[c * 3 + 2]; } }
    }
  };

  // regiões pela cor da textura: pele (amarelo), camisa (vermelho), calça/sapato (escuro)
  const img = mat0.map.image;
  const TW = 512;
  const cv = document.createElement('canvas'); cv.width = cv.height = TW;
  const cg = cv.getContext('2d', { willReadFrequently: true });
  cg.drawImage(img, 0, 0, TW, TW);
  const px = cg.getImageData(0, 0, TW, TW);
  const cls = new Uint8Array(TW * TW);
  const lumSum = [0, 0, 0], lumN = [0, 0, 0];
  for (let k = 0; k < TW * TW; k++) {
    const r = px.data[k * 4], g = px.data[k * 4 + 1], b = px.data[k * 4 + 2];
    const c = r > 150 && g > 115 ? 0 : (r > 110 && g < 95 ? 1 : 2);
    cls[k] = c;
    lumSum[c] += 0.2126 * s2l(r) + 0.7152 * s2l(g) + 0.0722 * s2l(b); lumN[c]++;
  }
  const lum = lumSum.map((s, i) => s / Math.max(1, lumN[i]));
  const out = cg.createImageData(TW, TW);
  for (let k = 0; k < TW * TW; k++) {
    const c = cls[k];
    out.data[k * 4] = c === 1 ? 255 : 0; out.data[k * 4 + 1] = c === 2 ? 255 : 0; out.data[k * 4 + 2] = c === 0 ? 255 : 0; out.data[k * 4 + 3] = 255;
  }
  cg.putImageData(out, 0, 0);
  const mc = document.createElement('canvas'); mc.width = mc.height = TW;
  const mg = mc.getContext('2d');
  mg.filter = 'blur(1.2px)'; mg.drawImage(cv, 0, 0); mg.filter = 'none';
  const mask = new THREE.CanvasTexture(mc);
  mask.flipY = false; mask.colorSpace = THREE.NoColorSpace;

  const vcls = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const u = uv[i * 2], v = uv[i * 2 + 1];
    const cx = Math.min(TW - 1, Math.max(0, Math.floor(u * TW))), cy = Math.min(TW - 1, Math.max(0, Math.floor(v * TW)));
    const votes = [0, 0, 0];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = Math.min(TW - 1, Math.max(0, cx + dx)), yy = Math.min(TW - 1, Math.max(0, cy + dy));
      votes[cls[yy * TW + xx]]++;
    }
    vcls[i] = votes[0] >= votes[1] && votes[0] >= votes[2] ? 0 : votes[1] >= votes[2] ? 1 : 2;
  }

  smoothNormals((i) => vcls[i] === 0 && M[i * 3 + 1] > 0.06, 8);
  smoothNormals((i) => true, 1);

  // pesos do esqueleto: "sonda" pra dentro pela normal; o osso cujo eixo a sonda acerta ganha
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  const part = new Float32Array(n * 2);
  const morph = new Float32Array(n * 3);
  const SHIRT = ['hips', 'spine', 'chest', 'uArmL', 'fArmL', 'handL', 'uArmR', 'fArmR', 'handR'].map(k => BI[k]);
  const DARK = ['hips', 'spine', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'].map(k => BI[k]);
  const TAU = 0.008;
  const W = new Float32Array(BONE_DEFS.length);
  for (let i = 0; i < n; i++) {
    const cI = canon[i];
    if (cI !== i) { // vértice repetido: copia do soldado (sem rachar na emenda)
      for (let j = 0; j < 4; j++) { skinIndex[i * 4 + j] = skinIndex[cI * 4 + j]; skinWeight[i * 4 + j] = skinWeight[cI * 4 + j]; }
      part[i * 2] = part[cI * 2]; part[i * 2 + 1] = part[cI * 2 + 1];
      morph[i * 3] = morph[cI * 3]; morph[i * 3 + 1] = morph[cI * 3 + 1]; morph[i * 3 + 2] = morph[cI * 3 + 2];
      continue;
    }
    const x = M[i * 3], y = M[i * 3 + 1], z = M[i * 3 + 2];
    const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
    W.fill(0);
    const c = vcls[i];
    if (c === 0 && y > 0.02) { // cabeça (rígida), com emenda curtinha no pescoço
      const k = Math.max(0, Math.min(1, (y - 0.02) / 0.025));
      W[BI.head] = k; W[BI.chest] = 1 - k;
    } else {
      let cand;
      if (c === 0) { const s = x >= 0 ? 'L' : 'R'; cand = [BI['fArm' + s], BI['hand' + s]]; }
      else cand = c === 1 ? SHIRT : DARK;
      let emin = Infinity;
      const es = [];
      for (const b of cand) {
        const d = BONE_DEFS[b];
        if (d.side && x * d.side < -0.003) continue;
        const [e] = segDist(x - nx * d.r, y - ny * d.r, z - nz * d.r, d.j, d.tip);
        es.push([b, e]); if (e < emin) emin = e;
      }
      for (const [b, e] of es) W[b] = Math.exp(-(e - emin) / TAU);
    }
    // 4 maiores
    const idx = [...W.keys()].filter(k => W[k] > 1e-4).sort((a, b) => W[b] - W[a]).slice(0, 4);
    let sum = 0; for (const k of idx) sum += W[k];
    for (let j = 0; j < 4; j++) {
      const k = idx[j];
      skinIndex[i * 4 + j] = k === undefined ? 0 : k;
      skinWeight[i * 4 + j] = k === undefined ? 0 : W[k] / sum;
    }
    // posição ao longo do braço (0 ombro, .5 cotovelo, 1 pulso) e da perna (0 quadril, 1 tornozelo, >1 pé)
    const sideN = x >= 0 ? 'L' : 'R';
    const armW = (W[BI['uArm' + sideN]] + W[BI['fArm' + sideN]] + W[BI['hand' + sideN]]) / sum;
    const legW = (W[BI['thigh' + sideN]] + W[BI['shin' + sideN]] + W[BI['foot' + sideN]]) / sum;
    const chainT = (names, scale) => {
      let best = Infinity, tt = 0;
      names.forEach((nm, si) => {
        const d = BONE_DEFS[BI[nm + sideN]];
        const [e, t] = segDist(x, y, z, d.j, d.tip);
        if (e < best) { best = e; tt = (si + t) * scale; }
      });
      return tt;
    };
    if (c !== 2 && armW > 0.5) part[i * 2] = Math.max(0.001, chainT(['uArm', 'fArm', 'hand'], 0.5));
    if (c === 2 && legW > 0.5) part[i * 2 + 1] = Math.max(0.001, chainT(['thigh', 'shin', 'foot'], 0.5));
    // corpo "fortinho" (morph): barriga e tronco pra fora, braços e pernas mais grossos
    if (c !== 0 || y < 0.02) {
      const wT = (W[BI.hips] + W[BI.spine] + W[BI.chest]) / sum;
      const bump = Math.max(0, 1 - ((y + 0.1) / 0.115) ** 2);
      const hl = Math.hypot(x, z) || 1;
      const dx = x / hl, dz = z / hl;
      const amt = 0.03 * bump * wT * (1 + 0.9 * Math.max(0, dz));
      const limb = c === 0 ? 0.006 : (armW * 0.008 + legW * (part[i * 2 + 1] < 0.5 ? 0.012 : 0.006));
      morph[i * 3] = (dx * amt + nx * limb) * U;
      morph[i * 3 + 1] = (ny * limb) * U;
      morph[i * 3 + 2] = (dz * amt + nz * limb) * U;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geo.setAttribute('aPart', new THREE.BufferAttribute(part, 2));
  geo.morphAttributes.position = [new THREE.BufferAttribute(morph, 3)];
  geo.morphTargetsRelative = true;
  geo.setIndex(g0.index.clone());
  geo.computeBoundingSphere();

  const joints = BONE_DEFS.map(d => mv(d.j[0], d.j[1], d.j[2] || 0));
  const HJ = joints[BI.head], CJ = joints[BI.chest];

  // ---------------------------------------------------------------- medidas da cabeça (local do osso da cabeça)
  const head = [];
  for (let i = 0; i < n; i++) if (vcls[i] === 0 && M[i * 3 + 1] > 0.045) head.push(i);
  const bb = new THREE.Box3();
  const tv = new THREE.Vector3();
  for (const i of head) bb.expandByPoint(tv.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(HJ));
  const C = bb.getCenter(new THREE.Vector3());
  const NA = 48, NP = 24;
  const grid = new Float32Array(NA * NP), cnt = new Uint16Array(NA * NP);
  for (const i of head) {
    tv.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(HJ).sub(C);
    const r = tv.length();
    const a = Math.atan2(tv.x, tv.z), p = Math.acos(Math.max(-1, Math.min(1, tv.y / r)));
    const ia = Math.min(NA - 1, Math.floor((a + Math.PI) / (2 * Math.PI) * NA)), ip = Math.min(NP - 1, Math.floor(p / Math.PI * NP));
    const k = ip * NA + ia;
    grid[k] = Math.max(grid[k], r); cnt[k]++;
  }
  for (let it = 0; it < 30; it++) { // preenche buracos (pescoço) com a média dos vizinhos
    let holes = 0;
    for (let ip = 0; ip < NP; ip++) for (let ia = 0; ia < NA; ia++) {
      const k = ip * NA + ia;
      if (cnt[k]) continue;
      let s = 0, m = 0;
      for (const [da, dp] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const pa = (ia + da + NA) % NA, pp = ip + dp;
        if (pp < 0 || pp >= NP) continue;
        const kk = pp * NA + pa;
        if (cnt[kk]) { s += grid[kk]; m++; }
      }
      if (m) { grid[k] = s / m; cnt[k] = 1; } else holes++;
    }
    if (!holes) break;
  }
  const R = (d) => {
    const a = Math.atan2(d.x, d.z), p = Math.acos(Math.max(-1, Math.min(1, d.y)));
    const fa = (a + Math.PI) / (2 * Math.PI) * NA - 0.5, fp = Math.max(0, Math.min(NP - 1, p / Math.PI * NP - 0.5));
    const a0 = Math.floor(fa), p0 = Math.floor(fp), ta = fa - a0, tp = fp - p0;
    const A0 = (a0 + NA) % NA, A1 = (a0 + 1 + NA) % NA, P1 = Math.min(NP - 1, p0 + 1);
    const g = (pp, aa) => grid[pp * NA + aa];
    return (g(p0, A0) * (1 - ta) + g(p0, A1) * ta) * (1 - tp) + (g(P1, A0) * (1 - ta) + g(P1, A1) * ta) * tp;
  };
  // fatias horizontais da cabeça (meia-largura, frente, trás)
  const NS = 40;
  const yMin = bb.min.y, yMax = bb.max.y;
  const sec = Array.from({ length: NS }, () => ({ rx: 0, zf: -1, zb: 1 }));
  for (const i of head) {
    tv.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(HJ);
    const k = Math.min(NS - 1, Math.max(0, Math.floor((tv.y - yMin) / (yMax - yMin) * NS)));
    const s = sec[k];
    s.rx = Math.max(s.rx, Math.abs(tv.x)); s.zf = Math.max(s.zf, tv.z); s.zb = Math.min(s.zb, tv.z);
  }
  const section = (y) => {
    const k = Math.min(NS - 1, Math.max(0, Math.floor((y - yMin) / (yMax - yMin) * NS)));
    const s = sec[k];
    return { rx: s.rx, rz: (s.zf - s.zb) / 2, cz: (s.zf + s.zb) / 2, zf: s.zf };
  };
  // profundidade da frente do rosto (pra óculos)
  const FG = 32, front = new Float32Array(FG * FG).fill(-1);
  const fx0 = bb.min.x, fx1 = bb.max.x;
  for (const i of head) {
    if (nor[i * 3 + 2] < 0) continue;
    tv.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(HJ);
    const ix = Math.min(FG - 1, Math.floor((tv.x - fx0) / (fx1 - fx0) * FG)), iy = Math.min(FG - 1, Math.floor((tv.y - yMin) / (yMax - yMin) * FG));
    front[iy * FG + ix] = Math.max(front[iy * FG + ix], tv.z);
  }
  const frontZ = (x, y) => {
    const ix = Math.min(FG - 1, Math.max(0, Math.floor((x - fx0) / (fx1 - fx0) * FG))), iy = Math.min(FG - 1, Math.max(0, Math.floor((y - yMin) / (yMax - yMin) * FG)));
    let best = front[iy * FG + ix];
    if (best < 0) for (let r = 1; r < 4 && best < 0; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = ix + dx, yy = iy + dy;
      if (xx < 0 || yy < 0 || xx >= FG || yy >= FG) continue;
      best = Math.max(best, front[yy * FG + xx]);
    }
    return best;
  };

  // placa do rosto: triângulos da frente da cabeça, um tiquinho pra fora, UV planar
  const fIdx = [];
  const idxArr = g0.index.array;
  const okFace = (i) => vcls[i] === 0 && M[i * 3 + 1] > 0.05 && nor[i * 3 + 2] > 0.05 && Math.abs(M[i * 3]) < 0.19;
  const remap = new Map(), fPos = [], fNor = [], fUv = [];
  for (let t = 0; t < idxArr.length; t += 3) {
    const a = idxArr[t], b = idxArr[t + 1], c2 = idxArr[t + 2];
    if (!okFace(a) || !okFace(b) || !okFace(c2)) continue;
    for (const v of [a, b, c2]) {
      if (!remap.has(v)) {
        remap.set(v, fPos.length / 3);
        const o = 0.0025;
        fPos.push(pos[v * 3] + nor[v * 3] * o - HJ.x, pos[v * 3 + 1] + nor[v * 3 + 1] * o - HJ.y, pos[v * 3 + 2] + nor[v * 3 + 2] * o - HJ.z);
        fNor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
        fUv.push(0.5 + M[v * 3] / 0.38, 0.5 + (M[v * 3 + 1] - 0.25) / 0.38);
      }
      fIdx.push(remap.get(v));
    }
  }
  const faceGeo = new THREE.BufferGeometry();
  faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  faceGeo.setAttribute('normal', new THREE.Float32BufferAttribute(fNor, 3));
  faceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  faceGeo.setIndex(fIdx);

  // tronco: frente no meio (gravata) e o pescoço (corrente, gola)
  const TB = 30, tFront = new Float32Array(TB).fill(0);
  let nRX = 0, nRZ = 0;
  for (let i = 0; i < n; i++) {
    if (vcls[i] !== 1) continue;
    const x = M[i * 3], y = M[i * 3 + 1], z = M[i * 3 + 2];
    if (Math.abs(x) < 0.015 && z > 0 && y > -0.2 && y < 0.04) {
      const k = Math.min(TB - 1, Math.floor((y + 0.2) / 0.24 * TB));
      tFront[k] = Math.max(tFront[k], z * U);
    }
    if (y > 0.0 && y < 0.03) { nRX = Math.max(nRX, Math.abs(x) * U); nRZ = Math.max(nRZ, Math.abs(z) * U); }
  }
  const torsoFrontZ = (yModel) => {
    const k = Math.min(TB - 1, Math.max(0, Math.floor((yModel + 0.2) / 0.24 * TB)));
    return tFront[k] || 0.05 * U;
  };

  const headTables = {
    C, R, section, frontZ, yMin, yMax, HJ,
    surf: (d, off = 0, out = new THREE.Vector3()) => out.copy(d).multiplyScalar(R(d) + off).add(C),
    eye: (sx) => { // centro do olho (local da cabeça)
      const x = sx * 0.068 * U, y = (0.262 + Y0) * U - HJ.y;
      return new THREE.Vector3(x, y, frontZ(x, y));
    },
    my: (yModel) => (yModel + Y0) * U - HJ.y
  };
  const torso = {
    CJ, neckY: (0.025 + Y0) * U - CJ.y, neckRX: nRX * 0.98, neckRZ: nRZ,
    frontZ: (yModel) => torsoFrontZ(yModel), my: (yModel) => (yModel + Y0) * U - CJ.y
  };

  const map = mat0.map; map.colorSpace = THREE.SRGBColorSpace;
  BASE = {
    geometry: geo, map, normalMap: mat0.normalMap || null, mask, lum, joints, faceGeo, head: headTables, torso,
    hipY: joints[BI.hips].y
  };
  return BASE;
}

// ---------------------------------------------------------------- material do corpo (roupa no shader)
const TOP_STYLE = { camiseta: 0, regata: 1, mangaLonga: 2, social: 3, time: 4, jaqueta: 5, moletom: 6, avental: 7 };
const PATTERN = { liso: 0, listrado: 1, xadrez: 2, floral: 3, bolinhas: 4, camuflado: 5 };
const BOTTOM = { calca: 0, jeans: 1, bermuda: 2, short: 3 };

const BODY_VERT_HEAD = /* glsl */`
attribute vec2 aPart;
varying vec2 vPart;
varying vec3 vObj;
`;
const BODY_FRAG_HEAD = /* glsl */`
uniform sampler2D uMask;
uniform vec3 uSkin, uTop, uTop2, uBot, uShoe, uLum;
uniform float uTopStyle, uPattern, uBotStyle, uHipY;
varying vec2 vPart;
varying vec3 vObj;
float aHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float aNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(aHash(i), aHash(i + vec3(1,0,0)), f.x), mix(aHash(i + vec3(0,1,0)), aHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(aHash(i + vec3(0,0,1)), aHash(i + vec3(1,0,1)), f.x), mix(aHash(i + vec3(0,1,1)), aHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 topPattern(vec3 p) {
  vec3 a = uTop, b = uTop2;
  if (uPattern < 0.5) return a;
  if (uPattern < 1.5) return fract(p.y * 16.0) < 0.5 ? a : b;
  if (uPattern < 2.5) {
    float h = fract(p.y * 9.0), v = fract((p.x + p.z * 0.8) * 9.0);
    vec3 c = a;
    if (h < 0.3) c = mix(c, b, 0.6);
    if (v < 0.3) c = mix(c, b, 0.6);
    if (abs(h - 0.65) < 0.035 || abs(v - 0.65) < 0.035) c *= 0.55;
    return c;
  }
  if (uPattern < 3.5) {
    vec3 q = p * 20.0, i = floor(q), f = fract(q) - 0.5;
    vec3 o = vec3(aHash(i), aHash(i + 7.1), aHash(i + 3.3)) - 0.5;
    vec3 dv = f - o * 0.4;
    float d = length(dv);
    float ang = atan(dv.y, dv.x + dv.z);
    float petal = 0.27 + 0.1 * cos(ang * 5.0);
    if (aHash(i + 1.7) < 0.3) return a;
    if (d < 0.1) return vec3(0.95, 0.78, 0.2);
    return d < petal ? b : a;
  }
  if (uPattern < 4.5) { vec3 f = fract(p * 24.0) - 0.5; return length(f) < 0.3 ? b : a; }
  float n1 = aNoise(p * 13.0) + 0.5 * aNoise(p * 27.0);
  return n1 < 0.68 ? a : (n1 < 0.95 ? b : mix(a, b, 0.5) * 0.55);
}
`;
const BODY_MAP = /* glsl */`
vec4 texel = texture2D(map, vMapUv);
vec3 msk = texture2D(uMask, vMapUv).rgb;
msk /= max(0.001, msk.r + msk.g + msk.b);
float lumT = dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722));
float detail = mix(1.0, clamp(lumT / max(0.004, dot(msk, uLum)), 0.85, 1.1), 0.6 * (1.0 - msk.b));
float armT = vPart.x, legT = vPart.y;
vec3 P = vObj;
// parte de cima
float st = uTopStyle;
float sleeveCut = (st < 0.5 || abs(st - 4.0) < 0.5 || st > 6.5) ? 0.42 : (st < 1.5 ? 0.07 : 9.0);
vec3 cTop = topPattern(P);
bool torsoFront = armT < 0.002 && P.z > 0.0;
if (abs(st - 4.0) < 0.5) { // camisa de time: listras verticais + punho
  if (armT < 0.002 && fract(P.x * 9.0) < 0.5 && uPattern < 0.5) cTop = uTop2;
  if (armT > 0.35) cTop = uTop2;
}
if (abs(st - 5.0) < 0.5 && torsoFront) { // jaqueta aberta
  float ax = abs(P.x);
  if (ax < 0.07) cTop = uTop2;
  if (abs(ax - 0.07) < 0.006) cTop *= 0.5;
}
if (abs(st - 3.0) < 0.5 && torsoFront) { // camisa social: botões
  float ax = abs(P.x);
  if (ax < 0.011 && fract(P.y * 15.0) < 0.28) cTop = vec3(0.92, 0.9, 0.85);
  else if (ax > 0.012 && ax < 0.016) cTop *= 0.75;
}
if (abs(st - 6.0) < 0.5 && torsoFront) { // moletom: bolso canguru
  float py = P.y - uHipY;
  if (abs(P.x) < 0.13 && py > 0.03 && py < 0.17) {
    cTop *= 0.9;
    if (abs(abs(P.x) - 0.13) < 0.008 || abs(py - 0.17) < 0.008) cTop *= 0.7;
  }
}
if (armT > sleeveCut) cTop = uSkin;
// parte de baixo
float bs = uBotStyle;
vec3 cBot = uBot;
if (abs(bs - 1.0) < 0.5) cBot *= 0.82 + 0.3 * aNoise(P * vec3(300.0, 90.0, 300.0)) + 0.06 * sin(P.y * 900.0 + P.x * 900.0);
float cut = bs < 1.5 ? 9.0 : (bs < 2.5 ? 0.58 : 0.3);
if (legT > cut) cBot = legT > 0.84 ? vec3(0.9) : uSkin;
if (legT >= 1.0) cBot = uShoe;
vec3 col = msk.b * uSkin + msk.r * cTop + msk.g * cBot;
// avental: cobre a frente do tronco e das coxas
if (st > 6.5 && P.z > 0.02 && abs(P.x) < 0.14 && armT < 0.002 && legT < 0.45 && P.y > uHipY - 0.2 && P.y < uHipY + 0.32) {
  vec3 ap = uTop2;
  if (abs(abs(P.x) - 0.14) < 0.006) ap *= 0.7;
  col = mix(col, ap, msk.r + msk.g);
}
diffuseColor.rgb *= col * detail;
`;

function makeBodyMaterial() {
  const u = {
    uMask: { value: BASE.mask },
    uSkin: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uTop2: { value: new THREE.Color() },
    uBot: { value: new THREE.Color() }, uShoe: { value: new THREE.Color() },
    uLum: { value: new THREE.Vector3(BASE.lum[1], BASE.lum[2], BASE.lum[0]) },
    uTopStyle: { value: 0 }, uPattern: { value: 0 }, uBotStyle: { value: 0 }, uHipY: { value: BASE.hipY }
  };
  const m = new THREE.MeshStandardMaterial({ map: BASE.map, normalMap: BASE.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.8 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + BODY_VERT_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + BODY_FRAG_HEAD)
      .replace('#include <map_fragment>', BODY_MAP)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1.0 - msk.b);'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.86, 0.5, msk.b), 0.42, step(1.0, legT) * msk.g);');
  };
  m.customProgramCacheKey = () => 'resentec-avatar-body';
  m.userData.u = u;
  return m;
}

// ---------------------------------------------------------------- avatar
const HEIGHT_K = { baixo: 0.93, medio: 1, alto: 1.06 };
const BUILD_K = { magro: -0.55, normal: 0, forte: 1 };
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

// opts: { seated, table (altura da mesa), reach (distância da mesa), seatY, name }
export function createAvatar(look = DEFAULT_LOOK, opts = {}) {
  if (!BASE) throw new Error('loadAvatarBase() antes de criar avatares');
  const o = Object.assign({ seated: false, table: 0.76, reach: 0.3, seatY: 0.48, name: null }, opts);
  const group = new THREE.Group();
  const body = new THREE.Group(); // escala da altura
  group.add(body);

  // esqueleto
  const bones = {};
  const list = BONE_DEFS.map((d, i) => {
    const b = new THREE.Bone(); b.name = d.name;
    const p = BASE.joints[i].clone();
    if (d.parent) p.sub(BASE.joints[BI[d.parent]]);
    b.position.copy(p);
    bones[d.name] = b;
    return b;
  });
  BONE_DEFS.forEach((d, i) => { if (d.parent) bones[d.parent].add(list[i]); });
  const rest = Object.fromEntries(list.map(b => [b.name, b.position.clone()]));
  const mat = makeBodyMaterial();
  const mesh = new THREE.SkinnedMesh(BASE.geometry, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  mesh.morphTargetInfluences = [0];
  body.add(mesh);

  // rosto (aberto / piscando)
  const faceCanvas = [document.createElement('canvas'), document.createElement('canvas')];
  const faceTex = faceCanvas.map(c => { c.width = c.height = 512; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex[0], transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const face = new THREE.Mesh(BASE.faceGeo, faceMat);
  face.renderOrder = 1;
  bones.head.add(face);

  const headParts = new THREE.Group(), chestParts = new THREE.Group();
  bones.head.add(headParts); bones.chest.add(chestParts);

  let L = { ...DEFAULT_LOOK };
  let scale = 1;
  function setLook(look2) {
    L = { ...DEFAULT_LOOK, ...look2 };
    const u = mat.userData.u;
    u.uSkin.value.set(L.skin); u.uTop.value.set(L.topColor); u.uTop2.value.set(L.topColor2);
    u.uBot.value.set(L.bottomColor); u.uShoe.value.set(L.shoeColor);
    u.uTopStyle.value = TOP_STYLE[L.top] ?? 0; u.uPattern.value = PATTERN[L.pattern] ?? 0; u.uBotStyle.value = BOTTOM[L.bottom] ?? 0;
    mesh.morphTargetInfluences[0] = BUILD_K[L.build] ?? 0;
    scale = HEIGHT_K[L.height] ?? 1;
    body.scale.setScalar(scale);
    drawFace(faceCanvas[0], L, false); drawFace(faceCanvas[1], L, true);
    faceTex[0].needsUpdate = faceTex[1].needsUpdate = true;
    disposeTree(headParts); disposeTree(chestParts);
    const H = BASE.head, T = BASE.torso;
    const hat = buildHat(H, L);
    if (hat) headParts.add(hat.object);
    const hair = buildHair(H, L, hat);
    if (hair) headParts.add(hair);
    const gl = buildGlasses(H, L);
    if (gl) headParts.add(gl);
    const acc = buildAccessory(H, T, L);
    if (acc) (acc.onHead ? headParts : chestParts).add(acc.object);
    const ex = buildTopExtras(T, L);
    if (ex) chestParts.add(ex);
    headParts.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
    chestParts.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
    applyPose();
  }

  // ---------------------------------------------------------------- poses
  let pose = o.seated ? 'sit' : 'stand';
  const aim = (b, restDir, worldDir) => {
    b.parent.getWorldQuaternion(tmpQ).invert();
    const ld = tmpV2.copy(worldDir).applyQuaternion(tmpQ).normalize();
    b.quaternion.setFromUnitVectors(tmpV.copy(restDir).normalize(), ld);
  };
  function armIK(side, targetLocal, poleLocal, handDirLocal) {
    const s = side > 0 ? 'L' : 'R';
    const ua = bones['uArm' + s], fa = bones['fArm' + s], hd = bones['hand' + s];
    group.updateMatrixWorld(true);
    const S = ua.getWorldPosition(new THREE.Vector3());
    const T = group.localToWorld(targetLocal.clone());
    const ws = group.getWorldScale(new THREE.Vector3()).x * scale;
    const L1 = rest['fArm' + s].length() * ws, L2 = rest['hand' + s].length() * ws;
    const dv = T.clone().sub(S);
    const d = Math.max(Math.abs(L1 - L2) + 1e-3, Math.min(L1 + L2 - 1e-3, dv.length()));
    const dir = dv.normalize();
    const gq = group.getWorldQuaternion(new THREE.Quaternion());
    const pole = poleLocal.clone().applyQuaternion(gq);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const E = S.clone().addScaledVector(dir, a).addScaledVector(pole, h);
    aim(ua, rest['fArm' + s], E.clone().sub(S));
    ua.updateMatrixWorld(true);
    aim(fa, rest['hand' + s], S.clone().addScaledVector(dir, d).sub(E));
    fa.updateMatrixWorld(true);
    if (handDirLocal) aim(hd, new THREE.Vector3(0.018 * side, -0.102, 0), handDirLocal.clone().applyQuaternion(gq));
  }
  function resetBones() {
    for (const b of list) { b.position.copy(rest[b.name]); b.quaternion.identity(); b.scale.set(1, 1, 1); }
  }
  function applyPose() {
    resetBones();
    if (pose === 'sit') {
      bones.hips.position.y = (o.seatY + 0.07) / scale;
      bones.hips.position.z = -0.02 / scale;
      for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
        bones['thigh' + n].rotation.set(-Math.PI / 2 + 0.1, s * 0.08, 0);
        bones['shin' + n].rotation.set(Math.PI / 2 - 0.25, 0, 0);
        bones['foot' + n].rotation.set(0.1, 0, 0);
      }
      bones.spine.rotation.x = 0.08; bones.chest.rotation.x = 0.04;
      group.updateMatrixWorld(true);
      for (const s of [1, -1]) {
        if (o.table) armIK(s, new THREE.Vector3(s * 0.17, o.table + 0.075, o.reach), new THREE.Vector3(s * 0.6, -1, -0.2), new THREE.Vector3(-s * 0.25, -0.15, 1));
        else armIK(s, new THREE.Vector3(s * 0.2, o.seatY + 0.2, 0.2), new THREE.Vector3(s, -0.3, -0.5), new THREE.Vector3(0, -0.6, 1));
      }
    } else {
      for (const [s, n] of [[1, 'L'], [-1, 'R']]) bones['uArm' + n].rotation.z = -s * 0.04;
    }
    if (tag) tag.position.y = (pose === 'sit' ? (o.seatY + 0.07) + (0.49 + 0.17) * U * scale : HEIGHT * scale) + 0.18;
  }
  function setPose(p, extra) { if (extra) Object.assign(o, extra); pose = p; sitBase.done = false; applyPose(); }

  // plaquinha com o nome
  let tag = null;
  if (o.name) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(4, 14, 504, 100, 40); g.fill();
    g.fillStyle = '#fff'; g.font = '800 64px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(o.name, 256, 66);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    tag.scale.set(0.5, 0.125, 1);
    group.add(tag);
  }

  setLook(look);

  // ---------------------------------------------------------------- animação
  const seed = Math.random() * 10;
  const look3 = new THREE.Vector3();
  let hasLook = false;
  let nextBlink = 1 + Math.random() * 3, blinkT = -1;
  let lastT = 0, walkPhase = 0, walkAmp = 0, walkSpeed = 0;
  const lp = new THREE.Vector3(), lt = new THREE.Vector3();
  const sitBase = {};
  function update(t) {
    const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    if (pose === 'sit') {
      if (!sitBase.done) { for (const k of ['chest', 'shinL', 'shinR']) sitBase[k] = bones[k].rotation.x; sitBase.done = true; }
      bones.chest.rotation.x = sitBase.chest + Math.sin(t * 1.7 + seed) * 0.012;
      bones.shinL.rotation.x = sitBase.shinL + Math.max(0, Math.sin(t * 1.3 + seed)) * 0.12;
      bones.shinR.rotation.x = sitBase.shinR + Math.max(0, Math.sin(t * 1.3 + seed + 2.2)) * 0.12;
    } else {
      sitBase.done = false;
      // andar (amplitude suave entre parado e andando)
      walkAmp += ((walkSpeed > 0.05 ? 1 : 0) - walkAmp) * Math.min(1, dt * 8);
      walkPhase += dt * (4 + walkSpeed * 3.2);
      const ph = walkPhase, A = walkAmp;
      const sw = Math.sin(ph);
      bones.thighL.rotation.x = -sw * 0.6 * A;
      bones.thighR.rotation.x = sw * 0.6 * A;
      bones.shinL.rotation.x = Math.max(0, Math.sin(ph + 1.3)) * 0.8 * A;
      bones.shinR.rotation.x = Math.max(0, Math.sin(ph + 1.3 + Math.PI)) * 0.8 * A;
      bones.uArmL.rotation.x = sw * 0.5 * A;
      bones.uArmR.rotation.x = -sw * 0.5 * A;
      bones.fArmL.rotation.x = -0.25 * A; bones.fArmR.rotation.x = -0.25 * A;
      bones.hips.position.y = rest.hips.y + Math.abs(Math.cos(ph)) * 0.035 * A / scale;
      bones.hips.rotation.y = sw * 0.08 * A;
      // parado: respira e troca o peso de perna
      const idle = 1 - A;
      const br = Math.sin(t * 1.7 + seed);
      bones.chest.rotation.x = br * 0.015 * idle;
      bones.spine.rotation.z = Math.sin(t * 0.45 + seed) * 0.03 * idle;
      bones.uArmL.rotation.z = -0.04 + Math.sin(t * 0.9 + seed) * 0.02 * idle;
      bones.uArmR.rotation.z = 0.04 - Math.sin(t * 0.9 + seed + 1) * 0.02 * idle;
    }
    // cabeça
    let yaw = Math.sin(t * 0.35 + seed) * 0.3, pitch = Math.sin(t * 0.5 + seed * 2) * 0.05 + (pose === 'sit' ? 0.06 : 0);
    if (walkAmp > 0.3) { yaw *= 0.2; pitch = 0; }
    if (hasLook) {
      bones.head.getWorldPosition(tmpV);
      const lw = group.worldToLocal(lt.copy(look3));
      const hp = group.worldToLocal(lp.copy(tmpV));
      yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(lw.x - hp.x, lw.z - hp.z)));
      pitch = -Math.atan2(lw.y - hp.y - 0.35, Math.hypot(lw.x - hp.x, lw.z - hp.z)) * 0.6;
    }
    const hb = bones.head;
    hb.rotation.y += (yaw - hb.rotation.y) * Math.min(1, dt * 3.5);
    hb.rotation.x += (pitch - hb.rotation.x) * Math.min(1, dt * 3.5);
    // piscar
    if (blinkT < 0 && t > nextBlink) blinkT = 0;
    if (blinkT >= 0) {
      blinkT += dt;
      faceMat.map = faceTex[1];
      if (blinkT > 0.13) { blinkT = -1; nextBlink = t + 1.8 + Math.random() * 4; faceMat.map = faceTex[0]; }
    }
  }

  return {
    group, mesh, bones, tag,
    head: bones.head, torso: bones.chest, arms: [],
    get look() { return { ...L }; },
    setLook, setPose,
    setWalk(speed) { walkSpeed = speed; },
    headWorld(out = new THREE.Vector3()) {
      bones.head.getWorldPosition(out);
      return out.add(tmpV.set(0, 0.38 * scale, 0));
    },
    lookAt(v) { if (v) { look3.copy(v); hasLook = true; } else hasLook = false; },
    update,
    dispose() {
      disposeTree(headParts); disposeTree(chestParts);
      mat.dispose(); faceMat.dispose(); faceTex.forEach(t => t.dispose());
      if (tag) { tag.material.map.dispose(); tag.material.dispose(); }
    }
  };
}
