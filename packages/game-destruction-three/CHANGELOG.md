# @adatechnology/game-destruction-three

## 1.13.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-destruction@0.47.2
  - @adatechnology/game-vehicles@0.15.2
  - @adatechnology/game-audio@0.16.13
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-shapes@0.7.2
  - @adatechnology/game-terrain@0.9.31
  - @adatechnology/game-vfx-three@0.12.5

## 1.13.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-audio@0.16.12
  - @adatechnology/game-destruction@0.47.1
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-shapes@0.7.1
  - @adatechnology/game-terrain@0.9.30
  - @adatechnology/game-vehicles@0.15.1
  - @adatechnology/game-vfx-three@0.12.4

## 1.13.0

### Minor Changes

- 22f8efd: O poste de concreto da rede é um tubo centrifugado oco, não uma caixa maciça.

  - `game-urban`: o perfil do mastro era só um rótulo (`concrete_double_t`); todo mastro de concreto era um cilindro maciço de 4 lados, desenhado como prisma quadrado e posto no mundo como caixa. Agora o poste de concreto da rede (`concrete_distribution_double`, `riser_pole` e o poste da rua `DISTRIBUTION`) é `concrete_circular`: redondo, cônico (20 mm/m), 190 mm no topo (Neoenergia DIS-ETE-011 rev. 06, Tabela 2, C-19 de 600 daN), oco com a base aberta (4.2.2.3) e parede `SPUN_POLE_WALL` de 50 mm (escolha de desenho: o mínimo que guarda a gaiola com 15 mm de cobrimento dos dois lados, 4.3.5.1; nem a especificação nem as fichas achadas dão a parede). `isCastTube` diz qual peça é tubo; `castInStretches` marca os trechos (`stretchOf`) e não os assenta de novo.
  - `game-destruction`: um cilindro com `thickness` abaixo do raio é um membro tubo (`ringSectionOf`): os blocos são só os da parede, as barras ficam no meio da parede (`rebarBars` com o anel) e o estribo é circular, a seção que resiste é o anel, um tiro fura a parede, atravessa o oco e atinge a parede de trás por dentro, e um raio que passa por uma brecha encontra a parede do outro lado, não o ar do oco.
  - `game-shapes`: exporta `latheBoxes` (o anel de caixas de um torno oco).
  - `game-shapes-three`: `tubeGeometry` monta o tubo (face de fora, face do oco, anéis das pontas) inteiro ou com células da parede arrancadas (`TubeGaps`): cada célula fica aberta até o oco e a parede quebrada fecha os lados da brecha onde ainda há parede; `userData.tube` guarda de onde o tubo foi montado.
  - `game-destruction-three`: o bloco que um tiro ou uma carga arranca da parede de um tubo (`isTubeGeometry`) abre a célula dela no desenho (`holeTubeMesh`: o tubo é montado de novo com a brecha, o oco aparece por ela) e tira a altura da brecha da caixa de colisão daquele lado; antes o renderizador pintava uma mancha na face, que escondia o oco.
  - `game-urban-three`: o mastro é desenhado como tubo (`mastTubeGeometry`, que agora é o `tubeGeometry` do game-shapes-three, nas três vias: instâncias da rua, peças modulares e o objeto do poste) e colide pelo anel da parede (`mastTubeSolids`), sem caixa no oco.

### Patch Changes

- e2d3525: Um buraco que chega à ponta de um tubo leva a ponta junto (o anel ficava desenhado no ar). O bloco arrancado de um poste tira do corpo só a largura dele. O gerador portátil é uma peça só. O bloqueio desce a luva ao tronco quando o soco não alcança o rosto, e o passo lateral abre os braços. O avatar do manequim mora em `src/avatar`. As pistolas montam em um terço do tempo: cilindros, guarda-matos e medidas são feitos uma vez e reusados.
- d57383c: Peça no chão que fica no mesmo lugar por 2 s (centro a menos de 2 cm, giro a menos de 1,7°) dorme onde está, junto com as peças acordadas ao redor: uma tábua pesada sobre dois travesseiros leves balançava um milímetro para sempre e a lasca em cima nunca parava (`queen_bed` em `broken-catalogue-settles`, §12).

  O estrado da cama ganha mais dois trilhos de apoio (três trilhos, como se compra): sem os trilhos laterais ele deitava em equilíbrio sobre 6 cm e balançava para sempre. Opção `calmSleep` (padrão ligada) no renderer.

- 8007d0a: Objeto apoiado que perde os pés numa explosão cai em vez de ficar parado no ar: o apoio do objeto inteiro é lido antes da primeira quebra (§12).
- 51d3001: Concreto armado quebra por uma face irregular: o membro moldado cortado (pilar, viga, poste centrifugado) perde, junto com a faixa do corte, parte dos blocos das faixas vizinhas (`breakRagged`, `CUT_RAGGED`), com os vergalhões expostos atravessando a brecha. No tubo (poste oco), o tiro deixa a cratera do cobrimento lascado em volta do furo na entrada e uma escama maior na saída (`TubeGaps.spalls`).
- 217b308: A explosão empurra na direção da onda, não mais só na horizontal. `blastDirection` (novo, `game-contracts`) é um modelo de jogo inspirado no método da imagem: soma o impulso da onda direta (raio da carga ao alvo) e o da onda que o chão reflete, vinda da imagem da carga sob o chão com 0,8 da carga (fator 1,8 da UFC 3-340-02, cap. 2, para carga de superfície em chão comum; 2,0 em chão rígido). Carga no chão perto do corpo joga para cima (8 kg a 1 m: 48°); na altura do peito empurra de lado (14–22°); longe, varre rente ao chão. Limitação: na região de reflexão de Mach (longe de carga elevada) o modelo superestima a subida (cerca de 10° a 5 m de uma carga na altura do peito).

  - Carga acima do alvo empurra para baixo; num corpo apoiado essa parte vai para o apoio (`restingVelocity`): o corpo cai ou é esmagado onde está, sem velocidade para dentro do chão. Dentro da distância de contato (0,3 m) o empurrão encolhe em vez de virar de uma vez, sem salto quando a carga passa pelo alvo.
  - Carga enterrada é lida na superfície (`chargeOnGround`), no raio e na distância.
  - `knockOf` aceita `ground` opcional (padrão: altura dos pés). `blastShove` usa a mesma regra quando o alvo diz `ground` (a superfície em que ele se apoia) e `BlastShoveOptions` ganha `groundReflection`; sem `ground` a direção é a de antes.
  - **Semântica de `lift` mudou**: agora é somado ao y do vetor unitário 3D da onda (antes, ao horizontal "para longe"). O padrão de `DEFAULT_BLAST_IMPULSE.lift` (corpos) passou de 0,15 para 0; o de `DEFAULT_BLAST_SHOVE.lift` (objetos soltos) continua 0,3.
  - A velocidade de uma carga até a altura do peito é a mesma de antes (`blastBodySpeed` no peito); acima, perde a parte que vai para o chão.
  - A multidão passa o chão de cada pessoa; o renderer de destruição passa a superfície sob cada peça ou móvel apoiado (terreno, topo fixo ou peça), e nada para uma peça no ar.

- 6d18fe4: fix(destruction-three): a round through sheet metal (gate leaf, appliance, tube) draws the kit's own bullet mark of a vehicle's skin (`holeMarkGeometry`/`holeMarkMaterial`/`bulletHoleShape` of `game-vehicles`, exported now) instead of a decal of its own (`sheet-puncture.ts`, removed); the car's exit mark and `EXIT_SPREAD` are shared too
- 930e652: perf(destruction-three): a grade de superfícies só é refeita quando o círculo de uma superfície passa a cobrir outras células, não a cada medida com peça acordada
- 2e8dc00: O desvio (sag) desenhado num móvel some quando a estrutura que cedeu deixa de existir (último apoio quebrado, pedaço que se soltou, móvel que caiu ou tombou). A tábua cai a partir da pose em que estava desenhada, sem salto, e o que resta da curva some em 0,25 s; a colisão é medida com a tábua já reta, então ela repousa encostada no que desenha. Antes, o tampo caído no chão era desenhado até 16 cm abaixo do piso. O móvel que só balança nos pés que restaram continua desenhado como a estrutura cedeu. A pérgola que perde um pé tomba a cerca de 45° e passa a ser desenhada reta, sem a curva.
- c4d0206: As peças quebradas assentam. O contato de uma quina arredondada usa a superfície arredondada, a emenda entre duas lajes do piso é piso plano (a lata não salta, a caixa atravessada fica deitada) e o amortecimento do rolamento age em volta do pé da peça (`Rolling.parts`: só as partes redondas rolam). O retalho apoiado num caco e no lado de algo mais alto fica como está, em vez de tombar e ser deitado de novo para sempre.

  - Uma peça que ganha outra forma deixa de girar com a medida da forma antiga (a conta era guardada pelo endereço da forma, que o motor reaproveita): a mesma cena sai igual em qualquer máquina.
  - Uma pilha posta para dormir não é mais acordada para sempre por um apoio lido de outra pose, nem por uma peça que já ficou parada numa rampa segura por outra.
  - O carro que bate em algo fixo entra no máximo 5 cm nele, de onde quer que o último passo tenha partido.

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

- cec636c: O aquecimento de shaders desenha efeitos e cena sem corte de frustum (o corte volta mesmo se o `stop` do efeito lançar erro), toca os efeitos em cada estado de névoa e nomeia pela chave do three (`linkedKeysSince`) os programas que ainda ligam depois dele. As marcas de pedra, placa e arranhão nascem com a cor por instância; os probes da destruição incluem a lasca de pano rasgado e o material do hospedeiro com cores por vértice.
- fc84838: O furo do mundo (`Hole`) diz o calibre do projétil e até onde ele entrou (`caliber`, `penetration`: o caminho quando atravessa; senão a regra que o parou, linear ou NDRC modificado). No tubo, a cratera de entrada esmaga no meio um túnel da largura do calibre até a profundidade da penetração (NDRC: cratera e depois túnel), e a escama de saída é o tronco de cone do tampão de cisalhamento (lado reto do túnel à borda), escolhida por `TubeCrater.exit` e não pela face. As chaves das lascas cobrem uma parede de qualquer espessura.
- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [e2d3525]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [ac0e219]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [0d2ec08]
- Updated dependencies [217b308]
- Updated dependencies [6d18fe4]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [a3c6215]
- Updated dependencies [22f8efd]
- Updated dependencies [9120d6c]
- Updated dependencies [e8165ee]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
- Updated dependencies [626e134]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-render-three@0.8.0
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-destruction@0.47.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-vehicles@0.15.0
  - @adatechnology/game-physics@0.14.0
  - @adatechnology/game-audio@0.16.11
  - @adatechnology/game-vfx@0.25.4
  - @adatechnology/game-vfx-three@0.12.3
  - @adatechnology/game-terrain@0.9.29

## 1.12.10

### Patch Changes

- b634e59: Tiro em metal (folha do portão, poste e tubo de aço, chapa): o furo, a mossa e as faíscas de um tiro tocam uma vez o efeito de impacto em metal do kit (`impact_bodywork`, pelo mapa de eventos `hole`/`dent` da família `metal`): faíscas em risco pelo caminho refletido, clarão e lascas da tinta e do aço, no lugar dos pontinhos genéricos.
- d14d484: Marcas de tiro no reboco (bugs-rua R34). game-floorplan-three: a peça de alvenaria ou concreto que a casa desenha rebocada (pilar do portão, pilar dentro da parede ou do muro, viga de cinta, chapim, laje) leva no mundo de destruição a mesma camada de reboco das paredes (`brick_wall_plastered`, 2 cm, em todas as faces); o tiro tira o reboco antes de chegar ao concreto, como na parede. O pilar desenhado dentro da parede usa o acabamento da parede em que está (`drawnIn`). game-destruction-three: a cratera do tiro num material que forma cratera (concreto) sob o reboco é desenhada mesmo quando a casa recorta o reboco ela mesma.
- Updated dependencies [b634e59]
- Updated dependencies [3553933]
  - @adatechnology/game-vfx@0.25.3
  - @adatechnology/game-destruction@0.46.1

## 1.12.9

### Patch Changes

- 622e172: Portões: furo de bala na folha (chapa e tubo de 1,5 mm, antes um bloco de aço da profundidade da caixa) com a saída na última face desenhada, e nenhum colisor de portão, automatizador ou folha que caiu continua parando quem anda.
- 27b8380: Marcas de tiro (bugs-rua R34, R35). game-destruction: a cratera da face nua diz a face em que está (`normal` do `spall` de camada -1) e tem o tamanho da cratera que o tiro abre numa unidade (`craterAcross`: 6 cm pistola, 10 cm fuzil), não 22 cm. game-destruction-three: cratera e lasca de reboco irregulares (contornos compartilhados `crater-look.ts`, girados, esticados e dimensionados pelo tiro, nada criado por tiro em face plana), com a borda de material novo e o fundo escuro; o furo em alvenaria e concreto é irregular; a cratera no concreto ou tijolo sob o reboco que a casa desenha também é desenhada; marca sem face desenhada perto não é desenhada (nada no ar ao lado da peça); a mancha perto da borda encolhe até ficar na face; `reseatMarks` leva para o tijolo as marcas do reboco que caiu, ou as tira quando nada fica atrás. game-floorplan-three: o recorte da casa chama `reseatMarks` depois de pintar o recorte.
- Updated dependencies [ece2677]
- Updated dependencies [cf70d61]
- Updated dependencies [27b8380]
- Updated dependencies [c1a17be]
  - @adatechnology/game-terrain@0.9.28
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-destruction@0.46.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-shapes-three@0.6.1

## 1.12.8

### Patch Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- 8fd184a: A removed piece stays removed: writing `held` or `sleeping` on a handle still held elsewhere (a furniture push letting go of what a room clear removed) no longer gives it a physics body again, an invisible collider that could carry the player.
- Updated dependencies [3504524]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
- Updated dependencies [0ade197]
  - @adatechnology/game-destruction@0.45.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-terrain@0.9.27
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-render-three@0.7.3
  - @adatechnology/game-shapes@0.5.18
  - @adatechnology/game-vfx-three@0.12.2

## 1.12.7

### Patch Changes

- 5aa022f: The water of a vessel is part of the vessel: the household assembly no longer makes a solid piece of each drawn water (the fountain's two sheets were 38 kg and 7 kg of "stone" that took shots and blasts as solid parts, the well's shaft and trough water the same); each water is drawn in the group of the piece that holds it, and `game-destruction-three` drains it (hides it, restored with the part) when that piece or a wall that holds it is lost or comes off the body. The fountain is cast concrete, not stone.
- Updated dependencies [a4318d1]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-destruction@0.44.3
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-render-three@0.7.2
  - @adatechnology/game-shapes@0.5.17
  - @adatechnology/game-terrain@0.9.26
  - @adatechnology/game-vfx-three@0.12.1

## 1.12.6

### Patch Changes

- bd2c8e5: Yard and house masonry, sheet and tabletop destruction: a thin steel sheet is torn by a round or a blast by the span it really has (a stove's sheet parts no longer need a whole metre of work); a thin lining bonded flat on solid masonry bears on its backing instead of flexing as a free plate; a close blast opens the mortar beds of the bricks it reaches by the beds' own tensile strength, so a grill or hearth breaks where it is struck, not all at once; only multi-unit vertical masonry walls carry `units` (single bricks, linings and horizontal slabs break whole) and stone has its own density; `cutPlateMesh` cuts only thin plates (a block or brick chips as masonry); the camping table top is `mdf`, not a metal sheet.
- Updated dependencies [bd2c8e5]
  - @adatechnology/game-destruction@0.44.2

## 1.12.5

### Patch Changes

- Updated dependencies [b62b498]
  - @adatechnology/game-vfx@0.25.1
  - @adatechnology/game-vfx-three@0.12.0

## 1.12.4

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-destruction@0.44.1
  - @adatechnology/game-render-three@0.7.1
  - @adatechnology/game-shapes@0.5.16
  - @adatechnology/game-terrain@0.9.25
  - @adatechnology/game-vfx-three@0.11.19

## 1.12.3

### Patch Changes

- 9f6c698: Corrige a regressão do #779: as caixas substitutas (camada `vehicleProxy`) passam a morar no motor, e todo corpo dinâmico da camada `vehicle` as ganha, venha de `createBody` ou de `createVehicle`. Antes só os carros do `createPhysicalCar` tinham caixas, e o destroço atravessava os veículos do `game-vehicles-proving`. Contrato novo: `StandInBox`, `PhysicsWorld.setStandIns` (as caixas do host, no lugar da caixa em volta do casco) e `standInOf` (o corpo das caixas); `createProxyFollower` só entrega as caixas do veículo. O corpo das caixas nasce com o casco: cada casco custa um corpo a mais no motor, que conta em `maxBodies` (N carros precisam de 2N corpos) e ocupa nós da broadphase (com 200 carros, uma página de 32 KB do alocador de nós do Jolt); o limite de corpos aparece na chamada que fez o casco. As caixas acompanham `restoreState`, um casco acordado posto longe e a forma nova do casco (nova massa; sem caixas nomeadas, um corpo novo com a nova caixa em volta, que herda os pares ignorados). `readAwakeBounds` não lista as caixas. `sleepEarly` olha só os corpos acordados (lascas dormindo não custam nada por passo). `EngineStatics.has`/`covers` não contam as caixas como peça desenhada, e uma peça que muda de tipo ganha corpo novo na camada certa.
- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0

## 1.12.2

### Patch Changes

- 7023b19: Uma malha sem espessura numa parte (vidro, tela, mostrador ou etiqueta desenhados como plano; `isFlatLayer`) acompanha a superfície do corpo sob um amassado, como a etiqueta (`userData.destructionSkin`), em vez de ser amassada pelos próprios cantos: o vidro da porta do forno não afunda mais atrás da moldura longe do tiro.
- 4aa9ce5: Parte que queima até virar cinza não deixa mais um disco preto chapado no chão embaixo dela: a cinza é só a das lascas que caem de onde a parte estava e ficam onde pousam. Os discos do chão (`GroundSpots`) ficaram só para a poça do que derrete.
- 81fa24d: Um furo em material que rasga (`fracture: 'tear'`) sem capa que rasga desenha o rasgo de borda desfiada da capa, do raio que a bala rasga (`TEAR_CALIBERS`, agora exportado), com o que está atrás do pano aparecendo dentro, e o furo da bala por cima: a capa do braço, o tampo da almofada e o lençol do colchão mostram o tiro como a capa da espuma já mostrava.
- fd3b09f: A loose piece whose passable meshes declare their solids (a crown's clump cores, `userData.solids`) is held by those solids, also when they are its only box (a crown whose fruit broke off was held by the box round its leaves, under the ground, and pushed down at 7 m/s), and touches the ground by their corners. A loose piece carries the debris on it only as far as its own motion moved it in the update: a piece put somewhere (back over the ground by the engine's net) no longer throws what lay on it (a crown put back 6.8 m up flung its splinters 9 km).
- 499d75c: No plant z-fights (CLAUDE.md §13): `generate` and `buildLot` push apart, by 2.3 mm, faces closer than twice the game depth precision (a conifer's skirt now has its dark underside a centimetre below its top, a pot is closed under its soil). Leaves, flowers, spines and a hanging pot's cords of a separable plant are passable (`userData.destructionPassable`, `isPassablePiece`): shots and blades hit them, bodies go through them. game-destruction-three: a loose piece is met by its meshes that are not passable, and an object with a passable part is always tried by a ray.
- Updated dependencies [87cf302]
- Updated dependencies [b48e019]
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [fad33c8]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [49cd170]
- Updated dependencies [81fa24d]
- Updated dependencies [f9b37c3]
- Updated dependencies [c6f8819]
- Updated dependencies [a485465]
- Updated dependencies [5964d4d]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-vfx@0.25.0
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-destruction@0.44.0
  - @adatechnology/game-vfx-three@0.11.18
  - @adatechnology/game-shapes@0.5.15
  - @adatechnology/game-terrain@0.9.24

## 1.12.1

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0
  - @adatechnology/game-vfx-three@0.11.17

## 1.12.0

### Minor Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-destruction@0.43.0
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-render-three@0.5.14
  - @adatechnology/game-shapes@0.5.14
  - @adatechnology/game-terrain@0.9.23
  - @adatechnology/game-vfx-three@0.11.16

## 1.11.0

### Minor Changes

- 862a5e3: A fumaça, a poeira e o vapor batem no proxy do veículo, não na superfície desenhada. O proxy (`DestructibleImpl.proxy`, `vehicleProxy`, `MAX_PROXY_BOXES`) são até 12 caixas no referencial do `describe()`, medidas quando o veículo é montado e recolocadas quando ele vira ou afunda no referencial (capotagem, roda perdida, explosão): a carroceria cortada no começo e no fim da cabine e a cada 2 m, cada pedaço a caixa dos vértices desenhados nele, e as rodas de um lado que ficam perto uma caixa só. O raio do mundo ganha `RaycastOptions.bodies` (`'drawn'`, o padrão; `'proxy'`; `'none'`) e `RayHitInto.proxy`; `worldAirSolids` passa a ser exportado e usa `'proxy'`. Cada passo do ar diz se encontra os corpos que o host move (`ConfineMove.bodies`): partícula de vida curta ou pequena (`meetsBodies`, `BODIES_MIN_LIFE` 1 s, `BODIES_MIN_SIZE` 6 cm: as línguas do fogo, a cinza, o rastro de uma lasca, a lasca fina) passa pelo veículo e só bate no chão e no que está parado; `ConfineMove.bodies` ausente vale `true`. Um corpo sem proxy (`proxy()` devolve `undefined`) continua respondendo pela superfície desenhada. Para o jogador: a fumaça não escapa mais pelos furos de bala da lataria, e um puff pode parar um pouco fora do painel. A fumaça dentro da cabine sai pelo vidro fechado quando o host não acompanha o espaço da cabine (`trackCabinEnclosure`); a área de veículos da sala acompanha.

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-destruction@0.42.0
  - @adatechnology/game-vfx@0.24.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-render-three@0.5.13
  - @adatechnology/game-shapes@0.5.13
  - @adatechnology/game-terrain@0.9.22
  - @adatechnology/game-vfx-three@0.11.15

## 1.10.13

### Patch Changes

- 6f3726b: Explodir o carro não refaz mais a forma das peças que só se mexeram. Uma peça de veículo cujas malhas mudaram todas de pose do mesmo jeito (a carroceria balançada pela explosão, a roda na mola, o para-choque solto) devolve os mesmos triângulos com o lugar onde estão agora (`DrawnCollider.mesh.frame`). O mundo da destruição passa isso adiante sem andar vértice por vértice (`HostedMesh.frame`). O motor só move o corpo estático (`setPose`), em vez de montar outra forma de malha (`Shape.Create`). Uma peça amassada, que se separou ou cujo carro monta cascos continua sendo refeita.
- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-destruction@0.41.0
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-render-three@0.5.12
  - @adatechnology/game-shapes@0.5.12
  - @adatechnology/game-terrain@0.9.21
  - @adatechnology/game-vfx-three@0.11.14

## 1.10.12

### Patch Changes

- Updated dependencies [ffb9128]
  - @adatechnology/game-vfx@0.23.0
  - @adatechnology/game-vfx-three@0.11.13

## 1.10.11

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-destruction@0.40.2
  - @adatechnology/game-render-three@0.5.11
  - @adatechnology/game-shapes@0.5.11
  - @adatechnology/game-terrain@0.9.20
  - @adatechnology/game-vfx-three@0.11.12

## 1.10.10

### Patch Changes

- 5111b68: A fumaça de um carro em chamas não trava mais o quadro: os passos de fumaça de um quadro (fumaça das explosões, sprites e a do Workshop, a do fogo) são uma passada só (`SurfaceRay.pass`), e o veículo atualiza a árvore uma vez por passada, arquiva as malhas numa grade de mundo e lê os triângulos de uma malha grande por grupos de blocos. Mesmos acertos de antes, raio a raio. Um raio de uma passada (as sondas da fumaça, que vão até o tamanho do sopro) usa a grade do próprio mundo da destruição em vez do raio gordo do Jolt (`setRayBroadPhase`), como já faziam os passos curtos.
- Updated dependencies [5111b68]
  - @adatechnology/game-contracts@0.54.2
  - @adatechnology/game-destruction@0.40.1
  - @adatechnology/game-vfx@0.22.1

## 1.10.9

### Patch Changes

- 1111614: Uma lasca nunca termina um passo dentro de uma parte: o caminho que ela fez no passo não atravessa face nenhuma.

  - Ao fim de cada passo, o caminho da lasca (de onde estava até onde ficou, e do ponto que cada peça em movimento levou até onde ficou) é varrido contra as faces do mundo. Se atravessa uma, a lasca fica fora dela, a uma distância do tamanho dela, e perde a velocidade que ia para dentro. Antes cada etapa do pouso (a velocidade, o empurrão de uma peça, a descida do vão, o assentamento no chão) se movia por conta própria e podia atravessar uma face que a etapa seguinte não via: a folha de um livro passava por uma prateleira de 2 cm, ficava dentro do livro que caía ou parada no ar.
  - Uma lasca apertada entre a face que veio por cima e o que a sustenta, sem folga, é esmagada e some (como já era sob uma peça), em vez de ficar dentro delas. A altura do que a sustenta passa a ser lida do ponto mais alto do passo da lasca: lida de dentro do topo em que foi apertada, o topo contava como a parte em que ela nasceu e o chão lido era o de baixo.
  - Uma lasca que o piso empurra para baixo mais de 1 m/s (uma peça caiu sobre ela) é varrida na descida também, mesmo apoiada.
  - O raio que a lasca lança usa o raio do mundo sem alocar (`raycastInto`), para o passo a mais não custar quadros.
  - Uma lasca em pé sobre uma aresta estreita (o topo de um trilho, a borda de uma tábua) com uma parede do lado para onde a aresta a manda, antes era empurrada contra a parede e girava para sempre, andando ao longo da aresta (o sofá grande quebrado levou mais de 8 s para parar). Agora ela tomba para o outro lado da aresta (no máximo 4 viradas; entre duas paredes segue a regra do vão).
  - Uma lasca encunhada num vão só dorme se o que a sustenta ainda está sob ela (a mesma leitura que depois a acorda); presa só pelos lados (um canto num degrau, o meio no ar), ela solta a cunha e desce.
  - Nenhum quadro a mais aloca: o raio do passo reaproveita os vetores, e o passo no ar que o `hitWall` já varreu inteiro, sem outro deslocamento, não varre de novo.

## 1.10.8

### Patch Changes

- Updated dependencies [c2ccf16]
- Updated dependencies
  - @adatechnology/game-vfx@0.22.0
  - @adatechnology/game-vfx-three@0.11.11

## 1.10.7

### Patch Changes

- 198bcb7: O destroço não sobe mais na peça ao lado nem se arrasta preso num vão.

  - Uma lasca só é posta em cima de um destroço ainda em movimento quando está de fato sobre a face dele, com o meio acima dessa face. Antes ela era posta no canto mais alto da peça, mesmo estando embaixo da ponta erguida de uma tábua inclinada, e as lascas de um guarda-roupa subiam umas nas outras até 0,7 m.
  - Uma lasca que desliza contra uma peça mais alta que ela a encontra como parede. Antes ela subia os 2 mm da lateral, escorregava de volta para a primeira peça e ficava indo e voltando para sempre.
  - Uma lasca presa num vão mais estreito que ela fica presa até que algo a mova. Antes ela era solta a cada passo, deitada no chão, empurrada contra a lateral e presa de novo, e assim se arrastava pelo vão.
  - Uma lasca fina que para num vão mais estreito que a sua extensão (uma folha de livro entre a lombada e o fundo da estante) é girada o mínimo até caber entre as duas faces, sem canto em nenhuma, e desce pelo vão até o que realmente a sustenta, medido pelos cantos mais baixos. Antes era posta no meio do vão como veio, com os cantos de baixo 1 a 4 mm dentro do fundo e fora da prateleira, e ficava "pendurada" no ar. Uma lasca mais grossa que o vão, vinda de fora, não entra: encontra o par de faces como uma parede. Um destroço preso numa fenda de pé não serve de apoio a outro, e uma lasca presa solta quando uma das faces some.

- Updated dependencies [383663d]
  - @adatechnology/game-contracts@0.54.1

## 1.10.6

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-destruction@0.40.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-render-three@0.5.10
  - @adatechnology/game-shapes@0.5.10
  - @adatechnology/game-terrain@0.9.19
  - @adatechnology/game-vfx-three@0.11.10

## 1.10.5

### Patch Changes

- Updated dependencies [8d2de71]
  - @adatechnology/game-destruction@0.39.0

## 1.10.4

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-destruction@0.38.3
  - @adatechnology/game-render-three@0.5.9
  - @adatechnology/game-shapes@0.5.9
  - @adatechnology/game-terrain@0.9.18
  - @adatechnology/game-vfx-three@0.11.9

## 1.10.3

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-vfx@0.21.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-vfx-three@0.11.8
  - @adatechnology/game-destruction@0.38.2
  - @adatechnology/game-render-three@0.5.8
  - @adatechnology/game-shapes@0.5.8
  - @adatechnology/game-terrain@0.9.17

## 1.10.2

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-destruction@0.38.1
  - @adatechnology/game-render-three@0.5.7
  - @adatechnology/game-shapes@0.5.7
  - @adatechnology/game-terrain@0.9.16
  - @adatechnology/game-vfx-three@0.11.6

## 1.10.1

### Patch Changes

- 950fc0c: A física dá o mesmo resultado no Node 22 e no 24:

  - A energia que a estrutura do móvel solta ao perder um pé agora sai direto da mudança (½ dᵀKd + dᵀ(Ku − L)), e não da diferença de dois potenciais grandes, cujos últimos dígitos mudavam com a ordem das somas e com a versão do Node.
  - Uma lasca que escorregaria de uma quina para dentro de uma parede encosta nela e para.
  - Uma lasca presa num vão mais estreito que ela fica presa no meio do vão, em vez de ser jogada de um lado para o outro.

- e3e0eab: A long piece is at rest only when its far end has stopped too (`isStillMotion`: each corner of its box under the same 0.12 m/s as its middle, by the speed the corner really has), and while it is on the ground, slow at its middle but still swinging, it is kept awake in the engine: a 4.4 m table rocking back on two legs was put to sleep half-way, a leg in the air (0.49 to 3.96 degrees over). A piece whose frame was counted to go over but that the engine brought back to its feet is drawn with the sag it was counted to have, once it sleeps upright.
- fd2ae21: Móvel que cede (spec 023): o que está empilhado em cima do que está no móvel passa a pesar nele (`restingOn` só contava a peça que encosta no tampo, então cinco caixotes davam a mesma flecha que dois), e o tampo de tábuas torce como uma superfície só: `PartSettlement` ganha `turn`, o giro da seção em cada ponto, que a conta do móvel já resolvia e não entregava, e `settlementAt` o soma à distância do ponto até a linha. Antes cada tábua era desenhada reta na altura do próprio meio, em degraus de 8 mm na ponta sem pé.
- e02f71e: Uma lasca que pousa de ponta ou de quina girando em torno da linha do pé ao centro não sai mais voando: o chão para esse giro (e o que ele não deixa virar) sem passar a velocidade dele para o centro. Uma ripa de 1,73 m da sauna saía a 60 m/s e ia a 170 m.

  A peça que se mexe guarda o seu deslocamento num vetor cheio (não mais `new Array(16).fill(0)`, que o V8 guarda com buracos): o código de matriz do three.js não perde mais a otimização no meio da cena, e a estante com mesa cai de ~800 para ~700 KB por quadro.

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
  - @adatechnology/game-destruction@0.38.0
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-shapes-three@0.5.1
  - @adatechnology/game-terrain@0.9.15
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-render-three@0.5.6
  - @adatechnology/game-shapes@0.5.6
  - @adatechnology/game-vfx-three@0.11.5

## 1.10.0

### Minor Changes

- c418774: Plástico, papel, tecido, couro, borracha e chapa de metal quebram pela forma do material e não mais em caixas lisas: `SplitForm` ganha `plates` (plástico: placas de trincas retas e cantos vivos), `strips` (tecido, couro, borracha, papel: tiras rasgadas, com as pontas desfiadas e caídas) e `sheets` (aço, alumínio, cobre: pedaço de bordas rasgadas, dobrado num vinco), e o `FragmentSystem` desenha cada uma com formas compartilhadas (`fragment-shapes-thin.ts`). A forma vale só para o fragmento fino (o lado mais fino até um quarto do mais longo, `isThinFragment`): um bloco grosso de aço ou de plástico maciço continua bloco.

### Patch Changes

- 9dab642: Com o passo cortado no giro, o Jolt empurrava para fora de uma sobreposição n vezes mais rápido (a fração dele é por passo): um destroço feito dentro de um armário subia 0,4 m e
  um galho cortado era jogado da árvore e quebrava no chão. A fração agora é dividida pelo corte, e o empurrão por segundo é o mesmo com ou sem ele. Uma peça dormindo
  que perde uma parte (a porta de um armário) acorda o que estava sobre essa parte, que antes ficava dormindo no ar.
- 9dab642: Uma lasca que chega de lado a um destroço acordado encontra o lado dele, como uma parede, e não é mais posta em cima do topo dele. Antes, uma lasca caindo ao lado dos destroços de
  um sofá quebrado subia de topo em topo, de 0,3 a 1,3 m.
- 7a446c4: Uma peça nascida dentro de outra (uma lasca de prateleira feita dentro de um livro, destroços soltos numa pilha) é afastada só ela: a que já estava ali fica onde a física a deixou.
  Antes as duas eram afastadas, e o livro que viajava na estante caindo era empurrado 4 cm para dentro da lateral dela. Um amassado afunda a face atingida e não empurra mais
  a face de trás para fora do corpo (o livro desenhado crescia 2 cm e entrava na estante deitada sobre ele), e amassado, furo e trinca são desenhados onde foram feitos no objeto,
  não no ponto do mundo onde ele estava quando o mundo os fez (o livro já tinha voado dali quando o quadro os desenhava). Com isso, a 2000 N·s nenhum livro entra mais numa tábua
  da estante (até 2,9 cm antes).
- da7db57: O pilar armado é cortado quando nenhum bloco de uma faixa fica apoiado num bloco da faixa vizinha (tiros de cima tiram um bloco na frente e outro atrás, em alturas seguidas, e o concreto não passa mais a carga), não só quando a faixa inteira sai: o poste de entrada cai com tiros de fuzil disparados de pé na base. A marca assentada numa face curva tem os lados e os anéis calculados pelo tamanho dela e pela curva da face (contorno a menos de 0,2 mm de um círculo), com os triângulos da face separados numa grade para cada vértice testar só os que estão sob ele.
- 61122e9: The drawing of a part cut through (a pole whose bars were all cut) ends where the world cut it: the `chip` event carries `severed` (the plane), and the renderer cuts the meshes and their solids there (`severGeometry`, `severSolids`), the section closed.
- 9b4aa81: O que se apoia numa dobradiça plástica passa por todo o toco da parte cortada (todos os corpos fixos dela, mesmo os refeitos depois), não só pelo que está a 35 cm do corte: o poste com os vergalhões cortados no pé de 90 cm tomba em vez de ficar escorado no anel do topo do pé. O corpo fixo de um segundo sólido da mesma malha (chave com '+') responde pela parte que desenha.
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [cde4203]
- Updated dependencies [dfd7dd2]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [9dab642]
- Updated dependencies [da7db57]
- Updated dependencies [61122e9]
- Updated dependencies [b9a1ce3]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-destruction@0.37.0
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-physics@0.11.2
  - @adatechnology/game-terrain@0.9.14
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-render-three@0.5.5
  - @adatechnology/game-shapes@0.5.5
  - @adatechnology/game-vfx-three@0.11.4

## 1.9.2

### Patch Changes

- c090e0b: O chão queimando só redesenha o pedaço quando a queima muda um passo visível (1/64 de fuligem, 1 mm de chão comido), não todo quadro; a chama não monta objeto por célula. O pedaço do chão se preenche sem fazer nada (sem `Math.hypot`, sem caminho de geometria nova dentro do laço), e o ladrilho do chão do motor físico não refaz séries, vistas e máscara a cada ladrilho.
- 3e98ad6: Revisão do #681: o raio que nasce dentro de um vão só encontra a peça quando é bala, estilhaço ou corpo em voo (mira e oclusão ficam como antes, e o golden de fratura volta ao da main); a peça arremessada usa o mesmo raio de corpo em voo que a granada (`flyingBodyHit`); a marca assentada na face curva testa só os triângulos sob ela (cerca de 1.400 por marca em vez de 11 mil), reaproveita os temporários e não guarda a face depois de desenhar.
- Updated dependencies [c090e0b]
- Updated dependencies [3e98ad6]
- Updated dependencies [991b2e8]
  - @adatechnology/game-terrain@0.9.13
  - @adatechnology/game-destruction@0.36.1
  - @adatechnology/game-vfx@0.20.0
  - @adatechnology/game-vfx-three@0.11.3

## 1.9.1

### Patch Changes

- 3421cd0: A lajota partida pelas trincas colide pelos triângulos que desenha (`userData.collidesAsDrawn`). As peças que ficaram na parede colidem como são, e as que caíram não colidem mais. Antes, a colisão era recortada por caixas em volta das peças que saíram, e essas caixas tiravam pedaços das peças vizinhas que ficaram.
- Updated dependencies [3421cd0]
  - @adatechnology/game-vfx@0.19.0
  - @adatechnology/game-vfx-three@0.11.2

## 1.9.0

### Minor Changes

- ce48cb8: Furniture that loses a foot and stands on the ones left is drawn as its frame gives (spec 023, phase 3): `AssemblyFlex.settlement(id)` tells how far down each part hangs as a settlement line, and the renderer draws it through `SettlementView`, as it draws a part whose ground went down. The 4.4 m table held on three legs by two crates on its far end shows its legless corner 4 cm lower. The collision shape does not give yet. Only furniture whose frame can be told is drawn sagging: one with a part that holds of a material without `elastic` data (MDF, plywood, plastic: wardrobes, dressers, bookcases of board) still goes by the old rule and is drawn straight. What the ground took a part down by (`PartVis.settled`) and what its frame sagged by (`PartVis.sagged`) are drawn one over the other.

### Patch Changes

- Updated dependencies [ce48cb8]
- Updated dependencies [ce48cb8]
  - @adatechnology/game-destruction@0.36.0

## 1.8.2

### Patch Changes

- 8a77a12: A body the kit asked to be swept (`continuous`) is not swept, before each fixed step, while it moves along with a moving body that is not swept and that it touches
  (`settleSweeps`): Jolt sweeps a body against the others where they already are at the end of the step, so a thin board carried by the body it lies on (the back of a
  bookcase torn off as the case falls onto it) was stopped where that body had already come to, and the body came on into it (a shelf 14 cm into the 2 cm back at 30
  frames a second, the back left 35 cm up with a book in it). What moves across what it touches is still swept. Removes a debug line left in the plastic hinge.

## 1.8.1

### Patch Changes

- 033113e: Peça de várias partes (estante, armário, box de chuveiro) só é varrida pelo motor (linear cast do Jolt) enquanto anda num passo fixo mais que três quartos da espessura dela inteira. Antes toda peça era varrida o tempo todo, e o Jolt mede um corpo composto pela parte mais fina: a estante de tábuas de 2 cm era varrida como se tivesse 2 cm a cada passo da queda, e entre dois corpos varridos que se tocam (a estante e os livros nela) o Jolt leva um até o encontro sem resposta. A estante parava de ir para onde caía e seguia girando, e o fundo e as tábuas passavam pelos livros (14 a 17 cm). Peça de uma parte só (livro, puxador, lasca) continua varrida sempre, como antes.

  O chão padrão do motor (onde o host não diz a superfície) passa a ter o amortecimento de rolamento que o kit promete para um piso duro (`GROUND_ROLLING_DAMPING`, 0,3/s), como no solver leve. Antes só o amortecimento da própria peça a freava: um cano de aço solto do chuveiro rolava mais de 8 s no piso.

  Peça cuja última parte desenhada se foi (quebrou, virou cinza ou derreteu) sai do motor. Antes ela mantinha o corpo, a caixa do que tinha sido, sem nada desenhado: o fundo da estante caída de frente ficava 26 cm no ar sobre os livros já quebrados.

- 872bbaa: A fumaça, o pó e o vapor param nos sólidos do host e passam só pelos furos: `VfxWorld.solid(id, query)` recebe o mundo sólido, e a fumaça de uma explosão nasce do lado da carga. O renderizador de destruição declara o mundo de destruição (`world.raycast`, que passa onde as unidades saíram).
- dfd7de2: Padrão de entrada sob AK e M32 na casa completa: o pé do poste é o próprio pilar, a granada não atravessa mais o poste, os estilhaços de uma granada que explode no buraco cortam o aço, e as marcas seguem a superfície curva.

  - game-interactables: `castWithMember` (com `wrapsMember` e `endsMember`): o colar e o pé ou o topo desenhados num trecho de pilar são a mesma concretagem dele.
  - game-destruction: balas e estilhaços que cruzam uma gaiola nua (`stripped`) cortam as barras que atingem; ela segura pelo que sobra e, sem barras, cai o que estava sobre ela. `RaycastOptions.body` — o raio de um corpo em voo bate no miolo atrás do cobrimento que saiu e nos vergalhões de pé na faixa cortada; o raio que começa dentro de um buraco (uma carga que explode ali) encontra a peça a partir de onde sai.
  - game-destruction-three: a marca (furo, lasca, sombra do vão) numa face curva é assentada sobre ela, sem sair da silhueta.
  - game-test-room: o voo das granadas e foguetes usa `body: true`.

- Updated dependencies [872bbaa]
- Updated dependencies [1a70d56]
- Updated dependencies [dfd7de2]
- Updated dependencies [ab8be54]
  - @adatechnology/game-vfx@0.18.0
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-destruction@0.35.0
  - @adatechnology/game-vfx-three@0.11.1
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-render-three@0.5.4
  - @adatechnology/game-shapes@0.5.4
  - @adatechnology/game-terrain@0.9.12

## 1.8.0

### Minor Changes

- b0a9d3a: Móvel que perde um pé cede como o material e a construção dele mandam (spec 023). `assemblyFlex` resolve a estrutura do móvel (flexão e torção das peças pelo `MaterialDef.elastic`, rigidez dos parafusos pela EN 1995-1-1) e diz para onde o peso foi e que giro a energia solta começa; o renderer usa isso no lugar do empurrão fixo de 1 rad/s. Mesa longa tomba, mesa curta balança e fica, contrapeso na ponta oposta segura. Um corpo que começa a cair devagar não é mais posto para dormir no meio da queda. `MassProperties.inertia` passa a ser opcional (os momentos da forma na massa dada).

### Patch Changes

- Updated dependencies [b0a9d3a]
  - @adatechnology/game-destruction@0.34.0
  - @adatechnology/game-physics@0.11.1

## 1.7.8

### Patch Changes

- d265c25: O que está parado em cima de um objeto que vira peça vai junto com ele: uma churrasqueira ou caixa pesada em cima de uma mesa que perdeu um pé desce com a mesa, em vez de ficar parada no ar segurando o tampo (`releaseRiders` no renderer).
- 56c5fac: O farelo que continua caindo depois que um tijolo sai da parede vem da borda que ficou de pé em cima do vão, não do meio do buraco; e cada fio de farelo para assim que o que ele soltava não existe mais (um tiro ou granada depois levou aquele pedaço).

## 1.7.7

### Patch Changes

- a079380: A lajota quebra como piso: o tiro solta só as duas ou três peças da fratura em volta do ponto (a cerâmica volta a fazer cratera do tamanho do tiro no mundo, não o bloco de 12 cm), as trincas correm para fora do furo entre as peças que ficam, abrindo um fio com o biscoito à mostra, e o que cai é exatamente cada peça que saiu (`Fragment.outline`), não uma caixa ou um caco qualquer.
- Updated dependencies [a079380]
  - @adatechnology/game-contracts@0.47.1
  - @adatechnology/game-destruction@0.33.3

## 1.7.6

### Patch Changes

- 5146696: Revestimento colado (lajota de piso, rodapé, azulejo, calçada) quebra por uma regra só, pelo material: a cerâmica não faz cratera sob o tiro, o pedaço do tamanho dela onde o tiro pega sai inteiro, em cacos de tamanhos variados; a explosão quebra a placa pela resistência dela própria (o apoio a segura de dobrar, não de quebrar), e o círculo que ela quebra fica em volta do pé da carga no plano da placa. O desenho da placa quebrada segue trincas (Voronoi semeado por placa), com bordas em todo ângulo e o biscoito na espessura, não quadrados da grade.
- 5146696: O tiro acerta o destroço: um tijolo que a explosão jogou (voando ou caído) recebe o tiro no ponto, é empurrado dali e, se o tiro tem a energia que o material pede para quebrar (`world.breakJoules`, a mesma regra das unidades da parede), quebra em pedaços do material; menos que isso, lasca um caco. Antes o tiro atravessava o destroço como se ele não existisse (o mundo de destruição não guarda destroço). Novos: `DestructionRenderer.debrisOnRay` e `strikeDebris`.
- Updated dependencies [5146696]
- Updated dependencies [5146696]
  - @adatechnology/game-destruction@0.33.2

## 1.7.5

### Patch Changes

- af6b0b0: Fogo e fumaça voltam a ser os volumes facetados do Lab (`VfxRendererOptions.puffStyle`, padrão `faceted`; `soft` mantém as esferas translúcidas).
  O fogo ganha altura (`FireOptions.height`, `FireBody`) e as peças de um objeto que queimam juntas são um fogo só, da altura do corpo (`BodyFires`).
- ba6dbbc: Tiro na lajota do rodapé abre um furo de verdade nela (a malha da placa é recortada, os lados do furo no biscoito da cerâmica, e o que sobra colide como desenhado), em vez do anel bege com centro escuro colado na face. Na parede que a brecha da casa desenha, o tiro não ganha mais o anel laranja de cratera por cima do reboco: a brecha desenha a cratera.
- Updated dependencies [af6b0b0]
- Updated dependencies [ba6dbbc]
  - @adatechnology/game-vfx-three@0.11.0
  - @adatechnology/game-vfx@0.17.0
  - @adatechnology/game-destruction@0.33.1

## 1.7.4

### Patch Changes

- 9c5ff84: O caco que bate numa face é posto para fora dela pelo próprio tamanho, mas nunca atravessando o que está atrás dentro desse alcance (a folha de livro entre o livro e a tábua da estante): num vão mais estreito que ele, fica no meio do vão.
- Updated dependencies [32696c4]
  - @adatechnology/game-destruction@0.33.0

## 1.7.3

### Patch Changes

- a2bf6b3: A parede furada continua com corpo de física: a brecha da casa lista as caixas do que sobrou da parede (`userData.drawnSolids`) e o renderizador as usa no lugar da malha que a brecha escondeu. Uma granada jogada depois de um tiro não atravessa mais a parede.
- 90056ac: Poste de entrada: o corte a 30% rompe o aço na sala, o toco chumbado não tomba por uma cratera ao lado e o ramal pende ou rompe pelo material.

  - game-destruction: a bala que entra pela faixa cortada de um pilar acha as células que saíram olhando um décimo de milímetro para dentro da peça, e não na face, que fica na borda das células (com o poste longe da origem, o arredondamento a punha fora e os tiros nunca chegavam ao aço). Novo `MaterialDef.tension` (`elasticGPa`, `ultimateMPa`) para aço, cobre e alumínio.
  - game-destruction-three: `checkUndermined` respeita o que o mundo diz estar chumbado (`fixedInPlace`), como os outros caminhos que soltam peça.
  - game-interactables: `solveSpan`, `hangTail`, `spanStrength` e `polylineLength`: fio lançado entre dois pontos (catenária do comprimento lançado, tração nas pontas, ruptura pelo material); `wires[].span`.
  - game-interactables-three: `createSpanWire` desenha esse fio e o reescreve no lugar quando uma ponta se move.
  - game-interactables-household: o ramal do padrão é multiplexado de alumínio 2 × 10 mm²; o do gato, cobre 2 × 4 mm².

- Updated dependencies [90056ac]
  - @adatechnology/game-destruction@0.32.0

## 1.7.2

### Patch Changes

- 70df74e: A granada e o foguete estouram na parede já furada: o filtro de raios do motor não dá mais a parede como coberta quando a brecha a redesenha, e o projétil voa com a largura do corpo dele (centro e borda), não como uma linha.

## 1.7.1

### Patch Changes

- 3f79642: O tiro volta a acertar a parede depois do primeiro furo: a malha que a brecha da casa escondeu não conta mais como a superfície desenhada da parte (`Visuals.drawnElsewhere`); a forma da parte fica valendo, como antes.

## 1.7.0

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
  - @adatechnology/game-destruction@0.31.0
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-render-three@0.5.3
  - @adatechnology/game-shapes@0.5.3
  - @adatechnology/game-terrain@0.9.11
  - @adatechnology/game-vfx-three@0.10.15

## 1.6.0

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
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-destruction@0.30.5
  - @adatechnology/game-render-three@0.5.2
  - @adatechnology/game-shapes@0.5.2
  - @adatechnology/game-terrain@0.9.10
  - @adatechnology/game-vfx-three@0.10.14

## 1.5.0

### Minor Changes

- ea223fd: The test room watches the player's feet: the first time they are more than 30 cm under the floor it logs a failed check (`player_fell`) with where, how deep, the engine's ground tile under the feet (`DestructionRenderer.groundTileAt`: none, slab or field, updates since laid, dirty, pending), what the body stood on, the stance, whether it was knocked down, its vertical speed and the frame's steps. Explosion lines in the log now say where it went off (x, z).

## 1.4.0

### Minor Changes

- db33f2b: A piece in the hand is a body of its own mass pulled toward the hand by the hand's strength (`engine-hold.ts`, `HOLD_NEWTONS`, `holdForceOf`), no longer a kinematic body: a can taken from a pantry no longer throws the pantry, and what the held piece meets feels only its weight and an arm's quickness. `DestructionRenderer.loadOn(objectId)` gives the weight resting on a piece (`engine-load.ts`), and the test room's hands count it: a chair under a wardrobe is pinned (`hud.pinned`) instead of lifting the wardrobe.

### Patch Changes

- e3b2b15: A lasca leve que encosta de lado em algo cujo topo fica acima da base dela (o assento de uma poltrona ao lado do sofá de onde o retalho saiu) bate na lateral e
  quica como numa parede, em vez de ser erguida para cima daquele topo: o chão dela é medido por um raio que sai do centro, e um topo abaixo do centro e acima da
  base era lido como chão, topo após topo (0,55 m na sala). A queda não muda, e a lasca que nasce dentro de algo continua sendo erguida para fora.
- Updated dependencies [20d17af]
- Updated dependencies [573f20a]
  - @adatechnology/game-destruction@0.30.4
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-render-three@0.5.1
  - @adatechnology/game-shapes@0.5.1
  - @adatechnology/game-terrain@0.9.9
  - @adatechnology/game-vfx-three@0.10.13

## 1.3.2

### Patch Changes

- d88f78c: A lasca leve (papel, farpa, caco) passa a saber das peças soltas que se mexem. O mundo de destruição é avisado de onde cada peça está antes dos estilhaços
  perguntarem o que há embaixo e à frente, e cada peça que andou no passo entra como `movers` do `FragmentSystem`: a lasca dentro da caixa dela mede o chão a
  cada passo, o caminho dela é varrido como a peça o vê (o painel do fundo de uma estante que tomba encontra a folha e a leva junto, não passa por ela), a que
  dormia ali acorda no mesmo passo, e a que fica sem espaço entre a peça e o que a segura é esmagada e some (`FragmentSystem.crushed` conta). O chão guardado de
  uma lasca é medido de novo quando ela anda metade do próprio tamanho, duas lascas na mesma altura sobre o mesmo chão se empilham pela ordem em que nasceram (a mais nova deita na mais antiga, sem face no mesmo plano) e lado a lado no ar não seguram uma à outra, a lasca lenta ainda
  encontra o lado do que está de pé, e `surfaceAt` não confunde mais uma folha deitada num tampo com uma lasca nascida dentro dele. A lasca que desce com o centro no fio de algo mais estreito que ela (a folha na lombada de um livro em pé) vira e escorrega para fora, em vez de ficar equilibrada no ar.

## 1.3.1

### Patch Changes

- 1089cc5: Destroço leve deita conforme o tamanho: no chão, o tombo sai do peso sobre o pé (torque m·g × alavanca sobre a inércia em torno do pé), o quique é um impulso no ponto de contato com a inércia real do fragmento e só quica o que subiria mais que 5% da sua menor meia-espessura. Sem taxa fixa de 7/s nem limiar de 0,6 m/s no chão; sobre outro destroço (pilha) as regras continuam as de antes.
- b875820: A lasca apoiada em várias outras fica parada quando o centro dela está sobre a área onde ela toca as outras (o polígono de apoio, como um corpo em repouso), e não só
  quando está sobre uma delas: atravessada sobre o vão entre duas, ou sobre três em volta do centro, ela não treme mais de um lado para o outro. A pilha de lascas some de
  cima para baixo: a de baixo espera a de cima sumir, e nada cai quando a lasca de baixo vai embora. A peça feita só de cilindros (o registro de um chuveiro) rola com
  resistência de rolagem e para, como a peça redonda.
- 54fe72b: O empurrão que começa a queda do que ficou sem pé ou sem chão (`goOverIfBalanced`, `checkUndermined`) não cria mais energia. O ponto do empurrão de
  `goOverIfBalanced` é medido a partir do centro em volta do qual o impulso gira a peça (`PieceSystem.centerOf`), não do centro das caixas desenhadas: a mesa
  de 4,4 m deitada de lado era empurrada com um braço de 2,25 m onde o alcance é 1,17 m. E a velocidade do empurrão deixa de ser 0,6 m/s fixos: é
  0,13·√(g·h), h a altura do centro sobre o chão dos pés (número de Froude constante), então a fração da queda que ele dá é a mesma em todo tamanho. O 0,13 dá
  os 0,6 m/s de antes no centro mais alto do catálogo (pérgola, 2,06 m): nenhuma peça no tamanho do catálogo é empurrada mais forte; as baixas, mais devagar
  (uma cama, 0,26 m/s).
- Updated dependencies [0ff8c0d]
  - @adatechnology/game-destruction@0.30.3

## 1.3.0

### Minor Changes

- 8f1c8b7: As regras do kit que movem uma peça por conta própria (`goOverIfBalanced`, `checkUndermined`, `loosenIfFootless`, `topple`) passam por um ponto único com o
  nome da regra e são medidas por uma régua de energia (`KitEnergyLedger`): o que cada uma dá é contado (`renderer.kitEnergy()`) e, quando passa da queda da
  própria peça, avisado (`RendererOptions.onKitEnergy`, evento `kitEnergy` no `game-kit-defaults`). A sala registra `check`/`fail` com
  `invariant: kit_energy`. Nada é cortado: o comportamento das regras não muda.

## 1.2.0

### Minor Changes

- 03afe1d: O destroço grande de uma quebra (20 cm ou mais, e as barras de uma armadura) passa a ser movido por um corpo rígido do motor, na camada nova `rubble`, que
  encontra o mundo fixo e outro `rubble` e mais nada. A tábua quebrada cai, apoia e deita como toda peça; a física leve do `FragmentSystem` fica só com a lasca.
  O pedaço que nasce dentro de um sólido fixo ou encostado no pedaço ao lado atravessa aquilo até sair. `DestructionRenderer.pieces()` não devolve esses corpos.
  `FragmentSystemOptions.rigid` (`RigidDebris`) é a porta; sem ela o `FragmentSystem` se comporta como antes.
  O golpe de um destroço num sólido fixo não vira dano (`ImpactReaderOptions.ignores`, novo em `game-physics`), e ele não entra na explosão, no fluxo aleatório nem
  no orçamento das peças.

### Patch Changes

- Updated dependencies [03afe1d]
  - @adatechnology/game-physics@0.11.0

## 1.1.2

### Patch Changes

- cea9282: O destroço comprido (a lasca de 4 m de uma tábua de mesa, a barra de uma armadura) deita no chão e fica: a física dos estilhaços dava a todo pedaço o mesmo tranco de
  giro ao bater no chão (1 rad/s, pensado para uma lasquinha) e deixava o pedaço centímetros no ar a cada passo em que o deitava, então a tábua caía, quicava, levava
  o tranco e ficava de novo em pé na ponta, subindo e descendo por 8 segundos ou mais. Agora o tranco é pela velocidade da ponta, o pedaço que é deitado continua
  apoiado, e ele só dorme depois de deitado. Estilhaço de até 10 cm de alcance não muda.

## 1.1.1

### Patch Changes

- 3b03796: O empurrão que acaba com o equilíbrio de uma peça em base estreita passa a ser limitado pela inércia real dela (`holdPush`). A conta antiga tratava a peça como um
  ponto: numa tábua deitada que toca o chão por um ponto durante um instante, as duas distâncias eram milímetros e o empurrão ia a milhares de rad/s² (uma tábua de
  20 kg saía do repouso para 8 rad/s num quadro, sem ser atingida). A perna de 5 cm em pé continua tombando como antes.

  O empurrão que começa o tombo do móvel que ficou em pé sobre pouco (`goOverIfBalanced`) é dado até onde a peça alcança naquela direção, não pelo seu maior lado: a
  mesa comprida que tombava pela largura era empurrada a metros do próprio meio e saía girando (19,5 rad/s num quadro numa mesa de 4,4 m). Vale para toda peça: o
  teste `broken-catalogue-spin` quebra cada móvel do catálogo parte por parte, em três tamanhos, e reprova a peça parada que ganha giro na quebra.

## 1.1.0

### Minor Changes

- 1435810: A colisão vem das primitivas que o construtor desenha (spec 019). `generate({ solids: true })` lista em cada lote os sólidos de que ele foi assado
  (`ShapeBatch.solids`: a caixa de cada primitiva, girada como foi desenhada); o mesh api do `game-interactables-three` grava a lista em
  `mesh.userData.solids`; e o `game-destruction-three` segura a malha por ela, fixa e solta, sem ler vértice. Uma peça desenhada em volta do ar (casinha,
  banco de pernas, pia) deixa de colidir como a caixa em volta de tudo. Malha sem a lista (casa, veículo) segue pelo caminho de antes.
- cce7ba2: Móvel solto que perde o piso sob um pé (furo de tiro, cova, cratera) volta a olhar os pés: se os que ainda apoiam não seguram o centro, vira peça e tomba para o buraco (`onLoosened` com causa `ground`).

### Patch Changes

- 013367c: Nenhuma caixa do motor guarda ar (CLAUDE.md §12). Uma peça desenhada como tábuas em volta do ar (a casinha de cachorro, um batente, as águas de um telhado, uma
  chapa com vão de porta) colidia como a caixa em volta de tudo: as lascas das próprias tábuas nasciam dentro de um sólido e nunca paravam, e o que caía em cima
  ficava apoiado no nada. Agora a peça solta é segurada tábua por tábua também quando é uma malha própria (antes só a faixa de uma malha unida), caixa girada na
  malha conta como caixa girada, e uma parte fixa oca vira os triângulos desenhados em vez de uma caixa cheia.
- Updated dependencies [1435810]
- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-shapes@0.5.0
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-destruction@0.30.2
  - @adatechnology/game-terrain@0.9.8
  - @adatechnology/game-vfx-three@0.10.12

## 1.0.0

### Major Changes

- 63518cd: O solver próprio das peças soltas saiu: `physics: 'own'` não existe mais e `PiecePhysics` é `PhysicsLoop | SeamWorld`. Migração: passe um `PhysicsLoop` (`createPhysicsLoop(world)` sobre um mundo do `game-physics-jolt`) em `physics`; sem `physics` o renderer lança `PhysicsOptionError`. `jitWarmUp` sem `engine` não aquece nada. `PieceSystem.contactHits` nunca devolve `null`; `stepCost()` nunca devolve `null`.

### Patch Changes

- 568ed1a: Os obstáculos que um módulo põe na sala ganham corpo no motor (T8.1). `game-contracts`: `ModuleHost.addBlocker(blocked, solids?)` aceita as caixas do mesmo obstáculo (`HostSolid`, `footprintSolid`). `game-destruction-three`: `DestructionRenderer.setHostSolids` põe caixas fixas de um módulo no motor. `game-test-room`: com motor, o corpo segura o jogador no lugar do veto, e o corpo de um veículo também o barra (o veto do motor pergunta à camada `vehicle`) (tiro, destroço, carro e explosão passam a encontrá-lo); o poste da torneira também é corpo. `game-floorplan-three`: paredes, portas fechadas, muros do lote e móveis da casa. `game-weather-three` e `game-vehicles-three`: o carro do banco de luzes e o da pista. Sem motor (`own`) o veto continua.
- Updated dependencies [568ed1a]
  - @adatechnology/game-contracts@0.43.1

## 0.29.3

### Patch Changes

- 1eb0e09: Uma peça de várias partes repousa reta no Jolt (T8.1). `game-physics`: `BodyDesc.keepPartContacts` (o corpo mantém os pontos de contato de cada parte, em vez de o motor juntar os das partes num remendo dos quatro melhores: uma lâmina a 11 mm do chão escondia os pontos do cabo e a pá afundava 7 mm). `game-physics-jolt`: a opção liga-se por corpo. `game-destruction-three`: o corpo de uma peça de mais de uma parte a pede. `game-test-room`: o chute das peças leves (`kickLight`) também vale com o motor. Sem motor (`own`) nada muda.
- 183ef45: Quatro defeitos do caminho do motor, achados ao tirar o `own` dos testes de sala. `game-destruction-three`: uma peça fixa que passa de caixa a malha (a chapa que entorta) ia para o lugar da caixa mais o centro dela, longe do que está desenhado (`EngineStatics.reshape` põe a malha na origem); o broad phase dos raios também encontra a caixa em volta das malhas de um objeto (uma copa de folhas fica até 1,2 m abaixo da caixa que o mundo testa, e o raio que só toca a caixa não achava o objeto); `heldIgnores` novo (opção do renderer e das peças): o corpo que a peça na mão atravessa. `game-kit-defaults`: `debris.heldIgnores` repassa a opção. `game-test-room`: o que o jogador carrega atravessa o corpo dele (uma peça mais larga que o alcance do braço o empurrava para fora), e as coisas que nascem sem posição se espalham em fileiras de cinco (a sexta em diante nascia em cima da primeira). Sem motor (`own`) nada muda.
- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0

## 0.29.2

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0

## 0.29.1

### Patch Changes

- 3276e5d: No Jolt, a peça redonda leva ao motor o amortecimento de rolamento do próprio material e o chão leva o do terreno (`terrainRollingDampingAt`), como o solver próprio já fazia: um tronco rolando na grama para logo, uma garrafa no ladrilho continua.

## 0.29.0

### Minor Changes

- 8dde47f: Batida do motor vira dano e som e a explosão acha os destroços pelo motor (TS.8). `contactHits` fica ligado por padrão no preset quando há laço físico (`debris.contactHits: false` desliga): um golpe do motor numa parte fixa desenhada vira `hitPart` blunt com o som do material, com limiar de impulso (30 N s), de velocidade de aproximação (`minApproach`, 1,5 m/s: pilha assentando não bate) e cota de 32 partes por quadro. `RendererOptions.blastQuery` (o preset passa `PhysicsServices.blast`): a explosão empurra os destroços que o motor encontra no raio, na mesma ordem e com o mesmo empurrão do percurso antigo; sem serviços (`own`) nada muda.

## 0.28.2

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0

## 0.28.1

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0

## 0.28.0

### Minor Changes

- e4a9d0e: feat(physics): `SeamWorld.readAwakeBounds` lista os corpos dinâmicos acordados e os personagens (caixa e velocidade horizontal); o chão do motor (`game-destruction-three`, `engine-ground-follow.ts`) segue todo corpo que não é das peças: ladrilho que falta embaixo é feito na hora, o da frente vai ao worker, e o ladrilho que ninguém pediu há 600 atualizações e sem corpo em cima sai do mundo.

### Patch Changes

- Updated dependencies [e4a9d0e]
  - @adatechnology/game-physics@0.6.0

## 0.27.1

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-destruction@0.30.1
  - @adatechnology/game-render-three@0.4.7
  - @adatechnology/game-shapes@0.4.7
  - @adatechnology/game-terrain@0.9.7
  - @adatechnology/game-vfx-three@0.10.11

## 0.27.0

### Minor Changes

- cefa5d9: feat(physics): `createImpactReader` (o golpe mais forte de cada corpo no quadro, sem alocação por linha de contato); feat(destruction-three): `contactHits` no renderizador liga o golpe do motor numa parte fixa a `hitPart` blunt.
- 919616f: feat(destruction): `setRayBroadPhase` no mundo e `rayBroadPhase: true` no renderizador usam os corpos fixos do motor como broad phase dos raios (só tira objeto; o acerto continua a superfície desenhada).

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
- Updated dependencies [919616f]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0
  - @adatechnology/game-destruction@0.30.0
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-render-three@0.4.6
  - @adatechnology/game-shapes@0.4.6
  - @adatechnology/game-terrain@0.9.6
  - @adatechnology/game-vfx-three@0.10.10

## 0.26.6

### Patch Changes

- 9f0a371: Nada fica no ar sobre uma cratera (CLAUDE.md §12). `wakeRegion` acorda também a peça cuja raiz está fora do disco (a peça cortada de um objeto inteiro, a calçada da casa, tem a raiz na origem do objeto) quando ela está no disco e o chão sob parte da sua pegada desceu mais de 5 cm; a que o disco só toca segue dormindo. `BuildOptions.groundSurfaces: false` (novo): quando o terreno do host desenha o lote (`groundLayoutOfPlans`: zonas, coberturas de chão e caminhos), a casa não desenha mais as próprias placas planas por cima dele — elas não podiam ser cavadas e ficavam como um tampo sobre a cratera. A área de casas da sala liga a opção.
- Updated dependencies [d7fa717]
  - @adatechnology/game-terrain@0.9.5
  - @adatechnology/game-destruction@0.29.5
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-render-three@0.4.5
  - @adatechnology/game-shapes@0.4.5
  - @adatechnology/game-vfx-three@0.10.9

## 0.26.5

### Patch Changes

- Updated dependencies [7e40a5b]
  - @adatechnology/game-physics@0.3.0

## 0.26.4

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-destruction@0.29.4
  - @adatechnology/game-render-three@0.4.4
  - @adatechnology/game-shapes@0.4.4
  - @adatechnology/game-terrain@0.9.4
  - @adatechnology/game-vfx-three@0.10.8

## 0.26.3

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-destruction@0.29.3
  - @adatechnology/game-render-three@0.4.3
  - @adatechnology/game-shapes@0.4.3
  - @adatechnology/game-terrain@0.9.3
  - @adatechnology/game-vfx-three@0.10.7

## 0.26.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-destruction@0.29.2
  - @adatechnology/game-render-three@0.4.2
  - @adatechnology/game-shapes@0.4.2
  - @adatechnology/game-terrain@0.9.2
  - @adatechnology/game-vfx-three@0.10.6

## 0.26.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-destruction@0.29.1
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-render-three@0.4.1
  - @adatechnology/game-shapes@0.4.1
  - @adatechnology/game-terrain@0.9.1
  - @adatechnology/game-vfx-three@0.10.5

## 0.26.0

### Minor Changes

- c88deea: `jitWarmUp` (ligado por padrão): o primeiro `createDestructionRenderer` roda uma explosão numa parede pequena fora da tela, num mundo e num renderizador próprios, tudo liberado, uma vez por motor. A primeira explosão do jogo deixa de custar o dobro: o primeiro segundo de física cai 14% na explosão e 12% no martelo da sala, por 0,37 s a mais no carregamento. `false` desliga; `{ engine }` aquece também os caminhos do motor. `warmUpDestructionJit` é exportado. `game-shapes-three` passa a dependência de `game-destruction-three`. Na sala de teste: `debris.jitWarmUp` e `?warmup=0`.
- b0a370f: O chão que o motor põe sob as peças custa menos, sem mudar o chão nem o que as peças fazem sobre ele.

  `game-terrain`: `Terrain.heightRange(minX, maxX, minZ, maxZ)` devolve os limites exatos da altura do terreno sobre um retângulo, lidos nos vértices que ele cobre (a altura entre vértices é uma mistura dos quatro ao redor), ou `null` quando o retângulo sai do terreno.

  `game-destruction-three`: com `terrainRangeAt` (opção do renderizador e do sistema de peças), um ladrilho que o terreno prova plano é assentado como laje sem ler as 25 921 amostras; qualquer relevo sob ele, uma cratera de um vértice inclusive, faz a leitura inteira como antes. `blastGroundTiles` (padrão 0, desligado: medido, 48 ladrilhos moveram cerca de 24 ms para o quadro da explosão e não melhoraram o pior quadro) assenta, na explosão, essa quantidade de ladrilhos ao alcance dela, os mais próximos primeiro, antes de as peças que ela solta precisarem deles. O sólido sob uma cratera refeito por uma mudança do chão reaproveita os cascos que a mudança não tocou.

  `game-physics`, `game-physics-jolt`: `ShapeDesc` composto aceita `reuseHulls`; o corpo guarda os cascos convexos da forma atual e a próxima forma dele pega os que são iguais bit a bit, em vez de montá-los de novo. Guarda só os cascos da forma atual, então a memória não cresce com as mudanças.

  `game-test-room`: a sala passa o `terrainRangeAt` do terreno dela.

- c71e079: Colisores fixos pelo coordenador de workers (spec 009, T10): `staticCollidersKind` (`destruction.static-colliders`, faixa `build`) com o núcleo puro `measureStaticPart`, que agora mede também no quadro principal; `RendererOptions.workers` (e `debris.workers` na sala) entrega as peças ao coordenador, opt-in porque a medida da sala não pagou. O preset hospeda a categoria.
- c4783d3: O quadro que corta a casa em peças deixa de recalcular o que não mudou, sem mudar o resultado. As caixas que `fitOrientedBoxes` ajusta a uma parte desenhada por uma faixa de uma malha unida são ajustadas antes do golpe, uma parte por vez, com no máximo 1 ms de cada quadro, e guardadas com os pontos e triângulos de onde saíram: quando a parte rompe, o corte lê as mesmas caixas (os mesmos números, bit a bit) em vez de ajustá-las; se o desenho mudou (um amassado), ajusta de novo. O cache é solto com o objeto (`unbind`, `dispose`). O hospedeiro da malha unida é reescrito uma vez por lote de `splitLoose`, não uma por peça.

  `RendererOptions.fitBoxesAhead` (padrão ligado): desligado, as caixas são ajustadas quando a parte rompe, como antes.

- 51c7f3d: O trabalho que uma explosão deixa (grupos soltos a cortar em peças, fragmentos a soltar, entulho a acordar) pode correr num orçamento de quadro em **unidades de trabalho**, nunca em tempo (spec 008, T3.8aa). Desligado por padrão: sem a opção nada muda.

  `game-physics`: `WorkBudget` (o árbitro: `budgetMs` × `unitsPerMs` / `tier` unidades por quadro, padrões 4 ms, 100 e 1, e `maxWaitFrames` 12, decisão do dono em 2026-11-16), `WorkQueue` (trabalho guardado como dado, por prioridade e chave estável, ao menos um por quadro, o que esperou o teto sai de qualquer jeito; salva e carrega) e `WORK_KINDS` (a ordem fixa em que as filas tiram do orçamento). `WakeQueue.release` aceita `limit`.

  `game-destruction-three`: `RendererOptions.workBudget` (`ExplosionWorkOptions`: as opções do `WorkBudget` mais `costs`, padrões em `WORK_UNIT_DEFAULTS`). Os eventos aplicam no próprio quadro (clarão, poeira, trincas); cada grupo solto espera numa fila, o mais perto do `focus` primeiro, desenhado e sólido no objeto até a vez dele; fragmentos e a fila de despertar tiram do mesmo orçamento. `splitWorkUnits` estima o custo de um corte pelo tamanho do trabalho, sem contar caixas já ajustadas.

  `game-test-room`: `debris.workBudget` (o jogador é a câmera); a página da sala lê `?workBudget=4`.

- 78ac539: Os fios do poste do lote soltam-se em trechos que não vão com o poste. Antes, cada trecho da fiação pendia do poste por uma junta que sempre une; ao cair, o poste levava os fios que a explosão não tinha soltado e virava um corpo de 1000 kg com 26 caixas e 23 m de largura, e a varredura contínua (CCD) do Jolt custava 60 a 70 ms por passo. Agora o poste leva só o fuste, a travessa e os isoladores (950 kg, 10 caixas) e cada trecho de fio cai como peça sua, com o próprio cobre.

  `game-contracts`, `game-destruction`: `JointSpec.tears` (padrão falso). A parte `a` pende de `b` só enquanto `b` está de pé (em um grupo ancorado); com `b` solto a junta larga, e o fio de um poste que cai desce sozinho. Uma junta que não rasga continua unindo as duas partes em um grupo. Quem se segura em duas pontas, uma delas de pé (o fio do ramal preso à parede da casa), fica pendurado nela.

  `game-destruction-three`: as peças que um `tears` separou (o fio e o poste de que pendia) não se tocam mais: sem isso o poste de 950 kg, ao tombar, batia nos fios de 12 kg que ele acabava de largar e os lançava (C1 de 34 e 105 kg·m, C2 acima do limite em 4 de 10 rodadas). `JointState.tears` (contrato), `PieceSystem.tether`, e o renderizador marca os pares ao soltar os grupos.

  `game-floorplan-structure`: `Support.tears` chega à junta da especificação destrutível.

  `game-floorplan-three`: os trechos da grade e do ramal pendem do poste mais próximo por uma junta que rasga (`tears`); o trecho que fica dentro de laje ou parede, ou ao lado de um, continua preso a ela. Com `segmentLimits.wiring: Infinity` a fiação segue como o time desenhou (uma peça só). Goldens regravados: `destruction/breach`, `destruction/spall`, `destruction/fracture` e o resultado do blast (21 objetos a mais, os trechos).

- 3b22fa3: Latas e garrafas: o piso de massa da peça cai de 0,2 kg para `MIN_PIECE_MASS_KG` (20 g), então a lata vazia de 50 g pesa 50 g nos choques; a massa da peça cai com o líquido que sai (bebido, despejado ou vazado, na densidade do líquido) pelo novo `DestructionRenderer.setPieceMass`, e a inércia de giro acompanha; o líquido de dentro da lata gira só metade do que um sólido de mesma massa (`LIQUID_SPIN_COUPLING`), em vez de ser tratado como sólido.

  O corpo de um recipiente segurado (cinemático no Jolt) também guarda a massa nova e a recebe ao ser solto; os refits de quebra mantêm a massa sem o líquido que saiu; a perda é medida em kg com histerese de 10 g, na peça que guarda o líquido, e uma recarga soma massa.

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

- fc1310c: Com o motor Jolt, as peças novas de um quadro entram no mundo de uma vez (`createBodies`: uma inserção na broadphase, ids na ordem da lista) e não uma a uma. Uma peça que dorme e sai do motor (some, é cortada pelo limite de peças vivas, é trocada) acorda o que dormia apoiado nela: antes, essas peças ficavam dormindo no ar. Uma peça acordada há um passo ou mais não precisa: o que se apoia nela está na mesma ilha, acordado. A que dormia no último passo do motor e foi acordada e removida no mesmo quadro precisa (o motor ainda não acordou o que estava em cima): também acorda. O passo em lote é medido como "sem regressão" (a queda de quadros acima de 5 ms está dentro do ruído).

  `game-destruction-three`: `EnginePieces.prepare` cria os corpos novos em lote (`makeBodies`); `EnginePieces.remove` de uma peça dormindo (ou que dormia no último passo do motor) acorda os corpos numa caixa ao redor da peça (`wakeAround`, margem de 0,1 m). `clear` não acorda ninguém.

- b37d94f: Spec 010, fases 1 e 3: passo fixo único e filas no prazo do quadro.

  - `game-physics`: `PhysicsLoop.stepFixed(steps)` roda passos inteiros vindos do agendador (`step(dt)` continua, com o próprio acumulador). **Quebra para quem implementa `PhysicsWorld`:** o membro `readActiveBodies(out)` passa a ser obrigatório (devolve só os corpos acordados).
  - `game-physics-jolt`: implementa `readActiveBodies`.
  - `game-render-three`: `createStaticBatchQueue` e a opção `queue` dos lotes estáticos, para o orçamento do quadro drenar a junção dos lotes.
  - `game-fluids-three`: `FilmManager.deferredQueue()`, a fila do filme de líquido no prazo do quadro; o tempo devido de um grid que sai é esquecido junto com ele.
  - `game-crowd`: o campo de fluxo passa a andar em células por passo (`cellsPerStep`) por padrão, não pelo relógio; `flow.ms` vale 0. Mesmo resultado em toda máquina.
  - `game-destruction-three`: `DestructionRenderer` ganha `interpolate`, `present`, `restoreStepPose`, `markMoved` e `deferredQueues` (desenho interpolado entre passos e filas registradas no orçamento); uma peça segurada pelo host (empurrar, carregar) é lida mesmo com o motor a dando como dormindo.
  - `game-test-room`: opção `frameTargetMs` (prazo do quadro); a pose do passo volta antes da fase `input`, para empurrar e carregar escreverem na pose do passo, não no desenho misturado do quadro anterior.
  - `game-destruction`: uma operação que lança exceção não passa estrutura e `detach` pela metade para a seguinte.

- adf4811: Com o motor Jolt, uma peça solta de várias partes (um poste com os fios) pode assentar o chão só sob a caixa de cada parte, e não sob a caixa de todas juntas. Desligado por padrão: o chão assentado é o mesmo de antes.

  `game-destruction-three`: `RendererOptions.tilesUnderParts` (e `PieceSystemOptions.tilesUnderParts`). Ligado, `EnginePieces.layGround` assenta os ladrilhos sob cada caixa de parte (`partBoxes`, com a mesma margem de 0,5 m, a mesma oscilação e os mesmos pontos do caminho). Uma peça de 23 m de largura feita de 26 partes finas assentava 72 ladrilhos (e o sólido de cada um); com a opção, assenta os que tem partes sob ou perto. Medido na sala: p99 do quadro do blast de 91 para 78 ms e máximo de 206 para 178 ms (T3.8v). Fica desligado porque, nas rodadas do blast, o poste que ganha energia (C1 acima de 5 kg·m) apareceu em 8 de 25 rodadas com a opção contra 2 de 25 sem ela; o dono decide.

  `game-test-room`: `debris.tilesUnderParts`, e `?tilesUnderParts=1` na página da sala.

- 232c3a6: Workers ligados por padrão (spec 009, T6, T7 e T13): `createKitWorkers` e `KIT_WORKER_KINDS` no preset, com o arquivo do worker do kit (`dist/kit-worker.js` e `dist/kit-worker.global.js`); o chão da cratera vira a categoria `destruction.ground-tiles` (`groundTilesKind`, entrada sem three.js `./worker-kinds`) e passa pelo coordenador com `createCoordinatorGroundPort`. A sala usa um coordenador por página, com o chão por ele por padrão (`?groundWorker=0` desliga, `?workers=N` escolhe quantos).
- 1fede95: A quina de pilar e parede quebra como obra:

  - `game-destruction`: um membro moldado (peça com `reinforcement`) dentro da caixa de uma parede de unidades (o pilar que fecha a ponta da parede, a verga, a cinta) tira da parede os tijolos daquele lugar, e o tiro, o golpe e o raio que caem ali (também no reboco por cima) vão para o membro.
  - `game-vfx`: `PIECES_DRAWN_VARIABLE`; com ela os efeitos de rombo e desabamento soltam só a poeira, sem os blocos de enfeite (até 1 m) que jogam numa cena sem pedaços de verdade.
  - `game-destruction-three`: os efeitos de evento vão com `piecesDrawn` (o renderer já desenha os pedaços); `BindOptions.marksOn` põe as marcas de uma peça sem malha própria nas malhas das peças que a desenham.
  - `game-floorplan-three`: o pilar sem malha própria leva as marcas nas paredes em que está.

- 6473d97: Alvenaria que perde o apoio tomba para um lado em volta do pé (os tijolos de cima saem mais rápido), em vez de cair reta e formar uma coluna de tijolos parados. Um pedaço só fica em cima de outro com o centro sobre ele; se o centro passa da borda, ele escorrega e cai. Tijolo inteiro que sai pela junta é desenhado como tijolo, não como entulho. O tiro em concreto, tijolo ou pedra abre uma cratera de material quebrado, de uns cinco calibres, em volta do furo.
- ca2dac7: Amortecimento de rolamento por material: além da resistência ao rolamento (C_rr), cada material da peça (`surfaceOf`: vidro e aço 0,02/s, madeira 0,4/s, borracha 0,3/s, tecido 1/s) e cada chão (`TerrainMaterial.rollingDamping`: concreto 0,3/s, cerâmica 0,1/s, grama 1,5/s, areia 2/s, lama 3/s) tiram uma parte do giro por segundo, e os dois se somam: a garrafa rola mais no piso liso, a tora para logo na grama. Cerâmica e madeira de piso passam a ter C_rr 0,008 e 0,01 (antes o 0,015 padrão). Contrato: `Rolling.damping` e `Material.rollingDamping`; o adaptador Jolt aplica os dois em todo corpo com `rolling` (`rollingImpulse`), e o `saveState` guarda o amortecimento. Terreno: `rollingDampingAt`. Renderizador: `terrainRollingDampingAt` (a sala de teste liga ao terreno). Em rampa a peça continua rolando, e um impulso a acorda e ela volta a rolar. Medição na sala: `examples/test-room/rolling-test.mjs`.
- 5da32ec: Grupos soltos viram peças logo depois da carga, não no primeiro evento: um objeto ligado (`bind`) ou redesenhado (`redraw`) que o mundo já entrega com grupos soltos (postes do lote, caixa de correio, porta de box, fiação da casa) tem esses grupos separados em peças no próximo `update` (ou na próxima drenagem da fila adiada), onde estavam, sem esperar um golpe. Antes eles ficavam desenhados e sólidos dentro do objeto até o primeiro evento (a porta do box sem parede ficava no ar, §12) e viravam peças todos dentro dos quadros da explosão. Sem `workBudget` a separação acontece na drenagem, depois dos eventos, respeitando o prazo; com `workBudget` continua na fila como antes. `autoSplit: false` mantém tudo no objeto. Objeto sem grupo solto não custa nada (e não conta como trabalho pendente na fila adiada). Uma peça separada na carga só dorme onde estava se o centro de massa estiver sobre o fecho dos pontos apoiados das suas partes (um tampo numa perna só tomba); móvel separado se apoia nos cantos das partes desenhadas (`contacts`). Só um `bind` novo conta como carga: `redraw` e `releasePieces` separam como ao vivo (um móvel quebrado restaurado tomba).

### Patch Changes

- 96c27a1: Correções da auditoria: uma peça que dorme com o centro fora do disco de uma mudança do chão e fica até 1 cm dentro dele agora é acordada para o motor tirá-la (antes ficava 8 mm dentro para sempre); o conjunto de pares soltos por um fio rompido esquece o par quando uma das peças sai (§8). A régua de energia dos testes (R1–R3) deixa de perdoar subida de poste ao acordar, de desligar o C3 por energia declarada mínima e de perdoar o pulo num impacto.
- 737b677: Correções da auditoria do motor de física. `game-physics-jolt`: a regra "não colidir" entre dois corpos sai com o corpo removido (o Jolt reaproveita o número, e o próximo corpo herdava a regra: um caco caído sobre o poste parava dentro dele); a moto (duas rodas em linha) é lida com as suas 2 rodas e a roda motriz tem diferencial próprio; erro em `createBodies` não deixa mais corpos nem o vetor de ids no heap. `game-destruction-three`: uma peça que dormia no último passo do motor e é acordada e removida no mesmo quadro acorda o que estava em cima dela (§12); o teste da subida do chão mede a penetração real da ponta (8 mm, limite 1 cm); `pnpm test:jolt` roda os blocos só do modo Jolt, agora no CI.
- f693949: As caixas de uma parte desenhada por um trecho de malha mesclada (telhado, chapas da casa) são ajustadas no espaço dos próprios vértices e levadas até a peça pela pose (giro e translação), em vez de ajustadas nos pontos já no quadro da peça. A quebra da casa e o objeto movido reaproveitam as caixas ajustadas antes: na casa de teste de 4 partes, os ajustes no quadro da quebra caem de 3 para 0. Pose com escala, cisalhamento ou espelho continua no caminho exato; parte amassada ou lascada é ajustada de novo. As caixas podem diferir das de antes em até alguns por cento de volume, porque o ajuste depende do quadro nas bordas da amostragem (`ceil` do comprimento da aresta).
- 10f2df0: No modo Jolt, o chão que se deforma passa a ter as alturas do ladrilho alteradas no lugar, em vez de refazer o ladrilho todo. O chão resultante é o mesmo de um ladrilho recém-assentado.

  `game-physics`: `PhysicsWorld.updateHeights(id, region, heights)` e o tipo `HeightRegion`. Troca no lugar as alturas de um retângulo de um corpo estático de campo de alturas; devolve `false`, sem mudar nada, quando a engine não pode (não é campo de alturas, retângulo fora dele, altura fora da faixa com que o campo foi feito), e quem chama dá ao corpo uma forma nova (`setShape`).

  `game-physics-jolt`: `JoltWorld.updateHeights` sobre `HeightFieldShape::SetHeights`, com o retângulo alargado ao bloco do Jolt, as amostras acrescentadas escritas dos valores exatos (nunca relidas), a memória do wasm liberada e o broadphase avisado. O Jolt também requantiza os blocos à esquerda e acima dos escritos (até 4,4e-5 m por escrita, 1,8 mm em 50): quem escreve o mesmo campo várias vezes refaz a forma de vez em quando.

  `game-destruction-three`: o ladrilho marcado por `groundChanged` lê de novo só as amostras da região avisada (mais 25 cm), não toca no motor se nada ali mudou, escreve no campo só o retângulo que mudou (até metade do campo, quatro vezes seguidas; depois a forma é refeita dos valores exatos) e refaz o sólido sob o campo só quando as alturas mudaram.

- e3a9ee8: A estrutura de um objeto é resolvida uma vez por operação (`hit`, `explode`, `update`), não uma vez por parte perdida ou junta aberta: na explosão de 4 MJ no sobrado, 174 chamadas de `solveStructure` viram 39 (é resolvida de novo só quando algo lê cargas ou tensões no meio da operação). Muda o contrato do `detach`: `groups` são os grupos do objeto depois da operação inteira, e todos os `detach` da operação saem no fim dela, na ordem em que as juntas abriram, depois dos outros eventos (o `collapse` inclusive). `DestructionWorld.structureProbe()` conta as resoluções. `game-destruction-three`: uma fratura solta primeiro os grupos que a operação deixou soltos e só então vê se o que sobrou do objeto perdeu o apoio, então a ordem do `detach` e da `fracture` não muda como as peças se separam. A garantia vale para o mundo do `createDestruction`; os outros `DestructibleImpl` (veículos de `game-vehicles`, personagens de `game-characters`, que manda só a peça que saiu, `[[segmento, ...caídos]]`) continuam emitindo um `detach` por junta com os grupos daquele momento.
- f17aebb: Janela e parede na explosão, como no mundo real:

  - O vão da janela fica livre: os tijolos que a parede desenha onde foi cortada param no batente, no peitoril e na verga, e nenhum aparece atrás do vidro.
  - O vidro de janela é lido como vidro comum de 4 mm (o desenho segue com 12 mm): uma granada na cozinha quebra as vidraças do cômodo e as próximas.
  - `PlanWindow.frame` e `BuildOptions.windowFrame` (`'wood'`, `'aluminium'`, `'frameless'`): moldura de madeira (lasca), de alumínio (amassa) ou blindex (vidro temperado de 8 mm, sem moldura). O padrão é madeira na casa simples e alumínio nas outras. Na sala: `?windowFrame=`.
  - O pilar de canto quebra nas duas paredes que se encontram nele, e a quina se desfaz.
  - As lascas batem na primeira face no caminho (parede, teto, móvel) e caem (`FragmentSystemOptions.sweep`), em vez de atravessar a parede e ficar presas dentro dela à vista.

- 556586e: `game-destruction-three`: o terreno que assenta (entulho que sobe o chão alguns mm) não levanta mais uma peça solta que só o toca por uma ponta. Antes, `EnginePieces.groundChanged` erguia a peça inteira pelo tanto que o canto de uma caixa ficava sob o chão novo, a partir de 5 mm e sem velocidade; o poste de 1 t, cuja ponta de fio de 11 m encontrava o entulho, ganhava de graça massa x g x subida (6 a 8 kg·m por atualização, o C1 da sala). Até 1 cm o contato do motor resolve a sobreposição sozinho; só uma subida maior é erguida pelo kit, como antes.
- 6cc4abe: Two loose box pieces that overlap are now put apart by their real boxes, not by a circle of their largest half side, and nothing is launched doing it.
  `shapeContact` answers two box shapes with a separating-axis test (the 15 axes of two oriented boxes, per part), and `boxesAlongGround` gives the least
  overlap along the ground. `separatePair` takes back half the overlap per step, summed over every pair of a piece and bounded per piece at 1.5 m/s
  (`applyPushes`), never down. Side by side, the two go apart along the ground, split by mass. One over the other as deep as a contact (3 cm, plus what
  the closing speed sank them this step), only the upper rises, and a contact impulse at the point stops it sinking (`propped`: the support counts for its
  rest). Deeper, the two were made inside each other: they slide apart along the ground instead of the upper being lifted out. The resting gates
  (stacked, on a top, leaning on a part) no longer hide two pieces deep inside each other, nor two side by side. In a collapsed sobrado no chunk's centre
  rises more than 3.5 cm (it was up to 4.1 m with the plain separating axis). A piece split off with several parts (a board and its books) is landed on
  by its parts as drawn, not by the box around them.
- 20cdc73: A peça que sai de um objeto (no carregamento, desde o #339, ou num golpe) é marcada como desenhada por `game-destruction-three` (`kind: 'piece'`): a auditoria "de onde vem cada peça desenhada" deixa de ver as peças feitas na carga como desenho sem origem. Os cenários da vegetação contam só os pedaços que saíram da própria planta: a pia e outros móveis da sala com um grupo solto na carga também criam `obj_N`, e o tiro de 9 mm e a cerca viva falhavam por contá-los.
- e987bbe: `fitOrientedBoxes(points, triangles?)` passa a aceitar também os triângulos da peça. Assim, uma peça desenhada por anéis de vértices, como poste, cano ou fio, é segurada pelo corpo inteiro, e não por placas nas pontas. O mesmo vale para um cano em L, que segue a curva e não vira uma placa de ar atravessando a dobra.

  O poste de concreto do lote colide como fuste de 7,5 m, com cruzeta e isoladores. Deitado, ele dorme em cerca de 2 s com o Jolt.

  Sem os triângulos, o resultado da função continua o mesmo de antes.

- da15205: Um fragmento parado (tijolo, lasca, pedaço de reboco) só segura o que está sobre a área de chão que ele de fato cobre: o teste de apoio (`pileUnder`) passou da caixa que o envolve (muito maior para um pedaço comprido virado de lado) para o casco convexo dos oito cantos visto de cima. Antes, um pedaço pequeno ficava dormindo no ar sobre o canto vazio da caixa de outro.
- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [b0a370f]
- Updated dependencies [f1c7229]
- Updated dependencies [10f2df0]
- Updated dependencies [e3a9ee8]
- Updated dependencies [51c7f3d]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [18bd23f]
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [8ebd34c]
- Updated dependencies [b37d94f]
- Updated dependencies [e987bbe]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [1fede95]
- Updated dependencies [6473d97]
- Updated dependencies [ca2dac7]
- Updated dependencies [1807dd8]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-destruction@0.29.0
  - @adatechnology/game-terrain@0.9.0
  - @adatechnology/game-physics@0.2.0
  - @adatechnology/game-shapes@0.4.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-vfx@0.16.0
  - @adatechnology/game-vfx-three@0.10.4
  - @adatechnology/game-shapes-three@0.4.1

## 0.25.0

### Minor Changes

- f4cf94f: A primeira explosão não liga programa nem decodifica som no meio do jogo.

  - `createProgramWarmup`: no primeiro desenho do aquecimento, todo objeto que projeta sombra entra nos mapas de sombra (sem o recorte pela câmera da sombra; `shadowCasters: 'visible'` volta ao de antes). O three r160 só liga o programa de profundidade de um objeto quando a passada de sombra o desenha, e o `compile` nunca faz isso: a parede texturizada da calçada da casa, fora da caixa do sol na carga, ligava o programa `USE_MAP ... DEPTH_PACKING 3201` quando entrava na caixa, no meio do jogo.
  - `shadowCasterProbes(THREE)`: sondas que projetam sombra com material iluminado, com e sem textura, nos três lados; a sala registra.
  - `explosionEffectIds(explosions?)` do `game-vfx`: toda explosão do catálogo de efeitos. A sala aquece todas (antes, uma lista à mão de nove, sem o P13, o barril, o tanque do carro e os foguetes).
  - `AudioEngine.preload(ids)`: decodifica agora os arquivos desses sons (e das variantes de um conjunto), uma vez só. `blastSoundIds()` do `game-destruction-three`: o estrondo de cada família, o eco distante, a cauda em lugar fechado, o fogo e os destroços por material. A sala pré-carrega esses e o `water_splash` na primeira tecla ou clique.

- 0e0d121: Trocar a planta na bancada de casas não deixa mais nada da casa anterior no mundo. Os pedaços que se soltaram dela continuavam no mundo da destruição (invisíveis, colidindo e queimando), com o fogo, os fragmentos, as marcas no chão e as partículas que eram deles; a sala os guardava na lista de peças soltas.

  - `game-vfx`: `FireOptions.source`, `ExplosionOptions.source` e `SpriteSpawnOptions.source` dizem para quem um efeito foi feito, e `VfxWorld.clearSource(source)` tira de uma vez o fogo, as chamas, a fumaça, as brasas, o que a explosão jogou e os sprites dele.
  - `game-destruction-three`: os efeitos que o renderer faz para um objeto levam o id dele; `release(objectId)` tira do mundo os pedaços que se soltaram do objeto e todos os efeitos dele e dos pedaços (fogo, som do fogo, vazamentos, eventos na fila, fragmentos, marcas, ferragem, partículas), e desfaz a ligação; `releasePieces(objectId)` faz o mesmo mantendo a ligação (reset). `onReleased` avisa o host dos pedaços que saíram.
  - `game-floorplan-three`: a casa descartada (`dispose`, troca de planta, `clear`) chama `release`, e o `reset` chama `releasePieces`; a vista de rombo libera as formas dos tijolos ao sair.
  - `game-test-room`: a sala esquece os pedaços que o renderer soltou.

- 33d2474: Destroço parado pode custar pouco (opcional: sem as opções nada muda). Orçamento de corpos acordados: acima de `maxAwakePieces` peças soltas (sugerido `SUGGESTED_MAX_AWAKE_PIECES`, 24), as mais antigas que já pararam (no chão, mais lentas que o limite de repouso, e a que está escorada só depois de manter a inclinação por 1,5 s) dormem onde estão, sem teletransporte; acima de `maxAwakeFragments` (sugerido 64) o mesmo vale para os fragmentos. A peça posta para dormir pelo orçamento guarda os pontos em que se apoiava e acorda quando qualquer um deles perde o apoio: a tábua escorada num degrau que sumiu cai, mesmo com o pé ainda no chão. Com `settledBatches` o destroço em repouso é desenhado em lote, um desenho por material (`createStaticBatcher` do `game-render-three`, que ganhou `materialKey` para juntar cópias iguais de um material): a colisão continua a de cada peça, e a peça atingida, acordada, amassada, escondida ou com qualquer evento volta a ser desenhada sozinha na hora. `settledBatchStats()` diz quantos lotes e quantas malhas. A sala de teste liga o desenho em lote; o orçamento fica desligado nela até decisão do dono (`debris.maxAwakePieces`/`maxAwakeFragments` ligam).

### Patch Changes

- c2897e4: A burning part's flame is shown only while something of the part is drawn. A part with no mesh of its own (the rafters and ridge of a gable roof, which the house does not draw) or one that broke or burnt away no longer leaves its fire hanging in the air at its spec position; the fire comes back if the part is drawn again. Which parts ignite, fire spread, burn rates and durations are unchanged.
- Updated dependencies [f4cf94f]
- Updated dependencies [0e0d121]
- Updated dependencies [1849ae6]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
- Updated dependencies [d5850bb]
- Updated dependencies [fec8942]
  - @adatechnology/game-render-three@0.3.0
  - @adatechnology/game-vfx@0.15.0
  - @adatechnology/game-audio@0.14.0
  - @adatechnology/game-destruction@0.28.0
  - @adatechnology/game-vfx-three@0.10.3

## 0.24.4

### Patch Changes

- b0b031b: O tiro na janela acerta o que está desenhado. `PartSpec.apertures`: vãos de uma peça (o vão da janela numa parede, a área do vidro num caixilho, o vão de uma grade com as barras); o raio que entra num vão segue, a não ser que bata numa barra. No detalhe `coarse` (o das casas), cada parede leva os vãos das suas janelas (`withWindowApertures`): antes, o tiro na janela batia no tijolo invisível da parede ou na caixa maciça do caixilho. O caixilho tem massa real (perfis de alumínio e peitoril: 18 kg numa janela de 1,4 m, antes 182 kg) e é aberto onde está o vidro; a grade virou peça de aço própria (`window_grille:*`), com as barras. O raio que passa pelo buraco aberto numa parede usa o mesmo referencial do objeto em todos os lugares.

  A área de casas abre direto numa casa pelo endereço (`?area=floorplan_area&template=mansion&seed=1&state=abandoned`, `floorplanAreaParams`), e planta registrada que nenhum grupo lista entra no grupo "Outros" da bancada.

  O pó e as fibras de uma peça desenhada pela casa (sem malha própria no renderizador) saem na cor padrão, em vez de um erro "failed to apply debris".

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-destruction@0.27.0
  - @adatechnology/game-audio@0.13.6
  - @adatechnology/game-vfx-three@0.10.2

## 0.24.3

### Patch Changes

- 9dc3676: O que cada material solta em tiro e explosão vem do material: `debrisLook`, `debrisFamily`, `debrisColor`, `dustColor` e `fragmentTone` (game-destruction) dizem, para cada material e evento (tiro, spall, estágios 1 a 3, ferragem exposta, fratura, explosão, colapso), o tipo de detrito, a cor, a poeira e a marca. Os efeitos de estágio e colapso do game-vfx passam a ser por família (`stage_crack_<família>`, `breach_dust_<família>`, `collapse_dust_<família>`, com `debrisColor`/`dustColor` em `values`), e `rebar_expose` solta lascas e pó de concreto com ferrugem em vez de lascas de madeira. O renderer passa a família e a cor da peça a esses efeitos, lança o estágio 1 do ponto do tiro (não da raiz do objeto) e pinta os detritos de fratura na cor do material. Antes, um tiro de AK na viga de concreto soltava lascas marrons de madeira.
- Updated dependencies [dd8f202]
- Updated dependencies [9dc3676]
  - @adatechnology/game-destruction@0.26.0
  - @adatechnology/game-vfx@0.14.0
  - @adatechnology/game-vfx-three@0.10.1

## 0.24.2

### Patch Changes

- 175efec: Nothing stays in the air after a blast: a holder of an area (shelf, counter, stand) holds what lay on it only where it is still drawn, and asleep fragments look at the floor under them again.
- Updated dependencies [f99694c]
- Updated dependencies [29abbc1]
- Updated dependencies [91bbed8]
  - @adatechnology/game-destruction@0.25.0
  - @adatechnology/game-vfx@0.13.0
  - @adatechnology/game-vfx-three@0.10.0

## 0.24.1

### Patch Changes

- 85f5172: O que continua saindo de um objeto quebrado acompanha o corpo. O farelo e a poeira que caem por alguns segundos de uma face quebrada (madeira, MDF, alvenaria, concreto) ficavam presos ao ponto do mundo onde o golpe acertou: quando o armário tombava, continuavam caindo onde ele estava de pé. Agora ficam presos à peça que quebrou e caem de onde ela está a cada quadro, inclusive quando um pedaço se solta e cai como corpo próprio; param quando a peça some. O fogo, o vazamento e o som de fogo de uma peça que se solta passam para o novo corpo e seguem com ele, em vez de apagar. Fogo, vazamento e farelo passam a ler a posição depois de os corpos se moverem no quadro, não um quadro atrás.

## 0.24.0

### Minor Changes

- 779f9f4: Os tijolos que saem inteiros de uma parede caem na cor do tijolo, e não mais como placas laranja. Os blocos de uma parede de unidades assentadas se soltam pelas juntas, então a face deles é a do próprio tijolo, não o miolo quebrado. O fragmento ganhou `unit` e o material ganhou `visual.unitColor` (no tijolo, o mesmo vermelho dos tijolos que a parede mostra), e o renderizador usa essa cor. O concreto moldado continua com a cor do miolo.

### Patch Changes

- Updated dependencies [5984ae4]
- Updated dependencies [779f9f4]
  - @adatechnology/game-destruction@0.24.0
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-audio@0.13.5
  - @adatechnology/game-vfx-three@0.9.1

## 0.23.2

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-vfx@0.12.0
  - @adatechnology/game-vfx-three@0.9.0
  - @adatechnology/game-audio@0.13.4
  - @adatechnology/game-destruction@0.23.2

## 0.23.1

### Patch Changes

- d9cec5c: Entulho para em cima do que ainda está construído, não só no terreno. Telhas que quebram caem sobre a laje e só escorregam para o chão as que passam da beirada; tijolos de uma parede que desmorona param no peitoril ou no que estiver embaixo. Cada caco mede o que tem embaixo com um raio para baixo no mundo de destruição (`surfaceAt`), uma vez onde cai e de novo só depois de andar meio metro.
- f1abc28: As telhas de barro de um telhado quebrado ficam no chão. A explosão que quebra uma água do telhado a desfaz em punhados de poucas telhas (até 160 pedaços, placas de 1,8 cm de espessura), e não mais em 24 placas do tamanho da água. Pedaço grande de qualquer forma, inclusive caco chato de telha ou de vidro, ganha corpo e fica no chão como entulho, em vez de sumir depois de 12 s. A cor do pedaço vem do que a peça mais tem desenhado (as telhas do telhado), não da primeira malha dela (a faixa de reboco).
- Updated dependencies [f1abc28]
  - @adatechnology/game-destruction@0.23.1

## 0.23.0

### Minor Changes

- 4e2d44b: O recalque e as trincas aparecem na tela: `PartState.settlement` (perfil de recalque ao longo da peça, seguido pela parede da baldrame e pelo que pende dela) e `Crack.stair` (trinca em escada pelas juntas, subindo para o lado que desceu, largura pela distorção). O renderizador desce e inclina a peça aos poucos pelo perfil e desenha a trinca em escada nas duas faces da parede como marca da peça.

### Patch Changes

- b7e0d7c: O vão de alvenaria que uma explosão derruba sai em tijolos e torrões de poucos tijolos, não em placas. Os pedaços eram juntados em no máximo 24 caixas por golpe (6 para o que cai), e um vão de 3 m virava placas de 0,6 a 1,2 m. Agora `clumpUnits` junta só tijolos inteiros, uma fiada e um tijolo de cada vez, até 96 torrões por golpe (24 para o que cai). O reboco que estava sobre eles sai em lascas de 2 cm de espessura das faces rebocadas. No desenho, o pedaço de material que esfarela (tijolo, bloco, concreto, reboco) tem cantos e arestas quebrados (`buildRubbleGeometry`), em vez de uma caixa cortada.
- abaa78d: O som do fogo para quando o fogo acaba. O renderizador passa a parear cada `burn_loop` com um único `burn_end` por peça (`startBurnSound` e `endBurnSound`): a parte que quebra, derrete ou perde o fogo sem evento de `burnout` ou `extinguish`, o objeto restaurado, o `clear` e a parte que acende de novo deixavam o ronco do fogo tocando para sempre. O ronco agora some em `FIRE_FADE_SECONDS` (fade curto, andado pelo `update`) em vez de cortar no seco, e `reset` e `dispose` param todo o laço.
- Updated dependencies [71c2c92]
- Updated dependencies [b7e0d7c]
- Updated dependencies [cb9cc2e]
- Updated dependencies [76e5d44]
- Updated dependencies [8585829]
- Updated dependencies [4e2d44b]
  - @adatechnology/game-destruction@0.23.0
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-audio@0.13.3
  - @adatechnology/game-vfx-three@0.8.1

## 0.22.1

### Patch Changes

- 2c1eb8d: Faster pieces and rays. An update split into steps for a round piece (so a can is not passed through) now splits only that piece and what closes in on it; the
  rest (a wall's bricks falling far from it) take the update whole, so their sweep against the world runs once instead of up to eight times. A ray tries each part of an
  object against its bounding sphere in the object's frame before its shape, so a ray through a house of a thousand bricks tests a handful. The floorplan destruction
  tests went from about 400 s to under 100 s on CI.
- Updated dependencies [2c1eb8d]
  - @adatechnology/game-destruction@0.22.1

## 0.22.0

### Minor Changes

- 65147e9: Friction by material and round things that roll. A piece takes the Coulomb friction of the material it stands on (its lowest part): wood 0.4/0.3, steel 0.6/0.4,
  glass 0.4/0.35, ceramic 0.5/0.4, rubber 1.0/0.8, concrete 0.7/0.6, plastic and paper 0.4/0.3, fabric and foam 0.6/0.5 (`friction.ts`, with the sources), mixed between
  two surfaces by geometric mean: on a 25 degree wooden top a wooden box slides and a steel one holds. A piece whose drawing is round about one axis (a can, a bottle, a plate on
  its edge) or all three (a ball) is `round`: lying, it touches by the lowest point of each rim across the surface under it, rolls (v = w r) and is held back by rolling
  resistance (0.015) instead of the grip that stops a box from turning; standing, its rims hold it. What lands on a piece of several parts lands on the parts (a shelf's
  boards), not on the box around them, and a piece that loses parts to a split touches the ground by what is left. The test room's tests change where the old grip hid
  the physics: the bucket thrown by a blast rolls low, under a steel sheet's 60 cm of clearance, so it is stopped by a brick column; a walk shoves the 28 kg sofa a few cm.
- 86b6253: Cans and bottles roll and knock each other. A round piece's moment of inertia about its axis is I = k m r^2 from where its mass is (hollow walls of known thickness a thin
  shell, k 1; the contents a solid, k 1/2; an empty hollow thing all shell; or `makePiece(id, { inertia })`), so a full can rolls down a slope at g (sin t - C_rr cos t) / 1.53
  and an empty one at / 2, with the rolling resistance of the softer surface by material (steel 0.002, wood 0.01, concrete 0.012, carpet 0.08). A round piece touches by the
  lowest point of each ring of its profile: a straight can rolls straight, a tapered bottle rounds its narrow end. Pieces with a round one among them meet by their shapes
  (capsules, and the boxes of the other's parts as drawn) and trade an impulse with the restitution of their materials (rubber 0.8, glass 0.7, steel 0.6, wood and plastic 0.5,
  concrete 0.4, fabric and paper 0.2), momentum kept; walls and fixed furniture bounce them by the same table. Every piece of several meshes is met by its parts from the moment it
  is made a piece (a board rests on a bench's slats, a can rolls under a table between its legs); what leans on another piece's part is not pushed off it, and a piece moving by
  the foot of another does not wake it unless that one rests on it. Candidates by sweep and prune, surfaces under a point by a grid: fifty cans rolling cost about 1.4 ms per
  frame on a loaded machine. In the test room a light piece at the feet is kicked by the walk as two bodies colliding (shoe on it, e 0.5) through its centre of mass, and one
  lower than a step is not leaned on and does not stop the player.

### Patch Changes

- Updated dependencies [722990b]
- Updated dependencies [82f44ab]
- Updated dependencies [99183cb]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-audio@0.13.2
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-destruction@0.22.0
  - @adatechnology/game-vfx@0.11.0
  - @adatechnology/game-vfx-three@0.8.0

## 0.21.0

### Minor Changes

- 304dcc8: Recorded sounds for the vehicles: 52 CC0 takes from Freesound, credited in `assets/sfx/CREDITOS.md`. Hood opening (`car_hood_open`) and closing (`car_hood_shut`, which answers `car_hood_close`), car crashes by speed (`crash_dent`, `crash_fold` and `crash_wreck` answer `crash_light`, `crash_medium` and `crash_heavy`), horns of a car, a truck and a motorcycle (`horn_car`, `horn_truck`, `horn_bike`), the air brake of a truck (`air_brake`), tyres squealing on asphalt (`tire_skid_asphalt`) and rolling on gravel (`tire_roll_gravel`), and the idle of a truck and of a motorcycle (`engine_truck_low`, `engine_bike_low`). `createVehicleSound` rolls on gravel with its own loop when the surface is `dirt` and lets the air out of a truck's brakes as it stops (`VehicleSoundOptions.airBrake`); the proving area takes the engine profile and the horn from the vehicle's group (`engineProfileOfGroup`, `hornOfGroup`). The vehicle's hood opens with `car_hood_open` in the destruction sound. Recipes of the same ids stay as the fallback while a file decodes (new ones: `car_hood_open`, `horn_bike`, `air_brake`, `tire_roll_gravel`).

### Patch Changes

- Updated dependencies [304dcc8]
  - @adatechnology/game-audio@0.13.0

## 0.20.0

### Minor Changes

- 4e8b8b8: Recorded sounds for the grenade launcher and the rocket: 33 CC0 takes from Freesound, credited in `assets/sfx/CREDITOS.md`. `launcher_40mm` (the 40 mm thunk of the M79, M32 and M203) and `rocket_launch` (an RPG-7 firing, three shots cut from one field recording, and more) are played by `WeaponAudio.launch`; the break-open reload (`barrels_open` and `barrels_close`, the hinged barrels of the M79 and of the break-action shotguns, which share the cue; `breech_open`, `grenade_load` and `breech_close`, the breech of a rocket launcher) and the rocket loading (`rocket_load`, `rocket_seat`) are the cues of the reload clips, whose hits are measured in `reload-sample-hits.json`; `explosion_rocket` is the blast of the rocket family; `rocket_motor_loop` is the motor of a rocket in flight, which the test room plays as one loop that follows the rockets in the air (`ROCKET_MOTOR`) and stops when the last one has burst. The recipes of the same ids stay as the fallback while a file decodes (the motor has a new one, `ROCKET_MOTOR_LOOP`).

### Patch Changes

- Updated dependencies [4e8b8b8]
  - @adatechnology/game-audio@0.12.0

## 0.19.1

### Patch Changes

- Updated dependencies [89f1d9d]
  - @adatechnology/game-audio@0.11.0

## 0.19.0

### Minor Changes

- baaa7d4: Recorded wood splinters (by blow strength), axe and blade hits on wood, metal clangs, scrapes and pings, cloth rips and cloth thumps (by strength) replace the synthesized recipes of those impacts: 44 CC0 takes from Freesound, credited in `assets/sfx/CREDITOS.md`. `splinter`, `shot_wood`, `shot_metal`, `break_wood`, `impact_soft_blunt` and `break_fabric` are keys of the impact table now, and a blow sends its strength (`intensity`) so the light, medium or heavy take plays. The recipes of the same ids stay as the fallback while a file decodes.

### Patch Changes

- Updated dependencies [baaa7d4]
  - @adatechnology/game-audio@0.10.0

## 0.18.2

### Patch Changes

- Updated dependencies [67edc92]
  - @adatechnology/game-destruction@0.21.0

## 0.18.1

### Patch Changes

- Updated dependencies [c4b8218]
- Updated dependencies [a6a6a8f]
- Updated dependencies [49272b6]
- Updated dependencies [5ce9f7b]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-destruction@0.20.0
  - @adatechnology/game-audio@0.9.4
  - @adatechnology/game-vfx-three@0.7.6

## 0.18.0

### Minor Changes

- 41760ac: Broken objects: nothing floats, nothing invisible collides. After each break the renderer checks what is left of the object on the next update (`onBrokenChecked`)
  and lets go at once what stood on something and lost it; whatever is not a structure loses its footing by the same rule as furniture. What lay asleep on a piece
  wakes in the same update that piece starts to move. `shownBoxes(objectId, partId?)` gives the world boxes of what is still drawn. The test room measures the player
  against those boxes (a broken leg leaves no collider), logs a `broken_floating` failure when the check had to let something go, and looks for what a thrown body
  hit from the hip to the shoulder. The floor plan's golden hashes of the two house destruction scenes change: debris asleep on pieces that move now wakes.
- e8cae79: A piece's contacts follow the surface it rests on: on another piece the push is along the normal of that piece's face (a tilted table top pushes across itself,
  not straight up), and friction is Coulomb in the plane of the surface, static while the point holds and dynamic while it slides (0.7 and 0.6 unless the piece
  says otherwise, mixed by geometric mean between two pieces). A box on a top tilted past atan(μ) slides down it toward the low side; gentler, it stays. Pieces on
  the top of another are no longer pushed sideways off it by the separation of pieces side by side. The floor plan's golden hashes of the three house destruction
  scenes change with the solver.

### Patch Changes

- 148cbbb: A loose piece of furniture touches the ground by the corners of each part left of it, not by the box around them all: a top left on one leg, or on the two legs of one
  side, has its centre of mass off what holds it and goes over until it lies on the floor.
- 8976efa: Grit and dust go on falling where a blow broke a hard face. A spall or a unit knocked out of masonry or concrete keeps shedding a pinch of grit and dust for 2 to 5 seconds, less and less as the loose bits run out; dust hangs 2 to 5 seconds before it settles and chips stay 2 to 4 seconds, long enough to reach the floor.
- Updated dependencies [a3b0fd7]
- Updated dependencies [3894641]
- Updated dependencies [8976efa]
- Updated dependencies [b1f747f]
  - @adatechnology/game-destruction@0.19.0
  - @adatechnology/game-vfx-three@0.7.5
  - @adatechnology/game-vfx@0.10.1
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-audio@0.9.3

## 0.17.3

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
- Updated dependencies [5170e39]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-vfx@0.10.0
  - @adatechnology/game-destruction@0.18.2
  - @adatechnology/game-audio@0.9.2
  - @adatechnology/game-vfx-three@0.7.4

## 0.17.2

### Patch Changes

- Updated dependencies [45fd34d]
  - @adatechnology/game-vfx@0.9.0
  - @adatechnology/game-vfx-three@0.7.3

## 0.17.1

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-destruction@0.18.1
  - @adatechnology/game-audio@0.9.1
  - @adatechnology/game-vfx-three@0.7.2

## 0.17.0

### Minor Changes

- 2933abd: `impactSoundIds()` lists every sound a blow, ricochet or break on a material plays; the test room preloads them on the first key or click, so the first ricochet off a wall plays the recording instead of the synthesized recipe.

### Patch Changes

- Updated dependencies [dbc0ef3]
- Updated dependencies [9a44330]
- Updated dependencies [c8b0e40]
  - @adatechnology/game-destruction@0.18.0
  - @adatechnology/game-audio@0.9.0
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-vfx-three@0.7.1

## 0.16.0

### Minor Changes

- 02b8ea2: Madeira se despedaça pelo jeito que é feita (`MaterialDef.splitForm`): madeira maciça em lascas pontiagudas de vários tamanhos ao longo da fibra, e o toco de tábua quebrada com a ponta rasgada; compensado em farpas finas e lâminas que se separam em camadas; MDF em torrões granulados, sem fibra. O renderizador desenha lasca, toco rasgado, torrão e lâmina com poucas geometrias compartilhadas por forma; o resto continua caixa.

### Patch Changes

- fb985db: A blast breaks a masonry wall only where it reaches: the units within the circle its reach cuts on the wall (by the cube root of the energy and of how much the wall resists) come out with a ragged edge, the units past it are loosened for the next blow, and what the hole leaves with nothing under it comes down (`unsupportedCells`: the triangle over the hole, all that hangs at a free end). The rest of the wall stands, and later shots and blasts keep cutting it. A blast loosens a long joint only over the stretch it breaks, so a grenade no longer opens the bed of a ten-metre wall and drops it whole. Everything a blast knocks out comes in one `chip` with `units` (new optional field), painted once by the house renderer. The ground takes the soot of a blast's fireball by its material (`fire.maxScorch`: concrete soots, turf chars).
- 61a4a79: Cover counts in a blast's push as it stood when the blast went off, and for light things too. `blastShove` takes the cover's share off the speed after the cap (`sqrt(reach) * min(maxSpeed, ...)`): a bottle behind a kitchen cupboard was thrown at the cap like one in the open, since a P13 gives a 0.5 kg body far more than the cap; in the open nothing changes. The destruction renderer reads the cover of each piece and shoveable body when a part of the world goes off, before the blast tears the cupboard apart or throws the stove into the line. The P13 push scenario reads the cover at the same moment and at the middle of what is drawn of each body, and bounds what a sheltered body may move by its share of what one of its kind went in the open nearer the blast.
- 54a1bcb: A wall that comes down after the house drew its holes no longer leaves as an invisible piece: the house renderer keeps the plain positions of the ranges it collapses (`userData.plainPositions`), and the destruction renderer draws them again when the part leaves the mesh (`showCollapsedRanges`, and `extract` for ranges of a merged mesh). The fallen wall is drawn where the world has it, so shots hit only what is drawn and its bullet marks stay on it instead of floating in the air.
- e587c5d: The renderer never drops an event that changes what is drawn. A blast floods the event queue with damage, melt and drip events; past its cap the queue now keeps taking breaks, collapses, detaches, fires and leaks, and drops only the cosmetic ones, so a wall the solver brought down is never left drawn standing.
- e59b4d4: Bare rebar no longer hangs in the air: a part's cage is drawn as a child of the drawing of its object, so a beam or a wall that comes down (a split piece) takes its bars with it, and a cage that gives way (`expose` with no bars) drops its bars as steel debris that falls, lies on the ground and stays there with a body (`FragmentSystem.spawn` with `lasting`). Bars still held by concrete stay where they are and keep bending under load.
- 296efd7: What lay on a support that is gone falls. A sleeping piece looks under it again, a few each update in turn, and wakes when none of its lowest points has the ground,
  a piece or a fixed top under it (the cans on a table whose legs broke, a book on a shelf that fell over); a fragment asleep over a ground that dropped does the same.
  Furniture that lost the parts it stood on is loose: with every leg broken the top comes down, with the legs of one end gone it goes over, and a piece that lost a part
  is the box of what is left of it. In the test room, a module's counter that became a piece no longer holds things up where it stood.
- Updated dependencies [fb985db]
- Updated dependencies [6c3877d]
- Updated dependencies [d9f3302]
- Updated dependencies [5a66d40]
- Updated dependencies [61a4a79]
- Updated dependencies [63adb4c]
- Updated dependencies [1495684]
- Updated dependencies [02b8ea2]
- Updated dependencies [bf407ec]
- Updated dependencies [78e76b0]
- Updated dependencies [33c09f1]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-destruction@0.17.0
  - @adatechnology/game-vfx@0.8.0
  - @adatechnology/game-vfx-three@0.7.0
  - @adatechnology/game-audio@0.8.0

## 0.15.4

### Patch Changes

- Updated dependencies [2aae2ac]
  - @adatechnology/game-audio@0.7.0

## 0.15.3

### Patch Changes

- Updated dependencies [157b90d]
  - @adatechnology/game-vfx-three@0.6.0

## 0.15.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-destruction@0.16.0
  - @adatechnology/game-audio@0.6.1
  - @adatechnology/game-vfx-three@0.5.2

## 0.15.1

### Patch Changes

- Updated dependencies [6b44b4e]
  - @adatechnology/game-audio@0.6.0

## 0.15.0

### Minor Changes

- e522e32: Fire sounds by fuel: wood, fabric, plastic/rubber, a gas jet and a pool of fuel each play their own roar (`FIRE_FUEL_OF`, `FIRE_LOOP_OF`, `FIRE_CRACKLE_OF`, recorded loops with synthesized fallbacks); a gas jet and a fuel pool do not crackle. The renderer sends the burning material, a venting vessel burns as gas until it bursts, and `DestructionSound.reset()` puts every fire sound out. The test room gives a molotov's pool and a burning fuel stain the liquid fire sound and resets the fires on clear.

## 0.14.0

### Minor Changes

- 4dce01e: Recorded blasts and fire (Freesound CC0 field recordings) for the explosion and fire sounds: `blastFireSampleBank` and `BLAST_FIRE_SAMPLES` in game-destruction-three play the files under the same ids as the synthesized recipes, which stay as the fallback; the fire's roar is a crossfaded loop of recorded fires. game-audio: a looping sample sound now plays at its own `gain`, and `sfx:convert` drops manifest takes whose file is gone.
- fb6d690: Explosions and fire sound like what happened. `createDestructionSound` plays the family of each explosion from its effect (grenade, big charge, fuel vessel, car, pipe bomb, rocket, flashbang, molotov; `BLAST_KIND_OF`, changeable by option), the far rumble past 60 m and the indoor tail when the blast was confined; fire has its ignition "whoomp" (at most two at once when many parts catch together), a gas leak while a punctured vessel vents, a lower roar and crackles at the burning points (`update(dt)`). The renderer sends the explosion's effect, radius and confinement with `explode` (`SoundDetail`). game-audio adds the `kit` mix (the art scene chain plus a soft limiter with a −1 dBFS ceiling), now the default: a blast with its debris no longer clips the output. The room passes the thrown explosive's id to the renderer and ticks the fire crackles.
  A car's fuel tank names its explosion (`car_fuel_tank`), so it sounds and looks like a car going up.
- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.
- ebb9479: Foley of the hand. `game-audio` ships `FOLEY_BANK`: doors (wooden, metal, locked rattle, slam), fridge, microwave, drawers, item pickup by material, throw, can and bottle opening, gulps, chewing and first aid, under the ids of the sound list so a recorded take under the same id replaces the synthesised one. Each recipe draws pitch, timing and level from ranges (no two plays alike) and uses `FOLEY_FALLOFF`, which falls off faster and loses its highs with distance. `LEAF_FOLEY_SETS` groups the leaf sounds by kind (`fridge`, `microwave`, `drawer`, `wood_door`, `metal_door`).

  `TestableItem.sounds` (`ItemSounds`) lets an item name its leaf sound set per part, its pickup class, its opening sound and the sound of each use. The household fridges and microwave declare theirs; a vehicle's leaves are left to the vehicle bank (`game-vehicles-three`).

  `createDestructionSound` registers the foley bank and plays a key without a rule that is the id of a registered sound. The test room plays a leaf's set (the item's, else a drawer for a slide, else a metal or wooden door by material; a heavy leaf slams), and now sounds when an item is picked up, thrown, opened (can tab or screw cap) and while it is drunk or eaten. The doors keys `leaf_latch`, `leaf_creak_*`, `leaf_shut_*` and `leaf_rattle` are no longer sent by the room's doors.

- 29782fc: Impact sounds by material and kind of blow. Every destruction event a hit emits carries `blow` (the hit's `DamageType`). The renderer sends `onSound` a
  `detail.keys` list, most specific first (`impact_<material>_<blow>`, `impact_<material>`, `impact_<family>_<blow>`, `impact_<family>`, and `break_*` for
  fractures), before the legacy family key. `impactFamily` gives ceramic, the ground (soil, sand, gravel, turf), plastic, wax and plants their own family.
  `IMPACT_SOUND_KEYS` and `IMPACT_SOUNDS` add a sound for a bullet, a blow and a blade on metal, wood, glass and masonry, and own sounds for thin metal, MDF,
  ceramic, plaster, the ground, plastic, rubber, wax, soft things, paper and plants. The test room passes the keys through, and
  `examples/test-room/sound-audit-impacts.mjs` measures what each material plays for each blow in the real room.
- 4145cc9: Vehicle sounds that follow what the vehicle does. `game-audio`: a loop can carry a `falloff` and `pan`, and `set` takes a `position` (level and side from the listener, duller far away) and a `cutoff` (the first filter); the sink passes `params.cutoff` and the position through. `game-vehicles-three`: `VEHICLE_SOUND_BANK` and `createVehicleSound` — the engine as loops crossfaded by RPM at the firing frequency (car, truck, bike profiles), louder and brighter under load, an RPM guessed through gears for drivers without an engine model, the starter (catching with a flare, or failing), ignition off, tyres squealing on asphalt or hissing on dirt by slip, road noise by speed, crashes light / medium / heavy by speed, and car doors, trunk and hood. The vehicles area turns the key before the lane car pulls away. `game-test-room`: a leaf of an object tagged `vehicle` plays `vehicle_<door|trunk|hood>_<open|shut>`; `game-destruction-three` maps those to the car sounds, falling back to the old latch and metal shut when the vehicle bank is not loaded (`SoundKeyRule.fallback`).

### Patch Changes

- Updated dependencies [4dce01e]
- Updated dependencies [fb6d690]
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [784a6b0]
- Updated dependencies [5d614c6]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
- Updated dependencies [4145cc9]
  - @adatechnology/game-audio@0.5.0
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-destruction@0.15.0
  - @adatechnology/game-vfx-three@0.5.1

## 0.13.0

### Minor Changes

- cbb20a2: The kit's deferred work can share one frame budget. `engine.deferredQueue()` (voices), `renderer.deferredQueue()` (destruction events and slices), `houseRenderer.deferredQueue()` (breach paint) and `createCreaseQueue()` with `VehicleDestructibleOptions.creaseQueue` (vehicle crease, one queue for every vehicle, round robin) give a `DeferredQueue` that `@adatechnology/game-runtime` runs inside its budget. Nothing changes without a budget: the queues keep draining by themselves and `deferredStart`, `eventBudgetMs`, `breachPaintBudgetMs` and `pump()` keep their meaning and defaults. The test room runs on the scheduler, registers the voice and destruction queues, lends `host.defer` and `onFrame(fn, { phase, order })`, and gains `frameBudgetMs` and `frameStats()`.

### Patch Changes

- fab813c: Silent fallbacks now say so (spec 005, review item 12). `warnOnce(key, message)` in `game-contracts` warns once per key on the console, outside production. `createDestructionRenderer` and `createFluidRenderer` without `vfx`, `createViewmodel` (and `createWeaponFx`) without `effects` and `createWeaponAudio` without `engine` keep working with a world or engine of their own and warn once. The weapons test module makes its own audio only when it is first needed, so a room that lends the engine never triggers the warning.
- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [7b77aa7]
- Updated dependencies [cbb20a2]
- Updated dependencies [6489939]
- Updated dependencies [3a46bd0]
- Updated dependencies [d97cf9f]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
- Updated dependencies [455522d]
- Updated dependencies [65ccb0c]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-audio@0.4.0
  - @adatechnology/game-destruction@0.14.0
  - @adatechnology/game-vfx-three@0.5.0
  - @adatechnology/game-vfx@0.7.0

## 0.12.1

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-vfx@0.6.0
  - @adatechnology/game-vfx-three@0.4.0
  - @adatechnology/game-audio@0.3.6
  - @adatechnology/game-destruction@0.13.2

## 0.12.0

### Minor Changes

- b818f6a: A box on the edge of a table rests or falls as it should, and a round through a cardboard box punches holes instead of throwing it. Loose pieces take the side of a step of the ground (the edge of a table, a counter) as a wall: a corner that comes at a higher top from the side stops there instead of being lifted onto the top every frame, which made a box shot near the edge hop on it without end. Over a step the points along the box's edges touch too, so the table's edge under a box is a support between its corners (a box with 2 cm over the edge and its centre of mass on the table stays), and the contacts are solved together, warm started from the last substep. A hollow shell of a material that tears (a printed carton, `shapeDestruction('box')` of game-items-three) is holed by a round that goes through it, not shredded. The test room no longer sends a spawned item with no mesh to minus infinity. The points along the edges stand only on the fixed ground (things spawned together no longer ratchet up onto each other), and what the contacts' friction takes from a piece is taken from that substep's move too, so a push the floor's grip holds no longer creeps a sofa along.

  A part can hold loose dry contents (`PartSpec.powder`, `{ color }`; `userData.destructionPowder` for `specFromObject3D`; the `powder` of an item of game-items-goods, written on its shell by `tagForDestruction`): the `hole` event carries it and the renderer puffs it out of the entry and, more, out of the exit. The cereal box, flour, sugar, salt, coffee and rice of the catalogue have theirs.

- f911ab1: How long debris stays on screen is configurable per fragment: `fragmentLife` takes a rule `(fragment, objectId) => seconds` besides a number (0 = forever), so rubble can stay and chips can go by material, size or object. The test room takes `debris: { fragmentLife, maxFragments, particles }`, where `particles` tunes the dust, smoke and chip sprites by kind.
- 5d5e869: `onLoosened` is also called when furniture came apart and the renderer made what stayed a piece, with a new `cause` argument (`blast` or `apart`). The test room stops keeping the footprint of a table knocked over that way, so no invisible wall stays where it stood.
- 7051d83: Opening doors by hand: a tap of E on a door, lid or drawer of furniture or a vehicle (any part an `open_*` clip moves) opens or closes it. The player steps up to the handle, the hand takes the free edge and follows it in first and third person, the leaf swings at a speed set by its mass and stops at what is in its way, a door that swings into the player makes the player step back, and a locked leaf only rattles (`createDoorUse` in game-player, `room.useLeaf`/`lockLeaf`). New sounds for the latch, the hinge, the leaf meeting the frame and the rattle. House doors use the same hand and body through the new `ModuleHost.reachFor`.
- 53babb5: A scenario of the test room does the same whatever ran before it: the reset before each scenario puts every random stream, seed counter and clock back to its start.

  - `game-destruction-three`: `DestructionRenderer.reset()` (`clear` plus the renderer's random stream, the one that scatters the shove points of a blast, the fragments' stream and the clocks back to their seed and 0). Before, a blast after other scenarios pushed the loose items from other points, and the grenade's camp table could end up moving towards the blast.
  - `game-contracts`: `ModuleHost.onReset`, for a module to put its own streams, seed counters and clocks back when the host returns to its seeded start.
  - `game-test-room`: the reset before each scenario calls `renderer.reset()` and the modules' `onReset`.
  - `game-characters-three`: the test module's random stream, body seeds and animation clock start again on `onReset`.
  - `game-terrain`: clearing the marks starts their numbering again.

### Patch Changes

- 385281b: Fragments (splinters, lumps, shards, a brick out of a wall) are named `fragment` and marked with the kit origin of `game-destruction-three`, so the scene audit no longer reports debris as a piece drawn outside the kit.
- 6ef4843: Pieces on the floor come to rest instead of trembling forever: separation no longer moves or wakes a sleeping piece, and a piece that keeps to the same spot (within 1 cm and 3°) for 1.5 s sleeps however its speed flickers, as a book propped on another does.
- 4eb330f: A shot breaks a brick or a concrete block where it lands instead of knocking the whole unit out: a crater a few centimetres across goes through the unit (about 6 cm for a pistol round, 10 for a rifle round), the rest of the unit stays, and small bits of the inside of the material fly out of both faces, most out of the far one. The rest of a unit comes out, in pieces, only once its craters took most of it. A wall, a partition or a column now loses its section across one height, so a slot shot along the base of a wall brings it down while the same rounds spread over its face leave it standing. The house renderer draws each crater as an irregular hole through the unit with the plaster broken off around it, and the marks of a shot (bullet holes, spalls) now sit on the face as drawn, not a few millimetres behind it.

  A pistol round on a plastered brick wall no longer draws a star of cracks and a flat orange disc: the plaster comes off in a ragged patch drawn by the house renderer, with the brick and its mortar under it and the bullet hole on the brick (the destruction renderer leaves its patch out on meshes marked `userData.drawnSpalls`). The destruction renderer also keeps ranges another drawing collapsed (`userData.collapsedRanges`) when it rewrites a merged mesh, so a broken wall comes back after a reset.

  The other materials take a round the same way: the concrete laid bare in a wall is one face with no joints, an opaque brittle body (a ceramic tub) cracks a hand around the hit in a dark shade of its own colour instead of black lines across the piece (glass keeps its long white cracks), and a hole in wood has a rim of torn fresh wood under it.

- A piece that is falling over is not put to sleep for keeping its place, and whether it already lies is measured on its own box: a lone leg whose top touched the board it was joined to stayed standing.
- 9c63053: A shot into MDF or wood left no hole: the lumps it tore off came as a `chip`, and the renderer cleared every mark inside it as if a brick had left the wall. The `chip` of what a blow tore off a face now carries `torn: true`, and the renderer and the house breach keep the hole and its marks.
- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [9e0aa58]
- Updated dependencies [7051d83]
- Updated dependencies [a1ce099]
- Updated dependencies [5a2f8e7]
- Updated dependencies [b58423f]
- Updated dependencies [53babb5]
- Updated dependencies [4eb330f]
- Updated dependencies [711af5d]
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0
  - @adatechnology/game-destruction@0.13.0
  - @adatechnology/game-audio@0.3.5
  - @adatechnology/game-vfx-three@0.3.6

## 0.11.1

### Patch Changes

- 73f3cf2: Crushed masonry takes the colour of its material: brick, concrete, plaster and stone get `visual.innerColor`, the `debris` event names the material of
  the bits when it is not the part's own (`material`, the plaster coat over a brick wall), and the renderer throws chips and dust and draws spalls in that
  colour (brick orange, plaster light, concrete grey) instead of the dark grey of the generic concrete impact.
- 2a1bb17: Wall damage stays where the shot lands. The house no longer redraws a whole wall as plain white blocks on the first brick that comes out: the wall keeps
  its geometry, plaster and paint, and is cut by a mask only where units came out, with a ragged edge of plaster and the bricks (in their mortar) or the
  rough concrete of a beam showing around the hole. Bullet holes, spalls and the impact marks of the effects go with the brick that comes out
  (`DecalPool.clearInside` in game-vfx). A bullet now wears only its stretch of a joint (`BULLET_JOINT_SPAN`), so a row of shots along a ten-metre wall no
  longer opens the whole mortar bed and brings the wall down.
- Updated dependencies [73f3cf2]
- Updated dependencies [2a1bb17]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-destruction@0.12.0
  - @adatechnology/game-vfx@0.5.0
  - @adatechnology/game-audio@0.3.4
  - @adatechnology/game-vfx-three@0.3.5

## 0.11.0

### Minor Changes

- f68acce: Cans dent where they are hit and are holed on the lid, the bottom and the rim as on the side. An item family can give its shell the real wall thickness (`rule.wall`: a drink can is 0.1 mm on the body and 0.25 mm on the ends, a food tin a bit more); `tagForDestruction` writes it as `userData.destructionThickness` and `specFromObject3D` uses it for the part, so a 9 mm goes through a lid even at a slant. With `tessellate.cylinder.capRings` (and `three` passed to `tagForDestruction`, as `buildItem` does) each cylinder of the model becomes one lathe with rings on its ends and rows as fine as its columns, and a model drawn as a lathe gets the same columns, so the lid and the bottom have vertices to dent. In the world a ductile sheet 0.5 mm thin or less folds deeper than a plate for the same blow (up to 4 times), on a patch no wider than 2.5 cm and never past near its middle, and the slit a blade cuts in it is pushed in around. A skin follows its shell past the degenerate triangles of a lathe. The liquid of an opaque container is not drawn through a narrow mouth (a can's tab) nor through the bullet holes drawn on it.

  The test room pushes what a round hits at the point of the drawn surface it meets, along that surface's inward normal (plus a share along it), with the momentum the round lost there: all of it when it stopped, through a thin shell only what the wall and the liquid inside took. A round on the right of a can pushes it away and to the left and spins it; before, it got the whole momentum of the round along the shot at the box the world sees.

- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- e5ac121: Pushing furniture: holding the interaction button against a piece fills a ring by its mass, then the player walks with it, slower with the load; `world.sweepBox` tests the volume of the piece before each step, an obstacle or too much mass locks it and the player strains; poses in first and third person, and a drag sound by material.
- 31fc87d: Each material answers each kind of blow its own way. New `MaterialDef.hits` (material × damage type): what a blow tears out where it lands (`tear`: `splinters`, `lumps`, `none`) and the joules per piece. A round into wood tears splinters of fresh wood out of the exit (and back out of the entry), MDF crumbles lumps, plywood splinters; a punch crumbles MDF, a kick splinters pine, hardwood and steel tear nothing. Snapping boards (MDF, plastic) also break where they are shot. `innerColor` for wood, plywood and MDF. Cases with shelves (`furnitureSpec`) are MDF.

  Loose pieces land on what is under them: on other pieces and on the drawn meshes of fixed objects (`PieceSystemOptions.staticTopAt`), so a falling shelf rests on the books below and a tipping panel on the chair in front. New `DestructionRenderer.solidsNear` gives the drawn boxes around a point. The test room's player walks by them: steps onto low debris (up to 45 cm), stops at taller things and kicks light pieces (books, boards) out of the way, instead of the scenery's old footprints.

- 31fc87d: A solid wooden top (`furnitureSpec`: 3.5 to 7 cm thick and at least 50 cm wide) is boards glued edge to edge: it breaks board by board at the point hit, in stubs and splinters, instead of falling whole. `top` gains `parts` with every board. Part ids of those tops change: `wood_0` becomes `wood_0_b0`, `wood_0_b1`...

  `DestructionRenderer.solidsNear` follows what is drawn: a turned mesh gives several boxes along its length instead of one axis box of mostly air, and big fragments (half a board) are solids with a `loose` body. They stay where they lie instead of shrinking away and are the last to go over the fragment limit.

  The test room rests loose things on the board under them (`SceneryObject.top.parts`), and its player steps on or kicks big fragments.

  Furniture that comes apart no longer leaves anything fixed: what stayed standing becomes a piece too, and a piece whose feet are too close for its height (a lone leg, a board on two legs in a line) falls over until it lies.

- 1821647: Nothing stays hanging when the ground changes: `Terrain.onDeform` says where it changed, `DestructionRenderer.wakeRegion` wakes what slept there, thrown pieces at rest fall again. The ground goes on beyond the terrain, so what is thrown past the edge lands on something.

### Patch Changes

- eaedd22: Physics of the objects in the room (first object audited: the trash bin). The player no longer walks through spawned objects: what stands taller than a step blocks the walk, and the walk pushes what is light enough with the force of a person against the floor's grip (a 3 kg bin slides or tips, a 70 kg fridge only blocks); the walk moves in short steps so a long step cannot jump over a thin obstacle. A kick leaves the hip instead of the eye, so it reaches what is in front of the feet. A round through a ductile shell (plastic, sheet metal) leaves in it only the energy it took to cross it (two holes, the part does not burst); a blade with more energy than a thin wall takes goes through it (a knife into a plastic bin or a can). A burst of fragments over the live budget no longer builds the excess meshes only to fade them.
- Updated dependencies [f68acce]
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [e5ac121]
- Updated dependencies [31fc87d]
- Updated dependencies [eaedd22]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-destruction@0.11.0
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-audio@0.3.3
  - @adatechnology/game-vfx-three@0.3.4
  - @adatechnology/game-vfx@0.4.4

## 0.10.0

### Minor Changes

- da5261d: A shot bookcase comes apart like one. A long wooden part (a board, a batten, a beam) breaks where it is hit: its length is cut in 10 cm bands with their share of its hit points, and the band that runs out breaks it across there, a stub each side and splinters between; a thin board goes in a few shots, a beam or a log takes many. New `structure.maxSpan`: a part whose remaining supports leave it a longer span falls with what rests on it. `furnitureSpec` stands shelves and racks as a carcass (the sides carry, each shelf needs both ends, the back carries nothing), so a broken side drops its shelves and their books. The test room's scenery takes `free`: shots whose push moves its mass (a shotgun, not a pistol) shove it. A light collapse of furniture raises a puff of dust instead of a storey's cloud.
- 2a371c7: Walls of units come apart under fire. A shot or a blow on a wall made of units (`PartSpec.units`: bricks, blocks) wears the unit it lands on and a little the ones around it; a unit that took `breach.chipEnergy` joules per kilogram (default 200: two 9 mm rounds in the same brick, one rifle round) comes out as a fragment (new `chip` event, `PartState.chipped`), shots and rays pass through the gap, and enough units out close together open the wall (stage 2) as before. The destruction renderer throws the unit with its dust; the house renderer redraws the wall as its courses without the units that came out (and now places the opening of a breach in the house's own space). `wallPiece` keeps the detail of the houses' walls (plaster, bricks, breach) and gains `follow`, and the test room's scenery takes `follow` so its target wall shows the gaps.

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-destruction@0.10.0
  - @adatechnology/game-audio@0.3.2
  - @adatechnology/game-vfx@0.4.3
  - @adatechnology/game-vfx-three@0.3.3

## 0.9.0

### Minor Changes

- bf68a04: A shot book tears into loose pages instead of slabs as thick as the book. New `MaterialDef.sheet` (thickness of one sheet; paper 1 mm): a `tear` part thicker than a few sheets comes apart as layers of thin scraps, a little askew, three in four marked `Fragment.inner` (pages) and the rest cover. New `visual.innerColor` (paper: cream) colours the inner scraps and the fibres a hit throws out. The renderer lets those thin scraps glide and flutter down before they settle flat.

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-destruction@0.9.0
  - @adatechnology/game-audio@0.3.1
  - @adatechnology/game-vfx@0.4.2
  - @adatechnology/game-vfx-three@0.3.2

## 0.8.2

### Patch Changes

- Updated dependencies [df42f4b]
- Updated dependencies [df42f4b]
  - @adatechnology/game-audio@0.3.0
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-vfx-three@0.3.1
  - @adatechnology/game-destruction@0.8.2
  - @adatechnology/game-vfx@0.4.1

## 0.8.1

### Patch Changes

- 692c098: Test room: C crouches (`crouch.keys` option) without also firing the held item's second use, Ctrl/Alt+key stay in the game while playing, closing the page asks first, and a "Full screen" button keeps the whole keyboard (Ctrl+W included). Player avatar: crouch pose and arm carrying angle. Destruction: leaks follow the moved object and hole decals sit on dented skins.
- Updated dependencies [692c098]
  - @adatechnology/game-destruction@0.8.1

## 0.8.0

### Minor Changes

- 8feb42f: An explosion shoves what is around it. `blastShove` (game-contracts) is the one rule, `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2`, with every number in `BlastShoveOptions` (the room's `blastShove` option, lent to modules as `ModuleHost.blastShove`). The destruction renderer uses it for its pieces and, with `shoveable`/`onLoosened`, makes a heavy object that is not fixed a piece when a blast reaches it. The test room marks heavy, free items that way, and wraps an item whose builder scales the root so that its spec, box and mass are in metres (a can of beans was 0.7 m and 460 kg). The characters test area pushes its people and knocks them down. The explosives area has scenarios that measure the push of a P13 shot and a thrown M67.
- 642f290: `buildItem` takes `destructible: true`: each mesh gets the `game-destruction` material of its kit tag (`DESTRUCTION_MATERIAL_BY_TAG`), and models listed in `data/destruction.json` (the three cans) are hollow shells welded to one another with their label as a skin. The items test area draws its items that way. `specFromObject3D` understands `userData.destructionSkin` (such a mesh stays on the part it overlaps and never becomes a part of its own) and `root.userData.destructionMass` (the real weight, split between the parts); `buildItem` passes the item's `weight` that way.
- 8dc6775: Loose pieces and debris can be picked. Every mesh of a part now carries `userData.destructionPart` (part id) and `userData.destructionObject` (id of the world object it belongs to), including the meshes of a piece made by a collapse or detach and the mesh a vertex-range part gets when it leaves a merged mesh (they used to lose it). Fracture fragments, decals and ground stains carry `userData.destructionDebris = true` so a host can skip them in a raycast.
- bcf60c8: `specFromObject3D` reads `userData.destructionContains` (`{ fluid, liters }`) of a mesh onto the part it makes, so that part is a container: a hole through it emits a `leak`.
- d24de8a: Soil and foundations (T10 §8). `game-contracts`: `DestructibleSpec.soil` (`SoilProfile`, `SoilLayer`), `PartSpec.structure.pile` (`PileSpec`),
  `ObjectState.soil` (`SoilState`) and the `settle` event. `game-destruction`: soil classes with the NBR 6122 basic pressures (`SOILS`), footings as
  elastic-plastic springs (subgrade modulus of a rigid footing, safety 3), piles by Décourt-Quaresma (`pileCapacity`, `pileLength`), and the object as a
  rigid body on them with the 1/200 out-of-plumb and P-delta: it settles, a heavy building on soft soil sinks, leans and tips over, on piles to firm
  ground it holds; `buildFrame({ footing, raft, piles, soil })`; option `soil` (`SOIL_DEFAULTS`). Off unless a spec has `soil`. `game-destruction-three`:
  draws the settlement and tilt under a `destruction-soil` node. `game-floorplan-structure`: `toDestructibleSpec({ soil, foundation, piles, soils })`
  puts the house on a raft (with piles) or on footings under each wall (`RAFT_THICKNESS`, `PILE_AREA`).
- b3f1cf1: The first shot, hit or leak no longer stalls the frame: the renderers build the shader programs they would make on demand (`warmUpProbes()` of the destruction, effects and fluids renderers returns meshes of those materials, `WarmUpProbes` in the contracts) and the test room renders them once, again whenever the lights of the scene change (a program is keyed by the light counts, and a material that does not use lights keeps the program of the lights it was first drawn with). `TestRoom.warmUp()` does it on demand. Measured in the items test area with a pistol on a soda can: the first frames after the shot went from 201 and 106 ms with 3 new programs to 15 and 8 ms with none.

### Patch Changes

- 3ebc4d5: A dent is never silently invisible: when fewer than 3 vertices of a mesh fall inside the dent radius (a mesh coarser than the dent), `applyDent` widens the radius to 1.5 times the distance to the nearest vertex, so the nearest vertices are pushed in.
- 31e7483: A skin mesh (`userData.destructionSkin`: a label, a coat) now moves with the surface of the shell under it when the part is dented (nearest shell triangle, barycentric weights, `applyPartDent`), instead of being dented on its own grid, so the two meshes never cross whatever their vertex grids are.

  The dent of a part also uses one reach for all its meshes: `Visuals.dentReach` finds the radius that gives each mesh at least 10 vertices (and 1.5 times the distance to the nearest), the part takes the widest.

- 7b5efe4: `specFromObject3D` (and the renderer's part matching and piece measuring) now work in metres for a scaled root: the root's world scale is kept, only its position and rotation are removed. A model drawn in other units and shrunk with `root.scale` no longer gets an oversized destruction body.
- 5b1d53f: `DestructionWorld.vent(objectId, partId, { point?, normal?, diameter? })` opens a through opening in a container part like a valve does (a `leak` event, the level drops, no damage and no `hole` event; `Hole.vent` marks it) and `seal` closes it. A `heat` hit of 470 °C or more on a part that leaks flammable fluid lights the leak (a lighter or a torch held at a gas jet): it burns, or goes off by its `explodes.chain`. The renderer ends a leak when its opening is closed.
- Updated dependencies [1331018]
- Updated dependencies [8feb42f]
- Updated dependencies [ef44e99]
- Updated dependencies [5b1d53f]
- Updated dependencies [b861fca]
- Updated dependencies [6889db1]
- Updated dependencies [5679830]
- Updated dependencies [e4663e1]
- Updated dependencies [1b1d611]
- Updated dependencies [9f7dadf]
- Updated dependencies [d610199]
- Updated dependencies [fa6ea00]
- Updated dependencies [9b27571]
- Updated dependencies [f62305b]
- Updated dependencies [945d00d]
- Updated dependencies [024d0e8]
- Updated dependencies [20cc300]
- Updated dependencies [89807ec]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [d032102]
- Updated dependencies [0e27281]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
- Updated dependencies [011e17a]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-destruction@0.8.0
  - @adatechnology/game-vfx@0.4.0
  - @adatechnology/game-vfx-three@0.3.0
  - @adatechnology/game-audio@0.2.1

## 0.7.3

### Patch Changes

- Updated dependencies [0aafb73]
  - @adatechnology/game-vfx@0.3.0
  - @adatechnology/game-vfx-three@0.2.1

## 0.7.2

### Patch Changes

- a41fcb7: The voices and the animal calls on `game-audio` (T6.1g). `game-characters-three` gets the sound bank of the bodies, 16 recipes whose traces equal the team code (the game's `grito` and `voz`, the art scene's `voice` behind groan, scream and leap, plus inhale, grab, bite, hurt, flesh, sever and gore), the table of the voices of the 13 undead types (`UNDEAD_VOICES`) and `createCharacterSound(host.audio)` (voices by moment, `body` events, what the player hears, the screamer's wind-up). `game-animals-three` gets the four calls of the game's `bichoSom` and `createAnimalSound` with the page's cooldowns. Both test areas play on the room's engine (new actions `voice`, `special_call` and `call`). `game-audio` exports the art scene's primitives (`sceneNoise`, `sceneTone`, `sceneVoice`, `sceneRecipe`); `game-destruction-three` uses them instead of its own copy (same recipes).
- Updated dependencies [a41fcb7]
- Updated dependencies [485acc7]
- Updated dependencies [d15e990]
- Updated dependencies [f49e466]
  - @adatechnology/game-audio@0.2.0
  - @adatechnology/game-vfx@0.2.0
  - @adatechnology/game-vfx-three@0.2.0
  - @adatechnology/game-contracts@0.13.0
  - @adatechnology/game-destruction@0.7.2

## 0.7.1

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0
  - @adatechnology/game-audio@0.1.2
  - @adatechnology/game-destruction@0.7.1
  - @adatechnology/game-vfx@0.1.3
  - @adatechnology/game-vfx-three@0.1.3

## 0.7.0

### Minor Changes

- 968d7df: `renderer.explode(point, energy, radius, { report })` pushes each piece with the energy that reached its object (shelter and confinement of the `world.explode` results); without a report the old formula.

### Patch Changes

- Updated dependencies [968d7df]
- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0
  - @adatechnology/game-destruction@0.7.0
  - @adatechnology/game-audio@0.1.1
  - @adatechnology/game-vfx@0.1.2
  - @adatechnology/game-vfx-three@0.1.2

## 0.6.0

### Minor Changes

- 0f9e616: `createDestructionSound(engine)` registers the material sounds of the art scene (`glass`, `wood`, `thunk`, `ping`, `clang`, `chip`, `crumble`, `thud`, `hiss`, `boom`, `burst`, `crack`) and the game's `explosion_boom` in `@adatechnology/game-audio`, and maps the renderer's `onSound` keys through a replaceable table (`art_scene` or `game` style). The renderer sends `burn_end` when a part goes out or finishes burning, and `burn_loop` is the fire loop that rises with the parts in flames. `game-audio` is a dependency.

### Patch Changes

- Updated dependencies [7fd46fb]
- Updated dependencies [0f9e616]
- Updated dependencies [3a8cc95]
  - @adatechnology/game-contracts@0.10.0
  - @adatechnology/game-audio@0.1.0
  - @adatechnology/game-destruction@0.6.1
  - @adatechnology/game-vfx@0.1.1
  - @adatechnology/game-vfx-three@0.1.1

## 0.5.0

### Minor Changes

- aa2c014: `game-destruction-three` draws blasts and fires with the effects world (T5.1f). A new `RendererOptions.vfx` takes the world the host shares (stepped by the host's `VfxRenderer`); without it the renderer makes its own world and `game-vfx-three` layer and steps them in `update`, so existing callers keep working. An `explode` event plays `ev.effect ?? 'generic'` (the M67 scaled by `radius / 15`; an id the catalogue does not know falls back to it), the five old bursts and the point light are gone, and a burning part gets one `vfx.fire` that follows it and stops when the part stops burning. `explode(point, energy, radius, options?)` takes `{ effect, direction, visual }`; `visual: false` keeps only the shove and the sound. `RendererOptions.explosionLight` is removed (the light belongs to the effects world) and `RendererOptions.camera` is new. Debris, sparks, ash, steam, drips and leaks go through the shared sprite pool (see `t5-1fg-sprite-pool`).

  `game-destruction` gets `blastFrontSpeed` (default off): glass an explosion reaches breaks `distance / speed` seconds later, in `update`. The `explode` event now carries `effect` from `explodes.effect`.

  `game-vfx-three` names its puff, spark and glow meshes (`vfx-puffs`, `vfx-sparks`, `vfx-glows`) and draws blank mark textures when there is no DOM, so it runs headless.

- 6aa11f1: One sprite pool for the whole kit (T5.1f-g, spec 001). `game-vfx` gets `vfx.burst(kind, point, normal, count, speed?, options?)`, `vfx.spawn(...)`, `vfx.onLand(owner, fn)` and `vfx.sprites()` over 14 kinds (`data/sprite-kinds.json`, `patchSpriteKinds`; the numbers and the generator are the ones of the old `particles.ts`), with `floor` and `rise` spawn options; `game-vfx-three` draws them in two layers (`vfx-sprites-additive`, `vfx-sprites`). `game-destruction-three` and `game-fluids-three` delete their own `particles.ts` and use the pool (`ParticleKind` stays as an alias of `SpriteKind`; `FluidRendererOptions` gets `vfx` and `camera`; the destruction renderer plays the effects of the Phase 2 events through `eventEffects`, default `EVENT_EFFECTS_MAP`). `game-weapons-three` plays the muzzle flash and the casing of a shot seen from outside through `host.effects` (`muzzle_glock|ak|r870|barrett`, `casing_brass|shell|50`, by case type, in `data/world-effects.json`); the `shot` host event of `game-contracts` carries optional `origin` and `direction`, and the effect sink falls back from explosions to the Workshop recipes (`param` by index or id).

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [3f89fd3]
- Updated dependencies [55037ce]
- Updated dependencies [51d16d1]
- Updated dependencies [4415620]
- Updated dependencies [aa2c014]
- Updated dependencies [6aa11f1]
- Updated dependencies [6aa11f1]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0
  - @adatechnology/game-vfx@0.1.0
  - @adatechnology/game-vfx-three@0.1.0
  - @adatechnology/game-destruction@0.6.0

## 0.4.0

### Minor Changes

- 86179cc: Desenha os eventos de parede: `spall` (remendo da cor do núcleo), `stage` 2 (fragmentos do tamanho da peça com os furos de `Fragment.marks` presos neles, a peça continua desenhada) e `expose` (vergalhão em cilindros instanciados, `renderer.rebarCount()`). A abertura cortada na malha fica para o renderizador de casas.

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
- Updated dependencies [95c4bdd]
  - @adatechnology/game-contracts@0.8.0
  - @adatechnology/game-destruction@0.5.0

## 0.3.3

### Patch Changes

- Updated dependencies [572f2fa]
  - @adatechnology/game-contracts@0.7.0
  - @adatechnology/game-destruction@0.4.2

## 0.3.2

### Patch Changes

- Updated dependencies [bd41a66]
- Updated dependencies [16c1453]
  - @adatechnology/game-contracts@0.6.0
  - @adatechnology/game-destruction@0.4.1

## 0.3.1

### Patch Changes

- 76ae86f: Chain reaction of explosives (A11). A part with `explodes.chain` is set off by a bullet, fire or a blast within reach and explodes after the delay of that trigger (fixed or drawn from the seed); the world emits `primed` and then `explode`, a part goes off once, blasts resolve in order of time and the delays count from the blast that armed the part, so the timeline does not depend on the `dt` of `update`. `explosivePart(explosive, part)` builds the part from an `ExplosiveDef` of `game-weapons` (fuel barrel, car tank, propane, pump, station tank). A bullet or a blast that would have destroyed such a part now arms it instead. `game-destruction-three` draws the fire of a part primed by a shot or fire.
- Updated dependencies [04929d4]
- Updated dependencies [76ae86f]
- Updated dependencies [d10c7f7]
- Updated dependencies [a569662]
- Updated dependencies [b3a5d99]
- Updated dependencies [9666008]
- Updated dependencies [9666008]
- Updated dependencies [f4da1a6]
- Updated dependencies [c0fcb62]
- Updated dependencies [85ac930]
  - @adatechnology/game-destruction@0.4.0
  - @adatechnology/game-contracts@0.5.0

## 0.3.0

### Minor Changes

- 1920f22: `DestructionRenderer.explode(point, energy, radius)` draws a blast that has no exploding part (flash, fire, smoke, light, sound and a shove on pieces in range). `world.explode` emits no event, so a grenade used to leave only debris; the test room now calls the new method when a thrown explosive detonates.

  `explode` is a new **required** member of the `DestructionRenderer` interface: any implementer of the interface (a custom renderer, a test double) must add it.

### Patch Changes

- Updated dependencies [71fb367]
  - @adatechnology/game-contracts@0.4.0
  - @adatechnology/game-destruction@0.3.2

## 0.2.1

### Patch Changes

- Updated dependencies [6022fe5]
  - @adatechnology/game-contracts@0.3.0
  - @adatechnology/game-destruction@0.3.1

## 0.2.0

### Minor Changes

- 4573613: `bind` can now draw a part by a vertex range of a merged mesh: `BindOptions.parts` values also accept `{ mesh, range: [v0, v1] }` (new exported type `MeshRange`, alone or in an array with plain meshes). Dents, char and heat colours (through vertex colours), melt and hole/crack decals apply only to that range. When the part detaches, collapses (the renderer now also splits loose groups on `collapse` events) or breaks, its faces are extracted into a new mesh for the loose piece and the range is collapsed in the merged mesh; `restore` and `clear` bring everything back. Invalid ranges throw from `bind`.

### Patch Changes

- Updated dependencies [4babeca]
- Updated dependencies [463c9cc]
- Updated dependencies [5603151]
- Updated dependencies [d913ace]
  - @adatechnology/game-contracts@0.2.0
  - @adatechnology/game-destruction@0.3.0

## 0.1.2

### Patch Changes

- Updated dependencies [cbcbd82]
  - @adatechnology/game-destruction@0.2.0

## 0.1.1

### Patch Changes

- cb132c2: `userData.destructionPart` may be a string or an object `{ id, material?, parent?, kind? }` in `specFromObject3D` and `bind`; `parent` + `kind` add an explicit joint.
- 308a258: Tall thin pieces (a door off a fridge) now topple instead of balancing on an edge: a narrow support gets a topple push and the piece does not sleep until it rests on a stable support.
- 2363a12: Fragments and debris of vertex-coloured meshes use the average vertex colour (cached per mesh) times `material.color` instead of coming out white.
- Updated dependencies [930b9ab]
- Updated dependencies [745e342]
- Updated dependencies [cc23a66]
- Updated dependencies [d727a0c]
- Updated dependencies [f1e3349]
- Updated dependencies [fd82f4a]
- Updated dependencies [632a45a]
  - @adatechnology/game-contracts@0.1.1
  - @adatechnology/game-destruction@0.1.1

## 0.1.0

### Minor Changes

- 1691ef2: New package `@adatechnology/game-contracts` (global `GameContracts`, no runtime dependencies): the destruction contract (`DestructibleImpl`, `IMPACT_CONTRACT`, `checkDestructible`, `checkHit`, hits, events, state), weapons (`Shot`, `Use`, `shotToHit`), fluids (`ContainerSpec`, `LiquidId`, `ItemUseDef`), item animations (`AnimationClipSpec`, `checkAnimation`) and the `TestableModule` a module hands the test room. The destruction, destruction-three, weapons, fluids and test-room packages depend on it and re-export the moved types, so existing imports keep working; their IIFE bundles now include the contracts. `game-test-room` gains `room.loadModule(module)` (items under the module group, scenarios as buttons, contract checks written to the log), `room.playAnimation` / `room.animations()` with an animations panel, and `TestRoomItem.impl` / `animations`. `game-destruction`: collapse events are computed after all losses (never for a broken part), brittle thin parts break from drops (`fragility`), and `checkDestructible` takes its material ids from the built-in table. `game-destruction-three`: `hardLanding` syncs the transform before the hit and `Piece.localCenter`. `game-fluids`: tap API (`addTap`, `setTap`, `removeTap`, `taps`, `tap` event).
- 0256a5b: Initial release (0.1.0): three.js renderer for `@adatechnology/game-destruction` with vertex dents, hole and crack decals, char and heat glow, melting and puddles, fragments, loose pieces with light physics and pooled particles, plus `specFromObject3D` and `heatColor`.

### Patch Changes

- Updated dependencies [1691ef2]
- Updated dependencies [5feff74]
  - @adatechnology/game-contracts@0.1.0
  - @adatechnology/game-destruction@0.1.0
