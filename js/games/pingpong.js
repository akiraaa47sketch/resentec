// Ping pong 3D: você na ponta de cá, o Juninho na de lá. Até 11, com 2 de vantagem.
//
// Controle: a raquete fica exatamente embaixo do cursor, num plano em pé de frente pra você
// (mouse pros lados = lado, pra cima/baixo = altura). A distância até a rede se ajusta sozinha pra
// onde a bola vai passar, e a câmera fica parada. Você rebate quando a bola passa pela raquete;
// o movimento do mouse na hora decide a jogada:
//   parado = devolve no meio da mesa · puxar pra cima = tacada forte com topspin (bola alta = smash)
//   puxar pra baixo = cortada com backspin · arrastar de lado = mira + efeito curvo.
// Física: gravidade, arrasto do ar, efeito Magnus (a bola faz curva) e quique que "agarra" o efeito.
// Regras: saque quica do seu lado e depois do outro, rede no saque = let, troca de saque a cada 2
// pontos (a cada 1 no 10 a 10).
import * as THREE from 'three';
import { gameHud, endPanel } from './common.js';
import * as SND from '../audio.js';

const L = 2.74, W = 1.525, TOP = 0.76, NET = 0.1525, R = 0.02;
const HL = L / 2, HW = W / 2;
const G = 9.81, DRAG = 0.075, MAGNUS = 0.0032, REST = 0.88, SPIN_DECAY = 0.5;
const PAD_X = HL + 0.24;   // distância "normal" da raquete (um pouco atrás da mesa)
const DT = 1 / 240;
const UP = new THREE.Vector3(0, 1, 0);

const LEVELS = {
  facil: { name: 'Fácil', speed: 2.3, react: 0.3, jitter: 0.2, power: 0.3, chop: 0.05, prize: 10, marker: true, hitR: 0.13 },
  medio: { name: 'Médio', speed: 3.1, react: 0.2, jitter: 0.13, power: 0.55, chop: 0.15, prize: 25, marker: true, hitR: 0.12 },
  dificil: { name: 'Difícil', speed: 4.1, react: 0.12, jitter: 0.08, power: 0.8, chop: 0.25, prize: 50, marker: false, hitR: 0.1 }
};
const LEVEL_KEYS = ['facil', 'medio', 'dificil'];
const LV_KEY = 'resentec.pingpong.nivel';

const clamp = THREE.MathUtils.clamp;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

// ---------------------------------------------------------------- física da bolinha
const _a = new THREE.Vector3(), _m = new THREE.Vector3();
function integrate(p, v, w, h) {
  const sp = v.length();
  _a.copy(v).multiplyScalar(-DRAG * sp);           // arrasto do ar (a bolinha é levinha)
  _a.y -= G;
  _a.add(_m.crossVectors(w, v).multiplyScalar(MAGNUS)); // efeito: topspin derruba, backspin segura, lateral curva
  v.addScaledVector(_a, h);
  p.addScaledVector(v, h);
  w.multiplyScalar(1 - SPIN_DECAY * h);
}
const overTable = (p) => Math.abs(p.x) <= HL && Math.abs(p.z) <= HW;
// quique: perde um pouco de altura e o efeito "agarra" na mesa (topspin sai rápido, backspin freia)
function bounceTable(p, v, w) {
  p.y = TOP + R;
  v.y = -v.y * REST;
  const sx = v.x + R * w.z, sz = v.z - R * w.x; // velocidade do ponto de contato
  v.x -= sx * 0.14; v.z -= sz * 0.14;
  w.multiplyScalar(0.7);
}
// rede: 'cord' = raspou na fita (passa ou não, pulando), 'net' = bateu de cheio e caiu
function netCheck(prevX, p, v) {
  if (Math.sign(prevX) === Math.sign(p.x) && Math.abs(p.x) > R) return null;
  if (Math.abs(p.z) > HW + 0.15 || p.y > TOP + NET + R || p.y < TOP) return null;
  if (p.y > TOP + NET - 0.004) {
    v.y = Math.abs(v.y) * 0.4 + 0.35; v.x *= 0.4; v.z *= 0.8;
    return 'cord';
  }
  p.x = Math.sign(prevX || 1) * (R + 0.002);
  v.x = -v.x * 0.12; v.z *= 0.4;
  return 'net';
}
// simulação rápida (sem regras) pra mirar e pra IA prever onde a bola vai
const sp = new THREE.Vector3(), sv = new THREE.Vector3(), sw = new THREE.Vector3();
function simulate(p0, v0, w0, maxT, stop) {
  sp.copy(p0); sv.copy(v0); sw.copy(w0);
  for (let t = 0; t < maxT; t += DT) {
    const px = sp.x;
    integrate(sp, sv, sw, DT);
    let ev = netCheck(px, sp, sv) || 'step';
    if (ev === 'step' && sp.y - R <= TOP && sv.y < 0 && sp.y > TOP - 0.05 && overTable(sp)) { bounceTable(sp, sv, sw); ev = 'bounce'; }
    if (stop(sp, sv, ev, px)) return true;
    if (sp.y < 0) return false;
  }
  return false;
}
function ballistic(p0, tx, tz, speed, out) {
  const dx = tx - p0.x, dz = tz - p0.z;
  const T = Math.max(0.05, Math.hypot(dx, dz) / speed);
  return out.set(dx / T, ((TOP + R) - p0.y + 0.5 * G * T * T) / T, dz / T);
}
// velocidade pra bola sair de p0 com efeito w e cair em (tx, tz) andando ~speed m/s; passa por cima da rede
function solve(p0, tx, tz, speed, w) {
  const v = new THREE.Vector3(), land = new THREE.Vector3();
  let aimX, aimZ;
  for (let tries = 0; tries < 6; tries++) {
    aimX = tx; aimZ = tz;
    let netY = Infinity;
    for (let it = 0; it < 7; it++) {
      ballistic(p0, aimX, aimZ, speed, v);
      netY = Infinity;
      let landed = false;
      simulate(p0, v, w, 3, (p, vv, ev, px) => {
        if (ev === 'net' || ev === 'cord') { netY = -1; }
        else if (Math.sign(px) !== Math.sign(p.x)) netY = Math.min(netY, p.y);
        if (p.y <= TOP + R && vv.y <= 0 || ev === 'bounce') { land.copy(p); landed = true; return true; }
        return false;
      });
      if (!landed) break;
      const ex = tx - land.x, ez = tz - land.z;
      if (Math.abs(ex) < 0.006 && Math.abs(ez) < 0.006) break;
      aimX += ex; aimZ += ez;
    }
    const crosses = Math.sign(p0.x) !== Math.sign(tx);
    if (!crosses || netY > TOP + NET + R + 0.01) return v;
    speed *= 0.9; // não passou da rede: mais devagar = bola mais alta
  }
  return v;
}
// saque: quica do lado de quem saca e depois do outro, dentro da mesa
function solveServe(p0, who, tz, pace, w) {
  const own = who === 0 ? 1 : -1;
  let last = null;
  for (const bf of [0.62, 0.72, 0.52, 0.82, 0.42]) {
    for (const k of [1, 0.9, 0.8, 1.1, 0.7]) {
      const bx = own * HL * bf;
      const bz = p0.z + (tz - p0.z) * Math.abs(bx - p0.x) / Math.abs(-own * HL * 0.6 - p0.x);
      const v = solve(p0, bx, bz, pace * k, w);
      last = v;
      let n = 0, ok = false, netY = Infinity;
      simulate(p0, v, w, 3, (p, vv, ev, px) => {
        if (ev === 'net' || ev === 'cord') { netY = -1; return true; }
        if (Math.sign(px) !== Math.sign(p.x)) netY = Math.min(netY, p.y);
        if (ev === 'bounce') {
          n++;
          if (n === 1 && Math.sign(p.x) !== own) return true;
          if (n === 2) { ok = Math.sign(p.x) === -own && Math.abs(p.z) < HW - 0.04 && Math.abs(p.x) < HL - 0.04; return true; }
        }
        return p.y < TOP - 0.05;
      });
      if (ok && netY > TOP + NET + R + 0.008) return v;
    }
  }
  return last;
}

// ---------------------------------------------------------------- texturas
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const radial = (inner, outer) => canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});

export function createPingPong({ scene, camera, dom, rig, pos, opponent, onExit, toast, wallet }) {
  const root = new THREE.Group();
  root.position.set(pos.x, 0, pos.z);
  scene.add(root);
  const hud = gameHud();
  const NAME = opponent.name;
  const npc = opponent.person;
  const npcHome = npc ? npc.group.position.clone() : null;

  // ---------------------------------------------------------------- mesa
  const tableMat = new THREE.MeshStandardMaterial({ color: '#174a8b', roughness: 0.5 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(L, 0.03, W), tableMat);
  top.position.y = TOP - 0.015; top.receiveShadow = true; top.castShadow = true;
  root.add(top);
  const lineMat = new THREE.MeshBasicMaterial({ color: '#f4f4f4' });
  for (const [w, d, x, z] of [[L, 0.02, 0, HW - 0.01], [L, 0.02, 0, -HW + 0.01], [0.02, W, HL - 0.01, 0], [0.02, W, -HL + 0.01, 0], [L, 0.006, 0, 0]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(x, TOP + 0.0006, z); root.add(m);
  }
  // rede de verdade (malha) + fita branca + postes
  const netTex = canvasTex(256, 32, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(25,25,25,0.95)'; g.lineWidth = 1.2;
    for (let x = 0; x <= w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  netTex.wrapS = THREE.RepeatWrapping; netTex.repeat.x = 4;
  const net = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.3, NET), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.9 }));
  net.rotation.y = Math.PI / 2; net.position.set(0, TOP + NET / 2, 0); root.add(net);
  const netTop = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, W + 0.3), new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.6 }));
  netTop.position.set(0, TOP + NET - 0.008, 0); root.add(netTop);
  const postMat = new THREE.MeshStandardMaterial({ color: '#202020', metalness: 0.6, roughness: 0.35 });
  for (const sz of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.025, NET + 0.02, 0.025), postMat); post.position.set(0, TOP + NET / 2, sz * (HW + 0.15)); root.add(post); }
  const legMat = new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.6, roughness: 0.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, TOP - 0.03, 0.05), legMat); leg.position.set(sx * (HL - 0.25), (TOP - 0.03) / 2, sz * (HW - 0.15)); leg.castShadow = true; root.add(leg); }

  // ---------------------------------------------------------------- raquetes, bola, efeitos
  function paddle(front, back) {
    const g = new THREE.Group();   // face virada pro eixo x (pra rede)
    const blade = new THREE.Group(); g.add(blade);
    const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.006, 32), new THREE.MeshStandardMaterial({ color: '#c99a5b', roughness: 0.7 }));
    const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.003, 32), new THREE.MeshStandardMaterial({ color: front, roughness: 0.85 }));
    const r2 = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.003, 32), new THREE.MeshStandardMaterial({ color: back, roughness: 0.85 }));
    r1.position.y = 0.0045; r2.position.y = -0.0045;
    blade.add(wood, r1, r2);
    blade.rotation.z = Math.PI / 2;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.1, 0.03), new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.6 }));
    handle.position.y = -0.115; g.add(handle);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const myPad = paddle('#151515', '#c62828'), aiPad = paddle('#c62828', '#151515'); // borracha vermelha pra quem olha
  myPad.rotation.order = aiPad.rotation.order = 'YXZ';
  root.add(myPad, aiPad);
  const ballTex = canvasTex(64, 32, (g, w, h) => {
    g.fillStyle = '#ff9f1c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e07a00'; g.fillRect(0, h / 2 - 1, w, 2);   // costura: dá pra ver o efeito girando
    g.fillStyle = '#fff3e0'; g.fillRect(8, 6, 6, 5);
  });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.4, emissive: '#ff7a00', emissiveIntensity: 0.2 }));
  ballMesh.castShadow = true;
  root.add(ballMesh);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(R * 1.4, 16), new THREE.MeshBasicMaterial({ map: radial('rgba(0,0,0,0.7)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);
  // rastro (linha aditiva que some no preto)
  const TRAIL = 16;
  const trailPos = new Float32Array(TRAIL * 3), trailCol = new Float32Array(TRAIL * 3);
  for (let i = 0; i < TRAIL; i++) { const k = 1 - i / TRAIL; trailCol.set([1 * k * k, 0.6 * k * k, 0.15 * k * k], i * 3); }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  trail.frustumCulled = false; trail.visible = false;
  root.add(trail);
  const trailHist = [];
  // marcador de onde a bola vai quicar do seu lado (fácil e médio)
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.045, 24), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false;
  root.add(marker);
  // alvo no plano da raquete: onde a bola do Juninho vai passar (fácil e médio)
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 32), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  aimRing.rotation.y = Math.PI / 2; aimRing.visible = false;
  root.add(aimRing);
  // clarão na batida
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial('rgba(255,240,200,1)', 'rgba(255,200,120,0)'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  flash.visible = false; root.add(flash);
  let flashT = 1;

  // ---------------------------------------------------------------- estado
  let active = false;
  let levelKey = 'medio';
  try { const s = localStorage.getItem(LV_KEY); if (LEVELS[s]) levelKey = s; } catch (e) { /* sem storage */ }
  let lv = LEVELS[levelKey];

  const ball = { p: new THREE.Vector3(0, TOP + 0.3, 0), v: new THREE.Vector3(), w: new THREE.Vector3() };
  // phase: wait (segurando pra sacar) · toss (bola subindo no saque) · rally · dead (ponto acabou) · over
  let phase = 'wait';
  let score = [0, 0], server = 0, lastHitter = 0, bouncedOn = null, serving = false, serveOwn = false, letCall = false;
  let pause = 0, rally = 0, hitCooldown = 0, acc = 0, msgT = 0, serveTimer = 0;
  const me = { p: new THREE.Vector3(PAD_X, TOP + 0.18, 0), prev: new THREE.Vector3(), vel: new THREE.Vector3(), target: new THREE.Vector3(PAD_X, TOP + 0.18, 0), swing: 0, depth: PAD_X, depthTarget: PAD_X };
  const intercept = new THREE.Vector3(); let hasIntercept = false;
  const ai = { p: new THREE.Vector3(-HL - 0.35, TOP + 0.18, 0), prev: new THREE.Vector3(), vel: new THREE.Vector3(), target: new THREE.Vector3(-HL - 0.35, TOP + 0.18, 0), react: 0, swing: 0 };
  const mouse = new THREE.Vector2(0, -0.2);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0); // plano em pé da raquete (x fixo)
  const hitPt = new THREE.Vector3();

  function setMouse(e) {
    const r = dom.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  window.addEventListener('pointermove', (e) => { if (active) setMouse(e); });
  dom.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0) return;
    setMouse(e);
    if (phase === 'wait' && server === 0) toss();
  });
  window.addEventListener('keydown', (e) => {
    if (!active || e.repeat) return;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (i < 0) return;
    levelKey = LEVEL_KEYS[i]; lv = LEVELS[levelKey];
    try { localStorage.setItem(LV_KEY, levelKey); } catch (err) { /* sem storage */ }
    hud.show(`Ping pong — ${NAME} (${lv.name})`, HELP);
    toast && toast(`Dificuldade: ${lv.name}. Partida nova!`, 1800);
    newGame();
  });

  function say(t, dur = 1.6) { hud.msg(t); msgT = dur; }
  function scoreText() {
    const [a, b] = score;
    return `${server === 0 ? '🏓 ' : ''}Você <b>${a}</b> × <b>${b}</b> ${NAME}${server === 1 ? ' 🏓' : ''}`;
  }

  // ---------------------------------------------------------------- saque
  function placeForServe() {
    phase = 'wait'; serving = false; bouncedOn = null; letCall = false; rally = 0;
    ball.v.set(0, 0, 0); ball.w.set(0, 0, 0);
    trail.visible = false; marker.visible = false; hasIntercept = false; me.depthTarget = PAD_X;
    hud.score(scoreText());
    if (server === 0) say('Seu saque — mire e clique', 99);
    else { say(`Saque do ${NAME}…`, 99); serveTimer = 0.9 + Math.random() * 0.5; }
  }
  function toss() {
    phase = 'toss';
    ball.v.set(0, 2.3, 0); ball.w.set(0, 0, 0);
    hud.msg('');
  }
  function doServe(who) {
    const p0 = ball.p.clone();
    let tz, pace;
    if (who === 0) {
      const k = Math.min(1, Math.max(0, me.vel.y) / 3);
      tz = clamp(me.p.z + me.vel.z * 0.12, -HW + 0.12, HW - 0.12);
      pace = 4.0 + k * 2.0;
      const back = me.vel.y < -1.2 ? -80 : 20 + k * 90;
      p0.y = Math.max(p0.y, TOP + 0.26); // saque baixo demais não passa da rede
      ball.w.crossVectors(UP, new THREE.Vector3(-1, 0, 0)).multiplyScalar(back);
    } else {
      tz = (Math.random() - 0.5) * (W - 0.3);
      pace = 3.8 + Math.random() * 1.6 * lv.power + lv.power;
      const kind = Math.random();
      ball.w.crossVectors(UP, new THREE.Vector3(1, 0, 0)).multiplyScalar(kind < lv.chop * 1.5 ? -90 : 30 + Math.random() * 60);
      ball.w.y = (Math.random() - 0.5) * 50 * lv.power;
    }
    ball.p.copy(p0);
    ball.v.copy(solveServe(p0, who, tz, pace, ball.w));
    lastHitter = who; bouncedOn = null; serving = true; serveOwn = false; letCall = false;
    hitCooldown = 0.2; rally = 0;
    phase = 'rally';
    trailHist.length = 0; trail.visible = true;
    swingAnim(who);
    SND.pingPaddle(0.4);
    if (who === 1) showMarker();
    else { planAi(); me.depthTarget = PAD_X; hasIntercept = false; }
  }

  // ---------------------------------------------------------------- batidas
  function strike(who, tx, tz, speed, topspin, side, power) {
    const hd = new THREE.Vector3(tx - ball.p.x, 0, tz - ball.p.z).normalize();
    ball.w.crossVectors(UP, hd).multiplyScalar(topspin).addScaledVector(UP, side);
    ball.v.copy(solve(ball.p, tx, tz, speed, ball.w));
    lastHitter = who; bouncedOn = null; serving = false;
    hitCooldown = 0.12; rally++;
    swingAnim(who);
    SND.pingPaddle(power);
    flash.position.copy(ball.p); flashT = 0; flash.visible = true;
    if (who === 1) showMarker(); else { marker.visible = false; planAi(); me.depthTarget = PAD_X; hasIntercept = false; }
  }
  function playerHit() {
    const v = me.vel;
    // puxar o mouse pra cima na batida = escovar a bola de baixo pra cima (topspin, mais forte);
    // pra baixo = cortada (backspin); parado = bloqueio que volta no meio da mesa
    const up = Math.max(0, v.y), down = Math.max(0, -v.y);
    const k = Math.min(2.5, up / 3), kk = Math.min(1, k);
    let speed = 4.4 + 4.6 * kk;
    let topspin = 25 + 135 * kk;
    let tx = -HL * (0.45 + 0.42 * kk);
    let label = kk > 0.75 ? 'Tacada forte!' : '';
    if (k > 1.8) { tx -= (k - 1.8) * 0.25; label = 'Forte demais…'; }   // exagerou: pode passar da mesa
    if (down > 1.2 && up < 0.3) { speed = 3.9; topspin = -Math.min(170, 60 + down * 25); tx = -HL * 0.55; label = 'Cortada'; }
    if (ball.p.y > TOP + 0.36 && kk > 0.55) { speed += 2.2; topspin += 30; label = 'SMASH! 💥'; } // bola alta: pica
    const side = clamp(-v.z * 9, -70, 70);
    if (!label && Math.abs(side) > 35) label = 'Com efeito';
    // sem mexer, volta pro meio da mesa; quem mira é o movimento de lado e o ponto da raquete que pegou
    const tz = clamp(ball.p.z * 0.3 + v.z * 0.13 + (ball.p.z - me.p.z) * 2.5, -HW - 0.35, HW + 0.35);
    strike(0, tx, tz, speed, topspin, side, Math.max(0.3, kk));
    if (label) say(label, 0.9);
  }
  function aiHit() {
    const pressure = Math.min(1, Math.max(0, (ball.v.length() - 5) / 6) + ball.w.length() / 450);
    let power = lv.power * (0.55 + Math.random() * 0.6) * (1 - pressure * 0.5);
    if (ball.p.y > TOP + 0.38 && Math.random() < lv.power) power = Math.min(1.25, power + 0.55); // bola alta: o Juninho pica
    const jit = lv.jitter * (1 + pressure * 1.6);
    // erro de rede, de vez em quando (mais quando tá apertado)
    if (Math.random() < 0.015 + pressure * 0.06 * (1.2 - lv.power)) {
      ball.v.set(3.5 + power * 2, -0.6, (Math.random() - 0.5) * 0.6);
      ball.w.set(0, 0, 0);
      lastHitter = 1; bouncedOn = null; serving = false; hitCooldown = 0.12; rally++;
      swingAnim(1); SND.pingPaddle(power); marker.visible = false;
      return;
    }
    // mira: de preferência longe de onde você está
    const away = -Math.sign(me.p.z || (Math.random() - 0.5));
    let tz = Math.random() < 0.65 ? away * (0.25 + Math.random() * 0.4) : (Math.random() - 0.5) * 0.9;
    let tx = HL * (0.62 + Math.random() * 0.25);
    tx += gauss() * jit; tz += gauss() * jit;
    const speed = 3.9 + power * 4.8;
    const topspin = Math.random() < lv.chop ? -90 : 30 + power * 120;
    strike(1, tx, tz, speed, topspin, (Math.random() - 0.5) * 60 * lv.power, power);
  }

  // IA: prevê onde interceptar a bola (depois do quique do lado dela)
  function planAi(fresh = true) {
    if (fresh) ai.react = lv.react;
    let bounced = bouncedOn === 1 && !serving, found = false;
    const p = new THREE.Vector3();
    simulate(ball.p, ball.v, ball.w, 3, (sp2, v2, ev) => {
      if (ev === 'net') return true;
      if (ev === 'bounce') {
        if (sp2.x > 0 && !bounced) return true;  // vai quicar do lado de cá: problema seu, não dele
        if (bounced) { p.copy(sp2); found = true; return true; }
        bounced = true;
      }
      if (bounced && ((sp2.x <= -HL + 0.2 && v2.y < 0 && sp2.y < TOP + 0.4) || sp2.x < -HL - 0.3 || (v2.y < 0 && sp2.y < TOP + 0.06))) { p.copy(sp2); found = true; return true; }
      return false;
    });
    if (found) ai.target.set(clamp(p.x - 0.02, -HL - 0.75, -HL + 0.2), clamp(p.y, TOP + 0.04, TOP + 0.75), clamp(p.z, -1.1, 1.1));
    else ai.target.set(-HL - 0.35, TOP + 0.18, ai.p.z * 0.5); // bola fora: deixa passar
  }
  // onde a bola do Juninho vai passar: a raquete avança/recua sozinha até lá
  function planPlayer() {
    hasIntercept = false;
    let bounced = bouncedOn === 0 && !serving;
    simulate(ball.p, ball.v, ball.w, 3, (p, v, ev) => {
      if (ev === 'net') return true;
      if (ev === 'bounce') {
        if (p.x < 0 && !bounced) return false;          // saque: quique do lado dele
        if (bounced) { intercept.copy(p); hasIntercept = true; return true; } // 2º quique: tinha que pegar antes
        bounced = true;
      }
      if (bounced && (p.x >= PAD_X || (v.y < 0 && p.y < TOP + 0.28))) { intercept.copy(p); hasIntercept = true; return true; }
      return false;
    });
    me.depthTarget = hasIntercept ? clamp(intercept.x, HL - 0.42, PAD_X + 0.1) : PAD_X;
  }
  // onde a bola do Juninho vai quicar do seu lado
  function showMarker() {
    planPlayer();
    marker.visible = false;
    if (!lv.marker) return;
    simulate(ball.p, ball.v, ball.w, 3, (p, v, ev) => {
      if (ev === 'net') return true;
      if (ev === 'bounce' && p.x > 0) { marker.position.set(p.x, TOP + 0.002, p.z); marker.visible = true; return true; }
      return false;
    });
  }
  function swingAnim(who) { if (who === 0) me.swing = 1; else ai.swing = 1; }

  // ---------------------------------------------------------------- pontos
  function point(winner, why) {
    if (phase !== 'rally') return;
    phase = 'dead';
    score[winner]++;
    marker.visible = false; hasIntercept = false;
    const long = rally >= 8 ? ` (rally de ${rally}!)` : '';
    say((winner === 0 ? `Ponto seu! ${why}` : `Ponto do ${NAME}. ${why}`) + long, 99);
    SND.play(winner === 0 ? 'ok' : 'err', 0.35);
    const [a, b] = score;
    if ((a >= 11 || b >= 11) && Math.abs(a - b) >= 2) {
      phase = 'over';
      hud.score(scoreText());
      const win = a > b;
      if (win && wallet) wallet.add(lv.prize, 'vitória no ping pong');
      setTimeout(() => {
        if (!active) return;
        endPanel(win ? 'Você ganhou no ping pong! 🏓' : `${NAME} ganhou no ping pong`,
          `Placar: ${a} x ${b} · ${lv.name}${win && wallet ? ` · +R$ ${lv.prize}` : ''}`, newGame, exit);
      }, 1300);
      return;
    }
    if ((a + b) % 2 === 0 || (a >= 10 && b >= 10)) server = 1 - server;
    hud.score(scoreText());
    pause = 1.5;
  }
  function replayServe(why) {
    if (phase !== 'rally') return;
    phase = 'dead'; marker.visible = false;
    say(why, 99);
    pause = 1.2;
  }
  const other = (w) => 1 - w;

  // um passo da bola valendo as regras
  function stepBall(h) {
    const px = ball.p.x;
    integrate(ball.p, ball.v, ball.w, h);
    hitCooldown -= h;
    const n = netCheck(px, ball.p, ball.v);
    if (n) { SND.pingNet(); if (serving) letCall = true; if (phase === 'rally' && n === 'cord') say('Raspou na rede!', 0.8); }
    // mesa
    if (!n && ball.p.y - R <= TOP && ball.v.y < 0 && ball.p.y > TOP - 0.05 && overTable(ball.p)) {
      SND.pingTable(Math.abs(ball.v.y) + 1);
      bounceTable(ball.p, ball.v, ball.w);
      if (phase !== 'rally') return;
      const side = ball.p.x > 0 ? 0 : 1;
      if (serving) {
        if (!serveOwn) {
          if (side !== lastHitter) return point(other(lastHitter), 'O saque tem que quicar primeiro do lado de quem saca.');
          serveOwn = true; return;
        }
        if (side === lastHitter) return point(other(lastHitter), 'O saque não passou da rede.');
        if (letCall) return replayServe('Let! Raspou na rede no saque — saca de novo.');
        serving = false; bouncedOn = side;
        if (side === 1) planAi(false); else { marker.visible = false; planPlayer(); }
        return;
      }
      if (bouncedOn === null) {
        if (side === lastHitter) return point(other(lastHitter), lastHitter === 0 ? 'Bateu na rede e caiu do seu lado.' : `${NAME} bateu na rede.`);
        bouncedOn = side;
        if (side === 1) planAi(false); else { marker.visible = false; planPlayer(); }
        return;
      }
      return point(lastHitter, side === 0 ? 'Quicou duas vezes do seu lado.' : `Quicou duas vezes do lado do ${NAME}.`);
    }
    if (phase !== 'rally') return;
    // caiu fora da mesa / foi longe
    if ((ball.p.y < TOP - 0.1 && !overTable(ball.p)) || Math.abs(ball.p.x) > HL + 3 || Math.abs(ball.p.z) > 3) {
      if (serving) return point(other(lastHitter), serveOwn ? 'Saque fora.' : 'Saque errado.');
      if (bouncedOn !== null && bouncedOn !== lastHitter) return point(lastHitter, bouncedOn === 0 ? 'Não deu tempo de devolver.' : `${NAME} não alcançou.`);
      return point(other(lastHitter), lastHitter === 0 ? 'Bola fora!' : `${NAME} mandou pra fora.`);
    }
    // raquetes (só depois de a bola quicar do lado de quem rebate)
    if (hitCooldown > 0 || serving) return;
    if (lastHitter === 1 && ball.v.x > 0 && px < me.p.x && ball.p.x >= me.p.x) {
      // a bola cruzou o plano da raquete: pegou se passou dentro do raio da raquete
      const dy = ball.p.y - me.p.y, dz = ball.p.z - me.p.z;
      if (dy * dy + dz * dz < lv.hitR * lv.hitR) {
        if (bouncedOn === 0) playerHit();
        else if (bouncedOn === null && ball.p.x > HL) { ball.v.x *= -0.25; ball.v.y = 1; SND.pingPaddle(0.2); point(0, `A bola do ${NAME} ia pra fora.`); }
      }
    } else if (lastHitter === 0 && bouncedOn === 1 && ball.v.x < 0) {
      const dx = ball.p.x - ai.p.x, dy = ball.p.y - ai.p.y, dz = ball.p.z - ai.p.z;
      if (dx < 0.06 && dx > -0.1 && Math.abs(dz) < 0.12 && Math.abs(dy) < 0.16) aiHit();
    }
  }
  // bola morta: só quica na mesa e no chão até parar
  function stepDead(h) {
    const px = ball.p.x;
    integrate(ball.p, ball.v, ball.w, h);
    netCheck(px, ball.p, ball.v);
    if (ball.p.y - R <= TOP && ball.v.y < 0 && ball.p.y > TOP - 0.05 && overTable(ball.p)) { if (ball.v.y < -0.4) SND.pingTable(Math.abs(ball.v.y)); bounceTable(ball.p, ball.v, ball.w); }
    if (ball.p.y < R && ball.v.y < 0) { ball.p.y = R; if (ball.v.y < -0.5) SND.pingTable(Math.abs(ball.v.y) * 0.5); ball.v.y *= -0.6; ball.v.x *= 0.8; ball.v.z *= 0.8; }
  }

  // ---------------------------------------------------------------- partida
  const HELP = 'Raquete segue o mouse · na batida: <b>↑</b> forte · <b>↓</b> cortada · <b>↔</b> mira e efeito · clique saca · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> nível · <kbd>Esc</kbd> sai';
  function newGame() {
    document.getElementById('end-panel').classList.add('hidden');
    score = [0, 0]; server = 0; pause = 0;
    placeForServe();
  }
  function enter() {
    active = true;
    hud.show(`Ping pong — ${NAME} (${lv.name})`, HELP);
    hud.onNew(newGame); hud.onExit(exit);
    dom.style.cursor = 'none';
    me.p.set(PAD_X, TOP + 0.18, 0); me.vel.set(0, 0, 0); me.depth = me.depthTarget = PAD_X; hasIntercept = false;
    newGame();
  }
  function exit() {
    active = false; phase = 'wait';
    dom.style.cursor = '';
    hud.hide();
    document.getElementById('end-panel').classList.add('hidden');
    trail.visible = false; marker.visible = false; flash.visible = false;
    if (npc) { npc.group.position.copy(npcHome); npc.lookAt(null); npc.setWalk && npc.setWalk(0); }
    onExit();
  }

  // ---------------------------------------------------------------- frame
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  function update(dt) {
    if (!active) return;
    dt = Math.min(dt, 0.05);

    // raquete: exatamente embaixo do cursor, num plano em pé na distância da bola
    me.depth += (me.depthTarget - me.depth) * (1 - Math.exp(-dt * 7));
    plane.constant = -(pos.x + me.depth);
    ray.setFromCamera(mouse, camera);
    if (ray.ray.intersectPlane(plane, hitPt)) me.target.set(me.depth, clamp(hitPt.y, TOP - 0.02, TOP + 0.75), clamp(hitPt.z - pos.z, -1.0, 1.0));
    else me.target.x = me.depth;
    me.prev.copy(me.p);
    me.p.lerp(me.target, 1 - Math.exp(-dt * 45));
    tmp.copy(me.p).sub(me.prev).divideScalar(Math.max(dt, 1e-3));
    me.vel.lerp(tmp, 1 - Math.exp(-dt * 25));

    // IA
    ai.prev.copy(ai.p);
    if (phase === 'rally' && lastHitter === 0) {
      ai.react -= dt;
      if (ai.react <= 0) {
        const d = tmp.copy(ai.target).sub(ai.p), len = d.length();
        if (len > 1e-4) ai.p.addScaledVector(d.divideScalar(len), Math.min(len, lv.speed * dt));
      }
    } else {
      const home = tmp.set(-HL - 0.35, TOP + 0.18, ai.p.z * 0.98);
      ai.p.lerp(home, 1 - Math.exp(-dt * 2.5));
    }
    ai.vel.copy(ai.p).sub(ai.prev).divideScalar(Math.max(dt, 1e-3));

    // saque do Juninho
    if (phase === 'wait' && server === 1) {
      serveTimer -= dt;
      if (serveTimer <= 0) { phase = 'toss'; ball.v.set(0, 2.3, 0); hud.msg(''); }
    }
    if (pause > 0) { pause -= dt; if (pause <= 0 && phase === 'dead') placeForServe(); }
    if (msgT > 0 && msgT < 50) { msgT -= dt; if (msgT <= 0 && phase === 'rally') hud.msg(''); }

    // bola
    const sv0 = server === 0 ? me.p : ai.p, side = server === 0 ? 1 : -1;
    if (phase === 'wait') {
      ball.p.set(sv0.x - side * 0.02, Math.max(TOP + 0.12, sv0.y + 0.06) + Math.abs(Math.sin(performance.now() / 260)) * 0.09, sv0.z + side * 0.13);
    } else if (phase === 'toss') {
      ball.v.y -= G * dt;
      ball.p.y += ball.v.y * dt;
      ball.p.x += (sv0.x - side * 0.06 - ball.p.x) * Math.min(1, dt * 10);
      ball.p.z += (sv0.z + side * 0.05 - ball.p.z) * Math.min(1, dt * 10);
      if (ball.v.y < 0 && ball.p.y <= Math.max(TOP + 0.3, sv0.y + 0.1)) doServe(server);
    } else {
      acc += dt;
      while (acc >= DT) { acc -= DT; if (phase === 'rally') stepBall(DT); else stepDead(DT); }
    }
    ballMesh.position.copy(ball.p);
    if (ball.w.lengthSq() > 1) ballMesh.rotateOnWorldAxis(tmp.copy(ball.w).normalize(), Math.min(ball.w.length(), 60) * dt);

    // sombra: na mesa ou no chão
    const onT = overTable(ball.p) && ball.p.y > TOP;
    const gy = onT ? TOP + 0.001 : 0.003;
    const hgt = Math.max(0, ball.p.y - gy);
    shadow.position.set(ball.p.x, gy, ball.p.z);
    shadow.scale.setScalar(1 + hgt * 2.5);
    shadow.material.opacity = clamp(0.9 - hgt * 1.3, 0.15, 0.9);

    // rastro
    if (phase === 'rally' || phase === 'dead') {
      trailHist.unshift(ball.p.clone());
      if (trailHist.length > TRAIL) trailHist.pop();
      for (let i = 0; i < TRAIL; i++) { const q = trailHist[Math.min(i, trailHist.length - 1)]; trailPos.set([q.x, q.y, q.z], i * 3); }
      trailGeo.attributes.position.needsUpdate = true;
      trail.visible = trailHist.length > 2 && ball.v.lengthSq() > 4;
    } else trail.visible = false;
    if (marker.visible) marker.material.opacity = 0.55 + Math.sin(performance.now() / 120) * 0.25;
    if (flash.visible) { flashT += dt; const k = flashT / 0.16; flash.scale.setScalar(0.05 + k * 0.16); flash.material.opacity = 1 - k; if (k >= 1) flash.visible = false; }

    // pose das raquetes: inclina com o movimento + giro rápido na batida
    me.swing = Math.max(0, me.swing - dt * 5);
    myPad.position.copy(me.p);
    // subindo = face fechada (topspin), descendo = aberta (cortada), de lado = vira pra mira
    myPad.rotation.set(clamp(me.vel.z * 0.05, -0.4, 0.4) - me.swing * 0.4, clamp(me.vel.z * 0.08, -0.5, 0.5) + Math.sin(me.swing * Math.PI) * 0.5, clamp(me.vel.y * 0.08, -0.6, 0.6));
    // alvo de onde a bola vai passar pela raquete (fácil/médio)
    aimRing.visible = lv.marker && hasIntercept && phase === 'rally' && lastHitter === 1;
    if (aimRing.visible) { aimRing.position.set(me.depth + 0.003, intercept.y, intercept.z); aimRing.material.opacity = 0.35 + Math.sin(performance.now() / 110) * 0.15; }
    ai.swing = Math.max(0, ai.swing - dt * 5);
    aiPad.position.copy(ai.p);
    aiPad.rotation.set(0, Math.PI - Math.sin(ai.swing * Math.PI) * 0.6, clamp(ai.vel.x * 0.06, -0.5, 0.5));

    // Juninho anda junto com a raquete dele, olha a bola e estica o braço
    if (npc) {
      const nx = pos.x + ai.p.x - 0.42, nz = pos.z + ai.p.z - 0.26;
      const moved = Math.hypot(nx - npc.group.position.x, nz - npc.group.position.z) / Math.max(dt, 1e-3);
      npc.group.position.set(nx, 0, nz);
      npc.setWalk && npc.setWalk(moved > 0.25 ? Math.min(1.5, moved * 0.5) : 0);
      npc.lookAt(tmp.copy(ball.p).add(root.position));
      const b = npc.bones;
      if (b && b.uArmR) {
        b.uArmR.rotation.x = -1.0 - Math.sin(ai.swing * Math.PI) * 0.5;
        b.uArmR.rotation.z = 0.25;
        if (b.fArmR) b.fArmR.rotation.x = -0.6;
      }
    }

    // câmera parada atrás de você (se ela andasse, a raquete "nadava" embaixo do cursor)
    eye.set(pos.x + HL + 1.6, TOP + 0.8, pos.z);
    look.set(pos.x - 0.6, TOP - 0.05, pos.z);
    rig.goal(eye, look, 6 * dt);
  }
  myPad.position.copy(me.p); aiPad.position.copy(ai.p); aiPad.rotation.y = Math.PI;
  ballMesh.position.set(0, TOP + 0.3, 0);
  return {
    enter, exit, update, get active() { return active; },
    // pra testes/depuração no console: window.__resentec.games.pingpong.state
    get state() { return { phase, score: [...score], server, rally, lastHitter, bouncedOn, serving, ball, me, ai, level: levelKey, intercept: hasIntercept ? intercept : null }; }
  };
}
