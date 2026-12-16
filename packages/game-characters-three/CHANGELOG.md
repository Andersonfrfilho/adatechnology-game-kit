# @adatechnology/game-characters-three

## 0.26.0

### Minor Changes

- 9b0e62d: Armas brancas e ferramentas na mão do boneco novo (PR 4 do plano de animação).

  - `game-characters` (esqueleto puro): `createArmIk` (o braço alcança o punho por cinemática inversa sobre a própria cinemática direta do esqueleto, então todo limite de junta vale; alvo fora do alcance é reportado pelo erro, nunca cortado em silêncio; o giro em torno do cabo é livre) e `closureOf`/`applyClosure` (os dedos fecham no cabo pelas falanges, uma vez por configuração). `HAND_FRAME`, `palmOfWrist` e `wristOfHand` ligam a mão do jogo ao punho do esqueleto.
  - `game-weapons-three`: `createMeleeInHand` monta a arma branca na mão pelo mesmo caminho do jogo (modelo, pegada de `holdOfProp`, golpe de `TOOL_MOTIONS` por fração do golpe, destro/canhoto por `mirrorToolMotion`, alcance e pesos de `box-fx`) sem alocar por quadro; `createMannequinTools` lista, para cada animação de golpe, as armas da família (contrato de `game-weapons`) e seus golpes. As 18 armas das famílias e a pá (cavar, aterrar, golpear) entram.
  - `game-characters-three`: `createHeldRig` põe a arma no nó do punho, o braço no cabo e os dedos fechados; a sala do boneco ganha os seletores de arma, golpe, mãos e lateralidade (opção `tools`), e a fileira também empunha a arma.
  - Limites declarados (testes e PR): só uma mão (duas precisa de cadeia fechada), sem ferramentas de oficina, arremesso, arco, mira e recarga; o giro da mão de trabalho fica até 1,9 rad do que o placement do jogo pede (os limites das juntas), a solução aloca cerca de 1 KB e o polegar fica a cerca de 1 cm do cabo.

- a5a7694: Rosto do boneco por sexo e idade.

  - Medidas do rosto por sexo e idade (K16S), com o queixo e o násio postos a partir do tragus, os lábios pela linha Sn-Pg' (Legan e Burstone, via Celebi 2013) e o côndilo da ATM a 37,33 graus.
  - A boca aberta: o leque da placa do queixo usa o peso lido no centro (não a média da borda); o peso que segue a mandíbula decai em ângulo em torno da dobradiça, na largura que a abertura máxima exige; o pescoço por dentro da cabeça não leva a fenda dos lábios; a cavidade da boca tem a largura da boca em toda a altura.
  - Cabelo: a linha do cabelo sobe da costeleta até sobre a orelha em curva suave.

### Patch Changes

- Updated dependencies [9b0e62d]
- Updated dependencies [a5a7694]
  - @adatechnology/game-characters@0.5.0
  - @adatechnology/game-characters-people@0.7.2

## 0.25.0

### Minor Changes

- be38f00: Cortes de cabelo do boneco novo, cada um com quem o usa.

  - Tabela tipada de cortes (`HAIR_CUTS`): curto masculino com degradê, comprido solto, rabo de cavalo, coque, chanel, infantil curto, infantil com marias-chiquinhas, careca, calvície masculina (Norwood 3 e 6) e crespo/afro volumoso. Cada corte lista quem o usa (`male`, `female`, `child` ou `any`); `hairCutsFor` filtra e `defaultHairOf` dá o corte do corpo pelo sexo e pela idade. Os ids antigos (`short`, `medium`, `long`, `tied`) saíram.
  - A sala do boneco oferece só os cortes que cabem no corpo escolhido e a fileira veste cada corpo com o corte do seu sexo e da sua idade.
  - A linha do cabelo desce até a costeleta, no meio da orelha (Farkas, 1994), sem passar do plano dos olhos.
  - Rabo de cavalo que afina para a ponta, com seção achatada e mechas; coque e marias-chiquinhas; a calota ganha mechas irregulares, risca e a espiral da coroa.
  - O cabelo que pende cai com a gravidade quando a cabeça abaixa (corrente de mechas por quadro, sem alocação: a gravidade entra e a última usada ficam em `Float64Array`, não em argumentos nem em variáveis do fechamento, que alocavam 32 B por chamada já otimizada e mais até lá).

- de8c3e4: Variações de corpo na sala do boneco: grupos de corpos e testes na grade.

  - `anthropometry.json` ganha `body.variants` com as estaturas de fonte: P5/P95 do ANSUR II por sexo (altura baixa e alta), adolescente de 15 anos (CDC 2000 P50), perda de altura do idoso (Sorkin 1999) e a perda de músculo com a idade (Mitchell 2012).
  - Sala do boneco: seletor de grupo de corpos (atual, alturas, idades, gordura, músculo) que troca a fileira; cada grupo tem os extremos e o meio do seu eixo. A fileira padrão não muda. Corpos novos: baixa e alta (f/m), adolescente, idoso, androide e ginoide, músculo fraco.
  - `mannequinGridOf` (todos os corpos de todos os grupos) e `mannequinMeasuresOf`; os testes do boneco rodam na grade.

- cf70d61: game-shapes: Catmull-Clark subdivision of a quad mesh as linear stencils (`catmullClarkStep`, `applyStencil`, `refineGrid`, `packStencil`/`unpackStencil`), `catmullClarkLimit` (the limit position and normal of every vertex), pure geometry. game-characters-three: the mannequin's lower trunk is a pants-shaped cage subdivided twice (stencils generated at build time), replacing the split ring and Hermite columns.

### Patch Changes

- 7604642: Catálogo de animações do esqueleto puro e os 14 golpes do corpo antigo portados para ele.

  - `skeleton.BODY_ANIMATIONS` / `bodyAnimationsOf(skeleton)`: cada animação com id, categoria (`ANIMATION_CATEGORIES`), nomes em en e pt-BR, duração, quadros no formato das sequências de demonstração, legendas e eventos.
  - `src/skeleton/clips/attack-clips.json`: os 14 clipes de `attack-clips.json` convertidos uma vez (`tools/body-clips/port-attack-clips.mjs`) para as juntas do esqueleto, dentro dos limites; o JSON antigo fica intacto para o corpo antigo.
  - Sala do boneco: seletor de categoria e de animação lidos do catálogo; palco e fileira tocam a escolhida, com a legenda traduzida.

- Updated dependencies [7604642]
- Updated dependencies [de8c3e4]
- Updated dependencies [cf70d61]
- Updated dependencies [27b8380]
  - @adatechnology/game-characters@0.4.0
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-characters-people@0.7.1
  - @adatechnology/game-shapes-three@0.6.1

## 0.24.3

### Patch Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-characters@0.3.2
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-fluids@0.9.1
  - @adatechnology/game-render-three@0.7.3

## 0.24.2

### Patch Changes

- Updated dependencies [4de27b9]
  - @adatechnology/game-fluids@0.9.0

## 0.24.1

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-characters@0.3.1
  - @adatechnology/game-fluids@0.8.10
  - @adatechnology/game-render-three@0.7.2

## 0.24.0

### Minor Changes

- cd62457: Uma convenção só de lados no corpo (spec 027): o personagem olha para +z, a esquerda dele é +x e a direita −x. As chaves de pose (`armL/armR`, `elbL/elbR`, `armLz/armRz`, `legL/legR`, `kneeL/kneeR`), os canais dos clipes, `mirrorPoseClip`, as posturas dos mortos-vivos e os cortes do construtor chamam de esquerdo o membro que está em +x (antes o braço em +x se chamava `armR` e a perna em −x `legL`). O rig ganha os campos nomeados `armL`, `armR`, `legL` e `legR` (nenhum índice de lista carrega lado); `RestPose` e `GaitSample` passam de lista para `{ L, R }`. Nenhuma pose, tamanho ou desenho muda: os hashes de matriz de todos os nós de cada clipe, marcha e estado do avatar ficam idênticos.

### Patch Changes

- Updated dependencies [cd62457]
  - @adatechnology/game-characters@0.3.0
  - @adatechnology/game-characters-people@0.7.0

## 0.23.0

### Minor Changes

- a188b1f: Amostrador de pose da matriz de ações (spec 025, TA.0 passo 4). `PoseHost` ganha `key(code, down)`; `createHeadlessRoom` devolve `HeadlessRoom`, a sala com o teclado do jogador (`key` despacha o `KeyboardEvent` na janela; a sala não ganha método). `@adatechnology/game-characters-three/testing` exporta `sampleActionTimeline` (24 amostras por fase em passo fixo de 1/60 s, lidas do corpo que a sala posou), `firstPersonArmOf` (a leitura única do braço de primeira pessoa), `locomotionDriver`, `pickUpDrivers` e `handUseDrivers`.

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-characters@0.2.53
  - @adatechnology/game-fluids@0.8.9
  - @adatechnology/game-render-three@0.7.1

## 0.22.6

### Patch Changes

- 87cf302: O material do corpo de um líquido (`liquidBodyMaterial`) mora agora no `game-render-three`, o adaptador compartilhado: o `game-fluids-three` desenha os líquidos com ele (e continua a reexportá-lo) e a água nas mãos do `game-characters-three` o importa de lá, sem um adaptador de domínio importar outro. Continua um material só para a água em todo lugar.
- 6499fa5: Fechar os dedos na coisa segurada (`createFingerWrap`) custa uma fração de quadro: o fechamento fica guardado por pose relativa, a busca se reparte em vários quadros por um orçamento de unidades (`FINGER_WRAP.budget`) e mantém as pontas fora da arma enquanto anda, peças que são caixas viram 12 triângulos e cada peça passa por uma caixa no quadro da mão antes da grade. Recarga da M240B em 1ª pessoa: de 4,3 ms por quadro na média (pico 56 ms) para 0,1 ms (sob carga). `FINGER_WRAP` e `FINGER_WRAP_WORK` saem em `/testing`.
- 517f410: Deitado de barriga para cima, um olhar para os pés dobra o pescoço como o de uma pessoa (o queixo para o peito, a cabeça sai do travesseiro): o olho passa por cima do peito e vê os pés. Antes o pescoço não dobrava deitado, o olho ficava abaixo do alto do peito e a primeira pessoa via uma massa de camisa a um palmo da câmera.
- 8f92f2f: Ferramentas de duas mãos em 3ª pessoa (picareta, machado, lança, katana, pá, marreta, tacos): seguras pelo cabo à frente do peito, de cabeça para cima e cruzadas para o ombro de apoio, nunca no ombro como arma. O repouso é função da pegada e do corpo: o cotovelo procura o giro a partir do lado padrão (não de onde estava); a mão pedida para onde o último alcance a deixou, medido no corpo, fica com aquele braço (o alcance não reproduzia a própria resposta e a ferramenta deslizava quadro a quadro); e o peito gira para a pegada de apoio do repouso (`HandTargets.chestToward`, novo no contrato), não para onde a mão de apoio foi parar. A mão de apoio fechada num cabo que atravessa o punho gira em volta dele para o pulso ficar na sua faixa.
- 2e01d56: Braços em primeira pessoa: quando o ombro desenhado entra na vista (trazido para a frente por uma mão longe, dentro da geladeira ou do armário, ou atrás de um antebraço deitado ao longo da mão), a manga de cima começa onde a linha do braço sai da vista, e não mais no ombro: a manga não termina mais num corte reto na tela nem aparece solta saindo do ombro.
- f9b37c3: Os dedos e o polegar fecham na superfície da arma que a mão segura, pelo mesmo `createFingerWrap` dos itens: o polegar não some mais dentro da arma ao mirar. `HeldTool` (game-contracts) é a arma que cada mão segura como desenhada; o módulo a empresta junto com os alvos (`setHandTargets(source, seat, held)`) e a sala chama `grasp` dos braços da 1ª pessoa e do corpo da 3ª com ela. O módulo de armas responde pelo nó desenhado (`Viewmodel.heldObject`, `WeaponFx.held`). O fechamento (`createFingerWrap`) passa a tratar o dedo que toca a coisa em todos os giros (polegar sob o guarda-mão): escolhe o giro com menos dele dentro, medido por paridade de cruzamentos em cada malha.
- Updated dependencies [87cf302]
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
- Updated dependencies [a485465]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-characters@0.2.51
  - @adatechnology/game-fluids@0.8.8

## 0.22.5

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0

## 0.22.4

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-characters@0.2.50
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-render-three@0.5.14

## 0.22.3

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-characters@0.2.49
  - @adatechnology/game-render-three@0.5.13

## 0.22.2

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-characters@0.2.48
  - @adatechnology/game-render-three@0.5.12

## 0.22.1

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-characters@0.2.47
  - @adatechnology/game-render-three@0.5.11

## 0.22.0

### Minor Changes

- a9c9098: `ARM_REACH` and `HAND_GROUP_BASIS` (the axes of `HandPose` in the body's hand group) are exported, so a test reads where the palm is from the rig instead of copying the numbers.
- 383663d: A reload takes what it loads from a real place of the body (the vest's magazine row, the belt pouch, the dump bag: new body sockets `pouchChest`, `pouchBelt`, `pouchBag` and `ModuleHost.bodySlot`), carries it to the gun in the hand and the old magazine falls as a physics body. A hand that goes to a part of the gun (charging handle, slide, bolt handle, safety) now stays outside the gun's solids and a hand on a part that turns turns with it.

### Patch Changes

- 9cdf9fe: A bow is reloaded from a hip quiver: the body has a `quiver` place (on the drawing hand's side, behind the holster), and the drawing hand takes a new arrow there and nocks it (`reload-feed.json` family `bow`, item `arrow`).
- f585e28: A first-person hand whose target goes behind the plane of the eye (the left hand fetching a belt box from the dump bag at the hip) leaves the view and the arm hangs at rest until the
  hand comes back in front, instead of reaching there from shoulders placed for the view's framing, which folded the elbow past its range (159 degrees in the M2's reload).
- 2efde4b: The weapon hand stays on its grip under sustained fire. A gun's muzzle climbing under a burst brought its grip to within 5 cm of the plane of the eye, and the first-person arms counted
  that hand as gone behind the eye (7 weapons: the arm hung at rest, 17 to 38 cm off the gun); a hand now leaves the view only 10 cm behind that plane. In third person the M2 on its tripod
  and the bows are held at a grip within the arm's reach (the palm was 11 to 21 cm short of it). `hand-on-grip-first/third.test.ts` fire every weapon in each trigger style it has (single,
  burst, held) in each camera and keep the weapon hand's palm within 2 cm of its grip.
- Updated dependencies [383663d]
  - @adatechnology/game-contracts@0.54.1

## 0.21.1

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-characters@0.2.46
  - @adatechnology/game-render-three@0.5.10

## 0.21.0

### Minor Changes

- 2ef7deb: In third person a gun is held where this body's hand gets to, not at a grown body's metres. `ModuleHost.holdFrame` answers a `HoldFrame` (a `HandPose` with `reach`, the arm's length from the shoulder joint to the middle of the palm); the player avatar measures it from its own bones (`PlayerAvatar.armLength`, `RoomAvatar.armLength`, `ArmReach.length`) and the test room lends it. `BODY_HOLD` keeps the grips of a grown body (`BODY_HOLD.reach` 0.593 m) and a body that reaches less far or farther holds every grip in proportion (hip, handgun, one-hand tool, a gun in each hand, the shouldered grip and a tool put away). A 1.60 m body with arms at 92 % had the weapon hand's palm 2 to 9.6 cm short of its grip with 30 guns of the catalogue (M134, MP5K, MP9, MAC-10, M249, FAL, AWM, RPG-7…); now under 2 cm with all of them.

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-characters@0.2.45
  - @adatechnology/game-render-three@0.5.9

## 0.20.1

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-characters@0.2.44
  - @adatechnology/game-render-three@0.5.8

## 0.20.0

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
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-characters@0.2.43
  - @adatechnology/game-render-three@0.5.7

## 0.19.0

### Minor Changes

- e413bdc: O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
  contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
  `game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
  que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
  `HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
  arena, levanta onde nada o impede.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).

### Patch Changes

- 171f730: Olhando para baixo, o pescoço dobra para a frente na base (`neckBendFor`, até 50°, a amplitude de flexão cervical), na mesma proporção do olhar: a cabeça e o olho giram em torno da base do pescoço, o olho sai à frente do peito e, em pé, o jogador vê as coxas e os pés. Olhando reto ou para cima o olho fica exatamente onde estava.
- 171f730: Quando algo fica mais perto do meio do jogador do que o olho, a sala recuava a câmera em linha reta até o meio, na altura do olho, e ela podia entrar no tronco ou ficar sobre a abertura do colarinho (que o pescoço fecha e a primeira pessoa esconde), mostrando o corpo por dentro. Agora quem recua o olho é o próprio corpo (`PlayerAvatar.eyeWithin`, `RoomAvatar.eyeWithin`): primeiro o pescoço endireita, depois as costas, o olho girando em torno do quadril até no máximo ficar sobre ele. O tronco do jogador ganha tampa no colarinho e na barra (`closeTrunk`), feitas do próprio perfil do tronco.
- 171f730: Em primeira pessoa, uma vista pedida por roteiro (`room.look`: cenários, a mesa de testes, a vista com que uma área abre) deixava a câmera no meio do corpo, acima do colarinho, e olhando para baixo aparecia um arco azul enorme: o alto da camisa com a abertura do pescoço. A vista continua exatamente onde o roteiro pede, e agora o corpo recua para que os olhos fiquem nela (`createEyePlacement`, que sai de `room.ts`). E, ao levantar depois de agachar ou sentar, o tronco volta ao repouso: a inclinação da pose ficava no corpo e o olho de pé ficava 5 cm mais baixo.
- 805d276: O vaso funciona igual em qualquer sala (CLAUDE.md §17): o SDK do objeto passa a marcar o tempo do que antes só a sala de teste fazia. `createUseBody` (game-interactables) pergunta ao corpo do host se ele pode tomar a pose (`ControlledBody.blocked`: sem assento, objeto fora) antes de oferecer o uso, o põe na pose (`begin`), diz o tempo a cada passo (`step`) e o solta ao fim (`end`), também quando o objeto sai do mundo; o vaso junta o que transborda por 0,25 s antes de o host derramar (`spill`) e leva o que o sifão engoliu por 0,5 s (`swallow` com o progresso). A sala só move e desenha (`createBodyActions` vira o `ControlledBody` da sala, `Seating.has`). Um host sem `setBasin`, `spill`, `looseInside`, `swallow` ou corpo recebe o uso recusado com o motivo (`host_lacks`, `needs_body`) em vez de "ok"; fazer 1 e 2 pede as mãos livres pela mesma regra das pias (`handsAreFree`, motivo `needs_free_hand`), e um assento que não existe recusa antes de abrir a tampa (§18). `PLUNGE_STROKE_SECONDS` mora em game-contracts, um só para o vaso e o avatar.
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-shapes-three@0.5.1
  - @adatechnology/game-characters@0.2.42
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-render-three@0.5.6

## 0.18.0

### Minor Changes

- dfd7dd2: A blade, a club or a tool now stays closed in the fist through the whole blow, in both cameras. The arm stops where a person's does (the wrist turns only so far), and the
  tool used to keep the turn the arm could not follow, so it spun loose in the hand (30 to 96 degrees in third person) and the brass knuckles stayed behind the punch (25 to 48 cm).
  `HandSeat` (game-contracts, the second argument of `ModuleHost.setHandTargets`) tells the module where the hands really ended; the room reads it from the body
  (`RoomAvatar.reached`, from `createPlayerAvatar`'s new `reached`) in third person and from the first-person arms (`RoomFirstPersonArms.handPose`) in first person,
  the weapons module moves a tool rigid in the hand (`melee`, `tool`) with it, and the body reaches again for the other hand. Aimed weapons keep their aim.
  The axe, the pickaxe and the spear are held with both hands; the bat's windup goes back over the right shoulder instead of through the face, and the shovel's swing
  stays within the left arm's reach. `game-test-room` takes the first-person layer pass out of `room.ts` (`first-person-layer.ts`).

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-characters@0.2.41
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-render-three@0.5.5

## 0.17.1

### Patch Changes

- dcdac05: In third person the weapon hand keeps the turn of its grip. The gun a body holds stays at the pocket of its shoulder: the first person's rule that raises a gun until its grips are in the eye's view no longer applies with a body holding it (it raised the gun 13 to 19 cm over the shoulder). The body's arm turns its elbow round the line from the shoulder to the wrist to where the forearm's turn and the wrist's bend keep the hand on its grip, instead of giving up the turn: a few steps from where the elbow was the frame before, nothing made per frame. The weapon hand's turn off its grip, held and fired, over the 137 weapons: median 70° to 0°, at most 14°.
- c790ae1: The wrist limit (`wristAllowedForearm`, `limitHandToForearm`) finds the edge of the wrist's range as the nearest point of the ellipse of the four limits by a fixed bisection instead of a search over 72 points, so the hand no longer jumps along the edge (a sweep of the forearm made jumps of 2.59 rad); `wristAnglesOf` measures the bend as the swing of the hand off the forearm split along the two axes. The limit makes no `Vector3`/`Quaternion` per call (module scratch).

## 0.17.0

### Minor Changes

- 64da83a: Arms bend only as far as a human arm does, in both cameras: `ARM_JOINT_LIMITS` (wrist flexion 80°, extension 70°, radial 20°, ulnar 30°, elbow 150°) with
  `wristAnglesOf`, `wristAllowedForearm`, `limitHandToForearm` and `elbowFlexionOf`. The first-person forearm now comes to a held hand from where the wrist
  lets it (the elbow a forearm behind the wrist, the shoulder following), instead of from an elbow pinned in the view that bent the wrist at a right angle;
  the avatar's reach keeps the same anatomical wrist range (it allowed 74° of sideways bend). The first-person hand's wrist ends at the joint with a ball on
  it, so nothing of the hand crosses into the sleeve when the wrist bends. A catalogue test measures every weapon held, fired and reloaded in both cameras.

### Patch Changes

- 15467f5: Em primeira pessoa, olhando para baixo, o corpo aparece inteiro: o peito, a barriga e, agachado ou sentado, as coxas e os joelhos, sem o quadril sumir e o topo das coxas aparecer como dois discos. O corte do tronco era um plano infinito 4 cm à frente dos olhos: tirava todo o tronco de um corpo normal e o quadril junto, deixando à mostra as tampas das coxas. O corte agora é um plano que passa pela própria câmera e pela junta do pescoço (`createEyeClip({ roots, neck })`): tira só o que a cabeça esconde dos olhos (a nuca e o alto do colarinho) e, por passar pela câmera, nunca deixa ver o lado de dentro de uma peça. Tronco, quadril e pernas levam os mesmos cortes; o corte de lente continua. `EYE_CLIP_AHEAD` e as opções `front`, `behind` e `lensRoots` saem.
- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-characters@0.2.40
  - @adatechnology/game-render-three@0.5.4

## 0.16.3

### Patch Changes

- c4a11b3: Em primeira pessoa, olhando para baixo (no pé de uma parede ou até o limite), não aparece mais uma lâmina escura fina atravessando a tela. Era a frente da camisa: o corte do tronco ficava exatamente nos olhos, e a camisa passa só 1,1 cm à frente deles, então sobrava uma casca oca de 1 cm do torso, vista de lado como uma lâmina. O corte agora fica 4 cm à frente dos olhos (`EYE_CLIP_AHEAD`): uma parte do tronco só aparece para o olho quando sai mais do que isso (uma barriga inchada continua aparecendo); as pernas seguem inteiras.

## 0.16.2

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-characters@0.2.39
  - @adatechnology/game-render-three@0.5.3

## 0.16.1

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-characters@0.2.38
  - @adatechnology/game-render-three@0.5.2

## 0.16.0

### Minor Changes

- 573f20a: One seat for every piece of furniture. The room's seating (`createSeating`) is now the only place a body sits or lies: a catalogue item with `seats` and a module's own furniture (`ModuleHost.seating`, new: `HostSeating`, `HostSeatHolder`, `HostSeatState`) go through it, and the houses of the floorplan area hand the kit world's `seat` event to it, so sitting on a house sofa poses the body instead of only flashing a message.

  Sitting down, lying down and getting up are animated (the body goes from its feet to the seat and back; lying sits first and then lies back). Seated, the walk is held and E, Space or a walk key gets up at the seat's exit; E never grabs or pushes the seat and goes no further than the seat (a house listening to E does not sit again). The body keeps the seat's facing while the view turns, so the legs stay on the cushion; the view lying down starts over the feet and stops above the chest, and the third-person boom looks at the seated body from above.

  `ItemSeat.pos` (and `SeatSpec.pos`) is now the surface the body rests on; the body puts its own joints above it, measured on the drawn body (the thigh's thickness seated, the depth of the back lying). The avatar's `seat` state is `{ pose, surface, progress }` (was `{ pose, hip }`). The household beds and sofas give the mattress and cushion tops.

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-characters@0.2.37
  - @adatechnology/game-render-three@0.5.1

## 0.15.0

### Minor Changes

- e82bdba: Golpes legíveis e o uso das ferramentas na mão.

  - `game-weapons-three`: um movimento pode girar em torno da mão que segura (`ToolMotion.pivot: 'grip'`), não do olho; a faca corta com a lâmina deitada atravessando a vista e estoca com a ponta para dentro, as duas visíveis em 1ª pessoa; no corpo a mão não larga a ferramenta no fim do golpe (alcance do braço). Taco, taco com pregos, cano, pé de cabra e marreta ganham pegada de duas mãos.
  - `game-weapons` e `game-characters-people`: família `bat_swing` (taco, taco com pregos, cano, pé de cabra, marreta) com a tacada própria: preparo atrás do ombro, giro na altura do peito e acompanhamento por cima do outro ombro (clipe `bat_swing`); machado, picareta e katana ficam com o giro baixo da pá.
  - `game-items` e `game-items-goods`: usos `toggle_flashlight`, `light_lighter`, `use_radio` e `turn_key` (lanterna, isqueiro, rádio e walkie-talkie, chaves), corpo `hand` e `reach`, e `aimHandUse` leva a chave até a fechadura mirada.
  - `game-characters-three`: o braço se estende à frente no uso `reach`.
  - `game-test-room`: F liga e desliga a lanterna (luz do orçamento de luzes saindo da lente), acende e apaga o isqueiro (chama que tremula), fala no rádio e gira a chave na fechadura da porta na mira (tranca e destranca) ou no ar; rótulos em pt-BR e en.

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-characters-people@0.6.0

## 0.14.0

### Minor Changes

- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

### Patch Changes

- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-characters-people@0.5.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-characters@0.2.35

## 0.13.0

### Minor Changes

- f6e97fd: Os mortos da multidão da sala são corpos do motor (TS.7). `game-crowd-three`: o módulo da multidão faz cada cadáver do registro virar corpo pelo aplicador `services.corpses()` (R0 a R3, interesse na posição da câmera, a morte cai sobre a pilha que já existe), o corpo que foi empurrado e dormiu longe avisa a horda por `relocateCorpse`, `room.clear()` e o detach tiram os corpos do mundo, e o desenho segue o corpo pelo canal novo de instância (`CrowdInstance.rotation`, `CrowdFrame.lying`). `game-characters-three`: `createBodyBatch({ oriented: true })` e `BodyInstance.rotation` (atributo `iQ`). `game-physics`: `CorpseBodies.restoreFresh` restaura os cadáveres num mundo novo, `PhysicsServices.onCorpseSettled`, `CROWD_DYING_VELOCITY_CHANNEL` (a velocidade que o carro da TS.6 dá a quem ele mata), e os serviços criam o orçamento do 'lod' e o enchem a cada quadro quando o host não dá um. Sem motor (`own`) nada muda.

### Patch Changes

- @adatechnology/game-characters@0.2.33

## 0.12.6

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-characters@0.2.29
  - @adatechnology/game-render-three@0.4.7

## 0.12.5

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-characters@0.2.28
  - @adatechnology/game-render-three@0.4.6

## 0.12.4

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-characters@0.2.27
  - @adatechnology/game-render-three@0.4.5

## 0.12.3

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-characters@0.2.26
  - @adatechnology/game-render-three@0.4.4

## 0.12.2

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-characters@0.2.25
  - @adatechnology/game-render-three@0.4.3

## 0.12.1

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-characters@0.2.24
  - @adatechnology/game-render-three@0.4.2

## 0.12.0

### Minor Changes

- 81e70aa: A weapon put away is drawn on the body: `HostEvent` `holster` and `ModuleHost.bodySlot` (game-contracts), `PlayerAvatar.slot('hip' | 'back')` (game-characters-three), `createHolsteredWeapons`/`holsteredModel` (game-weapons-three: pistol on the hip, long gun across the back); the test room sends the events and lends the slots.

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-characters@0.2.23
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-render-three@0.4.1

## 0.11.15

### Patch Changes

- 6b82413: The body seen from outside closes its fingers around any tool that asks for a hand (`HandTargets.grip`, `gripL`): a knife, a sword held with both hands or a crowbar no longer sit in an open palm (only a firearm closed the fingers before). The second hand of a two-hand handle (the katana) closes as the first one does, and the brass knuckles are gripped with the rings ahead of the palm (`handle` option of the weapon item registry).
- c8b5c71: Spec 008 (fases 1–3 até a T3.8): motor físico Jolt Physics como opção do kit, desligado por padrão.

  - Pacotes novos: `game-physics` (contrato do motor, fila de despertar, medidor de custo) e `game-physics-jolt` (adaptador do Jolt). O Jolt é escolhido por `physics`; sem ele, o solver próprio segue como hoje.
  - Entulho de explosão opcional (`blastDebris`): as peças despertam em lotes, com o mínimo e o máximo ajustados pelo custo medido na máquina.
  - Colisores fiéis ao desenho:
    - a caixa só vale quando as faces estão cobertas;
    - se as faces não estão cobertas, a peça colide pelos triângulos (batentes e molduras não são mais placas maciças).
  - Portas e janelas sem peças nascendo umas dentro das outras.
  - Fiação e canos se soltam em trechos (`segmentLimits`), cortados em lajes e paredes.
  - O chão é montado ao longo do caminho de peças rápidas.
  - Os estilhaços de granada sorteiam por alvo: um objeto novo na cena não muda mais onde eles caem.
  - A mão empurra a porta que se afasta, em vez de seguir a folha (spec 004).

- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [8ebd34c]
- Updated dependencies [b37d94f]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-characters@0.2.22
  - @adatechnology/game-shapes-three@0.4.1

## 0.11.14

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0

## 0.11.13

### Patch Changes

- Updated dependencies [f4cf94f]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
- Updated dependencies [d5850bb]
  - @adatechnology/game-render-three@0.3.0
  - @adatechnology/game-audio@0.14.0

## 0.11.12

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-audio@0.13.6
  - @adatechnology/game-characters@0.2.21

## 0.11.11

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-characters@0.2.20
  - @adatechnology/game-audio@0.13.5

## 0.11.10

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-audio@0.13.4
  - @adatechnology/game-characters@0.2.19

## 0.11.9

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-characters@0.2.18
  - @adatechnology/game-audio@0.13.3

## 0.11.8

### Patch Changes

- 61bd616: The GPU-instanced body batches (bodies, their depth prepass, impostors and blob shadows) no longer answer rays: their template geometry sits at the world origin, where no body is drawn, and a ray there (the gun's wall pull, a laser) stopped on it.

## 0.11.7

### Patch Changes

- Updated dependencies [722990b]
- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-audio@0.13.2
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-characters@0.2.17

## 0.11.6

### Patch Changes

- Updated dependencies [304dcc8]
  - @adatechnology/game-audio@0.13.0

## 0.11.5

### Patch Changes

- Updated dependencies [4e8b8b8]
  - @adatechnology/game-audio@0.12.0

## 0.11.4

### Patch Changes

- Updated dependencies [89f1d9d]
  - @adatechnology/game-audio@0.11.0

## 0.11.3

### Patch Changes

- Updated dependencies [baaa7d4]
  - @adatechnology/game-audio@0.10.0

## 0.11.2

### Patch Changes

- 6ed8da2: A look down in first person no longer shows the shirt as a blue ring around the camera: the upper body is cut, for the first-person camera only, at a plane 6 cm behind the eyes (what a real head hides from its own eyes: the tops of the shoulders, the collar, the back). The chest, the belly and the legs still show; shadows, mirrors and the third person keep the whole body.
- Updated dependencies [c4b8218]
- Updated dependencies [5ce9f7b]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-audio@0.9.4
  - @adatechnology/game-characters@0.2.16

## 0.11.1

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-characters@0.2.15
  - @adatechnology/game-audio@0.9.3

## 0.11.0

### Minor Changes

- 624ee79: A weapon in each hand, finished. The magazine change frees a hand as a person does: the other weapon is tucked in the belt (`rules.dualWield.stowSeconds`, 0.45 s), the free hand goes to the magazine well of the weapon being reloaded and back, the weapon is drawn again, then the same the other way round; neither weapon fires meanwhile. The contracts gain `HostTool.stowed`, the `stow` host event and `HandTargets.fingersL` (the left hand's index finger, as `fingers` is the right's); the first-person arms and the player's body curl each index finger by it (the body's right index now follows `fingers` too). Q (fire mode) and B (safety) act on the weapon of the hand that fired last, and X clears the stuck weapon (the last-fired one first).

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-characters@0.2.14
  - @adatechnology/game-audio@0.9.2

## 0.10.0

### Minor Changes

- 49b8d77: The first-person viewmodel, as shooters draw the weapon in the hands. `FIRST_PERSON_LAYER` and `ModuleHost.setViewmodelFov` (game-contracts) give a host a layer it draws over the world with the depth cleared and the lens of the tool. The test room draws it (its world camera leaves the layer out), takes first-person arms of its own (`firstPersonArms`: `createFirstPersonArms` of game-characters-three fits it) whose hands go to the tool's grips, and hides the body's arms from the eye (`setView(mode, camera, { arms: true })`). The weapons module puts the gun in the hands on the layer: held at the hip by kind (`VIEW_HOLD`: long gun, handgun, launcher, a tool in one hand carried point up), drawn through a lens per kind, brought to the eye by the right button (the sights on the line of the eye), with the sway behind the turn of the view and the bob of the step (`VIEW_MOTION`); the flash, the smoke, the casings and the tracer leave the muzzle as drawn (`toWorldLens`). The kick of a shot now comes back: 70 % of each kick returns within about a quarter of a second (`recoilReturn` of the room's player). Third person is unchanged: the body shoulders the gun.

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-characters@0.2.13
  - @adatechnology/game-audio@0.9.1

## 0.9.6

### Patch Changes

- Updated dependencies [9a44330]
- Updated dependencies [c8b0e40]
  - @adatechnology/game-audio@0.9.0
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-characters@0.2.12

## 0.9.5

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [63adb4c]
- Updated dependencies [78e76b0]
- Updated dependencies [33c09f1]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-audio@0.8.0
  - @adatechnology/game-characters@0.2.11

## 0.9.4

### Patch Changes

- Updated dependencies [2aae2ac]
  - @adatechnology/game-audio@0.7.0

## 0.9.3

### Patch Changes

- Updated dependencies [157b90d]
  - @adatechnology/game-render-three@0.2.0

## 0.9.2

### Patch Changes

- 8f07024: A blast pushes a body by its blast wave, not by a game coupling. `blast-impulse` reads the impulse of the wave (Kinney and Graham's side-on impulse, reflected on the body) from the charge in kg of TNT and the distance. `knockOf` takes the body's area and mass, so a hand grenade at 3 m moves a person a few tenths of a metre per second and a big charge close throws them. A body inside the lethal radius that the blast reaches falls where it stands, wounded, and lies longer. Cover that stops half the blast stops the fragments too. A body in reach is stunned, and the player's view sways while stunned.

  Each explosive of the arsenal gives its charge (`ExplosiveDef.tnt`: M67 0.24 kg, C4 0.76 kg, P13 1.5 kg, and so on). The charge travels on the detonation, the `explodes` spec, the destruction `explode` event and the host `explosion` event (`tnt`, `lethalRadius`). A blast without a charge takes one from its energy at the arsenal's scale. The horde keeps its own shove.

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-audio@0.6.1
  - @adatechnology/game-characters@0.2.10

## 0.9.1

### Patch Changes

- Updated dependencies [6b44b4e]
  - @adatechnology/game-audio@0.6.0

## 0.9.0

### Minor Changes

- The body falls the way the blast pushed it: on its back when it faced the blast, face down when the blast was behind it (`AvatarUpdate.fallForward`, `RoomAvatarState.fallForward`, `player.knockedForward`; `toRoomAvatar` passes it on). The first-person view lying face down looks at the ground; on the back, at the sky.

## 0.8.1

### Patch Changes

- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.
- 5ff4a45: The survivor and Bestiário builders are typed (no `@ts-nocheck`): `PersonSpec`, `PersonCharacter`, `BestSpec`, `BestPose` and the rigs are exported, `PersonBuilder.build` returns a `PersonCharacter` and `BestBuilder.build` a `THREE.Group`. A clothing entry without a colour now takes the top's material instead of none.
- Updated dependencies [4dce01e]
- Updated dependencies [fb6d690]
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [784a6b0]
- Updated dependencies [5d614c6]
- Updated dependencies [29782fc]
- Updated dependencies [106c0f5]
- Updated dependencies [9a151ad]
- Updated dependencies [4145cc9]
  - @adatechnology/game-audio@0.5.0
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-shapes-three@0.3.1
  - @adatechnology/game-characters@0.2.9

## 0.8.0

### Minor Changes

- ce94d04: New optional options that take content by option (spec 005, D1 and D7). Every call written before keeps working: the default is the content pack the adapter always used, it is deprecated, and it will be removed in the next major.

  - `game-characters-three`: `toRoomAvatar(avatar, { strikeClips, firstPersonClips })`; the defaults are `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` of `game-characters-people`. Recommended: spread `defaultCharacterClips()` of `@adatechnology/game-kit-defaults`.
  - `game-floorplan-three`: `furnitureSpec(THREE, type, { catalog })`; the default is `residentialItems`. Recommended: `defaultFurnitureCatalog()`.
  - `game-vehicles-three`: `createVehiclesThree(THREE, { kit, fleet })` and `createVehiclesTestModule({ fleet })` (`VehicleFleetContent`, `VehiclesTestFleet`); the default is the fleet of `game-vehicles-fleet`. Recommended: `defaultVehicleFleet()`.
  - `game-vegetation-three`: `createVegetationTestModule({ GameVegetationSpecies })` keeps its default `game-vegetation-species`; recommended `defaultVegetationSpecies()`.

  `game-props3d` is now a shared builder, not content (spec 005, D1): the layer rules let content, cores and adapters import it. Its deprecated `mergeByMaterial` re-export stays until the next major.

- 15046ce: Body sounds by action and by floor. `game-contracts` names them (`footstep_<surface>_<walk|run>` on 12 surfaces, `land_<surface>_<light|heavy>`, the swing and the hit of each blow, hurt, bite, grab, body fall) with `surfaceOfMaterial` and the `footfall` host event; `game-audio` answers every id with `BODY_FOLEY_BANK` (four takes each) and adds sound sets (`SoundBank.sets`: a take that never repeats, at ±4% of rate, through `retunePlan`) and `SoundRequest.delay`; `game-player` emits the ids (`sound.ids`, the team class stays in `sound.sound`), reads the floor (`world.surfaceAt`, `input.surface`) and steps on the host's footfalls (`input.footfall`); the player body says when a heel is down (`footfall()`); the test room sends the footfalls, plays the jump and the landing on the floor under the feet, the swing just before the contact and the hit with it.
- f613255: The body batch is a plain `Mesh` over an `InstancedBufferGeometry` instead of an `InstancedMesh`: the unused `instanceMatrix` is gone, so the body program takes 11 vertex attribute slots instead of 15 and has room for the identity attributes. `BodyBatch.mesh` is a `BodyBatchMesh` (`Mesh & { count }`); `count` mirrors the geometry's `instanceCount`. The pose, the colours and the golden attributes do not change; the program key does (no `USE_INSTANCING`), so a warm-up must register the batch's own material after this change.
- 41b9dd4: The horde draw cost (spec 005, D12). `createCrowdRenderer({ variety })` gets a level `budget` (bodies per mesh level, bodies on the ground included; a crowd packed near the camera pulls the level edges in, the nearest bodies draw first), an `adapt` loop that sizes it from the crowd's GPU time (`EXT_disjoint_timer_query_webgl2`, the frame time where there is none), `nearDepthPrepass` (the near level draws its depth first so the room's lights shade a pixel once) and `detailScale`/`gpuMs` read-outs. `createBodyBatch` and `createVariantBatches` take `depthPrepass` and return `batch.prepass`; add it to the scene next to `batch.mesh`. `game-render-three` gets `createFramePacer`, which holds the draw back while the GPU is a frame behind.
- 33f4fd8: Identity for the instanced body (option `identity`, default off): the `iD` attribute and `BODY_CHUNK_EXT` (after the game's chunk, which stays byte for byte) give each body a gait style (limp, drag, lurch, shamble), a stagger pose (index 8), the lean of a shove, a 16-colour trousers palette and wound splashes by region with freshness. `createBodyMaterial` takes `identity`, `accessory` and `distance` (a `customDistanceMaterial` for point-light shadows) and sets `customProgramCacheKey` only with them. Accessories (`KIT_ACCESSORIES`: cap, helmet, backpack, hood) are baked once from the kit's survivor builder in a unit frame and placed per variant by `iAcc` (`accessoryPlacement`). `packIdentity` and `unpackIdentity` hold the layout.

  Fix: `accessoryPlacement` reads the head (bone 1, eyes left out) and the torso (bone 0) of a baked body, which marks skin, hair and trousers as one own-colour material; it used to look for skin and found nothing, so every accessory sat unscaled at the feet. A body without a head or a torso gets a zero scale: the accessory is not drawn.

- dc95951: The impostor tier of the economy ladder (with `variety`, `impostor: false` turns it off): `bakeImpostorAtlas` draws each silhouette (one per crowd type, from the far mesh of its first variant) on the CPU at 8 views and 8 steps of the walk into an RGBA8 atlas of bone, material class, shade and coverage (plus a colour layer), both `NearestFilter`; `createImpostorBatch` draws every far body in one call, picking its cell by the view angle and the walk phase, tinted per instance (shirt, trousers palette, missing limbs hide their bones). `createBlobShadowBatch` is the blob shadow under bodies beyond the nearest level. The renderer sends the bodies that walk past 90 m to the impostor batch and keeps the others on the far mesh. The identity extension recolours the legs above the shoes with the trousers palette, as the atlas does.
- 5aba035: Segment clips in a texture (step 3 of the ladder, option `variety.segmentClips`, default off): `bakeSegmentClips` samples 14 clips at 30 Hz (a walk, a limp on each side, a drag, a lurch, a shamble and a stagger, each with the arms down and raised) from the maths of the shader's walk into 12 bones of 24 texels, `createSegmentClipUniforms` makes the RGBA32F `NearestFilter` texture, and a body material built with `segmentClips` walks the bodies flagged `clips` in `iD` from it: the clips of the agent's gait family blended by how far it has raised its arms, the amplitude scaled by its gait, the phase and the cadence its own. Shadow and distance materials read the same texture. The other poses stay on the shader's procedural pose.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 455522d: New `./testing` subpath on each package that ships a test area or bench (spec 005, D6): `import { createXTestModule } from '@adatechnology/game-<pkg>/testing'`. The test areas, benches and their texts moved behind it so the runtime entry does not carry them. Nothing is removed: every export that used to be on the package root is still there, `@deprecated`, and will be removed in the next major. The ESM build splits chunks (`splitting: true`), so the root and `./testing` share one copy of the module-level registries.

### Patch Changes

- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [455522d]
- Updated dependencies [7b77aa7]
- Updated dependencies [41b9dd4]
- Updated dependencies [cbb20a2]
- Updated dependencies [d97cf9f]
- Updated dependencies [05fbba9]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
- Updated dependencies [455522d]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-audio@0.4.0
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-characters@0.2.8
  - @adatechnology/game-render-three@0.1.0

## 0.7.2

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-audio@0.3.6
  - @adatechnology/game-characters@0.2.7

## 0.7.1

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0

## 0.7.0

### Minor Changes

- 9c4ec9f: `createPlayerAvatar` gains `eye(out?)`, the world position of the body's eyes (a socket under the head moved by the new `eyeOffset` option, default `[0, -0.068, 0]`, read at the end of `update()` before any `reach()`), the `eyeBob` option (how much of the walking bob reaches the eye, default 0.5) and `setView('first' | 'third', camera)`, which stops drawing the head and neck for that camera only. The rich rig now exposes `neck`.
- 28280ef: `PlayerAvatar.reach(targets, view?)` takes a `ReachView` (`{ camera, reachBend?, keepOutside? }`) for the body seen from its own eyes: `reachBend` (default `[1.35, 0.95]` rad, right then left) keeps the elbow bent where a hand is out of reach, the chest turn and shoulder-blade slide stopping where it still holds that bend, and `keepOutside` (`contact`, `margin` 0.005 m, `nearest` 0.12 m) pulls a hand back along the camera's forward to stay in front of a surface. Without `view` nothing changes.
- 9e0aa58: An item carried in first person no longer lifts the elbow above the shoulder: `HandTargets.elbows` (`view`, the default, or `body`) says where the elbows go, and the first-person arms keep the elbow in the view only for `view`; the room's carried items ask for `body`, so a tin in the hand has its forearm coming from below (elbow bend 103° instead of 57°). While C crouches, an item's second use (empty a tin) is on Shift+F instead of C, and the HUD says so. The items area lays an opening tool beside each sealed tin (a can opener next to the beans), within reach when the tin is picked up.
- 61bdbe1: First-person arms keep a visible elbow bend on a long gun: when a hand is out of reach the shoulder comes forward only until the elbow is bent by the new `FirstPersonRig.reachBend` (right 1.35 rad, left 0.95 rad by default), instead of until the arm is almost straight; `reachShift` goes from 0.35 to 0.42 m so the forend of a rifle stays in the support hand.
- fe1f40a: First person shows the elbows: holding a tool, each elbow is put a forearm from the wrist along the new `FirstPersonRig.elbowView` and kept inside the view (the trigger elbow out to the side; the support arm still rises from below the handguard), the shoulder behind it out of view. The first-person hand is now the Retratos do Vale hand the body wears (rounded palm, fingers of two joints, thumb) instead of boxes.
- aa75500: One body for both views. A `RoomAvatar` with `eye()` is drawn in first person too: the camera sits at the body's eyes (pulled back out of a wall), and the aim, shots and the hands' `reach` start from there in both views, so switching views moves no hand, foot or head. `setView` hides the head from the player's camera only. The separate first-person arms are gone from the room (`RoomAvatar.firstPerson` removed); `toRoomAvatar` makes them only when asked (`firstPerson`) and exposes `eye`/`setView`. A scripted `room.look` keeps its exact view until the player moves. A carried item rides the body's hand.
- 7051d83: Opening doors by hand: a tap of E on a door, lid or drawer of furniture or a vehicle (any part an `open_*` clip moves) opens or closes it. The player steps up to the handle, the hand takes the free edge and follows it in first and third person, the leaf swings at a speed set by its mass and stops at what is in its way, a door that swings into the player makes the player step back, and a locked leaf only rattles (`createDoorUse` in game-player, `room.useLeaf`/`lockLeaf`). New sounds for the latch, the hinge, the leaf meeting the frame and the rattle. House doors use the same hand and body through the new `ModuleHost.reachFor`.
- a2ce4c5: The body sits and lies too, not only the camera: `AvatarUpdate.seat` (`{ pose: 'sit' | 'lie', hip }`) folds the legs under hips at the seat height, the knee opening until the sole reaches the floor (a low seat sends the shins forward), with the hands on the thighs; `lie` lays the body face up with the pelvis there and the head behind. The test room passes the seat the player sits on (`RoomSeat.hips`) to the body, so sitting in first person shows in third person.
- 7ca2f8e: A screw cap is turned off by the other hand before the first bite or sip, in first and third person. `twistStroke` (game-contracts) is the hand turning a part round in strokes, for any cap, tap or knob; `ModuleItemSeal.openUse` and `turn` let a module open its seal with a use; the `unscrew` use (game-fluids) turns during its `turn` keys and opens at its `open` key; `turnItem` (game-items-three) turns and lifts the cap a model marks with `asLid`; the body takes the other hand's grip from `AvatarItemUsePose.gripL`.
- f8c2b21: Third person draws the weapon on the body at its real size: new optional `ModuleHost.holdFrame()` (the pocket of the right shoulder turned to the aim; null in first person), which the test room lends from the avatar's new `shoulder(side)`. The weapons viewmodel puts a long gun's stock in the pocket (a launcher slides back until its grip is in reach), a handgun or a one-hand tool at a ready grip, and caps the support hand's span at 0.5 m. Looking up or down no longer drives the arms into the body.

### Patch Changes

- 7dc60fa: With a body that has `eye()`, crouching, bending over a low piece to push it and sitting no longer lower the player's own eye: the camera follows only the body's eye and the pose decides the rest (crouched about 1.3 m instead of 1.15 m). A room without a body keeps the old eye math. The shot leaves the body's eye in both views.
- 53babb5: A scenario of the test room does the same whatever ran before it: the reset before each scenario puts every random stream, seed counter and clock back to its start.

  - `game-destruction-three`: `DestructionRenderer.reset()` (`clear` plus the renderer's random stream, the one that scatters the shove points of a blast, the fragments' stream and the clocks back to their seed and 0). Before, a blast after other scenarios pushed the loose items from other points, and the grenade's camp table could end up moving towards the blast.
  - `game-contracts`: `ModuleHost.onReset`, for a module to put its own streams, seed counters and clocks back when the host returns to its seeded start.
  - `game-test-room`: the reset before each scenario calls `renderer.reset()` and the modules' `onReset`.
  - `game-characters-three`: the test module's random stream, body seeds and animation clock start again on `onReset`.
  - `game-terrain`: clearing the marks starts their numbering again.

- 3642202: The weapon in the hands is the body's own, at its real size, in first and third person: no first-person scale-down and no offset in front of the camera. `holdFrame` (the pocket of the right shoulder) now answers in both views, and a host with no body gets the same pocket under the camera's eye. A gun with no stock slides forward so its grip is never behind the eye, a short two-hand gun is held at mid-chest, the grips of both hands stay above the bottom of the view (`HAND_IN_VIEW`, up to 0.3 m) and the weapon comes back from a wall (`WALL_PULL`, up to 1.2 m). The generic props ride the body too. The player's body no longer stops the weapon's contact and laser rays. The support arm's elbow tucks under the gun, so the forearm meets the handguard at 47 to 51 degrees off the aim.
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
  - @adatechnology/game-audio@0.3.5
  - @adatechnology/game-characters@0.2.6

## 0.6.0

### Minor Changes

- f44dbbc: Third person: the body's hands go to the grip and the forend of the tool in hand. Shoulder, elbow and wrist bend inside the human range (the elbow never locks), the chest turns and the shoulder blade slides toward a far support hand. New `PlayerAvatar.reach(targets)` and optional `RoomAvatar.reach`, called by the room every frame in third person.

## 0.5.1

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-audio@0.3.4
  - @adatechnology/game-characters@0.2.5
  - @adatechnology/game-characters-people@0.4.1

## 0.5.0

### Minor Changes

- e5ac121: Pushing furniture: holding the interaction button against a piece fills a ring by its mass, then the player walks with it, slower with the load; `world.sweepBox` tests the volume of the piece before each step, an obstacle or too much mass locks it and the player strains; poses in first and third person, and a drag sound by material.
- a2b0bb3: Third-person punches redone from boxing technique: jab, cross, hook and uppercut move the whole body (guard, hip and shoulder turn, full extension, front knee) from and back to a new looping `fight_guard` clip; `toRoomAvatar` holds that guard between punches (`guardClip`, `guardHold`, `punchBlend`), and a `grip` event closes the fists on a clip with no impact.

### Patch Changes

- ae81390: Crouching in the test room. A tap of C stays crouched until the next tap and a longer press crouches while held; before, a tap only dipped the view for a moment. A crouched body keeps its legs bent under a punch and the fighting guard, which used to stand it up while the camera stayed low; only a kick takes the legs.
- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- 8aa480b: A punch combo as an ability. `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` gain `jab`, `hook` and `uppercut` (written for the right hand, the left plays the mirror), and `PUNCH_COMBO` (`StrikeCombo`) chains jab (left), cross (right), hook (left), uppercut (right). The test room takes it as `strikeCombo`: while it is on (N, its button, `setStrikeCombo`, `strikeComboOn`) each punch is the next step and a pause longer than `reset` starts over; off, the punch is the usual one. The player body closes the hands for any clip whose impact is a punch.
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [a2b0bb3]
- Updated dependencies [8aa480b]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-audio@0.3.3
  - @adatechnology/game-characters-people@0.4.0
  - @adatechnology/game-characters@0.2.4

## 0.4.2

### Patch Changes

- 454e821: Punches alternate hands and the third-person punch reads as one. The room throws `hand`/`fists` punches right, left, right (`punchHand`: `alternate` default, `left`, `right`; `punchTools`) and logs the hand; `strike(clip, { hand: 'left' })` plays the mirror of the clip on the body and the left fist on the first-person arms (`arms.play(clip, { hand: 'left' })`). On the body, `punch_right` and `front_kick` now move the same arm and leg the first-person view shows (they moved the other side), the punch aims at the centre with the guard up, and the joints follow a clip that does not loop 5 times faster (`clipCascade`), so the arm reaches the shoulder by the impact instead of lagging halfway.
- Updated dependencies [da5261d]
- Updated dependencies [454e821]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-characters-people@0.3.3
  - @adatechnology/game-audio@0.3.2
  - @adatechnology/game-characters@0.2.3

## 0.4.1

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-audio@0.3.1
  - @adatechnology/game-characters@0.2.2
  - @adatechnology/game-characters-people@0.3.2

## 0.4.0

### Minor Changes

- df42f4b: The test areas use the pieces of the kit instead of boxes: the weapons counters are the buffet of the furniture catalogue, the shelves and the finds table of the items area are a workbench and a meeting table of the catalogue, the 1.80 m reference is a person the host gives (`person` of `createItemsTestModule`; `personSpecOf` of `game-characters-three` is exported for it), and the probe of the sound bench is what the host gives (`probe` of `createAudioTestModule`, a portable radio of the goods catalogue in the kit's room). Without `person` or `probe` the area draws none.

### Patch Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.
- Updated dependencies [df42f4b]
- Updated dependencies [df42f4b]
  - @adatechnology/game-audio@0.3.0
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-characters@0.2.1
  - @adatechnology/game-characters-people@0.3.1

## 0.3.1

### Patch Changes

- 692c098: Test room: C crouches (`crouch.keys` option) without also firing the held item's second use, Ctrl/Alt+key stay in the game while playing, closing the page asks first, and a "Full screen" button keeps the whole keyboard (Ctrl+W included). Player avatar: crouch pose and arm carrying angle. Destruction: leaks follow the moved object and hole decals sit on dented skins.
  - @adatechnology/game-characters@0.2.0

## 0.3.0

### Minor Changes

- 6546677: The avatar area drops the four disabled "pending" entries (Soco, Empurrão, Chute, Tiro) and offers a button per registered clip, so passing `ATTACK_CLIPS` as `clips` gives the strikes. New option `clipLocales` for the phase texts, and a clip's `impact` event is logged as its own `impact` JSON line. `AvatarAreaText` loses `pending` and `pendingHint`.
- 4e90488: The player's body in the test room: `toRoomAvatar(avatar)` fits `createPlayerAvatar` to the room's `setAvatar`, and `createAvatarTestModule` (`AVATAR_AREA_ID` `avatar_area`) brings the bench buttons for the 1st/3rd person view, crouch, fall, armed and the pose clips (grab, bite), disabled entries for the animations pending from the Elenco team, metrics and a JSON line in the log per action.
- 8feb42f: An explosion shoves what is around it. `blastShove` (game-contracts) is the one rule, `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2`, with every number in `BlastShoveOptions` (the room's `blastShove` option, lent to modules as `ModuleHost.blastShove`). The destruction renderer uses it for its pieces and, with `shoveable`/`onLoosened`, makes a heavy object that is not fixed a piece when a blast reaches it. The test room marks heavy, free items that way, and wraps an item whose builder scales the root so that its spec, box and mass are in metres (a can of beans was 0.7 m and 460 kg). The characters test area pushes its people and knocks them down. The explosives area has scenarios that measure the push of a P13 shot and a thrown M67.
- 574f847: `createFirstPersonArms` (sleeves, hands that close on a grip, a two-bone IK to the hand targets, stances, clips for punch, shove and kick with the right leg) and `toRoomAvatar` gives the room the arms and `strike` by default (`firstPerson: false` to disable). `PlayerAvatar` exposes `colors` and `three`.
- 6889db1: The hands work the parts a reload clip moves (`data/hand-work.json`: slide rack or thumb release on a pistol, charging handle on ARs and AKs after an empty reload, bolt handle, loading port, crane, belt cover), following the clip's own timeline; `ToolClipPlayer.running` exposes the clip time. The right index finger rests along the frame, goes to the trigger after a shot and pulls with the trigger part (`HandTargets.fingers.index`).
- 15c5da6: The kick alternates legs (`kickLeg`: `alternate` default, `left`, `right`). `mirrorPoseClip` mirrors a pose clip (legs and arms swap, sideways channels flip, events and times stay); the first-person arms play a kick with `play(clip, { leg: 'left' })`; the room logs the leg in the strike entry.
- 4ecaa9f: Keyframed pose clips and the player's body. `game-characters`: `PoseClip`, `samplePoseClip` (the Bestiário `sample`), `clipEventsBetween`, `createPoseClipRegistry` and the two
  "grab and bite" clips (`POSE_CLIPS`, texts in `pt-BR` and `en`). `game-characters-three`: `createPlayerAvatar`, the team game's player body (rich human, default spec as data) that
  walks with the gait tied to ground speed, crouches, goes down, plays pose clips over the gait (upper or full body, with blend and events) and has a hand socket for weapons.
- a185888: Strikes stop at contact: the update state of the first-person arms takes an optional `contact(origin, direction, maxDistance)` (distance to the first surface or null) that the room answers with its raycast, leaving out the player, the held item and the viewmodel. The hands and the kick foot stay a few millimetres in front of the surface along the camera forward, so the elbow bends instead of the hand entering the mesh.

### Patch Changes

- fcd0be6: The weapon models, the animals and the characters draw their geometry with game-shapes (`shapeGeometries(host)`), with the same bytes as before (exact goldens of 367, 27 and 281 cases). game-weapons-three no longer depends on game-props3d. The IIFE builds of game-props3d, game-interactables-three and game-weapons-three bundle game-shapes. `shapeGeometries` of a namespace it made gives it back.
- Updated dependencies [6546677]
- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [95691ff]
- Updated dependencies [95691ff]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [15c5da6]
- Updated dependencies [1b1d611]
- Updated dependencies [d610199]
- Updated dependencies [9b27571]
- Updated dependencies [4ecaa9f]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [024d0e8]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [fcd0be6]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-characters-people@0.3.0
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-characters@0.2.0
  - @adatechnology/game-shapes-three@0.1.1
  - @adatechnology/game-audio@0.2.1

## 0.2.1

### Patch Changes

- Updated dependencies [b6e8131]
  - @adatechnology/game-characters@0.1.6

## 0.2.0

### Minor Changes

- cca7380: The `body` events reach the running film of the liquids (T5.3e). `createFluidsBridge` takes a `film` sink (the `splat` of `createFilmBridge`): a `wound` throws 3 drops of blood, a `severed`, `destroyed` or `split` segment throws 4, 7 or 10 (options `spray`, `burstDrops`), thrown along the way out, in the colours of the body's `BloodLook` (`WoundBody.blood`). `bloodLookOfAge(age)` reads `ages.json` (fresh and dry colours, `blood` as the amount; ages thinner than 0.3 bleed `old_blood`), and the characters area takes `film` and `bloodOf(age)`. The test room exposes the film bridge as `room.film`.
- a41fcb7: The voices and the animal calls on `game-audio` (T6.1g). `game-characters-three` gets the sound bank of the bodies, 16 recipes whose traces equal the team code (the game's `grito` and `voz`, the art scene's `voice` behind groan, scream and leap, plus inhale, grab, bite, hurt, flesh, sever and gore), the table of the voices of the 13 undead types (`UNDEAD_VOICES`) and `createCharacterSound(host.audio)` (voices by moment, `body` events, what the player hears, the screamer's wind-up). `game-animals-three` gets the four calls of the game's `bichoSom` and `createAnimalSound` with the page's cooldowns. Both test areas play on the room's engine (new actions `voice`, `special_call` and `call`). `game-audio` exports the art scene's primitives (`sceneNoise`, `sceneTone`, `sceneVoice`, `sceneRecipe`); `game-destruction-three` uses them instead of its own copy (same recipes).

### Patch Changes

- Updated dependencies [a41fcb7]
- Updated dependencies [f49e466]
  - @adatechnology/game-audio@0.2.0
  - @adatechnology/game-contracts@0.13.0
  - @adatechnology/game-characters@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0
  - @adatechnology/game-characters@0.1.4

## 0.1.3

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0
  - @adatechnology/game-characters@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0
  - @adatechnology/game-characters@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
  - @adatechnology/game-characters@0.1.1

## 0.1.0

### Minor Changes

- ac61bb5: Novo pacote `@adatechnology/game-characters-three` (fase 4): caminho instanciado do corpo da multidão — geometria `buildInstancedBody` (16/10/5), trecho de shader `BODY_CHUNK` igual ao do jogo, material, `createBodyBatch`, `bakeBody`/`bakeVariants` (regra ZVAR) e `createFlyingLimbs`. O three entra pelo host.
- 50eee43: Caminho rico do `game-characters-three` (spec 001, T4.1h, T4.1i e T4.4a): `createBestBuilder` (Bestiário v17, porte literal conferido por 780 cenas gravadas), `createPersonBuilder` (sobreviventes com 62 acessórios, chapéus, rosto e mãos), `createRigAnimator` (andar, cascata, pose), `createWounds` (corte, osso quebrado que balança, membro que voa, estouro, decalques), `findEyes`, `createFluidsBridge` e o módulo de teste `createCharactersTestModule` com `registerBodyMaterial` (`?area=characters`).

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [d8177f4]
- Updated dependencies [038d6f1]
- Updated dependencies [5e64ab9]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0
  - @adatechnology/game-characters@0.1.0
