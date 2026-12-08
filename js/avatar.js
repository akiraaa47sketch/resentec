// Avatar estilo boneco de massinha: cabeção redondo e liso, tronco fofinho, braços e pernas em
// cápsula, mãos de bolinha e tênis gordinho. Tudo procedural (sem modelo), com roupa de verdade
// (mangas, calças e sapatos são peças com volume) e rosto desenhado num decalque.
// Frente = +z local. Pés no chão (y = 0).
import * as THREE from 'three';
import { DEFAULT_LOOK } from './avatarOptions.js';
import { drawFace, FACE_W, FACE_CY } from './avatarFace.js';
import { buildHair, buildHat, buildGlasses, buildAccessory, buildTopExtras, buildEarrings, disposeTree } from './avatarParts.js';
import { roundedBox } from './geo.js';

// cabeça (e tudo que vai nela: rosto, cabelo, chapéu, óculos) desenhada no tamanho "cabeção" e
// reduzida por HEAD_S a partir do pescoço
const HEAD_S = 0.8;
export const HEIGHT = 1.52;      // altura com cabelo, em pé (escala média)
const HEAD_TOP = 0.885 + (0.35 + 0.34) * HEAD_S; // topo da cabeça (sem cabelo)

// ---------------------------------------------------------------- esqueleto (metros, em pé)
const JOINTS = {
  hips: [0, 0.56, 0], spine: [0, 0.62, 0], chest: [0, 0.72, 0], head: [0, 0.885, 0],
  uArm: [0.165, 0.83, 0], fArm: [0.248, 0.672, 0], hand: [0.305, 0.53, 0],
  thigh: [0.085, 0.53, 0], shin: [0.085, 0.305, 0], foot: [0.085, 0.1, 0]
};
const PARENT = { hips: null, spine: 'hips', chest: 'spine', head: 'chest', uArm: 'chest', fArm: 'uArm', hand: 'fArm', thigh: 'hips', shin: 'thigh', foot: 'shin' };
const BONE_DEFS = [];
for (const k of ['hips', 'spine', 'chest', 'head']) BONE_DEFS.push({ name: k, parent: PARENT[k], j: JOINTS[k], side: 0 });
for (const [s, n] of [[1, 'L'], [-1, 'R']]) for (const k of ['uArm', 'fArm', 'hand', 'thigh', 'shin', 'foot']) {
  const j = JOINTS[k], par = PARENT[k];
  BONE_DEFS.push({ name: k + n, parent: par === 'chest' || par === 'hips' ? par : par + n, j: [j[0] * s, j[1], j[2]], side: s });
}
const BI = Object.fromEntries(BONE_DEFS.map((b, i) => [b.name, i]));
const JV = BONE_DEFS.map(d => new THREE.Vector3(...d.j));
const HIP_Y = JOINTS.hips[1];

// ---------------------------------------------------------------- cabeça (elipsoide, local do osso da cabeça)
const RX = 0.335, RY = 0.34, RZ = 0.315, HCY = 0.35;
const EYE_X = 0.1, EYE_DY = -0.03;
const HEAD = (() => {
  const C = new THREE.Vector3(0, HCY, 0);
  const R = (d) => 1 / Math.sqrt((d.x / RX) ** 2 + (d.y / RY) ** 2 + (d.z / RZ) ** 2);
  const section = (y) => {
    const t = (y - C.y) / RY, k = Math.sqrt(Math.max(0, 1 - t * t));
    return { rx: RX * k, rz: RZ * k, cz: C.z, zf: C.z + RZ * k };
  };
  const frontZ = (x, y) => C.z + RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - ((y - C.y) / RY) ** 2));
  return {
    C, R, section, frontZ, rx: RX, ry: RY, rz: RZ,
    surf: (d, off = 0, out = new THREE.Vector3()) => out.copy(d).multiplyScalar(R(d) + off).add(C),
    eye: (sx) => { const x = sx * EYE_X, y = C.y + EYE_DY; return new THREE.Vector3(x, y, frontZ(x, y)); }
  };
})();

// placa do rosto: pedaço da frente do elipsoide, 2 mm pra fora, UV planar
let FACE_GEO = null;
function faceGeo() {
  if (FACE_GEO) return FACE_GEO;
  const g = new THREE.SphereGeometry(1, 40, 28, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.2, Math.PI * 0.74);
  const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
  const o = 0.002;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const X = x * (RX + o), Y = y * (RY + o) + HCY, Z = z * (RZ + o);
    p.setXYZ(i, X, Y, Z);
    const nx = x / RX, ny = y / RY, nz = z / RZ, l = Math.hypot(nx, ny, nz);
    n.setXYZ(i, nx / l, ny / l, nz / l);
    uv.setXY(i, 0.5 + X / FACE_W, 0.5 + (Y - FACE_CY) / FACE_W);
  }
  g.userData.shared = true;
  FACE_GEO = g;
  return g;
}

let READY = false;
export function avatarBase() { return READY ? { head: HEAD } : null; }
// compatível com a versão antiga (que baixava um modelo): agora só prepara o que é compartilhado
export function loadAvatarBase() { faceGeo(); READY = true; return Promise.resolve({ head: HEAD }); }

// ---------------------------------------------------------------- geometria
const UP = new THREE.Vector3(0, 1, 0);
const tq = new THREE.Quaternion(), tmpA = new THREE.Vector3();
function lathe(pts, seg = 22, phiStart = 0, phiLength = Math.PI * 2) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), seg, phiStart, phiLength);
}
// perfil de cápsula ao longo de +y: de a (raio r0) até b (raio r1), pontas redondas ou retas
function capsule(a, b, r0, r1, capA = 'round', capB = 'round', n = 7) {
  const pts = [];
  if (capA === 'round') for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (i / n) * Math.PI / 2; pts.push([Math.cos(t) * r0, a + Math.sin(t) * r0]); }
  else pts.push([0, a], [r0 - 0.006, a], [r0, a + 0.006]);
  if (capB === 'round') for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI / 2; pts.push([Math.cos(t) * r1, b + Math.sin(t) * r1]); }
  else pts.push([r1, b - 0.006], [r1 - 0.006, b], [0, b]);
  return pts;
}
// gira a peça (feita ao longo de +y) pra apontar na direção do osso
function along(geo, dir) { geo.applyQuaternion(tq.setFromUnitVectors(UP, tmpA.copy(dir).normalize())); return geo; }

// tronco: perfil torneado (meia-largura relativa) x altura no local do peito
const TORSO_PTS = new THREE.SplineCurve([
  [0.0, -0.214], [0.94, -0.215], [1.0, -0.2], [1.0, -0.17], [1.0, -0.06], [0.985, 0.04],
  [0.95, 0.095], [0.86, 0.138], [0.68, 0.165], [0.4, 0.178], [0.0, 0.182]
].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36);
const profAt = (y) => {
  let best = TORSO_PTS[0];
  for (const p of TORSO_PTS) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
  return best.x;
};
const bellyAt = (y) => Math.exp(-(((y + 0.09) / 0.085) ** 2));

const BUILD = {
  magro: { sx: 0.152, sz: 0.108, belly: 0, limb: 0.86 },
  normal: { sx: 0.172, sz: 0.12, belly: 0.012, limb: 1 },
  forte: { sx: 0.2, sz: 0.135, belly: 0.06, limb: 1.16 }
};
function torsoTables(b) {
  return {
    neckY: 0.158, neckRX: b.sx * profAt(0.158) + 0.006, neckRZ: b.sz * profAt(0.158) + 0.006, sx: b.sx, sz: b.sz,
    frontZ: (y) => b.sz * profAt(y) + b.belly * bellyAt(y),
    width: (y) => b.sx * profAt(y)
  };
}
function torsoGeo(b) {
  const g = lathe(TORSO_PTS.map(p => [p.x, p.y]), 40);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * b.sx, y, z * b.sz + (z > 0 ? z * b.belly * bellyAt(y) : 0));
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- materiais
const TOP_STYLE = { camiseta: 0, regata: 1, mangaLonga: 2, social: 3, time: 4, jaqueta: 5, moletom: 6, avental: 7, golaV: 8 };
const PATTERN = { liso: 0, listrado: 1, xadrez: 2, floral: 3, bolinhas: 4, camuflado: 5 };
const BOTTOM = { calca: 0, jeans: 1, bermuda: 2, short: 3, cargo: 4, larga: 5 };

const NOISE_GLSL = /* glsl */`
float aHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float aNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(aHash(i), aHash(i + vec3(1,0,0)), f.x), mix(aHash(i + vec3(0,1,0)), aHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(aHash(i + vec3(0,0,1)), aHash(i + vec3(1,0,1)), f.x), mix(aHash(i + vec3(0,1,1)), aHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
const TOP_HEAD = /* glsl */`
uniform vec3 uSkin, uTop, uTop2;
uniform float uTopStyle, uPattern, uSX;
varying vec3 vObj;
${NOISE_GLSL}
vec3 topPattern(vec3 p) {
  vec3 a = uTop, b = uTop2;
  if (uPattern < 0.5) return a;
  if (uPattern < 1.5) return fract(p.y * 14.0) < 0.5 ? a : b;
  if (uPattern < 2.5) {
    float h = fract(p.y * 8.0), v = fract((p.x + p.z * 0.8) * 8.0);
    vec3 c = a;
    if (h < 0.3) c = mix(c, b, 0.6);
    if (v < 0.3) c = mix(c, b, 0.6);
    if (abs(h - 0.65) < 0.035 || abs(v - 0.65) < 0.035) c *= 0.6;
    return c;
  }
  if (uPattern < 3.5) {
    vec3 q = p * 16.0, i = floor(q), f = fract(q) - 0.5;
    vec3 o = vec3(aHash(i), aHash(i + 7.1), aHash(i + 3.3)) - 0.5;
    vec3 dv = f - o * 0.4;
    float d = length(dv);
    float ang = atan(dv.y, dv.x + dv.z);
    float petal = 0.27 + 0.1 * cos(ang * 5.0);
    if (aHash(i + 1.7) < 0.3) return a;
    if (d < 0.1) return vec3(0.95, 0.78, 0.2);
    return d < petal ? b : a;
  }
  if (uPattern < 4.5) { vec3 f = fract(p * 20.0) - 0.5; return length(f) < 0.3 ? b : a; }
  float n1 = aNoise(p * 11.0) + 0.5 * aNoise(p * 23.0);
  return n1 < 0.68 ? a : (n1 < 0.95 ? b : mix(a, b, 0.5) * 0.55);
}`;
const TOP_TORSO = /* glsl */`
vec3 P = vObj;
float st = uTopStyle;
vec3 c = topPattern(P);
bool front = P.z > 0.0;
float ax = abs(P.x);
if (abs(st - 4.0) < 0.5 && uPattern < 0.5 && fract(P.x * 8.0 + 0.25) < 0.5) c = uTop2;           // time: listras
if (abs(st - 5.0) < 0.5 && front) { if (ax < 0.045) c = uTop2; else if (ax < 0.052) c *= 0.55; }    // jaqueta aberta
if (abs(st - 3.0) < 0.5 && front) {                                                                 // social: botões
  if (ax < 0.009 && fract(P.y * 13.0) < 0.3) c = vec3(0.95, 0.93, 0.88);
  else if (ax > 0.011 && ax < 0.015) c *= 0.78;
}
if (abs(st - 6.0) < 0.5 && front && ax < 0.1 && P.y > -0.17 && P.y < -0.06) {                     // moletom: bolso
  c *= 0.9; if (abs(ax - 0.1) < 0.007 || abs(P.y + 0.06) < 0.007) c *= 0.72;
}
if (abs(st - 1.0) < 0.5 && ax > uSX * 0.62 && P.y > -0.03) c = uSkin;                             // regata: cava
if (abs(st - 8.0) < 0.5 && front) {                                                                 // gola V
  float v = P.y - (0.07 + ax * 1.35);
  if (v > 0.0) c = uSkin; else if (v > -0.012) c *= 0.75;
}
diffuseColor.rgb *= c;`;
const TOP_SLEEVE = /* glsl */`
vec3 c = topPattern(vObj);
diffuseColor.rgb *= c;`;

const BOT_HEAD = /* glsl */`
uniform vec3 uBot;
uniform float uBotStyle;
varying vec3 vObj;
${NOISE_GLSL}`;
const BOT_MAP = /* glsl */`
vec3 c = uBot;
if (abs(uBotStyle - 1.0) < 0.5) c *= 0.86 + 0.24 * aNoise(vObj * vec3(260.0, 70.0, 260.0)) + 0.05 * sin((vObj.y + vObj.x) * 700.0);
diffuseColor.rgb *= c;`;

function shaderMat(u, head, body, key, rough) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: rough });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + head)
      .replace('#include <map_fragment>', body);
  };
  m.customProgramCacheKey = () => 'resentec-avatar-' + key;
  return m;
}

// ---------------------------------------------------------------- avatar
const HEIGHT_K = { baixo: 0.93, medio: 1, alto: 1.06 };
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
const HAND_DIR = (s) => new THREE.Vector3(0.02 * s, -0.1, 0.012);

// opts: { seated, table (altura da mesa), reach (distância da mesa), seatY, name }
export function createAvatar(look = DEFAULT_LOOK, opts = {}) {
  if (!READY) loadAvatarBase();
  const o = Object.assign({ seated: false, table: 0.76, reach: 0.3, seatY: 0.48, name: null }, opts);
  const group = new THREE.Group();
  const body = new THREE.Group(); // escala da altura
  group.add(body);

  // esqueleto (Object3D comuns: as peças são rígidas, presas em cada osso)
  const bones = {};
  const list = BONE_DEFS.map((d, i) => {
    const b = new THREE.Object3D(); b.name = d.name;
    const p = JV[i].clone();
    if (d.parent) p.sub(JV[BI[d.parent]]);
    b.position.copy(p);
    bones[d.name] = b;
    return b;
  });
  BONE_DEFS.forEach((d, i) => { if (d.parent) bones[d.parent].add(list[i]); });
  body.add(bones.hips);
  const rest = Object.fromEntries(list.map(b => [b.name, b.position.clone()]));
  // peças do corpo em cada osso (refeitas a cada troca de visual)
  const slots = Object.fromEntries(list.map(b => { const g = new THREE.Group(); b.add(g); return [b.name, g]; }));

  // materiais (um jogo por boneco; ficam vivos entre trocas de visual)
  const uTop = {
    uSkin: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uTop2: { value: new THREE.Color() },
    uTopStyle: { value: 0 }, uPattern: { value: 0 }, uSX: { value: 0.17 }
  };
  const uBot = { uBot: { value: new THREE.Color() }, uBotStyle: { value: 0 } };
  const M = {
    skin: new THREE.MeshStandardMaterial({ color: '#d9a47c', roughness: 0.52 }),
    torso: shaderMat(uTop, TOP_HEAD, TOP_TORSO, 'torso', 0.88),
    sleeve: shaderMat(uTop, TOP_HEAD, TOP_SLEEVE, 'sleeve', 0.88),
    pants: shaderMat(uBot, BOT_HEAD, BOT_MAP, 'pants', 0.9),
    shoe: new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.6 }),
    sole: new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.7 }),
    darkSole: new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.7 }),
    sock: new THREE.MeshStandardMaterial({ color: '#f5f5f2', roughness: 0.9 }),
    apron: new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.85, side: THREE.DoubleSide })
  };
  for (const m of Object.values(M)) m.userData.keep = true;

  // cabeça e rosto (fixos)
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 30), M.skin);
  headMesh.scale.set(RX, RY, RZ); headMesh.position.set(0, HCY, 0);
  headMesh.castShadow = true; // sem receber sombra: rosto limpinho (sombra do cabelo deixava manchas)
  const headS = new THREE.Group(); headS.scale.setScalar(HEAD_S);
  bones.head.add(headS);
  headS.add(headMesh);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.09, 18), M.skin);
  bones.head.add(neck);
  // três quadros do rosto: aberto, pálpebra no meio, fechado (o piscar alterna entre eles)
  const faceCanvas = [0, 1, 2].map(() => document.createElement('canvas'));
  const faceTex = faceCanvas.map(c => { c.width = c.height = 512; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex[0], transparent: true, roughness: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const face = new THREE.Mesh(faceGeo(), faceMat);
  let expr = null, exprUntil = 0, baseExpr = null;
  function redrawFace() { [0, 0.55, 1].forEach((b, i) => { drawFace(faceCanvas[i], L, b, expr); faceTex[i].needsUpdate = true; }); }
  face.renderOrder = 1;
  headS.add(face);

  const headParts = new THREE.Group(), chestParts = new THREE.Group();
  headS.add(headParts); bones.chest.add(chestParts);

  let L = { ...DEFAULT_LOOK };
  let scale = 1;
  let T = torsoTables(BUILD.normal);

  function add(slot, geo, mat, pos) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.copy(pos);
    m.castShadow = true; m.receiveShadow = true;
    slots[slot].add(m);
    return m;
  }
  // monta o corpo (tronco, braços, pernas, sapatos) conforme o visual
  function buildBody() {
    for (const g of Object.values(slots)) disposeTree(g);
    const b = BUILD[L.build] || BUILD.normal;
    T = torsoTables(b);
    uTop.uSX.value = b.sx;
    const k = b.limb;
    const top = L.top, bot = L.bottom;
    // tronco + quadril
    add('chest', torsoGeo(b), M.torso);
    const pelvis = add('hips', new THREE.SphereGeometry(1, 28, 18), M.pants, new THREE.Vector3(0, -0.05, 0));
    pelvis.scale.set(b.sx * 0.9, 0.1, b.sz * 0.9 + b.belly * 0.3);
    if (top === 'avental') {
      const ag = lathe([[1.0, -0.36], [1.0, -0.06], [0.985, 0.04], [0.95, 0.095]], 20, -0.95, 1.9);
      const p = ag.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i);
        p.setXYZ(i, p.getX(i) * (b.sx + 0.012), y, z * (b.sz + 0.014) + z * b.belly * bellyAt(Math.max(-0.2, y)) + (y < -0.2 ? (-0.2 - y) * 0.35 : 0));
      }
      ag.computeVertexNormals();
      add('chest', ag, M.apron);
    }
    // braços
    const ra = 0.05 * k;
    const sleeve = { camiseta: 0.55, time: 0.55, avental: 0.55, regata: 0 }[top] ?? 2;
    const puffy = top === 'jaqueta' || top === 'moletom' ? 1.18 : 1;
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      const v1 = rest['fArm' + n], v2 = rest['hand' + n];
      const L1 = v1.length(), L2 = v2.length();
      add('uArm' + n, along(lathe(capsule(0, L1, ra, ra * 0.95)), v1), M.skin);
      add('fArm' + n, along(lathe(capsule(0, L2, ra * 0.95, ra * 0.9)), v2), M.skin);
      const rs = ra * 1.3 * puffy;
      if (sleeve > 0 && sleeve < 1) {
        add('uArm' + n, along(lathe(capsule(-0.03, L1 * sleeve, rs, rs * 0.97, 'round', 'flat')), v1), M.sleeve);
      } else if (sleeve >= 1) {
        add('uArm' + n, along(lathe(capsule(-0.03, L1, rs, rs * 0.95)), v1), M.sleeve);
        add('fArm' + n, along(lathe(capsule(0, L2 - 0.012, rs * 0.95, rs * 0.92, 'round', 'flat')), v2), M.sleeve);
      }
      // mão de bolinha
      const hd = HAND_DIR(s).normalize();
      const hand = add('hand' + n, new THREE.SphereGeometry(0.066 * (0.92 + 0.08 * k), 24, 18), M.skin, hd.multiplyScalar(0.036));
      hand.scale.set(1, 1.04, 0.96);
    }
    // pernas
    const rl = 0.068 * k;
    const wide = bot === 'cargo' || bot === 'larga';
    const rp = rl * (wide ? 1.3 : 1.14);
    const thighCut = bot === 'short' ? 0.62 : 2;
    const shinCut = bot === 'bermuda' ? 0.32 : bot === 'short' ? -1 : 1;
    const down = new THREE.Vector3(0, -1, 0);
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      const L3 = rest['shin' + n].length(), L4 = rest['foot' + n].length();
      add('thigh' + n, along(lathe(capsule(0, L3, rl, rl * 0.96)), down), M.skin);
      add('shin' + n, along(lathe(capsule(0, L4, rl * 0.94, rl * 0.86)), down), M.skin);
      if (thighCut < 1) add('thigh' + n, along(lathe(capsule(-0.06, L3 * thighCut, rp * 1.04, rp, 'round', 'flat')), down), M.pants);
      else add('thigh' + n, along(lathe(capsule(-0.06, L3, rp * 1.04, rp * 0.98)), down), M.pants);
      if (shinCut > 0 && shinCut < 1) add('shin' + n, along(lathe(capsule(0, L4 * shinCut, rp * 0.98, rp * 0.98, 'round', 'flat')), down), M.pants);
      else if (shinCut >= 1) {
        const flare = bot === 'larga' ? 1.32 : wide ? 1.08 : 1.0;
        add('shin' + n, along(lathe(capsule(0, L4 + 0.01, rp * 0.98, rp * flare, 'round', 'flat')), down), M.pants);
      }
      if (bot === 'cargo') { // bolsos laterais
        const pk = add('thigh' + n, roundedBox(0.03, 0.09, 0.08, 0.012, 2), M.pants, new THREE.Vector3(s * rp * 0.98, -L3 * 0.55, 0));
        pk.rotation.z = s * 0.05;
      }
      if (shinCut < 1 && L.shoes !== 'chinelo') add('shin' + n, along(lathe(capsule(L4 * 0.72, L4, rl * 0.92, rl * 0.92, 'flat', 'flat')), down), M.sock);
      buildShoe('foot' + n);
    }
  }
  function buildShoe(slot) {
    const st = L.shoes || 'tenis';
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (st === 'chinelo') {
      add(slot, roundedBox(0.125, 0.06, 0.2, 0.03, 2), M.skin, V(0, -0.055, 0.045));
      add(slot, roundedBox(0.14, 0.022, 0.25, 0.009, 2), M.shoe, V(0, -0.09, 0.045));
      for (const sx of [-1, 1]) { const st2 = add(slot, roundedBox(0.012, 0.012, 0.11, 0.005, 1), M.sole, V(sx * 0.035, -0.03, 0.07)); st2.rotation.y = -sx * 0.5; }
      return;
    }
    if (st === 'sapato') {
      add(slot, roundedBox(0.135, 0.075, 0.245, 0.035, 2), M.shoe, V(0, -0.05, 0.045));
      add(slot, roundedBox(0.142, 0.018, 0.252, 0.008, 2), M.darkSole, V(0, -0.091, 0.045));
      return;
    }
    const high = st === 'botinha';
    add(slot, roundedBox(0.148, 0.09, 0.25, 0.044, 2), M.shoe, V(0, -0.045, 0.042));
    if (high) add(slot, roundedBox(0.14, 0.13, 0.15, 0.05, 2), M.shoe, V(0, 0.0, -0.01));
    add(slot, roundedBox(0.158, 0.03, 0.262, 0.014, 2), M.sole, V(0, -0.084, 0.042));
    // cadarço
    for (let i = 0; i < 3; i++) add(slot, roundedBox(0.06, 0.008, 0.012, 0.004, 1), M.sole, V(0, -0.002, 0.1 - i * 0.03));
    // faixa do lado
    for (const sx of [-1, 1]) {
      const f = add(slot, roundedBox(0.006, 0.026, 0.12, 0.006, 1), M.sole, V(sx * 0.075, -0.05, 0.04));
      f.rotation.x = 0.25;
    }
  }

  function setLook(look2) {
    L = { ...DEFAULT_LOOK, ...look2 };
    M.skin.color.set(L.skin);
    uTop.uSkin.value.set(L.skin); uTop.uTop.value.set(L.topColor); uTop.uTop2.value.set(L.topColor2);
    uTop.uTopStyle.value = TOP_STYLE[L.top] ?? 0; uTop.uPattern.value = PATTERN[L.pattern] ?? 0;
    uBot.uBot.value.set(L.bottomColor); uBot.uBotStyle.value = BOTTOM[L.bottom] ?? 0;
    M.shoe.color.set(L.shoeColor);
    M.shoe.roughness = L.shoes === 'sapato' ? 0.3 : 0.6;
    M.apron.color.set(L.topColor2);
    scale = HEIGHT_K[L.height] ?? 1;
    body.scale.setScalar(scale);
    buildBody();
    redrawFace();
    disposeTree(headParts); disposeTree(chestParts);
    const hat = buildHat(HEAD, L);
    if (hat) headParts.add(hat.object);
    const hair = buildHair(HEAD, L, hat);
    if (hair) headParts.add(hair);
    const gl = buildGlasses(HEAD, L);
    if (gl) headParts.add(gl);
    const ear = buildEarrings(HEAD, L);
    if (ear) headParts.add(ear);
    const acc = buildAccessory(HEAD, T, L);
    if (acc) (acc.onHead ? headParts : chestParts).add(acc.object);
    const ex = buildTopExtras(T, L);
    if (ex) chestParts.add(ex);
    headParts.traverse(m => { if (m.isMesh) m.castShadow = true; });
    chestParts.traverse(m => { if (m.isMesh) m.castShadow = true; });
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
    const Tg = group.localToWorld(targetLocal.clone());
    const ws = group.getWorldScale(new THREE.Vector3()).x * scale;
    const L1 = rest['fArm' + s].length() * ws, L2 = rest['hand' + s].length() * ws;
    const dv = Tg.clone().sub(S);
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
    if (handDirLocal) aim(hd, HAND_DIR(side), handDirLocal.clone().applyQuaternion(gq));
  }
  function resetBones() {
    for (const b of list) { b.position.copy(rest[b.name]); b.quaternion.identity(); b.scale.set(1, 1, 1); }
  }
  function applyPose() {
    resetBones();
    if (pose === 'sit') {
      bones.hips.position.y = (o.seatY + 0.1) / scale;
      bones.hips.position.z = -0.02 / scale;
      for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
        bones['thigh' + n].rotation.set(-Math.PI / 2 + 0.1, s * 0.08, 0);
        bones['shin' + n].rotation.set(Math.PI / 2 - 0.25, 0, 0);
        bones['foot' + n].rotation.set(0.1, 0, 0);
      }
      bones.spine.rotation.x = 0.06; bones.chest.rotation.x = 0.03;
      group.updateMatrixWorld(true);
      for (const s of [1, -1]) {
        if (o.table) armIK(s, new THREE.Vector3(s * 0.19, o.table + 0.07, o.reach), new THREE.Vector3(s * 0.6, -1, -0.2), new THREE.Vector3(-s * 0.25, -0.2, 1));
        else armIK(s, new THREE.Vector3(s * 0.22, o.seatY + 0.2, 0.2), new THREE.Vector3(s, -0.3, -0.5), new THREE.Vector3(0, -0.6, 1));
      }
    }
    if (tag) tag.position.y = (pose === 'sit' ? (o.seatY + 0.1) + (HEAD_TOP - HIP_Y) * scale : HEAD_TOP * scale) + 0.2;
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
  // expressão: troca a cara por um tempo (dur em s; 0 = fica até trocar de novo)
  let exprNow = 0;
  function setExpression(name = null, dur = 0) {
    const n = name || null;
    if (dur > 0) exprUntil = exprNow + dur; else { baseExpr = n; if (exprUntil > exprNow) return; exprUntil = 0; }
    if (n !== expr) { expr = n; redrawFace(); }
  }
  // NPC: de vez em quando faz uma cara (ri, pisca, fica entediado...)
  const MOODS = ['feliz', 'feliz', 'contente', 'contente', 'piscada', 'lingua', 'surpreso', 'tedio', 'confuso', 'serio', 'vergonha', 'estrela', 'bravo', 'nervoso'];
  let nextMood = 4 + Math.random() * 14;
  function tickExpression(t) {
    exprNow = t;
    if (exprUntil && t > exprUntil) { exprUntil = 0; if (expr !== baseExpr) { expr = baseExpr; redrawFace(); } }
    if (o.ambient && t > nextMood) {
      nextMood = t + 9 + Math.random() * 22;
      setExpression(MOODS[Math.floor(Math.random() * MOODS.length)], 2 + Math.random() * 3);
    }
  }
  let lastT = 0, walkPhase = 0, walkAmp = 0, walkSpeed = 0;
  const lp = new THREE.Vector3(), lt = new THREE.Vector3();
  const sitBase = {};
  function update(t) {
    const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    if (pose === 'sit') {
      if (!sitBase.done) { for (const k of ['chest', 'shinL', 'shinR']) sitBase[k] = bones[k].rotation.x; sitBase.done = true; }
      bones.chest.rotation.x = sitBase.chest + Math.sin(t * 1.7 + seed) * 0.012;
      bones.shinL.rotation.x = sitBase.shinL + Math.max(0, Math.sin(t * 1.3 + seed)) * 0.14;
      bones.shinR.rotation.x = sitBase.shinR + Math.max(0, Math.sin(t * 1.3 + seed + 2.2)) * 0.14;
    } else {
      sitBase.done = false;
      // andar (gingado de boneco: passinho curto, corpo balançando)
      walkAmp += ((walkSpeed > 0.05 ? 1 : 0) - walkAmp) * Math.min(1, dt * 8);
      walkPhase += dt * (5 + walkSpeed * 3.4);
      const ph = walkPhase, A = walkAmp;
      const sw = Math.sin(ph);
      bones.thighL.rotation.x = -sw * 0.55 * A;
      bones.thighR.rotation.x = sw * 0.55 * A;
      bones.shinL.rotation.x = Math.max(0, Math.sin(ph + 1.3)) * 0.7 * A;
      bones.shinR.rotation.x = Math.max(0, Math.sin(ph + 1.3 + Math.PI)) * 0.7 * A;
      bones.uArmL.rotation.x = sw * 0.6 * A;
      bones.uArmR.rotation.x = -sw * 0.6 * A;
      bones.fArmL.rotation.x = -0.3 * A; bones.fArmR.rotation.x = -0.3 * A;
      bones.hips.position.y = rest.hips.y + Math.abs(Math.cos(ph)) * 0.04 * A / scale;
      bones.hips.rotation.y = sw * 0.08 * A;
      bones.hips.rotation.z = sw * 0.04 * A;
      // parado: respira, troca o peso e balança os braços de leve
      const idle = 1 - A;
      const br = Math.sin(t * 1.7 + seed);
      bones.chest.rotation.x = br * 0.015 * idle;
      bones.spine.rotation.z = Math.sin(t * 0.45 + seed) * 0.03 * idle - bones.hips.rotation.z;
      bones.uArmL.rotation.z = Math.sin(t * 0.9 + seed) * 0.03 * idle;
      bones.uArmR.rotation.z = -Math.sin(t * 0.9 + seed + 1) * 0.03 * idle;
    }
    // cabeça
    let yaw = Math.sin(t * 0.35 + seed) * 0.3, pitch = Math.sin(t * 0.5 + seed * 2) * 0.05 + (pose === 'sit' ? 0.05 : 0);
    let roll = Math.sin(t * 0.6 + seed * 3) * 0.04;
    if (walkAmp > 0.3) { yaw *= 0.2; pitch = 0; roll = Math.sin(walkPhase) * 0.05; }
    if (hasLook) {
      bones.head.getWorldPosition(tmpV);
      const lw = group.worldToLocal(lt.copy(look3));
      const hp = group.worldToLocal(lp.copy(tmpV));
      yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(lw.x - hp.x, lw.z - hp.z)));
      pitch = -Math.atan2(lw.y - hp.y - 0.35, Math.hypot(lw.x - hp.x, lw.z - hp.z)) * 0.6;
    }
    const hb = bones.head;
    const kk = Math.min(1, dt * 3.5);
    hb.rotation.y += (yaw - hb.rotation.y) * kk;
    hb.rotation.x += (pitch - hb.rotation.x) * kk;
    hb.rotation.z += (roll - hb.rotation.z) * kk;
    // piscar
    // piscar: pálpebra desce (meio → fechado) e sobe (meio → aberto); às vezes pisca duas vezes
    tickExpression(t);
    if (blinkT < 0 && t > nextBlink) blinkT = 0;
    if (blinkT >= 0) {
      blinkT += dt;
      const f = blinkT < 0.05 ? 1 : blinkT < 0.13 ? 2 : blinkT < 0.2 ? 1 : 0;
      faceMat.map = faceTex[f];
      if (blinkT >= 0.2) {
        blinkT = -1; faceMat.map = faceTex[0];
        nextBlink = Math.random() < 0.18 ? t + 0.12 : t + 2 + Math.random() * 3.5;
      }
    }
  }

  return {
    group, mesh: headMesh, bones, tag,
    head: bones.head, torso: bones.chest, arms: [],
    get look() { return { ...L }; },
    setLook, setPose, setExpression, tickExpression,
    get expression() { return expr; },
    setWalk(speed) { walkSpeed = speed; },
    headWorld(out = new THREE.Vector3()) {
      bones.head.getWorldPosition(out);
      return out.add(tmpV.set(0, HCY * HEAD_S * scale, 0));
    },
    lookAt(v) { if (v) { look3.copy(v); hasLook = true; } else hasLook = false; },
    update,
    dispose() {
      for (const g of Object.values(slots)) disposeTree(g);
      disposeTree(headParts); disposeTree(chestParts);
      headMesh.geometry.dispose(); neck.geometry.dispose();
      for (const m of Object.values(M)) m.dispose();
      faceMat.dispose(); faceTex.forEach(t => t.dispose());
      if (tag) { tag.material.map.dispose(); tag.material.dispose(); }
    }
  };
}
