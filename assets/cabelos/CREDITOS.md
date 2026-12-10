# Cabelos 3D

Os cortes modelados vêm dos pacotes **Ultimate Modular Men** e **Ultimate Modular Women**, de
**Quaternius** (https://quaternius.com), licença **CC0 1.0** (domínio público). Os GLB foram
pegos do espelho em https://github.com/LuanDucate/Ducz.CharacterCreator (`public/models`).

Só a malha do cabelo de cada cabeça foi aproveitada. Sobrancelhas e barbas foram tiradas. Depois
o cabelo foi esticado do crânio do Quaternius pra cabeça redonda do boneco e afastado da pele.
Por fim ganhou uma "casquinha" por baixo pra tapar os buracos entre as mechas.

| Corte no jogo | Cabeça de origem |
|---|---|
| Social (`curto`) | Male/Suit |
| Topete | Male/Casual_Hoodie |
| Espetado | Male/Beach |
| Bagunçado | Male/Adventurer (sem a barba) |
| Rabo de cavalo | Male/Casual_2 |
| Moicano (crista) | Male/Punk |
| Juba | Male/King (sem barba nem coroa) |
| Joãozinho (`franja`) | Female/Adventurer |
| Longo liso | Female/Soldier |
| Longo de lado (`ondulado`) | Female/Casual |
| Repicado | Female/Formal |
| Chanel com tiara | Female/SciFi |
| Punk de lado | Female/Punk |
| Liso reto | Female/Witch |

Formato: `cabelos.json` (índice) + `cabelos.bin` (posições em Int16, 1/10000 m; índices Uint16),
lidos por `js/hairModels.js`. Se não carregar, o avatar usa o cabelo procedural.

## cabelos2.json / cabelos2.bin
Franjão, Topete de lado, Social com risca, Curtinho, Longo com franja, Longo repartido e Longo em camadas
vêm do **Ultimate Animated Character Pack** de **Quaternius** (https://quaternius.com), licença **CC0 1.0** (domínio público).
Obtidos do espelho github.com/Yametech12/ghostname-3d-assets (modelos Casual_Male, Casual2_Male, Casual3_Male,
OldClassy_Male, Casual_Female, Casual2_Female, Doctor_Female_Young). Só a malha do cabelo foi extraída e
reajustada ao formato da cabeça do boneco; foi gerada também uma "casquinha" no couro cabeludo pra fechar os vãos.
