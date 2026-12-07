// O bar: sala, balcão, prateleiras, neon, jukebox, mesas e a turma.
import * as THREE from 'three';
import * as TX from './textures.js';
import { buildPerson } from './people.js';

export const ROOM = { minX: -8, maxX: 8, minZ: -6, maxZ: 6, h: 3.4 };
export const POOL_POS = new THREE.Vector3(-3.8, 0, 1.3);
export const TRUCO_POS = new THREE.Vector3(4.3, 0, 1.3);
export const TRUCO_TABLE = { r: 0.78, topY: 0.76, seatR: 1.02 };

function std(opts) { return new THREE.MeshStandardMaterial(opts); }
function mesh(geo, material, { x = 0, y = 0, z = 0, ry = 0, cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

export function buildBar(scene) {
  const colliders = [];
  const interactables = [];
  const updaters = [];
  const addBox = (cx, cz, w, d) => colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

  const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ, H = ROOM.h;

  // ---------------------------------------------------------------- chão / paredes / teto
  const floorTex = TX.toTexture(TX.woodPlanks('#5b351f', 512, 512, 8), [W / 3, D / 3]);
  const floor = mesh(new THREE.PlaneGeometry(W, D), std({ map: floorTex, roughness: 0.75 }), { cast: false });
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // piso xadrez na frente do balcão
  const chk = mesh(new THREE.PlaneGeometry(9, 2.6), std({ map: TX.toTexture(TX.checker(), [4.5, 1.3]), roughness: 0.4, metalness: 0.05 }), { cast: false });
  chk.rotation.x = -Math.PI / 2; chk.position.set(-2.4, 0.003, -3.5);
  scene.add(chk);

  const brickTex = TX.toTexture(TX.bricks(), [W / 2.5, (H - 1.1) / 1.4]);
  const plasterTex = TX.toTexture(TX.plaster('#24443a'), [4, 2]);
  const wainTex = TX.toTexture(TX.woodGrain('#3d2213'), [6, 1]);
  const wallDefs = [
    { w: W, x: 0, z: ROOM.minZ, ry: 0, tex: brickTex },             // norte (balcão)
    { w: W, x: 0, z: ROOM.maxZ, ry: Math.PI, tex: plasterTex },     // sul (entrada)
    { w: D, x: ROOM.minX, z: 0, ry: Math.PI / 2, tex: plasterTex }, // oeste (sinuca)
    { w: D, x: ROOM.maxX, z: 0, ry: -Math.PI / 2, tex: plasterTex } // leste (truco)
  ];
  for (const wd of wallDefs) {
    const upper = mesh(new THREE.PlaneGeometry(wd.w, H - 1.1), std({ map: wd.tex, roughness: 0.9 }), { x: wd.x, y: 1.1 + (H - 1.1) / 2, z: wd.z, ry: wd.ry, cast: false });
    scene.add(upper);
    const lower = mesh(new THREE.PlaneGeometry(wd.w, 1.1), std({ map: wainTex, roughness: 0.6 }), { x: wd.x, y: 0.55, z: wd.z, ry: wd.ry, cast: false });
    scene.add(lower);
    const rail = mesh(new THREE.BoxGeometry(wd.w, 0.06, 0.05), std({ color: '#2a170c', roughness: 0.5 }), { x: wd.x, y: 1.12, z: wd.z, ry: wd.ry, cast: false });
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), wd.ry);
    rail.position.addScaledVector(n, 0.025);
    scene.add(rail);
  }

  const ceil = mesh(new THREE.PlaneGeometry(W, D), std({ color: '#1a100b', roughness: 1 }), { y: H, cast: false });
  ceil.rotation.x = Math.PI / 2;
  scene.add(ceil);
  const beamMat = std({ map: TX.toTexture(TX.woodGrain('#3a2010'), [4, 1]), roughness: 0.8 });
  for (let x = ROOM.minX + 2; x < ROOM.maxX; x += 3) {
    scene.add(mesh(new THREE.BoxGeometry(0.22, 0.25, D), beamMat, { x, y: H - 0.125, cast: false }));
  }

  // ---------------------------------------------------------------- iluminação
  scene.add(new THREE.HemisphereLight(0xffd9b0, 0x2a160c, 0.95));
  scene.add(new THREE.AmbientLight(0x50321e, 0.9));

  function hangingLamp(x, z, len, color = 0xffd08a) {
    const g = new THREE.Group();
    const cord = mesh(new THREE.CylinderGeometry(0.006, 0.006, len), std({ color: '#111' }), { y: H - len / 2, cast: false });
    g.add(cord);
    const shade = mesh(new THREE.ConeGeometry(0.22, 0.2, 20, 1, true), std({ color: '#1f3b2a', side: THREE.DoubleSide, roughness: 0.4, metalness: 0.4 }), { y: H - len - 0.08, cast: false });
    g.add(shade);
    const bulb = mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color }), { y: H - len - 0.15, cast: false });
    g.add(bulb);
    g.position.set(x, 0, z);
    scene.add(g);
    return H - len - 0.15;
  }

  // luz da sinuca (luminária comprida)
  {
    const g = new THREE.Group();
    const body = mesh(new THREE.BoxGeometry(1.7, 0.12, 0.34), std({ color: '#0d3a22', roughness: 0.35, metalness: 0.5 }), { y: 1.75 + 0.06, cast: false });
    g.add(body);
    for (const sx of [-0.55, 0, 0.55]) g.add(mesh(new THREE.BoxGeometry(0.4, 0.01, 0.26), new THREE.MeshBasicMaterial({ color: 0xfff1cf }), { x: sx, y: 1.745, cast: false }));
    for (const sx of [-0.7, 0.7]) g.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, H - 1.87), std({ color: '#111' }), { x: sx, y: (H + 1.87) / 2, cast: false }));
    g.position.copy(POOL_POS);
    scene.add(g);
    const spot = new THREE.SpotLight(0xfff0d0, 38, 6, Math.PI / 3.2, 0.5, 1.6);
    spot.position.set(POOL_POS.x, 1.74, POOL_POS.z);
    spot.target.position.set(POOL_POS.x, 0, POOL_POS.z);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.camera.near = 0.2;
    scene.add(spot, spot.target);
  }
  // luz do truco
  {
    const y = hangingLamp(TRUCO_POS.x, TRUCO_POS.z, 1.35);
    const spot = new THREE.SpotLight(0xffd9a0, 22, 6, Math.PI / 2.8, 0.6, 1.5);
    spot.position.set(TRUCO_POS.x, y, TRUCO_POS.z);
    spot.target.position.set(TRUCO_POS.x, 0, TRUCO_POS.z);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.camera.near = 0.2;
    scene.add(spot, spot.target);
  }
  // luzes do balcão
  for (const x of [-5, -2.4, 0.2]) {
    const y = hangingLamp(x, -4.25, 1.0, 0xffc070);
    const pl = new THREE.PointLight(0xffb060, 4, 5, 1.6);
    pl.position.set(x, y - 0.05, -4.25);
    scene.add(pl);
  }
  // luz geral de entrada
  { const y = hangingLamp(0, 2.6, 0.9); const pl = new THREE.PointLight(0xffc890, 4, 7, 1.5); pl.position.set(0, y - 0.05, 2.6); scene.add(pl); }

  // ---------------------------------------------------------------- balcão
  const counterX = -2.4, counterZ = -4.3, counterW = 7.2;
  const woodTop = std({ map: TX.toTexture(TX.woodGrain('#4a230f'), [3, 1]), roughness: 0.35, metalness: 0.05 });
  const woodFront = std({ map: TX.toTexture(TX.woodPlanks('#3b1e0e', 512, 256, 3), [6, 1]), roughness: 0.6 });
  scene.add(mesh(new THREE.BoxGeometry(counterW, 1.02, 0.62), woodFront, { x: counterX, y: 0.51, z: counterZ }));
  scene.add(mesh(new THREE.BoxGeometry(counterW + 0.12, 0.06, 0.78), woodTop, { x: counterX, y: 1.05, z: counterZ + 0.04 }));
  const brass = std({ color: '#c99a3c', metalness: 0.9, roughness: 0.3 });
  const footRail = mesh(new THREE.CylinderGeometry(0.025, 0.025, counterW), brass, { x: counterX, y: 0.2, z: counterZ + 0.42, cast: false });
  footRail.rotation.z = Math.PI / 2;
  scene.add(footRail);
  addBox(counterX, counterZ, counterW + 0.2, 0.9);
  // fechamento do balcão até a parede (lado leste)
  scene.add(mesh(new THREE.BoxGeometry(0.6, 1.02, 1.3), woodFront, { x: counterX + counterW / 2 - 0.3, y: 0.51, z: -5.3 }));
  addBox(counterX + counterW / 2 - 0.3, -5.3, 0.7, 1.4);

  // banquetas
  const stoolSeat = std({ color: '#7a1a1a', roughness: 0.5 });
  const chrome = std({ color: '#cfcfcf', metalness: 1, roughness: 0.25 });
  for (let i = 0; i < 6; i++) {
    const x = counterX - counterW / 2 + 0.7 + i * 1.15;
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20), stoolSeat, { y: 0.76 }));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), chrome, { y: 0.36 }));
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 20), chrome, { y: 0.015 }));
    const ring = mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 20), chrome, { y: 0.3 }); ring.rotation.x = Math.PI / 2; g.add(ring);
    g.position.set(x, 0, counterZ + 0.85);
    scene.add(g);
    addBox(x, counterZ + 0.85, 0.36, 0.36);
  }

  // prateleiras e garrafas
  const shelfMat = std({ color: '#2a160b', roughness: 0.5 });
  const mirror = mesh(new THREE.PlaneGeometry(6.4, 1.5), std({ color: '#1b2430', metalness: 0.9, roughness: 0.15 }), { x: counterX - 0.3, y: 1.95, z: ROOM.minZ + 0.02, cast: false });
  scene.add(mirror);
  const bottleColors = ['#2e7d32', '#6d4c41', '#c0a060', '#1565c0', '#ad1457', '#e0e0e0', '#795548', '#33691e', '#ff8f00'];
  for (const sy of [1.35, 1.85, 2.35]) {
    scene.add(mesh(new THREE.BoxGeometry(6.6, 0.04, 0.3), shelfMat, { x: counterX - 0.3, y: sy, z: ROOM.minZ + 0.17 }));
    for (let x = counterX - 3.4; x < counterX + 2.8; x += 0.17 + Math.random() * 0.12) {
      const h = 0.22 + Math.random() * 0.14;
      const col = bottleColors[Math.floor(Math.random() * bottleColors.length)];
      const bm = std({ color: col, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85, emissive: col, emissiveIntensity: 0.08 });
      const b = new THREE.Group();
      b.add(mesh(new THREE.CylinderGeometry(0.035, 0.038, h, 10), bm, { y: h / 2, cast: false }));
      b.add(mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.08, 8), bm, { y: h + 0.04, cast: false }));
      b.add(mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.03, 8), std({ color: '#222' }), { y: h + 0.095, cast: false }));
      b.position.set(x, sy + 0.02, ROOM.minZ + 0.17 + (Math.random() - 0.5) * 0.1);
      scene.add(b);
    }
  }
  // chopeira e copos em cima do balcão
  {
    const tap = new THREE.Group();
    tap.add(mesh(new THREE.BoxGeometry(0.5, 0.35, 0.12), chrome, { y: 1.25 }));
    for (const sx of [-0.15, 0, 0.15]) {
      tap.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1), chrome, { x: sx, y: 1.3, z: 0.1 }));
      tap.add(mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.16), std({ color: '#111' }), { x: sx, y: 1.47, z: 0.12 }));
    }
    tap.position.set(-1.2, 0, counterZ - 0.15);
    scene.add(tap);
    const glass = std({ color: '#ffffff', transparent: true, opacity: 0.25, roughness: 0.05 });
    const beer = std({ color: '#e8a317', transparent: true, opacity: 0.85, emissive: '#7a4a00', emissiveIntensity: 0.3 });
    for (const x of [-4.6, -3.1, 0.3]) {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.16, 14), glass, { y: 1.16, cast: false }));
      g.add(mesh(new THREE.CylinderGeometry(0.036, 0.031, 0.12, 14), beer, { y: 1.14, cast: false }));
      g.add(mesh(new THREE.CylinderGeometry(0.038, 0.037, 0.03, 14), std({ color: '#fffaf0' }), { y: 1.215, cast: false }));
      g.position.set(x, 0, counterZ + 0.1);
      scene.add(g);
    }
  }

  // bartender
  const bartender = buildPerson({ seated: false, shirt: '#f2f2f2', pants: '#222', skin: '#8d5a3b', hair: '#111', hairStyle: 'short', beard: true, name: 'Seu Zé' });
  bartender.group.position.set(-2.4, 0, -5.25);
  // avental
  const apron = mesh(new THREE.BoxGeometry(0.4, 0.6, 0.02), std({ color: '#5a1d1d' }), { y: 0.95, z: 0.13 });
  bartender.group.add(apron);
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
  const mainNeon = neonSign('RESENTEC', '#ff2e88', 3.6, 0.9, new THREE.Vector3(-2.6, 2.95, ROOM.minZ + 0.04), 0, 0xff2e88);
  neonSign('SINUCA', '#00d0ff', 2.2, 0.55, new THREE.Vector3(ROOM.minX + 0.04, 2.6, 1.3), Math.PI / 2, 0x00b7ff);
  neonSign('TRUCO', '#ffcc00', 2.0, 0.5, new THREE.Vector3(ROOM.maxX - 0.04, 2.6, 1.3), -Math.PI / 2, 0xffaa00);
  neonSign('aberto', '#7dff6b', 1.0, 0.25, new THREE.Vector3(2.6, 2.2, ROOM.maxZ - 0.04), Math.PI, null);
  updaters.push((t) => {
    const f = (Math.sin(t * 23) > 0.97 || (t % 7 > 6.7 && t % 7 < 6.85)) ? 0.4 : 1;
    mainNeon.material.opacity = f;
  });

  // ---------------------------------------------------------------- pôsteres
  const posters = [
    ['TRUCO\nTODA\nQUINTA', 'mesa do fundo\nmanilha pela vira', '#9b1b30', '#ffe3a3', new THREE.Vector3(ROOM.maxX - 0.03, 1.9, -1.6), -Math.PI / 2],
    ['TORNEIO\nDE\nSINUCA', 'sábado 20h\ninscrição no balcão', '#14325c', '#ffd27a', new THREE.Vector3(ROOM.minX + 0.03, 1.9, -2.2), Math.PI / 2],
    ['CHOPP\nEM\nDOBRO', 'happy hour\n18h às 20h', '#c76b00', '#fff3d6', new THREE.Vector3(-5.3, 1.9, ROOM.maxZ - 0.03), Math.PI],
    ['SAMBA\nNA\nLAJE', 'domingo\ntraga seu pandeiro', '#2a5d34', '#ffe9b0', new THREE.Vector3(5.8, 1.9, ROOM.maxZ - 0.03), Math.PI]
  ];
  for (const [t, s, bg, fg, pos, ry] of posters) {
    const p = mesh(new THREE.PlaneGeometry(0.7, 0.98), std({ map: TX.toTexture(TX.poster(t, s, bg, fg)), roughness: 0.8 }), { cast: false });
    p.position.copy(pos); p.rotation.y = ry;
    scene.add(p);
  }

  // ---------------------------------------------------------------- porta e janela
  {
    const door = mesh(new THREE.BoxGeometry(1.2, 2.3, 0.08), std({ map: TX.toTexture(TX.woodPlanks('#4a2a16', 256, 512, 4), [1, 1]), roughness: 0.6 }), { x: 0, y: 1.15, z: ROOM.maxZ - 0.04, cast: false });
    scene.add(door);
    const knob = mesh(new THREE.SphereGeometry(0.04, 10, 8), brass, { x: 0.45, y: 1.1, z: ROOM.maxZ - 0.1, cast: false });
    scene.add(knob);
    const winC = document.createElement('canvas'); winC.width = 512; winC.height = 256;
    const g = winC.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#05081a'); grd.addColorStop(1, '#1d1430');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,${180 + Math.random() * 60 | 0},120,${0.3 + Math.random() * 0.6})`; g.fillRect(Math.random() * 512, 120 + Math.random() * 136, 3 + Math.random() * 8, 3 + Math.random() * 8); }
    g.fillStyle = '#0a0a12'; for (let i = 0; i < 9; i++) { const bw = 40 + Math.random() * 40; g.fillRect(i * 60, 140 - Math.random() * 60, bw, 200); }
    for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(255,220,120,${Math.random() * 0.8})`; g.fillRect(Math.random() * 512, 90 + Math.random() * 160, 4, 5); }
    const win = mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: TX.toTexture(winC) }), { x: -3.2, y: 1.9, z: ROOM.maxZ - 0.02, ry: Math.PI, cast: false });
    scene.add(win);
    const frameMat = std({ color: '#2a170c' });
    for (const [w, h, x, y] of [[2.6, 0.08, -3.2, 2.5], [2.6, 0.08, -3.2, 1.3], [0.08, 1.2, -4.45, 1.9], [0.08, 1.2, -1.95, 1.9], [0.05, 1.2, -3.2, 1.9]]) {
      scene.add(mesh(new THREE.BoxGeometry(w, h, 0.06), frameMat, { x, y, z: ROOM.maxZ - 0.04, cast: false }));
    }
  }

  // ---------------------------------------------------------------- jukebox
  {
    const g = new THREE.Group();
    const bodyMat = std({ color: '#5a1220', roughness: 0.35, metalness: 0.3 });
    g.add(mesh(new THREE.BoxGeometry(0.8, 1.25, 0.55), bodyMat, { y: 0.625 }));
    const top = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.55, 24, 1, false, Math.PI / 2, Math.PI), bodyMat, { y: 1.25 });
    top.rotation.set(Math.PI / 2, 0, 0);
    g.add(top);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, toneMapped: false });
    const glow = mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 30, Math.PI), glowMat, { y: 1.25, z: 0.29, cast: false });
    g.add(glow);
    const screen = mesh(new THREE.PlaneGeometry(0.55, 0.3), new THREE.MeshBasicMaterial({ color: 0x4fd1ff, toneMapped: false }), { y: 1.0, z: 0.28, cast: false });
    g.add(screen);
    const grill = mesh(new THREE.PlaneGeometry(0.6, 0.45), std({ color: '#c99a3c', metalness: 0.8, roughness: 0.4 }), { y: 0.45, z: 0.28, cast: false });
    g.add(grill);
    const tubes = [];
    for (const sx of [-0.36, 0.36]) {
      const tube = mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), new THREE.MeshBasicMaterial({ color: 0xff3d7f, toneMapped: false }), { x: sx, y: 0.65, z: 0.27, cast: false });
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
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24), woodTop, { y: 1.05 }));
    g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.03, 10), chrome, { y: 0.52 }));
    g.add(mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.03, 20), chrome, { y: 0.015 }));
    const ash = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.025, 14), std({ color: '#444', metalness: 0.6, roughness: 0.4 }), { y: 1.085, x: 0.12 });
    g.add(ash);
    g.position.set(0.3, 0, 0.6);
    scene.add(g);
    addBox(0.3, 0.6, 0.6, 0.6);
  }

  // ---------------------------------------------------------------- mesa de truco
  const trucoTable = new THREE.Group();
  {
    const r = TRUCO_TABLE.r;
    const feltMat = std({ map: TX.toTexture(TX.felt('#13512f'), [2, 2]), roughness: 0.95 });
    const top = mesh(new THREE.CylinderGeometry(r, r, 0.04, 48), feltMat, { y: TRUCO_TABLE.topY - 0.02 });
    trucoTable.add(top);
    const edge = mesh(new THREE.TorusGeometry(r, 0.035, 10, 48), woodTop, { y: TRUCO_TABLE.topY - 0.01 });
    edge.rotation.x = Math.PI / 2;
    trucoTable.add(edge);
    trucoTable.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, TRUCO_TABLE.topY - 0.04, 12), woodFront, { y: (TRUCO_TABLE.topY - 0.04) / 2 }));
    trucoTable.add(mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.05, 24), woodFront, { y: 0.025 }));
    trucoTable.position.copy(TRUCO_POS);
    scene.add(trucoTable);
    addBox(TRUCO_POS.x, TRUCO_POS.z, 1.5, 1.5);
  }
  // cadeiras: 0 = sul (você), 1 = oeste, 2 = norte, 3 = leste
  const chairMat = std({ map: TX.toTexture(TX.woodGrain('#55301a'), [1, 1]), roughness: 0.6 });
  const seatAngles = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // direção (a partir do centro) de cada lugar
  const chairPos = [];
  for (let i = 0; i < 4; i++) {
    const a = seatAngles[i];
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const pos = TRUCO_POS.clone().addScaledVector(dir, TRUCO_TABLE.seatR + 0.08);
    const ch = new THREE.Group();
    ch.add(mesh(new THREE.BoxGeometry(0.44, 0.05, 0.42), chairMat, { y: 0.45 }));
    for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) ch.add(mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), chairMat, { x: lx, y: 0.225, z: lz }));
    ch.add(mesh(new THREE.BoxGeometry(0.44, 0.45, 0.04), chairMat, { y: 0.7, z: 0.2 }));
    ch.position.copy(pos);
    ch.rotation.y = a; // de costas pro lado de fora
    scene.add(ch);
    addBox(pos.x, pos.z, 0.5, 0.5);
    chairPos.push({ pos, angle: a, dir });
  }

  // a turma do truco (personas do trutec)
  const crew = {
    jailson: buildPerson({ shirt: '#2f7d4a', pants: '#2b2b38', skin: '#a8714e', hair: '#1a1210', hairStyle: 'cap', hat: '#1f4fa8', name: 'Jailson' }),
    joao: buildPerson({ shirt: '#e0a21b', pants: '#3a2a1a', skin: '#d9a47c', hair: '#3b2412', hairStyle: 'long', name: 'João' }),
    thiago: buildPerson({ shirt: '#3a3f8f', pants: '#1f1f28', skin: '#c08a64', hair: '#0f0b09', hairStyle: 'short', beard: true, name: 'Thiago' })
  };
  for (const k of Object.keys(crew)) { scene.add(crew[k].group); updaters.push(crew[k].update); }
  function seatCrew(map) { // map: { seatIndex: persona }
    for (const [i, persona] of Object.entries(map)) {
      const c = chairPos[i];
      const p = crew[persona];
      const pos = c.pos.clone().addScaledVector(c.dir, -0.02);
      p.group.position.copy(pos);
      p.group.rotation.y = c.angle + Math.PI; // de frente pra mesa
    }
  }
  seatCrew({ 1: 'jailson', 2: 'joao', 3: 'thiago' });
  interactables.push({ id: 'truco', pos: TRUCO_POS.clone().setY(0.8), radius: 2.1, label: 'E — sentar na mesa de truco' });

  // Billy, o rival da sinuca, encostado na parede
  const billy = buildPerson({ seated: false, shirt: '#222', pants: '#3b4b6b', skin: '#e0b090', hair: '#c9a25a', hairStyle: 'short', name: 'Billy' });
  billy.group.position.set(ROOM.minX + 0.7, 0, 4.2);
  billy.group.rotation.y = Math.PI * 0.75;
  scene.add(billy.group);
  updaters.push(billy.update);
  addBox(ROOM.minX + 0.7, 4.2, 0.6, 0.6);
  // taco encostado na parede
  {
    const cue = mesh(new THREE.CylinderGeometry(0.008, 0.016, 1.45, 8), std({ color: '#d8b483', roughness: 0.5 }), { x: ROOM.minX + 0.12, y: 0.74, z: 3.5 });
    cue.rotation.z = 0.08;
    scene.add(cue);
    const rack = mesh(new THREE.BoxGeometry(0.06, 0.9, 1.0), chairMat, { x: ROOM.minX + 0.04, y: 1.6, z: -0.4, cast: false });
    scene.add(rack);
    for (let i = 0; i < 5; i++) {
      const c = mesh(new THREE.CylinderGeometry(0.008, 0.016, 1.45, 8), std({ color: ['#d8b483', '#8b5a2b', '#3b2a1a'][i % 3], roughness: 0.5 }), { x: ROOM.minX + 0.1, y: 0.75, z: -0.8 + i * 0.2, cast: false });
      c.rotation.x = 0.05;
      scene.add(c);
    }
  }

  return { colliders, interactables, updaters, crew, seatCrew, chairPos, trucoTable, bartender, billy };
}
