// Bonecos low-poly dos frequentadores do bar (sentados ou em pé).
import * as THREE from 'three';
import { label } from './textures.js';

const mats = new Map();
function mat(color, rough = 0.8) {
  const k = color + rough;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough }));
  return mats.get(k);
}

function capsule(r, len, color) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat(color));
  m.castShadow = true;
  return m;
}
function box(w, h, d, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.castShadow = true;
  return m;
}

// opts: { shirt, pants, skin, hair, hairStyle: 'short'|'cap'|'bald'|'long', name, seated, beard, hat }
export function buildPerson(opts = {}) {
  const o = Object.assign({ shirt: '#3a6ea5', pants: '#2b2b38', skin: '#c58c63', hair: '#1c1310', hairStyle: 'short', seated: true }, opts);
  const g = new THREE.Group();
  const hipY = o.seated ? 0.5 : 0.92;

  // pernas
  if (o.seated) {
    const thighs = box(0.36, 0.15, 0.46, o.pants); thighs.position.set(0, hipY, 0.16); g.add(thighs);
    for (const sx of [-0.1, 0.1]) {
      const shin = box(0.13, 0.46, 0.14, o.pants); shin.position.set(sx, hipY - 0.24, 0.36); g.add(shin);
      const shoe = box(0.13, 0.07, 0.22, '#1a1412'); shoe.position.set(sx, 0.035, 0.4); g.add(shoe);
    }
  } else {
    for (const sx of [-0.1, 0.1]) {
      const leg = box(0.14, 0.88, 0.16, o.pants); leg.position.set(sx, 0.48, 0); g.add(leg);
      const shoe = box(0.14, 0.07, 0.26, '#1a1412'); shoe.position.set(sx, 0.035, 0.04); g.add(shoe);
    }
  }

  // tronco
  const torso = new THREE.Group();
  torso.position.y = hipY;
  g.add(torso);
  const chest = capsule(0.18, 0.3, o.shirt); chest.position.y = 0.33; chest.scale.set(1.05, 1, 0.72); torso.add(chest);

  // braços (apoiados na mesa quando sentado)
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.24 * sx, 0.52, 0);
    const upper = capsule(0.055, 0.26, o.shirt); upper.position.y = -0.15; arm.add(upper);
    const fore = new THREE.Group(); fore.position.y = -0.3; arm.add(fore);
    const lower = capsule(0.05, 0.24, o.skin); lower.position.y = -0.13; fore.add(lower);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mat(o.skin)); hand.position.y = -0.3; fore.add(hand);
    if (o.seated) { arm.rotation.x = -0.35; fore.rotation.x = -1.2; arm.rotation.z = 0.12 * sx; }
    else { arm.rotation.z = 0.08 * sx; fore.rotation.x = -0.15; }
    torso.add(arm);
    arms.push({ arm, fore });
  }

  // cabeça
  const head = new THREE.Group();
  head.position.y = 0.78;
  torso.add(head);
  const neck = capsule(0.055, 0.06, o.skin); neck.position.y = -0.12; head.add(neck);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), mat(o.skin, 0.65)); skull.scale.set(0.95, 1.08, 1); skull.castShadow = true; head.add(skull);
  for (const sx of [-0.045, 0.045]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), mat('#140c08', 0.3)); eye.position.set(sx, 0.02, 0.118); head.add(eye);
    const brow = box(0.05, 0.012, 0.01, o.hair); brow.position.set(sx, 0.06, 0.122); brow.castShadow = false; head.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), mat(o.skin, 0.65)); nose.rotation.x = Math.PI / 2; nose.position.set(0, -0.01, 0.14); head.add(nose);
  const mouth = box(0.05, 0.01, 0.01, '#5a2a22'); mouth.position.set(0, -0.06, 0.12); mouth.castShadow = false; head.add(mouth);
  if (o.beard) {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), mat(o.hair));
    beard.scale.set(0.98, 1.05, 1.02); head.add(beard);
  }
  if (o.hairStyle !== 'bald') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 12, 0, Math.PI * 2, 0, o.hairStyle === 'long' ? Math.PI * 0.62 : Math.PI * 0.48), mat(o.hair));
    hair.scale.set(0.98, 1.1, 1.04); hair.position.set(0, 0.01, -0.008); head.add(hair);
    if (o.hairStyle === 'long') { const back = box(0.24, 0.26, 0.08, o.hair); back.position.set(0, -0.1, -0.09); head.add(back); }
  }
  if (o.hairStyle === 'cap' || o.hat) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), mat(o.hat || '#b22222'));
    cap.position.y = 0.015; head.add(cap);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16, 1, false, -Math.PI / 2, Math.PI), mat(o.hat || '#b22222'));
    brim.position.set(0, 0.045, 0.11); brim.scale.set(1, 1, 0.9); head.add(brim);
  }

  // plaquinha com o nome
  let tag = null;
  if (o.name) {
    const tex = new THREE.CanvasTexture(label(o.name));
    tex.colorSpace = THREE.SRGBColorSpace;
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    tag.scale.set(0.5, 0.125, 1);
    tag.position.y = hipY + 1.18;
    g.add(tag);
  }

  const seed = Math.random() * 10;
  const look = new THREE.Vector3();
  let hasLook = false;
  return {
    group: g, head, torso, arms, tag,
    headWorld(out = new THREE.Vector3()) { return head.getWorldPosition(out).add(new THREE.Vector3(0, 0.22, 0)); },
    lookAt(v) { if (v) { look.copy(v); hasLook = true; } else hasLook = false; },
    update(t) {
      chest.scale.y = 1 + Math.sin(t * 1.6 + seed) * 0.015;
      let yaw = Math.sin(t * 0.35 + seed) * 0.25;
      if (hasLook) {
        const p = head.getWorldPosition(new THREE.Vector3());
        const local = g.worldToLocal(look.clone());
        const lp = g.worldToLocal(p);
        yaw = Math.atan2(local.x - lp.x, local.z - lp.z);
        yaw = Math.max(-1.1, Math.min(1.1, yaw));
      }
      head.rotation.y += (yaw - head.rotation.y) * 0.06;
      head.rotation.x = Math.sin(t * 0.5 + seed * 2) * 0.05 + (o.seated ? 0.18 : 0);
    }
  };
}
