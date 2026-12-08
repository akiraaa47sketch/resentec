// TV do cantinho do sofá: transmite a tela do seu computador (getDisplayMedia).
// A imagem é redesenhada na resolução escolhida no menu de gráficos, e a cor média dela
// tinge a luz que a TV joga na sala.
import * as THREE from 'three';

function idleCanvas(h = 576) {
  const c = document.createElement('canvas'); c.width = Math.round(h * 16 / 9); c.height = h;
  const g = c.getContext('2d');
  g.scale(c.width / 1024, h / 576);
  const grd = g.createLinearGradient(0, 0, 1024, 576);
  grd.addColorStop(0, '#2b0a3d'); grd.addColorStop(0.5, '#b0306a'); grd.addColorStop(1, '#ff9a3c');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 576);
  for (let y = 0; y < 576; y += 4) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y, 1024, 2); }
  g.textAlign = 'center';
  g.fillStyle = '#fff'; g.shadowColor = '#ff2e88'; g.shadowBlur = 30;
  g.font = 'italic 900 120px "Trebuchet MS", sans-serif';
  g.fillText('RESENTEC TV', 512, 260);
  g.shadowBlur = 0;
  g.font = '700 38px "Trebuchet MS", sans-serif';
  g.fillText('chega perto e aperta E pra transmitir sua tela', 512, 350);
  g.font = '28px monospace'; g.fillStyle = '#ffe2b0';
  g.fillText('● CANAL 3 ● SEM SINAL', 512, 430);
  return c;
}

const RES_H = { 360: 360, 480: 480, 720: 720, 1080: 1080 };

export function createTV({ tv, toast }) {
  let quality = '720', fps = 30;
  let idleTex = makeIdle();
  function makeIdle() {
    const t = new THREE.CanvasTexture(idleCanvas(RES_H[quality] ? Math.min(RES_H[quality], 720) : 720));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  tv.screen.material.map = idleTex;
  tv.screen.material.needsUpdate = true;
  let stream = null, video = null, vtex = null;
  // tela redimensionada (resolução da TV) + amostra pequenininha pra cor da luz
  const frameC = document.createElement('canvas'), frameG = frameC.getContext('2d');
  const sampC = document.createElement('canvas'); sampC.width = sampC.height = 4;
  const sampG = sampC.getContext('2d', { willReadFrequently: true });
  let ftex = null, frameT = 0, sampT = 0;
  const glowColor = new THREE.Color(0xb070ff), glowGoal = new THREE.Color(0xb070ff);
  const panel = document.getElementById('tv-panel');
  const status = panel.querySelector('.tv-status');
  let onClose = () => {};

  function refresh() {
    status.textContent = stream ? `● AO VIVO — sua tela está passando na TV (${quality === 'original' ? 'resolução original' : quality + 'p'})` : 'Desligada (mostrando o canal do bar)';
    panel.querySelector('[data-tv="start"]').classList.toggle('hidden', !!stream);
    panel.querySelector('[data-tv="stop"]').classList.toggle('hidden', !stream);
    tv.led.material.color.set(stream ? 0x20ff40 : 0xff2020);
  }
  function useTexture() {
    if (!stream) { tv.screen.material.map = idleTex; }
    else if (quality === 'original') {
      if (!vtex) { vtex = new THREE.VideoTexture(video); vtex.colorSpace = THREE.SRGBColorSpace; }
      tv.screen.material.map = vtex;
    } else {
      if (!ftex) { ftex = new THREE.CanvasTexture(frameC); ftex.colorSpace = THREE.SRGBColorSpace; ftex.generateMipmaps = false; ftex.minFilter = THREE.LinearFilter; }
      tv.screen.material.map = ftex;
      frameT = 1; // redesenha já
    }
    tv.screen.material.needsUpdate = true;
  }
  function sizeFrame() {
    if (!video || quality === 'original') return;
    const h = RES_H[quality] || 720;
    const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
    const w = Math.round(h * vw / vh);
    if (frameC.width !== w || frameC.height !== h) {
      frameC.width = w; frameC.height = h;
      if (ftex) { ftex.dispose(); ftex = null; }
      useTexture();
    }
  }

  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      toast('Seu navegador não deixa transmitir a tela (no celular não rola). Tenta no Chrome/Edge/Firefox do PC.', 4500);
      return;
    }
    const h = RES_H[quality];
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: fps, ...(h ? { height: { ideal: h } } : {}) }, audio: false });
    } catch (e) {
      toast('Transmissão cancelada.');
      stream = null; refresh();
      return;
    }
    video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play().catch(() => {});
    sizeFrame();
    useTexture();
    stream.getVideoTracks()[0].addEventListener('ended', stop);
    toast('📺 Sua tela tá na TV do bar!');
    refresh();
    close();
  }
  function stop() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    if (video) { video.srcObject = null; video = null; }
    if (vtex) { vtex.dispose(); vtex = null; }
    if (ftex) { ftex.dispose(); ftex = null; }
    useTexture();
    glowGoal.set(0xb070ff);
    refresh();
  }

  // chamado todo quadro pelo main.js
  function update(dt) {
    if (stream && video && video.readyState >= 2) {
      if (quality !== 'original') {
        frameT += dt;
        if (frameT >= 1 / fps) {
          frameT = 0;
          sizeFrame();
          frameG.drawImage(video, 0, 0, frameC.width, frameC.height);
          if (ftex) ftex.needsUpdate = true;
        }
      }
      sampT += dt;
      if (sampT > 0.2) {
        sampT = 0;
        try {
          sampG.drawImage(video, 0, 0, 4, 4);
          const d = sampG.getImageData(0, 0, 4, 4).data;
          let r = 0, g = 0, b = 0;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          glowGoal.setRGB(r / 16 / 255, g / 16 / 255, b / 16 / 255, THREE.SRGBColorSpace);
        } catch (e) { /* vídeo ainda sem quadro */ }
      }
    }
    if (tv.glow) {
      glowColor.lerp(glowGoal, Math.min(1, dt * 4));
      tv.glow.color.copy(glowColor);
      const lum = glowColor.r * 0.3 + glowColor.g * 0.5 + glowColor.b * 0.2;
      tv.glow.intensity = 0.4 + lum * 2.2 + (stream ? 0.15 * Math.sin(performance.now() / 90) * lum : 0);
    }
  }
  function setQuality(q, f) {
    const changed = q !== quality;
    quality = q; fps = f || fps;
    if (changed) {
      const old = idleTex; idleTex = makeIdle(); old.dispose();
      if (stream && stream.getVideoTracks()[0] && RES_H[q]) stream.getVideoTracks()[0].applyConstraints({ height: { ideal: RES_H[q] }, frameRate: fps }).catch(() => {});
      sizeFrame();
      useTexture();
      if (!panel.classList.contains('hidden')) refresh();
    }
  }

  panel.querySelector('[data-tv="start"]').onclick = start;
  panel.querySelector('[data-tv="stop"]').onclick = () => { stop(); toast('Transmissão encerrada.'); };
  panel.querySelector('[data-tv="close"]').onclick = () => close();
  panel.querySelector('[data-tv="sofa"]').onclick = () => { close('sofa'); };

  function open(cb) { onClose = cb || (() => {}); refresh(); panel.classList.remove('hidden'); }
  function close(action) { if (panel.classList.contains('hidden')) return; panel.classList.add('hidden'); onClose(action); }
  return { open, close, stop, update, setQuality, get live() { return !!stream; }, get isOpen() { return !panel.classList.contains('hidden'); } };
}
