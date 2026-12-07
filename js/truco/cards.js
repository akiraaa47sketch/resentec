// Desenho das cartas (canvas) e malhas 3D de carta (frente e verso).
import * as THREE from 'three';
import { SUIT_SYMBOLS, SUIT_COLOR } from './engine.js';

export const CW = 0.088, CH = 0.123;
const PX_W = 256, PX_H = 358;

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

export function drawFace(card, { manilha = false } = {}) {
  const c = document.createElement('canvas'); c.width = PX_W; c.height = PX_H;
  const g = c.getContext('2d');
  g.fillStyle = '#00000000'; g.clearRect(0, 0, PX_W, PX_H);
  roundRect(g, 2, 2, PX_W - 4, PX_H - 4, 22);
  g.fillStyle = '#fbf7ec'; g.fill();
  g.lineWidth = manilha ? 10 : 3;
  g.strokeStyle = manilha ? '#e0a400' : '#c9bfa8';
  g.stroke();
  const col = SUIT_COLOR[card.suit] === 'red' ? '#c8102e' : '#141414';
  const sym = SUIT_SYMBOLS[card.suit];
  g.fillStyle = col;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // cantos
  g.font = 'bold 62px Georgia, serif';
  g.fillText(card.rank, 40, 48);
  g.font = '46px Georgia, serif';
  g.fillText(sym, 40, 100);
  g.save(); g.translate(PX_W - 40, PX_H - 48); g.rotate(Math.PI);
  g.font = 'bold 62px Georgia, serif'; g.fillText(card.rank, 0, 0);
  g.font = '46px Georgia, serif'; g.fillText(sym, 0, -52);
  g.restore();
  // centro
  if (['K', 'J', 'Q'].includes(card.rank)) {
    roundRect(g, 66, 80, PX_W - 132, PX_H - 160, 12);
    g.fillStyle = SUIT_COLOR[card.suit] === 'red' ? '#f6d8d8' : '#dfe3ee'; g.fill();
    g.strokeStyle = col; g.lineWidth = 3; g.stroke();
    g.fillStyle = col;
    g.font = 'bold 110px Georgia, serif'; g.fillText(card.rank, PX_W / 2, PX_H / 2 - 18);
    g.font = '60px Georgia, serif'; g.fillText(sym, PX_W / 2, PX_H / 2 + 70);
  } else {
    g.font = card.rank === 'A' ? '170px Georgia, serif' : '130px Georgia, serif';
    g.fillText(sym, PX_W / 2, PX_H / 2 + 6);
  }
  if (manilha) {
    g.fillStyle = '#e0a400'; g.font = 'bold 30px sans-serif';
    g.fillText('★', PX_W - 40, 44);
  }
  return c;
}

export function drawBack() {
  const c = document.createElement('canvas'); c.width = PX_W; c.height = PX_H;
  const g = c.getContext('2d');
  roundRect(g, 2, 2, PX_W - 4, PX_H - 4, 22);
  g.fillStyle = '#fbf7ec'; g.fill();
  roundRect(g, 16, 16, PX_W - 32, PX_H - 32, 14);
  g.fillStyle = '#8c1325'; g.fill();
  g.save(); g.clip();
  g.strokeStyle = '#c23a4e'; g.lineWidth = 3;
  for (let i = -PX_H; i < PX_W + PX_H; i += 22) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + PX_H, PX_H); g.stroke();
    g.beginPath(); g.moveTo(i, PX_H); g.lineTo(i + PX_H, 0); g.stroke();
  }
  g.restore();
  g.fillStyle = '#fbf7ec';
  g.beginPath(); g.arc(PX_W / 2, PX_H / 2, 48, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8c1325'; g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('R', PX_W / 2, PX_H / 2 + 4);
  return c;
}

const texCache = new Map();
function tex(key, draw) {
  if (!texCache.has(key)) {
    const t = new THREE.CanvasTexture(draw());
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    texCache.set(key, t);
  }
  return texCache.get(key);
}
export function faceTexture(card, manilha) { return tex(card.id + (manilha ? '*' : ''), () => drawFace(card, { manilha })); }
export function backTexture() { return tex('__back', drawBack); }

const planeGeo = new THREE.PlaneGeometry(CW, CH);

// Carta 3D: frente (+z) e verso (-z). setFace(card|null) troca a frente.
export function makeCardMesh() {
  const g = new THREE.Group();
  const front = new THREE.Mesh(planeGeo, new THREE.MeshStandardMaterial({ map: backTexture(), transparent: true, alphaTest: 0.5, roughness: 0.55 }));
  const back = new THREE.Mesh(planeGeo, new THREE.MeshStandardMaterial({ map: backTexture(), transparent: true, alphaTest: 0.5, roughness: 0.55 }));
  back.rotation.y = Math.PI;
  front.position.z = 0.0004; back.position.z = -0.0004;
  front.castShadow = back.castShadow = true;
  front.receiveShadow = back.receiveShadow = true;
  g.add(front, back);
  g.userData.front = front;
  for (const m of [front.material, back.material]) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.28; }
  g.setFace = (card, manilha) => {
    front.material.map = card ? faceTexture(card, manilha) : backTexture();
    front.material.emissiveMap = front.material.map;
    front.material.needsUpdate = true;
  };
  g.setGlow = (on) => { front.material.emissiveIntensity = on ? 0.7 : 0.28; back.material.emissiveIntensity = on ? 0.7 : 0.28; };
  return g;
}
