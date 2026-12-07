# RESENTEC — o bar

Um bar 3D em primeira pessoa (three.js, sem build) com dois jogos dentro:

- **Sinuca 3D** — bola 8 contra o **Billy** (bot que simula as tacadas antes de jogar) ou treino livre.
  Física própria (colisões, tabelas, caçapas), mira com linha-guia e bola fantasma, barra de força.
- **Mesa de truco** — Truco Paulista contra a turma do trutec: **Jailson** (na moral), **João** (doidão)
  e **Thiago** (racional). 2 x 2 (você escolhe o parceiro) ou 1 x 1.
  As regras e a cabeça dos bots foram portadas do trutec: manilha pela vira (vira 2/3 → manilha 4),
  força dos naipes ♦ < ♠ < ♥ < ♣, melou, truco/seis/nove/doze, aumentar/correr, carta escondida
  depois da 1ª vaza, escolha do vira por quem dá as cartas, mão de 11 (parceiro mostra as cartas)
  e mão de ferro (às cegas ou normal). Partida até 12.

Ainda tem a jukebox (música gerada na hora) e o Seu Zé no balcão servindo uma gelada.

## Controles

| | |
|---|---|
| `W A S D` / setas | andar (`Shift` corre) |
| mouse | olhar (clique na tela pra travar o mouse) |
| `E` | interagir (sinuca, truco, jukebox, balcão) |
| `Esc` | sair do minigame |

**Sinuca:** mira com o mouse, segura o clique pra carregar a força e solta pra tacar.
`A`/`D` ajuste fino, `C` troca a câmera (de cima / atrás da bola), clique direito cancela.

**Truco:** clica na carta pra jogar. Depois da 1ª vaza dá pra marcar "esconder carta"
(ou clique direito na carta). Botão TRUCO/SEIS/NOVE/DOZE e Correr no canto.

No celular aparece um joystick e o botão **E**.

## Rodando

É só arquivo estático. Qualquer servidor serve:

```bash
npx serve .          # ou: python3 -m http.server
```

e abrir `http://localhost:3000` (ou a porta que aparecer). Atalhos pra testar direto:
`?go=pool` e `?go=truco`.

## Estrutura

```
index.html, css/style.css
js/main.js            caminhada, câmera, interações
js/bar.js             o cenário (balcão, neon, jukebox, mesas, a turma)
js/people.js          bonecos low-poly
js/textures.js        texturas procedurais (canvas)
js/audio.js           sons (samples + sintetizados) e a jukebox
js/pool.js            sinuca 3D (mesa, taco, mira, turnos)
js/pool-physics.js    física 2D da mesa
js/pool-rules.js      regras do bola 8 + bot do Billy
js/truco/engine.js    regras do Truco Paulista (portadas do trutec)
js/truco/bot.js       bot Monte Carlo (portado do trutec)
js/truco/chat.js      falas dos bots (do trutec)
js/truco/cards.js     cartas desenhadas em canvas
js/truco/game.js      a mesa de truco 3D
vendor/               three.js r170 (MIT)
assets/               vozes do truco e sons de carta (vindos do trutec; cartas: Kenney, CC0)
```
