// Xadrez 3D: você de brancas contra o Seu Abílio.
import * as THREE from 'three';
import * as CE from './chess-engine.js';
import { makeTweens, makePicker, gameHud, endPanel, buildBoard } from './common.js';
import * as SND from '../audio.js';

const PROFILES = {
  p: [[0, 0], [0.4, 0], [0.4, 0.08], [0.3, 0.14], [0.16, 0.3], [0.13, 0.5], [0.2, 0.55], [0.12, 0.6]],
  r: [[0, 0], [0.42, 0], [0.42, 0.08], [0.32, 0.16], [0.26, 0.6], [0.34, 0.66], [0.34, 0.82], [0, 0.82]],
  n: [[0, 0], [0.42, 0], [0.42, 0.08], [0.32, 0.16], [0.24, 0.4], [0, 0.4]],
  b: [[0, 0], [0.4, 0], [0.4, 0.08], [0.3, 0.16], [0.17, 0.55], [0.24, 0.62], [0.15, 0.66]],
  q: [[0, 0], [0.44, 0], [0.44, 0.08], [0.33, 0.16], [0.18, 0.7], [0.3, 0.78], [0.22, 0.86], [0.3, 0.95], [0, 0.95]],
  k: [[0, 0], [0.44, 0], [0.44, 0.08], [0.33, 0.16], [0.19, 0.74], [0.32, 0.82], [0.26, 0.92], [0, 0.92]]
};
const geoCache = {};
function pieceGeos(t) {
  if (geoCache[t]) return geoCache[t];
  const geos = [new THREE.LatheGeometry(PROFILES[t].map(([r, h]) => new THREE.Vector2(r, h)), 24)];
  if (t === 'p') { const s = new THREE.SphereGeometry(0.17, 16, 12); s.translate(0, 0.7, 0); geos.push(s); }
  if (t === 'b') { const s = new THREE.SphereGeometry(0.17, 16, 12); s.scale(1, 1.35, 1); s.translate(0, 0.8, 0); geos.push(s); const tip = new THREE.SphereGeometry(0.06, 8, 6); tip.translate(0, 1.04, 0); geos.push(tip); }
  if (t === 'n') { const h = new THREE.BoxGeometry(0.22, 0.5, 0.42); h.rotateX(-0.35); h.translate(0, 0.62, 0.05); geos.push(h); const m = new THREE.BoxGeometry(0.2, 0.18, 0.3); m.translate(0, 0.74, 0.28); geos.push(m); const e1 = new THREE.ConeGeometry(0.06, 0.15, 6); e1.translate(0.06, 0.92, -0.05); geos.push(e1); const e2 = e1.clone(); e2.translate(-0.12, 0, 0); geos.push(e2); }
  if (t === 'q') for (let i = 0; i < 8; i++) { const s = new THREE.SphereGeometry(0.06, 8, 6); s.translate(Math.cos(i / 8 * Math.PI * 2) * 0.27, 0.98, Math.sin(i / 8 * Math.PI * 2) * 0.27); geos.push(s); }
  if (t === 'k') { const a = new THREE.BoxGeometry(0.08, 0.3, 0.08); a.translate(0, 1.07, 0); const b = new THREE.BoxGeometry(0.24, 0.08, 0.08); b.translate(0, 1.1, 0); geos.push(a, b); }
  if (t === 'r') for (let i = 0; i < 4; i++) { const bx = new THREE.BoxGeometry(0.12, 0.12, 0.12); bx.translate(Math.cos(i / 4 * Math.PI * 2 + 0.78) * 0.24, 0.88, Math.sin(i / 4 * Math.PI * 2 + 0.78) * 0.24); geos.push(bx); }
  return (geoCache[t] = geos);
}
const MAT = {
  w: new THREE.MeshStandardMaterial({ color: '#f2e6cc', roughness: 0.35 }),
  b: new THREE.MeshStandardMaterial({ color: '#2a1d16', roughness: 0.3, metalness: 0.1 })
};
function pieceMesh(p, scale) {
  const g = new THREE.Group();
  const mat = MAT[CE.colorOf(p)];
  for (const geo of pieceGeos(p.toLowerCase())) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); }
  g.scale.setScalar(scale);
  if (CE.colorOf(p) === 'b') g.rotation.y = Math.PI; // cavalo preto olhando pro outro lado
  return g;
}

export function createChess({ scene, camera, dom, rig, pos, topY, opponent, onExit, toast, wallet }) {
  const board = buildBoard(pos, topY, 0.48);
  scene.add(board.group);
  const tw = makeTweens();
  const pick = makePicker(camera, dom);
  const hud = gameHud();
  let s = CE.initialState();
  let active = false, busy = false, sel = -1, over = false, last = null;
  let meshes = new Array(64).fill(null);
  const scale = board.sq * 0.95;
  const NAME = opponent.name;

  let captured = [], graveMeshes = [];
  // peças comidas ficam do lado do tabuleiro: as pretas à direita (suas), as brancas à esquerda
  function gravePos(p, n) {
    const side = CE.colorOf(p) === 'b' ? 1 : -1;
    return new THREE.Vector3(pos.x + side * (0.3 + (n % 2) * 0.035), board.surf - 0.012, pos.z + side * (0.2 - Math.floor(n / 2) * 0.045));
  }
  function sync() {
    for (const m of meshes) if (m) scene.remove(m);
    for (const m of graveMeshes) scene.remove(m);
    meshes = s.b.map((p, i) => {
      if (!p) return null;
      const m = pieceMesh(p, scale);
      m.position.copy(board.pos(i));
      scene.add(m);
      return m;
    });
    const cnt = { w: 0, b: 0 };
    graveMeshes = captured.map(p => {
      const m = pieceMesh(p, scale * 0.8);
      m.position.copy(gravePos(p, cnt[CE.colorOf(p)]++));
      scene.add(m);
      return m;
    });
  }
  function marks() {
    board.clearMarks();
    if (last) { board.addMark(last.from, 'last', scene); board.addMark(last.to, 'last', scene); }
    if (sel >= 0) {
      board.addMark(sel, 'sel', scene);
      for (const m of CE.legalMoves(s)) if (m.from === sel) board.addMark(m.to, 'dot', scene);
    }
  }
  function status() {
    const st = CE.gameStatus(s);
    if (st) {
      over = true;
      let title, text, win = false;
      if (st === 'mate') { win = s.turn === 'b'; title = win ? 'Xeque-mate! Você ganhou ♛' : 'Xeque-mate… o Seu Abílio ganhou'; }
      else { title = 'Empate'; }
      text = st === 'mate' ? (win ? `${NAME}: "Muito bem, rapaz. Muito bem."` : `${NAME}: "Volte quando quiser revanche."`) :
        st === 'afogado' ? 'Rei afogado.' : st === 'empate50' ? 'Regra dos 50 lances.' : 'Material insuficiente.';
      if (win && wallet) wallet.add(40, 'vitória no xadrez');
      hud.msg(title);
      SND.play(win ? 'ok' : 'err');
      setTimeout(() => endPanel(title, text, newGame, exit), 1200);
      return true;
    }
    hud.msg(CE.inCheck(s) ? (s.turn === 'w' ? 'Xeque! Proteja o rei' : `Xeque no ${NAME}!`) : (s.turn === 'w' ? 'Sua vez (brancas)' : `${NAME} está pensando…`));
    return false;
  }

  async function animateMove(m) {
    const mesh = meshes[m.from];
    const cap = m.enPassant ? m.to + (s.turn === 'w' ? 8 : -8) : (m.capture ? m.to : -1);
    if (cap >= 0 && meshes[cap]) {
      captured.push(s.b[cap]);
      tw.to(meshes[cap], gravePos(s.b[cap], captured.filter(c => CE.colorOf(c) === CE.colorOf(s.b[cap])).length - 1), null, 0.4, 0.15, 0.05);
    }
    const ps = [tw.to(mesh, board.pos(m.to), null, m.piece.toLowerCase() === 'n' ? 0.45 : 0.35, 0, m.piece.toLowerCase() === 'n' ? 0.06 : 0.015)];
    if (m.castle) {
      const row = s.turn === 'w' ? 7 : 0;
      const [rf, rt] = m.castle === 'K' ? [row * 8 + 7, row * 8 + 5] : [row * 8, row * 8 + 3];
      ps.push(tw.to(meshes[rf], board.pos(rt), null, 0.35, 0.1, 0.03));
    }
    await Promise.all(ps);
    if (cap >= 0) SND.pieceCapture();
    else SND.pieceMove();
    if (m.castle) SND.pieceMove(1.04, 0.09); // a torre pousa logo depois do rei
    s = CE.makeMove(s, m);
    last = m;
    sync();
  }

  async function playerMove(m) {
    busy = true; sel = -1; marks();
    await animateMove(m);
    marks();
    if (status()) { busy = false; return; }
    setTimeout(aiMove, 350);
  }
  async function aiMove() {
    if (!active || over) return;
    const m = CE.bestMove(s, 3);
    if (!m) { status(); busy = false; return; }
    await animateMove(m);
    marks();
    status();
    busy = false;
    opponent.person && opponent.person.lookAt(null);
  }

  function onDown(e) {
    if (!active || busy || over || e.button !== 0 || s.turn !== 'w') return;
    const p = pick.plane(e, board.surf);
    if (!p) return;
    const i = board.square(p);
    if (i < 0) return;
    if (s.b[i] && CE.colorOf(s.b[i]) === 'w') { sel = i; marks(); SND.pieceLift(); return; }
    if (sel >= 0) {
      const m = CE.legalMoves(s).find(mm => mm.from === sel && mm.to === i);
      if (m) playerMove(m);
      else { sel = -1; marks(); }
    }
  }
  dom.addEventListener('pointerdown', onDown);

  function newGame() {
    s = CE.initialState(); over = false; busy = false; sel = -1; last = null; captured = [];
    tw.clear(); sync(); marks();
    SND.boardSetup();
    hud.score(`Você <b>brancas</b> × <b>pretas</b> ${NAME}`);
    status();
  }
  function enter() {
    active = true;
    hud.show(`Xadrez — ${NAME}`, 'Clique numa peça e depois na casa de destino · <kbd>Esc</kbd> sair');
    hud.onNew(newGame); hud.onExit(exit);
    if (!meshes.some(Boolean)) newGame(); else { status(); marks(); }
  }
  function exit() {
    active = false; sel = -1; board.clearMarks();
    hud.hide();
    document.getElementById('end-panel').classList.add('hidden');
    onExit();
  }
  sync();
  const eye = new THREE.Vector3(pos.x, topY + 0.62, pos.z + 0.5), look = new THREE.Vector3(pos.x, topY, pos.z + 0.03);
  function update(dt) {
    tw.update(dt);
    if (!active) return;
    rig.goal(eye, look, 5 * dt);
  }
  return { enter, exit, update, get active() { return active; } };
}
