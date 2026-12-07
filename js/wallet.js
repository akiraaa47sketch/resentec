// Carteira do jogador (fica salva no navegador). Ganha dinheiro vencendo os jogos.
const KEY = 'resentec.wallet';
let money = Number(localStorage.getItem(KEY));
if (!Number.isFinite(money) || money <= 0) money = 150;
const listeners = [];

function save() { try { localStorage.setItem(KEY, String(money)); } catch (e) { /* modo privado */ } }
function emit(delta, why) { for (const fn of listeners) fn(money, delta, why); }

export const wallet = {
  get money() { return money; },
  add(v, why) { money += v; save(); emit(v, why); },
  spend(v) { if (money < v) return false; money -= v; save(); emit(-v); return true; },
  onChange(fn) { listeners.push(fn); fn(money, 0); }
};
