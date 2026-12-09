// Damas 3D (regra brasileira): você de brancas contra a Dona Cida.
import * as THREE from 'three';
import * as DE from './checkers-engine.js';
import { makeTweens, makePicker, gameHud, endPanel, buildBoard } from './common.js';
import * as SND from '../audio.js';

const MAT = {
  w: new THREE.MeshStandardMaterial({ color: '#f1e4c6', roughness: 0.35 }),
  b: new THREE.MeshStandardMaterial({ color: '#7a1420', roughness: 0.35 }),
  crown: new THREE.MeshStandardMaterial({ color: '#e0b000', metalness: 0.8, roughness: 0.3 })
};

export function createCheckers({ scene, camera, dom, rig, pos, topY, opponent, onExit, toast, wallet }) {
  const board = buildBoard(pos, topY, 0.48);
  scene.add(board.group);
  const tw = makeTweens();
  const pick = makePicker(camera, dom);
  const hud = gameHud();
  const NAME = opponent.name;
  const r = board.sq * 0.4, h = board.sq * 0.16;
  const geo = new THREE.CylinderGeometry(r, r, h, 28);
  const ringGeo = new THREE.TorusGeometry(r * 0.72, r * 0.08, 6, 24);
  const crownGeo = new THREE.CylinderGeometry(r * 0.35, r * 0.45, h * 0.9, 8);

  let s = DE.initialState();
  let active = false, busy = false, over = false, sel = -1, lastMove = null;
  let meshes = new Array(64).fill(null);

  function pieceMesh(p) {
    const g = new THREE.Group();
    const side = DE.sideOf(p);
    const levels = DE.isKing(p) ? 2 : 1;
    for (let l = 0; l < levels; l++) {
      const m = new THREE.Mesh(geo, MAT[side]); m.position.y = h / 2 + l * h; m.castShadow = true; g.add(m);
      const ring = new THREE.Mesh(ringGeo, MAT[side]); ring.rotation.x = Math.PI / 2; ring.position.y = h + l * h + 0.0005; g.add(ring);
    }
    if (levels === 2) { const c = new THREE.Mesh(crownGeo, MAT.crown); c.position.y = 2 * h + h * 0.45; g.add(c); }
    return g;
  }
  function sync() {
    for (const m of meshes) if (m) scene.remove(m);
    meshes = s.b.map((p, i) => {
      if (!p) return null;
      const m = pieceMesh(p); m.position.copy(board.pos(i)); scene.add(m); return m;
    });
  }
  function marks() {
    board.clearMarks();
    if (lastMove) { board.addMark(lastMove.from, 'last', scene); board.addMark(lastMove.path[lastMove.path.length - 1], 'last', scene); }
    if (sel >= 0) {
      board.addMark(sel, 'sel', scene);
      for (const m of DE.legalMoves(s)) if (m.from === sel) board.addMark(m.path[m.path.length - 1], 'dot', scene);
    }
  }
  function count(side) { return s.b.filter(p => p && DE.sideOf(p) === side).length; }
  function status() {
    hud.score(`Você <b>${count('w')}</b> peças × <b>${count('b')}</b> ${NAME}`);
    const w = DE.winner(s);
    if (w) {
      over = true;
      const win = w === 'w';
      const title = w === 'empate' ? 'Empate!' : win ? 'Você ganhou nas damas! 🏁' : `${NAME} ganhou…`;
      if (win && wallet) wallet.add(30, 'vitória nas damas');
      hud.msg(title);
      SND.play(win ? 'ok' : 'err');
      setTimeout(() => endPanel(title, win ? `${NAME}: "Ah, menino, você me pegou!"` : `${NAME}: "Quer outra? Eu deixo você começar."`, newGame, exit), 1200);
      return true;
    }
    if (s.turn === 'w') {
      const caps = DE.legalMoves(s).some(m => m.captured.length);
      hud.msg(caps ? 'Sua vez — captura obrigatória!' : 'Sua vez (brancas)');
    } else hud.msg(`${NAME} está pensando…`);
    return false;
  }

  async function animate(m) {
    const mesh = meshes[m.from];
    let prev = m.from;
    for (let k = 0; k < m.path.length; k++) {
      const to = m.path[k];
      const jump = m.captured.length > 0;
      await tw.to(mesh, board.pos(to), null, jump ? 0.3 : 0.25, 0, jump ? 0.04 : 0.01);
      // a peça comida nessa perna sai da mesa (damas são mais leves que as peças do xadrez: tom um tico mais alto)
      const c = m.captured[k];
      if (c !== undefined) { SND.pieceCapture(1.08); SND.pieceTray(0.3); }
      else SND.pieceMove(1.08);
      if (c !== undefined && meshes[c]) {
        const cm = meshes[c];
        const side = DE.sideOf(s.b[c]) === 'b' ? 1 : -1;
        tw.to(cm, new THREE.Vector3(pos.x + side * 0.31, topY, pos.z + side * (0.2 - Math.random() * 0.4)), null, 0.35, 0, 0.05);
      }
      prev = to;
    }
    s = DE.makeMove(s, m);
    lastMove = m;
    sync();
    marks();
  }

  async function playerMove(m) {
    busy = true; sel = -1; marks();
    await animate(m);
    if (status()) { busy = false; return; }
    setTimeout(aiMove, 350);
  }
  async function aiMove() {
    if (!active || over) return;
    const m = DE.bestMove(s, 6);
    if (!m) { status(); busy = false; return; }
    await animate(m);
    status();
    busy = false;
  }

  dom.addEventListener('pointerdown', (e) => {
    if (!active || busy || over || e.button !== 0 || s.turn !== 'w') return;
    const p = pick.plane(e, board.surf);
    if (!p) return;
    const i = board.square(p);
    if (i < 0) return;
    const legal = DE.legalMoves(s);
    if (s.b[i] && DE.sideOf(s.b[i]) === 'w') {
      if (!legal.some(m => m.from === i)) { toast(legal.some(m => m.captured.length) ? 'Captura obrigatória: tem peça que precisa comer!' : 'Essa peça não tem jogada.'); return; }
      sel = i; marks(); SND.pieceLift(); return;
    }
    if (sel >= 0) {
      const m = legal.find(mm => mm.from === sel && mm.path[mm.path.length - 1] === i);
      if (m) playerMove(m); else { sel = -1; marks(); }
    }
  });

  function newGame() {
    s = DE.initialState(); over = false; busy = false; sel = -1; lastMove = null;
    tw.clear(); sync(); marks(); status();
    SND.boardSetup();
  }
  function enter() {
    active = true;
    hud.show(`Damas — ${NAME}`, 'Clique na peça e na casa de destino · captura obrigatória pela maioria · dama voa · <kbd>Esc</kbd> sair');
    hud.onNew(newGame); hud.onExit(exit);
    status(); marks();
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
