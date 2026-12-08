// Expressões do jogador: menu (tecla X ou 😀 no canto) e retratinho do rosto no HUD,
// pra ver a própria cara mesmo em 1ª pessoa.
import { drawFace, EXPRESSIONS, EXPRESSION_LABELS } from './avatarFace.js';

const big = document.createElement('canvas');
big.width = big.height = 512;

// cabeça redonda com o rosto e uma calota de cabelo por cima
export function drawPortrait(c, L, expr = null) {
  const g = c.getContext('2d'), w = c.width;
  const cx = w / 2, cy = w * 0.53, r = w * 0.45;
  g.clearRect(0, 0, w, w);
  g.fillStyle = L.skin; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  drawFace(big, L, 0, expr);
  // o decalque do rosto tem 0.56 m numa cabeça de 0.67 m, com o meio 5 cm abaixo do centro
  // (com zoom: no ícone pequeno os traços precisam aparecer)
  const Z = 1.4, s = 2 * r * (0.56 / 0.67) * Z;
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.drawImage(big, cx - s / 2, cy + 2 * r * (0.05 / 0.67) * Z - s / 2, s, s);
  g.restore();
  if (L.hair !== 'careca' && L.hair !== 'raspado' && L.hair !== 'calvo') {
    g.fillStyle = L.hairColor;
    g.beginPath(); g.moveTo(cx - r * 1.05, cy + r * 0.05);
    g.arc(cx, cy, r * 1.06, Math.PI, Math.PI * 2);
    g.lineTo(cx + r * 1.05, cy + r * 0.05);
    g.quadraticCurveTo(cx + r * 0.85, cy - r * 0.95, cx, cy - r * 0.78);
    g.quadraticCurveTo(cx - r * 0.85, cy - r * 0.95, cx - r * 1.05, cy + r * 0.05);
    g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(1, w / 40);
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
}

export function createEmotes({ getLook, getExpression, onPick }) {
  // menu
  const root = document.createElement('div');
  root.id = 'emotes'; root.className = 'overlay hidden';
  root.innerHTML = `<div class="panel picker emotes">
      <h2>😀 Expressões</h2>
      <p class="pk-sub">Escolha uma cara. Dura alguns segundos (aperte <b>V</b> pra se ver em 3ª pessoa).</p>
      <div class="pk-grid"></div>
      <div class="row pk-foot"><span class="pk-free">Atalho: X</span><button class="btn small" data-em="close">Fechar</button></div>
    </div>`;
  document.body.appendChild(root);
  const grid = root.querySelector('.pk-grid');
  let closeCb = null;
  function open(onClose) {
    closeCb = onClose;
    grid.innerHTML = '';
    const L = getLook();
    for (const name of [null, ...Object.keys(EXPRESSIONS)]) {
      const b = document.createElement('button');
      b.className = 'pk-item em-item';
      const cv = document.createElement('canvas'); cv.width = cv.height = 96;
      drawPortrait(cv, L, name);
      const nm = document.createElement('span'); nm.className = 'pk-nm'; nm.textContent = name ? EXPRESSION_LABELS[name] : 'Normal';
      b.append(cv, nm);
      b.onclick = () => { onPick(name); close(); };
      grid.appendChild(b);
    }
    root.classList.remove('hidden');
  }
  function close() {
    if (root.classList.contains('hidden')) return;
    root.classList.add('hidden');
    const cb = closeCb; closeCb = null;
    if (cb) cb();
  }
  root.querySelector('[data-em="close"]').onclick = () => close();

  // retratinho no HUD (redesenha só quando muda a cara ou o visual)
  const face = document.getElementById('hud-face');
  let key = '';
  function update() {
    if (!face) return;
    const L = getLook(), ex = getExpression();
    const k = JSON.stringify(L) + '|' + ex;
    if (k === key) return;
    key = k;
    drawPortrait(face, L, ex);
    face.title = 'Sua cara: ' + (ex ? EXPRESSION_LABELS[ex] : 'normal') + ' (X pra mudar)';
  }
  return { open, close, update, get isOpen() { return !root.classList.contains('hidden'); } };
}
