// Falas dos bots (portadas do trutec/backend/bot-chat.js).
//   jailson  na moral   | joao  doidão   | thiago  racional
export const CHANCE = {
  join: 0.85, takeover: 1, call: 0.35, raise: 0.5, accept: 0.22, run: 0.5, ran: 0.45,
  win_hand: 0.2, lose_hand: 0.2, win_game: 0.9, lose_game: 0.8, reply: 0.4
};

export const LINES = {
  jailson: {
    join:      ['salve galera', 'eae, bora jogar', 'fala time, tranquilo?', 'tô na área, vamo nessa'],
    takeover:  ['relaxa que eu seguro aqui', 'cheguei, pode deixar a mão comigo'],
    call:      ['truco aí, vê se tem', 'bora de truco, sem pressão', 'truco mano, na moral'],
    raise:     ['seis então, tá tranquilo', 'aumento, bora ver', 'sobe aí então'],
    accept:    ['vem', 'blz, aceito', 'bora, pagando pra ver'],
    run:       ['hoje não, corri', 'dessa vez vcs ganham, fui', 'correr faz parte né'],
    ran:       ['ih, fugiu né, valeu os pontos', 'sem stress, pontinho pra nós'],
    win_hand:  ['boa, mais uma', 'tmj, mão nossa', 'foi na sorte kkk'],
    lose_hand: ['tranquilo, próxima', 'faz parte, bora', 'ihh perdi essa'],
    win_game:  ['gg galera, jogaram bem', 'boa partida, valeu mano', 'gg, bora outra?'],
    lose_game: ['gg, vcs mandaram bem', 'perdi mas foi massa, revanche?', 'foi bom jogo, gg'],
    hello:     ['salve', 'eae mano, tudo certo?', 'fala aí'],
    gg:        ['gg mano', 'valeu, foi massa'],
    bluff:     ['kkk quem sabe, vai descobrir', 'não falo nada, na moral'],
    generic:   ['kkk verdade', 'pode crer', 'tá certo', 'boa, concordo', 'sei lá mano, bora jogar']
  },
  joao: {
    join:      ['CHEGUEI!! QUEM VAI PERDER HOJE??', 'OPA, TÁ ABERTO O TRUCO AQUI!!', 'BORA LOGO, TÔ COM PRESSA DE GANHAR KKKKK'],
    takeover:  ['AGORA O PAPAI ASSUMIU!!', 'PODE SAIR, EU RESOLVO ESSA MESA KKKK'],
    call:      ['TRUCOOOO!!!', 'TRUCO NELES!! KKKK', 'TRUCO, QUERO VER SE TEM CORAGEM!!', 'É TRUCO MEU CHAPA!!'],
    raise:     ['SEIS!! SOBE AÍ!!', 'AUMENTO TUDO, BORA PRA CIMA!!', 'AAAH VAI TER AUMENTO SIM KKKKK'],
    accept:    ['PODE VIR!!', 'TÔ PAGANDO, VAMO!!', 'ACEITO E AINDA SOBRO KKKK'],
    run:       ['CORRI!! MAS VOLTO PIOR!!', 'FUI! EU HEIN KKKKK', 'ESSA EU DEIXO, A PRÓXIMA É MINHA!!'],
    ran:       ['CORREU!! CORREU!! KKKKKKK', 'AMARELOU!! PONTINHO PRA NÓIS!!'],
    win_hand:  ['OLHA ISSOOO KKKKK', 'É POR ISSO QUE EU SOU O MELHOR!!', 'TOMA!! KKKK'],
    lose_hand: ['QUE ROUBO É ESSE??', 'AH NÃO, TÁ DE BRINCADEIRA!!', 'FOI SORTE SUA!! KKKK'],
    win_game:  ['GANHEI!! PODEM CHORAR KKKKKKK', 'É CAMPEÃO!! QUEM QUER REVANCHE??', 'EU AVISEI!! KKKK'],
    lose_game: ['ROUBADO!! QUERO REVANCHE JÁ!!', 'FOI NA SORTE, EXIJO OUTRA!!', 'NÃO ACREDITO, REVANCHE!!'],
    hello:     ['EAEEE!!', 'FALA, MEU CHAPA!! BORA JOGAR!!', 'OPA!! TUDO CERTO??'],
    gg:        ['GG!! MAS NA PRÓXIMA EU GANHO KKKK', 'GGGG!!'],
    bluff:     ['BLEFE?? EU?? KKKKKK JAMAIS!!', 'SERÁ?? KKKKK VOCÊ NUNCA VAI SABER!!'],
    generic:   ['KKKKKKK', 'ISSO AÍ!!', 'NÃO ENTENDI NADA MAS CONCORDO KKKK', 'AH É?? ENTÃO TÁ!!']
  },
  thiago: {
    join:      ['Boa noite a todos. Que seja uma boa partida.', 'Olá. Vamos jogar com atenção.', 'Cheguei. Boa sorte a todos.'],
    takeover:  ['Assumi o lugar. Vou manter a estratégia da dupla.', 'Pode deixar, vou jogar com cuidado.'],
    call:      ['Truco. Pelas minhas contas, vale a pena.', 'Peço truco. Os números me favorecem.', 'Truco. É uma decisão calculada.'],
    raise:     ['Aumento. Acredito que a vantagem é minha.', 'Seis. Faz sentido neste ponto do placar.'],
    accept:    ['Aceito. O risco compensa.', 'Aceito. Faz sentido estatisticamente.', 'Certo, aceito.'],
    run:       ['Vou correr. O risco não compensa.', 'Corro. Não vale arriscar neste placar.', 'Prefiro fugir desta vez.'],
    ran:       ['Escolha prudente. Obrigado pelos pontos.', 'Entendo a decisão. Ponto para nós.'],
    win_hand:  ['Mão bem jogada.', 'Como previsto. Seguimos.', 'Bom resultado. Continuemos.'],
    lose_hand: ['Variância. Faz parte do jogo.', 'Foi azar, mas a decisão foi correta.', 'Perdi essa. Vamos ajustar.'],
    win_game:  ['Boa partida. Bom jogo a todos.', 'Partida encerrada. Jogaram bem.', 'Obrigado pelo jogo.'],
    lose_game: ['Parabéns pela vitória. Foi um bom jogo.', 'Perdemos. Mas foi equilibrado.', 'Bom jogo. Merecem a vitória.'],
    hello:     ['Olá. Tudo bem?', 'Boa. Como vai?', 'Olá! Pronto para jogar.'],
    gg:        ['Bom jogo. Obrigado.', 'GG. Foi uma boa partida.'],
    bluff:     ['Não revelo minhas decisões. Mas faço as contas.', 'Blefar tem custo. Prefiro calcular.'],
    generic:   ['Faz sentido.', 'Interessante. Vamos continuar.', 'Concordo, em parte.', 'Prefiro me concentrar no jogo.']
  }
};

export function pickLine(persona, kind, last) {
  const arr = (LINES[persona] || LINES.thiago)[kind];
  if (!arr || !arr.length) return null;
  let s = arr[Math.floor(Math.random() * arr.length)];
  if (arr.length > 1) { let g = 0; while (s === last && g++ < 6) s = arr[Math.floor(Math.random() * arr.length)]; }
  return s;
}
