// RESENTEC — o bar. Caminhada em primeira pessoa + minigames (sinuca e truco).
import * as THREE from 'three';
import { buildBar, ROOM, POOL_POS } from './bar.js';
import { createPool } from './pool.js';
import { createTruco } from './truco/game.js';
import * as SND from './audio.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const dom = renderer.domElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0706');
scene.fog = new THREE.Fog('#120a06', 10, 26);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.set(0, 1.65, 4.8);

const bar = buildBar(scene);

// ---------------------------------------------------------------- câmera suave pros minigames
const rig = {
  pos: new THREE.Vector3(), look: new THREE.Vector3(), has: false,
  goal(pos, look, k) {
    if (!this.has) {
      this.pos.copy(camera.position);
      this.look.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()));
      this.has = true;
    }
    const a = Math.min(1, k);
    this.pos.lerp(pos, a);
    this.look.lerp(look, a);
    camera.position.copy(this.pos);
    camera.lookAt(this.look);
  },
  reset() { this.has = false; }
};

// ---------------------------------------------------------------- toast
const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(t, ms = 2600) {
  toastEl.textContent = t;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// ---------------------------------------------------------------- jogador
const player = { pos: new THREE.Vector3(0, 0, 4.8), yaw: 0, pitch: -0.05, bob: 0 };
const EYE = 1.62, RADIUS = 0.28;
const keys = {};
let state = 'intro'; // 'intro' | 'walk' | 'pool' | 'truco' | 'leaving'
let leaveT = 0;
const leaveFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
const isTouch = matchMedia('(pointer: coarse)').matches;

function walkCamera() {
  camera.position.set(player.pos.x, EYE + Math.sin(player.bob) * 0.025, player.pos.z);
  camera.rotation.set(0, 0, 0, 'YXZ');
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
}

function collide(p) {
  p.x = Math.max(ROOM.minX + RADIUS, Math.min(ROOM.maxX - RADIUS, p.x));
  p.z = Math.max(ROOM.minZ + RADIUS, Math.min(ROOM.maxZ - RADIUS, p.z));
  for (const b of bar.colliders) {
    const cx = Math.max(b.minX, Math.min(b.maxX, p.x));
    const cz = Math.max(b.minZ, Math.min(b.maxZ, p.z));
    const dx = p.x - cx, dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < RADIUS * RADIUS) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * RADIUS; p.z = cz + dz / d * RADIUS; }
      else { // dentro da caixa: empurra pro lado mais perto
        const opts = [[b.minX - RADIUS - p.x, 0], [b.maxX + RADIUS - p.x, 0], [0, b.minZ - RADIUS - p.z], [0, b.maxZ + RADIUS - p.z]];
        opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
        p.x += opts[0][0]; p.z += opts[0][1];
      }
    }
  }
}

// colisão extra: a mesa de sinuca (caixa)
bar.colliders.push({ minX: POOL_POS.x - 1.35, maxX: POOL_POS.x + 1.35, minZ: POOL_POS.z - 0.78, maxZ: POOL_POS.z + 0.78 });

// ---------------------------------------------------------------- interações
const promptEl = document.getElementById('prompt');
let focus = null;
bar.interactables.push({ id: 'pool', pos: POOL_POS.clone().setY(0.8), radius: 2.3, label: 'E — jogar sinuca', box: { hx: 1.35, hz: 0.78 } });

function findFocus() {
  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let best = null, bestScore = Infinity;
  for (const it of bar.interactables) {
    let tx = it.pos.x, tz = it.pos.z;
    if (it.box) { // distância até a borda da mesa
      tx = Math.max(it.pos.x - it.box.hx, Math.min(it.pos.x + it.box.hx, player.pos.x));
      tz = Math.max(it.pos.z - it.box.hz, Math.min(it.pos.z + it.box.hz, player.pos.z));
    } else if (it.along) {
      tx = Math.max(it.pos.x - it.along.half, Math.min(it.pos.x + it.along.half, player.pos.x));
    }
    const dx = tx - player.pos.x, dz = tz - player.pos.z;
    const d = Math.hypot(dx, dz);
    const lim = it.box ? 1.5 : it.along ? 1.3 : it.radius;
    if (d > lim) continue;
    const dot = d > 0.01 ? (dx * fwd.x + dz * fwd.z) / d : 1;
    if (dot < 0.35) continue;
    const s = d - dot;
    if (s < bestScore) { bestScore = s; best = it; }
  }
  return best;
}

let beerCount = 0;
function interact() {
  if (state !== 'walk' || !focus) return;
  SND.play('click', 0.6);
  if (focus.id === 'pool') startMinigame('pool');
  else if (focus.id === 'truco') startMinigame('truco');
  else if (focus.id === 'jukebox') {
    const on = SND.toggleJukebox();
    focus.playing = on;
    focus.label = on ? 'E — desligar a jukebox' : 'E — ligar a jukebox';
    toast(on ? '♪ Tocando: "Bossa do Resentec"' : 'Jukebox desligada');
  } else if (focus.id === 'bar') {
    beerCount++;
    const lines = ['Seu Zé: "Saindo uma gelada!" 🍺', 'Seu Zé: "Mais uma? Tá bom…" 🍺', 'Seu Zé: "Essa é por conta da casa." 🍺', 'Seu Zé: "Vai com calma aí, campeão." 🍺'];
    toast(lines[Math.min(lines.length - 1, beerCount - 1)]);
    SND.play('ok', 0.4);
  }
}

// ---------------------------------------------------------------- minigames
let pool, truco;
function startMinigame(which) {
  state = which;
  document.exitPointerLock && document.exitPointerLock();
  document.getElementById('walk-hud').classList.add('hidden');
  document.getElementById('touch-ui').classList.add('hidden');
  rig.reset();
  for (const k in keys) keys[k] = false;
  if (which === 'pool') pool.enter(); else truco.enter();
}
function endMinigame() {
  state = 'leaving';
  leaveT = 0;
  leaveFrom.pos.copy(camera.position);
  leaveFrom.quat.copy(camera.quaternion);
  // fica de frente pra mesa que acabou de largar
  rig.reset();
}
pool = createPool({ scene, camera, dom, rig, origin: POOL_POS, onExit: endMinigame, toast });
truco = createTruco({ scene, camera, dom, rig, bar, onExit: endMinigame, toast });

// ---------------------------------------------------------------- input
document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyE') interact();
  if (e.code === 'Escape') {
    if (state === 'pool' && pool.active) pool.exit();
    else if (state === 'truco' && truco.active) truco.exit();
  }
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });

dom.addEventListener('click', () => {
  if (state === 'walk' && !isTouch && document.pointerLockElement !== dom) dom.requestPointerLock && dom.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === dom;
  document.getElementById('pause-hint').classList.toggle('hidden', locked || state !== 'walk' || isTouch);
});
document.addEventListener('mousemove', (e) => {
  if (state !== 'walk' || document.pointerLockElement !== dom) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
});

// toque: joystick à esquerda, arrastar o resto da tela pra olhar
const touchMove = { x: 0, y: 0 };
if (isTouch) {
  const joy = document.getElementById('joy'), knob = document.getElementById('joy-knob');
  let joyId = null, lookId = null, lx = 0, ly = 0;
  joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyId) return;
    const r = joy.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    touchMove.x = x; touchMove.y = y;
    knob.style.left = (40 + x * 40) + 'px'; knob.style.top = (40 + y * 40) + 'px';
  });
  const endJoy = (e) => { if (e.pointerId !== joyId) return; joyId = null; touchMove.x = touchMove.y = 0; knob.style.left = knob.style.top = '40px'; };
  joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
  dom.addEventListener('pointerdown', (e) => { if (state === 'walk') { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; } });
  dom.addEventListener('pointermove', (e) => {
    if (state !== 'walk' || e.pointerId !== lookId) return;
    player.yaw -= (e.clientX - lx) * 0.005; player.pitch -= (e.clientY - ly) * 0.005;
    player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
    lx = e.clientX; ly = e.clientY;
  });
  dom.addEventListener('pointerup', (e) => { if (e.pointerId === lookId) lookId = null; });
  document.getElementById('touch-act').addEventListener('click', () => interact());
}

// ---------------------------------------------------------------- tela inicial
document.getElementById('btn-enter').addEventListener('click', () => {
  SND.initAudio();
  document.getElementById('intro').classList.add('hidden');
  document.getElementById('walk-hud').classList.remove('hidden');
  if (isTouch) document.getElementById('touch-ui').classList.remove('hidden');
  state = 'walk';
  if (!isTouch && dom.requestPointerLock) dom.requestPointerLock();
  toast('Bem-vindo ao Resentec! Sinuca à esquerda, truco à direita.', 3500);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let t = 0;
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  t += dt;
  for (const u of bar.updaters) u(t);

  if (state === 'intro') {
    // câmera passeando devagar
    const a = t * 0.08;
    camera.position.set(Math.sin(a) * 3.2, 1.9, 2.4 + Math.cos(a) * 1.4);
    camera.lookAt(Math.sin(a + 1.2) * 2, 1.2, -2);
  } else if (state === 'walk') {
    let f = 0, s = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyD || keys.ArrowRight) s += 1;
    if (keys.KeyA || keys.ArrowLeft) s -= 1;
    f -= touchMove.y; s += touchMove.x;
    const len = Math.hypot(f, s);
    if (len > 0.05) {
      if (len > 1) { f /= len; s /= len; }
      const speed = (keys.ShiftLeft || keys.ShiftRight ? 3.6 : 2.1) * dt;
      const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      player.pos.x += (-sin * f + cos * s) * speed;
      player.pos.z += (-cos * f - sin * s) * speed;
      player.bob += dt * (keys.ShiftLeft ? 13 : 9);
    }
    collide(player.pos);
    walkCamera();
    focus = findFocus();
    promptEl.classList.toggle('hidden', !focus);
    if (focus) promptEl.textContent = isTouch ? focus.label.replace(/^E — /, '') : focus.label;
  } else if (state === 'pool') {
    pool.update(dt);
  } else if (state === 'truco') {
    truco.update(dt);
  } else if (state === 'leaving') {
    leaveT += dt / 0.7;
    const k = Math.min(1, leaveT);
    const e = k * k * (3 - 2 * k);
    const goalPos = new THREE.Vector3(player.pos.x, EYE, player.pos.z);
    const goalQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    camera.position.lerpVectors(leaveFrom.pos, goalPos, e);
    camera.quaternion.slerpQuaternions(leaveFrom.quat, goalQ, e);
    if (k >= 1) {
      state = 'walk';
      walkCamera();
      document.getElementById('walk-hud').classList.remove('hidden');
      if (isTouch) document.getElementById('touch-ui').classList.remove('hidden');
      document.getElementById('pause-hint').classList.toggle('hidden', isTouch);
    }
  }
  // animações que continuam fora do minigame (bolas caindo, cartas voando)
  if (state !== 'pool') pool.update(dt);
  if (state !== 'truco') truco.update(dt);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

// atalho pra testes: ?go=pool | ?go=truco
const go = new URLSearchParams(location.search).get('go');
if (go === 'pool' || go === 'truco') {
  document.getElementById('intro').classList.add('hidden');
  state = 'walk';
  player.pos.set(go === 'pool' ? POOL_POS.x : 4.3, 0, go === 'pool' ? POOL_POS.z + 1.6 : 2.8);
  walkCamera();
  startMinigame(go);
}
window.__resentec = { scene, camera, player, get state() { return state; }, pool: () => pool, truco: () => truco };
