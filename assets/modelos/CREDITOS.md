# Móveis e objetos 3D

`moveis.glb` junta, num arquivo só, modelos de três pacotes **CC0 1.0** (domínio público). Cada
modelo virou um nó com nome em português. O jogo escala e recolore as peças na hora de montar o
cenário (`js/models.js`). Se o arquivo não carregar, volta tudo pros móveis procedurais.

- **KayKit: Restaurant Bits 1.0**, de **Kay Lousberg** (https://www.kaylousberg.com), CC0.
  Fonte: https://github.com/KayKit-Game-Assets/kaykit-restaurant-bits-1.0
- **KayKit: Furniture Bits 1.0**, de **Kay Lousberg**, CC0.
  Fonte: https://github.com/KayKit-Game-Assets/kaykit-furniture-bits-1.0
- **Ultimate House Interior Pack**, de **Quaternius** (https://quaternius.com), CC0.
  Fonte: https://github.com/trebeljahr/quaternius-showcase (`public/glb/house_interior_pack`)

| Nó no GLB | Modelo original | Onde aparece |
|---|---|---|
| `cadeira_madeira` | Furniture: chair_B_wood | cadeiras das mesas e do truco |
| `mesa_redonda_p` | Restaurant: table_round_A_small (tampo vira madeira, pé vira ferro) | mesinhas redondas e a mesa alta |
| `prato`, `batata_frita` | Restaurant: plate, food_ingredient_potato_chopped | porção nas mesas |
| `banqueta_bar` | Quaternius: Stool (assento vermelho) | banquetas do balcão |
| `sofa`, `poltrona` | Furniture: couch_pillows, armchair_pillows (couro caramelo) | cantinho da TV |
| `mesa_centro`, `mesinha` | Furniture: table_low, table_small | cantinho da TV |
| `luminaria_chao`, `abajur` | Furniture: lamp_standing, lamp_table | cantinho da TV |
| `planta_a`, `planta_b` | Quaternius: Houseplant_1, Houseplant_3 (vaso de barro) | vasos do bar |
| `cacto_a`, `cacto_b`, `cacto_p` | Furniture: cactus_medium_A/B, cactus_small_A | vasos do bar e da estante |
| `geladeira` | Restaurant: fridge_A | cozinha |
| `fogao`, `coifa`, `panela_ensopado` | Restaurant: stove_multi, extractorhood, pot_A_stew | cozinha |
| `balcao_cozinha`, `balcao_cozinha_b`, `balcao_pia` | Restaurant: kitchencounter_straight_A/B, kitchencounter_sink | bancada da pia |
| `mesa_cozinha`, `tabua` | Restaurant: kitchentable_B_large, cuttingboard | bancada do meio |
| `escorredor`, `pote_a/b/c`, `prateleira_papel` | Restaurant: dishrack_plates, jar_A/B/C, shelf_papertowel_decorated | bancada da pia |
| `caixote_batata/cebola/tomate` | Restaurant: crate_potatoes/onions/tomatoes | cozinha |

O GLB também traz alguns modelos que ainda não estão em uso: cadeira_madeira_a, mesa_redonda,
banco_redondo, planta_c, planta_d, frigideira, faca, tigela, ketchup, mostarda, cardapio,
hamburguer, livros e porta_retrato.
