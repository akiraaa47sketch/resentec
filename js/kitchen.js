// A cozinha do Seu Zé: atrás da parede do balcão, entrando pela porta vaivém.
// Prateleira cheia de cachaça barata, geladeira com as misturas, pia, fogão e a
// bancada do meio com a coqueteleira e a pilha de copão. É aqui que nasce o drink miserável.
import * as THREE from 'three';
import * as TX from './textures.js';
import { roundedBox as rb, collector, lathe, smoothProfile } from './geo.js';
import { LIQUORS } from './items.js';
import { prop, hasModels, AREA } from './models.js';

export function buildKitchen(scene, ctx) {
  const { K, DOOR, ROOM, M, mesh, std, addBox, addLight, interactables, updaters, surfaces, bulbMat, addHalo } = ctx;
  const W = K.maxX - K.minX, D = K.maxZ - K.minZ, H = K.h;
  const cx = (K.minX + K.maxX) / 2, cz = (K.minZ + K.maxZ) / 2;
  const addSurf = (x0, x1, z0, z1, y) => surfaces.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, y });
  // coloca um modelo 3D (models.js); devolve null se não tiver
  const put = (name, x, y, z, rot, opts) => {
    const g = prop(name, opts);
    if (!g) return null;
    g.position.set(x, y, z); g.rotation.y = rot;
    scene.add(g);
    return g;
  };
  const M3 = hasModels();

  const KM = {
    floor: TX.pbrMaterial(TX.checker(512, 512, 8), [W / 2.4, D / 2.4], { normal: 3, roughness: 1 }),
    tile: TX.azulejo(256, 256, 4),
    paint: TX.pbrMaterial(TX.plaster('#d9c9a3', 256, 256), [1, 1], { normal: 1.5, roughness: 1 }),
    ceiling: TX.pbrMaterial(TX.plaster('#e6dcc4', 256, 256), [W / 2, D / 2], { normal: 1, roughness: 1 }),
    granite: std({ color: '#3a3532', roughness: 0.35, metalness: 0.05 }),
    cabinet: TX.pbrMaterial(TX.wainscot('#8a5a32', 512, 256, 6), [1.5, 1], { normal: 2, roughness: 0.9 }),
    white: std({ color: '#efeae0', roughness: 0.35 }),
    steel: std({ color: '#c4c8cc', metalness: 0.55, roughness: 0.3 }),
    door: TX.pbrMaterial(TX.doorPanel('#9a4a26'), [1, 1], { normal: 3, roughness: 0.8 }),
    dark: std({ color: '#141414', roughness: 0.6 })
  };
  const tileTex = (w, h) => {
    const p = TX.pbr(KM.tile, [w / 0.6, h / 0.6], { normal: 2, roughness: 0.25 });
    return new THREE.MeshStandardMaterial(p);
  };
  const paintTex = (w, h) => {
    const m = KM.paint.clone();
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (KM.paint[k]) { m[k] = KM.paint[k].clone(); m[k].repeat.set(w / 2, h / 2); m[k].needsUpdate = true; }
    return m;
  };

  // ---------------------------------------------------------------- piso, paredes, teto
  scene.add(mesh(new THREE.PlaneGeometry(W, D), KM.floor, { x: cx, z: cz, rx: -Math.PI / 2, cast: false }));
  scene.add(mesh(new THREE.PlaneGeometry(W, D), KM.ceiling, { x: cx, y: H, z: cz, rx: Math.PI / 2, cast: false }));
  // tampa o vão entre o teto da cozinha (3,0) e o do bar (3,6) visto de dentro
  const TILE_H = 1.55;
  const walls = [
    { x: cx, z: K.minZ, ry: 0, w: W },                    // norte
    { x: K.minX, z: cz, ry: Math.PI / 2, w: D },          // oeste
    { x: K.maxX, z: cz, ry: -Math.PI / 2, w: D },         // leste
    { x: cx, z: K.maxZ, ry: Math.PI, w: W, door: DOOR }   // sul (a parede da porta, vista de dentro)
  ];
  for (const wd of walls) {
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), wd.ry);
    const t = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), wd.ry);
    const at = (u, off, y) => ({ x: wd.x + t.x * u + n.x * off, y, z: wd.z + t.z * u + n.z * off, ry: wd.ry });
    let spans = [[-wd.w / 2, wd.w / 2]];
    if (wd.door) {
      const u0 = (wd.door.x0 - wd.x) * t.x, u1 = (wd.door.x1 - wd.x) * t.x;
      const a = Math.min(u0, u1), b = Math.max(u0, u1);
      spans = [[-wd.w / 2, a], [b, wd.w / 2]];
      const lh = H - wd.door.h;
      scene.add(mesh(new THREE.PlaneGeometry(b - a, lh), paintTex(b - a, lh), { ...at((a + b) / 2, 0, wd.door.h + lh / 2), cast: false }));
    }
    for (const [ua, ub] of spans) {
      const w = ub - ua, u = (ua + ub) / 2;
      scene.add(mesh(new THREE.PlaneGeometry(w, TILE_H), tileTex(w, TILE_H), { ...at(u, 0, TILE_H / 2), cast: false }));
      scene.add(mesh(new THREE.PlaneGeometry(w, H - TILE_H), paintTex(w, H - TILE_H), { ...at(u, 0, TILE_H + (H - TILE_H) / 2), cast: false }));
      scene.add(mesh(rb(w, 0.03, 0.025, 0.008), KM.white, { ...at(u, 0.01, TILE_H), cast: false }));   // friso do azulejo
      scene.add(mesh(rb(w, 0.06, 0.06, 0.02), KM.white, { ...at(u, 0.02, H - 0.03), cast: false }));    // sanca
    }
  }
  // batente e soleira da porta
  for (const x of [DOOR.x0, DOOR.x1]) scene.add(mesh(rb(0.08, DOOR.h, 0.22, 0.015), M.darkWood, { x, y: DOOR.h / 2, z: K.maxZ, cast: false }));
  scene.add(mesh(rb(DOOR.x1 - DOOR.x0 + 0.16, 0.08, 0.22, 0.015), M.darkWood, { x: (DOOR.x0 + DOOR.x1) / 2, y: DOOR.h + 0.04, z: K.maxZ, cast: false }));
  scene.add(mesh(rb(DOOR.x1 - DOOR.x0, 0.012, 0.24, 0.004), KM.steel, { x: (DOOR.x0 + DOOR.x1) / 2, y: 0.006, z: K.maxZ, cast: false }));
  // plaquinha COZINHA em cima da porta (lado do bar)
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#f2e6c8'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#7a1f2b'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#7a1f2b'; g.font = '900 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('COZINHA', 256, 60);
    g.font = 'italic 700 20px Georgia, serif'; g.fillText('só funcionário (e você)', 256, 104);
    scene.add(mesh(new THREE.PlaneGeometry(0.9, 0.225), std({ map: TX.toTexture(c), roughness: 0.6 }), { x: (DOOR.x0 + DOOR.x1) / 2, y: DOOR.h + 0.28, z: ROOM.minZ + 0.02, cast: false }));
  }

  // ---------------------------------------------------------------- porta vaivém (abre sozinha quando chega perto)
  const leaves = [];
  {
    const lw = (DOOR.x1 - DOOR.x0) / 2 - 0.02;
    const leafC = collector();
    leafC.add(rb(lw, 1.15, 0.04, 0.012), KM.door, { x: lw / 2 });
    leafC.add(rb(lw - 0.12, 0.3, 0.05, 0.01), M.darkWood, { x: lw / 2, y: 0.25 });
    // janelinha redonda
    leafC.add(new THREE.TorusGeometry(0.1, 0.018, 8, 24), M.brass, { x: lw / 2, y: 0.2 });
    const leafModel = leafC.build({ cast: false });
    const port = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), std({ color: '#fff3c4', emissive: '#ffd890', emissiveIntensity: 0.5, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    port.position.set(lw / 2, 0.2, 0);
    leafModel.add(port);
    for (const side of [0, 1]) {
      const pivot = new THREE.Group();
      const leaf = leafModel.clone();
      if (side === 1) leaf.rotation.y = Math.PI; // a folha da direita abre pro outro lado
      pivot.add(leaf);
      pivot.position.set(side ? DOOR.x1 - 0.01 : DOOR.x0 + 0.01, 1.15, K.maxZ);
      scene.add(pivot);
      leaves.push({ pivot, side, ang: 0, vel: 0 });
    }
  }
  let wasNear = false;
  // devolve true no instante em que a porta começa a abrir (pra tocar o rangido)
  function updateDoor(p, dt) {
    const mx = (DOOR.x0 + DOOR.x1) / 2;
    const near = Math.abs(p.x - mx) < 1.0 && Math.abs(p.z - K.maxZ) < 1.25;
    const opened = near && !wasNear;
    wasNear = near;
    // abre pro lado contrário de onde a pessoa está (empurra)
    const dir = p.z > K.maxZ ? -1 : 1;
    for (const l of leaves) {
      const goal = near ? dir * 1.45 * (l.side ? -1 : 1) : 0;
      // mola amortecida: vai e volta um pouquinho, que nem porta de saloon
      l.vel += ((goal - l.ang) * 40 - l.vel * 6) * dt;
      l.ang += l.vel * dt;
      l.pivot.rotation.y = l.ang;
    }
    return opened;
  }

  // ---------------------------------------------------------------- bancada norte com pia
  const cTop = 0.94, cD = 0.66;
  const nX0 = K.minX + 0.05, nX1 = 8.9;
  if (M3) {
    // bancada 3D em módulos (KayKit): armários brancos com tampo de madeira e a pia no meio
    const z = K.minZ + cD / 2, sinkX = 6.9, sw = 0.78;
    const TOP = [[AREA.mesaTampo, '#a0683a']];
    const row = (a, b) => {
      const n = Math.max(1, Math.round((b - a) / 0.78)), w = (b - a) / n;
      for (let i = 0; i < n; i++) put(i % 2 ? 'balcao_cozinha_b' : 'balcao_cozinha', a + w * (i + 0.5), 0, z, 0, { size: [w + 0.002, cTop, cD], recolor: TOP });
    };
    row(nX0, sinkX - sw / 2);
    row(sinkX + sw / 2, nX1);
    // a pia tem a torneira mais alta: escala pela altura do armário (1,0 no modelo)
    const pia = prop('balcao_pia', { size: [sw, null, cD], recolor: TOP });
    if (pia) { pia.children[0].scale.y = cTop; pia.position.set(sinkX, 0, z); scene.add(pia); }
    // esponja e detergente
    scene.add(mesh(rb(0.08, 0.03, 0.05, 0.01), std({ color: '#f2d200', roughness: 1 }), { x: sinkX + 0.5, y: cTop + 0.015, z: K.minZ + 0.2, cast: false }));
    scene.add(mesh(lathe(smoothProfile([[0.0001, 0], [0.03, 0], [0.032, 0.14], [0.012, 0.18], [0.008, 0.21], [0.0001, 0.21]], 10), 12), std({ color: '#3aa64a', transparent: true, opacity: 0.85, roughness: 0.2 }), { x: sinkX + 0.6, y: cTop, z: K.minZ + 0.14, cast: false }));
    // escorredor de pratos e potes de mantimento em cima da bancada
    put('escorredor', sinkX - 0.62, cTop, K.minZ + 0.3, 0, { height: 0.3 });
    put('pote_a', 8.35, cTop, K.minZ + 0.2, 0.3, { height: 0.2 });
    put('pote_b', 8.55, cTop, K.minZ + 0.22, 0, { height: 0.15 });
    put('pote_c', 8.72, cTop, K.minZ + 0.2, 0.5, { height: 0.11 });
    put('tabua', 7.85, cTop, K.minZ + 0.32, 0.15, { size: [0.36, 0.025, 0.24] });
    // prateleira com papel-toalha na parede, ao lado da adega
    put('prateleira_papel', 7.8, 1.45, K.minZ + 0.13, 0, { size: [0.7, null, 0.22] });
    addBox((nX0 + nX1) / 2, z, nX1 - nX0, cD + 0.04);
    addSurf(nX0, sinkX - sw / 2, K.minZ, K.minZ + cD, cTop);
    addSurf(sinkX + sw / 2, nX1, K.minZ, K.minZ + cD, cTop);
    interactables.push({ id: 'sink', pos: new THREE.Vector3(sinkX, 1.0, K.minZ + cD), radius: 1.2, label: 'E — pia' });
  } else {
    const len = nX1 - nX0, mx = (nX0 + nX1) / 2, z = K.minZ + cD / 2;
    scene.add(mesh(rb(len, 0.86, cD - 0.06, 0.02), KM.cabinet, { x: mx, y: 0.47, z: z - 0.02 }));
    scene.add(mesh(rb(len - 0.04, 0.08, cD - 0.12, 0.01), KM.dark, { x: mx, y: 0.04, z: z - 0.04, cast: false })); // rodapé recuado
    // tampo com um buraco pra pia (dois pedaços + frente e fundo)
    const sinkX = 6.9, sw = 0.6;
    const tops = [[nX0, sinkX - sw / 2], [sinkX + sw / 2, nX1]];
    for (const [a, b] of tops) scene.add(mesh(rb(b - a, 0.04, cD, 0.01), KM.granite, { x: (a + b) / 2, y: cTop - 0.02, z }));
    scene.add(mesh(rb(sw, 0.04, 0.12, 0.01), KM.granite, { x: sinkX, y: cTop - 0.02, z: z + cD / 2 - 0.06 }));
    scene.add(mesh(rb(sw, 0.04, 0.1, 0.01), KM.granite, { x: sinkX, y: cTop - 0.02, z: K.minZ + 0.05 }));
    // cuba de inox
    const basin = new THREE.Group();
    basin.add(mesh(rb(sw - 0.02, 0.02, cD - 0.22, 0.01), KM.steel, { y: -0.2 }));
    for (const s of [-1, 1]) basin.add(mesh(rb(0.01, 0.2, cD - 0.22, 0.004), KM.steel, { x: s * (sw / 2 - 0.015), y: -0.1, cast: false }));
    for (const s of [-1, 1]) basin.add(mesh(rb(sw - 0.02, 0.2, 0.01, 0.004), KM.steel, { z: s * ((cD - 0.22) / 2), y: -0.1, cast: false }));
    basin.position.set(sinkX, cTop, z - 0.01);
    scene.add(basin);
    // torneira
    const tap = collector();
    tap.add(new THREE.CylinderGeometry(0.025, 0.03, 0.04, 14), KM.steel, { y: 0.02 });
    tap.add(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 10), KM.steel, { y: 0.15 });
    tap.add(new THREE.TorusGeometry(0.08, 0.012, 8, 16, Math.PI), KM.steel, { y: 0.28, z: 0.08, ry: Math.PI / 2 });
    tap.add(new THREE.CylinderGeometry(0.03, 0.012, 0.04, 10), KM.steel, { x: 0.06, y: 0.06, rz: Math.PI / 2 });
    const tg = tap.build(); tg.position.set(sinkX, cTop, K.minZ + 0.08); scene.add(tg);
    // esponja e detergente
    scene.add(mesh(rb(0.08, 0.03, 0.05, 0.01), std({ color: '#f2d200', roughness: 1 }), { x: sinkX + 0.38, y: cTop + 0.015, z: K.minZ + 0.2, cast: false }));
    scene.add(mesh(lathe(smoothProfile([[0.0001, 0], [0.03, 0], [0.032, 0.14], [0.012, 0.18], [0.008, 0.21], [0.0001, 0.21]], 10), 12), std({ color: '#3aa64a', transparent: true, opacity: 0.85, roughness: 0.2 }), { x: sinkX + 0.48, y: cTop, z: K.minZ + 0.14, cast: false }));
    // portinhas do armário
    for (let x = nX0 + 0.3; x < nX1 - 0.2; x += 0.6) {
      scene.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 8), M.brass, { x: x + 0.22, y: 0.78, z: z + cD / 2 - 0.05, rz: Math.PI / 2, cast: false }));
    }
    addBox(mx, z, len, cD + 0.04);
    addSurf(nX0, sinkX - sw / 2, K.minZ, K.minZ + cD, cTop);
    addSurf(sinkX + sw / 2, nX1, K.minZ, K.minZ + cD, cTop);
    interactables.push({ id: 'sink', pos: new THREE.Vector3(sinkX, 1.0, K.minZ + cD), radius: 1.2, label: 'E — pia' });
  }

  // ---------------------------------------------------------------- prateleiras de bebida (a parede da desgraça)
  {
    const x0 = 3.0, x1 = 6.45, wz = K.minZ;
    const shelves = [1.28, 1.6, 1.92, 2.24];
    const bottleGeos = {};
    const prof = {
      reta: [[0.0001, 0], [0.036, 0], [0.038, 0.006], [0.038, 0.2], [0.03, 0.23], [0.013, 0.25], [0.012, 0.3], [0.0001, 0.305]],
      gorda: [[0.0001, 0], [0.045, 0], [0.047, 0.006], [0.047, 0.15], [0.036, 0.18], [0.015, 0.2], [0.014, 0.24], [0.0001, 0.245]],
      pet: [[0.0001, 0], [0.04, 0], [0.042, 0.03], [0.038, 0.06], [0.042, 0.09], [0.042, 0.19], [0.022, 0.24], [0.014, 0.26], [0.0001, 0.265]],
      vinho: [[0.0001, 0], [0.034, 0], [0.036, 0.006], [0.036, 0.19], [0.03, 0.23], [0.014, 0.26], [0.012, 0.32], [0.0001, 0.325]]
    };
    for (const k in prof) bottleGeos[k] = lathe(prof[k], 16);
    const labelGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true, -1.2, 2.4);
    const mats = new Map();
    const mat = (col, op = 0.85) => { const key = col + op; if (!mats.has(key)) mats.set(key, std({ color: col, roughness: 0.08, metalness: 0.1, transparent: true, opacity: op, emissive: col, emissiveIntensity: 0.08 })); return mats.get(key); };
    const labelMats = LIQUORS.map(l => std({ map: TX.toTexture(TX.bottleLabel(l.label, l.labelBg, l.labelFg)), roughness: 0.7 }));
    const capM = std({ color: '#c9a03c', metalness: 1, roughness: 0.3 });
    const c = collector();
    let li = 0;
    for (const sy of shelves) {
      scene.add(mesh(rb(x1 - x0, 0.035, 0.26, 0.01), M.darkWood, { x: (x0 + x1) / 2, y: sy, z: wz + 0.14 }));
      for (const bx of [x0 + 0.1, x1 - 0.1]) scene.add(mesh(rb(0.03, 0.1, 0.2, 0.01), M.iron, { x: bx, y: sy - 0.06, z: wz + 0.12, cast: false }));
      for (let x = x0 + 0.12; x < x1 - 0.08; x += 0.115) {
        const L = LIQUORS[li++ % LIQUORS.length];
        const g = bottleGeos[L.shape] || bottleGeos.reta;
        const z = wz + 0.14 + ((li * 37) % 7 - 3) * 0.008;
        c.add(g, mat(L.glass, L.shape === 'pet' ? 0.6 : 0.85), { x, y: sy + 0.0175, z });
        const r = L.shape === 'gorda' ? 0.048 : L.shape === 'pet' ? 0.043 : 0.039;
        c.add(labelGeo, labelMats[LIQUORS.indexOf(L)], { x, y: sy + 0.11, z, sx: r, sy: 0.08, sz: r });
        const top = (L.shape === 'gorda' ? 0.245 : L.shape === 'pet' ? 0.265 : L.shape === 'vinho' ? 0.325 : 0.305);
        c.add(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8), capM, { x, y: sy + 0.0175 + top - 0.01, z });
      }
    }
    scene.add(c.build({ cast: false, recv: false }));
    // plaquinha
    const pc = document.createElement('canvas'); pc.width = 512; pc.height = 96;
    const g = pc.getContext('2d');
    g.fillStyle = '#2e170a'; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#ffd27a'; g.font = '900 44px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ADEGA DO SEU ZÉ', 256, 50);
    scene.add(mesh(new THREE.PlaneGeometry(1.6, 0.3), std({ map: TX.toTexture(pc), roughness: 0.8 }), { x: (x0 + x1) / 2, y: 2.76, z: wz + 0.02, cast: false }));
    interactables.push({ id: 'shelf', pos: new THREE.Vector3((x0 + x1) / 2, 1.2, K.minZ + 0.9), radius: 1.0, along: { axis: 'x', half: (x1 - x0) / 2 }, label: 'E — pegar uma garrafa na adega' });
  }

  // ---------------------------------------------------------------- geladeira velha (canto nordeste)
  {
    const fx = 9.75, fz = K.minZ + 0.42;
    // geladeira retrô 3D (KayKit) ou a branca procedural
    const g = prop('geladeira', { size: [0.84, 1.85, 0.76] }) || new THREE.Group();
    if (!M3) {
      g.add(mesh(rb(0.8, 1.75, 0.72, 0.08), KM.white, { y: 0.875 + 0.04 }));
      g.add(mesh(rb(0.78, 0.01, 0.02, 0.004), KM.dark, { y: 1.35, z: 0.365, cast: false })); // divisão freezer
      g.add(mesh(rb(0.04, 0.32, 0.05, 0.015), KM.steel, { x: -0.3, y: 1.12, z: 0.39 }));
      g.add(mesh(rb(0.04, 0.18, 0.05, 0.015), KM.steel, { x: -0.3, y: 1.55, z: 0.39 }));
      for (const [x, z] of [[-0.3, -0.28], [0.3, -0.28], [-0.3, 0.28], [0.3, 0.28]]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), KM.dark, { x, y: 0.02, z, cast: false }));
    }
    // imãs de geladeira
    const magnetCols = ['#e53950', '#f2d200', '#1f8a3a', '#1b4fa0', '#ff7a1a'];
    for (let i = 0; i < 7; i++) g.add(mesh(rb(0.05 + (i % 3) * 0.02, 0.04 + (i % 2) * 0.02, 0.012, 0.006), std({ color: magnetCols[i % 5], roughness: 0.5 }), { x: -0.1 + (i % 4) * 0.08, y: 1.5 + Math.floor(i / 4) * 0.12 + (i % 2) * 0.03, z: 0.37, cast: false }));
    // bilhetinho
    const nc = document.createElement('canvas'); nc.width = 128; nc.height = 128;
    const ng = nc.getContext('2d'); ng.fillStyle = '#fff59a'; ng.fillRect(0, 0, 128, 128);
    ng.fillStyle = '#1d1d6b'; ng.font = '700 17px "Comic Sans MS", cursive';
    ['NÃO MEXE', 'NO MEU', 'LEITE', 'CONDENSADO', '— Zé'].forEach((l, i) => ng.fillText(l, 8, 24 + i * 22));
    g.add(mesh(new THREE.PlaneGeometry(0.14, 0.14), std({ map: TX.toTexture(nc), roughness: 0.9 }), { x: 0.12, y: 1.05, z: 0.371, rz: 0.08, cast: false }));
    g.position.set(fx, 0, fz);
    scene.add(g);
    addBox(fx, fz, 0.84, 0.76);
    interactables.push({ id: 'fridge', pos: new THREE.Vector3(fx, 1.1, fz + 0.4), radius: 1.3, label: 'E — abrir a geladeira (misturas)' });
  }

  // ---------------------------------------------------------------- fogão velho com panela (parede oeste)
  {
    const sx = K.minX + 0.36, sz = -7.55;
    if (M3) {
      // fogão 3D (KayKit) virado pro leste, coifa em cima e o panelão de ensopado
      put('fogao', sx, 0, sz, Math.PI / 2, { size: [0.66, 0.98, 0.7] });
      put('coifa', K.minX + 0.28, 1.72, sz, Math.PI / 2, { size: [0.56, K.h - 1.72, 0.76] });
      put('panela_ensopado', sx - 0.02, 0.9, sz - 0.14, 0.4, { size: [0.36, null, null] });
      addBox(sx, sz, 0.66, 0.7);
      addSurf(sx - 0.3, sx + 0.3, sz + 0.02, sz + 0.3, 0.9);
    }
  }
  if (!M3) {
    const sx = K.minX + 0.36, sz = -7.55;
    const g = new THREE.Group();
    g.add(mesh(rb(0.62, 0.86, 0.66, 0.03), KM.white, { y: 0.45 }));
    g.add(mesh(rb(0.6, 0.02, 0.64, 0.01), KM.dark, { y: 0.885, cast: false }));
    for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
      g.add(mesh(new THREE.TorusGeometry(0.07, 0.01, 6, 16), KM.dark, { x: z, y: 0.9, z: x, rx: Math.PI / 2, cast: false }));
    }
    g.add(mesh(rb(0.5, 0.36, 0.02, 0.01), KM.dark, { x: 0.32, y: 0.42, rz: 0, ry: Math.PI / 2, cast: false })); // vidro do forno
    for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 10), KM.dark, { x: 0.33, y: 0.74, z: -0.21 + i * 0.14, rz: Math.PI / 2, cast: false }));
    // panelão de alumínio
    g.add(mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.18, 22), KM.steel, { x: 0.0, y: 0.99, z: -0.14 }));
    g.add(mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.015, 22), KM.steel, { x: 0.0, y: 1.085, z: -0.14 }));
    g.position.set(sx, 0, sz);
    scene.add(g);
    addBox(sx, sz, 0.66, 0.7);
    addSurf(sx - 0.3, sx + 0.3, sz + 0.02, sz + 0.3, 0.9);
  }

  // ---------------------------------------------------------------- bancada do meio (onde a mágica acontece)
  const IS = { x: 6.35, z: -8.15, w: 2.3, d: 0.86, top: 0.95 };
  {
    const g = new THREE.Group();
    // mesa de trabalho 3D (KayKit, tampo verde-água que combina com a geladeira) ou o armário procedural
    const table = prop('mesa_cozinha', { size: [IS.w, IS.top, IS.d] });
    const board = prop('tabua', { size: [0.36, 0.025, 0.24] });
    if (table) g.add(table);
    else {
      g.add(mesh(rb(IS.w - 0.1, 0.88, IS.d - 0.1, 0.02), KM.cabinet, { y: 0.46 }));
      g.add(mesh(rb(IS.w, 0.05, IS.d, 0.015), M.varnish, { y: IS.top - 0.025 }));
    }
    // tabua de carne, limões, faca
    if (board) { board.position.set(0.1, IS.top - 0.005, -0.18); board.rotation.y = 0.1; g.add(board); }
    else g.add(mesh(rb(0.36, 0.02, 0.24, 0.01), M.chairWood, { x: 0.1, y: IS.top + 0.01, z: -0.18, ry: 0.1 }));
    const lemon = std({ color: '#6fbf2a', roughness: 0.6 });
    for (let i = 0; i < 3; i++) g.add(mesh(new THREE.SphereGeometry(0.028, 12, 10), lemon, { x: 0.02 + i * 0.07, y: IS.top + 0.045, z: -0.2 + (i % 2) * 0.05, cast: false }));
    g.add(mesh(rb(0.16, 0.004, 0.025, 0.002), KM.steel, { x: 0.22, y: IS.top + 0.024, z: -0.12, ry: 0.5, cast: false }));
    // pote de gelo
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.14, 18, 1, true), std({ color: '#c8d8e8', transparent: true, opacity: 0.5, roughness: 0.1, side: THREE.DoubleSide }), { x: 0.5, y: IS.top + 0.07, z: -0.22, cast: false }));
    const ice = std({ color: '#e8f4ff', transparent: true, opacity: 0.85, roughness: 0.05 });
    for (let i = 0; i < 8; i++) g.add(mesh(rb(0.03, 0.03, 0.03, 0.006), ice, { x: 0.5 + ((i * 13) % 5 - 2) * 0.025, y: IS.top + 0.1 + (i % 2) * 0.02, z: -0.22 + ((i * 7) % 5 - 2) * 0.02, ry: i, cast: false }));
    // estações: duas coqueteleiras de reserva (esquerda) e uma pilha de copão (direita)
    for (const [dx, dz] of [[-0.9, 0.05], [-0.8, 0.2]]) {
      g.add(mesh(lathe(smoothProfile([[0.0001, 0], [0.036, 0], [0.046, 0.14], [0.047, 0.15], [0.03, 0.21], [0.018, 0.25], [0.0001, 0.26]], 10), 18), KM.steel, { x: dx, y: IS.top, z: dz }));
    }
    const cupM = std({ color: '#e8f0ff', transparent: true, opacity: 0.4, roughness: 0.25, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 6; i++) g.add(mesh(new THREE.CylinderGeometry(0.05, 0.036, 0.19, 18, 1, true), cupM, { x: 0.86, y: IS.top + 0.095 + i * 0.025, z: 0.12, cast: false }));
    g.position.set(IS.x, 0, IS.z);
    scene.add(g);
    addBox(IS.x, IS.z, IS.w + 0.04, IS.d + 0.04);
    addSurf(IS.x - IS.w / 2, IS.x + IS.w / 2, IS.z - IS.d / 2, IS.z + IS.d / 2, IS.top);
    // estações (infinitas)
    interactables.push({ id: 'shakers', pos: new THREE.Vector3(IS.x - 0.85, 1.0, IS.z + 0.1), radius: 1.15, label: 'E — pegar uma coqueteleira' });
    interactables.push({ id: 'glasses', pos: new THREE.Vector3(IS.x + 0.85, 1.0, IS.z + 0.1), radius: 1.15, label: 'E — pegar um copão' });
  }

  // ---------------------------------------------------------------- caixotes de feira (parede leste)
  if (M3) {
    const cx2 = K.maxX - 0.32;
    put('caixote_batata', cx2, 0, -9.15, 0.08, { size: [0.5, null, 0.5] });
    put('caixote_cebola', cx2, 0, -8.6, -0.06, { size: [0.5, null, 0.5] });
    put('caixote_tomate', cx2 + 0.02, 0.24, -8.88, 0.2, { size: [0.46, null, 0.46] });
    addBox(cx2, -8.88, 0.56, 1.1);
  }

  // ---------------------------------------------------------------- lixeira de pedal perto da porta
  {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.45, 20), KM.steel, { y: 0.225 }));
    g.add(mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 20), KM.steel, { y: 0.46 }));
    g.add(mesh(rb(0.1, 0.02, 0.08, 0.008), KM.dark, { y: 0.02, z: 0.16, cast: false }));
    g.position.set(DOOR.x1 + 0.45, 0, K.maxZ - 0.3);
    scene.add(g);
    addBox(DOOR.x1 + 0.45, K.maxZ - 0.3, 0.36, 0.36);
    interactables.push({ id: 'trash', pos: new THREE.Vector3(DOOR.x1 + 0.45, 0.5, K.maxZ - 0.3), radius: 1.0, label: 'E — lixeira' });
  }

  // ---------------------------------------------------------------- decoração: calendário, relógio, pano de prato
  {
    const cal = document.createElement('canvas'); cal.width = 256; cal.height = 384;
    const g = cal.getContext('2d');
    g.fillStyle = '#f4efe0'; g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#c43c2c'; g.fillRect(0, 0, 256, 150);
    g.fillStyle = '#fff3d6'; g.font = '900 30px Georgia, serif'; g.textAlign = 'center';
    g.fillText('BORRACHARIA', 128, 60); g.fillText('DO NENÉM', 128, 98);
    g.font = '700 16px Georgia, serif'; g.fillText('troca de óleo · solda · 24h', 128, 130);
    g.fillStyle = '#222'; g.font = '900 26px Georgia, serif'; g.fillText('DEZEMBRO 1998', 128, 186);
    g.font = '700 16px monospace';
    for (let i = 0; i < 31; i++) g.fillText(String(i + 1), 26 + (i % 7) * 34, 220 + Math.floor(i / 7) * 32);
    scene.add(mesh(new THREE.PlaneGeometry(0.42, 0.63), std({ map: TX.toTexture(cal), roughness: 0.9 }), { x: K.minX + 0.012, y: 1.95, z: -9.2, ry: Math.PI / 2, cast: false }));
    // relógio
    const clk = new THREE.Group();
    clk.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 32), std({ color: '#c43c2c', roughness: 0.4 }), { rx: Math.PI / 2 }));
    clk.add(mesh(new THREE.CircleGeometry(0.15, 32), std({ color: '#f4efe0', roughness: 0.6 }), { z: 0.021 }));
    const hh = mesh(rb(0.012, 0.09, 0.004, 0.002), KM.dark, { z: 0.026, cast: false }); hh.geometry.translate(0, 0.04, 0);
    const mm = mesh(rb(0.008, 0.13, 0.004, 0.002), KM.dark, { z: 0.028, cast: false }); mm.geometry.translate(0, 0.06, 0);
    clk.add(hh, mm);
    clk.position.set(K.maxX - 0.03, 2.35, -8.2); clk.rotation.y = -Math.PI / 2;
    scene.add(clk);
    updaters.push(() => { const d = new Date(); mm.rotation.z = -d.getMinutes() / 60 * Math.PI * 2; hh.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2; });
    // pôster "receitas"
    const rc = document.createElement('canvas'); rc.width = 384; rc.height = 512;
    const r = rc.getContext('2d');
    r.fillStyle = '#f2e6c8'; r.fillRect(0, 0, 384, 512);
    r.fillStyle = '#2e170a'; r.font = '900 34px Georgia, serif'; r.textAlign = 'center';
    r.fillText('RECEITA DO', 192, 56); r.fillText('DRINK MISERÁVEL', 192, 96);
    r.font = '700 21px Georgia, serif'; r.textAlign = 'left';
    ['1. pega a garrafa na adega', '2. olha pra coqueteleira', '   e aperta E (1 dose)', '3. mistura da geladeira', '4. pega a coqueteleira', '   e SEGURA F pra bater', '5. olha pro copão e E', '6. bebe aos golinhos 🤤', '', 'Q larga · Shift+E pega'].forEach((l, i) => r.fillText(l, 30, 150 + i * 34));
    scene.add(mesh(new THREE.PlaneGeometry(0.6, 0.8), std({ map: TX.toTexture(rc), roughness: 0.9 }), { x: K.maxX - 0.012, y: 1.95, z: -6.95, ry: -Math.PI / 2, cast: false }));
  }

  // ---------------------------------------------------------------- luz: uma fluorescente piscando (miséria) + pendente quente na bancada
  {
    const fl = new THREE.Group();
    fl.add(mesh(rb(1.3, 0.05, 0.16, 0.01), KM.white, { cast: false }));
    const tube = mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 10), bulbMat(0xeaf6ff), { y: -0.04, rz: Math.PI / 2, cast: false });
    fl.add(tube);
    fl.position.set(cx - 0.4, H - 0.03, -9.2);
    scene.add(fl);
    const light = new THREE.PointLight(0xe6f0ff, 4.2, 6.5, 1.8);
    light.position.set(cx - 0.4, H - 0.3, -9.0);
    addLight(light, 1);
    light.userData.base = light.intensity;
    // de vez em quando a fluorescente engasga
    updaters.push((t) => {
      const glitch = (t % 11 > 10.2 && Math.sin(t * 60) > 0) || (t % 23 > 22.7);
      const k = glitch ? 0.25 : 1;
      tube.material.color.setScalar(glitch ? 0.4 : 1);
      light.intensity = (light.userData.base ?? 4.2) * k;
    });
    // pendente de esmalte em cima da bancada do meio
    const pg = new THREE.Group();
    pg.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9), M.black, { y: H - 0.45, cast: false }));
    pg.add(mesh(lathe(smoothProfile([[0.2, -0.16], [0.16, -0.12], [0.08, -0.04], [0.02, 0]], 12), 24), M.enamel, { y: H - 0.9, cast: false }));
    pg.add(mesh(new THREE.SphereGeometry(0.045, 12, 8), bulbMat(0xffc070), { y: H - 1.0, cast: false }));
    addHalo(pg, H - 1.02, 0.36);
    pg.position.set(IS.x, 0, IS.z);
    scene.add(pg);
    const pl = new THREE.PointLight(0xffb868, 3.2, 4.2, 1.7);
    pl.position.set(IS.x, H - 1.1, IS.z);
    addLight(pl, 2);
  }

  return { updateDoor, island: IS };
}
