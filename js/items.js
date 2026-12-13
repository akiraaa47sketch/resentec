// Itens do inventário: garrafas da adega, misturas da geladeira, coqueteleira, copos e
// cigarros. Aqui ficam o catálogo, os modelos 3D (feitos na hora) e a "ciência" de
// misturar as coisas e dar nome pro drink miserável.
import * as THREE from 'three';
import { roundedBox as rb, lathe, smoothProfile } from './geo.js';

// teor: quanto sobe por DOSE (o porre vai de 0 a ~11). mis: quanto a coisa é miserável.
export const LIQUORS = [
  { id: 'pinga', name: 'Pinga 51 Graus', short: 'Pinga', teor: 3.0, mis: 1.4, color: '#f4eed8', glass: '#dfe8d8', shape: 'reta', label: 'Pinga', labelBg: '#e9e2cc', labelFg: '#7a2a10', emoji: '🍶' },
  { id: 'corote', name: 'Corote de Limão', short: 'Corote', teor: 1.6, mis: 2.2, color: '#d8ff6a', glass: '#c8e86a', shape: 'pet', label: 'Corote', labelBg: '#1d6b2a', labelFg: '#f2ff9a', emoji: '🧴' },
  { id: 'vodka', name: 'Vodka Barata (Kovak)', short: 'Vodka', teor: 3.0, mis: 1.2, color: '#f4f8ff', glass: '#dfe9f4', shape: 'reta', label: 'Kovak', labelBg: '#1b3b6b', labelFg: '#f4ecd8', emoji: '🍾' },
  { id: 'rum', name: 'Rum Montilla', short: 'Rum', teor: 3.0, mis: 0.8, color: '#a0521a', glass: '#6d3a1a', shape: 'reta', label: 'Montilla', labelBg: '#f2d38a', labelFg: '#6b1a10', emoji: '🍾' },
  { id: 'gin', name: 'Gin de Posto', short: 'Gin', teor: 3.0, mis: 1.0, color: '#eef8f4', glass: '#9fd4c8', shape: 'gorda', label: 'Gin Posto', labelBg: '#0f3d3a', labelFg: '#ffffff', emoji: '🍸' },
  { id: 'tequila', name: 'Tequila Genérica', short: 'Tequila', teor: 3.5, mis: 1.0, color: '#f2c94c', glass: '#e8c05a', shape: 'gorda', label: 'Tekila', labelBg: '#b8322a', labelFg: '#ffe08a', emoji: '🌵' },
  { id: 'conhaque', name: 'Conhaque de Alcatrão', short: 'Conhaque', teor: 3.0, mis: 1.6, color: '#5a2a0e', glass: '#3a1a0a', shape: 'reta', label: 'Dreher', labelBg: '#f4e3c0', labelFg: '#3a1a0a', emoji: '🥃' },
  { id: 'whisky', name: 'Whisky Paraguaio', short: 'Whisky', teor: 3.0, mis: 1.5, color: '#c27a12', glass: '#c8a050', shape: 'gorda', label: 'Old Eight', labelBg: '#1d1d1d', labelFg: '#e8c26a', emoji: '🥃' },
  { id: 'steinhaeger', name: 'Steinhaeger', short: 'Steinhaeger', teor: 3.2, mis: 1.1, color: '#f4f4e8', glass: '#9a7a4a', shape: 'reta', label: 'Steinh.', labelBg: '#f4ecd8', labelFg: '#1d1d1d', emoji: '🍶' },
  { id: 'absinto', name: 'Absinto do Paraguai', short: 'Absinto', teor: 5.5, mis: 1.2, color: '#5cff3a', glass: '#2f8a1a', shape: 'reta', label: 'Fada Verde', labelBg: '#0f3d1a', labelFg: '#9bff7a', emoji: '🧪' },
  { id: 'catuaba', name: 'Catuaba Selvagem', short: 'Catuaba', teor: 1.6, mis: 1.8, color: '#6a0f1a', glass: '#4a0a12', shape: 'vinho', label: 'Catuaba', labelBg: '#f2d200', labelFg: '#5a0a10', emoji: '🍷' },
  { id: 'vinho', name: 'Vinho Sangue de Boi', short: 'Sangue de Boi', teor: 1.2, mis: 1.5, color: '#7a0f2a', glass: '#2f5f1a', shape: 'vinho', label: 'Sangue Boi', labelBg: '#7a1020', labelFg: '#f4e3c0', emoji: '🍷' },
  { id: 'menta', name: 'Licor de Menta', short: 'Menta', teor: 1.8, mis: 1.6, color: '#2aff9a', glass: '#1a8a5a', shape: 'gorda', label: 'Menta', labelBg: '#e8fff0', labelFg: '#0a6a3a', emoji: '🌿' },
  { id: 'quente', name: 'Cerveja Quente (aberta ontem)', short: 'Cerveja Quente', teor: 0.6, mis: 2.4, color: '#c8921a', glass: '#6d3a1a', shape: 'vinho', label: 'Choppão', labelBg: '#c8a050', labelFg: '#1d1d1d', emoji: '🍺' }
];
// misturas da geladeira (teor 0, ou negativo se "corta" o porre)
export const MIXERS = [
  { id: 'groselha', name: 'Groselha', teor: 0, mis: 0.8, color: '#d8102a', emoji: '🩸', box: '#d8102a' },
  { id: 'cola', name: 'Refri de Cola (sem gás)', teor: 0, mis: 0.6, color: '#3a1a0a', emoji: '🥤', box: '#b81414' },
  { id: 'guarana', name: 'Guaraná Genérico', teor: 0, mis: 0.4, color: '#c8701a', emoji: '🥤', box: '#1f8a3a' },
  { id: 'leitecond', name: 'Leite Condensado', teor: 0, mis: 1.4, color: '#f4e8c8', emoji: '🥛', box: '#1b4fa0' },
  { id: 'uva', name: 'Suco de Uva de Caixinha', teor: 0, mis: 0.5, color: '#5a0f4a', emoji: '🍇', box: '#5a0f4a' },
  { id: 'energetico', name: 'Energético de 2 Reais', teor: -0.3, mis: 1.2, color: '#e8ff3a', emoji: '⚡', box: '#1d1d1d' },
  { id: 'limao', name: 'Suco de Limão', teor: 0, mis: 0.2, color: '#d8f08a', emoji: '🍋', box: '#6fbf2a' },
  { id: 'leite', name: 'Leite de Saquinho', teor: 0, mis: 1.6, color: '#fbfaf4', emoji: '🥛', box: '#f4f4f4' },
  { id: 'ovo', name: 'Ovo Cru', teor: 0, mis: 2.5, color: '#f2c230', emoji: '🥚', box: '#f2e6c8' },
  { id: 'pimenta', name: 'Molho de Pimenta', teor: 0, mis: 1.8, color: '#c41d0a', emoji: '🌶️', box: '#c41d0a' },
  { id: 'cafe', name: 'Café Requentado', teor: -0.8, mis: 1.0, color: '#2b1306', emoji: '☕', box: '#3b2412' },
  { id: 'agua', name: 'Água da Torneira', teor: -0.4, mis: 0.3, color: '#cfe8ff', emoji: '💧', box: '#9ac8ff' }
];
const ING = new Map([...LIQUORS.map(l => [l.id, { ...l, kind: 'liquor' }]), ...MIXERS.map(m => [m.id, { ...m, kind: 'mixer' }])]);
export const ingredient = (id) => ING.get(id);

export const SHAKER_MAX = 8;     // doses
export const COPAO_MAX = 10;     // goles
const BOTTLE_DOSES = 10, MIXER_DOSES = 6;

// ---------------------------------------------------------------- fábrica de itens (objetos simples, dá pra salvar)
let uid = 1;
const nid = () => `i${Date.now().toString(36)}${(uid++).toString(36)}`;
export function newBottle(id) { const L = ING.get(id); return { uid: nid(), type: 'bottle', id, name: L.name, doses: BOTTLE_DOSES, max: BOTTLE_DOSES }; }
export function newMixer(id) { const M = ING.get(id); return { uid: nid(), type: 'mixer', id, name: M.name, doses: MIXER_DOSES, max: MIXER_DOSES }; }
export function newShaker() { return { uid: nid(), type: 'shaker', name: 'Coqueteleira', contents: {}, shaken: 0 }; }
export function newCopao() { return { uid: nid(), type: 'glass', shape: 'copao', name: 'Copão vazio', goles: 0, max: COPAO_MAX, alc: 0, color: '#ffffff', contents: {} }; }
export function newSmokes(kind, n) { return { uid: nid(), type: 'smoke', kind, n, name: kind === 'charuto' ? 'Charuto' : kind === 'palheiro' ? 'Palheiro' : n > 1 ? 'Maço de cigarro' : 'Cigarro' }; }

// item comprado no balcão -> item de inventário
const MENU_COLORS = {
  chopp: '#e8a317', lata: '#e8a317', longneck: '#e0a020', preta: '#2b1306', ipa: '#d08a1a', litrao: '#e8a317',
  caipirinha: '#e8f0c0', caipiroska: '#e53950', batida: '#f5f0e1', rabodegalo: '#8a2a12', cuba: '#5a2a12', gintonica: '#e8f8f0', quentao: '#a0522d', sunset: '#ff5fa2',
  pinga: '#f4eed8', envelhecida: '#d8a040', conhaque: '#5a2a0e', vodka: '#f4f8ff', whisky: '#c27a12', tequila: '#f2c94c', steinhaeger: '#f4f4e8', absinto: '#5cff3a', mataleao: '#b000ff',
  agua: '#cfe8ff', guarana: '#c8701a', cola: '#3a1a0a', suco: '#ffa020', coco: '#f4f4e8', cafe: '#3b2412'
};
const MENU_EMOJI = { CERVEJAS: '🍺', DRINKS: '🍹', DOSES: '🥃', 'SEM ÁLCOOL': '🥤' };
export function fromMenu(it, cat) {
  if (it.cigs) return newSmokes(it.kind || 'cigarro', it.cigs);
  const shape = cat === 'CERVEJAS' ? (it.id === 'litrao' ? 'litrao' : it.id === 'lata' ? 'lata' : 'tulipa') : cat === 'DOSES' ? 'dose' : it.id === 'cafe' ? 'xicara' : 'long';
  const goles = shape === 'dose' ? 1 : shape === 'litrao' ? 10 : shape === 'xicara' ? 3 : cat === 'CERVEJAS' ? 5 : cat === 'DRINKS' ? 4 : 3;
  return { uid: nid(), type: 'glass', shape, name: it.name, emoji: it.id === 'cafe' ? '☕' : MENU_EMOJI[cat] || '🥤', goles, max: goles, alc: (it.teor || 0) / goles, color: MENU_COLORS[it.id] || '#e8a317', foam: cat === 'CERVEJAS' && it.id !== 'preta' };
}

// ---------------------------------------------------------------- rótulo (o "ícone" de cada item no HUD)
function inkFor(hex) {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  if (!Number.isFinite(n)) return '#1a0f08';
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1a0f08' : '#fbf5ea';
}
const shortName = (s) => String(s || '').split(/[\s(]/)[0];
/** { text, bg, fg, kind } — usa o rótulo de verdade da garrafa quando ela tem um */
export function labelOf(it) {
  if (!it) return null;
  if (it.type === 'bottle') { const L = ING.get(it.id); return { text: L.label || L.short, bg: L.labelBg, fg: L.labelFg, kind: 'bottle' }; }
  if (it.type === 'mixer') { const M = ING.get(it.id); return { text: shortName(M.name), bg: M.box, fg: inkFor(M.box), kind: 'box' }; }
  if (it.type === 'shaker') return { text: 'Shaker', bg: '#c9ccd1', fg: '#1a0f08', kind: 'box' };
  if (it.type === 'smoke') return { text: it.kind === 'charuto' ? 'Charuto' : it.kind === 'palheiro' ? 'Palheiro' : 'Cigarro', bg: it.kind === 'palheiro' ? '#d9c38a' : it.kind === 'charuto' ? '#6b3a1a' : '#f4ecdb', fg: it.kind === 'charuto' ? '#f4e3c0' : '#7a1a10', kind: 'box' };
  if (it.type === 'glass') {
    const bg = it.goles ? it.color || '#e8a317' : '#3a2c24';
    return { text: it.goles ? shortName(it.name) : 'Vazio', bg, fg: it.goles ? inkFor(bg) : '#cdb8a0', kind: 'glass' };
  }
  return { text: it.name, bg: '#f4ecdb', fg: '#1a0f08', kind: 'box' };
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function tagHtml(it, extra = '') {
  const l = labelOf(it);
  if (!l) return '';
  return `<span class="tag ${l.kind === 'glass' ? 'glass' : ''} ${extra}" style="--tag-bg:${l.bg};--tag-fg:${l.fg}">${esc(l.text)}</span>`;
}

// ---------------------------------------------------------------- textos pro HUD
export function emojiOf(it) {
  if (!it) return '';
  if (it.type === 'bottle') return ING.get(it.id).emoji;
  if (it.type === 'mixer') return ING.get(it.id).emoji;
  if (it.type === 'shaker') return '🍸';
  if (it.type === 'smoke') return it.kind === 'charuto' ? '🚬' : it.kind === 'palheiro' ? '🌾' : '🚬';
  if (it.type === 'glass') return it.emoji || (it.shape === 'copao' ? '🥤' : '🍹');
  return '❔';
}
export function fillOf(it) {
  if (!it) return null;
  if (it.type === 'bottle' || it.type === 'mixer') return it.doses / it.max;
  if (it.type === 'glass') return it.max ? it.goles / it.max : 0;
  if (it.type === 'shaker') return totalDoses(it.contents) / SHAKER_MAX;
  return null;
}
export function countOf(it) { return it && it.type === 'smoke' && it.n > 1 ? it.n : null; }
export function describe(it) {
  if (!it) return '';
  if (it.type === 'bottle') return `${it.name} — ${it.doses}/${it.max} doses`;
  if (it.type === 'mixer') return `${it.name} — ${it.doses}/${it.max} doses`;
  if (it.type === 'smoke') return it.n > 1 ? `${it.name} (${it.n})` : it.name;
  if (it.type === 'shaker') {
    const n = totalDoses(it.contents);
    if (!n) return 'Coqueteleira vazia';
    return `Coqueteleira: ${listContents(it.contents)}${it.shaken >= 1 ? ' · batida' : it.shaken > 0 ? ` · batendo ${Math.round(it.shaken * 100)}%` : ' · segura F pra bater'}`;
  }
  if (it.type === 'glass') {
    if (!it.goles) return it.shape === 'copao' ? 'Copão vazio' : `${it.name} (vazio)`;
    return `${it.name} — ${it.goles} gole${it.goles > 1 ? 's' : ''}${it.misery !== undefined ? ` · miséria ${it.misery.toFixed(1)}` : ''}`;
  }
  return it.name;
}
export function totalDoses(c) { let n = 0; for (const k in c) n += c[k]; return n; }
export function listContents(c) { return Object.entries(c).map(([k, n]) => `${n}× ${ING.get(k)?.short || ING.get(k)?.name || k}`).join(', '); }

// ---------------------------------------------------------------- a química do boteco
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function mixColor(contents) {
  const c = new THREE.Color(0, 0, 0), tmp = new THREE.Color();
  let n = 0;
  for (const [k, d] of Object.entries(contents)) { tmp.set(ING.get(k)?.color || '#888'); c.r += tmp.r * d; c.g += tmp.g * d; c.b += tmp.b * d; n += d; }
  if (!n) return '#ffffff';
  c.multiplyScalar(1 / n);
  return '#' + c.getHexString();
}
const PRE = ['Rabo de', 'Suor de', 'Lágrima de', 'Bafo de', 'Ressaca de', 'Choro de', 'Sovaco de', 'Vingança de', 'Velório de', 'Mijo de', 'Desgosto de', 'Gemido de'];
const POS = ['Galo', 'Tio do Pavê', 'Corno', 'Cachorro Molhado', 'Defunto', 'Capeta', 'Sogra', 'Pedreiro', 'Caminhoneiro', 'Ex', 'Pastor', 'Goleiro', 'Síndico', 'Vizinho'];
const SOLO = ['Mata-Rato', 'Pé-de-Cabra', 'Arrasta-Chinelo', 'Levanta-Defunto', 'Esquenta-Fígado', 'Tira-Teima', 'Bota-Fogo', 'Some-Família', 'Derruba-Poste', 'Engole-Choro'];
// mistura o que tem na coqueteleira -> drink servido no copão
export function brew(contents, shaken) {
  const doses = totalDoses(contents);
  let alc = 0, mis = 0, liquors = 0, mixers = 0;
  const ids = Object.keys(contents).sort();
  for (const k of ids) {
    const I = ING.get(k), d = contents[k];
    alc += (I.teor || 0) * d;
    mis += (I.mis || 0) * Math.sqrt(d);
    if (I.kind === 'liquor') liquors++; else mixers++;
  }
  // regras da miséria: misturar destilado é crime, mistura sem bater é pior, só álcool é pedir pra morrer
  if (liquors >= 2) mis += (liquors - 1) * 0.9;
  if (!mixers && liquors) mis += 0.8;
  if (shaken < 1) mis += 0.8;
  if (contents.leite && (contents.limao || contents.groselha)) mis += 1.2; // talhou
  if (contents.ovo) mis += 0.5;
  const misery = Math.max(0, Math.min(5, mis * 0.55 + (alc / Math.max(1, doses)) * 0.35));
  const h = hash(ids.map(k => k + contents[k]).join('|'));
  let name;
  const only = ids.length === 1 ? ING.get(ids[0]) : null;
  if (only && only.kind === 'liquor') name = `Copão de ${only.short} (sem mistura)`;
  else if (contents.pinga && contents.limao && ids.length === 2) name = 'Caipirinha de Pobre';
  else if (contents.vinho && contents.cola) name = 'Calimocho de Rodoviária';
  else if (contents.catuaba && contents.energetico) name = 'Foguete do Baile';
  else if (contents.leitecond && (contents.pinga || contents.vodka)) name = 'Batida do Capeta';
  else if (contents.groselha && ids.some(k => ING.get(k).kind === 'liquor')) name = `Sangue de ${POS[h % POS.length]}`;
  else if (h % 3 === 0) name = SOLO[(h >>> 3) % SOLO.length];
  else name = `${PRE[(h >>> 2) % PRE.length]} ${POS[(h >>> 6) % POS.length]}`;
  if (shaken < 1) name += ' (mal batido)';
  const goles = Math.max(1, Math.min(COPAO_MAX, doses));
  return { name, goles, alc: alc / goles, color: mixColor(contents), misery: Math.round(misery * 10) / 10 };
}
export function miseryText(m) {
  if (m >= 4.5) return 'NÍVEL CRIME CONTRA A HUMANIDADE';
  if (m >= 3.5) return 'miserável de verdade';
  if (m >= 2.5) return 'bem miserável';
  if (m >= 1.5) return 'meio duvidoso';
  return 'até que bebível';
}

// ---------------------------------------------------------------- modelos 3D
const geoCache = {};
const G = (k, make) => geoCache[k] || (geoCache[k] = make());
const BOTTLE_PROF = {
  reta: [[0.0001, 0], [0.036, 0], [0.038, 0.006], [0.038, 0.2], [0.03, 0.23], [0.013, 0.25], [0.012, 0.3], [0.0001, 0.305]],
  gorda: [[0.0001, 0], [0.045, 0], [0.047, 0.006], [0.047, 0.15], [0.036, 0.18], [0.015, 0.2], [0.014, 0.24], [0.0001, 0.245]],
  pet: [[0.0001, 0], [0.04, 0], [0.042, 0.03], [0.038, 0.06], [0.042, 0.09], [0.042, 0.19], [0.022, 0.24], [0.014, 0.26], [0.0001, 0.265]],
  vinho: [[0.0001, 0], [0.034, 0], [0.036, 0.006], [0.036, 0.19], [0.03, 0.23], [0.014, 0.26], [0.012, 0.32], [0.0001, 0.325]]
};
const glassMat = () => new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
const liquidMat = (col) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, transparent: true, opacity: 0.9, roughness: 0.15 });
// metal "meio fosco": sem mapa de ambiente (reflexo desligado) metal puro fica preto
const steel = new THREE.MeshStandardMaterial({ color: '#d2d6db', metalness: 0.55, roughness: 0.28 });
const M_ = (o) => new THREE.MeshStandardMaterial(o);

// líquido que sobe e desce: um cilindro com a base no 0, escalado em y
function liquid(r0, r1, h, col, y0 = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 16); g.translate(0, h / 2, 0);
  const m = new THREE.Mesh(g, liquidMat(col));
  m.position.y = y0;
  m.userData.h = h;
  return m;
}

// monta o objeto 3D de um item (tamanho real, base no y=0). userData.liquid é o líquido.
export function makeMesh(it) {
  const g = new THREE.Group();
  g.userData.item = it;
  if (it.type === 'bottle') {
    const L = ING.get(it.id);
    const prof = BOTTLE_PROF[L.shape] || BOTTLE_PROF.reta;
    g.add(new THREE.Mesh(G('b' + L.shape, () => lathe(prof, 16)), M_({ color: L.glass, transparent: true, opacity: 0.45, roughness: 0.06, depthWrite: false })));
    const r = prof[2][0] - 0.004;
    const liq = liquid(r, r, prof[3][1] - 0.01, L.color, 0.004);
    g.add(liq); g.userData.liquid = liq;
    const lab = new THREE.Mesh(G('lab' + L.shape, () => new THREE.CylinderGeometry(r + 0.005, r + 0.005, 0.08, 16, 1, true)), M_({ color: L.labelBg, roughness: 0.7 }));
    lab.position.y = 0.1; g.add(lab);
    const stripe = new THREE.Mesh(G('labs' + L.shape, () => new THREE.CylinderGeometry(r + 0.006, r + 0.006, 0.018, 16, 1, true)), M_({ color: L.labelFg, roughness: 0.7 }));
    stripe.position.y = 0.1; g.add(stripe);
    const top = prof[prof.length - 1][1];
    const cap = new THREE.Mesh(G('cap', () => new THREE.CylinderGeometry(0.014, 0.014, 0.03, 10)), M_({ color: '#c9a03c', metalness: 1, roughness: 0.3 }));
    cap.position.y = top - 0.01; g.add(cap);
    g.userData.height = top;
  } else if (it.type === 'mixer') {
    const Mx = ING.get(it.id);
    if (it.id === 'ovo') {
      const egg = new THREE.Mesh(G('egg', () => new THREE.SphereGeometry(0.025, 14, 10)), M_({ color: '#f4ead2', roughness: 0.6 }));
      egg.scale.set(1, 1.3, 1); egg.position.y = 0.032;
      const box = new THREE.Mesh(G('eggbox', () => rb(0.16, 0.04, 0.11, 0.01)), M_({ color: '#b8a888', roughness: 1 }));
      box.position.y = 0.02; g.add(box);
      for (let i = 0; i < Math.max(1, Math.ceil(it.doses / 2)); i++) { const e = egg.clone(); e.position.set(-0.05 + (i % 3) * 0.05, 0.05, i < 3 ? -0.025 : 0.025); g.add(e); }
      g.userData.height = 0.08;
    } else {
      const box = new THREE.Mesh(G('carton', () => rb(0.07, 0.19, 0.07, 0.008)), M_({ color: Mx.box, roughness: 0.6 }));
      box.position.y = 0.095; g.add(box);
      const band = new THREE.Mesh(G('cartonb', () => rb(0.072, 0.06, 0.072, 0.006)), M_({ color: '#ffffff', roughness: 0.6 }));
      band.position.y = 0.11; g.add(band);
      const dot = new THREE.Mesh(G('cartond', () => new THREE.CircleGeometry(0.018, 14)), M_({ color: Mx.color, roughness: 0.5 }));
      dot.position.set(0, 0.11, 0.0365); g.add(dot);
      const cap = new THREE.Mesh(G('cartonc', () => new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10)), M_({ color: '#f2f2f2', roughness: 0.4 }));
      cap.position.set(0.015, 0.2, 0.015); g.add(cap);
      g.userData.height = 0.2;
    }
  } else if (it.type === 'shaker') {
    const body = lathe(smoothProfile([[0.0001, 0], [0.036, 0], [0.04, 0.01], [0.046, 0.14], [0.047, 0.15]], 10), 22);
    g.add(new THREE.Mesh(G('shk', () => body), steel));
    const lid = new THREE.Mesh(G('shkl', () => lathe(smoothProfile([[0.048, 0], [0.046, 0.03], [0.026, 0.07], [0.016, 0.09], [0.016, 0.11], [0.0001, 0.112]], 10), 22)), steel);
    lid.position.y = 0.145; g.add(lid);
    const capM = new THREE.Mesh(G('shkc', () => new THREE.CylinderGeometry(0.019, 0.019, 0.03, 14)), steel);
    capM.position.y = 0.255; g.add(capM);
    g.userData.height = 0.27;
  } else if (it.type === 'glass') {
    let r0 = 0.03, r1 = 0.036, h = 0.12, opaque = null;
    if (it.shape === 'copao') { r0 = 0.036; r1 = 0.05; h = 0.19; }
    else if (it.shape === 'tulipa') { r0 = 0.026; r1 = 0.038; h = 0.18; }
    else if (it.shape === 'litrao') { r0 = 0.04; r1 = 0.04; h = 0.3; opaque = '#6d3a1a'; }
    else if (it.shape === 'lata') { r0 = 0.033; r1 = 0.033; h = 0.122; opaque = '#c8102e'; }
    else if (it.shape === 'dose') { r0 = 0.018; r1 = 0.024; h = 0.055; }
    else if (it.shape === 'xicara') { r0 = 0.03; r1 = 0.038; h = 0.065; opaque = '#f4f1ea'; }
    if (it.shape === 'litrao') {
      const prof = [[0.0001, 0], [0.04, 0], [0.042, 0.006], [0.042, 0.2], [0.032, 0.24], [0.014, 0.27], [0.013, 0.3], [0.0001, 0.305]];
      g.add(new THREE.Mesh(G('litrao', () => lathe(prof, 16)), M_({ color: opaque, transparent: true, opacity: 0.75, roughness: 0.05 })));
      const liq = liquid(0.038, 0.038, 0.19, it.color, 0.006); g.add(liq); g.userData.liquid = liq;
      g.userData.height = 0.3;
    } else if (opaque) {
      const cup = new THREE.Mesh(G('cup' + it.shape, () => new THREE.CylinderGeometry(r1, r0, h, 18, 1, it.shape === 'xicara')), M_({ color: opaque, roughness: it.shape === 'lata' ? 0.3 : 0.4, metalness: it.shape === 'lata' ? 0.6 : 0, side: THREE.DoubleSide }));
      cup.position.y = h / 2; g.add(cup);
      if (it.shape === 'xicara') {
        const liq = liquid(r0 - 0.003, r1 - 0.003, h - 0.012, it.color, 0.006); g.add(liq); g.userData.liquid = liq;
        const handle = new THREE.Mesh(G('xh', () => new THREE.TorusGeometry(0.018, 0.005, 6, 12, Math.PI)), M_({ color: opaque, roughness: 0.4 }));
        handle.position.set(r1, h / 2, 0); handle.rotation.z = -Math.PI / 2; g.add(handle);
      } else {
        const top = new THREE.Mesh(G('latatop', () => new THREE.CylinderGeometry(0.03, 0.033, 0.006, 18)), steel);
        top.position.y = h + 0.003; g.add(top);
        const band = new THREE.Mesh(G('latab', () => new THREE.CylinderGeometry(0.0335, 0.0335, 0.04, 18, 1, true)), M_({ color: '#f2f2f2', roughness: 0.4 }));
        band.position.y = h * 0.55; g.add(band);
      }
      g.userData.height = h;
    } else {
      const cupMat = it.shape === 'copao' ? M_({ color: '#e8f0ff', transparent: true, opacity: 0.32, roughness: 0.25, side: THREE.DoubleSide, depthWrite: false }) : glassMat();
      const cup = new THREE.Mesh(G('cup' + it.shape, () => { const c = new THREE.CylinderGeometry(r1, r0, h, 20, 1, true); c.translate(0, h / 2, 0); return c; }), cupMat);
      g.add(cup);
      const bottom = new THREE.Mesh(G('bot' + it.shape, () => new THREE.CylinderGeometry(r0, r0, 0.006, 20)), cupMat);
      bottom.position.y = 0.003; g.add(bottom);
      if (it.shape === 'copao') { // frisos do copo de plástico
        for (let i = 1; i < 4; i++) {
          const y = h * i / 4, rr = r0 + (r1 - r0) * i / 4 + 0.001;
          const ring = new THREE.Mesh(G('cpr' + i, () => new THREE.TorusGeometry(rr, 0.0015, 4, 24)), cupMat);
          ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
        }
      }
      const liq = liquid(r0 - 0.002, r1 - 0.004, h - 0.012, it.color, 0.006);
      g.add(liq); g.userData.liquid = liq;
      if (it.foam) {
        const f = new THREE.Mesh(G('foam' + it.shape, () => new THREE.CylinderGeometry(r1 - 0.004, r1 - 0.006, 0.02, 18)), M_({ color: '#fffaf0', roughness: 0.9 }));
        g.add(f); g.userData.foam = f;
      }
      g.userData.height = h;
    }
  } else if (it.type === 'smoke') {
    if (it.kind === 'charuto') {
      const c = new THREE.Mesh(G('charuto', () => new THREE.CylinderGeometry(0.009, 0.009, 0.14, 12)), M_({ color: '#5a3418', roughness: 0.9 }));
      c.rotation.z = Math.PI / 2; c.position.y = 0.01; g.add(c);
      const band = new THREE.Mesh(G('charutob', () => new THREE.CylinderGeometry(0.0095, 0.0095, 0.015, 12)), M_({ color: '#c9a03c', roughness: 0.4, metalness: 0.5 }));
      band.rotation.z = Math.PI / 2; band.position.set(-0.04, 0.01, 0); g.add(band);
      g.userData.height = 0.02;
    } else if (it.kind === 'palheiro') {
      for (let i = 0; i < Math.min(3, it.n); i++) {
        const c = new THREE.Mesh(G('palheiro', () => new THREE.CylinderGeometry(0.006, 0.005, 0.09, 8)), M_({ color: '#d9c08a', roughness: 1 }));
        c.rotation.z = Math.PI / 2; c.position.set(0, 0.006, -0.012 + i * 0.012); g.add(c);
      }
      g.userData.height = 0.015;
    } else {
      const pack = new THREE.Mesh(G('pack', () => rb(0.055, 0.085, 0.022, 0.004)), M_({ color: '#f4f1ea', roughness: 0.6 }));
      pack.position.y = 0.0425; g.add(pack);
      const top = new THREE.Mesh(G('packt', () => rb(0.056, 0.03, 0.023, 0.004)), M_({ color: '#c8102e', roughness: 0.5 }));
      top.position.y = 0.07; g.add(top);
      if (it.n === 1) { pack.visible = top.visible = false; const c = new THREE.Mesh(G('cig1', () => new THREE.CylinderGeometry(0.0045, 0.0045, 0.08, 8)), M_({ color: '#f5f2ea', roughness: 0.8 })); c.rotation.z = Math.PI / 2; c.position.y = 0.005; g.add(c); g.userData.height = 0.01; }
      else g.userData.height = 0.085;
    }
  }
  refreshMesh(g, it);
  return g;
}
// atualiza o nível/cor do líquido depois de beber/despejar
export function refreshMesh(g, it) {
  const liq = g.userData.liquid;
  if (liq) {
    const f = fillOf(it) ?? 0;
    liq.visible = f > 0.01;
    liq.scale.y = Math.max(0.02, f);
    if (it.type === 'glass') liq.material.color.set(it.color), liq.material.emissive.set(it.color);
  }
  if (g.userData.foam) {
    const f = fillOf(it) ?? 0;
    g.userData.foam.visible = f > 0.01;
    g.userData.foam.position.y = 0.006 + liq.userData.h * f + 0.008;
  }
}
