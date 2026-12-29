# @adatechnology/game-interactables-household

## 0.12.8

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-items@0.11.7
  - @adatechnology/game-items-goods@0.10.15
  - @adatechnology/game-interactables@0.15.8

## 0.12.7

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-interactables@0.15.7
  - @adatechnology/game-items@0.11.6
  - @adatechnology/game-items-goods@0.10.14

## 0.12.6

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
  - @adatechnology/game-interactables@0.15.6
  - @adatechnology/game-items@0.11.5
  - @adatechnology/game-items-goods@0.10.13
  - @adatechnology/game-props3d@1.0.3

## 0.12.5

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-items@0.11.3
  - @adatechnology/game-items-goods@0.10.12
  - @adatechnology/game-interactables@0.15.4
  - @adatechnology/game-props3d@1.0.1

## 0.12.4

### Patch Changes

- 19d5fab: A destruction piece no longer takes a primitive it does not touch when one it touches is there: the dog house's blocks no longer leave bits hanging in the air once their neighbours break (same for the wardrobe, sofa, armchair and campfire).
  - @adatechnology/game-items-goods@0.10.11

## 0.12.3

### Patch Changes

- 5aa022f: The water of a vessel is part of the vessel: the household assembly no longer makes a solid piece of each drawn water (the fountain's two sheets were 38 kg and 7 kg of "stone" that took shots and blasts as solid parts, the well's shaft and trough water the same); each water is drawn in the group of the piece that holds it, and `game-destruction-three` drains it (hides it, restored with the part) when that piece or a wall that holds it is lost or comes off the body. The fountain is cast concrete, not stone.
- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-interactables@0.15.3
  - @adatechnology/game-items@0.11.2
  - @adatechnology/game-items-goods@0.10.10

## 0.12.2

### Patch Changes

- bd2c8e5: Yard and house masonry, sheet and tabletop destruction: a thin steel sheet is torn by a round or a blast by the span it really has (a stove's sheet parts no longer need a whole metre of work); a thin lining bonded flat on solid masonry bears on its backing instead of flexing as a free plate; a close blast opens the mortar beds of the bricks it reaches by the beds' own tensile strength, so a grill or hearth breaks where it is struck, not all at once; only multi-unit vertical masonry walls carry `units` (single bricks, linings and horizontal slabs break whole) and stone has its own density; `cutPlateMesh` cuts only thin plates (a block or brick chips as masonry); the camping table top is `mdf`, not a metal sheet.

## 0.12.1

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-interactables@0.15.2
  - @adatechnology/game-items@0.11.1
  - @adatechnology/game-items-goods@0.10.9

## 0.12.0

### Minor Changes

- 4bb1cef: O que está numa prateleira cai quando ela some. `SlotSpec.on` diz em que partes de destruição cada vaga se apoia; a montagem da casa (`assembleHouseholdType`) mede isso das tábuas desenhadas logo abaixo da vaga (ou da parte em que ela anda, ou das vagas de baixo) e escreve no spec de todo cômodo que desenha a peça (`HouseholdAssembly.slotSupports`). `drawSlotContents` e `createContentsView` levam o apoio para `userData.contents.on`, e a sala solta a pilha como item solto assim que nenhuma dessas partes está inteira na peça, quando uma parte sai como peça própria e quando a peça tomba mais de 45°.

### Patch Changes

- d34a01b: The washing machine is back inside its recorded draw cost (10 draws, 780 triangles; 14 and 2712 after the turning drum, the hollow cabinet and the glass bowl): the bezel, gasket, door ring, trim and drum are turned shells instead of rings of 24 boxes, the front's opening is an octagon of 8 plates under the bezel instead of 50 bands, the drum is one material, and the paddles show its turn. 888 triangles, 10 draws.
- f46ccd5: A lathe can be tilted like a cylinder (`rx`, `rz`, Euler YXZ about its point): `rx = PI / 2` lays its axis along +z. The washing machine's porthole bowl is one shell of glass 4 mm thick turned round the door's axis (flange in the ring, three narrowing steps into the drum) instead of four closed glass discs stacked: a look through the door crossed eight glass faces and the drum's ribs did not show; it now crosses two.
- Updated dependencies [62e8b6a]
- Updated dependencies [4bb1cef]
- Updated dependencies [935c8cf]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [c7b8a98]
- Updated dependencies [aca8447]
- Updated dependencies [f9b37c3]
- Updated dependencies [f46ccd5]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-interactables@0.15.0
  - @adatechnology/game-props3d@1.0.0
  - @adatechnology/game-items@0.11.0
  - @adatechnology/game-items-goods@0.10.8

## 0.11.8

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-interactables@0.14.8
  - @adatechnology/game-items@0.10.8
  - @adatechnology/game-items-goods@0.10.7

## 0.11.7

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-interactables@0.14.7
  - @adatechnology/game-items@0.10.7
  - @adatechnology/game-items-goods@0.10.6

## 0.11.6

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-interactables@0.14.6
  - @adatechnology/game-items@0.10.6
  - @adatechnology/game-items-goods@0.10.5

## 0.11.5

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-interactables@0.14.5
  - @adatechnology/game-items@0.10.5
  - @adatechnology/game-items-goods@0.10.4

## 0.11.4

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-interactables@0.14.4
  - @adatechnology/game-items@0.10.4
  - @adatechnology/game-items-goods@0.10.3

## 0.11.3

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-interactables@0.14.3
  - @adatechnology/game-items@0.10.2
  - @adatechnology/game-items-goods@0.10.2

## 0.11.2

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-interactables@0.14.2
  - @adatechnology/game-items@0.10.1
  - @adatechnology/game-items-goods@0.10.1

## 0.11.1

### Patch Changes

- Updated dependencies [ba73da5]
- Updated dependencies [ba73da5]
  - @adatechnology/game-items@0.10.0
  - @adatechnology/game-items-goods@0.10.0

## 0.11.0

### Minor Changes

- 6c37b2e: Uma montagem só dos objetos do household no SDK (CLAUDE.md §17): `createHouseholdAssemblies` / `assembleHouseholdType` / `drawHouseholdAssembly` levam o tipo do catálogo ao desenho, às peças de destruição (materiais, massa real repartida, juntas, armadura e tijolos do corpo, poste em trechos), aos clipes das portas e gavetas e à água das pias. A sala de móveis deixa de montar à mão e chama o SDK (resultado idêntico, byte a byte, nos 55 tipos e nas duas línguas).

### Patch Changes

- a901d9a: Lavar a louça: o enxágue segura a louça sob a torneira. O uso de lavar ganha `rinse` (`{ clip, seconds }`): a fase de enxágue toca esse uso de mão ao começar e de novo a cada vez que ele acaba, enquanto houver espuma, e só termina quando as mãos trazem a louça de volta. A pia da cozinha e o tanque declaram `rinse_dish`, um uso de mão novo que leva o prato ao jato e o gira para a água correr nas duas faces. Antes, depois de esfregar, o prato ia para o lado do corpo e a espuma saía longe da água.
- Updated dependencies [a901d9a]
- Updated dependencies [091ac96]
  - @adatechnology/game-items@0.9.1
  - @adatechnology/game-interactables@0.14.1

## 0.10.0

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
  - @adatechnology/game-items@0.9.0
  - @adatechnology/game-items-goods@0.9.0
  - @adatechnology/game-interactables@0.14.0

## 0.9.0

### Minor Changes

- aa2385b: Lavar a louça e beber água nas pias. Toda pia dá água no copo que a mão segura (enche sob a torneira, fecha e bebe) ou na mão em concha; a pia da cozinha e o tanque lavam a louça suja da cuba com detergente e esponja (abre a torneira, dose de detergente, ensaboa com espuma, enxágua pela vazão, põe no escorredor, fecha) e já vêm com louça suja, detergente, esponja e um copo. Copo e taça guardam líquido, a louça mostra sujeira e espuma, o detergente se gasta, e o corpo tem os usos de mão wash_dishes, fill_cup e drink_cupped_hands, mirando o jato da torneira. A sala de teste empresta à pia os itens ao alcance (inclusive os desenhados nas prateleiras, que viram o item real ao serem pegos) e acha os itens pelo catalogId, não pelo fim do nome.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).

### Patch Changes

- aa2385b: Revisão das ações da pia. O recipiente de beber é o que guarda líquido (`vesselAt`), não um nome. Beber com a mão e lavar pedem as mãos livres (`needs_free_hand`), e um uso sem o movimento do corpo não aparece (`no_animation`) nem termina "ok" sem animação. O corpo vai até a pia (`approach`), e o alcance da mão é medido do ombro (`HAND_USE_SHOULDER`, `HAND_USE_ARM`), então o copo e o prato ficam sob o jato. A próxima pose de uma rotina substitui a anterior da mesma rotina. A pia lê os tamanhos do catálogo, e `releaseObject3D` libera os buffers de instância das malhas instanciadas.
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-interactables@0.13.0
  - @adatechnology/game-items-goods@0.8.0

## 0.8.7

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [c418774]
  - @adatechnology/game-interactables@0.12.0
  - @adatechnology/game-items-goods@0.7.2
  - @adatechnology/game-props3d@0.3.7

## 0.8.6

### Patch Changes

- Updated dependencies [1a70d56]
- Updated dependencies [dfd7de2]
  - @adatechnology/game-interactables@0.11.0
  - @adatechnology/game-items-goods@0.7.1

## 0.8.5

### Patch Changes

- Updated dependencies [1675bf9]
  - @adatechnology/game-items-goods@0.7.0

## 0.8.4

### Patch Changes

- Updated dependencies [5594430]
  - @adatechnology/game-interactables@0.10.0

## 0.8.3

### Patch Changes

- 90056ac: Poste de entrada: o corte a 30% rompe o aço na sala, o toco chumbado não tomba por uma cratera ao lado e o ramal pende ou rompe pelo material.

  - game-destruction: a bala que entra pela faixa cortada de um pilar acha as células que saíram olhando um décimo de milímetro para dentro da peça, e não na face, que fica na borda das células (com o poste longe da origem, o arredondamento a punha fora e os tiros nunca chegavam ao aço). Novo `MaterialDef.tension` (`elasticGPa`, `ultimateMPa`) para aço, cobre e alumínio.
  - game-destruction-three: `checkUndermined` respeita o que o mundo diz estar chumbado (`fixedInPlace`), como os outros caminhos que soltam peça.
  - game-interactables: `solveSpan`, `hangTail`, `spanStrength` e `polylineLength`: fio lançado entre dois pontos (catenária do comprimento lançado, tração nas pontas, ruptura pelo material); `wires[].span`.
  - game-interactables-three: `createSpanWire` desenha esse fio e o reescreve no lugar quando uma ponta se move.
  - game-interactables-household: o ramal do padrão é multiplexado de alumínio 2 × 10 mm²; o do gato, cobre 2 × 4 mm².

- Updated dependencies [90056ac]
  - @adatechnology/game-interactables@0.9.0

## 0.8.2

### Patch Changes

- a3f7116: O box das casas da planta deixa o jogador entrar. A porta do box (`FURNITURE.box`) passa a ter vão livre de 72 cm (antes ~33 cm num box de 90 cm,
  porque o vidro fixo comia o resto) e é uma porta que abre com E (`walkInInteractive`, mesmo `togglePiece` das portas do #648). A colisão do box deixa
  de ser a caixa inteira do móvel: são os painéis de vidro e a porta (`walkInSolids`), e a porta só colide fechada. Com o kit de interativos, o box
  desenhado pelo kit (household `shower`) colide pelos próprios colisores (`kitCollides`, `HouseInteractives.solidColliders`), e a porta de vidro
  (`glass_door`, `offWhenOpen`) sai da colisão quando abre; o painel fixo do kit ganhou colisor próprio (`glass_fixed`).

## 0.8.1

### Patch Changes

- dec8998: Uma peça quebra nos sólidos de que é feita, não na caixa que os envolve. `PartSpec.solids` (contrato) lista os sólidos da peça no espaço dela (as tábuas de um
  armário, as almofadas e a estrutura de um sofá, as fiadas de uma churrasqueira); o plano de fragmentos corta cada um com a sua parte do orçamento, e nenhum
  fragmento sai do ar entre eles. Tábua sem veio (MDF, parede de plástico, chapa) racha a partir do ponto atingido em placas irregulares (`shard`), nunca em
  retângulos de corte reto; espuma (`splitForm: 'granules'`) rasga em pedaços do seu tamanho, não em lajes da espessura da almofada. Furo em metal mostra o anel
  de aço nu em volta (a marca `dent` da família metal, que o renderer ignorava). `PartDestruction.units` (interactables) diz a alvenaria de uma peça; a churrasqueira
  e a lareira da casa são de tijolo maciço assentado, e o tiro derruba tijolos onde acerta.

  O fogo e a fumaça têm estilo configurável: `RendererOptions.fireStyle` (`'volumetric'`, o padrão, ou `'particles'`) vale para as partes que queimam e para os
  lugares que um host mantém em chamas com `renderer.burnAt(key, point, radius, seconds)` / `stopBurn(key)` (mancha de combustível, zona do molotov, chão em chamas),
  que antes a sala e o kit-defaults desenhavam com partículas por quadro. A placa de uma tábua sem veio fica dentro da tábua (girada, não invade a vizinha).

- Updated dependencies [dec8998]
  - @adatechnology/game-interactables@0.8.0
  - @adatechnology/game-items-goods@0.6.3

## 0.8.0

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
  - @adatechnology/game-interactables@0.7.0
  - @adatechnology/game-items-goods@0.6.2

## 0.7.6

### Patch Changes

- 573f20a: One seat for every piece of furniture. The room's seating (`createSeating`) is now the only place a body sits or lies: a catalogue item with `seats` and a module's own furniture (`ModuleHost.seating`, new: `HostSeating`, `HostSeatHolder`, `HostSeatState`) go through it, and the houses of the floorplan area hand the kit world's `seat` event to it, so sitting on a house sofa poses the body instead of only flashing a message.

  Sitting down, lying down and getting up are animated (the body goes from its feet to the seat and back; lying sits first and then lies back). Seated, the walk is held and E, Space or a walk key gets up at the seat's exit; E never grabs or pushes the seat and goes no further than the seat (a house listening to E does not sit again). The body keeps the seat's facing while the view turns, so the legs stay on the cushion; the view lying down starts over the feet and stops above the chest, and the third-person boom looks at the seated body from above.

  `ItemSeat.pos` (and `SeatSpec.pos`) is now the surface the body rests on; the body puts its own joints above it, measured on the drawn body (the thigh's thickness seated, the depth of the back lying). The avatar's `seat` state is `{ pose, surface, progress }` (was `{ pose, hip }`). The household beds and sofas give the mattress and cushion tops.

- Updated dependencies [573f20a]
  - @adatechnology/game-interactables@0.6.11
  - @adatechnology/game-items-goods@0.6.1

## 0.7.5

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-items-goods@0.6.0

## 0.7.4

### Patch Changes

- Updated dependencies [7856ce6]
- Updated dependencies [a41cb89]
  - @adatechnology/game-items-goods@0.5.0
  - @adatechnology/game-props3d@0.3.6
  - @adatechnology/game-interactables@0.6.9

## 0.7.3

### Patch Changes

- Updated dependencies [dd746b4]
  - @adatechnology/game-interactables@0.6.0

## 0.7.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-interactables@0.5.0
  - @adatechnology/game-items-goods@0.4.2

## 0.7.1

### Patch Changes

- 32547af: Móveis sem z-fighting e layout com o espaço real de cada coisa: sofá, geladeira e cuba (e mais 14 móveis do household) sem faces no mesmo plano; portas e gavetas com a faixa de abertura livre (`opening`); criado-mudo ao lado da cabeceira (`beside`), também na edícula; quadro de luz, tomadas e interruptores com a caixa real na parede; cano de gás por cima das portas; gabinete ao lado da pia na altura do tampo; vaso de planta com a copa até onde a parede deixa; cabo só em tomada do mesmo lado da parede.

  Plafon apagado em vidro branco leitoso, aceso emissivo. Conteúdo de gavetas, portas e prateleiras desenhado com o item real do catálogo (`createContainedItemModel`, `createContentsView`, `interactives.itemModel`), filho da parte que o leva desde o primeiro quadro, e cada item pegável com uma mão (`take` com `hands: 1`).

  Os goldens do Visor de casas 3D e do adaptador da equipe seguem iguais com `visorLayout` (planta) e `visor` (adaptador).

- Updated dependencies [32547af]
  - @adatechnology/game-interactables@0.4.0

## 0.7.0

### Minor Changes

- 30a8199: Desenho das redes do bairro (spec 011, T2.8d). `game-urban/networks`: `distributionHardwareOf` (cruzeta e isoladores na faixa MT, trafo com buchas, grampo da BT, uma braçadeira por cabo de telecom, braço e luminária, olhal do estai, tudo lido das `slots`), `networkLampsOf` (o estado da lâmpada do #470 por nó `light`) e o `DistributionSpec` com `crossarm`, `insulators`, `bushings`, `lowVoltage`, `telecom` e `guy`. `game-urban-three`: `createUrbanThree(...).drawNetworks(networks, { isNight, lamps, surfaceAt, poles })` com mastros e ferragem instanciados, vãos fundidos por classe com catenária (`spans`: faixa de índices por vão), estai nos postes de esquina e fim de linha ancorado na calçada, LOD de longe em `LineSegments` (`setFocus`), luzes pelo `LightBudget` do host; cerca de 10 chamadas perto. `game-floorplan-three`: em `street: 'network'` a casa não desenha mais o ramal aéreo (é da rede). O poste `concrete_distribution` desenhado sozinho pelo registro continua o braço simples (golden da área de teste sem diff).

  Rua de verdade (revisão do dono): a MT corre por todo poste de rua do alimentador (cruzeta e 3 fases em todos), não só até o trafo. O ramal sai do poste em frente ao lote ou atravessa a rua em linha reta (no máximo `power.dropMaxSkew` = 30° da normal), nunca passa sobre outro lote, e cada poste leva no máximo `power.dropsPerPole` = 4 ramais; sem poste que sirva, o gerador acrescenta um na estação do lote. O `validateNetworks` ganha `frontages` (de `GeneratedNetworks.frontages`) e os códigos `drop_skewed`, `drop_off_frontage`, `drop_over_other_lot` e `pole_too_many_drops`; aviso novo `drop_off_practice`. O padrão de entrada em `street: 'network'` é um poste fino de concreto de 6 m (`NETWORK_POST`) com o ramal ancorado na face da rua, a caixa do medidor no pé (`meter.place: 'post'`) e o eletroduto descendo pela face: nenhum fio do topo do poste até outro ponto (o objeto `service_entrance` ganha a variante `network`).

## 0.6.0

### Minor Changes

- 65b522a: O que é preso no mundo real é preso no mundo da destruição: a casa carrega como um grupo só, e nada cai ou escorrega na carga. Novo tipo de junta `slide` (corrediça de gaveta, 100 de resistência, sai com a mão ou com chave de fenda, 3 s) em `JointKind` e `JOINT_DEFAULTS`; as gavetas dos móveis do `game-interactables-household` passam de `clip` para `slide`. Na casa (`game-floorplan-three`), cada peça declara onde se prende (`holder`, ou `holdOn: 'floor' | 'wall'` com `holdJoint`): muro do lote e poste fincados no chão com a junta que `JOINT_BY_MATERIALS` dá contra concreto (tijolo e concreto: argamassa), soleira assentada no baldrame, portão e porta da caixa de correio na dobradiça do muro ao lado (`slide` no portão de correr), porta do box na parede do banheiro, portas e gavetas dos móveis no piso onde o móvel está (`hinge`/`slide`), eletroduto aparente grampeado na parede, botijão apoiado no piso (`resting`), cano fora da parede preso na laje em que entra; com o poste preso, a fiação pendura nele. Só cai quando essa junta quebra. Limitação conhecida: as portas e gavetas dos móveis da casa ficam presas ao piso sob o móvel (a laje do andar, ou o chão no térreo) até o corpo do móvel virar uma parte do mundo da destruição; hoje elas só caem quando a dobradiça/corrediça quebra ou o piso vai. Peça que diz onde se prende e não acha nada (`holdOn` sem piso, parede ou chão sob ela) vai para `house.structure.unheld`, e o teste de carga exige essa lista vazia em todo o catálogo. Peças interativas abertas são medidas fechadas. O que se finca no chão segura como a base enterrada: `embedmentStrength` (game-destruction) dá a resistência da junta pela base enterrada no solo (`soils.json`, pressão básica × segurança, camada a camada) sobre a base de referência de `EMBEDMENT_DEFAULTS`; `postEmbedment` é a regra do poste (10% da altura + 0,6 m). `Support.strength` (game-floorplan-structure) leva a resistência até a junta. Na casa, o poste declara a base pela regra, o muro do lote o baldrame (`GROUND_BEAM_DEPTH`) ao longo do comprimento, e uma peça desenhada abaixo do terreno conta o que está enterrado; pé no terreno ou abaixo dele (o terreno lido no canto mais baixo da pegada) está ancorado, nunca solto.

### Patch Changes

- Updated dependencies [0b25285]
- Updated dependencies [65b522a]
  - @adatechnology/game-items-goods@0.4.0
  - @adatechnology/game-interactables@0.3.0
  - @adatechnology/game-props3d@0.3.5

## 0.5.0

### Minor Changes

- ebb9479: Foley of the hand. `game-audio` ships `FOLEY_BANK`: doors (wooden, metal, locked rattle, slam), fridge, microwave, drawers, item pickup by material, throw, can and bottle opening, gulps, chewing and first aid, under the ids of the sound list so a recorded take under the same id replaces the synthesised one. Each recipe draws pitch, timing and level from ranges (no two plays alike) and uses `FOLEY_FALLOFF`, which falls off faster and loses its highs with distance. `LEAF_FOLEY_SETS` groups the leaf sounds by kind (`fridge`, `microwave`, `drawer`, `wood_door`, `metal_door`).

  `TestableItem.sounds` (`ItemSounds`) lets an item name its leaf sound set per part, its pickup class, its opening sound and the sound of each use. The household fridges and microwave declare theirs; a vehicle's leaves are left to the vehicle bank (`game-vehicles-three`).

  `createDestructionSound` registers the foley bank and plays a key without a rule that is the id of a registered sound. The test room plays a leaf's set (the item's, else a drawer for a slide, else a metal or wooden door by material; a heavy leaf slams), and now sounds when an item is picked up, thrown, opened (can tab or screw cap) and while it is drunk or eaten. The doors keys `leaf_latch`, `leaf_creak_*`, `leaf_shut_*` and `leaf_rattle` are no longer sent by the room's doors.

### Patch Changes

- @adatechnology/game-interactables@0.2.15
- @adatechnology/game-items-goods@0.3.3

## 0.4.0

### Minor Changes

- a1ce099: Pushing is no longer offered for everything: only a piece whose definition says `pushable` (a sofa, a wardrobe, a fridge, a grill) is leaned on. What goes in the hand is grabbed at once.

### Patch Changes

- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [b8d2a17]
  - @adatechnology/game-items-goods@0.3.0
  - @adatechnology/game-interactables@0.2.12

## 0.3.1

### Patch Changes

- @adatechnology/game-interactables@0.2.11
- @adatechnology/game-items-goods@0.2.5

## 0.3.0

### Minor Changes

- a066006: Every household type carries its real mass, empty, as `massKg` (the table the furniture test area kept for itself now lives in the pack), and the camp and rural types get real values: camping table 4.5 kg, camp stove 2, lantern 1, cooler 5, camping gas canister 0.4, camping chair 3, bunk bed 75, wood stove 120, outhouse 150, campfire 100 (they weighed 61, 65, 24, 55, 16, 6, 291, 591, 200 and 211 kg from the volume of their solid drawing).

### Patch Changes

- @adatechnology/game-items-goods@0.2.4
- @adatechnology/game-interactables@0.2.10

## 0.2.10

### Patch Changes

- @adatechnology/game-interactables@0.2.9
- @adatechnology/game-items-goods@0.2.3

## 0.2.9

### Patch Changes

- @adatechnology/game-interactables@0.2.8
- @adatechnology/game-items-goods@0.2.2

## 0.2.8

### Patch Changes

- @adatechnology/game-interactables@0.2.7
- @adatechnology/game-items-goods@0.2.1

## 0.2.7

### Patch Changes

- Updated dependencies [1af2cb3]
- Updated dependencies [c21c718]
- Updated dependencies [fcd0be6]
  - @adatechnology/game-items-goods@0.2.0
  - @adatechnology/game-props3d@0.3.1
  - @adatechnology/game-interactables@0.2.6

## 0.2.6

### Patch Changes

- Updated dependencies [e29f38d]
  - @adatechnology/game-props3d@0.3.0

## 0.2.5

### Patch Changes

- @adatechnology/game-interactables@0.2.5
- @adatechnology/game-items-goods@0.1.5

## 0.2.4

### Patch Changes

- @adatechnology/game-interactables@0.2.4
- @adatechnology/game-items-goods@0.1.4

## 0.2.3

### Patch Changes

- @adatechnology/game-interactables@0.2.3
- @adatechnology/game-items-goods@0.1.3

## 0.2.2

### Patch Changes

- @adatechnology/game-interactables@0.2.2
- @adatechnology/game-items-goods@0.1.2

## 0.2.1

### Patch Changes

- @adatechnology/game-interactables@0.2.1
- @adatechnology/game-items-goods@0.1.1

## 0.2.0

### Minor Changes

- 5c9f47a: The 92 household items now come from `@adatechnology/game-items-goods` (new dependency): `src/data/items.json` and the `item.*` locale keys are gone from the package; `hh.items` and `hh.strings` serve the same ids from the goods catalog, `HOUSEHOLD_ITEM_IDS` is new, and `loot.json` is unchanged (every id still exists).

  Breaking notes: `category` is now one of the 14 categories of `game-items` (`food`, `drink`, `medical`, `tools`...; `hygiene` became `medical`, `kitchen` `tools`...) and the old category is in `tags`. The team's values win where the delivery had them: 18 items changed weight (for example `rope` 0.4 to 1 kg, `juice_box` 1 to 0.2 kg) and 8 changed size (`rice` 10x20x6 to 17.1x25x7.1 cm, `water_bottle` 7x28x7 to 6.6x18.3x6.6 cm, `juice_box` 7x20x7 to 5.2x10x3.7 cm, `bandage`, `first_aid_kit`, `flashlight`, `batteries`, and `hammer`, now standing in the pose of the team's model at 15.9x33x4.7 cm). pt-BR names of the 38 merged items are the team's.

### Patch Changes

- Updated dependencies [6314632]
- Updated dependencies [50eee43]
- Updated dependencies [682554f]
- Updated dependencies [cc182c7]
- Updated dependencies [32a00c6]
  - @adatechnology/game-items-goods@0.1.0
  - @adatechnology/game-props3d@0.2.0
  - @adatechnology/game-interactables@0.2.0

## 0.1.0

### Minor Changes

- 8ab1f1e: Initial release (0.1.0): household content pack for `@adatechnology/game-interactables` with 37 modeled objects (storage with real depth and drawers, kitchen and bathroom fixtures, electrical items, seating, windows, yard objects), 90 items, loot tables, `en` / `pt-BR` strings and `br` / `us` region data.
- d99d915: Twelve new types for rural homes and camping: `bunk_bed`, `wood_stove`, `fireplace` (brick or stone), `outhouse`, `well` (bucket, crank and rope parts, a `hose` fixture on a 20 000 l tank), `cooler` (loot table `cooler`), `campfire`, `camp_stove`, `gas_canister`, `lantern_lamp`, `camp_chair` and `camp_table`. New `rural` and `camp` groups, `item.flueHeight` / `item.chimneyHeight`, region data `canister`, items `ice_pack` and `sandwich`, locale keys in `en` and `pt-BR`, destruction tags on every body and part.

  Adds `service_entrance` `variant: 'gato'`: an illegal tap with a bare drop wire and no pole, riser or meter box.

### Patch Changes

- Updated dependencies [5ad2b1a]
  - @adatechnology/game-interactables@0.1.0
