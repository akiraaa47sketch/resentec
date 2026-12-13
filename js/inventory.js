// Inventário: barra com 8 espaços embaixo da tela, o item selecionado aparece na mão.
//   1–8 / rodinha .... escolhe o espaço
//   F (ou clique) .... usa: bebe um gole, dá uma tragada, SEGURA pra bater a coqueteleira
//   E na coisa ....... despeja a garrafa na coqueteleira/copão, serve a coqueteleira no copão,
//                      ou pega o item (Shift+E pega sempre)
//   Q ................ larga/guarda o item onde você está olhando (bancada, mesa, chão)
// Tudo (inventário e o que ficou largado pelo bar) fica salvo no navegador.
import * as THREE from 'three';
import * as SND from './audio.js';
import { LIQUORS, MIXERS, SHAKER_MAX, COPAO_MAX, ingredient, newBottle, newMixer, newShaker, newCopao, newSmokes,
  makeMesh, refreshMesh, tagHtml, fillOf, countOf, describe, totalDoses, listContents, brew, miseryText } from './items.js';

const SLOTS = 8;
const SHAKERS = 6;           // coqueteleiras no bar (nem mais, nem menos)
const KEY = 'resentec.inv';
const REACH = 2.4;
const HAND = new THREE.Vector3(0.18, -0.16, -0.42);
const HELD_SCALE = 0.5; // na mão fica menorzinho pra não tampar a tela
const MOUTH = new THREE.Vector3(0.035, -0.09, -0.2);

export function createInventory({ scene, camera, fx, bar, toast, isInside }) {
  const slots = new Array(SLOTS).fill(null);
  let sel = 0;
  const world = [];          // { item, mesh }
  let anim = null;           // { kind, t, dur, at, done, apply, target }
  let shaking = false, useHeld = false, rattleT = 0, shakeSnd = null;
  let heldMesh = null, heldKey = '';
  let target = null;         // item do mundo na mira
  let active = true;

  // ---------------------------------------------------------------- HUD
  const hud = document.getElementById('hotbar');
  const nameEl = document.getElementById('hand-label');
  const slotEls = [];
  for (let i = 0; i < SLOTS; i++) {
    const d = document.createElement('div');
    d.className = 'slot';
    d.innerHTML = `<span class="k">${i + 1}</span><span class="ic"></span><span class="n"></span><i class="fill"><b></b></i>`;
    d.addEventListener('pointerdown', (e) => { e.stopPropagation(); select(i); });
    hud.appendChild(d);
    slotEls.push(d);
  }
  function renderHud() {
    for (let i = 0; i < SLOTS; i++) {
      const it = slots[i], el = slotEls[i];
      el.classList.toggle('on', i === sel);
      el.classList.toggle('empty', !it);
      el.querySelector('.ic').innerHTML = tagHtml(it);
      const n = countOf(it);
      el.querySelector('.n').textContent = n ? n : '';
      const f = fillOf(it);
      const fill = el.querySelector('.fill');
      fill.style.display = f === null ? 'none' : '';
      if (f !== null) fill.firstChild.style.width = Math.round(f * 100) + '%';
      el.title = describe(it);
    }
    const it = slots[sel];
    nameEl.textContent = it ? describe(it) : '';
    nameEl.classList.toggle('hidden', !it);
  }

  // ---------------------------------------------------------------- salvar / carregar
  let saveT = null;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify({
          v: 1, sel, slots,
          world: world.map(w => ({ item: w.item, x: +w.mesh.position.x.toFixed(3), y: +w.mesh.position.y.toFixed(3), z: +w.mesh.position.z.toFixed(3), ry: +w.mesh.rotation.y.toFixed(2) }))
        }));
      } catch (e) { /* sem espaço / modo privado */ }
    }, 250);
  }
  function load() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
    if (data && data.v === 1) {
      (data.slots || []).slice(0, SLOTS).forEach((it, i) => { slots[i] = it && it.type ? it : null; });
      sel = Math.max(0, Math.min(SLOTS - 1, data.sel | 0));
      for (const w of data.world || []) if (w.item && w.item.type) placeWorld(w.item, new THREE.Vector3(w.x, w.y, w.z), w.ry || 0, true);
      fixShakers();
      return;
    }
    // primeira vez: a bancada da cozinha já vem com as coqueteleiras, um copão e um corote
    const I = bar.kitchen.island;
    placeWorld(newCopao(), new THREE.Vector3(I.x + 0.4, I.top, I.z + 0.18), 0, true);
    placeWorld(newBottle('corote'), new THREE.Vector3(I.x - 0.1, I.top, I.z + 0.22), 0.4, true);
    fixShakers();
  }
  // As coqueteleiras são 6 e já ficam na ponta esquerda da bancada (duas fileiras de três).
  // Sobrou de save antigo (quando dava pra pegar quantas quisesse)? Some o excesso, primeiro as
  // largadas pelo bar. Faltou? Aparece uma limpinha no lugar vago da bancada.
  function shakerSpot(k) {
    const I = bar.kitchen.island;
    return new THREE.Vector3(I.x - 1.0 + (k % 3) * 0.15, I.top, I.z - 0.04 + Math.floor(k / 3) * 0.18);
  }
  function freeShakerSpot() {
    for (let k = 0; k < SHAKERS; k++) {
      const p = shakerSpot(k);
      if (!world.some(w => Math.hypot(w.mesh.position.x - p.x, w.mesh.position.z - p.z) < 0.08 && Math.abs(w.mesh.position.y - p.y) < 0.1)) return p;
    }
    return shakerSpot(0).add(new THREE.Vector3(0.05, 0, 0.05));
  }
  function fixShakers() {
    let n = slots.filter(s => s && s.type === 'shaker').length + world.filter(w => w.item.type === 'shaker').length;
    for (let i = world.length - 1; i >= 0 && n > SHAKERS; i--) {
      if (world[i].item.type !== 'shaker') continue;
      scene.remove(world[i].mesh); world.splice(i, 1); n--;
    }
    for (let i = SLOTS - 1; i >= 0 && n > SHAKERS; i--) if (slots[i] && slots[i].type === 'shaker') { slots[i] = null; n--; }
    for (; n < SHAKERS; n++) placeWorld(newShaker(), freeShakerSpot(), 0, true);
    save();
  }

  // ---------------------------------------------------------------- inventário
  function add(item, { quiet = false } = {}) {
    if (item.type === 'smoke') {
      const same = slots.find(s => s && s.type === 'smoke' && s.kind === item.kind);
      if (same) { same.n += item.n; if (same.kind === 'cigarro' && same.n > 1) same.name = 'Maço de cigarro'; changed(); return true; }
    }
    let i = slots[sel] ? slots.findIndex(s => !s) : sel;
    if (i < 0) { if (!quiet) toast('Mão cheia! Larga alguma coisa (Q) ou joga no lixo.'); return false; }
    slots[i] = item;
    changed();
    return true;
  }
  const hasRoom = (item) => slots.some(s => !s) || (item && item.type === 'smoke' && slots.some(s => s && s.type === 'smoke' && s.kind === item.kind));
  function removeSel() { slots[sel] = null; changed(); }
  function select(i) {
    if (anim || shaking) return;
    sel = (i + SLOTS) % SLOTS;
    renderHud();
    SND.play('click', 0.2);
    save();
  }
  function changed() { renderHud(); heldKey = '#'; save(); } // '#': força refazer o item da mão

  // ---------------------------------------------------------------- item na mão
  function keyOf(it) { return it ? `${it.uid}|${it.type}|${it.shape || ''}|${it.type === 'smoke' ? Math.min(it.n, 3) : ''}` : ''; }
  function syncHeld() {
    const it = active ? slots[sel] : null;
    const k = keyOf(it);
    if (k !== heldKey) {
      heldKey = k;
      if (heldMesh) { fx.view.remove(heldMesh); heldMesh = null; }
      if (it) {
        heldMesh = makeMesh(it);
        heldMesh.scale.setScalar(HELD_SCALE);
        heldMesh.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
        fx.view.add(heldMesh);
      }
    } else if (heldMesh && it) refreshMesh(heldMesh, it);
  }
  function restPos(it) {
    const h = (heldMesh ? heldMesh.userData.height || 0.1 : 0.1) * HELD_SCALE;
    const p = HAND.clone();
    p.y -= h * 0.5;
    if (it && it.type === 'smoke') { p.y = -0.17; p.x = 0.15; }
    return p;
  }

  // ---------------------------------------------------------------- mundo: itens largados
  function placeWorld(item, pos, ry = 0, quiet = false) {
    const m = makeMesh(item);
    m.position.copy(pos);
    m.rotation.y = ry;
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(m);
    world.push({ item, mesh: m });
    if (!quiet) save();
    return m;
  }
  function removeWorld(w) {
    scene.remove(w.mesh);
    const i = world.indexOf(w);
    if (i >= 0) world.splice(i, 1);
    save();
  }
  // o que está na mira (raio do olho contra uma esfera em volta de cada item)
  const ray = new THREE.Ray(), tmp = new THREE.Vector3(), eye = new THREE.Vector3(), dir = new THREE.Vector3();
  function aim() {
    camera.getWorldPosition(eye);
    camera.getWorldDirection(dir);
    ray.set(eye, dir);
  }
  function pick() {
    let best = null, bt = REACH;
    for (const w of world) {
      const h = w.mesh.userData.height || 0.1;
      tmp.copy(w.mesh.position); tmp.y += h * 0.5;
      const r = Math.max(0.075, h * 0.5 + 0.015);
      const oc = tmp.sub(ray.origin);
      const tc = oc.dot(ray.direction);
      if (tc < 0 || tc > bt + r) continue;
      const d2 = oc.lengthSq() - tc * tc;
      if (d2 > r * r) continue;
      const t = tc - Math.sqrt(r * r - d2);
      if (t < bt) { bt = t; best = w; }
    }
    return best;
  }
  // onde largar: primeiro bancada/mesa na mira, senão o chão
  function placePoint() {
    let best = null, bt = REACH;
    for (const s of bar.surfaces) {
      if (Math.abs(ray.direction.y) < 1e-4) continue;
      const t = (s.y - ray.origin.y) / ray.direction.y;
      if (t <= 0.05 || t > bt) continue;
      const x = ray.origin.x + ray.direction.x * t, z = ray.origin.z + ray.direction.z * t;
      const ok = s.r !== undefined ? Math.hypot(x - s.x, z - s.z) <= s.r : x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ;
      if (ok) { bt = t; best = new THREE.Vector3(x, s.y, z); }
    }
    if (best) return best;
    if (ray.direction.y < -0.05) {
      const t = -ray.origin.y / ray.direction.y;
      if (t < REACH + 0.6) {
        const p = new THREE.Vector3(ray.origin.x + ray.direction.x * t, 0, ray.origin.z + ray.direction.z * t);
        if (!isInside || isInside(p.x, p.z, 0.12)) return p;
      }
    }
    // olhando pra cima/longe: no chão, na sua frente
    const f = new THREE.Vector3(ray.direction.x, 0, ray.direction.z);
    if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    f.normalize();
    const p = new THREE.Vector3(eye.x + f.x * 0.55, 0, eye.z + f.z * 0.55);
    if (isInside && !isInside(p.x, p.z, 0.12)) { p.set(eye.x, 0, eye.z); }
    return p;
  }

  // ---------------------------------------------------------------- regras de combinar
  const pourable = (it) => it && (it.type === 'bottle' || it.type === 'mixer') && it.doses > 0;
  const fillableGlass = (g) => g && g.type === 'glass' && (g.goles === 0 || g.contents) && g.goles < (g.max || COPAO_MAX);
  // copo recebendo ingredientes: refaz nome/teor/cor a partir do que tem dentro
  function refill(glass, contents, shaken) {
    const ids = Object.keys(contents);
    const r = brew(contents, ids.length === 1 ? 1 : shaken);
    glass.contents = contents;
    glass.goles = r.goles; glass.max = Math.max(glass.max || COPAO_MAX, r.goles);
    glass.alc = r.alc; glass.color = r.color; glass.name = r.name; glass.misery = r.misery;
    glass.emoji = glass.shape === 'copao' ? '🥤' : glass.emoji;
    glass.foam = false;
    return r;
  }
  function addTo(contents, id, n) { contents[id] = (contents[id] || 0) + n; }
  function combo(held, tgt) {
    if (!tgt) return null;
    const ti = tgt.item;
    if (pourable(held) && ti.type === 'shaker') {
      if (totalDoses(ti.contents) >= SHAKER_MAX) return { label: 'coqueteleira cheia', no: true };
      return { label: `despejar 1 dose de ${ingredient(held.id).short || held.name} na coqueteleira`, run: () => pourInto(held, tgt) };
    }
    if (pourable(held) && ti.type === 'glass') {
      if (!fillableGlass(ti)) return { label: 'esse copo já tem outra coisa', no: true };
      return { label: `despejar 1 dose de ${ingredient(held.id).short || held.name} no copo`, run: () => pourInto(held, tgt) };
    }
    if (held && held.type === 'shaker' && totalDoses(held.contents) > 0 && ti.type === 'glass') {
      if (!fillableGlass(ti)) return { label: 'esse copo já tem outra coisa', no: true };
      return { label: held.shaken >= 1 ? 'servir o drink no copão' : 'servir no copão (ainda não bateu!)', run: () => serveInto(held, tgt) };
    }
    if (held && held.type === 'glass' && held.contents && held.goles > 0 && ti.type === 'shaker') {
      return { label: 'devolver o copo pra coqueteleira', run: () => glassToShaker(held, tgt) };
    }
    return null;
  }
  function pourInto(held, tgt) {
    play('pour', 0.75, () => {
      if (!pourable(held)) return;
      const ti = tgt.item;
      if (ti.type === 'shaker') {
        if (totalDoses(ti.contents) >= SHAKER_MAX) return;
        addTo(ti.contents, held.id, 1); ti.shaken = 0;
        toast(`Coqueteleira: ${listContents(ti.contents)}`, 2200);
      } else {
        const c = { ...(ti.contents || {}) }; addTo(c, held.id, 1);
        const r = refill(ti, c, 0);
        toast(`${r.name} (${ti.goles} gole${ti.goles > 1 ? 's' : ''})`, 2200);
      }
      held.doses--;
      if (held.type === 'mixer' && held.doses <= 0) { toast(`Acabou o ${held.name}.`); removeSel(); }
      if (held.type === 'bottle' && held.doses <= 0) { held.name = `${ingredient(held.id).short} (vazia)`; toast('Garrafa vazia. Joga no lixo ou guarda de enfeite.'); }
      refreshMesh(tgt.mesh, ti);
      changed();
    }, tgt);
  }
  function serveInto(held, tgt) {
    SND.ice(); // o gelo da coqueteleira caindo no copão junto com o drink
    play('pour', 1.0, () => {
      const ti = tgt.item;
      const c = { ...(ti.contents || {}) };
      let room = (ti.max || COPAO_MAX) - (ti.goles || 0);
      for (const [k, n] of Object.entries(held.contents)) { const m = Math.min(n, room); if (m > 0) addTo(c, k, m); room -= m; }
      const r = refill(ti, c, held.shaken);
      held.contents = {}; held.shaken = 0;
      refreshMesh(tgt.mesh, ti);
      changed();
      SND.clink(0.2);
      toast(`${r.name} · miserabilidade ${r.misery.toFixed(1)} de 5, ${miseryText(r.misery)}`, 4200);
    }, tgt);
  }
  function glassToShaker(held, tgt) {
    play('pour', 0.8, () => {
      const ti = tgt.item;
      let room = SHAKER_MAX - totalDoses(ti.contents);
      for (const [k, n] of Object.entries(held.contents)) { const m = Math.min(n, room); if (m > 0) addTo(ti.contents, k, m); room -= m; }
      ti.shaken = 0;
      emptyGlass(held);
      refreshMesh(tgt.mesh, ti);
      changed();
    }, tgt);
  }
  function emptyGlass(g) {
    g.goles = 0; g.alc = 0; g.misery = undefined;
    if (g.shape === 'copao') { g.name = 'Copão vazio'; g.contents = {}; g.color = '#ffffff'; }
    else { g.contents = {}; g.name = g.name.replace(/ \(vazio\)$/, ''); }
  }

  // ---------------------------------------------------------------- animações da mão
  function play(kind, dur, apply, tgt) {
    anim = { kind, t: 0, dur, at: kind === 'sip' ? 0.5 : 0.6, done: false, apply, target: tgt }; // at: fração da animação em que o efeito acontece
    if (kind === 'pour') SND.pour(dur * 0.6);
  }

  // ---------------------------------------------------------------- usar (F / clique)
  const SIP_MSG = {
    fogo: ['Desceu rasgando', 'Opa. O chão tá se mexendo?', 'Isso é combustível de avião.', 'Sentiu o fígado pedir demissão.'],
    forte: ['Ihhh, essa bateu.', 'Desceu queimando!', 'Uau. Mais um?'],
    leve: ['Aaaah.', 'Saúde!', 'Gelada demais!', 'Desce fácil.'],
    corta: ['Deu uma acordada.', 'Bem melhor.'],
    zero: ['Refrescante.', 'Hidratou.'],
    miseria: ['Que coisa horrível. Mais um gole.', 'Isso tem gosto de arrependimento.', 'Sua língua pediu desculpa.', 'O Seu Zé olhou com pena.', 'Isso aqui é crime no Código Penal.']
  };
  const pickMsg = (k) => SIP_MSG[k][Math.floor(Math.random() * SIP_MSG[k].length)];
  function useDown() {
    if (!active || anim) return;
    useHeld = true;
    const it = slots[sel];
    if (!it || it.type === 'smoke') {
      // mão vazia com cigarro aceso: traga; com o maço: acende/traga
      if (!it && !fx.smoking) { toast('Mão vazia. 1–8 escolhe o item, E pega as coisas.', 1800); return; }
      fx.drag(() => {
        const s = slots[sel];
        if (!s || s.type !== 'smoke' || s.n <= 0) return null;
        s.n--;
        const kind = s.kind;
        if (s.n <= 0) removeSel(); else changed();
        return kind;
      });
      return;
    }
    if (it.type === 'shaker') {
      if (!totalDoses(it.contents)) { toast('Coqueteleira vazia. Olha pra ela na bancada com uma garrafa na mão e aperta E.', 3000); return; }
      shaking = true;
      return;
    }
    if (it.type === 'glass') {
      if (!it.goles) { toast(it.shape === 'copao' ? 'Copão vazio. Serve a coqueteleira nele ou despeja uma garrafa.' : 'Copo vazio.', 2200); return; }
      play('sip', 1.25, () => {
        it.goles--;
        fx.addAlcohol(it.alc || 0);
        SND.gulp();
        const k = it.misery >= 3 && Math.random() < 0.6 ? 'miseria' : it.alc >= 2.5 ? 'fogo' : it.alc >= 1.2 ? 'forte' : it.alc > 0 ? 'leve' : it.alc < 0 ? 'corta' : 'zero';
        const left = it.goles ? `${it.goles} gole${it.goles > 1 ? 's' : ''}` : 'acabou';
        toast(`${it.name}: ${pickMsg(k)} (${left}) — ${fx.levelName()}`, 2600);
        // acabou o copo (ou o drink era um crime): arroto / tossida
        if (!it.goles && Math.random() < 0.6) setTimeout(() => SND.burp(), 900);
        else if (it.misery >= 4 && Math.random() < 0.4) setTimeout(() => SND.cough(0.5), 700);
        if (!it.goles) emptyGlass(it);
        changed();
      });
      return;
    }
    if (it.type === 'bottle' || it.type === 'mixer') {
      if (it.doses <= 0) { toast('Tá vazia.', 1500); return; }
      play('sip', 1.25, () => {
        it.doses--;
        const I = ingredient(it.id);
        fx.addAlcohol(I.teor || 0);
        SND.gulp();
        const k = (I.mis || 0) >= 2 && Math.random() < 0.5 ? 'miseria' : I.teor >= 2.5 ? 'fogo' : I.teor >= 1.2 ? 'forte' : I.teor > 0 ? 'leve' : I.teor < 0 ? 'corta' : 'zero';
        toast(`${it.type === 'bottle' ? 'Gole no gargalo' : 'Gole'} de ${I.short || I.name}: ${pickMsg(k)} — ${fx.levelName()}`, 2600);
        if (I.teor >= 3 && Math.random() < 0.35) setTimeout(() => SND.cough(0.45), 800);
        else if (Math.random() < 0.15) setTimeout(() => SND.burp(0.6), 900);
        if (it.type === 'mixer' && it.doses <= 0) removeSel();
        else { if (it.type === 'bottle' && it.doses <= 0) it.name = `${I.short} (vazia)`; changed(); }
      });
    }
  }
  function useUp() {
    useHeld = false;
    if (shaking) {
      shaking = false;
      const it = slots[sel];
      if (it && it.type === 'shaker') {
        if (it.shaken >= 1) toast('Batido! Agora olha pro copão e aperta E pra servir.', 2600);
        else if (it.shaken > 0) toast(`Bateu ${Math.round(it.shaken * 100)}%… segura F mais um pouco.`, 1800);
        changed();
      }
    }
  }

  // ---------------------------------------------------------------- E: pegar / combinar
  function labelFor(w, shift) {
    const held = slots[sel];
    const c = !shift && combo(held, w);
    const name = describe(w.item);
    if (c && !c.no) return `E — ${c.label} · Shift+E pegar`;
    if (c && c.no) return `${name} — ${c.label} · Shift+E pegar`;
    return `E — pegar ${name}`;
  }
  function interactWorld(w, shift) {
    if (anim) return;
    const c = !shift && combo(slots[sel], w);
    if (c && c.run) { c.run(); return; }
    if (!hasRoom(w.item)) { toast('Mão cheia! Larga alguma coisa (Q) antes.'); return; }
    removeWorld(w);
    add(w.item);
    SND.clink(0.15);
  }

  // ---------------------------------------------------------------- Q: largar
  function drop() {
    if (!active || anim || shaking) return;
    const it = slots[sel];
    if (!it) { toast('Nada na mão pra largar.', 1400); return; }
    aim();
    const p = placePoint();
    // não empilha em cima de outro item: empurra pro lado
    for (let k = 0; k < 6; k++) {
      const hit = world.find(w => Math.hypot(w.mesh.position.x - p.x, w.mesh.position.z - p.z) < 0.09 && Math.abs(w.mesh.position.y - p.y) < 0.05);
      if (!hit) break;
      p.x += Math.cos(k * 2.1) * 0.1; p.z += Math.sin(k * 2.1) * 0.1;
    }
    const yaw = Math.atan2(-ray.direction.x, -ray.direction.z);
    placeWorld(it, p, yaw);
    slots[sel] = null;
    changed();
    SND.placeItem(it.type === 'glass' && it.shape === 'copao' ? 'copao' : it.type === 'smoke' || it.type === 'mixer' ? 'soft' : 'glass');
    toast(p.y > 0.3 ? `Guardou ${it.name} em cima da bancada.` : `Largou ${it.name} no chão.`, 1600);
  }

  // ---------------------------------------------------------------- estações da cozinha
  function stationLabel(it) {
    const held = slots[sel];
    switch (it.id) {
      case 'glasses': return held && held.type === 'shaker' && totalDoses(held.contents) ? 'E — servir a coqueteleira num copão novo' : 'E — pegar um copão';
      case 'sink':
        if (held && ((held.type === 'glass' && held.goles) || (held.type === 'shaker' && totalDoses(held.contents)) || (held.type === 'bottle' && held.doses))) return `E — jogar fora o que tem ${held.type === 'bottle' ? 'na garrafa' : held.type === 'shaker' ? 'na coqueteleira' : 'no copo'} (pia)`;
        return 'E — beber água da torneira';
      case 'trash': return held ? `E — jogar ${held.name} no lixo` : 'Lixeira (segura um item e aperta E)';
      default: return null;
    }
  }
  function station(id) {
    const held = slots[sel];
    if (id === 'glasses') {
      if (held && held.type === 'shaker' && totalDoses(held.contents)) {
        if (!slots.some(s => !s)) { toast('Mão cheia! Larga alguma coisa (Q) pra pegar o copão.'); return true; }
        const cup = newCopao();
        const r = refill(cup, { ...held.contents }, held.shaken);
        held.contents = {}; held.shaken = 0;
        add(cup, { quiet: true });
        SND.pour(0.6); SND.clink(0.2);
        toast(`${r.name} · miserabilidade ${r.misery.toFixed(1)} de 5, ${miseryText(r.misery)}`, 4200);
        return true;
      }
      if (add(newCopao())) { SND.clink(0.2); toast('Pegou um copão de 700 ml. Bonito.', 1600); }
      return true;
    }
    if (id === 'sink') {
      if (held && held.type === 'glass' && held.goles) { emptyGlass(held); changed(); SND.sink(); toast('Jogou na pia. Desperdício!', 1600); return true; }
      if (held && held.type === 'shaker' && totalDoses(held.contents)) { held.contents = {}; held.shaken = 0; changed(); SND.sink(); toast('Lavou a coqueteleira.', 1600); return true; }
      if (held && held.type === 'bottle' && held.doses) { held.doses = 0; held.name = `${ingredient(held.id).short} (vazia)`; changed(); SND.sink(); toast('Esvaziou a garrafa na pia. O Seu Zé chorou.', 2000); return true; }
      SND.sink(); setTimeout(() => SND.gulp(), 1200);
      fx.addAlcohol(-0.4);
      toast(`Bebeu água da torneira. Gosto de cano. — ${fx.levelName()}`, 2200);
      return true;
    }
    if (id === 'trash') {
      if (!held) { toast('Segura o item que quer jogar fora e aperta E.', 1800); return true; }
      removeSel();
      if (held.type === 'shaker') {
        // são só 6: a coqueteleira não vai embora, volta lavada pro lugar dela na bancada
        placeWorld(newShaker(), freeShakerSpot());
        toast('Coqueteleira não vai pro lixo: o Seu Zé lavou e devolveu pra bancada.', 2400);
        return true;
      }
      toast(`Jogou ${held.name} no lixo.`, 1600);
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- painel da adega / geladeira
  const picker = document.getElementById('picker');
  let pickerClose = null;
  function openPicker(kind, onClose) {
    pickerClose = onClose;
    const list = kind === 'shelf' ? LIQUORS : MIXERS;
    picker.querySelector('h2').textContent = kind === 'shelf' ? 'Adega do Seu Zé' : 'Geladeira';
    picker.querySelector('.pk-sub').textContent = kind === 'shelf'
      ? 'Pega uma garrafa (10 doses). O Seu Zé finge que não viu.'
      : 'Misturas pra deixar o drink ainda mais miserável (6 doses cada).';
    const grid = picker.querySelector('.pk-grid');
    grid.innerHTML = '';
    for (const it of list) {
      const b = document.createElement('button');
      b.className = 'pk-item';
      const bar = (v, max, hot) => `<span class="gm-bar">${Array.from({ length: 5 }, (_, k) => `<i class="${k < Math.round((v / max) * 5) ? 'on' : ''}${hot && k >= 4 ? ' hot' : ''}"></i>`).join('')}</span>`;
      const meta = it.teor > 0
        ? `<span>Teor</span>${bar(Math.min(it.teor, 5), 5, true)}<span>Miséria</span>${bar(Math.min(it.mis, 2.5), 2.5, false)}`
        : `<em>${it.teor < 0 ? 'Corta o porre' : 'Sem álcool'}</em><span>Miséria</span>${bar(Math.min(it.mis, 2.5), 2.5, false)}`;
      b.innerHTML = `${tagHtml(kind === 'shelf' ? { type: 'bottle', id: it.id } : { type: 'mixer', id: it.id }, 'big')}<span class="pk-nm">${it.name}</span><span class="pk-meta">${meta}</span>`;
      b.onclick = () => {
        const item = kind === 'shelf' ? newBottle(it.id) : newMixer(it.id);
        if (add(item)) { if (kind === 'shelf') { SND.bottles(); setTimeout(() => SND.cork(), 350); } else SND.play('ok', 0.4); toast(`Pegou ${it.name}.`, 1500); renderPickerFoot(); }
        else SND.play('err', 0.4);
      };
      grid.appendChild(b);
    }
    renderPickerFoot();
    picker.classList.remove('hidden');
  }
  function renderPickerFoot() {
    const free = slots.filter(s => !s).length;
    picker.querySelector('.pk-free').textContent = free ? `${free} espaço${free > 1 ? 's' : ''} livre${free > 1 ? 's' : ''} no inventário` : 'Inventário cheio';
  }
  function closePicker() {
    if (picker.classList.contains('hidden')) return;
    picker.classList.add('hidden');
    const cb = pickerClose; pickerClose = null;
    cb && cb();
  }
  picker.querySelector('[data-pk="close"]').onclick = () => closePicker();

  // ---------------------------------------------------------------- loop
  const tmpP = new THREE.Vector3();
  function update(dt, t, { enabled }) {
    active = enabled;
    syncHeld();
    target = null;
    if (enabled) { aim(); target = pick(); }
    // segurando F com a coqueteleira
    const it = slots[sel];
    if (shaking && it && it.type === 'shaker' && useHeld) {
      const before = it.shaken;
      it.shaken = Math.min(1, it.shaken + dt / 2.2);
      // chacoalhar: o sample em loop; sem ele, os cliques sintetizados
      if (!shakeSnd) shakeSnd = SND.loop('shaker', 0.55, 0);
      if (!shakeSnd) { rattleT -= dt; if (rattleT <= 0) { rattleT = 0.16; SND.rattle(); } }
      if (before < 1 && it.shaken >= 1) { toast('Batido! Agora olha pro copão e aperta E pra servir.', 2600); SND.clink(0.2); }
      if (Math.random() < dt * 4) renderHud();
    } else if (shaking && (!it || it.type !== 'shaker')) shaking = false;
    if (shakeSnd && !shaking) { shakeSnd.stop(0.2); shakeSnd = null; }
    if (!heldMesh) return;
    // pose da mão
    const rest = restPos(it);
    tmpP.copy(rest);
    let rx = 0, rz = 0, ry = -0.35;
    if (anim) {
      anim.t += dt;
      const k = anim.t / anim.dur;
      if (anim.kind === 'sip') {
        const a = k < 0.35 ? k / 0.35 : k < 0.75 ? 1 : Math.max(0, 1 - (k - 0.75) / 0.25);
        const e = a * a * (3 - 2 * a);
        tmpP.lerpVectors(rest, MOUTH, e);
        tmpP.y -= (heldMesh.userData.height || 0.1) * HELD_SCALE * 0.35 * e;
        rx = e * (k > 0.3 && k < 0.8 ? 1.05 : 0.5);
        ry = -0.35 * (1 - e);
      } else {
        // despejar: leva pra frente e inclina de lado
        const a = k < 0.3 ? k / 0.3 : k < 0.75 ? 1 : Math.max(0, 1 - (k - 0.75) / 0.25);
        const e = a * a * (3 - 2 * a);
        tmpP.x -= 0.1 * e; tmpP.y += 0.06 * e; tmpP.z -= 0.08 * e;
        rz = 1.6 * e;
      }
      if (!anim.done && k >= anim.at) { anim.done = true; anim.apply && anim.apply(); }
      if (k >= 1) anim = null;
    } else if (shaking) {
      tmpP.y += 0.04 + Math.sin(t * 28) * 0.035;
      tmpP.x += Math.cos(t * 14) * 0.015;
      rz = Math.sin(t * 28) * 0.25;
      rx = 0.3;
    } else {
      tmpP.y += Math.sin(t * 1.6) * 0.003;
    }
    heldMesh.position.copy(tmpP);
    heldMesh.rotation.set(rx, ry, rz);
  }

  load();
  renderHud();
  return {
    add, hasRoom, select, drop, useDown, useUp, update, interactWorld, labelFor, station, stationLabel, openPicker, closePicker,
    get target() { return target; },
    get selected() { return slots[sel]; },
    get busy() { return !!anim || shaking; },
    scroll(d) { select(sel + (d > 0 ? 1 : -1)); },
    addSmokes(kind, n) { return add(newSmokes(kind, n)); },
    slots, world
  };
}
