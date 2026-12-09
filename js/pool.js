// Minigame de sinuca 3D: mesa, bolas, taco, câmera, mira e turnos (você x Billy).
import * as THREE from 'three';
import * as TX from './textures.js';
import { T, POCKET_HOLES, CUSHION, rack, step, moving, newEvents, cloneBalls, strike, HEAD_X, FOOT_X, isStripe } from './pool-physics.js';
import { newMatch, judge, applyJudgement, botChooseShot, validCueSpot, groupOf, remaining } from './pool-rules.js';
import * as SND from './audio.js';

const BALL_COLORS = { 0: '#f8f4e8', 1: '#f2c200', 2: '#1446a0', 3: '#d01f1f', 4: '#3b1d78', 5: '#f26b10', 6: '#0f7a3a', 7: '#7a1a1a', 8: '#111111' };
const colorOf = (n) => BALL_COLORS[n > 8 ? n - 8 : n];
const SURFACE_Y = 0.8;

function ballTexture(n) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const col = colorOf(n);
  if (n === 0) {
    g.fillStyle = col; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#c0392b'; for (const u of [128, 384]) { g.beginPath(); g.arc(u, 128, 8, 0, Math.PI * 2); g.fill(); }
  } else {
    g.fillStyle = isStripe(n) ? '#f8f4e8' : col; g.fillRect(0, 0, 512, 256);
    if (isStripe(n)) { g.fillStyle = col; g.fillRect(0, 74, 512, 108); }
    for (const u of [128, 384]) {
      g.fillStyle = '#fbf8ee';
      g.beginPath(); g.ellipse(u, 128, 34, 40, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.font = 'bold 42px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(n), u, 131);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function createPool({ scene, camera, dom, rig, origin, onExit, toast, wallet }) {
  const root = new THREE.Group();
  root.position.copy(origin);
  scene.add(root);

  // ---------------------------------------------------------------- mesa
  const { L, W, R } = T;
  const rail = 0.13, cushionW = CUSHION.w;
  const feltMat = TX.pbrMaterial(TX.felt('#0e6a3c', 512, 512), [4, 2], { normal: 1, normalScale: 0.15, roughness: 1 });
  const woodMat = TX.pbrMaterial(TX.woodGrain('#4a1f0c', 512, 256), [2, 1], { normal: 1.5, normalScale: 0.5, roughness: 0.62 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#0b5a32', roughness: 0.9 });

  // ---- contorno com as caçapas: retângulo do feltro (meia-largura A x B) "mordido" (feltro) ou
  // "estufado" (furo da madeira) pelos círculos das caçapas. Coordenadas da forma: (x, z da mesa).
  const A = L / 2 + cushionW, B = W / 2 + cushionW;
  const holes = POCKET_HOLES.map(p => ({ x: p.x, y: p.z, r: p.r, corner: p.corner }));
  const holeAt = (sx, sy) => holes.find(h => Math.sign(Math.round(h.x * 100)) === sx && Math.sign(h.y) === sy);
  function pocketOutline(outward, grow = 0) {
    const pts = [];
    const arc = (h, a, b) => {
      const r = h.r + grow;
      const a0 = Math.atan2(a[1] - h.y, a[0] - h.x), a1 = Math.atan2(b[1] - h.y, b[0] - h.x);
      let d = a1 - a0; while (d <= 0) d += Math.PI * 2;
      const mid = a0 + d / 2, mx = h.x + Math.cos(mid) * r, my = h.y + Math.sin(mid) * r;
      const inside = Math.abs(mx) < A && Math.abs(my) < B;
      if (inside === outward) d -= Math.PI * 2;
      const n = 20;
      for (let i = 0; i <= n; i++) { const t = a0 + d * i / n; pts.push(new THREE.Vector2(h.x + Math.cos(t) * r, h.y + Math.sin(t) * r)); }
    };
    const onY = (h, e, s) => { const r = h.r + grow; const dx = Math.sqrt(Math.max(0, r * r - (e - h.y) ** 2)); return [h.x + s * dx, e]; };
    const onX = (h, e, s) => { const r = h.r + grow; const dy = Math.sqrt(Math.max(0, r * r - (e - h.x) ** 2)); return [e, h.y + s * dy]; };
    const cLL = holeAt(-1, -1), cRL = holeAt(1, -1), cRU = holeAt(1, 1), cLU = holeAt(-1, 1), sL = holeAt(0, -1), sU = holeAt(0, 1);
    arc(sL, onY(sL, -B, -1), onY(sL, -B, 1));
    arc(cRL, onY(cRL, -B, -1), onX(cRL, A, 1));
    arc(cRU, onX(cRU, A, -1), onY(cRU, B, -1));
    arc(sU, onY(sU, B, 1), onY(sU, B, -1));
    arc(cLU, onY(cLU, B, 1), onX(cLU, -A, -1));
    arc(cLL, onX(cLL, -A, 1), onY(cLL, -B, 1));
    return pts;
  }
  const flat = (shape, depth, y, mat, opts = {}) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24, ...opts });
    g.rotateX(Math.PI / 2); // forma (x, y) -> mesa (x, z); extrusão pra baixo
    const m = new THREE.Mesh(g, mat);
    m.position.y = y; m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    return m;
  };
  // feltro com os furos de verdade
  const feltShape = new THREE.Shape(pocketOutline(false));
  flat(feltShape, 0.03, SURFACE_Y, feltMat).castShadow = false;
  feltMat.map.repeat.set(1.7, 1.7);
  if (feltMat.normalMap) feltMat.normalMap.repeat.set(1.7, 1.7);

  // tabelas (borrachas) com bico chanfrado na boca das caçapas
  const cushionH = 0.04;
  function addCushion(a0, a1, b0, b1, z, along) {
    // a: ponta na borda de dentro (bola), b: ponta na borda de fora
    const s = Math.sign(z), zi = s * W / 2, zo = s * (W / 2 + cushionW);
    const sh = new THREE.Shape([[a0, zi], [a1, zi], [b1, zo], [b0, zo]].map(([u, v]) => along === 'x' ? new THREE.Vector2(u, v) : new THREE.Vector2(v * L / W, u)));
    const m = flat(sh, cushionH, SURFACE_Y + cushionH, cushionMat);
    return m;
  }
  // mesmas medidas da física (pool-physics.js): os bicos fecham em direção ao buraco
  const { cornerGap: cg, sideGap: sg, cornerJaw: cj, sideJaw: sj } = CUSHION;
  for (const sz of [-1, 1]) {
    addCushion(-L / 2 + cg, -sg, -L / 2 + cg - cj, -sg + sj, sz * 1, 'x');
    addCushion(sg, L / 2 - cg, sg - sj, L / 2 - cg + cj, sz * 1, 'x');
  }
  for (const sx of [-1, 1]) {
    const sh = new THREE.Shape([
      [sx * L / 2, -W / 2 + cg], [sx * L / 2, W / 2 - cg],
      [sx * (L / 2 + cushionW), W / 2 - cg + cj], [sx * (L / 2 + cushionW), -W / 2 + cg - cj]
    ].map(([u, v]) => new THREE.Vector2(u, v)));
    flat(sh, cushionH, SURFACE_Y + cushionH, cushionMat);
  }

  // madeira em volta: moldura com os furos das caçapas (cantos arredondados)
  const outerL = L + 2 * cushionW + 2 * rail, outerW = W + 2 * cushionW + 2 * rail;
  {
    const oA = outerL / 2, oB = outerW / 2, rc = 0.06;
    const frame = new THREE.Shape();
    frame.moveTo(-oA + rc, -oB); frame.lineTo(oA - rc, -oB); frame.quadraticCurveTo(oA, -oB, oA, -oB + rc);
    frame.lineTo(oA, oB - rc); frame.quadraticCurveTo(oA, oB, oA - rc, oB); frame.lineTo(-oA + rc, oB);
    frame.quadraticCurveTo(-oA, oB, -oA, oB - rc); frame.lineTo(-oA, -oB + rc); frame.quadraticCurveTo(-oA, -oB, -oA + rc, -oB);
    frame.holes.push(new THREE.Path(pocketOutline(true, 0.004)));
    const g = new THREE.ExtrudeGeometry(frame, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 3, curveSegments: 24 });
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, woodMat);
    m.position.y = SURFACE_Y + 0.035; m.castShadow = m.receiveShadow = true;
    root.add(m);
    woodMat.map.repeat.set(1.2, 1.2);
    // corpo (saia) com os furos atravessando
    const bodyS = new THREE.Shape([[-oA + 0.02, -oB + 0.02], [oA - 0.02, -oB + 0.02], [oA - 0.02, oB - 0.02], [-oA + 0.02, oB - 0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) { const p = new THREE.Path(); p.absarc(h.x, h.y, h.r + 0.004, 0, Math.PI * 2, true); bodyS.holes.push(p); }
    const body = flat(bodyS, 0.2, SURFACE_Y - 0.03, woodMat);
    body.receiveShadow = false;
  }
  // pés (recuados: não podem ficar embaixo das caçapas do canto, senão aparecem dentro do buraco)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, SURFACE_Y - 0.2, 0.16), woodMat);
    leg.position.set(sx * (outerL / 2 - 0.32), (SURFACE_Y - 0.2) / 2, sz * (outerW / 2 - 0.32)); leg.castShadow = true; root.add(leg);
  }
  // caçapas: boca com arremate de couro, parede escura e o saquinho de rede embaixo
  const linerMat = new THREE.MeshStandardMaterial({ color: '#0c0806', roughness: 1, side: THREE.DoubleSide });
  const capMat = new THREE.MeshStandardMaterial({ color: '#1e1512', roughness: 0.45, metalness: 0.1 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c9a04a', roughness: 0.35, metalness: 0.9 });
  const netMat = new THREE.MeshStandardMaterial({ color: '#241710', roughness: 1, side: THREE.DoubleSide, map: (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#6b4a30'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#1a0f08'; g.lineWidth = 6;
    for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); t.colorSpace = THREE.SRGBColorSpace; return t;
  })() });
  const holeCenters = [];
  for (const h of holes) {
    holeCenters.push(new THREE.Vector3(h.x, 0, h.y));
    const out = Math.atan2(h.y, h.x); // direção pra fora da mesa
    // parede do furo (da madeira até embaixo da saia)
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(h.r + 0.003, h.r + 0.003, 0.3, 28, 1, true), linerMat);
    wall.position.set(h.x, SURFACE_Y - 0.11, h.y); root.add(wall);
    // arremate de couro por cima da madeira (só no lado de fora da boca)
    const span = h.corner ? Math.PI * 1.25 : Math.PI * 0.95;
    const cap = new THREE.Mesh(new THREE.RingGeometry(h.r + 0.002, h.r + 0.045, 28, 1, -span / 2, span), capMat);
    cap.rotation.x = -Math.PI / 2; cap.rotation.z = -out;
    cap.position.set(h.x, SURFACE_Y + 0.0465, h.y); root.add(cap);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(h.r + 0.006, 0.006, 8, 28, span), capMat);
    lip.rotation.x = -Math.PI / 2; lip.rotation.z = -out - span / 2;
    lip.position.set(h.x, SURFACE_Y + 0.046, h.y); root.add(lip);
    // frisinho de latão
    const tr = new THREE.Mesh(new THREE.TorusGeometry(h.r + 0.045, 0.004, 6, 28, span), brassMat);
    tr.rotation.x = -Math.PI / 2; tr.rotation.z = -out - span / 2;
    tr.position.set(h.x, SURFACE_Y + 0.047, h.y); root.add(tr);
    // saquinho de rede pendurado embaixo
    const bag = new THREE.Mesh(new THREE.LatheGeometry([
      [h.r + 0.003, 0], [h.r + 0.012, -0.05], [h.r + 0.008, -0.11], [h.r * 0.6, -0.15], [0.001, -0.16]
    ].map(([r, y]) => new THREE.Vector2(r, y)), 24), netMat);
    bag.position.set(h.x, SURFACE_Y - 0.25, h.y); root.add(bag);
  }
  // diamantes
  const diaMat = new THREE.MeshStandardMaterial({ color: '#f5ecd0', roughness: 0.3, metalness: 0.2 });
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    const x = -L / 2 + i * L / 8;
    for (const sz of [-1, 1]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), diaMat); d.position.set(x, SURFACE_Y + 0.047, sz * (W / 2 + cushionW + rail / 2)); root.add(d); }
  }
  for (let i = 1; i < 4; i++) for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), diaMat); d.position.set(sx * (L / 2 + cushionW + rail / 2), SURFACE_Y + 0.047, -W / 2 + i * W / 4); root.add(d); }
  // marca da cabeceira e do triângulo
  const spotMat = new THREE.MeshBasicMaterial({ color: '#d8e8d0', transparent: true, opacity: 0.35 });
  for (const x of [HEAD_X, FOOT_X]) { const s = new THREE.Mesh(new THREE.CircleGeometry(0.008, 12), spotMat); s.rotation.x = -Math.PI / 2; s.position.set(x, SURFACE_Y + 0.0008, 0); root.add(s); }

  // ---------------------------------------------------------------- bolas
  const ballGeo = new THREE.SphereGeometry(R, 32, 20);
  const ballMeshes = {};
  for (let n = 0; n <= 15; n++) {
    const m = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map: ballTexture(n), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }));
    m.castShadow = true;
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    root.add(m);
    ballMeshes[n] = m;
  }

  // ---------------------------------------------------------------- taco e mira
  const cue = new THREE.Group();
  {
    const len = 1.45;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.014, len, 12), new THREE.MeshStandardMaterial({ color: '#e3c38f', roughness: 0.45 }));
    shaft.rotation.z = Math.PI / 2; shaft.position.x = -len / 2;
    cue.add(shaft);
    const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.0142, 0.016, 0.45, 12), new THREE.MeshStandardMaterial({ color: '#2b1408', roughness: 0.4 }));
    butt.rotation.z = Math.PI / 2; butt.position.x = -len + 0.225;
    cue.add(butt);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0065, 0.012, 12), new THREE.MeshStandardMaterial({ color: '#3d6fb0' }));
    tip.rotation.z = Math.PI / 2; tip.position.x = -0.006;
    cue.add(tip);
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0066, 0.0066, 0.02, 12), new THREE.MeshStandardMaterial({ color: '#fffaf0' }));
    ferrule.rotation.z = Math.PI / 2; ferrule.position.x = -0.022;
    cue.add(ferrule);
    cue.traverse(o => { if (o.isMesh) o.castShadow = true; });
  }
  root.add(cue);
  cue.visible = false;

  const guideMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.02, gapSize: 0.015, transparent: true, opacity: 0.75 });
  const guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), guideMat);
  root.add(guide);
  const guide2 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8 }));
  root.add(guide2);
  // caminho da branca depois do choque (com efeito) e rebote na tabela
  const guide3 = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineDashedMaterial({ color: 0x9fe8ff, dashSize: 0.012, gapSize: 0.012, transparent: true, opacity: 0.7 }));
  root.add(guide3);
  const ghost = new THREE.Mesh(new THREE.RingGeometry(R - 0.002, R, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ghost.rotation.x = -Math.PI / 2;
  root.add(ghost);
  const placeRing = new THREE.Mesh(new THREE.RingGeometry(R + 0.004, R + 0.012, 32), new THREE.MeshBasicMaterial({ color: 0x4cd964, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  placeRing.rotation.x = -Math.PI / 2;
  root.add(placeRing);
  const hideGuides = () => { guide.visible = guide2.visible = guide3.visible = ghost.visible = placeRing.visible = false; };
  hideGuides();

  // ---------------------------------------------------------------- estado
  let active = false;
  let balls = rack();
  let match = newMatch(true);
  let mode = 'bot'; // 'bot' | 'treino'
  let phase = 'idle'; // 'aim' | 'place' | 'rolling' | 'bot' | 'over'
  let aim = 0;
  let power = 0, charging = false, chargeT = 0, chargeMode = 'drag';
  const spin = { side: 0, vert: 0 };
  let skill = 0.65;
  // câmera padrão: atrás do taco, girando com a mira (mouse preso). No celular, de cima.
  const isTouch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const defaultCam = isTouch ? 'top' : 'aim';
  let camMode = defaultCam;
  let dragAcc = 0;
  let events = null, shotBefore = null;
  let accum = 0;
  let botPlan = null;
  const sinking = []; // { n, t, from: Vector3, to: Vector3 }
  const keys = {};
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(origin.y + SURFACE_Y + R));

  const hud = document.getElementById('pool-hud');
  const menu = document.getElementById('pool-menu');
  const msgEl = document.getElementById('pool-msg');
  const powerBar = document.getElementById('power-bar');
  const pEls = [document.getElementById('pool-p0'), document.getElementById('pool-p1')];
  const spinEl = document.getElementById('pool-spin'), spinDot = spinEl.querySelector('.dot');
  const powerVal = document.getElementById('power-val');
  function setSpin(side, vert) {
    const l = Math.hypot(side, vert);
    if (l > 1) { side /= l; vert /= l; }
    spin.side = side; spin.vert = vert;
    spinDot.style.left = (50 + side * 38) + '%';
    spinDot.style.top = (50 - vert * 38) + '%';
    const nm = Math.abs(vert) < 0.2 && Math.abs(side) < 0.2 ? 'centro' : [vert > 0.2 ? 'segue' : vert < -0.2 ? 'puxa' : '', side > 0.2 ? 'direita' : side < -0.2 ? 'esquerda' : ''].filter(Boolean).join(' + ');
    spinEl.querySelector('.lbl').textContent = nm;
  }
  function spinFromPointer(e) {
    const r = spinEl.querySelector('.ball').getBoundingClientRect();
    setSpin(((e.clientX - r.left) / r.width * 2 - 1) / 0.76, -((e.clientY - r.top) / r.height * 2 - 1) / 0.76);
  }
  spinEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); spinEl.setPointerCapture(e.pointerId); spinFromPointer(e); });
  spinEl.addEventListener('pointermove', (e) => { if (e.buttons) spinFromPointer(e); });
  spinEl.addEventListener('dblclick', () => setSpin(0, 0));

  function cueBall() { return balls.find(b => b.n === 0); }

  function syncMeshes(immediate) {
    for (const b of balls) {
      const m = ballMeshes[b.n];
      if (b.potted) {
        if (!sinking.find(s => s.n === b.n) && m.visible && !immediate) {
          const hc = holeCenters[b.pocket] || holeCenters[0];
          sinking.push({ n: b.n, t: 0, from: m.position.clone(), to: new THREE.Vector3(hc.x, SURFACE_Y - 0.33, hc.z) });
        } else if (immediate) m.visible = false;
        continue;
      }
      m.visible = true;
      const nx = b.x, nz = b.z;
      m.position.set(nx, SURFACE_Y + R, nz);
    }
  }

  // gira cada bola pela velocidade angular da física (mostra o efeito e o deslize)
  const qTmp = new THREE.Quaternion(), axTmp = new THREE.Vector3();
  function spinMeshes(h) {
    for (const b of balls) {
      if (b.potted) continue;
      const w = Math.hypot(b.wx, b.wy, b.wz);
      if (w < 1e-3) continue;
      axTmp.set(b.wx / w, b.wy / w, b.wz / w);
      ballMeshes[b.n].quaternion.premultiply(qTmp.setFromAxisAngle(axTmp, w * h));
    }
  }
  function setMsg(t) { msgEl.textContent = t; }
  function showPower(p) { powerBar.style.height = (p * 100).toFixed(0) + '%'; powerVal.textContent = p > 0.005 ? Math.round(p * 100) + '%' : ''; }

  function updateHud() {
    const names = mode === 'treino' ? ['Treino', '—'] : ['Você', 'Billy'];
    pEls[1].style.visibility = mode === 'treino' ? 'hidden' : 'visible';
    for (let i = 0; i < 2; i++) {
      const el = pEls[i];
      el.querySelector('.nm').textContent = names[i];
      const g = match.groups[i];
      el.querySelector('.grp').textContent = g ? `(${g})` : '';
      el.classList.toggle('active', mode !== 'treino' && match.turn === i && match.winner === null);
      const box = el.querySelector('.balls');
      box.innerHTML = '';
      if (g) {
        const list = g === 'lisas' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
        for (const n of list) {
          const b = balls.find(x => x.n === n);
          const ic = document.createElement('i');
          ic.style.background = colorOf(n);
          if (isStripe(n)) ic.className = 'stripe';
          if (b.potted) ic.classList.add('gone');
          box.appendChild(ic);
        }
        if (!remaining(balls, g).length) { const ic = document.createElement('i'); ic.style.background = '#111'; box.appendChild(ic); }
      }
    }
  }

  function newGame(m) {
    mode = m;
    balls = rack();
    match = newMatch(mode === 'bot');
    sinking.length = 0;
    for (const n in ballMeshes) { ballMeshes[n].visible = true; ballMeshes[n].scale.setScalar(1); }
    syncMeshes(true);
    aim = 0;
    camMode = defaultCam;
    setSpin(0, 0);
    updateHud();
    startTurn();
  }

  function startTurn() {
    power = 0; charging = false; showPower(0);
    if (match.winner !== null) return;
    const isBot = mode === 'bot' && match.turn === 1;
    if (isBot) {
      phase = 'bot';
      cue.visible = false; hideGuides();
      setMsg(match.ballInHand ? 'Billy está com a bola na mão…' : 'Vez do Billy…');
      setTimeout(botTurn, 900);
    } else {
      if (match.ballInHand || cueBall().potted) {
        phase = 'place';
        unlockMouse();
        setMsg(match.breakShot ? 'Posicione a branca' : 'Bola na mão: clique pra posicionar a branca');
      } else {
        phase = 'aim';
        setMsg(mode === 'treino' ? 'Treino livre' : match.breakShot ? 'Sua saída! Capricha na força' : 'Sua vez');
      }
      // mira inicial apontando pro triângulo / bola mais próxima válida
      if (phase === 'aim' && match.breakShot) aim = 0;
    }
    updateHud();
  }

  function shoot(angle, pw, side = spin.side, vert = spin.vert) {
    const c = cueBall();
    shotBefore = cloneBalls(balls);
    events = newEvents();
    // na saída o taco vai com tudo
    strike(c, angle, pw * T.maxSpeed * (match.breakShot ? 1.15 : 1), side, vert);
    SND.cueHit(pw, match.breakShot);
    showPower(0);
    phase = 'rolling';
    cueStrike = { t: 0, pw };
    hideGuides();
    accum = 0;
  }
  let cueStrike = null;

  function endOfShot() {
    cue.visible = false;
    if (mode === 'treino') {
      const c = cueBall();
      if (c.potted) { match.ballInHand = true; }
      else match.ballInHand = false;
      if (balls.every(b => b.n === 0 || b.potted)) { toast('Mesa limpa! Arrumando de novo…'); setTimeout(() => newGame('treino'), 1200); return; }
      match.breakShot = false;
      startTurn();
      return;
    }
    const res = judge(match, shotBefore, balls, events);
    if (res.respot8) { const b8 = balls.find(b => b.n === 8); b8.potted = false; placeFree(b8, FOOT_X, 0); ballMeshes[8].visible = true; ballMeshes[8].scale.setScalar(1); syncMeshes(true); }
    const shooter = match.turn;
    applyJudgement(match, res);
    const who = shooter === 0 ? 'Você' : 'Billy';
    if (res.gameOver) {
      phase = 'over';
      const youWin = match.winner === 0;
      if (youWin && mode === 'bot' && wallet) wallet.add(35, 'vitória na sinuca');
      setMsg(youWin ? 'VOCÊ GANHOU!' : 'Billy ganhou…');
      toast(`${who} ${res.msg}`);
      updateHud();
      setTimeout(() => { unlockMouse(); showEnd(youWin); }, 1400);
      return;
    }
    if (cueBall().potted) { const c = cueBall(); c.potted = false; placeFree(c, HEAD_X, 0); ballMeshes[0].visible = true; ballMeshes[0].scale.setScalar(1); syncMeshes(true); }
    if (res.foul) toast(`Falta: ${res.reason}. Bola na mão pro ${match.turn === 0 ? 'você' : 'Billy'}.`);
    if (match.turn === 0 || mode === 'treino') setSpin(0, 0);
    else if (res.assigned) toast(`${who} fica com as ${match.groups[shooter]}.`);
    startTurn();
  }

  function placeFree(b, x, z) {
    b.vx = b.vz = 0;
    let tries = 0;
    let px = x, pz = z;
    while (!validCueSpot(balls.filter(o => o !== b), px, pz) && tries++ < 200) { px = x + (Math.random() - 0.5) * 0.3; pz = z + (Math.random() - 0.5) * 0.6; }
    b.x = px; b.z = pz;
  }

  function showEnd(youWin) {
    const panel = document.getElementById('end-panel');
    document.getElementById('end-title').textContent = youWin ? 'Você ganhou do Billy! 🎱' : 'O Billy levou essa.';
    document.getElementById('end-text').textContent = youWin ? '"Tá bom, tá bom… revanche?" — Billy' : '"Mesa é minha, parceiro. Bora outra?" — Billy';
    panel.classList.remove('hidden');
    document.getElementById('end-again').onclick = () => { panel.classList.add('hidden'); newGame(mode); };
    document.getElementById('end-leave').onclick = () => { panel.classList.add('hidden'); exit(); };
  }

  // ---------------------------------------------------------------- bot
  function botTurn() {
    if (!active || phase !== 'bot') return;
    const dec = botChooseShot(match, balls, skill);
    const c = cueBall();
    if (dec.place || c.potted) {
      const spot = dec.place || { x: HEAD_X, z: 0 };
      c.potted = false; c.x = spot.x; c.z = spot.z; c.vx = c.vz = 0;
      ballMeshes[0].visible = true; ballMeshes[0].scale.setScalar(1);
      syncMeshes(true);
    }
    // anima a mira girando até o ângulo escolhido
    let from = aim;
    let diff = ((dec.angle - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    botPlan = { t: 0, from, diff, angle: dec.angle, power: dec.power, side: dec.side || 0, vert: dec.vert || 0 };
    match.ballInHand = false;
  }

  // ---------------------------------------------------------------- mira / guia
  const GUIDE_MAX = 0.55; // comprimento máximo da linha de mira (m)
  function computeGuide() {
    const c = cueBall();
    const dx = Math.cos(aim), dz = Math.sin(aim);
    // primeiro contato com bola (círculo de raio 2R)
    let bestT = Infinity, hit = null;
    for (const b of balls) {
      if (b.potted || b.n === 0) continue;
      const fx = c.x - b.x, fz = c.z - b.z;
      const bq = fx * dx + fz * dz;
      const cq = fx * fx + fz * fz - 4 * R * R;
      const disc = bq * bq - cq;
      if (disc < 0) continue;
      const t = -bq - Math.sqrt(disc);
      if (t > 0 && t < bestT) { bestT = t; hit = b; }
    }
    // tabela
    let tw = Infinity;
    if (dx > 0) tw = Math.min(tw, (L / 2 - R - c.x) / dx);
    if (dx < 0) tw = Math.min(tw, (-L / 2 + R - c.x) / dx);
    if (dz > 0) tw = Math.min(tw, (W / 2 - R - c.z) / dz);
    if (dz < 0) tw = Math.min(tw, (-W / 2 + R - c.z) / dz);
    const t = Math.min(bestT, tw);
    const gx = c.x + dx * t, gz = c.z + dz * t;
    const y = SURFACE_Y + 0.002;
    // linha curta: só um pedaço da direção; o resto do caminho é com você
    if (t > GUIDE_MAX) {
      guide.geometry.setFromPoints([new THREE.Vector3(c.x, y, c.z), new THREE.Vector3(c.x + dx * GUIDE_MAX, y, c.z + dz * GUIDE_MAX)]);
      guide.computeLineDistances();
      guide.visible = true;
      ghost.visible = guide2.visible = guide3.visible = false;
      return;
    }
    guide.geometry.setFromPoints([new THREE.Vector3(c.x, y, c.z), new THREE.Vector3(gx, y, gz)]);
    guide.computeLineDistances();
    ghost.position.set(gx, y, gz);
    guide.visible = ghost.visible = true;
    if (hit && bestT <= tw) {
      const nx = hit.x - gx, nz = hit.z - gz, d = Math.hypot(nx, nz);
      const ux = nx / d, uz = nz / d;
      const cosA = dx * ux + dz * uz; // cheio = 1, fino = 0
      const len = 0.05 + 0.15 * cosA;
      guide2.geometry.setFromPoints([new THREE.Vector3(hit.x, y, hit.z), new THREE.Vector3(hit.x + ux * len, y, hit.z + uz * len)]);
      guide2.visible = true;
      // branca: sai pela tangente; seguir/puxar entorta pra frente/pra trás
      let tx = dx - cosA * ux, tz = dz - cosA * uz;
      const k = spin.vert * 0.8 * cosA + (spin.vert > 0 ? 0.15 : spin.vert < 0 ? -0.15 : 0) * cosA;
      tx += ux * k; tz += uz * k;
      const tl = Math.hypot(tx, tz);
      if (tl > 0.02) {
        const l3 = 0.04 + 0.1 * Math.min(1, tl);
        guide3.geometry.setFromPoints([new THREE.Vector3(gx, y, gz), new THREE.Vector3(gx + tx / tl * l3, y, gz + tz / tl * l3)]);
        guide3.computeLineDistances();
        guide3.visible = true;
      } else guide3.visible = false;
    } else {
      guide2.visible = false;
      // sem bola no caminho: mostra o rebote na tabela
      let rx = dx, rz = dz;
      if (Math.abs(gx) >= L / 2 - R - 1e-4) rx = -rx; else rz = -rz;
      // efeito lateral abre/fecha o ângulo
      const sa = -spin.side * 0.25;
      const cx = rx * Math.cos(sa) - rz * Math.sin(sa), cz = rx * Math.sin(sa) + rz * Math.cos(sa);
      guide3.geometry.setFromPoints([new THREE.Vector3(gx, y, gz), new THREE.Vector3(gx + cx * 0.12, y, gz + cz * 0.12)]);
      guide3.computeLineDistances();
      guide3.visible = true;
    }
  }

  function placeCue(pull, sp = null) {
    const c = cueBall();
    cue.visible = true;
    // o taco mira no ponto de batida (efeito): desloca pro lado e pra cima/baixo
    const sx = sp ? sp.side * T.maxTip * R : 0, sy = sp ? sp.vert * T.maxTip * R : 0;
    const rx = -Math.sin(aim), rz = Math.cos(aim);
    cue.position.set(c.x - Math.cos(aim) * (R + 0.01 + pull) + rx * sx, SURFACE_Y + R + 0.004 + sy, c.z - Math.sin(aim) * (R + 0.01 + pull) + rz * sx);
    cue.rotation.set(0, -aim, 0);
    cue.rotateZ(-0.07); // levemente inclinado (ponta pra baixo, cabo pra cima)
  }

  // ---------------------------------------------------------------- input
  // Na câmera do taco o mouse fica preso (pointer lock): a mira gira com o movimento e o cursor
  // nunca bate na borda da tela. Solta só quando precisa de cursor (posicionar a branca, câmera de
  // cima, fim de jogo, Esc).
  const locked = () => document.pointerLockElement === dom;
  const wantsLock = () => active && !isTouch && camMode === 'aim' && (phase === 'aim' || phase === 'bot' || phase === 'rolling');
  function lockMouse() {
    if (!wantsLock() || locked() || !dom.requestPointerLock) return;
    try { const r = dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* precisa de clique */ }
  }
  function unlockMouse() { if (locked() && document.exitPointerLock) document.exitPointerLock(); }
  function tablePointFromEvent(e) {
    const r = dom.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, p)) return null;
    return { x: p.x - origin.x, z: p.z - origin.z };
  }

  function onMove(e) {
    if (!active) return;
    if (phase === 'place') {
      const p = tablePointFromEvent(e);
      if (!p) return;
      const c = cueBall();
      const kitchen = match.breakShot;
      const ok = validCueSpot(balls, p.x, p.z, kitchen);
      placeRing.visible = true;
      placeRing.material.color.set(ok ? 0x4cd964 : 0xff3b30);
      const cx = Math.max(-L / 2 + R, Math.min(kitchen ? HEAD_X : L / 2 - R, p.x));
      const cz = Math.max(-W / 2 + R, Math.min(W / 2 - R, p.z));
      placeRing.position.set(cx, SURFACE_Y + 0.002, cz);
      if (ok) { c.potted = false; c.x = p.x; c.z = p.z; ballMeshes[0].visible = true; ballMeshes[0].scale.setScalar(1); syncMeshes(true); }
      return;
    }
    if (phase === 'aim' && charging && chargeMode === 'drag') {
      // puxa o mouse pra trás (pra baixo) = puxa o taco; volta pra frente = diminui
      // (pelo movimento do mouse, não pela posição: funciona com o mouse preso)
      dragAcc = Math.max(0, dragAcc + (e.movementY || 0));
      power = Math.min(1, dragAcc / (Math.min(window.innerHeight, 900) * 0.3));
      showPower(power);
      return;
    }
    if (phase !== 'aim' || charging) return;
    if (camMode === 'top') {
      const p = tablePointFromEvent(e);
      if (!p) return;
      const c = cueBall();
      if (Math.hypot(p.x - c.x, p.z - c.z) > 0.01) aim = Math.atan2(p.z - c.z, p.x - c.x);
    } else if (e.buttons === 0) {
      aim += (e.movementX || 0) * 0.0025;
    }
  }
  function onDown(e) {
    if (!active) return;
    if (e.button === 2) { charging = false; power = 0; showPower(0); return; }
    if (e.button !== 0) return;
    if (phase === 'place') return; // confirma no "up"
    // câmera do taco com o mouse solto: o primeiro clique só prende o mouse
    if (phase === 'aim' && wantsLock() && !locked()) { lockMouse(); return; }
    if (phase === 'aim') { charging = true; chargeMode = 'drag'; dragAcc = 0; power = 0; }
  }
  function onUp(e) {
    if (!active || e.button !== 0) return;
    if (phase === 'place') {
      const c = cueBall();
      if (!c.potted && validCueSpot(balls, c.x, c.z, match.breakShot)) {
        placeRing.visible = false;
        match.ballInHand = false;
        phase = 'aim';
        setMsg(match.breakShot ? 'Sua saída! Capricha na força' : 'Sua vez');
        lockMouse();
      }
      return;
    }
    if (phase === 'aim' && charging) {
      charging = false;
      if (power > 0.03) shoot(aim, power);
      power = 0;
    }
  }
  function onKey(e, down) {
    if (!active) return;
    keys[e.code] = down;
    if (down && e.code === 'KeyC' && !e.repeat) {
      camMode = camMode === 'top' ? 'aim' : 'top';
      if (camMode === 'aim') lockMouse(); else unlockMouse();
    }
    if (down && !e.repeat && (phase === 'aim' || phase === 'place')) {
      const st = 0.25;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') setSpin(spin.side, spin.vert + st);
      if (e.code === 'KeyS' || e.code === 'ArrowDown') setSpin(spin.side, spin.vert - st);
      if (e.code === 'KeyQ') setSpin(spin.side - st, spin.vert);
      if (e.code === 'KeyE') setSpin(spin.side + st, spin.vert);
      if (e.code === 'KeyR') setSpin(0, 0);
    }
    if (down && e.code === 'Space' && phase === 'aim' && !charging) { charging = true; chargeMode = 'auto'; chargeT = 0; }
    if (!down && e.code === 'Space' && phase === 'aim' && charging) { charging = false; if (power > 0.03) shoot(aim, power); power = 0; }
  }
  // toque: arrasta pra mirar, segura parado pra carregar
  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  dom.addEventListener('contextmenu', (e) => { if (active) e.preventDefault(); });
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));

  document.getElementById('pool-rerack').onclick = () => { if (active) newGame(mode); };
  document.getElementById('pool-exit').onclick = () => exit();
  menu.querySelectorAll('[data-pool]').forEach(b => b.onclick = () => {
    const v = b.dataset.pool;
    menu.classList.add('hidden');
    if (v === 'sair') { exit(); return; }
    if (b.dataset.skill) skill = Number(b.dataset.skill);
    hud.classList.remove('hidden');
    newGame(v);
    lockMouse(); // o clique no botão vale como gesto pro navegador prender o mouse
  });

  // ---------------------------------------------------------------- loop
  const tmpV = new THREE.Vector3();
  function update(dt) {
    // bolas caindo na caçapa
    for (let i = sinking.length - 1; i >= 0; i--) {
      const s = sinking[i];
      if (s.t === 0) SND.pocketDrop();
      s.t += dt * 4;
      const m = ballMeshes[s.n];
      // primeiro escorrega até a boca, depois cai no saquinho
      const k = Math.min(1, s.t);
      if (k < 0.45) m.position.lerpVectors(s.from, tmpV.set(s.to.x, SURFACE_Y + R, s.to.z), k / 0.45);
      else m.position.set(s.to.x, SURFACE_Y + R + (s.to.y - SURFACE_Y - R) * ((k - 0.45) / 0.55) ** 2, s.to.z);
      if (s.t >= 1.2) { m.visible = false; sinking.splice(i, 1); }
    }
    if (!active) return;

    if (phase !== 'rolling') SND.poolRoll(0);
    if (phase === 'aim') {
      const fine = (keys.KeyA || keys.ArrowLeft ? -1 : 0) + (keys.KeyD || keys.ArrowRight ? 1 : 0);
      aim += fine * dt * (keys.ShiftLeft ? 0.6 : 0.15);
      if (charging && chargeMode === 'auto') {
        chargeT += dt;
        power = 0.5 - 0.5 * Math.cos(chargeT * Math.PI / 1.5); // vai e volta
        showPower(power);
      }
      computeGuide();
      placeCue(0.02 + power * 0.28, spin);
    } else if (phase === 'place') {
      cue.visible = false; guide.visible = guide2.visible = guide3.visible = ghost.visible = false;
    } else if (phase === 'bot' && botPlan) {
      botPlan.t += dt;
      const k = Math.min(1, botPlan.t / 1.0);
      aim = botPlan.from + botPlan.diff * (1 - Math.pow(1 - k, 3));
      const pull = botPlan.t < 1.0 ? 0.03 : 0.03 + Math.min(1, (botPlan.t - 1.0) / 0.6) * botPlan.power * 0.28;
      placeCue(pull, botPlan);
      computeGuide(); guide2.visible = guide3.visible = false;
      if (botPlan.t > 1.8) {
        const plan = botPlan; botPlan = null;
        aim = plan.angle;
        shoot(plan.angle, plan.power, plan.side, plan.vert);
      }
    } else if (phase === 'rolling') {
      if (cueStrike) {
        cueStrike.t += dt;
        const pull = Math.max(-0.01, 0.03 + cueStrike.pw * 0.28 - cueStrike.t * 3);
        placeCueAt(pull);
        if (cueStrike.t > 0.35) { cueStrike = null; cue.visible = false; }
      }
      const h = 1 / 240;
      accum += Math.min(dt, 0.05);
      let n = 0;
      while (accum >= h && n++ < 40) {
        const nh = events.hits.length, nc = events.cushionHits.length;
        step(balls, h, events);
        spinMeshes(h);
        const when = (n - 1) * h;
        for (let i = nh; i < events.hits.length; i++) SND.ballClack(events.hits[i], when);
        for (let i = nc; i < events.cushionHits.length; i++) SND.cushionThud(events.cushionHits[i], when);
        accum -= h;
      }
      // rolamento no feltro: "energia" de todas as bolas andando
      let roll = 0;
      for (const b of balls) if (!b.potted) roll += b.vx * b.vx + b.vz * b.vz;
      SND.poolRoll(Math.sqrt(roll));
      syncMeshes(false);
      if (!moving(balls) && !sinking.length) { phase = 'judging'; SND.poolRoll(0); setTimeout(endOfShot, 250); }
    }
    updateCamera(dt);
  }
  // taco parado no lugar onde estava (para a animação da tacada)
  let strikeBase = null;
  function placeCueAt(pull) {
    if (!strikeBase) strikeBase = { x: shotBefore.find(b => b.n === 0).x, z: shotBefore.find(b => b.n === 0).z, aim };
    const s = strikeBase;
    cue.position.set(s.x - Math.cos(s.aim) * (R + 0.01 + pull), SURFACE_Y + R + 0.004, s.z - Math.sin(s.aim) * (R + 0.01 + pull));
    if (pull <= -0.009) strikeBase = null;
  }

  function updateCamera(dt) {
    const c = cueBall();
    const aspect = camera.aspect;
    let pos, look;
    if (camMode === 'aim' && (phase === 'aim' || phase === 'bot') && !c.potted) {
      const dx = Math.cos(aim), dz = Math.sin(aim);
      pos = tmpV.set(c.x - dx * 0.95, SURFACE_Y + 0.42, c.z - dz * 0.95).add(origin).clone();
      look = new THREE.Vector3(c.x + dx * 0.7, SURFACE_Y, c.z + dz * 0.7).add(origin);
    } else {
      // de cima, do lado de quem joga; mais longe em telas estreitas
      const dist = Math.max(1.6, 1.55 / Math.min(1.6, aspect) * 1.6);
      pos = new THREE.Vector3(0, SURFACE_Y + dist * 0.95, dist * 0.6).add(origin);
      look = new THREE.Vector3(0, SURFACE_Y, 0.02).add(origin);
    }
    rig.goal(pos, look, 6 * dt);
  }

  function enter() {
    active = true;
    phase = 'idle';
    menu.classList.remove('hidden');
    hud.classList.add('hidden');
    updateCamera(0.016);
  }
  function exit() {
    SND.poolRoll(0);
    unlockMouse();
    active = false;
    phase = 'idle';
    cue.visible = false; hideGuides();
    hud.classList.add('hidden');
    menu.classList.add('hidden');
    onExit();
  }

  syncMeshes(true);
  return { update, enter, exit, get active() { return active; }, root };
}
