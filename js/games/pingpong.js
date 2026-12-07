// Ping pong 3D no mouse: você na ponta de cá, o Juninho na de lá. Até 11.
import * as THREE from 'three';
import { gameHud, endPanel } from './common.js';
import * as SND from '../audio.js';

const L = 2.74, W = 1.525, TOP = 0.76, NET = 0.1525, R = 0.02, G = 8.2;

export function createPingPong({ scene, camera, dom, rig, pos, opponent, onExit, toast, wallet }) {
  const root = new THREE.Group();
  root.position.set(pos.x, 0, pos.z);
  scene.add(root);
  const hud = gameHud();
  const NAME = opponent.name;

  // ---------------------------------------------------------------- mesa
  const tableMat = new THREE.MeshStandardMaterial({ color: '#174a8b', roughness: 0.5 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(L, 0.03, W), tableMat);
  top.position.y = TOP - 0.015; top.receiveShadow = true; top.castShadow = true;
  root.add(top);
  const lineMat = new THREE.MeshBasicMaterial({ color: '#f4f4f4' });
  for (const [w, d, x, z] of [[L, 0.02, 0, W / 2 - 0.01], [L, 0.02, 0, -W / 2 + 0.01], [0.02, W, L / 2 - 0.01, 0], [0.02, W, -L / 2 + 0.01, 0], [L, 0.006, 0, 0]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(x, TOP + 0.0006, z); root.add(m);
  }
  const net = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.3, NET), new THREE.MeshStandardMaterial({ color: '#eeeeee', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  net.rotation.y = Math.PI / 2; net.position.set(0, TOP + NET / 2, 0); root.add(net);
  const netTop = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.015, W + 0.3), new THREE.MeshStandardMaterial({ color: '#fff' }));
  netTop.position.set(0, TOP + NET, 0); root.add(netTop);
  const legMat = new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.6, roughness: 0.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, TOP - 0.03, 0.05), legMat); leg.position.set(sx * (L / 2 - 0.25), (TOP - 0.03) / 2, sz * (W / 2 - 0.15)); leg.castShadow = true; root.add(leg); }

  function paddle(color) {
    const g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 28), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    face.rotation.z = Math.PI / 2; g.add(face);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.025), new THREE.MeshStandardMaterial({ color: '#8b5a2b' }));
    handle.position.y = -0.11; g.add(handle);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const myPad = paddle('#c62828'), aiPad = paddle('#1a1a1a');
  root.add(myPad, aiPad);
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), new THREE.MeshStandardMaterial({ color: '#ff9f1c', roughness: 0.4, emissive: '#ff7a00', emissiveIntensity: 0.25 }));
  ballMesh.castShadow = true;
  root.add(ballMesh);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(R * 1.2, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);

  // ---------------------------------------------------------------- estado
  let active = false;
  const ball = { p: new THREE.Vector3(), v: new THREE.Vector3(), live: false };
  const me = { p: new THREE.Vector3(L / 2 + 0.25, TOP + 0.2, 0), prev: new THREE.Vector3(), vel: new THREE.Vector3() };
  const ai = { p: new THREE.Vector3(-L / 2 - 0.25, TOP + 0.2, 0), vel: new THREE.Vector3(), target: new THREE.Vector3() };
  let score = [0, 0], server = 0, lastHitter = 0, bouncedOn = null, waitingServe = false, pointPause = 0, over = false;
  let mouse = { x: 0, y: 0.3 };
  let aiSkill = 0.8;
  let hitCooldown = 0;

  dom.addEventListener('pointermove', (e) => {
    if (!active) return;
    const r = dom.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  dom.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0) return;
    if (waitingServe && server === 0) serve(0);
  });

  function placeForServe() {
    waitingServe = true; ball.live = false; bouncedOn = null;
    hud.msg(server === 0 ? 'Seu saque — clique pra sacar' : `Saque do ${NAME}…`);
    if (server === 1) setTimeout(() => { if (active && waitingServe && server === 1) serve(1); }, 1100);
  }

  // lança a bola de `from` pra cair em (tx, tz) com velocidade horizontal `speed`
  function launch(from, tx, tz, speed) {
    const p0 = from.clone();
    for (let k = 0; k < 12; k++) {
      const dx = tx - p0.x, dz = tz - p0.z;
      const dist = Math.hypot(dx, dz);
      const T = dist / speed;
      const vy = ((TOP + R) - p0.y + 0.5 * G * T * T) / T;
      const v = new THREE.Vector3(dx / T, vy, dz / T);
      // passa da rede?
      const tn = (0 - p0.x) / v.x;
      if (tn > 0 && tn < T) {
        const yn = p0.y + vy * tn - 0.5 * G * tn * tn;
        if (yn < TOP + NET + 0.035) { speed *= 0.88; continue; }
      }
      return v;
    }
    return new THREE.Vector3(Math.sign(tx - p0.x) * 3, 2.5, 0);
  }

  function serve(who) {
    waitingServe = false;
    ball.live = true; lastHitter = who; bouncedOn = null;
    const from = who === 0 ? me.p.clone() : ai.p.clone();
    from.y = Math.max(from.y, TOP + 0.25);
    ball.p.copy(from);
    const tx = who === 0 ? -L / 2 * (0.5 + Math.random() * 0.35) : L / 2 * (0.5 + Math.random() * 0.35);
    const tz = who === 0 ? THREE.MathUtils.clamp(me.p.z * 0.5 + mouse.x * 0.3, -0.6, 0.6) : (Math.random() - 0.5) * 1.1;
    ball.v.copy(launch(from, tx, tz, 5.2));
    SND.ballClack(1.5);
    hud.msg('');
  }

  function point(winner, why) {
    if (!ball.live) return;
    ball.live = false;
    score[winner]++;
    hud.score(`Você <b>${score[0]}</b> × <b>${score[1]}</b> ${NAME}`);
    hud.msg(winner === 0 ? `Ponto seu! ${why || ''}` : `Ponto do ${NAME}. ${why || ''}`);
    SND.play(winner === 0 ? 'ok' : 'err', 0.35);
    const [a, b] = score;
    if ((a >= 11 || b >= 11) && Math.abs(a - b) >= 2) {
      over = true;
      const win = a > b;
      if (win && wallet) wallet.add(25, 'vitória no ping pong');
      setTimeout(() => endPanel(win ? 'Você ganhou no ping pong! 🏓' : `${NAME} ganhou no ping pong`, `Placar: ${a} x ${b}`, newGame, exit), 1200);
      return;
    }
    if ((a + b) % 2 === 0 || (a >= 10 && b >= 10)) server = 1 - server;
    pointPause = 1.3;
  }

  function hit(who, pad, padVel) {
    lastHitter = who; bouncedOn = null; hitCooldown = 0.15;
    const dir = who === 0 ? -1 : 1;
    let tx, tz, speed;
    if (who === 0) {
      const push = Math.max(0, -padVel.x);
      speed = 4.6 + Math.min(4.5, push * 0.9 + Math.hypot(padVel.z, padVel.y) * 0.25);
      tz = ball.p.z + (ball.p.z - pad.z) * 4 + padVel.z * 0.22;
      tx = -L / 2 * (0.35 + Math.min(0.6, push * 0.12) + Math.random() * 0.15);
    } else {
      speed = 4.4 + Math.random() * 2.6 * aiSkill;
      tz = (Math.random() - 0.5) * 1.3;
      tx = L / 2 * (0.4 + Math.random() * 0.5);
      if (Math.random() > 0.9 + aiSkill * 0.07) tx = L / 2 + 0.15 + Math.random() * 0.4; // erra (manda pra fora)
    }
    tz = THREE.MathUtils.clamp(tz, -W / 2 - 0.25, W / 2 + 0.25);
    ball.v.copy(launch(ball.p, tx, tz, speed));
    SND.ballClack(2 + speed * 0.2);
    void dir;
  }

  function stepBall(h) {
    ball.v.y -= G * h;
    ball.p.addScaledVector(ball.v, h);
    hitCooldown -= h;
    // mesa
    if (ball.p.y - R <= TOP && ball.v.y < 0 && Math.abs(ball.p.x) <= L / 2 && Math.abs(ball.p.z) <= W / 2) {
      ball.p.y = TOP + R;
      ball.v.y = -ball.v.y * 0.88;
      SND.cushionThud(2.5);
      const side = ball.p.x > 0 ? 0 : 1;
      if (side === lastHitter) { point(1 - lastHitter, 'Quicou do próprio lado.'); return; }
      if (bouncedOn !== null) { point(lastHitter, 'Dois quiques.'); return; }
      bouncedOn = side;
    }
    // rede
    if (Math.abs(ball.p.x) < R + 0.005 && ball.p.y < TOP + NET && Math.abs(ball.p.z) < W / 2 + 0.15 && Math.sign(ball.v.x) !== 0) {
      ball.p.x = -Math.sign(ball.v.x) * (R + 0.006);
      ball.v.x *= -0.15; ball.v.z *= 0.3;
    }
    // chão / longe
    if (ball.p.y < 0.2 || Math.abs(ball.p.x) > L / 2 + 2.2 || Math.abs(ball.p.z) > 3) {
      if (bouncedOn !== null && bouncedOn !== lastHitter) point(lastHitter, '');
      else point(1 - lastHitter, 'Bola fora.');
      return;
    }
    // raquetes (só depois de quicar do lado de quem rebate)
    if (hitCooldown <= 0) {
      if (ball.v.x > 0 && bouncedOn === 0 && ball.p.distanceTo(me.p) < 0.15) hit(0, me.p, me.vel);
      else if (ball.v.x < 0 && bouncedOn === 1 && ball.p.distanceTo(ai.p) < 0.15) hit(1, ai.p, ai.vel);
    }
  }

  // onde a bola vai estar quando chegar em x = xPlane (simulação rápida)
  function predict(xPlane) {
    const p = ball.p.clone(), v = ball.v.clone();
    let bounced = bouncedOn === 1;
    for (let i = 0; i < 400; i++) {
      v.y -= G / 120; p.addScaledVector(v, 1 / 120);
      if (p.y - R <= TOP && v.y < 0 && Math.abs(p.x) <= L / 2 && Math.abs(p.z) <= W / 2) { p.y = TOP + R; v.y = -v.y * 0.88; bounced = true; }
      if (bounced && p.x <= xPlane + 0.3 && v.y < 0.5 && p.y < TOP + 0.45) return p;
      if (p.x < xPlane) return p;
    }
    return p;
  }

  function newGame() {
    score = [0, 0]; server = 0; over = false; pointPause = 0;
    hud.score(`Você <b>0</b> × <b>0</b> ${NAME}`);
    placeForServe();
  }

  function enter() {
    active = true;
    hud.show(`Ping pong — ${NAME}`, 'Mexa o mouse pra mover a raquete (pra cima = avança) · empurre pra frente na hora da batida pra bater forte · clique pra sacar · <kbd>Esc</kbd> sair');
    hud.onNew(newGame); hud.onExit(exit);
    dom.style.cursor = 'none';
    newGame();
  }
  function exit() {
    active = false; ball.live = false; waitingServe = false;
    dom.style.cursor = '';
    hud.hide();
    document.getElementById('end-panel').classList.add('hidden');
    onExit();
  }

  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  function update(dt) {
    if (!active) { return; }
    // raquete do jogador
    me.prev.copy(me.p);
    const tz = THREE.MathUtils.clamp(mouse.x * 0.95, -0.95, 0.95);
    const tx = L / 2 + 0.05 + (mouse.y + 1) * 0.35;
    let ty = TOP + 0.22;
    if (ball.live && ball.p.x > 0.3 && ball.v.x > 0) ty = THREE.MathUtils.clamp(ball.p.y, TOP + 0.06, TOP + 0.6);
    me.p.x += (tx - me.p.x) * Math.min(1, dt * 18);
    me.p.z += (tz - me.p.z) * Math.min(1, dt * 18);
    me.p.y += (ty - me.p.y) * Math.min(1, dt * 12);
    me.vel.copy(me.p).sub(me.prev).divideScalar(Math.max(dt, 1e-3));
    myPad.position.copy(me.p);
    myPad.rotation.set(0, 0, -me.vel.x * 0.04);

    // IA
    const aiPrev = ai.p.clone();
    if (ball.live && ball.v.x < 0) {
      const pr = predict(-L / 2 - 0.15);
      ai.target.set(THREE.MathUtils.clamp(pr.x, -L / 2 - 0.6, -L / 2 + 0.05), THREE.MathUtils.clamp(pr.y, TOP + 0.06, TOP + 0.6), pr.z + (1 - aiSkill) * Math.sin(performance.now() / 300) * 0.12);
    } else ai.target.set(-L / 2 - 0.25, TOP + 0.22, 0);
    const maxV = 2.2 + aiSkill * 1.6;
    const d = ai.target.clone().sub(ai.p);
    const step = Math.min(d.length(), maxV * dt);
    if (d.length() > 1e-4) ai.p.addScaledVector(d.normalize(), step);
    ai.vel.copy(ai.p).sub(aiPrev).divideScalar(Math.max(dt, 1e-3));
    aiPad.position.copy(ai.p);
    if (opponent.person) opponent.person.group.position.z = pos.z + ai.p.z * 0.8;

    // bola
    if (pointPause > 0) {
      pointPause -= dt;
      if (pointPause <= 0 && !over) placeForServe();
    }
    if (waitingServe) {
      const sp = server === 0 ? me.p : ai.p;
      ball.p.set(sp.x + (server === 0 ? -0.05 : 0.05), TOP + 0.3 + Math.abs(Math.sin(performance.now() / 250)) * 0.15, sp.z);
    } else if (ball.live) {
      const n = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < n && ball.live; i++) stepBall(dt / n);
    }
    ballMesh.position.copy(ball.p);
    const overTable = Math.abs(ball.p.x) <= L / 2 && Math.abs(ball.p.z) <= W / 2;
    shadow.visible = overTable;
    shadow.position.set(ball.p.x, TOP + 0.001, ball.p.z);

    eye.set(pos.x + L / 2 + 1.45, TOP + 0.85, pos.z + me.p.z * 0.15);
    look.set(pos.x - 0.3, TOP, pos.z);
    rig.goal(eye, look, 6 * dt);
  }
  myPad.position.copy(me.p); aiPad.position.copy(ai.p); ballMesh.position.set(0, TOP + 0.3, 0);
  return { enter, exit, update, get active() { return active; } };
}
