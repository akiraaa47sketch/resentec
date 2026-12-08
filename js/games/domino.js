// Dominó 3D: você contra o Tonhão, com compra, até 50 pontos.
import * as THREE from 'three';
import * as DM from './domino-engine.js';
import { makeTweens, makePicker, gameHud, endPanel } from './common.js';
import * as SND from '../audio.js';

const TW = 0.042, TH = 0.012, TL = 0.084;
const PIPS = {
  0: [], 1: [[0.5, 0.5]], 2: [[0.25, 0.25], [0.75, 0.75]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]], 5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.2], [0.75, 0.2], [0.25, 0.5], [0.75, 0.5], [0.25, 0.8], [0.75, 0.8]]
};
const texCache = {};
function faceTex(a, b) {
  const k = a + '-' + b;
  if (texCache[k]) return texCache[k];
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f2e4'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#1a1a1a'; g.fillRect(14, 126, 100, 4);
  g.fillStyle = '#c9a227'; g.beginPath(); g.arc(64, 128, 6, 0, Math.PI * 2); g.fill();
  for (const [v, oy] of [[a, 0], [b, 128]]) {
    g.fillStyle = '#141414';
    for (const [px, py] of PIPS[v]) { g.beginPath(); g.arc(14 + px * 100, oy + 12 + py * 104, 10, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (texCache[k] = t);
}
const geo = new THREE.BoxGeometry(TW, TH, TL);
const sideMat = new THREE.MeshStandardMaterial({ color: '#efe8d6', roughness: 0.4 });
const backMat = new THREE.MeshStandardMaterial({ color: '#1e2a44', roughness: 0.5 });
function tileMesh(t, ghost = false) {
  const top = new THREE.MeshStandardMaterial({ map: faceTex(t.a, t.b), roughness: 0.35, emissive: 0xffffff, emissiveMap: faceTex(t.a, t.b), emissiveIntensity: 0.15, transparent: ghost, opacity: ghost ? 0.55 : 1 });
  const m = new THREE.Mesh(geo, [sideMat, sideMat, top, backMat, sideMat, sideMat]);
  m.castShadow = !ghost;
  m.userData.tile = t;
  return m;
}
const qY = (yaw) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

export function createDomino({ scene, camera, dom, rig, pos, topY, opponent, onExit, toast, wallet }) {
  const tw = makeTweens();
  const pick = makePicker(camera, dom);
  const hud = gameHud();
  const NAME = opponent.name;
  let active = false, busy = false, s = null, score = [0, 0], over = false, nextStarter = null;
  const meshes = new Map();
  let ghosts = [];
  let waitPick = null;
  const Y = topY + TH / 2 + 0.001;
  const B = 0.36;

  function mesh(t) {
    let m = meshes.get(t.id);
    if (!m) { m = tileMesh(t); meshes.set(t.id, m); scene.add(m); m.position.set(pos.x + 0.42, Y, pos.z - 0.2); }
    return m;
  }
  function clearAll() { for (const m of meshes.values()) scene.remove(m); meshes.clear(); clearGhosts(); }
  function clearGhosts() { for (const g of ghosts) scene.remove(g); ghosts = []; }

  // layout da corrente em "cobrinha" a partir do centro
  function layout(chain) {
    const out = new Array(chain.length);
    const c0 = chain.findIndex(i => i.side === 'C');
    const place = (item, center, dir, innerFirst) => {
      const dbl = item.t.a === item.t.b;
      let yaw = Math.atan2(dir.x, dir.z);
      // ponta "a" fica no -z local: vira 180° se a ponta de dentro não for a
      const inner = innerFirst;
      if (!dbl && inner !== item.t.a) yaw += Math.PI;
      if (dbl) yaw += Math.PI / 2;
      return { p: new THREE.Vector3(pos.x + center.x, Y, pos.z + center.y), q: qY(yaw) };
    };
    const c = chain[c0];
    const cdbl = c.t.a === c.t.b;
    out[c0] = { p: new THREE.Vector3(pos.x, Y, pos.z), q: qY(cdbl ? 0 : (c.l === c.t.a ? Math.PI / 2 : -Math.PI / 2)) };
    for (const arm of [1, -1]) {
      let dir = new THREE.Vector2(arm, 0);
      const half = (cdbl ? TW : TL) / 2;
      let cur = new THREE.Vector2(arm * half, 0);
      const turn = (d) => arm === 1 ? new THREE.Vector2(d.y, -d.x) : new THREE.Vector2(-d.y, d.x);
      let i = c0 + arm;
      while (i >= 0 && i < chain.length) {
        const item = chain[i];
        const dbl = item.t.a === item.t.b;
        const len = dbl ? TW : TL;
        const end = cur.clone().addScaledVector(dir, len);
        if (Math.abs(end.x) > B || Math.abs(end.y) > B * 0.75) {
          const nd = turn(dir);
          cur = cur.clone().addScaledVector(dir, -TW / 2).addScaledVector(nd, TW / 2 + (dbl ? 0 : 0));
          dir = nd;
        }
        const center = cur.clone().addScaledVector(dir, len / 2);
        const inner = arm === 1 ? item.l : item.r;
        out[i] = place(item, center, new THREE.Vector3(dir.x, 0, dir.y), inner);
        cur.addScaledVector(dir, len);
        i += arm;
      }
    }
    return out;
  }
  function layoutChain() {
    const L = layout(s.chain);
    s.chain.forEach((it, i) => tw.to(mesh(it.t), L[i].p, L[i].q.clone().multiply(new THREE.Quaternion()), 0.35, 0, 0.02));
  }
  function layoutHands() {
    for (const p of [0, 1]) {
      const h = s.hands[p];
      h.forEach((t, i) => {
        const off = (i - (h.length - 1) / 2) * (TW + 0.01);
        const m = mesh(t);
        if (p === 0) {
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.55, 0, 0));
          tw.to(m, new THREE.Vector3(pos.x + off, topY + TL / 2 - 0.005, pos.z + 0.4), q, 0.3);
        } else {
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.3, Math.PI, 0, 'YXZ'));
          tw.to(m, new THREE.Vector3(pos.x - off, topY + TL / 2, pos.z - 0.42), q, 0.3);
        }
      });
    }
    // monte (deitado de costas)
    s.stock.forEach((t, i) => {
      const m = mesh(t);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));
      tw.to(m, new THREE.Vector3(pos.x + 0.43 + (i % 2) * (TW + 0.004), Y + Math.floor(i / 8) * TH, pos.z - 0.16 + (Math.floor(i / 2) % 4) * (TL + 0.004)), q, 0.3);
    });
  }

  function hudScore() { hud.score(`Você <b>${score[0]}</b> × <b>${score[1]}</b> ${NAME} <small>(até 50)</small>`); }

  function newMatch() { score = [0, 0]; over = false; nextStarter = null; newRound(); }
  function newRound() {
    clearAll();
    s = DM.newRound(nextStarter);
    hudScore();
    layoutHands();
    loop();
  }

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  async function loop() {
    busy = true;
    const round = s;
    await sleep(700);
    while (active && s === round && !s.over) {
      const p = s.turn;
      if (p === 1) {
        hud.msg(`Vez do ${NAME}…`);
        await sleep(900 + Math.random() * 700);
        if (s !== round || !active) return;
        let c = DM.botChoose(s, 1), drew = 0;
        while (!c && s.stock.length) { DM.draw(s, 1); drew++; c = DM.botChoose(s, 1); }
        if (drew) { toast(`${NAME} comprou ${drew} pedra${drew > 1 ? 's' : ''}`); layoutHands(); await sleep(500); }
        if (c) { DM.play(s, 1, c.t.id, c.side); SND.dominoClack(); }
        else { DM.pass(s, 1); toast(`${NAME} passou`); }
        layoutChain(); layoutHands();
      } else {
        let opts = DM.playable(s, 0), drew = 0;
        while (!opts.length && s.stock.length) { DM.draw(s, 0); drew++; opts = DM.playable(s, 0); }
        if (drew) { toast(`Você comprou ${drew} pedra${drew > 1 ? 's' : ''}`); layoutHands(); await sleep(600); }
        if (!opts.length) { DM.pass(s, 0); toast('Você passou (sem pedra que encaixe)'); await sleep(600); continue; }
        hud.msg(s.chain.length ? `Sua vez — pontas ${s.left} e ${s.right}` : 'Sua vez — você abre');
        busy = false;
        const choice = await new Promise(res => { waitPick = res; });
        waitPick = null;
        if (s !== round || !active) return;
        busy = true;
        DM.play(s, 0, choice.id, choice.side);
        SND.dominoClack();
        clearGhosts();
        layoutChain(); layoutHands();
      }
      await sleep(450);
    }
    if (!s.over || s !== round) return;
    const o = s.over;
    score[o.winner] += o.points;
    hudScore();
    nextStarter = o.winner;
    // mostra a mão do outro
    for (const t of s.hands[1]) { const m = mesh(t); tw.to(m, m.position.clone().setY(Y), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), 0.4); }
    const who = o.winner === 0 ? 'Você' : NAME;
    hud.msg(`${who} ${o.reason === 'bateu' ? 'bateu' : 'ganhou na trancada'}! +${o.points} pontos`);
    SND.play(o.winner === 0 ? 'ok' : 'err', 0.6);
    await sleep(2600);
    if (!active || s !== round) return;
    if (score[0] >= 50 || score[1] >= 50) {
      over = true;
      const win = score[0] >= 50;
      if (win && wallet) wallet.add(30, 'vitória no dominó');
      endPanel(win ? 'Você ganhou no dominó! 🁫' : `${NAME} ganhou o dominó`, `Placar: ${score[0]} x ${score[1]}`, newMatch, exit);
    } else newRound();
  }

  function sideTransform(t, side) {
    const sim = { ...s, chain: s.chain.slice(), hands: [s.hands[0].slice(), s.hands[1].slice()] };
    DM.play(sim, 0, t.id, side);
    const L = layout(sim.chain);
    const i = side === 'L' ? 0 : sim.chain.length - 1;
    return L[i];
  }

  dom.addEventListener('pointerdown', (e) => {
    if (!active || busy || !waitPick || e.button !== 0) return;
    const g = pick.objects(e, ghosts);
    if (g) { waitPick({ id: g.userData.tile.id, side: g.userData.side }); return; }
    const m = pick.objects(e, s.hands[0].map(t => meshes.get(t.id)).filter(Boolean));
    clearGhosts();
    if (!m) return;
    const t = m.userData.tile;
    const f = DM.fits(s, t);
    if (!f.length) { toast('Essa não encaixa.'); SND.play('err', 0.3); return; }
    if (f.length === 1 || s.left === s.right) { waitPick({ id: t.id, side: f[0] }); return; }
    // encaixa nas duas pontas: mostra as duas opções
    for (const side of f) {
      const tr = sideTransform(t, side);
      const gm = tileMesh(t, true);
      gm.position.copy(tr.p).setY(Y + 0.002); gm.quaternion.copy(tr.q);
      gm.userData.side = side;
      scene.add(gm); ghosts.push(gm);
    }
    hud.msg('Escolha a ponta (clique na pedra transparente)');
  });

  function enter() {
    active = true;
    hud.show(`Dominó — ${NAME}`, 'Clique na pedra pra jogar · compra automática quando não tiver · <kbd>Esc</kbd> sair');
    hud.onNew(newMatch); hud.onExit(exit);
    newMatch();
  }
  function exit() {
    active = false;
    if (waitPick) waitPick({ id: null });
    hud.hide();
    document.getElementById('end-panel').classList.add('hidden');
    clearGhosts();
    onExit();
  }
  const eye = new THREE.Vector3(pos.x, topY + 0.72, pos.z + 0.62), look = new THREE.Vector3(pos.x, topY, pos.z + 0.02);
  function update(dt) {
    tw.update(dt);
    if (!active) return;
    rig.goal(eye, look, 5 * dt);
  }
  return { enter, exit, update, get active() { return active; } };
}
