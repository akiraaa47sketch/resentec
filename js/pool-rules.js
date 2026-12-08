// Regras do bola 8 (simplificadas) + cérebro do Billy.
import { T, POCKETS, POCKET_AIM, HEAD_X, FOOT_X, cloneBalls, simulate, strike, isSolid, isStripe } from './pool-physics.js';

export function groupOf(n) { return isSolid(n) ? 'lisas' : isStripe(n) ? 'listradas' : null; }

export function newMatch(vsBot = true) {
  return {
    vsBot, turn: 0, groups: [null, null], breakShot: true, ballInHand: false,
    winner: null, names: ['Você', vsBot ? 'Billy' : 'Você']
  };
}

export function remaining(balls, group) {
  return balls.filter(b => !b.potted && groupOf(b.n) === group).map(b => b.n);
}

// Bolas que o jogador da vez pode (deve) acertar primeiro.
export function legalTargets(match, balls, who = match.turn) {
  const g = match.groups[who];
  const alive = balls.filter(b => !b.potted && b.n !== 0);
  if (!g) { const t = alive.filter(b => b.n !== 8).map(b => b.n); return t.length ? t : [8]; }
  const own = remaining(balls, g);
  return own.length ? own : [8];
}

// Decide o resultado de uma tacada. `before` = bolas antes, `after` = depois, ev = eventos da simulação.
export function judge(match, before, after, ev) {
  const shooter = match.turn;
  const other = 1 - shooter;
  const out = { foul: false, reason: '', continueTurn: false, gameOver: false, winner: null, assigned: false, respot8: false, msg: '' };
  const targets = legalTargets(match, before, shooter);
  const potted = ev.potted;
  const cuePotted = potted.includes(0);
  const eightPotted = potted.includes(8);

  if (ev.firstHit === null) { out.foul = true; out.reason = 'não acertou nenhuma bola'; }
  else if (!match.breakShot && !targets.includes(ev.firstHit)) {
    out.foul = true;
    out.reason = ev.firstHit === 8 ? 'acertou a 8 primeiro' : 'acertou a bola do adversário primeiro';
  }
  if (cuePotted) { out.foul = true; out.reason = 'a branca caiu'; }

  if (eightPotted) {
    if (match.breakShot) { out.respot8 = true; }
    else {
      const g = match.groups[shooter];
      const clearedBefore = g && remaining(before, g).length === 0;
      out.gameOver = true;
      if (clearedBefore && !out.foul) { out.winner = shooter; out.msg = 'matou a 8!'; }
      else { out.winner = other; out.msg = out.foul ? 'matou a 8 com falta' : 'matou a 8 antes da hora'; }
      return out;
    }
  }

  const pottedBalls = potted.filter(n => n !== 0 && n !== 8);
  // define os grupos: primeira bola encaçapada legalmente depois da saída
  if (!match.groups[shooter] && !match.breakShot && !out.foul && pottedBalls.length) {
    const g = groupOf(pottedBalls[0]);
    match.groups[shooter] = g;
    match.groups[other] = g === 'lisas' ? 'listradas' : 'lisas';
    out.assigned = true;
  }
  const g = match.groups[shooter];
  const pottedOwn = g ? pottedBalls.some(n => groupOf(n) === g) : pottedBalls.length > 0;
  out.continueTurn = !out.foul && pottedOwn;
  return out;
}

export function applyJudgement(match, res) {
  match.breakShot = false;
  if (res.gameOver) { match.winner = res.winner; return; }
  if (!res.continueTurn) match.turn = 1 - match.turn;
  match.ballInHand = res.foul;
}

// Posição válida pra branca (sem encostar em outra bola, dentro da mesa).
export function validCueSpot(balls, x, z, kitchen = false) {
  const { L, W, R } = T;
  if (Math.abs(x) > L / 2 - R - 0.005 || Math.abs(z) > W / 2 - R - 0.005) return false;
  if (kitchen && x > HEAD_X) return false;
  for (const b of balls) {
    if (b.potted || b.n === 0) continue;
    if (Math.hypot(b.x - x, b.z - z) < 2 * T.R + 0.004) return false;
  }
  for (const p of POCKETS) if (Math.hypot(p.x - x, p.z - z) < p.r + T.R) return false;
  return true;
}

// ----------------------------------------------------------------- bot
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
function pathClear(balls, ax, az, bx, bz, ignore) {
  for (const b of balls) {
    if (b.potted || ignore.includes(b.n)) continue;
    if (segDist(b.x, b.z, ax, az, bx, bz) < 2 * T.R - 0.001) return false;
  }
  return true;
}

// Tacadas "geométricas" (bola fantasma) pra cada alvo x caçapa.
export function geometricCandidates(balls, targets) {
  const cue = balls.find(b => b.n === 0);
  const out = [];
  for (const n of targets) {
    const t = balls.find(b => b.n === n);
    if (!t || t.potted) continue;
    for (let p = 0; p < POCKETS.length; p++) {
      const pk = POCKETS[p];
      // mira no meio da boca da caçapa
      const px = POCKET_AIM[p].x, pz = POCKET_AIM[p].z;
      const tpx = px - t.x, tpz = pz - t.z;
      const dTP = Math.hypot(tpx, tpz);
      const ux = tpx / dTP, uz = tpz / dTP;
      const gx = t.x - ux * 2 * T.R, gz = t.z - uz * 2 * T.R;
      const cgx = gx - cue.x, cgz = gz - cue.z;
      const dCG = Math.hypot(cgx, cgz);
      if (dCG < 1e-4) continue;
      const cos = (cgx * ux + cgz * uz) / dCG;
      if (cos < 0.25) continue;
      // caçapa do meio com ângulo muito fechado não entra
      if (!pk.corner && Math.abs(uz) < 0.45) continue;
      if (!pathClear(balls, cue.x, cue.z, gx, gz, [0, n])) continue;
      if (!pathClear(balls, t.x, t.z, px, pz, [0, n])) continue;
      const score = cos * cos / (0.4 + dCG + 1.6 * dTP);
      const angle = Math.atan2(cgz, cgx);
      const need = Math.min(1, 0.22 + (dCG + dTP / Math.max(0.3, cos)) * 0.2);
      out.push({ angle, score, target: n, pocket: p, need });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

function outcomeValue(match, before, after, ev) {
  const m = { ...match, groups: match.groups.slice() };
  const res = judge(m, before, after, ev);
  if (res.gameOver) return res.winner === match.turn ? 1000 : -1000;
  let v = 0;
  if (res.foul) v -= 40;
  if (res.continueTurn) v += 30 + 5 * ev.potted.filter(n => n !== 0).length;
  // depois da tacada: quantas tacadas boas sobram pra mim (se continuo) — posição
  if (res.continueTurn) {
    const t = legalTargets(m, after, match.turn);
    const c = geometricCandidates(after, t);
    v += c.length ? Math.min(12, c[0].score * 40) : -6;
  } else if (!res.foul) {
    // deixa o adversário em situação ruim? (menos tacadas fáceis pra ele)
    const t = legalTargets(m, after, 1 - match.turn);
    const c = geometricCandidates(after, t);
    v -= c.length ? Math.min(10, c[0].score * 30) : -4;
  }
  return v;
}

// Escolhe a tacada: { angle, power, side, vert, place?: {x,z} }
// skill: 0..1 (fácil ~0.35, médio ~0.65, difícil ~0.92)
export function botChooseShot(match, balls, skill = 0.75) {
  let best = null;
  const cue0 = balls.find(b => b.n === 0);

  if (match.breakShot) {
    const head = balls.filter(b => b.n !== 0).sort((a, b) => a.x - b.x)[0];
    const ang = Math.atan2(head.z - cue0.z, head.x - cue0.x) + (Math.random() - 0.5) * 0.01;
    return { angle: ang, power: 0.92 + skill * 0.08, side: 0, vert: -0.2 };
  }

  const targets = legalTargets(match, balls);
  let spots = [null];
  if (match.ballInHand) {
    spots = [];
    // procura lugar bom pra branca: perto do alvo, alinhado com caçapa
    for (const n of targets) {
      const t = balls.find(b => b.n === n);
      for (const pk of POCKET_AIM) {
        const ux = t.x - pk.x, uz = t.z - pk.z, d = Math.hypot(ux, uz);
        for (const back of [0.18, 0.32, 0.5]) {
          const x = t.x + ux / d * back + (Math.random() - 0.5) * 0.04, z = t.z + uz / d * back + (Math.random() - 0.5) * 0.04;
          if (validCueSpot(balls, x, z)) spots.push({ x, z });
        }
      }
    }
    if (!spots.length) {
      for (let i = 0; i < 60 && spots.length < 8; i++) {
        const x = (Math.random() - 0.5) * (T.L - 0.2), z = (Math.random() - 0.5) * (T.W - 0.2);
        if (validCueSpot(balls, x, z)) spots.push({ x, z });
      }
    }
    // os melhores lugares primeiro (tacada mais fácil a partir dali)
    spots = spots.map(sp => {
      const base = cloneBalls(balls); const c = base.find(b => b.n === 0); c.x = sp.x; c.z = sp.z; c.potted = false;
      const g = geometricCandidates(base, targets);
      return { sp, s: g.length ? g[0].score : 0 };
    }).sort((a, b) => b.s - a.s).slice(0, 8).map(o => o.sp);
  }

  const tryShot = (base, c, pw, side, vert) => {
    const run = (da) => {
      const sim = cloneBalls(base);
      strike(sim.find(b => b.n === 0), c.angle + da, pw * T.maxSpeed, side, vert);
      const ev = simulate(sim);
      return outcomeValue(match, base, sim, ev);
    };
    // robustez: a mesma tacada com um errinho de mira
    return run(0) * 0.6 + run((Math.random() < 0.5 ? -1 : 1) * 0.006) * 0.4 + (c.score || 0) * 5;
  };

  for (const spot of spots) {
    const base = cloneBalls(balls);
    const cue = base.find(b => b.n === 0);
    if (spot) { cue.x = spot.x; cue.z = spot.z; cue.potted = false; cue.vx = cue.vz = 0; }
    let cands = geometricCandidates(base, targets).slice(0, spot ? 3 : 8);
    if (!cands.length) {
      // sem tacada limpa: tenta mandar direto em alguma bola válida (com variação)
      cands = [];
      for (const n of targets) {
        const t = base.find(b => b.n === n);
        const a0 = Math.atan2(t.z - cue.z, t.x - cue.x);
        for (const da of [0, -0.04, 0.04, -0.09, 0.09]) cands.push({ angle: a0 + da, need: 0.45, score: 0.01 });
      }
      // e algumas aleatórias (tabela)
      for (let i = 0; i < 8; i++) cands.push({ angle: Math.random() * Math.PI * 2, need: 0.5, score: 0 });
    }
    const scored = [];
    for (const c of cands) {
      for (const pw of [c.need * 0.85, c.need, Math.min(1, c.need * 1.35)]) {
        const v = tryShot(base, c, pw, 0, 0);
        scored.push({ v, c, pw });
        if (!best || v > best.v) best = { v, angle: c.angle, power: pw, side: 0, vert: 0, place: spot };
      }
    }
    // jogador bom também usa efeito pra deixar a branca bem posicionada
    if (skill > 0.5) {
      scored.sort((a, b) => b.v - a.v);
      for (const { c, pw } of scored.slice(0, 3)) {
        for (const vert of [-0.6, 0.5]) {
          const p2 = Math.min(1, pw * (vert < 0 ? 1.12 : 1));
          const v = tryShot(base, c, p2, 0, vert);
          if (v > best.v) best = { v, angle: c.angle, power: p2, side: 0, vert, place: spot };
        }
      }
    }
  }
  if (!best) {
    const t = balls.find(b => b.n === targets[0]) || balls.find(b => b.n !== 0 && !b.potted);
    best = { angle: Math.atan2(t.z - cue0.z, t.x - cue0.x), power: 0.5, side: 0, vert: 0, place: null };
  }
  // erro humano: quanto menor a habilidade, mais erra a mira e a força
  const err = Math.pow(1 - skill, 1.5) * 0.05 * (Math.random() + Math.random() - 1);
  return {
    angle: best.angle + err,
    power: Math.max(0.1, Math.min(1, best.power * (1 + (Math.random() - 0.5) * (1 - skill) * 0.25))),
    side: best.side, vert: best.vert, place: best.place
  };
}

export { HEAD_X, FOOT_X };
