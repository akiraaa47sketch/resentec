// Cabelos modelados em 3D (Quaternius "Ultimate Modular Men/Women", CC0), já encaixados na cabeça
// do boneco (extraídos e ajustados fora do jogo; veja assets/cabelos/CREDITOS.md).
// Formato: cabelos.json (índice) + cabelos.bin (posições Int16 em 1/10000 m, índices Uint16).
// Se não carregar, o avatar cai no cabelo procedural de sempre.
import * as THREE from 'three';

let index = null, bin = null;
try {
  const [j, b] = await Promise.all([
    fetch('assets/cabelos/cabelos.json').then(r => r.ok ? r.json() : null),
    fetch('assets/cabelos/cabelos.bin').then(r => r.ok ? r.arrayBuffer() : null)
  ]);
  if (j && b) { index = j; bin = b; }
} catch (e) { /* sem rede: fica no procedural */ }

const cache = new Map();
// peças do estilo: [{ geo, accent, color }] — a geometria é compartilhada (não descartar)
export function hairModel(name) {
  if (!index || !index.styles[name]) return null;
  if (cache.has(name)) return cache.get(name);
  const parts = index.styles[name].map(p => {
    const q = new Int16Array(bin, p.v, p.nv * 3), pos = new Float32Array(p.nv * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 10000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p.i, p.ni), 1));
    g.computeVertexNormals();
    g.userData.shared = true;
    return { geo: g, accent: !!p.accent, color: p.color };
  });
  cache.set(name, parts);
  return parts;
}
export const hasHairModels = () => !!index;
