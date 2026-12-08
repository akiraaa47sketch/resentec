// Menu de gráficos: qualidade geral, sombras, resolução, resolução da TV, iluminação, reflexos,
// suavização, contorno, brilho, campo de visão e contador de FPS. Fica salvo no navegador.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const KEY = 'resentec.gfx';

// cada opção: rótulo + valores (o primeiro de cada par é o valor salvo)
export const OPTIONS = {
  preset: { label: 'Qualidade geral', values: [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['ultra', 'Ultra'], ['custom', 'Personalizada']] },
  shadows: { label: 'Sombras', hint: 'Sombra das luminárias da sinuca e do truco. Mais alta = borda mais nítida, pesa mais.', values: [['off', 'Desligadas'], ['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['ultra', 'Ultra']] },
  resolution: { label: 'Resolução', hint: '"Automática" baixa a nitidez sozinha quando o FPS cai e sobe de volta quando sobra.', values: [['auto', 'Automática'], ['50', '50%'], ['75', '75%'], ['100', '100%'], ['nativa', 'Nativa (retina)']] },
  tvRes: { label: 'Resolução da TV', hint: 'Qualidade da imagem que passa na TV do bar (a tela que você transmite).', values: [['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p'], ['original', 'Original']] },
  tvFps: { label: 'FPS da TV', values: [['15', '15'], ['30', '30'], ['60', '60']] },
  lighting: { label: 'Iluminação', hint: 'Baixa: só as luzes principais. Média: + neon, abajures e mesas de jogo. Alta: + arandelas e velas.', values: [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']] },
  reflections: { label: 'Reflexo', hint: 'Brilho de cromado, vidro e verniz. "Alto" liga o espelho de verdade atrás do balcão.', values: [['off', 'Desligado'], ['baixo', 'Baixo'], ['medio', 'Médio'], ['alto', 'Alto']] },
  aa: { label: 'Suavização (MSAA)', values: [['0', 'Desligada'], ['2', '2x'], ['4', '4x'], ['8', '8x']] },
  outline: { label: 'Contorno de desenho', values: [['on', 'Ligado'], ['off', 'Desligado']] },
  fps: { label: 'Mostrar FPS', values: [['off', 'Não'], ['on', 'Sim']] }
};
const PRESETS = {
  baixa: { shadows: 'off', resolution: 'auto', tvRes: '480', tvFps: '15', lighting: 'baixa', reflections: 'off', aa: '0' },
  media: { shadows: 'baixa', resolution: 'auto', tvRes: '720', tvFps: '30', lighting: 'media', reflections: 'baixo', aa: '2' },
  alta: { shadows: 'media', resolution: 'auto', tvRes: '720', tvFps: '30', lighting: 'alta', reflections: 'medio', aa: '4' },
  ultra: { shadows: 'ultra', resolution: 'nativa', tvRes: '1080', tvFps: '60', lighting: 'alta', reflections: 'alto', aa: '4' }
};
const SHADOW_SIZE = { off: 0, baixa: 512, media: 1024, alta: 2048, ultra: 4096 };
const LIGHT_TIER = { baixa: 1, media: 2, alta: 3 };
const ENV_INTENSITY = { off: 0, baixo: 0.2, medio: 0.32, alto: 0.38 };

function defaults() {
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const p = touch ? 'baixa' : 'alta';
  return { preset: p, ...PRESETS[p], outline: 'on', fps: 'off', brightness: 1, fov: 68 };
}
function load() {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') {
      for (const k of Object.keys(d)) if (s[k] !== undefined) d[k] = s[k];
      return d;
    }
    // quem já tinha desligado o contorno pela tecla O continua sem
    if (localStorage.getItem('resentec.outline') === '0') d.outline = 'off';
  } catch (e) { /* sem storage */ }
  return d;
}

export function createGraphics({ renderer, scene, camera, bar, toon, tv, toast }) {
  const st = load();
  const qs = new URLSearchParams(location.search);
  if (qs.has('noline')) st.outline = 'off';

  // ---------------------------------------------------------------- reflexos
  let envTex = null, envDirty = true;
  function buildEnv() {
    if (envTex) { envTex.dispose(); envTex = null; }
    const pm = new THREE.PMREMGenerator(renderer);
    // tira a "foto" do meio do salão, na altura do olho
    const hidden = [];
    scene.traverse(o => { if (o.isReflector && o.visible) { o.visible = false; hidden.push(o); } });
    scene.position.set(0, -1.6, -1.5);
    scene.updateMatrixWorld(true);
    envTex = pm.fromScene(scene, 0.03, 0.1, 40).texture;
    scene.position.set(0, 0, 0);
    scene.updateMatrixWorld(true);
    for (const o of hidden) o.visible = true;
    pm.dispose();
    envDirty = false;
  }
  let mirror = null;
  function applyReflections() {
    const r = st.reflections;
    if (r === 'off') { scene.environment = null; }
    else {
      if (!envTex || envDirty) buildEnv();
      scene.environment = envTex;
      scene.environmentIntensity = ENV_INTENSITY[r];
    }
    // espelho de verdade atrás do balcão
    const m = bar.mirror;
    if (!m) return;
    if (r === 'alto') {
      if (!mirror) {
        const scale = Math.min(2, renderer.getPixelRatio());
        mirror = new Reflector(new THREE.PlaneGeometry(m.w, m.h), {
          textureWidth: Math.round(1024 * scale), textureHeight: Math.round(1024 * scale * m.h / m.w),
          color: 0x9aa4ad, clipBias: 0.003, multisample: 2
        });
        mirror.position.copy(m.mesh.position).add(new THREE.Vector3(0, 0, 0.002));
        mirror.rotation.copy(m.mesh.rotation);
        scene.add(mirror);
      }
      mirror.visible = true; m.mesh.visible = false;
    } else {
      if (mirror) mirror.visible = false;
      m.mesh.visible = true;
    }
  }

  // ---------------------------------------------------------------- sombras
  // só as luzes que o bar.js criou com sombra (os spots da sinuca e do truco)
  const shadowLights = bar.lights.filter(l => l.light.castShadow).map(l => l.light);
  function applyShadows() {
    const size = SHADOW_SIZE[st.shadows] || 0;
    const on = size > 0;
    const type = st.shadows === 'baixa' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    const changed = renderer.shadowMap.enabled !== on || renderer.shadowMap.type !== type;
    renderer.shadowMap.enabled = on;
    renderer.shadowMap.type = type;
    for (const light of shadowLights) {
      light.castShadow = on;
      if (on && light.shadow.mapSize.x !== size) {
        light.shadow.mapSize.set(size, size);
        if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; }
      }
      light.shadow.radius = st.shadows === 'ultra' ? 3 : 1.5;
    }
    if (changed) scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }

  // ---------------------------------------------------------------- iluminação
  function applyLighting() {
    const tier = LIGHT_TIER[st.lighting] || 3;
    for (const { light, tier: t } of bar.lights) light.visible = t <= tier;
    // menos lâmpadas = um pouco mais de luz geral pra não ficar breu
    const boost = tier === 1 ? 1.55 : tier === 2 ? 1.15 : 1;
    for (const { light } of bar.lights) if (light.userData.base !== undefined) light.intensity = light.userData.base * boost;
    envDirty = true;
  }

  // ---------------------------------------------------------------- resolução / brilho / fov / AA
  const maxRatio = Math.min(window.devicePixelRatio || 1, 2);
  let pxRatio = 1, perfT = 0, perfN = 0;
  function targetRatio() {
    if (st.resolution === 'nativa') return maxRatio;
    if (st.resolution === 'auto') return Math.min(maxRatio, Math.max(0.6, pxRatio));
    return Number(st.resolution) / 100;
  }
  function setRatio(r) {
    pxRatio = r;
    renderer.setPixelRatio(r);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  function applyResolution() {
    if (st.resolution === 'auto') setRatio(maxRatio);
    else setRatio(targetRatio());
  }
  function applyMisc() {
    renderer.toneMappingExposure = 1.0 * st.brightness;
    camera.fov = st.fov; camera.updateProjectionMatrix();
    toon.enabled = st.outline === 'on';
    toon.setSamples(Number(st.aa));
    fpsEl.classList.toggle('hidden', st.fps !== 'on');
    if (tv) tv.setQuality(st.tvRes, Number(st.tvFps));
  }

  function applyAll() {
    applyLighting();
    applyShadows();
    applyResolution();
    applyMisc();
    applyReflections();
  }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* sem storage */ } }

  // ---------------------------------------------------------------- contador de FPS + resolução automática
  const fpsEl = document.getElementById('fps');
  let fpsT = 0, fpsN = 0;
  function frame(rawDt) {
    fpsT += rawDt; fpsN++;
    if (fpsT >= 0.5) {
      const fps = fpsN / fpsT;
      if (st.fps === 'on') {
        const sz = new THREE.Vector2(); renderer.getDrawingBufferSize(sz);
        fpsEl.textContent = `${fps.toFixed(0)} FPS · ${sz.x}×${sz.y}`;
      }
      fpsT = 0; fpsN = 0;
    }
    if (st.resolution !== 'auto') return;
    perfT += rawDt; perfN++;
    if (perfT < 2) return;
    const fps = perfN / perfT;
    perfT = 0; perfN = 0;
    let next = pxRatio;
    if (fps < 40 && pxRatio > 0.6) next = Math.max(0.6, pxRatio * 0.85);
    else if (fps > 57 && pxRatio < maxRatio) next = Math.min(maxRatio, pxRatio * 1.1);
    if (Math.abs(next - pxRatio) > 0.01) setRatio(next);
  }

  // ---------------------------------------------------------------- painel
  const panel = document.getElementById('gfx-panel');
  const body = panel.querySelector('.gfx-body');
  let onClose = () => {};
  function render() {
    body.innerHTML = '';
    const row = (label, hint, ctrl) => {
      const r = document.createElement('div'); r.className = 'gfx-row';
      const l = document.createElement('div'); l.className = 'gfx-label'; l.textContent = label;
      if (hint) { const h = document.createElement('small'); h.textContent = hint; l.appendChild(h); }
      r.append(l, ctrl);
      body.appendChild(r);
    };
    for (const [key, opt] of Object.entries(OPTIONS)) {
      const seg = document.createElement('div'); seg.className = 'gfx-seg';
      for (const [v, txt] of opt.values) {
        if (key === 'preset' && v === 'custom' && st.preset !== 'custom') continue;
        const b = document.createElement('button');
        b.textContent = txt;
        b.className = st[key] === v ? 'on' : '';
        b.onclick = () => set(key, v);
        seg.appendChild(b);
      }
      row(opt.label, opt.hint, seg);
      if (key === 'preset') {
        const sep = document.createElement('div'); sep.className = 'gfx-sep'; body.appendChild(sep);
      }
    }
    const slider = (key, label, min, max, step, fmt) => {
      const w = document.createElement('div'); w.className = 'gfx-slider';
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = st[key];
      const out = document.createElement('span'); out.textContent = fmt(st[key]);
      inp.oninput = () => { st[key] = Number(inp.value); out.textContent = fmt(st[key]); applyMisc(); save(); };
      w.append(inp, out);
      row(label, null, w);
    };
    slider('brightness', 'Brilho', 0.6, 1.6, 0.05, v => Math.round(v * 100) + '%');
    slider('fov', 'Campo de visão', 55, 95, 1, v => v + '°');
  }
  function set(key, v) {
    if (st[key] === v) return;
    st[key] = v;
    if (key === 'preset') { if (PRESETS[v]) Object.assign(st, PRESETS[v]); }
    else if (key in PRESETS.alta) {
      // mexeu numa opção solta: vira "personalizada" (a não ser que bata com algum preset)
      const match = Object.keys(PRESETS).find(p => Object.entries(PRESETS[p]).every(([k, val]) => st[k] === val));
      st.preset = match || 'custom';
    }
    applyAll();
    save();
    render();
  }
  panel.querySelector('[data-gfx="reset"]').onclick = () => { Object.assign(st, defaults()); applyAll(); save(); render(); toast && toast('Gráficos no padrão.', 1500); };
  panel.querySelector('[data-gfx="close"]').onclick = () => close();
  function open(cb) { onClose = cb || (() => {}); render(); panel.classList.remove('hidden'); }
  function close() { if (panel.classList.contains('hidden')) return; panel.classList.add('hidden'); onClose(); }

  applyAll();
  return {
    open, close, frame, applyAll,
    get isOpen() { return !panel.classList.contains('hidden'); },
    get settings() { return st; },
    // a tecla O continua alternando o contorno
    toggleOutline() { set('outline', st.outline === 'on' ? 'off' : 'on'); return st.outline === 'on'; },
    onResize() { renderer.setSize(window.innerWidth, window.innerHeight); }
  };
}
