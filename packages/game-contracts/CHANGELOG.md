# @adatechnology/game-contracts

## 0.65.0

### Minor Changes

- e66699d: A ferida na mão ou no braço muda o que o corpo segura, no jogador e no boneco, com pistola e revólver. Mão gravemente ferida solta a arma na hora: ela cai da mão até o chão, como objeto, e aquela mão não pega nada até curar; curada, o E pega a arma de volta. Ferida no meio da recarga, a recarga para (`WeaponState.letGo`, comando `let_go` da sala): o que não foi concluído não é dado. Ferida leve na mão só enfraquece a pegada (`DisarmGrip.strength`: a arma agarrada ou golpeada sai mais fácil). Com o braço de apoio ferido a arma fica numa mão só e as teclas de recarregar avisam que faltam as duas mãos; uma recarga já começada vai até o fim. Braço ferido treme a arma em volta do punho, nunca a câmera, e os tiros do jogador abrem com o tremor (`WeaponStance.unsteadyDeg`, em graus). Quem tem escudo decide por mão: a direita solta a pistola, a esquerda o escudo, na hora, e curado pega de volta. O soco e o empurrão nunca saem de um braço que não pode: vai o outro braço, e sem nenhum, um chute (o lutador sem braços acha a distância do seu chute frontal); ferido no meio do golpe, o braço não acerta. O corpo são continua igual. A regra mora em `handsUseOf` (`mannequin-hands.ts`), que também diz numa leitura (`both`) se as duas mãos seguram e os dois braços levantam. O painel ganhou as feridas de mão e braço. Limites: a arma não troca de mão (falta a recarga com uma mão só), e a que caiu da segunda mão se escolhe de novo no painel (a mensagem diz); arma longa ainda não muda com a ferida.

## 0.64.0

### Minor Changes

- d1d37a8: O golpe planeja os dois braços inteiros, não só a mão que segura a arma: o antebraço e o braço ficam fora da cabeça num golpe mirado para cima, o ombro não vai além de 60° para trás do corpo, e o braço de apoio é marchado pelo golpe todo com o limite de velocidade do outro, sem atravessar o tronco nem dar a volta na cabeça num quadro.

  Em primeira pessoa, os dois braços e a arma entram no golpe e voltam dele em 0,16 s, em vez de saltar no primeiro e no último quadro.

  `HandStrikeTrack` ganha `support` (`HandStrikeArm`), o braço de apoio do golpe, e `game-characters` ganha `armThread`, `armEasiest` e `armLay`.

- d732b1b: O golpe de duas mãos mantém as duas no cabo e a ferramenta fora do corpo ao mesmo tempo: a subida e a volta são varridas junta a junta, sem trocar o ramo do braço, pelo caminho mais barato entre corpo, mão de apoio e vista (`sweepOver`). A mão de apoio escorrega na linha do cabo (`HandPathSlide.haft` e `aside`), não na linha da pegada ao fio, e não entra na dobra do cotovelo. Em 1ª pessoa o braço alcança com a escápula do corpo, a mão de apoio gira em volta do cabo redondo como a do corpo, e a mão que bate fica na vista, com o olho do momento (`ReachTrial.eye`). Também `armSwivelBetween` e `segmentsApart`.
- af273df: O golpe foi redesenhado: o tronco fica de frente para o alvo e a face que bate vai à frente. O giro do corpo somava por cima do giro do clipe, desfazia a subida e dobrava depois do impacto (o taco terminava com o peito 180 graus virado e as mãos atrás das costas). Agora ele só cresce na batida, quadril e peito não passam da própria amplitude, e cada ataque diz quanto dele usa (`BodyCommit.turnShare`, obrigatório). A batida e o acompanhamento são uma varredura só das juntas do braço pelo ponto mirado, e o tronco só se curva quando a mira está abaixo do ombro: o taco no nível não passa mais por cima da cabeça. Também `ReachTrial.head` (opcional).

## 0.63.0

### Minor Changes

- be54dff: O alcance das juntas sai do quadro principal (§14): categoria `characters.joint-reach` (`WORKER_KIND_ID.CHARACTER_JOINT_REACH`, `skeleton.jointReachKind`, também no worker do `game-kit-defaults`), com `skeleton.jointReachOf`, `skeleton.restReachOf` e `skeleton.provisionalReachOf`. A área do manequim abre com a fileira espaçada por um alcance provisório pela estatura e a reespaça uma vez, quando todos os alcances chegam; `ready()` da área espera por eles, `play.ready()` não.
- 7d7ff03: O primeiro tiro numa parede de casa ou de muro de lote não liga mais programa de shader no meio do jogo. A casa leva na própria cena as sondas do seu rombo (`userData[WARM_UP_PROBES_KEY]`, contrato novo `WarmUpProbesSource` no `game-contracts`): a casca de cada material de parede que pode ser cortado e os tijolos instanciados com e sem cor, feitos pelos mesmos construtores do jogo (`shellMaterial`, `unitsMaterial`). O aquecimento da cena do `game-render-three` acha essas sondas em qualquer objeto da cena e as desenha com ela, então toda sala que desenha a casa (a área de plantas, a sala das casas, o jogo) liga os programas na carga, e não só a sala que registrava a parede-alvo à mão.
- 5e5b16e: Chutes com as duas pernas e rasteira: chute frontal, lateral e circular e a rasteira em pé, de qualquer perna e guarda, feitos para o esqueleto de cada corpo e medidos em captura de movimento (CMU, 100STYLE, ACCAD: tempos, alturas, alcance, velocidade do pé, pé de apoio girando no circular, pelve sobre o pé de apoio). Os chutes são resolvidos fora do quadro (`characters.kick-keys` no worker do kit), mirados com a cinemática inversa da perna (`createKickLeg`), defendidos com antebraço, canela, passo atrás ou para o lado e pé levantado; o corpo atingido é empurrado e dobra, curva sobre a costela ou a perna cede; a rasteira derruba (pelve abaixo de 45 % da estatura em cerca de 0,27 s) ou faz tropeçar, e o corpo levanta pelos clipes de chão. No modo jogar do boneco: K, K K, Shift+K, J e Alt para a perna da frente; os lutadores também chutam o jogador.

  A queda e o tropeço ficam genéricos no SDK (`fallOf`, `staggerOf`, `FALL_MEASURED`): o contrato já tem as causas `shove`, `knockout` e `bump` documentadas; só `sweep` está feita.

- ef6ce5a: Esbarrões: causa `bump` em `fallOf`/`staggerOf` (`bumpOf`: impulso inelástico entre os dois corpos pelas massas, velocidade de fechamento, ângulo do contato e base de cada um; quem esbarra também sente; números escolhidos em `BUMP_RULES`): ombro raspado andando é um tranco do tronco que o corpo atravessa andando, esbarrão mais forte reusa o limiar e os passos do empurrão (1 a 3 passos) ou a queda dele. `createPedestrianFlow` no game-crowd: pedestres com destinos cruzados numa rua, olhar à frente e desvio (separação da horda), lapsos de atenção que geram esbarrões, quem levou olha e às vezes encara; `kinds` e `behaviour` são o ponto de extensão para hordas, tipos de zumbi e correria. Novo tipo de worker `characters.stepping-keys` (passos de cambaleio fora do quadro). Sala do boneco: bancada "Rua: pedestres (esbarrões)" 10/30/60 no modo jogar, o jogador atravessa andando ou correndo (`play.pushPlayer`), medição 10/30/60 em `docs/desempenho-pedestres-esbarroes.md`.
- 3de5b97: Cliques seguidos encadeiam o combo do jogador. `createStrikeChain` (game-player) guarda o clique dado durante um golpe e solta o próximo golpe na janela do atual (o contato, `STRIKE_CHAIN_DEFAULTS` e `opensAtOf`), um só: o excesso é descartado; uma pausa maior que o `reset` do combo depois da volta à guarda recomeça a cadeia. A sala de teste usa a fila no soco de mãos nuas e nas ferramentas de soco e do combo (`fists`; antes o clique antes do impacto se perdia), larga o clique guardado com o jogador caído, sentado ou na escada, e conta os passos do combo por ela; um corpo canhoto (`RoomAvatar.lead` 'R') joga os passos com as mãos trocadas, o jab sempre na mão da frente. `BlowPhases` ganha `end` (o corpo de volta à guarda), dado pelo boneco e pelo corpo do jogador. A página da sala começa com o combo ligado (`?combo=0` desliga). A camada de luta do boneco segue a mesma regra (`opensAtOf`) e o golpe encadeado começa do `drive` (a preparação na guarda é pulada): um soco a cada 0,23 a 0,27 s, com a mistura de 0,15 s (`FIGHT_BLEND_CHAIN`) acabando antes do lançamento do próximo. O boneco diz o lado que lidera a guarda (`lead()`).
- d3378a1: O jogador não entra mais no corpo de ninguém: fora da borda da arena o andar passa a respeitar o que está no caminho, a trava de um módulo (`addBlocker`) recebe `from`, de onde o jogador parte, e só barra o passo que aprofunda; quem cai, está no chão ou se levanta barra onde é desenhado, e o jogador em cima de quem se levanta recua.
- 3e41802: O escudo balístico entra no menu de armas: Shift+J, segurar J e o número, ou E ao lado dele, para pegar e largar. Largado, cai no chão, e a mão apanha o mesmo escudo de lá (`addObject().takeUp`, `ShieldInHand.lift`, `standByShield`). A pancada para no primeiro corpo ou escudo à frente (`against`), só conta no contato, e quem a leva recua em passos (`bashImpulse`, `shoved` em newton-segundo). Escudo contra escudo tem som próprio (`shield_clash`).
- 217b308: A explosão empurra na direção da onda, não mais só na horizontal. `blastDirection` (novo, `game-contracts`) é um modelo de jogo inspirado no método da imagem: soma o impulso da onda direta (raio da carga ao alvo) e o da onda que o chão reflete, vinda da imagem da carga sob o chão com 0,8 da carga (fator 1,8 da UFC 3-340-02, cap. 2, para carga de superfície em chão comum; 2,0 em chão rígido). Carga no chão perto do corpo joga para cima (8 kg a 1 m: 48°); na altura do peito empurra de lado (14–22°); longe, varre rente ao chão. Limitação: na região de reflexão de Mach (longe de carga elevada) o modelo superestima a subida (cerca de 10° a 5 m de uma carga na altura do peito).

  - Carga acima do alvo empurra para baixo; num corpo apoiado essa parte vai para o apoio (`restingVelocity`): o corpo cai ou é esmagado onde está, sem velocidade para dentro do chão. Dentro da distância de contato (0,3 m) o empurrão encolhe em vez de virar de uma vez, sem salto quando a carga passa pelo alvo.
  - Carga enterrada é lida na superfície (`chargeOnGround`), no raio e na distância.
  - `knockOf` aceita `ground` opcional (padrão: altura dos pés). `blastShove` usa a mesma regra quando o alvo diz `ground` (a superfície em que ele se apoia) e `BlastShoveOptions` ganha `groundReflection`; sem `ground` a direção é a de antes.
  - **Semântica de `lift` mudou**: agora é somado ao y do vetor unitário 3D da onda (antes, ao horizontal "para longe"). O padrão de `DEFAULT_BLAST_IMPULSE.lift` (corpos) passou de 0,15 para 0; o de `DEFAULT_BLAST_SHOVE.lift` (objetos soltos) continua 0,3.
  - A velocidade de uma carga até a altura do peito é a mesma de antes (`blastBodySpeed` no peito); acima, perde a parte que vai para o chão.
  - A multidão passa o chão de cada pessoa; o renderer de destruição passa a superfície sob cada peça ou móvel apoiado (terreno, topo fixo ou peça), e nada para uma peça no ar.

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

- cb904c5: Pistolas no boneco: cores de fábrica por arma, fratura exposta e órgãos no caminho da bala.

  - `finishesOf(id)` e `buildWeaponModelById(..., { finish })` cobrem as cores de fábrica de 16 armas curtas (a primeira é a de sempre); ferrolho e armação são pintados separados.
  - Cão em fresta própria no ferrolho e Five-seveN desenhada pela foto.
  - Tiro forte num osso de braço ou perna quebra e, com energia bastante, expõe a fratura (`boneStrikeOf`, `createMannequinFractures`).
  - A bala acha os órgãos no caminho (`organHarmOf`, `createMannequinOrgans`); `setLevel('xray')` mostra órgãos e ossos.
  - `GunnerSettings.finish` virou `finishes`, a cor escolhida por arma.

- 32f4776: Pedestres andam pelo motor de física e a rua deles é montada pelo game-kit-scene.

  - `createPedestrianFlow` (game-crowd) pede `physics: { loop }`: cada pedestre é uma cápsula que anda no mundo do host (`createCharacter`, sombra na camada `character`). O fluxo decide a velocidade (desvio, separação, borda da rua) e entrega a `moveCharacter` na fase `actors` do laço; o motor move, separa e o fluxo lê onde o corpo foi. Sai o integrador próprio (`agent.x += agent.vx * dt`) e o empurrão por posição. `flow.step(dt)` devolve os esbarrões dos passos que o laço deu; quem é dono do laço o avança. Novos: `dispose()`, `frameMs`, `PEDESTRIAN_DEFAULTS.height`, `strength`, `touch`.
  - Esbarrões da semente 1 (30 pedestres, 60 s): 25 → 16. Duas cápsulas nunca entram uma na outra: só se tocam apertadas na pele de 2 cm do motor, e a separação as vira antes.
  - `attachStreetStretch` e `drawStreetKerbs` (game-kit-scene, entrada própria `@adatechnology/game-kit-scene/stretch`): um trecho reto de rua sem mundo (asfalto do game-urban e a guia do `attachStreet`, que agora usa o mesmo `drawStreetKerbs`).
  - A sala de personagens recebe a rua da página (`streetGround`) e os pedestres andam na física da sala (`host.physics`).
  - Pedestre caído vira cápsula baixa (sem coluna invisível) e volta a ficar em pé ao levantar; o fim do cambaleio e o `moveBy` andam o corpo pelo motor (varrido, nunca dentro de outro) em vez de teleportar. Esbarrões da semente 1: 16 → 15.
  - `PlayerState.radius` (game-contracts, opcional; a sala de teste passa `PLAYER_RADIUS`): a rua usa o raio real da cápsula do jogador, e o jogador correndo volta a derrubar o pedestre.

- 78a0fbf: O golpe que acerta um boneco soa. Porta nova `ModuleHost.bodySounds` (`HostBodySounds`: `swing` e `hit`) e `blockedSoundId`; `TestRoom.bodySoundsPlayed`. Na área dos bonecos soam jogador → boneco, boneco → jogador e boneco → boneco (dupla e luta), com som próprio no golpe defendido; nas lutas entre outros, os impactos dividem o grupo de vozes `body_blow` e os movimentos, o `body_swing`. O soco no rosto e o empurrão ficam mais altos, e o movimento do soco e do chute, mais baixo.

### Patch Changes

- fc84838: O furo do mundo (`Hole`) diz o calibre do projétil e até onde ele entrou (`caliber`, `penetration`: o caminho quando atravessa; senão a regra que o parou, linear ou NDRC modificado). No tubo, a cratera de entrada esmaga no meio um túnel da largura do calibre até a profundidade da penetração (NDRC: cratera e depois túnel), e a escama de saída é o tronco de cone do tampão de cisalhamento (lado reto do túnel à borda), escolhida por `TubeCrater.exit` e não pela face. As chaves das lascas cobrem uma parede de qualquer espessura.

## 0.62.1

### Patch Changes

- 27b8380: Marcas de tiro (bugs-rua R34, R35). game-destruction: a cratera da face nua diz a face em que está (`normal` do `spall` de camada -1) e tem o tamanho da cratera que o tiro abre numa unidade (`craterAcross`: 6 cm pistola, 10 cm fuzil), não 22 cm. game-destruction-three: cratera e lasca de reboco irregulares (contornos compartilhados `crater-look.ts`, girados, esticados e dimensionados pelo tiro, nada criado por tiro em face plana), com a borda de material novo e o fundo escuro; o furo em alvenaria e concreto é irregular; a cratera no concreto ou tijolo sob o reboco que a casa desenha também é desenhada; marca sem face desenhada perto não é desenhada (nada no ar ao lado da peça); a mancha perto da borda encolhe até ficar na face; `reseatMarks` leva para o tijolo as marcas do reboco que caiu, ou as tira quando nada fica atrás. game-floorplan-three: o recorte da casa chama `reseatMarks` depois de pintar o recorte.

## 0.62.0

### Minor Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- e0c0444: A part can declare the supports it needs (`JointSpec.required`, `SupportEdge.required`): it stands only while, for each key on its supports, at least one of them still carries it. A needed support bears by contact: it carries while both parts stand, its joint torn or not. The load path rule (`solveSupports`), the destruction world and the sizing of the structure read it the same way. The rafters of a gable roof need their foot (the wall plate) and their head (the ridge), so cutting the wall under one side drops that side instead of leaving its rafters hanging from the ridge.
- d651052: The street of the houses room stands in the world by the assemblies `attachStreet` uses: parked cars, poles and trees stop shots and walking bodies, and the lamps follow the hour of the room's weather. `AreaSite` takes `step`, `collide` and `solids`; `standTrees`, `standParking` and `bindPlantParts` are new; a standing pole is drawn by its instanced pieces until it is first touched (`attachPowerNetworks` option `standPoles`).

  `StreetWorld.destruction` of `createStreetSite` now takes the world and renderer of a `KitWorld`.

## 0.61.0

### Minor Changes

- f20cf7e: Map power composition (spec 028, T4.2 and T4.3): `composeCity`, `composeVillage`, `composeNeighborhood` and `composeHighway` in `game-kit-scene` lay the networks of a plan by context preset (`composeCityNetworks` takes `avoid` now); a blast reaches the poles still drawn as instances (`PoleDestructionPort.applyBlast` gives them the explosive hit of the blast's own point and energy, `PolePromotionManager.hitByBlast` takes `energy` instead of an invented `impulse`; `attachPowerNetworks` hears the world's `blast` and `explode` events and has `blast()` for a host whose blast tells nothing); the pole port follows the pieces of a pole by the meshes the renderer tags and takes any host with a destruction world and a renderer (`PoleWorldHost`), so the interactables test area uses it instead of its own copy.

## 0.60.0

### Minor Changes

- a188b1f: Amostrador de pose da matriz de ações (spec 025, TA.0 passo 4). `PoseHost` ganha `key(code, down)`; `createHeadlessRoom` devolve `HeadlessRoom`, a sala com o teclado do jogador (`key` despacha o `KeyboardEvent` na janela; a sala não ganha método). `@adatechnology/game-characters-three/testing` exporta `sampleActionTimeline` (24 amostras por fase em passo fixo de 1/60 s, lidas do corpo que a sala posou), `firstPersonArmOf` (a leitura única do braço de primeira pessoa), `locomotionDriver`, `pickUpDrivers` e `handUseDrivers`.
- 9a6f9c3: Tipos da matriz de ações (spec 025, TA.0): `ActionCase` e `CatalogueSource` (um caso sorteado de ação sobre um item de catálogo) e os da linha do tempo de uma ação: `TimelineCase`, `JointSample`, `PoseSample`, `ActionPhase`, `ActionDriver` e `PoseHost` (as entradas públicas da sala sem tela, reescritas no contrato para não depender da sala). Só tipos, sem three.js.

## 0.59.0

### Minor Changes

- 62e8b6a: O cano da arma na mão aponta para o que a mira cobre. `ModuleHost.aimTarget()` (novo, opcional) diz onde a linha da mira encontra o mundo (o raio do olho na 1ª pessoa, o da câmera de ombro na 3ª); a sala de teste o empresta (`body-frames.ts`, um raio por quadro) e o `game-weapons-three` gira o que atira (`turnBoreOnto`) em volta do ponto do cano junto da empunhadura até a linha do cano passar por esse ponto, nas duas câmeras e em toda mira; duas armas convergem nele. Mirando pela alça o cano fica paralelo sob ela, e a arma em recarga (ou o arco sem puxar) sai da mira aos poucos. Antes a arma ficava paralela à mira fora da linha do olho (e pistola, submetralhadora curta e duas armas seguiam só metade da inclinação): o cano passava ao lado da mira (até 51° a −70°) e o traçante saía da boca em ângulo com ele.

  Os lugares das mãos são assentados na arma com o grupo da mão em repouso: a palma no meio de uma peça (o punho do arco) saía pela face que o giro da arma anterior escolhia, e o arco depois de uma arma girada ficava 7,6 cm fora da pegada dele.

- dc97a9e: Controles de registro (chuveiro, torneira, boca do fogão, válvula do gás): o controle diz para que lado o registro gira agora (`ItemControl.turn`: eixo e ângulo no objeto, abrindo para um lado e fechando para o outro) e o gesto `turn` gira a mão em volta desse eixo e para esse lado (`HostGesture.turn`, `GestureHandParams.turn`), em vez de girar sempre um quarto de volta para o mesmo lado. Vale na sala de teste e na casa.
- f9b37c3: Os dedos e o polegar fecham na superfície da arma que a mão segura, pelo mesmo `createFingerWrap` dos itens: o polegar não some mais dentro da arma ao mirar. `HeldTool` (game-contracts) é a arma que cada mão segura como desenhada; o módulo a empresta junto com os alvos (`setHandTargets(source, seat, held)`) e a sala chama `grasp` dos braços da 1ª pessoa e do corpo da 3ª com ela. O módulo de armas responde pelo nó desenhado (`Viewmodel.heldObject`, `WeaponFx.held`). O fechamento (`createFingerWrap`) passa a tratar o dedo que toca a coisa em todos os giros (polegar sob o guarda-mão): escolhe o giro com menos dele dentro, medido por paridade de cruzamentos em cada malha.

### Patch Changes

- 8f92f2f: Ferramentas de duas mãos em 3ª pessoa (picareta, machado, lança, katana, pá, marreta, tacos): seguras pelo cabo à frente do peito, de cabeça para cima e cruzadas para o ombro de apoio, nunca no ombro como arma. O repouso é função da pegada e do corpo: o cotovelo procura o giro a partir do lado padrão (não de onde estava); a mão pedida para onde o último alcance a deixou, medido no corpo, fica com aquele braço (o alcance não reproduzia a própria resposta e a ferramenta deslizava quadro a quadro); e o peito gira para a pegada de apoio do repouso (`HandTargets.chestToward`, novo no contrato), não para onde a mão de apoio foi parar. A mão de apoio fechada num cabo que atravessa o punho gira em volta dele para o pulso ficar na sua faixa.

## 0.58.0

### Minor Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

## 0.57.0

### Minor Changes

- 862a5e3: A fumaça, a poeira e o vapor batem no proxy do veículo, não na superfície desenhada. O proxy (`DestructibleImpl.proxy`, `vehicleProxy`, `MAX_PROXY_BOXES`) são até 12 caixas no referencial do `describe()`, medidas quando o veículo é montado e recolocadas quando ele vira ou afunda no referencial (capotagem, roda perdida, explosão): a carroceria cortada no começo e no fim da cabine e a cada 2 m, cada pedaço a caixa dos vértices desenhados nele, e as rodas de um lado que ficam perto uma caixa só. O raio do mundo ganha `RaycastOptions.bodies` (`'drawn'`, o padrão; `'proxy'`; `'none'`) e `RayHitInto.proxy`; `worldAirSolids` passa a ser exportado e usa `'proxy'`. Cada passo do ar diz se encontra os corpos que o host move (`ConfineMove.bodies`): partícula de vida curta ou pequena (`meetsBodies`, `BODIES_MIN_LIFE` 1 s, `BODIES_MIN_SIZE` 6 cm: as línguas do fogo, a cinza, o rastro de uma lasca, a lasca fina) passa pelo veículo e só bate no chão e no que está parado; `ConfineMove.bodies` ausente vale `true`. Um corpo sem proxy (`proxy()` devolve `undefined`) continua respondendo pela superfície desenhada. Para o jogador: a fumaça não escapa mais pelos furos de bala da lataria, e um puff pode parar um pouco fora do painel. A fumaça dentro da cabine sai pelo vidro fechado quando o host não acompanha o espaço da cabine (`trackCabinEnclosure`); a área de veículos da sala acompanha.

## 0.56.0

### Minor Changes

- 6f3726b: Explodir o carro não refaz mais a forma das peças que só se mexeram. Uma peça de veículo cujas malhas mudaram todas de pose do mesmo jeito (a carroceria balançada pela explosão, a roda na mola, o para-choque solto) devolve os mesmos triângulos com o lugar onde estão agora (`DrawnCollider.mesh.frame`). O mundo da destruição passa isso adiante sem andar vértice por vértice (`HostedMesh.frame`). O motor só move o corpo estático (`setPose`), em vez de montar outra forma de malha (`Shape.Create`). Uma peça amassada, que se separou ou cujo carro monta cascos continua sendo refeita.

## 0.55.0

### Minor Changes

- d348e69: Pistolas e revólveres na primeira pessoa: recarga com arco e ferrolho, tambor e cão que guardam o lugar, miras no centro da tela, tecla de engatilhar (vírgula) e tecla de guardar (J).

  - Recarga da pistola: a arma inclina e sobe para o carregador cair, volta ao nível para o novo, é empurrada com a base da mão e, vazia, o ferrolho que o último tiro deixou travado atrás é solto para a frente (`slide_release`). Uma pistola pega vazia já vem com o ferrolho travado. Antes a recarga era reta e o ferrolho nem aparecia andando.
  - Revólver: a mão que atira segura o cabo enquanto a mão de apoio abre o tambor, traz o carregador do cinto e fecha (`data/reload-feed.json`); o cano sobe para os estojos caírem e desce só 0,05 rad para as balas entrarem (mais que isso passava o cotovelo do braço que atira à frente do plano próximo da câmera; remendo, a raiz é o solver do cotovelo em `game-characters-three`).
  - O tambor do revólver mostra um furo vazio ou a cabeça de uma bala em cada câmara (`ModelParts.rounds`), conforme a munição que a regra diz, e gira uma câmara por tiro, de qualquer revólver (6 ou 7 câmaras), guardando o ângulo entre os tiros (`fx/revolver-cylinder.ts`). Antes girava sempre um sexto, sem guardar o ângulo.
  - Cão do revólver: `WeaponState.setHammer(cocked)`, `hammerCocked` e o evento `hammer` (`HostEvent` `hammer`, clipes `cock`/`uncock`). O gatilho da ação dupla continua engatilhando e soltando sozinho; com o cão atrás o tiro só o solta (`shot_cocked`), e engatilhar já gira o tambor.
  - Mira (botão direito): a pistola e o revólver levam a mira à linha do olho (`sightTop`), no meio da tela; antes ficava 2 cm abaixo.
  - `planStow` (`game-player`) e `HeldHands.stow()` (`game-test-room`): guardar o que está nas mãos no lugar que a regra lista para cada arma (coldre, bandoleira, nenhum), com a mão indo até lá. Teclas da sala: `,` (vírgula) engatilha, `J` guarda (`hammer.keys`, `stow.keys`).

## 0.54.2

### Patch Changes

- 5111b68: A fumaça de um carro em chamas não trava mais o quadro: os passos de fumaça de um quadro (fumaça das explosões, sprites e a do Workshop, a do fogo) são uma passada só (`SurfaceRay.pass`), e o veículo atualiza a árvore uma vez por passada, arquiva as malhas numa grade de mundo e lê os triângulos de uma malha grande por grupos de blocos. Mesmos acertos de antes, raio a raio. Um raio de uma passada (as sondas da fumaça, que vão até o tamanho do sopro) usa a grade do próprio mundo da destruição em vez do raio gordo do Jolt (`setRayBroadPhase`), como já faziam os passos curtos.

## 0.54.1

### Patch Changes

- 383663d: A reload takes what it loads from a real place of the body (the vest's magazine row, the belt pouch, the dump bag: new body sockets `pouchChest`, `pouchBelt`, `pouchBag` and `ModuleHost.bodySlot`), carries it to the gun in the hand and the old magazine falls as a physics body. A hand that goes to a part of the gun (charging handle, slide, bolt handle, safety) now stays outside the gun's solids and a hand on a part that turns turns with it.

## 0.54.0

### Minor Changes

- f9a1938: A carga perto da laje rasga a malha e a luz cai. `game-destruction`: a abertura que uma explosão faz numa peça armada rasga o aço tanto quanto a carga
  estava perto (`PartState.torn`, de quase todo o furo encostada a nada fora do alcance de corte), as barras rasgadas saem cortadas com a ponta torta
  (`tearBarsByDisc`), e o que está preso à peça por uma junta que não carrega (uma luminária sob a laje) solta quando o furo tirou o que o segurava: o aço
  rasgado acima dele, ou o furo inteiro numa peça sem aço. `game-floorplan-three`: cada ponto de luz (o soquete da instalação e a luminária do cômodo) é uma
  peça da casa, presa ao que está acima dela (`holdOn: 'ceiling'`: a laje ou o painel dela, a viga ou o telhado; a arandela na parede).

## 0.53.0

### Minor Changes

- 2ef7deb: In third person a gun is held where this body's hand gets to, not at a grown body's metres. `ModuleHost.holdFrame` answers a `HoldFrame` (a `HandPose` with `reach`, the arm's length from the shoulder joint to the middle of the palm); the player avatar measures it from its own bones (`PlayerAvatar.armLength`, `RoomAvatar.armLength`, `ArmReach.length`) and the test room lends it. `BODY_HOLD` keeps the grips of a grown body (`BODY_HOLD.reach` 0.593 m) and a body that reaches less far or farther holds every grip in proportion (hip, handgun, one-hand tool, a gun in each hand, the shouldered grip and a tool put away). A 1.60 m body with arms at 92 % had the weapon hand's palm 2 to 9.6 cm short of its grip with 30 guns of the catalogue (M134, MP5K, MP9, MAC-10, M249, FAL, AWM, RPG-7…); now under 2 cm with all of them.

## 0.52.0

### Minor Changes

- 9405144: O fogo de dentro do carro não atravessa mais o teto. A chama passa a ser carregada pelo ar como a fumaça (os sprites aditivos do Workshop e o tipo
  fixo `fire` respeitam os espaços fechados; brasa e gota continuam caindo). Dentro de um espaço fechado o efeito fica a meio tamanho da parede
  (`ConfineMove.inner`, e o parâmetro `inner` de `Confiner.confine`), sai livre por abertura inteira e, por fresta com vazão, já aparece do lado de
  fora. Banco e painel pegam fogo na temperatura do material (`CABIN_PARTS` com `ignitionC` e `fuelShare`): antes a cabine só queimava na carcaça.

  O espaço fechado aceita um teto que não é reto: `Enclosure.ceiling` (`game-contracts`, `VfxEnclosure.ceiling` em `game-vfx`), alturas do teto ao longo
  do comprimento da caixa. A cabine do veículo passa a declarar a linha do teto e dos vidros, lida do corpo desenhado (`roofLine`, `knownRoofLine`,
  `roofLineAt`, `ROOF_LINE_SAMPLES`, `UNDER_SKIN` em `game-vehicles`): junto ao para-brisa a caixa ficava até 35 cm acima da chapa.

## 0.51.0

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

## 0.50.0

### Minor Changes

- e413bdc: O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
  contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
  `game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
  que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
  `HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
  arena, levanta onde nada o impede.
- fd2ae21: Móvel que cede (spec 023): o que está empilhado em cima do que está no móvel passa a pesar nele (`restingOn` só contava a peça que encosta no tampo, então cinco caixotes davam a mesma flecha que dois), e o tampo de tábuas torce como uma superfície só: `PartSettlement` ganha `turn`, o giro da seção em cada ponto, que a conta do móvel já resolvia e não entregava, e `settlementAt` o soma à distância do ponto até a linha. Antes cada tábua era desenhada reta na altura do próprio meio, em degraus de 8 mm na ponta sem pé.
- aa2385b: Lavar a louça e beber água nas pias. Toda pia dá água no copo que a mão segura (enche sob a torneira, fecha e bebe) ou na mão em concha; a pia da cozinha e o tanque lavam a louça suja da cuba com detergente e esponja (abre a torneira, dose de detergente, ensaboa com espuma, enxágua pela vazão, põe no escorredor, fecha) e já vêm com louça suja, detergente, esponja e um copo. Copo e taça guardam líquido, a louça mostra sujeira e espuma, o detergente se gasta, e o corpo tem os usos de mão wash_dishes, fill_cup e drink_cupped_hands, mirando o jato da torneira. A sala de teste empresta à pia os itens ao alcance (inclusive os desenhados nas prateleiras, que viram o item real ao serem pegos) e acha os itens pelo catalogId, não pelo fim do nome.
- aa2385b: Revisão das ações da pia. O recipiente de beber é o que guarda líquido (`vesselAt`), não um nome. Beber com a mão e lavar pedem as mãos livres (`needs_free_hand`), e um uso sem o movimento do corpo não aparece (`no_animation`) nem termina "ok" sem animação. O corpo vai até a pia (`approach`), e o alcance da mão é medido do ombro (`HAND_USE_SHOULDER`, `HAND_USE_ARM`), então o copo e o prato ficam sob o jato. A próxima pose de uma rotina substitui a anterior da mesma rotina. A pia lê os tamanhos do catálogo, e `releaseObject3D` libera os buffers de instância das malhas instanciadas.
- 805d276: Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).
- 805d276: O vaso reconhece o desentupidor pelo que o item faz, não pelo nome: `ITEM_TOOLS`/`ItemTool` (game-contracts), `ItemDef.tools` no catálogo (o `plunger` do game-items-goods é `tools: ['plunger']`, validado por `createItems`), `TestableItem.tools` e `ControlledHand.tools`, que a sala passa com a mão. O uso `plunge` pede `tool: ItemTool` e confere `hand.tools`; um `foo_plunger` sem a ferramenta não desentope mais.
- 805d276: O vaso funciona igual em qualquer sala (CLAUDE.md §17): o SDK do objeto passa a marcar o tempo do que antes só a sala de teste fazia. `createUseBody` (game-interactables) pergunta ao corpo do host se ele pode tomar a pose (`ControlledBody.blocked`: sem assento, objeto fora) antes de oferecer o uso, o põe na pose (`begin`), diz o tempo a cada passo (`step`) e o solta ao fim (`end`), também quando o objeto sai do mundo; o vaso junta o que transborda por 0,25 s antes de o host derramar (`spill`) e leva o que o sifão engoliu por 0,5 s (`swallow` com o progresso). A sala só move e desenha (`createBodyActions` vira o `ControlledBody` da sala, `Seating.has`). Um host sem `setBasin`, `spill`, `looseInside`, `swallow` ou corpo recebe o uso recusado com o motivo (`host_lacks`, `needs_body`) em vez de "ok"; fazer 1 e 2 pede as mãos livres pela mesma regra das pias (`handsAreFree`, motivo `needs_free_hand`), e um assento que não existe recusa antes de abrir a tampa (§18). `PLUNGE_STROKE_SECONDS` mora em game-contracts, um só para o vaso e o avatar.

## 0.49.0

### Minor Changes

- c418774: Toda ação de controle tem o gesto do corpo (CLAUDE.md §18): `BodyGesture` (apertar, girar, virar a tecla, riscar o fósforo, despejar, pôr dentro, virar o recipiente, guardar na mochila, ler, puxar) no contrato, com `ItemControl.gesture`/`at` e `ModuleHost.gesture`; tempo, fases e pose da mão no `game-player` (`createGestureTimeline`, `gestureHandPose`, `gestureHandOf`: a mão livre trabalha e a arma fica na outra); `GESTURE_OF_ACTION` e `GESTURE_OF_USE` no `game-interactables` (TV, interruptor, disjuntor, torneira, fogão, gás, máquina, lixeira, pote); a casa (`HOUSE_GESTURES`: portas de correr, portão, caixa de correio, cortina, gaveta, armário, interruptor) e a sala tocam o gesto e só então mexem na coisa. O kit-audit §18 passa a ler as interações da casa.

  Quem toca o gesto é o `game-player` (`createGestureHands`: o corpo anda até o ponto, se abaixa, a mão vai e a coisa reage quando ela chega; para se o corpo cai), usado pela sala e por qualquer jogo com corpo. `gestureHandOf` escolhe a mão que segura a coisa para `put_in` e `pour` e a livre para o resto, e devolve `null` com as duas mãos ocupadas (`freeHandOf`); `start` diz por que recusou (`busy`, `hands_full`, `no_body`). `ModuleHost.gesture` devolve `false`, e o host diz o motivo, quando nada foi feito; um host sem corpo o deixa de fora. A casa entrega o gesto de cada alvo (`gestureOfHouseTarget`). `HandsRules.byHandle` é opcional (`HANDS_BY_HANDLE`), para regras escritas antes da alça. O botão de um programa (máquina de lavar) é lido do spec (`devicePointOf`: a interação do aparelho, a peça que mostra que está ligado ou a tomada), nunca pelo id que a interação recebeu.

- a476260: `HandSeat` answers whether it moved the tool: the room reads the targets again and the arms reach again only then, so a gun is reached for once a frame (it was twice in third person).
- dfd7dd2: Lança-chamas M2: os tanques de combustível são do corpo, não da mão. O modelo na mão é só a lança (`ModelParts.worn`, `buildWeaponModelById(id, { worn: 'separate' })`); em terceira pessoa o corpo carrega os tanques no slot `back` com a mangueira ligada à lança, e em primeira pessoa o jogador não os vê (antes ficavam 2 a 22 cm à frente do olho e a tela inteira ficava verde: 52% dos pixels). A moldura da visão (`viewKindOf`) passa a ter teste de cobertura da tela para todo o catálogo.

  Barra de armas: cada slot mostra o ícone da arma. O módulo diz o ícone de cada ferramenta do arsenal (`TestableModule.toolThumbnails`, contrato novo e opcional), inclusive das que nenhum item representa (armas genéricas, mão, chute, empurrão, punhos); os quatro que faltavam são gerados pelo gerador de miniaturas (`buildBodyActionModel`).

- c418774: A mão livre abre a porta (a pistola ou o copo ficam na outra mão, `RoomDoorOptions.hand`), e o que tem alça vai pendurado pela alça: `CARRY_HANDLE_TAG` marca a alça no modelo (o balde marca a sua), `gripOnHandle`/`gripOfItem(size, hand, handle)` e `HANDS_DEFAULTS.byHandle` (um balde de 10 kg vai numa mão só, pela alça), `hangingCarryPose` leva o braço ao lado do corpo.
- dfd7dd2: A blade, a club or a tool now stays closed in the fist through the whole blow, in both cameras. The arm stops where a person's does (the wrist turns only so far), and the
  tool used to keep the turn the arm could not follow, so it spun loose in the hand (30 to 96 degrees in third person) and the brass knuckles stayed behind the punch (25 to 48 cm).
  `HandSeat` (game-contracts, the second argument of `ModuleHost.setHandTargets`) tells the module where the hands really ended; the room reads it from the body
  (`RoomAvatar.reached`, from `createPlayerAvatar`'s new `reached`) in third person and from the first-person arms (`RoomFirstPersonArms.handPose`) in first person,
  the weapons module moves a tool rigid in the hand (`melee`, `tool`) with it, and the body reaches again for the other hand. Aimed weapons keep their aim.
  The axe, the pickaxe and the spear are held with both hands; the bat's windup goes back over the right shoulder instead of through the face, and the shovel's swing
  stays within the left arm's reach. `game-test-room` takes the first-person layer pass out of `room.ts` (`first-person-layer.ts`).

### Patch Changes

- 61122e9: The drawing of a part cut through (a pole whose bars were all cut) ends where the world cut it: the `chip` event carries `severed` (the plane), and the renderer cuts the meshes and their solids there (`severGeometry`, `severSolids`), the section closed.

## 0.48.0

### Minor Changes

- 1a70d56: Base das ações da pia: espuma genérica que a água enxágua (`foam.ts` do game-items), o host das ações lendo e mexendo nos itens ao alcance (`ItemControlsHost.itemAt`, `itemsInside`, `takeDose`, `playUse`, `holdItem`, `placeItem`, `setDirt`, `fillItem`, `drinkItem`, `lather`, `rinse`) e os usos `wash` e `drink` em `ObjectSpec.uses`, com a rotina de abrir a torneira, ensaboar, enxaguar pela vazão da torneira e fechar, ou encher o copo, fechar, beber e devolver. As peças sem água da rede (`mains.water: false`) deixam de receber água.

## 0.47.1

### Patch Changes

- a079380: A lajota quebra como piso: o tiro solta só as duas ou três peças da fratura em volta do ponto (a cerâmica volta a fazer cratera do tamanho do tiro no mundo, não o bloco de 12 cm), as trincas correm para fora do furo entre as peças que ficam, abrindo um fio com o biscoito à mostra, e o que cai é exatamente cada peça que saiu (`Fragment.outline`), não uma caixa ou um caco qualquer.

## 0.47.0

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

## 0.46.0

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

## 0.45.0

### Minor Changes

- 573f20a: One seat for every piece of furniture. The room's seating (`createSeating`) is now the only place a body sits or lies: a catalogue item with `seats` and a module's own furniture (`ModuleHost.seating`, new: `HostSeating`, `HostSeatHolder`, `HostSeatState`) go through it, and the houses of the floorplan area hand the kit world's `seat` event to it, so sitting on a house sofa poses the body instead of only flashing a message.

  Sitting down, lying down and getting up are animated (the body goes from its feet to the seat and back; lying sits first and then lies back). Seated, the walk is held and E, Space or a walk key gets up at the seat's exit; E never grabs or pushes the seat and goes no further than the seat (a house listening to E does not sit again). The body keeps the seat's facing while the view turns, so the legs stay on the cushion; the view lying down starts over the feet and stops above the chest, and the third-person boom looks at the seated body from above.

  `ItemSeat.pos` (and `SeatSpec.pos`) is now the surface the body rests on; the body puts its own joints above it, measured on the drawn body (the thigh's thickness seated, the depth of the back lying). The avatar's `seat` state is `{ pose, surface, progress }` (was `{ pose, hip }`). The household beds and sofas give the mattress and cushion tops.

## 0.44.0

### Minor Changes

- a41cb89: Usar o item na mão e golpes por família.

  - `game-items`: usos na mão sem líquido (`HAND_USES`, `createHandUse`): comer com a mão em mordidas, tomar remédio, aplicar curativo, usar sabonete; `game-contracts` ganha `ModuleItemUse` (`TestableItem.use`).
  - `game-items-goods`: `goodsItemUse` diz o uso e o efeito de cada item pelo tipo e pelos efeitos do catálogo (higiene ganha `use_hygiene` e o efeito `wash`; álcool na ferida aplica, não bebe).
  - `game-weapons`: famílias de golpe (`MELEE_FAMILIES`): faca corta e estoca em sequência, facão/machadinha/martelo cortam de cima, taco/cano/pé de cabra/machado giram com as duas mãos; `game-weapons-three` dá o movimento de cada uma (`FAMILY_MOTIONS`) e `game-characters-people` os clipes do corpo `knife_slash` e `knife_stab`.
  - `game-characters-three`: o corpo leva à boca o que se come ou bebe (comer de lata incluído) e junta as duas mãos no sabonete e no curativo (`AvatarItemUsePose.body`).
  - `game-test-room`: F usa o item na mão com o rótulo do uso na legenda (pt-BR e en); a comida diminui a cada mordida e some no fim, o efeito vai para o aviso e o registro; o golpe das armas de família toca o clipe do corpo e o movimento da arma.

## 0.43.1

### Patch Changes

- 568ed1a: Os obstáculos que um módulo põe na sala ganham corpo no motor (T8.1). `game-contracts`: `ModuleHost.addBlocker(blocked, solids?)` aceita as caixas do mesmo obstáculo (`HostSolid`, `footprintSolid`). `game-destruction-three`: `DestructionRenderer.setHostSolids` põe caixas fixas de um módulo no motor. `game-test-room`: com motor, o corpo segura o jogador no lugar do veto, e o corpo de um veículo também o barra (o veto do motor pergunta à camada `vehicle`) (tiro, destroço, carro e explosão passam a encontrá-lo); o poste da torneira também é corpo. `game-floorplan-three`: paredes, portas fechadas, muros do lote e móveis da casa. `game-weather-three` e `game-vehicles-three`: o carro do banco de luzes e o da pista. Sem motor (`own`) o veto continua.

## 0.43.0

### Minor Changes

- 4afbea0: feat(host): `ModuleHost.physics` e `ModuleHost.workers`; `createPhysicsServices`/`isPhysicsServices` no game-physics; `KitWorldPhysics.services` e `physicsHostOf` no preset; opção `workers` em `createTestRoom`.

## 0.42.0

### Minor Changes

- 9412886: feat(vehicles): the hulls of a model are made once (`createHullPlanCache`, `planCache`), the first division runs in the worker coordinator as the `vehicles.hull-plan` kind (`@adatechnology/game-vehicles-three/worker-kinds`, `workers` option, `isHullPending()`), and the second car of a model is given its hulls in under 2 ms. `WORKER_KIND_ID.VEHICLE_HULL_PLAN` in the contracts.

## 0.41.0

### Minor Changes

- d7fa717: A cratera de uma carga no chão usa a energia real da carga. Os `specificEnergy` do solo são de joules reais (1 kg de TNT = 4,184 MJ; a granada de 800 kJ, a carga de contato de 4,2 MJ), mas o mundo de destruição entregava ao terreno o `energy` da escala de dano do arsenal (0,24 kg = 200 kJ): toda cratera saía com 1/5 da energia. `applyHit` explosivo agora lê `hit.tnt` vezes `TNT_JOULES` (exportado de `game-contracts`) quando o golpe traz `hasCharge` (novo em `Hit`: o mundo de destruição o marca quando a explosão recebeu `charge.tnt`, como a sala faz com toda carga do arsenal); sem carga dita, segue o `energy`. O PG-7V (0,45 kg) passa de 0,19 m para 0,39 m de fundo no solo do quintal.

  Os canos enterrados da casa (esgoto da NBR 8160 e águas pluviais da NBR 10844) quebram com cratera como a rede da rua: `createHouseBuriedPipes` (`game-floorplan-three`) lê o estágio de instalações e pergunta a `breachOf` de `game-urban`; o cano que a bacia alcança aparece no buraco, o que ela corta até a linha de centro quebra (vão) e vaza (`leakOfPipe`, novo em `game-urban`). `ModuleHost` ganha `onCrater` e `addTap` (`HostTap`), que a sala implementa com o terreno e o `game-fluids`; a área de casas liga os dois.

## 0.40.0

### Minor Changes

- b3670e1: A chuva não passa por nada que tenha teto. Além das casas, agora alimentam o `RainCover` do host: os carros, ônibus e caminhões (`createVehicleRainCover` em `game-vehicles`, a cabine do `cabinEnclosure` mais o teto e as janelas que sobraram; caçamba aberta, moto, barco, avião, helicóptero e trator ficam descobertos; teto arrancado, para-brisa quebrado ou furo de 30 cm ou mais deixam a chuva entrar; o carro em movimento só gira o retângulo e a versão só sobe a cada 1 m ou 5 graus, `createVehicleRainCovers` em `game-vehicles-three` liga isso ao host), os prédios, torres de vigia, contêineres e barracas do `game-urban` (`builder.covers`, fora de `scene()`, então nada do que é desenhado muda; a área de teste e o distrito de referência alimentam o host) e, nas casas, a edícula, a sauna, a casinha de cachorro e o banheiro externo do lote (`createItemRainCover`). O `game-contracts` ganha `createFootprintRainCover` (retângulos girados que se movem) e `createFixedFootprintRainCover` (retângulos fixos respondidos por uma grade). Copas de árvore não seguram a chuva.

## 0.39.0

### Minor Changes

- 2e803a4: Zumbis não atravessam mais paredes: as casas publicam paredes do térreo, muros, grades, portas e portões (`createHouseNavObstacles`, contrato `NavObstacleSource`) e a horda os grava na sua grade (`bindNavObstacles`). Contornam a parede, entram por porta ou portão aberto e pelo buraco de uma explosão, e batem na porta fechada até quebrá-la (a casa a mostra aberta).

## 0.38.0

### Minor Changes

- 5682afd: O item tirado de um móvel vai para a mão: `ModuleHost.takeInHand` (`HostTakenItem`) leva o item com as mãos que ele pede; o `take` de um item guardado diz qual é (`Interactable.itemType`); a área de casas entrega o item ao apertar E, e a sala fecha a mão nele com a regra de mãos e coldre (uma mão: a arma fica na outra). A sala passa a respeitar as mãos que a peça pede em vez de deduzi-las da massa.

## 0.37.0

### Minor Changes

- 81e70aa: A weapon put away is drawn on the body: `HostEvent` `holster` and `ModuleHost.bodySlot` (game-contracts), `PlayerAvatar.slot('hip' | 'back')` (game-characters-three), `createHolsteredWeapons`/`holsteredModel` (game-weapons-three: pistol on the hip, long gun across the back); the test room sends the events and lends the slots.

## 0.36.0

### Minor Changes

- cd5113c: Os canos de saída da casa (esgoto de vaso, chuveiro, pias, cozinha e área de serviço, e as descidas da calha) viram peças de destruição, e um furo de explosão na parede ou na laje por onde passam os expõe.

  `game-contracts`: `PartSpec.hostedIn` (a peça está embutida, ou presa, em outra), `PartState.exposed` e o evento `reveal`.

  `game-destruction`: uma peça com `hostedIn` que fica inteira dentro da caixa do hospedeiro não toma a onda da explosão nem tem a junta afrouxada pelo choque enquanto o hospedeiro está de pé. Quando um furo do hospedeiro (abertura, tijolos arrancados, ou o hospedeiro perdido) alcança a peça, ela aparece (`reveal`, `exposed`) e a junta com o hospedeiro abre: só o trecho dentro ou cruzando o furo se solta, o resto do traçado fica onde está, e um trecho preso pelos vizinhos fica pendurado no furo.

  `game-floorplan-three`: `utilities/drains.ts` põe cada dreno de aparelho dentro da parede mais próxima, descendo pela laje até o pé da parede do térreo, em trechos cortados por `cutRun`, escondidos enquanto embutidos e presos pelo sólido onde estão. As descidas da calha saem em trechos entre as braçadeiras, presos à parede. A cena do time (`visor*`) não os desenha. O trecho de laje que só tinha a laje inteira como apoio agora se apoia no painel dela (o apoio se perdia quando a laje virava painéis).

- ff1a27b: `BlastOptions.soilCover` (metros de solo sobre a carga): `world.explode` entrega às estruturas só a parte da energia que o solo deixa sair (`buriedTransmission`, profundidade escalada pela raiz cúbica da carga em TNT, raio e raio letal pela raiz cúbica dessa parte) e o solo segura os fragmentos do invólucro. Sem `soilCover` nada muda (porão, cratera e peças abaixo de y = 0 não são solo). O evento `explode` continua informando a carga inteira.
- f1c7229: Coordenador de workers do SDK (`game-workers`): quantidade automática pelos núcleos ou por configuração, faixas `sim`/`build`/`background`, prioridade e prazo em quadros, fallback no quadro principal com os mesmos bytes, navegador e Node. Contratos em `game-contracts`. A física da multidão roda como a residente `crowd.physics` quando o jogo passa `physics.workers`.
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

- 6fb91f5: `room.measure(itemId)`: largura, profundidade e altura do modelo de um item do catálogo na rotação 0 (null para um id que o catálogo não tem), a mesma medida que a mesa de testes usa para as fileiras. Serve à área que põe lado a lado peças de vários módulos, como a casa e o quintal nas mesas da sala (`?area=house_tables`).

  `AreaPlacement.fixed`: a peça fica presa onde a área a pôs, sem física própria, seja qual for o item (um armário aéreo pendurado na parede, que solto no chão cai). Continua tomando tiro e quebrando; o que se solta dela cai.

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

- 6356f68: `game-runtime`: o orçamento do quadro ganha o modo de prazo, opcional por quadro. Com `targetMs` (opção do agendador ou `budget.targetMs`, mutável) e `FrameRunOptions.frameStartMs` (o `startLoop` passa o horário do `requestAnimationFrame`), as filas recebem o que sobra até o prazo menos a média móvel do render, entre o piso (`minBudgetMs`) e o teto (`budgetMs`), sem dívida. Quadro sem `frameStartMs` (headless, `advance`, testes) segue na cota de antes. `budget.stats()` ganha `mode`, `allowanceMs`, `renderEstimateMs`, `mustDrainSpentMs`, `overMs`, `forcedThisFrame` e `forcedMs`; `QueueStats` ganha `lastSpentMs` e `mustDrain`; `budget.skipRenderSample()` e `budget.recordRender()`. `game-contracts`: `DeferredQueueOptions.mustDrain` (fila que drena inteira fora do prazo).
- 65b522a: O que é preso no mundo real é preso no mundo da destruição: a casa carrega como um grupo só, e nada cai ou escorrega na carga. Novo tipo de junta `slide` (corrediça de gaveta, 100 de resistência, sai com a mão ou com chave de fenda, 3 s) em `JointKind` e `JOINT_DEFAULTS`; as gavetas dos móveis do `game-interactables-household` passam de `clip` para `slide`. Na casa (`game-floorplan-three`), cada peça declara onde se prende (`holder`, ou `holdOn: 'floor' | 'wall'` com `holdJoint`): muro do lote e poste fincados no chão com a junta que `JOINT_BY_MATERIALS` dá contra concreto (tijolo e concreto: argamassa), soleira assentada no baldrame, portão e porta da caixa de correio na dobradiça do muro ao lado (`slide` no portão de correr), porta do box na parede do banheiro, portas e gavetas dos móveis no piso onde o móvel está (`hinge`/`slide`), eletroduto aparente grampeado na parede, botijão apoiado no piso (`resting`), cano fora da parede preso na laje em que entra; com o poste preso, a fiação pendura nele. Só cai quando essa junta quebra. Limitação conhecida: as portas e gavetas dos móveis da casa ficam presas ao piso sob o móvel (a laje do andar, ou o chão no térreo) até o corpo do móvel virar uma parte do mundo da destruição; hoje elas só caem quando a dobradiça/corrediça quebra ou o piso vai. Peça que diz onde se prende e não acha nada (`holdOn` sem piso, parede ou chão sob ela) vai para `house.structure.unheld`, e o teste de carga exige essa lista vazia em todo o catálogo. Peças interativas abertas são medidas fechadas. O que se finca no chão segura como a base enterrada: `embedmentStrength` (game-destruction) dá a resistência da junta pela base enterrada no solo (`soils.json`, pressão básica × segurança, camada a camada) sobre a base de referência de `EMBEDMENT_DEFAULTS`; `postEmbedment` é a regra do poste (10% da altura + 0,6 m). `Support.strength` (game-floorplan-structure) leva a resistência até a junta. Na casa, o poste declara a base pela regra, o muro do lote o baldrame (`GROUND_BEAM_DEPTH`) ao longo do comprimento, e uma peça desenhada abaixo do terreno conta o que está enterrado; pé no terreno ou abaixo dele (o terreno lido no canto mais baixo da pegada) está ancorado, nunca solto.
- 631d9d0: Thread de simulação (spec 009, T22): `installSimThread`, `startSimThread` e `runSimInline` no `game-workers`, com memória compartilhada sem espera na página (buffer triplo de retratos e anel de comandos); `SimModule` no `game-contracts`; a horda como módulo (`hordeSimModule`) no `game-crowd`; a bancada da multidão com `hordeThread`. `run` de uma categoria `sim` sem worker roda no quadro principal (a thread de simulação aguarda os jobs).
- 8d26913: `UtilityConnection` e `UtilityNetwork`: o ponto onde um lote pega cada rede da rua (energia, telecom, esgoto, drenagem, água). A casa produz, a rede do `game-urban/networks` consome em `frame: 'world'`, sem um núcleo importar o outro (spec 011, T2.8a).

### Patch Changes

- c394683: O tiro num veículo não percorre mais a cena inteira para achar a normal da superfície. `DestructionWorld.shoot` agora devolve a normal traçada (`HitResult.normal`, da `surfaceRay` do corpo) e a sala usa essa normal para o empurrão do tiro, em vez de re-raycastar todos os triângulos do corpo — o quadro do tiro na porta de um sedã caía de ~24 ms para ~2 ms.

  A faísca do impacto (`impact_*`) entra no aquecimento da sala, então o primeiro tiro não paga os buffers da faísca em jogo.

## 0.35.0

### Minor Changes

- b0b031b: O tiro na janela acerta o que está desenhado. `PartSpec.apertures`: vãos de uma peça (o vão da janela numa parede, a área do vidro num caixilho, o vão de uma grade com as barras); o raio que entra num vão segue, a não ser que bata numa barra. No detalhe `coarse` (o das casas), cada parede leva os vãos das suas janelas (`withWindowApertures`): antes, o tiro na janela batia no tijolo invisível da parede ou na caixa maciça do caixilho. O caixilho tem massa real (perfis de alumínio e peitoril: 18 kg numa janela de 1,4 m, antes 182 kg) e é aberto onde está o vidro; a grade virou peça de aço própria (`window_grille:*`), com as barras. O raio que passa pelo buraco aberto numa parede usa o mesmo referencial do objeto em todos os lugares.

  A área de casas abre direto numa casa pelo endereço (`?area=floorplan_area&template=mansion&seed=1&state=abandoned`, `floorplanAreaParams`), e planta registrada que nenhum grupo lista entra no grupo "Outros" da bancada.

  O pó e as fibras de uma peça desenhada pela casa (sem malha própria no renderizador) saem na cor padrão, em vez de um erro "failed to apply debris".

## 0.34.0

### Minor Changes

- 779f9f4: Os tijolos que saem inteiros de uma parede caem na cor do tijolo, e não mais como placas laranja. Os blocos de uma parede de unidades assentadas se soltam pelas juntas, então a face deles é a do próprio tijolo, não o miolo quebrado. O fragmento ganhou `unit` e o material ganhou `visual.unitColor` (no tijolo, o mesmo vermelho dos tijolos que a parede mostra), e o renderizador usa essa cor. O concreto moldado continua com a cor do miolo.

## 0.33.0

### Minor Changes

- 08b9519: The muzzle flash stays on the muzzle while it burns. It was played into the world at the muzzle and stayed there, while the gun follows the view: turning the view at 2 rad/s, in the three frames the flash lives it slid 50 to 95 px back over the gun (onto the receiver and the trigger of a rifle, off the side of a pistol), more with a faster turn or the kick of a heavy round.

  - `EffectRequest.track` (`game-contracts`, with `EffectPose`): the live pose of the thing an effect belongs to, asked every frame while the effect lives.
  - `game-vfx`: an effect played with `track` rides on it. Its grouped pieces (the flash's cones and core) and its light keep their place on the thing; the smoke it throws leaves from the thing and stays in the air. `VfxWorld.follow()` moves them to where the thing is now, and `PlayOptions.track` carries the pose.
  - `game-vfx-three`: `VfxRenderer.present()` puts what rides on a thing where it is after the frame moved it, before drawing; a host that does not call it draws those effects one frame late.
  - `game-weapons-three`: the flash of the gun in the hands (and of its grenade launcher) tracks the muzzle mark, seen through the first-person lens.
  - `game-test-room`: calls `vfx.present()` once the modules have posed the gun.

  `muzzle-mark.test.ts` checks that every firearm with a model has its `muzzle` mark at the front of its barrel. `muzzle-screen.test.ts` now also measures the smoke and a shot while the view sweeps, in both views, and fails when a firearm has no muzzle mark.

## 0.32.0

### Minor Changes

- 4e2d44b: O recalque e as trincas aparecem na tela: `PartState.settlement` (perfil de recalque ao longo da peça, seguido pela parede da baldrame e pelo que pende dela) e `Crack.stair` (trinca em escada pelas juntas, subindo para o lado que desceu, largura pela distorção). O renderizador desce e inclina a peça aos poucos pelo perfil e desenha a trinca em escada nas duas faces da parede como marca da peça.

## 0.31.0

### Minor Changes

- 82f44ab: Uma cratera embaixo de uma casa tira o apoio da fundação: `GroundLoss` e o evento `subside` no contrato, `onGroundLoss` e `voidUnder` no terreno (cratera, laje que cede, areia que escorre), `world.groundLoss` na destruição (recalque com trinca da alvenaria pela distorção angular, baldrame que vence o vazio por flexão, peça que perde o apoio e cai pelo caminho de carga) e a sala ligando o terreno ao mundo.
- 1dea1ac: Pushing furniture with what rests on it, and being shoved by a horde. The push now speeds up as a person does (`accel` in `FurniturePushRules`: the force left over the friction over the mass, at most 1.5 m/s², braking at 3 m/s²), so a cup on a pushed table rides along, and a sudden stop (the piece hits something, or the player lets go) throws what rests on it forward with the speed it had (`slipsOnTop`, `frictionFor`, `pushAccelerationFor`; each step reports `velocity`, `acceleration` and `stoppedFrom`). The agents of a crowd stop at the faces of the host's movable furniture (`crowd.setMovables`), lean their force on it with the arms out and the body forward (`numbers.shoveForce`, the look's `shoveLean`), and their forces add up (`crowd.shoves`); the host moves the piece at the speed that force gives it (`ModuleHost.movables` and `ModuleHost.shove`). The test room's table is pushable, carries what rests on its top and adds its mass to the push; a module's bodies shove what the player can push, a piece too heavy for one of them moves for three, and a shoved piece stops at the player. The crowd bench has a `furniture_shove` scene.

## 0.30.0

### Minor Changes

- c4b8218: The photo of the real weapon is now a small thumbnail in the bottom-left corner of the weapons room, opening large (with author, licence and the Wikimedia link) on a click, instead of a big card on the bench panel. `ModuleHost.cornerImage` (contracts) and the room's corner image with lightbox (test-room) are generic; the weapons module shows the photo only with the new `referencePhotos` option (default off, so the general test room shows none). The showcase no longer sends a bench sheet.

## 0.29.0

### Minor Changes

- b1f747f: Reinforced concrete gives where it is shot through, not as a whole. A section shot away at a place where a lying member rests on its support (a bond beam on its wall) takes nothing from what it carries: its weight goes straight down there. A standing member carries through a cut only what rests on it and its own weight above the cut (a pillar cut under its top carries little there), and if the cut gives, what rested on the member stops bearing on it (the bond beam goes on resting on its wall and the other pillars) while the member stands, damaged, the concrete above the cut held by its cage. `sideOnOverpressure(tnt, distance)` gives the peak side-on overpressure of a blast (Kinney and Graham), and a sweep of charges and distances checks a confined wall against it and against the scaled distance of a local breach.

## 0.28.0

### Minor Changes

- 624ee79: A weapon in each hand, finished. The magazine change frees a hand as a person does: the other weapon is tucked in the belt (`rules.dualWield.stowSeconds`, 0.45 s), the free hand goes to the magazine well of the weapon being reloaded and back, the weapon is drawn again, then the same the other way round; neither weapon fires meanwhile. The contracts gain `HostTool.stowed`, the `stow` host event and `HandTargets.fingersL` (the left hand's index finger, as `fingers` is the right's); the first-person arms and the player's body curl each index finger by it (the body's right index now follows `fingers` too). Q (fire mode) and B (safety) act on the weapon of the hand that fired last, and X clears the stuck weapon (the last-fired one first).
- b6677b5: A weapon in each hand. `rules.dualWield` of the arsenal says which weapons go one in each hand (the pistols and revolvers by category, the Mini Uzi, Uzi, MAC-10, vz. 61, MP7 and the knives, machete and hatchet by id; a game changes the lists) and how much worse each one shoots then (`spread` 1.8x, `recoil` 1.35x); `canDualWield(arsenal, id)` answers it, and `setStance({ dualWield: true })` applies it and keeps the weapon from aiming. The contracts gain `ToolHand`, `HostTool.offHand` (the left hand's tool, with its own rounds and reload), `hand` on the tool events, a `MuzzleSource` and a `holdFrame` asked by hand. The weapon module draws the left hand's weapon out to the left, the left hand on the mirror of its grip, in both views (`VIEW_HOLD.dual`, `BODY_HOLD.dualGrip`, `oneHandHold`; a stock is folded while held in one hand), and lends each hand's muzzle, so each shot's flash and tracer leave its own gun. The test room: Shift+click in the weapon picker puts two of an eligible weapon in the hands (a second Shift+click changes the left one, a plain click goes back to one); the left mouse button fires the right hand, the right button the left hand (no aiming with two); R reloads the right one, then the left one; `room.setOffTool`, `room.offTool`, `room.useOff` and `room.reload`.
- d3f6983: `assets/weapon-references.json`: a photo of the real weapon for each weapon of the arsenal, to compare each model with (123 of 141). Each one is a free Wikimedia Commons file (the image stays on the Commons servers) with its author, licence and page. A file a person checked is pinned (`pinned`, the G36C is not the G36); a weapon with no free photo of its exact model is listed in `missing` instead of borrowing another's. The weapon-thumbnails tool writes it (`node dist/cli.js references`).

  The weapons area gets a showcase: the `showcase_weapon` control puts any weapon with a model on a pedestal (the buffet of the furniture catalogue) behind the counters, turning slowly (`showcase_spin`), takes the camera close to it (`showcase_look`) and shows the photo of the real one with its author and licence, so the model can be compared with it.

  `BenchSheet.image` (game-contracts): a picture of the real thing a sheet is about, with its credit and page; the test room shows it over the scene, top centre, linked to its page.

## 0.27.0

### Minor Changes

- 49b8d77: The first-person viewmodel, as shooters draw the weapon in the hands. `FIRST_PERSON_LAYER` and `ModuleHost.setViewmodelFov` (game-contracts) give a host a layer it draws over the world with the depth cleared and the lens of the tool. The test room draws it (its world camera leaves the layer out), takes first-person arms of its own (`firstPersonArms`: `createFirstPersonArms` of game-characters-three fits it) whose hands go to the tool's grips, and hides the body's arms from the eye (`setView(mode, camera, { arms: true })`). The weapons module puts the gun in the hands on the layer: held at the hip by kind (`VIEW_HOLD`: long gun, handgun, launcher, a tool in one hand carried point up), drawn through a lens per kind, brought to the eye by the right button (the sights on the line of the eye), with the sway behind the turn of the view and the bob of the step (`VIEW_MOTION`); the flash, the smoke, the casings and the tracer leave the muzzle as drawn (`toWorldLens`). The kick of a shot now comes back: 70 % of each kick returns within about a quarter of a second (`recoilReturn` of the room's player). Third person is unchanged: the body shoulders the gun.

## 0.26.0

### Minor Changes

- c8b0e40: `AudioSink.preload(ids)`: o módulo pede para decodificar as gravações já ao carregar, e o primeiro uso toca o arquivo, não o sintetizado. A área de veículos
  pré-carrega `VEHICLE_PRELOAD_SOUNDS` (motor, partida, desligar, portas e porta-malas): a primeira porta de carro aberta na 4280 tocava a receita.

  `SampleAlias.only`: o recorte vale só para as tomadas cujo arquivo contém esse trecho. A partida e o desligar do carro foram medidos na tomada `_01` de
  `engine_start_run_stop`, mas o jogo também sorteava a `_02` (21,9 s, que começa com o motor já ligado), e em metade das vezes o desligar tocava
  marcha lenta. Agora os dois usam só a `_01`.

  `loadSamples(ids)` lembra os ids que ainda não têm arquivo (o manifest ainda carregando) e carrega assim que um banco os resolve: o pré-carregamento
  da área de veículos acontece antes de o manifest chegar, e a primeira partida ainda tocava a receita.

## 0.25.0

### Minor Changes

- fb985db: A blast breaks a masonry wall only where it reaches: the units within the circle its reach cuts on the wall (by the cube root of the energy and of how much the wall resists) come out with a ragged edge, the units past it are loosened for the next blow, and what the hole leaves with nothing under it comes down (`unsupportedCells`: the triangle over the hole, all that hangs at a free end). The rest of the wall stands, and later shots and blasts keep cutting it. A blast loosens a long joint only over the stretch it breaks, so a grenade no longer opens the bed of a ten-metre wall and drops it whole. Everything a blast knocks out comes in one `chip` with `units` (new optional field), painted once by the house renderer. The ground takes the soot of a blast's fireball by its material (`fire.maxScorch`: concrete soots, turf chars).
- d9f3302: The shot leaves the muzzle of the weapon drawn in the hands. `ModuleHost.setMuzzleSource` (with `MuzzlePose` and `MuzzleSource`) lends the host the muzzle of the tool the module draws: the weapons module gives the `muzzle` mark of the gallery model (or the front end of the generic prop, where a flame or an extinguisher's foam also leaves), and the test room starts the tracers there and, when the module draws its own muzzle flash, draws none of its own. Before, the room flashed and drew its tracers from a fixed point ahead of the eye, away from the weapon, while the module flashed at the real muzzle.
- 61a4a79: Cover counts in a blast's push as it stood when the blast went off, and for light things too. `blastShove` takes the cover's share off the speed after the cap (`sqrt(reach) * min(maxSpeed, ...)`): a bottle behind a kitchen cupboard was thrown at the cap like one in the open, since a P13 gives a 0.5 kg body far more than the cap; in the open nothing changes. The destruction renderer reads the cover of each piece and shoveable body when a part of the world goes off, before the blast tears the cupboard apart or throws the stove into the line. The P13 push scenario reads the cover at the same moment and at the middle of what is drawn of each body, and bounds what a sheltered body may move by its share of what one of its kind went in the open nearer the blast.
- 78e76b0: More grounds to stand on, each with its own answer to a blow: mud, gravel, dry clay, snow, cobblestones, concrete pavers and shallow water. The room's default page lays a lot of every ground with its sign. Fixes the player standing twice as deep in a hole and twice as high on a heap.

## 0.24.0

### Minor Changes

- 8f07024: A blast pushes a body by its blast wave, not by a game coupling. `blast-impulse` reads the impulse of the wave (Kinney and Graham's side-on impulse, reflected on the body) from the charge in kg of TNT and the distance. `knockOf` takes the body's area and mass, so a hand grenade at 3 m moves a person a few tenths of a metre per second and a big charge close throws them. A body inside the lethal radius that the blast reaches falls where it stands, wounded, and lies longer. Cover that stops half the blast stops the fragments too. A body in reach is stunned, and the player's view sways while stunned.

  Each explosive of the arsenal gives its charge (`ExplosiveDef.tnt`: M67 0.24 kg, C4 0.76 kg, P13 1.5 kg, and so on). The charge travels on the detonation, the `explodes` spec, the destruction `explode` event and the host `explosion` event (`tnt`, `lethalRadius`). A blast without a charge takes one from its energy at the arsenal's scale. The horde keeps its own shove.

## 0.23.0

### Minor Changes

- a27d5ae: A blast's shove is blocked by cover and reaches the player. `DestructionWorld.blastReach(point, target)` gives the share of a blast that gets through what stands between, vehicles included as shells crossed through both walls (always on, whatever `BlastOptions.shelter` says); the renderer cuts the push of pieces and loose furniture by it, the host lends it to the modules (`ModuleHost.blastReach`), and the people of the characters module and the horde (`CrowdBlast.reach`, shove and damage, no lethal core behind solid cover) use it. The knock of a body (`knockOf`, `stepKnock`, `bodyMass`) moved to game-contracts, and the test room's player is shoved by it: thrown, off its feet when the push passes 2.5 m/s, lies a while and gets up (the view drops to the floor and rolls, the body takes its down pose; `TestRoom.playerKnock`, `TestRoomOptions.playerMass`). A body or a piece thrown into something firm stops there instead of passing through: the room's player slams into the wall (`PlayerOptions.onSlam`; the wall takes a blunt blow of `½ m v²`, body thud and hurt cry), and the pieces of the renderer sweep their way through the world (`PieceSystemOptions.sweep`/`onSlam`): a crate thrown at a wall stops, bounces a little, and both take the blow.
- 672f918: Recorded firearm sounds: 231 takes cut from The Free Firearm Sound Library (CC0), the Restrained Firearms Soundpack and the Oculus Audio Pack 1 (CC BY 4.0) by `tools/sfx-sources/cut.mjs`. A shot plays the near and mid-distance takes of its calibre profile with a crossover by distance; each reload step plays its recording in the tier of the weapon's weight; a case's first bounce plays the recorded floor. Without the files the synthesized sounds play. `AnimationEventSpec.lead` fires a sound event early by real seconds, so the measured hit of each recording (`reload-sample-hits.json`) lands on the frame the part reaches its stop.
- ebb9479: Foley of the hand. `game-audio` ships `FOLEY_BANK`: doors (wooden, metal, locked rattle, slam), fridge, microwave, drawers, item pickup by material, throw, can and bottle opening, gulps, chewing and first aid, under the ids of the sound list so a recorded take under the same id replaces the synthesised one. Each recipe draws pitch, timing and level from ranges (no two plays alike) and uses `FOLEY_FALLOFF`, which falls off faster and loses its highs with distance. `LEAF_FOLEY_SETS` groups the leaf sounds by kind (`fridge`, `microwave`, `drawer`, `wood_door`, `metal_door`).

  `TestableItem.sounds` (`ItemSounds`) lets an item name its leaf sound set per part, its pickup class, its opening sound and the sound of each use. The household fridges and microwave declare theirs; a vehicle's leaves are left to the vehicle bank (`game-vehicles-three`).

  `createDestructionSound` registers the foley bank and plays a key without a rule that is the id of a registered sound. The test room plays a leaf's set (the item's, else a drawer for a slide, else a metal or wooden door by material; a heavy leaf slams), and now sounds when an item is picked up, thrown, opened (can tab or screw cap) and while it is drunk or eaten. The doors keys `leaf_latch`, `leaf_creak_*`, `leaf_shut_*` and `leaf_rattle` are no longer sent by the room's doors.

- 29782fc: Impact sounds by material and kind of blow. Every destruction event a hit emits carries `blow` (the hit's `DamageType`). The renderer sends `onSound` a
  `detail.keys` list, most specific first (`impact_<material>_<blow>`, `impact_<material>`, `impact_<family>_<blow>`, `impact_<family>`, and `break_*` for
  fractures), before the legacy family key. `impactFamily` gives ceramic, the ground (soil, sand, gravel, turf), plastic, wax and plants their own family.
  `IMPACT_SOUND_KEYS` and `IMPACT_SOUNDS` add a sound for a bullet, a blow and a blade on metal, wood, glass and masonry, and own sounds for thin metal, MDF,
  ceramic, plaster, the ground, plastic, rubber, wax, soft things, paper and plants. The test room passes the keys through, and
  `examples/test-room/sound-audit-impacts.mjs` measures what each material plays for each blow in the real room.
- 9a151ad: `urgent` on a play (`PlayOptions`, `SoundRequest`): the voice is built at once instead of in the deferred start queue. The body's sounds use it (footsteps, jump, landing, swing, hit): at a low frame rate the queue started the hit of a knife, an axe or a bat 60 to 500 ms late, or dropped it.

## 0.22.0

### Minor Changes

- 15046ce: Body sounds by action and by floor. `game-contracts` names them (`footstep_<surface>_<walk|run>` on 12 surfaces, `land_<surface>_<light|heavy>`, the swing and the hit of each blow, hurt, bite, grab, body fall) with `surfaceOfMaterial` and the `footfall` host event; `game-audio` answers every id with `BODY_FOLEY_BANK` (four takes each) and adds sound sets (`SoundBank.sets`: a take that never repeats, at ±4% of rate, through `retunePlan`) and `SoundRequest.delay`; `game-player` emits the ids (`sound.ids`, the team class stays in `sound.sound`), reads the floor (`world.surfaceAt`, `input.surface`) and steps on the host's footfalls (`input.footfall`); the player body says when a heel is down (`footfall()`); the test room sends the footfalls, plays the jump and the landing on the floor under the feet, the swing just before the contact and the hit with it.
- 3dbca8c: A shot at a vehicle lands on the drawn surface (`DestructibleImpl.surfaceRay`), not on the part's box. Hole marks belong to the panel and swing with its door, cracks start where the round landed, every drawn pane is glass, and an open door carries its rubber, inner card and edges.
- 7b77aa7: Cost contract of `DestructibleImpl` (spec 005, D8): `describe()` and `state()` are O(1), allocation-free and cached between changes. `checkDestructible(impl, { cost: true })` measures 10 000 reads of each (new object per read, time and heap ceilings, all configurable). The character and the terrain now cache what they return; the values are the same.
- d97cf9f: Firearm sounds: a layered gunshot per calibre family (crack, blast, body, action, room or field tail, far boom) with 4 takes that never repeat back to back, ±4 % pitch, stereo side from the shooter, the arrival delay of sound (d / 343 s), a close-to-far crossfade at 25–80 m (a rifle still carries at 800 m), occlusion, indoor vs outdoor tails and a suppressor that keeps a supersonic crack. Cases landing sound by floor (concrete, wood, metal, dirt) and case type (pistol, rifle, shotgun hull); a bullet passing by cracks (supersonic) or whizzes (subsonic). The game's single burst stays as `shotModel: 'game'`. `ModuleHost.surfaceAt` gives the floor material; the room fills it from the terrain. The weapons area logs each shot sound and each case, and has a "shot indoors" control.
- 351d09e: New `@adatechnology/game-runtime` (L1): a phased scheduler (input, fixed simulation with an integer-microsecond accumulator, late simulation, present, render, idle) and one frame budget shared by deferred queues, with priority, reserve, starvation guard and carried debt. `game-contracts` gains `FRAME_PHASES`, `DeferredQueue`, `DeferredQueueOptions`, `DEFERRED_PRIORITY`, `checkDeferredQueue` and the compatible `ModuleHost.onFrame(fn, { phase, order })` and `ModuleHost.defer?`.
- b97f318: Graphics settings for the player. New `@adatechnology/game-graphics` (presets Automático, Baixa, Média, Alta, Ultra; resolution scale, horde detail, shadows, view distance, FPS cap and counter; the automatic mode that moves only what is left on `auto` by the frame time; a 3 s calibration on the first load, kept per GPU; the choice in `localStorage`; the settings screen at `/screen`) and `@adatechnology/game-graphics-three` (pixel ratio, sun shadow and far plane on three.js, GPU name, whole-frame GPU timer). `startLoop` takes `minFrameMs` (a frame cap). `ModuleHost.graphics` (`HostGraphics`) lends the horde detail to modules; the crowd test module fixes its level budgets at that share or keeps `budget.adapt` under auto, and reports its `detailScale`. The test room takes `graphics: true | RoomGraphicsOptions`: a Gráficos button in place of the quality select, the calibration on its loading indicator, `room.graphics` and `room.graphicsScreen`.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- fab813c: Silent fallbacks now say so (spec 005, review item 12). `warnOnce(key, message)` in `game-contracts` warns once per key on the console, outside production. `createDestructionRenderer` and `createFluidRenderer` without `vfx`, `createViewmodel` (and `createWeaponFx`) without `effects` and `createWeaponAudio` without `engine` keep working with a world or engine of their own and warn once. The weapons test module makes its own audio only when it is first needed, so a room that lends the engine never triggers the warning.

## 0.21.0

### Minor Changes

- 379e44f: A shut car keeps the smoke out. The contracts get `Enclosure` and `EffectSink.enclose`: a closed space (a turned box with openings and a leak) that the
  host's smoke, dust, steam and gas go round. `game-vfx` holds them out in all three particle systems (`VfxWorld.enclose`: the puffs of blasts and
  fires, the carried sprite kinds `smoke`, `dust`, `steam` and `ash`, and the Workshop's light sprites); they cross a wall only through an opening,
  a bullet hole at its small rate, or the leak of the gaps, and what starts inside stays inside. `game-vehicles` gives the cabin of a car as one
  (`cabinEnclosure`): shut, it only seeps; an open door or lid, a shattered window, a door, glass or roof torn off open it; a bullet hole lets a little
  in at the hole, more for a bigger round. `game-vehicles-three` keeps the host told (`createCabinSmoke`) and the vehicles area uses it.

## 0.20.0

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

- 9e0aa58: An item carried in first person no longer lifts the elbow above the shoulder: `HandTargets.elbows` (`view`, the default, or `body`) says where the elbows go, and the first-person arms keep the elbow in the view only for `view`; the room's carried items ask for `body`, so a tin in the hand has its forearm coming from below (elbow bend 103° instead of 57°). While C crouches, an item's second use (empty a tin) is on Shift+F instead of C, and the HUD says so. The items area lays an opening tool beside each sealed tin (a can opener next to the beans), within reach when the tin is picked up.
- 7051d83: Opening doors by hand: a tap of E on a door, lid or drawer of furniture or a vehicle (any part an `open_*` clip moves) opens or closes it. The player steps up to the handle, the hand takes the free edge and follows it in first and third person, the leaf swings at a speed set by its mass and stops at what is in its way, a door that swings into the player makes the player step back, and a locked leaf only rattles (`createDoorUse` in game-player, `room.useLeaf`/`lockLeaf`). New sounds for the latch, the hinge, the leaf meeting the frame and the rattle. House doors use the same hand and body through the new `ModuleHost.reachFor`.
- a1ce099: Pushing is no longer offered for everything: only a piece whose definition says `pushable` (a sofa, a wardrobe, a fridge, a grill) is leaned on. What goes in the hand is grabbed at once.
- 53babb5: A scenario of the test room does the same whatever ran before it: the reset before each scenario puts every random stream, seed counter and clock back to its start.

  - `game-destruction-three`: `DestructionRenderer.reset()` (`clear` plus the renderer's random stream, the one that scatters the shove points of a blast, the fragments' stream and the clocks back to their seed and 0). Before, a blast after other scenarios pushed the loose items from other points, and the grenade's camp table could end up moving towards the blast.
  - `game-contracts`: `ModuleHost.onReset`, for a module to put its own streams, seed counters and clocks back when the host returns to its seeded start.
  - `game-test-room`: the reset before each scenario calls `renderer.reset()` and the modules' `onReset`.
  - `game-characters-three`: the test module's random stream, body seeds and animation clock start again on `onReset`.
  - `game-terrain`: clearing the marks starts their numbering again.

- 711af5d: Seats: a `TestableItem` (and `TestRoomItem`) can bring `seats` (`ItemSeat`, the shape of a `game-interactables` seat), and the room seats the player there with `room.sit(objectId?, seatId?)`: the eye over the hips, facing the front of the item, the walk held and the view kept near that facing. A walk key or a jump gets up at the seat's exit (`room.stand()` does it by script), and so does losing the item or a reset of the room; `room.seat` says where the player sits. The furniture area passes the seats of the household types (chairs, sofa, armchair, beds, benches).
- 9c63053: A shot into MDF or wood left no hole: the lumps it tore off came as a `chip`, and the renderer cleared every mark inside it as if a brick had left the wall. The `chip` of what a blow tore off a face now carries `torn: true`, and the renderer and the house breach keep the hole and its marks.
- 7ca2f8e: A screw cap is turned off by the other hand before the first bite or sip, in first and third person. `twistStroke` (game-contracts) is the hand turning a part round in strokes, for any cap, tap or knob; `ModuleItemSeal.openUse` and `turn` let a module open its seal with a use; the `unscrew` use (game-fluids) turns during its `turn` keys and opens at its `open` key; `turnItem` (game-items-three) turns and lifts the cap a model marks with `asLid`; the body takes the other hand's grip from `AvatarItemUsePose.gripL`.
- f8c2b21: Third person draws the weapon on the body at its real size: new optional `ModuleHost.holdFrame()` (the pocket of the right shoulder turned to the aim; null in first person), which the test room lends from the avatar's new `shoulder(side)`. The weapons viewmodel puts a long gun's stock in the pocket (a launcher slides back until its grip is in reach), a handgun or a one-hand tool at a ready grip, and caps the support hand's span at 0.5 m. Looking up or down no longer drives the arms into the body.

### Patch Changes

- 3642202: The weapon in the hands is the body's own, at its real size, in first and third person: no first-person scale-down and no offset in front of the camera. `holdFrame` (the pocket of the right shoulder) now answers in both views, and a host with no body gets the same pocket under the camera's eye. A gun with no stock slides forward so its grip is never behind the eye, a short two-hand gun is held at mid-chest, the grips of both hands stay above the bottom of the view (`HAND_IN_VIEW`, up to 0.3 m) and the weapon comes back from a wall (`WALL_PULL`, up to 1.2 m). The generic props ride the body too. The player's body no longer stops the weapon's contact and laser rays. The support arm's elbow tucks under the gun, so the forearm meets the handguard at 47 to 51 degrees off the aim.

## 0.19.0

### Minor Changes

- 73f3cf2: Crushed masonry takes the colour of its material: brick, concrete, plaster and stone get `visual.innerColor`, the `debris` event names the material of
  the bits when it is not the part's own (`material`, the plaster coat over a brick wall), and the renderer throws chips and dust and draws spalls in that
  colour (brick orange, plaster light, concrete grey) instead of the dark grey of the generic concrete impact.

## 0.18.0

### Minor Changes

- 2c9c963: Concrete answers each kind of blow its own way. `MaterialDef.hits` says, per damage type, what a blow takes out of a material: `unitJoules` (joules per kg of a unit to knock it out), `floor` (joules of each blow that only scar the surface) and `crater` (a crater in the bare surface, a `spall` with `layer` -1). Concrete: a 9 mm round only craters it with dust and chips; rifle rounds knock its blocks out (about three 5.56 or two 7.62x39 per block); a fist takes nothing. A reinforced part now loses blocks too: the bars inside each block that came out show (`expose` carries every bar that shows), the cross-section shot away at one place lowers what the part carries (down to its cage), and the bars of an overloaded part bow more at each `stress` until it gives way. The houses' concrete beams and pillars are made of 0.1 m blocks around their cage (`MEMBER_CAGE`), and the house renderer opens the gaps in a bond beam it draws inside the wall's plaster.
- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- 3aec7f3: `ModuleHost.addObject` (game-contracts, implemented by game-test-room): a module puts an item of the host's catalogue in the world as scenery; it stays through clears and area openings, takes shots, blows, blasts and fire like any item, and the scenarios run without it. The weather visual's `rigItem` uses it: in the test room the headlights car is the fleet's real sedan (holes, glass, sparks, tyres, doors), no longer a drawing the shots went through.

## 0.17.0

### Minor Changes

- da5261d: A shot bookcase comes apart like one. A long wooden part (a board, a batten, a beam) breaks where it is hit: its length is cut in 10 cm bands with their share of its hit points, and the band that runs out breaks it across there, a stub each side and splinters between; a thin board goes in a few shots, a beam or a log takes many. New `structure.maxSpan`: a part whose remaining supports leave it a longer span falls with what rests on it. `furnitureSpec` stands shelves and racks as a carcass (the sides carry, each shelf needs both ends, the back carries nothing), so a broken side drops its shelves and their books. The test room's scenery takes `free`: shots whose push moves its mass (a shotgun, not a pistol) shove it. A light collapse of furniture raises a puff of dust instead of a storey's cloud.
- 50d8074: `footprintBlocker` (game-contracts): the `ModuleHost.addBlocker` function of a solid object on the floor, a rectangle in the object's own space that turns and moves with it. The weather visual's lamp rig car now blocks the walking player with it (it stands in every area of the test room, and the player walked through it), and the vehicles test area uses it for its vehicles and the lane car.
- 2a371c7: Walls of units come apart under fire. A shot or a blow on a wall made of units (`PartSpec.units`: bricks, blocks) wears the unit it lands on and a little the ones around it; a unit that took `breach.chipEnergy` joules per kilogram (default 200: two 9 mm rounds in the same brick, one rifle round) comes out as a fragment (new `chip` event, `PartState.chipped`), shots and rays pass through the gap, and enough units out close together open the wall (stage 2) as before. The destruction renderer throws the unit with its dust; the house renderer redraws the wall as its courses without the units that came out (and now places the opening of a breach in the house's own space). `wallPiece` keeps the detail of the houses' walls (plaster, bricks, breach) and gains `follow`, and the test room's scenery takes `follow` so its target wall shows the gaps.

## 0.16.0

### Minor Changes

- bf68a04: A shot book tears into loose pages instead of slabs as thick as the book. New `MaterialDef.sheet` (thickness of one sheet; paper 1 mm): a `tear` part thicker than a few sheets comes apart as layers of thin scraps, a little askew, three in four marked `Fragment.inner` (pages) and the rest cover. New `visual.innerColor` (paper: cream) colours the inner scraps and the fibres a hit throws out. The renderer lets those thin scraps glide and flutter down before they settle flat.

## 0.15.0

### Minor Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.

## 0.14.0

### Minor Changes

- 1331018: An explosive part can carry `explodes.lethalRadius` (and a blast `Hit` its `lethalRadius`; the `explode` event repeats it). A character inside it takes the whole blast, between it and `radius` it takes at most `blast.injuryPoints` (default 15 per segment) falling off to nothing at `radius`, so it is hurt but not killed. Without `lethalRadius` the blast is the old one: points fall off over `radius`.
- 8feb42f: An explosion shoves what is around it. `blastShove` (game-contracts) is the one rule, `min(maxSpeed, sqrt(2 * energy * coupling / mass)) * (1 - d / r)^2`, with every number in `BlastShoveOptions` (the room's `blastShove` option, lent to modules as `ModuleHost.blastShove`). The destruction renderer uses it for its pieces and, with `shoveable`/`onLoosened`, makes a heavy object that is not fixed a piece when a blast reaches it. The test room marks heavy, free items that way, and wraps an item whose builder scales the root so that its spec, box and mass are in metres (a can of beans was 0.7 m and 460 kg). The characters test area pushes its people and knocks them down. The explosives area has scenarios that measure the push of a P13 shot and a thrown M67.
- ef44e99: Add the category engine: `defineCategories` (inheritance of any depth, `defaults`, `requires`, `abstract`; games add, patch, insert parents and remove through `extra`, `patches` and `remove`), `resolveEntry` and `checkCategorized` with `ContractChecker` and an `allow` list for known gaps.
- 5b1d53f: `DestructionWorld.vent(objectId, partId, { point?, normal?, diameter? })` opens a through opening in a container part like a valve does (a `leak` event, the level drops, no damage and no `hole` event; `Hole.vent` marks it) and `seal` closes it. A `heat` hit of 470 °C or more on a part that leaks flammable fluid lights the leak (a lighter or a torch held at a gas jet): it burns, or goes off by its `explodes.chain`. The renderer ends a leak when its opening is closed.
- b861fca: The hands contract: `HandPose` (world position and quaternion of a palm, one hand-local axis convention for both hands), `HandTargets` (`R`, `L`, `grip`, `gripL`, `scale`) and `HandTargetSource`, and the optional `ModuleHost.setHandTargets(source)` through which a module lends the host the place of the hands for the tool it holds. Generic: nothing in it knows a weapon.
- 6889db1: The hands work the parts a reload clip moves (`data/hand-work.json`: slide rack or thumb release on a pistol, charging handle on ARs and AKs after an empty reload, bolt handle, loading port, crane, belt cover), following the clip's own timeline; `ToolClipPlayer.running` exposes the clip time. The right index finger rests along the frame, goes to the trigger after a shot and pulls with the trigger part (`HandTargets.fingers.index`).
- 1b1d611: Per-caliber penetration table in `game-weapons` (`AMMO`, 50 loads, `arsenal.loadOf`, `weapon.setAmmoKind`, `ArsenalOptions.ammo`): per calibre and kind of round
  (fmj, hp, ap, buck, slug, birdshot, incendiary, tracer...) the core and jacket, the mass and speed when they differ, the energy and the millimetres of steel,
  concrete, brick and wood it goes through. The shot carries `ammo`, `penetration`, `incendiary` and `tracer`. `game-contracts`: `Hit.penetration`, `Hit.incendiary`,
  `Hit.tracer`, `Hit.ignition`, `shotExtras(shot, distance)` (the penetration scaled by the energy left) and `shotToHit` passes them. `game-destruction` reads
  `Hit.penetration` by material class (`MaterialDef.penetrationClass` / `penetrationScale`), keeps `Hit.piercing` as the energy-rule fallback and reads no calibre
  names: `PIERCING_BY_KIND`, `PIERCING_BY_CALIBER` and `piercingOf` are removed (breaking). `shoot` takes `{ penetration, piercing, ... }` or a bare piercing factor.
  `game-test-room` passes the round of the shot to the world.
- d610199: A normal bullet that goes through a fuel tank, a jerrycan or a gas bottle now only leaks; it no longer blows the tank up by itself. The leak lights with a spark of a
  hard round on steel, an incendiary or tracer round, a fire near (a burning part or fuel stain) or a blast, and then the usual fire and explosion run.
  `game-contracts`: `IgnitionRules`, `DEFAULT_IGNITION_RULES`, `resolveIgnitionRules`, `ignitionChance`, `fillFactor`, `sparkTargetFactor` (the container side: a fill curve where a full
  tank mostly leaks and a nearly empty one lights easiest, what a spark needs to strike, the fire near). `game-weapons`: `rules.ignition` (chance of the core and the jacket of the round,
  built from the ammo table, plus the flame of incendiary and tracer) and `ammoIgnition`; the shot carries `ignition`. `game-destruction`: `DestructionOptions.ignition`, the roll in the
  ballistic hit of a container of `gas` or `fuel`, fire near and blast. `game-vehicles`: `VehicleDestructibleOptions.fuel` (starting level) and `ignition`; the `E > 1500` rule that
  heated the tank is gone. `game-vfx`: `vehicle_leak` is now the leak without the fire and the blast, and `vehicle_leak_ignited` is the whole Garagem sequence. `game-vehicles-three`:
  `defaultEffectIds.leakIgnited`, asked when the tank catches fire.
- 9b27571: `ModuleHost.player()` returns a generic `PlayerState` (`position`, `yaw`, `pitch`, `crouching`, `speed`, `running`, `cameraMode`), and `HostEvent` gains `{ type: 'player' }` for when crouching or the camera mode changes. A host implementing `ModuleHost` must add `player()`. The test room answers from its player controller (not crouching, first-person camera for now).
- f62305b: Reload sounds follow the animation: the reload clips carry `sound` cues (mag release/out/insert/seat, slide release, charging handle pull and release, bolt lift/pull/push/lock, a shell per round, pump, lever, cylinder, speed loader, barrels, belt cover, rocket, grenade, breech and tube) and the viewmodel plays each one at its second, scaled to the weapon's reload time. The recipes are data (`reload-sounds.json`), with a weight and material profile per weapon; `WeaponAudio.cue`, the `reloadCues` option and `createWeaponFx({ onSound })` are new. `ModuleHost.log` takes an optional entry `type` (the weapons area logs one `sound` entry per cue).
- 945d00d: A loading indicator for any slow job of the test room: `room.loading` / `room.busy(label, work)` / `room.openAreaAsync(area)` (spinner or bar, text in the room's locale, nothing drawn with `ui: false`), the generic `BusySink` contract and `ModuleHost.loading`, `ModuleControl.slow` and `TestableItem.slow` so the room's panel and catalogue run a slow press or spawn behind it, and `LOADING_CSS` / `loadingMarkup` for a page's first frame. The house bench rebuilds, the nursery lot, the walker, the crowd, the skins and the vehicles use it.
- 024d0e8: Real structure (T10, steps 1 and 2). `game-contracts`: `PartSpec.structure.rebar` (`TensionRebar`: `ratio`, `yieldMPa`, `cover`), `PartState.flexure`
  and `PartState.cracked`. `game-destruction`: concrete (C25) and ceramic brick get `MaterialDef.strength` and capacities from the real strengths
  (NBR 6118, NBR 16868-1 slenderness, reinforced columns `0.85 fck Ac + As fy`), so an overloaded bearing wall crushes at the ground floor first;
  beams and slabs with `structure.rebar` bend (`structure.flexure`, scope `'rebar'` by default): the tension face cracks under a blast and the steel
  holds, a plain beam snaps, yielded steel past 10° hinges and the part falls in one piece; `sizeRebar`, `bearingWallThickness`, `buildFrame({ rebar })`;
  `rebar` joints of reinforced parts no longer wear under blows. Documented capacities change (a 30 x 30 cm concrete column now 203 t, a 20 cm brick
  wall 41 t per metre). `game-floorplan-structure`: `toDestructibleSpec({ rebar })` (off by default) declares and sizes the steel of concrete beams
  and slabs (`REBAR_RATIOS`).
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
- dbe8de3: Add `useToHit(use, point, normal?)` next to `shotToHit`: the public `Use` -> `Hit` mapping (melee blunt/slash, flame -> fire, heat, throw -> explosive or the molotov fire patch; `null` for tool, extinguish and hand). The test room uses it instead of its private copy.
- b3f1cf1: The first shot, hit or leak no longer stalls the frame: the renderers build the shader programs they would make on demand (`warmUpProbes()` of the destruction, effects and fluids renderers returns meshes of those materials, `WarmUpProbes` in the contracts) and the test room renders them once, again whenever the lights of the scene change (a program is keyed by the light counts, and a material that does not use lights keeps the program of the lights it was first drawn with). `TestRoom.warmUp()` does it on demand. Measured in the items test area with a pistol on a soda can: the first frames after the shot went from 201 and 106 ms with 3 new programs to 15 and 8 ms with none.

## 0.13.0

### Minor Changes

- f49e466: The effects of the weapon in the hands move onto `game-vfx`, drawn as the Arsenal gallery draws them. `game-vfx` gets a solid-particle primitive (`MeshSpawn`, `MeshPool`, the `mesh` step: cone, open cone, sphere, icosahedron with their segments, additive or lit material, a place and a turn inside a group, a scale ramp, growth, drag, gravity, spin, fading opacity), the whole turn of a thing (`PlayOptions.orientation`, `Placement.orientation`: pitch and roll included), named numbers (`PlayOptions.values`, read with `variable(name)`), the expression `exp`, a flash light that holds its strength (`flash(..., steady)`), and four recipes in the weapon's own axes with the gallery's numbers and order of draws (`VIEWMODEL_EFFECTS`): `viewmodel_muzzle_flash` (an open cone, four small cones and a core for 55 ms growing from 0.6 by 0.9, a light of 4 k over 2 k metres, six spheres of smoke), `weapon_smoke_puff`, `launcher_backblast` (26 spheres and 14 icosahedra) and `flame_jet` (`floor(420 dt scale)` icosahedra a frame and, half the frames, a sphere of smoke). `game-contracts`: `EffectRequest.orientation` and `EffectRequest.values`. `game-vfx-three` draws the solid particles (`workshop-meshes`) and passes `orientation` and `values` on. `game-weapons-three`: `createWeaponFx({ effects })` and `createViewmodel({ effects })` play those recipes through the host's effect sink; without a sink the viewmodel makes a world of effects of its own (new dependencies on `game-vfx` and `game-vfx-three`). Casings, magazines, the flying rocket and the burning droplets stay as they were.

## 0.12.0

### Minor Changes

- 98ae206: `ModuleHost.addBlocker(blocked)`: a module with walls of its own (a house) keeps the walking player out of them; the function is asked on every step with the player's radius and may follow a door that opens. `ModuleHost.onClear(listener)`: a module that put things in the world on its own follows the room clearing its area (`clear()`, opening an area, scenarios) to take them away. Both optional; the room lends them.

## 0.11.0

### Minor Changes

- 968d7df: Blast contracts, additive: `BlastOptions` (`shelter`, `fragmentHits`, `confinement`), `ShelterOptions`, `FragmentHitOptions`, `ConfinementOptions`, `BlastReport`; `Hit.blast`, `Hit.confinement`, `Hit.shelter`, `Hit.piercing`; `HitResult.blast`; the `blast` and `fragment_hit` events.

## 0.10.0

### Minor Changes

- 7fd46fb: Sound and weather contracts, additive and generic. `AudioSink` (`play(SoundRequest)`, `stop`, optional `loop`, `setListener`, `register`) and `ModuleHost.audio?`; `EnvironmentState` (rain in mm/h, wind, fog, visibility, night factor, temperature, wetness), `EnvironmentBus` (`get`, `set`, `on`), `createEnvironmentBus` and `DEFAULT_ENVIRONMENT` (the calm dry day), and `ModuleHost.environment?`. A module that makes sound or reacts to the weather uses what the host lends and works without it.

## 0.9.0

### Minor Changes

- cb85470: Effects the host lends, types first (T5.1a). New `EffectSink` (`play`, `stop`, and optional `configure`, `stats`, `catalog`), `EffectRequest` and `EffectHandle`, and `ModuleHost.effects`. The `explosion` `HostEvent` gains `explosive` (the id of the explosive), `PartSpec.explodes` gains `effect` and the `explode` destruction event carries it. The bench gains `ChoiceOption.group` (options listed under a heading; `checkBench` rejects a group that is split or empty) and `ModuleBench.sheet(BenchSheet | null)` with the `BenchSheet` card (kicker, title, body, facts, steps, swatches, note and a timeline whose playhead follows a module metric). All additive; a host that does not lend `effects` or `sheet` keeps working.
- 6aa11f1: One sprite pool for the whole kit (T5.1f-g, spec 001). `game-vfx` gets `vfx.burst(kind, point, normal, count, speed?, options?)`, `vfx.spawn(...)`, `vfx.onLand(owner, fn)` and `vfx.sprites()` over 14 kinds (`data/sprite-kinds.json`, `patchSpriteKinds`; the numbers and the generator are the ones of the old `particles.ts`), with `floor` and `rise` spawn options; `game-vfx-three` draws them in two layers (`vfx-sprites-additive`, `vfx-sprites`). `game-destruction-three` and `game-fluids-three` delete their own `particles.ts` and use the pool (`ParticleKind` stays as an alias of `SpriteKind`; `FluidRendererOptions` gets `vfx` and `camera`; the destruction renderer plays the effects of the Phase 2 events through `eventEffects`, default `EVENT_EFFECTS_MAP`). `game-weapons-three` plays the muzzle flash and the casing of a shot seen from outside through `host.effects` (`muzzle_glock|ak|r870|barrett`, `casing_brass|shell|50`, by case type, in `data/world-effects.json`); the `shot` host event of `game-contracts` carries optional `origin` and `direction`, and the effect sink falls back from explosions to the Workshop recipes (`param` by index or id).

## 0.8.0

### Minor Changes

- 76d15b6: Contrato do corpo vivo (fase 4): `body.ts` com `BodySlot`, `SegmentKind`, `BodyRegion` e `MISSING_BITS`; `Hit.mass`, `Hit.cut` e `Hit.part`; evento `body`; `ObjectState.body`. `Shot.mass` (gramas do projétil) sai das armas e `shotToHit` copia para o `Hit`. O `game-destruction` ganha o rótulo do evento `body` nos dois idiomas.
- cc182c7: Contracts: `Thumbnail` (`svg` or `render`, with `yaw`, `pitch`, `distance` and `wear`) and `TestableItem.thumbnail`; the registry helpers `mergeById`, `applyPatches`, `removeIds`, `deepMerge` and the `DeepPartial` type now live here so every catalog package merges packs the same way. Interactables: `ItemDef.thumbnail` and a dependency on the contracts. Weapons: imports the helpers from the contracts (public API unchanged).
- 9e58b50: Contratos de parede em camadas e estágios de dano (todos opcionais): `PartSpec.layers` (`SurfaceLayer`), `reinforcement` (`Reinforcement`), `units` (`PartUnits`) e `breach` (`PartBreach`); `PartState.stage` (`DamageStage` 0 a 3), `stripped` e `opening`; `Fragment.marks` (`FragmentMark`); eventos `spall`, `stage` (com `opening` e `fragments`) e `expose`. `checkSpec` valida os campos novos. Módulos existentes compilam sem mudança.

## 0.7.0

### Minor Changes

- 572f2fa: Item thumbnails. `game-contracts`: `TestableItem.thumbnail?` (an image URL or inline `<svg…>` markup), optional and additive. `game-test-room`: `TestRoomItem.thumbnail` and `InspectInfo.thumbnail`; the room draws the picture above the name in the catalogue buttons, in the search results and in the inspector of the aimed item, as a CSS mask over the text colour (a one-colour SVG follows the theme, tones go in opacity; an item without a thumbnail shows its name only).

  `game-weapons-three`: a thumbnail for every weapon of the arsenal and for the explosives that stand in the world. `assets/weapon-svg/generated/` holds a side-profile silhouette of the 3D model of each one (4:1, `currentColor`, deterministic, about 2 KB each), `commons/` the outline of a freely licensed Wikimedia Commons drawing where one was found (its own licence, see `LICENSE-NOTE.md`, `CREDITS.md` and `manifest.json`); `WEAPON_THUMBNAILS`, `weaponThumbnailUrl(id, base?)` and `DEFAULT_THUMBNAIL_BASE` resolve them (Commons first), and `createWeaponsTestModule({ thumbnailBase })` fills `TestableItem.thumbnail` (default `weapon-svg/`, `false` for none). The package now publishes `assets/`. The site build copies the folder to `site/dist/weapon-svg`.

## 0.6.0

### Minor Changes

- bd41a66: Accessories in the hands (T1.7.6 and T1.7.7). `game-contracts`: `ModuleHost.command(ToolCommand)` asks the tool in hand to fit or remove an accessory, toggle a light or laser, fold the stock, switch to the launcher under the barrel or change the stance, and answers `{ ok, reason?, seconds? }`; `HostTool` gains `attachments`, `stock`, `suppressed`, `underbarrelActive`, `mass` and `aimSeconds`, and the `shot` event carries `suppressed`. All additive. `game-test-room` runs the command by the rule of `game-weapons` (the room is the bench: any accessory goes on) and reports what the tool carries.

  `game-weapons-three`: the model records where accessories go (`parts.frames`), what ships on the weapon (`parts.fittings`) and the stock meshes, without changing the default scene (the 77 gallery hashes stay). `rigStock` and `rigUnderbarrel` add the stock pivot (folds by `foldAxis` or slides in by `length - lengthCollapsed`) and the launcher pivot after the build. `fitAttachmentModels(model, fitted, kit, { catalogue, overrides, raycast })` draws the accessories on the wrapper: ports of the gallery (optics, rail, bipod, brakes, drum, belt box) and creations (suppressors, compensator, grip, light with a real `SpotLight`, laser with beam and dot, M203/GP-25/AG36, ammunition backpack, tripod, sling, magazines); `createWeaponsTestModule({ attachmentModels })` and `createWeaponFx({ attachmentModels })` replace or add builders. New clips (`stock_*`, `toggle`, `reload_ugl`, `shot_ugl`) and sounds (`stock_fold`, `light_click`, `attach`); suppressed shots use `computeShotSound({ suppressed })`. `FxLayers` gains `attachments` and `beams`. New dependency: `@adatechnology/game-interactables-three` (the cord of the sling and the belt).

  The weapons area has an accessory bench: one choice per mount of the weapon in hand (only what the rule accepts), the keys L (light), K (laser), V (stock; the room's kick where the weapon has no stock that moves) and U (launcher under the barrel), and the right mouse button aims through the optic where the weapon fires. The interactables test page also carries the weapons module.

- 16c1453: Accessories and stocks, types first (T1.7.1). `game-weapons` gains `attachment-types` (`AttachmentDef`, `MountDef`, `StatModifier`, `FittedAttachment`, `StockDef`, `WeaponSnapshot`), the optional `WeaponDef.mounts`, `fitted` and `stock`, the phases `fit`, `stock` and `switch`, the rule events `attachment`, `toggle`, `stock` and `underbarrel`, and `TriggerResult.suppressed` (also on the `shot` event). Nothing existing changes.

  `game-contracts` gains the `HostEvent`s `attachment`, `toggle`, `stock` and `underbarrel` and the clips `TOOL_CLIP.STOCK` (variants `fold`, `unfold`, `collapse`, `extend`) and `TOOL_CLIP.TOGGLE` (`on`, `off`); `toolAnimationStep` maps `stock` and `toggle`. BREAKING for exhaustive switches over `HostEvent`. The test room reports the new events to modules.

  Data (T1.7.2): `data/attachments.json` (30 accessories: suppressors, brakes, optics, grips, bipod, lights, laser, magazines, barrels, sling, ammunition backpack, tripod, grenade launchers), generated by the catalog tool from the Arsenal §11 lines and `decisions.json`; `firearms.json` gains `mounts`, `fitted` and `stock` per weapon (from the Gallery options plus the muzzle `threads`, `mountNotes`, `stocks` and `integral` decisions) and the length with the stock in for the seven weapons the Arsenal sheet lacks.

  Rule (T1.7.3): `resolveLoadout` and `canFit` (with the `isCompatible` plugin), `WeaponState.fit`, `remove`, `toggle`, `setStock`, `setStance`, `snapshot` and `arsenal.restore`, `aimSeconds` and `mass`. Effects apply in the order set, add, mul with the factory parts taken back out (a weapon without changes runs exactly as before). A suppressed pull sets `TriggerResult.suppressed`; a home-made suppressor breaks at a shot drawn from a salted stream. New rules `rules.attachments` (fit seconds 2/15/30, switch seconds, speed of sound), `rules.aim` (`hipSpread` is 1 in the SDK: the Arsenal's ×6 is a configuration) and `rules.stock`; `ArsenalOptions` gains `attachments`, `patch.attachments`, `remove.attachments` and `isCompatible`. `TriggerResult.status` gains `busy` (an accessory or the stock is being worked on).

  Launchers under a barrel (T1.7.4): the accessories `m203`, `gp_25` and `ag36` name a launcher weapon (`category: 'launcher'`, `tags: ['underbarrel']`) added to `launchers.json`, with the new reload family `underbarrel` (`breech_open`, `round_in`, `breech_close`) and the explosive `vog_25`. A weapon with one fitted has `underbarrel` (a second `WeaponState` with its own ammunition, the M79 launcher rule), `underbarrelActive` and `useUnderbarrel(on)` (phase `switch`); `trigger` and `reload` go to the launcher while it is on and `drain()` carries its events. `ReloadFamily` and the launcher action `family` gain `underbarrel`.

  BREAKING for code that implements the interfaces (not for callers): `WeaponState` gains the required members `attachments`, `mass`, `aimSeconds`, `suppressed`, `stock`, `underbarrel`, `underbarrelActive`, `canFit`, `fit`, `remove`, `toggle`, `setStock`, `setStance`, `useUnderbarrel` and `snapshot`, and `Arsenal` gains the required `attachments`, `canFit` and `restore`; a fake or a wrapper of either has to add them. Taking off a launcher keeps its rounds for that accessory: fitting it again brings them back (grenades are conserved).

## 0.5.0

### Minor Changes

- d10c7f7: Contracts for explosives and chain reactions. `Use` of kind `throw` carries the explosive it throws (`explosive`, `trigger`, `armDistance`, `injuryRadius`, `stunSeconds`) and there are two new kinds: `place` (a mine or charge set down that waits for a wire, a remote detonator or a timer) and `backblast` (the danger zone behind a rocket launcher). `PartSpec.explodes` takes `chain` (`ExplosionChain`): what sets the part off before it is destroyed (`shot`, `fire`, `explosion`) and the seconds until the blast. `DestructionEvent` has a new `primed` event for it. All additive; a host that switches over `Use` or the events needs no change.
- a569662: BREAKING for exhaustive switches over `HostEvent`: a dud round is now its own `{ type: 'misfire', weapon }` event instead of a `shot` with `shots: 0`, so `shot` always carries one or more projectiles. `toolAnimationStep` maps `misfire` to the misfire clip, `toHostEvent` emits it, and the viewmodel, the box effects and the sounds no longer have to test for `shots === 0`.

  `ModuleHost.configureTool(settings)` takes `Readonly<Record<string, string>>` keyed by the id of the module's control (`condition`, `ammo_quality` for the weapons area; before it was `{ condition?, ammoQuality? }`). The test room applies the ids it knows and ignores the rest.

- 9666008: Cooking a grenade: a throwable with a timer fuse takes the pin out on the pull and is thrown on `release(origin?, direction?)`, which now returns the throw with the fuse that is left (`WeaponState.release` returns `TriggerResult | null`, and `WeaponState.cooking` says a pin is out); holding past the fuse sets it off in the hand (`Use` `throw` with `inHand`, and `cooked` for the seconds held). Impact, remote and wire throwables, and a long-fuse dynamite, still act on the pull. The rule emits `{ type: 'cook', phase: 'start' | 'throw' | 'burst', fuse }`.

  BREAKING for exhaustive switches over `HostEvent`: the test room reports the same `cook` event to modules, and `toolAnimationStep` maps it to the new `TOOL_CLIP.COOK` clip (started with the fuse as `duration`, finished on throw or burst). The room throws what is being cooked on release (and when the tool changes).

  Fuses: `ExplosiveDef` gains `fuseRange` (sampled per throw from a stream of its own, so the spread is not moved: the flashbang is the M84 delay of 1.0 to 2.3 s) and `fuseLength` with `burnRate` and `burnTolerance` (the dynamite is 0.03 m of safety fuse at 131 s/m ±10%). `WeaponState.setFuseLength(metres)` and the area's `fuse_length` control set a longer one; from `rules.explosives.placeFuseFrom` (10 s) the explosive is set down lit instead of thrown. `nominalFuse` and `sampleFuse` are exported, and `checkArsenal` reports a bad fuse number.

- 9666008: Trip wire: `ExplosiveDef.tripwire` (`length`, `angleDeg`, `height`; default in `rules.explosives.tripwire`, 10 m ahead and 0.15 m above the charge, derived because no source gives the M18A1 kit length) is carried by the `place` use of a charge with the `wire` trigger (the Claymore), and `tripwireSegment(use)` gives the segment to stretch. The test room draws the wire (`charge_wire`), puts a marker (`charge_marker`) where any charge was set down and sets the charge off when a body (the player, an object of the room) crosses the wire; bodies already on the wire when it was set are let through until they step off. The Y key now fires only the charges for the remote detonator.
- f4da1a6: The test room throws grenades, launches rockets and sets charges down through `ExplosiveBody` of `game-weapons`: the fuse counts from the throw, an impact before the arming
  distance is a dud, the Claymore only reaches its cone (`blastEffect`), the blast behind a launcher is counted (`backblastEffect`) and the player's own zone is logged. Y
  detonates the charges set down. `HostEvent` gains `explosion` (thrown, set down or a part of the world, with the point, energy, reach and cause) for modules that play the
  sound, and `ModuleHost.configureTool({ condition, ammoQuality })` sets the wear of the tools and the quality of their ammunition from a module's bench.
- c0fcb62: Animation contract for the tool in hand. `HostEvent` gains `cycle`, `stage` and `feed`, and `tool`, `reload` and `clear` carry the seconds the rule gave
  the phase (`duration`, from the weapon `phase`) and the reload `kind`. `game-contracts` adds `toolAnimationStep` (event to move: `play`, `sync`,
  `finish`), `TOOL_CLIP`, the renderer-free `createToolClipPlayer` (scales a clip to the duration of the rule, moves a `ToolRig`, fires clip events, jumps
  to the marker of a reached stage), `scaleClip`, `sampleClip` and `checkToolClips`. The test room now passes the whole weapon cycle to the host.
  Breaking for hosts that call `toHostEvent` directly: the third parameter is an options object (`{ recoil, phase }`).

### Patch Changes

- b3a5d99: Launchers, throwables and flamethrower with the rule of the team deliveries. A launcher returns the projectile (`throw` with `explosive`, `trigger: 'impact'`, `armDistance` 10 m) and the `backblast` (5 m, 19° cone); `arsenal.explosiveBody(use)` flies it with gravity, bounces, counts the fuse, arms by distance (a hit before it is a `dud`) and returns `detonate` with everything a host needs; `blastEffect` and `backblastEffect` say who is in the lethal or injury zone (cone of the Claymore, stun of the flashbang). Throwables follow their `ExplosiveDef` (fuse, fire, energy): the molotov now leaves fire of 4 m for 9 s instead of 1.5 m for 12 s. New throwables `flashbang`, `dynamite`, `c4` and `claymore` (`place` use for the last two). `ExplosiveDef` has `chain` (delays of the chain reaction of the world explosives) and the trigger `explosion`; `WeaponRules.explosives` holds gravity and bounce; `weapon.ts` is split into `weapon-core`, `weapon-commands`, `weapon-firearm` and `weapon` without change of behaviour.
- 85ac930: The tool clip player carries the remainder of a frame into a repeated round that leaves its delay in the middle of it (`time += dt - delay`), so the pose no longer depends on the frame step; `scaleClip` no longer yields NaN for a clip of no duration and `checkToolClips` reports one. Noise bursts of the weapon audio start where they can play whole in the 1.5 s buffer. The cone of a directional charge reaches an object by its bounding box instead of its origin.

## 0.4.0

### Minor Changes

- 71fb367: Module bench: a `TestableModule` can declare `controls` (number, boolean, choice, action), `layers` and `metrics` as data, checked by
  `checkBench`; the host lends a `ModuleBench` (`host.bench`) with the values, the changes, `patch` and `look`. Tool events gain the generic
  cycle names `mode`, `fault`, `clear` and `safety`, and `shot` carries `rounds` and `mode`; `HostTool` may report `mode`, `fault`, `safety` and
  `heat`. The test room keeps a bench per module, draws it in a new panel (controls, layers, counters with budget bars, and a line of room
  counters: fps, frame time, draw calls, triangles, objects, fragments, particles, decals), exposes `room.bench()` and `room.metrics()`, encodes
  the state for a page URL (`bench` option, `encodeBenchState` / `decodeBenchState`), emits `mode` on Q, and detaches a module before attaching
  it again.

## 0.3.0

### Minor Changes

- 6022fe5: `TestableModule` can bring its own area (`area`: where each item goes, surfaces things rest on, props that start asleep, the starting view) and
  its own presentation (`attach`, with a `ModuleHost`: scene, camera, ground height, tool events `tool`/`shot`/`reload`/`empty` and a per-frame
  callback). Both optional and generic: nothing in the contracts is specific to a kind of module.

## 0.2.0

### Minor Changes

- 5603151: New part status `'collapsed'` (added to `PartStatus`). Every part that is reported in a `collapse` event and was not already broken, melted or ash gets `status: 'collapsed'` instead of staying `intact`/`damaged`; it is kept by `serialize`/`load`, cleared by `reset`, and the part becomes `broken` if it later fractures. `partStatus` locale tables gained `collapsed` (`desabado`). A collapsed part still exists as a piece, so code that treats `broken`, `melted` and `ashes` as lost needs no change; exhaustive switches over `PartStatus` need a new case.

### Patch Changes

- 4babeca: Overloaded structures now fail on a game-feel timescale. The overload damage was proportional to the excess alone (`(stress - 1) * maxHp * 0.5` per second), so a part at stress 1.02 took about 100 s to give way and a cascade of slightly overloaded columns took 30-70 s. It is now `min(0.6, 0.12 + 0.8 * (stress - 1))` of `maxHp` per second: stress 1.02 gives way in about 7 s, 1.1 in 5 s, 1.5 in 2 s and anything above 1.7 in 1.7 s (it was 0.3 s at stress 8: very high stress is slightly slower now). Still deterministic. Hosts that tuned capacities around the old timing may see structures fall sooner.

## 0.1.1

### Patch Changes

- 930b9ab: Add `checkSpec` to game-contracts; `loadModule` runs it for every item with a spec (given, a function, or derived) and logs ✓/✗/⚠ lines.
- 632a45a: Add `DestructionWorld.setPartPose` (and the optional `DestructibleImpl.setPartPose`) so animated parts keep their collision and raycast shape in sync; the test room calls it for every animated part.

## 0.1.0

### Minor Changes

- 1691ef2: New package `@adatechnology/game-contracts` (global `GameContracts`, no runtime dependencies): the destruction contract (`DestructibleImpl`, `IMPACT_CONTRACT`, `checkDestructible`, `checkHit`, hits, events, state), weapons (`Shot`, `Use`, `shotToHit`), fluids (`ContainerSpec`, `LiquidId`, `ItemUseDef`), item animations (`AnimationClipSpec`, `checkAnimation`) and the `TestableModule` a module hands the test room. The destruction, destruction-three, weapons, fluids and test-room packages depend on it and re-export the moved types, so existing imports keep working; their IIFE bundles now include the contracts. `game-test-room` gains `room.loadModule(module)` (items under the module group, scenarios as buttons, contract checks written to the log), `room.playAnimation` / `room.animations()` with an animations panel, and `TestRoomItem.impl` / `animations`. `game-destruction`: collapse events are computed after all losses (never for a broken part), brittle thin parts break from drops (`fragility`), and `checkDestructible` takes its material ids from the built-in table. `game-destruction-three`: `hardLanding` syncs the transform before the hit and `Piece.localCenter`. `game-fluids`: tap API (`addTap`, `setTap`, `removeTap`, `taps`, `tap` event).
