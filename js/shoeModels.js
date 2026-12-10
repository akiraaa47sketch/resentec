// Calçados modelados em 3D (Quaternius "Ultimate Modular Men/Women", CC0), já encaixados no pé
// do boneco: alargados pro pé gordinho e com o cano aberto na grossura da perna (extraídos
// fora do jogo; veja assets/calcados/CREDITOS.md).
// Formato: calcados.json (índice) + calcados.bin (posições Int16 em 1/10000 m, índices Uint16),
// um pé só (o esquerdo, +x); o direito é o espelho. Cada parte tem um papel:
//   main = cor escolhida do calçado, sole = sola/detalhe claro, dark = cor escolhida mais escura,
//   skin = pele do boneco (chinelo, sapatilha).
// Se não carregar, o avatar usa os calçados procedurais de antes.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

let index = null, bin = null;
try {
  const [j, b] = await Promise.all([
    fetch('assets/calcados/calcados.json').then(r => r.ok ? r.json() : null),
    fetch('assets/calcados/calcados.bin').then(r => r.ok ? r.arrayBuffer() : null)
  ]);
  if (j && b) { index = j; bin = b; }
} catch (e) { /* sem rede: fica no procedural */ }

const cache = new Map();
// partes do calçado: [{ geo, role }] — geometria compartilhada (não descartar)
export function shoeModel(name) {
  if (!index || !index.styles[name]) return null;
  if (cache.has(name)) return cache.get(name);
  const parts = index.styles[name].map(p => {
    const q = new Int16Array(bin, p.v, p.nv * 3), pos = new Float32Array(p.nv * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 10000;
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p.i, p.ni).slice(), 1));
    // junta os vértices repetidos pra sombrear liso, combinando com o boneco de massinha
    g = mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    g.userData.shared = true;
    return { geo: g, role: p.role };
  });
  cache.set(name, parts);
  return parts;
}
export const hasShoeModels = () => !!index;
