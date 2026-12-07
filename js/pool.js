// Minigame de sinuca 3D: mesa, bolas, taco, câmera, mira e turnos (você x Billy).
import * as THREE from 'three';
import * as TX from './textures.js';
import { T, POCKETS, rack, step, moving, newEvents, cloneBalls, HEAD_X, FOOT_X, isStripe } from './pool-physics.js';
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
  const rail = 0.13, cushionW = 0.045;
  const feltMat = new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.felt('#0e6a3c'), [3, 1.5]), roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.woodGrain('#4a1f0c'), [2, 1]), roughness: 0.35, metalness: 0.05 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#0b5a32', roughness: 0.9 });

  const felt = new THREE.Mesh(new THREE.BoxGeometry(L + 2 * cushionW, 0.04, W + 2 * cushionW), feltMat);
  felt.position.y = SURFACE_Y - 0.02; felt.receiveShadow = true;
  root.add(felt);

  // tabelas (borrachas) com aberturas nas caçapas
  const cushionH = 0.04;
  function addCushion(x1, x2, z, along) {
    const len = Math.abs(x2 - x1);
    const geo = along === 'x' ? new THREE.BoxGeometry(len, cushionH, cushionW) : new THREE.BoxGeometry(cushionW, cushionH, len);
    const m = new THREE.Mesh(geo, cushionMat);
    if (along === 'x') m.position.set((x1 + x2) / 2, SURFACE_Y + cushionH / 2, z);
    else m.position.set(z, SURFACE_Y + cushionH / 2, (x1 + x2) / 2);
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
  }
  const cg = 0.075, sg = 0.06;
  for (const sz of [-1, 1]) {
    const z = sz * (W / 2 + cushionW / 2);
    addCushion(-L / 2 + cg, -sg, z, 'x');
    addCushion(sg, L / 2 - cg, z, 'x');
  }
  for (const sx of [-1, 1]) addCushion(-W / 2 + cg, W / 2 - cg, sx * (L / 2 + cushionW / 2), 'z');

  // madeira em volta
  const outerL = L + 2 * cushionW + 2 * rail, outerW = W + 2 * cushionW + 2 * rail;
  for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(outerL, 0.07, rail), woodMat);
    m.position.set(0, SURFACE_Y + 0.01, sz * (W / 2 + cushionW + rail / 2)); m.castShadow = m.receiveShadow = true; root.add(m);
  }
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(rail, 0.07, W + 2 * cushionW), woodMat);
    m.position.set(sx * (L / 2 + cushionW + rail / 2), SURFACE_Y + 0.01, 0); m.castShadow = m.receiveShadow = true; root.add(m);
  }
  // corpo e pés
  const body = new THREE.Mesh(new THREE.BoxGeometry(outerL - 0.04, 0.22, outerW - 0.04), woodMat);
  body.position.y = SURFACE_Y - 0.14; body.castShadow = true; root.add(body);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, SURFACE_Y - 0.2, 0.16), woodMat);
    leg.position.set(sx * (outerL / 2 - 0.2), (SURFACE_Y - 0.2) / 2, sz * (outerW / 2 - 0.2)); leg.castShadow = true; root.add(leg);
  }
  // caçapas
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (const p of POCKETS) {
    const hx = p.x + Math.sign(p.x) * (p.corner ? 0.012 : 0), hz = p.z + Math.sign(p.z) * 0.012;
    for (const y of [SURFACE_Y + 0.0015, SURFACE_Y + 0.0461]) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(p.r + 0.006, 28), holeMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(hx, y, hz);
      root.add(hole);
    }
    const hole = { position: new THREE.Vector3(hx, 0, hz) };
    const net = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.95, p.r * 0.6, 0.12, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#2a1a10', side: THREE.DoubleSide }));
    net.position.set(hole.position.x, SURFACE_Y - 0.09, hole.position.z);
    root.add(net);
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
  const ghost = new THREE.Mesh(new THREE.RingGeometry(R - 0.002, R, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ghost.rotation.x = -Math.PI / 2;
  root.add(ghost);
  const placeRing = new THREE.Mesh(new THREE.RingGeometry(R + 0.004, R + 0.012, 32), new THREE.MeshBasicMaterial({ color: 0x4cd964, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  placeRing.rotation.x = -Math.PI / 2;
  root.add(placeRing);
  const hideGuides = () => { guide.visible = guide2.visible = ghost.visible = placeRing.visible = false; };
  hideGuides();

  // ---------------------------------------------------------------- estado
  let active = false;
  let balls = rack();
  let match = newMatch(true);
  let mode = 'bot'; // 'bot' | 'treino'
  let phase = 'idle'; // 'aim' | 'place' | 'rolling' | 'bot' | 'over'
  let aim = 0;
  let power = 0, charging = false, chargeT = 0;
  let camMode = 'top';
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

  function cueBall() { return balls.find(b => b.n === 0); }

  function syncMeshes(immediate) {
    for (const b of balls) {
      const m = ballMeshes[b.n];
      if (b.potted) {
        if (!sinking.find(s => s.n === b.n) && m.visible && !immediate) {
          const pk = POCKETS[b.pocket] || POCKETS[0];
          sinking.push({ n: b.n, t: 0, from: m.position.clone(), to: new THREE.Vector3(pk.x, SURFACE_Y - 0.06, pk.z) });
        } else if (immediate) m.visible = false;
        continue;
      }
      m.visible = true;
      const nx = b.x, nz = b.z;
      if (!immediate) {
        const dx = nx - m.position.x, dz = nz - m.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 1e-6) {
          const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / d, 0, -dx / d), d / R);
          m.quaternion.premultiply(q);
        }
      }
      m.position.set(nx, SURFACE_Y + R, nz);
    }
  }

  function setMsg(t) { msgEl.textContent = t; }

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
    camMode = 'top';
    updateHud();
    startTurn();
  }

  function startTurn() {
    power = 0; charging = false; powerBar.style.height = '0%';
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

  function shoot(angle, pw) {
    const c = cueBall();
    shotBefore = cloneBalls(balls);
    events = newEvents();
    c.vx = Math.cos(angle) * pw * T.maxSpeed;
    c.vz = Math.sin(angle) * pw * T.maxSpeed;
    SND.cueHit(pw);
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
      setTimeout(() => showEnd(youWin), 1400);
      return;
    }
    if (cueBall().potted) { const c = cueBall(); c.potted = false; placeFree(c, HEAD_X, 0); ballMeshes[0].visible = true; ballMeshes[0].scale.setScalar(1); syncMeshes(true); }
    if (res.foul) toast(`Falta: ${res.reason}. Bola na mão pro ${match.turn === 0 ? 'você' : 'Billy'}.`);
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
    const dec = botChooseShot(match, balls, 0.6);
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
    botPlan = { t: 0, from, diff, angle: dec.angle, power: dec.power };
    match.ballInHand = false;
  }

  // ---------------------------------------------------------------- mira / guia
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
    guide.geometry.setFromPoints([new THREE.Vector3(c.x, y, c.z), new THREE.Vector3(gx, y, gz)]);
    guide.computeLineDistances();
    ghost.position.set(gx, y, gz);
    guide.visible = ghost.visible = true;
    if (hit && bestT <= tw) {
      const nx = hit.x - gx, nz = hit.z - gz, d = Math.hypot(nx, nz);
      const len = 0.25;
      guide2.geometry.setFromPoints([new THREE.Vector3(hit.x, y, hit.z), new THREE.Vector3(hit.x + nx / d * len, y, hit.z + nz / d * len)]);
      guide2.visible = true;
    } else guide2.visible = false;
  }

  function placeCue(pull) {
    const c = cueBall();
    cue.visible = true;
    cue.position.set(c.x - Math.cos(aim) * (R + 0.01 + pull), SURFACE_Y + R + 0.004, c.z - Math.sin(aim) * (R + 0.01 + pull));
    cue.rotation.set(0, -aim, 0);
    cue.rotateZ(-0.07); // levemente inclinado (ponta pra baixo, cabo pra cima)
  }

  // ---------------------------------------------------------------- input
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
    if (e.button === 2) { charging = false; power = 0; powerBar.style.height = '0%'; return; }
    if (e.button !== 0) return;
    if (phase === 'place') return; // confirma no "up"
    if (phase === 'aim') { charging = true; chargeT = 0; }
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
    if (down && e.code === 'KeyC') camMode = camMode === 'top' ? 'aim' : 'top';
    if (down && e.code === 'Space' && phase === 'aim' && !charging) { charging = true; chargeT = 0; }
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
    hud.classList.remove('hidden');
    newGame(v);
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
      m.position.lerpVectors(s.from, s.to, Math.min(1, s.t));
      m.scale.setScalar(Math.max(0.01, 1 - Math.max(0, s.t - 0.6)));
      if (s.t >= 1.2) { m.visible = false; sinking.splice(i, 1); }
    }
    if (!active) return;

    if (phase === 'aim') {
      const fine = (keys.KeyA || keys.ArrowLeft ? -1 : 0) + (keys.KeyD || keys.ArrowRight ? 1 : 0);
      aim += fine * dt * (keys.ShiftLeft ? 0.6 : 0.15);
      if (charging) {
        chargeT += dt;
        power = 0.5 - 0.5 * Math.cos(chargeT * Math.PI / 1.3); // vai e volta
        powerBar.style.height = (power * 100).toFixed(0) + '%';
      }
      computeGuide();
      placeCue(0.02 + power * 0.28);
    } else if (phase === 'place') {
      cue.visible = false; guide.visible = guide2.visible = ghost.visible = false;
    } else if (phase === 'bot' && botPlan) {
      botPlan.t += dt;
      const k = Math.min(1, botPlan.t / 1.0);
      aim = botPlan.from + botPlan.diff * (1 - Math.pow(1 - k, 3));
      const pull = botPlan.t < 1.0 ? 0.03 : 0.03 + Math.min(1, (botPlan.t - 1.0) / 0.6) * botPlan.power * 0.28;
      placeCue(pull);
      computeGuide(); guide2.visible = false;
      if (botPlan.t > 1.8) {
        const plan = botPlan; botPlan = null;
        aim = plan.angle;
        shoot(plan.angle, plan.power);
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
        for (let i = nh; i < events.hits.length; i++) SND.ballClack(events.hits[i]);
        for (let i = nc; i < events.cushionHits.length; i++) SND.cushionThud(events.cushionHits[i]);
        accum -= h;
      }
      syncMeshes(false);
      if (!moving(balls) && !sinking.length) { phase = 'judging'; setTimeout(endOfShot, 250); }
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
