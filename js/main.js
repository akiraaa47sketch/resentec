// RESENTEC — o bar. Caminhada em primeira pessoa, mesas pra sentar, balcão com
// cardápio, TV, jukebox e os minigames (sinuca, truco, xadrez, damas, dominó, ping pong).
import * as THREE from 'three';
import { buildBar, ROOM, POOL_POS, TRUCO_POS, PING_POS, CHESS_POS, CHECKERS_POS, DOMINO_POS, GAME_TABLE_Y } from './bar.js';
import { createPool } from './pool.js';
import { createTruco } from './truco/game.js';
import { createChess } from './games/chess.js';
import { createCheckers } from './games/checkers.js';
import { createDomino } from './games/domino.js';
import { createPingPong } from './games/pingpong.js';
import { createBarMenu, CATALOG } from './barmenu.js';
import { createFx } from './fx.js';
import { createTV } from './tv.js';
import { createJukebox } from './jukebox.js';
import { wallet } from './wallet.js';
import * as SND from './audio.js';
import { loadAvatarBase, createAvatar } from './avatar.js';
import { loadPlayerLook, savePlayerLook } from './avatarOptions.js';
import { createCustomizer } from './customizer.js';
import { createToonPass } from './toon.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const dom = renderer.domElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#140c08');
scene.fog = new THREE.Fog('#1a100a', 14, 34);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.set(0, 1.65, 8.5);

{ const lm = document.getElementById('loading-msg'); if (lm) lm.textContent = 'chamando a galera…'; }
await loadAvatarBase();
const bar = buildBar(scene);

// reflexos: um mapa de ambiente tirado do próprio bar (cromados, vidro, verniz)
{
  const pm = new THREE.PMREMGenerator(renderer);
  scene.position.set(0, -1.6, -1.5); // tira a "foto" do meio do salão, na altura do olho
  scene.updateMatrixWorld(true);
  const env = pm.fromScene(scene, 0.03, 0.1, 40).texture;
  scene.position.set(0, 0, 0);
  scene.updateMatrixWorld(true);
  scene.environment = env;
  scene.environmentIntensity = 0.45;
  pm.dispose();
}
const $ = (id) => document.getElementById(id);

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
const toastEl = $('toast');
let toastTimer = null;
function toast(t, ms = 2600) {
  toastEl.textContent = t;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// ---------------------------------------------------------------- carteira
const moneyEl = $('money');
let moneyShown = false;
wallet.onChange((m, delta, why) => {
  moneyEl.textContent = `R$ ${m}`;
  if (delta && moneyShown) {
    moneyEl.classList.remove('up', 'down'); void moneyEl.offsetWidth;
    moneyEl.classList.add(delta > 0 ? 'up' : 'down');
  }
  if (delta > 0) toast(`+ R$ ${delta}${why ? ' — ' + why : ''} 💸`, 3200);
  moneyShown = true;
});

// ---------------------------------------------------------------- jogador
const player = { pos: new THREE.Vector3(0, 0, 8.5), yaw: 0, pitch: -0.05, bob: 0 };
const EYE = 1.62, RADIUS = 0.28;
const keys = {};
// 'intro' | 'walk' | 'seated' | 'menu' | 'panel' | 'custom' | 'leaving' | id de minigame
let state = 'intro';
let leaveT = 0;
const leaveFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
const isTouch = matchMedia('(pointer: coarse)').matches;
let seated = null;          // { seat, standPos, standYaw }
let afterOverlay = 'walk';  // pra onde volta quando fecha menu/painel

function walkCamera() {
  camera.rotation.order = 'YXZ';
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  thirdActive = thirdPerson && thirdCamera();
  if (thirdActive) return;
  const eye = seated ? seated.seat.eye : EYE + Math.sin(player.bob) * 0.025;
  camera.position.set(player.pos.x, eye, player.pos.z);
}
// 3ª pessoa: câmera atrás e um pouco à direita do boneco, sem sair da sala
let thirdPerson = false, thirdActive = false;
const camDist = 3.1;
function thirdCamera() {
  const pivot = new THREE.Vector3(player.pos.x, seated ? seated.seat.eye + 0.3 : 1.85, player.pos.z);
  const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  const right = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
  let d = camDist;
  const p = new THREE.Vector3();
  for (let i = 0; i < 12; i++) {
    p.copy(pivot).addScaledVector(fwd, -d).addScaledVector(right, 0.5 * d / camDist);
    if (p.x > ROOM.minX + 0.2 && p.x < ROOM.maxX - 0.2 && p.z > ROOM.minZ + 0.2 && p.z < ROOM.maxZ - 0.2 && p.y > 0.25 && p.y < ROOM.h - 0.15) break;
    d *= 0.82;
  }
  if (d < 1.3) return false; // sem espaço atrás (parede): fica em 1ª pessoa
  camera.position.copy(p);
  return true;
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
      else {
        const opts = [[b.minX - RADIUS - p.x, 0], [b.maxX + RADIUS - p.x, 0], [0, b.minZ - RADIUS - p.z], [0, b.maxZ + RADIUS - p.z]];
        opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
        p.x += opts[0][0]; p.z += opts[0][1];
      }
    }
  }
}

bar.colliders.push({ minX: POOL_POS.x - 1.35, maxX: POOL_POS.x + 1.35, minZ: POOL_POS.z - 0.78, maxZ: POOL_POS.z + 0.78 });

// ---------------------------------------------------------------- interações
const promptEl = $('prompt');
let focus = null;
bar.interactables.push({ id: 'pool', pos: POOL_POS.clone().setY(0.8), radius: 2.3, label: 'E — jogar sinuca com o Billy', box: { hx: 1.35, hz: 0.78 } });
const jukeboxIt = bar.interactables.find(i => i.id === 'jukebox');
if (jukeboxIt) jukeboxIt.label = 'E — jukebox (colocar música)';
const barIt = bar.interactables.find(i => i.id === 'bar');
if (barIt) barIt.label = 'E — cardápio do Seu Zé (bebidas e cigarro)';
const SEATED_OK = new Set(['bar', 'tv', 'jukebox']); // dá pra usar sentado

function findFocus() {
  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let best = null, bestScore = Infinity;
  for (const it of bar.interactables) {
    if (seated && !SEATED_OK.has(it.id)) continue;
    let tx = it.pos.x, tz = it.pos.z;
    if (it.box) {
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
    if (dot < (it.id === 'seat' ? 0.55 : 0.35)) continue;
    const s = d - dot + (it.id === 'seat' ? 0.35 : 0); // prefere a mesa à cadeira
    if (s < bestScore) { bestScore = s; best = it; }
  }
  return best;
}

function hideWalkUi() {
  document.exitPointerLock && document.exitPointerLock();
  $('walk-hud').classList.add('hidden');
  $('touch-ui').classList.add('hidden');
  $('hud-custom').classList.add('hidden'); $('hud-cam').classList.add('hidden');
  for (const k in keys) keys[k] = false;
}
function showWalkUi() {
  $('walk-hud').classList.remove('hidden');
  if (isTouch) $('touch-ui').classList.remove('hidden');
  $('hud-custom').classList.remove('hidden'); $('hud-cam').classList.remove('hidden');
  $('pause-hint').classList.toggle('hidden', isTouch || document.pointerLockElement === dom);
}

function interact() {
  if (state !== 'walk' && state !== 'seated') return;
  if (!focus) { if (seated) standUp(); return; }
  SND.play('click', 0.6);
  const id = focus.id;
  if (games[id]) startMinigame(id);
  else if (id === 'seat') sitDown(focus.seat);
  else if (id === 'bar') openOverlay('menu', () => barMenu.show());
  else if (id === 'tv') openOverlay('panel', () => tv.open((action) => { closeOverlay(); if (action === 'sofa') sitDown(sofaSeat()); }));
  else if (id === 'jukebox') openOverlay('panel', () => juke.open(() => closeOverlay()));
}

function openOverlay(kind, show) {
  afterOverlay = state;
  state = kind;
  hideWalkUi();
  show();
}
function closeOverlay() {
  if (state !== 'menu' && state !== 'panel') return;
  state = afterOverlay;
  showWalkUi();
  if (!isTouch && dom.requestPointerLock) { try { const r = dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* precisa de clique */ } }
}

// ---------------------------------------------------------------- sentar
function sofaSeat() { return bar.seats.find(s => Math.abs(s.eye - 1.12) < 1e-3) || bar.seats[0]; }
function sitDown(seat) {
  if (!seat) return;
  if (!seated) seated = { seat, standPos: player.pos.clone() };
  else seated.seat = seat;
  // levanta pra frente da cadeira (fora da colisão)
  const f = new THREE.Vector3(-Math.sin(seat.yaw), 0, -Math.cos(seat.yaw));
  seated.standPos.copy(seat.pos).addScaledVector(f, -0.62);
  player.pos.set(seat.pos.x, 0, seat.pos.z);
  player.yaw = seat.yaw; player.pitch = seat.pitch ?? -0.12;
  state = 'seated';
  me.setPose('sit', { seatY: Math.max(0.42, seat.eye - 0.68), table: null });
  me.group.position.set(seat.pos.x, 0, seat.pos.z);
  me.group.rotation.y = seat.yaw + Math.PI;
  toast(isTouch ? 'Sentou. Toque em E pra levantar.' : 'Sentou. E (sem nada na mira) ou Esc pra levantar · F fuma', 2600);
}
function standUp() {
  if (!seated) return;
  const back = seated.standPos.clone();
  // se atrás da cadeira tiver parede/móvel, tenta os lados
  const tries = [back];
  const f = new THREE.Vector3(-Math.sin(seated.seat.yaw), 0, -Math.cos(seated.seat.yaw));
  tries.push(seated.seat.pos.clone().add(new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(0.62)));
  tries.push(seated.seat.pos.clone().add(new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(0.62)));
  tries.push(seated.seat.pos.clone().addScaledVector(f, 0.75));
  let pick = tries[0];
  for (const p of tries) { const q = p.clone(); collide(q); if (q.distanceTo(p) < 0.05) { pick = q; break; } }
  player.pos.copy(pick);
  collide(player.pos);
  seated = null;
  state = 'walk';
  me.setPose('stand');
  meYaw = player.yaw + Math.PI;
}

// ---------------------------------------------------------------- minigames
const games = {};
function startMinigame(which) {
  if (seated) { player.pos.copy(seated.standPos); seated = null; me.setPose('stand'); }
  state = which;
  hideWalkUi();
  rig.reset();
  games[which].enter();
}
function endMinigame() {
  state = 'leaving';
  leaveT = 0;
  leaveFrom.pos.copy(camera.position);
  leaveFrom.quat.copy(camera.quaternion);
  rig.reset();
}
const common = { scene, camera, dom, rig, onExit: endMinigame, toast, wallet };
games.pool = createPool({ ...common, origin: POOL_POS });
games.truco = createTruco({ ...common, bar });
games.chess = createChess({ ...common, pos: CHESS_POS, topY: GAME_TABLE_Y, opponent: { name: 'Seu Abílio', person: bar.gameNpcs.chess } });
games.checkers = createCheckers({ ...common, pos: CHECKERS_POS, topY: GAME_TABLE_Y, opponent: { name: 'Dona Cida', person: bar.gameNpcs.checkers } });
games.domino = createDomino({ ...common, pos: DOMINO_POS, topY: GAME_TABLE_Y, opponent: { name: 'Tonhão', person: bar.gameNpcs.domino } });
games.pingpong = createPingPong({ ...common, pos: PING_POS, opponent: { name: 'Juninho', person: bar.gameNpcs.pingpong } });
// onde o jogador fica em pé quando larga cada jogo
const STAND = {
  pool: [POOL_POS.x, POOL_POS.z + 1.6, 0], truco: [TRUCO_POS.x - 2.3, TRUCO_POS.z + 1.8, 0.75],
  chess: [CHESS_POS.x, CHESS_POS.z + 1.25, 0], checkers: [CHECKERS_POS.x, CHECKERS_POS.z + 1.25, 0],
  domino: [DOMINO_POS.x, DOMINO_POS.z + 1.45, 0], pingpong: [PING_POS.x + 2.1, PING_POS.z, Math.PI / 2]
};

// ---------------------------------------------------------------- balcão, efeitos, TV, jukebox
const fx = createFx({
  scene, camera, renderer, toast,
  onBlackout() {
    if (state !== 'walk' && state !== 'seated') return;
    seated = null;
    const s = sofaSeat();
    player.pos.copy(s.pos);
    sitDown(s);
  }
});
const barMenu = createBarMenu({
  wallet,
  onBuy(it) {
    if (it.cigs) fx.addCigs(it.cigs, it.kind || 'cigarro');
    else fx.drink(it, MENU_CAT.get(it.id));
  },
  onClose: () => closeOverlay()
});
const MENU_CAT = new Map();
for (const c of CATALOG) for (const it of c.items) MENU_CAT.set(it.id, c.cat);
const tv = createTV({ tv: bar.tv, toast });
const juke = createJukebox({ jukebox: jukeboxIt, toast, getListener: () => player.pos });

// ---------------------------------------------------------------- seu personagem
let playerLook = loadPlayerLook();
const me = createAvatar(playerLook, { seated: false });
scene.add(me.group);
let meYaw = Math.PI;
const toon = createToonPass(renderer);
if (new URLSearchParams(location.search).has('noline')) toon.enabled = false;
const customizer = createCustomizer({ renderer, draw: (s, c) => toon.render(s, c) });
function openCustomizer() {
  if (state !== 'walk' && state !== 'seated' && state !== 'intro') return;
  const from = state;
  state = 'custom';
  hideWalkUi();
  $('intro').classList.add('hidden');
  $('hud-top').classList.add('hidden');
  customizer.show(playerLook, (L) => {
    playerLook = L;
    savePlayerLook(L);
    me.setLook(L);
    state = from;
    if (from === 'intro') { $('intro').classList.remove('hidden'); return; }
    $('hud-top').classList.remove('hidden');
    showWalkUi();
    if (!isTouch && dom.requestPointerLock) { try { const r = dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* precisa de clique */ } }
    toast(thirdPerson ? 'Visual novo!' : 'Visual novo! Aperta V pra se ver em 3ª pessoa.', 2600);
  });
}
function toggleThird() {
  if (state !== 'walk' && state !== 'seated') return;
  thirdPerson = !thirdPerson;
  if (!seated) meYaw = player.yaw + Math.PI;
  toast(thirdPerson ? 'Câmera em 3ª pessoa (V volta)' : 'Câmera em 1ª pessoa', 1500);
}
$('btn-custom').addEventListener('click', () => openCustomizer());
$('hud-custom').addEventListener('click', () => openCustomizer());
$('hud-cam').addEventListener('click', () => toggleThird());

// ---------------------------------------------------------------- input
document.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyF' && (state === 'walk' || state === 'seated')) fx.drag();
  if (e.code === 'KeyV') toggleThird();
  if (e.code === 'KeyO' && state !== 'custom') { toon.enabled = !toon.enabled; toast(toon.enabled ? 'Contorno de desenho: ligado (O)' : 'Contorno de desenho: desligado (O)', 1500); }
  if (e.code === 'KeyC' && (state === 'walk' || state === 'seated')) openCustomizer();
  if (e.code === 'Escape') {
    if (state === 'panel') { tv.close(); juke.close(); }
    else if (state === 'seated') standUp();
    else if (games[state] && games[state].active) games[state].exit();
  }
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });

dom.addEventListener('click', () => {
  if ((state === 'walk' || state === 'seated') && !isTouch && document.pointerLockElement !== dom) dom.requestPointerLock && dom.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === dom;
  $('pause-hint').classList.toggle('hidden', locked || (state !== 'walk' && state !== 'seated') || isTouch);
});
function look(dx, dy) {
  player.yaw -= dx; player.pitch -= dy;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
  if (seated) { // sentado: vira a cabeça, não o corpo inteiro
    let d = player.yaw - seated.seat.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    player.yaw = seated.seat.yaw + Math.max(-1.9, Math.min(1.9, d));
    player.pitch = Math.max(-1.0, Math.min(0.9, player.pitch));
  }
}
document.addEventListener('mousemove', (e) => {
  if ((state !== 'walk' && state !== 'seated') || document.pointerLockElement !== dom) return;
  look(e.movementX * 0.0022, e.movementY * 0.0022);
});

// toque: joystick à esquerda, arrastar o resto da tela pra olhar
const touchMove = { x: 0, y: 0 };
if (isTouch) {
  const joy = $('joy'), knob = $('joy-knob');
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
  dom.addEventListener('pointerdown', (e) => { if (state === 'walk' || state === 'seated') { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; } });
  dom.addEventListener('pointermove', (e) => {
    if ((state !== 'walk' && state !== 'seated') || e.pointerId !== lookId) return;
    look((e.clientX - lx) * 0.005, (e.clientY - ly) * 0.005);
    lx = e.clientX; ly = e.clientY;
  });
  dom.addEventListener('pointerup', (e) => { if (e.pointerId === lookId) lookId = null; });
  $('touch-act').addEventListener('click', () => interact());
  $('touch-smoke').addEventListener('click', () => fx.drag());
}

// ---------------------------------------------------------------- tela inicial
function enterBar() {
  SND.initAudio();
  $('intro').classList.add('hidden');
  $('hud-top').classList.remove('hidden');
  state = 'walk';
  showWalkUi();
  if (!isTouch && dom.requestPointerLock) dom.requestPointerLock();
}
$('btn-enter').addEventListener('click', () => {
  enterBar();
  toast((playerLook.name ? `Fala, ${playerLook.name}! ` : '') + 'Bem-vindo ao Resentec! Balcão no fundo, sinuca e TV à esquerda, truco e jukebox à direita, jogos de mesa e ping pong aqui na entrada.', 4500);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let t = 0;
const q0 = new THREE.Quaternion();
// resolução adaptativa: se o FPS cair, baixa a nitidez um pouco (e sobe de volta quando sobrar)
const maxRatio = Math.min(window.devicePixelRatio, 2);
let pxRatio = maxRatio, perfT = 0, perfN = 0;
function adaptResolution(rawDt) {
  perfT += rawDt; perfN++;
  if (perfT < 2) return;
  const fps = perfN / perfT;
  perfT = 0; perfN = 0;
  let next = pxRatio;
  if (fps < 40 && pxRatio > 0.6) next = Math.max(0.6, pxRatio * 0.85);
  else if (fps > 57 && pxRatio < maxRatio) next = Math.min(maxRatio, pxRatio * 1.1);
  if (Math.abs(next - pxRatio) > 0.01) { pxRatio = next; renderer.setPixelRatio(pxRatio); renderer.setSize(window.innerWidth, window.innerHeight); }
}
function frame() {
  const rawDt = clock.getDelta();
  adaptResolution(rawDt);
  const dt = Math.min(0.05, rawDt);
  t += dt;
  if (state === 'custom') { customizer.render(dt); requestAnimationFrame(frame); return; }
  for (const u of bar.updaters) u(t);
  fx.update(dt, t);

  if (state === 'intro') {
    const a = t * 0.07;
    camera.position.set(Math.sin(a) * 5.5, 2.1, 3.2 + Math.cos(a) * 3.2);
    camera.lookAt(Math.sin(a + 1.3) * 4, 1.1, 0.5);
  } else if (state === 'walk') {
    let f = 0, s = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyD || keys.ArrowRight) s += 1;
    if (keys.KeyA || keys.ArrowLeft) s -= 1;
    f -= touchMove.y; s += touchMove.x;
    const len = Math.hypot(f, s);
    const px0 = player.pos.x, pz0 = player.pos.z;
    if (len > 0.05) {
      if (len > 1) { f /= len; s /= len; }
      s += fx.drift(t);
      const speed = (keys.ShiftLeft || keys.ShiftRight ? 3.6 : 2.1) * dt;
      const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      player.pos.x += (-sin * f + cos * s) * speed;
      player.pos.z += (-cos * f - sin * s) * speed;
      player.bob += dt * (keys.ShiftLeft ? 13 : 9);
    }
    collide(player.pos);
    // boneco: anda pra onde está indo
    const mx = player.pos.x - px0, mz = player.pos.z - pz0;
    const sp = Math.hypot(mx, mz) / Math.max(1e-4, dt);
    if (sp > 0.2) {
      const goal = Math.atan2(mx, mz);
      let dy = goal - meYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      meYaw += dy * Math.min(1, dt * 10);
    }
    me.setWalk(sp > 0.2 ? sp : 0);
    me.group.position.set(player.pos.x, 0, player.pos.z);
    me.group.rotation.y = meYaw;
    walkCamera();
  } else if (state === 'seated') {
    walkCamera();
  } else if (state === 'menu' || state === 'panel') {
    walkCamera();
  } else if (state === 'leaving') {
    leaveT += dt / 0.7;
    const k = Math.min(1, leaveT);
    const e = k * k * (3 - 2 * k);
    walkCamera();
    const goalPos = camera.position.clone(), goalQ = camera.quaternion.clone();
    camera.position.lerpVectors(leaveFrom.pos, goalPos, e);
    camera.quaternion.slerpQuaternions(leaveFrom.quat, goalQ, e);
    if (k >= 1) { state = 'walk'; walkCamera(); showWalkUi(); }
  }
  if (state === 'walk' || state === 'seated') {
    focus = findFocus();
    const label = focus ? focus.label : seated ? 'E — levantar' : '';
    promptEl.classList.toggle('hidden', !label);
    if (label) promptEl.textContent = isTouch ? label.replace(/^E — /, '') : label;
  }
  // seu boneco: aparece na 3ª pessoa (e de enfeite na tela inicial)
  if (state === 'intro') { me.group.position.set(player.pos.x, 0, player.pos.z - 0.6); me.group.rotation.y = Math.PI; me.setWalk(0); }
  me.group.visible = state === 'intro' || (thirdActive && (state === 'walk' || state === 'seated' || state === 'menu' || state === 'panel'));
  fx.setViewVisible(!(thirdActive && me.group.visible));
  if (me.group.visible) me.update(t);
  // minigames (os inativos continuam animando: bolas caindo, cartas voando)
  for (const id in games) games[id].update(dt);

  q0.copy(camera.quaternion);
  fx.applyCamera(t);
  toon.render(scene, camera);
  fx.postRender(t);
  camera.quaternion.copy(q0);
  requestAnimationFrame(frame);
}

// ao entrar num jogo, já deixa marcado onde o jogador fica de pé quando sair
for (const id in games) {
  const g = games[id];
  const origEnter = g.enter;
  g.enter = function () {
    const st = STAND[id];
    if (st) { player.pos.set(st[0], 0, st[1]); player.yaw = st[2]; player.pitch = -0.15; }
    return origEnter.apply(this, arguments);
  };
}
frame();
{ const lm = document.getElementById('loading-msg'); if (lm) lm.textContent = ''; }

// ---------------------------------------------------------------- atalhos pra teste
// ?go=pool|truco|chess|checkers|domino|pingpong|menu|tv|jukebox|sofa|walk  &drunk=N  &x=..&z=..&yaw=..
const qs = new URLSearchParams(location.search);
const go = qs.get('go');
if (go) {
  $('intro').classList.add('hidden');
  $('hud-top').classList.remove('hidden');
  state = 'walk';
  showWalkUi();
  if (qs.has('x')) player.pos.set(Number(qs.get('x')), 0, Number(qs.get('z') || 0));
  if (qs.has('yaw')) player.yaw = Number(qs.get('yaw'));
  if (qs.has('pitch')) player.pitch = Number(qs.get('pitch'));
  walkCamera();
  if (games[go]) startMinigame(go);
  else if (go === 'menu') openOverlay('menu', () => barMenu.show());
  else if (go === 'tv') openOverlay('panel', () => tv.open(() => closeOverlay()));
  else if (go === 'jukebox') openOverlay('panel', () => juke.open(() => closeOverlay()));
  else if (go === 'sofa') sitDown(sofaSeat());
  else if (go === 'custom') openCustomizer();
  if (qs.has('third')) { thirdPerson = true; walkCamera(); }
}
if (qs.has('drunk')) fx.drink({ name: 'Teste', teor: Number(qs.get('drunk')) }, 'DOSES');
if (qs.has('cigs')) fx.addCigs(Number(qs.get('cigs')));
window.__resentec = { scene, camera, player, fx, wallet, games, interact, sitDown, standUp, me, openCustomizer, toggleThird, get state() { return state; }, get focus() { return focus; }, pool: () => games.pool, truco: () => games.truco };
