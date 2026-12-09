// Física da sinuca em 2D (plano da mesa) com efeito na bola. Coordenadas locais em metros:
// x ao longo do comprimento, z na largura, origem no centro da mesa.
// Sem dependência do three.js — dá pra rodar no node pra testar e pro bot simular tacadas.
//
// Cada bola tem velocidade (vx, vz) e rotação (wx, wy, wz, eixo y pra cima).
//  - Deslizando: o atrito do pano age no ponto de contato até a bola "pegar" e rolar.
//    É isso que faz a bola puxar (efeito embaixo) e seguir (efeito em cima) depois do choque.
//  - Rolando: perde velocidade devagar.
//  - Efeito lateral (wy) muda o ângulo de saída na tabela e some aos poucos.
//  - Tabelas e bicos das caçapas são segmentos: a bola pode bater no bico e não entrar.

export const T = {
  L: 2.24, W: 1.12,           // área de jogo
  R: 0.0286,                  // raio da bola (57,2 mm)
  cornerR: 0.062, sideR: 0.056,
  g: 9.81,
  muSlide: 0.13,              // atrito de deslize bola-pano
  muRoll: 0.013,              // resistência ao rolamento
  drag: 0.05,                 // um pouquinho proporcional à velocidade (ar + pano)
  spinDecay: 9,               // perda do efeito lateral (rad/s²)
  cushionE: 0.8, cushionMu: 0.18,
  ballE: 0.94, ballMu: 0.03,  // ballMu: "throw" (a bola-alvo sai um tiquinho torta no corte)
  maxSpeed: 6.6,
  maxTip: 0.55                // ponto de batida máximo, em raios (0,5 R)
};

// Caçapas encaixadas na madeira, ATRÁS da linha das tabelas (como mesa de verdade): a boca é
// formada pelos bicos das borrachas e a bola só cai quando o centro dela passa da "garganta".
// Canto: centro 3,2 cm pra fora da quina do pano. Meio: 6,5 cm pra fora da tabela.
const CORNER_OUT = 0.032, SIDE_OUT = 0.065;
export const POCKETS = [
  { x: -T.L / 2 - CORNER_OUT, z: -T.W / 2 - CORNER_OUT, r: 0.05, corner: true },
  { x: 0, z: -T.W / 2 - SIDE_OUT, r: 0.05, corner: false },
  { x: T.L / 2 + CORNER_OUT, z: -T.W / 2 - CORNER_OUT, r: 0.05, corner: true },
  { x: -T.L / 2 - CORNER_OUT, z: T.W / 2 + CORNER_OUT, r: 0.05, corner: true },
  { x: 0, z: T.W / 2 + SIDE_OUT, r: 0.05, corner: false },
  { x: T.L / 2 + CORNER_OUT, z: T.W / 2 + CORNER_OUT, r: 0.05, corner: true }
];
// furos desenhados na mesa (um pouco maiores que o círculo de queda)
export const POCKET_HOLES = POCKETS.map(p => ({ x: p.x, z: p.z, r: p.corner ? 0.06 : 0.056, corner: p.corner }));
// pontos pra onde mirar (meio da garganta, já pra dentro da boca)
export const POCKET_AIM = POCKETS.map(p => p.corner
  ? { x: Math.sign(p.x) * (T.L / 2 - 0.01), z: Math.sign(p.z) * (T.W / 2 - 0.01) }
  : { x: 0, z: Math.sign(p.z) * (T.W / 2 + 0.02) });

// beirada do buraco: faixa de 1,6 cm em volta do círculo de queda que "puxa" a bola pra dentro
const LIP = 0.016, LIP_ACC = 1.6;

export const HEAD_X = -T.L / 4;   // linha de saída (cabeceira)
export const FOOT_X = T.L / 4;    // ponto do triângulo

// geometria das tabelas (as mesmas medidas que o pool.js usa pra desenhar)
// Boca: canto 2 bolas de largura (bico a bico), meio 2,25. Os bicos FECHAM em direção ao buraco
// (ângulo de 142° no canto e 104° no meio, medida de mesa oficial): bola torta bate no bico e volta.
// cornerJaw/sideJaw = quanto a ponta de fora do bico anda (ao longo da tabela) em direção à caçapa.
export const CUSHION = { w: 0.045, cornerGap: 0.08, sideGap: 0.064, cornerJaw: 0.058, sideJaw: 0.011 };

// Segmentos das tabelas: [x1, z1, x2, z2]. A bola (centro) não chega a menos de R deles.
export const SEGMENTS = (() => {
  const { L, W } = T, { w, cornerGap: cg, sideGap: sg, cornerJaw: cj, sideJaw: sj } = CUSHION;
  const s = [];
  for (const sz of [-1, 1]) {
    const zi = sz * W / 2, zo = sz * (W / 2 + w);
    // dois pedaços de tabela comprida, com os bicos
    s.push([-L / 2 + cg, zi, -sg, zi], [-L / 2 + cg, zi, -L / 2 + cg - cj, zo], [-sg, zi, -sg + sj, zo]);
    s.push([sg, zi, L / 2 - cg, zi], [sg, zi, sg - sj, zo], [L / 2 - cg, zi, L / 2 - cg + cj, zo]);
  }
  for (const sx of [-1, 1]) {
    const xi = sx * L / 2, xo = sx * (L / 2 + w);
    s.push([xi, -W / 2 + cg, xi, W / 2 - cg], [xi, -W / 2 + cg, xo, -W / 2 + cg - cj], [xi, W / 2 - cg, xo, W / 2 - cg + cj]);
  }
  return s;
})();

export function makeBall(n, x, z) { return { n, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, potted: false, pocket: -1 }; }

// Triângulo do bola 8: a 8 no meio, uma lisa e uma listrada nos cantos de trás.
export function rack() {
  const balls = [makeBall(0, HEAD_X, 0)];
  const R = T.R + 0.0003;
  const rowDx = R * Math.sqrt(3);
  const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  shuffle(solids); shuffle(stripes);
  const order = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) order.push([r, k]);
  const slots = new Array(15).fill(null);
  slots[4] = 8;              // centro da 3ª linha
  slots[0] = solids.pop();   // ponta
  slots[10] = solids.pop();  // canto de trás esquerdo
  slots[14] = stripes.pop(); // canto de trás direito
  const rest = shuffle(solids.concat(stripes));
  for (let i = 0; i < 15; i++) if (slots[i] === null) slots[i] = rest.pop();
  order.forEach(([r, k], i) => {
    const x = FOOT_X + r * rowDx;
    const z = (k - r / 2) * 2 * R;
    balls.push(makeBall(slots[i], x + (Math.random() - 0.5) * 0.0004, z + (Math.random() - 0.5) * 0.0004));
  });
  return balls;
}

export function cloneBalls(balls) { return balls.map(b => ({ ...b })); }

const REST_V = 0.005, REST_W = 0.6;
export function moving(balls) {
  for (const b of balls) {
    if (b.potted) continue;
    if (b.vx * b.vx + b.vz * b.vz > REST_V * REST_V || Math.abs(b.wy) > REST_W) return true;
  }
  return false;
}

// Tacada: velocidade na direção `angle` e efeito pelo ponto de batida.
// side: -1 (esquerda) .. 1 (direita); vert: -1 (embaixo, puxa) .. 1 (em cima, segue).
export function strike(ball, angle, speed, side = 0, vert = 0) {
  const R = T.R;
  const dx = Math.cos(angle), dz = Math.sin(angle);
  // bater fora do centro "espirra" a bola um pouquinho pro lado oposto (squirt)
  const squirt = -side * 0.018 * Math.min(1, speed / 4);
  const ca = Math.cos(squirt), sa = Math.sin(squirt);
  const ux = dx * ca - dz * sa, uz = dx * sa + dz * ca;
  // tacada muito fora do centro perde força
  const off = Math.hypot(side, vert);
  const v = speed * (1 - 0.12 * off * off);
  ball.vx = ux * v; ball.vz = uz * v;
  // rotação = 5/(2R²) * (r x J): em cima = rolamento pra frente, lateral = wy
  const a = side * T.maxTip * R, b = vert * T.maxTip * R;
  const k = 2.5 * v / (R * R);
  // up x d = (dz, 0, -dx): em cima rola pra frente (wz = -vx/R); direita x d = +y
  ball.wx = k * b * uz;
  ball.wz = -k * b * ux;
  ball.wy = k * a;
}

function frictionStep(b, dt) {
  const { R, g } = T;
  const sp = Math.hypot(b.vx, b.vz);
  // velocidade do ponto de contato com o pano: u = v + w x (0,-R,0)
  let ux = b.vx + R * b.wz, uz = b.vz - R * b.wx;
  const us = Math.hypot(ux, uz);
  if (us > 0.01) {
    // deslizando: atrito constante contra o ponto de contato
    const a = T.muSlide * g;
    let h = dt;
    const tStop = us / (3.5 * a);
    if (tStop < h) h = tStop;
    const nx = ux / us, nz = uz / us;
    b.vx -= a * nx * h; b.vz -= a * nz * h;
    b.wx += 2.5 * a * nz / R * h;
    b.wz -= 2.5 * a * nx / R * h;
    if (h < dt) rollStep(b, dt - h);
  } else if (sp > 0) {
    rollStep(b, dt);
  }
  // efeito lateral morre aos poucos
  if (b.wy !== 0) {
    const d = T.spinDecay * dt * (Math.hypot(b.vx, b.vz) < 0.05 ? 3 : 1);
    b.wy = Math.abs(b.wy) <= d ? 0 : b.wy - Math.sign(b.wy) * d;
  }
}
function rollStep(b, dt) {
  const { R, g } = T;
  const sp = Math.hypot(b.vx, b.vz);
  if (sp <= 0) { b.wx = b.wz = 0; return; }
  const dec = (T.muRoll * g + T.drag * sp) * dt;
  const ns = sp - dec;
  if (ns < REST_V) { b.vx = b.vz = 0; b.wx = b.wz = 0; return; }
  b.vx *= ns / sp; b.vz *= ns / sp;
  b.wz = -b.vx / R; b.wx = b.vz / R;
}

function cushionHit(b, nx, nz, ev) {
  const { R } = T;
  const vn = b.vx * nx + b.vz * nz;
  if (vn >= 0) return;
  // tangente (horizontal) e escorregão do ponto de contato na borracha
  const tx = -nz, tz = nx;
  const vt = b.vx * tx + b.vz * tz;
  const slip = vt + R * b.wy;
  // tabela devolve menos quando a pancada é forte
  const e = Math.max(0.62, T.cushionE - 0.03 * Math.abs(vn));
  const Jn = -(1 + e) * vn;
  let Jt = -slip / 3.5;
  const maxJt = T.cushionMu * Jn;
  if (Jt > maxJt) Jt = maxJt; else if (Jt < -maxJt) Jt = -maxJt;
  b.vx += Jn * nx + Jt * tx;
  b.vz += Jn * nz + Jt * tz;
  b.wy += 2.5 * Jt / R;
  // o rolamento quase todo se perde no choque com a borracha (acima do centro da bola)
  b.wx *= 0.3; b.wz *= 0.3;
  if (ev) { ev.cushions++; ev.cushionHits.push(Math.abs(vn)); if (b.n === 0) ev.cueCushions++; }
}

function collideSegments(b, ev) {
  const R = T.R;
  for (let i = 0; i < SEGMENTS.length; i++) {
    const [x1, z1, x2, z2] = SEGMENTS[i];
    const sx = x2 - x1, sz = z2 - z1;
    const l2 = sx * sx + sz * sz;
    let t = ((b.x - x1) * sx + (b.z - z1) * sz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = x1 + sx * t, cz = z1 + sz * t;
    const dx = b.x - cx, dz = b.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= R * R || d2 === 0) continue;
    const d = Math.sqrt(d2);
    const nx = dx / d, nz = dz / d;
    b.x = cx + nx * R; b.z = cz + nz * R;
    cushionHit(b, nx, nz, ev);
  }
}

// Um passo de física. ev: ver newEvents()
export function step(balls, dt, ev) {
  // passos menores quando tem bola rápida (não deixa uma atravessar a outra)
  let vmax = 0;
  for (const b of balls) if (!b.potted) { const v = Math.abs(b.vx) + Math.abs(b.vz); if (v > vmax) vmax = v; }
  const n = Math.max(1, Math.ceil(vmax * dt / (0.45 * T.R)));
  const h = dt / n;
  for (let k = 0; k < n; k++) substep(balls, h, ev);
}

const contacts = [];
function substep(balls, dt, ev) {
  const { L, W, R } = T;
  for (const b of balls) {
    if (b.potted) continue;
    frictionStep(b, dt);
    b.x += b.vx * dt; b.z += b.vz * dt;
  }
  // bola-bola: junta os contatos e resolve todos juntos (impulsos sequenciais com várias
  // passadas). Assim, quando uma bola encosta em duas ao mesmo tempo (o triângulo na saída),
  // a força se divide entre elas em vez de atravessar o triângulo numa linha só.
  const C = contacts; C.length = 0;
  const slop = 0.0006;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.potted) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.potted) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const lim = 2 * R + slop;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 >= lim * lim || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      if (d < 2 * R) {
        const overlap = 2 * R - d;
        a.x -= nx * overlap / 2; a.z -= nz * overlap / 2;
        b.x += nx * overlap / 2; b.z += nz * overlap / 2;
      }
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; // > 0: aproximando
      if (rel <= 0 && d >= 2 * R) continue;
      C.push({ a, b, nx, nz, target: rel > 0.02 ? T.ballE * rel : 0, lam: 0, rel });
    }
  }
  if (C.length) {
    const iters = C.length > 1 ? 10 : 1;
    for (let it = 0; it < iters; it++) {
      for (const c of C) {
        const { a, b, nx, nz } = c;
        const sep = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; // > 0: afastando
        let dl = (c.target - sep) / 2;
        const old = c.lam;
        c.lam = Math.max(0, old + dl);
        dl = c.lam - old;
        if (dl === 0) continue;
        a.vx -= dl * nx; a.vz -= dl * nz;
        b.vx += dl * nx; b.vz += dl * nz;
      }
    }
    for (const c of C) {
      if (c.lam <= 1e-5) continue;
      const { a, b, nx, nz } = c;
      // throw: atrito entre as bolas empurra a bola-alvo um tico na direção do corte
      const tx = -nz, tz = nx;
      const slip = ((a.vx - b.vx) * tx + (a.vz - b.vz) * tz) + R * (a.wy + b.wy);
      const jt = Math.max(-T.ballMu * c.lam, Math.min(T.ballMu * c.lam, slip / 7));
      a.vx -= jt * tx; a.vz -= jt * tz;
      b.vx += jt * tx; b.vz += jt * tz;
      if (ev && c.rel > 0.002) {
        if (ev.firstHit === null && (a.n === 0 || b.n === 0)) ev.firstHit = a.n === 0 ? b.n : a.n;
        ev.hits.push(c.rel);
      }
    }
  }
  // tabelas e caçapas
  for (const b of balls) {
    if (b.potted) continue;
    for (let p = 0; p < POCKETS.length; p++) {
      const pk = POCKETS[p];
      const dx = b.x - pk.x, dz = b.z - pk.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < pk.r * pk.r) {
        b.potted = true; b.pocket = p; b.vx = b.vz = b.wx = b.wy = b.wz = 0;
        if (ev) ev.potted.push(b.n);
        break;
      }
      // beirada arredondada da ardósia: bola que chega devagarinho na beira do buraco rola pra dentro
      if (d2 < (pk.r + LIP) * (pk.r + LIP)) {
        const d = Math.sqrt(d2), k = LIP_ACC * (1 - (d - pk.r) / LIP) * dt / d;
        b.vx -= dx * k; b.vz -= dz * k;
      }
    }
    if (b.potted) continue;
    // perto das bordas: confere as tabelas e os bicos
    if (Math.abs(b.x) > L / 2 - 2 * R || Math.abs(b.z) > W / 2 - 2 * R) collideSegments(b, ev);
    // rede de segurança: se escapou da mesa, cai na caçapa mais perto
    if (Math.abs(b.x) > L / 2 + 0.05 || Math.abs(b.z) > W / 2 + 0.05) {
      let best = 0, bd = Infinity;
      POCKETS.forEach((pk, i) => { const d = Math.hypot(b.x - pk.x, b.z - pk.z); if (d < bd) { bd = d; best = i; } });
      b.potted = true; b.pocket = best; b.vx = b.vz = b.wx = b.wy = b.wz = 0;
      if (ev) ev.potted.push(b.n);
    }
  }
}

export function newEvents() { return { firstHit: null, cushions: 0, cueCushions: 0, potted: [], hits: [], cushionHits: [] }; }

// Simula até tudo parar (pro bot). Retorna os eventos.
export function simulate(balls, maxT = 14, dt = 1 / 200) {
  const ev = newEvents();
  let t = 0;
  while (t < maxT) {
    step(balls, dt, ev);
    t += dt;
    if (!moving(balls)) break;
  }
  return ev;
}

export function isSolid(n) { return n >= 1 && n <= 7; }
export function isStripe(n) { return n >= 9 && n <= 15; }
