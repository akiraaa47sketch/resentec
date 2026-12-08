// Efeitos no jogador: o porre (câmera balançando, visão dupla, borrão) e o
// cigarro aceso na mão esquerda (vem do inventário; F com ele na mão pra tragar).
// O álcool entra aos poucos (absorção) e sai bem mais rápido do que antes.
import * as THREE from 'three';
import * as SND from './audio.js';

function smokeTexture(glow) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  if (glow) { grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { grd.addColorStop(0, 'rgba(235,235,235,0.9)'); grd.addColorStop(0.5, 'rgba(200,200,200,0.35)'); grd.addColorStop(1, 'rgba(180,180,180,0)'); }
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createFx({ scene, camera, renderer, toast, onBlackout, baseFov = () => 68 }) {
  scene.add(camera);
  const view = new THREE.Group();
  camera.add(view);
  const canvas = renderer.domElement;
  const ghost = document.getElementById('ghost');
  const gctx = ghost.getContext('2d');
  const vignette = document.getElementById('vignette');
  const blackout = document.getElementById('blackout');
  const statusEl = document.getElementById('status');

  let drunk = 0;
  let pending = 0;         // álcool bebido que ainda não subiu
  let current = null;      // cigarro aceso { kind, puffs }
  let drag = null;         // animação da tragada { t }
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
  cig.rotation.x = -Math.PI / 2 + 0.2; cig.rotation.z = -0.5;
  cig.position.set(0.005, 0.005, -0.01);
  hand.add(cig);
  hand.visible = false;
  view.add(hand);
  // mão esquerda (a direita segura o item do inventário)
  const REST = new THREE.Vector3(-0.17, -0.15, -0.34), MOUTH = new THREE.Vector3(-0.04, -0.08, -0.2);
  // brilho da brasa: sprite aditivo em vez de PointLight. Uma luz a mais na cena faz o three.js
  // recompilar TODOS os materiais quando ela aparece/some (acender/apagar = travadão) e pesa
  // em cada pixel da tela enquanto está acesa.
  const glowMat = new THREE.SpriteMaterial({ map: smokeTexture(0xff7a28), color: 0xff7a28, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.5 });
  const emberGlow = new THREE.Sprite(glowMat);
  emberGlow.scale.setScalar(0.028);
  ember.add(emberGlow);

  function setKind(kind) {
    const thick = kind === 'charuto' ? 2.2 : 1;
    paper.scale.set(thick, kind === 'charuto' ? 1.6 : 1, thick);
    paper.material.color.set(kind === 'charuto' ? '#5a3418' : kind === 'palheiro' ? '#d9c08a' : '#f5f2ea');
    filter.visible = kind === 'cigarro';
    ember.position.y = kind === 'charuto' ? 0.096 : 0.06;
    ember.scale.setScalar(thick);
  }

  // ---------------------------------------------------------------- fumaça
  // pool fixo de sprites: nada de criar/descartar material a cada baforada
  const smokeTex = smokeTexture();
  const POOL = 20;
  const pool = [], puffs = [];
  for (let i = 0; i < POOL; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.visible = false; sp.frustumCulled = false;
    scene.add(sp);
    pool.push({ sp, vel: new THREE.Vector3(), life: 1, age: 0, size: 0, opacity: 0, grow: 0.45 });
  }
  function spawnSmoke(pos, vel, size, life, opacity, grow = 0.45) {
    const p = pool.pop();
    if (!p) return; // pool cheio: pula essa (ninguém nota)
    p.sp.position.copy(pos); p.sp.scale.setScalar(size); p.sp.visible = true;
    p.vel.copy(vel); p.life = life; p.age = 0; p.size = size; p.opacity = opacity; p.grow = grow;
    p.sp.material.opacity = opacity;
    puffs.push(p);
  }
  let tipSmokeT = 0;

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
    if (current) parts.push('🚬 aceso');
    statusEl.textContent = parts.join('  ·  ');
  }

  const fx = {
    view,
    get drunk() { return drunk; },
    get pending() { return pending; },
    get smoking() { return !!current; },
    levelName,
    // bebeu: o álcool vai subindo nos próximos segundos (negativo = corta o porre na hora)
    addAlcohol(a) {
      if (a < 0) drunk = Math.max(0, drunk + a);
      else pending += a;
      refreshStatus();
    },
    // F com cigarro: acende um (takeCig devolve o tipo ou null) ou dá uma tragada no aceso
    drag(takeCig) {
      if (drag || out) return false;
      if (!current) {
        const kind = takeCig ? takeCig() : null;
        if (!kind) { toast('Sem cigarro. Compra um no balcão com o Seu Zé.'); return false; }
        current = { kind, puffs: kind === 'charuto' ? 12 : 8 };
        setKind(current.kind);
        hand.visible = true;
        hand.position.copy(REST);
        SND.lighter();
        toast('*tsc* — acendeu. F de novo pra tragar.');
      }
      drag = { t: 0 };
      refreshStatus();
      return true;
    },
    update(dt, t) {
      // absorção: o que você bebeu sobe em alguns segundos
      if (pending > 0) {
        const k = Math.min(pending, dt * Math.max(0.35, pending * 0.6));
        pending -= k; drunk += k;
        if (Math.random() < dt * 2) refreshStatus();
      }
      // e o fígado trabalha rápido: mais bêbado = cai mais rápido (10 -> 0 em ~1 minuto)
      if (!out && drunk > 0) {
        const before = levelName();
        drunk = Math.max(0, drunk - dt * (0.1 + drunk * 0.015));
        if (levelName() !== before) refreshStatus();
      }
      if (drunk >= 11 && !out) {
        out = true;
        blackout.classList.add('on');
        toast('Você apagou… 💤', 3000);
        setTimeout(() => {
          drunk = 5; pending = 0; onBlackout && onBlackout();
          blackout.classList.remove('on');
          out = false;
          toast('Acordou no sofá. Seu Zé: "Te arrastei pra cá, campeão. Toma uma água."', 4500);
          refreshStatus();
        }, 3200);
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
            for (let i = 0; i < 7; i++) {
              const v = fwd.clone().multiplyScalar(0.35 + Math.random() * 0.3).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.12));
              spawnSmoke(wp.clone().addScaledVector(fwd, 0.12).add(new THREE.Vector3(0, -0.06, 0)), v, 0.06 + Math.random() * 0.05, 1.8 + Math.random() * 0.8, 0.5, 0.35);
            }
            if (Math.random() < (current.kind === 'charuto' ? 0.3 : 0.12)) { SND.cough(0.55); toast('cof cof… 😮‍💨'); }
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
        glowMat.opacity = Math.min(1, 0.25 + glow * 0.4);
        tipSmokeT -= dt;
        if (current && tipSmokeT <= 0) {
          tipSmokeT = 0.3;
          const p = ember.getWorldPosition(new THREE.Vector3());
          spawnSmoke(p, new THREE.Vector3((Math.random() - 0.5) * 0.03, 0.12 + Math.random() * 0.05, (Math.random() - 0.5) * 0.03), 0.014, 2, 0.35, 0.25);
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        const k = p.age / p.life;
        p.sp.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * 0.9); p.vel.y += dt * 0.04;
        p.sp.scale.setScalar(p.size + k * p.grow);
        p.sp.material.opacity = p.opacity * (1 - k);
        if (k >= 1) { p.sp.visible = false; puffs[i] = puffs[puffs.length - 1]; puffs.pop(); pool.push(p); }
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
      const f0 = baseFov();
      if (a < 0.02) { if (camera.fov !== f0) { camera.fov = f0; camera.updateProjectionMatrix(); } return; }
      camera.rotateZ(Math.sin(t * 0.8) * 0.06 * a + Math.sin(t * 1.9) * 0.02 * a);
      camera.rotateY(Math.sin(t * 0.55) * 0.045 * a);
      camera.rotateX(Math.sin(t * 1.15) * 0.03 * a);
      camera.fov = f0 + Math.sin(t * 0.9) * 5 * a;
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
    // 3ª pessoa: esconde as mãos presas na câmera
    setViewVisible(v) { view.visible = v; }
  };
  refreshStatus();
  return fx;
}
