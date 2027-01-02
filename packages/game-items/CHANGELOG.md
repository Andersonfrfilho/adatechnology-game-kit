# @adatechnology/game-items

## 0.11.7

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-destruction@0.47.2
  - @adatechnology/game-interactables@0.15.8

## 0.11.6

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-destruction@0.47.1
  - @adatechnology/game-interactables@0.15.7

## 0.11.5

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [0d2ec08]
- Updated dependencies [217b308]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [a3c6215]
- Updated dependencies [22f8efd]
- Updated dependencies [9120d6c]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-destruction@0.47.0
  - @adatechnology/game-interactables@0.15.6

## 0.11.4

### Patch Changes

- Updated dependencies [27b8380]
- Updated dependencies [c1a17be]
  - @adatechnology/game-destruction@0.46.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-interactables@0.15.5

## 0.11.3

### Patch Changes

- Updated dependencies [3504524]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
- Updated dependencies [0ade197]
  - @adatechnology/game-destruction@0.45.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-interactables@0.15.4

## 0.11.2

### Patch Changes

- Updated dependencies [a4318d1]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-destruction@0.44.3
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-interactables@0.15.3

## 0.11.1

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-destruction@0.44.1
  - @adatechnology/game-interactables@0.15.2

## 0.11.0

### Minor Changes

- c7b8a98: Usos entre as palmas (lavar as mãos com e sem sabonete, ensaboar-se, lavar e enxaguar a louça: `HandUseDef.between: 'palms'`): as chaves giram o par de mãos a partir das palmas juntas diante do peito (`PALMS_HAND`, `palmsHandTurn`, `itemPoseBetweenPalms`), não os eixos do próprio item, e a outra mão fica de frente para a que segura (`facingHand`), palma com palma, com o item entre elas. Antes a mão que segura saía virada conforme as proporções de cada item (sabonete no dorso, dedos para o olho, braços tortos) e a outra ficava ao lado, com a palma para o mesmo lado. Escovar os dentes passa a levar a ponta da escova à boca (`entersTheMouth`) com a mão ao lado, o dorso para fora.

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [4bb1cef]
- Updated dependencies [8f92f2f]
- Updated dependencies [fad33c8]
- Updated dependencies [dc97a9e]
- Updated dependencies [81fa24d]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-interactables@0.15.0
  - @adatechnology/game-destruction@0.44.0

## 0.10.8

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-destruction@0.43.0
  - @adatechnology/game-interactables@0.14.8

## 0.10.7

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-destruction@0.42.0
  - @adatechnology/game-interactables@0.14.7

## 0.10.6

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-destruction@0.41.0
  - @adatechnology/game-interactables@0.14.6

## 0.10.5

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-destruction@0.40.2
  - @adatechnology/game-interactables@0.14.5

## 0.10.4

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-destruction@0.40.0
  - @adatechnology/game-interactables@0.14.4

## 0.10.3

### Patch Changes

- Updated dependencies [8d2de71]
  - @adatechnology/game-destruction@0.39.0

## 0.10.2

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-destruction@0.38.3
  - @adatechnology/game-interactables@0.14.3

## 0.10.1

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-destruction@0.38.2
  - @adatechnology/game-interactables@0.14.2

## 0.10.0

### Minor Changes

- ba73da5: Comer com talher: o uso de mão `eat_with_cutlery` (o garfo vai à comida que a outra mão segura diante do peito e à boca, três vezes) e o efeito do talher; na sala, o talher na mão que trabalha come a comida da outra mão (o efeito e a porção são da comida; o talher fica). Talheres na gaveta da cozinha (pool `pia`).
- ba73da5: O volume do líquido de um item vem de uma fonte só: item que gasta o líquido (consumable de forma liquid) diz os litros no consumable, e `itemFluid` os lê de lá; o catálogo recusa item que diz o volume duas vezes ou líquido sem volume.

## 0.9.1

### Patch Changes

- a901d9a: Lavar a louça: o enxágue segura a louça sob a torneira. O uso de lavar ganha `rinse` (`{ clip, seconds }`): a fase de enxágue toca esse uso de mão ao começar e de novo a cada vez que ele acaba, enquanto houver espuma, e só termina quando as mãos trazem a louça de volta. A pia da cozinha e o tanque declaram `rinse_dish`, um uso de mão novo que leva o prato ao jato e o gira para a água correr nas duas faces. Antes, depois de esfregar, o prato ia para o lado do corpo e a espuma saía longe da água.
- Updated dependencies [a901d9a]
- Updated dependencies [091ac96]
  - @adatechnology/game-interactables@0.14.1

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
  - @adatechnology/game-interactables@0.14.0
  - @adatechnology/game-destruction@0.38.1

## 0.8.0

### Minor Changes

- aa2385b: Lavar a louça e beber água nas pias. Toda pia dá água no copo que a mão segura (enche sob a torneira, fecha e bebe) ou na mão em concha; a pia da cozinha e o tanque lavam a louça suja da cuba com detergente e esponja (abre a torneira, dose de detergente, ensaboa com espuma, enxágua pela vazão, põe no escorredor, fecha) e já vêm com louça suja, detergente, esponja e um copo. Copo e taça guardam líquido, a louça mostra sujeira e espuma, o detergente se gasta, e o corpo tem os usos de mão wash_dishes, fill_cup e drink_cupped_hands, mirando o jato da torneira. A sala de teste empresta à pia os itens ao alcance (inclusive os desenhados nas prateleiras, que viram o item real ao serem pegos) e acha os itens pelo catalogId, não pelo fim do nome.
- aa2385b: Revisão das ações da pia. O recipiente de beber é o que guarda líquido (`vesselAt`), não um nome. Beber com a mão e lavar pedem as mãos livres (`needs_free_hand`), e um uso sem o movimento do corpo não aparece (`no_animation`) nem termina "ok" sem animação. O corpo vai até a pia (`approach`), e o alcance da mão é medido do ombro (`HAND_USE_SHOULDER`, `HAND_USE_ARM`), então o copo e o prato ficam sob o jato. A próxima pose de uma rotina substitui a anterior da mesma rotina. A pia lê os tamanhos do catálogo, e `releaseObject3D` libera os buffers de instância das malhas instanciadas.
- 805d276: O vaso reconhece o desentupidor pelo que o item faz, não pelo nome: `ITEM_TOOLS`/`ItemTool` (game-contracts), `ItemDef.tools` no catálogo (o `plunger` do game-items-goods é `tools: ['plunger']`, validado por `createItems`), `TestableItem.tools` e `ControlledHand.tools`, que a sala passa com a mão. O uso `plunge` pede `tool: ItemTool` e confere `hand.tools`; um `foo_plunger` sem a ferramenta não desentope mais.

### Patch Changes

- Updated dependencies [950fc0c]
- Updated dependencies [eda6584]
- Updated dependencies [e3e0eab]
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [1c62d58]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-destruction@0.38.0
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-interactables@0.13.0

## 0.7.2

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [cde4203]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [9dab642]
- Updated dependencies [da7db57]
- Updated dependencies [61122e9]
- Updated dependencies [b9a1ce3]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-destruction@0.37.0
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-interactables@0.12.0

## 0.7.1

### Patch Changes

- Updated dependencies [ce48cb8]
- Updated dependencies [ce48cb8]
  - @adatechnology/game-destruction@0.36.0

## 0.7.0

### Minor Changes

- 1a70d56: Base das ações da pia: espuma genérica que a água enxágua (`foam.ts` do game-items), o host das ações lendo e mexendo nos itens ao alcance (`ItemControlsHost.itemAt`, `itemsInside`, `takeDose`, `playUse`, `holdItem`, `placeItem`, `setDirt`, `fillItem`, `drinkItem`, `lather`, `rinse`) e os usos `wash` e `drink` em `ObjectSpec.uses`, com a rotina de abrir a torneira, ensaboar, enxaguar pela vazão da torneira e fechar, ou encher o copo, fechar, beber e devolver. As peças sem água da rede (`mains.water: false`) deixam de receber água.

### Patch Changes

- Updated dependencies [1a70d56]
- Updated dependencies [dfd7de2]
- Updated dependencies [ab8be54]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-interactables@0.11.0
  - @adatechnology/game-destruction@0.35.0

## 0.6.1

### Patch Changes

- Updated dependencies [b0a9d3a]
  - @adatechnology/game-destruction@0.34.0

## 0.6.0

### Minor Changes

- 1675bf9: Item consumível por uso (`ItemDef.consumable`, `consumable.ts`): o que ele tem novo (gramas ou mililitros), a dose de um uso e o peso da embalagem. `takeDose` tira
  uma dose (ou a que a ação pedir), dá o resto na última e recusa quando acabou (`empty`); `barScale` diz o tamanho da barra gasta (o volume acompanha o que sobrou),
  `consumableMassKg` a massa atual e `remainingShare` quanto sobrou. O catálogo dá sabonete (barra de 100 g, 1,5 g por banho), shampoo (300 ml, 8 ml por lavagem) e
  pasta de dente (90 g, 1 g por escovação), com a massa cheia igual ao peso do item.

## 0.5.4

### Patch Changes

- Updated dependencies [32696c4]
  - @adatechnology/game-destruction@0.33.0

## 0.5.3

### Patch Changes

- Updated dependencies [5594430]
  - @adatechnology/game-interactables@0.10.0

## 0.5.2

### Patch Changes

- Updated dependencies [90056ac]
  - @adatechnology/game-destruction@0.32.0
  - @adatechnology/game-interactables@0.9.0

## 0.5.1

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-destruction@0.31.0
  - @adatechnology/game-interactables@0.8.0

## 0.5.0

### Minor Changes

- 87d8077: Os objetos da casa fazem o que o spec deles diz. `TestableItem.controls` (contrato novo, `ItemControls`) dá a cada objeto os controles dele; o
  `createObjectControls` do game-interactables monta esses controles a partir dos dados do objeto (aparelhos, torneiras, descarga, queimadores e os novos
  `ObjectSpec.uses`: programa com tempo, pôr o que está na mão, esvaziar, encher pote, fazer 1 ou 2), num mundo próprio alimentado pela rede (tomada e água).
  O `createControlsView` do game-interactables-three desenha o estado (tela da TV no canal, nível dos potes, o que ficou no vaso). A TV liga e troca de canal,
  a máquina de lavar lava e seca com a porta fechada e recebe a roupa da mão pela porta aberta, as pias abrem a torneira, o vaso tem descarga e 1 ou 2, as
  lixeiras recebem o lixo da mão e esvaziam, a casinha tem pote de ração e de água para encher, a churrasqueira acende e recebe a comida na grelha, a caixa de
  correio fica fixa no chão (abrir não a derruba) e a porta do box abre um vão do tamanho do corpo (72 cm).

  Na sala de teste, o menu U lista os controles do objeto (os indisponíveis em cinza, com o motivo), "Guardar na bolsa" só aparece quando o objeto cabe na
  mochila agora (peso, volume e comprimento contra o que ela já leva, `Inventory.canTake` novo do game-items) e "Empurrar" só no que fica no chão para ser
  empurrado (`pushable`). O E com mais de uma ação no objeto mirado abre a escolha por prioridade (abrir/usar antes de pegar, pegar antes de empurrar), a
  primeira já marcada; com uma só, faz direto. Empurrar vira escolha: E de novo solta. O passo do jogador para fora de algo que entrou no corpo (uma porta que
  abre sobre ele) não é mais recusado pela sobreposição de que ele está saindo (`stepOut`): a porta aberta sobre o jogador o faz recuar e abre inteira.
  `FluidWorld.decant` (game-fluids) despeja de um recipiente num pote que não é do mundo de líquidos.
  A porta de um objeto fixo aberta deixa de parar o jogador onde ficava fechada: a sala guardava a caixa do objeto até ele se mexer inteiro (as partes que se
  mexem dentro dele não contavam); agora a parte que se mexe (porta, tampa, registro) mede de novo o objeto na sala e no mundo físico
  (`DestructionRenderer.markPartsMoved`, novo). Com isso o jogador entra no box pela porta aberta. O que passa por cima da cabeça (o trilho de cima da porta do box) também não soma mais com o piso baixo
  (a borda do box) numa parede da altura dos dois: o jogador sobe a borda e passa sob o trilho.

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-interactables@0.7.0
  - @adatechnology/game-destruction@0.30.5

## 0.4.1

### Patch Changes

- Updated dependencies [20d17af]
- Updated dependencies [573f20a]
  - @adatechnology/game-destruction@0.30.4
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-interactables@0.6.11

## 0.4.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

## 0.3.0

### Minor Changes

- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-destruction@0.30.2
  - @adatechnology/game-interactables@0.6.9

## 0.2.25

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-destruction@0.30.1
  - @adatechnology/game-interactables@0.6.3

## 0.2.24

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [919616f]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-destruction@0.30.0
  - @adatechnology/game-interactables@0.6.2

## 0.2.23

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-destruction@0.29.5
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-interactables@0.6.1

## 0.2.22

### Patch Changes

- Updated dependencies [dd746b4]
  - @adatechnology/game-interactables@0.6.0

## 0.2.21

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-destruction@0.29.4
  - @adatechnology/game-interactables@0.5.2

## 0.2.20

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-destruction@0.29.3
  - @adatechnology/game-interactables@0.5.1

## 0.2.19

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-interactables@0.5.0
  - @adatechnology/game-destruction@0.29.2

## 0.2.18

### Patch Changes

- Updated dependencies [32547af]
  - @adatechnology/game-interactables@0.4.0

## 0.2.17

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-destruction@0.29.1
  - @adatechnology/game-interactables@0.3.1

## 0.2.16

### Patch Changes

- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [b37d94f]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [1fede95]
- Updated dependencies [6473d97]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-destruction@0.29.0
  - @adatechnology/game-interactables@0.3.0

## 0.2.15

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-interactables@0.2.27

## 0.2.14

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-interactables@0.2.26

## 0.2.13

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-interactables@0.2.25

## 0.2.12

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-interactables@0.2.24

## 0.2.11

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-interactables@0.2.23

## 0.2.10

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-interactables@0.2.22

## 0.2.9

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-interactables@0.2.21

## 0.2.8

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-interactables@0.2.20

## 0.2.7

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-interactables@0.2.19

## 0.2.6

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-interactables@0.2.18

## 0.2.5

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-interactables@0.2.17

## 0.2.4

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-interactables@0.2.16

## 0.2.3

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-interactables@0.2.15

## 0.2.2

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
  - @adatechnology/game-interactables@0.2.14

## 0.2.1

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-interactables@0.2.13

## 0.2.0

### Minor Changes

- 0c67a15: Cans open before they are eaten, and a holed or leaking can is no longer food.

  - `game-contracts`: `SealSpec` (what opens a closed container: `openWith` tools or `byHand`; `spoilsWhenBreached`), `sealOpener` and `sealBlock`, and `TestableItem.seal` (`ModuleItemSeal`, with `open` and `contents` to draw the item open and what is left in it). `ItemUseDef` keys take the `eat` action.
  - `game-items`: `ItemDef.seal`; `resolveUse` with `UseContext.seal` does not spend a sealed item that is still closed, holed through or leaking (`UseResult.blocked`).
  - `game-items-goods`: the `canned_food` kind opens with a can opener, a pocket knife or a knife; `canned_drink` and the sardines open by hand; both are spoiled by a hole or a leak. The kind's seal is on every item of the catalog.
  - `game-fluids`: the `eat` use (spoonfuls from an open tin); `drink(id, liters, { eaten })` takes the liquid packed with the food without the effects of drinking it.
  - `game-items-three`: `openItem` draws a model open (`data/opening.json`): the cut lid of a tin bent up with the food inside the rim, the peeled lid of the sardines, the mouth of a drink can; `setOpeningContents` empties it as it is eaten. The items area gives the tins `seal` and the `eat` use.
  - `game-test-room`: a use that empties a sealed item opens it first, by hand or with a tool of the seal within reach or in the loadout, and says what is missing; a holed or leaking item is refused for eating and drinking; eating logs what was eaten.

### Patch Changes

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
  - @adatechnology/game-interactables@0.2.12

## 0.1.11

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-interactables@0.2.11

## 0.1.10

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-interactables@0.2.10

## 0.1.9

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-interactables@0.2.9

## 0.1.8

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-interactables@0.2.8

## 0.1.7

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-interactables@0.2.7

## 0.1.6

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
  - @adatechnology/game-interactables@0.2.6

## 0.1.5

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0
  - @adatechnology/game-interactables@0.2.5

## 0.1.4

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0
  - @adatechnology/game-interactables@0.2.4

## 0.1.3

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0
  - @adatechnology/game-interactables@0.2.3

## 0.1.2

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0
  - @adatechnology/game-interactables@0.2.2

## 0.1.1

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
  - @adatechnology/game-interactables@0.2.1

## 0.1.0

### Minor Changes

- 6314632: The finds of the floorplan come from the item catalog. `FloorplanOptions` takes `day` and `region` and the contents extension passes them (with `place`, `footprint` and `key`) in the query; `FindsProvider.findsFor` may return `null` ("not mine") and an empty array is now an answer, with `engine.findsAnswer` for packs that have their own default. `game-items`: `createFindsProvider` takes `placeAliases`, `poolPlaces` and `unknownContainers: 'pass'`. `game-items-goods`: `createGoodsFindsProvider(catalog)` for `engine.registerFindsProvider`, with the furniture categories of the floorplan packs bound to the house pools of the visor.
- 3bf868b: New package: the item catalog engine (skeleton). `ItemDef` (category, real size, weight, rarity, durability, shelf life, nutrition, protection, carry, weapon link, finds), `createItems({ packs, patch, remove, include, categories, places, containers, rules })` over the shared registry helpers, `ITEM_CATEGORIES` (14) and `DEFAULT_RULES` (rarity weights, freshness, storage, carry, protection, retail spawn). No content and no logic yet.
- e48ea53: `BodySlot` comes from `game-contracts` (adds `over`, a layer worn over the others) and `ItemDef.protection.ballistic` (`resistance`, `blunt`, `pass`, `consumable`) is the protection game-characters reads against projectiles.

### Patch Changes

- 8d2caad: `DEFAULT_RULES.rarity.fixedOnly` now lists `legendary` as well as `unique`: the team's page says neither is ever rolled ("Lendário e único nunca são sorteados"). The weights stay those of the team's table.
- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0
  - @adatechnology/game-interactables@0.2.0
