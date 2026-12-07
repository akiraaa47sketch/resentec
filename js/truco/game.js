// A mesa de truco 3D: você senta, a turma joga. Regras em engine.js,
// cabeça dos bots em bot.js (os dois vindos do trutec).
import * as THREE from 'three';
import { Room, cardStrength, buildDeck, STAKE_SEQUENCE, STAKE_LABEL, NEXT_CALL_NAME, SUIT_SYMBOLS } from './engine.js';
import { createBot } from './bot.js';
import { CHANCE, pickLine } from './chat.js';
import { makeCardMesh, drawFace, drawBack, CW, CH } from './cards.js';
import * as SND from '../audio.js';

const brain = createBot({ Room, cardStrength, buildDeck, STAKE_SEQUENCE });

const PERSONAS = {
  jailson: { name: 'Jailson', desc: 'Na moral. Pede pouco truco, mas às vezes dá um facão.' },
  joao: { name: 'João', desc: 'O doidão. Truca bastante, com carta ou sem carta.' },
  thiago: { name: 'Thiago', desc: 'O racional. Só pede com motivo, mas às vezes blefa.' }
};

export function createTruco({ scene, camera, dom, rig, bar, onExit, toast, wallet }) {
  const C = bar.trucoTable.position.clone();
  const TOP = 0.76;
  const chairs = bar.chairPos; // [{ pos, angle, dir }] 0 = você
  const hud = document.getElementById('truco-hud');
  const menu = document.getElementById('truco-menu');
  const $ = (id) => document.getElementById(id);

  let active = false;
  let gen = 0;            // muda quando sai da mesa: cancela tudo que estava esperando
  let room = null;
  let mode = '2v2';
  let seatChair = {};     // assento do motor -> cadeira (0..3)
  let seatPersona = {};   // assento -> persona
  let defaultSeating = { 1: 'jailson', 2: 'joao', 3: 'thiago' };
  let lastSetup = null;

  // ---------------------------------------------------------------- utilidades de tempo
  const sleep = (ms) => { const g = gen; return new Promise((res, rej) => setTimeout(() => (g === gen ? res() : rej(new Error('cancel'))), ms)); };
  const tweens = [];
  function tween(obj, pos, quat, dur = 0.35, delay = 0) {
    return new Promise(res => tweens.push({ obj, pos: pos.clone(), quat: quat ? quat.clone() : null, dur, t: -delay, started: false, res }));
  }
  const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

  // ---------------------------------------------------------------- geometria da mesa
  const UP = new THREE.Vector3(0, 1, 0);
  function chairOf(seat) { return chairs[seatChair[seat]]; }
  function dirOf(seat) { return chairOf(seat).dir; }
  function angleOf(seat) { return chairOf(seat).angle; }
  function rightOf(seat) { const a = angleOf(seat); return new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); }
  function qYawX(yaw, rx, rz = 0) {
    const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rx));
    if (rz) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rz));
    return q;
  }
  const flatUp = (yaw) => qYawX(yaw, -Math.PI / 2);
  const flatDown = (yaw) => qYawX(yaw, Math.PI / 2);

  // monte (baralho) no centro
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(CW, 0.014, CH), [
    new THREE.MeshStandardMaterial({ color: '#efe6d2' }), new THREE.MeshStandardMaterial({ color: '#efe6d2' }),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(drawBack()) }), new THREE.MeshStandardMaterial({ color: '#efe6d2' }),
    new THREE.MeshStandardMaterial({ color: '#efe6d2' }), new THREE.MeshStandardMaterial({ color: '#efe6d2' })
  ]);
  deckMesh.material[2].map.colorSpace = THREE.SRGBColorSpace;
  deckMesh.castShadow = true;
  deckMesh.position.set(C.x - 0.02, TOP + 0.009, C.z - 0.02);
  deckMesh.visible = false;
  scene.add(deckMesh);

  // anel que mostra de quem é a vez
  const turnRing = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 32), new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
  turnRing.rotation.x = -Math.PI / 2;
  turnRing.visible = false;
  scene.add(turnRing);

  // ---------------------------------------------------------------- cartas na cena
  const cardObjs = new Map(); // card.id -> mesh
  let viraMesh = null;
  const pickMeshes = [];
  function cardMesh(card) {
    let m = cardObjs.get(card.id);
    if (!m) { m = makeCardMesh(); m.userData.card = card; cardObjs.set(card.id, m); scene.add(m); }
    return m;
  }
  function clearCards() {
    for (const m of cardObjs.values()) scene.remove(m);
    cardObjs.clear();
    if (viraMesh) { scene.remove(viraMesh); viraMesh = null; }
    for (const m of pickMeshes) scene.remove(m);
    pickMeshes.length = 0;
    tweens.length = 0;
  }
  const isManilha = (card) => room && room.manilhaRank && card.rank === room.manilhaRank;

  // posição das cartas na mão de cada um
  function handSlot(seat, i, n) {
    const d = dirOf(seat), r = rightOf(seat);
    if (seat === 0) {
      const spread = 0.1;
      const off = (i - (n - 1) / 2);
      const pos = C.clone().addScaledVector(d, 0.6).addScaledVector(r, off * spread);
      pos.y = TOP + 0.07 + Math.abs(off) * -0.006;
      return { pos, quat: qYawX(angleOf(seat), -0.85, -off * 0.08) };
    }
    const off = (i - (n - 1) / 2);
    const pos = C.clone().addScaledVector(d, 0.7).addScaledVector(r, off * 0.06);
    pos.y = TOP + 0.11;
    return { pos, quat: qYawX(angleOf(seat), -0.25, -off * 0.15) };
  }
  function layoutHand(seat, dur = 0.3) {
    const p = room.playerBySeat(seat);
    const n = p.hand.length;
    p.hand.forEach((card, i) => {
      const m = cardMesh(card);
      const s = handSlot(seat, i, n);
      if (seat === 0 && hover === m) s.pos.addScaledVector(UP, 0.025).addScaledVector(dirOf(0), -0.02);
      if (seat === 0) m.setFace(room.blind ? null : card, isManilha(card));
      else m.setFace(card, false); // a frente fica virada pro dono; você vê o verso
      tween(m, s.pos, s.quat, dur);
    });
  }
  function tableSlot(seat, idxInTrick, trickNo) {
    const d = dirOf(seat), r = rightOf(seat);
    const pos = C.clone().addScaledVector(d, 0.25 - trickNo * 0.0).addScaledVector(r, (trickNo - 1) * 0.03);
    pos.y = TOP + 0.003 + trickNo * 0.002 + idxInTrick * 0.0003;
    return pos;
  }

  // ---------------------------------------------------------------- HUD
  function nameOf(seat) { return seat === 0 ? 'Você' : PERSONAS[seatPersona[seat]].name; }
  function personOf(seat) { return seat === 0 ? null : bar.crew[seatPersona[seat]]; }
  function msg(t) { $('tr-msg').textContent = t || ''; }
  function refreshHud() {
    if (!room) return;
    $('tr-s0').textContent = room.score[0];
    $('tr-s1').textContent = room.score[1];
    $('tr-name0').textContent = mode === '2v2' ? 'Nós' : 'Você';
    $('tr-name1').textContent = mode === '2v2' ? 'Eles' : nameOf(1);
    $('tr-stake').textContent = room.stake === 1 ? 'valendo 1' : `${STAKE_LABEL[room.stake]} (${room.stake})`;
    const tr = $('tr-tricks'); tr.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const t = room.tricks[i];
      const el = document.createElement('i');
      if (t) el.className = t.tie ? 't' : (t.winnerTeam === 0 ? 'w' : 'l');
      tr.appendChild(el);
    }
    const mn = $('tr-manilha');
    if (room.vira) {
      mn.classList.remove('hidden');
      mn.innerHTML = `Vira: <b>${room.vira.rank}${SUIT_SYMBOLS[room.vira.suit]}</b> · Manilha: <b>${room.manilhaRank}</b> (♦ < ♠ < ♥ < ♣)`;
    } else mn.classList.add('hidden');
    const myTurn = humanWait && humanWait.kind === 'turn';
    const callBtn = $('tr-call');
    const next = NEXT_CALL_NAME[room.stake];
    callBtn.textContent = next ? next.toUpperCase() : 'DOZE';
    callBtn.disabled = !(myTurn && room.canCall(0));
    $('tr-run').disabled = !myTurn;
    $('tr-hide-wrap').classList.toggle('hidden', !(myTurn && room.tricks.length > 0 && !room.blind));
    if (!myTurn) $('tr-hide').checked = false;
  }

  // balões de fala sobre a cabeça dos bots
  const bubbles = [];
  function say(seat, text, shout = false, ms = 2600) {
    if (!text) return;
    const el = document.createElement('div');
    el.className = 'bubble' + (shout ? ' shout' : '');
    el.textContent = text;
    $('bubbles').appendChild(el);
    const b = { el, seat, until: performance.now() + ms };
    for (const o of bubbles) if (o.seat === seat) o.until = 0;
    bubbles.push(b);
  }
  function chat(seat, kind, force) {
    const p = room && room.playerBySeat(seat);
    if (!p || !p.isBot) return;
    if (!force && Math.random() > (CHANCE[kind] ?? 0.25)) return;
    const line = pickLine(p.persona, kind, p._last);
    p._last = line;
    setTimeout(() => { if (active) say(seat, line); }, 300 + Math.random() * 700);
  }
  function chatTeam(team, kind) {
    const bots = room.players.filter(p => p.isBot && p.team === team);
    if (bots.length) chat(bots[Math.floor(Math.random() * bots.length)].seat, kind);
  }
  function updateBubbles() {
    const now = performance.now();
    const w = dom.clientWidth, h = dom.clientHeight;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (now > b.until) { b.el.remove(); bubbles.splice(i, 1); continue; }
      let v;
      if (b.seat === 0) v = new THREE.Vector3(C.x, TOP + 0.35, C.z + 0.35);
      else { const pp = personOf(b.seat); v = pp ? pp.headWorld() : C.clone(); }
      v.project(camera);
      b.el.style.left = ((v.x + 1) / 2 * w) + 'px';
      b.el.style.top = ((1 - v.y) / 2 * h) + 'px';
    }
  }

  // ---------------------------------------------------------------- entrada do humano
  let humanWait = null; // { kind: 'turn'|'respond'|'vira'|'ferro', resolve }
  function waitHuman(kind) {
    const g = gen;
    return new Promise((resolve, reject) => {
      humanWait = { kind, resolve: (v) => { humanWait = null; refreshHud(); g === gen ? resolve(v) : reject(new Error('cancel')); } };
      refreshHud();
    });
  }

  $('tr-call').onclick = () => {
    if (humanWait && humanWait.kind === 'turn' && room.canCall(0)) { SND.play('click'); humanWait.resolve({ type: 'call', level: NEXT_CALL_NAME[room.stake] }); }
  };
  $('tr-run').onclick = () => {
    if (humanWait && humanWait.kind === 'turn') humanWait.resolve({ type: 'run' });
  };
  $('tr-accept').onclick = () => { if (humanWait && humanWait.kind === 'respond') humanWait.resolve('aceitar'); };
  $('tr-fold').onclick = () => { if (humanWait && humanWait.kind === 'respond') humanWait.resolve('fugir'); };
  $('tr-raise').onclick = () => { if (humanWait && humanWait.kind === 'respond') humanWait.resolve('aumentar'); };
  document.querySelectorAll('[data-ferro]').forEach(b => b.onclick = () => { if (humanWait && humanWait.kind === 'ferro') humanWait.resolve(b.dataset.ferro); });
  $('tr-exit').onclick = () => exit();

  // raycast nas cartas
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let hover = null;
  function pickAt(e, list) {
    const r = dom.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObjects(list, true);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o && !list.includes(o)) o = o.parent;
    return o;
  }
  function myHandMeshes() { return room ? room.playerBySeat(0).hand.map(c => cardObjs.get(c.id)).filter(Boolean) : []; }
  dom.addEventListener('pointermove', (e) => {
    if (!active || !room) return;
    let h = null;
    if (humanWait && humanWait.kind === 'turn') h = pickAt(e, myHandMeshes());
    else if (humanWait && humanWait.kind === 'vira') h = pickAt(e, pickMeshes);
    if (h !== hover) {
      hover = h;
      dom.style.cursor = h ? 'pointer' : '';
      if (humanWait && humanWait.kind === 'turn') layoutHand(0, 0.15);
      if (humanWait && humanWait.kind === 'vira') pickMeshes.forEach(m => m.setGlow(m === hover));
    }
  });
  dom.addEventListener('pointerdown', (e) => {
    if (!active || !room || !humanWait) return;
    if (humanWait.kind === 'turn') {
      const m = pickAt(e, myHandMeshes());
      if (!m) return;
      const hidden = (e.button === 2 || $('tr-hide').checked) && room.tricks.length > 0;
      hover = null; dom.style.cursor = '';
      humanWait.resolve({ type: 'play', cardId: m.userData.card.id, hidden });
    } else if (humanWait.kind === 'vira') {
      const m = pickAt(e, pickMeshes);
      if (m) humanWait.resolve(pickMeshes.indexOf(m));
    }
  });
  dom.addEventListener('contextmenu', (e) => { if (active) e.preventDefault(); });

  // ---------------------------------------------------------------- fluxo
  function setupSeats(kind, persona) {
    mode = kind;
    seatChair = {}; seatPersona = {};
    const others = Object.keys(PERSONAS).filter(k => k !== persona);
    if (kind === '2v2') {
      // assentos 0 (você) 1 (adv) 2 (parceiro) 3 (adv) -> cadeiras 0 1 2 3
      seatChair = { 0: 0, 1: 1, 2: 2, 3: 3 };
      seatPersona = { 1: others[0], 2: persona, 3: others[1] };
      bar.seatCrew({ 1: others[0], 2: persona, 3: others[1] });
    } else {
      seatChair = { 0: 0, 1: 2 };
      seatPersona = { 1: persona };
      bar.seatCrew({ 1: others[0], 2: persona, 3: others[1] });
    }
    const players = [{ seat: 0, team: 0, name: 'Você', isBot: false }];
    if (kind === '2v2') for (const s of [1, 2, 3]) players.push({ seat: s, team: s % 2, name: PERSONAS[seatPersona[s]].name, isBot: true, persona: seatPersona[s] });
    else players.push({ seat: 1, team: 1, name: PERSONAS[persona].name, isBot: true, persona });
    room = new Room(kind, players);
  }

  async function runMatch() {
    clearCards();
    room.startGame();
    refreshHud();
    $('tr-tricks').innerHTML = '';
    for (const p of room.players) if (p.isBot) chat(p.seat, 'join');
    msg('Sorteando quem começa…');
    // "roleta": o anel passa por todo mundo
    const n = room.players.length;
    const order = [];
    for (let i = 0; i < n * 2 + ((room.drawSeat + n) % n); i++) order.push(i % n);
    order.push(room.drawSeat);
    turnRing.visible = true;
    for (let i = 0; i < order.length; i++) { placeRing(order[i]); SND.play('click', 0.4); await sleep(90 + i * 14); }
    msg(`${nameOf(room.drawSeat)} começa!`);
    await sleep(1200);
    while (!room.gameOver) await playMao();
    turnRing.visible = false;
    const youWin = room.score[0] >= 12;
    chatTeam(youWin ? 1 : 0, 'lose_game'); chatTeam(youWin ? 0 : 1, 'win_game');
    for (const p of room.players) if (p.isBot) chat(p.seat, p.team === (youWin ? 0 : 1) ? 'win_game' : 'lose_game');
    msg(youWin ? 'VITÓRIA!' : 'Derrota…');
    if (youWin && wallet) wallet.add(50, 'vitória no truco');
    SND.play(youWin ? 'ok' : 'err');
    await sleep(1800);
    const panel = $('end-panel');
    $('end-title').textContent = youWin ? (mode === '2v2' ? 'Vocês ganharam! 🏆' : 'Você ganhou! 🏆') : (mode === '2v2' ? 'Vocês perderam.' : 'Você perdeu.');
    $('end-text').textContent = `Placar final: ${room.score[0]} x ${room.score[1]}`;
    panel.classList.remove('hidden');
    $('end-again').onclick = () => { panel.classList.add('hidden'); start(lastSetup.kind, lastSetup.persona); };
    $('end-leave').onclick = () => { panel.classList.add('hidden'); exit(); };
  }

  function placeRing(seat) {
    const p = C.clone().addScaledVector(dirOf(seat), 0.5);
    turnRing.position.set(p.x, TOP + 0.004, p.z);
  }

  async function playMao() {
    clearCards();
    room.startMao();
    refreshHud();
    deckMesh.visible = true;
    const n = room.players.length;
    // deal: começa por quem está à direita do dealer
    const dealer = room.dealerSeat;
    deckMesh.position.copy(C.clone().addScaledVector(dirOf(dealer), 0.42)).setY(TOP + 0.009);
    msg(`${nameOf(dealer)} embaralha e dá as cartas`);
    for (const p of room.players) for (const c of p.hand) {
      const m = cardMesh(c);
      m.position.copy(deckMesh.position).setY(TOP + 0.02);
      m.quaternion.copy(flatDown(angleOf(dealer)));
      m.setFace(null);
    }
    await sleep(500);
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < n; k++) {
        const seat = (dealer - 1 - k + n * 2) % n;
        const p = room.playerBySeat(seat);
        const m = cardMesh(p.hand[i]);
        const s = handSlot(seat, i, 3);
        tween(m, s.pos, s.quat, 0.28);
        SND.dealCard();
        await sleep(110);
      }
    }
    await sleep(300);
    for (const p of room.players) layoutHand(p.seat, 0.3);
    deckMesh.position.set(C.x - 0.03, TOP + 0.009, C.z - 0.03);

    // escolha do vira
    let idx;
    for (let i = 0; i < 3; i++) {
      const m = makeCardMesh();
      m.position.copy(deckMesh.position).setY(TOP + 0.02);
      m.quaternion.copy(flatDown(0));
      scene.add(m);
      pickMeshes.push(m);
      const pos = C.clone().add(new THREE.Vector3((i - 1) * 0.1, 0, 0.08));
      pos.y = TOP + 0.004;
      tween(m, pos, flatDown(angleOf(0)), 0.3, i * 0.08);
    }
    if (dealer === 0) {
      msg('Você deu as cartas: escolha o vira');
      const g = gen;
      const timer = setTimeout(() => { if (g === gen && humanWait && humanWait.kind === 'vira') humanWait.resolve(Math.floor(Math.random() * 3)); }, 10000);
      idx = await waitHuman('vira');
      clearTimeout(timer);
    } else {
      msg(`${nameOf(dealer)} escolhe o vira…`);
      await sleep(1200 + Math.random() * 900);
      idx = Math.floor(Math.random() * 3);
    }
    const vira = room.finishViraPick(idx);
    const chosen = pickMeshes.splice(idx, 1)[0];
    for (const m of pickMeshes) scene.remove(m);
    pickMeshes.length = 0;
    chosen.setGlow(false);
    chosen.setFace(vira, false);
    viraMesh = chosen;
    SND.playCard();
    const vpos = C.clone().add(new THREE.Vector3(0.02, 0, 0.0)); vpos.y = TOP + 0.002;
    await tween(chosen, vpos, flatUp(Math.PI / 2 + 0.15), 0.45);
    refreshHud();
    for (const p of room.players) layoutHand(p.seat, 0.25);
    msg(`Vira ${vira.rank}${SUIT_SYMBOLS[vira.suit]} — manilha é ${room.manilhaRank}`);
    await sleep(1200);

    // mão de 11
    const m11 = room.mao11();
    if (m11 && m11.type === 'ferro') {
      msg('MÃO DE FERRO!');
      $('tr-ferro').classList.remove('hidden');
      const g = gen; let left = 10;
      const tick = setInterval(() => { left--; $('tr-ferro').querySelector('.peek-timer').textContent = `${left}s`; if (left <= 0 && g === gen && humanWait && humanWait.kind === 'ferro') humanWait.resolve('normal'); }, 1000);
      $('tr-ferro').querySelector('.peek-timer').textContent = '10s';
      const choice = await waitHuman('ferro').finally(() => { clearInterval(tick); $('tr-ferro').classList.add('hidden'); });
      room.blind = choice === 'cegas';
      toast(room.blind ? 'Às cegas! Ninguém vê a própria mão.' : 'Mão de ferro normal.');
      layoutHand(0, 0.3);
    } else if (m11 && m11.type === 'peek' && mode === '2v2' && m11.team === 0) {
      msg('Mão de 11: confira as cartas do parceiro');
      const box = $('tr-peek'); const cards = box.querySelector('.peek-cards');
      cards.innerHTML = '';
      for (const c of room.playerBySeat(2).hand) cards.appendChild(drawFace(c, { manilha: isManilha(c) }));
      box.classList.remove('hidden');
      for (let s = 10; s > 0; s--) { box.querySelector('.peek-timer').textContent = `${s}s`; await sleep(1000); }
      box.classList.add('hidden');
    } else if (m11 && m11.type === 'peek') {
      msg(`Mão de 11 ${m11.team === 0 ? 'nossa' : 'deles'} — sem truco nessa`);
      await sleep(1200);
    }

    // jogadas
    let result = null;
    while (!result) {
      refreshHud();
      if (room.pendingCall) {
        const pc = room.pendingCall;
        const rs = pc.respondingSeat;
        placeRing(rs);
        let action;
        if (rs === 0) {
          $('tr-respond-title').textContent = `${pc.level.toUpperCase()}!`;
          const up = NEXT_CALL_NAME[pc.value];
          $('tr-raise').classList.toggle('hidden', !up);
          if (up) $('tr-raise').textContent = up.toUpperCase();
          $('tr-respond').classList.remove('hidden');
          msg(`${nameOf(pc.callingSeat)} pediu ${pc.level.toUpperCase()}`);
          action = await waitHuman('respond').finally(() => $('tr-respond').classList.add('hidden'));
        } else {
          msg(`${nameOf(rs)} está pensando…`);
          await sleep(900 + Math.random() * 1000);
          action = brain.decideResponse(room, rs);
        }
        const res = room.respondCall(rs, action);
        if (res.error) { action = 'aceitar'; room.respondCall(rs, 'aceitar'); }
        if (action === 'aceitar') {
          say(rs, rs === 0 ? 'Desce!' : 'Aceito!', true, 1600);
          if (rs !== 0) chat(rs, 'accept');
          msg(`${nameOf(rs)} aceitou — valendo ${room.stake}`);
          SND.play('ok', 0.5);
        } else if (action === 'fugir') {
          say(rs, 'Corri!', true, 1600);
          if (rs !== 0) chat(rs, 'run');
          chatTeam(res.winnerTeam, 'ran');
          msg(`${nameOf(rs)} correu`);
          result = { winnerTeam: res.winnerTeam, points: res.points, ran: true };
        } else {
          const lv = room.pendingCall.level;
          SND.play(lv, 0.9);
          say(rs, lv.toUpperCase() + '!', true, 1800);
          if (rs !== 0) chat(rs, 'raise');
          msg(`${nameOf(rs)} pediu ${lv.toUpperCase()}!`);
        }
        refreshHud();
        await sleep(900);
        continue;
      }

      const seat = room.turnSeat;
      placeRing(seat);
      let act;
      if (seat === 0) {
        msg(room.tricks.length === 0 && room.table.length === 0 ? 'Sua vez — você abre' : 'Sua vez');
        act = await waitHuman('turn');
      } else {
        msg(`Vez de ${nameOf(seat)}`);
        await sleep(800 + Math.random() * 800);
        act = brain.decideTurn(room, seat);
      }

      if (act.type === 'call') {
        const r = room.requestCall(seat, act.level);
        if (r.error) { toast(r.error); continue; }
        SND.play(act.level, 0.9);
        say(seat, act.level.toUpperCase() + '!', true, 1800);
        if (seat !== 0) chat(seat, 'call');
        msg(`${nameOf(seat)} pediu ${act.level.toUpperCase()}!`);
        await sleep(700);
        continue;
      }
      if (act.type === 'run') {
        const r = room.runAway(seat);
        msg('Você correu da mão');
        result = { ...r, ran: true };
        break;
      }
      // jogar carta
      const hidden = room.tricks.length > 0 ? !!act.hidden : false;
      const trickNo = room.tricks.length;
      const idxInTrick = room.table.length - room.trickStartIndex();
      const card = room.playerBySeat(seat).hand.find(c => c.id === act.cardId);
      const res = room.playCard(seat, act.cardId, hidden);
      if (res.error) { toast(res.error); continue; }
      const m = cardMesh(card);
      m.setFace(card, false);
      const yaw = angleOf(seat) + (Math.random() - 0.5) * 0.3;
      SND.playCard();
      layoutHand(seat, 0.25);
      await tween(m, tableSlot(seat, idxInTrick, trickNo), hidden ? flatDown(yaw) : flatUp(yaw), 0.32);
      if (res.trickResult) {
        const tr = res.trickResult;
        await sleep(450);
        // revela as escondidas
        for (const pl of tr.plays) if (pl.hidden) { const hm = cardObjs.get(pl.card.id); tween(hm, hm.position.clone().setY(hm.position.y + 0.0), flatUp(angleOf(pl.seat)), 0.3); }
        refreshHud();
        if (tr.tie) { msg('MELOU!'); say(0, 'Melou!', true, 1200); }
        else msg(`${nameOf(tr.winnerSeat)} fez a ${['primeira', 'segunda', 'terceira'][room.tricks.length - 1]}`);
        await sleep(1300);
        if (res.showdown) {
          msg('Melou! Cada um mostra a maior carta…');
          await sleep(1000);
          for (const pk of res.showdown.picks) {
            const pm = cardMesh(pk.card);
            pm.setFace(pk.card, false);
            const pos = C.clone().addScaledVector(dirOf(pk.seat), 0.4); pos.y = TOP + 0.006;
            tween(pm, pos, flatUp(angleOf(pk.seat)), 0.4);
            SND.playCard();
            await sleep(250);
          }
          await sleep(900);
          msg(`${nameOf(res.showdown.winnerSeat)} tinha a maior!`);
          await sleep(1400);
        }
        // recolhe a vaza pra frente de quem ganhou
        if (!res.maoOver) {
          const ws = tr.tie ? null : tr.winnerSeat;
          tr.plays.forEach((pl, i) => {
            const pm = cardObjs.get(pl.card.id);
            const base = ws === null ? C.clone().add(new THREE.Vector3(0.16, 0, -0.16)) : C.clone().addScaledVector(dirOf(ws), 0.42).addScaledVector(rightOf(ws), 0.2);
            base.y = TOP + 0.002 + (trickNo * 4 + i) * 0.0012;
            tween(pm, base, flatDown((ws === null ? 0 : angleOf(ws)) + 0.4 + i * 0.05), 0.35, i * 0.04);
          });
          await sleep(500);
        }
      }
      if (res.maoOver) result = { winnerTeam: res.maoWinnerTeam, points: room.stake };
    }

    // fim da mão
    turnRing.visible = true;
    const pts = result.points;
    const gameOver = room.finishMao(result.winnerTeam, pts);
    refreshHud();
    const youWon = result.winnerTeam === 0;
    msg(`${youWon ? (mode === '2v2' ? 'Nós' : 'Você') : (mode === '2v2' ? 'Eles' : nameOf(1))} ${pts === 1 ? 'fez 1 ponto' : `fez ${pts} pontos`}`);
    SND.play(youWon ? 'ok' : 'err', 0.5);
    if (!gameOver) { chatTeam(result.winnerTeam, 'win_hand'); chatTeam(1 - result.winnerTeam, 'lose_hand'); }
    await sleep(2200);
  }

  // ---------------------------------------------------------------- menu
  function buildMenu() {
    const partners = $('tm-partners'), opps = $('tm-opps');
    partners.innerHTML = ''; opps.innerHTML = '';
    for (const [k, p] of Object.entries(PERSONAS)) {
      const b1 = document.createElement('button');
      b1.className = 'btn persona-btn'; b1.innerHTML = `${p.name}<small>${p.desc}</small>`;
      b1.onclick = () => start('2v2', k);
      partners.appendChild(b1);
      const b2 = document.createElement('button');
      b2.className = 'btn ghost persona-btn'; b2.innerHTML = `${p.name}<small>${p.desc}</small>`;
      b2.onclick = () => start('1v1', k);
      opps.appendChild(b2);
    }
    $('tm-back').onclick = () => exit();
  }
  buildMenu();

  function start(kind, persona) {
    gen++;
    lastSetup = { kind, persona };
    menu.classList.add('hidden');
    hud.classList.remove('hidden');
    $('tr-respond').classList.add('hidden'); $('tr-peek').classList.add('hidden'); $('tr-ferro').classList.add('hidden');
    humanWait = null;
    setupSeats(kind, persona);
    runMatch().catch(e => { if (e.message !== 'cancel') console.error(e); });
  }

  function enter() {
    active = true;
    gen++;
    room = null;
    seatChair = { 0: 0, 1: 1, 2: 2, 3: 3 };
    menu.classList.remove('hidden');
    hud.classList.add('hidden');
  }

  function exit() {
    gen++;
    active = false;
    humanWait = null;
    clearCards();
    deckMesh.visible = false;
    turnRing.visible = false;
    room = null;
    for (const b of bubbles) b.el.remove();
    bubbles.length = 0;
    menu.classList.add('hidden');
    hud.classList.add('hidden');
    $('end-panel').classList.add('hidden');
    dom.style.cursor = '';
    bar.seatCrew(defaultSeating);
    for (const k of Object.keys(bar.crew)) bar.crew[k].lookAt(null);
    onExit();
  }

  // ---------------------------------------------------------------- loop
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  function update(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      if (tw.t < 0) continue;
      if (!tw.started) { tw.started = true; tw.fromP = tw.obj.position.clone(); tw.fromQ = tw.obj.quaternion.clone(); }
      const k = Math.min(1, tw.t / tw.dur);
      const e = ease(k);
      tw.obj.position.lerpVectors(tw.fromP, tw.pos, e);
      if (tw.quat) tw.obj.quaternion.slerpQuaternions(tw.fromQ, tw.quat, e);
      if (k >= 1) { tweens.splice(i, 1); tw.res(); }
    }
    if (!active) return;
    turnRing.material.opacity = 0.55 + Math.sin(performance.now() / 250) * 0.35;
    // câmera sentada na cadeira 0
    const d = chairs[0].dir;
    eye.copy(C).addScaledVector(d, 0.92); eye.y = 1.42;
    look.copy(C).addScaledVector(d, 0.02); look.y = TOP;
    rig.goal(eye, look, 5 * dt);
    // a turma olha pra quem está jogando
    if (room) {
      const target = room.turnSeat >= 0 ? room.turnSeat : 0;
      const tpos = target === 0 ? eye : (personOf(target) ? personOf(target).headWorld() : eye);
      for (const p of room.players) {
        if (!p.isBot) continue;
        const pp = personOf(p.seat);
        if (pp) pp.lookAt(p.seat === target ? C.clone().setY(TOP) : tpos);
      }
    }
    updateBubbles();
  }

  return { update, enter, exit, get active() { return active; }, _debug: () => ({ room, humanWait, cardObjs, pickMeshes }) };
}
