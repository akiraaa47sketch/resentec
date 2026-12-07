// Peças comuns dos minigames de mesa: HUD genérico, tweens, raycast, placar.
import * as THREE from 'three';

export function makeTweens() {
  const list = [];
  const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  return {
    to(obj, pos, quat = null, dur = 0.3, delay = 0, arc = 0) {
      return new Promise(res => list.push({ obj, pos: pos.clone(), quat: quat && quat.clone(), dur, t: -delay, started: false, arc, res }));
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const tw = list[i];
        tw.t += dt;
        if (tw.t < 0) continue;
        if (!tw.started) { tw.started = true; tw.fp = tw.obj.position.clone(); tw.fq = tw.obj.quaternion.clone(); }
        const k = Math.min(1, tw.t / tw.dur), e = ease(k);
        tw.obj.position.lerpVectors(tw.fp, tw.pos, e);
        if (tw.arc) tw.obj.position.y += Math.sin(k * Math.PI) * tw.arc;
        if (tw.quat) tw.obj.quaternion.slerpQuaternions(tw.fq, tw.quat, e);
        if (k >= 1) { list.splice(i, 1); tw.res(); }
      }
    },
    clear() { list.length = 0; },
    get busy() { return list.length > 0; }
  };
}

export function makePicker(camera, dom) {
  const ray = new THREE.Raycaster();
  const v = new THREE.Vector2();
  return {
    set(e) {
      const r = dom.getBoundingClientRect();
      v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v, camera);
      return ray;
    },
    objects(e, list) {
      this.set(e);
      const hits = ray.intersectObjects(list, true);
      if (!hits.length) return null;
      let o = hits[0].object;
      while (o && !list.includes(o)) o = o.parent;
      return o;
    },
    plane(e, y) {
      this.set(e);
      const p = new THREE.Vector3();
      return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null;
    }
  };
}

// HUD genérico (#game-hud): título, placar, mensagem e botões
export function gameHud() {
  const el = document.getElementById('game-hud');
  const $ = (s) => el.querySelector(s);
  return {
    show(title, help) {
      el.classList.remove('hidden');
      $('.gh-title').textContent = title;
      $('.gh-help').innerHTML = help || '';
      this.msg(''); this.score('');
    },
    hide() { el.classList.add('hidden'); },
    msg(t) { $('.gh-msg').textContent = t || ''; },
    score(t) { $('.gh-score').innerHTML = t || ''; $('.gh-score').classList.toggle('hidden', !t); },
    onNew(fn) { $('.gh-new').onclick = fn; },
    onExit(fn) { $('.gh-exit').onclick = fn; }
  };
}

export function endPanel(title, text, again, leave) {
  const panel = document.getElementById('end-panel');
  document.getElementById('end-title').textContent = title;
  document.getElementById('end-text').textContent = text;
  panel.classList.remove('hidden');
  document.getElementById('end-again').onclick = () => { panel.classList.add('hidden'); again(); };
  document.getElementById('end-leave').onclick = () => { panel.classList.add('hidden'); leave(); };
}

// Tabuleiro 8x8 (xadrez e damas) em cima de uma mesa
export function buildBoard(center, topY, size = 0.48) {
  const g = new THREE.Group();
  const sq = size / 8;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) {
    x.fillStyle = (r + k) % 2 ? '#5b3a1e' : '#e9d3a8';
    x.fillRect(k * 64, r * 64, 64, 64);
  }
  for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; x.fillRect(Math.random() * 512, Math.random() * 512, 3, 1); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.BoxGeometry(size, 0.012, size), [
    new THREE.MeshStandardMaterial({ color: '#3a1f0e' }), new THREE.MeshStandardMaterial({ color: '#3a1f0e' }),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: '#3a1f0e' }),
    new THREE.MeshStandardMaterial({ color: '#3a1f0e' }), new THREE.MeshStandardMaterial({ color: '#3a1f0e' })
  ]);
  top.position.y = 0.006; top.receiveShadow = true;
  g.add(top);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(size + 0.05, 0.014, size + 0.05), new THREE.MeshStandardMaterial({ color: '#2a1408', roughness: 0.4 }));
  frame.position.y = 0.004; frame.receiveShadow = true;
  g.add(frame);
  g.position.set(center.x, topY, center.z);
  const surf = topY + 0.012;
  const pos = (i) => new THREE.Vector3(center.x + ((i & 7) - 3.5) * sq, surf, center.z + ((i >> 3) - 3.5) * sq);
  const square = (p) => {
    const cc = Math.floor((p.x - center.x) / sq + 4), rr = Math.floor((p.z - center.z) / sq + 4);
    return cc >= 0 && cc < 8 && rr >= 0 && rr < 8 ? rr * 8 + cc : -1;
  };
  // marcadores de casas possíveis
  const markGeo = new THREE.CircleGeometry(sq * 0.2, 20);
  const markMat = new THREE.MeshBasicMaterial({ color: 0x4cd964, transparent: true, opacity: 0.85 });
  const selGeo = new THREE.RingGeometry(sq * 0.36, sq * 0.46, 28);
  const selMat = new THREE.MeshBasicMaterial({ color: 0xffcf3a });
  const lastMat = new THREE.MeshBasicMaterial({ color: 0x5ab4ff, transparent: true, opacity: 0.35 });
  const markers = [];
  function clearMarks() { for (const m of markers) m.parent && m.parent.remove(m); markers.length = 0; }
  function addMark(i, kind, scene) {
    let m;
    if (kind === 'sel') m = new THREE.Mesh(selGeo, selMat);
    else if (kind === 'last') m = new THREE.Mesh(new THREE.PlaneGeometry(sq, sq), lastMat);
    else m = new THREE.Mesh(markGeo, markMat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos(i)).setY(surf + 0.0015);
    scene.add(m); markers.push(m);
  }
  return { group: g, sq, surf, pos, square, clearMarks, addMark };
}
