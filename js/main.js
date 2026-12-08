// RESENTEC — o bar. Caminhada em primeira pessoa, mesas pra sentar, balcão com
// cardápio, TV, jukebox e os minigames (sinuca, truco, xadrez, damas, dominó, ping pong).
import * as THREE from 'three';
import { buildBar, ROOM, KITCHEN, DOOR, inside, POOL_POS, TRUCO_POS, PING_POS, CHESS_POS, CHECKERS_POS, DOMINO_POS, GAME_TABLE_Y } from './bar.js';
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
import { createEmotes } from './emotes.js';
import { EXPRESSION_LABELS } from './avatarFace.js';
import { createToonPass } from './toon.js';
import { createGraphics } from './graphics.js';
import { createInventory } from './inventory.js';
import { fromMenu } from './items.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const dom = renderer.domElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#120a06');
scene.fog = new THREE.Fog('#1c1009', 11, 30); // um pouco de "fumaça" quente no fundo do salão

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.set(0, 1.65, 8.5);

{ const lm = document.getElementById('loading-msg'); if (lm) lm.textContent = 'chamando a galera…'; }
await loadAvatarBase();
const bar = buildBar(scene);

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
    const ceil = p.z < ROOM.minZ ? KITCHEN.h : ROOM.h;
    if (inside(p.x, p.z, 0.2) && p.y > 0.25 && p.y < ceil - 0.15) break;
    d *= 0.82;
  }
  if (d < 1.3) return false; // sem espaço atrás (parede): fica em 1ª pessoa
  camera.position.copy(p);
  return true;
}

// piso: tábua no salão; piso frio na cozinha e no xadrez em frente ao balcão
let stepPhase = 0;
function floorAt(p) {
  if (p.z < ROOM.minZ) return 'tile';
  if (Math.abs(p.x + 2.4) < 4.5 && Math.abs(p.z + 3.5) < 1.3) return 'tile';
  return 'wood';
}
function collide(p) {
  if (p.z < ROOM.minZ) { // na cozinha (ou passando pela porta)
    p.x = Math.max(KITCHEN.minX + RADIUS, Math.min(KITCHEN.maxX - RADIUS, p.x));
    p.z = Math.max(KITCHEN.minZ + RADIUS, p.z);
  } else {
    p.x = Math.max(ROOM.minX + RADIUS, Math.min(ROOM.maxX - RADIUS, p.x));
    p.z = Math.min(ROOM.maxZ - RADIUS, p.z);
    if (p.x < DOOR.x0 || p.x > DOOR.x1) p.z = Math.max(ROOM.minZ + RADIUS, p.z);
  }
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
  $('hud-custom').classList.add('hidden'); $('hud-cam').classList.add('hidden'); $('hud-emote').classList.add('hidden');
  for (const k in keys) keys[k] = false;
}
function showWalkUi() {
  $('walk-hud').classList.remove('hidden');
  if (isTouch) $('touch-ui').classList.remove('hidden');
  $('hud-custom').classList.remove('hidden'); $('hud-cam').classList.remove('hidden'); $('hud-emote').classList.remove('hidden');
  $('pause-hint').classList.toggle('hidden', isTouch || document.pointerLockElement === dom);
}

function interact(shift = false) {
  if (state !== 'walk' && state !== 'seated') return;
  // item largado na mira tem prioridade (pegar / despejar / servir)
  if (inv.target) { inv.interactWorld(inv.target, shift); return; }
  if (!focus) { if (seated) standUp(); return; }
  SND.play('click', 0.6);
  const id = focus.id;
  if (id === 'shelf' || id === 'fridge') { openOverlay('panel', () => inv.openPicker(id, () => closeOverlay())); return; }
  if (inv.station(id)) return;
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
  toast(isTouch ? 'Sentou. Toque em E pra levantar.' : 'Sentou. E (sem nada na mira) ou Esc pra levantar · F usa o item da mão', 2600);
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
let gfxReady = false;
const fx = createFx({
  scene, camera, renderer, toast,
  baseFov: () => (gfxReady ? gfx.settings.fov : 68),
  mood: (n, d) => me.setExpression(n, d),
  onBlackout() {
    if (state !== 'walk' && state !== 'seated') return;
    seated = null;
    const s = sofaSeat();
    player.pos.copy(s.pos);
    sitDown(s);
  }
});
// inventário: o que você compra ou pega na cozinha vai pra barra lá embaixo
const inv = createInventory({ scene, camera, fx, bar, toast, isInside: inside, mood: (n, d) => me.setExpression(n, d) });
const barMenu = createBarMenu({
  wallet,
  canBuy: (it) => inv.hasRoom(fromMenu(it, MENU_CAT.get(it.id))),
  onFull: () => toast('Inventário cheio! Larga alguma coisa (Q) antes de comprar.'),
  onBuy(it) {
    const item = fromMenu(it, MENU_CAT.get(it.id));
    inv.add(item);
    me.setExpression('feliz', 2.2);
    toast(it.cigs ? `${it.name} foi pro inventário. Seleciona e aperta F pra acender.` : `${it.name} foi pro inventário. Seleciona e aperta F pra beber aos golinhos.`, 2400);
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
// expressões: menu (X / 😀), retratinho no canto e a cara que muda com o porre
const emotes = createEmotes({
  getLook: () => me.look, getExpression: () => me.expression,
  onPick: (n) => { me.setExpression(n, n ? 10 : 0.05); if (n) toast(`Fazendo cara de ${EXPRESSION_LABELS[n].toLowerCase()} ${thirdActive ? '' : '(V pra se ver)'}`, 1600); }
});
function openEmotes() { if (state === 'walk' || state === 'seated') openOverlay('panel', () => emotes.open(() => closeOverlay())); }
let moodBase = null;
let meYaw = Math.PI;
const toon = createToonPass(renderer);
// gráficos (sombras, resolução, TV, luz, reflexos...): aplica o que estava salvo
const gfx = createGraphics({ renderer, scene, camera, bar, toon, tv, toast });
gfxReady = true;
function openGraphics() {
  if (state === 'custom' || gfx.isOpen) return;
  if (state === 'walk' || state === 'seated') openOverlay('panel', () => gfx.open(() => closeOverlay()));
  else gfx.open(() => {});
}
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
$('hud-gfx').addEventListener('click', () => openGraphics());
$('hud-emote').addEventListener('click', () => openEmotes());
$('hud-face').addEventListener('click', () => openEmotes());
$('btn-gfx').addEventListener('click', () => openGraphics());

// ---------------------------------------------------------------- input
document.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  keys[e.code] = true;
  if (e.repeat) return;
  const walking = state === 'walk' || state === 'seated';
  if (e.code === 'KeyE') interact(e.shiftKey);
  if (e.code === 'KeyF' && walking) inv.useDown();
  if (e.code === 'KeyQ' && walking) inv.drop();
  if (e.code === 'KeyT' && walking && fx.smoking) fx.drag();
  if (walking && /^Digit[1-8]$/.test(e.code)) inv.select(Number(e.code.slice(5)) - 1);
  if (e.code === 'KeyV') toggleThird();
  if (e.code === 'KeyO' && state !== 'custom') { const on = gfx.toggleOutline(); toast(on ? 'Contorno de desenho: ligado (O)' : 'Contorno de desenho: desligado (O)', 1500); }
  if (e.code === 'KeyG' && (state === 'walk' || state === 'seated' || state === 'intro')) openGraphics();
  if (e.code === 'KeyC' && (state === 'walk' || state === 'seated')) openCustomizer();
  if (e.code === 'KeyX') { if (emotes.isOpen) emotes.close(); else openEmotes(); }
  if (e.code === 'Escape') {
    if (gfx.isOpen) { gfx.close(); return; }
    if (state === 'panel') { tv.close(); juke.close(); inv.closePicker(); emotes.close(); }
    else if (state === 'seated') standUp();
    else if (games[state] && games[state].active) games[state].exit();
  }
});
document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyF') inv.useUp();
});
// clique (com o mouse preso) usa o item; rodinha troca
dom.addEventListener('mousedown', (e) => {
  if (e.button === 0 && (state === 'walk' || state === 'seated') && document.pointerLockElement === dom) inv.useDown();
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) inv.useUp(); });
document.addEventListener('wheel', (e) => {
  if ((state === 'walk' || state === 'seated') && Math.abs(e.deltaY) > 2) inv.scroll(e.deltaY);
}, { passive: true });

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
  $('touch-smoke').addEventListener('pointerdown', () => inv.useDown());
  $('touch-smoke').addEventListener('pointerup', () => inv.useUp());
  $('touch-smoke').addEventListener('pointercancel', () => inv.useUp());
  $('touch-drop').addEventListener('click', () => inv.drop());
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
  toast((playerLook.name ? `Fala, ${playerLook.name}! ` : '') + 'Bem-vindo ao Resentec! Balcão no fundo (a cozinha é pela porta vaivém), sinuca e TV à esquerda, truco e jukebox à direita, jogos de mesa e ping pong aqui na entrada.', 5000);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  gfx.onResize();
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let t = 0;
const q0 = new THREE.Quaternion();
function frame() {
  const rawDt = clock.getDelta();
  gfx.frame(rawDt);
  const dt = Math.min(0.05, rawDt);
  t += dt;
  if (state === 'custom') { customizer.render(dt); requestAnimationFrame(frame); return; }
  for (const u of bar.updaters) u(t);
  fx.update(dt, t);
  tv.update(dt);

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
      // um passo a cada meia volta do balanço da cabeça
      const ph = Math.floor(player.bob / Math.PI);
      if (ph !== stepPhase) { stepPhase = ph; SND.step(floorAt(player.pos), keys.ShiftLeft || keys.ShiftRight); }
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
  if (bar.kitchen.updateDoor(player.pos, dt)) SND.creak(0.35);
  // ambiente: burburinho do salão (abafado na cozinha) e a geladeira zumbindo
  if (state !== 'intro') SND.ambience(player.pos.z < ROOM.minZ - 0.3 ? 'kitchen' : 'bar', Math.hypot(player.pos.x - 9.75, player.pos.z + 9.98));
  inv.update(dt, t, { enabled: state === 'walk' || state === 'seated' });
  if (state === 'walk' || state === 'seated') {
    focus = findFocus();
    const tgt = inv.target;
    const label = tgt ? inv.labelFor(tgt, keys.ShiftLeft || keys.ShiftRight) : focus ? (inv.stationLabel(focus) || focus.label) : seated ? 'E — levantar' : '';
    promptEl.classList.toggle('hidden', !label);
    if (label) promptEl.textContent = isTouch ? label.replace(/^E — /, '') : label;
  }
  // seu boneco: aparece na 3ª pessoa (e de enfeite na tela inicial)
  if (state === 'intro') { me.group.position.set(player.pos.x, 0, player.pos.z - 0.6); me.group.rotation.y = Math.PI; me.setWalk(0); }
  me.group.visible = state === 'intro' || (thirdActive && (state === 'walk' || state === 'seated' || state === 'menu' || state === 'panel'));
  fx.setViewVisible(!(thirdActive && me.group.visible));
  // porre muda a cara de base: alegrinho → contente, muito louco → tonto
  const mb = fx.drunk > 7 ? 'tonto' : fx.drunk > 3.5 ? 'contente' : null;
  if (mb !== moodBase) { moodBase = mb; me.setExpression(mb); }
  me.tickExpression(t);
  emotes.update();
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
if (qs.has('drunk')) fx.addAlcohol(Number(qs.get('drunk')));
if (qs.has('cigs')) inv.addSmokes('cigarro', Number(qs.get('cigs')));
window.__resentec = { scene, camera, renderer, gfx, bar, player, fx, inv, wallet, games, interact, sitDown, standUp, me, openCustomizer, toggleThird, get state() { return state; }, get focus() { return focus; }, pool: () => games.pool, truco: () => games.truco };
