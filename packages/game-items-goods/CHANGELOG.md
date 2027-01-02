# @adatechnology/game-items-goods

## 0.10.15

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-items@0.11.7
  - @adatechnology/game-fluids@0.9.4

## 0.10.14

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-fluids@0.9.3
  - @adatechnology/game-items@0.11.6

## 0.10.13

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-fluids@0.9.2
  - @adatechnology/game-items@0.11.5

## 0.10.12

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-items@0.11.3
  - @adatechnology/game-fluids@0.9.1

## 0.10.11

### Patch Changes

- Updated dependencies [4de27b9]
  - @adatechnology/game-fluids@0.9.0

## 0.10.10

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-fluids@0.8.10
  - @adatechnology/game-items@0.11.2

## 0.10.9

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-fluids@0.8.9
  - @adatechnology/game-items@0.11.1

## 0.10.8

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [c7b8a98]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-items@0.11.0
  - @adatechnology/game-fluids@0.8.8

## 0.10.7

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-fluids@0.8.7
  - @adatechnology/game-items@0.10.8

## 0.10.6

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-fluids@0.8.6
  - @adatechnology/game-items@0.10.7

## 0.10.5

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-fluids@0.8.5
  - @adatechnology/game-items@0.10.6

## 0.10.4

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-fluids@0.8.4
  - @adatechnology/game-items@0.10.5

## 0.10.3

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-fluids@0.8.3
  - @adatechnology/game-items@0.10.4

## 0.10.2

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-fluids@0.8.2
  - @adatechnology/game-items@0.10.2

## 0.10.1

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-fluids@0.8.1
  - @adatechnology/game-items@0.10.1

## 0.10.0

### Minor Changes

- ba73da5: Comer com talher: o uso de mão `eat_with_cutlery` (o garfo vai à comida que a outra mão segura diante do peito e à boca, três vezes) e o efeito do talher; na sala, o talher na mão que trabalha come a comida da outra mão (o efeito e a porção são da comida; o talher fica). Talheres na gaveta da cozinha (pool `pia`).

### Patch Changes

- ba73da5: O volume do líquido de um item vem de uma fonte só: item que gasta o líquido (consumable de forma liquid) diz os litros no consumable, e `itemFluid` os lê de lá; o catálogo recusa item que diz o volume duas vezes ou líquido sem volume.
- Updated dependencies [ba73da5]
- Updated dependencies [ba73da5]
  - @adatechnology/game-items@0.10.0

## 0.9.0

### Minor Changes

- 6b6498c: Higiene no banheiro. Modelos do sabonete (barra de cera), shampoo (frasco de plástico que fura e vaza), pasta de dente (tubo) e escova; líquidos `shampoo` e
  `toothpaste`. Usos na mão `lather_body`, `shampoo_hair`, `brush_teeth` e `wash_hands`, com as ações `dose`, `lather`, `rinse`, `spit`, `dry` e a superfície de cada
  uma. O corpo ganha as poses `body` (ensaboar antebraço, peito e barriga) e `scalp` (as duas mãos no alto da cabeça) e a espuma por superfície (`AvatarUpdate.foam`).
  O box vem com sabonete e shampoo na prateleira e a pia do banheiro com sabonete, escova e pasta deitadas e um copo, como conteúdo explícito do construtor
  (`ctx.container({ contents })`, que a lista de uma planta só substitui nas posições que preenche). Item deitado num encaixe (`SlotSpec.lay`, `laidSize`,
  `placeOnSlot`). Usos `wash` no box (`lather_body`, `shampoo_hair`, só com o chuveiro ligado) e na pia (`wash_hands`, `brush_teeth`).

  Um só vocabulário de lavar o corpo em game-contracts (`WASH_SURFACES`, `BODY_FOAM_SURFACES`, `BODY_WASH_TARGETS`, `bodyFoamOf`): `HandUseSurface` e a espuma do corpo
  derivam dele, e `body` (o que o uso do chuveiro lava) chega a `arms` e `torso`. Os braços de primeira pessoa desenham a espuma das mãos e do antebraço
  (`FirstPersonArmsState.foam`, `createFoamClusters`); a espuma sai com o corpo (`dispose`). A dose de um uso de lavar só sai com a água correndo. O tempo de
  esfregar vem da duração do clipe (`scrubSecondsOf`); lavar as mãos gasta `HAND_WASH_SOAP_GRAMS` (0,4 g) da barra, a dose do catálogo (1,5 g) é a do corpo.
  `createContainedItemModel` desenha o desgaste pela idade da pilha (`data.ageDays`, `wearOfAge`, `wearOfFreshness`).

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-items@0.9.0
  - @adatechnology/game-fluids@0.8.0

## 0.8.0

### Minor Changes

- aa2385b: Lavar a louça e beber água nas pias. Toda pia dá água no copo que a mão segura (enche sob a torneira, fecha e bebe) ou na mão em concha; a pia da cozinha e o tanque lavam a louça suja da cuba com detergente e esponja (abre a torneira, dose de detergente, ensaboa com espuma, enxágua pela vazão, põe no escorredor, fecha) e já vêm com louça suja, detergente, esponja e um copo. Copo e taça guardam líquido, a louça mostra sujeira e espuma, o detergente se gasta, e o corpo tem os usos de mão wash_dishes, fill_cup e drink_cupped_hands, mirando o jato da torneira. A sala de teste empresta à pia os itens ao alcance (inclusive os desenhados nas prateleiras, que viram o item real ao serem pegos) e acha os itens pelo catalogId, não pelo fim do nome.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).
- 805d276: O vaso reconhece o desentupidor pelo que o item faz, não pelo nome: `ITEM_TOOLS`/`ItemTool` (game-contracts), `ItemDef.tools` no catálogo (o `plunger` do game-items-goods é `tools: ['plunger']`, validado por `createItems`), `TestableItem.tools` e `ControlledHand.tools`, que a sala passa com a mão. O uso `plunge` pede `tool: ItemTool` e confere `hand.tools`; um `foo_plunger` sem a ferramenta não desentope mais.

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-items@0.8.0
  - @adatechnology/game-fluids@0.7.4

## 0.7.2

### Patch Changes

- c418774: O material que o catálogo declara é o material com que o item quebra: `tagForDestruction` lê as partes do item (`DrawableItem.parts`, `DestructionTagOptions.parts`) e um item de uma parte só é todo daquele material, seja qual for a tinta do modelo ou da forma simples (a taça e o copo são vidro, o frasco de detergente plástico, a esponja espuma, o chinelo borracha, o prato louça). O pacote de bens põe por baixo do item as partes do seu tipo (`tableware` é louça, `metal_can` aço), como já fazia com o lacre; o copo passa a ser de vidro.
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-items@0.7.2
  - @adatechnology/game-fluids@0.7.3

## 0.7.1

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-items@0.7.0
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-fluids@0.7.2

## 0.7.0

### Minor Changes

- 1675bf9: Item consumível por uso (`ItemDef.consumable`, `consumable.ts`): o que ele tem novo (gramas ou mililitros), a dose de um uso e o peso da embalagem. `takeDose` tira
  uma dose (ou a que a ação pedir), dá o resto na última e recusa quando acabou (`empty`); `barScale` diz o tamanho da barra gasta (o volume acompanha o que sobrou),
  `consumableMassKg` a massa atual e `remainingShare` quanto sobrou. O catálogo dá sabonete (barra de 100 g, 1,5 g por banho), shampoo (300 ml, 8 ml por lavagem) e
  pasta de dente (90 g, 1 g por escovação), com a massa cheia igual ao peso do item.

### Patch Changes

- Updated dependencies [1675bf9]
  - @adatechnology/game-items@0.6.0

## 0.6.3

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-fluids@0.7.1
  - @adatechnology/game-items@0.5.1

## 0.6.2

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-items@0.5.0
  - @adatechnology/game-fluids@0.7.0

## 0.6.1

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-fluids@0.6.14
  - @adatechnology/game-items@0.4.1

## 0.6.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-items@0.4.0

## 0.5.0

### Minor Changes

- 7856ce6: Fome e sede do jogador, e o efeito dos itens no corpo.

  - `game-player`: porte do `needs` do jogo do time (fome e sede de 0 a 100, começam em 20, sobem no relógio do jogo, mais rápido correndo e mais devagar com vigor alto; acima de 90 tiram vida até a morte por fome e sede). `player.use(efeito)` aplica o efeito que o catálogo resolveu: comida e bebida pela saciedade e hidratação do item, analgésico cura, curativo estanca, álcool limpa a ferida, calmante tira o pânico. `createBodyVitals` dá o mesmo corpo a quem não usa `createPlayer`; o HUD ganha as barras de fome e sede e `createVitalsPanel` mostra a caixa do corpo sozinha.
  - `game-test-room`: a sala tem esse corpo. Comer, beber (pelo litro e pela sede do líquido), tomar remédio e fazer curativo mudam vida, fome e sede; a caixa do corpo fica no canto de baixo à esquerda e a legenda diz quanto cada uma mudou (fome 20 → 12).
  - `game-items-goods`: a sede de uma bebida sai do volume bebido, numa fonte só: a sede que um litro do líquido mata (`drink.thirst` de `LIQUIDS` do game-fluids) vezes os litros de um uso (a garrafa, ou uma dose do galão). 500 ml da garrafa e 500 ml do líquido no copo dão o mesmo (`drinkHydrationOf`).

- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-items@0.3.0
  - @adatechnology/game-fluids@0.6.13

## 0.4.7

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-items@0.2.25

## 0.4.6

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-items@0.2.24

## 0.4.5

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-items@0.2.23

## 0.4.4

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-items@0.2.21

## 0.4.3

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-items@0.2.20

## 0.4.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-items@0.2.19

## 0.4.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-items@0.2.17

## 0.4.0

### Minor Changes

- 0b25285: The KA-BAR (uncommon), the katana (rare) and the brass knuckles (rare) are items of the goods catalog and turn up in the house loot: the KA-BAR in dressers, nightstands, the workbench and the tool shelf (drawers and garage), the katana in the wardrobe, the brass knuckles in dressers, nightstands and the wardrobe. Each is the same object as its weapon (`weapon` and `model` of the same id) and `game-weapons-three` draws the weapon with the item model of `game-items-three`, so the model exists once. The pool weight of an entry is small (0.06 uncommon, 0.03 rare, against 2 for a common entry) and only pools of six entries or more carry one, so each turns up in a few containers in a hundred; the reason in `tools/items-catalog/decisions.json` (`housePoolExtras`).

### Patch Changes

- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-items@0.2.16

## 0.3.15

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-items@0.2.15

## 0.3.14

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-items@0.2.14

## 0.3.13

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-items@0.2.13

## 0.3.12

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-items@0.2.12

## 0.3.11

### Patch Changes

- c8a78e0: The crowbar model (the team's `pe_cabra`) is corrected to a photo of the real tool: a 7/8 in hexagonal bar instead of a 49 mm round tube, the gooseneck bent about 130 degrees into a forked claw, and a flat chisel at the other end, still 75 cm long. The bar and the chisel are built once per three.js and shared. The goods item's size follows the corrected model (0.160 x 0.75 x 0.031 m).
- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-items@0.2.11

## 0.3.10

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-items@0.2.10

## 0.3.9

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-items@0.2.9

## 0.3.8

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-items@0.2.8

## 0.3.7

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-items@0.2.7

## 0.3.6

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-items@0.2.6

## 0.3.5

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-items@0.2.5

## 0.3.4

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-items@0.2.4

## 0.3.3

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-items@0.2.3

## 0.3.2

### Patch Changes

- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [7b77aa7]
- Updated dependencies [d97cf9f]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-items@0.2.2

## 0.3.1

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-items@0.2.1

## 0.3.0

### Minor Changes

- 0c67a15: Cans open before they are eaten, and a holed or leaking can is no longer food.

  - `game-contracts`: `SealSpec` (what opens a closed container: `openWith` tools or `byHand`; `spoilsWhenBreached`), `sealOpener` and `sealBlock`, and `TestableItem.seal` (`ModuleItemSeal`, with `open` and `contents` to draw the item open and what is left in it). `ItemUseDef` keys take the `eat` action.
  - `game-items`: `ItemDef.seal`; `resolveUse` with `UseContext.seal` does not spend a sealed item that is still closed, holed through or leaking (`UseResult.blocked`).
  - `game-items-goods`: the `canned_food` kind opens with a can opener, a pocket knife or a knife; `canned_drink` and the sardines open by hand; both are spoiled by a hole or a leak. The kind's seal is on every item of the catalog.
  - `game-fluids`: the `eat` use (spoonfuls from an open tin); `drink(id, liters, { eaten })` takes the liquid packed with the food without the effects of drinking it.
  - `game-items-three`: `openItem` draws a model open (`data/opening.json`): the cut lid of a tin bent up with the food inside the rim, the peeled lid of the sardines, the mouth of a drink can; `setOpeningContents` empties it as it is eaten. The items area gives the tins `seal` and the `eat` use.
  - `game-test-room`: a use that empties a sealed item opens it first, by hand or with a tool of the seal within reach or in the loadout, and says what is missing; a holed or leaking item is refused for eating and drinking; eating logs what was eaten.

- b818f6a: A box on the edge of a table rests or falls as it should, and a round through a cardboard box punches holes instead of throwing it. Loose pieces take the side of a step of the ground (the edge of a table, a counter) as a wall: a corner that comes at a higher top from the side stops there instead of being lifted onto the top every frame, which made a box shot near the edge hop on it without end. Over a step the points along the box's edges touch too, so the table's edge under a box is a support between its corners (a box with 2 cm over the edge and its centre of mass on the table stays), and the contacts are solved together, warm started from the last substep. A hollow shell of a material that tears (a printed carton, `shapeDestruction('box')` of game-items-three) is holed by a round that goes through it, not shredded. The test room no longer sends a spawned item with no mesh to minus infinity. The points along the edges stand only on the fixed ground (things spawned together no longer ratchet up onto each other), and what the contacts' friction takes from a piece is taken from that substep's move too, so a push the floor's grip holds no longer creeps a sofa along.

  A part can hold loose dry contents (`PartSpec.powder`, `{ color }`; `userData.destructionPowder` for `specFromObject3D`; the `powder` of an item of game-items-goods, written on its shell by `tagForDestruction`): the `hole` event carries it and the renderer puffs it out of the entry and, more, out of the exit. The cereal box, flour, sugar, salt, coffee and rice of the catalogue have theirs.

### Patch Changes

- b8d2a17: Jars and bottles with a cap (honey, home preserves, cooking oil, water, sports drink, coconut water, cachaça, communion wine) and the energy drink can are opened by hand before eating or drinking. The new `screw_cap` opening takes off the part a model marks with `asLid` and shows the mouth under it.
- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [9e0aa58]
- Updated dependencies [7051d83]
- Updated dependencies [a1ce099]
- Updated dependencies [53babb5]
- Updated dependencies [711af5d]
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0
  - @adatechnology/game-items@0.2.0

## 0.2.5

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-items@0.1.11

## 0.2.4

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-items@0.1.10

## 0.2.3

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-items@0.1.9

## 0.2.2

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-items@0.1.8

## 0.2.1

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-items@0.1.7

## 0.2.0

### Minor Changes

- 1af2cb3: Every item of the catalog declares a `kind` from a tree (`kinds.json`, 41 kinds: consumable, container, weapon, wearable, equipment, material_misc and their children) that supplies defaults (parts and materials, impact, use animation and sounds, leftover, raw effect) and the contracts the item must meet. New: `GOODS_KINDS`, `createGoodsKinds`, `checkGoodsItems`, `createItemContracts`, `ITEM_CONTRACTS`, `GOODS_KNOWN_GAPS` and the `kind.<id>` texts in pt-BR and en. Values filled from the real world carry `estimated: [...]`; `pnpm check:items` fails when an item lacks what its kind requires. Seven impossible densities fixed.
- c21c718: 222 more items now carry `model: <id>`, pointing to the kit-authored model of `@adatechnology/game-items-three` that draws them (245 items in all). Sizes are unchanged: the models were authored at the catalog size.

### Patch Changes

- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [1b1d611]
- Updated dependencies [d610199]
- Updated dependencies [9b27571]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [024d0e8]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-items@0.1.6

## 0.1.5

### Patch Changes

- @adatechnology/game-items@0.1.5

## 0.1.4

### Patch Changes

- @adatechnology/game-items@0.1.4

## 0.1.3

### Patch Changes

- @adatechnology/game-items@0.1.3

## 0.1.2

### Patch Changes

- @adatechnology/game-items@0.1.2

## 0.1.1

### Patch Changes

- @adatechnology/game-items@0.1.1

## 0.1.0

### Minor Changes

- 6314632: The finds of the floorplan come from the item catalog. `FloorplanOptions` takes `day` and `region` and the contents extension passes them (with `place`, `footprint` and `key`) in the query; `FindsProvider.findsFor` may return `null` ("not mine") and an empty array is now an answer, with `engine.findsAnswer` for packs that have their own default. `game-items`: `createFindsProvider` takes `placeAliases`, `poolPlaces` and `unknownContainers: 'pass'`. `game-items-goods`: `createGoodsFindsProvider(catalog)` for `engine.registerFindsProvider`, with the furniture categories of the floorplan packs bound to the house pools of the visor.
- 682554f: New package: the real-world item catalog for `game-items`. 327 items with real size and weight, 17 categories, 24 places, 17 containers, recipes, use effects, house pools, depletion and spawn tables, ammo boxes, provenance and pt-BR (the team's names) and en texts. Generated by `tools/items-catalog`; `createGoodsItems()` and `goodsPack` plug it into `createItems`.

### Patch Changes

- Updated dependencies [6314632]
- Updated dependencies [3bf868b]
- Updated dependencies [e48ea53]
- Updated dependencies [8d2caad]
  - @adatechnology/game-items@0.1.0
