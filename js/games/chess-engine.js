// Xadrez: regras completas (roque, en passant, promoção, xeque-mate, afogado)
// e um adversário com busca alfa-beta. Tabuleiro: índice = linha*8 + coluna,
// linha 0 = 8ª fileira (pretas em cima), linha 7 = 1ª fileira (brancas).

const N = -8, S = 8, E = 1, W = -1;
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export const isWhite = (p) => p && p === p.toUpperCase();
export const colorOf = (p) => (p ? (isWhite(p) ? 'w' : 'b') : null);
const rc = (i) => [i >> 3, i & 7];
const idx = (r, c) => r * 8 + c;
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

export function initialState() {
  const rows = ['rnbqkbnr', 'pppppppp', '........', '........', '........', '........', 'PPPPPPPP', 'RNBQKBNR'];
  const b = [];
  for (const row of rows) for (const ch of row) b.push(ch === '.' ? null : ch);
  return { b, turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, history: [] };
}

export function isAttacked(b, sq, by) {
  const [r, c] = rc(sq);
  const own = (p) => p && colorOf(p) === by;
  // peões
  const pr = by === 'w' ? r + 1 : r - 1;
  for (const dc of [-1, 1]) if (inside(pr, c + dc)) { const p = b[idx(pr, c + dc)]; if (own(p) && p.toLowerCase() === 'p') return true; }
  for (const [dr, dc] of KNIGHT) if (inside(r + dr, c + dc)) { const p = b[idx(r + dr, c + dc)]; if (own(p) && p.toLowerCase() === 'n') return true; }
  for (const [dr, dc] of KING) if (inside(r + dr, c + dc)) { const p = b[idx(r + dr, c + dc)]; if (own(p) && p.toLowerCase() === 'k') return true; }
  for (const [dirs, kinds] of [[DIAG, 'bq'], [ORTHO, 'rq']]) {
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc;
      while (inside(rr, cc)) {
        const p = b[idx(rr, cc)];
        if (p) { if (own(p) && kinds.includes(p.toLowerCase())) return true; break; }
        rr += dr; cc += dc;
      }
    }
  }
  return false;
}

export function kingSquare(b, color) { const k = color === 'w' ? 'K' : 'k'; return b.indexOf(k); }
export function inCheck(s, color = s.turn) { return isAttacked(s.b, kingSquare(s.b, color), color === 'w' ? 'b' : 'w'); }

function pseudoMoves(s) {
  const { b, turn } = s;
  const moves = [];
  const enemy = turn === 'w' ? 'b' : 'w';
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || colorOf(p) !== turn) continue;
    const [r, c] = rc(i);
    const t = p.toLowerCase();
    const add = (to, extra = {}) => moves.push({ from: i, to, piece: p, capture: b[to], ...extra });
    if (t === 'p') {
      const dir = turn === 'w' ? -1 : 1;
      const start = turn === 'w' ? 6 : 1, last = turn === 'w' ? 0 : 7;
      const r1 = r + dir;
      if (inside(r1, c) && !b[idx(r1, c)]) {
        add(idx(r1, c), r1 === last ? { promo: turn === 'w' ? 'Q' : 'q' } : {});
        if (r === start && !b[idx(r + 2 * dir, c)]) add(idx(r + 2 * dir, c), { double: true });
      }
      for (const dc of [-1, 1]) {
        if (!inside(r1, c + dc)) continue;
        const to = idx(r1, c + dc);
        if (b[to] && colorOf(b[to]) === enemy) add(to, r1 === last ? { promo: turn === 'w' ? 'Q' : 'q' } : {});
        else if (to === s.ep) add(to, { enPassant: true, capture: turn === 'w' ? 'p' : 'P' });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, dc] of (t === 'n' ? KNIGHT : KING)) {
        if (!inside(r + dr, c + dc)) continue;
        const to = idx(r + dr, c + dc);
        if (!b[to] || colorOf(b[to]) === enemy) add(to);
      }
      if (t === 'k') {
        const row = turn === 'w' ? 7 : 0;
        if (r === row && c === 4 && !isAttacked(b, i, enemy)) {
          const [K, Q] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
          const rook = turn === 'w' ? 'R' : 'r';
          if (s.castle[K] && !b[idx(row, 5)] && !b[idx(row, 6)] && b[idx(row, 7)] === rook &&
            !isAttacked(b, idx(row, 5), enemy) && !isAttacked(b, idx(row, 6), enemy)) add(idx(row, 6), { castle: 'K' });
          if (s.castle[Q] && !b[idx(row, 3)] && !b[idx(row, 2)] && !b[idx(row, 1)] && b[idx(row, 0)] === rook &&
            !isAttacked(b, idx(row, 3), enemy) && !isAttacked(b, idx(row, 2), enemy)) add(idx(row, 2), { castle: 'Q' });
        }
      }
    } else {
      const dirs = t === 'b' ? DIAG : t === 'r' ? ORTHO : DIAG.concat(ORTHO);
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (inside(rr, cc)) {
          const to = idx(rr, cc);
          if (b[to]) { if (colorOf(b[to]) === enemy) add(to); break; }
          add(to);
          rr += dr; cc += dc;
        }
      }
    }
  }
  return moves;
}

export function makeMove(s, m) {
  const b = s.b.slice();
  const castle = { ...s.castle };
  b[m.to] = m.promo || m.piece;
  b[m.from] = null;
  if (m.enPassant) b[m.to + (s.turn === 'w' ? S : N)] = null;
  if (m.castle) {
    const row = s.turn === 'w' ? 7 : 0;
    if (m.castle === 'K') { b[idx(row, 5)] = b[idx(row, 7)]; b[idx(row, 7)] = null; }
    else { b[idx(row, 3)] = b[idx(row, 0)]; b[idx(row, 0)] = null; }
  }
  const t = m.piece.toLowerCase();
  if (t === 'k') { if (s.turn === 'w') castle.K = castle.Q = false; else castle.k = castle.q = false; }
  for (const [sq, key] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) castle[key] = false;
  return {
    b, castle, turn: s.turn === 'w' ? 'b' : 'w',
    ep: m.double ? (m.from + m.to) / 2 : -1,
    half: (t === 'p' || m.capture) ? 0 : s.half + 1,
    history: s.history
  };
}

export function legalMoves(s) {
  return pseudoMoves(s).filter(m => {
    const n = makeMove(s, m);
    return !isAttacked(n.b, kingSquare(n.b, s.turn), n.turn);
  });
}

// 'mate' | 'afogado' | 'empate50' | 'material' | null
export function gameStatus(s) {
  const moves = legalMoves(s);
  if (!moves.length) return inCheck(s) ? 'mate' : 'afogado';
  if (s.half >= 100) return 'empate50';
  const rest = s.b.filter(p => p && p.toLowerCase() !== 'k').map(p => p.toLowerCase());
  if (rest.length === 0 || (rest.length === 1 && 'bn'.includes(rest[0]))) return 'material';
  return null;
}

// ------------------------------------------------------------------ IA
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// tabelas de posição (do ponto de vista das brancas, linha 0 = 8ª)
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
};

function evaluate(s) { // do ponto de vista de quem joga
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.b[i];
    if (!p) continue;
    const t = p.toLowerCase();
    const w = isWhite(p);
    const sq = w ? i : (7 - (i >> 3)) * 8 + (i & 7);
    const val = VAL[t] + PST[t][sq];
    v += w ? val : -val;
  }
  return s.turn === 'w' ? v : -v;
}

function order(moves) {
  return moves.sort((a, b) => ((b.capture ? VAL[b.capture.toLowerCase()] * 10 - VAL[b.piece.toLowerCase()] : 0) + (b.promo ? 800 : 0)) -
    ((a.capture ? VAL[a.capture.toLowerCase()] * 10 - VAL[a.piece.toLowerCase()] : 0) + (a.promo ? 800 : 0)));
}

function quiesce(s, alpha, beta, depth) {
  const stand = evaluate(s);
  if (stand >= beta) return beta;
  if (alpha < stand) alpha = stand;
  if (depth <= 0) return alpha;
  for (const m of order(legalMoves(s).filter(m => m.capture || m.promo))) {
    const sc = -quiesce(makeMove(s, m), -beta, -alpha, depth - 1);
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

function negamax(s, depth, alpha, beta, ply) {
  const moves = legalMoves(s);
  if (!moves.length) return inCheck(s) ? -100000 + ply : 0;
  if (depth === 0) return quiesce(s, alpha, beta, 3);
  for (const m of order(moves)) {
    const sc = -negamax(makeMove(s, m), depth - 1, -beta, -alpha, ply + 1);
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

export function bestMove(s, depth = 3) {
  const moves = order(legalMoves(s));
  let best = null, bestScore = -Infinity;
  for (const m of moves) {
    const sc = -negamax(makeMove(s, m), depth - 1, -Infinity, -bestScore === Infinity ? Infinity : -bestScore, 1) + Math.random() * 8;
    if (sc > bestScore) { bestScore = sc; best = m; }
  }
  return best;
}

export function squareName(i) { return 'abcdefgh'[i & 7] + (8 - (i >> 3)); }
