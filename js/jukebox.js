// Jukebox: toca link do SoundCloud (widget oficial) ou a musiquinha da casa.
// O volume do SoundCloud cai conforme você se afasta da jukebox.
import * as SND from './audio.js';

const SC_HOSTS = ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com', 'api.soundcloud.com'];

function cleanUrl(u) {
  let x;
  try { x = new URL(String(u).trim()); } catch (e) { return null; }
  if (!/^https?:$/.test(x.protocol) || !SC_HOSTS.includes(x.hostname.toLowerCase())) return null;
  x.protocol = 'https:'; x.hash = '';
  if (x.hostname === 'm.soundcloud.com' || x.hostname === 'www.soundcloud.com') x.hostname = 'soundcloud.com';
  return x.toString();
}

let apiPromise = null;
function loadApi() {
  if (window.SC && window.SC.Widget) return Promise.resolve();
  if (!apiPromise) apiPromise = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://w.soundcloud.com/player/api.js';
    s.onload = res; s.onerror = () => { apiPromise = null; rej(new Error('api')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export function createJukebox({ jukebox, toast, getListener }) {
  const panel = document.getElementById('juke-panel');
  const input = panel.querySelector('input[type=url]');
  const vol = panel.querySelector('input[type=range]');
  const now = panel.querySelector('.jk-now');
  let iframe = null, widget = null, mode = null; // null | 'sc' | 'casa'
  let title = '';
  let onClose = () => {};
  const saved = localStorage.getItem('resentec.sc');
  if (saved) input.value = saved;

  function setPlaying(m) {
    mode = m;
    jukebox.playing = !!m;
    jukebox.label = m ? 'E — jukebox (trocar música)' : 'E — jukebox (colocar música)';
    now.textContent = m === 'sc' ? (title || 'SoundCloud') : m === 'casa' ? 'Bossa do Resentec (música da casa)' : 'Parada';
    now.classList.toggle('on', !!m);
  }

  function stopAll() {
    if (widget) { try { widget.pause(); } catch (e) { /* ok */ } }
    if (iframe) { iframe.remove(); iframe = null; widget = null; }
    if (SND.jukeboxOn()) SND.toggleJukebox();
    setPlaying(null);
  }

  async function playSc() {
    const url = cleanUrl(input.value);
    if (!url) { toast('Cola um link do SoundCloud (soundcloud.com/artista/musica).'); return; }
    try { localStorage.setItem('resentec.sc', url); } catch (e) { /* ok */ }
    stopAll();
    now.textContent = 'Carregando…';
    try { await loadApi(); } catch (e) { toast('Não consegui falar com o SoundCloud (sem internet?).'); now.textContent = 'Parada'; return; }
    iframe = document.createElement('iframe');
    iframe.allow = 'autoplay; encrypted-media';
    iframe.className = 'sc-frame';
    iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=true&hide_related=true&show_comments=false&visual=false&buying=false&sharing=false`;
    document.body.appendChild(iframe);
    widget = window.SC.Widget(iframe);
    const E = window.SC.Widget.Events;
    widget.bind(E.READY, () => {
      widget.setVolume(Number(vol.value));
      widget.play();
      widget.getCurrentSound((s) => { title = s && s.title ? `${s.user && s.user.username ? s.user.username + ' — ' : ''}${s.title}` : 'SoundCloud'; if (mode === 'sc') setPlaying('sc'); });
    });
    widget.bind(E.PLAY, () => setPlaying('sc'));
    widget.bind(E.ERROR, () => { toast('O SoundCloud não abriu esse link. Usa o link completo da música ou playlist.'); stopAll(); });
    title = '';
    setPlaying('sc');
    toast('Jukebox tocando do SoundCloud');
  }

  function playCasa() {
    stopAll();
    SND.toggleJukebox();
    setPlaying('casa');
    toast('Jukebox tocando a Bossa do Resentec');
  }

  panel.querySelector('[data-jk="sc"]').onclick = playSc;
  panel.querySelector('[data-jk="casa"]').onclick = playCasa;
  panel.querySelector('[data-jk="stop"]').onclick = () => { stopAll(); toast('Jukebox parada.'); };
  panel.querySelector('[data-jk="close"]').onclick = () => close();
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') playSc(); if (e.key === 'Escape') close(); });
  input.addEventListener('keyup', (e) => e.stopPropagation());

  // volume pela distância (a cada 250 ms)
  setInterval(() => {
    if (mode !== 'sc' || !widget) return;
    const d = getListener().distanceTo(jukebox.pos);
    const k = Math.max(0.12, Math.min(1, 1.25 - d / 16));
    try { widget.setVolume(Math.round(Number(vol.value) * k)); } catch (e) { /* ok */ }
  }, 250);

  function open(cb) { onClose = cb || (() => {}); panel.classList.remove('hidden'); setPlaying(mode); setTimeout(() => input.focus(), 50); }
  function close() { if (panel.classList.contains('hidden')) return; panel.classList.add('hidden'); input.blur(); onClose(); }
  setPlaying(null);
  return { open, close, get isOpen() { return !panel.classList.contains('hidden'); } };
}
