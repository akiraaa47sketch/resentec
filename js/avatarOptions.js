// Catálogo da personalização: tudo que dá pra escolher no personagem.
// Cada grupo: { key, label, options: [[id, nome]] } ou { key, label, colors: [...] }.

export const SKINS = ['#f6d3b3', '#eab894', '#d9a47c', '#c58c63', '#a8714e', '#8d5a3b', '#6b4029', '#4a2a1a', '#f4c35a'];
export const HAIR_COLORS = ['#0f0b09', '#2a1a10', '#4a2c17', '#7a4a22', '#b07a3a', '#d9b26a', '#e8d9a8', '#9a9a9a', '#e8e8e8', '#b8321f', '#e05a9a', '#3a6ad0', '#2aa36a', '#7a3ad0'];
export const EYE_COLORS = ['#3b2314', '#5a3a1a', '#2a6a3a', '#3a6ab0', '#6a7a8a', '#111111', '#8a3ac0'];
export const CLOTH_COLORS = ['#f2f2f2', '#1c1c1c', '#c43c2c', '#e0a21b', '#f2d200', '#1f8a3a', '#1f9d8b', '#3a6ea5', '#1f4fa8', '#3a3f8f', '#7a3b8f', '#e05a9a', '#5d4a3a', '#8a6a3a', '#2b2b38', '#6b6b6b', '#ff7a2a', '#a8d8f0'];
export const PANTS_COLORS = ['#2b2b38', '#1c1c1c', '#3b4b6b', '#22324a', '#5a7aa8', '#3a2a1a', '#6b5a3a', '#c9b48a', '#6b6b6b', '#f2f2f2', '#7a1d1d', '#1f4f2a'];
export const SHOE_COLORS = ['#1d1512', '#0c0c0c', '#f2f2f2', '#6b3a1f', '#c43c2c', '#1f4fa8', '#e0a21b', '#9a9a9a'];
export const METAL_COLORS = ['#1a1a1a', '#d8a93a', '#c9c9c9', '#7a2a1a', '#e05a9a', '#1f4fa8', '#f2f2f2'];

export const TABS = [
  {
    id: 'rosto', label: 'Rosto', groups: [
      { key: 'skin', label: 'Pele', colors: SKINS },
      { key: 'face', label: 'Rosto pronto', faces: true, options: [['montar', 'Montar'], ['fofo', 'Fofo'], ['risonho', 'Risonho'], ['espantado', 'Espantado'], ['invocado', 'Invocado'], ['tristinho', 'Tristinho'], ['chorao', 'Chorão'], ['piscadinha', 'Piscadinha'], ['zoeiro', 'Zoeiro'], ['timido', 'Tímido'], ['nervoso', 'Nervoso'], ['entediado', 'Entediado'], ['deBoa', 'De boa'], ['confuso', 'Confuso'], ['tonto', 'Tonto'], ['serio', 'Sério'], ['deslumbrado', 'Deslumbrado']] },
      { key: 'eyes', label: 'Olhos', options: [['normal', 'Normal'], ['grande', 'Grandão'], ['feliz', 'Feliz'], ['sono', 'Com sono'], ['bravo', 'Bravo'], ['pontinho', 'Pontinho'], ['cilios', 'Com cílios'], ['piscando', 'Piscadinha'], ['nenhum', 'Sem rosto']] },
      { key: 'eyeColor', label: 'Cor dos olhos', colors: EYE_COLORS },
      { key: 'brows', label: 'Sobrancelha', options: [['normal', 'Normal'], ['grossa', 'Grossa'], ['fina', 'Fina'], ['brava', 'Brava'], ['preocupada', 'Preocupada'], ['monocelha', 'Monocelha'], ['nenhuma', 'Nenhuma']] },
      { key: 'nose', label: 'Nariz', options: [['bolinha', 'Bolinha'], ['batata', 'Batata'], ['pontudo', 'Pontudo'], ['risco', 'Risquinho'], ['nenhum', 'Nenhum']] },
      { key: 'mouth', label: 'Boca', options: [['sorriso', 'Sorriso'], ['sorrisao', 'Sorrisão'], ['neutra', 'Séria'], ['deLado', 'De lado'], ['o', 'Espanto'], ['lingua', 'Língua'], ['triste', 'Triste'], ['dentuca', 'Dentuça']] },
      { key: 'beard', label: 'Barba', options: [['nenhuma', 'Nenhuma'], ['porFazer', 'Por fazer'], ['cavanhaque', 'Cavanhaque'], ['cheia', 'Cheia'], ['bigode', 'Bigode'], ['bigodao', 'Bigodão'], ['costeleta', 'Costeleta']] },
      { key: 'marks', label: 'Detalhes', options: [['nenhum', 'Nenhum'], ['sardas', 'Sardas'], ['bochechas', 'Bochechas'], ['pinta', 'Pinta'], ['cicatriz', 'Cicatriz'], ['olheiras', 'Olheiras'], ['batom', 'Batom']] }
    ]
  },
  {
    id: 'cabelo', label: 'Cabelo', groups: [
      { key: 'hair', label: 'Corte', options: [['franjao', 'Franjão'], ['topeteLado', 'Topete de lado'], ['social', 'Social com risca'], ['curtinho', 'Curtinho'], ['longoFranja', 'Longo com franja'], ['longoRisca', 'Longo repartido'], ['longoCamadas', 'Longo em camadas'], ['curto', 'Social'], ['topete', 'Topete'], ['espetado', 'Espetado'], ['baguncado', 'Bagunçado'], ['franja', 'Joãozinho'], ['raspado', 'Raspado'], ['cacheado', 'Cacheado'], ['black', 'Black power'], ['moicano', 'Moicano'], ['punk', 'Punk de lado'], ['juba', 'Juba'], ['longo', 'Longo liso'], ['liso', 'Liso reto'], ['ondulado', 'Longo de lado'], ['repicado', 'Repicado'], ['chanel', 'Chanel com tiara'], ['cacheadoLongo', 'Longo cacheado'], ['rabo', 'Rabo de cavalo'], ['coque', 'Coque'], ['chiquinha', 'Maria-chiquinha'], ['dread', 'Dread'], ['calvo', 'Calvo'], ['careca', 'Careca']] },
      { key: 'hairColor', label: 'Cor', colors: HAIR_COLORS }
    ]
  },
  {
    id: 'chapeu', label: 'Chapéu', groups: [
      { key: 'hat', label: 'Chapéu', options: [['nenhum', 'Nenhum'], ['bone', 'Boné'], ['boneTras', 'Boné pra trás'], ['gorro', 'Gorro'], ['palha', 'Chapéu de palha'], ['fedora', 'Fedora'], ['cartola', 'Cartola'], ['balde', 'Bucket'], ['bandana', 'Bandana']] },
      { key: 'hatColor', label: 'Cor', colors: CLOTH_COLORS }
    ]
  },
  {
    id: 'oculos', label: 'Óculos', groups: [
      { key: 'glasses', label: 'Modelo', options: [['nenhum', 'Nenhum'], ['redondo', 'Redondo'], ['quadrado', 'Quadrado'], ['nerd', 'Nerd'], ['aviador', 'Aviador escuro'], ['escuro', 'Óculos escuro'], ['gatinho', 'Gatinho'], ['coracao', 'Coração'], ['monoculo', 'Monóculo']] },
      { key: 'glassesColor', label: 'Armação', colors: METAL_COLORS }
    ]
  },
  {
    id: 'acessorios', label: 'Acessórios', groups: [
      { key: 'acc', label: 'Acessório', options: [['nenhum', 'Nenhum'], ['corrente', 'Corrente de ouro'], ['perolas', 'Colar de pérolas'], ['gravata', 'Gravata'], ['borboleta', 'Gravata-borboleta'], ['cachecol', 'Cachecol'], ['fone', 'Fone de ouvido'], ['bolsa', 'Bolsinha'], ['crucifixo', 'Crucifixo']] },
      { key: 'accColor', label: 'Cor', colors: CLOTH_COLORS },
      { key: 'earrings', label: 'Brinco', options: [['nenhum', 'Nenhum'], ['argola', 'Argola'], ['bolinha', 'Bolinha'], ['perola', 'Pérola']] },
      { key: 'earColor', label: 'Cor do brinco', colors: ['#d8a93a', '#d9d9d9', '#1a1a1a', '#e05a9a'] }
    ]
  },
  {
    id: 'roupa', label: 'Roupa', groups: [
      { key: 'top', label: 'Parte de cima', options: [['camiseta', 'Camiseta'], ['regata', 'Regata'], ['mangaLonga', 'Manga longa'], ['social', 'Camisa social'], ['time', 'Camisa de time'], ['jaqueta', 'Jaqueta'], ['moletom', 'Moletom'], ['golaV', 'Gola V'], ['avental', 'Avental']] },
      { key: 'pattern', label: 'Estampa', options: [['liso', 'Lisa'], ['listrado', 'Listrada'], ['xadrez', 'Xadrez'], ['floral', 'Florida'], ['bolinhas', 'Bolinhas'], ['camuflado', 'Camuflada']] },
      { key: 'topColor', label: 'Cor principal', colors: CLOTH_COLORS },
      { key: 'topColor2', label: 'Segunda cor', colors: CLOTH_COLORS }
    ]
  },
  {
    id: 'calca', label: 'Calça e pé', groups: [
      { key: 'bottom', label: 'Modelo', options: [['calca', 'Calça'], ['jeans', 'Jeans'], ['cargo', 'Cargo'], ['larga', 'Pantalona'], ['bermuda', 'Bermuda'], ['short', 'Short']] },
      { key: 'bottomColor', label: 'Cor', colors: PANTS_COLORS },
      { key: 'shoes', label: 'Calçado', options: [['tenis', 'Tênis'], ['botinha', 'Tênis cano alto'], ['sapato', 'Sapato'], ['bota', 'Bota'], ['sapatilha', 'Sapatilha'], ['chinelo', 'Chinelo']] },
      { key: 'shoeColor', label: 'Cor do calçado', colors: SHOE_COLORS }
    ]
  },
  {
    id: 'corpo', label: 'Corpo', groups: [
      { key: 'build', label: 'Corpo', options: [['magro', 'Magro'], ['normal', 'Normal'], ['forte', 'Fortinho']] },
      { key: 'height', label: 'Altura', options: [['baixo', 'Baixinho'], ['medio', 'Médio'], ['alto', 'Alto']] }
    ]
  }
];

export const DEFAULT_LOOK = {
  skin: '#d9a47c', face: 'montar', eyes: 'normal', eyeColor: '#3b2314', brows: 'normal', nose: 'bolinha', mouth: 'sorriso', beard: 'nenhuma', marks: 'nenhum',
  hair: 'curto', hairColor: '#2a1a10', hat: 'nenhum', hatColor: '#1f4fa8', glasses: 'nenhum', glassesColor: '#1a1a1a',
  acc: 'nenhum', accColor: '#c43c2c', top: 'camiseta', pattern: 'liso', topColor: '#3a6ea5', topColor2: '#f2f2f2',
  bottom: 'jeans', bottomColor: '#3b4b6b', shoes: 'tenis', shoeColor: '#1d1512', build: 'normal', height: 'medio',
  earrings: 'nenhum', earColor: '#d8a93a'
};

const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function randomLook() {
  const L = { ...DEFAULT_LOOK };
  for (const tab of TABS) for (const g of tab.groups) {
    if (g.colors) L[g.key] = pick(g.colors);
    else L[g.key] = pick(g.options)[0];
  }
  // deixa o sorteio com cara de gente: acessórios e chapéu nem sempre
  if (Math.random() < 0.55) L.hat = 'nenhum';
  if (Math.random() < 0.55) L.glasses = 'nenhum';
  if (Math.random() < 0.5) L.acc = 'nenhum';
  if (Math.random() < 0.6) L.earrings = 'nenhum';
  if (L.eyes === 'nenhum' && Math.random() < 0.8) L.eyes = 'normal';
  if (Math.random() < 0.5) L.face = 'montar';
  if (Math.random() < 0.5) L.beard = 'nenhuma';
  if (Math.random() < 0.5) L.marks = 'nenhum';
  if (Math.random() < 0.6) L.pattern = 'liso';
  if (Math.random() < 0.7) L.hairColor = pick(HAIR_COLORS.slice(0, 9));
  if (L.top === 'avental' && Math.random() < 0.7) L.top = 'camiseta';
  return L;
}

const KEY = 'resentec.avatar';
export function loadPlayerLook() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') return { ...DEFAULT_LOOK, ...s };
  } catch (e) { /* sem storage */ }
  return { ...DEFAULT_LOOK };
}
export function savePlayerLook(look) {
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch (e) { /* sem storage */ }
}
