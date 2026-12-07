// Física da sinuca em 2D (plano da mesa). Coordenadas locais em metros:
// x ao longo do comprimento, z na largura, origem no centro da mesa.
// Sem dependência do three.js — dá pra rodar no node pra testar e pro bot
// simular tacadas.

export const T = {
  L: 2.24, W: 1.12,           // área de jogo
  R: 0.0286,                  // raio da bola (57,2 mm)
  cornerR: 0.062, sideR: 0.056,
  rollDecel: 0.32,            // desaceleração de rolamento (m/s²)
  drag: 0.12,                 // atrito proporcional à velocidade
  cushionE: 0.78, ballE: 0.95,
  maxSpeed: 6.2
};

export const POCKETS = [
  { x: -T.L / 2, z: -T.W / 2, r: T.cornerR, corner: true },
  { x: 0, z: -T.W / 2 - 0.012, r: T.sideR, corner: false },
  { x: T.L / 2, z: -T.W / 2, r: T.cornerR, corner: true },
  { x: -T.L / 2, z: T.W / 2, r: T.cornerR, corner: true },
  { x: 0, z: T.W / 2 + 0.012, r: T.sideR, corner: false },
  { x: T.L / 2, z: T.W / 2, r: T.cornerR, corner: true }
];

export const HEAD_X = -T.L / 4;   // linha de saída (cabeceira)
export const FOOT_X = T.L / 4;    // ponto do triângulo

export function makeBall(n, x, z) { return { n, x, z, vx: 0, vz: 0, potted: false, pocket: -1, rot: 0 }; }

// Triângulo do bola 8: a 8 no meio, uma lisa e uma listrada nos cantos de trás.
export function rack() {
  const balls = [makeBall(0, HEAD_X, 0)];
  const R = T.R + 0.0004;
  const rowDx = R * Math.sqrt(3);
  const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  shuffle(solids); shuffle(stripes);
  // posições: linha r tem r+1 bolas
  const order = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) order.push([r, k]);
  const slots = new Array(15).fill(null);
  slots[4] = 8; // centro da 3ª linha
  slots[0] = solids.pop(); // ponta
  slots[10] = solids.pop(); // canto de trás esquerdo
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

export function moving(balls) {
  for (const b of balls) if (!b.potted && (b.vx * b.vx + b.vz * b.vz) > 1e-6) return true;
  return false;
}

// Um passo de física. events: { firstHit, cushions, potted: [], hits: [{speed}], cushionHits: [{speed}] }
export function step(balls, dt, ev) {
  const { L, W, R } = T;
  for (const b of balls) {
    if (b.potted) continue;
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0) {
      const dec = (T.rollDecel + T.drag * sp) * dt;
      const ns = Math.max(0, sp - dec);
      if (ns < 0.004) { b.vx = 0; b.vz = 0; }
      else { b.vx *= ns / sp; b.vz *= ns / sp; }
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.rot += ns * dt / R;
    }
  }
  // bola-bola
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.potted) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.potted) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= 4 * R * R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      const overlap = 2 * R - d;
      a.x -= nx * overlap / 2; a.z -= nz * overlap / 2;
      b.x += nx * overlap / 2; b.z += nz * overlap / 2;
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (rel <= 0) continue;
      const imp = rel * (1 + T.ballE) / 2;
      a.vx -= imp * nx; a.vz -= imp * nz;
      b.vx += imp * nx; b.vz += imp * nz;
      if (ev) {
        if (ev.firstHit === null && (a.n === 0 || b.n === 0)) ev.firstHit = a.n === 0 ? b.n : a.n;
        ev.hits.push(rel);
      }
    }
  }
  // tabelas e caçapas
  for (const b of balls) {
    if (b.potted) continue;
    // caçapa?
    for (let p = 0; p < POCKETS.length; p++) {
      const pk = POCKETS[p];
      const dx = b.x - pk.x, dz = b.z - pk.z;
      if (dx * dx + dz * dz < pk.r * pk.r) {
        b.potted = true; b.pocket = p; b.vx = 0; b.vz = 0;
        if (ev) ev.potted.push(b.n);
        break;
      }
    }
    if (b.potted) continue;
    const nearCornerX = Math.abs(b.x) > L / 2 - 0.075;
    const nearCornerZ = Math.abs(b.z) > W / 2 - 0.075;
    const inCornerJaw = nearCornerX && nearCornerZ;
    const inSideJaw = Math.abs(b.x) < 0.058;
    // tabelas compridas (z)
    if (!inCornerJaw && !inSideJaw) {
      if (b.z - R < -W / 2 && b.vz < 0) { b.z = -W / 2 + R; b.vz = -b.vz * T.cushionE; b.vx *= 0.95; if (ev) { ev.cushions++; ev.cushionHits.push(Math.abs(b.vz)); } }
      if (b.z + R > W / 2 && b.vz > 0) { b.z = W / 2 - R; b.vz = -b.vz * T.cushionE; b.vx *= 0.95; if (ev) { ev.cushions++; ev.cushionHits.push(Math.abs(b.vz)); } }
    }
    if (!inCornerJaw) {
      if (b.x - R < -L / 2 && b.vx < 0) { b.x = -L / 2 + R; b.vx = -b.vx * T.cushionE; b.vz *= 0.95; if (ev) { ev.cushions++; ev.cushionHits.push(Math.abs(b.vx)); } }
      if (b.x + R > L / 2 && b.vx > 0) { b.x = L / 2 - R; b.vx = -b.vx * T.cushionE; b.vz *= 0.95; if (ev) { ev.cushions++; ev.cushionHits.push(Math.abs(b.vx)); } }
    }
    // boca da caçapa: se passou muito do limite, cai (rede de segurança)
    if (Math.abs(b.x) > L / 2 + 0.03 || Math.abs(b.z) > W / 2 + 0.035) {
      let best = 0, bd = Infinity;
      POCKETS.forEach((pk, i) => { const d = Math.hypot(b.x - pk.x, b.z - pk.z); if (d < bd) { bd = d; best = i; } });
      b.potted = true; b.pocket = best; b.vx = 0; b.vz = 0;
      if (ev) ev.potted.push(b.n);
    }
    // bico da caçapa lateral: quica nas "quinas" (cilindros) da boca
    if (inSideJaw && Math.abs(b.z) + R > W / 2) {
      for (const sx of [-0.058, 0.058]) {
        const cz = Math.sign(b.z) * (W / 2 + 0.01);
        const dx = b.x - sx, dz = b.z - cz;
        const d = Math.hypot(dx, dz), min = R + 0.012;
        if (d < min && d > 0) {
          const nx = dx / d, nz = dz / d;
          b.x = sx + nx * min; b.z = cz + nz * min;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) { b.vx -= (1 + T.cushionE) * vn * nx; b.vz -= (1 + T.cushionE) * vn * nz; }
        }
      }
    }
  }
}

export function newEvents() { return { firstHit: null, cushions: 0, potted: [], hits: [], cushionHits: [] }; }

// Simula até tudo parar (pro bot). Retorna os eventos.
export function simulate(balls, maxT = 14, dt = 1 / 240) {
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
