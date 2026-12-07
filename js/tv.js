// TV perto da sinuca: transmite a tela do seu computador (getDisplayMedia).
import * as THREE from 'three';

function idleCanvas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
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

export function createTV({ tv, toast }) {
  const idleTex = new THREE.CanvasTexture(idleCanvas());
  idleTex.colorSpace = THREE.SRGBColorSpace;
  tv.screen.material.map = idleTex;
  tv.screen.material.needsUpdate = true;
  let stream = null, video = null, vtex = null;
  const panel = document.getElementById('tv-panel');
  const status = panel.querySelector('.tv-status');
  let onClose = () => {};

  function refresh() {
    status.textContent = stream ? '● AO VIVO — sua tela está passando na TV' : 'Desligada (mostrando o canal do bar)';
    panel.querySelector('[data-tv="start"]').classList.toggle('hidden', !!stream);
    panel.querySelector('[data-tv="stop"]').classList.toggle('hidden', !stream);
    tv.led.material.color.set(stream ? 0x20ff40 : 0xff2020);
  }

  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      toast('Seu navegador não deixa transmitir a tela (no celular não rola). Tenta no Chrome/Edge/Firefox do PC.', 4500);
      return;
    }
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
    } catch (e) {
      toast('Transmissão cancelada.');
      stream = null; refresh();
      return;
    }
    video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play().catch(() => {});
    vtex = new THREE.VideoTexture(video);
    vtex.colorSpace = THREE.SRGBColorSpace;
    tv.screen.material.map = vtex;
    tv.screen.material.needsUpdate = true;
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
    tv.screen.material.map = idleTex;
    tv.screen.material.needsUpdate = true;
    refresh();
  }

  panel.querySelector('[data-tv="start"]').onclick = start;
  panel.querySelector('[data-tv="stop"]').onclick = () => { stop(); toast('Transmissão encerrada.'); };
  panel.querySelector('[data-tv="close"]').onclick = () => close();
  panel.querySelector('[data-tv="sofa"]').onclick = () => { close('sofa'); };

  function open(cb) { onClose = cb || (() => {}); refresh(); panel.classList.remove('hidden'); }
  function close(action) { if (panel.classList.contains('hidden')) return; panel.classList.add('hidden'); onClose(action); }
  return { open, close, stop, get live() { return !!stream; }, get isOpen() { return !panel.classList.contains('hidden'); } };
}
