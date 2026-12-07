// Dominó (duplo-seis) 1 x 1 com compra: 7 pedras pra cada, o resto vai pro
// monte. Quem bate soma os pontos da mão do outro; mesa trancada: ganha quem
// tem menos pontos na mão e leva os pontos do adversário. Partida até 50.

export function fullSet() {
  const t = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push({ a, b, id: `${a}-${b}` });
  return t;
}
const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const pips = (t) => t.a + t.b;
export const handPips = (h) => h.reduce((s, t) => s + pips(t), 0);

export function newRound(starterHint = null) {
  const set = shuffle(fullSet());
  const hands = [set.slice(0, 7), set.slice(7, 14)];
  const stock = set.slice(14);
  // quem tem a maior bucha começa (senão a pedra mais alta)
  let start = starterHint;
  if (start === null) {
    let best = -1;
    for (let p = 0; p < 2; p++) for (const t of hands[p]) {
      const v = (t.a === t.b ? 100 : 0) + pips(t);
      if (v > best) { best = v; start = p; }
    }
  }
  return { hands, stock, chain: [], left: null, right: null, turn: start, passes: 0, over: null };
}

// onde a pedra encaixa: ['L','R'] etc.
export function fits(s, t) {
  if (!s.chain.length) return ['R'];
  const out = [];
  if (t.a === s.left || t.b === s.left) out.push('L');
  if (t.a === s.right || t.b === s.right) out.push('R');
  return out;
}
export function playable(s, p = s.turn) { return s.hands[p].filter(t => fits(s, t).length); }

// Coloca a pedra. Cada item da corrente guarda { t, outer, inner } (lado de fora / de dentro).
export function play(s, p, tileId, side) {
  const hand = s.hands[p];
  const i = hand.findIndex(t => t.id === tileId);
  if (i < 0) return { error: 'pedra não está na mão' };
  const t = hand[i];
  const sides = fits(s, t);
  if (!sides.length) return { error: 'não encaixa' };
  if (!sides.includes(side)) side = sides[0];
  hand.splice(i, 1);
  if (!s.chain.length) {
    s.chain.push({ t, l: t.a, r: t.b, side: 'C' });
    s.left = t.a; s.right = t.b;
  } else if (side === 'L') {
    const outer = t.a === s.left ? t.b : t.a;
    s.chain.unshift({ t, l: outer, r: s.left, side: 'L' });
    s.left = outer;
  } else {
    const outer = t.a === s.right ? t.b : t.a;
    s.chain.push({ t, l: s.right, r: outer, side: 'R' });
    s.right = outer;
  }
  s.passes = 0;
  if (!hand.length) s.over = { winner: p, reason: 'bateu', points: handPips(s.hands[1 - p]) };
  else s.turn = 1 - p;
  return { ok: true, side };
}

export function draw(s, p) {
  if (!s.stock.length) return null;
  const t = s.stock.pop();
  s.hands[p].push(t);
  return t;
}

export function pass(s, p) {
  s.passes++;
  if (s.passes >= 2) {
    const a = handPips(s.hands[0]), b = handPips(s.hands[1]);
    const w = a === b ? s.turn : (a < b ? 0 : 1);
    s.over = { winner: w, reason: 'trancou', points: handPips(s.hands[1 - w]) };
  } else s.turn = 1 - p;
}

// Bot: joga a pedra mais pesada, prefere bucha e o lado que deixa números que ele tem.
export function botChoose(s, p) {
  const opts = [];
  for (const t of s.hands[p]) for (const side of fits(s, t)) {
    const end = side === 'L' ? s.left : s.right;
    const outer = s.chain.length ? (t.a === end ? t.b : t.a) : t.b;
    const keep = s.hands[p].filter(x => x !== t && (x.a === outer || x.b === outer)).length;
    opts.push({ t, side, score: pips(t) + (t.a === t.b ? 6 : 0) + keep * 3 + Math.random() * 2 });
  }
  opts.sort((a, b) => b.score - a.score);
  return opts[0] || null;
}
