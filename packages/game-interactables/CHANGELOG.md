# @adatechnology/game-interactables

## 0.15.8

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-shapes@0.7.2

## 0.15.7

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-shapes@0.7.1

## 0.15.6

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [e2d3525]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [22f8efd]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-physics@0.14.0

## 0.15.5

### Patch Changes

- Updated dependencies [cf70d61]
- Updated dependencies [27b8380]
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-contracts@0.62.1

## 0.15.4

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes@0.5.18

## 0.15.3

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-shapes@0.5.17

## 0.15.2

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.15.1

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0

## 0.15.0

### Minor Changes

- 4bb1cef: O que está numa prateleira cai quando ela some. `SlotSpec.on` diz em que partes de destruição cada vaga se apoia; a montagem da casa (`assembleHouseholdType`) mede isso das tábuas desenhadas logo abaixo da vaga (ou da parte em que ela anda, ou das vagas de baixo) e escreve no spec de todo cômodo que desenha a peça (`HouseholdAssembly.slotSupports`). `drawSlotContents` e `createContentsView` levam o apoio para `userData.contents.on`, e a sala solta a pilha como item solto assim que nenhuma dessas partes está inteira na peça, quando uma parte sai como peça própria e quando a peça tomba mais de 45°.
- dc97a9e: Controles de registro (chuveiro, torneira, boca do fogão, válvula do gás): o controle diz para que lado o registro gira agora (`ItemControl.turn`: eixo e ângulo no objeto, abrindo para um lado e fechando para o outro) e o gesto `turn` gira a mão em volta desse eixo e para esse lado (`HostGesture.turn`, `GestureHandParams.turn`), em vez de girar sempre um quarto de volta para o mesmo lado. Vale na sala de teste e na casa.

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.14.8

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0

## 0.14.7

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.14.6

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.14.5

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.14.4

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.14.3

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.14.2

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.14.1

### Patch Changes

- a901d9a: Lavar a louça: o enxágue segura a louça sob a torneira. O uso de lavar ganha `rinse` (`{ clip, seconds }`): a fase de enxágue toca esse uso de mão ao começar e de novo a cada vez que ele acaba, enquanto houver espuma, e só termina quando as mãos trazem a louça de volta. A pia da cozinha e o tanque declaram `rinse_dish`, um uso de mão novo que leva o prato ao jato e o gira para a água correr nas duas faces. Antes, depois de esfregar, o prato ia para o lado do corpo e a espuma saía longe da água.
- 091ac96: Lavar uma parte do corpo leva à mão o que o uso precisa primeiro (a escova, o sabonete, o shampoo) e o devolve onde estava no fim: antes, o motor pedia o uso
  na mão sem item nenhum (`playUse(clip, undefined)`), então o corpo não segurava nada e as poses de escovar e de passar shampoo não entravam.

## 0.14.0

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

## 0.13.0

### Minor Changes

- aa2385b: Lavar a louça e beber água nas pias. Toda pia dá água no copo que a mão segura (enche sob a torneira, fecha e bebe) ou na mão em concha; a pia da cozinha e o tanque lavam a louça suja da cuba com detergente e esponja (abre a torneira, dose de detergente, ensaboa com espuma, enxágua pela vazão, põe no escorredor, fecha) e já vêm com louça suja, detergente, esponja e um copo. Copo e taça guardam líquido, a louça mostra sujeira e espuma, o detergente se gasta, e o corpo tem os usos de mão wash_dishes, fill_cup e drink_cupped_hands, mirando o jato da torneira. A sala de teste empresta à pia os itens ao alcance (inclusive os desenhados nas prateleiras, que viram o item real ao serem pegos) e acha os itens pelo catalogId, não pelo fim do nome.
- aa2385b: Revisão das ações da pia. O recipiente de beber é o que guarda líquido (`vesselAt`), não um nome. Beber com a mão e lavar pedem as mãos livres (`needs_free_hand`), e um uso sem o movimento do corpo não aparece (`no_animation`) nem termina "ok" sem animação. O corpo vai até a pia (`approach`), e o alcance da mão é medido do ombro (`HAND_USE_SHOULDER`, `HAND_USE_ARM`), então o copo e o prato ficam sob o jato. A próxima pose de uma rotina substitui a anterior da mesma rotina. A pia lê os tamanhos do catálogo, e `releaseObject3D` libera os buffers de instância das malhas instanciadas.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).
- 805d276: O vaso reconhece o desentupidor pelo que o item faz, não pelo nome: `ITEM_TOOLS`/`ItemTool` (game-contracts), `ItemDef.tools` no catálogo (o `plunger` do game-items-goods é `tools: ['plunger']`, validado por `createItems`), `TestableItem.tools` e `ControlledHand.tools`, que a sala passa com a mão. O uso `plunge` pede `tool: ItemTool` e confere `hand.tools`; um `foo_plunger` sem a ferramenta não desentope mais.
- 805d276: O entupimento do vaso entra no save: o mundo guarda a água de cada bacia com sifão (`World.drain(objeto, bacia)`, `BasinDrain.save`/`restore`, `WorldState.objects[id].drains`), e os usos do vaso leem a água dali. Salvar e carregar devolve a água, a caixa, o entupimento e o que está na bacia ou entalado no sifão; `ObjectControls.serialize`/`load` salvam um objeto com controles.
- 805d276: O vaso funciona igual em qualquer sala (CLAUDE.md §17): o SDK do objeto passa a marcar o tempo do que antes só a sala de teste fazia. `createUseBody` (game-interactables) pergunta ao corpo do host se ele pode tomar a pose (`ControlledBody.blocked`: sem assento, objeto fora) antes de oferecer o uso, o põe na pose (`begin`), diz o tempo a cada passo (`step`) e o solta ao fim (`end`), também quando o objeto sai do mundo; o vaso junta o que transborda por 0,25 s antes de o host derramar (`spill`) e leva o que o sifão engoliu por 0,5 s (`swallow` com o progresso). A sala só move e desenha (`createBodyActions` vira o `ControlledBody` da sala, `Seating.has`). Um host sem `setBasin`, `spill`, `looseInside`, `swallow` ou corpo recebe o uso recusado com o motivo (`host_lacks`, `needs_body`) em vez de "ok"; fazer 1 e 2 pede as mãos livres pela mesma regra das pias (`handsAreFree`, motivo `needs_free_hand`), e um assento que não existe recusa antes de abrir a tampa (§18). `PLUNGE_STROKE_SECONDS` mora em game-contracts, um só para o vaso e o avatar.

### Patch Changes

- 805d276: O vaso parado não aloca por quadro (CLAUDE.md §15): `BasinDrain.state()` é montado uma vez e devolvido igual enquanto nada muda, o passo (`BasinDrainStep`) é reaproveitado, o filtro do que está na bacia só roda quando algo sai, o giro assenta em vez de tender a zero para sempre, os usos leem o dreno por `litres`/`level`/`clog`/`cause`/`dirty` sem montar o estado e o desenho pula a bacia cujo estado não mudou (sem `new Map` nem `slice` por quadro).
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.12.0

### Minor Changes

- c418774: Toda ação de controle tem o gesto do corpo (CLAUDE.md §18): `BodyGesture` (apertar, girar, virar a tecla, riscar o fósforo, despejar, pôr dentro, virar o recipiente, guardar na mochila, ler, puxar) no contrato, com `ItemControl.gesture`/`at` e `ModuleHost.gesture`; tempo, fases e pose da mão no `game-player` (`createGestureTimeline`, `gestureHandPose`, `gestureHandOf`: a mão livre trabalha e a arma fica na outra); `GESTURE_OF_ACTION` e `GESTURE_OF_USE` no `game-interactables` (TV, interruptor, disjuntor, torneira, fogão, gás, máquina, lixeira, pote); a casa (`HOUSE_GESTURES`: portas de correr, portão, caixa de correio, cortina, gaveta, armário, interruptor) e a sala tocam o gesto e só então mexem na coisa. O kit-audit §18 passa a ler as interações da casa.

  Quem toca o gesto é o `game-player` (`createGestureHands`: o corpo anda até o ponto, se abaixa, a mão vai e a coisa reage quando ela chega; para se o corpo cai), usado pela sala e por qualquer jogo com corpo. `gestureHandOf` escolhe a mão que segura a coisa para `put_in` e `pour` e a livre para o resto, e devolve `null` com as duas mãos ocupadas (`freeHandOf`); `start` diz por que recusou (`busy`, `hands_full`, `no_body`). `ModuleHost.gesture` devolve `false`, e o host diz o motivo, quando nada foi feito; um host sem corpo o deixa de fora. A casa entrega o gesto de cada alvo (`gestureOfHouseTarget`). `HandsRules.byHandle` é opcional (`HANDS_BY_HANDLE`), para regras escritas antes da alça. O botão de um programa (máquina de lavar) é lido do spec (`devicePointOf`: a interação do aparelho, a peça que mostra que está ligado ou a tomada), nunca pelo id que a interação recebeu.

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-physics@0.11.2

## 0.11.0

### Minor Changes

- 1a70d56: Base das ações da pia: espuma genérica que a água enxágua (`foam.ts` do game-items), o host das ações lendo e mexendo nos itens ao alcance (`ItemControlsHost.itemAt`, `itemsInside`, `takeDose`, `playUse`, `holdItem`, `placeItem`, `setDirt`, `fillItem`, `drinkItem`, `lather`, `rinse`) e os usos `wash` e `drink` em `ObjectSpec.uses`, com a rotina de abrir a torneira, ensaboar, enxaguar pela vazão da torneira e fechar, ou encher o copo, fechar, beber e devolver. As peças sem água da rede (`mains.water: false`) deixam de receber água.
- dfd7de2: Padrão de entrada sob AK e M32 na casa completa: o pé do poste é o próprio pilar, a granada não atravessa mais o poste, os estilhaços de uma granada que explode no buraco cortam o aço, e as marcas seguem a superfície curva.

  - game-interactables: `castWithMember` (com `wrapsMember` e `endsMember`): o colar e o pé ou o topo desenhados num trecho de pilar são a mesma concretagem dele.
  - game-destruction: balas e estilhaços que cruzam uma gaiola nua (`stripped`) cortam as barras que atingem; ela segura pelo que sobra e, sem barras, cai o que estava sobre ela. `RaycastOptions.body` — o raio de um corpo em voo bate no miolo atrás do cobrimento que saiu e nos vergalhões de pé na faixa cortada; o raio que começa dentro de um buraco (uma carga que explode ali) encontra a peça a partir de onde sai.
  - game-destruction-three: a marca (furo, lasca, sombra do vão) numa face curva é assentada sobre ela, sem sair da silhueta.
  - game-test-room: o voo das granadas e foguetes usa `body: true`.

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.10.0

### Minor Changes

- 5594430: `wireRuns`: um fio preso ao longo do que percorre (o eletroduto subindo o poste, o cabo de terra) vai, trecho a trecho, com a peça embaixo dele; onde a peça muda, o fio é cortado na emenda. Inteiro, os trechos se encontram ali; quando as peças se separam, cada trecho vai com a sua e o fio rompe na emenda, nunca desenhado em reta pelo ar de uma peça à outra.

## 0.9.0

### Minor Changes

- 90056ac: Poste de entrada: o corte a 30% rompe o aço na sala, o toco chumbado não tomba por uma cratera ao lado e o ramal pende ou rompe pelo material.

  - game-destruction: a bala que entra pela faixa cortada de um pilar acha as células que saíram olhando um décimo de milímetro para dentro da peça, e não na face, que fica na borda das células (com o poste longe da origem, o arredondamento a punha fora e os tiros nunca chegavam ao aço). Novo `MaterialDef.tension` (`elasticGPa`, `ultimateMPa`) para aço, cobre e alumínio.
  - game-destruction-three: `checkUndermined` respeita o que o mundo diz estar chumbado (`fixedInPlace`), como os outros caminhos que soltam peça.
  - game-interactables: `solveSpan`, `hangTail`, `spanStrength` e `polylineLength`: fio lançado entre dois pontos (catenária do comprimento lançado, tração nas pontas, ruptura pelo material); `wires[].span`.
  - game-interactables-three: `createSpanWire` desenha esse fio e o reescreve no lugar quando uma ponta se move.
  - game-interactables-household: o ramal do padrão é multiplexado de alumínio 2 × 10 mm²; o do gato, cobre 2 × 4 mm².

## 0.8.0

### Minor Changes

- dec8998: Uma peça quebra nos sólidos de que é feita, não na caixa que os envolve. `PartSpec.solids` (contrato) lista os sólidos da peça no espaço dela (as tábuas de um
  armário, as almofadas e a estrutura de um sofá, as fiadas de uma churrasqueira); o plano de fragmentos corta cada um com a sua parte do orçamento, e nenhum
  fragmento sai do ar entre eles. Tábua sem veio (MDF, parede de plástico, chapa) racha a partir do ponto atingido em placas irregulares (`shard`), nunca em
  retângulos de corte reto; espuma (`splitForm: 'granules'`) rasga em pedaços do seu tamanho, não em lajes da espessura da almofada. Furo em metal mostra o anel
  de aço nu em volta (a marca `dent` da família metal, que o renderer ignorava). `PartDestruction.units` (interactables) diz a alvenaria de uma peça; a churrasqueira
  e a lareira da casa são de tijolo maciço assentado, e o tiro derruba tijolos onde acerta.

  O fogo e a fumaça têm estilo configurável: `RendererOptions.fireStyle` (`'volumetric'`, o padrão, ou `'particles'`) vale para as partes que queimam e para os
  lugares que um host mantém em chamas com `renderer.burnAt(key, point, radius, seconds)` / `stopBurn(key)` (mancha de combustível, zona do molotov, chão em chamas),
  que antes a sala e o kit-defaults desenhavam com partículas por quadro. A placa de uma tábua sem veio fica dentro da tábua (girada, não invade a vizinha).

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.7.0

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

## 0.6.11

### Patch Changes

- 573f20a: One seat for every piece of furniture. The room's seating (`createSeating`) is now the only place a body sits or lies: a catalogue item with `seats` and a module's own furniture (`ModuleHost.seating`, new: `HostSeating`, `HostSeatHolder`, `HostSeatState`) go through it, and the houses of the floorplan area hand the kit world's `seat` event to it, so sitting on a house sofa poses the body instead of only flashing a message.

  Sitting down, lying down and getting up are animated (the body goes from its feet to the seat and back; lying sits first and then lies back). Seated, the walk is held and E, Space or a walk key gets up at the seat's exit; E never grabs or pushes the seat and goes no further than the seat (a house listening to E does not sit again). The body keeps the seat's facing while the view turns, so the legs stay on the cushion; the view lying down starts over the feet and stops above the chest, and the third-person boom looks at the seated body from above.

  `ItemSeat.pos` (and `SeatSpec.pos`) is now the surface the body rests on; the body puts its own joints above it, measured on the drawn body (the thigh's thickness seated, the depth of the back lying). The avatar's `seat` state is `{ pose, surface, progress }` (was `{ pose, hip }`). The household beds and sofas give the mattress and cushion tops.

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.6.10

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0

## 0.6.9

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.6.8

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0

## 0.6.7

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0

## 0.6.6

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0

## 0.6.5

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0

## 0.6.4

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0

## 0.6.3

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0

## 0.6.2

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0

## 0.6.1

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.6.0

### Minor Changes

- dd746b4: Juntas do motor físico nos interativos (spec 008, T4.4). `WorldOptions.partPhysics` aceita um motor (`createEnginePartPhysics(world)`, sobre `@adatechnology/game-physics`): porta e tampa em dobradiça com limite, gaveta em corrediça, cortina e pano em correntes de juntas swing-twist, e porta que quebra por impulso (evento `broke`, `EnginePartOptions.breakImpulse`). `t` passa a ser lido da junta; o `PartSpec.bounds` é a folha. `buildChain` e `chainPoints` servem para um cabo. Sem a opção, ou em parte sem `bounds`, nada muda: o mundo anda o `t` na velocidade do movimento.

### Patch Changes

- Updated dependencies [7e40a5b]
  - @adatechnology/game-physics@0.3.0

## 0.5.2

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.5.1

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.5.0

### Minor Changes

- 5682afd: O item tirado de um móvel vai para a mão: `ModuleHost.takeInHand` (`HostTakenItem`) leva o item com as mãos que ele pede; o `take` de um item guardado diz qual é (`Interactable.itemType`); a área de casas entrega o item ao apertar E, e a sala fecha a mão nele com a regra de mãos e coldre (uma mão: a arma fica na outra). A sala passa a respeitar as mãos que a peça pede em vez de deduzi-las da massa.

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.4.0

### Minor Changes

- 32547af: Móveis sem z-fighting e layout com o espaço real de cada coisa: sofá, geladeira e cuba (e mais 14 móveis do household) sem faces no mesmo plano; portas e gavetas com a faixa de abertura livre (`opening`); criado-mudo ao lado da cabeceira (`beside`), também na edícula; quadro de luz, tomadas e interruptores com a caixa real na parede; cano de gás por cima das portas; gabinete ao lado da pia na altura do tampo; vaso de planta com a copa até onde a parede deixa; cabo só em tomada do mesmo lado da parede.

  Plafon apagado em vidro branco leitoso, aceso emissivo. Conteúdo de gavetas, portas e prateleiras desenhado com o item real do catálogo (`createContainedItemModel`, `createContentsView`, `interactives.itemModel`), filho da parte que o leva desde o primeiro quadro, e cada item pegável com uma mão (`take` com `hands: 1`).

  Os goldens do Visor de casas 3D e do adaptador da equipe seguem iguais com `visorLayout` (planta) e `visor` (adaptador).

## 0.3.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.3.0

### Minor Changes

- 65b522a: O que é preso no mundo real é preso no mundo da destruição: a casa carrega como um grupo só, e nada cai ou escorrega na carga. Novo tipo de junta `slide` (corrediça de gaveta, 100 de resistência, sai com a mão ou com chave de fenda, 3 s) em `JointKind` e `JOINT_DEFAULTS`; as gavetas dos móveis do `game-interactables-household` passam de `clip` para `slide`. Na casa (`game-floorplan-three`), cada peça declara onde se prende (`holder`, ou `holdOn: 'floor' | 'wall'` com `holdJoint`): muro do lote e poste fincados no chão com a junta que `JOINT_BY_MATERIALS` dá contra concreto (tijolo e concreto: argamassa), soleira assentada no baldrame, portão e porta da caixa de correio na dobradiça do muro ao lado (`slide` no portão de correr), porta do box na parede do banheiro, portas e gavetas dos móveis no piso onde o móvel está (`hinge`/`slide`), eletroduto aparente grampeado na parede, botijão apoiado no piso (`resting`), cano fora da parede preso na laje em que entra; com o poste preso, a fiação pendura nele. Só cai quando essa junta quebra. Limitação conhecida: as portas e gavetas dos móveis da casa ficam presas ao piso sob o móvel (a laje do andar, ou o chão no térreo) até o corpo do móvel virar uma parte do mundo da destruição; hoje elas só caem quando a dobradiça/corrediça quebra ou o piso vai. Peça que diz onde se prende e não acha nada (`holdOn` sem piso, parede ou chão sob ela) vai para `house.structure.unheld`, e o teste de carga exige essa lista vazia em todo o catálogo. Peças interativas abertas são medidas fechadas. O que se finca no chão segura como a base enterrada: `embedmentStrength` (game-destruction) dá a resistência da junta pela base enterrada no solo (`soils.json`, pressão básica × segurança, camada a camada) sobre a base de referência de `EMBEDMENT_DEFAULTS`; `postEmbedment` é a regra do poste (10% da altura + 0,6 m). `Support.strength` (game-floorplan-structure) leva a resistência até a junta. Na casa, o poste declara a base pela regra, o muro do lote o baldrame (`GROUND_BEAM_DEPTH`) ao longo do comprimento, e uma peça desenhada abaixo do terreno conta o que está enterrado; pé no terreno ou abaixo dele (o terreno lido no canto mais baixo da pegada) está ancorado, nunca solto.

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

## 0.2.27

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.2.26

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.2.25

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.2.24

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.2.23

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.2.22

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.2.21

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.2.20

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.2.19

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.2.18

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.2.17

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.2.16

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.2.15

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.2.14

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

## 0.2.13

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0

## 0.2.12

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

## 0.2.11

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.2.10

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.2.9

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.2.8

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.2.7

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.2.6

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

## 0.2.5

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0

## 0.2.4

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0

## 0.2.3

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0

## 0.2.2

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0

## 0.2.1

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0

## 0.2.0

### Minor Changes

- cc182c7: Contracts: `Thumbnail` (`svg` or `render`, with `yaw`, `pitch`, `distance` and `wear`) and `TestableItem.thumbnail`; the registry helpers `mergeById`, `applyPatches`, `removeIds`, `deepMerge` and the `DeepPartial` type now live here so every catalog package merges packs the same way. Interactables: `ItemDef.thumbnail` and a dependency on the contracts. Weapons: imports the helpers from the contracts (public API unchanged).

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0

## 0.1.0

### Minor Changes

- 5ad2b1a: Initial release (0.1.0): renderer-agnostic runtime for interactive world objects (movable parts with swept-area fitting, containers and deterministic loot, power grid, fuel, logical water network, seats, soft volumes, emitters, mirrors, colliders, damage, save/load) with an `en` / `pt-BR` locale table.
