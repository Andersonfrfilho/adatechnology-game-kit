# @adatechnology/game-vehicles

## 0.15.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-workers@0.1.29

## 0.15.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-workers@0.1.28

## 0.15.0

### Minor Changes

- 626e134: Aviões e helicópteros da frota voam em cena. O `game-vehicles-driving` ganha `createFlightPath` e `createFlyBy` (sem three.js): caminho por pontos de passagem em curva suave, perfil de velocidade (avião mantém a velocidade; helicóptero acelera, freia até pairar e sai), atitude que decorre dele (avião inclina nas curvas e arfa na subida; helicóptero inclina o nariz ao acelerar e rola nas curvas; pairado, oscila de leve), tudo determinístico por semente, entrando e saindo fora da cena. O `game-vehicles-three` ganha `createAircraftFlight`: aplica a pose ao grupo do veículo com interpolação entre passos fixos, gira rotores e hélices (`context.spin`) pela velocidade de voo usando o `kit.tick`, e ao sair esconde a aeronave (para `restart`) ou a libera (`discardObject3D`). A aeronave em voo não tem pegada de navegação nem é peça parada. O `game-vehicles` ganha `kit.spinners(c)`, a lista tipada das peças que o `tick` gira por conta própria (rotores, hélices; sem rodas nem ganchos). A inclinação sai da guinada suavizada ao longo do caminho (filtro de caixa duplo por `v·0,75 s`), então não pula entre passos; o avião atravessa em linha reta e só balança o que a inclinação máxima permite.

### Patch Changes

- 6d18fe4: fix(destruction-three): a round through sheet metal (gate leaf, appliance, tube) draws the kit's own bullet mark of a vehicle's skin (`holeMarkGeometry`/`holeMarkMaterial`/`bulletHoleShape` of `game-vehicles`, exported now) instead of a decal of its own (`sheet-puncture.ts`, removed); the car's exit mark and `EXIT_SPREAD` are shared too
- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [22f8efd]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-workers@0.1.27

## 0.14.7

### Patch Changes

- 2eea6a3: O raio do veículo (`surfaceRay`) encontra a porta que a explosão quebrou: a pele dela que ainda está na carroceria e a peça solta depois que sai do carro. Antes o segundo tiro do M32 (e qualquer tiro, granada ou foguete) atravessava a porta ainda desenhada.
- Updated dependencies [27b8380]
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-shapes-three@0.6.1

## 0.14.6

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0

## 0.14.5

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.14.4

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.14.3

### Patch Changes

- 6ed6c26: O ambiente de estúdio vai para todo material opaco brilhante (aspereza até `GLOSSY_ROUGHNESS`, 0,3), não só para metalicidade a partir de 0,6: a coluna B preto-piano dos sedãs (aspereza 0,18, metalicidade 0,5) não tinha o que refletir e saía como um retângulo preto opaco entre as janelas das portas. `reflects(material)` diz quais materiais o recebem.

## 0.14.2

### Patch Changes

- 851e2d1: Cada porta do veículo tem o seu clipe de abrir e fechar (`open_door_front_left`, `close_door_front_left`…), além do `open_doors` que abre todas. A sala faz uma folha por clipe e pega cada uma pela primeira peça: com um clipe só para as quatro portas, o carro tinha uma folha só, puxada pela porta dianteira esquerda, e o E na porta de trás ou no vidro de outra porta não abria nada (ou abria as quatro, com a mão atravessando o carro).
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.14.1

### Patch Changes

- 017cda7: Veículos: o vidro dianteiro e o traseiro dos carros seguem a curva da cabine até a linha da cintura (o pé da cabine começava 10 cm abaixo e afastava o vidro da carroceria, abrindo uma cunha para dentro do carro), com a moldura acompanhando a borda do vidro; o vão do capô ganhou um canal escuro por baixo; e no sedã e nos carros da mesma família o farol, a lanterna e a placa não deixam mais fresta para ver através do carro. A tampa do porta-malas tem o vinco assentado na pintura.

## 0.14.0

### Minor Changes

- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0

## 0.13.1

### Patch Changes

- 2b775f9: Veículos: abrir uma porta ou tampa não deixa mais uma malha sem triângulos presa ao carro (o corte levava a peça inteira e guardava a malha vazia), e os aviões não nascem com uma; antes disso todo tiro seguinte quebrava ao ler essa malha e atravessava o carro sem marca.

## 0.13.0

### Minor Changes

- 862a5e3: A fumaça, a poeira e o vapor batem no proxy do veículo, não na superfície desenhada. O proxy (`DestructibleImpl.proxy`, `vehicleProxy`, `MAX_PROXY_BOXES`) são até 12 caixas no referencial do `describe()`, medidas quando o veículo é montado e recolocadas quando ele vira ou afunda no referencial (capotagem, roda perdida, explosão): a carroceria cortada no começo e no fim da cabine e a cada 2 m, cada pedaço a caixa dos vértices desenhados nele, e as rodas de um lado que ficam perto uma caixa só. O raio do mundo ganha `RaycastOptions.bodies` (`'drawn'`, o padrão; `'proxy'`; `'none'`) e `RayHitInto.proxy`; `worldAirSolids` passa a ser exportado e usa `'proxy'`. Cada passo do ar diz se encontra os corpos que o host move (`ConfineMove.bodies`): partícula de vida curta ou pequena (`meetsBodies`, `BODIES_MIN_LIFE` 1 s, `BODIES_MIN_SIZE` 6 cm: as línguas do fogo, a cinza, o rastro de uma lasca, a lasca fina) passa pelo veículo e só bate no chão e no que está parado; `ConfineMove.bodies` ausente vale `true`. Um corpo sem proxy (`proxy()` devolve `undefined`) continua respondendo pela superfície desenhada. Para o jogador: a fumaça não escapa mais pelos furos de bala da lataria, e um puff pode parar um pouco fora do painel. A fumaça dentro da cabine sai pelo vidro fechado quando o host não acompanha o espaço da cabine (`trackCabinEnclosure`); a área de veículos da sala acompanha.

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.12.4

### Patch Changes

- 8ca2d50: O engate de reboque sai de baixo da saia traseira, sem atravessar o para-choque nem a carroceria. A posição vem do desenho do veículo (`hitchSeatOf`): o pescoço e a bola ficam logo atrás da parte mais traseira da carroceria na altura do engate (para-choque, saia, estribo), nunca à frente da traseira medida do veículo; o receptor fica logo abaixo do que passa por cima dele. O desenho do engate (receptor, pescoço, colar e bola de 50 mm) veio do trabalho salvo em `backup/2026-12-03/nao-commitado/falhas-carro`. Antes, a barra passava pelo meio do para-choque e, no caminhão-tanque e no trator, o engate ia parar na cabine.

  O receptor só entra se houver uma face plana da carroceria (de frente para cima ou para baixo, valendo também plano de dupla face) a até 15 mm acima dele, cobrindo pelo menos 1 cm do comprimento dele, e se ele não atravessar nada ao recuar. No caminhão baú, no carro-forte e no 4x4 leve uma placa pendurada sob o para-choque, na linha do centro, deixaria o engate solto no ar, fosse ela plano ou caixa fina. Por isso esses três saem sem engate, mesmo com `hitch: true` ou com a flag `hitch` no spec, até o modelo ser corrigido; `model.hitch` diz se o engate entrou. A posição é calculada com um só passo por vértice, pulando as malhas que ficam inteiras atrás da traseira. Guardas na frota inteira: o engate não atravessa a carroceria, o receptor tem pelo menos 1 cm de apoio, o engate não acrescenta faces coincidentes (z-fighting) e a lista dos 32 veículos que levam engate fica fixada.

## 0.12.3

### Patch Changes

- 068a781: Os bancos não entram mais na caixa de roda. O banco traseiro dos carros fica mais estreito até 2 cm antes da caixa: almofada e base estreitam, e só os lugares das pontas perdem largura (o do meio fica como estava); encostos, apoios de cabeça e lugares são desenhados e sentados a partir do que sobra, e ninguém senta além da almofada. Nos SUVs de três lugares (`hybrid_suv`, `midsize_suv`, `large_suv`), o lugar do meio passa a apertar os ombros na matriz de encaixe. O banco que perderia mais de 40% da largura (fileiras de ônibus sobre o eixo) fica num pódio sobre a caixa, que vai até onde ficam os pés. O pódio é desenhado depois do veículo inteiro, dentro da base do próprio banco (não cria objeto novo): pisa no assoalho desenhado, e os pés param antes de qualquer coisa que esteja à frente (banco, degrau, catraca, cobrador, outro pódio) ou de onde o assoalho acaba. O corpo expõe as caixas de roda em `c.wheelHousings`. `busRows` aceita `floorFront` para levar o assoalho além da primeira fileira; no `city_bus` o piso baixo vai até o painel e o banco do cobrador fica sobre ele.

## 0.12.2

### Patch Changes

- 9c00f97: O raio na superfície desenhada do veículo lê menos caixas para achar os mesmos triângulos. O índice ganhou uma caixa para cada 4 triângulos, mantida junto com a do bloco (a amassada atualiza as duas), e uma árvore de 8 em 8 acima dos blocos no lugar dos grupos de 16. O teste da caixa é a mesma conta do three.js r160 feita sobre números soltos. A esfera e a inversa de cada malha ficam guardadas enquanto a matriz e a esfera da geometria não mudam em nenhum número. Na fumaça de um carro em chamas, cada passo lia 25,4 caixas e agora lê 10,7. Os acertos são os mesmos, acerto por acerto.
- 6f800ca: Sedã e frota: a caixa de roda é forrada rente à parede do arco (a pintura não aparece mais dentro dela) e a torre de suspensão nasce na coroa do arco; o vinco lateral sai da chapa em vez de ficar como tira sobre a porta; o limpador estacionado deita no pé do para-brisa, sobre o vidro, sem atravessar a visão. A torre sobe ao menos 4 cm sobre a coroa com os parafusos no topo dela (nada fica no ar), o limpador não passa da lateral do para-brisa e a porca do eixo fica 2 mm acima do vidro.

## 0.12.1

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.12.0

### Minor Changes

- fd5d541: Cascos de colisão estáveis a mudanças locais: cada peça do veículo é dividida sozinha até nenhum casco flutuar mais que o nível do modelo (`hullLevel`, `fleetHullLevelOf`, `DivisionLimits.level`), então mudar uma peça muda só os cascos dela (antes a divisão seguia uma ordem global até o teto da classe e redistribuía os cortes pelo carro inteiro). O corte fica entre o eixo cujas metades somam a menor caixa e o maior lado, o que deixar as metades flutuando menos (`cutsOf`), e a área flutuante é amostrada com passos proporcionais à aresta (25 cm até arestas de 1,5 m, no máximo 6 passos por aresta). `planDivision` passa a receber `{ maxHulls, level }` no lugar do número de cascos.

## 0.11.5

### Patch Changes

- 631649a: O jogador entra no carro na sala: cada item da área de veículos traz o banco do motorista (ou do piloto, em aviões e helicópteros) e `room.sit` senta nele. O quadril de um banco desenhado num grupo vai para o quadro do veículo pelas matrizes locais, e não depende mais de quem atualizou as matrizes antes da primeira leitura de `seats`.

## 0.11.4

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.11.3

### Patch Changes

- 5111b68: A fumaça de um carro em chamas não trava mais o quadro: os passos de fumaça de um quadro (fumaça das explosões, sprites e a do Workshop, a do fogo) são uma passada só (`SurfaceRay.pass`), e o veículo atualiza a árvore uma vez por passada, arquiva as malhas numa grade de mundo e lê os triângulos de uma malha grande por grupos de blocos. Mesmos acertos de antes, raio a raio. Um raio de uma passada (as sondas da fumaça, que vão até o tamanho do sopro) usa a grade do próprio mundo da destruição em vez do raio gordo do Jolt (`setRayBroadPhase`), como já faziam os passos curtos.
- Updated dependencies [5111b68]
  - @adatechnology/game-contracts@0.54.2

## 0.11.2

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.11.1

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.11.0

### Minor Changes

- 9405144: O fogo de dentro do carro não atravessa mais o teto. A chama passa a ser carregada pelo ar como a fumaça (os sprites aditivos do Workshop e o tipo
  fixo `fire` respeitam os espaços fechados; brasa e gota continuam caindo). Dentro de um espaço fechado o efeito fica a meio tamanho da parede
  (`ConfineMove.inner`, e o parâmetro `inner` de `Confiner.confine`), sai livre por abertura inteira e, por fresta com vazão, já aparece do lado de
  fora. Banco e painel pegam fogo na temperatura do material (`CABIN_PARTS` com `ignitionC` e `fuelShare`): antes a cabine só queimava na carcaça.

  O espaço fechado aceita um teto que não é reto: `Enclosure.ceiling` (`game-contracts`, `VfxEnclosure.ceiling` em `game-vfx`), alturas do teto ao longo
  do comprimento da caixa. A cabine do veículo passa a declarar a linha do teto e dos vidros, lida do corpo desenhado (`roofLine`, `knownRoofLine`,
  `roofLineAt`, `ROOF_LINE_SAMPLES`, `UNDER_SKIN` em `game-vehicles`): junto ao para-brisa a caixa ficava até 35 cm acima da chapa.

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.10.1

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.10.0

### Minor Changes

- e413bdc: Carro parado custa zero e o carro queimado apaga. `game-vehicles`: `engineRunning` no contexto do veículo (o escapamento só solta fumaça com o motor
  ligado; `createVehicleDestructible` estaciona o veículo, quem dirige liga); o estado mecânico, a lista de eventos e a lista de malhas do raio são
  guardados e só refeitos quando uma peça muda; o laço do quadro anda só pelo que queima, vaza ou desgasta. Emissor com tempo de queima
  (`EmitterOptions.burns`, `VehicleEmitter.left`, `SHELL_FIRE`, `burnShare`): o fogo da carcaça queimada baixa e apaga em minutos (cabine 150 s, motor
  180 s), a fumaça some aos 300 s e a carcaça fria não emite mais nada. `game-vehicles-three`: a fumaça da cabine e a cobertura de chuva só refazem a conta
  quando o carro se move ou uma peça muda; o carro físico parado não refaz as matrizes. O raio curto lê só os triângulos do próprio trecho (`tri-index`).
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

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-shapes-three@0.5.1

## 0.9.1

### Patch Changes

- 9a185c8: O raio do carro (`surfaceRay`) não refaz mais todas as matrizes do carro a cada raio: só as dos nós cujo transform (ou o do pai) mudou desde o último, e cada malha guarda a esfera no mundo, de modo que o raio descarta as malhas que não alcança sem tocar nas matrizes delas. Os acertos são os mesmos do three.js depois de `updateWorldMatrix(true, true)`. A fumaça de um fogo ao lado do carro pede uns cem raios curtos por quadro: o cenário "derreter" da sala de veículos caiu de 53 s para 33 s, e o trecho síncrono que estourava os 60 s do vitest no CI some.
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-shapes-three@0.5.0

## 0.9.0

### Minor Changes

- 991b2e8: O interior de um veículo responde ao tiro como o que é. Os construtores do interior marcam as malhas (`userData.cabin`, `cabin-part.ts`) e o modelo de peças ganha `seats` (papel `seat`, material `fabric`) e `dashboard` (papel `trim`, `plastic`: painel, volante, manche e console), com as etiquetas `cabin`. Antes o banco não era peça: num carro o tiro passava sem evento e num ônibus respondia como a lateral de aço. A bala atravessa o banco perdendo pouco (resistência do `fabric`), sem faísca; o módulo de veículos não pede faísca nem som de chapa para peça de cabine (`cabinIdsOf`). A tela e os mostradores do painel deixam de ser contados como lâmpada da carroceria (`strayLampsOf`). `PartRole` ganha `seat` e `trim`; quem valida materiais das peças precisa aceitar `fabric`. Exporta `CABIN_PARTS`, `cabinPartOf` e `isCabinPartId`.
- 991b2e8: A folha traseira de um veículo abre pelo que o modelo desenha, não pela caixa da zona de dano. `lidOpeningOf` (novo, puro) diz o tipo da folha, o recorte, a dobradiça, o ângulo e o espaço do porta-malas: tampa de sedã pela linha da tampa (`VehicleMeta.lidSeam`, gravada por `K.lid`) com a dobradiça no deck; tampa de hatch e de SUV com o vidro traseiro e a moldura dele, dobradiça no teto; tampa da caçamba (`hinge: 'down'`) com a dobradiça no piso, baixando até ficar nivelada, fechada como toda folha. O forro do porta-malas é medido dentro da lataria (atrás da pele traseira, sob o deck, entre as laterais e as rodas) e não aparece onde o veículo não cobre. `cutPanel` aceita uma região (`CutPanelOptions.region`).

### Patch Changes

- 991b2e8: Uma porta, tampa ou porta-malas abre igual com o vidro inteiro ou quebrado. O recorte da porta lia os vidros na hora de abrir e não achava um vidro já quebrado (escondido): parava no topo da zona de dano, deixava pontas da pele da porta na carroceria e a moldura do vidro no ar. Os vidros de cada folha e as caixas deles passam a ser lidos uma vez, no veículo inteiro. Peça da cabine (`userData.cabin`) e os grãos de vidro caídos no banco nunca são seguidores de porta, pele de porta nem faixa da lateral.

## 0.8.10

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.8.9

### Patch Changes

- cada4e2: Frestas como as montadoras desenham: as linhas das portas, da tampa traseira, do capô e da portinhola de combustível são fios finos (2 mm) sobre a lataria, um pouco mais escuros que a pintura (`userData.gap`, fora dos cascos de colisão); o capô ganha a fresta na carroceria e um vão menor (`gap` em `makeHood`). Os vidros laterais têm borracha fina (fixos) e canaleta (portas) pelo raio por vidro (`seal` em `sideWindows`). O canal da divisão do vidro da porta só cobre a altura dos vidros (`divisionSpan`); o acabamento sob o para-brisa termina com a faixa preta do vidro sem degrau sobre os para-lamas; `fuelDoor` no `FleetCarSpec` desenha a portinhola.

## 0.8.8

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.8.7

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.8.6

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.8.5

### Patch Changes

- 5f30cbd: Vão da porta aberta sem sobras: a linha da porta é desenhada na borda onde ela abre (`seamOnDoorEdge`) e some com a porta aberta; a pele da porta para onde a lateral dobra para baixo do carro (a soleira fica na carroceria); o vidro fixo pequeno atrás da porta fica; o forro do teto segue um teto que desce até o vidro de trás, numa peça só, e não é casco de colisão (`userData.liner`).

  Terceira rodada: a faixa do vão segue o arco da roda em vez de cruzar o pneu; a linha da porta é um fio contínuo sobre a lataria (`userData.doorSeam`, fora dos cascos); o canal do vidro da porta (`userData.doorChannel`) some com a porta aberta; o painel de dentro da porta é o plano reto atrás do forro da cabine (`flat` em `doorShell`, `DOOR_SHELL_MIN_DEPTH`) e a casca fecha só a chapa, não os frisos.

## 0.8.4

### Patch Changes

- 4d8dfad: A janela da porta termina com a porta: onde o vidro lateral passava da borda de trás da porta (que acaba no arco da roda), ele é dividido ali (`doorGlassSplits` e `splitSidePolys`, com as mesmas bordas das zonas de dano, `carDoorEdges`). A parte sobre a porta vai com ela ao abrir; o resto vira vidro fixo sob uma barra preta de 4 cm, ou carroceria quando sobra menos de 15 cm. Corrige o vidro que ficava no ar atrás da porta aberta nos hatches, no `v8_coupe`, no `large_suv` e no `monster_truck`. O teste de aceitação da frota reprova vidro da porta que passa mais de 4 cm da pele dela.

## 0.8.3

### Patch Changes

- 58ea189: Porta aberta sem peça no ar: o que a porta leva e passa das bordas dela ao longo do carro (o forro da cabine, desenhado por fileira de banco e até 27 cm mais longo que a porta; faixa de pintura; estribo) é cortado nas bordas da porta, o pedaço sobre a porta vai com ela e o resto fica na carroceria. A moldura escura da janela deixa de ser pintada com o cinza do forro. O teste de aceitação da frota reprova peça da porta que passa mais de 4 cm da pele dela.

## 0.8.2

### Patch Changes

- e03ca46: Os veículos da sala repousam no chão no motor Jolt: helicópteros e aviões não tombam mais sobre a cauda, ônibus não empinam e os blindados não afundam.

  - O centro de massa e os momentos do chassi passam a ser calculados no quadro do corpo (`partsInFrame`): as peças do modelo estão no espaço do desenho, que é girado
    um quarto de volta dentro da raiz, e o centro de massa caía de lado. A caixa do atropelamento (`runOverHalfOf`) usava os mesmos eixos trocados.
  - Um cilindro por pneu desenhado (`tyreBoxesOf`), não um em volta da peça: o pneu de um eixo inteiro do ônibus e os seis pneus de um lado do 6x6 viravam um disco de
    1,2 a 2,3 m de raio que enterrava no chão. O raio é a metade da altura do pneu, medida pelos vértices.
  - O chassi sintético (veículo sem zona de assoalho, como helicópteros e aviões) carrega o peso sobre o que o veículo pisa (`massCentre`, medido por `supportSpanOf`:
    esquis, trem de pouso, rodas), não no meio do comprimento inteiro com a cauda.
  - O corpo nasce sobre o apoio: um pneu desenhado abaixo da origem da raiz não começa dentro do chão (não é cuspido nem amassa o carro no primeiro passo).

## 0.8.1

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-shapes-three@0.4.2

## 0.8.0

### Minor Changes

- 155b35a: refactor(vehicles): o kernel do plano de cascos (`hullPlanKind`, `planHulls`, `hullOf`, `convexFaces`...) mora em `game-vehicles` (subcaminho `./worker-kinds`); `game-vehicles-three` reexporta, e o preset deixa de depender de `game-vehicles-three`, sem ciclo de pacotes.

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0

## 0.7.2

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0

## 0.7.1

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.7.0

### Minor Changes

- b3670e1: A chuva não passa por nada que tenha teto. Além das casas, agora alimentam o `RainCover` do host: os carros, ônibus e caminhões (`createVehicleRainCover` em `game-vehicles`, a cabine do `cabinEnclosure` mais o teto e as janelas que sobraram; caçamba aberta, moto, barco, avião, helicóptero e trator ficam descobertos; teto arrancado, para-brisa quebrado ou furo de 30 cm ou mais deixam a chuva entrar; o carro em movimento só gira o retângulo e a versão só sobe a cada 1 m ou 5 graus, `createVehicleRainCovers` em `game-vehicles-three` liga isso ao host), os prédios, torres de vigia, contêineres e barracas do `game-urban` (`builder.covers`, fora de `scene()`, então nada do que é desenhado muda; a área de teste e o distrito de referência alimentam o host) e, nas casas, a edícula, a sauna, a casinha de cachorro e o banheiro externo do lote (`createItemRainCover`). O `game-contracts` ganha `createFootprintRainCover` (retângulos girados que se movem) e `createFixedFootprintRainCover` (retângulos fixos respondidos por uma grade). Copas de árvore não seguram a chuva.

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.6.21

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.6.20

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.6.19

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.6.18

### Patch Changes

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

- 25a08b0: Um tiro de 9 mm na porta de um carro parado deixava uma chamada de desenho nova por furo, que nunca voltava: cada tiro criava uma malha de furo solta, e a sala só agrupa as malhas que já existiam no spawn. O quadro do tiro também dava um pico de 30–60 ms (o primeiro, pior), por alocar o material e a textura do furo na hora.

  Os furos agora são desenhados por `InstancedMesh`: uma malha instanciada por (peça que carrega o furo × material), então uma porta cheia de furos vira uma chamada só, e o furo continua indo junto com a porta quando ela abre. N furos viram 1 chamada, não N.

  Teste de regressão em `game-vehicles/tests/hole-draw-calls.test.ts` (roda no CI, sem GPU): dez tiros na porta somam dez furos e uma única chamada de desenho a mais.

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
  - @adatechnology/game-shapes-three@0.4.1

## 0.6.17

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0

## 0.6.16

### Patch Changes

- d5564f5: `surfaceRay` of the vehicle reads the triangles through the triangle index (`raycastMeshesLikeThree`, the same early outs as `Mesh.raycast`
  of three.js r160, then only the triangles whose box the ray crosses) and brings up to date only the drawn vehicle, not its effects. Every ray
  hits what it hit before (same part, point, normal and distance); a ray at a damaged sedan costs about a tenth of before. New option
  `bruteForceRays` keeps the three.js path for comparison.

## 0.6.15

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.6.14

### Patch Changes

- 637784d: Farol apagado por um tiro parece apagado: além das lâmpadas, o refletor cromado e os aros cromados da unidade ficam foscos e escuros, e a lente trincada de policarbonato vira uma névoa cinza fosca (antes era um vidro liso quase branco que, com o refletor ainda espelhado, continuava parecendo aceso). O farol dos carros de `motorcycles-cars` passa a registrar o refletor, como os de `cars-extra`. As luzes desenhadas fora das unidades (farol de neblina redondo, luz de rodagem no para-choque) viram lâmpadas próprias (`strayLampsOf`): o tiro quebra e apaga só a que acertou, a de neblina apaga o feixe do seu lado e nenhuma acende de novo ao trocar a chave.

## 0.6.13

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.6.12

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.6.11

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.6.10

### Patch Changes

- 528fc30: Tiro de fuzil fura o pneu e o deixa murcho, nunca o arranca da roda (a bala não gasta mais a fixação do pneu nem o quebra, só fogo, golpe forte ou rodar murcho o soltam). Farol ou lanterna quebrada ou furada apaga tudo o que a unidade desenhou (lâmpadas, tiras, ré, sinaleira); o halo e o feixe de luz de uma lâmpada apagada saem de `createVehicleLamps` e a lâmpada quebrada não acende de novo ao trocar a chave nem ao guardar as lâmpadas.

## 0.6.9

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.6.8

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.6.7

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.6.6

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.6.5

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.6.4

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.6.3

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.6.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.6.1

### Patch Changes

- fb6d690: Explosions and fire sound like what happened. `createDestructionSound` plays the family of each explosion from its effect (grenade, big charge, fuel vessel, car, pipe bomb, rocket, flashbang, molotov; `BLAST_KIND_OF`, changeable by option), the far rumble past 60 m and the indoor tail when the blast was confined; fire has its ignition "whoomp" (at most two at once when many parts catch together), a gas leak while a punctured vessel vents, a lower roar and crackles at the burning points (`update(dt)`). The renderer sends the explosion's effect, radius and confinement with `explode` (`SoundDetail`). game-audio adds the `kit` mix (the art scene chain plus a soft limiter with a −1 dBFS ceiling), now the default: a blast with its debris no longer clips the output. The room passes the thrown explosive's id to the renderer and ticks the fire crackles.
  A car's fuel tank names its explosion (`car_fuel_tank`), so it sounds and looks like a car going up.
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [106c0f5]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-shapes-three@0.3.1

## 0.6.0

### Minor Changes

- 3dbca8c: A shot at a vehicle lands on the drawn surface (`DestructibleImpl.surfaceRay`), not on the part's box. Hole marks belong to the panel and swing with its door, cracks start where the round landed, every drawn pane is glass, and an open door carries its rubber, inner card and edges.
- cbb20a2: The kit's deferred work can share one frame budget. `engine.deferredQueue()` (voices), `renderer.deferredQueue()` (destruction events and slices), `houseRenderer.deferredQueue()` (breach paint) and `createCreaseQueue()` with `VehicleDestructibleOptions.creaseQueue` (vehicle crease, one queue for every vehicle, round robin) give a `DeferredQueue` that `@adatechnology/game-runtime` runs inside its budget. Nothing changes without a budget: the queues keep draining by themselves and `deferredStart`, `eventBudgetMs`, `breachPaintBudgetMs` and `pump()` keep their meaning and defaults. The test room runs on the scheduler, registers the voice and destruction queues, lends `host.defer` and `onFrame(fn, { phase, order })`, and gains `frameBudgetMs` and `frameStats()`.
- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 65ccb0c: `VehicleKitOptions.effects` (spec 005, A9): a function returning the host's effects world. With one, smoke, fire and dust puffs are played through it (`particle_puff`, `particle_glow`) with the colour, opacity, life and size the local puff would have had, and the kit's own cap (400) does not apply to them. Without one the kit draws its own sprites as before, with a one-time warning (deprecated). Solid debris (sparks, shards, scrap) stays local. The vehicles test area passes `host.effects`.

### Patch Changes

- 6168372: The rays that seat the windshield and rear window on the shell, `kit.probe` and `kit.surfaceAt` go through the triangle index of each mesh (`raycastIndexed` in `tri-index`): a ray visits only the blocks and triangles whose box it crosses instead of every triangle of the body, with the same triangle test as three.js, so the hits are the same (a test compares them ray by ray). A vehicle builds in about half the time; the vehicles test area tests no longer run past vitest's 60 s report timeout.
- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [455522d]
- Updated dependencies [7b77aa7]
- Updated dependencies [d97cf9f]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-shapes-three@0.3.0

## 0.5.0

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

## 0.4.7

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0

## 0.4.6

### Patch Changes

- 5a2f8e7: A car door that opens is the door itself: the first swing cuts the door's own skin out of the body and hangs it on the hinge, with its trim and side window, in place of the flat plate (the lid takes its skin too). The room moves a part's collision shape round the hinge its drawn group turns on, not round the shape's own centre, so a car door no longer stops against its own body. `sweepBox` with `ignore` also ignores the parts of an object hosted by an impl (a vehicle).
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

## 0.4.5

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0

## 0.4.4

### Patch Changes

- 30133d3: A closed door or lid is the body's own surface: the flat hinged plate over it and the dark recess under it show only while it swings open or once it has come off, so closed vehicles no longer wear flat grey panels over their curved sides.
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0

## 0.4.3

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0

## 0.4.2

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0

## 0.4.1

### Patch Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.
- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0

## 0.4.0

### Minor Changes

- d64e58a: `kit.build(key, state, { scenario })` builds a vehicle with a registered damage scenario (id or name, e.g. the fleet's `burnt`) in one call: the scenario is computed on the vehicle being built, with no probe build, and an explicit `health` / `flags` given alongside override its result. An unknown scenario damages nothing, like `zoneScenario`. `buildVehicleItem(kit, key, { scenario })` passes it through. New type `BuildZoneState`.

### Patch Changes

- bcceeaf: Building a heavily damaged vehicle (the fleet's `burnt` scenario) is about four times faster, with the same result bit for bit: the decal rays of `zoneDecals` test only the triangles of the bodywork that they can reach (instead of every triangle of the shell per ray), `zoneDent` skips the vertices and triangles outside the zone box before transforming them, and `crease` (smooth normals) hashes numbers instead of strings and keeps the face normals in one typed array.

## 0.3.0

### Minor Changes

- d610199: A normal bullet that goes through a fuel tank, a jerrycan or a gas bottle now only leaks; it no longer blows the tank up by itself. The leak lights with a spark of a
  hard round on steel, an incendiary or tracer round, a fire near (a burning part or fuel stain) or a blast, and then the usual fire and explosion run.
  `game-contracts`: `IgnitionRules`, `DEFAULT_IGNITION_RULES`, `resolveIgnitionRules`, `ignitionChance`, `fillFactor`, `sparkTargetFactor` (the container side: a fill curve where a full
  tank mostly leaks and a nearly empty one lights easiest, what a spark needs to strike, the fire near). `game-weapons`: `rules.ignition` (chance of the core and the jacket of the round,
  built from the ammo table, plus the flame of incendiary and tracer) and `ammoIgnition`; the shot carries `ignition`. `game-destruction`: `DestructionOptions.ignition`, the roll in the
  ballistic hit of a container of `gas` or `fuel`, fire near and blast. `game-vehicles`: `VehicleDestructibleOptions.fuel` (starting level) and `ignition`; the `E > 1500` rule that
  heated the tank is gone. `game-vfx`: `vehicle_leak` is now the leak without the fire and the blast, and `vehicle_leak_ignited` is the whole Garagem sequence. `game-vehicles-three`:
  `defaultEffectIds.leakIgnited`, asked when the tank catches fire.
- 3be5d21: Testes e ferramentas no three r160 (o pacote do three passa a pedir `>=0.160.0`); os goldens que o r160 muda foram regravados uma vez: torno dos pneus (ordem dos índices), cores misturadas no espaço linear, um tampo extrudado pelo earcut 2.2.4 e as cores do terreno urbano.
- c470a2c: O three do kit é o `shapeGeometries(THREE)` do game-shapes-three (com o modo leve por cima): caixas, cilindros, esferas, toros, os tornos dos pneus e as extrusões retas saem do game-shapes, iguais bit a bit e com cache por parâmetros entre veículos. Nova dependência: `@adatechnology/game-shapes-three` (embutido no IIFE).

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
- Updated dependencies [fcd0be6]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-shapes-three@0.1.1

## 0.2.0

### Minor Changes

- 1ea43bd: Modo leve e peças danificáveis (spec 001, T7.1a): `createVehicleKit({ lod })` e `kit.build(key, state, zonas, { lod: true })` desenham o mesmo veículo com menos triângulos (porte dos ganchos `[LOD]` da Frota Leve: caixa arredondada com um anel, lofts, grades e geradores do three mais grossos, interiores marcados com `skipLite`), todos os números configuráveis; desligado, nada muda e os 868 goldens da frota continuam idênticos. `kit.damageables(c, matriz?)` devolve as caixas de metal, vidro, borracha e combustível. O `game-vehicles-fleet` aplica os mesmos ganchos nas cópias locais de loft, para-lama e grade.
- 35c2caa: Módulo de teste dos veículos (spec 001, T7.1f): `createVehiclesTestModule` e `loadVehiclesTestModule` no `game-vehicles-three` põem os oito veículos do teste da Frota na sala, cada um com a própria destruição e os clipes de porta, capô e porta-malas, com os onze cenários da página do time, literais, e dois para os motoristas (`vehicles_drive_arcade`, `vehicles_drive_semi`). A bancada troca a qualidade, a pintura por semente e paleta, a direção e o piso; camadas de caixas danificáveis, zonas e eixos. Efeitos pedidos por id a `host.effects`. `buildVehicleItem` do `game-vehicles` ganha a opção `lod`. `examples/vehicles-test-area` e o módulo também na `interactables-test-area` (cenário `car_in_the_yard`).

## 0.1.12

### Patch Changes

- Updated dependencies [f49e466]
  - @adatechnology/game-contracts@0.13.0

## 0.1.11

### Patch Changes

- Updated dependencies [98ae206]
  - @adatechnology/game-contracts@0.12.0

## 0.1.10

### Patch Changes

- Updated dependencies [968d7df]
  - @adatechnology/game-contracts@0.11.0

## 0.1.9

### Patch Changes

- Updated dependencies [7fd46fb]
  - @adatechnology/game-contracts@0.10.0

## 0.1.8

### Patch Changes

- Updated dependencies [cb85470]
- Updated dependencies [6aa11f1]
  - @adatechnology/game-contracts@0.9.0

## 0.1.7

### Patch Changes

- Updated dependencies [76d15b6]
- Updated dependencies [cc182c7]
- Updated dependencies [9e58b50]
  - @adatechnology/game-contracts@0.8.0

## 0.1.6

### Patch Changes

- Updated dependencies [572f2fa]
  - @adatechnology/game-contracts@0.7.0

## 0.1.5

### Patch Changes

- Updated dependencies [bd41a66]
- Updated dependencies [16c1453]
  - @adatechnology/game-contracts@0.6.0

## 0.1.4

### Patch Changes

- Updated dependencies [d10c7f7]
- Updated dependencies [a569662]
- Updated dependencies [b3a5d99]
- Updated dependencies [9666008]
- Updated dependencies [9666008]
- Updated dependencies [f4da1a6]
- Updated dependencies [c0fcb62]
- Updated dependencies [85ac930]
  - @adatechnology/game-contracts@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [71fb367]
  - @adatechnology/game-contracts@0.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [6022fe5]
  - @adatechnology/game-contracts@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [4babeca]
- Updated dependencies [5603151]
  - @adatechnology/game-contracts@0.2.0

## 0.1.0

### Minor Changes

- b82a6c0: `@adatechnology/game-vehicles` gains `createVehicleDestructible(kit, vehicleCtx, options)`, which makes any built vehicle follow the `DestructibleImpl` of `@adatechnology/game-contracts` (new dependency, types only): every damage zone is a part with a material (steel, aluminium, glass, plastic, rubber), joints (hinge, bolt, weld, glue, clip), new mechanical parts (battery, alternator, gearbox, brakes, steering, shock absorbers, oil pan, tyres, mirrors, pillars, optional tow hitch) with locale names (`mechanics.*`), hits mapped to dent, hole, crack, ricochet, detach, leak, ignite, melt and explode events, parts that really come off and fall, hidden mechanics that change `status()`, and open/close clips for doors, hood and trunk. `buildVehicleItem` builds a vehicle for a viewer that expects the front on +z. The fleet package adds contract tests on real vehicles.
- 7e4a80e: Add `@adatechnology/game-vehicles`: a generic procedural vehicle engine for three.js (cars, trucks, buses, bikes, tanks, boats, planes and helicopters) with zone-based damage in five bands, cracking glass, particles, fluids, rollover, explosions and a damage-map UI. `createVehicleKit({ THREE, locale })` returns a per-instance kit; fleets, fuels, scenarios and texts come from plugins. Strings live in `locales/en.json` and `locales/pt-BR.json`. See MIGRATION.md for the old-to-new name table.
