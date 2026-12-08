// O bar: sala, balcão, prateleiras, neon, jukebox, mesas, TV, sofá e a turma.
import * as THREE from 'three';
import * as TX from './textures.js';
import { buildPerson } from './people.js';
import { roundedBox, collector, lathe, smoothProfile } from './geo.js';

export const ROOM = { minX: -12, maxX: 12, minZ: -6, maxZ: 10, h: 3.6 };
export const POOL_POS = new THREE.Vector3(-7.4, 0, 0.6);
export const TRUCO_POS = new THREE.Vector3(6.8, 0, 0.6);
export const PING_POS = new THREE.Vector3(-7.2, 0, 6.6);
export const CHESS_POS = new THREE.Vector3(8.6, 0, 6.6);
export const CHECKERS_POS = new THREE.Vector3(4.9, 0, 6.6);
export const DOMINO_POS = new THREE.Vector3(-2.4, 0, 6.9);
export const GAME_TABLE_Y = 0.74;
export const TV_POS = new THREE.Vector3(ROOM.minX + 0.08, 2.05, POOL_POS.z);
export const TRUCO_TABLE = { r: 0.78, topY: 0.76, seatR: 1.02 };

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

  // ---------------------------------------------------------------- materiais
  const M = {
    floor: TX.pbrMaterial(TX.woodPlanks('#8a5530', 1024, 1024, 12), [W / 2.6, D / 2.6], { normal: 3, roughness: 1 }),
    checker: TX.pbrMaterial(TX.checker(512, 512, 8), [4.5, 1.3], { normal: 3, roughness: 1 }),
    brick: TX.pbrMaterial(TX.bricks(512, 512), [W / 3.2, (H - 1.1) / 1.6], { normal: 4, normalScale: 1.2, roughness: 1 }),
    plaster: TX.pbrMaterial(TX.plaster('#4a7a63', 256, 256), [5, 2], { normal: 2, normalScale: 0.5, roughness: 1 }),
    wainscot: TX.pbrMaterial(TX.wainscot('#5e351b', 512, 256, 8), [W / 2.4, 1], { normal: 2.5, roughness: 1 }),
    ceiling: TX.pbrMaterial(TX.tinCeiling('#5a4636'), [W / 1.5, D / 1.5], { normal: 3, normalScale: 0.6, roughness: 1, metalness: 0.15 }),
    beam: TX.pbrMaterial(TX.woodGrain('#3a2010', 256, 256), [1, 6], { normal: 2, roughness: 1 }),
    darkWood: TX.pbrMaterial(TX.woodGrain('#2e170a', 256, 256), [1, 1], { normal: 2, roughness: 0.9 }),
    varnish: TX.pbrMaterial(TX.woodGrain('#4a230f', 512, 256), [1, 1], { normal: 1.5, normalScale: 0.5, roughness: 0.55 }),
    counterFront: TX.pbrMaterial(TX.wainscot('#3b1e0e', 512, 256, 10), [2.2, 1], { normal: 3, roughness: 1 }),
    chairWood: TX.pbrMaterial(TX.woodGrain('#5a2f16', 256, 256), [1, 1], { normal: 1.5, normalScale: 0.6, roughness: 0.75 }),
    redLeather: TX.pbrMaterial(TX.leather('#7a1a1a'), [3, 3], { normal: 2, normalScale: 0.6, roughness: 1 }),
    sofaLeather: TX.pbrMaterial(TX.leather('#6b1f2a'), [4, 4], { normal: 1.5, normalScale: 0.4, roughness: 1 }),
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
  const woodFront = M.darkWood;
  const chrome = M.chrome, brass = M.brass;

  // ---------------------------------------------------------------- chão / paredes / teto
  const floor = mesh(new THREE.PlaneGeometry(W, D), M.floor, { z: CZ, cast: false, rx: -Math.PI / 2 });
  scene.add(floor);
  const chk = mesh(new THREE.PlaneGeometry(9, 2.6), M.checker, { cast: false, rx: -Math.PI / 2 });
  chk.position.set(-2.4, 0.003, -3.5);
  scene.add(chk);

  const wallDefs = [
    { w: W, x: 0, z: ROOM.minZ, ry: 0, mat: M.brick },             // norte (balcão)
    { w: W, x: 0, z: ROOM.maxZ, ry: Math.PI, mat: M.plaster },     // sul (entrada)
    { w: D, x: ROOM.minX, z: CZ, ry: Math.PI / 2, mat: M.plaster }, // oeste (sinuca)
    { w: D, x: ROOM.maxX, z: CZ, ry: -Math.PI / 2, mat: M.plaster } // leste (truco)
  ];
  for (const wd of wallDefs) {
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), wd.ry);
    const at = (off, y) => ({ x: wd.x + n.x * off, y, z: wd.z + n.z * off, ry: wd.ry });
    scene.add(mesh(new THREE.PlaneGeometry(wd.w, H - 1.1), wd.mat, { ...at(0, 1.1 + (H - 1.1) / 2), cast: false }));
    const wMat = M.wainscot.clone(); wMat.map = M.wainscot.map.clone(); wMat.map.repeat.set(wd.w / 2.4, 1); wMat.normalMap = M.wainscot.normalMap.clone(); wMat.normalMap.repeat.set(wd.w / 2.4, 1); wMat.roughnessMap = null;
    scene.add(mesh(new THREE.PlaneGeometry(wd.w, 1.1), wMat, { ...at(0.01, 0.55), cast: false }));
    scene.add(mesh(rb(wd.w, 0.07, 0.06, 0.02), M.darkWood, { ...at(0.03, 1.12), cast: false }));   // cimalha do lambri
    scene.add(mesh(rb(wd.w, 0.13, 0.03, 0.01), M.darkWood, { ...at(0.02, 0.065), cast: false }));  // rodapé
    scene.add(mesh(rb(wd.w, 0.1, 0.1, 0.04), M.darkWood, { ...at(0.03, H - 0.05), cast: false }));  // moldura do teto
  }

  scene.add(mesh(new THREE.PlaneGeometry(W, D), M.ceiling, { y: H, z: CZ, cast: false, rx: Math.PI / 2 }));
  for (let x = ROOM.minX + 2; x < ROOM.maxX; x += 3) {
    scene.add(mesh(rb(0.22, 0.25, D, 0.02), M.beam, { x, y: H - 0.125, z: CZ, cast: false }));
  }

  // ---------------------------------------------------------------- iluminação
  scene.add(new THREE.HemisphereLight(0xffe6c8, 0x4a2c18, 1.35));
  scene.add(new THREE.AmbientLight(0x6a4a33, 0.9));

  // luminária pendente de esmalte (sino)
  const bellGeo = lathe(smoothProfile([[0.24, -0.2], [0.2, -0.16], [0.12, -0.07], [0.06, -0.02], [0.02, 0.0]], 16), 28);
  function hangingLamp(x, z, len, color = 0xffd08a) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, len), M.black, { y: H - len / 2, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), M.black, { y: H - 0.01, cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), brass, { y: H - len - 0.01, cast: false }));
    g.add(mesh(bellGeo, M.enamel, { y: H - len, cast: false }));
    g.add(mesh(bellGeo, M.enamelIn, { y: H - len, cast: false }));
    g.add(mesh(new THREE.SphereGeometry(0.05, 16, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false }), { y: H - len - 0.12, cast: false }));
    g.position.set(x, 0, z);
    scene.add(g);
    return H - len - 0.15;
  }

  // luz da sinuca (luminária comprida)
  {
    const g = new THREE.Group();
    g.add(mesh(rb(1.7, 0.14, 0.36, 0.05), M.enamel, { y: 1.82, cast: false }));
    g.add(mesh(rb(1.76, 0.03, 0.4, 0.012), brass, { y: 1.75, cast: false }));
    for (const sx of [-0.55, 0, 0.55]) g.add(mesh(new THREE.BoxGeometry(0.42, 0.01, 0.28), new THREE.MeshBasicMaterial({ color: 0xfff1cf }), { x: sx, y: 1.74, cast: false }));
    for (const sx of [-0.7, 0.7]) g.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, H - 1.89), M.black, { x: sx, y: (H + 1.89) / 2, cast: false }));
    g.position.copy(POOL_POS);
    scene.add(g);
    const spot = new THREE.SpotLight(0xfff0d0, 38, 6, Math.PI / 3.2, 0.5, 1.6);
    spot.position.set(POOL_POS.x, 1.74, POOL_POS.z);
    spot.target.position.set(POOL_POS.x, 0, POOL_POS.z);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.camera.near = 0.2;
    scene.add(spot, spot.target);
  }
  // luz do truco
  {
    const y = hangingLamp(TRUCO_POS.x, TRUCO_POS.z, 1.35);
    const spot = new THREE.SpotLight(0xffd9a0, 22, 6, Math.PI / 2.8, 0.6, 1.5);
    spot.position.set(TRUCO_POS.x, y, TRUCO_POS.z);
    spot.target.position.set(TRUCO_POS.x, 0, TRUCO_POS.z);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.camera.near = 0.2;
    scene.add(spot, spot.target);
  }
  // luzes do balcão
  for (const x of [-5, -2.4, 0.2]) {
    const y = hangingLamp(x, -4.25, 1.0, 0xffc070);
    const pl = new THREE.PointLight(0xffb060, 4, 5, 1.6);
    pl.position.set(x, y - 0.05, -4.25);
    scene.add(pl);
  }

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
  // fechamento do balcão até a parede (lado leste)
  scene.add(mesh(rb(0.6, 1.0, 1.3, 0.03), M.counterFront, { x: counterX + counterW / 2 - 0.3, y: 0.5, z: -5.3 }));
  scene.add(mesh(rb(0.68, 0.07, 1.36, 0.03), woodTop, { x: counterX + counterW / 2 - 0.3, y: 1.04, z: -5.3 }));
  addBox(counterX + counterW / 2 - 0.3, -5.3, 0.7, 1.4);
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
    const stool = c.build();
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
    scene.add(mesh(new THREE.PlaneGeometry(6.4, 1.5), std({ color: '#2b3440', metalness: 1, roughness: 0.08 }), { x: sx, y: 1.95, z: wz + 0.02, cast: false }));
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
      scene.add(pl);
    }
    return m;
  }
  const mainNeon = neonSign('RESENTEC', '#ff2e88', 3.6, 0.9, new THREE.Vector3(-2.6, 3.05, ROOM.minZ + 0.06), 0, 0xff2e88);
  neonSign('SINUCA', '#00d0ff', 2.2, 0.55, new THREE.Vector3(ROOM.minX + 0.05, 2.7, -3.0), Math.PI / 2, 0x00b7ff);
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
    ['CHOPP\nEM\nDOBRO', 'happy hour\n18h às 20h', '#c76b00', '#fff3d6', new THREE.Vector3(-5.3, 1.95, ROOM.maxZ - 0.04), Math.PI],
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
    const jl = new THREE.PointLight(0xff5a8a, 2, 3, 2); jl.position.set(ROOM.maxX - 1, 1, -3.6); scene.add(jl);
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
    const g = c.build();
    g.position.set(0.3, 0, 0.6);
    scene.add(g);
    addBox(0.3, 0.6, 0.6, 0.6);
  }

  // ---------------------------------------------------------------- cadeira de bistrô (modelo único, clonado)
  // costas em +z local; a pessoa sentada olha pra -z local
  const chairModel = (() => {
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

  // ---------------------------------------------------------------- plafons no teto + ventiladores
  const plafonRim = lathe(smoothProfile([[0.0001, 0], [0.4, 0], [0.43, 0.02], [0.42, 0.06], [0.0001, 0.07]], 8), 36);
  const plafonGlobe = new THREE.SphereGeometry(0.38, 32, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38);
  const plafonMat = new THREE.MeshBasicMaterial({ color: 0xfff2dc, toneMapped: false });
  for (const x of [-8, 0, 8]) for (const z of [-1, 5.2]) {
    const g = new THREE.Group();
    g.add(mesh(plafonRim, brass, { y: H - 0.07, cast: false }));
    g.add(mesh(plafonGlobe, plafonMat, { y: H - 0.07 + 0.29, cast: false }));
    g.position.set(x, 0, z);
    scene.add(g);
    const pl = new THREE.PointLight(0xffe4c4, 14, 13, 1.2);
    pl.position.set(x, H - 0.3, z);
    scene.add(pl);
  }
  {
    const bladeMat = M.chairWood;
    const housing = lathe(smoothProfile([[0.0001, 0], [0.09, 0.005], [0.12, 0.05], [0.1, 0.1], [0.04, 0.12], [0.0001, 0.125]], 10), 24);
    for (const [fx, fz] of [[-4, 2.2], [4, 2.2]]) {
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

  // ---------------------------------------------------------------- plantas nos cantos
  {
    const leafM = new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.leafTex()), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
    const leafGeo = new THREE.PlaneGeometry(0.16, 0.42);
    leafGeo.translate(0, 0.21, 0);
    const potGeo = lathe(smoothProfile([[0.0001, 0], [0.16, 0], [0.2, 0.3], [0.23, 0.42], [0.21, 0.44]], 10), 24);
    function plant(x, z, s = 1) {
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
      g.position.set(x, 0, z);
      scene.add(g);
      addBox(x, z, 0.5 * s, 0.5 * s);
    }
    plant(ROOM.minX + 0.45, ROOM.maxZ - 0.45, 1.1);
    plant(ROOM.maxX - 0.45, ROOM.maxZ - 0.45, 1.1);
    plant(1.4, ROOM.maxZ - 0.4, 0.9);
    plant(ROOM.maxX - 0.45, -5.5, 1.0);
  }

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
  function roundTable(x, z, n, r = 0.45) {
    const c = collector();
    c.add(tableTopGeo(r), woodTop, { y: 0.74 });
    c.add(pedestal, M.iron, {});
    c.add(new THREE.CylinderGeometry(0.1, 0.08, 0.02, 20), plateM, { y: 0.77, x: 0.08 });
    for (let i = 0; i < 6; i++) c.add(new THREE.SphereGeometry(0.016, 8, 6), snackM, { x: 0.08 + (Math.random() - 0.5) * 0.1, y: 0.787, z: (Math.random() - 0.5) * 0.1, sy: 0.7 });
    c.add(new THREE.CylinderGeometry(0.06, 0.05, 0.025, 16), ashM, { y: 0.775, x: -0.14, z: 0.08 });
    const g = c.build();
    g.position.set(x, 0, z);
    scene.add(g);
    addBox(x, z, r * 1.6, r * 1.6);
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

  // ---------------------------------------------------------------- TV perto da sinuca + sofá
  const tv = {};
  {
    const g = new THREE.Group();
    g.add(mesh(rb(2.5, 1.45, 0.07, 0.025), M.black, { cast: false }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 1.33), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    scr.position.z = 0.037;
    g.add(scr);
    const led = mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }), { x: 1.1, y: -0.69, z: 0.04, cast: false });
    g.add(led);
    g.add(mesh(rb(0.3, 0.3, 0.06, 0.01), M.iron, { z: -0.05, cast: false }));
    g.position.copy(TV_POS);
    g.rotation.y = Math.PI / 2;
    scene.add(g);
    // rack embaixo
    const rack = new THREE.Group();
    rack.add(mesh(rb(0.45, 0.5, 1.8, 0.02), M.darkWood, { y: 0.27 }));
    for (const z of [-0.45, 0.45]) {
      rack.add(mesh(rb(0.02, 0.36, 0.84, 0.008), M.chairWood, { x: 0.23, y: 0.28, z, cast: false }));
      rack.add(mesh(rb(0.02, 0.02, 0.12, 0.008), brass, { x: 0.245, y: 0.38, z: z + (z < 0 ? 0.3 : -0.3), cast: false }));
    }
    for (const [lx, lz] of [[-0.18, -0.85], [0.18, -0.85], [-0.18, 0.85], [0.18, 0.85]]) rack.add(mesh(new THREE.CylinderGeometry(0.015, 0.01, 0.04, 8), brass, { x: lx, y: 0.02, z: lz, cast: false }));
    rack.add(mesh(rb(0.3, 0.06, 0.36, 0.02), M.black, { y: 0.55, z: -0.5, cast: false }));
    rack.add(mesh(rb(0.1, 0.025, 0.15, 0.012), M.black, { y: 0.535, z: 0.3, ry: 0.4, cast: false }));
    rack.position.set(ROOM.minX + 0.25, 0, TV_POS.z);
    scene.add(rack);
    addBox(ROOM.minX + 0.25, TV_POS.z, 0.5, 1.8);
    tv.screen = scr; tv.led = led; tv.group = g;
    interactables.push({ id: 'tv', pos: TV_POS.clone().setY(1.2), radius: 4.0, label: 'E — TV (transmitir minha tela)' });
    // sofá de couro, com almofadas
    const L = M.sofaLeather;
    const sx = ROOM.minX + 2.15, sz = TV_POS.z;
    const sofa = new THREE.Group();
    sofa.add(mesh(rb(0.85, 0.3, 1.9, 0.06), L, { y: 0.21 }));
    sofa.add(mesh(rb(0.24, 0.72, 1.9, 0.09), L, { x: 0.32, y: 0.5, rz: -0.08 }));
    for (const z of [-0.95, 0.95]) sofa.add(mesh(rb(0.85, 0.5, 0.2, 0.08), L, { y: 0.36, z }));
    for (const z of [-0.43, 0.43]) {
      sofa.add(mesh(rb(0.66, 0.14, 0.84, 0.06), L, { x: -0.07, y: 0.42, z }));
      sofa.add(mesh(rb(0.16, 0.42, 0.8, 0.07), L, { x: 0.18, y: 0.66, z, rz: -0.18 }));
    }
    for (const [lx, lz] of [[-0.35, -0.85], [0.35, -0.85], [-0.35, 0.85], [0.35, 0.85]]) sofa.add(mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.06, 10), M.darkWood, { x: lx, y: 0.03, z: lz }));
    sofa.add(mesh(rb(0.36, 0.36, 0.12, 0.05), std({ color: '#d9a441', roughness: 0.9 }), { x: 0.1, y: 0.62, z: 0.68, rz: -0.35, ry: 0.3 }));
    sofa.position.set(sx, 0, sz);
    scene.add(sofa);
    addBox(sx, sz, 0.9, 2.1);
    for (const z of [-0.45, 0.45]) {
      const seat = { pos: new THREE.Vector3(sx - 0.05, 0, sz + z), yaw: Math.PI / 2, eye: 1.12, pitch: 0.12 };
      seats.push(seat);
      interactables.push({ id: 'seat', seat, pos: seat.pos.clone().setY(0.5), radius: 1.2, label: 'E — sentar no sofá' });
    }
    // tapete
    const rugC = document.createElement('canvas'); rugC.width = 256; rugC.height = 384;
    const rg = rugC.getContext('2d');
    rg.fillStyle = '#7a2a1a'; rg.fillRect(0, 0, 256, 384);
    rg.strokeStyle = '#e0b060'; rg.lineWidth = 10; rg.strokeRect(14, 14, 228, 356);
    rg.strokeStyle = '#1f3a5a'; rg.lineWidth = 6; rg.strokeRect(34, 34, 188, 316);
    for (let i = 0; i < 5; i++) { rg.fillStyle = ['#e0b060', '#1f3a5a', '#f2e6c8'][i % 3]; rg.beginPath(); rg.moveTo(128, 70 + i * 60); rg.lineTo(170, 100 + i * 60); rg.lineTo(128, 130 + i * 60); rg.lineTo(86, 100 + i * 60); rg.fill(); }
    scene.add(mesh(new THREE.PlaneGeometry(1.6, 2.4), std({ map: TX.toTexture(rugC), roughness: 1 }), { x: ROOM.minX + 1.3, y: 0.004, z: sz, rx: -Math.PI / 2, cast: false }));
  }

  // ---------------------------------------------------------------- mesas de jogos (xadrez, damas, dominó)
  const gameNpcs = {};
  const turnedLeg = lathe(smoothProfile([[0.0001, 0], [0.022, 0], [0.026, 0.05], [0.018, 0.2], [0.024, 0.4], [0.02, 0.55], [0.03, 0.62], [0.03, 0.7], [0.0001, 0.7]], 16), 12);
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

  // ping pong: o Juninho fica em pé na outra ponta
  const juninho = buildPerson({ seated: false, name: 'Juninho', look: { skin: '#d9a47c', hair: 'cacheado', hairColor: '#2a1a10', top: 'camiseta', pattern: 'listrado', topColor: '#1f9d8b', topColor2: '#e8f7f4', bottom: 'short', bottomColor: '#222', shoeColor: '#f2f2f2', marks: 'sardas', build: 'magro', height: 'baixo', mouth: 'lingua' } });
  juninho.group.position.set(PING_POS.x - 2.0, 0, PING_POS.z);
  juninho.group.rotation.y = Math.PI / 2;
  scene.add(juninho.group);
  updaters.push(juninho.update);
  gameNpcs.pingpong = juninho;
  addBox(PING_POS.x, PING_POS.z, 2.85, 1.6);
  interactables.push({ id: 'pingpong', pos: PING_POS.clone().setY(0.8), radius: 2.3, label: 'E — jogar ping pong com o Juninho', box: { hx: 1.4, hz: 0.78 } });

  return { colliders, interactables, updaters, crew, seatCrew, chairPos, trucoTable, bartender, billy, seats, tv, gameNpcs };
}
