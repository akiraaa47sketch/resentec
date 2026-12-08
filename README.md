# RESENTEC — o bar

Um bar 3D em primeira pessoa (three.js, sem build), bem iluminado, com mesas pra sentar,
balcão com cardápio, TV, jukebox e um monte de jogo:

- **Sinuca 3D**: bola 8 contra o **Billy** (bot que simula as tacadas antes de jogar) ou treino livre.
- **Mesa de truco**: Truco Paulista contra a turma do trutec, **Jailson**, **João** e **Thiago**,
  em 2 x 2 ou 1 x 1. As regras e os bots foram portados do trutec: manilha pela vira, melou,
  truco/seis/nove/doze, carta escondida, mão de 11 e mão de ferro.
- **Xadrez** com o **Seu Abílio**: regras completas (roque, en passant, promoção), IA alfa-beta.
- **Damas** com a **Dona Cida**: regra brasileira, com captura obrigatória pela maioria e dama que voa.
- **Dominó** com o **Tonhão**: duplo-seis 1 x 1 com compra, partida até 50 pontos.
- **Ping pong** com o **Juninho**: a raquete segue o mouse. Empurre o mouse pra frente na hora
  da batida pra bater forte.

Vencer rende dinheiro (fica salvo no navegador) pra gastar no balcão.

### Seu personagem
Todo mundo no bar, você e os NPCs, usa o mesmo corpo 3D (`assets/models/base.glb`). Ele foi reduzido
de 5 milhões pra 17 mil triângulos e ganha um esqueleto gerado na hora. Assim dá pra sentar,
andar e virar a cabeça.

Para abrir a personalização, use o botão **Personagem** na tela inicial, a tecla **C** ou o 👤 no
canto da tela. Dá pra escolher:
- **Rosto**: pele, olhos (8 tipos), cor dos olhos, sobrancelha, nariz, boca, barba e detalhes
  (sardas, bochechas, pinta, cicatriz, olheiras, batom).
- **Cabelo**: 14 cortes (curto, raspado, topete, franja, cacheado, black power, moicano, longo,
  rabo de cavalo, coque, maria-chiquinha, dread, calvo, careca) e 14 cores.
- **Chapéu**: boné, boné pra trás, gorro, palha, fedora, cartola e bandana.
- **Óculos**: redondo, quadrado, nerd, aviador escuro, gatinho, coração e monóculo, com a cor da armação.
- **Acessórios**: corrente de ouro, colar de pérolas, gravata, gravata-borboleta, cachecol e fone.
- **Roupa**: camiseta, regata, manga longa, camisa social, camisa de time, jaqueta, moletom ou
  avental. Também escolhe a estampa (lisa, listrada, xadrez, florida, bolinhas, camuflada) e duas cores.
- **Calça**: calça, jeans, bermuda ou short, e a cor do sapato.
- **Corpo**: magro, normal ou fortinho, e altura.

O visual fica salvo no navegador. Aperte **V** pra alternar entre 1ª e 3ª pessoa e ver seu boneco
andando pelo bar.

### O balcão do Seu Zé
Interagir no balcão abre um cardápio no estilo GTA VI. Ele tem cervejas, drinks, doses,
bebidas sem álcool e uma tabacaria, e cada bebida tem um **teor**:
- Quanto mais forte, mais o personagem fica chapado: a câmera balança, a visão fica dupla
  e borrada e as cores mudam.
- Absinto e o Mata-Leão do Seu Zé derrubam: você apaga e acorda no sofá.
- Café e água cortam o porre, e ele também passa sozinho com o tempo.

Cigarro, maço, palheiro e charuto: aperte **F** pra dar uma tragada.

### TV
A TV fica ao lado da sinuca. Interagindo com ela, **Transmitir minha tela** pede pro navegador
compartilhar uma janela, aba ou a tela inteira, e a imagem passa ao vivo na TV do bar.
Dá pra assistir sentado no sofá. Funciona no Chrome, no Edge e no Firefox de computador.

### Jukebox
Cole um link do SoundCloud (música ou playlist) e toque pelo player oficial do SoundCloud.
O volume baixa conforme você se afasta. Também tem a "música da casa" (bossa gerada na hora).

## Controles

| | |
|---|---|
| `W A S D` / setas | andar (`Shift` corre) |
| mouse | olhar (clique na tela pra travar o mouse) |
| `E` | interagir: jogos, cadeiras, sofá, balcão, TV, jukebox. Sentado, `E` levanta |
| `F` | dar uma tragada (se tiver comprado cigarro) |
| `V` | câmera em 1ª / 3ª pessoa |
| `C` | personalizar o personagem |
| `Esc` | sair do jogo / levantar |

No celular aparecem o joystick e os botões **E** e **F**.

## Rodando

É só arquivo estático. Qualquer servidor serve:

```bash
npx serve .          # ou: python3 -m http.server
```

Depois é só abrir `http://localhost:3000` (ou a porta que aparecer).
A transmissão de tela precisa de `localhost` ou `https`.

Atalhos pra testar direto: `?go=pool`, `truco`, `chess`, `checkers`, `domino`, `pingpong`,
`menu`, `tv`, `jukebox`, `sofa` ou `custom`. Dá pra somar `&drunk=8` pra chegar chapado e `&third=1`
pra começar em 3ª pessoa.

## Estrutura

```
index.html, css/style.css
js/main.js              caminhada, sentar, interações, loop
js/bar.js               o cenário (balcão, luzes, mesas, TV, sofá, jukebox, NPCs)
js/barmenu.js           cardápio estilo GTA VI
js/fx.js                porre (câmera, visão dupla, apagão) e cigarro na mão
js/tv.js                TV com transmissão de tela (getDisplayMedia)
js/jukebox.js           jukebox com SoundCloud
js/wallet.js            dinheiro do jogador
js/avatar.js            corpo do personagem: esqueleto automático, roupa no shader, poses e animação
js/avatarParts.js       cabelos, chapéus, óculos, acessórios e golas (ajustados à cabeça)
js/avatarFace.js        rosto desenhado (olhos, boca, nariz, barba, detalhes)
js/avatarOptions.js     catálogo da personalização e visual salvo
js/customizer.js        tela de personalização
js/people.js            NPCs (usam o avatar)
js/textures.js, audio.js
js/pool*.js             sinuca
js/truco/               truco (regras e bots portados do trutec)
js/games/common.js      tabuleiro, HUD e animações compartilhadas
js/games/chess*.js      xadrez (motor + mesa 3D)
js/games/checkers*.js   damas
js/games/domino*.js     dominó
js/games/pingpong.js    ping pong
vendor/                 three.js r170 + GLTFLoader e decoder meshopt (MIT)
assets/models/base.glb  corpo do personagem
assets/                 vozes do truco e sons de carta (do trutec; cartas: Kenney, CC0)
```
