# @adatechnology/game-destruction

## 0.47.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.47.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.47.0

### Minor Changes

- 7c85a59: Pistolas nas mãos do manequim, com o estande de tiro (`examples/characters-test-area`, `sala-tiro.html`).

  - **Contrato de pistola** (`HANDGUNS`, `handgunOf`; regra §20): cão, gatilho, trava, desarmador, seletor, tamanho, armação e fonte de cada arma curta. Um teste do CI reprova pistola sem contrato completo.
  - **Pistola no corpo** (`createBodyGuns`): pegada com uma mão, com as duas em volta ou com a de apoio por baixo; destro e canhoto; uma pistola em cada mão e uma terceira no coldre; cada uma com coldre e carregadores próprios na cintura, coxa, peito ou tornozelo; recarga, ferrolho, conferir câmara, pane, trava, cão, inspeção e acessórios com animação, som e peso da arma. Ajoelhado e deitado também.
  - **Escudo balístico** (`SHIELDS`, `createBodyShields`): polo de policarbonato e aramida que para tiro e estilhaço por material, com cinta de antebraço, bandoleira e golpe; junto com a pistola na outra mão. Materiais novos `aramid` e `polycarbonate`.
  - **Desarme** (`createSeizing`, `knockOutcome`): o NPC agarra a arma, ou a derruba com um golpe, e o jogador puxa de volta ou pega do chão.
  - **Recarga**: a arma vazia só estala; quem recarrega é o jogador. Com bala na câmara o carregador novo deixa capacidade + 1.
  - As Taurus de mão e a submetralhadora SMT9 e o fuzil T4 (com o civil) saem do menu (`offMenu`) e continuam no catálogo por id.
  - **Travadas**: `skeleton.sharedSequence` compila cada clipe uma vez para os corpos de mesmas medidas; `writeClipLegs`/`readClipLegs` e `writeGrips`/`readGrips` levam na página as pernas e as pegadas resolvidas no build. O primeiro passo de lado parava a cena por até meio segundo.
  - **O que cai da arma fica onde caiu**: carregador, cápsulas, munição e recarregador do revólver são corpos da física do mundo (`createBodyGuns(...).create({ loose })`); antes andavam com o jogador.
  - **Arremesso**: as próximas granadas continuam vindo à mão sozinhas; só a arma de fogo espera o R.
  - **Bloqueio do duelo**: o punho da luva que bloqueia tem limite próprio de desvio, menor que o da pegada da pistola.
  - **Guarda alta e baixa** (`MannequinGunner.guard`): cano para cima à frente do peito ou para o chão à frente; andando, as duas mãos na arma; correndo, ela sai da mira sozinha e a mão de apoio balança com a corrida. O disparo traz a arma à mira.
  - **O jogador desarma quem lhe aponta uma pistola** (`createRetaker`): agarra pelo cano e arranca (`Seizing.pull`), ou derruba com um soco.
  - **Travas como as reais**: `safesOnlyCocked` e `locksSlide` no contrato (1911, CZ 75), `tool.refuses` diz por que a ação não sai, e a marca vermelha (`parts.fireMark`) some com a trava ligada.
  - A patrulha da PM leva Glock 17 na cintura ou SIG Sauer P320 no lugar das Taurus (PT100 e SMT9); a escolta tática e o policial rodoviário levam Colt M4A1 no lugar do T4.

- 22f8efd: O poste de concreto da rede é um tubo centrifugado oco, não uma caixa maciça.

  - `game-urban`: o perfil do mastro era só um rótulo (`concrete_double_t`); todo mastro de concreto era um cilindro maciço de 4 lados, desenhado como prisma quadrado e posto no mundo como caixa. Agora o poste de concreto da rede (`concrete_distribution_double`, `riser_pole` e o poste da rua `DISTRIBUTION`) é `concrete_circular`: redondo, cônico (20 mm/m), 190 mm no topo (Neoenergia DIS-ETE-011 rev. 06, Tabela 2, C-19 de 600 daN), oco com a base aberta (4.2.2.3) e parede `SPUN_POLE_WALL` de 50 mm (escolha de desenho: o mínimo que guarda a gaiola com 15 mm de cobrimento dos dois lados, 4.3.5.1; nem a especificação nem as fichas achadas dão a parede). `isCastTube` diz qual peça é tubo; `castInStretches` marca os trechos (`stretchOf`) e não os assenta de novo.
  - `game-destruction`: um cilindro com `thickness` abaixo do raio é um membro tubo (`ringSectionOf`): os blocos são só os da parede, as barras ficam no meio da parede (`rebarBars` com o anel) e o estribo é circular, a seção que resiste é o anel, um tiro fura a parede, atravessa o oco e atinge a parede de trás por dentro, e um raio que passa por uma brecha encontra a parede do outro lado, não o ar do oco.
  - `game-shapes`: exporta `latheBoxes` (o anel de caixas de um torno oco).
  - `game-shapes-three`: `tubeGeometry` monta o tubo (face de fora, face do oco, anéis das pontas) inteiro ou com células da parede arrancadas (`TubeGaps`): cada célula fica aberta até o oco e a parede quebrada fecha os lados da brecha onde ainda há parede; `userData.tube` guarda de onde o tubo foi montado.
  - `game-destruction-three`: o bloco que um tiro ou uma carga arranca da parede de um tubo (`isTubeGeometry`) abre a célula dela no desenho (`holeTubeMesh`: o tubo é montado de novo com a brecha, o oco aparece por ela) e tira a altura da brecha da caixa de colisão daquele lado; antes o renderizador pintava uma mancha na face, que escondia o oco.
  - `game-urban-three`: o mastro é desenhado como tubo (`mastTubeGeometry`, que agora é o `tubeGeometry` do game-shapes-three, nas três vias: instâncias da rua, peças modulares e o objeto do poste) e colide pelo anel da parede (`mastTubeSolids`), sem caixa no oco.

### Patch Changes

- 51d3001: Concreto armado quebra por uma face irregular: o membro moldado cortado (pilar, viga, poste centrifugado) perde, junto com a faixa do corte, parte dos blocos das faixas vizinhas (`breakRagged`, `CUT_RAGGED`), com os vergalhões expostos atravessando a brecha. No tubo (poste oco), o tiro deixa a cratera do cobrimento lascado em volta do furo na entrada e uma escama maior na saída (`TubeGaps.spalls`).
- 0d2ec08: Uma estaca ou broca (peça de fundação ao menos 2 vezes mais alta que larga) é julgada pelo solo que sobra ao redor do seu comprimento, não pelo solo sob a ponta: uma cratera que deixa só 10 cm da broca no chão derruba o muro mesmo sem passar da ponta. Segura enquanto `(restante / comprimento)^3 >= 1 / pileSafety` (momento último de estaca curta rígida ∝ L³, Broms 1964; fator global 2 da NBR 6122, que a tabela das brocas do lote não substitui por outro). Antes, o muro do lote ficava de pé ou caía conforme a ponta da broca passasse ou não da cratera.
- a3c6215: O cobrimento de um bloco que um tiro arranca de um membro armado (pilar, poste, viga) sai da seção da faixa, não só as crateras dentro dele (`wearMember`): o concreto fora dos estribos (`REBAR_COVER` de cada face) que lascou não carrega nada; o núcleo confinado pelos estribos só vai com o corte da faixa. Toda faixa que o bloco leva além do corte (`MEMBER_CUT_LOSS`) é cortada na hora, a do tiro ou a vizinha (`cutBand`).
- 9120d6c: O topo de um poste, pilar ou viga cortado por uma carga cai para o lado em que a carga está, em volta do eixo, e não só ao longo do eixo mais fino da seção.

  - Causa: `awayFromCharge` (`world.ts`) dava a direção da onda só pelo eixo fino da peça (`axis[p.thin] = ±1`), certo para parede (uma face) e errado para peça de seção quadrada. A dobra do corte (`leanToward`) herdava essa direção: com a carga em +x ou em +z o poste do kit dobrava sempre para +z, e com a carga em −x, para o sinal do z da carga.
  - Correção: para um elemento (`isMember`) a direção é a horizontal do eixo até a carga; parede e painel ficam como estavam. Teste `pole-lean-toward-charge.test.ts` (quatro faces e diagonal) reprova no código antigo.

- fc84838: O furo do mundo (`Hole`) diz o calibre do projétil e até onde ele entrou (`caliber`, `penetration`: o caminho quando atravessa; senão a regra que o parou, linear ou NDRC modificado). No tubo, a cratera de entrada esmaga no meio um túnel da largura do calibre até a profundidade da penetração (NDRC: cratera e depois túnel), e a escama de saída é o tronco de cone do tampão de cisalhamento (lado reto do túnel à borda), escolhida por `TubeCrater.exit` e não pela face. As chaves das lascas cobrem uma parede de qualquer espessura.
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

## 0.46.1

### Patch Changes

- 3553933: O topo de um poste de concreto cortado não fica mais em pé sobre a gaiola quando as barras não aguentam.

  - A rótula sobre o corte (`barsMoment`) passa a ser o momento plástico das barras que sobraram com o peso que estava sobre o corte: cada barra vai do escoamento tracionada até o que segura comprimida (flambagem sobre o trecho dela sem concreto em volta, Euler com pontas presas, K = 0,5, e a parábola de Johnson abaixo da esbeltez limite) e gira pela distância dela ao eixo na direção do tombo; as forças somam o peso (C − T = W), que vai primeiro para as barras que menos giram (as do eixo). Se a gaiola inteira oscila sob o peso (K = 1, somada) ou não carrega o peso, o momento é 0. A seção intacta cortada a tiro dá 11,8 kN·m (antes 17,9: as barras do eixo contavam com o braço cheio).
  - Uma carga corta as barras de uma peça armada para as quais tem explosivo: em contato pelo FM 5-250 (aço doce, P = 3/8 A libras de TNT, 21 g para uma barra de 10 mm); mais longe, aproximação do jogo, na razão do cubo da distância. Os 0,76 kg do C4 cortam as barras a até 16 cm dele, as da face; a granada de 40 mm (45 g) chega a 2,5 cm e não corta nenhuma, como antes.

## 0.46.0

### Minor Changes

- c1a17be: Postes de concreto armado sob tiro, explosão e batida: lascam, mostram o vergalhão, perdem seção e caem com o que carregam.

  - `game-urban`: o mastro de concreto é armado (`riser_mast` ganha a gaiola) e moldado em trechos que são peças estruturais (`castInStretches`, `CAST_STRETCH_SIDES`, NBR 6118 22.4); o mastro de quatro lados colide como caixa quadrada, onde está desenhado; os vãos dos fios se prendem ao trecho da altura deles (`partHolding`).
  - `game-destruction`: o bloco de uma peça moldada mais rasa que ela (`units.size[2]`) é uma camada (`unitGrid(..., depth)`): o tiro arranca o cobrimento e segue para o bloco de trás, nunca abre um túnel de face a face; o tiro procura o bloco onde entrou um pouco para dentro da face (o arredondamento perdia os blocos dos pilares de 15 cm); uma peça moldada em blocos quebrada por um golpe não fica de pé como gaiola nua: o que estava em cima apoia nos vergalhões e cai para o lado do golpe.
  - `game-urban-three`: desenha os trechos do mastro e prende os vãos ao trecho certo.

### Patch Changes

- 27b8380: Marcas de tiro (bugs-rua R34, R35). game-destruction: a cratera da face nua diz a face em que está (`normal` do `spall` de camada -1) e tem o tamanho da cratera que o tiro abre numa unidade (`craterAcross`: 6 cm pistola, 10 cm fuzil), não 22 cm. game-destruction-three: cratera e lasca de reboco irregulares (contornos compartilhados `crater-look.ts`, girados, esticados e dimensionados pelo tiro, nada criado por tiro em face plana), com a borda de material novo e o fundo escuro; o furo em alvenaria e concreto é irregular; a cratera no concreto ou tijolo sob o reboco que a casa desenha também é desenhada; marca sem face desenhada perto não é desenhada (nada no ar ao lado da peça); a mancha perto da borda encolhe até ficar na face; `reseatMarks` leva para o tijolo as marcas do reboco que caiu, ou as tira quando nada fica atrás. game-floorplan-three: o recorte da casa chama `reseatMarks` depois de pintar o recorte.
- Updated dependencies [27b8380]
  - @adatechnology/game-contracts@0.62.1

## 0.45.0

### Minor Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- e0c0444: A part can declare the supports it needs (`JointSpec.required`, `SupportEdge.required`): it stands only while, for each key on its supports, at least one of them still carries it. A needed support bears by contact: it carries while both parts stand, its joint torn or not. The load path rule (`solveSupports`), the destruction world and the sizing of the structure read it the same way. The rafters of a gable roof need their foot (the wall plate) and their head (the ridge), so cutting the wall under one side drops that side instead of leaving its rafters hanging from the ridge.

### Patch Changes

- 3504524: A member cut through gives only where nothing is left under it. A wall plate shot through at its end used to let go of every rafter and the ceiling slab along its whole length (each joint to what stood above the plate opened at the cut). Now each side of the cut that still rests on something under it (the plate on its wall, a pillar on its footing) keeps carrying what stands on that side; a pillar cut under its top still lets go of what stood on its top.
- 0ade197: Um pedaço de parede de blocos cortado do resto, levando a própria fiada ancorada, se solta nas juntas de argamassa quando cai, em vez de ficar uma placa inteira no chão.
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-load-path@0.2.0

## 0.44.3

### Patch Changes

- a4318d1: A casing of sheet metal that breaks (steel, aluminium or copper wall thinner than the part's shortest side, drawn as a solid box: a camp stove's tray, a gas bottle) now tears into scraps one wall thick, which the renderer draws as bent sheet, instead of solid slabs as deep as the box; a solid piece of the same metal still snaps in lumps.
- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.44.2

### Patch Changes

- bd2c8e5: Yard and house masonry, sheet and tabletop destruction: a thin steel sheet is torn by a round or a blast by the span it really has (a stove's sheet parts no longer need a whole metre of work); a thin lining bonded flat on solid masonry bears on its backing instead of flexing as a free plate; a close blast opens the mortar beds of the bricks it reaches by the beds' own tensile strength, so a grill or hearth breaks where it is struck, not all at once; only multi-unit vertical masonry walls carry `units` (single bricks, linings and horizontal slabs break whole) and stone has its own density; `cutPlateMesh` cuts only thin plates (a block or brick chips as masonry); the camping table top is `mdf`, not a metal sheet.

## 0.44.1

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.44.0

### Minor Changes

- 81fa24d: Um furo em material que rasga (`fracture: 'tear'`) sem capa que rasga desenha o rasgo de borda desfiada da capa, do raio que a bala rasga (`TEAR_CALIBERS`, agora exportado), com o que está atrás do pano aparecendo dentro, e o furo da bala por cima: a capa do braço, o tampo da almofada e o lençol do colchão mostram o tiro como a capa da espuma já mostrava.

### Patch Changes

- fad33c8: A blunt blow wears the joints of the part it lands on by how far they are from where it lands: whole within a joint's contact region, half 0.5 m past it, falling as the square beyond (`BLUNT_JOINT_FALLOFF`). It wore every joint of the part by the same share, so a sawn branch knocking a trunk 2.4 m up took the crown 6 m up and every other branch off with it.
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.43.0

### Minor Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0

## 0.42.0

### Minor Changes

- 862a5e3: A fumaça, a poeira e o vapor batem no proxy do veículo, não na superfície desenhada. O proxy (`DestructibleImpl.proxy`, `vehicleProxy`, `MAX_PROXY_BOXES`) são até 12 caixas no referencial do `describe()`, medidas quando o veículo é montado e recolocadas quando ele vira ou afunda no referencial (capotagem, roda perdida, explosão): a carroceria cortada no começo e no fim da cabine e a cada 2 m, cada pedaço a caixa dos vértices desenhados nele, e as rodas de um lado que ficam perto uma caixa só. O raio do mundo ganha `RaycastOptions.bodies` (`'drawn'`, o padrão; `'proxy'`; `'none'`) e `RayHitInto.proxy`; `worldAirSolids` passa a ser exportado e usa `'proxy'`. Cada passo do ar diz se encontra os corpos que o host move (`ConfineMove.bodies`): partícula de vida curta ou pequena (`meetsBodies`, `BODIES_MIN_LIFE` 1 s, `BODIES_MIN_SIZE` 6 cm: as línguas do fogo, a cinza, o rastro de uma lasca, a lasca fina) passa pelo veículo e só bate no chão e no que está parado; `ConfineMove.bodies` ausente vale `true`. Um corpo sem proxy (`proxy()` devolve `undefined`) continua respondendo pela superfície desenhada. Para o jogador: a fumaça não escapa mais pelos furos de bala da lataria, e um puff pode parar um pouco fora do painel. A fumaça dentro da cabine sai pelo vidro fechado quando o host não acompanha o espaço da cabine (`trackCabinEnclosure`); a área de veículos da sala acompanha.

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.41.1

### Patch Changes

- 6be39d9: O raio de um corpo hospedado (o carro) testa só as peças cuja caixa ele cruza. A fumaça de um carro em chamas, dentro da caixa do carro inteiro, testava todas as peças dele: cerca de 49 mil testes de peça por quadro no pico da explosão do carro na sala. As respostas são as mesmas da varredura de todas as peças.

## 0.41.0

### Minor Changes

- 6f3726b: Explodir o carro não refaz mais a forma das peças que só se mexeram. Uma peça de veículo cujas malhas mudaram todas de pose do mesmo jeito (a carroceria balançada pela explosão, a roda na mola, o para-choque solto) devolve os mesmos triângulos com o lugar onde estão agora (`DrawnCollider.mesh.frame`). O mundo da destruição passa isso adiante sem andar vértice por vértice (`HostedMesh.frame`). O motor só move o corpo estático (`setPose`), em vez de montar outra forma de malha (`Shape.Create`). Uma peça amassada, que se separou ou cujo carro monta cascos continua sendo refeita.

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.40.2

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.40.1

### Patch Changes

- 5111b68: A fumaça de um carro em chamas não trava mais o quadro: os passos de fumaça de um quadro (fumaça das explosões, sprites e a do Workshop, a do fogo) são uma passada só (`SurfaceRay.pass`), e o veículo atualiza a árvore uma vez por passada, arquiva as malhas numa grade de mundo e lê os triângulos de uma malha grande por grupos de blocos. Mesmos acertos de antes, raio a raio. Um raio de uma passada (as sondas da fumaça, que vão até o tamanho do sopro) usa a grade do próprio mundo da destruição em vez do raio gordo do Jolt (`setRayBroadPhase`), como já faziam os passos curtos.
- Updated dependencies [5111b68]
  - @adatechnology/game-contracts@0.54.2

## 0.40.0

### Minor Changes

- f9a1938: A carga perto da laje rasga a malha e a luz cai. `game-destruction`: a abertura que uma explosão faz numa peça armada rasga o aço tanto quanto a carga
  estava perto (`PartState.torn`, de quase todo o furo encostada a nada fora do alcance de corte), as barras rasgadas saem cortadas com a ponta torta
  (`tearBarsByDisc`), e o que está preso à peça por uma junta que não carrega (uma luminária sob a laje) solta quando o furo tirou o que o segurava: o aço
  rasgado acima dele, ou o furo inteiro numa peça sem aço. `game-floorplan-three`: cada ponto de luz (o soquete da instalação e a luminária do cômodo) é uma
  peça da casa, presa ao que está acima dela (`holdOn: 'ceiling'`: a laje ou o painel dela, a viga ou o telhado; a arandela na parede).

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.39.0

### Minor Changes

- 8d2de71: Granada no telhado abre um buraco do tamanho do alcance dela, não uma faixa de 4,4 m, e a madeira que sobra não fica pendurada numa parede distante.

  - game-floorplan-structure: as telhas de cada vão entre tesouras são assentadas em faixas de até `ROOF_PATCH` (0,6 m) subindo o caimento, cada uma do vão inteiro e apoiada nas duas tesouras dele (`roof_<lado>_<vão>_<faixa>`); o peso por metro quadrado é o mesmo.
  - game-destruction: a explosão só afrouxa, numa peça mais comprida que o trecho que ela quebra (`2 × BREACH_BLAST_REACH × ∛kJ`), as juntas dentro desse trecho, não as pontas da peça (a peça curta, como uma almofada, continua saindo inteira): uma granada no meio de um caibro não solta mais os parafusos dele no frechal e na cumeeira (nem as telhas a metros dali), e o vão inteiro não cai.
  - game-floorplan-three: cada trecho da madeira do telhado é pregado no que ele apoia (`RoofTimberPiece.rests`, `RESTS_ON`: ripa nos caibros, caibro nas terças, terça nos pontaletes) em vez de num muro a até 3 m; só o frechal procura a parede embaixo (0,3 m). `PieceHold.restsOn` serve a qualquer peça que se apoie em outras.

## 0.38.3

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.38.2

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.38.1

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.38.0

### Minor Changes

- e3e0eab: MDF and plywood say how stiff they are (`MaterialDef.elastic`: MDF 3.0 GPa and 0.8 GPa in shear, EN 12369-1; plywood 6.96 GPa, Wood Handbook table 12-1, and 0.44 GPa in shear, EN 12369-2), so wardrobes, dressers, bookcases and the rest of the board furniture that loses a foot settle as their frame gives (`assemblyFlex`, spec 023) and no longer by the old nudge rule. The frame's stiffness matrix is now kept sparse and only the rows of the feet are factored again as the feet that hold are searched: the largest furniture of the catalogue went from 207 ms to under 20 ms a call.
- fd2ae21: Móvel que cede (spec 023): o que está empilhado em cima do que está no móvel passa a pesar nele (`restingOn` só contava a peça que encosta no tampo, então cinco caixotes davam a mesma flecha que dois), e o tampo de tábuas torce como uma superfície só: `PartSettlement` ganha `turn`, o giro da seção em cada ponto, que a conta do móvel já resolvia e não entregava, e `settlementAt` o soma à distância do ponto até a linha. Antes cada tábua era desenhada reta na altura do próprio meio, em degraus de 8 mm na ponta sem pé.

### Patch Changes

- 950fc0c: A física dá o mesmo resultado no Node 22 e no 24:

  - A energia que a estrutura do móvel solta ao perder um pé agora sai direto da mudança (½ dᵀKd + dᵀ(Ku − L)), e não da diferença de dois potenciais grandes, cujos últimos dígitos mudavam com a ordem das somas e com a versão do Node.
  - Uma lasca que escorregaria de uma quina para dentro de uma parede encosta nela e para.
  - Uma lasca presa num vão mais estreito que ela fica presa no meio do vão, em vez de ser jogada de um lado para o outro.

- eda6584: A wall of units standing on a slab loses the units that stood over the hole opened under it, by their bed alone (`unsupportedCells` takes `bears`, the world
  reads it from the opening of the part each bottom unit bears on, and runs it for every wall on a slab that opens): before, the wall stood whole over the hole
  while its bed joint held. In the house's breach view the units laid bare stop under both faces of the part as drawn (a balcony slab drawn thinner than its box
  had them in the plane of its own faces), and a broken stone of concrete cut to a sliver by the part's faces, or one landing on another, is left out.
- 1c62d58: Os vergalhões de um pilar cortado de lado a lado (o último vergalhão do corte foi cortado) aparecem só até o corte, como o concreto: antes, a gaiola do pé do padrão continuava desenhada de pé até 90 cm sobre o toco. O plano do corte do evento `chip` (`severed`) também passa a ser dado no mundo, não no referencial do objeto.
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.37.0

### Minor Changes

- c418774: Plástico, papel, tecido, couro, borracha e chapa de metal quebram pela forma do material e não mais em caixas lisas: `SplitForm` ganha `plates` (plástico: placas de trincas retas e cantos vivos), `strips` (tecido, couro, borracha, papel: tiras rasgadas, com as pontas desfiadas e caídas) e `sheets` (aço, alumínio, cobre: pedaço de bordas rasgadas, dobrado num vinco), e o `FragmentSystem` desenha cada uma com formas compartilhadas (`fragment-shapes-thin.ts`). A forma vale só para o fragmento fino (o lado mais fino até um quarto do mais longo, `isThinFragment`): um bloco grosso de aço ou de plástico maciço continua bloco.
- cde4203: A blast under or on a concrete slab opens a hole in it, as it does in a wall. The slab is cast as blocks over its steel, like a beam or a pillar
  (`CAGED_ROLES`, now exported and read by the house's own spec too): before, it was one box, and a C4 charge 10 cm under a floor took 2% of the whole
  panel's hit points and left no mark. The breach view draws parts lying flat (`PlaneAxes`: its mask runs along u and v for a slab, along the wall and up
  for a wall), so the hole is cut where the world opened it, with the slab's mesh and its bars showing at the edge. Each slab panel now covers only its own
  share of the slab (`footprint` cut to its rectangle): it kept the whole slab's footprint, so every panel drew the whole ceiling, seven copies stacked in
  the townhouse (z-fighting, seven times the triangles), and the copies of the other panels covered the hole one of them opened.

  The blocks of a slab hang from its edges by its steel (`unheldSlabCells`, read by `unsupportedCells` for a part thin along y): a block that has no path of
  standing blocks to the slab's edge comes down, a hole at a corner drops nothing that still has a way round it. `BREACH_GRID_CAP` and `thinAxisOf` are
  exported so the house's breach view lays a large slab in the same merged units the world does, and decides that a part lies flat by the same rule. Blocks
  of cast concrete laid bare stand 2 mm apart (`CAST_GAP`): drawn touching, their faces lay back to back in one plane.

### Patch Changes

- 9dab642: O que um móvel solta ao perder um pé (`AssemblyFlex.released`) é a queda do seu peso e o que a armação guardava, e não conta mais as molas do chão: um pé que escorregava antes e prende depois contava até milhões de joules, e a mesa de jantar saía voando ao perder uma perna.
- da7db57: O pilar armado é cortado quando nenhum bloco de uma faixa fica apoiado num bloco da faixa vizinha (tiros de cima tiram um bloco na frente e outro atrás, em alturas seguidas, e o concreto não passa mais a carga), não só quando a faixa inteira sai: o poste de entrada cai com tiros de fuzil disparados de pé na base. A marca assentada numa face curva tem os lados e os anéis calculados pelo tamanho dela e pela curva da face (contorno a menos de 0,2 mm de um círculo), com os triângulos da face separados numa grade para cada vértice testar só os que estão sob ele.
- 61122e9: The drawing of a part cut through (a pole whose bars were all cut) ends where the world cut it: the `chip` event carries `severed` (the plane), and the renderer cuts the meshes and their solids there (`severGeometry`, `severSolids`), the section closed.
- b9a1ce3: Quando a bala corta o último vergalhão sobre o corte de um pilar armado, o concreto do pilar acima do corte, que só se apoiava nesses vergalhões, cai. Antes ele ficava de pé no ar: no padrão, o pé de 90 cm cortado a 30 cm deixava 60 cm de pé sobre o vão.
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0

## 0.36.1

### Patch Changes

- 3e98ad6: Revisão do #681: o raio que nasce dentro de um vão só encontra a peça quando é bala, estilhaço ou corpo em voo (mira e oclusão ficam como antes, e o golden de fratura volta ao da main); a peça arremessada usa o mesmo raio de corpo em voo que a granada (`flyingBodyHit`); a marca assentada na face curva testa só os triângulos sob ela (cerca de 1.400 por marca em vez de 11 mil), reaproveita os temporários e não guarda a face depois de desenhar.

## 0.36.0

### Minor Changes

- ce48cb8: Furniture that loses a foot and stands on the ones left is drawn as its frame gives (spec 023, phase 3): `AssemblyFlex.settlement(id)` tells how far down each part hangs as a settlement line, and the renderer draws it through `SettlementView`, as it draws a part whose ground went down. The 4.4 m table held on three legs by two crates on its far end shows its legless corner 4 cm lower. The collision shape does not give yet. Only furniture whose frame can be told is drawn sagging: one with a part that holds of a material without `elastic` data (MDF, plywood, plastic: wardrobes, dressers, bookcases of board) still goes by the old rule and is drawn straight. What the ground took a part down by (`PartVis.settled`) and what its frame sagged by (`PartVis.sagged`) are drawn one over the other.

### Patch Changes

- ce48cb8: `assemblyFlex` keeps the frame's stiffness matrix sparse (minimum degree, the nodes of the feet last) and factors only the rows of the feet again as it searches which feet hold: a large sofa went from 207 ms to about 10 ms a call, with the same results.

## 0.35.0

### Minor Changes

- dfd7de2: Padrão de entrada sob AK e M32 na casa completa: o pé do poste é o próprio pilar, a granada não atravessa mais o poste, os estilhaços de uma granada que explode no buraco cortam o aço, e as marcas seguem a superfície curva.

  - game-interactables: `castWithMember` (com `wrapsMember` e `endsMember`): o colar e o pé ou o topo desenhados num trecho de pilar são a mesma concretagem dele.
  - game-destruction: balas e estilhaços que cruzam uma gaiola nua (`stripped`) cortam as barras que atingem; ela segura pelo que sobra e, sem barras, cai o que estava sobre ela. `RaycastOptions.body` — o raio de um corpo em voo bate no miolo atrás do cobrimento que saiu e nos vergalhões de pé na faixa cortada; o raio que começa dentro de um buraco (uma carga que explode ali) encontra a peça a partir de onde sai.
  - game-destruction-three: a marca (furo, lasca, sombra do vão) numa face curva é assentada sobre ela, sem sair da silhueta.
  - game-test-room: o voo das granadas e foguetes usa `body: true`.

### Patch Changes

- ab8be54: `assemblyFlex`: a part of a material without stiffness data that is only carried (a cloth tied over a table top) weighs on what carries it instead of making the whole frame untellable. The test room's dining table (1.6 m, cloth tied on) went over by the old nudge when it lost a leg; it now rocks and stands, as its frame says.
- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.34.0

### Minor Changes

- b0a9d3a: Móvel que perde um pé cede como o material e a construção dele mandam (spec 023). `assemblyFlex` resolve a estrutura do móvel (flexão e torção das peças pelo `MaterialDef.elastic`, rigidez dos parafusos pela EN 1995-1-1) e diz para onde o peso foi e que giro a energia solta começa; o renderer usa isso no lugar do empurrão fixo de 1 rad/s. Mesa longa tomba, mesa curta balança e fica, contrapeso na ponta oposta segura. Um corpo que começa a cair devagar não é mais posto para dormir no meio da queda. `MassProperties.inertia` passa a ser opcional (os momentos da forma na massa dada).

## 0.33.3

### Patch Changes

- a079380: A lajota quebra como piso: o tiro solta só as duas ou três peças da fratura em volta do ponto (a cerâmica volta a fazer cratera do tamanho do tiro no mundo, não o bloco de 12 cm), as trincas correm para fora do furo entre as peças que ficam, abrindo um fio com o biscoito à mostra, e o que cai é exatamente cada peça que saiu (`Fragment.outline`), não uma caixa ou um caco qualquer.
- Updated dependencies [a079380]
  - @adatechnology/game-contracts@0.47.1

## 0.33.2

### Patch Changes

- 5146696: Revestimento colado (lajota de piso, rodapé, azulejo, calçada) quebra por uma regra só, pelo material: a cerâmica não faz cratera sob o tiro, o pedaço do tamanho dela onde o tiro pega sai inteiro, em cacos de tamanhos variados; a explosão quebra a placa pela resistência dela própria (o apoio a segura de dobrar, não de quebrar), e o círculo que ela quebra fica em volta do pé da carga no plano da placa. O desenho da placa quebrada segue trincas (Voronoi semeado por placa), com bordas em todo ângulo e o biscoito na espessura, não quadrados da grade.
- 5146696: O tiro acerta o destroço: um tijolo que a explosão jogou (voando ou caído) recebe o tiro no ponto, é empurrado dali e, se o tiro tem a energia que o material pede para quebrar (`world.breakJoules`, a mesma regra das unidades da parede), quebra em pedaços do material; menos que isso, lasca um caco. Antes o tiro atravessava o destroço como se ele não existisse (o mundo de destruição não guarda destroço). Novos: `DestructionRenderer.debrisOnRay` e `strikeDebris`.

## 0.33.1

### Patch Changes

- ba6dbbc: A granada na parede abre o buraco e os tijolos saem dele: a onda empurra os tijolos para fora da face oposta à carga (não ao longo da parede), cada tijolo sai sem a argamassa da junta (1 cm, não encosta no vizinho), e o corpo de física da parede furada não fica onde o mundo tirou a unidade (os tijolos desenhados e as unidades do mundo não têm as mesmas juntas). Antes os tijolos ficavam parados no vão, uma placa de tijolos no lugar do buraco.

## 0.33.0

### Minor Changes

- 32696c4: Placa presa pelas costas numa parte que sustenta (lajota do rodapé, piso, rodapé de MDF ou madeira pregado) quebra no ponto atingido: tiro, chute e explosão tiram os pedaços do tamanho que o material solta e o resto fica na parede; vidro continua estilhaçando inteiro. A parede do SDK (`wallPiece`) informa a calçada como topo do chão (`top`, `pavingTopOf`), e a marca da explosão deixa de sumir debaixo dela.

## 0.32.1

### Patch Changes

- 08c2705: Um tiro numa peça comprida de madeira tira só a largura que rasga: a chapa larga (lateral de estante) fura e lasca em vez de partir no primeiro tiro de fuzil; pé de mesa continua quebrando. As lascas são numeradas por mundo (`DestructionSnapshot.tears`).

## 0.32.0

### Minor Changes

- 90056ac: Poste de entrada: o corte a 30% rompe o aço na sala, o toco chumbado não tomba por uma cratera ao lado e o ramal pende ou rompe pelo material.

  - game-destruction: a bala que entra pela faixa cortada de um pilar acha as células que saíram olhando um décimo de milímetro para dentro da peça, e não na face, que fica na borda das células (com o poste longe da origem, o arredondamento a punha fora e os tiros nunca chegavam ao aço). Novo `MaterialDef.tension` (`elasticGPa`, `ultimateMPa`) para aço, cobre e alumínio.
  - game-destruction-three: `checkUndermined` respeita o que o mundo diz estar chumbado (`fixedInPlace`), como os outros caminhos que soltam peça.
  - game-interactables: `solveSpan`, `hangTail`, `spanStrength` e `polylineLength`: fio lançado entre dois pontos (catenária do comprimento lançado, tração nas pontas, ruptura pelo material); `wires[].span`.
  - game-interactables-three: `createSpanWire` desenha esse fio e o reescreve no lugar quando uma ponta se move.
  - game-interactables-household: o ramal do padrão é multiplexado de alumínio 2 × 10 mm²; o do gato, cobre 2 × 4 mm².

## 0.31.0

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

## 0.30.5

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.30.4

### Patch Changes

- 20d17af: O fragmento de uma parte quebrada por golpe ou tiro sai na direção do golpe, espalhado de lado conforme onde estava em relação ao ponto atingido, nunca
  para trás e só para cima ou para baixo se o próprio golpe for para cima ou para baixo. Antes ele saía para fora do ponto atingido, que é o meio da parte, e
  todo fragmento de cima subia: um golpe de 1 kJ ao longo do chão lançava o retalho de um sofá a 10 m/s para cima. Explosão continua radial.
- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.30.3

### Patch Changes

- 0ff8c0d: A fragment is born spinning by the speed of its tip, not by a fixed rate: the spin a chip of up to 10 cm always had (unchanged, bit for bit) is scaled down by the fragment's reach beyond that, so a 4 m slab is born with its tip under 1 m/s instead of up to 15 m/s.

## 0.30.2

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.30.1

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0

## 0.30.0

### Minor Changes

- 919616f: feat(destruction): `setRayBroadPhase` no mundo e `rayBroadPhase: true` no renderizador usam os corpos fixos do motor como broad phase dos raios (só tira objeto; o acerto continua a superfície desenhada).

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0

## 0.29.5

### Patch Changes

- d7fa717: A cratera de uma carga no chão usa a energia real da carga. Os `specificEnergy` do solo são de joules reais (1 kg de TNT = 4,184 MJ; a granada de 800 kJ, a carga de contato de 4,2 MJ), mas o mundo de destruição entregava ao terreno o `energy` da escala de dano do arsenal (0,24 kg = 200 kJ): toda cratera saía com 1/5 da energia. `applyHit` explosivo agora lê `hit.tnt` vezes `TNT_JOULES` (exportado de `game-contracts`) quando o golpe traz `hasCharge` (novo em `Hit`: o mundo de destruição o marca quando a explosão recebeu `charge.tnt`, como a sala faz com toda carga do arsenal); sem carga dita, segue o `energy`. O PG-7V (0,45 kg) passa de 0,19 m para 0,39 m de fundo no solo do quintal.

  Os canos enterrados da casa (esgoto da NBR 8160 e águas pluviais da NBR 10844) quebram com cratera como a rede da rua: `createHouseBuriedPipes` (`game-floorplan-three`) lê o estágio de instalações e pergunta a `breachOf` de `game-urban`; o cano que a bacia alcança aparece no buraco, o que ela corta até a linha de centro quebra (vão) e vaza (`leakOfPipe`, novo em `game-urban`). `ModuleHost` ganha `onCrater` e `addTap` (`HostTap`), que a sala implementa com o terreno e o `game-fluids`; a área de casas liga os dois.

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.29.4

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.29.3

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.29.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.29.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.29.0

### Minor Changes

- cd5113c: Os canos de saída da casa (esgoto de vaso, chuveiro, pias, cozinha e área de serviço, e as descidas da calha) viram peças de destruição, e um furo de explosão na parede ou na laje por onde passam os expõe.

  `game-contracts`: `PartSpec.hostedIn` (a peça está embutida, ou presa, em outra), `PartState.exposed` e o evento `reveal`.

  `game-destruction`: uma peça com `hostedIn` que fica inteira dentro da caixa do hospedeiro não toma a onda da explosão nem tem a junta afrouxada pelo choque enquanto o hospedeiro está de pé. Quando um furo do hospedeiro (abertura, tijolos arrancados, ou o hospedeiro perdido) alcança a peça, ela aparece (`reveal`, `exposed`) e a junta com o hospedeiro abre: só o trecho dentro ou cruzando o furo se solta, o resto do traçado fica onde está, e um trecho preso pelos vizinhos fica pendurado no furo.

  `game-floorplan-three`: `utilities/drains.ts` põe cada dreno de aparelho dentro da parede mais próxima, descendo pela laje até o pé da parede do térreo, em trechos cortados por `cutRun`, escondidos enquanto embutidos e presos pelo sólido onde estão. As descidas da calha saem em trechos entre as braçadeiras, presos à parede. A cena do time (`visor*`) não os desenha. O trecho de laje que só tinha a laje inteira como apoio agora se apoia no painel dela (o apoio se perdia quando a laje virava painéis).

- ff1a27b: `BlastOptions.soilCover` (metros de solo sobre a carga): `world.explode` entrega às estruturas só a parte da energia que o solo deixa sair (`buriedTransmission`, profundidade escalada pela raiz cúbica da carga em TNT, raio e raio letal pela raiz cúbica dessa parte) e o solo segura os fragmentos do invólucro. Sem `soilCover` nada muda (porão, cratera e peças abaixo de y = 0 não são solo). O evento `explode` continua informando a carga inteira.
- e3a9ee8: A estrutura de um objeto é resolvida uma vez por operação (`hit`, `explode`, `update`), não uma vez por parte perdida ou junta aberta: na explosão de 4 MJ no sobrado, 174 chamadas de `solveStructure` viram 39 (é resolvida de novo só quando algo lê cargas ou tensões no meio da operação). Muda o contrato do `detach`: `groups` são os grupos do objeto depois da operação inteira, e todos os `detach` da operação saem no fim dela, na ordem em que as juntas abriram, depois dos outros eventos (o `collapse` inclusive). `DestructionWorld.structureProbe()` conta as resoluções. `game-destruction-three`: uma fratura solta primeiro os grupos que a operação deixou soltos e só então vê se o que sobrou do objeto perdeu o apoio, então a ordem do `detach` e da `fracture` não muda como as peças se separam. A garantia vale para o mundo do `createDestruction`; os outros `DestructibleImpl` (veículos de `game-vehicles`, personagens de `game-characters`, que manda só a peça que saiu, `[[segmento, ...caídos]]`) continuam emitindo um `detach` por junta com os grupos daquele momento.
- 78ac539: Os fios do poste do lote soltam-se em trechos que não vão com o poste. Antes, cada trecho da fiação pendia do poste por uma junta que sempre une; ao cair, o poste levava os fios que a explosão não tinha soltado e virava um corpo de 1000 kg com 26 caixas e 23 m de largura, e a varredura contínua (CCD) do Jolt custava 60 a 70 ms por passo. Agora o poste leva só o fuste, a travessa e os isoladores (950 kg, 10 caixas) e cada trecho de fio cai como peça sua, com o próprio cobre.

  `game-contracts`, `game-destruction`: `JointSpec.tears` (padrão falso). A parte `a` pende de `b` só enquanto `b` está de pé (em um grupo ancorado); com `b` solto a junta larga, e o fio de um poste que cai desce sozinho. Uma junta que não rasga continua unindo as duas partes em um grupo. Quem se segura em duas pontas, uma delas de pé (o fio do ramal preso à parede da casa), fica pendurado nela.

  `game-destruction-three`: as peças que um `tears` separou (o fio e o poste de que pendia) não se tocam mais: sem isso o poste de 950 kg, ao tombar, batia nos fios de 12 kg que ele acabava de largar e os lançava (C1 de 34 e 105 kg·m, C2 acima do limite em 4 de 10 rodadas). `JointState.tears` (contrato), `PieceSystem.tether`, e o renderizador marca os pares ao soltar os grupos.

  `game-floorplan-structure`: `Support.tears` chega à junta da especificação destrutível.

  `game-floorplan-three`: os trechos da grade e do ramal pendem do poste mais próximo por uma junta que rasga (`tears`); o trecho que fica dentro de laje ou parede, ou ao lado de um, continua preso a ela. Com `segmentLimits.wiring: Infinity` a fiação segue como o time desenhou (uma peça só). Goldens regravados: `destruction/breach`, `destruction/spall`, `destruction/fracture` e o resultado do blast (21 objetos a mais, os trechos).

- 5e05bb2: Estilhaços do invólucro (`BlastCharge.casing`), mudança de comportamento: muda o dano da M67, da bomba de cano e de todo explosivo de fragmentação, e a sequência sorteada depois do invólucro.

  - O invólucro nunca lança mais raios que `min(maxRays, fragments)`. Cada estilhaço tem direção sorteada por igual na esfera e massa de Mott, de um fluxo semeado pela semente do mundo e pela carga; as massas são normalizadas à massa do invólucro. Um estilhaço que cruza várias esferas de peças conta uma vez.
  - São alvo as peças dos objetos do mundo (`world.add`) e as peças dos corpos registrados com `world.register` (hoje, os veículos), peça por peça; a peça de um corpo que é caixa é testada pela caixa. Personagens, multidão e animais não são alvo dos estilhaços.
  - O estilhaço perde energia no ar (`exp(-2 k d)`, `fragmentDrag`) e só voa até cair abaixo de `FRAGMENT_MIN_SPEED`.
  - Acima do teto: os estilhaços que vão a um corpo registrado e os demais são escolhidos por igual em cada grupo (os demais ficam com pelo menos metade do teto), e cada raio lançado vale por `qualificados / escolhidos` do seu grupo, no máximo `DestructionOptions.fragmentMaxWeight` (padrão 8). Nas peças do mundo o peso vale só nos pontos de vida (até a peça falhar, não além), na energia dos pedaços de uma peça que quebra e no desgaste das juntas; num corpo registrado chega por `Hit.pieces` (novo no contrato: ausente = 1, finito e pelo menos 1, só para dano acumulado de pontos de vida; furo, penetração e marca são de um estilhaço). Por construção, a energia lançada, pesada, nunca passa da energia do invólucro (½·massa·v², os pesos encolhem quando um sorteio pega estilhaços pesados). Acima de `maxRays x fragmentMaxWeight` qualificados num grupo o excesso fica de fora: o grupo entrega `fragmentMaxWeight x escolhidos / qualificados` dos pontos de vida. Com o teto padrão de 256 isso começa em 2048 estilhaços fora de corpos (sem corpo) ou 1024 (com corpos ocupando a metade deles); o maior invólucro dos dados (M67) tem 1000, então não acontece com os explosivos do kit. O que é lançado é determinístico para um estado do mundo e uma carga, mas não é local: acrescentar uma peça em qualquer lugar ao alcance muda quais estilhaços a escolha guarda perto da carga.
  - `game-vehicles`: o tiro de estilhaço multiplica só os pontos de vida da peça por `Hit.pieces`; furo, penetração, saída e a quebra do vidro (decidida por tiro) continuam de um estilhaço. Personagens, terreno e o resto ignoram o campo.
  - Contra material marcado com `strength.ndrc` (o concreto), o estilhaço só atravessa se o NDRC modificado também deixar (`concretePerforation`, fator de ponta `BlastCasing.noseFactor`, padrão 0,84). O tijolo continua na regra linear. O tiro de arma não muda.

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

- 65b522a: O que é preso no mundo real é preso no mundo da destruição: a casa carrega como um grupo só, e nada cai ou escorrega na carga. Novo tipo de junta `slide` (corrediça de gaveta, 100 de resistência, sai com a mão ou com chave de fenda, 3 s) em `JointKind` e `JOINT_DEFAULTS`; as gavetas dos móveis do `game-interactables-household` passam de `clip` para `slide`. Na casa (`game-floorplan-three`), cada peça declara onde se prende (`holder`, ou `holdOn: 'floor' | 'wall'` com `holdJoint`): muro do lote e poste fincados no chão com a junta que `JOINT_BY_MATERIALS` dá contra concreto (tijolo e concreto: argamassa), soleira assentada no baldrame, portão e porta da caixa de correio na dobradiça do muro ao lado (`slide` no portão de correr), porta do box na parede do banheiro, portas e gavetas dos móveis no piso onde o móvel está (`hinge`/`slide`), eletroduto aparente grampeado na parede, botijão apoiado no piso (`resting`), cano fora da parede preso na laje em que entra; com o poste preso, a fiação pendura nele. Só cai quando essa junta quebra. Limitação conhecida: as portas e gavetas dos móveis da casa ficam presas ao piso sob o móvel (a laje do andar, ou o chão no térreo) até o corpo do móvel virar uma parte do mundo da destruição; hoje elas só caem quando a dobradiça/corrediça quebra ou o piso vai. Peça que diz onde se prende e não acha nada (`holdOn` sem piso, parede ou chão sob ela) vai para `house.structure.unheld`, e o teste de carga exige essa lista vazia em todo o catálogo. Peças interativas abertas são medidas fechadas. O que se finca no chão segura como a base enterrada: `embedmentStrength` (game-destruction) dá a resistência da junta pela base enterrada no solo (`soils.json`, pressão básica × segurança, camada a camada) sobre a base de referência de `EMBEDMENT_DEFAULTS`; `postEmbedment` é a regra do poste (10% da altura + 0,6 m). `Support.strength` (game-floorplan-structure) leva a resistência até a junta. Na casa, o poste declara a base pela regra, o muro do lote o baldrame (`GROUND_BEAM_DEPTH`) ao longo do comprimento, e uma peça desenhada abaixo do terreno conta o que está enterrado; pé no terreno ou abaixo dele (o terreno lido no canto mais baixo da pegada) está ancorado, nunca solto.
- 1fede95: A quina de pilar e parede quebra como obra:

  - `game-destruction`: um membro moldado (peça com `reinforcement`) dentro da caixa de uma parede de unidades (o pilar que fecha a ponta da parede, a verga, a cinta) tira da parede os tijolos daquele lugar, e o tiro, o golpe e o raio que caem ali (também no reboco por cima) vão para o membro.
  - `game-vfx`: `PIECES_DRAWN_VARIABLE`; com ela os efeitos de rombo e desabamento soltam só a poeira, sem os blocos de enfeite (até 1 m) que jogam numa cena sem pedaços de verdade.
  - `game-destruction-three`: os efeitos de evento vão com `piecesDrawn` (o renderer já desenha os pedaços); `BindOptions.marksOn` põe as marcas de uma peça sem malha própria nas malhas das peças que a desenham.
  - `game-floorplan-three`: o pilar sem malha própria leva as marcas nas paredes em que está.

- 6473d97: Alvenaria que perde o apoio tomba para um lado em volta do pé (os tijolos de cima saem mais rápido), em vez de cair reta e formar uma coluna de tijolos parados. Um pedaço só fica em cima de outro com o centro sobre ele; se o centro passa da borda, ele escorrega e cai. Tijolo inteiro que sai pela junta é desenhado como tijolo, não como entulho. O tiro em concreto, tijolo ou pedra abre uma cratera de material quebrado, de uns cinco calibres, em volta do furo.

### Patch Changes

- b37d94f: Spec 010, fases 1 e 3: passo fixo único e filas no prazo do quadro.

  - `game-physics`: `PhysicsLoop.stepFixed(steps)` roda passos inteiros vindos do agendador (`step(dt)` continua, com o próprio acumulador). **Quebra para quem implementa `PhysicsWorld`:** o membro `readActiveBodies(out)` passa a ser obrigatório (devolve só os corpos acordados).
  - `game-physics-jolt`: implementa `readActiveBodies`.
  - `game-render-three`: `createStaticBatchQueue` e a opção `queue` dos lotes estáticos, para o orçamento do quadro drenar a junção dos lotes.
  - `game-fluids-three`: `FilmManager.deferredQueue()`, a fila do filme de líquido no prazo do quadro; o tempo devido de um grid que sai é esquecido junto com ele.
  - `game-crowd`: o campo de fluxo passa a andar em células por passo (`cellsPerStep`) por padrão, não pelo relógio; `flow.ms` vale 0. Mesmo resultado em toda máquina.
  - `game-destruction-three`: `DestructionRenderer` ganha `interpolate`, `present`, `restoreStepPose`, `markMoved` e `deferredQueues` (desenho interpolado entre passos e filas registradas no orçamento); uma peça segurada pelo host (empurrar, carregar) é lida mesmo com o motor a dando como dormindo.
  - `game-test-room`: opção `frameTargetMs` (prazo do quadro); a pose do passo volta antes da fase `input`, para empurrar e carregar escreverem na pose do passo, não no desenho misturado do quadro anterior.
  - `game-destruction`: uma operação que lança exceção não passa estrutura e `detach` pela metade para a seguinte.

- c394683: O tiro num veículo não percorre mais a cena inteira para achar a normal da superfície. `DestructionWorld.shoot` agora devolve a normal traçada (`HitResult.normal`, da `surfaceRay` do corpo) e a sala usa essa normal para o empurrão do tiro, em vez de re-raycastar todos os triângulos do corpo — o quadro do tiro na porta de um sedã caía de ~24 ms para ~2 ms.

  A faísca do impacto (`impact_*`) entra no aquecimento da sala, então o primeiro tiro não paga os buffers da faísca em jogo.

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

## 0.28.0

### Minor Changes

- d5850bb: Oclusão de áudio sem travar o quadro da primeira explosão.

  - `OcclusionSetup.budgetMs` (padrão 1 ms, em `OCCLUSION_DEFAULTS`) e `clock`: uma voz nova só é medida no `add`/`attach` quando o custo corrente de uma consulta (média móvel: metade da última, metade do que veio antes) cabe no tempo que resta ao quadro, então uma consulta cara (veículo no caminho) nunca roda ali; passou do orçamento, começa pela estimativa (voz medida vizinha, último resultado do ponto ou sem oclusão) sem consultar, e os `update` seguintes medem as que esperam dentro do orçamento (ao menos uma por quadro) e deslizam até a medida. A voz medida depois fica no valor exato da medida, igual à medida na hora.
  - `DestructionWorld.raycast(origin, direction, maxDistance?, options?)` com `RaycastOptions`: `skipLoose` deixa de fora as peças que o `splitGroup` cortou (também depois de `serialize`/`load`); a parte que caiu mas ainda é do objeto (`collapsed`) continua contando; `minObjectRadius` deixa de fora objetos pequenos. Sem opções, nada muda.
  - `createWorldOcclusion` da sala passa a ignorar peças soltas e objetos com raio menor que `OCCLUDER_MIN_RADIUS` (0,25 m, abaixo do comprimento de onda de 0,69 m da banda de 500 Hz da tabela de perda): parede, piso, porta e móvel em pé continuam ocluindo com a mesma perda.

- fec8942: `sweepBox` (a varredura que para o destroço na parede) ganhou uma fase ampla: antes dos raios, separa só os objetos e as peças cujos limites a caixa alcança no caminho (a esfera de cada objeto e de cada peça, a caixa de cada peça de um corpo hospedado), e os raios só testam esses. O acerto é o mesmo de antes em toda consulta (mesmo objeto, peça, ponto, normal e distância), conferido contra a força bruta em 1.500 varreduras aleatórias; o custo cai cerca de 14 vezes numa cena de 2.400 tijolos e 400 destroços. O centro da esfera de cada objeto no mundo fica guardado até o objeto ou uma peça dele se mexer, e `raycast` também o usa. Todo raio (`raycast`, `shoot`, `sweepBox`) pula um corpo hospedado (um carro) quando não cruza a caixa em volta de todas as peças dele, guardada até o corpo se mover, uma peça ser posta em outra pose ou `describe()` mudar: nem testa as peças, nem pergunta a superfície (`surfaceRay`). `DestructionOptions.broadPhase: false` volta a testar tudo (a referência); `world.sweepProbe()` diz o custo da última varredura.

### Patch Changes

- 1849ae6: Uma explosão volta a rasgar as costuras de um item solto (a solda de uma lata) como antes: só o acabamento preso numa parte que carrega (rodapé na parede, placa de calçada no chão) é que solta apenas perto dela. Desde o #281 toda junta entre partes sem estrutura contava como acabamento, e uma lata a 2,5 m de um P13 ficava inteira.

## 0.27.0

### Minor Changes

- b0b031b: O tiro na janela acerta o que está desenhado. `PartSpec.apertures`: vãos de uma peça (o vão da janela numa parede, a área do vidro num caixilho, o vão de uma grade com as barras); o raio que entra num vão segue, a não ser que bata numa barra. No detalhe `coarse` (o das casas), cada parede leva os vãos das suas janelas (`withWindowApertures`): antes, o tiro na janela batia no tijolo invisível da parede ou na caixa maciça do caixilho. O caixilho tem massa real (perfis de alumínio e peitoril: 18 kg numa janela de 1,4 m, antes 182 kg) e é aberto onde está o vidro; a grade virou peça de aço própria (`window_grille:*`), com as barras. O raio que passa pelo buraco aberto numa parede usa o mesmo referencial do objeto em todos os lugares.

  A área de casas abre direto numa casa pelo endereço (`?area=floorplan_area&template=mansion&seed=1&state=abandoned`, `floorplanAreaParams`), e planta registrada que nenhum grupo lista entra no grupo "Outros" da bancada.

  O pó e as fibras de uma peça desenhada pela casa (sem malha própria no renderizador) saem na cor padrão, em vez de um erro "failed to apply debris".

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.26.0

### Minor Changes

- 9dc3676: O que cada material solta em tiro e explosão vem do material: `debrisLook`, `debrisFamily`, `debrisColor`, `dustColor` e `fragmentTone` (game-destruction) dizem, para cada material e evento (tiro, spall, estágios 1 a 3, ferragem exposta, fratura, explosão, colapso), o tipo de detrito, a cor, a poeira e a marca. Os efeitos de estágio e colapso do game-vfx passam a ser por família (`stage_crack_<família>`, `breach_dust_<família>`, `collapse_dust_<família>`, com `debrisColor`/`dustColor` em `values`), e `rebar_expose` solta lascas e pó de concreto com ferrugem em vez de lascas de madeira. O renderer passa a família e a cor da peça a esses efeitos, lança o estágio 1 do ponto do tiro (não da raiz do objeto) e pinta os detritos de fratura na cor do material. Antes, um tiro de AK na viga de concreto soltava lascas marrons de madeira.

### Patch Changes

- dd8f202: A base de uma parede sobre a fundação quebra por trecho. Cada explosão quebra a argamassa do trecho em que bate, e a junta da parede com a viga baldrame só se solta quando a maior parte do comprimento já estiver quebrada (60%). Antes, três granadas no pé de três pilares somavam o desgaste e soltavam a base inteira dos 10 m, e a parede toda esfarelava de uma vez.

## 0.25.0

### Minor Changes

- f99694c: Tiro em pilar ou viga de concreto armado só tira concreto onde bate. A vida do pilar não decide mais o concreto: os tiros desgastam o bloco onde batem e nunca o deixam virar uma gaiola limpa de uma vez. Cerca de três tiros de fuzil no mesmo lugar soltam um bloco ali (antes eram seis), e a ferragem só aparece onde o concreto saiu, e não mais por baixo de uma cratera rasa, onde aparecia solta sobre a superfície. As pedras presas nas barras ficaram mais espaçadas, e só se apoiam numa face de concreto que ainda existe.

### Patch Changes

- 29abbc1: Uma explosão só solta o acabamento preso numa parte (rodapé, placa de calçada: o que não carrega nada) perto dela. Antes, uma granada no pé de um pilar soltava todos os rodapés e placas ao longo dos 10 m da parede, porque a explosão gastava todas as juntas da parede pelo que chegava ao ponto mais perto. As juntas estruturais continuam como antes.

## 0.24.0

### Minor Changes

- 5984ae4: O pilar de concreto lasca aos poucos onde os tiros pegam. Cada tiro que passa do cobrimento soma no bloco de concreto em que bateu; com uns seis tiros de fuzil no mesmo lugar o bloco se solta ali e os vergalhões aparecem, e o resto do concreto continua preso na ferragem. O núcleo atrás do bloco que saiu continua recebendo os tiros até o corte. Quando o pilar é cortado, sai só a faixa do corte: o concreto de cima fica na ferragem, preso na cinta, em vez de sumir de uma vez e deixar só a gaiola. Bala de pistola e chumbo de espingarda só marcam o cobrimento.
- 779f9f4: Os tijolos que saem inteiros de uma parede caem na cor do tijolo, e não mais como placas laranja. Os blocos de uma parede de unidades assentadas se soltam pelas juntas, então a face deles é a do próprio tijolo, não o miolo quebrado. O fragmento ganhou `unit` e o material ganhou `visual.unitColor` (no tijolo, o mesmo vermelho dos tijolos que a parede mostra), e o renderizador usa essa cor. O concreto moldado continua com a cor do miolo.

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.23.2

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.23.1

### Patch Changes

- f1abc28: As telhas de barro de um telhado quebrado ficam no chão. A explosão que quebra uma água do telhado a desfaz em punhados de poucas telhas (até 160 pedaços, placas de 1,8 cm de espessura), e não mais em 24 placas do tamanho da água. Pedaço grande de qualquer forma, inclusive caco chato de telha ou de vidro, ganha corpo e fica no chão como entulho, em vez de sumir depois de 12 s. A cor do pedaço vem do que a peça mais tem desenhado (as telhas do telhado), não da primeira malha dela (a faixa de reboco).

## 0.23.0

### Minor Changes

- 4e2d44b: O recalque e as trincas aparecem na tela: `PartState.settlement` (perfil de recalque ao longo da peça, seguido pela parede da baldrame e pelo que pende dela) e `Crack.stair` (trinca em escada pelas juntas, subindo para o lado que desceu, largura pela distorção). O renderizador desce e inclina a peça aos poucos pelo perfil e desenha a trinca em escada nas duas faces da parede como marca da peça.

### Patch Changes

- 71c2c92: O pano de alvenaria que uma explosão derruba sai rasgado, não em retângulo. A alvenaria confinada é levantada antes dos pilares, com as pontas dentadas, e os pilares são concretados contra ela; embaixo da cinta e em cima do baldrame a junta também é de argamassa. Por isso sobra alvenaria no quadro: junto a cada pilar, uma faixa de um tijolo ou mais (meio tijolo a mais nas fiadas amarradas), de profundidade diferente a cada fiada; sobre o baldrame, de uma a cinco fiadas; sob a cinta, às vezes uma ou duas. O que sobra sem apoio cai, como antes.
- b7e0d7c: O vão de alvenaria que uma explosão derruba sai em tijolos e torrões de poucos tijolos, não em placas. Os pedaços eram juntados em no máximo 24 caixas por golpe (6 para o que cai), e um vão de 3 m virava placas de 0,6 a 1,2 m. Agora `clumpUnits` junta só tijolos inteiros, uma fiada e um tijolo de cada vez, até 96 torrões por golpe (24 para o que cai). O reboco que estava sobre eles sai em lascas de 2 cm de espessura das faces rebocadas. No desenho, o pedaço de material que esfarela (tijolo, bloco, concreto, reboco) tem cantos e arestas quebrados (`buildRubbleGeometry`), em vez de uma caixa cortada.
- cb9cc2e: Embaixo da cinta o pano derrubado deixa uma faixa rasgada de tijolos, não uma borda reta. A última fiada de uma parede sob cinta é encunhada contra ela (tijolos inclinados ou argamassa batida), e um torrão de poucos quilos preso por 200 cm² de argamassa tem só centenas de pascais de tração. Por isso o que sobra ali, de uma a três fiadas na maior parte do vão, fica preso à cinta (`wedgedUnder`). Mais fundo do que isso, o que fica pendurado cai, como antes.
- 76e5d44: Parede de alvenaria que perde o apoio (baldrame que caiu numa cratera, junta arrancada, peça que a sustentava destruída) desmorona em tijolos e torrões no lugar, e não cai mais como uma placa rígida inteira. A argamassa não tem resistência à tração para segurar a parede como uma folha só. No colapso, cada parede de tijolo assentado (sem armadura, não moldada) vira uma fratura `crumble`, com os tijolos que restavam nela em torrões de poucos tijolos (`clumpUnits`) e as lascas do reboco. Pilares, vigas, lajes e o resto continuam caindo inteiros, como antes.

  A cobertura de telhas (material que estilhaça, assentada solta nas ripas) que perde o apoio também se desfaz em punhados de telhas ao cair (até 160 pedaços), em vez de descer como uma tampa rígida.

- 8585829: Foguete encostado num pilar corta o pilar ali, não some com ele inteiro. Antes, uma carga a menos de 35 cm de um pilar zerava os pontos de vida dele: o concreto fraturava em toda a altura, o pilar virava só a gaiola e a gaiola caía. Agora o pilar (peça longa armada) sempre guarda seu piso de pontos de vida e perde o concreto só onde a explosão alcança: uns 50 cm para um foguete de 200 kJ. A ferragem aparece ali. O concreto moldado (pilar, viga, parede de concreto) não desaba bloco a bloco sobre o vão, como a alvenaria: é uma peça só, presa pelos ferros.

  Os pilares e as vigas ganham estribos (`memberStirrups`, a cada 15 cm, NBR 6118 18.4.3), que aparecem junto com as barras onde o concreto saiu e na gaiola de uma peça descascada. A bitola das barras de pilar e viga passa de 8 para 10 mm (`MEMBER_CAGE.diameter`, mínimo da NBR 6118 18.4.2.1).

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.22.1

### Patch Changes

- 2c1eb8d: Faster pieces and rays. An update split into steps for a round piece (so a can is not passed through) now splits only that piece and what closes in on it; the
  rest (a wall's bricks falling far from it) take the update whole, so their sweep against the world runs once instead of up to eight times. A ray tries each part of an
  object against its bounding sphere in the object's frame before its shape, so a ray through a house of a thousand bricks tests a handful. The floorplan destruction
  tests went from about 400 s to under 100 s on CI.

## 0.22.0

### Minor Changes

- 82f44ab: Uma cratera embaixo de uma casa tira o apoio da fundação: `GroundLoss` e o evento `subside` no contrato, `onGroundLoss` e `voidUnder` no terreno (cratera, laje que cede, areia que escorre), `world.groundLoss` na destruição (recalque com trinca da alvenaria pela distorção angular, baldrame que vence o vazio por flexão, peça que perde o apoio e cai pelo caminho de carga) e a sala ligando o terreno ao mundo.
- 99183cb: Pushing, as in the real world. A pushed piece that meets a loose one shoves it along when the legs beat the frictions of the whole row (`canPush`, `pushSpeedFor` and `pushAccelerationFor` take a row; `FurniturePush.setLoad`), and locks when they do not. Dragging scratches the floor by its material (`dragMarks` in `FurniturePushRules`, `dragMarkFor`): wood and tile scratch, concrete scuffs, dirt and sand furrow, carpet and grass keep no mark; the scratch is a persistent `scrape` mark of `game-vfx` (`VfxWorld.scrape`, at most `SCRAPE_LIMIT`, the oldest leaving first), drawn instanced by `game-vfx-three`. Civilians walk round a piece of furniture along its face instead of shoving it (`crowd.movableAt`, `bodyRadius`), and `flee` starts its own stuck count. A liquid spilled on a table top goes with the pushed table (`FluidWorld.moveSurface`). `world.sweepBox` ignores a list of objects.

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.21.0

### Minor Changes

- 67edc92: Concentrated fire brings a reinforced member down where it is shot. Each round on a pillar or a beam takes a cone of concrete out of the band (10 cm along it) it lands on: as deep as the round goes into concrete (its `penetration.concrete`, or its energy over the material's resistance) and 3.4 calibres across. A crater deeper than the 3 cm cover bares the bars running through it. At 90 % of the band's section the member is cut there: the band comes out, on a standing member the concrete above the cut falls (its bars stay), and what rested on it no longer bears on it. On a 15 cm pillar that is 20 to 30 rifle rounds or 5 to 10 rounds of .50 on the same place; a pistol or a shotgun practically never.

## 0.20.0

### Minor Changes

- a6a6a8f: The infill of a confined wall comes down as a panel under a blast that loads it whole: the reflected peak pressure and the reflected impulse over the bay the charge faces (between the two pillars around it) are read against a pressure-impulse curve of unreinforced brick (`(P - 70 kPa)(I - 150 Pa·s) >= 6e6`, at four of five points of the bay). 4.8 kg of TNT 4 m off brings the panel down while the pillars and the bond beam stand; a hand grenade a metre or more off, or any charge past Z 3.5, only cracks it.

### Patch Changes

- 49272b6: A reinforced member (pillar, beam) further from a blast than its cut reach is no longer broken by the blast's generic damage: it keeps a quarter of its hit points and is not severed at one band, and weakens only where the wave knocks its concrete out block by block. 4.8 kg of TNT 4 m off a house wall (Z 2.37, about 140 kPa) used to break three pillars; now every pillar stands, damaged, and only a charge against a pillar cuts it.
- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.19.0

### Minor Changes

- b1f747f: Reinforced concrete gives where it is shot through, not as a whole. A section shot away at a place where a lying member rests on its support (a bond beam on its wall) takes nothing from what it carries: its weight goes straight down there. A standing member carries through a cut only what rests on it and its own weight above the cut (a pillar cut under its top carries little there), and if the cut gives, what rested on the member stops bearing on it (the bond beam goes on resting on its wall and the other pillars) while the member stands, damaged, the concrete above the cut held by its cage. `sideOnOverpressure(tnt, distance)` gives the peak side-on overpressure of a blast (Kinney and Graham), and a sweep of charges and distances checks a confined wall against it and against the scaled distance of a local breach.

### Patch Changes

- a3b0fd7: A blast in the air does not reach a footing or a ground beam in the soil, unless the charge lies against it (within 0.5 m). A 2.4 kg charge 10 m from a house knocked its ground beams loose and brought the house down; now the house stands, its face marked by the wave.
- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.18.2

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.18.1

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.18.0

### Minor Changes

- dbc0ef3: A bullet that skims masonry now skips off it like on steel: concrete (12°), brick (10°), stone and cobble (15°), paver (12°), mortar and asphalt (8°) get a ricochet angle. Plaster, soil and sand still take the round.

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.17.0

### Minor Changes

- fb985db: A blast breaks a masonry wall only where it reaches: the units within the circle its reach cuts on the wall (by the cube root of the energy and of how much the wall resists) come out with a ragged edge, the units past it are loosened for the next blow, and what the hole leaves with nothing under it comes down (`unsupportedCells`: the triangle over the hole, all that hangs at a free end). The rest of the wall stands, and later shots and blasts keep cutting it. A blast loosens a long joint only over the stretch it breaks, so a grenade no longer opens the bed of a ten-metre wall and drops it whole. Everything a blast knocks out comes in one `chip` with `units` (new optional field), painted once by the house renderer. The ground takes the soot of a blast's fireball by its material (`fire.maxScorch`: concrete soots, turf chars).
- 5a66d40: Bricks left in the air come down: after every unit a shot, a blow, a breach or a blast takes out of a wall of laid units, the units with no bearing down to the bottom of the wall (`unsupportedCells`: an island over the edge of a hole, a strip between two slots, a unit held by less than a quarter of its bed) fall as debris in one `chip` with `units`, leave the part (rays and shots pass where they were) and take their marks with them. A unit between two standing units of its course is wedged by its head joints, so a gap of one or two bricks holds.
- 02b8ea2: Madeira se despedaça pelo jeito que é feita (`MaterialDef.splitForm`): madeira maciça em lascas pontiagudas de vários tamanhos ao longo da fibra, e o toco de tábua quebrada com a ponta rasgada; compensado em farpas finas e lâminas que se separam em camadas; MDF em torrões granulados, sem fibra. O renderizador desenha lasca, toco rasgado, torrão e lâmina com poucas geometrias compartilhadas por forma; o resto continua caixa.
- 78e76b0: More grounds to stand on, each with its own answer to a blow: mud, gravel, dry clay, snow, cobblestones, concrete pavers and shallow water. The room's default page lays a lot of every ground with its sign. Fixes the player standing twice as deep in a hole and twice as high on a heap.

### Patch Changes

- 1495684: Wood (any material with `splitForm`) plans how it comes apart on a stream of its own, read off the world's stream without drawing from it and mixed with the object, the part and where it was hit. How a board splits no longer moves the cracks and spalls the world draws after it, and a save still replays it exactly.
- bf407ec: A reinforced member cast round its cage (a pillar or beam in concrete blocks) is cut through by a blast only at or near contact (`MEMBER_CUT_REACH`, half the breach reach); further off the blast takes the concrete it reaches out of it block by block and the cage holds it to what it rests on. The bare cage of a pillar keeps what its bars carry (`cageResidualCapacity`: perimeter bars by the steel's crushing strength, halved for buckling) instead of a flat 15%, so the end pillar of a wall stands on its cage under a light bond beam.
- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.16.0

### Minor Changes

- 8f07024: A blast pushes a body by its blast wave, not by a game coupling. `blast-impulse` reads the impulse of the wave (Kinney and Graham's side-on impulse, reflected on the body) from the charge in kg of TNT and the distance. `knockOf` takes the body's area and mass, so a hand grenade at 3 m moves a person a few tenths of a metre per second and a big charge close throws them. A body inside the lethal radius that the blast reaches falls where it stands, wounded, and lies longer. Cover that stops half the blast stops the fragments too. A body in reach is stunned, and the player's view sways while stunned.

  Each explosive of the arsenal gives its charge (`ExplosiveDef.tnt`: M67 0.24 kg, C4 0.76 kg, P13 1.5 kg, and so on). The charge travels on the detonation, the `explodes` spec, the destruction `explode` event and the host `explosion` event (`tnt`, `lethalRadius`). A blast without a charge takes one from its energy at the arsenal's scale. The horde keeps its own shove.

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.15.0

### Minor Changes

- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.
- 29782fc: Impact sounds by material and kind of blow. Every destruction event a hit emits carries `blow` (the hit's `DamageType`). The renderer sends `onSound` a
  `detail.keys` list, most specific first (`impact_<material>_<blow>`, `impact_<material>`, `impact_<family>_<blow>`, `impact_<family>`, and `break_*` for
  fractures), before the legacy family key. `impactFamily` gives ceramic, the ground (soil, sand, gravel, turf), plastic, wax and plants their own family.
  `IMPACT_SOUND_KEYS` and `IMPACT_SOUNDS` add a sound for a bullet, a blow and a blade on metal, wood, glass and masonry, and own sounds for thin metal, MDF,
  ceramic, plaster, the ground, plastic, rubber, wax, soft things, paper and plants. The test room passes the keys through, and
  `examples/test-room/sound-audit-impacts.mjs` measures what each material plays for each blow in the real room.

### Patch Changes

- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.14.0

### Minor Changes

- 3dbca8c: A shot at a vehicle lands on the drawn surface (`DestructibleImpl.surfaceRay`), not on the part's box. Hole marks belong to the panel and swing with its door, cracks start where the round landed, every drawn pane is glass, and an open door carries its rubber, inner card and edges.
- 7b77aa7: Cost contract of `DestructibleImpl` (spec 005, D8): `describe()` and `state()` are O(1), allocation-free and cached between changes. `checkDestructible(impl, { cost: true })` measures 10 000 reads of each (new object per read, time and heap ceilings, all configurable). The character and the terrain now cache what they return; the values are the same.
- 6489939: Assemblies by instance (spec 005, D5): `createAssemblies({ packs, patch, remove })` returns a set (`list`, `get`, `register`, `part`) that starts from a copy of the built-in walls and shares nothing with any other set. `defaultAssemblies()` is the set behind the global list; `ASSEMBLIES`, `registerAssembly`, `getAssembly` and `assemblyPart` stay exported and `@deprecated`, with the same results.
- 3a46bd0: `DestructionOptions.chainLinksPerUpdate` (spec 005, T4b.4): at most that many primed explosives go off per `update`; the rest wait in the order of due time, older object and part order. Off by default, which keeps today's behaviour. The delay of each link is still the `chain` data of the explosive.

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

## 0.13.2

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0

## 0.13.1

### Patch Changes

- 22d2135: Shots at the corners and ends of a wall no longer draw anything outside it. The structure's part of a wall reaches half the thickness past each end (to close a corner), and the breach view laid its bricks and bond-beam blocks on that part, so a hit near an end drew a grey block (the bond beam's concrete) and bricks up to 8 cm past the wall's edge. The units laid bare are now clipped to the box of the wall as the house drew it (`clipToBox`).

  A shot near a free side of a unit tears the corner off out to that side instead of leaving a crater inside it: the ends of the wall, its top, and the side a unit already knocked out left open, so the edge a torn corner leaves tears off in turn. How close counts grows with the round's energy (1.5 crater widths: about 11 cm for a 7.62, 7 cm for a 9 mm).

## 0.13.0

### Minor Changes

- b818f6a: A box on the edge of a table rests or falls as it should, and a round through a cardboard box punches holes instead of throwing it. Loose pieces take the side of a step of the ground (the edge of a table, a counter) as a wall: a corner that comes at a higher top from the side stops there instead of being lifted onto the top every frame, which made a box shot near the edge hop on it without end. Over a step the points along the box's edges touch too, so the table's edge under a box is a support between its corners (a box with 2 cm over the edge and its centre of mass on the table stays), and the contacts are solved together, warm started from the last substep. A hollow shell of a material that tears (a printed carton, `shapeDestruction('box')` of game-items-three) is holed by a round that goes through it, not shredded. The test room no longer sends a spawned item with no mesh to minus infinity. The points along the edges stand only on the fixed ground (things spawned together no longer ratchet up onto each other), and what the contacts' friction takes from a piece is taken from that substep's move too, so a push the floor's grip holds no longer creeps a sofa along.

  A part can hold loose dry contents (`PartSpec.powder`, `{ color }`; `userData.destructionPowder` for `specFromObject3D`; the `powder` of an item of game-items-goods, written on its shell by `tagForDestruction`): the `hole` event carries it and the renderer puffs it out of the entry and, more, out of the exit. The cereal box, flour, sugar, salt, coffee and rice of the catalogue have theirs.

- 4eb330f: A shot breaks a brick or a concrete block where it lands instead of knocking the whole unit out: a crater a few centimetres across goes through the unit (about 6 cm for a pistol round, 10 for a rifle round), the rest of the unit stays, and small bits of the inside of the material fly out of both faces, most out of the far one. The rest of a unit comes out, in pieces, only once its craters took most of it. A wall, a partition or a column now loses its section across one height, so a slot shot along the base of a wall brings it down while the same rounds spread over its face leave it standing. The house renderer draws each crater as an irregular hole through the unit with the plaster broken off around it, and the marks of a shot (bullet holes, spalls) now sit on the face as drawn, not a few millimetres behind it.

  A pistol round on a plastered brick wall no longer draws a star of cracks and a flat orange disc: the plaster comes off in a ragged patch drawn by the house renderer, with the brick and its mortar under it and the bullet hole on the brick (the destruction renderer leaves its patch out on meshes marked `userData.drawnSpalls`). The destruction renderer also keeps ranges another drawing collapsed (`userData.collapsedRanges`) when it rewrites a merged mesh, so a broken wall comes back after a reset.

  The other materials take a round the same way: the concrete laid bare in a wall is one face with no joints, an opaque brittle body (a ceramic tub) cracks a hand around the hit in a dark shade of its own colour instead of black lines across the piece (glass keeps its long white cracks), and a hole in wood has a rim of torn fresh wood under it.

### Patch Changes

- 5a2f8e7: A car door that opens is the door itself: the first swing cuts the door's own skin out of the body and hangs it on the hinge, with its trim and side window, in place of the flat plate (the lid takes its skin too). The room moves a part's collision shape round the hinge its drawn group turns on, not round the shape's own centre, so a car door no longer stops against its own body. `sweepBox` with `ignore` also ignores the parts of an object hosted by an impl (a vehicle).
- b58423f: A `resting` joint is held by gravity only: when an object leans past about 30° (`setTransform`), what lay on its parts lets go. A toppled bookcase spills its books as pieces of their own instead of carrying them stuck to the shelves.
- 9c63053: A shot into MDF or wood left no hole: the lumps it tore off came as a `chip`, and the renderer cleared every mark inside it as if a brick had left the wall. The `chip` of what a blow tore off a face now carries `torn: true`, and the renderer and the house breach keep the hole and its marks.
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

## 0.12.0

### Minor Changes

- 73f3cf2: Crushed masonry takes the colour of its material: brick, concrete, plaster and stone get `visual.innerColor`, the `debris` event names the material of
  the bits when it is not the part's own (`material`, the plaster coat over a brick wall), and the renderer throws chips and dust and draws spalls in that
  colour (brick orange, plaster light, concrete grey) instead of the dark grey of the generic concrete impact.

### Patch Changes

- 2a1bb17: Wall damage stays where the shot lands. The house no longer redraws a whole wall as plain white blocks on the first brick that comes out: the wall keeps
  its geometry, plaster and paint, and is cut by a mask only where units came out, with a ragged edge of plaster and the bricks (in their mortar) or the
  rough concrete of a beam showing around the hole. Bullet holes, spalls and the impact marks of the effects go with the brick that comes out
  (`DecalPool.clearInside` in game-vfx). A bullet now wears only its stretch of a joint (`BULLET_JOINT_SPAN`), so a row of shots along a ten-metre wall no
  longer opens the whole mortar bed and brings the wall down.
- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.11.0

### Minor Changes

- f68acce: Cans dent where they are hit and are holed on the lid, the bottom and the rim as on the side. An item family can give its shell the real wall thickness (`rule.wall`: a drink can is 0.1 mm on the body and 0.25 mm on the ends, a food tin a bit more); `tagForDestruction` writes it as `userData.destructionThickness` and `specFromObject3D` uses it for the part, so a 9 mm goes through a lid even at a slant. With `tessellate.cylinder.capRings` (and `three` passed to `tagForDestruction`, as `buildItem` does) each cylinder of the model becomes one lathe with rings on its ends and rows as fine as its columns, and a model drawn as a lathe gets the same columns, so the lid and the bottom have vertices to dent. In the world a ductile sheet 0.5 mm thin or less folds deeper than a plate for the same blow (up to 4 times), on a patch no wider than 2.5 cm and never past near its middle, and the slit a blade cuts in it is pushed in around. A skin follows its shell past the degenerate triangles of a lathe. The liquid of an opaque container is not drawn through a narrow mouth (a can's tab) nor through the bullet holes drawn on it.

  The test room pushes what a round hits at the point of the drawn surface it meets, along that surface's inward normal (plus a share along it), with the momentum the round lost there: all of it when it stopped, through a thin shell only what the wall and the liquid inside took. A round on the right of a can pushes it away and to the left and spins it; before, it got the whole momentum of the round along the shot at the box the world sees.

- 2c9c963: Concrete answers each kind of blow its own way. `MaterialDef.hits` says, per damage type, what a blow takes out of a material: `unitJoules` (joules per kg of a unit to knock it out), `floor` (joules of each blow that only scar the surface) and `crater` (a crater in the bare surface, a `spall` with `layer` -1). Concrete: a 9 mm round only craters it with dust and chips; rifle rounds knock its blocks out (about three 5.56 or two 7.62x39 per block); a fist takes nothing. A reinforced part now loses blocks too: the bars inside each block that came out show (`expose` carries every bar that shows), the cross-section shot away at one place lowers what the part carries (down to its cage), and the bars of an overloaded part bow more at each `stress` until it gives way. The houses' concrete beams and pillars are made of 0.1 m blocks around their cage (`MEMBER_CAGE`), and the house renderer opens the gaps in a bond beam it draws inside the wall's plaster.
- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- e5ac121: Pushing furniture: holding the interaction button against a piece fills a ring by its mass, then the player walks with it, slower with the load; `world.sweepBox` tests the volume of the piece before each step, an obstacle or too much mass locks it and the player strains; poses in first and third person, and a drag sound by material.
- 31fc87d: Each material answers each kind of blow its own way. New `MaterialDef.hits` (material × damage type): what a blow tears out where it lands (`tear`: `splinters`, `lumps`, `none`) and the joules per piece. A round into wood tears splinters of fresh wood out of the exit (and back out of the entry), MDF crumbles lumps, plywood splinters; a punch crumbles MDF, a kick splinters pine, hardwood and steel tear nothing. Snapping boards (MDF, plastic) also break where they are shot. `innerColor` for wood, plywood and MDF. Cases with shelves (`furnitureSpec`) are MDF.

  Loose pieces land on what is under them: on other pieces and on the drawn meshes of fixed objects (`PieceSystemOptions.staticTopAt`), so a falling shelf rests on the books below and a tipping panel on the chair in front. New `DestructionRenderer.solidsNear` gives the drawn boxes around a point. The test room's player walks by them: steps onto low debris (up to 45 cm), stops at taller things and kicks light pieces (books, boards) out of the way, instead of the scenery's old footprints.

### Patch Changes

- eaedd22: Physics of the objects in the room (first object audited: the trash bin). The player no longer walks through spawned objects: what stands taller than a step blocks the walk, and the walk pushes what is light enough with the force of a person against the floor's grip (a 3 kg bin slides or tips, a 70 kg fridge only blocks); the walk moves in short steps so a long step cannot jump over a thin obstacle. A kick leaves the hip instead of the eye, so it reaches what is in front of the feet. A round through a ductile shell (plastic, sheet metal) leaves in it only the energy it took to cross it (two holes, the part does not burst); a blade with more energy than a thin wall takes goes through it (a knife into a plastic bin or a can). A burst of fragments over the live budget no longer builds the excess meshes only to fade them.
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.10.0

### Minor Changes

- da5261d: A shot bookcase comes apart like one. A long wooden part (a board, a batten, a beam) breaks where it is hit: its length is cut in 10 cm bands with their share of its hit points, and the band that runs out breaks it across there, a stub each side and splinters between; a thin board goes in a few shots, a beam or a log takes many. New `structure.maxSpan`: a part whose remaining supports leave it a longer span falls with what rests on it. `furnitureSpec` stands shelves and racks as a carcass (the sides carry, each shelf needs both ends, the back carries nothing), so a broken side drops its shelves and their books. The test room's scenery takes `free`: shots whose push moves its mass (a shotgun, not a pistol) shove it. A light collapse of furniture raises a puff of dust instead of a storey's cloud.
- 2a371c7: Walls of units come apart under fire. A shot or a blow on a wall made of units (`PartSpec.units`: bricks, blocks) wears the unit it lands on and a little the ones around it; a unit that took `breach.chipEnergy` joules per kilogram (default 200: two 9 mm rounds in the same brick, one rifle round) comes out as a fragment (new `chip` event, `PartState.chipped`), shots and rays pass through the gap, and enough units out close together open the wall (stage 2) as before. The destruction renderer throws the unit with its dust; the house renderer redraws the wall as its courses without the units that came out (and now places the opening of a breach in the house's own space). `wallPiece` keeps the detail of the houses' walls (plaster, bricks, breach) and gains `follow`, and the test room's scenery takes `follow` so its target wall shows the gaps.

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.9.0

### Minor Changes

- bf68a04: A shot book tears into loose pages instead of slabs as thick as the book. New `MaterialDef.sheet` (thickness of one sheet; paper 1 mm): a `tear` part thicker than a few sheets comes apart as layers of thin scraps, a little askew, three in four marked `Fragment.inner` (pages) and the rest cover. New `visual.innerColor` (paper: cream) colours the inner scraps and the fibres a hit throws out. The renderer lets those thin scraps glide and flutter down before they settle flat.

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.8.2

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.8.1

### Patch Changes

- 692c098: Test room: C crouches (`crouch.keys` option) without also firing the held item's second use, Ctrl/Alt+key stay in the game while playing, closing the page asks first, and a "Full screen" button keeps the whole keyboard (Ctrl+W included). Player avatar: crouch pose and arm carrying angle. Destruction: leaks follow the moved object and hole decals sit on dented skins.

## 0.8.0

### Minor Changes

- 1331018: An explosive part can carry `explodes.lethalRadius` (and a blast `Hit` its `lethalRadius`; the `explode` event repeats it). A character inside it takes the whole blast, between it and `radius` it takes at most `blast.injuryPoints` (default 15 per segment) falling off to nothing at `radius`, so it is hurt but not killed. Without `lethalRadius` the blast is the old one: points fall off over `radius`.
- 5b1d53f: `DestructionWorld.vent(objectId, partId, { point?, normal?, diameter? })` opens a through opening in a container part like a valve does (a `leak` event, the level drops, no damage and no `hole` event; `Hole.vent` marks it) and `seal` closes it. A `heat` hit of 470 °C or more on a part that leaks flammable fluid lights the leak (a lighter or a torch held at a gas jet): it burns, or goes off by its `explodes.chain`. The renderer ends a leak when its opening is closed.
- 1b1d611: Per-caliber penetration table in `game-weapons` (`AMMO`, 50 loads, `arsenal.loadOf`, `weapon.setAmmoKind`, `ArsenalOptions.ammo`): per calibre and kind of round
  (fmj, hp, ap, buck, slug, birdshot, incendiary, tracer...) the core and jacket, the mass and speed when they differ, the energy and the millimetres of steel,
  concrete, brick and wood it goes through. The shot carries `ammo`, `penetration`, `incendiary` and `tracer`. `game-contracts`: `Hit.penetration`, `Hit.incendiary`,
  `Hit.tracer`, `Hit.ignition`, `shotExtras(shot, distance)` (the penetration scaled by the energy left) and `shotToHit` passes them. `game-destruction` reads
  `Hit.penetration` by material class (`MaterialDef.penetrationClass` / `penetrationScale`), keeps `Hit.piercing` as the energy-rule fallback and reads no calibre
  names: `PIERCING_BY_KIND`, `PIERCING_BY_CALIBER` and `piercingOf` are removed (breaking). `shoot` takes `{ penetration, piercing, ... }` or a bare piercing factor.
  `game-test-room` passes the round of the shot to the world.
- 9f7dadf: The grenade correction is always on: `breach.blastReach` is removed (breaking, it was off by default). A blast opens a breach only within 0.12 m per
  cube root of kilojoule of the part (`BREACH_BLAST_REACH`), with no flag and no second path. The `gas_explodes` scenario of the `house-scenarios` golden was
  regenerated: the window, 2.3 m from the gas bottle (60 kJ reach 0.47 m), no longer shatters on the blast (the breach does not reach it).
- d610199: A normal bullet that goes through a fuel tank, a jerrycan or a gas bottle now only leaks; it no longer blows the tank up by itself. The leak lights with a spark of a
  hard round on steel, an incendiary or tracer round, a fire near (a burning part or fuel stain) or a blast, and then the usual fire and explosion run.
  `game-contracts`: `IgnitionRules`, `DEFAULT_IGNITION_RULES`, `resolveIgnitionRules`, `ignitionChance`, `fillFactor`, `sparkTargetFactor` (the container side: a fill curve where a full
  tank mostly leaks and a nearly empty one lights easiest, what a spark needs to strike, the fire near). `game-weapons`: `rules.ignition` (chance of the core and the jacket of the round,
  built from the ammo table, plus the flame of incendiary and tracer) and `ammoIgnition`; the shot carries `ignition`. `game-destruction`: `DestructionOptions.ignition`, the roll in the
  ballistic hit of a container of `gas` or `fuel`, fire near and blast. `game-vehicles`: `VehicleDestructibleOptions.fuel` (starting level) and `ignition`; the `E > 1500` rule that
  heated the tank is gone. `game-vfx`: `vehicle_leak` is now the leak without the fire and the blast, and `vehicle_leak_ignited` is the whole Garagem sequence. `game-vehicles-three`:
  `defaultEffectIds.leakIgnited`, asked when the tank catches fire.
- fa6ea00: Structure: a slab or beam is held by the sum of its supports (documented and tested: four columns share the load, each loss moves it to the rest, the
  slab falls when the capacity left is less than the load). New world option `structure: { safetyFactor }` (default 1) multiplies every load before it
  meets the capacities. `game-floorplan-three`: `SpecimenDef.sizing` (`safety`, `redundancy`, `safetyOthers`) sizes a specimen; the frame house of the
  area (`house_casa_portico`) is sized at 0.72 / 0.97 (four pillars: one lost 0.96, two lost fall), so `house_two_pillars` passes with the team's own
  sequence (two pillars) in the real room, and the extended hit sequence the module used as a workaround is gone.
- 024d0e8: Real structure (T10, steps 1 and 2). `game-contracts`: `PartSpec.structure.rebar` (`TensionRebar`: `ratio`, `yieldMPa`, `cover`), `PartState.flexure`
  and `PartState.cracked`. `game-destruction`: concrete (C25) and ceramic brick get `MaterialDef.strength` and capacities from the real strengths
  (NBR 6118, NBR 16868-1 slenderness, reinforced columns `0.85 fck Ac + As fy`), so an overloaded bearing wall crushes at the ground floor first;
  beams and slabs with `structure.rebar` bend (`structure.flexure`, scope `'rebar'` by default): the tension face cracks under a blast and the steel
  holds, a plain beam snaps, yielded steel past 10° hinges and the part falls in one piece; `sizeRebar`, `bearingWallThickness`, `buildFrame({ rebar })`;
  `rebar` joints of reinforced parts no longer wear under blows. Documented capacities change (a 30 x 30 cm concrete column now 203 t, a 20 cm brick
  wall 41 t per metre). `game-floorplan-structure`: `toDestructibleSpec({ rebar })` (off by default) declares and sizes the steel of concrete beams
  and slabs (`REBAR_RATIOS`).
- 20cc300: Skyscraper typology (T10 §11), built from the tower systems, soil, piles and wind of the earlier steps. `game-floorplan-structure`: `buildSkyscraper`,
  `skyscraperLayout`, `SKYSCRAPER_DEFAULTS` (storeys, height, bays, facade, plant floor every N, damper, wind, soil, piles, all options), `pilesFor` and
  `PILE_DEFAULTS` (piles sized by the load and the soil), `addPunchedFacade`, relay mechanical floors in `buildTower` (`mechanical.every`), and the room-level
  plan helpers `towerPlate`, `towerFloors`, `exteriorWindows`. `game-floorplan-commercial`: the `office_tower` template (`officeTowerTemplate`,
  `OFFICE_TOWER_DEFAULTS`, `buildOfficeTower`), the `office_open` library. `game-floorplan-residential`: the `residential_tower` template, the `living_tower`
  library and the zone `zt` (towers, 80 storeys, 320 m). Both packs now depend on `game-floorplan-structure` (peer). `game-urban`: opt-in `towers` option
  (`createUrban({ towers })`, off by default and then byte-identical): tall buildings of the block or avenue drawn as towers of the office and residential
  presets, with `minHeight`, `presets`, `mast` and a `provider`; the pack `TOWER_PATTERNS` adds the `financial_district` avenue. `game-destruction`:
  `verticalBarCount`, so a wall or column holds in tension every bar its spacing puts in (the drawn cage is capped; the capacity was not following it, and
  the walls of the core of a tall tower failed in tension). `game-floorplan`: the walkability grid tests only the walls near the room (same result, a tower
  floor no longer costs seconds).
- d24de8a: Soil and foundations (T10 §8). `game-contracts`: `DestructibleSpec.soil` (`SoilProfile`, `SoilLayer`), `PartSpec.structure.pile` (`PileSpec`),
  `ObjectState.soil` (`SoilState`) and the `settle` event. `game-destruction`: soil classes with the NBR 6122 basic pressures (`SOILS`), footings as
  elastic-plastic springs (subgrade modulus of a rigid footing, safety 3), piles by Décourt-Quaresma (`pileCapacity`, `pileLength`), and the object as a
  rigid body on them with the 1/200 out-of-plumb and P-delta: it settles, a heavy building on soft soil sinks, leans and tips over, on piles to firm
  ground it holds; `buildFrame({ footing, raft, piles, soil })`; option `soil` (`SOIL_DEFAULTS`). Off unless a spec has `soil`. `game-destruction-three`:
  draws the settlement and tilt under a `destruction-soil` node. `game-floorplan-structure`: `toDestructibleSpec({ soil, foundation, piles, soils })`
  puts the house on a raft (with piles) or on footings under each wall (`RAFT_THICKNESS`, `PILE_AREA`).
- cd2d333: Building systems of tall buildings (T10 §9). `game-contracts`: `PartSpec.contains.outflow` (the direction a fluid leaves a hole: roof water runs
  down). `game-destruction`: `buildFrame({ continuousColumns, columnCage, roofThickness })` (a 20-storey frame stands on continuous columns).
  `game-floorplan-structure`: `buildTower` and `addCore` (reinforced concrete shear-wall tube with stairs and elevator shafts, the strongest part in a
  blast), `addCurtainWall` (glass hung from the slab edges, shatters in large shards), `addFlatRoof` (screed sloped to the drains, EPDM membrane that
  leaks when punctured), `addMechanicalFloor` (elevator machines, water tank, chillers in the load), with `*_DEFAULTS`, `coreSize` and `towerWater`.
- e9a0932: Structure, step 4: wind and sway (gap 5). New world option `wind` (off by default, so nothing changes without it): NBR 6123 pressure that grows with
  height, drag, a wall-and-frame lateral system (walls as a cantilever, columns and T-beams as a shear frame), top deflection and drift against H/500,
  overturning, axial forces from the wind moment, a gusting sway with a tuned mass damper, `world.setWind`, `ObjectState.wind` and the `sway` event.
  `sizeStructure({ wind })` sizes for it; the wind moment tilts buildings on soft soil. `game-floorplan-structure`: `addTunedMassDamper`,
  `DAMPER_DEFAULTS` and `buildTower({ damper, wind })`. Every number is an option with a default and its source in the T10 spec section 10.
- 0e27281: A `tie` joint (rope, cord, canvas lashing) now only bears load when the supported part hangs below the part it is tied to (a lamp from a ceiling). A rope to a stake in the ground, or to a pole beside the canvas, no longer holds anything up, so a tent whose poles are cut collapses even though its guy ropes and stakes are intact. Hold a canvas up with `resting` (or another pushing joint) on its poles, and keep the ropes as `tie`. `hinge` and `clip` are unchanged (they hold from the side).

### Patch Changes

- e4663e1: A structural part that never had a support path (the spec leaves it floating, for example an upper floor resting on a wall that is only a `partition`) is no longer reported as collapsed by the first unrelated loss. It used to sit in its own unanchored group from the start and fall as soon as any column broke (a houses frame lost 64, 22 and 3 parts to a single pillar this way). Such parts are now held by their joints like non-structural ones and still fall with whatever they hang on.
- 89807ec: Houses and buildings of concrete are real structures in flexure (T10 §12). `game-floorplan-structure`: `toDestructibleSpec` cuts each concrete slab into panels of at most
  `maxSpan` (5 m) with real beams (`h = span / 10`, at least 25 cm), slabs of `L / 40` (at least 10 cm for a floor, 8 cm for a roof), 20 cm pillars where a beam or bond beam
  spans more than `maxSpan`, and lintels and bond beams as deep as their span (`slabPanels`, `SLAB_PANEL_DEFAULTS`, `resolveSlabPanels`, `applySlabPanels`, `slabPanelView`,
  `beamSpan`, `beamDepthFor`); `StructurePart` gets `footprint` and `slab`. The tension steel is now declared and sized by default (`rebar: true`; `rebar: false` or
  `slabPanels: false` give the spec the Visor de casas 3D describes), so the 28 typologies stand at rest and losing one pillar of a framed house no longer drops its slab.
  `game-floorplan-three`: a house bound to a destruction world is drawn by slab panel (floors, ceilings and flat roofs per panel), without a world it is drawn as before; the
  test area's `house_two_pillars` loses the two pillars at the ends of one side. `game-destruction`: a blunt blow on the terrain (an anchored part tagged `terrain`) no longer wears
  the joints of every wall standing on it.
- d032102: A bullet that punches through a thin ductile sheet (5 mm or less) now also dishes it around the hole: a `dent` event whose depth grows with the shot's energy.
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

## 0.7.2

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0

## 0.7.1

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0

## 0.7.0

### Minor Changes

- 968d7df: Shelter, fragment hits and confinement for blasts (`DestructionOptions.blast`, `explode(..., options)`, explosive `Hit`), all off by default and with every number an option; `Hit.piercing` and `piercingOf` (soft lead does not go through steel on energy alone); `breach.blastReach`; glass `damageScale.shelter`. `tests/beams-and-columns.test.ts` documents real calibres against beams and columns.

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0

## 0.6.1

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0

## 0.6.0

### Minor Changes

- aa2c014: `game-destruction-three` draws blasts and fires with the effects world (T5.1f). A new `RendererOptions.vfx` takes the world the host shares (stepped by the host's `VfxRenderer`); without it the renderer makes its own world and `game-vfx-three` layer and steps them in `update`, so existing callers keep working. An `explode` event plays `ev.effect ?? 'generic'` (the M67 scaled by `radius / 15`; an id the catalogue does not know falls back to it), the five old bursts and the point light are gone, and a burning part gets one `vfx.fire` that follows it and stops when the part stops burning. `explode(point, energy, radius, options?)` takes `{ effect, direction, visual }`; `visual: false` keeps only the shove and the sound. `RendererOptions.explosionLight` is removed (the light belongs to the effects world) and `RendererOptions.camera` is new. Debris, sparks, ash, steam, drips and leaks go through the shared sprite pool (see `t5-1fg-sprite-pool`).

  `game-destruction` gets `blastFrontSpeed` (default off): glass an explosion reaches breaks `distance / speed` seconds later, in `update`. The `explode` event now carries `effect` from `explodes.effect`.

  `game-vfx-three` names its puff, spark and glow meshes (`vfx-puffs`, `vfx-sparks`, `vfx-glows`) and draws blank mark textures when there is no DOM, so it runs headless.

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0

## 0.5.0

### Minor Changes

- 9e58b50: Contratos de parede em camadas e estágios de dano (todos opcionais): `PartSpec.layers` (`SurfaceLayer`), `reinforcement` (`Reinforcement`), `units` (`PartUnits`) e `breach` (`PartBreach`); `PartState.stage` (`DamageStage` 0 a 3), `stripped` e `opening`; `Fragment.marks` (`FragmentMark`); eventos `spall`, `stage` (com `opening` e `fragments`) e `expose`. `checkSpec` valida os campos novos. Módulos existentes compilam sem mudança.
- 95c4bdd: Paredes em camadas, estágios e armadura. Registro de montagens (`ASSEMBLIES`, `registerAssembly`, `assemblyPart`) com as 8 paredes de medida real (tijolo rebocado, bloco, concreto armado, drywall, madeira, tronco, chapa e vidro). Penetração soma `penetration x espessura` de cada camada, a camada de fora lasca primeiro (`spall`). Estágios 0 a 3 com brecha (0,25 m² dentro de 0,55 m: fragmentos do tamanho da peça, abertura, a peça fica; `stage`), gaiola de armadura (`expose`, `stripped`, capacidade residual, colapso progressivo por sobrecarga, corte com maçarico ou serra) e furos que ficam nos fragmentos (`Fragment.marks`). `sizeStructure` ganha `redundancyRoles` e `safetyByRole`. `DestructionOptions.breach` (`radius`, `blastFactor`). Goldens próprios em Node 22 e 24 (`@adatechnology/golden-tool` como devDependency).

### Patch Changes

- 76d15b6: Contrato do corpo vivo (fase 4): `body.ts` com `BodySlot`, `SegmentKind`, `BodyRegion` e `MISSING_BITS`; `Hit.mass`, `Hit.cut` e `Hit.part`; evento `body`; `ObjectState.body`. `Shot.mass` (gramas do projétil) sai das armas e `shotToHit` copia para o `Hit`. O `game-destruction` ganha o rótulo do evento `body` nos dois idiomas.
- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0

## 0.4.2

### Patch Changes

- Updated dependencies [572f2fa]
  - @adatechnology/game-contracts@0.7.0

## 0.4.1

### Patch Changes

- Updated dependencies [bd41a66]
- Updated dependencies [16c1453]
  - @adatechnology/game-contracts@0.6.0

## 0.4.0

### Minor Changes

- 76ae86f: Chain reaction of explosives (A11). A part with `explodes.chain` is set off by a bullet, fire or a blast within reach and explodes after the delay of that trigger (fixed or drawn from the seed); the world emits `primed` and then `explode`, a part goes off once, blasts resolve in order of time and the delays count from the blast that armed the part, so the timeline does not depend on the `dt` of `update`. `explosivePart(explosive, part)` builds the part from an `ExplosiveDef` of `game-weapons` (fuel barrel, car tank, propane, pump, station tank). A bullet or a blast that would have destroyed such a part now arms it instead. `game-destruction-three` draws the fire of a part primed by a shot or fire.

### Patch Changes

- 04929d4: A call that sets off many parts at once (a blast that fails more than 64 charges) now resolves every blast it queued before returning, instead of leaving the rest for the next call and shifting their effects in time. The loop ends because a part goes off once and is primed once.
- Updated dependencies [d10c7f7]
- Updated dependencies [a569662]
- Updated dependencies [b3a5d99]
- Updated dependencies [9666008]
- Updated dependencies [9666008]
- Updated dependencies [f4da1a6]
- Updated dependencies [c0fcb62]
- Updated dependencies [85ac930]
  - @adatechnology/game-contracts@0.5.0

## 0.3.2

### Patch Changes

- Updated dependencies [71fb367]
  - @adatechnology/game-contracts@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [6022fe5]
  - @adatechnology/game-contracts@0.3.0

## 0.3.0

### Minor Changes

- 4babeca: Overloaded structures now fail on a game-feel timescale. The overload damage was proportional to the excess alone (`(stress - 1) * maxHp * 0.5` per second), so a part at stress 1.02 took about 100 s to give way and a cascade of slightly overloaded columns took 30-70 s. It is now `min(0.6, 0.12 + 0.8 * (stress - 1))` of `maxHp` per second: stress 1.02 gives way in about 7 s, 1.1 in 5 s, 1.5 in 2 s and anything above 1.7 in 1.7 s (it was 0.3 s at stress 8: very high stress is slightly slower now). Still deterministic. Hosts that tuned capacities around the old timing may see structures fall sooner.
- 463c9cc: Thin brittle shells that shatter now break on the first bullet. For materials with `fracture: 'shatter'` (glass, ceramic) ballistic damage is multiplied by the same `fragility(ductility, thickness)` factor that blunt hits already used: a 9 mm (about 500 J) now shatters a 4-6 mm window pane in one shot (a 5 kg pane took 6 before), a 2 cm glass block takes 4 (15 before) and a 5 cm block 8 (38 before). Ductile materials, shells 2 cm or thicker (factor up to x4.7 only for glass) and `crumble` materials such as tempered glass are unchanged apart from the thickness term. The test room scenario `glass_shatters` now expects the first shot.
- 5603151: New part status `'collapsed'` (added to `PartStatus`). Every part that is reported in a `collapse` event and was not already broken, melted or ash gets `status: 'collapsed'` instead of staying `intact`/`damaged`; it is kept by `serialize`/`load`, cleared by `reset`, and the part becomes `broken` if it later fractures. `partStatus` locale tables gained `collapsed` (`desabado`). A collapsed part still exists as a piece, so code that treats `broken`, `melted` and `ashes` as lost needs no change; exhaustive switches over `PartStatus` need a new case.
- d913ace: New `sizeStructure(spec, { safety?, redundancy? })`: runs the world's own load solver on the intact spec and returns a copy where every structural part has `structure.capacity` set so its at-rest stress equals `safety` (default 0.65). With `redundancy` (for example 0.97) capacities are raised so that losing any single column keeps every other part at or below that stress (N-1 design). Parts without `structure` are left unchanged. Replaces hand-calibrated capacities.

### Patch Changes

- Updated dependencies [4babeca]
- Updated dependencies [5603151]
  - @adatechnology/game-contracts@0.2.0

## 0.2.0

### Minor Changes

- cbcbd82: Slash (blade) damage now follows the part's cross-section instead of its whole mass. A cut only goes through a slice of the part, so on a part longer than 1 m slash damage is multiplied by its longest dimension in metres (at most 50): a 6.8 m trunk costs as much to cut as a 1 m log of the same diameter, and cutting effort grows with the section area. Parts up to 1 m long are unchanged. A long trunk no longer takes thousands of axe blows. Blunt, ballistic, explosive and fire damage and joint wear are unchanged. Hosts that tuned slash damage on parts longer than 1 m (trunks, beams, poles) may need to retune.

## 0.1.1

### Patch Changes

- 745e342: Document that `state()` / `part()` return live read-only views and add `snapshot(id)`, a deep copy of the object's state.
- cc23a66: Ballistic hits now only wear the joints of the part they hit, scaled by the energy that part absorbed (a bullet that goes through transfers little), instead of opening every joint near the entry point. A joint that opens now stays listed in `state(objectId).joints` with `open: true` and `openedBy`, even after `splitGroup` moves its parts.
- d727a0c: Retune `green_wood`: an axe fells a 15 cm trunk in about 9 blows and a 30 cm trunk in about 36, a machete cuts a 3 cm branch in one, and 9 mm bullets only chip it (`damageScale.ballistic` 0.1).
- f1e3349: Slash joint wear now measures from the hit to the joint's contact region (not its centre), with a reach of max(6 cm, half the smaller part's smallest dimension), so an axe on a thick trunk next to a branch joint wears it.
- fd82f4a: `world.nearestJoint(objectId, point, maxDistance?, tool?)` takes an optional tool kind and then returns the nearest joint that tool can undo (falling back to the nearest joint of any kind only if none qualifies), so a wrench aimed at a wheel picks the hub bolt instead of the tyre clip. The test room's disassemble tool now passes its tool kind.
- 632a45a: Add `DestructionWorld.setPartPose` (and the optional `DestructibleImpl.setPartPose`) so animated parts keep their collision and raycast shape in sync; the test room calls it for every animated part.
- Updated dependencies [930b9ab]
- Updated dependencies [632a45a]
  - @adatechnology/game-contracts@0.1.1

## 0.1.0

### Minor Changes

- 1691ef2: New package `@adatechnology/game-contracts` (global `GameContracts`, no runtime dependencies): the destruction contract (`DestructibleImpl`, `IMPACT_CONTRACT`, `checkDestructible`, `checkHit`, hits, events, state), weapons (`Shot`, `Use`, `shotToHit`), fluids (`ContainerSpec`, `LiquidId`, `ItemUseDef`), item animations (`AnimationClipSpec`, `checkAnimation`) and the `TestableModule` a module hands the test room. The destruction, destruction-three, weapons, fluids and test-room packages depend on it and re-export the moved types, so existing imports keep working; their IIFE bundles now include the contracts. `game-test-room` gains `room.loadModule(module)` (items under the module group, scenarios as buttons, contract checks written to the log), `room.playAnimation` / `room.animations()` with an animations panel, and `TestRoomItem.impl` / `animations`. `game-destruction`: collapse events are computed after all losses (never for a broken part), brittle thin parts break from drops (`fragility`), and `checkDestructible` takes its material ids from the built-in table. `game-destruction-three`: `hardLanding` syncs the transform before the hit and `Piece.localCenter`. `game-fluids`: tap API (`addTap`, `setTap`, `removeTap`, `taps`, `tap` event).
- 5feff74: Initial release (0.1.0): engine-agnostic, deterministic destruction model. Materials as data decide how parts dent, get holes, crack, shatter, splinter, crumble, tear, burn, melt and come apart at their joints; ballistic, blunt, slash, explosive, fire and heat damage; tool-based disassembly; fluid leaks; serializable world; `en` / `pt-BR` locale table. Also: structural integrity (load solver, overload cascade, directional supports, collapse, `buildFrame`) and the `DestructibleImpl` contract with `register` and `checkDestructible`.

### Patch Changes

- Updated dependencies [1691ef2]
  - @adatechnology/game-contracts@0.1.0
