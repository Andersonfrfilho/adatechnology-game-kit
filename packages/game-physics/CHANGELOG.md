# @adatechnology/game-physics

## 0.14.0

### Minor Changes

- c4d0206: As peças quebradas assentam. O contato de uma quina arredondada usa a superfície arredondada, a emenda entre duas lajes do piso é piso plano (a lata não salta, a caixa atravessada fica deitada) e o amortecimento do rolamento age em volta do pé da peça (`Rolling.parts`: só as partes redondas rolam). O retalho apoiado num caco e no lado de algo mais alto fica como está, em vez de tombar e ser deitado de novo para sempre.

  - Uma peça que ganha outra forma deixa de girar com a medida da forma antiga (a conta era guardada pelo endereço da forma, que o motor reaproveita): a mesma cena sai igual em qualquer máquina.
  - Uma pilha posta para dormir não é mais acordada para sempre por um apoio lido de outra pose, nem por uma peça que já ficou parada numa rampa segura por outra.
  - O carro que bate em algo fixo entra no máximo 5 cm nele, de onde quer que o último passo tenha partido.

## 0.13.0

### Minor Changes

- 9f6c698: Corrige a regressão do #779: as caixas substitutas (camada `vehicleProxy`) passam a morar no motor, e todo corpo dinâmico da camada `vehicle` as ganha, venha de `createBody` ou de `createVehicle`. Antes só os carros do `createPhysicalCar` tinham caixas, e o destroço atravessava os veículos do `game-vehicles-proving`. Contrato novo: `StandInBox`, `PhysicsWorld.setStandIns` (as caixas do host, no lugar da caixa em volta do casco) e `standInOf` (o corpo das caixas); `createProxyFollower` só entrega as caixas do veículo. O corpo das caixas nasce com o casco: cada casco custa um corpo a mais no motor, que conta em `maxBodies` (N carros precisam de 2N corpos) e ocupa nós da broadphase (com 200 carros, uma página de 32 KB do alocador de nós do Jolt); o limite de corpos aparece na chamada que fez o casco. As caixas acompanham `restoreState`, um casco acordado posto longe e a forma nova do casco (nova massa; sem caixas nomeadas, um corpo novo com a nova caixa em volta, que herda os pares ignorados). `readAwakeBounds` não lista as caixas. `sleepEarly` olha só os corpos acordados (lascas dormindo não custam nada por passo). `EngineStatics.has`/`covers` não contam as caixas como peça desenhada, e uma peça que muda de tipo ganha corpo novo na camada certa.

## 0.12.0

### Minor Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

## 0.11.2

### Patch Changes

- 7a446c4: Um passo fixo é cortado em quantos passos o giro pede (nenhum menor que 1/960 s) enquanto um corpo gira contra um corpo que se move e que ele toca mais do que a parte mais fina dele num passo: os livros
  de uma estante empurrada com força não entram mais nas prateleiras (7 a 16 cm antes, até 0,6 cm agora a 1400 N·s, com passo fixo de 1/60 e 1/120 s e a 60, 30 e 15 quadros por segundo). O
  corte é feito com passos do próprio adaptador, não com os passos de colisão do Jolt, que contavam o tempo para dormir só pelo último deles: com eles um corpo parado
  em qualquer lugar do mundo dormia quatro vezes mais tarde.

## 0.11.1

### Patch Changes

- b0a9d3a: Móvel que perde um pé cede como o material e a construção dele mandam (spec 023). `assemblyFlex` resolve a estrutura do móvel (flexão e torção das peças pelo `MaterialDef.elastic`, rigidez dos parafusos pela EN 1995-1-1) e diz para onde o peso foi e que giro a energia solta começa; o renderer usa isso no lugar do empurrão fixo de 1 rad/s. Mesa longa tomba, mesa curta balança e fica, contrapeso na ponta oposta segura. Um corpo que começa a cair devagar não é mais posto para dormir no meio da queda. `MassProperties.inertia` passa a ser opcional (os momentos da forma na massa dada).

## 0.11.0

### Minor Changes

- 03afe1d: O destroço grande de uma quebra (20 cm ou mais, e as barras de uma armadura) passa a ser movido por um corpo rígido do motor, na camada nova `rubble`, que
  encontra o mundo fixo e outro `rubble` e mais nada. A tábua quebrada cai, apoia e deita como toda peça; a física leve do `FragmentSystem` fica só com a lasca.
  O pedaço que nasce dentro de um sólido fixo ou encostado no pedaço ao lado atravessa aquilo até sair. `DestructionRenderer.pieces()` não devolve esses corpos.
  `FragmentSystemOptions.rigid` (`RigidDebris`) é a porta; sem ela o `FragmentSystem` se comporta como antes.
  O golpe de um destroço num sólido fixo não vira dano (`ImpactReaderOptions.ignores`, novo em `game-physics`), e ele não entra na explosão, no fluxo aleatório nem
  no orçamento das peças.

## 0.10.0

### Minor Changes

- 59118b5: `createBody` e `createBodies` lançam `BodyLimitError` (código `BODY_LIMIT_REACHED`) quando o mundo está no teto de corpos, em vez de seguir com um corpo nulo. O contrato ganha `bodyCapacity` e `memoryTotal()` para o host ler a ocupação (corpos vivos contra o teto, bytes livres do heap) sem custo por quadro.

### Patch Changes

- 1eb0e09: Uma peça de várias partes repousa reta no Jolt (T8.1). `game-physics`: `BodyDesc.keepPartContacts` (o corpo mantém os pontos de contato de cada parte, em vez de o motor juntar os das partes num remendo dos quatro melhores: uma lâmina a 11 mm do chão escondia os pontos do cabo e a pá afundava 7 mm). `game-physics-jolt`: a opção liga-se por corpo. `game-destruction-three`: o corpo de uma peça de mais de uma parte a pede. `game-test-room`: o chute das peças leves (`kickLight`) também vale com o motor. Sem motor (`own`) nada muda.

## 0.9.0

### Minor Changes

- f6e97fd: Os mortos da multidão da sala são corpos do motor (TS.7). `game-crowd-three`: o módulo da multidão faz cada cadáver do registro virar corpo pelo aplicador `services.corpses()` (R0 a R3, interesse na posição da câmera, a morte cai sobre a pilha que já existe), o corpo que foi empurrado e dormiu longe avisa a horda por `relocateCorpse`, `room.clear()` e o detach tiram os corpos do mundo, e o desenho segue o corpo pelo canal novo de instância (`CrowdInstance.rotation`, `CrowdFrame.lying`). `game-characters-three`: `createBodyBatch({ oriented: true })` e `BodyInstance.rotation` (atributo `iQ`). `game-physics`: `CorpseBodies.restoreFresh` restaura os cadáveres num mundo novo, `PhysicsServices.onCorpseSettled`, `CROWD_DYING_VELOCITY_CHANNEL` (a velocidade que o carro da TS.6 dá a quem ele mata), e os serviços criam o orçamento do 'lod' e o enchem a cada quadro quando o host não dá um. Sem motor (`own`) nada muda.

## 0.8.0

### Minor Changes

- 837d7f0: O jogador no motor (TS.9a a TS.9f): `pushCharacter` respeita o eixo y (pulo) e `CharacterDesc.gravity?` (9,81); `setCharacterShape` (três posturas, false se penetrar); `CharacterDesc.shadow?` e `characterBody` (cápsula-sombra); `readCharacterGround`; personagens no `saveState`/`restoreState`; `createWalker` no `game-player`.

## 0.7.1

### Patch Changes

- 717951a: `velocityIterations` documenta o piso: abaixo de 20 iterações o kit não garante os critérios de energia; o `KIT_WORLD` usa 32.

## 0.7.0

### Minor Changes

- 3b5f3be: Com o laço do motor, o módulo da multidão da sala cria os agentes como cápsulas cinemáticas e as portas como folhas numa dobradiça que cede, e solta tudo ao sair; o carro físico da sala atropela a multidão (`createRunOver`, o agente derrubado vai a `Crowd.knockDown`). Os dois módulos se encontram pelo canal novo `PhysicsServices.channel(name)` (`CROWD_AGENTS_CHANNEL`), em qualquer ordem. Com `hordeThread` ou sem serviços (`own`) nada muda.

## 0.6.0

### Minor Changes

- e4a9d0e: feat(physics): `SeamWorld.readAwakeBounds` lista os corpos dinâmicos acordados e os personagens (caixa e velocidade horizontal); o chão do motor (`game-destruction-three`, `engine-ground-follow.ts`) segue todo corpo que não é das peças: ladrilho que falta embaixo é feito na hora, o da frente vai ao worker, e o ladrilho que ninguém pediu há 600 atualizações e sem corpo em cima sai do mundo.

## 0.5.0

### Minor Changes

- 4afbea0: feat(host): `ModuleHost.physics` e `ModuleHost.workers`; `createPhysicsServices`/`isPhysicsServices` no game-physics; `KitWorldPhysics.services` e `physicsHostOf` no preset; opção `workers` em `createTestRoom`.

## 0.4.0

### Minor Changes

- cf37f9c: feat(physics): `createBlastQuery` (fragmentos, corpos no raio e linha de visada de uma explosão) e `createSensorVolumes` (esferas que avisam quem entra e sai).
- cefa5d9: feat(physics): `createImpactReader` (o golpe mais forte de cada corpo no quadro, sem alocação por linha de contato); feat(destruction-three): `contactHits` no renderizador liga o golpe do motor numa parte fixa a `hitPart` blunt.

## 0.3.0

### Minor Changes

- 7e40a5b: Controlador de personagem atrás do contrato (spec 008, T4.1). `game-physics` ganha `createCharacter`, `moveCharacter`, `pushCharacter`, `readCharacter`, `teleportCharacter`, `characterSupported` e `removeCharacter` (sobe degrau de 18 cm, rampa de 30 graus, empurra caixa de 30 kg, é empurrado); `game-physics-jolt` os implementa com o `CharacterVirtual` por `CharacterId`; `game-player` aceita `PlayerWorld.controller` e traz `createPhysicsController`. Sem controlador o jogador anda pela grade como antes.

  Segurar, soltar e arremessar (T4.2): `grabBody` em `game-physics` (cinemático varrido contra o que é fixo, sem atravessar parede; solta como dinâmico e varrido) e `setContinuous` no contrato.

## 0.2.0

### Minor Changes

- b0a370f: O chão que o motor põe sob as peças custa menos, sem mudar o chão nem o que as peças fazem sobre ele.

  `game-terrain`: `Terrain.heightRange(minX, maxX, minZ, maxZ)` devolve os limites exatos da altura do terreno sobre um retângulo, lidos nos vértices que ele cobre (a altura entre vértices é uma mistura dos quatro ao redor), ou `null` quando o retângulo sai do terreno.

  `game-destruction-three`: com `terrainRangeAt` (opção do renderizador e do sistema de peças), um ladrilho que o terreno prova plano é assentado como laje sem ler as 25 921 amostras; qualquer relevo sob ele, uma cratera de um vértice inclusive, faz a leitura inteira como antes. `blastGroundTiles` (padrão 0, desligado: medido, 48 ladrilhos moveram cerca de 24 ms para o quadro da explosão e não melhoraram o pior quadro) assenta, na explosão, essa quantidade de ladrilhos ao alcance dela, os mais próximos primeiro, antes de as peças que ela solta precisarem deles. O sólido sob uma cratera refeito por uma mudança do chão reaproveita os cascos que a mudança não tocou.

  `game-physics`, `game-physics-jolt`: `ShapeDesc` composto aceita `reuseHulls`; o corpo guarda os cascos convexos da forma atual e a próxima forma dele pega os que são iguais bit a bit, em vez de montá-los de novo. Guarda só os cascos da forma atual, então a memória não cresce com as mudanças.

  `game-test-room`: a sala passa o `terrainRangeAt` do terreno dela.

- 10f2df0: No modo Jolt, o chão que se deforma passa a ter as alturas do ladrilho alteradas no lugar, em vez de refazer o ladrilho todo. O chão resultante é o mesmo de um ladrilho recém-assentado.

  `game-physics`: `PhysicsWorld.updateHeights(id, region, heights)` e o tipo `HeightRegion`. Troca no lugar as alturas de um retângulo de um corpo estático de campo de alturas; devolve `false`, sem mudar nada, quando a engine não pode (não é campo de alturas, retângulo fora dele, altura fora da faixa com que o campo foi feito), e quem chama dá ao corpo uma forma nova (`setShape`).

  `game-physics-jolt`: `JoltWorld.updateHeights` sobre `HeightFieldShape::SetHeights`, com o retângulo alargado ao bloco do Jolt, as amostras acrescentadas escritas dos valores exatos (nunca relidas), a memória do wasm liberada e o broadphase avisado. O Jolt também requantiza os blocos à esquerda e acima dos escritos (até 4,4e-5 m por escrita, 1,8 mm em 50): quem escreve o mesmo campo várias vezes refaz a forma de vez em quando.

  `game-destruction-three`: o ladrilho marcado por `groundChanged` lê de novo só as amostras da região avisada (mais 25 cm), não toca no motor se nada ali mudou, escreve no campo só o retângulo que mudou (até metade do campo, quatro vezes seguidas; depois a forma é refeita dos valores exatos) e refaz o sólido sob o campo só quando as alturas mudaram.

- 51c7f3d: O trabalho que uma explosão deixa (grupos soltos a cortar em peças, fragmentos a soltar, entulho a acordar) pode correr num orçamento de quadro em **unidades de trabalho**, nunca em tempo (spec 008, T3.8aa). Desligado por padrão: sem a opção nada muda.

  `game-physics`: `WorkBudget` (o árbitro: `budgetMs` × `unitsPerMs` / `tier` unidades por quadro, padrões 4 ms, 100 e 1, e `maxWaitFrames` 12, decisão do dono em 2026-11-16), `WorkQueue` (trabalho guardado como dado, por prioridade e chave estável, ao menos um por quadro, o que esperou o teto sai de qualquer jeito; salva e carrega) e `WORK_KINDS` (a ordem fixa em que as filas tiram do orçamento). `WakeQueue.release` aceita `limit`.

  `game-destruction-three`: `RendererOptions.workBudget` (`ExplosionWorkOptions`: as opções do `WorkBudget` mais `costs`, padrões em `WORK_UNIT_DEFAULTS`). Os eventos aplicam no próprio quadro (clarão, poeira, trincas); cada grupo solto espera numa fila, o mais perto do `focus` primeiro, desenhado e sólido no objeto até a vez dele; fragmentos e a fila de despertar tiram do mesmo orçamento. `splitWorkUnits` estima o custo de um corte pelo tamanho do trabalho, sem contar caixas já ajustadas.

  `game-test-room`: `debris.workBudget` (o jogador é a câmera); a página da sala lê `?workBudget=4`.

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

- b37d94f: Spec 010, fases 1 e 3: passo fixo único e filas no prazo do quadro.

  - `game-physics`: `PhysicsLoop.stepFixed(steps)` roda passos inteiros vindos do agendador (`step(dt)` continua, com o próprio acumulador). **Quebra para quem implementa `PhysicsWorld`:** o membro `readActiveBodies(out)` passa a ser obrigatório (devolve só os corpos acordados).
  - `game-physics-jolt`: implementa `readActiveBodies`.
  - `game-render-three`: `createStaticBatchQueue` e a opção `queue` dos lotes estáticos, para o orçamento do quadro drenar a junção dos lotes.
  - `game-fluids-three`: `FilmManager.deferredQueue()`, a fila do filme de líquido no prazo do quadro; o tempo devido de um grid que sai é esquecido junto com ele.
  - `game-crowd`: o campo de fluxo passa a andar em células por passo (`cellsPerStep`) por padrão, não pelo relógio; `flow.ms` vale 0. Mesmo resultado em toda máquina.
  - `game-destruction-three`: `DestructionRenderer` ganha `interpolate`, `present`, `restoreStepPose`, `markMoved` e `deferredQueues` (desenho interpolado entre passos e filas registradas no orçamento); uma peça segurada pelo host (empurrar, carregar) é lida mesmo com o motor a dando como dormindo.
  - `game-test-room`: opção `frameTargetMs` (prazo do quadro); a pose do passo volta antes da fase `input`, para empurrar e carregar escreverem na pose do passo, não no desenho misturado do quadro anterior.
  - `game-destruction`: uma operação que lança exceção não passa estrutura e `detach` pela metade para a seguinte.

- ca2dac7: Amortecimento de rolamento por material: além da resistência ao rolamento (C_rr), cada material da peça (`surfaceOf`: vidro e aço 0,02/s, madeira 0,4/s, borracha 0,3/s, tecido 1/s) e cada chão (`TerrainMaterial.rollingDamping`: concreto 0,3/s, cerâmica 0,1/s, grama 1,5/s, areia 2/s, lama 3/s) tiram uma parte do giro por segundo, e os dois se somam: a garrafa rola mais no piso liso, a tora para logo na grama. Cerâmica e madeira de piso passam a ter C_rr 0,008 e 0,01 (antes o 0,015 padrão). Contrato: `Rolling.damping` e `Material.rollingDamping`; o adaptador Jolt aplica os dois em todo corpo com `rolling` (`rollingImpulse`), e o `saveState` guarda o amortecimento. Terreno: `rollingDampingAt`. Renderizador: `terrainRollingDampingAt` (a sala de teste liga ao terreno). Em rampa a peça continua rolando, e um impulso a acorda e ela volta a rolar. Medição na sala: `examples/test-room/rolling-test.mjs`.
