// Air hockey: você na ponta de cá, o Juninho na de lá. Quem fizer 7 gols primeiro ganha.
//
// Controle: o rebatedor segue o mouse no seu lado da mesa (não passa do meio). Bata no disco pra
// mandar pro gol dele; quanto mais rápido você mexe na hora da batida, mais forte o disco sai.
// Física simples em 2D: o disco desliza quase sem atrito, quica nas tabelas e só entra pela
// boca do gol. Depois de um gol, o disco volta parado do lado de quem levou.
import * as THREE from 'three';
import { gameHud, endPanel } from './common.js';
import * as SND from '../audio.js';

const L = 2.0, W = 1.0, TOP = 0.8;
const HL = L / 2, HW = W / 2;
const GOAL = 0.18;               // meia-largura da boca do gol
const RP = 0.058, RM = 0.075;    // raio do disco e do rebatedor
const DT = 1 / 240;
const PUCK_MAX = 6;              // velocidade máxima do disco (m/s)
const MY_MAX = 16;               // velocidade máxima do seu rebatedor (alto = cola no cursor)
// disco pesado: perde mais velocidade deslizando, quica menos e só leva parte do embalo do
// rebatedor (TRANSFER), em vez de sair voando a qualquer encostada
const FRICTION = 0.32, WALL_E = 0.8, HIT_E = 0.55, TRANSFER = 0.72;
const WIN = 7;

const LEVELS = {
  facil: { name: 'Fácil', speed: 1.7, aim: 0.22, react: 0.25, prize: 10 },
  medio: { name: 'Médio', speed: 2.6, aim: 0.12, react: 0.15, prize: 25 },
  dificil: { name: 'Difícil', speed: 3.6, aim: 0.05, react: 0.07, prize: 50 }
};
const LEVEL_KEYS = ['facil', 'medio', 'dificil'];
const LV_KEY = 'resentec.hockey.nivel';
const clamp = THREE.MathUtils.clamp;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createHockey({ scene, camera, dom, rig, pos, opponent, onExit, toast, wallet }) {
  const root = new THREE.Group();
  root.position.set(pos.x, 0, pos.z);
  scene.add(root);
  const hud = gameHud();
  const NAME = opponent.name;
  const npc = opponent.person;
  const npcHome = npc ? npc.group.position.clone() : null;

  // ---------------------------------------------------------------- mesa
  // tampo branco com furinhos de ar, linha do meio, círculos e as áreas do gol
  const PX = 512; // pixels por metro / 2
  const surfTex = canvasTex(L * PX, W * PX, (g, w, h) => {
    const s = w / L;
    g.fillStyle = '#f2f5f8'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40,60,90,0.28)';
    for (let x = 12; x < w; x += 24) for (let y = 12; y < h; y += 24) { g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
    g.lineWidth = 6;
    g.strokeStyle = '#d32f2f'; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 0.16 * s, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#1e5fbf';
    for (const x of [0, w]) { g.beginPath(); g.arc(x, h / 2, 0.24 * s, 0, Math.PI * 2); g.stroke(); }
    for (const x of [w * 0.3, w * 0.7]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(L, W), new THREE.MeshStandardMaterial({ map: surfTex, roughness: 0.25, metalness: 0.05 }));
  top.rotation.x = -Math.PI / 2; top.position.y = TOP; top.receiveShadow = true;
  root.add(top);
  // o corpo fica 1 cm abaixo do tampo: se as duas faces ficam no mesmo plano, elas brigam
  // (z-fighting) e o tampo aparece cheio de triângulos pretos
  const body = new THREE.Mesh(new THREE.BoxGeometry(L + 0.12, 0.18, W + 0.12), new THREE.MeshStandardMaterial({ color: '#1b2a4a', roughness: 0.6 }));
  body.position.y = TOP - 0.1; body.castShadow = true; body.receiveShadow = true;
  root.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(L + 0.125, 0.03, W + 0.125), new THREE.MeshStandardMaterial({ color: '#d32f2f', roughness: 0.5 }));
  stripe.position.y = TOP - 0.11; root.add(stripe);
  // tabelas (com a boca do gol aberta nas pontas)
  const railMat = new THREE.MeshStandardMaterial({ color: '#e8e8ec', roughness: 0.35, metalness: 0.2 });
  const RH = 0.035, RT = 0.06;
  const rail = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, RH + 0.01, d), railMat); m.position.set(x, TOP + (RH - 0.01) / 2, z); m.castShadow = true; root.add(m); };
  for (const sz of [-1, 1]) rail(L + 2 * RT, RT, 0, sz * (HW + RT / 2));
  const endLen = HW - GOAL;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rail(RT, endLen, sx * (HL + RT / 2), sz * (GOAL + endLen / 2));
  // fenda do gol (escura)
  for (const sx of [-1, 1]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(RT, 0.03, GOAL * 2), new THREE.MeshBasicMaterial({ color: '#050505' }));
    slot.position.set(sx * (HL + RT / 2), TOP - 0.01, 0); root.add(slot);
  }
  const legMat = new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.5, roughness: 0.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, TOP - 0.18, 0.07), legMat);
    leg.position.set(sx * (HL - 0.12), (TOP - 0.18) / 2, sz * (HW - 0.1)); leg.castShadow = true; root.add(leg);
  }

  // ---------------------------------------------------------------- disco e rebatedores
  const puckMesh = new THREE.Mesh(new THREE.CylinderGeometry(RP, RP, 0.018, 32), new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.35, emissive: '#600', emissiveIntensity: 0.3 }));
  puckMesh.castShadow = true;
  root.add(puckMesh);
  function mallet(color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(RM, RM, 0.02, 32), mat); base.position.y = 0.01;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(RM * 0.62, RM * 0.75, 0.025, 28), mat); ring.position.y = 0.032;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.06, 20), mat); knob.position.y = 0.074;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 10), mat); cap.position.y = 0.104;
    g.add(base, ring, knob, cap);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const myMesh = mallet('#1e88e5'), aiMesh = mallet('#43a047');
  root.add(myMesh, aiMesh);

  // ---------------------------------------------------------------- estado
  let active = false;
  let levelKey = 'medio';
  try { const s = localStorage.getItem(LV_KEY); if (LEVELS[s]) levelKey = s; } catch (e) { /* sem storage */ }
  let lv = LEVELS[levelKey];

  const puck = { p: new THREE.Vector2(0.45, 0), v: new THREE.Vector2(), inGoal: 0, sink: 0 };
  const me = { p: new THREE.Vector2(HL - 0.2, 0), v: new THREE.Vector2(), target: new THREE.Vector2(HL - 0.2, 0) };
  const ai = { p: new THREE.Vector2(-HL + 0.2, 0), v: new THREE.Vector2(), target: new THREE.Vector2(-HL + 0.2, 0), react: 0, aimZ: 0, mode: 'home' };
  let score = [0, 0], phase = 'play', pause = 0, msgT = 0, acc = 0, hitGate = 0, wallGate = 0;

  const mouse = new THREE.Vector2(0, -0.3);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
  const hitPt = new THREE.Vector3();
  function setMouse(e) {
    const r = dom.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  window.addEventListener('pointermove', (e) => { if (active) setMouse(e); });
  dom.addEventListener('pointerdown', (e) => { if (active) setMouse(e); });
  window.addEventListener('keydown', (e) => {
    if (!active || e.repeat) return;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (i < 0) return;
    levelKey = LEVEL_KEYS[i]; lv = LEVELS[levelKey];
    try { localStorage.setItem(LV_KEY, levelKey); } catch (err) { /* sem storage */ }
    hud.show(`Air hockey — ${NAME} (${lv.name})`, HELP);
    toast && toast(`Dificuldade: ${lv.name}. Partida nova!`, 1800);
    newGame();
  });

  function say(t, dur = 1.6) { hud.msg(t); msgT = dur; }
  const scoreText = () => `Você <b>${score[0]}</b> × <b>${score[1]}</b> ${NAME}`;

  // ---------------------------------------------------------------- física
  // rebatedor x disco: o rebatedor é "infinitamente pesado"; o disco quica nele e leva a velocidade dele
  function collide(m) {
    const dx = puck.p.x - m.p.x, dz = puck.p.y - m.p.y, d = Math.hypot(dx, dz), min = RP + RM;
    if (d >= min || d < 1e-6) return false;
    const nx = dx / d, nz = dz / d;
    puck.p.set(m.p.x + nx * min, m.p.y + nz * min);
    const rvx = puck.v.x - m.v.x, rvz = puck.v.y - m.v.y, vn = rvx * nx + rvz * nz;
    if (vn < 0) {
      const j = (1 + HIT_E) * TRANSFER * vn;
      puck.v.x -= j * nx; puck.v.y -= j * nz;
      const sp = puck.v.length();
      if (sp > PUCK_MAX) puck.v.multiplyScalar(PUCK_MAX / sp);
      if (hitGate <= 0) { SND.hockeyHit(Math.min(1, -vn / 5)); hitGate = 0.06; }
      return true;
    }
    return false;
  }
  // se o disco ficou espremido contra a tabela, quem cede é o rebatedor
  function unsqueeze(m) {
    const dx = m.p.x - puck.p.x, dz = m.p.y - puck.p.y, d = Math.hypot(dx, dz), min = RP + RM;
    if (d < min && d > 1e-6) m.p.set(puck.p.x + dx / d * min, puck.p.y + dz / d * min);
  }
  function walls() {
    const p = puck.p, v = puck.v;
    let hit = 0;
    if (p.y > HW - RP) { p.y = HW - RP; if (v.y > 0) { hit = v.y; v.y = -v.y * WALL_E; } }
    if (p.y < -HW + RP) { p.y = -HW + RP; if (v.y < 0) { hit = -v.y; v.y = -v.y * WALL_E; } }
    const mouth = Math.abs(p.y) < GOAL - RP * 0.3;
    if (p.x > HL - RP && !mouth) { p.x = HL - RP; if (v.x > 0) { hit = v.x; v.x = -v.x * WALL_E; } }
    if (p.x < -HL + RP && !mouth) { p.x = -HL + RP; if (v.x < 0) { hit = -v.x; v.x = -v.x * WALL_E; } }
    if (hit > 0.15 && wallGate <= 0) { SND.hockeyWall(hit); wallGate = 0.05; }
    if (mouth && Math.abs(p.x) > HL + RP * 0.5) goal(p.x > 0 ? 1 : 0);
  }
  function moveMallet(m, maxV, minX, maxX, h) {
    const tx = clamp(m.target.x, minX, maxX), tz = clamp(m.target.y, -HW + RM, HW - RM);
    const dx = tx - m.p.x, dz = tz - m.p.y, d = Math.hypot(dx, dz), step = Math.min(d, maxV * h);
    const px = m.p.x, pz = m.p.y;
    if (d > 1e-6) { m.p.x += dx / d * step; m.p.y += dz / d * step; }
    m.v.set((m.p.x - px) / h, (m.p.y - pz) / h);
  }
  function step(h) {
    hitGate -= h; wallGate -= h;
    moveMallet(me, MY_MAX, RM * 0.5, HL - RM, h);
    moveMallet(ai, lv.speed, -HL + RM, -RM * 0.5, h);
    if (phase !== 'play') return;
    puck.v.multiplyScalar(1 - FRICTION * h);
    puck.p.addScaledVector(puck.v, h);
    collide(me); collide(ai);
    walls();
    if (phase !== 'play') return;
    unsqueeze(me); unsqueeze(ai);
    me.p.x = clamp(me.p.x, RM * 0.5, HL - RM); me.p.y = clamp(me.p.y, -HW + RM, HW - RM);
    ai.p.x = clamp(ai.p.x, -HL + RM, -RM * 0.5); ai.p.y = clamp(ai.p.y, -HW + RM, HW - RM);
  }

  // ---------------------------------------------------------------- IA do Juninho
  // onde o disco vai cruzar a linha x (dobrando nas tabelas)
  function predictZ(x) {
    if (Math.abs(puck.v.x) < 1e-3) return puck.p.y;
    const t = (x - puck.p.x) / puck.v.x;
    if (t < 0) return puck.p.y;
    const span = 2 * (HW - RP);
    let z = puck.p.y + puck.v.y * t + (HW - RP);
    z = ((z % (2 * span)) + 2 * span) % (2 * span);
    if (z > span) z = 2 * span - z;
    return z - (HW - RP);
  }
  function think(dt) {
    ai.react -= dt;
    if (ai.react > 0) return;
    ai.react = lv.react;
    const homeX = -HL + 0.16;
    const p = puck.p, v = puck.v;
    const mine = p.x < 0.02;
    if (!mine || phase !== 'play') {
      // defende: fica na frente do gol, onde o disco vai chegar
      const z = v.x < -0.2 ? predictZ(homeX) : p.y * 0.45;
      ai.target.set(homeX, clamp(z, -GOAL - 0.05, GOAL + 0.05));
      ai.mode = 'home';
      return;
    }
    if (p.x < ai.p.x - 0.01) {
      // disco atrás dele: contorna pelo lado pra não fazer gol contra
      const sgn = ai.p.y > p.y ? 1 : -1;
      if (Math.abs(ai.p.y - p.y) < RP + RM + 0.04) ai.target.set(ai.p.x, p.y + sgn * (RP + RM + 0.08));
      else ai.target.set(p.x - RP - RM - 0.03, ai.p.y);
      ai.mode = 'around';
      return;
    }
    if (v.x > 1.5) { ai.target.set(homeX, clamp(p.y * 0.45, -GOAL, GOAL)); ai.mode = 'home'; return; }
    // ataca: se posiciona atrás do disco na linha do seu gol e passa por ele
    if (ai.mode !== 'attack') { ai.mode = 'attack'; ai.aimZ = (Math.random() - 0.5) * (GOAL * 2.4) + (Math.random() - 0.5) * lv.aim * 4; }
    const ax = HL + 0.2 - p.x, az = ai.aimZ - p.y, al = Math.hypot(ax, az), dx = ax / al, dz = az / al;
    const bx = p.x - dx * (RP + RM + 0.03), bz = p.y - dz * (RP + RM + 0.03);
    const behind = Math.hypot(ai.p.x - bx, ai.p.y - bz) < 0.05;
    if (behind) ai.target.set(p.x + dx * 0.25, p.y + dz * 0.25);
    else ai.target.set(bx, bz);
  }

  // ---------------------------------------------------------------- gols e partida
  function goal(who) {
    if (phase !== 'play') return;
    phase = 'goal';
    score[who]++;
    puck.sink = 0; puck.inGoal = puck.p.x > 0 ? 1 : -1;
    SND.hockeyGoal();
    hud.score(scoreText());
    say(who === 0 ? 'GOL! ⚡' : `Gol do ${NAME}.`, 99);
    SND.play(who === 0 ? 'ok' : 'err', 0.35);
    const [a, b] = score;
    if (a >= WIN || b >= WIN) {
      phase = 'over';
      const win = a > b;
      if (win && wallet) wallet.add(lv.prize, 'vitória no air hockey');
      setTimeout(() => {
        if (!active) return;
        endPanel(win ? 'Você ganhou no air hockey! 🏒' : `${NAME} ganhou no air hockey`,
          `Placar: ${a} x ${b} · ${lv.name}${win && wallet ? ` · +R$ ${lv.prize}` : ''}`, newGame, exit);
      }, 1300);
      return;
    }
    pause = 1.3;
    // disco volta pro lado de quem levou
    puck.next = who === 0 ? -1 : 1;
  }
  function placePuck(side) {
    puck.p.set(side * 0.45, 0); puck.v.set(0, 0); puck.inGoal = 0;
    puckMesh.visible = true;
    phase = 'play';
    hud.msg('');
  }

  const HELP = 'Rebatedor segue o mouse · bata no disco pra fazer gol · mexa rápido na hora pra bater forte · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> nível · <kbd>Esc</kbd> sai';
  function newGame() {
    document.getElementById('end-panel').classList.add('hidden');
    score = [0, 0]; pause = 0;
    me.p.set(HL - 0.2, 0); ai.p.set(-HL + 0.16, 0); ai.mode = 'home';
    placePuck(1);
    hud.score(scoreText());
    say(`Primeiro a fazer ${WIN} gols ganha. Sua saída!`, 2.2);
  }
  function enter() {
    active = true;
    hud.show(`Air hockey — ${NAME} (${lv.name})`, HELP);
    hud.onNew(newGame); hud.onExit(exit);
    dom.style.cursor = 'none';
    newGame();
  }
  function exit() {
    active = false;
    dom.style.cursor = '';
    hud.hide();
    document.getElementById('end-panel').classList.add('hidden');
    if (npc) { npc.group.position.copy(npcHome); npc.lookAt(null); npc.setWalk && npc.setWalk(0); }
    onExit();
  }

  // ---------------------------------------------------------------- frame
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  function update(dt) {
    if (!active) return;
    dt = Math.min(dt, 0.05);

    // rebatedor embaixo do cursor, no tampo
    ray.setFromCamera(mouse, camera);
    if (ray.ray.intersectPlane(plane, hitPt)) me.target.set(hitPt.x - pos.x, hitPt.z - pos.z);
    think(dt);

    if (phase === 'goal' || phase === 'over') {
      // disco escorrega pra dentro da fenda e some
      puck.sink += dt;
      puck.p.x += puck.inGoal * dt * 0.6;
      puckMesh.visible = puck.sink < 0.25;
    }
    if (pause > 0) { pause -= dt; if (pause <= 0 && phase === 'goal') placePuck(puck.next); }
    if (msgT > 0 && msgT < 50) { msgT -= dt; if (msgT <= 0 && phase === 'play') hud.msg(''); }

    acc += dt;
    while (acc >= DT) { acc -= DT; step(DT); }
    // disco parado num canto do lado dele que o Juninho não alcança: um empurrãozinho pro meio da mesa
    if (phase === 'play' && puck.p.x < 0 && puck.v.lengthSq() < 0.0025) {
      puck.still = (puck.still || 0) + dt;
      if (puck.still > 3) { puck.v.set(0.6, -puck.p.y * 0.8); puck.still = 0; }
    } else puck.still = 0;

    puckMesh.position.set(puck.p.x, TOP + 0.009 - (phase === 'play' ? 0 : Math.min(0.03, puck.sink * 0.12)), puck.p.y);
    myMesh.position.set(me.p.x, TOP, me.p.y);
    aiMesh.position.set(ai.p.x, TOP, ai.p.y);

    // Juninho acompanha o rebatedor dele, olha o disco e estica o braço
    if (npc) {
      const nx = pos.x - HL - 0.3, nz = pos.z + ai.p.y - 0.2;
      const moved = Math.abs(nz - npc.group.position.z) / Math.max(dt, 1e-3);
      npc.group.position.set(nx, 0, nz);
      npc.setWalk && npc.setWalk(moved > 0.3 ? Math.min(1.5, moved * 0.5) : 0);
      npc.lookAt(tmp.set(pos.x + puck.p.x, TOP, pos.z + puck.p.y));
      const b = npc.bones;
      if (b && b.uArmR) {
        const reach = clamp((ai.p.x + HL) / 0.9, 0, 1);
        b.uArmR.rotation.x = -0.7 - reach * 0.7;
        b.uArmR.rotation.z = 0.2;
        if (b.fArmR) b.fArmR.rotation.x = -0.4 + reach * 0.3;
      }
    }

    // câmera parada atrás de você, olhando a mesa de cima
    eye.set(pos.x + HL + 0.85, TOP + 1.05, pos.z);
    look.set(pos.x - 0.25, TOP, pos.z);
    rig.goal(eye, look, 6 * dt);
  }
  puckMesh.position.set(0.45, TOP + 0.009, 0);
  myMesh.position.set(me.p.x, TOP, me.p.y);
  aiMesh.position.set(ai.p.x, TOP, ai.p.y);
  return {
    enter, exit, update, get active() { return active; },
    // pra testes/depuração no console: window.__resentec.games.hockey.state
    get state() { return { phase, score: [...score], puck, me, ai, level: levelKey }; }
  };
}
