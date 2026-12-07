// Frequentadores do bar: bonecos estilizados com corpo torneado, articulações,
// rosto (olhos que piscam e acompanham), cabelos, roupas com estampa e acessórios.
// Frente = +z local. API: { group, head, torso, arms, tag, headWorld(), lookAt(v), update(t) }
import * as THREE from 'three';
import * as TX from './textures.js';
import { roundedBox, collector, lathe, smoothProfile } from './geo.js';

// ---------------------------------------------------------------- materiais compartilhados
let shared = null;
function S() {
  if (shared) return shared;
  const knit = TX.heightToNormal(TX.fabric(128, 128, 'knit')._h, 3);
  const denim = TX.heightToNormal(TX.fabric(128, 128, 'denim')._h, 3);
  const nt = (c, rep) => { const t = TX.toTexture(c, [rep, rep], false); return t; };
  shared = {
    knitN: nt(knit, 6), denimN: nt(denim, 6),
    shoe: new THREE.MeshStandardMaterial({ color: '#1d1512', roughness: 0.35, metalness: 0.05 }),
    sole: new THREE.MeshStandardMaterial({ color: '#0c0a09', roughness: 0.9 }),
    belt: new THREE.MeshStandardMaterial({ color: '#241510', roughness: 0.45 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d8a93a', roughness: 0.25, metalness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: '#c9c9c9', roughness: 0.25, metalness: 1 }),
    glassFrame: new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.3, metalness: 0.4 }),
    lens: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1, transparent: true, opacity: 0.1, depthWrite: false }),
    teeth: new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.4 })
  };
  return shared;
}
const eyeMats = new Map();
function eyeMat(iris) {
  if (eyeMats.has(iris)) return eyeMats.get(iris);
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f3efe8'; g.fillRect(0, 0, 256, 128);
  // veinhas e sombra nas bordas
  const grd = g.createRadialGradient(64, 64, 10, 64, 64, 70); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(120,60,50,0.25)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
  // íris na frente (u = 0.25, v = 0.5)
  const ig = g.createRadialGradient(64, 64, 2, 64, 64, 22);
  ig.addColorStop(0, '#000'); ig.addColorStop(0.3, '#000'); ig.addColorStop(0.36, iris); ig.addColorStop(0.85, TX.shade(iris, -30)); ig.addColorStop(1, '#111');
  g.fillStyle = ig; g.beginPath(); g.ellipse(64, 64, 22, 22, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(58, 58, 3.5, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.15 });
  eyeMats.set(iris, m);
  return m;
}
const hairMats = new Map();
function hairMat(color) {
  if (hairMats.has(color)) return hairMats.get(color);
  const m = TX.pbrMaterial(TX.hairTex(color), [2, 2], { normal: 1.5, normalScale: 0.45, roughness: 1 });
  hairMats.set(color, m);
  return m;
}

// ---------------------------------------------------------------- geometrias base (cache)
const G = {};
const HEAD_R = 0.115;
function skullDeform(geo, r = HEAD_R) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = v.y / r, nz = v.z / r, nx = v.x / r;
    v.x *= 0.9; v.y *= 1.12;
    if (ny < 0) { // mandíbula mais estreita e queixo pra frente
      const k = ny * ny;
      v.x *= 1 - 0.28 * k;
      if (nz > 0) v.z += 0.012 * k * nz;
      v.z *= 1 - 0.1 * k * (nz < 0 ? 1 : 0);
    }
    if (nz < 0 && ny > -0.2) v.z *= 1.08; // nuca
    // órbitas dos olhos
    for (const sx of [-1, 1]) {
      const d = Math.hypot(nx - sx * 0.36, ny - 0.13);
      if (nz > 0.5 && d < 0.32) v.z -= 0.008 * (1 - d / 0.32);
    }
    // maçãs do rosto
    if (nz > 0.3 && ny < 0.05 && ny > -0.45) v.x *= 1 + 0.04 * (1 - Math.abs(ny + 0.2) / 0.25);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
function baseGeos() {
  if (G.skull) return G;
  G.skull = skullDeform(new THREE.SphereGeometry(HEAD_R, 36, 28));
  G.eye = new THREE.SphereGeometry(0.0165, 20, 14);
  G.lid = new THREE.SphereGeometry(0.0178, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  G.ball = new THREE.SphereGeometry(1, 14, 10);
  G.capsule = new THREE.CapsuleGeometry(1, 1, 4, 10);
  G.cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  G.smile = new THREE.TorusGeometry(0.03, 0.0048, 8, 16, 1.2);
  G.torus = new THREE.TorusGeometry(1, 0.1, 8, 28);
  return G;
}
// membro afunilado (do pivô pra baixo), comprimento L, raios r0 -> r1
const limbCache = new Map();
function limb(L, r0, r1) {
  const k = [L, r0, r1].map(v => v.toFixed(3)).join('|');
  if (limbCache.has(k)) return limbCache.get(k);
  const prof = [[0.0001, r0 * 0.6], [r0 * 0.75, r0 * 0.35], [r0, 0], [(r0 + r1) / 2 * 1.04, -L * 0.45], [r1, -L], [r1 * 0.75, -L - r1 * 0.35], [0.0001, -L - r1 * 0.6]];
  const g = lathe(smoothProfile(prof.map(([r, y]) => [r, y]).reverse(), 18), 16);
  limbCache.set(k, g);
  return g;
}

// IK de 2 ossos no plano sagital (0 = pra baixo, + = pra frente)
function armIK(sy, sz, ty, tz, L1, L2) {
  const dy = ty - sy, dz = tz - sz;
  let D = Math.hypot(dy, dz);
  D = Math.min(Math.max(D, Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3);
  const phi = Math.atan2(dz, -dy);
  const alpha = Math.acos(THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
  const a1 = phi - alpha;
  const ey = sy - L1 * Math.cos(a1), ez = sz + L1 * Math.sin(a1);
  const a2 = Math.atan2(tz - ez, -(ty - ey));
  return [a1, a2];
}

// opts: { shirt, pants, skin, hair, hairStyle: short|cap|bald|long|bun|curly, name, seated, beard, mustache,
//         hat, pattern: plaid|stripes|floral|jersey, pattern2, sleeves: short|long, collar: true,
//         glasses, apron, chain, eyes, build: slim|normal|heavy, table: altura da mesa (sentado) }
export function buildPerson(opts = {}) {
  const o = Object.assign({ shirt: '#3a6ea5', pants: '#2b2b38', skin: '#c58c63', hair: '#1c1310', hairStyle: 'short', seated: true, sleeves: 'short', eyes: '#4a2c17', build: 'normal', table: 0.76 }, opts);
  const sh = S(); baseGeos();
  const bw = o.build === 'heavy' ? 1.16 : o.build === 'slim' ? 0.92 : 1;
  const depth = o.build === 'heavy' ? 0.8 : 0.66;

  // materiais da pessoa
  const skin = new THREE.MeshPhysicalMaterial({ color: o.skin, roughness: 0.52, sheen: 0.2, sheenColor: new THREE.Color('#ff9a7a'), sheenRoughness: 0.6 });
  const lips = new THREE.MeshStandardMaterial({ color: TX.shade(o.skin, -55), roughness: 0.4 });
  lips.color.lerp(new THREE.Color('#7a2a2a'), 0.3);
  const shirtOpts = { color: o.pattern ? '#ffffff' : o.shirt, roughness: 0.85, normalMap: sh.knitN, normalScale: new THREE.Vector2(0.6, 0.6) };
  if (o.pattern) { const t = TX.toTexture(TX.shirtPattern(o.pattern, o.shirt, o.pattern2 || '#ffffff'), [2, 2]); shirtOpts.map = t; }
  const shirt = new THREE.MeshStandardMaterial(shirtOpts);
  const shirtPlain = new THREE.MeshStandardMaterial({ color: o.shirt, roughness: 0.85, normalMap: sh.knitN, normalScale: new THREE.Vector2(0.6, 0.6) });
  const pants = new THREE.MeshStandardMaterial({ color: o.pants, roughness: 0.9, normalMap: sh.denimN, normalScale: new THREE.Vector2(0.7, 0.7) });
  const hair = hairMat(o.hair);
  const brow = hairMat(o.hair === '#e8e8e8' || o.hair === '#9a9a9a' ? TX.shade(o.hair, -30) : o.hair);

  const g = new THREE.Group();
  const hipY = o.seated ? 0.585 : 0.99;

  // ---------------------------------------------------------------- quadril (calça)
  {
    const c = collector();
    const prof = smoothProfile([[0.0001, -0.14], [0.11, -0.13], [0.15, -0.09], [0.158, -0.02], [0.14, 0.035], [0.0001, 0.04]], 12);
    c.add(lathe(prof, 20), pants, { y: hipY, sx: bw, sz: depth * 1.05 });
    g.add(c.build());
  }

  // ---------------------------------------------------------------- pernas
  const legs = [];
  const LT = 0.43, LS = 0.42;
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.085 * bw, hipY - 0.06, 0);
    const thigh = collector().add(limb(LT, 0.072 * bw, 0.052), pants).build();
    hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -LT; hip.add(knee);
    const c = collector();
    c.add(limb(LS, 0.05, 0.038), pants);
    // sapato
    c.add(roundedBox(0.095, 0.07, 0.25, 0.03), sh.shoe, { y: -LS - 0.04, z: 0.055 });
    c.add(roundedBox(0.1, 0.018, 0.26, 0.008), sh.sole, { y: -LS - 0.072, z: 0.055 });
    knee.add(c.build());
    if (o.seated) { hip.rotation.x = -Math.PI / 2 + 0.06; hip.rotation.y = sx * 0.07; knee.rotation.x = Math.PI / 2 - 0.06; }
    else { hip.rotation.x = 0.0; knee.rotation.x = 0.0; hip.rotation.z = sx * 0.02; }
    g.add(hip);
    legs.push({ hip, knee });
  }

  // ---------------------------------------------------------------- tronco
  const torso = new THREE.Group();
  torso.position.y = hipY;
  g.add(torso);
  const lean = o.seated ? 0.12 : 0.0;
  torso.rotation.x = lean;
  {
    const c = collector();
    const belly = o.build === 'heavy' ? 0.03 : 0;
    const prof = smoothProfile([[0.0001, -0.02], [0.152, 0.0], [0.158 + belly, 0.08], [0.15 + belly, 0.2], [0.158, 0.3], [0.178, 0.4], [0.185, 0.46], [0.16, 0.52], [0.09, 0.565], [0.0001, 0.575]], 22);
    c.add(lathe(prof, 24), shirt, { sx: bw, sz: depth });
    for (const s of [-1, 1]) c.add(G.ball, shirt, { x: s * 0.175 * bw, y: 0.47, sx: 0.07, sy: 0.065, sz: 0.07 });
    // cinto
    c.add(lathe([[0.157, -0.005], [0.16, 0.0], [0.16, 0.035], [0.157, 0.04]], 24), sh.belt, { sx: bw, sz: depth * 1.02 });
    c.add(roundedBox(0.05, 0.034, 0.012, 0.004), sh.gold, { y: 0.018, z: 0.158 * depth * 1.02 + 0.004 });
    // gola
    if (o.collar !== false) c.add(G.torus, shirtPlain, { y: 0.56, rx: Math.PI / 2 - 0.25, sx: 0.065, sy: 0.058, sz: 0.2, z: 0.012 });
    if (o.pattern === 'plaid' || o.collar === 'shirt') { // camisa social: botões
      for (let i = 0; i < 5; i++) c.add(G.ball, sh.teeth, { y: 0.1 + i * 0.09, z: 0.165 * depth + (i > 2 ? 0.01 : 0), sx: 0.007, sy: 0.007, sz: 0.004 });
    }
    // pescoço
    c.add(G.cyl, skin, { y: 0.6, sx: 0.048, sy: 0.12, sz: 0.05 });
    if (o.apron) {
      const ap = new THREE.MeshStandardMaterial({ color: o.apron, roughness: 0.9, normalMap: sh.knitN, normalScale: new THREE.Vector2(1, 1) });
      c.add(roundedBox(0.3, 0.56, 0.012, 0.005), ap, { y: 0.06, z: 0.158 * depth + 0.018, rx: -0.02 });
      c.add(G.torus, ap, { y: 0.5, z: 0.03, rx: Math.PI / 2 - 0.5, sx: 0.09, sy: 0.12, sz: 0.06 });
    }
    if (o.chain) c.add(G.torus, sh.gold, { y: 0.52, z: 0.035, rx: Math.PI / 2 - 0.45, sx: 0.085, sy: 0.1, sz: 0.06 });
    torso.add(c.build());
  }

  // ---------------------------------------------------------------- braços
  const arms = [];
  const LU = 0.28, LF = 0.25;
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(sx * 0.195 * bw, 0.465, 0);
    const cu = collector();
    if (o.sleeves === 'long') cu.add(limb(LU, 0.054 * bw, 0.044), shirtPlain);
    else {
      cu.add(limb(LU, 0.05 * bw, 0.04), skin);
      cu.add(limb(0.15, 0.06 * bw, 0.052 * bw), shirt, { y: 0.01 });
    }
    arm.add(cu.build());
    const fore = new THREE.Group(); fore.position.y = -LU; arm.add(fore);
    const cf = collector();
    cf.add(limb(LF, 0.042, 0.032), o.sleeves === 'long' ? shirtPlain : skin);
    if (o.sleeves === 'long') cf.add(G.cyl, shirtPlain, { y: -LF + 0.02, sx: 0.037, sy: 0.04, sz: 0.037 });
    fore.add(cf.build());
    const hand = new THREE.Group(); hand.position.y = -LF; fore.add(hand);
    const ch = collector();
    if (o.sleeves === 'long') ch.add(G.capsule, skin, { y: -0.005, sx: 0.03, sy: 0.02, sz: 0.03 });
    ch.add(roundedBox(0.032, 0.085, 0.082, 0.014), skin, { y: -0.042 });
    ch.add(roundedBox(0.028, 0.07, 0.076, 0.012), skin, { y: -0.105, x: sx * -0.004, rz: sx * 0.1 });
    ch.add(G.capsule, skin, { y: -0.045, z: 0.04, x: sx * -0.01, rx: 0.5, sx: 0.011, sy: 0.022, sz: 0.011 });
    hand.add(ch.build());
    torso.add(arm);
    arms.push({ arm, fore, hand, sx });
  }
  function poseArms() {
    for (const a of arms) {
      if (o.seated) {
        // mãos apoiadas na mesa à frente (coordenadas do tronco)
        const tgt = new THREE.Vector3(a.sx * 0.15, o.table + 0.035, 0.34).sub(new THREE.Vector3(0, hipY, 0)).applyAxisAngle(new THREE.Vector3(1, 0, 0), -lean);
        const [a1, a2] = armIK(0.465, 0, tgt.y, tgt.z, LU, LF);
        a.arm.rotation.set(-a1, -a.sx * 0.28, a.sx * 0.08);
        a.fore.rotation.set(-(a2 - a1), 0, 0);
        a.hand.rotation.set(-(Math.PI / 2 - a2) - 0.12, -a.sx * 1.35, 0);
      } else {
        a.arm.rotation.set(-0.06, 0, a.sx * 0.1);
        a.fore.rotation.set(-0.22, 0, 0);
        a.hand.rotation.set(-0.08, 0, -a.sx * 0.05);
      }
    }
  }
  poseArms();

  // ---------------------------------------------------------------- cabeça
  const head = new THREE.Group();
  head.position.y = 0.63;
  torso.add(head);
  const HC = 0.115; // centro do crânio acima do pivô
  const eyes = [], lids = [];
  {
    const c = collector();
    const hs = o.build === 'heavy' ? 1.06 : 1;
    c.add(G.skull, skin, { y: HC, sx: hs, sz: 1 });
    // orelhas
    for (const s of [-1, 1]) {
      c.add(G.ball, skin, { x: s * 0.104 * hs, y: HC + 0.0, z: -0.005, sx: 0.011, sy: 0.03, sz: 0.022, ry: s * 0.3 });
      c.add(G.torus, skin, { x: s * 0.107 * hs, y: HC + 0.002, z: -0.005, ry: Math.PI / 2, sx: 0.018, sy: 0.026, sz: 0.06 });
    }
    // nariz
    c.add(roundedBox(0.017, 0.04, 0.02, 0.008), skin, { y: HC - 0.004, z: 0.106, rx: -0.32 });
    c.add(G.ball, skin, { y: HC - 0.026, z: 0.114, sx: 0.0125, sy: 0.011, sz: 0.012 });
    for (const s of [-1, 1]) c.add(G.ball, skin, { x: s * 0.012, y: HC - 0.03, z: 0.107, sx: 0.009, sy: 0.007, sz: 0.008 });
    // boca (sorriso) e lábio de baixo
    c.add(G.smile, lips, { y: HC - 0.032, z: 0.107, rz: -Math.PI / 2 - 0.625, rx: -0.25 });
    c.add(G.capsule, lips, { y: HC - 0.068, z: 0.1, rz: Math.PI / 2, rx: -0.2, sx: 0.0042, sy: 0.009, sz: 0.0042 });
    // sobrancelhas
    for (const s of [-1, 1]) c.add(roundedBox(0.04, 0.009, 0.012, 0.004), brow, { x: s * 0.037, y: HC + 0.045, z: 0.099, rz: s * -0.12, ry: s * 0.2 });
    // barba / bigode
    if (o.beard) {
      const bg = new THREE.SphereGeometry(HEAD_R * 1.03, 32, 16, Math.PI / 2 - 1.4, 2.8, Math.PI * 0.6, Math.PI * 0.36);
      skullDeform(bg, HEAD_R * 1.03);
      { // abre espaço pra boca
        const p = bg.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          if (z > 0.06 && Math.abs(x) < 0.042 && y > -0.088 && y < -0.022) p.setXYZ(i, x * 0.85, y, z * 0.82);
        }
        bg.computeVertexNormals();
      }
      c.add(bg, hair, { y: HC });
    }
    if (o.beard || o.mustache) c.add(G.capsule, hair, { y: HC - 0.046, z: o.beard ? 0.117 : 0.11, rz: Math.PI / 2, rx: -0.3, sx: 0.0055, sy: 0.019, sz: 0.0055 });
    // cabelo
    const hairline = (x) => 0.072 - 0.085 * THREE.MathUtils.clamp((Math.abs(x) - 0.045) / 0.05, 0, 1);
    const hairShell = (rr, theta, line = true, bumpy = 0) => {
      const hg = new THREE.SphereGeometry(rr, 36, 18, 0, Math.PI * 2, 0, theta);
      const p = hg.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        if (line && v.z > 0.02 && v.y < hairline(v.x)) v.y = hairline(v.x) + (v.y - hairline(v.x)) * 0.08;
        if (bumpy) v.multiplyScalar(1 + (Math.sin(v.x * 180) * Math.sin(v.y * 150) * Math.sin(v.z * 170)) * bumpy);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      hg.computeVertexNormals();
      return hg;
    };
    const st = o.hairStyle;
    if (st === 'short' || st === 'cap' || st === 'long' || st === 'bun') {
      c.add(hairShell(HEAD_R * 1.06, Math.PI * 0.6, true, 0.004), hair, { y: HC + 0.004, sx: 0.94 * hs, sy: 1.1, sz: 1.04 });
    }
    if (st === 'long') {
      c.add(roundedBox(0.22, 0.3, 0.07, 0.03), hair, { y: HC - 0.12, z: -0.075, rx: 0.12 });
      for (const s of [-1, 1]) c.add(roundedBox(0.045, 0.22, 0.12, 0.02), hair, { x: s * 0.1, y: HC - 0.08, z: -0.02, rz: s * 0.06 });
      c.add(roundedBox(0.15, 0.04, 0.05, 0.018), hair, { y: HC + 0.07, z: 0.085, rx: -0.5 }); // franja
    }
    if (st === 'bun') c.add(G.ball, hair, { y: HC + 0.09, z: -0.085, sx: 0.05, sy: 0.048, sz: 0.05 });
    if (st === 'curly') {
      c.add(hairShell(HEAD_R * 1.08, Math.PI * 0.6, true, 0), hair, { y: HC + 0.004, sx: 0.95 * hs, sy: 1.1, sz: 1.05 });
      const rnd = (a, b) => a + Math.random() * (b - a);
      for (let i = 0; i < 70; i++) {
        const th = rnd(0, Math.PI * 0.55), ph = rnd(0, Math.PI * 2);
        const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
        if (z > 0.55 && y < 0.55) continue;
        const r = rnd(0.022, 0.032);
        c.add(G.ball, hair, { x: x * 0.115, y: HC + 0.01 + y * 0.13, z: z * 0.12 - 0.005, sx: r, sy: r, sz: r });
      }
    }
    if (st === 'bald' && o.fringe) { // coroa de cabelo baixinho atrás
      const fr = new THREE.SphereGeometry(HEAD_R * 1.025, 32, 8, Math.PI / 2 + 0.9, Math.PI * 2 - 1.8, Math.PI * 0.5, Math.PI * 0.13);
      c.add(fr, hair, { y: HC, sx: 0.9 * hs, sy: 1.12, sz: 1.08 });
    }
    if (st === 'cap' || o.hat) {
      const cm = new THREE.MeshStandardMaterial({ color: o.hat || '#b22222', roughness: 0.8, normalMap: sh.knitN, normalScale: new THREE.Vector2(0.25, 0.25) });
      c.add(new THREE.SphereGeometry(HEAD_R * 1.1, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), cm, { y: HC + 0.04, sx: 0.93 * hs, sy: 0.95, sz: 1.06, rx: -0.15 });
      const brimShape = new THREE.Shape();
      brimShape.absellipse(0, 0, 0.095, 0.08, 0, Math.PI, false);
      const brim = new THREE.ExtrudeGeometry(brimShape, { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 20 });
      c.add(brim, cm, { y: HC + 0.058, z: 0.09, rx: Math.PI / 2 - 0.22 });
      c.add(G.ball, cm, { y: HC + 0.155, z: -0.016, sx: 0.012, sy: 0.008, sz: 0.012 });
    }
    if (o.glasses) {
      for (const s of [-1, 1]) {
        c.add(G.torus, sh.glassFrame, { x: s * 0.038, y: HC + 0.016, z: 0.116, sx: 0.021, sy: 0.017, sz: 0.06 });
        c.add(new THREE.CircleGeometry(0.021, 16), sh.lens, { x: s * 0.038, y: HC + 0.016, z: 0.116, sy: 0.82 });
        c.add(roundedBox(0.004, 0.004, 0.11, 0.0015), sh.glassFrame, { x: s * 0.06 * hs + s * 0.004, y: HC + 0.02, z: 0.06, ry: -s * 0.1 });
      }
      c.add(roundedBox(0.018, 0.004, 0.004, 0.0015), sh.glassFrame, { y: HC + 0.02, z: 0.118 });
    }
    head.add(c.build({ recv: false }));
    // olhos (cada um gira pra olhar) e pálpebras (piscam)
    for (const s of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(s * 0.037, HC + 0.016, 0.087);
      const ball = new THREE.Mesh(G.eye, eyeMat(o.eyes));
      eg.add(ball);
      head.add(eg);
      eyes.push(eg);
      const lid = new THREE.Mesh(G.lid, skin);
      lid.position.copy(eg.position);
      lid.rotation.order = 'YXZ';
      head.add(lid);
      lids.push(lid);
    }
  }

  // plaquinha com o nome
  let tag = null;
  const headTopY = hipY + 0.63 + HC + 0.16;
  if (o.name) {
    const tex = new THREE.CanvasTexture(TX.label(o.name));
    tex.colorSpace = THREE.SRGBColorSpace;
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    tag.scale.set(0.5, 0.125, 1);
    tag.position.y = headTopY + 0.12;
    g.add(tag);
  }

  // ---------------------------------------------------------------- animação
  const seed = Math.random() * 10;
  const look = new THREE.Vector3();
  let hasLook = false;
  let nextBlink = 1 + Math.random() * 3, blinkT = -1;
  let gaze = { x: 0, y: 0 }, gazeGoal = { x: 0, y: 0 }, nextSaccade = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let lastT = 0;
  function setLids(k) { // 0 aberto, 1 fechado
    for (const l of lids) l.rotation.x = -0.62 + k * 1.05 + gaze.y * 0.4;
  }
  setLids(0);
  return {
    group: g, head, torso, arms, tag,
    headWorld(out = new THREE.Vector3()) { return head.getWorldPosition(out).add(new THREE.Vector3(0, HC + 0.22, 0)); },
    lookAt(v) { if (v) { look.copy(v); hasLook = true; } else hasLook = false; },
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
      // respiração
      const br = Math.sin(t * 1.7 + seed);
      torso.scale.set(1 + br * 0.006, 1 + br * 0.004, 1 + br * 0.014);
      if (!o.seated) { // troca o peso de perna
        const sw = Math.sin(t * 0.45 + seed);
        torso.rotation.z = sw * 0.025;
        legs[0].hip.rotation.z = -0.02 + sw * 0.02; legs[1].hip.rotation.z = 0.02 + sw * 0.02;
        for (const a of arms) a.fore.rotation.x = -0.22 + Math.sin(t * 0.9 + seed + a.sx) * 0.03;
      } else {
        for (const a of arms) a.hand.rotation.z = Math.sin(t * (2.2 + a.sx * 0.3) + seed) * 0.04; // tamborilando
      }
      // cabeça
      let yaw = Math.sin(t * 0.35 + seed) * 0.25, pitch = Math.sin(t * 0.5 + seed * 2) * 0.05 + (o.seated ? 0.1 : 0);
      if (hasLook) {
        head.getWorldPosition(tmp);
        const local = g.worldToLocal(tmp2.copy(look));
        const lp = g.worldToLocal(tmp.clone());
        yaw = Math.atan2(local.x - lp.x, local.z - lp.z);
        yaw = Math.max(-1.1, Math.min(1.1, yaw));
        pitch = -Math.atan2(local.y - lp.y - HC, Math.hypot(local.x - lp.x, local.z - lp.z)) * 0.6;
      }
      head.rotation.y += (yaw - head.rotation.y) * Math.min(1, dt * 3.5);
      head.rotation.x += (pitch - head.rotation.x) * Math.min(1, dt * 3.5);
      // olhos: pequenos movimentos rápidos
      if (t > nextSaccade) {
        nextSaccade = t + 0.6 + Math.random() * 2.2;
        gazeGoal = hasLook ? { x: THREE.MathUtils.clamp((yaw - head.rotation.y) * 0.8, -0.35, 0.35), y: 0 } : { x: (Math.random() - 0.5) * 0.5, y: (Math.random() - 0.5) * 0.2 };
      }
      gaze.x += (gazeGoal.x - gaze.x) * Math.min(1, dt * 18);
      gaze.y += (gazeGoal.y - gaze.y) * Math.min(1, dt * 18);
      for (const e of eyes) { e.rotation.y = gaze.x; e.rotation.x = -gaze.y; }
      // piscar
      if (blinkT < 0 && t > nextBlink) blinkT = 0;
      if (blinkT >= 0) {
        blinkT += dt;
        const k = blinkT < 0.07 ? blinkT / 0.07 : Math.max(0, 1 - (blinkT - 0.07) / 0.1);
        setLids(k);
        if (blinkT > 0.17) { blinkT = -1; nextBlink = t + 1.8 + Math.random() * 4; setLids(0); }
      } else setLids(0);
    }
  };
}
