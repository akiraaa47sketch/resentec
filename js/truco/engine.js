// ============================================================================
// MOTOR DO TRUCO PAULISTA — engine.js
// Regras portadas do trutec (backend/server.js), agora rodando offline no
// navegador contra bots. Nada de rede: a mesa do bar é toda local.
//
//  - 40 cartas (sem 8, 9, 10), força: 4 5 6 7 Q J K A 2 3
//  - Manilha = carta seguinte à vira (regra da casa: vira 2 ou 3 => manilha 4)
//  - Força da manilha por naipe: ouros < espadas < copas < paus
//  - Melou (empate na 1ª vaza sem ninguém ter ganhado): cada um mostra a maior
//    carta que ainda tem — a maior leva a mão
//  - Truco 3, seis 6, nove 9, doze 12; quem pediu não aumenta de novo sem resposta
//  - Mão de 11: ninguém pede truco; partida vai até 12
// ============================================================================

export const SUITS = ['ouros', 'espadas', 'copas', 'paus'];
export const SUIT_SYMBOLS = { ouros: '♦', espadas: '♠', copas: '♥', paus: '♣' };
export const SUIT_COLOR = { ouros: 'red', espadas: 'black', copas: 'red', paus: 'black' };
export const RANK_ORDER = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
export const MANILHA_SUIT_STRENGTH = { ouros: 0, espadas: 1, copas: 2, paus: 3 };

export const STAKE_SEQUENCE = [1, 3, 6, 9, 12];
export const STAKE_LABEL = { 1: 'valendo 1', 3: 'TRUCO', 6: 'SEIS', 9: 'NOVE', 12: 'DOZE' };
export const NEXT_CALL_NAME = { 1: 'truco', 3: 'seis', 6: 'nove', 9: 'doze' };
export const LEVEL_VALUE = { truco: 3, seis: 6, nove: 9, doze: 12 };
export const VIRA_PICK_COUNT = 3;

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANK_ORDER) deck.push({ id: `${rank}-${suit}`, rank, suit });
  return deck;
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function rankIndex(rank) { return RANK_ORDER.indexOf(rank); }

export function manilhaRankFromVira(viraRank) {
  if (viraRank === '2' || viraRank === '3') return '4';
  return RANK_ORDER[(rankIndex(viraRank) + 1) % RANK_ORDER.length];
}

export function cardStrength(card, manilhaRank) {
  if (card.rank === manilhaRank) return 100 + MANILHA_SUIT_STRENGTH[card.suit];
  return rankIndex(card.rank);
}

// Só é empate ("melou") quando a carta mais forte aparece em times DIFERENTES.
export function evaluateEntries(entries, seatTeam) {
  let max = -1;
  for (const e of entries) if (e.strength > max) max = e.strength;
  const top = entries.filter(e => e.strength === max);
  const teams = new Set(top.map(e => seatTeam(e.seat)));
  if (teams.size > 1) return { tie: true, winnerSeat: null, winnerTeam: null };
  return { tie: false, winnerSeat: top[0].seat, winnerTeam: seatTeam(top[0].seat) };
}

// ---------------------------------------------------------------------------
// Room: o estado de uma partida. Mantém a mesma "forma" do Room do trutec pra
// que o bot (Monte Carlo) consiga clonar e simular a mão com as regras reais.
// Ordem de jogo: para a DIREITA (seat - 1).
// ---------------------------------------------------------------------------
export class Room {
  constructor(mode, players) {
    this.mode = mode; // '1v1' | '2v2'
    // players: [{ seat, team, name, isBot, persona }]
    this.players = players.map(p => ({ ...p, hand: [] }));
    this.deck = [];
    this.vira = null;
    this.manilhaRank = null;
    this.dealerSeat = -1;
    this.turnSeat = -1;
    this.leaderSeat = -1;
    this.table = [];
    this.tricks = [];
    this.score = [0, 0];
    this.stake = 1;
    this.lastRaiserTeam = null;
    this.pendingCall = null;
    this.maoNumber = 0;
    this.gameOver = false;
    this.hiddenCardBySeat = {};
    this.blind = false;
  }

  seatTeam(seat) { const p = this.playerBySeat(seat); return p ? p.team : seat % 2; }
  playerBySeat(seat) { return this.players.find(p => p.seat === seat); }
  teamName(team) {
    if (this.mode === '1v1') { const p = this.playerBySeat(team); return p ? p.name : `Time ${team + 1}`; }
    return team === 0 ? 'Sua dupla' : 'Dupla adversária';
  }

  startGame() {
    this.score = [0, 0];
    this.gameOver = false;
    const n = this.players.length;
    const starter = Math.floor(Math.random() * n);
    this.dealerSeat = (starter + 1) % n;   // quem abre é dealer - 1
    this.drawSeat = starter;
  }

  // Começa uma mão nova: embaralha e dá 3 cartas pra cada um. O vira é
  // escolhido depois (finishViraPick) entre as VIRA_PICK_COUNT cartas do topo.
  startMao() {
    this.maoNumber++;
    this.table = [];
    this.tricks = [];
    this.stake = 1;
    this.lastRaiserTeam = null;
    this.pendingCall = null;
    this.hiddenCardBySeat = {};
    this.blind = false;
    const n = this.players.length;
    this.leaderSeat = (this.dealerSeat - 1 + n) % n;
    this.turnSeat = this.leaderSeat;
    this.deck = shuffle(buildDeck());
    for (const p of this.players) p.hand = [];
    for (let i = 0; i < 3; i++) for (const p of this.players) p.hand.push(this.deck.pop());
    this.vira = null;
    this.manilhaRank = null;
  }

  // Situação da mão de 11: null | { type: 'peek', team } | { type: 'ferro' }
  mao11() {
    const t11 = [0, 1].filter(t => this.score[t] === 11);
    if (t11.length === 2) return { type: 'ferro' };
    if (t11.length === 1) return { type: 'peek', team: t11[0] };
    return null;
  }

  finishViraPick(index) {
    let i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= VIRA_PICK_COUNT) i = 0;
    this.vira = this.deck.splice(this.deck.length - 1 - i, 1)[0];
    this.manilhaRank = manilhaRankFromVira(this.vira.rank);
    return this.vira;
  }

  advanceDealer() { this.dealerSeat = (this.dealerSeat - 1 + this.players.length) % this.players.length; }
  trickStartIndex() { return this.tricks.length * this.players.length; }

  playCard(seat, cardId, hidden) {
    const player = this.playerBySeat(seat);
    const idx = player.hand.findIndex(c => c.id === cardId);
    if (idx === -1) return { error: 'Carta não encontrada na mão.' };
    const [card] = player.hand.splice(idx, 1);
    this.table.push({ seat, card, hidden: !!hidden });
    if (hidden) this.hiddenCardBySeat[seat] = true;
    const n = this.players.length;
    const playedThisTrick = this.table.length - this.trickStartIndex();
    if (playedThisTrick >= n) return this.resolveTrick();
    this.turnSeat = (seat - 1 + n) % n;
    return { ok: true };
  }

  resolveTrick() {
    const n = this.players.length;
    const startIdx = this.trickStartIndex();
    const plays = this.table.slice(startIdx, startIdx + n);
    // carta escondida (jogada de costas) não vale nada: perde pra qualquer carta aberta e nunca é revelada
    const outcome = evaluateEntries(
      plays.map(p => ({ seat: p.seat, strength: p.hidden ? -1 : cardStrength(p.card, this.manilhaRank) })),
      (seat) => this.seatTeam(seat)
    );
    const { tie, winnerTeam, winnerSeat } = outcome;
    this.tricks.push({ winnerTeam, winnerSeat, tie, plays });

    const wins = [0, 0];
    for (const t of this.tricks) if (!t.tie && t.winnerTeam !== null) wins[t.winnerTeam]++;

    // MELOU na primeira: mostra a maior carta da mão
    if (tie && wins[0] === 0 && wins[1] === 0 && this.players.every(p => p.hand.length > 0)) {
      const picks = this.players.map(p => {
        let bestCard = null, bestS = -1;
        for (const c of p.hand) { const st = cardStrength(c, this.manilhaRank); if (st > bestS) { bestS = st; bestCard = c; } }
        return { seat: p.seat, card: bestCard, strength: bestS };
      });
      const showdown = evaluateEntries(picks, (seat) => this.seatTeam(seat));
      if (!showdown.tie) {
        this.turnSeat = -1;
        return {
          ok: true, trickResult: this.tricks[this.tricks.length - 1], maoOver: true,
          maoWinnerTeam: showdown.winnerTeam,
          showdown: { picks, winnerSeat: showdown.winnerSeat, winnerTeam: showdown.winnerTeam }
        };
      }
    }

    let maoWinnerTeam = null;
    const t1 = this.tricks[0], t2 = this.tricks[1];
    if (this.tricks.length === 2 && t2.tie && !t1.tie) maoWinnerTeam = t1.winnerTeam;
    else if (this.tricks.length === 2 && t1.tie && !t2.tie) maoWinnerTeam = t2.winnerTeam;
    else if (wins[0] >= 2) maoWinnerTeam = 0;
    else if (wins[1] >= 2) maoWinnerTeam = 1;
    else if (this.tricks.length >= 3) {
      if (this.tricks[0].tie) {
        if (!this.tricks[1].tie) maoWinnerTeam = this.tricks[1].winnerTeam;
        else if (!this.tricks[2].tie) maoWinnerTeam = this.tricks[2].winnerTeam;
        else maoWinnerTeam = this.seatTeam(this.leaderSeat);
      } else if (wins[0] === wins[1]) maoWinnerTeam = this.tricks[0].winnerTeam;
      else maoWinnerTeam = wins[0] > wins[1] ? 0 : 1;
    }

    if (maoWinnerTeam !== null) {
      this.turnSeat = -1;
      return { ok: true, trickResult: this.tricks[this.tricks.length - 1], maoOver: true, maoWinnerTeam };
    }
    this.leaderSeat = tie ? this.leaderSeat : winnerSeat;
    this.turnSeat = this.leaderSeat;
    return { ok: true, trickResult: this.tricks[this.tricks.length - 1], maoOver: false };
  }

  finishMao(winnerTeam, points) {
    this.score[winnerTeam] = Math.min(12, this.score[winnerTeam] + points);
    this.advanceDealer();
    if (this.score[0] >= 12 || this.score[1] >= 12) this.gameOver = true;
    return this.gameOver;
  }

  canCall(seat) {
    const team = this.seatTeam(seat);
    if (this.score[0] === 11 || this.score[1] === 11) return false;
    if (this.pendingCall || this.lastRaiserTeam === team) return false;
    return !!STAKE_SEQUENCE[STAKE_SEQUENCE.indexOf(this.stake) + 1];
  }

  requestCall(seat, level) {
    const team = this.seatTeam(seat);
    if (this.score[0] === 11 || this.score[1] === 11) return { error: 'Na mão de 11 não pode pedir truco.' };
    if (this.pendingCall) return { error: 'Já existe um pedido pendente.' };
    if (this.lastRaiserTeam === team) return { error: 'Aguarde a resposta do adversário.' };
    const expectedNext = STAKE_SEQUENCE[STAKE_SEQUENCE.indexOf(this.stake) + 1];
    if (LEVEL_VALUE[level] !== expectedNext) return { error: 'Chamada inválida neste momento.' };
    const respondingTeam = team === 0 ? 1 : 0;
    this.pendingCall = {
      level, value: expectedNext, callingTeam: team, respondingTeam, callingSeat: seat,
      respondingSeat: this.responderSeatFor(seat), previousStake: this.stake
    };
    return { ok: true };
  }

  // Quem responde é o adversário à direita de quem pediu. Se ele for bot e o
  // parceiro for humano, o humano decide pela dupla.
  responderSeatFor(callerSeat) {
    const n = this.players.length;
    const nominal = (callerSeat + n - 1) % n;
    const p = this.playerBySeat(nominal);
    if (p && p.isBot && n === 4) {
      const partner = this.players.find(x => x.team === p.team && x.seat !== p.seat);
      if (partner && !partner.isBot) return partner.seat;
    }
    return nominal;
  }

  respondCall(seat, action) {
    const pc = this.pendingCall;
    if (!pc) return { error: 'Não há pedido pendente.' };
    if (this.seatTeam(seat) !== pc.respondingTeam) return { error: 'Você não pode responder a esta chamada.' };
    if (action === 'aceitar') {
      this.stake = pc.value;
      this.lastRaiserTeam = pc.callingTeam;
      this.pendingCall = null;
      return { ok: true, accepted: true };
    }
    if (action === 'fugir') {
      this.pendingCall = null;
      return { ok: true, ran: true, winnerTeam: pc.callingTeam, points: pc.previousStake };
    }
    if (action === 'aumentar') {
      const nextValue = STAKE_SEQUENCE[STAKE_SEQUENCE.indexOf(pc.value) + 1];
      if (!nextValue) return { error: 'Não é possível aumentar além de doze.' };
      const team = this.seatTeam(seat);
      this.pendingCall = {
        level: NEXT_CALL_NAME[pc.value], value: nextValue, callingTeam: team,
        respondingTeam: pc.callingTeam, callingSeat: seat, respondingSeat: this.responderSeatFor(seat),
        previousStake: pc.value
      };
      return { ok: true, reraised: true };
    }
    return { error: 'Ação inválida.' };
  }

  runAway(seat) {
    const team = this.seatTeam(seat);
    return { winnerTeam: team === 0 ? 1 : 0, points: this.stake };
  }
}
