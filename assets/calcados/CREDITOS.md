# Calçados 3D

Os calçados vêm dos pacotes **Ultimate Modular Men** e **Ultimate Modular Women**, de
**Quaternius** (https://quaternius.com), licença **CC0 1.0** (domínio público). Os GLB foram
pegos do espelho em https://github.com/LuanDucate/Ducz.CharacterCreator (`public/models`), o
mesmo de onde vieram os cabelos.

De cada personagem foi aproveitada só a malha dos pés, e só o pé esquerdo (o direito é o espelho,
feito no jogo). Depois o pé foi ajustado ao boneco:

1. escalado pelo comprimento (29 cm);
2. centralizado no tornozelo do modelo, que vira o osso do pé do boneco;
3. alargado 40% (o pé do boneco é gordinho);
4. o cano foi aberto aos poucos até a grossura da perna do boneco, pra perna não atravessar.

| Calçado no jogo | Personagem de origem | Partes |
|---|---|---|
| Tênis | Male/Casual_Hoodie | cor escolhida + sola branca |
| Tênis cano alto (`botinha`) | Male/Casual_2 | cor escolhida + sola e meia brancas |
| Sapato | Male/Suit | cor escolhida |
| Bota | Male/Farmer | cor escolhida + sola mais escura |
| Sapatilha | Female/Formal | cor escolhida + pé (pele do boneco) |
| Chinelo | Male/Beach | cor escolhida + pé (pele do boneco) |

Formato: `calcados.json` (índice) + `calcados.bin` (posições em Int16, 1/10000 m; índices
Uint16), lidos por `js/shoeModels.js`. Se não carregar, o avatar usa os calçados procedurais.
