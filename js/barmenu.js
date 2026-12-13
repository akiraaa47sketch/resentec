// Cardápio do Seu Zé: lousa de giz com os preços e uma comanda de papel com o detalhe.
import * as SND from './audio.js';

// teor: quanto "sobe" (0 = nada, 10 = apaga). Café baixa.
export const CATALOG = [
  { cat: 'CERVEJAS', items: [
    { id: 'chopp', name: 'Chopp Gelado', price: 8, teor: 1, desc: 'Colarinho de dois dedos, do jeito que o Seu Zé tira.' },
    { id: 'lata', name: 'Cerveja Lata', price: 6, teor: 1, desc: 'Trincando. Vem com guardanapo pra segurar.' },
    { id: 'longneck', name: 'Long Neck Importada', price: 12, teor: 1.2, desc: 'Pra quem quer pagar de chique na sinuca.' },
    { id: 'preta', name: 'Cerveja Preta', price: 10, teor: 1.5, desc: 'Docinha, encorpada. Engana bem.' },
    { id: 'ipa', name: 'IPA da Casa', price: 14, teor: 1.8, desc: 'Amarga que nem derrota no truco.' },
    { id: 'litrao', name: 'Litrão pra Dividir', price: 15, teor: 2.5, desc: 'Era pra dividir. Era.' }
  ] },
  { cat: 'DRINKS', items: [
    { id: 'caipirinha', name: 'Caipirinha de Limão', price: 16, teor: 3, desc: 'Cachaça, limão, açúcar e gelo. Patrimônio nacional.' },
    { id: 'caipiroska', name: 'Caipiroska de Morango', price: 18, teor: 3, desc: 'Vodka com morango amassado. Desce fácil demais.' },
    { id: 'batida', name: 'Batida de Coco', price: 14, teor: 2.5, desc: 'Leite condensado, coco e pinga. Perigosa.' },
    { id: 'rabodegalo', name: 'Rabo de Galo', price: 12, teor: 3.5, desc: 'Cachaça com vermute. Clássico de balcão.' },
    { id: 'cuba', name: 'Cuba Libre', price: 18, teor: 3, desc: 'Rum, cola e limão. Revolução no copo.' },
    { id: 'gintonica', name: 'Gin Tônica', price: 22, teor: 3, desc: 'Com pepino e pimenta rosa, que o bar é chique.' },
    { id: 'quentao', name: 'Quentão', price: 10, teor: 2.5, desc: 'Gengibre, canela, cravo e pinga quente.' },
    { id: 'sunset', name: 'Vice Sunset', price: 25, teor: 4.5, desc: 'Laranja, rosa e roxo em camadas. Sobe que nem foguete.' }
  ] },
  { cat: 'DOSES', items: [
    { id: 'pinga', name: 'Pinga da Roça', price: 5, teor: 4.5, desc: 'Do alambique do primo do Seu Zé. Sem rótulo.' },
    { id: 'envelhecida', name: 'Cachaça Envelhecida', price: 12, teor: 4, desc: 'Três anos no barril de amburana.' },
    { id: 'conhaque', name: 'Conhaque de Alcatrão', price: 6, teor: 4.5, desc: 'Esquenta o peito e apaga a memória.' },
    { id: 'vodka', name: 'Dose de Vodka', price: 10, teor: 4.5, desc: 'Gelada, de uma vez só.' },
    { id: 'whisky', name: 'Whisky 12 Anos', price: 28, teor: 5, desc: 'Com duas pedras de gelo. Pra fechar negócio.' },
    { id: 'tequila', name: 'Tequila com Sal e Limão', price: 15, teor: 5, desc: 'Lambe, vira, chupa. Nessa ordem.' },
    { id: 'steinhaeger', name: 'Steinhaeger', price: 9, teor: 5, desc: 'Copinho de barro e um chopp do lado.' },
    { id: 'absinto', name: 'Absinto Verde', price: 35, teor: 8, desc: 'A fada verde manda lembranças.' },
    { id: 'mataleao', name: 'Mata-Leão do Seu Zé', price: 40, teor: 10, desc: 'Receita secreta. Ninguém lembra do que aconteceu depois.' }
  ] },
  { cat: 'SEM ÁLCOOL', items: [
    { id: 'agua', name: 'Água com Gás', price: 3, teor: -0.5, desc: 'Hidrata. Seu fígado agradece.' },
    { id: 'guarana', name: 'Guaraná', price: 5, teor: 0, desc: 'Lata estupidamente gelada.' },
    { id: 'cola', name: 'Refri de Cola', price: 5, teor: 0, desc: 'Com gelo e limão.' },
    { id: 'suco', name: 'Suco de Laranja', price: 7, teor: 0, desc: 'Espremido na hora.' },
    { id: 'coco', name: 'Água de Coco', price: 6, teor: -0.5, desc: 'Direto do coco, com canudinho.' },
    { id: 'cafe', name: 'Café Preto', price: 4, teor: -2, desc: 'Passado no coador de pano. Dá uma acordada.' }
  ] },
  { cat: 'TABACARIA', items: [
    { id: 'avulso', name: 'Cigarro Avulso', price: 2, cigs: 1, desc: 'Um só, pra dar uma tragada lá fora. Ou aqui mesmo.' },
    { id: 'maco', name: 'Maço de Cigarro', price: 12, cigs: 20, desc: 'Vinte unidades. O Seu Zé desaprova, mas vende.' },
    { id: 'palheiro', name: 'Palheiro', price: 4, cigs: 1, kind: 'palheiro', desc: 'Enrolado na palha de milho. Cheiro de fazenda.' },
    { id: 'charuto', name: 'Charuto Cubano', price: 20, cigs: 1, kind: 'charuto', desc: 'Pra comemorar vitória na sinuca.' }
  ] }
];

export function createBarMenu({ wallet, onBuy, onClose, canBuy = () => true, onFull = () => {} }) {
  const el = document.getElementById('bar-menu');
  const tabsEl = el.querySelector('.gm-tabs');
  const listEl = el.querySelector('.gm-list');
  const det = el.querySelector('.gm-detail');
  const moneyEl = el.querySelector('.gm-money');
  let cat = 0, idx = 0, open = false;

  function render() {
    tabsEl.innerHTML = '';
    CATALOG.forEach((c, i) => {
      const t = document.createElement('div');
      t.className = 'gm-tab' + (i === cat ? ' on' : '');
      t.textContent = c.cat.charAt(0) + c.cat.slice(1).toLowerCase();
      t.onclick = () => { cat = i; idx = 0; SND.play('click', 0.4); render(); };
      tabsEl.appendChild(t);
    });
    listEl.innerHTML = '';
    const items = CATALOG[cat].items;
    items.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'gm-row' + (i === idx ? ' on' : '') + (wallet.money < it.price ? ' poor' : '');
      row.innerHTML = `<span>${it.name}</span><b>${it.price}</b>`;
      row.onmouseenter = () => { if (idx !== i) { idx = i; render(); } };
      row.onclick = () => { idx = i; buy(); };
      listEl.appendChild(row);
    });
    const it = items[idx];
    const teor = it.teor === undefined ? null : it.teor;
    const segs = teor === null ? '' : Array.from({ length: 10 }, (_, k) => `<i class="${k < Math.round(Math.max(0, teor)) ? 'on' : ''}${k >= 7 ? ' hot' : ''}"></i>`).join('');
    const poor = wallet.money < it.price;
    det.innerHTML = `
      <div class="gm-dname">${it.name}</div>
      <div class="gm-ddesc">${it.desc}</div>
      ${teor !== null ? `<div class="gm-stat"><span>Teor</span><div class="gm-bar">${segs}</div></div>
      <div class="gm-warn${teor >= 7 ? ' hot' : ''}">${teor >= 7 ? 'Vai ficar chapadão' : teor >= 4 ? 'Bate forte' : teor > 0 ? 'De boa' : teor < 0 ? 'Corta o porre' : 'Zero álcool'}</div>` :
        `<div class="gm-stat"><span>Quantidade</span><b>${it.cigs} ${it.cigs > 1 ? 'unidades' : 'unidade'}</b></div><div class="gm-warn">Vai pro inventário, F acende</div>`}
      <div class="gm-price"><span>${poor ? `Faltam R$ ${it.price - wallet.money}` : 'Enter compra'}</span><b>R$ ${it.price}</b></div>`;
    moneyEl.textContent = `você tem R$ ${wallet.money}`;
    const on = listEl.children[idx];
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }

  function buy() {
    const it = CATALOG[cat].items[idx];
    if (!canBuy(it)) { SND.play('err', 0.5); onFull(it); return; }
    if (!wallet.spend(it.price)) { SND.play('err', 0.5); el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 400); return; }
    SND.play('ok', 0.4); SND.coin();
    onBuy(it);
    render();
  }

  function onKey(e) {
    if (!open) return;
    const items = CATALOG[cat].items;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { idx = (idx + 1) % items.length; SND.play('click', 0.25); render(); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') { idx = (idx - 1 + items.length) % items.length; SND.play('click', 0.25); render(); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyE') { cat = (cat + 1) % CATALOG.length; idx = 0; SND.play('click', 0.3); render(); }
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyQ') { cat = (cat - 1 + CATALOG.length) % CATALOG.length; idx = 0; SND.play('click', 0.3); render(); }
    else if (e.code === 'Enter' || e.code === 'Space') buy();
    else if (e.code === 'Escape' || e.code === 'Backspace') close();
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  window.addEventListener('keydown', onKey, true);
  el.querySelector('.gm-close').onclick = () => close();

  function show() { open = true; el.classList.remove('hidden'); render(); }
  function close() { if (!open) return; open = false; el.classList.add('hidden'); onClose(); }
  return { show, close, get open() { return open; } };
}
