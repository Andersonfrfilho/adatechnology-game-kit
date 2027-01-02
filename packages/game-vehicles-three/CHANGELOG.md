# @adatechnology/game-vehicles-three

## 0.21.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-vehicles@0.15.2
  - @adatechnology/game-audio@0.16.13
  - @adatechnology/game-player@0.20.2
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-shapes@0.7.2
  - @adatechnology/game-vehicles-driving@0.5.2
  - @adatechnology/game-vehicles-proving@0.4.28

## 0.21.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-audio@0.16.12
  - @adatechnology/game-player@0.20.1
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-shapes@0.7.1
  - @adatechnology/game-vehicles@0.15.1
  - @adatechnology/game-vehicles-driving@0.5.1
  - @adatechnology/game-vehicles-proving@0.4.27

## 0.21.0

### Minor Changes

- 626e134: Aviões e helicópteros da frota voam em cena. O `game-vehicles-driving` ganha `createFlightPath` e `createFlyBy` (sem three.js): caminho por pontos de passagem em curva suave, perfil de velocidade (avião mantém a velocidade; helicóptero acelera, freia até pairar e sai), atitude que decorre dele (avião inclina nas curvas e arfa na subida; helicóptero inclina o nariz ao acelerar e rola nas curvas; pairado, oscila de leve), tudo determinístico por semente, entrando e saindo fora da cena. O `game-vehicles-three` ganha `createAircraftFlight`: aplica a pose ao grupo do veículo com interpolação entre passos fixos, gira rotores e hélices (`context.spin`) pela velocidade de voo usando o `kit.tick`, e ao sair esconde a aeronave (para `restart`) ou a libera (`discardObject3D`). A aeronave em voo não tem pegada de navegação nem é peça parada. O `game-vehicles` ganha `kit.spinners(c)`, a lista tipada das peças que o `tick` gira por conta própria (rotores, hélices; sem rodas nem ganchos). A inclinação sai da guinada suavizada ao longo do caminho (filtro de caixa duplo por `v·0,75 s`), então não pula entre passos; o avião atravessa em linha reta e só balança o que a inclinação máxima permite.

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [e2d3525]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [d6823d7]
- Updated dependencies [ac0e219]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [6d18fe4]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [22f8efd]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
- Updated dependencies [626e134]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-render-three@0.8.0
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-player@0.20.0
  - @adatechnology/game-vehicles-driving@0.5.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-vehicles@0.15.0
  - @adatechnology/game-physics@0.14.0
  - @adatechnology/game-audio@0.16.11
  - @adatechnology/game-vehicles-fleet@18.0.0
  - @adatechnology/game-vehicles-proving@0.4.26

## 0.20.2

### Patch Changes

- Updated dependencies [cf70d61]
- Updated dependencies [27b8380]
- Updated dependencies [2eea6a3]
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-vehicles@0.14.7
  - @adatechnology/game-shapes-three@0.6.1

## 0.20.1

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-player@0.19.2
  - @adatechnology/game-render-three@0.7.3
  - @adatechnology/game-shapes@0.5.18
  - @adatechnology/game-vehicles@0.14.6
  - @adatechnology/game-vehicles-driving@0.4.11
  - @adatechnology/game-vehicles-proving@0.4.25

## 0.20.0

### Minor Changes

- 647e6ad: Parked vehicles collide: `attachStreet` stands each parked vehicle in the world as the destructible of its model (`standVehicle`, also exported for loose vehicles), so shots, blasts and debris stop on it, and `StreetPack.footprints` tells the ground each takes for a walk grid. `createVehiclesThree` exports `primaryPaint`.

## 0.19.6

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-player@0.19.1
  - @adatechnology/game-render-three@0.7.2
  - @adatechnology/game-shapes@0.5.17
  - @adatechnology/game-vehicles@0.14.5
  - @adatechnology/game-vehicles-driving@0.4.10
  - @adatechnology/game-vehicles-proving@0.4.24

## 0.19.5

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [995c13a]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-player@0.19.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-render-three@0.7.1
  - @adatechnology/game-shapes@0.5.16
  - @adatechnology/game-vehicles@0.14.4
  - @adatechnology/game-vehicles-driving@0.4.9
  - @adatechnology/game-vehicles-proving@0.4.23

## 0.19.4

### Patch Changes

- 9f6c698: Corrige a regressão do #779: as caixas substitutas (camada `vehicleProxy`) passam a morar no motor, e todo corpo dinâmico da camada `vehicle` as ganha, venha de `createBody` ou de `createVehicle`. Antes só os carros do `createPhysicalCar` tinham caixas, e o destroço atravessava os veículos do `game-vehicles-proving`. Contrato novo: `StandInBox`, `PhysicsWorld.setStandIns` (as caixas do host, no lugar da caixa em volta do casco) e `standInOf` (o corpo das caixas); `createProxyFollower` só entrega as caixas do veículo. O corpo das caixas nasce com o casco: cada casco custa um corpo a mais no motor, que conta em `maxBodies` (N carros precisam de 2N corpos) e ocupa nós da broadphase (com 200 carros, uma página de 32 KB do alocador de nós do Jolt); o limite de corpos aparece na chamada que fez o casco. As caixas acompanham `restoreState`, um casco acordado posto longe e a forma nova do casco (nova massa; sem caixas nomeadas, um corpo novo com a nova caixa em volta, que herda os pares ignorados). `readAwakeBounds` não lista as caixas. `sleepEarly` olha só os corpos acordados (lascas dormindo não custam nada por passo). `EngineStatics.has`/`covers` não contam as caixas como peça desenhada, e uma peça que muda de tipo ganha corpo novo na camada certa.
- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0
  - @adatechnology/game-player@0.18.1
  - @adatechnology/game-vehicles-driving@0.4.8
  - @adatechnology/game-vehicles-proving@0.4.22

## 0.19.3

### Patch Changes

- Updated dependencies [87cf302]
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [ed40222]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [c7b8a98]
- Updated dependencies [f9b37c3]
- Updated dependencies [851e2d1]
- Updated dependencies [99fe9e1]
- Updated dependencies [a485465]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-player@0.18.0
  - @adatechnology/game-vehicles@0.14.2
  - @adatechnology/game-shapes@0.5.15
  - @adatechnology/game-vehicles-driving@0.4.7
  - @adatechnology/game-vehicles-proving@0.4.21

## 0.19.2

### Patch Changes

- 017cda7: Veículos: o casco de colisão que um amassado cria numa célula nova ganha lugar num composto novo do chassi; antes ficava sem colisão.
- Updated dependencies [017cda7]
  - @adatechnology/game-vehicles@0.14.1
  - @adatechnology/game-vehicles-fleet@17.0.1

## 0.19.1

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0

## 0.19.0

### Minor Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-vehicles@0.14.0
  - @adatechnology/game-player@0.17.3
  - @adatechnology/game-vehicles-driving@0.4.6
  - @adatechnology/game-vehicles-fleet@17.0.0
  - @adatechnology/game-vehicles-proving@0.4.20
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-render-three@0.5.14
  - @adatechnology/game-shapes@0.5.14

## 0.18.2

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-vehicles@0.13.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-player@0.17.2
  - @adatechnology/game-render-three@0.5.13
  - @adatechnology/game-shapes@0.5.13
  - @adatechnology/game-vehicles-driving@0.4.5
  - @adatechnology/game-vehicles-fleet@16.0.0
  - @adatechnology/game-vehicles-proving@0.4.19

## 0.18.1

### Patch Changes

- 6f3726b: Explodir o carro não refaz mais a forma das peças que só se mexeram. Uma peça de veículo cujas malhas mudaram todas de pose do mesmo jeito (a carroceria balançada pela explosão, a roda na mola, o para-choque solto) devolve os mesmos triângulos com o lugar onde estão agora (`DrawnCollider.mesh.frame`). O mundo da destruição passa isso adiante sem andar vértice por vértice (`HostedMesh.frame`). O motor só move o corpo estático (`setPose`), em vez de montar outra forma de malha (`Shape.Create`). Uma peça amassada, que se separou ou cujo carro monta cascos continua sendo refeita.
- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-player@0.17.1
  - @adatechnology/game-render-three@0.5.12
  - @adatechnology/game-shapes@0.5.12
  - @adatechnology/game-vehicles@0.12.1
  - @adatechnology/game-vehicles-driving@0.4.4
  - @adatechnology/game-vehicles-proving@0.4.18

## 0.18.0

### Minor Changes

- fd5d541: Cascos de colisão estáveis a mudanças locais: cada peça do veículo é dividida sozinha até nenhum casco flutuar mais que o nível do modelo (`hullLevel`, `fleetHullLevelOf`, `DivisionLimits.level`), então mudar uma peça muda só os cascos dela (antes a divisão seguia uma ordem global até o teto da classe e redistribuía os cortes pelo carro inteiro). O corte fica entre o eixo cujas metades somam a menor caixa e o maior lado, o que deixar as metades flutuando menos (`cutsOf`), e a área flutuante é amostrada com passos proporcionais à aresta (25 cm até arestas de 1,5 m, no máximo 6 passos por aresta). `planDivision` passa a receber `{ maxHulls, level }` no lugar do número de cascos.

### Patch Changes

- Updated dependencies [fd5d541]
  - @adatechnology/game-vehicles@0.12.0
  - @adatechnology/game-vehicles-fleet@15.0.0

## 0.17.4

### Patch Changes

- 631649a: O jogador entra no carro na sala: cada item da área de veículos traz o banco do motorista (ou do piloto, em aviões e helicópteros) e `room.sit` senta nele. O quadril de um banco desenhado num grupo vai para o quadro do veículo pelas matrizes locais, e não depende mais de quem atualizou as matrizes antes da primeira leitura de `seats`.
- Updated dependencies [631649a]
  - @adatechnology/game-vehicles@0.11.5

## 0.17.3

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-player@0.17.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-render-three@0.5.11
  - @adatechnology/game-shapes@0.5.11
  - @adatechnology/game-vehicles@0.11.4
  - @adatechnology/game-vehicles-driving@0.4.3
  - @adatechnology/game-vehicles-proving@0.4.17

## 0.17.2

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-player@0.16.2
  - @adatechnology/game-render-three@0.5.10
  - @adatechnology/game-shapes@0.5.10
  - @adatechnology/game-vehicles@0.11.2
  - @adatechnology/game-vehicles-driving@0.4.2
  - @adatechnology/game-vehicles-proving@0.4.16

## 0.17.1

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-player@0.16.1
  - @adatechnology/game-render-three@0.5.9
  - @adatechnology/game-shapes@0.5.9
  - @adatechnology/game-vehicles@0.11.1
  - @adatechnology/game-vehicles-driving@0.4.1
  - @adatechnology/game-vehicles-proving@0.4.15

## 0.17.0

### Minor Changes

- 9405144: A mão do motorista vai ao comando antes de ele responder. `createDrivingHands().work(mão, comando, segurado?, lugar?)` (`game-player`) leva a mão do
  aro ao comando, `update` devolve o comando alcançado no passo, toques seguidos esperam a vez e a mão fica no mesmo lugar para clicar de novo.
  `controlPlaceOf`, `controlGrip` e `controlHand` (`game-vehicles-three`) dizem onde fica cada comando nos 69 veículos: buzina no volante, as duas
  alavancas e o painel. Rádio de comunicação nas viaturas (`game-vehicles-driving`): comando `comm`, tecla segurada `talk`, estado `comm`, evento
  `transmit`, opção `commRadio` e recusa `no_comm_radio`; sons `comm_key` e `comm_squelch` (`game-audio`).

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-player@0.16.0
  - @adatechnology/game-vehicles-driving@0.4.0
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-vehicles@0.11.0
  - @adatechnology/game-vehicles-proving@0.4.14
  - @adatechnology/game-render-three@0.5.8
  - @adatechnology/game-shapes@0.5.8
  - @adatechnology/game-vehicles-fleet@14.0.0

## 0.16.1

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-player@0.15.1
  - @adatechnology/game-render-three@0.5.7
  - @adatechnology/game-shapes@0.5.7
  - @adatechnology/game-vehicles@0.10.1
  - @adatechnology/game-vehicles-driving@0.3.13
  - @adatechnology/game-vehicles-proving@0.4.13

## 0.16.0

### Minor Changes

- e413bdc: A fumaça do motor não atravessa mais o capô fechado. O cofre do motor é um espaço fechado para os efeitos do host, como a cabine: `bayEnclosure`,
  `trackBayEnclosure`, `bayBoxOf` e `BAY_LEAK` (`game-vehicles`) e a declaração `<id>/bay` em `game-vehicles-three` (`cabin-smoke`). Com o capô fechado a
  fumaça e o vapor nascem embaixo da tampa (`underLid`, `UNDER_LID`) e saem pelas frestas de verdade: a grade de ventilação junto ao para-brisa, as
  frestas dos para-lamas e a grade da frente. Com o capô aberto ou arrancado, sobem direto. A causa era a fonte nascer acima da chapa do capô.
- e413bdc: O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
  contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
  `game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
  que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
  `HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
  arena, levanta onde nada o impede.

### Patch Changes

- e413bdc: Carro parado custa zero e o carro queimado apaga. `game-vehicles`: `engineRunning` no contexto do veículo (o escapamento só solta fumaça com o motor
  ligado; `createVehicleDestructible` estaciona o veículo, quem dirige liga); o estado mecânico, a lista de eventos e a lista de malhas do raio são
  guardados e só refeitos quando uma peça muda; o laço do quadro anda só pelo que queima, vaza ou desgasta. Emissor com tempo de queima
  (`EmitterOptions.burns`, `VehicleEmitter.left`, `SHELL_FIRE`, `burnShare`): o fogo da carcaça queimada baixa e apaga em minutos (cabine 150 s, motor
  180 s), a fumaça some aos 300 s e a carcaça fria não emite mais nada. `game-vehicles-three`: a fumaça da cabine e a cobertura de chuva só refazem a conta
  quando o carro se move ou uma peça muda; o carro físico parado não refaz as matrizes. O raio curto lê só os triângulos do próprio trecho (`tri-index`).
- Updated dependencies [e413bdc]
- Updated dependencies [e413bdc]
- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-vehicles@0.10.0
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-player@0.15.0
  - @adatechnology/game-shapes-three@0.5.1
  - @adatechnology/game-vehicles-fleet@13.0.0
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-render-three@0.5.6
  - @adatechnology/game-shapes@0.5.6
  - @adatechnology/game-vehicles-driving@0.3.12
  - @adatechnology/game-vehicles-proving@0.4.12

## 0.15.1

### Patch Changes

- 9a185c8: Os colisores do carro não se refazem a cada chamada por mudanças que não conseguem representar: a pose de uma peça (o capô que, aberto pela explosão, se aproxima do batente sem nunca chegar, 1e-14 por quadro) é comparada com tolerância de 1e-4, e o vértice de uma lâmpada derretendo só conta depois de andar 1 mm desde a última vez. O movimento lento se soma e é tomado. A comparação dos vértices não aloca mais por chamada.
- 3ff15c5: O cenário `vehicles_melt` queima os 30 s em quatro partes, devolvendo o laço de eventos entre elas (os mesmos quadros de 1/30 s): a página não congela e o worker de teste responde ao vitest.
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [9a185c8]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-physics@0.11.2
  - @adatechnology/game-vehicles@0.9.1
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-render-three@0.5.5
  - @adatechnology/game-shapes@0.5.5
  - @adatechnology/game-vehicles-driving@0.3.11
  - @adatechnology/game-vehicles-proving@0.4.11

## 0.15.0

### Minor Changes

- 991b2e8: O vidro de um carro pede o efeito pelo tipo de vidro. `game-vfx` ganha `vehicle_glass_chip` (laminado: pó e grãos no ponto do tiro) e `vehicle_glass_shatter` (temperado: brilhos e pó, os grãos são do veículo). O módulo de veículos deixa de pedir `glass_burst` (a vitrine, 75 cacos de 5 a 18 cm) para todo `hole` e `fracture` de vidro e pede um efeito por vidro (`glassEffectsOf`); `VehicleEffectIds` ganha `glassChip` e o padrão de `glass` passa a ser `vehicle_glass_shatter`. **Quem monta `VehicleEffectIds` à mão precisa passar `glassChip`** (campo obrigatório novo). O que é vidro vem do modelo de peças (`paneIdsOf`), não do nome: `glassEffectsOf` e `isGlassEvent` recebem o conjunto de vidros do veículo.

### Patch Changes

- 991b2e8: O interior de um veículo responde ao tiro como o que é. Os construtores do interior marcam as malhas (`userData.cabin`, `cabin-part.ts`) e o modelo de peças ganha `seats` (papel `seat`, material `fabric`) e `dashboard` (papel `trim`, `plastic`: painel, volante, manche e console), com as etiquetas `cabin`. Antes o banco não era peça: num carro o tiro passava sem evento e num ônibus respondia como a lateral de aço. A bala atravessa o banco perdendo pouco (resistência do `fabric`), sem faísca; o módulo de veículos não pede faísca nem som de chapa para peça de cabine (`cabinIdsOf`). A tela e os mostradores do painel deixam de ser contados como lâmpada da carroceria (`strayLampsOf`). `PartRole` ganha `seat` e `trim`; quem valida materiais das peças precisa aceitar `fabric`. Exporta `CABIN_PARTS`, `cabinPartOf` e `isCabinPartId`.
- Updated dependencies [991b2e8]
- Updated dependencies [991b2e8]
- Updated dependencies [991b2e8]
  - @adatechnology/game-vehicles@0.9.0
  - @adatechnology/game-vehicles-fleet@12.0.0

## 0.14.11

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-render-three@0.5.4
  - @adatechnology/game-shapes@0.5.4
  - @adatechnology/game-vehicles@0.8.10
  - @adatechnology/game-vehicles-driving@0.3.10
  - @adatechnology/game-vehicles-proving@0.4.10

## 0.14.10

### Patch Changes

- cada4e2: Frestas como as montadoras desenham: as linhas das portas, da tampa traseira, do capô e da portinhola de combustível são fios finos (2 mm) sobre a lataria, um pouco mais escuros que a pintura (`userData.gap`, fora dos cascos de colisão); o capô ganha a fresta na carroceria e um vão menor (`gap` em `makeHood`). Os vidros laterais têm borracha fina (fixos) e canaleta (portas) pelo raio por vidro (`seal` em `sideWindows`). O canal da divisão do vidro da porta só cobre a altura dos vidros (`divisionSpan`); o acabamento sob o para-brisa termina com a faixa preta do vidro sem degrau sobre os para-lamas; `fuelDoor` no `FleetCarSpec` desenha a portinhola.
- Updated dependencies [cada4e2]
  - @adatechnology/game-vehicles@0.8.9
  - @adatechnology/game-vehicles-fleet@11.0.3

## 0.14.9

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-render-three@0.5.3
  - @adatechnology/game-shapes@0.5.3
  - @adatechnology/game-vehicles@0.8.8
  - @adatechnology/game-vehicles-driving@0.3.9
  - @adatechnology/game-vehicles-proving@0.4.9

## 0.14.8

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-render-three@0.5.2
  - @adatechnology/game-shapes@0.5.2
  - @adatechnology/game-vehicles@0.8.7
  - @adatechnology/game-vehicles-driving@0.3.8
  - @adatechnology/game-vehicles-proving@0.4.8

## 0.14.7

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-render-three@0.5.1
  - @adatechnology/game-shapes@0.5.1
  - @adatechnology/game-vehicles@0.8.6
  - @adatechnology/game-vehicles-driving@0.3.7
  - @adatechnology/game-vehicles-proving@0.4.7

## 0.14.6

### Patch Changes

- 5f30cbd: Vão da porta aberta sem sobras: a linha da porta é desenhada na borda onde ela abre (`seamOnDoorEdge`) e some com a porta aberta; a pele da porta para onde a lateral dobra para baixo do carro (a soleira fica na carroceria); o vidro fixo pequeno atrás da porta fica; o forro do teto segue um teto que desce até o vidro de trás, numa peça só, e não é casco de colisão (`userData.liner`).

  Terceira rodada: a faixa do vão segue o arco da roda em vez de cruzar o pneu; a linha da porta é um fio contínuo sobre a lataria (`userData.doorSeam`, fora dos cascos); o canal do vidro da porta (`userData.doorChannel`) some com a porta aberta; o painel de dentro da porta é o plano reto atrás do forro da cabine (`flat` em `doorShell`, `DOOR_SHELL_MIN_DEPTH`) e a casca fecha só a chapa, não os frisos.

- Updated dependencies [5f30cbd]
  - @adatechnology/game-vehicles@0.8.5
  - @adatechnology/game-vehicles-fleet@11.0.2

## 0.14.5

### Patch Changes

- Updated dependencies [03afe1d]
- Updated dependencies [58ea189]
  - @adatechnology/game-physics@0.11.0
  - @adatechnology/game-vehicles@0.8.3
  - @adatechnology/game-vehicles-driving@0.3.6
  - @adatechnology/game-vehicles-proving@0.4.6

## 0.14.4

### Patch Changes

- e03ca46: Os veículos da sala repousam no chão no motor Jolt: helicópteros e aviões não tombam mais sobre a cauda, ônibus não empinam e os blindados não afundam.

  - O centro de massa e os momentos do chassi passam a ser calculados no quadro do corpo (`partsInFrame`): as peças do modelo estão no espaço do desenho, que é girado
    um quarto de volta dentro da raiz, e o centro de massa caía de lado. A caixa do atropelamento (`runOverHalfOf`) usava os mesmos eixos trocados.
  - Um cilindro por pneu desenhado (`tyreBoxesOf`), não um em volta da peça: o pneu de um eixo inteiro do ônibus e os seis pneus de um lado do 6x6 viravam um disco de
    1,2 a 2,3 m de raio que enterrava no chão. O raio é a metade da altura do pneu, medida pelos vértices.
  - O chassi sintético (veículo sem zona de assoalho, como helicópteros e aviões) carrega o peso sobre o que o veículo pisa (`massCentre`, medido por `supportSpanOf`:
    esquis, trem de pouso, rodas), não no meio do comprimento inteiro com a cauda.
  - O corpo nasce sobre o apoio: um pneu desenhado abaixo da origem da raiz não começa dentro do chão (não é cuspido nem amassa o carro no primeiro passo).

- Updated dependencies [e03ca46]
  - @adatechnology/game-vehicles@0.8.2

## 0.14.3

### Patch Changes

- Updated dependencies [1435810]
- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-shapes@0.5.0
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-vehicles@0.8.1
  - @adatechnology/game-vehicles-driving@0.3.5
  - @adatechnology/game-vehicles-proving@0.4.5

## 0.14.2

### Patch Changes

- 568ed1a: Os obstáculos que um módulo põe na sala ganham corpo no motor (T8.1). `game-contracts`: `ModuleHost.addBlocker(blocked, solids?)` aceita as caixas do mesmo obstáculo (`HostSolid`, `footprintSolid`). `game-destruction-three`: `DestructionRenderer.setHostSolids` põe caixas fixas de um módulo no motor. `game-test-room`: com motor, o corpo segura o jogador no lugar do veto, e o corpo de um veículo também o barra (o veto do motor pergunta à camada `vehicle`) (tiro, destroço, carro e explosão passam a encontrá-lo); o poste da torneira também é corpo. `game-floorplan-three`: paredes, portas fechadas, muros do lote e móveis da casa. `game-weather-three` e `game-vehicles-three`: o carro do banco de luzes e o da pista. Sem motor (`own`) o veto continua.
- Updated dependencies [568ed1a]
  - @adatechnology/game-contracts@0.43.1

## 0.14.1

### Patch Changes

- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
  - @adatechnology/game-physics@0.10.0
  - @adatechnology/game-vehicles-driving@0.3.4
  - @adatechnology/game-vehicles-proving@0.4.4

## 0.14.0

### Minor Changes

- f6e97fd: Os mortos da multidão da sala são corpos do motor (TS.7). `game-crowd-three`: o módulo da multidão faz cada cadáver do registro virar corpo pelo aplicador `services.corpses()` (R0 a R3, interesse na posição da câmera, a morte cai sobre a pilha que já existe), o corpo que foi empurrado e dormiu longe avisa a horda por `relocateCorpse`, `room.clear()` e o detach tiram os corpos do mundo, e o desenho segue o corpo pelo canal novo de instância (`CrowdInstance.rotation`, `CrowdFrame.lying`). `game-characters-three`: `createBodyBatch({ oriented: true })` e `BodyInstance.rotation` (atributo `iQ`). `game-physics`: `CorpseBodies.restoreFresh` restaura os cadáveres num mundo novo, `PhysicsServices.onCorpseSettled`, `CROWD_DYING_VELOCITY_CHANNEL` (a velocidade que o carro da TS.6 dá a quem ele mata), e os serviços criam o orçamento do 'lod' e o enchem a cada quadro quando o host não dá um. Sem motor (`own`) nada muda.

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0
  - @adatechnology/game-vehicles-driving@0.3.3
  - @adatechnology/game-vehicles-proving@0.4.3

## 0.13.1

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0
  - @adatechnology/game-vehicles-driving@0.3.2
  - @adatechnology/game-vehicles-proving@0.4.2

## 0.13.0

### Minor Changes

- 3b5f3be: Com o laço do motor, o módulo da multidão da sala cria os agentes como cápsulas cinemáticas e as portas como folhas numa dobradiça que cede, e solta tudo ao sair; o carro físico da sala atropela a multidão (`createRunOver`, o agente derrubado vai a `Crowd.knockDown`). Os dois módulos se encontram pelo canal novo `PhysicsServices.channel(name)` (`CROWD_AGENTS_CHANNEL`), em qualquer ordem. Com `hordeThread` ou sem serviços (`own`) nada muda.

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0
  - @adatechnology/game-vehicles-driving@0.3.1
  - @adatechnology/game-vehicles-proving@0.4.1

## 0.12.1

### Patch Changes

- Updated dependencies [5aa401f]
  - @adatechnology/game-vehicles-driving@0.3.0
  - @adatechnology/game-vehicles-proving@0.4.0
  - @adatechnology/game-vehicles-fleet@11.0.0

## 0.12.0

### Minor Changes

- 1328766: O teto de cascos por grupo da frota (`fleetHullCeilingOf`) mora no conteúdo; o adaptador o recebe por `fleet.hullCeilingOf`.
- 8652b78: feat(vehicles-three): com `host.physics` (laço do motor) o carro da sala é um corpo do mundo do laço: cascos método B pelo plano do `host.workers`, peças de batida por `createCrashParts`, tudo liberado no detach e na remoção; `CrashPartsOptions.world` passa a `SeamWorld`; no `own` nada muda.

### Patch Changes

- Updated dependencies [e4a9d0e]
- Updated dependencies [1328766]
  - @adatechnology/game-physics@0.6.0
  - @adatechnology/game-vehicles-fleet@10.1.0
  - @adatechnology/game-vehicles-driving@0.2.31
  - @adatechnology/game-vehicles-proving@0.3.2

## 0.11.1

### Patch Changes

- 155b35a: refactor(vehicles): o kernel do plano de cascos (`hullPlanKind`, `planHulls`, `hullOf`, `convexFaces`...) mora em `game-vehicles` (subcaminho `./worker-kinds`); `game-vehicles-three` reexporta, e o preset deixa de depender de `game-vehicles-three`, sem ciclo de pacotes.
- Updated dependencies [4afbea0]
- Updated dependencies [155b35a]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0
  - @adatechnology/game-vehicles@0.8.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-render-three@0.4.7
  - @adatechnology/game-shapes@0.4.7
  - @adatechnology/game-vehicles-driving@0.2.30
  - @adatechnology/game-vehicles-fleet@10.0.0
  - @adatechnology/game-vehicles-proving@0.3.1

## 0.11.0

### Minor Changes

- 9412886: feat(vehicles): the hulls of a model are made once (`createHullPlanCache`, `planCache`), the first division runs in the worker coordinator as the `vehicles.hull-plan` kind (`@adatechnology/game-vehicles-three/worker-kinds`, `workers` option, `isHullPending()`), and the second car of a model is given its hulls in under 2 ms. `WORKER_KIND_ID.VEHICLE_HULL_PLAN` in the contracts.

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
- Updated dependencies [d75f761]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0
  - @adatechnology/game-vehicles-fleet@9.0.0
  - @adatechnology/game-vehicles-proving@0.3.0
  - @adatechnology/game-vehicles-driving@0.2.29
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-render-three@0.4.6
  - @adatechnology/game-shapes@0.4.6
  - @adatechnology/game-vehicles@0.7.2

## 0.10.1

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-render-three@0.4.5
  - @adatechnology/game-shapes@0.4.5
  - @adatechnology/game-vehicles@0.7.1
  - @adatechnology/game-vehicles-driving@0.2.28
  - @adatechnology/game-vehicles-proving@0.2.5

## 0.10.0

### Minor Changes

- b3670e1: A chuva não passa por nada que tenha teto. Além das casas, agora alimentam o `RainCover` do host: os carros, ônibus e caminhões (`createVehicleRainCover` em `game-vehicles`, a cabine do `cabinEnclosure` mais o teto e as janelas que sobraram; caçamba aberta, moto, barco, avião, helicóptero e trator ficam descobertos; teto arrancado, para-brisa quebrado ou furo de 30 cm ou mais deixam a chuva entrar; o carro em movimento só gira o retângulo e a versão só sobe a cada 1 m ou 5 graus, `createVehicleRainCovers` em `game-vehicles-three` liga isso ao host), os prédios, torres de vigia, contêineres e barracas do `game-urban` (`builder.covers`, fora de `scene()`, então nada do que é desenhado muda; a área de teste e o distrito de referência alimentam o host) e, nas casas, a edícula, a sauna, a casinha de cachorro e o banheiro externo do lote (`createItemRainCover`). O `game-contracts` ganha `createFootprintRainCover` (retângulos girados que se movem) e `createFixedFootprintRainCover` (retângulos fixos respondidos por uma grade). Copas de árvore não seguram a chuva.

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-vehicles@0.7.0
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-render-three@0.4.4
  - @adatechnology/game-shapes@0.4.4
  - @adatechnology/game-vehicles-driving@0.2.27
  - @adatechnology/game-vehicles-fleet@8.0.0
  - @adatechnology/game-vehicles-proving@0.2.4

## 0.9.13

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-render-three@0.4.3
  - @adatechnology/game-shapes@0.4.3
  - @adatechnology/game-vehicles@0.6.21
  - @adatechnology/game-vehicles-driving@0.2.26
  - @adatechnology/game-vehicles-proving@0.2.3

## 0.9.12

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-render-three@0.4.2
  - @adatechnology/game-shapes@0.4.2
  - @adatechnology/game-vehicles@0.6.20
  - @adatechnology/game-vehicles-driving@0.2.25
  - @adatechnology/game-vehicles-proving@0.2.2

## 0.9.11

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-vehicles@0.6.19
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-render-three@0.4.1
  - @adatechnology/game-shapes@0.4.1
  - @adatechnology/game-vehicles-driving@0.2.24
  - @adatechnology/game-vehicles-proving@0.2.1

## 0.9.10

### Patch Changes

- feaa02e: A box collider of a vehicle piece is kept only where `fitOrientedBoxes` (game-shapes) holds the drawing in one box, not only where each box corner has a vertex: a piece made of separate solids (a ladder frame of loose rails, a block with a loose detail) can touch all eight corners and be mostly air, and is now held by its triangles.
- 727bd90: Tiro no carro sem lag. Depois do #379, o carro atingido que ficava 1,5 s quieto desmanchava todos os lotes para refazer com as peças amassadas: por vários quadros ele desenhava cada peça sozinha (~590 chamadas) e juntava 320 mil vértices de novo, com quadros de até 63 ms. Agora os lotes das peças paradas ficam como estão e só as peças que saíram entram num lote novo, delas. Numa rajada de 30 tiros de AK no sedã visto de longe, a pior atualização do LOD caiu de ~90 ms para 8 a 15 ms, sem o pico de chamadas.
- 266dc20: `createVehicleLamps.dispose` libera também a cópia do material de uma lâmpada que o tiro apagou (antes o retorno antecipado a deixava na GPU).
- e9f2812: A área de veículos libera o LOD do veículo que saiu da cena antes de esquecê-lo. Desde a fila única `vehicles.lod-batch` (spec 010), os lotes do LOD ficavam nessa fila e seguravam o veículo inteiro: cada ciclo da sala deixava ~84 MB no heap (`leak.mjs`: explosões, vidro, áreas e tiros vermelhos na rodada diária desde 20/11).
- 08c5801: Menos chamadas de desenho nos piores quadros da explosão da casa, sem mudar o que aparece na tela.

  - `createStaticBatcher` ganhou `shadowOnly`: as malhas continuam desenhadas sozinhas para a câmera e deixam de projetar sombra enquanto estão no lote; cada lote (só posições, um por lado que o passe de profundidade desenha) entra só no mapa de sombra. Malha com sombra que depende do material (recorte por mapa, planos de corte, deslocamento, material de profundidade próprio) continua projetando a própria. A malha que muda volta a projetar a própria sombra, do formato novo, no quadro em que muda. `maxVertices` divide um grupo grande em lotes menores, para cada um caber num quadro do orçamento.
  - Casa (`game-floorplan-three`): as peças paradas projetam a sombra de poucos lotes só de sombra (`createHouseShadowBatches`, ligado por padrão em `house.update`; `shadowBatches: false` desliga, e `?shadowBatches=0` na sala compara). Na sala, a sombra da estrutura caiu de 231 para 16 chamadas por quadro. Quando um quarto das peças volta a projetar sozinha (explosão, corte de andar), os lotes são refeitos do que ficou de pé depois de 2 s sem mudança.
  - Veículo atingido (`game-vehicles-three`): as peças paradas entram em lote logo no golpe, em pedaços de até 16k vértices, e só as que mudam saem; as que saíram voltam a um lote novo, no formato amassado, depois de 1,5 s sem mudança. Antes, o carro esperava 1,5 s desenhando peça por peça (~620 chamadas por quadro, com sombra) e depois juntava tudo de uma vez (16 a 22 ms num quadro). No sedã a 60 quadros por segundo: de 95 quadros acima de 300 chamadas para ~10, nenhuma atualização acima de ~6 ms, e 70 + 37 de sombra no fim (eram 67 + 34).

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

- df3fbd5: O banco de provas deixa de ter acumulador próprio (spec 010 T3.8): `ProvingRun.step(dt)` sai; o agendador anda a corrida com `stepFixed(STEPS_PER_TICK)` na fase `fixedSimulate` (e `advance(seconds)` para quem roda sozinho, sobre um agendador do `game-runtime`). O `time_scale` da área vira quantos tiques de passos cada tique roda. Mesma trajetória a 60 Hz.
- Updated dependencies [812702f]
- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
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
- Updated dependencies [df3fbd5]
- Updated dependencies [631d9d0]
- Updated dependencies [25a08b0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-camera@0.3.0
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-vehicles@0.6.18
  - @adatechnology/game-shapes@0.4.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-vehicles-proving@0.2.0
  - @adatechnology/game-vehicles-driving@0.2.23
  - @adatechnology/game-vehicles-fleet@7.0.0
  - @adatechnology/game-shapes-three@0.4.1

## 0.9.9

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0
  - @adatechnology/game-vehicles@0.6.17

## 0.9.8

### Patch Changes

- Updated dependencies [f4cf94f]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
- Updated dependencies [d5850bb]
- Updated dependencies [d5564f5]
  - @adatechnology/game-render-three@0.3.0
  - @adatechnology/game-audio@0.14.0
  - @adatechnology/game-vehicles@0.6.16

## 0.9.7

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-audio@0.13.6
  - @adatechnology/game-vehicles@0.6.15
  - @adatechnology/game-vehicles-driving@0.2.22
  - @adatechnology/game-vehicles-proving@0.1.13

## 0.9.6

### Patch Changes

- 637784d: Farol apagado por um tiro parece apagado: além das lâmpadas, o refletor cromado e os aros cromados da unidade ficam foscos e escuros, e a lente trincada de policarbonato vira uma névoa cinza fosca (antes era um vidro liso quase branco que, com o refletor ainda espelhado, continuava parecendo aceso). O farol dos carros de `motorcycles-cars` passa a registrar o refletor, como os de `cars-extra`. As luzes desenhadas fora das unidades (farol de neblina redondo, luz de rodagem no para-choque) viram lâmpadas próprias (`strayLampsOf`): o tiro quebra e apaga só a que acertou, a de neblina apaga o feixe do seu lado e nenhuma acende de novo ao trocar a chave.
- Updated dependencies [637784d]
  - @adatechnology/game-vehicles@0.6.14
  - @adatechnology/game-vehicles-fleet@6.0.1

## 0.9.5

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-audio@0.13.5
  - @adatechnology/game-vehicles@0.6.13
  - @adatechnology/game-vehicles-driving@0.2.21
  - @adatechnology/game-vehicles-proving@0.1.12

## 0.9.4

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-audio@0.13.4
  - @adatechnology/game-vehicles@0.6.12
  - @adatechnology/game-vehicles-driving@0.2.20
  - @adatechnology/game-vehicles-proving@0.1.11

## 0.9.3

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-audio@0.13.3
  - @adatechnology/game-vehicles@0.6.11
  - @adatechnology/game-vehicles-driving@0.2.19
  - @adatechnology/game-vehicles-proving@0.1.10

## 0.9.2

### Patch Changes

- 528fc30: Tiro de fuzil fura o pneu e o deixa murcho, nunca o arranca da roda (a bala não gasta mais a fixação do pneu nem o quebra, só fogo, golpe forte ou rodar murcho o soltam). Farol ou lanterna quebrada ou furada apaga tudo o que a unidade desenhou (lâmpadas, tiras, ré, sinaleira); o halo e o feixe de luz de uma lâmpada apagada saem de `createVehicleLamps` e a lâmpada quebrada não acende de novo ao trocar a chave nem ao guardar as lâmpadas.
- Updated dependencies [528fc30]
  - @adatechnology/game-vehicles@0.6.10

## 0.9.1

### Patch Changes

- Updated dependencies [722990b]
- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-audio@0.13.2
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-vehicles@0.6.9
  - @adatechnology/game-vehicles-driving@0.2.18
  - @adatechnology/game-vehicles-proving@0.1.9

## 0.9.0

### Minor Changes

- 304dcc8: Recorded sounds for the vehicles: 52 CC0 takes from Freesound, credited in `assets/sfx/CREDITOS.md`. Hood opening (`car_hood_open`) and closing (`car_hood_shut`, which answers `car_hood_close`), car crashes by speed (`crash_dent`, `crash_fold` and `crash_wreck` answer `crash_light`, `crash_medium` and `crash_heavy`), horns of a car, a truck and a motorcycle (`horn_car`, `horn_truck`, `horn_bike`), the air brake of a truck (`air_brake`), tyres squealing on asphalt (`tire_skid_asphalt`) and rolling on gravel (`tire_roll_gravel`), and the idle of a truck and of a motorcycle (`engine_truck_low`, `engine_bike_low`). `createVehicleSound` rolls on gravel with its own loop when the surface is `dirt` and lets the air out of a truck's brakes as it stops (`VehicleSoundOptions.airBrake`); the proving area takes the engine profile and the horn from the vehicle's group (`engineProfileOfGroup`, `hornOfGroup`). The vehicle's hood opens with `car_hood_open` in the destruction sound. Recipes of the same ids stay as the fallback while a file decodes (new ones: `car_hood_open`, `horn_bike`, `air_brake`, `tire_roll_gravel`).

### Patch Changes

- Updated dependencies [304dcc8]
  - @adatechnology/game-audio@0.13.0

## 0.8.7

### Patch Changes

- Updated dependencies [4e8b8b8]
  - @adatechnology/game-audio@0.12.0

## 0.8.6

### Patch Changes

- Updated dependencies [89f1d9d]
  - @adatechnology/game-audio@0.11.0

## 0.8.5

### Patch Changes

- Updated dependencies [baaa7d4]
  - @adatechnology/game-audio@0.10.0

## 0.8.4

### Patch Changes

- f3def9d: Correções da medição dos sons de veículo na sala:

  - `slideOfGrip(uso)`: o `state.slip` do motorista semi é quanto da aderência o pneu usa, não quanto ele escorrega. A pista passava esse número direto e
    a derrapagem tocava durante toda a aceleração (3 s de pneu cantando num hatch que não patina). Agora só canta perto do limite e escorrega de vez
    saturado (roda patinando ou travada).
  - `ProvingRun.input`: o que o procedimento do teste pede dos controles no último passo. A pista de testes tocava a frenagem de 100 a 0 com acelerador 1
    e sem freio, então nem o chiado das pastilhas nem a derrapagem soavam; agora passa freio, acelerador, RPM e aderência do teste (e o freio do
    cockpit, `Cockpit.brake`, ao dirigir).
  - `sound-probe.mjs` grava `set` e `stop` sobre o próprio laço do motor de áudio, em vez de trocar por um objeto só com os dois métodos.

- Updated dependencies [c4b8218]
- Updated dependencies [5ce9f7b]
- Updated dependencies [f3def9d]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-audio@0.9.4
  - @adatechnology/game-vehicles-proving@0.1.8
  - @adatechnology/game-vehicles@0.6.8
  - @adatechnology/game-vehicles-driving@0.2.17

## 0.8.3

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-audio@0.9.3
  - @adatechnology/game-vehicles@0.6.7
  - @adatechnology/game-vehicles-driving@0.2.16
  - @adatechnology/game-vehicles-proving@0.1.7

## 0.8.2

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-vehicles@0.6.6
  - @adatechnology/game-audio@0.9.2
  - @adatechnology/game-vehicles-driving@0.2.15
  - @adatechnology/game-vehicles-proving@0.1.6

## 0.8.1

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-vehicles@0.6.5
  - @adatechnology/game-audio@0.9.1
  - @adatechnology/game-vehicles-driving@0.2.14
  - @adatechnology/game-vehicles-proving@0.1.5

## 0.8.0

### Minor Changes

- 73d8a0a: Freio chiando (`brake_squeal`, nos últimos metros de uma parada sem derrapar), atropelamento (`hit(speed, posição, som?)`, `vehicle_hit_pedestrian`,
  com o id do jogo para outro corpo) e limite de motores audíveis (`createEngineBudget({ max, listener })`, passado em `createVehicleSound({ budget })`:
  só os veículos mais perto do ouvinte mantêm os laços). Sirene (`frame.siren`: `wail` ou `yelp`, varrendo 650–1500 Hz) e rotor de helicóptero (`frame.rotor`). A pista da sala passa o freio.

### Patch Changes

- c8b0e40: `AudioSink.preload(ids)`: o módulo pede para decodificar as gravações já ao carregar, e o primeiro uso toca o arquivo, não o sintetizado. A área de veículos
  pré-carrega `VEHICLE_PRELOAD_SOUNDS` (motor, partida, desligar, portas e porta-malas): a primeira porta de carro aberta na 4280 tocava a receita.

  `SampleAlias.only`: o recorte vale só para as tomadas cujo arquivo contém esse trecho. A partida e o desligar do carro foram medidos na tomada `_01` de
  `engine_start_run_stop`, mas o jogo também sorteava a `_02` (21,9 s, que começa com o motor já ligado), e em metade das vezes o desligar tocava
  marcha lenta. Agora os dois usam só a `_01`.

  `loadSamples(ids)` lembra os ids que ainda não têm arquivo (o manifest ainda carregando) e carrega assim que um banco os resolve: o pré-carregamento
  da área de veículos acontece antes de o manifest chegar, e a primeira partida ainda tocava a receita.

- Updated dependencies [9a44330]
- Updated dependencies [c8b0e40]
  - @adatechnology/game-audio@0.9.0
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-vehicles@0.6.4
  - @adatechnology/game-vehicles-driving@0.2.13
  - @adatechnology/game-vehicles-proving@0.1.4

## 0.7.0

### Minor Changes

- 33c09f1: Sons de carro gravados por referência. `game-audio`: `SampleRef.offset`/`duration` (um trecho do arquivo, com fade no corte), `SampleSound.baseFrequency`
  (o laço gravado segue `set({ frequency })` pela taxa de reprodução), laço gravado com posição (queda e lado pelo ouvinte) e `SoundBank.sampleAliases`
  (um id do pacote toca as tomadas de um id do manifest, resolvido na consulta). `game-vehicles-three`: `VEHICLE_SAMPLE_ALIASES` liga o motor do carro
  (marcha lenta a 1 000 rpm, alta a 2 520 rpm) a `rpm / rpm gravado`, a partida e o desligar recortados de `engine_start_run_stop`, a porta e o
  porta-malas aos arquivos do jogo; sem os arquivos, tudo continua sintetizado.

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [63adb4c]
- Updated dependencies [78e76b0]
- Updated dependencies [33c09f1]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-audio@0.8.0
  - @adatechnology/game-vehicles@0.6.3
  - @adatechnology/game-vehicles-driving@0.2.12
  - @adatechnology/game-vehicles-proving@0.1.3

## 0.6.4

### Patch Changes

- Updated dependencies [2aae2ac]
  - @adatechnology/game-audio@0.7.0

## 0.6.3

### Patch Changes

- Updated dependencies [157b90d]
  - @adatechnology/game-render-three@0.2.0

## 0.6.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-audio@0.6.1
  - @adatechnology/game-vehicles@0.6.2
  - @adatechnology/game-vehicles-driving@0.2.11
  - @adatechnology/game-vehicles-proving@0.1.2

## 0.6.1

### Patch Changes

- Updated dependencies [6b44b4e]
  - @adatechnology/game-audio@0.6.0

## 0.6.0

### Minor Changes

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
- Updated dependencies [106c0f5]
- Updated dependencies [9a151ad]
- Updated dependencies [4145cc9]
  - @adatechnology/game-audio@0.5.0
  - @adatechnology/game-vehicles@0.6.1
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-shapes-three@0.3.1
  - @adatechnology/game-vehicles-driving@0.2.10
  - @adatechnology/game-vehicles-proving@0.1.1

## 0.5.0

### Minor Changes

- ce94d04: New optional options that take content by option (spec 005, D1 and D7). Every call written before keeps working: the default is the content pack the adapter always used, it is deprecated, and it will be removed in the next major.

  - `game-characters-three`: `toRoomAvatar(avatar, { strikeClips, firstPersonClips })`; the defaults are `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` of `game-characters-people`. Recommended: spread `defaultCharacterClips()` of `@adatechnology/game-kit-defaults`.
  - `game-floorplan-three`: `furnitureSpec(THREE, type, { catalog })`; the default is `residentialItems`. Recommended: `defaultFurnitureCatalog()`.
  - `game-vehicles-three`: `createVehiclesThree(THREE, { kit, fleet })` and `createVehiclesTestModule({ fleet })` (`VehicleFleetContent`, `VehiclesTestFleet`); the default is the fleet of `game-vehicles-fleet`. Recommended: `defaultVehicleFleet()`.
  - `game-vegetation-three`: `createVegetationTestModule({ GameVegetationSpecies })` keeps its default `game-vegetation-species`; recommended `defaultVegetationSpecies()`.

  `game-props3d` is now a shared builder, not content (spec 005, D1): the layer rules let content, cores and adapters import it. Its deprecated `mergeByMaterial` re-export stays until the next major.

- cbb20a2: The kit's deferred work can share one frame budget. `engine.deferredQueue()` (voices), `renderer.deferredQueue()` (destruction events and slices), `houseRenderer.deferredQueue()` (breach paint) and `createCreaseQueue()` with `VehicleDestructibleOptions.creaseQueue` (vehicle crease, one queue for every vehicle, round robin) give a `DeferredQueue` that `@adatechnology/game-runtime` runs inside its budget. Nothing changes without a budget: the queues keep draining by themselves and `deferredStart`, `eventBudgetMs`, `breachPaintBudgetMs` and `pump()` keep their meaning and defaults. The test room runs on the scheduler, registers the voice and destruction queues, lends `host.defer` and `onFrame(fn, { phase, order })`, and gains `frameBudgetMs` and `frameStats()`.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 455522d: New `./testing` subpath on each package that ships a test area or bench (spec 005, D6): `import { createXTestModule } from '@adatechnology/game-<pkg>/testing'`. The test areas, benches and their texts moved behind it so the runtime entry does not carry them. Nothing is removed: every export that used to be on the package root is still there, `@deprecated`, and will be removed in the next major. The ESM build splits chunks (`splitting: true`), so the root and `./testing` share one copy of the module-level registries.
- 65ccb0c: `VehicleKitOptions.effects` (spec 005, A9): a function returning the host's effects world. With one, smoke, fire and dust puffs are played through it (`particle_puff`, `particle_glow`) with the colour, opacity, life and size the local puff would have had, and the kit's own cap (400) does not apply to them. Without one the kit draws its own sprites as before, with a one-time warning (deprecated). Solid debris (sparks, shards, scrap) stays local. The vehicles test area passes `host.effects`.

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
- Updated dependencies [65ccb0c]
- Updated dependencies [6168372]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-audio@0.4.0
  - @adatechnology/game-vehicles@0.6.0
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-render-three@0.1.0
  - @adatechnology/game-vehicles-driving@0.2.9
  - @adatechnology/game-vehicles-fleet@6.0.0

## 0.4.0

### Minor Changes

- 379e44f: A shut car keeps the smoke out. The contracts get `Enclosure` and `EffectSink.enclose`: a closed space (a turned box with openings and a leak) that the
  host's smoke, dust, steam and gas go round. `game-vfx` holds them out in all three particle systems (`VfxWorld.enclose`: the puffs of blasts and
  fires, the carried sprite kinds `smoke`, `dust`, `steam` and `ash`, and the Workshop's light sprites); they cross a wall only through an opening,
  a bullet hole at its small rate, or the leak of the gaps, and what starts inside stays inside. `game-vehicles` gives the cabin of a car as one
  (`cabinEnclosure`): shut, it only seeps; an open door or lid, a shattered window, a door, glass or roof torn off open it; a bullet hole lets a little
  in at the hole, more for a bigger round. `game-vehicles-three` keeps the host told (`createCabinSmoke`) and the vehicles area uses it.

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-vehicles@0.5.0
  - @adatechnology/game-audio@0.3.6
  - @adatechnology/game-vehicles-driving@0.2.8
  - @adatechnology/game-vehicles-fleet@5.0.0

## 0.3.7

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0
  - @adatechnology/game-vehicles@0.4.7

## 0.3.6

### Patch Changes

- Updated dependencies [0c67a15]
- Updated dependencies [b818f6a]
- Updated dependencies [9e0aa58]
- Updated dependencies [7051d83]
- Updated dependencies [a1ce099]
- Updated dependencies [5a2f8e7]
- Updated dependencies [53babb5]
- Updated dependencies [711af5d]
- Updated dependencies [9c63053]
- Updated dependencies [7ca2f8e]
- Updated dependencies [f8c2b21]
- Updated dependencies [3642202]
  - @adatechnology/game-contracts@0.20.0
  - @adatechnology/game-vehicles@0.4.6
  - @adatechnology/game-audio@0.3.5
  - @adatechnology/game-vehicles-driving@0.2.7

## 0.3.5

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-audio@0.3.4
  - @adatechnology/game-vehicles@0.4.5
  - @adatechnology/game-vehicles-driving@0.2.6
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.3.4

### Patch Changes

- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- Updated dependencies [30133d3]
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-vehicles@0.4.4
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-audio@0.3.3
  - @adatechnology/game-vehicles-fleet@4.0.0
  - @adatechnology/game-vehicles-driving@0.2.5

## 0.3.3

### Patch Changes

- 50d8074: `footprintBlocker` (game-contracts): the `ModuleHost.addBlocker` function of a solid object on the floor, a rectangle in the object's own space that turns and moves with it. The weather visual's lamp rig car now blocks the walking player with it (it stands in every area of the test room, and the player walked through it), and the vehicles test area uses it for its vehicles and the lane car.
- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-audio@0.3.2
  - @adatechnology/game-vehicles@0.4.3
  - @adatechnology/game-vehicles-driving@0.2.4
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.3.2

### Patch Changes

- 2e89152: The vehicles test area keeps the walking player out of every vehicle on the floor (and the car on the lane): each vehicle blocks by its own footprint, turned with it, and the parts above head height (a helicopter rotor) are walked under.
- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-audio@0.3.1
  - @adatechnology/game-vehicles@0.4.2
  - @adatechnology/game-vehicles-driving@0.2.3
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.3.1

### Patch Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.
- Updated dependencies [df42f4b]
- Updated dependencies [df42f4b]
  - @adatechnology/game-audio@0.3.0
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-vehicles@0.4.1
  - @adatechnology/game-vehicles-driving@0.2.2
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.3.0

### Minor Changes

- d64e58a: The vehicles area of the test room has the burnt wrecks `sedan_burnt` (Burnt sedan / Sedã queimado) and `hatch_burnt` (Burnt hatch / Hatch queimado), built with the fleet's `burnt` scenario through `kit.build(key, state, { scenario })`. The list is the `wrecks` option of `VehiclesTestOptions` (`{ key, vehicle, scenario }`, default `DEFAULT_TEST_WRECKS`, `[]` lays none), and the new scenario `vehicles_burnt_wreck` checks the burnt flag and the glass at 0.

### Patch Changes

- Updated dependencies [d64e58a]
- Updated dependencies [bcceeaf]
  - @adatechnology/game-vehicles@0.4.0
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.0

### Minor Changes

- d610199: A normal bullet that goes through a fuel tank, a jerrycan or a gas bottle now only leaks; it no longer blows the tank up by itself. The leak lights with a spark of a
  hard round on steel, an incendiary or tracer round, a fire near (a burning part or fuel stain) or a blast, and then the usual fire and explosion run.
  `game-contracts`: `IgnitionRules`, `DEFAULT_IGNITION_RULES`, `resolveIgnitionRules`, `ignitionChance`, `fillFactor`, `sparkTargetFactor` (the container side: a fill curve where a full
  tank mostly leaks and a nearly empty one lights easiest, what a spark needs to strike, the fire near). `game-weapons`: `rules.ignition` (chance of the core and the jacket of the round,
  built from the ammo table, plus the flame of incendiary and tracer) and `ammoIgnition`; the shot carries `ignition`. `game-destruction`: `DestructionOptions.ignition`, the roll in the
  ballistic hit of a container of `gas` or `fuel`, fire near and blast. `game-vehicles`: `VehicleDestructibleOptions.fuel` (starting level) and `ignition`; the `E > 1500` rule that
  heated the tank is gone. `game-vfx`: `vehicle_leak` is now the leak without the fire and the blast, and `vehicle_leak_ignited` is the whole Garagem sequence. `game-vehicles-three`:
  `defaultEffectIds.leakIgnited`, asked when the tank catches fire.
- 945d00d: A loading indicator for any slow job of the test room: `room.loading` / `room.busy(label, work)` / `room.openAreaAsync(area)` (spinner or bar, text in the room's locale, nothing drawn with `ui: false`), the generic `BusySink` contract and `ModuleHost.loading`, `ModuleControl.slow` and `TestableItem.slow` so the room's panel and catalogue run a slow press or spawn behind it, and `LOADING_CSS` / `loadingMarkup` for a page's first frame. The house bench rebuilds, the nursery lot, the walker, the crowd, the skins and the vehicles use it.
- 3be5d21: Testes e ferramentas no three r160 (o pacote do three passa a pedir `>=0.160.0`); os goldens que o r160 muda foram regravados uma vez: torno dos pneus (ordem dos índices), cores misturadas no espaço linear, um tampo extrudado pelo earcut 2.2.4 e as cores do terreno urbano.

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
- Updated dependencies [3be5d21]
- Updated dependencies [c470a2c]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-vehicles@0.3.0
  - @adatechnology/game-vehicles-fleet@3.0.0
  - @adatechnology/game-audio@0.2.1
  - @adatechnology/game-vehicles-driving@0.2.1

## 0.1.0

### Minor Changes

- 35c2caa: Módulo de teste dos veículos (spec 001, T7.1f): `createVehiclesTestModule` e `loadVehiclesTestModule` no `game-vehicles-three` põem os oito veículos do teste da Frota na sala, cada um com a própria destruição e os clipes de porta, capô e porta-malas, com os onze cenários da página do time, literais, e dois para os motoristas (`vehicles_drive_arcade`, `vehicles_drive_semi`). A bancada troca a qualidade, a pintura por semente e paleta, a direção e o piso; camadas de caixas danificáveis, zonas e eixos. Efeitos pedidos por id a `host.effects`. `buildVehicleItem` do `game-vehicles` ganha a opção `lod`. `examples/vehicles-test-area` e o módulo também na `interactables-test-area` (cenário `car_in_the_yard`).
- 537b5b0: Novo `@adatechnology/game-vehicles-three` 0.1.0 (spec 001, T7.1c): `createVehiclesThree(THREE, { kit }).build(chave, { quality, seed, color })` entrega o veículo no quadro do jogo (frente em +z, centrado, rodas em y = 0) em alta qualidade ou fundido em seis malhas (porte literal da Frota Leve), com a cor pela semente, as caixas danificáveis e as medidas. Confere com a página do time (triângulos, chamadas, vértices por classe, caixas) e com o `DIMS` dos 69 veículos.
- 0aafb73: game-vfx: `GAME_EFFECTS` ganha `vehicle_fire`, `vehicle_exhaust` e `vehicle_leak`, as receitas `engine_smoke` e `fuel_leak` da Garagem escritas em torno de um carro (âncora no carro da Oficina) para tocar no ponto do veículo. game-vehicles-three: o módulo pede a `host.effects` ids que existem (`car_fuel_tank`, `glass_burst`, `impact_metal` e as três acima), no formato do `EffectSink`.
- 8d50353: O módulo de veículos usa `host.audio`: registra o banco da biblioteca do `game-audio`, toca o motor da pista (`engine_saw`, volume 0,035 + velocidade x 0,003 e frequência 38 + velocidade x 7, valores do jogo) e a buzina (`horn`, ação "Buzinar" da bancada), e o som de batida (`sfx_impact`) quando o carro da pista bate. Vidro, impacto e explosão já saem do som de destruição da sala.

### Patch Changes

- Updated dependencies [4ed1cc7]
- Updated dependencies [5304161]
- Updated dependencies [5718964]
- Updated dependencies [1ea43bd]
- Updated dependencies [35c2caa]
  - @adatechnology/game-vehicles-driving@0.2.0
  - @adatechnology/game-vehicles-fleet@2.0.0
  - @adatechnology/game-vehicles@0.2.0
