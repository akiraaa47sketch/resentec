// Personalização do personagem: um "estúdio" com o boneco girando e o painel de opções.
// Usa o mesmo renderer do bar (outra cena) enquanto está aberto.
import * as THREE from 'three';
import { createAvatar } from './avatar.js';
import { TABS, randomLook, DEFAULT_LOOK } from './avatarOptions.js';
import { drawPortrait } from './avatarFace.js';

const FACE_TABS = new Set(['rosto', 'cabelo', 'chapeu', 'oculos']);

export function createCustomizer({ renderer, onClose, draw }) {
  const root = document.getElementById('custom');
  const tabsEl = document.getElementById('cz-tabs');
  const bodyEl = document.getElementById('cz-body');
  const nameEl = document.getElementById('cz-name');

  // ---------------------------------------------------------------- estúdio
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120c09');
  scene.fog = new THREE.Fog('#1a0c22', 7, 16);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  scene.add(new THREE.HemisphereLight('#ffe6d0', '#3a2418', 1.6));
  const key = new THREE.DirectionalLight('#fff2e0', 3.0);
  key.position.set(2.5, 4, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 0.5, far: 12 });
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffb35c', 1.6); rim.position.set(-3, 2.5, -3); scene.add(rim);
  const rim2 = new THREE.DirectionalLight('#c9d6ff', 0.6); rim2.position.set(3, 1.5, -2.5); scene.add(rim2);
  // chão: disco de madeira com um aro âmbar, como a luz do bar
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshStandardMaterial({ color: '#2a1c16', roughness: 0.6, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.02, 8, 96), new THREE.MeshBasicMaterial({ color: '#f0a23b' }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshStandardMaterial({ color: '#140d0a', roughness: 1 }));
  back.rotation.x = -Math.PI / 2; back.position.y = -0.01; back.receiveShadow = true; scene.add(back);

  let avatar = null;
  let look = { ...DEFAULT_LOOK };
  let tab = TABS[0].id;
  let spin = 0.35, spinVel = 0, zoom = 0, zoomGoal = 0, userZoom = 0;
  let open = false, t = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

  // ---------------------------------------------------------------- painel
  function buildTabs() {
    tabsEl.innerHTML = '';
    for (const tb of TABS) {
      const b = document.createElement('div');
      b.className = 'cz-tab' + (tb.id === tab ? ' on' : '');
      b.textContent = tb.label;
      b.onclick = () => { tab = tb.id; buildTabs(); buildBody(); zoomGoal = FACE_TABS.has(tab) ? 1 : 0; };
      tabsEl.appendChild(b);
    }
  }
  function buildBody() {
    bodyEl.innerHTML = '';
    const tb = TABS.find(x => x.id === tab);
    for (const g of tb.groups) {
      const box = document.createElement('div'); box.className = 'cz-group';
      const h = document.createElement('div'); h.className = 'cz-glabel'; h.textContent = g.label;
      box.appendChild(h);
      const row = document.createElement('div'); row.className = g.colors ? 'cz-swatches' : g.faces ? 'cz-faces' : 'cz-chips';
      if (g.faces) { // rostos prontos: miniatura de cada um com a pele e o cabelo atuais
        for (const [id, label] of g.options) {
          const c = document.createElement('div');
          c.className = 'cz-face' + ((look[g.key] || 'montar') === id ? ' on' : '');
          const cv = document.createElement('canvas'); cv.width = cv.height = 96;
          drawPortrait(cv, { ...look, face: id });
          const nm = document.createElement('span'); nm.textContent = label;
          c.append(cv, nm);
          c.title = id === 'montar' ? 'Monta o rosto com os olhos, a sobrancelha e a boca escolhidos abaixo' : label;
          c.onclick = () => set(g.key, id);
          row.appendChild(c);
        }
      } else if (g.colors) {
        for (const c of g.colors) {
          const s = document.createElement('div');
          s.className = 'cz-sw' + (look[g.key] === c ? ' on' : '');
          s.style.background = c;
          s.onclick = () => set(g.key, c);
          row.appendChild(s);
        }
      } else {
        for (const [id, label] of g.options) {
          const c = document.createElement('div');
          c.className = 'cz-chip' + (look[g.key] === id ? ' on' : '');
          c.textContent = label;
          c.onclick = () => set(g.key, id);
          row.appendChild(c);
        }
      }
      box.appendChild(row);
      bodyEl.appendChild(box);
    }
  }
  function set(k, v) {
    look[k] = v;
    // mexeu numa peça do rosto: volta pro rosto montado (senão o rosto pronto esconde a troca)
    if (['eyes', 'brows', 'mouth'].includes(k)) look.face = 'montar';
    avatar.setLook(look);
    buildBody();
  }
  document.getElementById('cz-rand').onclick = () => {
    const keep = look.name;
    look = randomLook(); look.name = keep;
    avatar.setLook(look); buildBody();
  };
  document.getElementById('cz-done').onclick = () => close();
  nameEl.addEventListener('input', () => { look.name = nameEl.value.trim().slice(0, 14); });
  nameEl.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') nameEl.blur(); });

  // girar arrastando / zoom na roda
  const dom = renderer.domElement;
  let drag = null;
  dom.addEventListener('pointerdown', (e) => { if (!open) return; drag = { x: e.clientX, last: e.clientX }; });
  window.addEventListener('pointermove', (e) => {
    if (!open || !drag) return;
    const dx = e.clientX - drag.last; drag.last = e.clientX;
    spin += dx * 0.012; spinVel = dx * 0.012;
  });
  window.addEventListener('pointerup', () => { drag = null; });
  dom.addEventListener('wheel', (e) => { if (!open) return; userZoom = Math.max(-0.4, Math.min(1, userZoom - Math.sign(e.deltaY) * 0.15)); }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (!open || e.target === nameEl) return;
    if (e.code === 'Escape' || e.code === 'Enter') close();
    if (e.code === 'ArrowLeft') spin -= 0.3;
    if (e.code === 'ArrowRight') spin += 0.3;
  });

  let doneCb = null;
  function show(startLook, cb) {
    look = { ...DEFAULT_LOOK, ...startLook };
    if (!avatar) { avatar = createAvatar(look, {}); scene.add(avatar.group); }
    else avatar.setLook(look);
    nameEl.value = look.name || '';
    doneCb = cb;
    open = true;
    zoomGoal = FACE_TABS.has(tab) ? 1 : 0;
    root.classList.remove('hidden');
    buildTabs(); buildBody();
  }
  function close() {
    if (!open) return;
    open = false;
    root.classList.add('hidden');
    camera.clearViewOffset();
    const res = { ...look };
    if (doneCb) doneCb(res);
    onClose && onClose(res);
  }

  // ---------------------------------------------------------------- render
  function render(dt) {
    t += dt;
    if (!drag) { spin += spinVel; spinVel *= 0.92; if (Math.abs(spinVel) < 0.0005) spin += dt * 0.12; }
    avatar.group.rotation.y = spin;
    avatar.update(t);
    if (Math.sin(t * 0.4) > 0.2) avatar.lookAt(camera.position); else avatar.lookAt(null);
    zoom += (Math.min(1.4, zoomGoal + userZoom) - zoom) * Math.min(1, dt * 4);
    const z = Math.max(-0.4, zoom);
    const h = 1.52 * (avatar.group.children[0].scale.y || 1);
    camLook.set(0, THREE.MathUtils.lerp(h * 0.52, h * 0.73, Math.min(1, Math.max(0, z))), 0);
    const dist = THREE.MathUtils.lerp(4.2, 3.0, Math.min(1, Math.max(0, z))) - Math.max(0, z - 1) * 1.6 + Math.min(0, z) * -1.5;
    const asp = window.innerWidth / window.innerHeight;
    const k = asp < 1 ? Math.max(1, 0.9 / asp) : 1; // tela em pé: afasta pra caber
    camPos.set(0, camLook.y + 0.15 + (1 - Math.min(1, Math.max(0, z))) * 0.3, dist * k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const w = window.innerWidth, hh = window.innerHeight;
    const panel = document.querySelector('#custom .cz-panel');
    const wide = w > 820;
    const pw = panel ? (wide ? panel.offsetWidth + 40 : 0) : 0;
    const ph = panel && !wide ? panel.offsetHeight : 0;
    camera.aspect = w / hh;
    camera.setViewOffset(w, hh, -pw / 2, ph / 2, w, hh);
    camera.updateProjectionMatrix();
    if (draw) draw(scene, camera); else renderer.render(scene, camera);
  }

  return { show, close, render, get isOpen() { return open; } };
}
