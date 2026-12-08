// Móveis e objetos modelados em 3D (KayKit Restaurant/Furniture Bits e Quaternius Ultimate House
// Interior, todos CC0 — veja assets/modelos/CREDITOS.md), juntados num GLB só: um nó por modelo.
// prop(nome, opções) devolve um clone já encaixado: pé no chão (y = 0), centrado em x/z,
// escalado pro tamanho pedido e, se quiser, com partes da textura recoloridas.
// Se o arquivo não carregar, prop() devolve null e o jogo usa a versão procedural de sempre.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const nodes = new Map();
try {
  const gltf = await new GLTFLoader().loadAsync('assets/modelos/moveis.glb');
  for (const n of gltf.scene.children) {
    n.position.set(0, 0, 0);
    n.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m && m.isMeshStandardMaterial) { m.roughness = Math.max(m.roughness, 0.7); m.metalness = Math.min(m.metalness, 0.15); }
    });
    nodes.set(n.name, n);
  }
} catch (e) { console.warn('móveis 3D não carregaram, ficando no procedural', e); }

export const hasModels = () => nodes.size > 0;

// células das texturas-atlas (coordenadas de UV, 0..1, origem em cima à esquerda)
// restaurante: grade 8 × 4
export const RC = (col, row) => [col / 8, row / 4, (col + 1) / 8, (row + 1) / 4];
export const AREA = {
  mesaTampo: RC(6, 3),        // laranja das mesas / balcões
  metalClaro: RC(3, 0),       // pé das mesas, inox
  fogaoCorpo: RC(1, 1),       // vermelho do fogão
  sofa: [0, 0.25, 0.25, 0.5], // amarelo do sofá (atlas de móveis)
  almofada: [0.25, 0.25, 0.5, 0.5],
  cupula: [0, 0.5, 0.25, 0.75],
  madeira: [0, 0, 0.375, 0.25]
};

// ---------------------------------------------------------------- recolorir a textura (cache)
const texCache = new Map(), matCache = new Map();
// cor em sRGB (o canvas trabalha em sRGB; THREE.Color guarda em linear)
function hexRGB(h) { const t = {}; new THREE.Color(h).getRGB(t, THREE.SRGBColorSpace); return [t.r * 255, t.g * 255, t.b * 255]; }
function recolorTexture(tex, list) {
  const key = tex.uuid + JSON.stringify(list);
  if (texCache.has(key)) return texCache.get(key);
  const img = tex.image, W = img.width, H = img.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  for (const [rect, to] of list) {
    const x0 = Math.round(rect[0] * W), y0 = Math.round(rect[1] * H);
    const w = Math.round((rect[2] - rect[0]) * W), h = Math.round((rect[3] - rect[1]) * H);
    const d = ctx.getImageData(x0, y0, w, h), p = d.data;
    // luminância média do pedaço: o gradiente original vira um gradiente da cor nova
    let sum = 0;
    for (let i = 0; i < p.length; i += 4) sum += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
    const mean = Math.max(1, sum / (p.length / 4));
    const [r, g, b] = hexRGB(to);
    for (let i = 0; i < p.length; i += 4) {
      const k = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / mean;
      p[i] = Math.min(255, r * k); p[i + 1] = Math.min(255, g * k); p[i + 2] = Math.min(255, b * k);
    }
    ctx.putImageData(d, x0, y0);
  }
  const t = new THREE.CanvasTexture(cv);
  t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.magFilter = tex.magFilter; t.minFilter = tex.minFilter;
  texCache.set(key, t);
  return t;
}
// máscara de brilho: só a área pedida acende (cúpula de abajur, por exemplo)
function glowTexture(tex, area) {
  const key = 'glow' + tex.uuid + area.join();
  if (texCache.has(key)) return texCache.get(key);
  const W = tex.image.width, H = tex.image.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; ctx.fillRect(area[0] * W, area[1] * H, (area[2] - area[0]) * W, (area[3] - area[1]) * H);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = tex.flipY; t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
function recolorMaterial(m, list, glow) {
  if (!m.map) return m;
  const key = m.uuid + JSON.stringify(list) + JSON.stringify(glow);
  if (!matCache.has(key)) {
    const n = m.clone();
    if (list) n.map = recolorTexture(m.map, list);
    if (glow) { n.emissiveMap = glowTexture(m.map, glow[0]); n.emissive = new THREE.Color(glow[1]); n.emissiveIntensity = glow[2] ?? 0.6; }
    matCache.set(key, n);
  }
  return matCache.get(key);
}

// ---------------------------------------------------------------- prop
// opções:
//   size: [w, h, d] — encaixa cada eixo (depois da rotação ry); null num eixo = acompanha a altura
//   height: h — escala uniforme pela altura;  scale: s — escala uniforme fixa
//   ry: giro em volta de y antes de encaixar;  recolor: [[área, '#cor'], ...]
//   glow: [área, '#cor', intensidade] — aquela parte da textura brilha (cúpulas)
//   tint: '#cor' — multiplica a cor de todos os materiais (pros modelos sem textura)
export function prop(name, { size = null, height = null, scale = null, ry = 0, recolor = null, tint = null, glow = null } = {}) {
  const src = nodes.get(name);
  if (!src) return null;
  const inner = src.clone(true);
  inner.rotation.y = ry;
  if (recolor || tint || glow) inner.traverse(o => {
    if (!o.isMesh) return;
    if (recolor || glow) o.material = recolorMaterial(o.material, recolor, glow);
    if (tint) { const key = o.material.uuid + tint; if (!matCache.has(key)) { const n = o.material.clone(); n.color.multiply(new THREE.Color(tint)); matCache.set(key, n); } o.material = matCache.get(key); }
  });
  const pivot = new THREE.Group();
  pivot.add(inner);
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(pivot);
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  let sx = 1, sy = 1, sz = 1;
  if (scale) sx = sy = sz = scale;
  else if (height) sx = sy = sz = height / s.y;
  else if (size) {
    sy = size[1] ? size[1] / s.y : null;
    sx = size[0] ? size[0] / s.x : null;
    sz = size[2] ? size[2] / s.z : null;
    const u = sy || sx || sz || 1;
    sx ??= u; sy ??= u; sz ??= u;
  }
  inner.position.set(-c.x, -box.min.y, -c.z);
  pivot.scale.set(sx, sy, sz);
  const out = new THREE.Group();
  out.add(pivot);
  out.userData.size = new THREE.Vector3(s.x * sx, s.y * sy, s.z * sz);
  return out;
}

// coloca no cenário de uma vez: posição e giro
export function placeProp(scene, name, x, y, z, rot = 0, opts = {}) {
  const g = prop(name, opts);
  if (!g) return null;
  g.position.set(x, y, z);
  g.rotation.y = rot;
  scene.add(g);
  return g;
}
