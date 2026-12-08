// Efeitos no jogador: o porre (câmera balançando, visão dupla, borrão) e o
// cigarro na mão (F pra tragar, fumaça subindo).
import * as THREE from 'three';
import * as SND from './audio.js';

const DRINK_COLORS = {
  CERVEJAS: '#e8a317', DRINKS: '#9be15d', DOSES: '#f3e3b0', 'SEM ÁLCOOL': '#d84315', cafe: '#3b2412',
  caipiroska: '#e53950', batida: '#f5f0e1', sunset: '#ff5fa2', absinto: '#5cff3a', cuba: '#5a2a12', quentao: '#a0522d', preta: '#2b1306', whisky: '#c27a12', mataleao: '#b000ff'
};

function smokeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(235,235,235,0.9)'); grd.addColorStop(0.5, 'rgba(200,200,200,0.35)'); grd.addColorStop(1, 'rgba(180,180,180,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createFx({ scene, camera, renderer, toast, onBlackout }) {
  scene.add(camera);
  const view = new THREE.Group();
  camera.add(view);
  const canvas = renderer.domElement;
  const ghost = document.getElementById('ghost');
  const gctx = ghost.getContext('2d');
  const vignette = document.getElementById('vignette');
  const blackout = document.getElementById('blackout');
  const statusEl = document.getElementById('status');

  let drunk = 0, cigs = 0, cigKind = 'cigarro';
  let current = null;      // cigarro aceso { kind, puffs }
  let drag = null;         // animação da tragada { t }
  let glass = null;        // animação do copo { mesh, t }
  let out = false;         // apagando
  let lastFilter = '';

  // ---------------------------------------------------------------- cigarro na mão
  const hand = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#c58c63', roughness: 0.7 });
  const fist = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.06), skin); fist.position.set(0, -0.02, 0.01); hand.add(fist);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 4, 8), skin); thumb.rotation.z = Math.PI / 2; thumb.position.set(-0.02, 0.0, -0.01); hand.add(thumb);
  const cig = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#f5f2ea', roughness: 0.8 }));
  const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.022, 10), new THREE.MeshStandardMaterial({ color: '#d88a3a', roughness: 0.8 }));
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.005, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff5a10, toneMapped: false }));
  paper.position.y = 0.03; filter.position.y = -0.011; ember.position.y = 0.06;
  cig.add(paper, filter, ember);
  cig.rotation.x = -Math.PI / 2 + 0.2; cig.rotation.z = 0.5;
  cig.position.set(0.005, 0.005, -0.01);
  hand.add(cig);
  hand.visible = false;
  view.add(hand);
  const REST = new THREE.Vector3(0.17, -0.15, -0.34), MOUTH = new THREE.Vector3(0.04, -0.08, -0.2);
  const emberLight = new THREE.PointLight(0xff6a20, 0, 0.6, 2);
  ember.add(emberLight);

  function setKind(kind) {
    const thick = kind === 'charuto' ? 2.2 : 1;
    paper.scale.set(thick, kind === 'charuto' ? 1.6 : 1, thick);
    paper.material.color.set(kind === 'charuto' ? '#5a3418' : kind === 'palheiro' ? '#d9c08a' : '#f5f2ea');
    filter.visible = kind === 'cigarro';
    ember.position.y = kind === 'charuto' ? 0.096 : 0.06;
    ember.scale.setScalar(thick);
  }

  // ---------------------------------------------------------------- fumaça
  const smokeTex = smokeTexture();
  const puffs = [];
  function spawnSmoke(pos, vel, size, life, opacity) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity }));
    sp.position.copy(pos); sp.scale.setScalar(size);
    scene.add(sp);
    puffs.push({ sp, vel, life, age: 0, size, opacity });
  }
  let tipSmokeT = 0;

  // ---------------------------------------------------------------- bebida (copo subindo na cara)
  function drinkAnim(item, cat) {
    if (glass) { view.remove(glass.mesh); }
    const g = new THREE.Group();
    const small = cat === 'DOSES';
    const cup = item.id === 'cafe';
    const col = DRINK_COLORS[item.id] || DRINK_COLORS[cat] || '#e8a317';
    const h = small ? 0.05 : 0.11, r = small ? 0.022 : 0.032;
    const glassM = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, h, 16, 1, true), new THREE.MeshStandardMaterial({ color: cup ? '#f4f1ea' : '#ffffff', transparent: !cup, opacity: cup ? 1 : 0.28, side: THREE.DoubleSide, roughness: 0.1 }));
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.8, h * 0.8, 16), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, transparent: true, opacity: 0.9 }));
    liquid.position.y = -h * 0.08;
    g.add(glassM, liquid);
    if (cat === 'CERVEJAS') { const foam = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.018, 16), new THREE.MeshStandardMaterial({ color: '#fffaf0' })); foam.position.y = h * 0.36; g.add(foam); }
    g.position.set(0.12, -0.3, -0.38);
    view.add(g);
    glass = { mesh: g, liquid, t: 0 };
  }

  // ---------------------------------------------------------------- API
  function levelName() {
    if (drunk > 9.5) return 'Quase apagando 💫';
    if (drunk > 7) return 'Muito louco 🌀';
    if (drunk > 4) return 'Chapadinho 🥴';
    if (drunk > 1.5) return 'Alegrinho 🍻';
    if (drunk > 0.2) return 'Tranquilo 🙂';
    return 'Sóbrio';
  }
  function refreshStatus() {
    const parts = [levelName()];
    if (cigs > 0 || current) parts.push(`🚬 ${cigs}${current ? ' (aceso)' : ''}`);
    statusEl.textContent = parts.join('  ·  ');
  }

  const fx = {
    get drunk() { return drunk; },
    get cigs() { return cigs; },
    drink(item, cat) {
      drinkAnim(item, cat);
      setTimeout(() => {
        drunk = Math.max(0, drunk + (item.teor || 0));
        const msgs = item.teor >= 7 ? ['Isso aí desceu rasgando… 🔥', 'Opa. O chão tá se mexendo?', 'Eita, a fada verde chegou.'] :
          item.teor >= 4 ? ['Desceu queimando!', 'Ihhh, essa bateu.', 'Uau. Mais uma?'] :
          item.teor > 0 ? ['Gelada demais!', 'Aaaah, que delícia.', 'Saúde!'] : item.teor < 0 ? ['Deu uma acordada.', 'Bem melhor.'] : ['Refrescante.'];
        toast(`${item.name}: ${msgs[Math.floor(Math.random() * msgs.length)]} — ${levelName()}`);
        refreshStatus();
      }, 1200);
    },
    addCigs(n, kind) { cigs += n; cigKind = kind || 'cigarro'; refreshStatus(); toast(n > 1 ? `Comprou um maço (${n}). Aperte F pra fumar.` : `Comprou ${kind === 'charuto' ? 'um charuto' : kind === 'palheiro' ? 'um palheiro' : 'um cigarro'}. Aperte F pra fumar.`); },
    drag() {
      if (drag || out) return;
      if (!current) {
        if (cigs <= 0) { toast('Sem cigarro. Compra um no balcão com o Seu Zé.'); return; }
        cigs--;
        current = { kind: cigKind, puffs: cigKind === 'charuto' ? 12 : 8 };
        setKind(current.kind);
        hand.visible = true;
        hand.position.copy(REST);
        toast('*tsc* — acendeu.');
      }
      drag = { t: 0 };
      refreshStatus();
    },
    update(dt, t) {
      if (!out) drunk = Math.max(0, drunk - dt * 0.035);
      if (drunk >= 11 && !out) {
        out = true;
        blackout.classList.add('on');
        toast('Você apagou… 💤', 3000);
        setTimeout(() => {
          drunk = 6; onBlackout && onBlackout();
          blackout.classList.remove('on');
          out = false;
          toast('Acordou no sofá. Seu Zé: "Te arrastei pra cá, campeão. Toma uma água."', 4500);
          refreshStatus();
        }, 3200);
      }
      // copo
      if (glass) {
        glass.t += dt;
        const k = glass.t;
        const m = glass.mesh;
        if (k < 0.5) m.position.lerpVectors(new THREE.Vector3(0.12, -0.3, -0.38), new THREE.Vector3(0.02, -0.1, -0.2), k / 0.5);
        m.rotation.x = k > 0.4 && k < 1.3 ? Math.min(1.1, (k - 0.4) * 2.5) : k >= 1.3 ? Math.max(0, 1.1 - (k - 1.3) * 3) : 0;
        if (k > 0.5 && k < 1.3) glass.liquid.scale.y = Math.max(0.05, 1 - (k - 0.5) / 0.8);
        if (k > 1.3) m.position.lerp(new THREE.Vector3(0.15, -0.4, -0.38), Math.min(1, (k - 1.3) * 3));
        if (k > 1.8) { view.remove(m); glass = null; }
      }
      // tragada
      if (current) {
        const base = REST.clone();
        let glow = 0.4 + Math.sin(t * 3) * 0.1;
        if (drag) {
          drag.t += dt;
          const k = drag.t;
          const a = k < 0.45 ? k / 0.45 : k < 1.15 ? 1 : Math.max(0, 1 - (k - 1.15) / 0.4);
          base.lerp(MOUTH, a * a * (3 - 2 * a));
          if (k > 0.45 && k < 1.15) glow = 1.6;
          if (k > 1.35 && !drag.exhaled) {
            drag.exhaled = true;
            const wp = camera.getWorldPosition(new THREE.Vector3());
            const fwd = camera.getWorldDirection(new THREE.Vector3());
            for (let i = 0; i < 16; i++) {
              const v = fwd.clone().multiplyScalar(0.35 + Math.random() * 0.3).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.12));
              spawnSmoke(wp.clone().addScaledVector(fwd, 0.12).add(new THREE.Vector3(0, -0.06, 0)), v, 0.05 + Math.random() * 0.04, 2.2 + Math.random(), 0.55);
            }
            if (Math.random() < 0.12) toast('cof cof… 😮‍💨');
          }
          if (k > 1.6) {
            drag = null;
            current.puffs--;
            if (current.puffs <= 0) { current = null; hand.visible = false; toast('Acabou. Apagou a bituca no cinzeiro.'); }
            refreshStatus();
          }
        }
        hand.position.copy(base);
        ember.material.color.setHSL(0.05, 1, 0.35 + glow * 0.2);
        emberLight.intensity = glow * 0.6;
        tipSmokeT -= dt;
        if (current && tipSmokeT <= 0) {
          tipSmokeT = 0.18;
          const p = ember.getWorldPosition(new THREE.Vector3());
          spawnSmoke(p, new THREE.Vector3((Math.random() - 0.5) * 0.03, 0.12 + Math.random() * 0.05, (Math.random() - 0.5) * 0.03), 0.012, 2.5, 0.35);
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        const k = p.age / p.life;
        p.sp.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * 0.9); p.vel.y += dt * 0.04;
        p.sp.scale.setScalar(p.size + k * 0.45);
        p.sp.material.opacity = p.opacity * (1 - k);
        if (k >= 1) { scene.remove(p.sp); p.sp.material.dispose(); puffs.splice(i, 1); }
      }
      // filtros de tela
      const a = Math.min(1, drunk / 10);
      const blur = a > 0.35 ? ((a - 0.35) * 3.2).toFixed(1) : 0;
      const f = a > 0.05 ? `blur(${blur}px) saturate(${(1 + a * 0.9).toFixed(2)}) hue-rotate(${(Math.sin(t * 0.35) * a * 30).toFixed(0)}deg)` : '';
      if (f !== lastFilter) { canvas.style.filter = f; lastFilter = f; }
      vignette.style.opacity = (a * 0.9).toFixed(2);
    },
    // mexe na câmera depois que ela foi posicionada no frame
    applyCamera(t) {
      const a = Math.min(1, drunk / 10);
      if (a < 0.02) { if (camera.fov !== 68) { camera.fov = 68; camera.updateProjectionMatrix(); } return; }
      camera.rotateZ(Math.sin(t * 0.8) * 0.06 * a + Math.sin(t * 1.9) * 0.02 * a);
      camera.rotateY(Math.sin(t * 0.55) * 0.045 * a);
      camera.rotateX(Math.sin(t * 1.15) * 0.03 * a);
      camera.fov = 68 + Math.sin(t * 0.9) * 5 * a;
      camera.updateProjectionMatrix();
    },
    // deriva quando anda bêbado (soma ao movimento lateral)
    drift(t) { const a = Math.min(1, drunk / 10); return a > 0.3 ? Math.sin(t * 0.7) * (a - 0.3) * 1.4 : 0; },
    postRender(t) {
      const a = Math.min(1, drunk / 10);
      if (a < 0.45) { if (ghost.style.opacity !== '0') ghost.style.opacity = '0'; return; }
      const w = Math.floor(canvas.clientWidth / 2), h = Math.floor(canvas.clientHeight / 2);
      if (ghost.width !== w || ghost.height !== h) { ghost.width = w; ghost.height = h; }
      gctx.clearRect(0, 0, w, h);
      gctx.drawImage(canvas, 0, 0, w, h);
      const off = Math.sin(t * 0.9) * 26 * a;
      ghost.style.transform = `translate(${off}px, ${Math.cos(t * 0.7) * 8 * a}px) scale(1.02)`;
      ghost.style.opacity = ((a - 0.45) * 0.9).toFixed(2);
    },
    refreshStatus,
    // 3ª pessoa: esconde a mão com cigarro presa na câmera
    setViewVisible(v) { view.visible = v; }
  };
  refreshStatus();
  return fx;
}
