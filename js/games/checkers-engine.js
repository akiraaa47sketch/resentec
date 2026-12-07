// Damas brasileiras: 8x8, pedra captura pra frente e pra trás, captura
// obrigatória pela lei da maioria, dama voadora. Brancas ('w') embaixo,
// saem primeiro. Peças: 'w' 'W' (dama) 'b' 'B'.

const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const sideOf = (p) => (p ? p.toLowerCase() : null);
export const isKing = (p) => p === 'W' || p === 'B';

export function initialState() {
  const b = new Array(64).fill(null);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 !== 1) continue;
    if (r < 3) b[r * 8 + c] = 'b';
    else if (r > 4) b[r * 8 + c] = 'w';
  }
  return { b, turn: 'w', quiet: 0 };
}

function captureSeqs(board, from, piece) {
  const side = sideOf(piece);
  const king = isKing(piece);
  const b = board.slice();
  b[from] = null; // a peça saiu da casa de origem
  const out = [];
  function dfs(r, c, path, caps) {
    let extended = false;
    for (const [dr, dc] of DIRS) {
      let rr = r + dr, cc = c + dc;
      if (king) while (inside(rr, cc) && !b[rr * 8 + cc]) { rr += dr; cc += dc; }
      if (!inside(rr, cc)) continue;
      const mid = rr * 8 + cc;
      const mp = b[mid];
      if (!mp || sideOf(mp) === side || caps.includes(mid)) continue;
      let lr = rr + dr, lc = cc + dc;
      while (inside(lr, lc) && !b[lr * 8 + lc]) {
        extended = true;
        dfs(lr, lc, path.concat(lr * 8 + lc), caps.concat(mid));
        if (!king) break;
        lr += dr; lc += dc;
      }
    }
    if (!extended && caps.length) out.push({ from, path, captured: caps });
  }
  dfs(from >> 3, from & 7, [], []);
  return out;
}

export function legalMoves(s) {
  const { b, turn } = s;
  let caps = [];
  for (let i = 0; i < 64; i++) if (b[i] && sideOf(b[i]) === turn) caps = caps.concat(captureSeqs(b, i, b[i]));
  if (caps.length) {
    const max = Math.max(...caps.map(m => m.captured.length));
    return caps.filter(m => m.captured.length === max);
  }
  const moves = [];
  const fwd = turn === 'w' ? -1 : 1;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || sideOf(p) !== turn) continue;
    const r = i >> 3, c = i & 7;
    for (const [dr, dc] of DIRS) {
      if (isKing(p)) {
        let rr = r + dr, cc = c + dc;
        while (inside(rr, cc) && !b[rr * 8 + cc]) { moves.push({ from: i, path: [rr * 8 + cc], captured: [] }); rr += dr; cc += dc; }
      } else if (dr === fwd && inside(r + dr, c + dc) && !b[(r + dr) * 8 + c + dc]) {
        moves.push({ from: i, path: [(r + dr) * 8 + c + dc], captured: [] });
      }
    }
  }
  return moves;
}

export function makeMove(s, m) {
  const b = s.b.slice();
  const p = b[m.from];
  b[m.from] = null;
  for (const c of m.captured) b[c] = null;
  const to = m.path[m.path.length - 1];
  const lastRow = sideOf(p) === 'w' ? 0 : 7;
  b[to] = (!isKing(p) && (to >> 3) === lastRow) ? p.toUpperCase() : p;
  const quiet = (m.captured.length || !isKing(p)) ? 0 : s.quiet + 1;
  return { b, turn: s.turn === 'w' ? 'b' : 'w', quiet };
}

// 'w' | 'b' (vencedor) | 'empate' | null
export function winner(s) {
  if (s.quiet >= 40) return 'empate';
  if (!legalMoves(s).length) return s.turn === 'w' ? 'b' : 'w';
  return null;
}

function evaluate(s) {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.b[i];
    if (!p) continue;
    const r = i >> 3, c = i & 7;
    let val = isKing(p) ? 320 : 100 + (sideOf(p) === 'w' ? (7 - r) : r) * 4;
    if (!isKing(p) && (c === 0 || c === 7)) val += 4;
    if (!isKing(p) && (r === 0 || r === 7) && ((sideOf(p) === 'w' && r === 7) || (sideOf(p) === 'b' && r === 0))) val += 6; // defesa da última linha
    v += sideOf(p) === 'w' ? val : -val;
  }
  return s.turn === 'w' ? v : -v;
}

function negamax(s, depth, alpha, beta) {
  const moves = legalMoves(s);
  if (!moves.length) return -100000 - depth;
  if (depth === 0) return evaluate(s);
  for (const m of moves) {
    const sc = -negamax(makeMove(s, m), depth - 1, -beta, -alpha);
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

export function bestMove(s, depth = 5) {
  const moves = legalMoves(s);
  let best = null, bestScore = -Infinity;
  for (const m of moves) {
    const sc = -negamax(makeMove(s, m), depth - 1, -Infinity, Infinity) + Math.random() * 6;
    if (sc > bestScore) { bestScore = sc; best = m; }
  }
  return best;
}
