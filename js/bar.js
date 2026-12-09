// O bar: sala, balcão, prateleiras, neon, jukebox, mesas, cantinho da TV com sofá e a turma.
// As luzes vão num registro com "nível" (1 sempre, 2 média, 3 alta) pro menu de gráficos.
import * as THREE from 'three';
import * as TX from './textures.js';
import { buildPerson } from './people.js';
import { roundedBox, collector, lathe, smoothProfile } from './geo.js';
import { buildKitchen } from './kitchen.js';
import { prop, AREA } from './models.js';

export const ROOM = { minX: -12, maxX: 12, minZ: -6, maxZ: 10, h: 3.6 };
export const POOL_POS = new THREE.Vector3(-7.4, 0, 0.6);
export const TRUCO_POS = new THREE.Vector3(6.8, 0, 0.6);
export const HOCKEY_POS = new THREE.Vector3(-7.2, 0, 6.6);
export const CHESS_POS = new THREE.Vector3(8.6, 0, 6.6);
export const CHECKERS_POS = new THREE.Vector3(4.9, 0, 6.6);
export const DOMINO_POS = new THREE.Vector3(-2.4, 0, 6.9);
export const GAME_TABLE_Y = 0.74;
export const TV_POS = new THREE.Vector3(ROOM.minX + 0.08, 1.62, -3.7);   // cantinho da TV (noroeste)
export const TRUCO_TABLE = { r: 0.78, topY: 0.76, seatR: 1.02 };
// cozinha: sala atrás da parede do fundo, entrando por uma porta vaivém
export const DOOR = { x0: 5.4, x1: 6.6, h: 2.35 };
export const KITCHEN = { minX: 2.6, maxX: 10.4, minZ: -10.4, maxZ: ROOM.minZ, h: 3.0 };
// o jogador (e a câmera em 3ª pessoa) pode estar aqui?
export function inside(x, z, m = 0) {
  if (x > ROOM.minX + m && x < ROOM.maxX - m && z > ROOM.minZ + m && z < ROOM.maxZ - m) return true;
  if (x > KITCHEN.minX + m && x < KITCHEN.maxX - m && z > KITCHEN.minZ + m && z <= KITCHEN.maxZ) return true;
  return x > DOOR.x0 + m && x < DOOR.x1 - m && z > ROOM.minZ - 0.4 && z < ROOM.minZ + 0.4;
}

function std(opts) { return new THREE.MeshStandardMaterial(opts); }
function mesh(geo, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = cast; m.receiveShadow = recv;
  return m;
}
const rb = roundedBox;

export function buildBar(scene) {
  const colliders = [];
  const interactables = [];
  const updaters = [];
  const addBox = (cx, cz, w, d) => colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

  const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ, H = ROOM.h;
  const CZ = (ROOM.minZ + ROOM.maxZ) / 2;
  const seats = [];
  // luzes: { light, tier } — tier 1 sempre acesa, 2 a partir de "média", 3 só em "alta"
  const lights = [];
  const addLight = (l, tier = 1) => { lights.push({ light: l, tier }); scene.add(l); if (l.target) scene.add(l.target); return l; };
  // superfícies onde dá pra largar item: { minX,maxX,minZ,maxZ,y } ou { x,z,r,y }
  const surfaces = [];
  let mirror = null; // espelho atrás do balcão (o menu de gráficos troca por um reflexo de verdade)

  // ---------------------------------------------------------------- materiais
  const M = {
    floor: TX.pbrMaterial(TX.woodPlanks('#7a4526', 1024, 1024, 12), [W / 2.6, D / 2.6], { normal: 3, roughness: 0.85 }),
    checker: TX.pbrMaterial(TX.checker(512, 512, 8), [4.5, 1.3], { normal: 3, roughness: 1 }),
    brick: TX.pbrMaterial(TX.bricks(512, 512), [W / 3.2, (H - 1.1) / 1.6], { normal: 4, normalScale: 1.2, roughness: 1 }),
    wallpaper: TX.pbrMaterial(TX.wallpaper('#7a3624', '#62281a', '#c89650'), [1, 1], { roughness: 0.9 }),
    wainscot: TX.pbrMaterial(TX.wainscot('#5e351b', 512, 256, 8), [W / 2.4, 1], { normal: 2.5, roughness: 1 }),
    ceiling: TX.pbrMaterial(TX.woodPlanks('#8a5a36', 512, 512, 8), [W / 3.2, D / 3.2], { normal: 2.5, roughness: 1 }),
    beam: TX.pbrMaterial(TX.woodGrain('#3a2010', 256, 256), [1, 6], { normal: 2, roughness: 1 }),
    darkWood: TX.pbrMaterial(TX.woodGrain('#2e170a', 256, 256), [1, 1], { normal: 2, roughness: 0.9 }),
    varnish: TX.pbrMaterial(TX.woodGrain('#4a230f', 512, 256), [1, 1], { normal: 1.5, normalScale: 0.5, roughness: 0.7 }),
    counterFront: TX.pbrMaterial(TX.wainscot('#3b1e0e', 512, 256, 10), [2.2, 1], { normal: 3, roughness: 1 }),
    chairWood: TX.pbrMaterial(TX.woodGrain('#5a2f16', 256, 256), [1, 1], { normal: 1.5, normalScale: 0.6, roughness: 0.75 }),
    redLeather: TX.pbrMaterial(TX.leather('#7a1a1a'), [3, 3], { normal: 2, normalScale: 0.6, roughness: 1 }),
    sofaLeather: TX.pbrMaterial(TX.leather('#8a4a22'), [2.5, 2.5], { normal: 1.5, normalScale: 0.5, roughness: 0.75 }),
    velvet: TX.pbrMaterial(TX.fabric(128, 128, 'weave'), [8, 8], { normal: 1, normalScale: 0.3, roughness: 1, color: '#7a1f2b', side: THREE.DoubleSide }),
    knit: TX.pbrMaterial(TX.knit('#d2a64e'), [3, 3], { normal: 2, normalScale: 0.6, roughness: 1, side: THREE.DoubleSide }),
    cushionA: TX.pbrMaterial(TX.fabric(128, 128, 'weave'), [3, 3], { normal: 1, normalScale: 0.4, roughness: 1, color: '#2f5d4a' }),
    cushionB: TX.pbrMaterial(TX.fabric(128, 128, 'knit'), [3, 3], { normal: 1, normalScale: 0.4, roughness: 1, color: '#d8b46a' }),
    shade: std({ color: '#f3d9a8', emissive: '#ffb45a', emissiveIntensity: 0.55, roughness: 1, side: THREE.DoubleSide }),
    chrome: std({ color: '#d6d6d6', metalness: 1, roughness: 0.18 }),
    brass: std({ color: '#c99a3c', metalness: 1, roughness: 0.28 }),
    iron: std({ color: '#1c1c1e', metalness: 0.7, roughness: 0.45 }),
    black: std({ color: '#0d0d0f', roughness: 0.3, metalness: 0.3 }),
    enamel: std({ color: '#1f4a32', roughness: 0.3, metalness: 0.2 }),
    enamelIn: std({ color: '#f5efe0', roughness: 0.5, side: THREE.BackSide }),
    terracotta: TX.pbrMaterial(TX.plaster('#a4512c', 128, 128), [2, 1], { normal: 2, roughness: 1 }),
    soil: std({ color: '#2a1a10', roughness: 1 }),
    glass: std({ color: '#ffffff', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    door: TX.pbrMaterial(TX.doorPanel('#4a2a16'), [1, 1], { normal: 4, roughness: 1 })
  };
  const woodTop = M.varnish;
  // mesas 3D: tampo laranja vira madeira, pé cinza vira ferro escuro
  const TABLE_COLORS = [[AREA.mesaTampo, '#8a5530'], [AREA.metalClaro, '#3c3a3a']];
  const woodFront = M.darkWood;
  const chrome = M.chrome, brass = M.brass;

  // ---------------------------------------------------------------- chão / paredes / teto
  const floor = mesh(new THREE.PlaneGeometry(W, D), M.floor, { z: CZ, cast: false, rx: -Math.PI / 2 });
  scene.add(floor);
  const chk = mesh(new THREE.PlaneGeometry(9, 2.6), M.checker, { cast: false, rx: -Math.PI / 2 });
  chk.position.set(-2.4, 0.003, -3.5);
  scene.add(chk);

  const wallDefs = [
    { w: W, x: 0, z: ROOM.minZ, ry: 0, mat: M.brick, tile: [3.2, 1.6], door: DOOR }, // norte (balcão) com a porta da cozinha
    { w: W, x: 0, z: ROOM.maxZ, ry: Math.PI, mat: M.wallpaper, tile: [1.7, 1.7] },   // sul (entrada)
    { w: D, x: ROOM.minX, z: CZ, ry: Math.PI / 2, mat: M.wallpaper, tile: [1.7, 1.7] }, // oeste (sinuca)
    { w: D, x: ROOM.maxX, z: CZ, ry: -Math.PI / 2, mat: M.wallpaper, tile: [1.7, 1.7] } // leste (truco)
  ];
  // material com a textura repetida na medida do pedaço de parede (não estica)
  const tiled = (base, w, h, tw, th) => {
    const m = base.clone();
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (base[k]) { m[k] = base[k].clone(); m[k].repeat.set(w / tw, h / th); m[k].needsUpdate = true; }
    return m;
  };
  for (const wd of wallDefs) {
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), wd.ry);
    const t = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), wd.ry);
    // pedaços ao longo da parede (u = posição ao longo dela, a partir do centro)
    const at = (u, off, y) => ({ x: wd.x + t.x * u + n.x * off, y, z: wd.z + t.z * u + n.z * off, ry: wd.ry });
    let spans = [[-wd.w / 2, wd.w / 2]];
    if (wd.door) {
      const u0 = (wd.door.x0 - wd.x) * t.x, u1 = (wd.door.x1 - wd.x) * t.x;
      spans = [[-wd.w / 2, Math.min(u0, u1)], [Math.max(u0, u1), wd.w / 2]];
      // verga em cima da porta
      const lw = Math.abs(u1 - u0), lh = H - wd.door.h, lu = (u0 + u1) / 2;
      scene.add(mesh(new THREE.PlaneGeometry(lw, lh), tiled(wd.mat, lw, lh, ...wd.tile), { ...at(lu, 0, wd.door.h + lh / 2), cast: false }));
      scene.add(mesh(rb(lw, 0.1, 0.1, 0.04), M.darkWood, { ...at(lu, 0.03, H - 0.05), cast: false }));
    }
    for (const [ua, ub] of spans) {
      const w = ub - ua, u = (ua + ub) / 2;
      scene.add(mesh(new THREE.PlaneGeometry(w, H - 1.1), tiled(wd.mat, w, H - 1.1, ...wd.tile), { ...at(u, 0, 1.1 + (H - 1.1) / 2), cast: false }));
      scene.add(mesh(new THREE.PlaneGeometry(w, 1.1), tiled(M.wainscot, w, 1.1, 2.4, 1.1), { ...at(u, 0.01, 0.55), cast: false }));
      scene.add(mesh(rb(w, 0.07, 0.06, 0.02), M.darkWood, { ...at(u, 0.03, 1.12), cast: false }));   // cimalha do lambri
      scene.add(mesh(rb(w, 0.13, 0.03, 0.01), M.darkWood, { ...at(u, 0.02, 0.065), cast: false }));  // rodapé
      scene.add(mesh(rb(w, 0.1, 0.1, 0.04), M.darkWood, { ...at(u, 0.03, H - 0.05), cast: false }));  // moldura do teto
    }
  }

  scene.add(mesh(new THREE.PlaneGeometry(W, D), M.ceiling, { y: H, z: CZ, cast: false, rx: Math.PI / 2 }));
  for (let x = ROOM.minX + 2; x < ROOM.maxX; x += 3) {
    scene.add(mesh(rb(0.22, 0.25, D, 0.02), M.beam, { x, y: H - 0.125, z: CZ, cast: false }));
  }

  // ---------------------------------------------------------------- iluminação
  // Aconchego = pouca luz geral e várias "poças" de luz quente (pendentes, arandelas, velas).
  const hemi = addLight(new THREE.HemisphereLight(0xffd6a8, 0x4a2a16, 0.72), 1);
  const amb = addLight(new THREE.AmbientLight(0x7a4c2e, 0.36), 1);
  hemi.userData.base = hemi.intensity; amb.userData.base = amb.intensity;

  const bulbMat = (color = 0xffc070) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  // luminária pendente de esmalte (sino)
  const bellGeo = lathe(smoothProfile([[0.24, -0.2], [0.2, -0.16], [0.12, -0.07], [0.06, -0.02], [0.02, 0.0]], 16), 28);
  function hangingLamp(x, z, len, color = 0xffd08a) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, len), M.black, { y: H - len / 2, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), M.black, { y: H - 0.01, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), brass, { y: H - len - 0.01, cast: false }));
    g.add(mesh(bellGeo, M.enamel, { y: H - len, cast: false }));
    g.add(mesh(bellGeo, M.enamelIn, { y: H - len, cast: false }));
    g.add(mesh(new THREE.SphereGeometry(0.05, 16, 10), bulbMat(color), { y: H - len - 0.12, cast: false }));
    g.position.set(x, 0, z);
    scene.add(g);
    return H - len - 0.15;
  }
  // pendente de gaiola com lâmpada de filamento (Edison)
  const edisonGeo = lathe(smoothProfile([[0.0001, -0.11], [0.04, -0.1], [0.06, -0.06], [0.054, -0.01], [0.022, 0.025], [0.019, 0.045]], 10), 18);
  const halo = (() => { // brilho em volta da lâmpada (sprite aditivo)
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,200,120,0.9)'); gr.addColorStop(0.3, 'rgba(255,170,80,0.35)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const haloMat = new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true });
  const addHalo = (parent, y, s = 0.42) => { const sp = new THREE.Sprite(haloMat); sp.position.y = y; sp.scale.set(s, s, s); parent.add(sp); return sp; };
  function edisonPendant(x, z, len, { tier = 1, intensity = 4.5, dist = 6, color = 0xffb868 } = {}) {
    const g = new THREE.Group();
    const y = H - len;
    g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, len), M.black, { y: H - len / 2, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14), brass, { y: H - 0.01, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.07, 12), brass, { y: y - 0.02, cast: false }));
    g.add(mesh(edisonGeo, bulbMat(0xffc068), { y: y - 0.065, cast: false }));
    addHalo(g, y - 0.13);
    g.position.set(x, 0, z);
    scene.add(g);
    const pl = new THREE.PointLight(color, intensity, dist, 1.5);
    pl.position.set(x, y - 0.18, z);
    addLight(pl, tier);
    return pl;
  }

  // luz da sinuca (luminária comprida)
  const POOL_LIGHT = { y: 2.9, i: 34, a: 1.0, p: 0.5 }; // altura da fonte, intensidade, abertura, penumbra
  {
    const g = new THREE.Group();
    g.add(mesh(rb(1.7, 0.14, 0.36, 0.05), M.enamel, { y: 1.82, cast: false }));
    g.add(mesh(rb(1.76, 0.03, 0.4, 0.012), brass, { y: 1.75, cast: false }));
    for (const sx of [-0.55, 0, 0.55]) g.add(mesh(new THREE.BoxGeometry(0.42, 0.01, 0.28), bulbMat(0xfff1cf), { x: sx, y: 1.74, cast: false }));
    for (const sx of [-0.7, 0.7]) g.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, H - 1.89), M.black, { x: sx, y: (H + 1.89) / 2, cast: false }));
    g.position.copy(POOL_POS);
    scene.add(g);
    // A fonte fica bem acima da luminária (perto do teto), com cone aberto: a luz chega quase igual
    // no meio e nas pontas do pano, sem estourar o centro nem deixar as caçapas no escuro.
    const spot = new THREE.SpotLight(0xffe8c0, POOL_LIGHT.i, 7, POOL_LIGHT.a, POOL_LIGHT.p, 1.6);
    spot.position.set(POOL_POS.x, POOL_LIGHT.y, POOL_POS.z);
    spot.target.position.set(POOL_POS.x, 0, POOL_POS.z);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.camera.near = 0.2;
    addLight(spot, 1);
  }
  // luz do truco
  {
    const y = hangingLamp(TRUCO_POS.x, TRUCO_POS.z, 1.35);
    const spot = new THREE.SpotLight(0xffd090, 16, 6, Math.PI / 2.8, 0.6, 1.5);
    spot.position.set(TRUCO_POS.x, y, TRUCO_POS.z);
    spot.target.position.set(TRUCO_POS.x, 0, TRUCO_POS.z);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.camera.near = 0.2;
    addLight(spot, 1);
  }
  // luzes do balcão
  for (const x of [-5, -2.4, 0.2]) {
    const y = hangingLamp(x, -4.25, 1.0, 0xffc070);
    const pl = new THREE.PointLight(0xffa850, 3.6, 5, 1.6);
    pl.position.set(x, y - 0.05, -4.25);
    addLight(pl, 1);
  }
  // pendentes de filamento: em cima das mesinhas redondas (luz baixa = clima de boteco),
  // do air hockey e das mesas de jogo
  for (const [x, z] of [[-3.4, 1.9], [2.6, 2.2], [-0.4, 4.2]]) edisonPendant(x, z, 1.25, { intensity: 3.6, dist: 5.5 });
  edisonPendant(HOCKEY_POS.x, HOCKEY_POS.z, 0.9, { intensity: 6, dist: 7 });
  edisonPendant(0.3, 0.6, 1.0, { intensity: 4, dist: 6.5 });
  for (const p of [CHESS_POS, CHECKERS_POS, DOMINO_POS]) edisonPendant(p.x, p.z, 1.3, { tier: 2, intensity: 2.6, dist: 4.5 });

  // ---------------------------------------------------------------- balcão
  const counterX = -2.4, counterZ = -4.3, counterW = 7.2;
  scene.add(mesh(rb(counterW, 1.0, 0.6, 0.03), M.counterFront, { x: counterX, y: 0.5, z: counterZ }));
  scene.add(mesh(rb(counterW + 0.14, 0.07, 0.8, 0.03), woodTop, { x: counterX, y: 1.04, z: counterZ + 0.04 }));
  scene.add(mesh(rb(counterW + 0.02, 0.12, 0.06, 0.02), M.darkWood, { x: counterX, y: 0.06, z: counterZ + 0.3 })); // rodapé do balcão
  for (let i = 0; i <= 8; i++) { // pilastras
    scene.add(mesh(rb(0.08, 0.9, 0.04, 0.012), M.darkWood, { x: counterX - counterW / 2 + 0.05 + i * (counterW - 0.1) / 8, y: 0.53, z: counterZ + 0.31 }));
  }
  {
    const footRail = mesh(new THREE.CylinderGeometry(0.025, 0.025, counterW, 16), brass, { x: counterX, y: 0.2, z: counterZ + 0.44, cast: false, rz: Math.PI / 2 });
    scene.add(footRail);
    for (let i = 0; i < 6; i++) scene.add(mesh(rb(0.03, 0.06, 0.14, 0.01), brass, { x: counterX - counterW / 2 + 0.4 + i * (counterW - 0.8) / 5, y: 0.2, z: counterZ + 0.37, cast: false }));
  }
  addBox(counterX, counterZ, counterW + 0.2, 0.9);
  surfaces.push({ minX: counterX - counterW / 2 - 0.07, maxX: counterX + counterW / 2 + 0.07, minZ: counterZ - 0.36, maxZ: counterZ + 0.44, y: 1.075 });
  // fechamento do balcão até a parede (lado leste)
  scene.add(mesh(rb(0.6, 1.0, 1.3, 0.03), M.counterFront, { x: counterX + counterW / 2 - 0.3, y: 0.5, z: -5.3 }));
  scene.add(mesh(rb(0.68, 0.07, 1.36, 0.03), woodTop, { x: counterX + counterW / 2 - 0.3, y: 1.04, z: -5.3 }));
  addBox(counterX + counterW / 2 - 0.3, -5.3, 0.7, 1.4);
  surfaces.push({ minX: counterX + counterW / 2 - 0.64, maxX: counterX + counterW / 2 + 0.04, minZ: -5.98, maxZ: -4.62, y: 1.075 });
  surfaces.push({ minX: counterX - 0.3 - 3.25, maxX: counterX - 0.3 + 3.25, minZ: ROOM.minZ + 0.01, maxZ: ROOM.minZ + 0.43, y: 0.945 });
  // armário de trás (back bar)
  scene.add(mesh(rb(6.4, 0.9, 0.36, 0.02), M.counterFront, { x: counterX - 0.3, y: 0.45, z: ROOM.minZ + 0.2 }));
  scene.add(mesh(rb(6.5, 0.05, 0.42, 0.015), woodTop, { x: counterX - 0.3, y: 0.92, z: ROOM.minZ + 0.22 }));
  // caixa registradora
  {
    const g = new THREE.Group();
    g.add(mesh(rb(0.36, 0.14, 0.3, 0.02), brass, { y: 0.07 }));
    g.add(mesh(rb(0.32, 0.16, 0.16, 0.02), brass, { y: 0.2, z: -0.06, rx: -0.4 }));
    g.add(mesh(rb(0.2, 0.08, 0.02, 0.01), M.black, { y: 0.31, z: -0.1 }));
    for (let i = 0; i < 12; i++) g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), std({ color: '#f2ead8' }), { x: -0.1 + (i % 4) * 0.066, y: 0.21 + Math.floor(i / 4) * 0.04, z: 0.03 - Math.floor(i / 4) * 0.03, rx: -0.4, cast: false }));
    g.position.set(counterX + 2.7, 1.075, counterZ - 0.1);
    g.rotation.y = -0.25;
    scene.add(g);
  }

  // banquetas (assento de couro)
  {
    const seatGeo = lathe(smoothProfile([[0.0001, 0.0], [0.17, 0.0], [0.2, 0.02], [0.205, 0.05], [0.19, 0.075], [0.12, 0.09], [0.0001, 0.092]], 14), 28);
    const baseGeo = lathe([[0.0001, 0], [0.22, 0], [0.22, 0.012], [0.2, 0.03], [0.05, 0.045], [0.0001, 0.05]], 28);
    const c = collector();
    c.add(seatGeo, M.redLeather, { y: 0.72 });
    c.add(new THREE.CylinderGeometry(0.11, 0.13, 0.03, 20), chrome, { y: 0.71 });
    c.add(new THREE.CylinderGeometry(0.028, 0.028, 0.7, 14), chrome, { y: 0.37 });
    c.add(new THREE.TorusGeometry(0.15, 0.012, 8, 24), chrome, { y: 0.3, rx: Math.PI / 2 });
    for (let k = 0; k < 4; k++) c.add(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6), chrome, { y: 0.3, x: Math.cos(k * Math.PI / 2) * 0.075, z: Math.sin(k * Math.PI / 2) * 0.075, rz: Math.PI / 2, ry: -k * Math.PI / 2 });
    c.add(baseGeo, chrome, {});
    const stoolSeat = std({ color: '#8a1c1c', roughness: 0.5 });
    // banqueta 3D (Quaternius) com assento de couro vermelho; senão a procedural
    const stool = prop('banqueta_bar', { size: [0.44, 0.82, 0.44] }) || c.build();
    stool.traverse(o => { if (o.isMesh && o.material.name === 'Cushin') o.material = stoolSeat; });
    for (let i = 0; i < 6; i++) {
      const x = counterX - counterW / 2 + 0.7 + i * 1.15;
      const g = stool.clone();
      g.position.set(x, 0, counterZ + 0.85);
      scene.add(g);
      addBox(x, counterZ + 0.85, 0.36, 0.36);
    }
  }

  // ---------------------------------------------------------------- prateleiras e garrafas
  {
    const sx = counterX - 0.3, wz = ROOM.minZ;
    // espelho com moldura
    const mirrorMesh = mesh(new THREE.PlaneGeometry(6.4, 1.5), std({ color: '#2b3440', metalness: 1, roughness: 0.08 }), { x: sx, y: 1.95, z: wz + 0.02, cast: false });
    scene.add(mirrorMesh);
    mirror = { mesh: mirrorMesh, w: 6.4, h: 1.5 };
    for (const [w, h, x, y] of [[6.6, 0.1, sx, 2.75], [6.6, 0.1, sx, 1.15], [0.1, 1.7, sx - 3.25, 1.95], [0.1, 1.7, sx + 3.25, 1.95]]) {
      scene.add(mesh(rb(w, h, 0.06, 0.02), M.darkWood, { x, y, z: wz + 0.04, cast: false }));
    }
    const bottleProfiles = {
      wine: [[0.0001, 0], [0.034, 0], [0.036, 0.006], [0.036, 0.19], [0.03, 0.23], [0.014, 0.26], [0.012, 0.32], [0.014, 0.325], [0.0001, 0.33]],
      liquor: [[0.0001, 0], [0.04, 0], [0.042, 0.006], [0.042, 0.16], [0.036, 0.19], [0.016, 0.205], [0.014, 0.25], [0.0001, 0.255]],
      tall: [[0.0001, 0], [0.03, 0], [0.032, 0.006], [0.032, 0.22], [0.02, 0.26], [0.011, 0.29], [0.011, 0.35], [0.0001, 0.355]]
    };
    const geos = {};
    for (const k in bottleProfiles) geos[k] = lathe(bottleProfiles[k], 18);
    const glassCols = ['#1f6b2a', '#6d3a1a', '#c8a050', '#1b4fa0', '#a3124f', '#dcdcdc', '#5e3a20', '#2f5f1a', '#e08a00'];
    const glassMats = glassCols.map(col => std({ color: col, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.82, emissive: col, emissiveIntensity: 0.06 }));
    const labels = [['Serra Azul', '#f4ecd8', '#1b3b6b'], ['Velho Zé', '#1d1d1d', '#e8c26a'], ['Canarinho', '#f2d200', '#0a5a2a'], ['Bodega', '#7a1020', '#f4e3c0'], ['Fada Verde', '#0f3d1a', '#9bff7a'], ['Pinga Boa', '#e9e2cc', '#7a2a10']];
    const labelMats = labels.map(([t, bg, fg]) => std({ map: TX.toTexture(TX.bottleLabel(t, bg, fg)), roughness: 0.6 }));
    const capMats = [std({ color: '#b8932f', metalness: 1, roughness: 0.3 }), std({ color: '#7a1010', roughness: 0.4 }), std({ color: '#111', roughness: 0.5 })];
    const labelGeo = (r, h) => new THREE.CylinderGeometry(r, r, h, 18, 1, true, -1.1, 2.2);
    for (const sy of [1.35, 1.85, 2.35]) {
      scene.add(mesh(rb(6.6, 0.04, 0.32, 0.012), M.darkWood, { x: sx, y: sy, z: wz + 0.17 }));
      for (const bx of [-3.2, 3.2]) scene.add(mesh(rb(0.04, 0.12, 0.25, 0.01), brass, { x: sx + bx, y: sy - 0.07, z: wz + 0.15, cast: false }));
      const c = collector();
      for (let x = sx - 3.15; x < sx + 3.1; x += 0.15 + Math.random() * 0.1) {
        const types = Object.keys(geos);
        const tp = types[Math.floor(Math.random() * types.length)];
        const gm = glassMats[Math.floor(Math.random() * glassMats.length)];
        const z = wz + 0.17 + (Math.random() - 0.5) * 0.1;
        const y = sy + 0.02;
        const sc = 0.85 + Math.random() * 0.3;
        c.add(geos[tp], gm, { x, y, z, sx: 1, sy: sc, sz: 1 });
        const r = tp === 'liquor' ? 0.043 : tp === 'wine' ? 0.037 : 0.033;
        if (Math.random() < 0.85) c.add(labelGeo(r, 0.08), labelMats[Math.floor(Math.random() * labelMats.length)], { x, y: y + 0.09 * sc, z });
        const top = (tp === 'liquor' ? 0.255 : tp === 'wine' ? 0.33 : 0.355) * sc;
        c.add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.035, 10), capMats[Math.floor(Math.random() * capMats.length)], { x, y: y + top - 0.012, z });
      }
      const grp = c.build({ cast: false, recv: false });
      scene.add(grp);
    }
  }
  // chopeira e copos em cima do balcão
  {
    const tap = new THREE.Group();
    tap.add(mesh(lathe(smoothProfile([[0.0001, 0], [0.09, 0], [0.09, 0.01], [0.05, 0.03], [0.045, 0.3], [0.06, 0.34], [0.0001, 0.35]], 12), 20), chrome, { y: 1.075 }));
    tap.add(mesh(rb(0.5, 0.08, 0.08, 0.035), chrome, { y: 1.4 }));
    const handleCols = ['#1a1a1a', '#7a1010', '#0e3a6a'];
    [-0.15, 0, 0.15].forEach((sx, i) => {
      tap.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), chrome, { x: sx, y: 1.39, z: 0.08, rx: Math.PI / 2 }));
      tap.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.05, 10), chrome, { x: sx, y: 1.36, z: 0.13 }));
      tap.add(mesh(lathe([[0.0001, 0], [0.012, 0], [0.018, 0.12], [0.022, 0.16], [0.0001, 0.17]], 12), std({ color: handleCols[i], roughness: 0.3 }), { x: sx, y: 1.42, z: 0.12 }));
    });
    tap.add(mesh(rb(0.5, 0.02, 0.2, 0.008), chrome, { y: 1.085, z: 0.1 }));
    tap.position.set(-1.2, 0, counterZ - 0.15);
    scene.add(tap);
    const tulip = lathe(smoothProfile([[0.0001, 0], [0.03, 0], [0.032, 0.01], [0.012, 0.03], [0.012, 0.05], [0.035, 0.09], [0.042, 0.16], [0.038, 0.22]], 16), 20);
    const beerGeo = lathe(smoothProfile([[0.0001, 0.055], [0.033, 0.09], [0.039, 0.16], [0.036, 0.2]], 10).concat([[0.0001, 0.2]]), 20);
    const beer = std({ color: '#e8a317', transparent: true, opacity: 0.88, emissive: '#7a4a00', emissiveIntensity: 0.35, roughness: 0.1 });
    const foam = std({ color: '#fffaf0', roughness: 0.9 });
    const glassM = std({ color: '#ffffff', transparent: true, opacity: 0.18, roughness: 0.03, side: THREE.DoubleSide, depthWrite: false });
    for (const x of [-4.6, -3.1, 0.3]) {
      const g = new THREE.Group();
      g.add(mesh(beerGeo, beer, { cast: false }));
      g.add(mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.025, 18), foam, { y: 0.21, cast: false }));
      g.add(mesh(tulip, glassM, { cast: false }));
      g.position.set(x, 1.075, counterZ + 0.1);
      scene.add(g);
    }
    // porta-guardanapo e amendoim
    scene.add(mesh(rb(0.12, 0.1, 0.05, 0.01), chrome, { x: -3.8, y: 1.125, z: counterZ + 0.05 }));
    scene.add(mesh(rb(0.1, 0.08, 0.035, 0.005), std({ color: '#f4f0e6', roughness: 0.9 }), { x: -3.8, y: 1.14, z: counterZ + 0.05, cast: false }));
    const bowl = lathe(smoothProfile([[0.0001, 0], [0.04, 0], [0.07, 0.03], [0.075, 0.045]], 8), 20);
    scene.add(mesh(bowl, std({ color: '#d9d2c2', roughness: 0.3, side: THREE.DoubleSide }), { x: -1.9, y: 1.075, z: counterZ + 0.12, cast: false }));
    const nuts = collector();
    const nutM = std({ color: '#b97a2e', roughness: 0.6 });
    for (let i = 0; i < 16; i++) nuts.add(new THREE.SphereGeometry(0.012, 8, 6), nutM, { x: (Math.random() - 0.5) * 0.08, y: 0.035 + Math.random() * 0.01, z: (Math.random() - 0.5) * 0.08, sx: 1, sy: 0.75, sz: 1.3, ry: Math.random() * 3 });
    const ng = nuts.build({ cast: false }); ng.position.set(-1.9, 1.075, counterZ + 0.12); scene.add(ng);
  }

  // bartender
  const bartender = buildPerson({ seated: false, name: 'Seu Zé', look: { skin: '#8d5a3b', hair: 'curto', hairColor: '#151010', beard: 'cheia', brows: 'grossa', nose: 'batata', top: 'avental', topColor: '#f2f2f2', topColor2: '#5a1d1d', bottom: 'calca', bottomColor: '#222', build: 'forte' } });
  bartender.group.position.set(-2.4, 0, -5.25);
  scene.add(bartender.group);
  updaters.push(bartender.update);
  interactables.push({ id: 'bar', pos: new THREE.Vector3(counterX, 1, counterZ + 0.4), radius: 1.6, label: 'E — pedir uma gelada pro Seu Zé', person: bartender, along: { axis: 'x', half: counterW / 2 } });

  // ---------------------------------------------------------------- neon
  function neonSign(text, color, w, h, pos, ry, lightColor) {
    const tex = TX.toTexture(TX.neonText(text, color), [1, 1]);
    const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), { cast: false, recv: false });
    m.position.copy(pos); m.rotation.y = ry;
    scene.add(m);
    if (lightColor) {
      const pl = new THREE.PointLight(lightColor, 3, 4, 1.8);
      const n = new THREE.Vector3(0, 0, 0.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      pl.position.copy(pos).add(n);
      addLight(pl, 2);
    }
    return m;
  }
  const mainNeon = neonSign('RESENTEC', '#ff2e88', 3.6, 0.9, new THREE.Vector3(-2.6, 3.05, ROOM.minZ + 0.06), 0, 0xff2e88);
  neonSign('SINUCA', '#00d0ff', 2.2, 0.55, new THREE.Vector3(ROOM.minX + 0.05, 2.78, POOL_POS.z), Math.PI / 2, 0x00b7ff);
  neonSign('TRUCO', '#ffcc00', 2.0, 0.5, new THREE.Vector3(ROOM.maxX - 0.05, 2.7, 0.6), -Math.PI / 2, 0xffaa00);
  neonSign('aberto', '#7dff6b', 1.0, 0.25, new THREE.Vector3(2.6, 2.2, ROOM.maxZ - 0.05), Math.PI, null);
  updaters.push((t) => {
    const f = (Math.sin(t * 23) > 0.97 || (t % 7 > 6.7 && t % 7 < 6.85)) ? 0.4 : 1;
    mainNeon.material.opacity = f;
  });

  // ---------------------------------------------------------------- pôsteres (com moldura)
  const posters = [
    ['TRUCO\nTODA\nQUINTA', 'mesa do fundo\nmanilha pela vira', '#9b1b30', '#ffe3a3', new THREE.Vector3(ROOM.maxX - 0.04, 1.95, -1.6), -Math.PI / 2],
    ['TORNEIO\nDE\nSINUCA', 'sábado 20h\ninscrição no balcão', '#14325c', '#ffd27a', new THREE.Vector3(ROOM.minX + 0.04, 1.95, 3.6), Math.PI / 2],
    ['CHOPP\nEM\nDOBRO', 'happy hour\n18h às 20h', '#c76b00', '#fff3d6', new THREE.Vector3(-5.9, 1.95, ROOM.maxZ - 0.04), Math.PI],
    ['SAMBA\nNA\nLAJE', 'domingo\ntraga seu pandeiro', '#2a5d34', '#ffe9b0', new THREE.Vector3(5.8, 1.95, ROOM.maxZ - 0.04), Math.PI]
  ];
  for (const [t, s, bg, fg, pos, ry] of posters) {
    const g = new THREE.Group();
    g.add(mesh(rb(0.8, 1.08, 0.04, 0.012), M.darkWood, { cast: false }));
    g.add(mesh(new THREE.PlaneGeometry(0.7, 0.98), std({ map: TX.toTexture(TX.poster(t, s, bg, fg)), roughness: 0.75 }), { z: 0.021, cast: false }));
    g.add(mesh(new THREE.PlaneGeometry(0.7, 0.98), M.glass, { z: 0.024, cast: false, recv: false }));
    g.position.copy(pos); g.rotation.y = ry;
    scene.add(g);
  }

  // ---------------------------------------------------------------- porta e janela
  {
    const zW = ROOM.maxZ;
    scene.add(mesh(rb(1.2, 2.3, 0.07, 0.015), M.door, { x: 0, y: 1.15, z: zW - 0.04, cast: false }));
    for (const [w, h, x, y] of [[1.5, 0.14, 0, 2.37], [0.14, 2.4, -0.67, 1.2], [0.14, 2.4, 0.67, 1.2]]) scene.add(mesh(rb(w, h, 0.1, 0.03), M.darkWood, { x, y, z: zW - 0.05, cast: false }));
    const knob = collector();
    knob.add(new THREE.SphereGeometry(0.035, 16, 12), brass, { z: -0.05 });
    knob.add(new THREE.CylinderGeometry(0.01, 0.01, 0.05, 8), brass, { z: -0.025, rx: Math.PI / 2 });
    knob.add(rb(0.05, 0.18, 0.01, 0.004), brass, { y: -0.03 });
    const kg = knob.build({ cast: false }); kg.position.set(0.45, 1.1, zW - 0.08); scene.add(kg);
    const winC = document.createElement('canvas'); winC.width = 512; winC.height = 256;
    const g = winC.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#05081a'); grd.addColorStop(1, '#1d1430');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,${180 + Math.random() * 60 | 0},120,${0.3 + Math.random() * 0.6})`; g.fillRect(Math.random() * 512, 120 + Math.random() * 136, 3 + Math.random() * 8, 3 + Math.random() * 8); }
    g.fillStyle = '#0a0a12'; for (let i = 0; i < 9; i++) { const bw = 40 + Math.random() * 40; g.fillRect(i * 60, 140 - Math.random() * 60, bw, 200); }
    for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(255,220,120,${Math.random() * 0.8})`; g.fillRect(Math.random() * 512, 90 + Math.random() * 160, 4, 5); }
    scene.add(mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: TX.toTexture(winC) }), { x: -3.2, y: 1.9, z: zW - 0.02, ry: Math.PI, cast: false }));
    scene.add(mesh(new THREE.PlaneGeometry(2.4, 1.2), M.glass, { x: -3.2, y: 1.9, z: zW - 0.035, ry: Math.PI, cast: false, recv: false }));
    for (const [w, h, x, y] of [[2.6, 0.09, -3.2, 2.52], [2.6, 0.09, -3.2, 1.28], [0.09, 1.3, -4.46, 1.9], [0.09, 1.3, -1.94, 1.9], [0.05, 1.2, -3.2, 1.9], [2.4, 0.04, -3.2, 1.9]]) {
      scene.add(mesh(rb(w, h, 0.07, 0.015), M.darkWood, { x, y, z: zW - 0.04, cast: false }));
    }
    scene.add(mesh(rb(2.8, 0.05, 0.2, 0.015), M.darkWood, { x: -3.2, y: 1.22, z: zW - 0.1, cast: false })); // peitoril
  }

  // ---------------------------------------------------------------- jukebox
  {
    const g = new THREE.Group();
    const bodyMat = TX.pbrMaterial(TX.woodGrain('#5a1220', 256, 256), [1, 1], { normal: 1, normalScale: 0.4, roughness: 0.35 });
    g.add(mesh(rb(0.8, 1.25, 0.55, 0.05), bodyMat, { y: 0.625 }));
    g.add(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.55, 32, 1, false, Math.PI / 2, Math.PI), bodyMat, { y: 1.25, rx: Math.PI / 2 }));
    g.add(mesh(new THREE.TorusGeometry(0.4, 0.02, 10, 40, Math.PI), chrome, { y: 1.25, z: 0.28, cast: false }));
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, toneMapped: false });
    g.add(mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 30, Math.PI), glowMat, { y: 1.25, z: 0.29, cast: false }));
    const screen = mesh(new THREE.PlaneGeometry(0.55, 0.3), new THREE.MeshBasicMaterial({ color: 0x4fd1ff, toneMapped: false }), { y: 1.0, z: 0.285, cast: false });
    g.add(screen);
    g.add(mesh(rb(0.62, 0.34, 0.02, 0.01), chrome, { y: 1.0, z: 0.275, cast: false }));
    const grillC = document.createElement('canvas'); grillC.width = grillC.height = 128;
    const gg = grillC.getContext('2d'); gg.fillStyle = '#3a2a10'; gg.fillRect(0, 0, 128, 128);
    gg.strokeStyle = '#e0b860'; gg.lineWidth = 4;
    for (let i = 0; i < 10; i++) { gg.beginPath(); gg.arc(64, 128, 12 + i * 12, Math.PI, 0); gg.stroke(); }
    g.add(mesh(new THREE.PlaneGeometry(0.6, 0.45), std({ map: TX.toTexture(grillC), metalness: 0.7, roughness: 0.35 }), { y: 0.45, z: 0.28, cast: false }));
    for (let i = 0; i < 6; i++) g.add(mesh(rb(0.06, 0.03, 0.03, 0.01), chrome, { x: -0.18 + i * 0.072, y: 0.8, z: 0.285, cast: false }));
    const tubes = [];
    for (const sx of [-0.36, 0.36]) {
      const tube = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 12), new THREE.MeshBasicMaterial({ color: 0xff3d7f, toneMapped: false }), { x: sx, y: 0.65, z: 0.27, cast: false });
      g.add(tube); tubes.push(tube);
    }
    g.position.set(ROOM.maxX - 0.4, 0, -3.6);
    g.rotation.y = -Math.PI / 2;
    scene.add(g);
    addBox(ROOM.maxX - 0.4, -3.6, 0.6, 0.9);
    const jl = new THREE.PointLight(0xff5a8a, 2, 3, 2); jl.position.set(ROOM.maxX - 1, 1, -3.6); addLight(jl, 2);
    const jukebox = { id: 'jukebox', pos: new THREE.Vector3(ROOM.maxX - 0.6, 1, -3.6), radius: 1.7, label: 'E — ligar a jukebox', playing: false };
    interactables.push(jukebox);
    updaters.push((t) => {
      const h = jukebox.playing ? (t * 0.15) % 1 : 0.92;
      for (const tb of tubes) tb.material.color.setHSL((h + (tb.position.x > 0 ? 0.5 : 0)) % 1, 1, jukebox.playing ? 0.55 : 0.35);
      screen.material.color.setHSL(0.55, 1, jukebox.playing ? 0.45 + Math.sin(t * 6) * 0.1 : 0.25);
      jl.intensity = jukebox.playing ? 2 + Math.sin(t * 4) : 0.8;
    });
  }

  // ---------------------------------------------------------------- mesinha alta no meio
  {
    const c = collector();
    c.add(lathe(smoothProfile([[0.0001, -0.02], [0.36, -0.02], [0.385, 0.0], [0.38, 0.02], [0.0001, 0.022]], 8), 36), woodTop, { y: 1.05 });
    c.add(lathe(smoothProfile([[0.0001, 0], [0.26, 0], [0.26, 0.015], [0.08, 0.06], [0.035, 0.12], [0.03, 0.9], [0.05, 1.0], [0.0001, 1.03]], 16), 24), M.iron, {});
    c.add(new THREE.CylinderGeometry(0.06, 0.05, 0.025, 16), std({ color: '#444', metalness: 0.6, roughness: 0.4 }), { y: 1.085, x: 0.12 });
    const g = prop('mesa_redonda_p', { size: [0.76, 1.072, 0.76], recolor: TABLE_COLORS }) || c.build();
    g.position.set(0.3, 0, 0.6);
    scene.add(g);
    addBox(0.3, 0.6, 0.6, 0.6);
    surfaces.push({ x: 0.3, z: 0.6, r: 0.37, y: 1.072 });
  }

  // ---------------------------------------------------------------- cadeira de bistrô (modelo único, clonado)
  // costas em +z local; a pessoa sentada olha pra -z local
  const chairModel = prop('cadeira_madeira', { size: [0.47, 1.1, 0.5], ry: Math.PI }) || (() => {
    const c = collector();
    const wood = M.chairWood;
    c.add(lathe(smoothProfile([[0.0001, 0.435], [0.19, 0.435], [0.212, 0.448], [0.215, 0.462], [0.2, 0.478], [0.0001, 0.48]], 10), 28), wood, {});
    const legGeo = lathe(smoothProfile([[0.0001, 0], [0.016, 0], [0.019, 0.06], [0.013, 0.2], [0.018, 0.33], [0.02, 0.42], [0.0001, 0.44]], 12), 10);
    for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.13, 0.12], [0.13, 0.12]]) c.add(legGeo, wood, { x: lx * 1.08, z: lz * 1.08, rx: lz * 0.18, rz: -lx * 0.18 });
    c.add(new THREE.TorusGeometry(0.17, 0.009, 6, 28), wood, { y: 0.16, rx: Math.PI / 2 });
    const postGeo = lathe(smoothProfile([[0.0001, 0], [0.015, 0], [0.013, 0.2], [0.014, 0.44], [0.0001, 0.45]], 8), 10);
    for (const s of [-1, 1]) c.add(postGeo, wood, { x: s * 0.137, y: 0.47, z: 0.1, rx: 0.12 });
    c.add(new THREE.TorusGeometry(0.175, 0.02, 8, 24, Math.PI * 0.62), wood, { y: 0.9, z: 0.04, rz: Math.PI * 0.19, rx: Math.PI / 2 });
    c.add(new THREE.TorusGeometry(0.17, 0.011, 6, 24, Math.PI * 0.6), wood, { y: 0.7, z: 0.02, rz: Math.PI * 0.2, rx: Math.PI / 2 });
    for (const s of [-0.06, 0, 0.06]) c.add(new THREE.CylinderGeometry(0.007, 0.007, 0.42, 6), wood, { x: s, y: 0.68, z: 0.18, rx: 0.12 });
    return c.build();
  })();
  function placeChair(x, z, yaw) {
    const ch = chairModel.clone();
    ch.position.set(x, 0, z);
    ch.rotation.y = yaw;
    scene.add(ch);
    return ch;
  }

  // ---------------------------------------------------------------- mesa de truco
  const trucoTable = new THREE.Group();
  {
    const r = TRUCO_TABLE.r;
    const feltMat = TX.pbrMaterial(TX.felt('#13512f', 512, 512), [3, 3], { normal: 1, normalScale: 0.15, roughness: 1 });
    trucoTable.add(mesh(new THREE.CylinderGeometry(r, r, 0.04, 64), feltMat, { y: TRUCO_TABLE.topY - 0.02 }));
    trucoTable.add(mesh(new THREE.TorusGeometry(r, 0.035, 12, 64), woodTop, { y: TRUCO_TABLE.topY - 0.01, rx: Math.PI / 2 }));
    trucoTable.add(mesh(new THREE.CylinderGeometry(r - 0.02, r - 0.06, 0.08, 48), woodFront, { y: TRUCO_TABLE.topY - 0.08 }));
    trucoTable.add(mesh(lathe(smoothProfile([[0.0001, 0], [0.42, 0], [0.44, 0.03], [0.3, 0.06], [0.1, 0.12], [0.07, 0.3], [0.09, 0.55], [0.12, 0.66], [0.0001, 0.68]], 18), 32), woodFront, {}));
    trucoTable.position.copy(TRUCO_POS);
    scene.add(trucoTable);
    addBox(TRUCO_POS.x, TRUCO_POS.z, 1.5, 1.5);
  }
  // cadeiras: 0 = sul (você), 1 = oeste, 2 = norte, 3 = leste
  const seatAngles = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
  const chairPos = [];
  for (let i = 0; i < 4; i++) {
    const a = seatAngles[i];
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const pos = TRUCO_POS.clone().addScaledVector(dir, TRUCO_TABLE.seatR + 0.08);
    placeChair(pos.x, pos.z, a);
    addBox(pos.x, pos.z, 0.5, 0.5);
    chairPos.push({ pos, angle: a, dir });
  }

  // a turma do truco (personas do trutec)
  const tt = TRUCO_TABLE.topY;
  const crew = {
    jailson: buildPerson({ name: 'Jailson', table: tt, reach: 0.3, look: { skin: '#a8714e', hair: 'curto', hairColor: '#1a1210', hat: 'bone', hatColor: '#1f4fa8', top: 'time', topColor: '#1f8a3a', topColor2: '#f2d200', bottom: 'bermuda', bottomColor: '#2b2b38', mouth: 'sorrisao', beard: 'porFazer' } }),
    joao: buildPerson({ name: 'João', table: tt, reach: 0.3, look: { skin: '#d9a47c', hair: 'longo', hairColor: '#3b2412', eyeColor: '#2a6a3a', top: 'camiseta', pattern: 'floral', topColor: '#e0a21b', topColor2: '#c43c2c', bottom: 'calca', bottomColor: '#3a2a1a', build: 'magro', mouth: 'deLado' } }),
    thiago: buildPerson({ name: 'Thiago', table: tt, reach: 0.3, look: { skin: '#c08a64', hair: 'topete', hairColor: '#0f0b09', beard: 'cavanhaque', top: 'social', pattern: 'xadrez', topColor: '#3a3f8f', topColor2: '#c23b3b', bottom: 'jeans', bottomColor: '#22324a', brows: 'grossa' } })
  };
  for (const k of Object.keys(crew)) { scene.add(crew[k].group); updaters.push(crew[k].update); }
  function seatCrew(map) {
    for (const [i, persona] of Object.entries(map)) {
      const c = chairPos[i];
      const p = crew[persona];
      const pos = c.pos.clone().addScaledVector(c.dir, -0.02);
      p.group.position.copy(pos);
      p.group.rotation.y = c.angle + Math.PI;
    }
  }
  seatCrew({ 1: 'jailson', 2: 'joao', 3: 'thiago' });
  interactables.push({ id: 'truco', pos: TRUCO_POS.clone().setY(0.8), radius: 2.1, label: 'E — sentar na mesa de truco' });

  // Billy, o rival da sinuca, encostado na parede
  const billy = buildPerson({ seated: false, name: 'Billy', look: { skin: '#eab894', hair: 'topete', hairColor: '#d9b26a', eyeColor: '#3a6ab0', glasses: 'aviador', top: 'jaqueta', topColor: '#1c1c1c', topColor2: '#f2f2f2', bottom: 'jeans', bottomColor: '#3b4b6b', build: 'magro', mouth: 'deLado', brows: 'brava' } });
  billy.group.position.set(ROOM.minX + 0.7, 0, 3.0);
  billy.group.rotation.y = Math.PI * 0.75;
  scene.add(billy.group);
  updaters.push(billy.update);
  addBox(ROOM.minX + 0.7, 3.0, 0.6, 0.6);
  // tacos: um encostado e o suporte na parede
  {
    const cueGeo = lathe([[0.0001, 0], [0.016, 0], [0.016, 0.45], [0.014, 0.47], [0.009, 1.4], [0.0065, 1.43], [0.0001, 1.44]], 10);
    const cueM = [std({ color: '#d8b483', roughness: 0.4 }), std({ color: '#8b5a2b', roughness: 0.4 }), std({ color: '#3b2a1a', roughness: 0.4 })];
    scene.add(mesh(cueGeo, cueM[0], { x: ROOM.minX + 0.12, y: 0.02, z: 2.4, rz: 0.08 }));
    scene.add(mesh(rb(0.06, 0.12, 1.1, 0.02), M.chairWood, { x: ROOM.minX + 0.04, y: 1.55, z: -1.6, cast: false }));
    scene.add(mesh(rb(0.08, 0.06, 1.1, 0.02), M.chairWood, { x: ROOM.minX + 0.05, y: 0.12, z: -1.6, cast: false }));
    for (let i = 0; i < 5; i++) scene.add(mesh(cueGeo, cueM[i % 3], { x: ROOM.minX + 0.1, y: 0.1, z: -2.0 + i * 0.2, cast: false }));
  }

  // ---------------------------------------------------------------- varal de luzinhas (em festão rente às paredes)
  {
    const bulbs = [];
    const wireM = new THREE.MeshBasicMaterial({ color: 0x1a120c });
    const swag = (ax, az, bx, bz, top, sag) => {
      const n = 22, pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        pts.push(new THREE.Vector3(ax + (bx - ax) * t, top - sag * 4 * t * (1 - t), az + (bz - az) * t));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      scene.add(mesh(new THREE.TubeGeometry(curve, 24, 0.004, 4, false), wireM, { cast: false, recv: false }));
      const len = Math.hypot(bx - ax, bz - az);
      const k = Math.max(3, Math.round(len / 0.42));
      for (let i = 1; i < k; i++) bulbs.push(curve.getPoint(i / k));
    };
    const top = H - 0.22;
    const run = (from, to, fixed, axis, step = 2.0) => {
      const n = Math.max(1, Math.round(Math.abs(to - from) / step));
      for (let i = 0; i < n; i++) {
        const a0 = from + (to - from) * i / n, a1 = from + (to - from) * (i + 1) / n;
        if (axis === 'x') swag(a0, fixed, a1, fixed, top, 0.32); else swag(fixed, a0, fixed, a1, top, 0.32);
      }
    };
    run(ROOM.minX + 0.3, ROOM.maxX - 0.3, ROOM.maxZ - 0.3, 'x');   // sul (entrada)
    run(2.2, ROOM.maxZ - 0.3, ROOM.minX + 0.3, 'z');               // oeste
    run(2.2, ROOM.maxZ - 0.3, ROOM.maxX - 0.3, 'z');               // leste
    run(-5.6, -1.0, ROOM.minX + 0.3, 'z');                         // cantinho da TV
    const bulbGeo = new THREE.SphereGeometry(0.022, 8, 6);
    const warm = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const inst = new THREE.InstancedMesh(bulbGeo, warm, bulbs.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    const palette = [0xffc46b, 0xffb050, 0xffd890, 0xff9e5a];
    bulbs.forEach((p, i) => { m4.makeTranslation(p.x, p.y - 0.03, p.z); inst.setMatrixAt(i, m4); inst.setColorAt(i, col.set(palette[i % palette.length])); });
    inst.castShadow = inst.receiveShadow = false;
    scene.add(inst);
    // umas luzinhas piscam devagar
    updaters.push((t) => {
      for (let i = 0; i < bulbs.length; i += 3) {
        const k = 0.75 + 0.25 * Math.sin(t * 1.3 + i * 0.7);
        inst.setColorAt(i, col.set(palette[i % palette.length]).multiplyScalar(k));
      }
      inst.instanceColor.needsUpdate = true;
    });
  }

  // ---------------------------------------------------------------- arandelas (luz baixa de parede)
  {
    const plate = lathe(smoothProfile([[0.0001, 0], [0.07, 0], [0.075, 0.015], [0.0001, 0.02]], 6), 20);
    const shadeGeo = new THREE.CylinderGeometry(0.075, 0.12, 0.16, 24, 1, true);
    const sconce = (x, z, ry, tier) => {
      const g = new THREE.Group();
      g.add(mesh(plate, brass, { rx: Math.PI / 2, cast: false }));
      g.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.12, 8), brass, { z: 0.06, rx: Math.PI / 2, cast: false }));
      g.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 8), brass, { y: 0.05, z: 0.12, cast: false }));
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.05, 10), brass, { y: 0.11, z: 0.12, cast: false }));
      g.add(mesh(shadeGeo, M.shade, { y: 0.2, z: 0.12, cast: false }));
      g.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), bulbMat(0xffc27a), { y: 0.16, z: 0.12, cast: false }));
      addHalo(g, 0.2, 0.5).position.z = 0.14;
      g.position.set(x, 1.85, z); g.rotation.y = ry;
      scene.add(g);
      if (tier) {
        const pl = new THREE.PointLight(0xffb060, 1.8, 3.4, 1.8);
        const n = new THREE.Vector3(0, 0, 0.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        pl.position.set(x + n.x, 2.05, z + n.z);
        addLight(pl, tier);
      }
    };
    sconce(-8.6, ROOM.maxZ - 0.02, Math.PI, 0);
    sconce(-1.25, ROOM.maxZ - 0.02, Math.PI, 3);
    sconce(1.25, ROOM.maxZ - 0.02, Math.PI, 3);
    sconce(8.6, ROOM.maxZ - 0.02, Math.PI, 0);
    sconce(ROOM.minX + 0.02, 5.0, Math.PI / 2, 3);
    sconce(ROOM.minX + 0.02, 8.3, Math.PI / 2, 3);
    sconce(ROOM.maxX - 0.02, 3.6, -Math.PI / 2, 3);
    sconce(ROOM.maxX - 0.02, 7.6, -Math.PI / 2, 3);
  }

  // ---------------------------------------------------------------- ventiladores de teto
  {
    const bladeMat = M.chairWood;
    const housing = lathe(smoothProfile([[0.0001, 0], [0.09, 0.005], [0.12, 0.05], [0.1, 0.1], [0.04, 0.12], [0.0001, 0.125]], 10), 24);
    for (const [fx, fz] of [[-5.8, 3.4], [4.6, 4.0]]) {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8), brass, { y: H - 0.2, cast: false }));
      g.add(mesh(housing, brass, { y: H - 0.52, cast: false }));
      const rotor = new THREE.Group();
      rotor.position.y = H - 0.45;
      for (let k = 0; k < 4; k++) {
        const arm = new THREE.Group(); arm.rotation.y = k * Math.PI / 2;
        arm.add(mesh(rb(0.12, 0.012, 0.03, 0.005), brass, { x: 0.15, cast: false }));
        arm.add(mesh(rb(0.62, 0.012, 0.14, 0.006), bladeMat, { x: 0.5, rx: 0.12, cast: false }));
        rotor.add(arm);
      }
      g.add(rotor);
      g.position.set(fx, 0, fz);
      scene.add(g);
      updaters.push((t) => { rotor.rotation.y = t * 2.2; });
    }
  }

  // ---------------------------------------------------------------- plantas (vasos de barro)
  const leafM = new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.leafTex()), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
  const leafGeo = new THREE.PlaneGeometry(0.16, 0.42);
  leafGeo.translate(0, 0.21, 0);
  const potGeo = lathe(smoothProfile([[0.0001, 0], [0.16, 0], [0.2, 0.3], [0.23, 0.42], [0.21, 0.44]], 10), 24);
  // vasos 3D (Quaternius / KayKit), revezando os modelos; senão o vaso procedural
  const PLANTS = ['planta_a', 'cacto_a', 'planta_b', 'cacto_b'];
  // os vasos da Quaternius vêm pretos e verde-limão: vaso de barro e folha mais fechada pro clima do bar
  const plantMats = {
    Black: std({ color: '#a4512c', roughness: 0.9 }), Brown: std({ color: '#3a2414', roughness: 1 }),
    Plant_Green: std({ color: '#3f7a34', roughness: 0.7 }), DarkGreen: std({ color: '#2a5a2a', roughness: 0.7 })
  };
  let plantN = 0;
  function potPlant(x, y, z, s = 1, collide = true) {
    const name = s < 0.6 ? 'cacto_p' : PLANTS[plantN % PLANTS.length];
    plantN++;
    const pm = prop(name, { height: (s < 0.6 ? 0.5 : name.startsWith('cacto') ? 0.8 : 1.0) * s });
    if (pm) {
      pm.traverse(o => { if (o.isMesh && plantMats[o.material.name]) o.material = plantMats[o.material.name]; });
      pm.position.set(x, y, z);
      pm.rotation.y = plantN * 1.7;
      scene.add(pm);
      if (collide) addBox(x, z, 0.5 * s, 0.5 * s);
      return;
    }
    const c = collector();
    c.add(potGeo, M.terracotta, { sx: s, sy: s, sz: s });
    c.add(new THREE.CylinderGeometry(0.2 * s, 0.2 * s, 0.02, 20), M.soil, { y: 0.41 * s });
    const leaves = collector();
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, tilt = 0.25 + (i % 5) * 0.16;
      leaves.add(leafGeo, leafM, { y: 0.42 * s, ry: a, rx: tilt, sx: s * (0.9 + (i % 3) * 0.15), sy: s * (1 + (i % 4) * 0.2), sz: s });
    }
    const g = new THREE.Group();
    g.add(c.build(), leaves.build({ cast: true, recv: false }));
    g.position.set(x, y, z);
    scene.add(g);
    if (collide) addBox(x, z, 0.5 * s, 0.5 * s);
  }
  potPlant(ROOM.minX + 0.45, 0, ROOM.maxZ - 0.45, 1.1);
  potPlant(ROOM.maxX - 0.45, 0, ROOM.maxZ - 0.45, 1.1);
  potPlant(1.4, 0, ROOM.maxZ - 0.4, 0.9);
  potPlant(ROOM.maxX - 0.45, 0, -5.5, 1.0);
  potPlant(ROOM.minX + 0.5, 0, ROOM.minZ + 0.5, 1.2);
  potPlant(-6.0, 0, 9.55, 0.8);

  // ---------------------------------------------------------------- cadeiras / lugares pra sentar
  // f = direção pra onde a pessoa sentada olha
  function chairAt(x, z, f, label = 'E — sentar', register = true) {
    const yaw = Math.atan2(-f.x, -f.z);
    placeChair(x, z, yaw);
    addBox(x, z, 0.46, 0.46);
    const seat = { pos: new THREE.Vector3(x, 0, z), yaw, eye: 1.15 };
    if (register) { seats.push(seat); interactables.push({ id: 'seat', seat, pos: seat.pos.clone().setY(0.5), radius: 1.1, label }); }
    return seat;
  }
  const tableTopGeo = (r) => lathe(smoothProfile([[0.0001, -0.022], [r - 0.02, -0.022], [r, -0.01], [r + 0.004, 0.004], [r - 0.012, 0.02], [0.0001, 0.021]], 10), 40);
  const pedestal = lathe(smoothProfile([[0.0001, 0], [0.3, 0], [0.3, 0.02], [0.12, 0.06], [0.05, 0.1], [0.04, 0.4], [0.055, 0.68], [0.12, 0.71], [0.0001, 0.72]], 20), 28);
  const plateM = std({ color: '#f2efe6', roughness: 0.3 }), snackM = std({ color: '#c8862a', roughness: 0.6 }), ashM = std({ color: '#555', metalness: 0.7, roughness: 0.35 });
  // vela num copinho âmbar, com chama que tremula
  const jarM = std({ color: '#d98a2b', transparent: true, opacity: 0.55, roughness: 0.1, emissive: '#ff8a2a', emissiveIntensity: 0.35, depthWrite: false });
  const waxM = std({ color: '#f4ead2', roughness: 0.8, emissive: '#ffb060', emissiveIntensity: 0.25 });
  const flameGeo = lathe(smoothProfile([[0.0001, 0], [0.007, 0.006], [0.006, 0.016], [0.0001, 0.03]], 8), 10);
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false, transparent: true, opacity: 0.95 });
  function candle(x, y, z, withLight) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.075, 16, 1, true), jarM, { y: 0.0375, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 14), waxM, { y: 0.02, cast: false }));
    const fl = mesh(flameGeo, flameM, { y: 0.042, cast: false, recv: false });
    g.add(fl);
    g.position.set(x, y, z);
    scene.add(g);
    let pl = null;
    if (withLight) { pl = new THREE.PointLight(0xff9a40, 0.7, 2.0, 2); pl.position.set(x, y + 0.14, z); addLight(pl, 3); }
    const ph = Math.random() * 10;
    updaters.push((t) => {
      const f = 0.85 + 0.1 * Math.sin(t * 13 + ph) + 0.06 * Math.sin(t * 29 + ph * 2);
      fl.scale.set(1, f, 1); fl.rotation.z = Math.sin(t * 3 + ph) * 0.08;
      if (pl) pl.intensity = 0.7 * f;
    });
  }
  function roundTable(x, z, n, r = 0.45) {
    const model = prop('mesa_redonda_p', { size: [r * 2, 0.762, r * 2], recolor: TABLE_COLORS });
    const c = collector();
    if (!model) {
      c.add(tableTopGeo(r), woodTop, { y: 0.74 });
      c.add(pedestal, M.iron, {});
    }
    // porção de fritas num pratinho (3D) ou o petisco procedural
    const fries = prop('prato', { size: [0.2, 0.02, 0.2] });
    if (fries) {
      const ff = prop('batata_frita', { height: 0.05 });
      if (ff) { ff.position.y = 0.006; ff.rotation.y = Math.random() * 6; fries.add(ff); }
      fries.position.set(0.08, 0.762, 0);
    } else {
      c.add(new THREE.CylinderGeometry(0.1, 0.08, 0.02, 20), plateM, { y: 0.77, x: 0.08 });
      for (let i = 0; i < 6; i++) c.add(new THREE.SphereGeometry(0.016, 8, 6), snackM, { x: 0.08 + (Math.random() - 0.5) * 0.1, y: 0.787, z: (Math.random() - 0.5) * 0.1, sy: 0.7 });
    }
    c.add(new THREE.CylinderGeometry(0.06, 0.05, 0.025, 16), ashM, { y: 0.775, x: -0.14, z: 0.08 });
    const g = c.build();
    if (model) g.add(model);
    if (fries) g.add(fries);
    g.position.set(x, 0, z);
    scene.add(g);
    candle(x - 0.06, 0.762, z - 0.13, true);
    addBox(x, z, r * 1.6, r * 1.6);
    surfaces.push({ x, z, r: r - 0.03, y: 0.762 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      chairAt(x + d.x * (r + 0.32), z + d.z * (r + 0.32), d.clone().negate());
    }
  }
  roundTable(-3.4, 1.9, 4);
  roundTable(2.6, 2.2, 3);
  roundTable(-0.4, 4.2, 4);
  for (let i = 0; i < 6; i++) {
    const x = counterX - counterW / 2 + 0.7 + i * 1.15;
    const seat = { pos: new THREE.Vector3(x, 0, counterZ + 0.85), yaw: 0, eye: 1.45 };
    seats.push(seat);
    interactables.push({ id: 'seat', seat, pos: seat.pos.clone().setY(0.8), radius: 0.8, label: 'E — sentar no balcão' });
  }

  // ---------------------------------------------------------------- cantinho da TV (noroeste)
  const tv = {};
  const turnedLeg = lathe(smoothProfile([[0.0001, 0], [0.022, 0], [0.026, 0.05], [0.018, 0.2], [0.024, 0.4], [0.02, 0.55], [0.03, 0.62], [0.03, 0.7], [0.0001, 0.7]], 16), 12);
  const bunFoot = lathe(smoothProfile([[0.0001, 0], [0.03, 0], [0.045, 0.03], [0.04, 0.06], [0.03, 0.08], [0.0001, 0.085]], 8), 14);
  const LZ = TV_POS.z;
  {
    // TV na parede
    const g = new THREE.Group();
    g.add(mesh(rb(2.3, 1.34, 0.07, 0.025), M.black, { cast: false }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.23), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    scr.position.z = 0.037;
    g.add(scr);
    const led = mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }), { x: 1.02, y: -0.64, z: 0.04, cast: false });
    g.add(led);
    g.add(mesh(rb(0.3, 0.3, 0.06, 0.01), M.iron, { z: -0.05, cast: false }));
    g.position.copy(TV_POS);
    g.rotation.y = Math.PI / 2;
    scene.add(g);
    // luz que a tela joga na sala (acompanha a cor média da imagem no tv.js)
    const glow = new THREE.PointLight(0x9aa8ff, 1.2, 4.5, 2);
    glow.position.set(TV_POS.x + 0.7, TV_POS.y, TV_POS.z);
    addLight(glow, 2);
    tv.screen = scr; tv.led = led; tv.group = g; tv.glow = glow;
    interactables.push({ id: 'tv', pos: TV_POS.clone().setY(1.2), radius: 4.0, label: 'E — TV (transmitir minha tela)' });

    // aparador de madeira embaixo da TV, com toca-discos, livros e uma plantinha
    const rack = collector();
    rack.add(rb(0.46, 0.46, 1.9, 0.02), M.varnish, { y: 0.4 });
    rack.add(rb(0.48, 0.03, 1.94, 0.01), M.darkWood, { y: 0.64 });
    for (const z of [-0.62, 0, 0.62]) {
      rack.add(rb(0.02, 0.36, 0.58, 0.008), M.chairWood, { x: 0.235, y: 0.4, z });
      rack.add(new THREE.SphereGeometry(0.014, 10, 8), brass, { x: 0.25, y: 0.4, z });
    }
    for (const [lx, lz] of [[-0.17, -0.88], [0.17, -0.88], [-0.17, 0.88], [0.17, 0.88]]) rack.add(new THREE.CylinderGeometry(0.018, 0.012, 0.17, 10), M.darkWood, { x: lx, y: 0.085, z: lz });
    // toca-discos
    rack.add(rb(0.36, 0.08, 0.42, 0.015), M.darkWood, { y: 0.695, z: -0.55 });
    rack.add(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 32), M.black, { y: 0.742, z: -0.56 });
    rack.add(new THREE.CylinderGeometry(0.04, 0.04, 0.013, 20), std({ color: '#c43c2c', roughness: 0.6 }), { y: 0.744, z: -0.56 });
    rack.add(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), chrome, { x: 0.12, y: 0.76, z: -0.45, rx: Math.PI / 2, rz: 0.4 });
    // livros deitados
    const bookCols = ['#7a1f2b', '#2f5d4a', '#d8b46a', '#1f3a5a', '#8a4a22'];
    for (let i = 0; i < 4; i++) rack.add(rb(0.22, 0.035, 0.3, 0.004), std({ color: bookCols[i], roughness: 0.8 }), { y: 0.674 + i * 0.036, z: 0.55, ry: (i - 1.5) * 0.12 });
    const rg = rack.build();
    rg.position.set(ROOM.minX + 0.27, 0, LZ);
    scene.add(rg);
    addBox(ROOM.minX + 0.27, LZ, 0.5, 1.95);
    surfaces.push({ minX: ROOM.minX + 0.05, maxX: ROOM.minX + 0.5, minZ: LZ - 0.25, maxZ: LZ + 0.35, y: 0.655 });
    // vasinho em cima do aparador
    potPlant(ROOM.minX + 0.27, 0.655, LZ + 0.1, 0.45, false);
  }

  // sofá Chesterfield (couro caramelo, capitonê, braços enrolados) — de frente pra -x local
  function chesterfield(len, mat, { blanket = false, pillows = true } = {}) {
    const c = collector();
    const dep = 0.92;
    c.add(rb(dep, 0.26, len, 0.06), mat, { y: 0.27 });                       // base
    c.add(rb(dep - 0.04, 0.04, len - 0.04, 0.02), M.darkWood, { y: 0.135 });  // rodapé de madeira
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.add(bunFoot, M.darkWood, { x: lx * (dep / 2 - 0.08), z: lz * (len / 2 - 0.1), y: 0.03 });
    // encosto com topo enrolado
    c.add(rb(0.24, 0.5, len, 0.08), mat, { x: dep / 2 - 0.12, y: 0.6 });
    c.add(new THREE.CylinderGeometry(0.125, 0.125, len, 28), mat, { x: dep / 2 - 0.11, y: 0.85, rx: Math.PI / 2 });
    // braços enrolados (rolinho pra fora) com tachinhas de latão
    for (const sz of [-1, 1]) {
      const z = sz * (len / 2 - 0.11);
      c.add(rb(dep, 0.46, 0.22, 0.07), mat, { y: 0.52, z });
      c.add(new THREE.CylinderGeometry(0.13, 0.13, dep, 28), mat, { y: 0.74, z: z + sz * 0.03, rz: Math.PI / 2 });
      c.add(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 24), M.darkWood, { x: -dep / 2 - 0.002, y: 0.74, z: z + sz * 0.03, rz: Math.PI / 2 });
      for (let k = 0; k < 7; k++) c.add(new THREE.SphereGeometry(0.008, 6, 5), brass, { x: -dep / 2 - 0.005, y: 0.33 + k * 0.045, z: z + sz * 0.1 });
    }
    // capitonê: botões em losango no encosto
    const btnGeo = new THREE.SphereGeometry(0.014, 8, 6);
    const btnM = std({ color: '#3a1a0a', roughness: 0.6 });
    for (let row = 0; row < 3; row++) {
      const n = Math.floor((len - 0.5) / 0.2) - (row % 2);
      for (let k = 0; k <= n; k++) c.add(btnGeo, btnM, { x: dep / 2 - 0.245, y: 0.5 + row * 0.12, z: -((n) * 0.2) / 2 + k * 0.2 });
    }
    // assentos estofados
    const inner = len - 0.44, nS = Math.max(1, Math.round(inner / 0.62)), w = inner / nS;
    const seatZ = [];
    for (let i = 0; i < nS; i++) {
      const z = -inner / 2 + w * (i + 0.5);
      seatZ.push(z);
      c.add(rb(0.7, 0.15, w - 0.01, 0.065), mat, { x: -0.07, y: 0.47, z });
    }
    const grp = c.build();
    // almofadas soltas e manta de tricô por cima de um braço
    if (pillows) {
      grp.add(mesh(rb(0.12, 0.36, 0.36, 0.08), M.cushionA, { x: dep / 2 - 0.3, y: 0.68, z: -(len / 2 - 0.42), rz: -0.28, rx: 0.15 }));
      grp.add(mesh(rb(0.12, 0.32, 0.32, 0.08), M.cushionB, { x: dep / 2 - 0.3, y: 0.66, z: len / 2 - 0.42, rz: -0.3, rx: -0.2 }));
    }
    if (blanket) grp.add(drapedBlanket(len / 2 - 0.11, dep));
    return { group: grp, seatZ };
  }
  // manta caída por cima do braço: tira de "tecido" que segue o contorno do braço
  function drapedBlanket(zArm, dep) {
    const path = [[-0.28, 0.56], [-0.18, 0.62], [-0.06, 0.8], [0.06, 0.87], [0.16, 0.8], [0.2, 0.62], [0.22, 0.38], [0.23, 0.2]]; // (z rel. braço, y)
    const across = [-dep * 0.32, dep * 0.18];
    const pos = [], uv = [], idx = [];
    const n = path.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const wav = Math.sin(i * 1.7) * 0.012;
      pos.push(across[j] + wav, path[i][1] + 0.01, zArm + path[i][0]);
      uv.push(j, i / (n - 1) * 2);
    }
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return mesh(g, M.knit, { cast: true });
  }

  const sofaX = -9.25;
  {
    // sofá 3D (KayKit) em couro caramelo com almofadas verde e mostarda; senão o Chesterfield procedural
    const SOFA_COLORS = [[AREA.sofa, '#9a5428'], [AREA.almofada, '#2f6a50']];
    const sofaModel = prop('sofa', { ry: -Math.PI / 2, size: [0.98, 1.1, 2.3], recolor: SOFA_COLORS });
    const { group: sofa, seatZ } = sofaModel ? { group: sofaModel, seatZ: [-0.62, 0, 0.62] } : chesterfield(2.3, M.sofaLeather, { blanket: true });
    sofa.position.set(sofaX, 0, LZ);
    scene.add(sofa);
    addBox(sofaX + 0.02, LZ, 1.0, 2.36);
    for (const z of seatZ) {
      const seat = { pos: new THREE.Vector3(sofaX - 0.1, 0, LZ + z), yaw: Math.PI / 2, eye: 1.12, pitch: 0.05 };
      seats.push(seat);
      interactables.push({ id: 'seat', seat, pos: seat.pos.clone().setY(0.5), radius: 1.2, label: 'E — sentar no sofá' });
    }
    // poltrona combinando, virada pra TV
    const armModel = prop('poltrona', { ry: -Math.PI / 2, size: [0.98, 1.1, 1.1], recolor: [[AREA.sofa, '#9a5428'], [AREA.almofada, '#d8b46a']] });
    const ch = armModel ? { group: armModel } : chesterfield(1.05, M.sofaLeather, { pillows: false });
    const ax = -10.85, az = -1.45;
    const f = new THREE.Vector3(TV_POS.x + 0.2 - ax, 0, TV_POS.z - az).normalize();
    ch.group.rotation.y = Math.atan2(-f.z, -f.x);
    ch.group.position.set(ax, 0, az);
    scene.add(ch.group);
    addBox(ax, az, 0.95, 0.95);
    const aseat = { pos: new THREE.Vector3(ax + f.x * 0.1, 0, az + f.z * 0.1), yaw: Math.atan2(-f.x, -f.z), eye: 1.1, pitch: 0.05 };
    seats.push(aseat);
    interactables.push({ id: 'seat', seat: aseat, pos: aseat.pos.clone().setY(0.5), radius: 1.1, label: 'E — sentar na poltrona' });

    // mesa de centro oval com revistas, petisco e vela
    const ct = collector();
    const ctX = -10.55;
    const ctModel = prop('mesa_centro', { ry: Math.PI / 2, size: [0.68, 0.4425, 1.12] });
    if (!ctModel) {
      ct.add(new THREE.CylinderGeometry(0.42, 0.42, 0.045, 40), M.varnish, { y: 0.42, sx: 0.78, sz: 1.32 });
      ct.add(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 40), M.darkWood, { y: 0.16, sx: 0.78, sz: 1.32 });
      for (const [lx, lz] of [[-0.2, -0.4], [0.2, -0.4], [-0.2, 0.4], [0.2, 0.4]]) ct.add(turnedLeg, M.darkWood, { x: lx, z: lz, sy: 0.4 / 0.7 });
    }
    ct.add(rb(0.21, 0.006, 0.28, 0.002), std({ color: '#c43c2c', roughness: 0.7 }), { y: 0.446, z: -0.22, ry: 0.3 });
    ct.add(rb(0.21, 0.006, 0.28, 0.002), std({ color: '#f2e6c8', roughness: 0.7 }), { y: 0.452, z: -0.2, ry: 0.1 });
    ct.add(new THREE.CylinderGeometry(0.09, 0.06, 0.03, 20), plateM, { y: 0.457, z: 0.22 });
    for (let i = 0; i < 7; i++) ct.add(new THREE.SphereGeometry(0.015, 8, 6), snackM, { x: (Math.random() - 0.5) * 0.07, y: 0.478, z: 0.22 + (Math.random() - 0.5) * 0.07, sy: 0.7 });
    const ctg = ct.build();
    if (ctModel) ctg.add(ctModel);
    ctg.position.set(ctX, 0, LZ);
    scene.add(ctg);
    candle(ctX + 0.05, 0.443, LZ + 0.02, false);
    addBox(ctX, LZ, 0.68, 1.12);
    surfaces.push({ minX: ctX - 0.3, maxX: ctX + 0.3, minZ: LZ - 0.5, maxZ: LZ + 0.5, y: 0.4425 });

    // luminária de chão (atrás do sofá, canto da leitura)
    const lampAt = (x, z, h, shadeR, tier, intensity) => {
      const lm = prop('luminaria_chao', { height: h + 0.25, recolor: [[AREA.cupula, '#f3d9a8']], glow: [AREA.cupula, '#ffb45a', 0.55] });
      if (lm) {
        lm.position.set(x, 0, z);
        scene.add(lm);
        lm.traverse(o => { if (o.isMesh) o.castShadow = false; });
        const pl = new THREE.PointLight(0xffb468, intensity, 4.8, 1.7);
        pl.position.set(x, h - 0.15, z);
        addLight(pl, tier);
        return;
      }
      const g = collector();
      g.add(new THREE.CylinderGeometry(0.15, 0.17, 0.03, 24), brass, { y: 0.015 });
      g.add(new THREE.CylinderGeometry(0.012, 0.012, h, 10), brass, { y: h / 2 });
      const gg = g.build();
      gg.add(mesh(new THREE.CylinderGeometry(shadeR * 0.75, shadeR, shadeR * 1.2, 28, 1, true), M.shade, { y: h + 0.02, cast: false }));
      gg.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), bulbMat(0xffc27a), { y: h - 0.04, cast: false }));
      gg.position.set(x, 0, z);
      scene.add(gg);
      const pl = new THREE.PointLight(0xffb468, intensity, 4.8, 1.7);
      pl.position.set(x, h - 0.05, z);
      addLight(pl, tier);
    };
    lampAt(sofaX + 0.2, LZ - 1.5, 1.55, 0.22, 1, 2.6);
    addBox(sofaX + 0.2, LZ - 1.5, 0.36, 0.36);
    // mesinha lateral com abajur
    const sideModel = prop('mesinha', { size: [0.48, 0.578, 0.48] });
    if (sideModel) {
      const lamp = prop('abajur', { height: 0.36, recolor: [[AREA.cupula, '#f3d9a8']], glow: [AREA.cupula, '#ffb45a', 0.55] });
      if (lamp) { lamp.position.y = 0.578; lamp.traverse(o => { if (o.isMesh) o.castShadow = false; }); sideModel.add(lamp); }
      sideModel.position.set(sofaX - 0.05, 0, LZ + 1.48);
      scene.add(sideModel);
      const pl = new THREE.PointLight(0xffb468, 1.4, 3.2, 1.8);
      pl.position.set(sofaX - 0.05, 0.85, LZ + 1.48);
      addLight(pl, 2);
      addBox(sofaX - 0.05, LZ + 1.48, 0.48, 0.48);
      surfaces.push({ x: sofaX - 0.05, z: LZ + 1.48, r: 0.12, y: 0.578 });
    } else {
      const g = collector();
      g.add(new THREE.CylinderGeometry(0.24, 0.24, 0.035, 28), M.varnish, { y: 0.56 });
      g.add(new THREE.CylinderGeometry(0.035, 0.05, 0.54, 12), M.darkWood, { y: 0.28 });
      g.add(new THREE.CylinderGeometry(0.17, 0.2, 0.03, 20), M.darkWood, { y: 0.015 });
      g.add(lathe(smoothProfile([[0.0001, 0], [0.07, 0], [0.09, 0.08], [0.06, 0.18], [0.02, 0.22], [0.0001, 0.23]], 10), 18), std({ color: '#2f5d4a', roughness: 0.25 }), { y: 0.577 });
      const gg = g.build();
      gg.add(mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.18, 24, 1, true), M.shade, { y: 0.9, cast: false }));
      gg.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), bulbMat(0xffc27a), { y: 0.86, cast: false }));
      gg.position.set(sofaX - 0.05, 0, LZ + 1.48);
      scene.add(gg);
      const pl = new THREE.PointLight(0xffb468, 1.4, 3.2, 1.8);
      pl.position.set(sofaX - 0.05, 0.92, LZ + 1.48);
      addLight(pl, 2);
      addBox(sofaX - 0.05, LZ + 1.48, 0.48, 0.48);
      surfaces.push({ x: sofaX - 0.05, z: LZ + 1.48, r: 0.22, y: 0.578 });
    }

    // tapete persa embaixo de tudo
    const rugC = document.createElement('canvas'); rugC.width = 384; rugC.height = 512;
    const r2 = rugC.getContext('2d');
    r2.fillStyle = '#6e1e1a'; r2.fillRect(0, 0, 384, 512);
    r2.fillStyle = '#e8cf9a'; for (let x = 0; x < 384; x += 8) { r2.fillRect(x, 0, 3, 10); r2.fillRect(x, 502, 3, 10); } // franja
    r2.strokeStyle = '#d9a441'; r2.lineWidth = 14; r2.strokeRect(22, 26, 340, 460);
    r2.strokeStyle = '#1f3a5a'; r2.lineWidth = 22; r2.strokeRect(44, 48, 296, 416);
    r2.fillStyle = '#d9a441';
    for (let y = 60; y < 460; y += 26) { r2.beginPath(); r2.arc(44, y, 5, 0, 7); r2.arc(340, y, 5, 0, 7); r2.fill(); }
    r2.fillStyle = '#8a2a20'; r2.fillRect(64, 70, 256, 372);
    // medalhão central
    r2.save(); r2.translate(192, 256);
    for (const [sc, col] of [[1, '#1f3a5a'], [0.78, '#d9a441'], [0.55, '#f2e6c8'], [0.32, '#6e1e1a']]) {
      r2.fillStyle = col; r2.beginPath();
      for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2, rr = (i % 2 ? 70 : 100) * sc; r2.lineTo(Math.cos(a) * rr * 0.8, Math.sin(a) * rr * 1.15); }
      r2.fill();
    }
    r2.restore();
    for (const [x, y] of [[64, 70], [320, 70], [64, 442], [320, 442]]) { r2.fillStyle = '#1f3a5a'; r2.beginPath(); r2.arc(x, y, 46, 0, 7); r2.fill(); r2.fillStyle = '#d9a441'; r2.beginPath(); r2.arc(x, y, 22, 0, 7); r2.fill(); }
    scene.add(mesh(new THREE.PlaneGeometry(2.5, 3.3), std({ map: TX.toTexture(rugC), roughness: 1 }), { x: -10.35, y: 0.004, z: LZ, rx: -Math.PI / 2, rz: Math.PI / 2, cast: false }));
  }

  // estante de livros e discos na parede do fundo, do lado do balcão
  {
    const c = collector();
    const bw = 1.9, bh = 2.1, bd = 0.34;
    c.add(rb(0.04, bh, bd, 0.01), M.varnish, { x: -bw / 2, y: bh / 2 });
    c.add(rb(0.04, bh, bd, 0.01), M.varnish, { x: bw / 2, y: bh / 2 });
    c.add(rb(bw + 0.06, 0.05, bd + 0.02, 0.01), M.darkWood, { y: bh });
    c.add(rb(bw, 0.02, 0.02, 0.005), M.darkWood, { y: bh / 2, z: -bd / 2 + 0.01 });
    const shelfY = [0.08, 0.5, 0.92, 1.34, 1.76];
    for (const y of shelfY) c.add(rb(bw, 0.03, bd, 0.008), M.varnish, { y });
    const cols = ['#7a1f2b', '#2f5d4a', '#d8b46a', '#1f3a5a', '#8a4a22', '#e0d2b0', '#4a2a5a', '#b8612a', '#26302a'];
    for (let si = 0; si < shelfY.length - 1; si++) {
      let x = -bw / 2 + 0.05;
      const y0 = shelfY[si] + 0.015;
      while (x < bw / 2 - 0.08) {
        if (si === 1 && x > -0.2 && x < 0.3) { // discos (capas quadradas) encostados
          for (let k = 0; k < 5; k++) c.add(rb(0.012, 0.31, 0.31, 0.002), std({ color: cols[(k * 3 + si) % cols.length], roughness: 0.7 }), { x: x + k * 0.016, y: y0 + 0.155, rz: 0.06 });
          x += 0.5; continue;
        }
        const bh2 = 0.22 + Math.random() * 0.14, bw2 = 0.025 + Math.random() * 0.03;
        const lean = Math.random() < 0.08 ? 0.25 : 0;
        c.add(rb(bw2, bh2, 0.2 + Math.random() * 0.06, 0.004), std({ color: cols[Math.floor(Math.random() * cols.length)], roughness: 0.8 }), { x: x + bw2 / 2, y: y0 + bh2 / 2, z: 0.02, rz: lean });
        x += bw2 + 0.004 + (lean ? 0.06 : 0);
        if (Math.random() < 0.07) x += 0.12;
      }
    }
    const g = c.build();
    g.position.set(-7.55, 0, ROOM.minZ + bd / 2 + 0.01);
    scene.add(g);
    addBox(-7.55, ROOM.minZ + bd / 2, bw + 0.1, bd + 0.1);
    potPlant(-7.55 - 0.6, bh + 0.025, ROOM.minZ + 0.18, 0.5, false);
  }

  // cortinas de veludo na janela (com bandô e varão de latão)
  {
    const cx = -3.2, zW = ROOM.maxZ - 0.09;
    const panel = (w, h, folds) => {
      const g = new THREE.PlaneGeometry(w, h, folds * 6, 8);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        const k = (y + h / 2) / h; // 0 embaixo, 1 em cima
        p.setZ(i, Math.sin((x / w + 0.5) * folds * Math.PI * 2) * 0.035 * (0.6 + 0.4 * (1 - k)));
      }
      g.computeVertexNormals();
      return g;
    };
    const ph = 2.62;
    for (const sx of [-1, 1]) {
      const m = mesh(panel(0.5, ph, 4), M.velvet, { x: cx + sx * 1.4, y: ph / 2 + 0.06, z: zW, ry: Math.PI, cast: false });
      scene.add(m);
    }
    scene.add(mesh(panel(2.95, 0.3, 14), M.velvet, { x: cx, y: 2.62, z: zW - 0.03, ry: Math.PI, cast: false }));
    scene.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 3.2, 10), brass, { x: cx, y: 2.79, z: zW + 0.02, rz: Math.PI / 2, cast: false }));
    for (const sx of [-1.62, 1.62]) scene.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), brass, { x: cx + sx, y: 2.79, z: zW + 0.02, cast: false }));
  }

  // quadrinhos na parede (pinturas simples em canvas)
  {
    const art = (kind, w = 256, h = 192) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      if (kind === 'praia') {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff9a5a'); gr.addColorStop(0.55, '#ffd27a'); gr.addColorStop(0.56, '#2a7aa0'); gr.addColorStop(1, '#e8c98a');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff2c0'; g.beginPath(); g.arc(w * 0.68, h * 0.52, 26, Math.PI, 0); g.fill();
        g.strokeStyle = '#3a2412'; g.lineWidth = 6; g.beginPath(); g.moveTo(40, h); g.quadraticCurveTo(60, 90, 30, 50); g.stroke();
        g.fillStyle = '#2f5d2a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(30, 50, 40, 9, i * 0.7, 0, 7); g.fill(); }
      } else if (kind === 'time') {
        g.fillStyle = '#f2e6c8'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1f8a3a'; g.fillRect(0, h * 0.62, w, h * 0.38);
        const cols = ['#f2d200', '#1f8a3a', '#f2d200', '#1f8a3a', '#f2d200'];
        for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.fillRect(24 + i * 44, 70, 32, 50); g.fillStyle = '#c99a76'; g.beginPath(); g.arc(40 + i * 44, 56, 13, 0, 7); g.fill(); }
        g.fillStyle = '#3a2412'; g.font = 'bold 22px serif'; g.textAlign = 'center'; g.fillText('RESENTEC F.C. 1987', w / 2, 30);
      } else if (kind === 'violao') {
        g.fillStyle = '#1f3a5a'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#d9a441'; g.beginPath(); g.ellipse(w * 0.45, h * 0.62, 44, 52, 0, 0, 7); g.ellipse(w * 0.45, h * 0.32, 32, 36, 0, 0, 7); g.fill();
        g.fillStyle = '#3a2412'; g.beginPath(); g.arc(w * 0.45, h * 0.5, 13, 0, 7); g.fill(); g.fillRect(w * 0.45 - 5, 0, 10, h * 0.3);
      } else { // retrato antigo (sépia)
        g.fillStyle = '#c8a878'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#5a4028'; g.beginPath(); g.arc(w / 2, h * 0.42, 36, 0, 7); g.fill(); g.fillRect(w / 2 - 60, h * 0.62, 120, h);
        g.fillStyle = '#2a1a10'; g.fillRect(w / 2 - 34, h * 0.34, 68, 8);
      }
      return TX.toTexture(c);
    };
    const frame = (x, y, z, ry, w, h, kind) => {
      const g = new THREE.Group();
      g.add(mesh(rb(w + 0.08, h + 0.08, 0.035, 0.01), kind === 'retrato' ? brass : M.darkWood, { cast: false }));
      g.add(mesh(new THREE.PlaneGeometry(w, h), std({ map: art(kind), roughness: 0.8 }), { z: 0.019, cast: false }));
      g.position.set(x, y, z); g.rotation.y = ry;
      scene.add(g);
    };
    frame(ROOM.maxX - 0.03, 2.05, 5.0, -Math.PI / 2, 0.62, 0.46, 'praia');
    frame(ROOM.maxX - 0.03, 1.72, 6.0, -Math.PI / 2, 0.42, 0.32, 'retrato');
    frame(ROOM.maxX - 0.03, 2.2, 6.2, -Math.PI / 2, 0.36, 0.27, 'violao');
    frame(ROOM.minX + 0.03, 2.05, 6.6, Math.PI / 2, 0.7, 0.5, 'time');
    frame(ROOM.minX + 0.03, 2.0, -5.3, Math.PI / 2, 0.42, 0.56, 'retrato');
    frame(-10.0, 2.15, ROOM.minZ + 0.03, 0, 0.6, 0.45, 'violao');
  }

  // ---------------------------------------------------------------- mesas de jogos (xadrez, damas, dominó)
  const gameNpcs = {};
  function gameTable(center, size, id, label, npcOpts) {
    const c = collector();
    c.add(rb(size, 0.04, size, 0.012), woodTop, { y: GAME_TABLE_Y - 0.02 });
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.add(turnedLeg, woodFront, { x: lx * (size / 2 - 0.06), z: lz * (size / 2 - 0.06), sy: (GAME_TABLE_Y - 0.04) / 0.7 });
    for (const [w, d, x, z] of [[size - 0.1, 0.025, 0, size / 2 - 0.06], [size - 0.1, 0.025, 0, -(size / 2 - 0.06)], [0.025, size - 0.1, size / 2 - 0.06, 0], [0.025, size - 0.1, -(size / 2 - 0.06), 0]]) c.add(rb(w, 0.08, d, 0.008), woodFront, { x, z, y: GAME_TABLE_Y - 0.08 });
    const g = c.build();
    g.position.set(center.x, 0, center.z);
    scene.add(g);
    addBox(center.x, center.z, size + 0.05, size + 0.05);
    chairAt(center.x, center.z + size / 2 + 0.3, new THREE.Vector3(0, 0, -1), '', false);
    chairAt(center.x, center.z - size / 2 - 0.3, new THREE.Vector3(0, 0, 1), '', false);
    const npc = buildPerson({ ...npcOpts, seated: true, table: GAME_TABLE_Y, reach: 0.36 });
    npc.group.position.set(center.x, 0, center.z - size / 2 - 0.32);
    npc.group.rotation.y = 0;
    scene.add(npc.group);
    updaters.push(npc.update);
    gameNpcs[id] = npc;
    interactables.push({ id, pos: center.clone().setY(0.8), radius: size / 2 + 1.0, label });
  }
  gameTable(CHESS_POS, 0.75, 'chess', 'E — jogar xadrez com o Seu Abílio', { name: 'Seu Abílio', look: { skin: '#c99a76', hair: 'calvo', hairColor: '#e8e8e8', beard: 'bigodao', glasses: 'redondo', glassesColor: '#d8a93a', top: 'social', topColor: '#5d4a3a', bottom: 'calca', bottomColor: '#2b2622', eyeColor: '#5a6a7a', eyes: 'sono', brows: 'grossa' } });
  gameTable(CHECKERS_POS, 0.75, 'checkers', 'E — jogar damas com a Dona Cida', { name: 'Dona Cida', look: { skin: '#b07a55', hair: 'coque', hairColor: '#9a9a9a', glasses: 'gatinho', glassesColor: '#7a2a1a', eyes: 'cilios', marks: 'batom', top: 'mangaLonga', pattern: 'floral', topColor: '#7a3b8f', topColor2: '#f2d200', acc: 'perolas', bottom: 'calca', bottomColor: '#2b2236' } });
  gameTable(DOMINO_POS, 1.05, 'domino', 'E — jogar dominó com o Tonhão', { name: 'Tonhão', look: { skin: '#6b4029', hair: 'careca', hairColor: '#111', beard: 'cheia', acc: 'corrente', top: 'regata', topColor: '#c43c2c', bottom: 'bermuda', bottomColor: '#22324a', build: 'forte', mouth: 'sorrisao', brows: 'grossa' } });

  // air hockey: o Juninho fica em pé na outra ponta
  const juninho = buildPerson({ seated: false, name: 'Juninho', look: { skin: '#d9a47c', hair: 'cacheado', hairColor: '#2a1a10', top: 'camiseta', pattern: 'listrado', topColor: '#1f9d8b', topColor2: '#e8f7f4', bottom: 'short', bottomColor: '#222', shoeColor: '#f2f2f2', marks: 'sardas', build: 'magro', height: 'baixo', mouth: 'lingua' } });
  juninho.group.position.set(HOCKEY_POS.x - 1.3, 0, HOCKEY_POS.z - 0.2);
  juninho.group.rotation.y = Math.PI / 2;
  scene.add(juninho.group);
  updaters.push(juninho.update);
  gameNpcs.hockey = juninho;
  addBox(HOCKEY_POS.x, HOCKEY_POS.z, 2.3, 1.3);
  interactables.push({ id: 'hockey', pos: HOCKEY_POS.clone().setY(0.8), radius: 2.0, label: 'E — jogar air hockey com o Juninho', box: { hx: 1.15, hz: 0.65 } });

  // ---------------------------------------------------------------- cozinha (atrás da parede do balcão)
  const kitchen = buildKitchen(scene, { K: KITCHEN, DOOR, ROOM, M, mesh, std, addBox, addLight, interactables, updaters, surfaces, bulbMat, addHalo });
  // paredes da cozinha que o jogador não atravessa: a parede do bar dos dois lados da porta
  colliders.push({ minX: KITCHEN.minX - 1, maxX: DOOR.x0, minZ: ROOM.minZ - 0.3, maxZ: ROOM.minZ + 0.02 });
  colliders.push({ minX: DOOR.x1, maxX: KITCHEN.maxX + 1, minZ: ROOM.minZ - 0.3, maxZ: ROOM.minZ + 0.02 });

  return { colliders, interactables, updaters, crew, seatCrew, chairPos, trucoTable, bartender, billy, seats, tv, gameNpcs, lights, mirror, surfaces, kitchen };
}
