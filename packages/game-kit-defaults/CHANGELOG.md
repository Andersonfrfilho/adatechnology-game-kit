# @adatechnology/game-kit-defaults

## 1.11.4

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-characters@0.9.1
  - @adatechnology/game-destruction@0.47.2
  - @adatechnology/game-items-goods@0.10.15
  - @adatechnology/game-vehicles@0.15.2
  - @adatechnology/game-audio@0.16.13
  - @adatechnology/game-crowd@0.9.4
  - @adatechnology/game-destruction-three@1.13.2
  - @adatechnology/game-fluids@0.9.4
  - @adatechnology/game-fluids-three@0.7.4
  - @adatechnology/game-interactables-household@0.12.8
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-runtime@0.3.29
  - @adatechnology/game-shapes@0.7.2
  - @adatechnology/game-terrain@0.9.31
  - @adatechnology/game-terrain-three@0.7.13
  - @adatechnology/game-urban@1.2.2
  - @adatechnology/game-vfx-three@0.12.5
  - @adatechnology/game-workers@0.1.29

## 1.11.3

### Patch Changes

- Updated dependencies [38f41a9]
- Updated dependencies [85de81b]
  - @adatechnology/game-characters@0.9.0
  - @adatechnology/game-characters-people@0.7.6
  - @adatechnology/game-crowd@0.9.3

## 1.11.2

### Patch Changes

- Updated dependencies [f1b2da2]
  - @adatechnology/game-characters@0.8.0
  - @adatechnology/game-characters-people@0.7.5
  - @adatechnology/game-crowd@0.9.2

## 1.11.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [4cc67e7]
- Updated dependencies [8247bd4]
- Updated dependencies [08898ee]
- Updated dependencies [fb023df]
- Updated dependencies [04a3905]
- Updated dependencies [c4244b7]
- Updated dependencies [a7a2af1]
- Updated dependencies [694cb53]
- Updated dependencies [5944b64]
- Updated dependencies [ed61209]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
- Updated dependencies [68ef5b0]
- Updated dependencies [5a78df9]
- Updated dependencies [f5a5a9c]
- Updated dependencies [d52512f]
- Updated dependencies [7ef05b4]
- Updated dependencies [9d80644]
- Updated dependencies [8ed9efa]
- Updated dependencies [6e19e11]
- Updated dependencies [3883793]
- Updated dependencies [8fd5fc4]
- Updated dependencies [318ffc6]
- Updated dependencies [6b95854]
- Updated dependencies [816c24d]
- Updated dependencies [b4d9983]
- Updated dependencies [6a381fe]
- Updated dependencies [bf00b24]
- Updated dependencies [fea383e]
- Updated dependencies [c6ce0af]
  - @adatechnology/game-characters@0.7.0
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-characters-people@0.7.4
  - @adatechnology/game-crowd@0.9.1
  - @adatechnology/game-audio@0.16.12
  - @adatechnology/game-destruction@0.47.1
  - @adatechnology/game-destruction-three@1.13.1
  - @adatechnology/game-fluids@0.9.3
  - @adatechnology/game-fluids-three@0.7.3
  - @adatechnology/game-interactables-household@0.12.7
  - @adatechnology/game-items-goods@0.10.14
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-runtime@0.3.28
  - @adatechnology/game-shapes@0.7.1
  - @adatechnology/game-terrain@0.9.30
  - @adatechnology/game-terrain-three@0.7.12
  - @adatechnology/game-urban@1.2.1
  - @adatechnology/game-vehicles@0.15.1
  - @adatechnology/game-vfx-three@0.12.4
  - @adatechnology/game-workers@0.1.28

## 1.11.0

### Minor Changes

- be54dff: O alcance das juntas sai do quadro principal (§14): categoria `characters.joint-reach` (`WORKER_KIND_ID.CHARACTER_JOINT_REACH`, `skeleton.jointReachKind`, também no worker do `game-kit-defaults`), com `skeleton.jointReachOf`, `skeleton.restReachOf` e `skeleton.provisionalReachOf`. A área do manequim abre com a fileira espaçada por um alcance provisório pela estatura e a reespaça uma vez, quando todos os alcances chegam; `ready()` da área espera por eles, `play.ready()` não.
- 5e5b16e: Chutes com as duas pernas e rasteira: chute frontal, lateral e circular e a rasteira em pé, de qualquer perna e guarda, feitos para o esqueleto de cada corpo e medidos em captura de movimento (CMU, 100STYLE, ACCAD: tempos, alturas, alcance, velocidade do pé, pé de apoio girando no circular, pelve sobre o pé de apoio). Os chutes são resolvidos fora do quadro (`characters.kick-keys` no worker do kit), mirados com a cinemática inversa da perna (`createKickLeg`), defendidos com antebraço, canela, passo atrás ou para o lado e pé levantado; o corpo atingido é empurrado e dobra, curva sobre a costela ou a perna cede; a rasteira derruba (pelve abaixo de 45 % da estatura em cerca de 0,27 s) ou faz tropeçar, e o corpo levanta pelos clipes de chão. No modo jogar do boneco: K, K K, Shift+K, J e Alt para a perna da frente; os lutadores também chutam o jogador.

  A queda e o tropeço ficam genéricos no SDK (`fallOf`, `staggerOf`, `FALL_MEASURED`): o contrato já tem as causas `shove`, `knockout` e `bump` documentadas; só `sweep` está feita.

- ef6ce5a: Esbarrões: causa `bump` em `fallOf`/`staggerOf` (`bumpOf`: impulso inelástico entre os dois corpos pelas massas, velocidade de fechamento, ângulo do contato e base de cada um; quem esbarra também sente; números escolhidos em `BUMP_RULES`): ombro raspado andando é um tranco do tronco que o corpo atravessa andando, esbarrão mais forte reusa o limiar e os passos do empurrão (1 a 3 passos) ou a queda dele. `createPedestrianFlow` no game-crowd: pedestres com destinos cruzados numa rua, olhar à frente e desvio (separação da horda), lapsos de atenção que geram esbarrões, quem levou olha e às vezes encara; `kinds` e `behaviour` são o ponto de extensão para hordas, tipos de zumbi e correria. Novo tipo de worker `characters.stepping-keys` (passos de cambaleio fora do quadro). Sala do boneco: bancada "Rua: pedestres (esbarrões)" 10/30/60 no modo jogar, o jogador atravessa andando ou correndo (`play.pushPlayer`), medição 10/30/60 em `docs/desempenho-pedestres-esbarroes.md`.

### Patch Changes

- Updated dependencies [9744f12]
- Updated dependencies [00cabcb]
- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [e2d3525]
- Updated dependencies [c881193]
- Updated dependencies [f41a788]
- Updated dependencies [17c5e50]
- Updated dependencies [fe0bed4]
- Updated dependencies [63df1ae]
- Updated dependencies [5e5b16e]
- Updated dependencies [4e8fee2]
- Updated dependencies [0b1a3ea]
- Updated dependencies [71ae019]
- Updated dependencies [ef6ce5a]
- Updated dependencies [e9e37a8]
- Updated dependencies [ac535d7]
- Updated dependencies [1a90353]
- Updated dependencies [d47fc7d]
- Updated dependencies [3623e5c]
- Updated dependencies [1e253c8]
- Updated dependencies [ee9b053]
- Updated dependencies [d6823d7]
- Updated dependencies [d3ddb83]
- Updated dependencies [c110922]
- Updated dependencies [e81d915]
- Updated dependencies [64cc021]
- Updated dependencies [3e41802]
- Updated dependencies [6ca0d36]
- Updated dependencies [985ed11]
- Updated dependencies [e1f0979]
- Updated dependencies [d57383c]
- Updated dependencies [ac0e219]
- Updated dependencies [8007d0a]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [851ea95]
- Updated dependencies [8b48faf]
- Updated dependencies [04548c5]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [0d2ec08]
- Updated dependencies [d19d3e4]
- Updated dependencies [217b308]
- Updated dependencies [6d18fe4]
- Updated dependencies [e14be77]
- Updated dependencies [4fab11a]
- Updated dependencies [930e652]
- Updated dependencies [0828bf6]
- Updated dependencies [54f4a66]
- Updated dependencies [d41bf31]
- Updated dependencies [6215d9a]
- Updated dependencies [c52a242]
- Updated dependencies [9974b98]
- Updated dependencies [1958995]
- Updated dependencies [53f4f27]
- Updated dependencies [2e8dc00]
- Updated dependencies [c402610]
- Updated dependencies [c4d0206]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [a3c6215]
- Updated dependencies [22f8efd]
- Updated dependencies [9120d6c]
- Updated dependencies [e8165ee]
- Updated dependencies [0e53851]
- Updated dependencies [636b05b]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [e9f4b62]
- Updated dependencies [7afc1f1]
- Updated dependencies [593a59f]
- Updated dependencies [1df776f]
- Updated dependencies [ad141a7]
- Updated dependencies [52cf9f6]
- Updated dependencies [9ed1423]
- Updated dependencies [78a0fbf]
- Updated dependencies [3013962]
- Updated dependencies [fc84838]
- Updated dependencies [626e134]
  - @adatechnology/game-characters@0.6.0
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-render-three@0.8.0
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-destruction-three@1.13.0
  - @adatechnology/game-crowd@0.9.0
  - @adatechnology/game-urban@1.2.0
  - @adatechnology/game-destruction@0.47.0
  - @adatechnology/game-vehicles@0.15.0
  - @adatechnology/game-physics@0.14.0
  - @adatechnology/game-physics-jolt@0.10.0
  - @adatechnology/game-audio@0.16.11
  - @adatechnology/game-vfx@0.25.4
  - @adatechnology/game-vfx-three@0.12.3
  - @adatechnology/game-characters-people@0.7.3
  - @adatechnology/game-fluids@0.9.2
  - @adatechnology/game-fluids-three@0.7.2
  - @adatechnology/game-interactables-household@0.12.6
  - @adatechnology/game-items-goods@0.10.13
  - @adatechnology/game-runtime@0.3.27
  - @adatechnology/game-terrain@0.9.29
  - @adatechnology/game-terrain-three@0.7.11
  - @adatechnology/game-vehicles-fleet@18.0.0
  - @adatechnology/game-workers@0.1.27

## 1.10.3

### Patch Changes

- Updated dependencies [ece2677]
- Updated dependencies [cf70d61]
- Updated dependencies [622e172]
- Updated dependencies [27b8380]
- Updated dependencies [c1a17be]
- Updated dependencies [2eea6a3]
  - @adatechnology/game-terrain@0.9.28
  - @adatechnology/game-terrain-three@0.7.10
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-destruction-three@1.12.9
  - @adatechnology/game-destruction@0.46.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-urban@1.1.0
  - @adatechnology/game-vehicles@0.14.7
  - @adatechnology/game-characters-people@0.7.1
  - @adatechnology/game-crowd@0.8.29
  - @adatechnology/game-floorplan-residential@11.0.0

## 1.10.2

### Patch Changes

- ecd8c49: The screen no longer blinks under the automatic graphics mode. Turning the sun's shadow off keeps the lights' program state (no shadow pass and no reading of the map, through uniforms and flags), so no shader program is linked again in the middle of the game, and the wait of a shader warm-up is no longer counted by the tuner as the cost of a frame.
- Updated dependencies [ecd8c49]
- Updated dependencies [ecd8c49]
  - @adatechnology/game-render-three@0.7.4
  - @adatechnology/game-graphics-three@0.1.1

## 1.10.1

### Patch Changes

- Updated dependencies [3504524]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [8fd184a]
- Updated dependencies [d651052]
- Updated dependencies [0ade197]
  - @adatechnology/game-destruction@0.45.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-destruction-three@1.12.8
  - @adatechnology/game-items-goods@0.10.12
  - @adatechnology/game-terrain@0.9.27
  - @adatechnology/game-audio@0.16.10
  - @adatechnology/game-crowd@0.8.28
  - @adatechnology/game-fluids@0.9.1
  - @adatechnology/game-fluids-three@0.7.1
  - @adatechnology/game-interactables-household@0.12.5
  - @adatechnology/game-render-three@0.7.3
  - @adatechnology/game-runtime@0.3.26
  - @adatechnology/game-shapes@0.5.18
  - @adatechnology/game-terrain-three@0.7.9
  - @adatechnology/game-urban@1.0.3
  - @adatechnology/game-vehicles@0.14.6
  - @adatechnology/game-vfx-three@0.12.2
  - @adatechnology/game-workers@0.1.26
  - @adatechnology/game-vegetation-species@0.4.1

## 1.10.0

### Minor Changes

- 4de27b9: Liquid lies where it lands: pools join only when they touch (`mergeDistance` is now the gap bridged, default 0), a pool is drawn as thick as `stainThickness` says with a rounded edge and follows the ground under it, and the test room no longer lays a flat floor surface over its ground (`groundPorosity` says how much the ground soaks up).

### Patch Changes

- Updated dependencies [4de27b9]
- Updated dependencies [19d5fab]
  - @adatechnology/game-fluids@0.9.0
  - @adatechnology/game-fluids-three@0.7.0
  - @adatechnology/game-interactables-household@0.12.4
  - @adatechnology/game-items-goods@0.10.11

## 1.9.1

### Patch Changes

- Updated dependencies [5aa022f]
- Updated dependencies [a4318d1]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-destruction-three@1.12.7
  - @adatechnology/game-interactables-household@0.12.3
  - @adatechnology/game-destruction@0.44.3
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-urban@1.0.2
  - @adatechnology/game-audio@0.16.9
  - @adatechnology/game-crowd@0.8.27
  - @adatechnology/game-fluids@0.8.10
  - @adatechnology/game-fluids-three@0.6.31
  - @adatechnology/game-items-goods@0.10.10
  - @adatechnology/game-render-three@0.7.2
  - @adatechnology/game-runtime@0.3.25
  - @adatechnology/game-shapes@0.5.17
  - @adatechnology/game-terrain@0.9.26
  - @adatechnology/game-terrain-three@0.7.8
  - @adatechnology/game-vehicles@0.14.5
  - @adatechnology/game-vfx-three@0.12.1
  - @adatechnology/game-workers@0.1.25

## 1.9.0

### Minor Changes

- b62b498: Every fire draws its flames and smoke in the one puff layer, the Lab's faceted 3D standard: the lasting fires (hearth, campfire, burning parts, cars, a molotov's burning stain) no longer go to a second soft see-through layer (`vfx-puffs-soft`). Removed `Puff.soft`, `LASTING_SMOKE_OPACITY` and `VfxRendererOptions.lastingSmokeOpacity`; the lasting fire keeps its flames and light sized by what burns.

  The look of that layer is configured by `VfxRendererOptions.puffLook` (`PuffLook`: `flameOpacity`, `smokeOpacity`, `writesDepth`, `detail`; default the Lab's opaque faceted look) and `KitWorldOptions.fireLook`; the preset `LIGHT_SMOKE` gives the light translucent smoke of checklist 10.16.

### Patch Changes

- Updated dependencies [cd62457]
- Updated dependencies [b62b498]
  - @adatechnology/game-characters-people@0.7.0
  - @adatechnology/game-vfx@0.25.1
  - @adatechnology/game-vfx-three@0.12.0
  - @adatechnology/game-crowd@0.8.26
  - @adatechnology/game-destruction-three@1.12.5
  - @adatechnology/game-fluids-three@0.6.30

## 1.8.3

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-audio@0.16.8
  - @adatechnology/game-crowd@0.8.25
  - @adatechnology/game-destruction@0.44.1
  - @adatechnology/game-destruction-three@1.12.4
  - @adatechnology/game-fluids@0.8.9
  - @adatechnology/game-fluids-three@0.6.29
  - @adatechnology/game-interactables-household@0.12.1
  - @adatechnology/game-items-goods@0.10.9
  - @adatechnology/game-render-three@0.7.1
  - @adatechnology/game-runtime@0.3.24
  - @adatechnology/game-shapes@0.5.16
  - @adatechnology/game-terrain@0.9.25
  - @adatechnology/game-terrain-three@0.7.7
  - @adatechnology/game-urban@1.0.1
  - @adatechnology/game-vehicles@0.14.4
  - @adatechnology/game-vfx-three@0.11.19
  - @adatechnology/game-workers@0.1.24

## 1.8.2

### Patch Changes

- Updated dependencies [9f6c698]
  - @adatechnology/game-physics@0.13.0
  - @adatechnology/game-physics-jolt@0.9.0
  - @adatechnology/game-destruction-three@1.12.3
  - @adatechnology/game-crowd@0.8.24

## 1.8.1

### Patch Changes

- Updated dependencies [87cf302]
- Updated dependencies [b48e019]
- Updated dependencies [7023b19]
- Updated dependencies [62e8b6a]
- Updated dependencies [4aa9ce5]
- Updated dependencies [4bb1cef]
- Updated dependencies [8f92f2f]
- Updated dependencies [741ddab]
- Updated dependencies [fad33c8]
- Updated dependencies [594ff13]
- Updated dependencies [dc97a9e]
- Updated dependencies [d34a01b]
- Updated dependencies [49cd170]
- Updated dependencies [81fa24d]
- Updated dependencies [fd3b09f]
- Updated dependencies [46f0787]
- Updated dependencies [499d75c]
- Updated dependencies [f9b37c3]
- Updated dependencies [851e2d1]
- Updated dependencies [c6f8819]
- Updated dependencies [a485465]
- Updated dependencies [f46ccd5]
- Updated dependencies [5964d4d]
- Updated dependencies [8623a7d]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-fluids-three@0.6.28
  - @adatechnology/game-vfx@0.25.0
  - @adatechnology/game-destruction-three@1.12.2
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-interactables-household@0.12.0
  - @adatechnology/game-audio@0.16.7
  - @adatechnology/game-destruction@0.44.0
  - @adatechnology/game-vegetation-species@0.4.0
  - @adatechnology/game-vehicles@0.14.2
  - @adatechnology/game-vfx-three@0.11.18
  - @adatechnology/game-urban@1.0.0
  - @adatechnology/game-items-goods@0.10.8
  - @adatechnology/game-crowd@0.8.23
  - @adatechnology/game-fluids@0.8.8
  - @adatechnology/game-runtime@0.3.23
  - @adatechnology/game-shapes@0.5.15
  - @adatechnology/game-terrain@0.9.24
  - @adatechnology/game-terrain-three@0.7.6
  - @adatechnology/game-workers@0.1.23

## 1.8.0

### Minor Changes

- ca75301: Todo módulo e toda área carregada é aquecida antes do primeiro desenho que a mostra (spec 024, P1): `KitWorld.invalidateWarmUp()` marca que entrou conteúdo, e no quadro seguinte o desenho do host liga os programas e desenha a cena antes de qualquer outro desenho (motivo `content_added` no `onWarmUp`). `WarmupOptions.scope: 'scene'` pula os efeitos e texturas, que a primeira passada já fez. A sala chama a marca ao fim de `loadModule`/`loadModuleAsync` e de `openArea`/`openAreaAsync`, sem saber qual é o módulo. `KitWorld.holdDraws()` segura o desenho enquanto um trabalho enche o mundo aos poucos (`loadModuleAsync`, `openAreaAsync`) e a soltura marca o conteúdo para aquecer. `invalidateWarmUp` e `holdDraws` são membros novos de `KitWorld`: um `KitWorld` feito à mão fora do repositório precisa deles. A desfazer de `forceDraws` só zera a contagem que ele mesmo pôs.

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0
  - @adatechnology/game-destruction-three@1.12.1
  - @adatechnology/game-vfx-three@0.11.17

## 1.7.0

### Minor Changes

- f76943c: Catálogo da casa no SDK (spec 024, G0): `houseCatalogueCases(content)` em `@adatechnology/game-floorplan-three/testing` lista todo caso do que uma casa do kit tem (os tipos interativos, os móveis da planta pelos dois caminhos do §17, as espécies que a casa desenha e os achados), a mesma lista que a sala `?area=house_complete` põe e que as guardas de catálogo percorrem. O conteúdo vem por opção; o padrão do kit é `defaultHouseCatalogueContent()` de `@adatechnology/game-kit-defaults` (que passa a depender de `game-interactables-household` e `game-items-goods`). Carro, carro pequeno, moto, bicicleta e edícula deixam de ser móveis da sala. As tabelas de espécies da vegetação da casa saem para `houseVegetationMaps()`, sem mudar o desenho.
- be385b3: O veículo tem duas formas no motor, como no GTA V, no Frostbite e no BeamNG: o casco (centenas de cascos convexos) encontra o chão, as paredes, as pessoas, os objetos e os outros cascos, e o que voa de uma explosão encontra poucas caixas no lugar dele. Camadas novas em `LAYERS`/`LAYER_PAIRS`: `vehicleProxy` (as caixas do `DestructibleImpl.proxy` num corpo com a massa do casco, sem gravidade, levado por velocidade até o casco a cada passo, `createProxyFollower`; encontra só `debris`; o que ele não consegue empurrar o segura, e ele volta ao casco a no máximo 0,15 m/s enquanto algo o toca, sem arremessar a peça), `vehicleStandIn` (as mesmas caixas num carro parado do host, cujos pedaços são corpos fixos; encontra o casco de outro veículo, `debris` e `rubble`), `vehiclePiece` (pedaço fixo desenhado de um carro parado; segura pessoa, objeto e corpo, e nenhum casco nem destroço o lê) e `speck` (pedaço menor que `SPECK_SIDE`, `debrisLayerOf`; só o chão fixo e `rubble`). `debris` não encontra mais casco; a peça que se solta do carro é `debris` e encontra as caixas. `FIXED_LAYERS` diz o que é mundo fixo (atrito, penetração, mão). Consulta sem camadas e sonda de roda não veem as caixas: tiro, sonda e pneu leem a forma desenhada. `DestructibleImpl.collidesAs: 'vehicle'` diz que o impl é um veículo; `HostedSolid.vehicle` e `StaticSolid.vehicle` marcam pedaço e caixa (sem proxy, os pedaços continuam mundo fixo). `BodyDesc.sleep` faz um corpo dormir pela própria regra (`SPECK_SLEEP` para o speck); `BodyDesc.gravityFactor` diz quanto da gravidade puxa o corpo. Para o jogador: o casco de um carro deixa de ler as malhas de outro carro parado (o caso que custava ~280 ms por passo), o destroço bate nas caixas do carro e não no desenho (pode parar um pouco fora da lataria), e lasca pequena atravessa carro e pessoa e cai no chão.

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-physics@0.12.0
  - @adatechnology/game-physics-jolt@0.8.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-destruction@0.43.0
  - @adatechnology/game-destruction-three@1.12.0
  - @adatechnology/game-vehicles@0.14.0
  - @adatechnology/game-crowd@0.8.22
  - @adatechnology/game-vehicles-fleet@17.0.0
  - @adatechnology/game-audio@0.16.6
  - @adatechnology/game-fluids@0.8.7
  - @adatechnology/game-fluids-three@0.6.27
  - @adatechnology/game-interactables-household@0.11.8
  - @adatechnology/game-items-goods@0.10.7
  - @adatechnology/game-render-three@0.5.14
  - @adatechnology/game-runtime@0.3.22
  - @adatechnology/game-shapes@0.5.14
  - @adatechnology/game-terrain@0.9.23
  - @adatechnology/game-terrain-three@0.7.5
  - @adatechnology/game-urban@0.9.5
  - @adatechnology/game-vfx-three@0.11.16
  - @adatechnology/game-workers@0.1.22

## 1.6.3

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-destruction@0.42.0
  - @adatechnology/game-destruction-three@1.11.0
  - @adatechnology/game-vfx@0.24.0
  - @adatechnology/game-vehicles@0.13.0
  - @adatechnology/game-audio@0.16.5
  - @adatechnology/game-crowd@0.8.21
  - @adatechnology/game-fluids@0.8.6
  - @adatechnology/game-fluids-three@0.6.26
  - @adatechnology/game-render-three@0.5.13
  - @adatechnology/game-runtime@0.3.21
  - @adatechnology/game-shapes@0.5.13
  - @adatechnology/game-terrain@0.9.22
  - @adatechnology/game-terrain-three@0.7.4
  - @adatechnology/game-urban@0.9.4
  - @adatechnology/game-vehicles-fleet@16.0.0
  - @adatechnology/game-vfx-three@0.11.15
  - @adatechnology/game-workers@0.1.21

## 1.6.2

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-destruction@0.41.0
  - @adatechnology/game-destruction-three@1.10.13
  - @adatechnology/game-audio@0.16.4
  - @adatechnology/game-crowd@0.8.20
  - @adatechnology/game-fluids@0.8.5
  - @adatechnology/game-fluids-three@0.6.25
  - @adatechnology/game-render-three@0.5.12
  - @adatechnology/game-runtime@0.3.20
  - @adatechnology/game-shapes@0.5.12
  - @adatechnology/game-terrain@0.9.21
  - @adatechnology/game-terrain-three@0.7.3
  - @adatechnology/game-urban@0.9.3
  - @adatechnology/game-vehicles@0.12.1
  - @adatechnology/game-vfx-three@0.11.14
  - @adatechnology/game-workers@0.1.20

## 1.6.1

### Patch Changes

- ffb9128: Explosão no chão deixa a cratera à vista. O host diz o que o chão rasgado joga (`VfxOptions.groundDebrisAt`, cores das camadas): com isso, os pedaços da explosão, os da borda e as pedras marcadas na borda saem pequenos (até `GROUND_PIECE_MAX_SIDE`, 14 cm), na cor das camadas do chão e caem em volta do buraco, nunca por cima. O invólucro de botijão, barril, tanque e bomba (`chunks.casing`) segue com a cor e o tamanho do catálogo. Sem o gancho, sobre a água ou com a explosão no alto, tudo sai como antes. O `createKitWorld` liga o gancho ao terreno (`terrainDebrisAt`). `TERRAIN_PIECE_SHAPE` passa a ser exportado.
- Updated dependencies [ffb9128]
  - @adatechnology/game-vfx@0.23.0
  - @adatechnology/game-vfx-three@0.11.13
  - @adatechnology/game-terrain-three@0.7.2
  - @adatechnology/game-destruction-three@1.10.12
  - @adatechnology/game-fluids-three@0.6.24

## 1.6.0

### Minor Changes

- fd5d541: Cascos de colisão estáveis a mudanças locais: cada peça do veículo é dividida sozinha até nenhum casco flutuar mais que o nível do modelo (`hullLevel`, `fleetHullLevelOf`, `DivisionLimits.level`), então mudar uma peça muda só os cascos dela (antes a divisão seguia uma ordem global até o teto da classe e redistribuía os cortes pelo carro inteiro). O corte fica entre o eixo cujas metades somam a menor caixa e o maior lado, o que deixar as metades flutuando menos (`cutsOf`), e a área flutuante é amostrada com passos proporcionais à aresta (25 cm até arestas de 1,5 m, no máximo 6 passos por aresta). `planDivision` passa a receber `{ maxHulls, level }` no lugar do número de cascos.

### Patch Changes

- Updated dependencies [fd5d541]
  - @adatechnology/game-vehicles@0.12.0
  - @adatechnology/game-vehicles-fleet@15.0.0
  - @adatechnology/game-urban@0.9.2

## 1.5.2

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-audio@0.16.3
  - @adatechnology/game-crowd@0.8.19
  - @adatechnology/game-destruction@0.40.2
  - @adatechnology/game-destruction-three@1.10.11
  - @adatechnology/game-fluids@0.8.4
  - @adatechnology/game-fluids-three@0.6.23
  - @adatechnology/game-render-three@0.5.11
  - @adatechnology/game-runtime@0.3.19
  - @adatechnology/game-shapes@0.5.11
  - @adatechnology/game-terrain@0.9.20
  - @adatechnology/game-terrain-three@0.7.1
  - @adatechnology/game-urban@0.9.1
  - @adatechnology/game-vehicles@0.11.4
  - @adatechnology/game-vfx-three@0.11.12
  - @adatechnology/game-workers@0.1.19

## 1.5.1

### Patch Changes

- Updated dependencies [93fd867]
- Updated dependencies [54cef9d]
- Updated dependencies [1d8e2d4]
  - @adatechnology/game-terrain-three@0.7.0
  - @adatechnology/game-urban@0.9.0
  - @adatechnology/game-vegetation-species@0.3.0
  - @adatechnology/game-vehicles-fleet@14.1.0

## 1.5.0

### Minor Changes

- O destroço grande de efeito (capô, porta, roda, laje de um desabamento) vira corpo do mundo: `WorkshopEngine.setRigidDebris` recebe um `EffectRigidDebris` (no desenho do `RigidDebris` do `game-destruction-three`, sem malha), e a peça com `mass`/`material` na receita, ou com lado de 0,3 m ou mais, é movida por um corpo do host; o pool copia a pose, mantém a vida e o desaparecimento e devolve o corpo. No máximo 12 corpos vivos; o que passa disso segue no integrador leve e conta em `rigidOverflow`. `game-kit-defaults` empresta os corpos do motor (camada `debris`) a toda oficina do mundo do kit (`lendEffectBodies`). Receitas do capô, da porta, da roda e da tampa do barril com massa e material do SDK.

### Patch Changes

- Updated dependencies [c2ccf16]
- Updated dependencies
- Updated dependencies [ed9920b]
  - @adatechnology/game-vfx@0.22.0
  - @adatechnology/game-urban@0.8.0
  - @adatechnology/game-destruction-three@1.10.8
  - @adatechnology/game-fluids-three@0.6.22
  - @adatechnology/game-vfx-three@0.11.11

## 1.4.13

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-destruction@0.40.0
  - @adatechnology/game-audio@0.16.2
  - @adatechnology/game-crowd@0.8.18
  - @adatechnology/game-destruction-three@1.10.6
  - @adatechnology/game-fluids@0.8.3
  - @adatechnology/game-fluids-three@0.6.21
  - @adatechnology/game-render-three@0.5.10
  - @adatechnology/game-runtime@0.3.18
  - @adatechnology/game-shapes@0.5.10
  - @adatechnology/game-terrain@0.9.19
  - @adatechnology/game-terrain-three@0.6.21
  - @adatechnology/game-urban@0.7.16
  - @adatechnology/game-vehicles@0.11.2
  - @adatechnology/game-vfx-three@0.11.10
  - @adatechnology/game-workers@0.1.18

## 1.4.12

### Patch Changes

- Updated dependencies [8d2de71]
  - @adatechnology/game-destruction@0.39.0
  - @adatechnology/game-destruction-three@1.10.5

## 1.4.11

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-audio@0.16.1
  - @adatechnology/game-crowd@0.8.17
  - @adatechnology/game-destruction@0.38.3
  - @adatechnology/game-destruction-three@1.10.4
  - @adatechnology/game-fluids@0.8.2
  - @adatechnology/game-fluids-three@0.6.20
  - @adatechnology/game-render-three@0.5.9
  - @adatechnology/game-runtime@0.3.17
  - @adatechnology/game-shapes@0.5.9
  - @adatechnology/game-terrain@0.9.18
  - @adatechnology/game-terrain-three@0.6.20
  - @adatechnology/game-urban@0.7.15
  - @adatechnology/game-vehicles@0.11.1
  - @adatechnology/game-vfx-three@0.11.9
  - @adatechnology/game-workers@0.1.17

## 1.4.10

### Patch Changes

- Updated dependencies [9405144]
- Updated dependencies [9405144]
  - @adatechnology/game-audio@0.16.0
  - @adatechnology/game-vfx@0.21.0
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-vehicles@0.11.0
  - @adatechnology/game-crowd@0.8.16
  - @adatechnology/game-destruction-three@1.10.3
  - @adatechnology/game-fluids-three@0.6.19
  - @adatechnology/game-vfx-three@0.11.8
  - @adatechnology/game-destruction@0.38.2
  - @adatechnology/game-fluids@0.8.1
  - @adatechnology/game-render-three@0.5.8
  - @adatechnology/game-runtime@0.3.16
  - @adatechnology/game-shapes@0.5.8
  - @adatechnology/game-terrain@0.9.17
  - @adatechnology/game-terrain-three@0.6.19
  - @adatechnology/game-urban@0.7.14
  - @adatechnology/game-vehicles-fleet@14.0.0
  - @adatechnology/game-workers@0.1.16

## 1.4.9

### Patch Changes

- Updated dependencies [ba73da5]
  - @adatechnology/game-floorplan-residential@10.0.0
  - @adatechnology/game-urban@0.7.13

## 1.4.8

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-fluids@0.8.0
  - @adatechnology/game-audio@0.15.15
  - @adatechnology/game-crowd@0.8.15
  - @adatechnology/game-destruction@0.38.1
  - @adatechnology/game-destruction-three@1.10.2
  - @adatechnology/game-fluids-three@0.6.18
  - @adatechnology/game-render-three@0.5.7
  - @adatechnology/game-runtime@0.3.15
  - @adatechnology/game-shapes@0.5.7
  - @adatechnology/game-terrain@0.9.16
  - @adatechnology/game-terrain-three@0.6.18
  - @adatechnology/game-urban@0.7.12
  - @adatechnology/game-vehicles@0.10.1
  - @adatechnology/game-vfx-three@0.11.6
  - @adatechnology/game-workers@0.1.15

## 1.4.7

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [950fc0c]
- Updated dependencies [e413bdc]
- Updated dependencies [eda6584]
- Updated dependencies [e3e0eab]
- Updated dependencies [e413bdc]
- Updated dependencies [e3e0eab]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [1c62d58]
- Updated dependencies [e02f71e]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-vehicles@0.10.0
  - @adatechnology/game-destruction@0.38.0
  - @adatechnology/game-destruction-three@1.10.1
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-vehicles-fleet@13.0.0
  - @adatechnology/game-terrain@0.9.15
  - @adatechnology/game-audio@0.15.14
  - @adatechnology/game-crowd@0.8.14
  - @adatechnology/game-fluids@0.7.4
  - @adatechnology/game-fluids-three@0.6.17
  - @adatechnology/game-render-three@0.5.6
  - @adatechnology/game-runtime@0.3.14
  - @adatechnology/game-shapes@0.5.6
  - @adatechnology/game-terrain-three@0.6.17
  - @adatechnology/game-urban@0.7.11
  - @adatechnology/game-vfx-three@0.11.5
  - @adatechnology/game-workers@0.1.14

## 1.4.6

### Patch Changes

- Updated dependencies [9dab642]
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [cde4203]
- Updated dependencies [dfd7dd2]
- Updated dependencies [9dab642]
- Updated dependencies [7a446c4]
- Updated dependencies [7a446c4]
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [9dab642]
- Updated dependencies [da7db57]
- Updated dependencies [61122e9]
- Updated dependencies [9b4aa81]
- Updated dependencies [b9a1ce3]
- Updated dependencies [9a185c8]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-physics-jolt@0.7.8
  - @adatechnology/game-destruction-three@1.10.0
  - @adatechnology/game-destruction@0.37.0
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-physics@0.11.2
  - @adatechnology/game-floorplan-residential@9.0.0
  - @adatechnology/game-vehicles@0.9.1
  - @adatechnology/game-terrain@0.9.14
  - @adatechnology/game-audio@0.15.13
  - @adatechnology/game-crowd@0.8.13
  - @adatechnology/game-fluids@0.7.3
  - @adatechnology/game-fluids-three@0.6.16
  - @adatechnology/game-render-three@0.5.5
  - @adatechnology/game-runtime@0.3.13
  - @adatechnology/game-shapes@0.5.5
  - @adatechnology/game-terrain-three@0.6.16
  - @adatechnology/game-urban@0.7.10
  - @adatechnology/game-vfx-three@0.11.4
  - @adatechnology/game-workers@0.1.13

## 1.4.5

### Patch Changes

- Updated dependencies [c090e0b]
- Updated dependencies [991b2e8]
- Updated dependencies [991b2e8]
- Updated dependencies [3e98ad6]
- Updated dependencies [991b2e8]
- Updated dependencies [991b2e8]
  - @adatechnology/game-terrain@0.9.13
  - @adatechnology/game-terrain-three@0.6.15
  - @adatechnology/game-destruction-three@1.9.2
  - @adatechnology/game-vehicles@0.9.0
  - @adatechnology/game-destruction@0.36.1
  - @adatechnology/game-vehicles-fleet@12.0.0
  - @adatechnology/game-vfx@0.20.0
  - @adatechnology/game-urban@0.7.9
  - @adatechnology/game-fluids-three@0.6.15
  - @adatechnology/game-vfx-three@0.11.3

## 1.4.4

### Patch Changes

- Updated dependencies [3421cd0]
- Updated dependencies [3421cd0]
  - @adatechnology/game-vfx@0.19.0
  - @adatechnology/game-vfx-three@0.11.2
  - @adatechnology/game-destruction-three@1.9.1
  - @adatechnology/game-fluids-three@0.6.14

## 1.4.3

### Patch Changes

- Updated dependencies [ce48cb8]
- Updated dependencies [ce48cb8]
  - @adatechnology/game-destruction@0.36.0
  - @adatechnology/game-destruction-three@1.9.0

## 1.4.2

### Patch Changes

- Updated dependencies [033113e]
- Updated dependencies [872bbaa]
- Updated dependencies [1a70d56]
- Updated dependencies [dfd7de2]
- Updated dependencies [ab8be54]
  - @adatechnology/game-destruction-three@1.8.1
  - @adatechnology/game-vfx@0.18.0
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-destruction@0.35.0
  - @adatechnology/game-fluids-three@0.6.13
  - @adatechnology/game-vfx-three@0.11.1
  - @adatechnology/game-audio@0.15.12
  - @adatechnology/game-crowd@0.8.12
  - @adatechnology/game-fluids@0.7.2
  - @adatechnology/game-render-three@0.5.4
  - @adatechnology/game-runtime@0.3.12
  - @adatechnology/game-shapes@0.5.4
  - @adatechnology/game-terrain@0.9.12
  - @adatechnology/game-terrain-three@0.6.14
  - @adatechnology/game-urban@0.7.8
  - @adatechnology/game-vehicles@0.8.10
  - @adatechnology/game-workers@0.1.12

## 1.4.1

### Patch Changes

- Updated dependencies [b0a9d3a]
  - @adatechnology/game-destruction@0.34.0
  - @adatechnology/game-destruction-three@1.8.0
  - @adatechnology/game-physics@0.11.1
  - @adatechnology/game-physics-jolt@0.7.6

## 1.4.0

### Minor Changes

- af0af77: Switch "Placa de vídeo: economia / alto desempenho" na BANCADA da sala (recarrega pedindo a GPU escolhida e mostra a que entrou de fato); o kit cria o renderer
  pedindo alto desempenho por padrão (`KitWorldOptions.powerPreference`). Quando o navegador ignora o pedido (o Chrome no Linux), o switch diz isso e dá o comando
  testado para abrir o Chrome na NVIDIA, com botão de copiar. Uma sala que não consegue criar o contexto WebGL diz isso na tela de carregamento (`explainingBootErrors`).

## 1.3.0

### Minor Changes

- 0a03250: O registro diz em que GPU a sala desenha: linha `gpu` no começo da sessão (nome, tipo, WebGL e limites), o nome em toda linha de desempenho e de travada, linha
  na BANCADA e aviso `gpu_weaker` com o comando para abrir o Chrome na placa quando a página desenha na integrada e a máquina tem uma dedicada parada (o servidor
  de dev informa as placas em `GET /__room-gpus`). O aquecimento de shaders diz se é o da cena carregada ou uma troca de luzes durante o jogo (`KitWarmUpEvent.reason`).

## 1.2.0

### Minor Changes

- 06cda47: O quadro lento diz onde foi o tempo do desenho: `render.before`, `render.main`, `render.extra` e `render.after` medidos pelo `systemProbe`, quantos programas WebGL ele
  ligou e as fases do próprio quadro. O aquecimento de shaders que a troca de luzes da cena dispara vira linha do registro (`KitWorldStartOptions.onWarmUp`): por que
  começou (luzes encontradas, esperadas e as fora do orçamento) e quanto durou.

## 1.1.6

### Patch Changes

- Updated dependencies [af6b0b0]
- Updated dependencies [ba6dbbc]
- Updated dependencies [ba6dbbc]
  - @adatechnology/game-vfx-three@0.11.0
  - @adatechnology/game-vfx@0.17.0
  - @adatechnology/game-destruction-three@1.7.5
  - @adatechnology/game-destruction@0.33.1
  - @adatechnology/game-fluids-three@0.6.12

## 1.1.5

### Patch Changes

- Updated dependencies [9c5ff84]
- Updated dependencies [32696c4]
  - @adatechnology/game-destruction-three@1.7.4
  - @adatechnology/game-destruction@0.33.0

## 1.1.4

### Patch Changes

- Updated dependencies [a2bf6b3]
- Updated dependencies [90056ac]
  - @adatechnology/game-destruction-three@1.7.3
  - @adatechnology/game-destruction@0.32.0

## 1.1.3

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
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-destruction@0.31.0
  - @adatechnology/game-destruction-three@1.7.0
  - @adatechnology/game-audio@0.15.11
  - @adatechnology/game-crowd@0.8.11
  - @adatechnology/game-fluids@0.7.1
  - @adatechnology/game-fluids-three@0.6.11
  - @adatechnology/game-render-three@0.5.3
  - @adatechnology/game-runtime@0.3.11
  - @adatechnology/game-shapes@0.5.3
  - @adatechnology/game-terrain@0.9.11
  - @adatechnology/game-terrain-three@0.6.13
  - @adatechnology/game-urban@0.7.7
  - @adatechnology/game-vehicles@0.8.8
  - @adatechnology/game-vfx-three@0.10.15
  - @adatechnology/game-workers@0.1.11

## 1.1.2

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-fluids@0.7.0
  - @adatechnology/game-destruction-three@1.6.0
  - @adatechnology/game-audio@0.15.10
  - @adatechnology/game-crowd@0.8.10
  - @adatechnology/game-destruction@0.30.5
  - @adatechnology/game-fluids-three@0.6.10
  - @adatechnology/game-render-three@0.5.2
  - @adatechnology/game-runtime@0.3.10
  - @adatechnology/game-shapes@0.5.2
  - @adatechnology/game-terrain@0.9.10
  - @adatechnology/game-terrain-three@0.6.12
  - @adatechnology/game-urban@0.7.6
  - @adatechnology/game-vehicles@0.8.7
  - @adatechnology/game-vfx-three@0.10.14
  - @adatechnology/game-workers@0.1.10

## 1.1.1

### Patch Changes

- Updated dependencies [20d17af]
- Updated dependencies [db33f2b]
- Updated dependencies [e3b2b15]
- Updated dependencies [573f20a]
  - @adatechnology/game-destruction@0.30.4
  - @adatechnology/game-destruction-three@1.4.0
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-audio@0.15.9
  - @adatechnology/game-crowd@0.8.9
  - @adatechnology/game-fluids@0.6.14
  - @adatechnology/game-fluids-three@0.6.9
  - @adatechnology/game-render-three@0.5.1
  - @adatechnology/game-runtime@0.3.9
  - @adatechnology/game-shapes@0.5.1
  - @adatechnology/game-terrain@0.9.9
  - @adatechnology/game-terrain-three@0.6.11
  - @adatechnology/game-urban@0.7.5
  - @adatechnology/game-vehicles@0.8.6
  - @adatechnology/game-vfx-three@0.10.13
  - @adatechnology/game-workers@0.1.9

## 1.1.0

### Minor Changes

- 8f1c8b7: As regras do kit que movem uma peça por conta própria (`goOverIfBalanced`, `checkUndermined`, `loosenIfFootless`, `topple`) passam por um ponto único com o
  nome da regra e são medidas por uma régua de energia (`KitEnergyLedger`): o que cada uma dá é contado (`renderer.kitEnergy()`) e, quando passa da queda da
  própria peça, avisado (`RendererOptions.onKitEnergy`, evento `kitEnergy` no `game-kit-defaults`). A sala registra `check`/`fail` com
  `invariant: kit_energy`. Nada é cortado: o comportamento das regras não muda.

### Patch Changes

- Updated dependencies [8f1c8b7]
  - @adatechnology/game-destruction-three@1.3.0

## 1.0.3

### Patch Changes

- Updated dependencies [03afe1d]
- Updated dependencies [58ea189]
  - @adatechnology/game-physics@0.11.0
  - @adatechnology/game-physics-jolt@0.7.5
  - @adatechnology/game-destruction-three@1.2.0
  - @adatechnology/game-vehicles@0.8.3
  - @adatechnology/game-crowd@0.8.8

## 1.0.2

### Patch Changes

- Updated dependencies [e82bdba]
  - @adatechnology/game-characters-people@0.6.0

## 1.0.1

### Patch Changes

- cce7ba2: Móvel solto que perde o piso sob um pé (furo de tiro, cova, cratera) volta a olhar os pés: se os que ainda apoiam não seguram o centro, vira peça e tomba para o buraco (`onLoosened` com causa `ground`).
- 9a371a1: `warmUpAsync` no mundo do kit e na sala (`room.warmUpAsync()`): o aquecimento em várias tarefas para uma tela de carregamento esperar. A página da sala usa essa versão no fim da carga ("Preparando a imagem…"); a síncrona travava ~10 s numa tarefa só.
- 5c3c88c: Aquecimento de shaders em várias tarefas (`ProgramWarmup.warmUpAsync`): cada estado de neblina é linkado em paralelo (`compileAsync`) antes de ser desenhado, e cada estado, efeito e lote de programas ganha a própria tarefa. O host do mundo (`createKitWorld`) usa a versão assíncrona e não desenha mais nada enquanto ela roda. O aquecimento desliga `checkShaderErrors` do three (três leituras de log síncronas por programa, 19 s na carga da sala) e confere o `LINK_STATUS` de cada programa. Na carga da sala de teste, a tarefa única de 21 a 25 s some (o navegador mostrava "Página sem resposta").
- Updated dependencies [1435810]
- Updated dependencies [013367c]
- Updated dependencies [cce7ba2]
- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-shapes@0.5.0
  - @adatechnology/game-destruction-three@1.1.0
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-characters-people@0.5.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-audio@0.15.8
  - @adatechnology/game-crowd@0.8.7
  - @adatechnology/game-destruction@0.30.2
  - @adatechnology/game-fluids@0.6.13
  - @adatechnology/game-fluids-three@0.6.8
  - @adatechnology/game-runtime@0.3.8
  - @adatechnology/game-terrain@0.9.8
  - @adatechnology/game-terrain-three@0.6.10
  - @adatechnology/game-urban@0.7.4
  - @adatechnology/game-vehicles@0.8.1
  - @adatechnology/game-vfx-three@0.10.12
  - @adatechnology/game-workers@0.1.8

## 1.0.0

### Major Changes

- 63518cd: `physics: 'own'` saiu de `createKitWorld`/`createKitWorldSync` (`PhysicsChoice`, `GivenPhysicsChoice`, `KitWorldPhysics.pieces` e `info.kind`). Migração: o padrão segue `'jolt'`; para um motor do jogo passe um `PhysicsLoop` (ou um `SeamWorld` que o jogo passa o passo). `createKitWorldSync` sempre exige um `PhysicsLoop` ou `SeamWorld`.

### Patch Changes

- Updated dependencies [568ed1a]
- Updated dependencies [63518cd]
  - @adatechnology/game-contracts@0.43.1
  - @adatechnology/game-destruction-three@1.0.0

## 0.6.2

### Patch Changes

- 183ef45: Quatro defeitos do caminho do motor, achados ao tirar o `own` dos testes de sala. `game-destruction-three`: uma peça fixa que passa de caixa a malha (a chapa que entorta) ia para o lugar da caixa mais o centro dela, longe do que está desenhado (`EngineStatics.reshape` põe a malha na origem); o broad phase dos raios também encontra a caixa em volta das malhas de um objeto (uma copa de folhas fica até 1,2 m abaixo da caixa que o mundo testa, e o raio que só toca a caixa não achava o objeto); `heldIgnores` novo (opção do renderer e das peças): o corpo que a peça na mão atravessa. `game-kit-defaults`: `debris.heldIgnores` repassa a opção. `game-test-room`: o que o jogador carrega atravessa o corpo dele (uma peça mais larga que o alcance do braço o empurrava para fora), e as coisas que nascem sem posição se espalham em fileiras de cinco (a sexta em diante nascia em cima da primeira). Sem motor (`own`) nada muda.
- Updated dependencies [59118b5]
- Updated dependencies [1eb0e09]
- Updated dependencies [183ef45]
  - @adatechnology/game-physics@0.10.0
  - @adatechnology/game-physics-jolt@0.7.4
  - @adatechnology/game-destruction-three@0.29.3
  - @adatechnology/game-crowd@0.8.6

## 0.6.1

### Patch Changes

- Updated dependencies [f6e97fd]
  - @adatechnology/game-physics@0.9.0
  - @adatechnology/game-crowd@0.8.5
  - @adatechnology/game-destruction-three@0.29.2
  - @adatechnology/game-physics-jolt@0.7.2

## 0.6.0

### Minor Changes

- 8dde47f: Batida do motor vira dano e som e a explosão acha os destroços pelo motor (TS.8). `contactHits` fica ligado por padrão no preset quando há laço físico (`debris.contactHits: false` desliga): um golpe do motor numa parte fixa desenhada vira `hitPart` blunt com o som do material, com limiar de impulso (30 N s), de velocidade de aproximação (`minApproach`, 1,5 m/s: pilha assentando não bate) e cota de 32 partes por quadro. `RendererOptions.blastQuery` (o preset passa `PhysicsServices.blast`): a explosão empurra os destroços que o motor encontra no raio, na mesma ordem e com o mesmo empurrão do percurso antigo; sem serviços (`own`) nada muda.

### Patch Changes

- Updated dependencies [8dde47f]
  - @adatechnology/game-destruction-three@0.29.0

## 0.5.4

### Patch Changes

- Updated dependencies [837d7f0]
  - @adatechnology/game-physics@0.8.0
  - @adatechnology/game-physics-jolt@0.7.0
  - @adatechnology/game-crowd@0.8.4
  - @adatechnology/game-destruction-three@0.28.2

## 0.5.3

### Patch Changes

- Updated dependencies [717951a]
- Updated dependencies [717951a]
- Updated dependencies [717951a]
  - @adatechnology/game-physics-jolt@0.6.0
  - @adatechnology/game-physics@0.7.1

## 0.5.2

### Patch Changes

- Updated dependencies [3b5f3be]
  - @adatechnology/game-physics@0.7.0
  - @adatechnology/game-crowd@0.8.3
  - @adatechnology/game-destruction-three@0.28.1
  - @adatechnology/game-physics-jolt@0.5.1

## 0.5.1

### Patch Changes

- Updated dependencies [5aa401f]
  - @adatechnology/game-physics-jolt@0.5.0
  - @adatechnology/game-vehicles-fleet@11.0.0
  - @adatechnology/game-urban@0.7.3

## 0.5.0

### Minor Changes

- 1328766: O teto de cascos por grupo da frota (`fleetHullCeilingOf`) mora no conteúdo; o adaptador o recebe por `fleet.hullCeilingOf`.

### Patch Changes

- Updated dependencies [e4a9d0e]
- Updated dependencies [1328766]
  - @adatechnology/game-physics@0.6.0
  - @adatechnology/game-physics-jolt@0.4.0
  - @adatechnology/game-destruction-three@0.28.0
  - @adatechnology/game-vehicles-fleet@10.1.0
  - @adatechnology/game-crowd@0.8.2

## 0.4.0

### Minor Changes

- 4afbea0: feat(host): `ModuleHost.physics` e `ModuleHost.workers`; `createPhysicsServices`/`isPhysicsServices` no game-physics; `KitWorldPhysics.services` e `physicsHostOf` no preset; opção `workers` em `createTestRoom`.
- a0b02c4: feat(kit-defaults): `hullPlanKind` entra em `KIT_WORKER_KINDS` (o plano dos cascos roda nos workers do kit).
- 81add5e: feat(kit-defaults): o preset liga `rayBroadPhase` do renderizador quando um `PhysicsLoop` move as peças (`debris.rayBroadPhase: false` desliga); `debris.contactHits` passa adiante, desligado por padrão.

### Patch Changes

- 155b35a: refactor(vehicles): o kernel do plano de cascos (`hullPlanKind`, `planHulls`, `hullOf`, `convexFaces`...) mora em `game-vehicles` (subcaminho `./worker-kinds`); `game-vehicles-three` reexporta, e o preset deixa de depender de `game-vehicles-three`, sem ciclo de pacotes.
- Updated dependencies [4afbea0]
- Updated dependencies [155b35a]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-physics@0.5.0
  - @adatechnology/game-vehicles@0.8.0
  - @adatechnology/game-audio@0.15.7
  - @adatechnology/game-crowd@0.8.1
  - @adatechnology/game-destruction@0.30.1
  - @adatechnology/game-destruction-three@0.27.1
  - @adatechnology/game-fluids@0.6.12
  - @adatechnology/game-fluids-three@0.6.7
  - @adatechnology/game-render-three@0.4.7
  - @adatechnology/game-runtime@0.3.7
  - @adatechnology/game-shapes@0.4.7
  - @adatechnology/game-terrain@0.9.7
  - @adatechnology/game-terrain-three@0.6.9
  - @adatechnology/game-urban@0.7.2
  - @adatechnology/game-vehicles-fleet@10.0.0
  - @adatechnology/game-vfx-three@0.10.11
  - @adatechnology/game-workers@0.1.7
  - @adatechnology/game-physics-jolt@0.3.2

## 0.3.9

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [cf37f9c]
- Updated dependencies [cefa5d9]
- Updated dependencies [9e25290]
- Updated dependencies [d75f761]
- Updated dependencies [919616f]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-physics@0.4.0
  - @adatechnology/game-destruction-three@0.27.0
  - @adatechnology/game-crowd@0.8.0
  - @adatechnology/game-vehicles-fleet@9.0.0
  - @adatechnology/game-destruction@0.30.0
  - @adatechnology/game-audio@0.15.6
  - @adatechnology/game-fluids@0.6.11
  - @adatechnology/game-fluids-three@0.6.6
  - @adatechnology/game-render-three@0.4.6
  - @adatechnology/game-runtime@0.3.6
  - @adatechnology/game-shapes@0.4.6
  - @adatechnology/game-terrain@0.9.6
  - @adatechnology/game-terrain-three@0.6.8
  - @adatechnology/game-urban@0.7.1
  - @adatechnology/game-vfx-three@0.10.10
  - @adatechnology/game-workers@0.1.6
  - @adatechnology/game-physics-jolt@0.3.1

## 0.3.8

### Patch Changes

- Updated dependencies [d7fa717]
- Updated dependencies [9f0a371]
  - @adatechnology/game-terrain@0.9.5
  - @adatechnology/game-destruction@0.29.5
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-urban@0.7.0
  - @adatechnology/game-destruction-three@0.26.6
  - @adatechnology/game-audio@0.15.5
  - @adatechnology/game-crowd@0.7.2
  - @adatechnology/game-fluids@0.6.10
  - @adatechnology/game-fluids-three@0.6.5
  - @adatechnology/game-render-three@0.4.5
  - @adatechnology/game-runtime@0.3.5
  - @adatechnology/game-shapes@0.4.5
  - @adatechnology/game-terrain-three@0.6.7
  - @adatechnology/game-vfx-three@0.10.9
  - @adatechnology/game-workers@0.1.5

## 0.3.7

### Patch Changes

- Updated dependencies [7e40a5b]
  - @adatechnology/game-physics@0.3.0
  - @adatechnology/game-physics-jolt@0.3.0
  - @adatechnology/game-destruction-three@0.26.5

## 0.3.6

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-urban@0.6.0
  - @adatechnology/game-audio@0.15.4
  - @adatechnology/game-crowd@0.7.1
  - @adatechnology/game-destruction@0.29.4
  - @adatechnology/game-destruction-three@0.26.4
  - @adatechnology/game-fluids@0.6.9
  - @adatechnology/game-fluids-three@0.6.4
  - @adatechnology/game-render-three@0.4.4
  - @adatechnology/game-runtime@0.3.4
  - @adatechnology/game-shapes@0.4.4
  - @adatechnology/game-terrain@0.9.4
  - @adatechnology/game-terrain-three@0.6.6
  - @adatechnology/game-vehicles-fleet@8.0.0
  - @adatechnology/game-vfx-three@0.10.8
  - @adatechnology/game-workers@0.1.4

## 0.3.5

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-crowd@0.7.0
  - @adatechnology/game-audio@0.15.3
  - @adatechnology/game-destruction@0.29.3
  - @adatechnology/game-destruction-three@0.26.3
  - @adatechnology/game-fluids@0.6.8
  - @adatechnology/game-fluids-three@0.6.3
  - @adatechnology/game-render-three@0.4.3
  - @adatechnology/game-runtime@0.3.3
  - @adatechnology/game-shapes@0.4.3
  - @adatechnology/game-terrain@0.9.3
  - @adatechnology/game-terrain-three@0.6.5
  - @adatechnology/game-urban@0.5.4
  - @adatechnology/game-vfx-three@0.10.7
  - @adatechnology/game-workers@0.1.3

## 0.3.4

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-audio@0.15.2
  - @adatechnology/game-crowd@0.6.2
  - @adatechnology/game-destruction@0.29.2
  - @adatechnology/game-destruction-three@0.26.2
  - @adatechnology/game-fluids@0.6.7
  - @adatechnology/game-fluids-three@0.6.2
  - @adatechnology/game-render-three@0.4.2
  - @adatechnology/game-runtime@0.3.2
  - @adatechnology/game-shapes@0.4.2
  - @adatechnology/game-terrain@0.9.2
  - @adatechnology/game-terrain-three@0.6.4
  - @adatechnology/game-urban@0.5.3
  - @adatechnology/game-vfx-three@0.10.6
  - @adatechnology/game-workers@0.1.2

## 0.3.3

### Patch Changes

- Updated dependencies [32547af]
  - @adatechnology/game-floorplan-residential@8.0.0
  - @adatechnology/game-urban@0.5.2

## 0.3.2

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-destruction@0.29.1
  - @adatechnology/game-audio@0.15.1
  - @adatechnology/game-crowd@0.6.1
  - @adatechnology/game-destruction-three@0.26.1
  - @adatechnology/game-fluids@0.6.6
  - @adatechnology/game-fluids-three@0.6.1
  - @adatechnology/game-render-three@0.4.1
  - @adatechnology/game-runtime@0.3.1
  - @adatechnology/game-shapes@0.4.1
  - @adatechnology/game-terrain@0.9.1
  - @adatechnology/game-terrain-three@0.6.3
  - @adatechnology/game-urban@0.5.1
  - @adatechnology/game-vfx-three@0.10.5
  - @adatechnology/game-workers@0.1.1

## 0.3.1

### Patch Changes

- 92a5504: While a loading task is open, the covered container has `aria-busy="true"`.
- Updated dependencies [30a8199]
  - @adatechnology/game-urban@0.5.0

## 0.3.0

### Minor Changes

- 334489c: `world.ambient`: a luz de preenchimento (`HemisphereLight`) do host, para o jogo que fixa a hora escalar a intensidade junto com o sol, sem procurar a luz pelo nome na cena.
- c71e079: Colisores fixos pelo coordenador de workers (spec 009, T10): `staticCollidersKind` (`destruction.static-colliders`, faixa `build`) com o núcleo puro `measureStaticPart`, que agora mede também no quadro principal; `RendererOptions.workers` (e `debris.workers` na sala) entrega as peças ao coordenador, opt-in porque a medida da sala não pagou. O preset hospeda a categoria.
- 18bd23f: As formas passam pelo coordenador de workers (spec 009, T11): `shapesGenerateKind` (`shapes.generate`, faixa `build`, entrada `./worker-kinds`) e `createShapePool({ workers })`; o `size`/`spawn` antigo continua como legado. O preset inclui a categoria em `KIT_WORKER_KINDS`.
- dc3ad20: `createKitWorld(THREE, options)` na entrada `/world` (spec 011, T1.3): o host do mundo monta renderer, sol, terreno, mundo e renderizador da destruição, líquidos, som com oclusão, efeitos, orçamento de luzes, física (Jolt por padrão), workers, agendador com as fases da sala e o laço. Liga por padrão o marca-passo da explosão, a política D4 dos destroços e o chão no worker (só com workers de verdade); cada um desliga por `false`. `game-physics-jolt` e os adaptadores usados passam a dependências; `three` é peer.
- 0095c76: Host do mundo (`/world`, spec 011 T1.5): `createKitWorldSync`, o mesmo mundo sem esperar a física (o solver do kit, um `PhysicsLoop` ou uma `SeamWorld` do jogo), para quem devolve o mundo na hora, como o `createTestRoom`. A física aceita uma `SeamWorld` (`physics.pieces`, `info.physics.kind: 'seam'`). `onSound` no topo das opções ouve todo som, também num mundo mudo; `audio.engine` carrega as gravações num motor do jogo. `ground.showBlow` (o que um golpe no chão mostra e toca, para um golpe que o jogo aplicou) e `ground.resetFire`; `liquids.filmRandom`; `isLooping`; `probeOf`, `DEFAULT_GROUND_LAYOUT` e `GROUND_BURST_MAX` exportados. Uma `SeamWorld` do Jolt passada ao `createKitWorld` é reconhecida como seam (não carrega um segundo motor).
- 23534c3: O indicador de carga (`createLoading`, `KitLoading`, `loadingMarkup`, `LOADING_CSS`, `nextPaint`) passa a morar em `@adatechnology/game-kit-defaults/world`, ao lado de `createKitWorld`: um jogo mostra o mesmo cartão da sala enquanto monta o mundo. A sala de teste usa e reexporta de lá com os nomes antigos (`RoomLoading`), sem mudança de comportamento.
- 232c3a6: Workers ligados por padrão (spec 009, T6, T7 e T13): `createKitWorkers` e `KIT_WORKER_KINDS` no preset, com o arquivo do worker do kit (`dist/kit-worker.js` e `dist/kit-worker.global.js`); o chão da cratera vira a categoria `destruction.ground-tiles` (`groundTilesKind`, entrada sem three.js `./worker-kinds`) e passa pelo coordenador com `createCoordinatorGroundPort`. A sala usa um coordenador por página, com o chão por ele por padrão (`?groundWorker=0` desliga, `?workers=N` escolhe quantos).
- 02e9999: `@adatechnology/game-kit-defaults/world`: entrada nova com `createObjectRegistry` (registro de objetos do mundo: entrar, sair, segurar, soltar, achar) e `createReportPort` (relatos tipados do mundo). A sala de teste registra os objetos dela ali; o comportamento não muda.

### Patch Changes

- Updated dependencies [c88deea]
- Updated dependencies [96c27a1]
- Updated dependencies [737b677]
- Updated dependencies [f693949]
- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [b0a370f]
- Updated dependencies [c71e079]
- Updated dependencies [f1c7229]
- Updated dependencies [c4783d3]
- Updated dependencies [10f2df0]
- Updated dependencies [e3a9ee8]
- Updated dependencies [51c7f3d]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [18bd23f]
- Updated dependencies [f17aebb]
- Updated dependencies [85870f8]
- Updated dependencies [3b22fa3]
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [8ebd34c]
- Updated dependencies [fc1310c]
- Updated dependencies [b37d94f]
- Updated dependencies [556586e]
- Updated dependencies [6cc4abe]
- Updated dependencies [20cdc73]
- Updated dependencies [adf4811]
- Updated dependencies [e987bbe]
- Updated dependencies [f9d5dbc]
- Updated dependencies [3a0d4fb]
- Updated dependencies [6356f68]
- Updated dependencies [232c3a6]
- Updated dependencies [65b522a]
- Updated dependencies [1fede95]
- Updated dependencies [6473d97]
- Updated dependencies [a4637d8]
- Updated dependencies [b3fb084]
- Updated dependencies [f7de1ec]
- Updated dependencies [ca2dac7]
- Updated dependencies [5da32ec]
- Updated dependencies [1807dd8]
- Updated dependencies [631d9d0]
- Updated dependencies [da15205]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
- Updated dependencies [232c3a6]
  - @adatechnology/game-destruction-three@0.26.0
  - @adatechnology/game-physics-jolt@0.2.0
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-destruction@0.29.0
  - @adatechnology/game-terrain@0.9.0
  - @adatechnology/game-physics@0.2.0
  - @adatechnology/game-workers@0.1.0
  - @adatechnology/game-crowd@0.6.0
  - @adatechnology/game-shapes@0.4.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-audio@0.15.0
  - @adatechnology/game-fluids-three@0.6.0
  - @adatechnology/game-urban@0.4.0
  - @adatechnology/game-runtime@0.3.0
  - @adatechnology/game-vfx@0.16.0
  - @adatechnology/game-fluids@0.6.5
  - @adatechnology/game-terrain-three@0.6.2
  - @adatechnology/game-vehicles-fleet@7.0.0
  - @adatechnology/game-vfx-three@0.10.4
  - @adatechnology/game-floorplan-residential@7.0.0

## 0.2.0

### Minor Changes

- ce94d04: New optional options that take content by option (spec 005, D1 and D7). Every call written before keeps working: the default is the content pack the adapter always used, it is deprecated, and it will be removed in the next major.

  - `game-characters-three`: `toRoomAvatar(avatar, { strikeClips, firstPersonClips })`; the defaults are `ATTACK_CLIPS` and `FIRST_PERSON_CLIPS` of `game-characters-people`. Recommended: spread `defaultCharacterClips()` of `@adatechnology/game-kit-defaults`.
  - `game-floorplan-three`: `furnitureSpec(THREE, type, { catalog })`; the default is `residentialItems`. Recommended: `defaultFurnitureCatalog()`.
  - `game-vehicles-three`: `createVehiclesThree(THREE, { kit, fleet })` and `createVehiclesTestModule({ fleet })` (`VehicleFleetContent`, `VehiclesTestFleet`); the default is the fleet of `game-vehicles-fleet`. Recommended: `defaultVehicleFleet()`.
  - `game-vegetation-three`: `createVegetationTestModule({ GameVegetationSpecies })` keeps its default `game-vegetation-species`; recommended `defaultVegetationSpecies()`.

  `game-props3d` is now a shared builder, not content (spec 005, D1): the layer rules let content, cores and adapters import it. Its deprecated `mergeByMaterial` re-export stays until the next major.

- ba6dd38: `game-stories` has new optional options (spec 005, D1 and D7): `names` and `ruleset` on `createStoryWorld`, `simulateStories`, `createSheet`, `drawSheet` and `createStoriesTestModule`, and `professionName` on `createStoriesTestModule`. Without them nothing changes: the name pools come from `getNamePools(locale)`, the ruleset from `SHEET_RULESET` and the profession names from `getProfession`, all of `game-characters-people`. The default is deprecated and will be removed in the next major. The schema types (`NamePools`, `SheetRuleset` and friends) are exported by `game-stories`. Recommended path: spread `defaultStoryContent(locale)` of `@adatechnology/game-kit-defaults`.
- 7abe6b1: `game-urban` has two new optional options (spec 005, D1 and D7): `createVehicleProvider({ ids })` and `createPlantProvider({ pickSpecies })` take the fleet and the species by option. Without them nothing changes: `ids` still defaults to `PARKED_VEHICLE_IDS` and the species still come from the `region` table of `game-vegetation-species`. The default is deprecated and will be removed in the next major; `PARKED_VEHICLE_IDS` and `region` are `@deprecated` too. Recommended path: `defaultUrbanProviders()` of `@adatechnology/game-kit-defaults`, or your own `ids` and `pickSpecies`.

  `game-urban-three`: `createPlantResolver({ toSpec })` and the `providers` and `plantSpec` options of `createUrbanTestModule` are new and optional; the defaults (`toSpec` of `game-vegetation-species`, the providers of `game-urban`) are deprecated and will be removed in the next major.

### Patch Changes

- Updated dependencies [f48b676]
- Updated dependencies [7abe6b1]
  - @adatechnology/game-urban@0.3.0
  - @adatechnology/game-vehicles-fleet@6.0.0
  - @adatechnology/game-floorplan-residential@6.0.0
