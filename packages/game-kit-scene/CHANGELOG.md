# @adatechnology/game-kit-scene

## 0.6.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-floorplan-structure@7.0.3
  - @adatechnology/game-floorplan-three@15.0.4
  - @adatechnology/game-vehicles@0.15.2
  - @adatechnology/game-floorplan@0.8.3
  - @adatechnology/game-kit-defaults@1.11.4
  - @adatechnology/game-terrain-three@0.7.13
  - @adatechnology/game-urban@1.2.2
  - @adatechnology/game-urban-three@0.10.2
  - @adatechnology/game-vegetation@0.6.3
  - @adatechnology/game-vehicles-three@0.21.2
  - @adatechnology/game-weather@0.3.50
  - @adatechnology/game-weather-three@0.6.34

## 0.6.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-kit-defaults@1.11.1
  - @adatechnology/game-floorplan@0.8.2
  - @adatechnology/game-floorplan-structure@7.0.2
  - @adatechnology/game-floorplan-three@15.0.3
  - @adatechnology/game-terrain-three@0.7.12
  - @adatechnology/game-urban@1.2.1
  - @adatechnology/game-urban-three@0.10.1
  - @adatechnology/game-vegetation@0.6.2
  - @adatechnology/game-vehicles@0.15.1
  - @adatechnology/game-vehicles-three@0.21.1
  - @adatechnology/game-weather@0.3.49
  - @adatechnology/game-weather-three@0.6.33

## 0.6.0

### Minor Changes

- 3518393: A rua da sala das casas (`?street=1`) lê a seção da rua do `game-urban`: a pista desce 12 cm por uma zona de terreno com `level`, a guia fica rente ao passeio de 2,00 m, a guia rebaixada e a rampa de acesso ficam só na faixa de serviço no vão de cada garagem (uma zona para a rampa e uma por coluna de vértices em cada aba), a sarjeta corre nos dois lados, inclusive no rebaixo, e o que está na pista (tampas e grades pela cota da rede, tinta das baias, carros estacionados, água da chuva) desce para o nível novo. `StreetFrame.roadLevel` e `StreetFrame.gutter` (`game-urban-three`) dizem a cota da pista e a largura da sarjeta; as linhas das baias começam depois da sarjeta e o canteiro encostado na guia não desenha pedra própria. O site recusa uma célula de terreno acima de 0,2 m (`STREET_MAX_CELL`, arena de 100 m).
- 32f4776: Pedestres andam pelo motor de física e a rua deles é montada pelo game-kit-scene.

  - `createPedestrianFlow` (game-crowd) pede `physics: { loop }`: cada pedestre é uma cápsula que anda no mundo do host (`createCharacter`, sombra na camada `character`). O fluxo decide a velocidade (desvio, separação, borda da rua) e entrega a `moveCharacter` na fase `actors` do laço; o motor move, separa e o fluxo lê onde o corpo foi. Sai o integrador próprio (`agent.x += agent.vx * dt`) e o empurrão por posição. `flow.step(dt)` devolve os esbarrões dos passos que o laço deu; quem é dono do laço o avança. Novos: `dispose()`, `frameMs`, `PEDESTRIAN_DEFAULTS.height`, `strength`, `touch`.
  - Esbarrões da semente 1 (30 pedestres, 60 s): 25 → 16. Duas cápsulas nunca entram uma na outra: só se tocam apertadas na pele de 2 cm do motor, e a separação as vira antes.
  - `attachStreetStretch` e `drawStreetKerbs` (game-kit-scene, entrada própria `@adatechnology/game-kit-scene/stretch`): um trecho reto de rua sem mundo (asfalto do game-urban e a guia do `attachStreet`, que agora usa o mesmo `drawStreetKerbs`).
  - A sala de personagens recebe a rua da página (`streetGround`) e os pedestres andam na física da sala (`host.physics`).
  - Pedestre caído vira cápsula baixa (sem coluna invisível) e volta a ficar em pé ao levantar; o fim do cambaleio e o `moveBy` andam o corpo pelo motor (varrido, nunca dentro de outro) em vez de teleportar. Esbarrões da semente 1: 16 → 15.
  - `PlayerState.radius` (game-contracts, opcional; a sala de teste passa `PLAYER_RADIUS`): a rua usa o raio real da cápsula do jogador, e o jogador correndo volta a derrubar o pedestre.

### Patch Changes

- e1f0979: Calçada, guia rebaixada e sarjeta como dados e peças do SDK (fases C-0 e C-b do projeto da calçada).

  - `game-urban-three`: some a rampa solta de `parking.ts` (um `Mesh` só de desenho, inclinado dentro da pista, sem colisão, com uma tábua no ar atrás; R9): o acesso de veículo é da calçada, nunca da pista. `drawParking` perde o parâmetro `lowered`. `drawKerbs` ganha `lowered` (a guia rebaixada: pedra a 5 mm da pista no vão e afinando até a guia inteira nas abas) e `gutters` (a sarjeta: faixa de concreto junto à guia, com caimento para ela, contínua no vão da garagem; R32), e devolve `gutter`. `KERB_HEIGHT` e `KERB_WIDTH` leem a seção da rua.
  - `game-urban`: `streetSection`, `drivewayOf`, `gutterRiseAt` e `STREET_SECTION_RULES`: pista, sarjeta, guia, passeio de 2,00 m com faixa livre de 1,20 m, rebaixo e rampa de acesso só na faixa de serviço, sem degrau. Medidas com fonte no comentário de `STREET_SECTION_RULES`.
  - `game-kit-scene`: o teste do estacionamento passa a afirmar que não há rampa na pista.

- 22f8efd: O poste de concreto da rede é um tubo centrifugado oco, não uma caixa maciça.

  - `game-urban`: o perfil do mastro era só um rótulo (`concrete_double_t`); todo mastro de concreto era um cilindro maciço de 4 lados, desenhado como prisma quadrado e posto no mundo como caixa. Agora o poste de concreto da rede (`concrete_distribution_double`, `riser_pole` e o poste da rua `DISTRIBUTION`) é `concrete_circular`: redondo, cônico (20 mm/m), 190 mm no topo (Neoenergia DIS-ETE-011 rev. 06, Tabela 2, C-19 de 600 daN), oco com a base aberta (4.2.2.3) e parede `SPUN_POLE_WALL` de 50 mm (escolha de desenho: o mínimo que guarda a gaiola com 15 mm de cobrimento dos dois lados, 4.3.5.1; nem a especificação nem as fichas achadas dão a parede). `isCastTube` diz qual peça é tubo; `castInStretches` marca os trechos (`stretchOf`) e não os assenta de novo.
  - `game-destruction`: um cilindro com `thickness` abaixo do raio é um membro tubo (`ringSectionOf`): os blocos são só os da parede, as barras ficam no meio da parede (`rebarBars` com o anel) e o estribo é circular, a seção que resiste é o anel, um tiro fura a parede, atravessa o oco e atinge a parede de trás por dentro, e um raio que passa por uma brecha encontra a parede do outro lado, não o ar do oco.
  - `game-shapes`: exporta `latheBoxes` (o anel de caixas de um torno oco).
  - `game-shapes-three`: `tubeGeometry` monta o tubo (face de fora, face do oco, anéis das pontas) inteiro ou com células da parede arrancadas (`TubeGaps`): cada célula fica aberta até o oco e a parede quebrada fecha os lados da brecha onde ainda há parede; `userData.tube` guarda de onde o tubo foi montado.
  - `game-destruction-three`: o bloco que um tiro ou uma carga arranca da parede de um tubo (`isTubeGeometry`) abre a célula dela no desenho (`holeTubeMesh`: o tubo é montado de novo com a brecha, o oco aparece por ela) e tira a altura da brecha da caixa de colisão daquele lado; antes o renderizador pintava uma mancha na face, que escondia o oco.
  - `game-urban-three`: o mastro é desenhado como tubo (`mastTubeGeometry`, que agora é o `tubeGeometry` do game-shapes-three, nas três vias: instâncias da rua, peças modulares e o objeto do poste) e colide pelo anel da parede (`mastTubeSolids`), sem caixa no oco.

- f1c2964: O topo cortado de um poste (ou de uma árvore) da rua fica onde estava no quadro do corte, em vez de saltar 4,19 m e ficar parado no alto.

  - Causa: a rua (`street-site.ts`) dá à sala uma caixa da altura inteira do poste (e do tronco da árvore) como corpo fixo do motor, e a mantinha enquanto a peça do pé (`mast`, `trunk`) estivesse de pé. Depois do primeiro toque o renderer já desenha o poste como objeto próprio e o colide pelas peças desenhadas; a caixa ficava ao lado como corpo invisível. O topo cortado nascia dentro dela, o motor o tirava de lá (para cima, 4,19 m no corte de `mast_1`; 0,30 m de lado no corte do pé) e ele ficava apoiado nela.
  - Correção: a caixa só existe enquanto as instâncias (poste) ou o lote mesclado (árvore) desenham o objeto. `KitPoleDestructionPort.isDrawn` e `StandingTrees.isDrawn` dizem quando o desenho próprio assumiu; a partir daí ele não tem caixa da rua.
  - Teste: `tests/street-cut-top.test.ts` (o poste e a árvore tocados saem da lista de caixas; o topo cortado de um poste fica onde estava no quadro do corte e nunca sobe). Reprova no código antigo (0,36 m de salto).

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3518393]
- Updated dependencies [e1f0979]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [6d18fe4]
- Updated dependencies [5f42442]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [22f8efd]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
- Updated dependencies [626e134]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-kit-defaults@1.11.0
  - @adatechnology/game-floorplan-three@15.0.2
  - @adatechnology/game-urban-three@0.10.0
  - @adatechnology/game-urban@1.2.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-vehicles@0.15.0
  - @adatechnology/game-floorplan-structure@7.0.1
  - @adatechnology/game-vehicles-three@0.21.0
  - @adatechnology/game-floorplan@0.8.1
  - @adatechnology/game-terrain-three@0.7.11
  - @adatechnology/game-vegetation@0.6.1
  - @adatechnology/game-vehicles-fleet@18.0.0
  - @adatechnology/game-weather@0.3.48
  - @adatechnology/game-weather-three@0.6.32

## 0.5.3

### Patch Changes

- Updated dependencies [ece2677]
- Updated dependencies [622e172]
- Updated dependencies [73e0afe]
- Updated dependencies [4e78996]
- Updated dependencies [27b8380]
- Updated dependencies [18dae89]
- Updated dependencies [9438fb1]
- Updated dependencies [c1a17be]
- Updated dependencies [2eea6a3]
  - @adatechnology/game-terrain-three@0.7.10
  - @adatechnology/game-floorplan-three@15.0.0
  - @adatechnology/game-floorplan-structure@7.0.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-floorplan@0.8.0
  - @adatechnology/game-urban@1.1.0
  - @adatechnology/game-urban-three@0.9.3
  - @adatechnology/game-vehicles@0.14.7
  - @adatechnology/game-kit-defaults@1.10.3
  - @adatechnology/game-shapes-three@0.6.1
  - @adatechnology/game-vehicles-three@0.20.2

## 0.5.2

### Patch Changes

- Updated dependencies [5f23085]
  - @adatechnology/game-floorplan-three@14.1.3
  - @adatechnology/game-vegetation@0.6.0
  - @adatechnology/game-urban-three@0.9.2
  - @adatechnology/game-vegetation-species@0.4.3

## 0.5.1

### Patch Changes

- c6629cd: `showLotPlant` and `returnPlantToLot` undo the hide of a plant of a merged lot. A pole or tree brought down stops no walk, a tree or wire taken out of its merged drawing goes back when its stage is taken down, and the street's obstacles are one list, rebuilt only on a world event of theirs or a change of level.
- Updated dependencies [c6629cd]
  - @adatechnology/game-vegetation@0.5.0
  - @adatechnology/game-urban-three@0.9.1
  - @adatechnology/game-floorplan-three@14.1.2
  - @adatechnology/game-vegetation-species@0.4.2

## 0.5.0

### Minor Changes

- d651052: The street of the houses room stands in the world by the assemblies `attachStreet` uses: parked cars, poles and trees stop shots and walking bodies, and the lamps follow the hour of the room's weather. `AreaSite` takes `step`, `collide` and `solids`; `standTrees`, `standParking` and `bindPlantParts` are new; a standing pole is drawn by its instanced pieces until it is first touched (`attachPowerNetworks` option `standPoles`).

  `StreetWorld.destruction` of `createStreetSite` now takes the world and renderer of a `KitWorld`.

### Patch Changes

- Updated dependencies [bdca65e]
- Updated dependencies [80e8900]
- Updated dependencies [e099193]
- Updated dependencies [21c87fe]
- Updated dependencies [b4a157a]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [cb71c98]
- Updated dependencies [0e1cc8a]
- Updated dependencies [2e30af0]
- Updated dependencies [d651052]
  - @adatechnology/game-floorplan-three@14.1.0
  - @adatechnology/game-floorplan-structure@6.4.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-vegetation@0.4.0
  - @adatechnology/game-urban-three@0.9.0
  - @adatechnology/game-kit-defaults@1.10.1
  - @adatechnology/game-floorplan@0.7.11
  - @adatechnology/game-terrain-three@0.7.9
  - @adatechnology/game-urban@1.0.3
  - @adatechnology/game-vehicles@0.14.6
  - @adatechnology/game-vehicles-three@0.20.1
  - @adatechnology/game-weather@0.3.47
  - @adatechnology/game-weather-three@0.6.31
  - @adatechnology/game-vegetation-species@0.4.1

## 0.4.0

### Minor Changes

- 647e6ad: Parked vehicles collide: `attachStreet` stands each parked vehicle in the world as the destructible of its model (`standVehicle`, also exported for loose vehicles), so shots, blasts and debris stop on it, and `StreetPack.footprints` tells the ground each takes for a walk grid. `createVehiclesThree` exports `primaryPaint`.

### Patch Changes

- Updated dependencies [fc86f71]
- Updated dependencies [4de27b9]
- Updated dependencies [647e6ad]
  - @adatechnology/game-floorplan-three@14.0.3
  - @adatechnology/game-kit-defaults@1.10.0
  - @adatechnology/game-vehicles-three@0.20.0

## 0.3.0

### Minor Changes

- f20cf7e: Map power composition (spec 028, T4.2 and T4.3): `composeCity`, `composeVillage`, `composeNeighborhood` and `composeHighway` in `game-kit-scene` lay the networks of a plan by context preset (`composeCityNetworks` takes `avoid` now); a blast reaches the poles still drawn as instances (`PoleDestructionPort.applyBlast` gives them the explosive hit of the blast's own point and energy, `PolePromotionManager.hitByBlast` takes `energy` instead of an invented `impulse`; `attachPowerNetworks` hears the world's `blast` and `explode` events and has `blast()` for a host whose blast tells nothing); the pole port follows the pieces of a pole by the meshes the renderer tags and takes any host with a destruction world and a renderer (`PoleWorldHost`), so the interactables test area uses it instead of its own copy.

### Patch Changes

- Updated dependencies [5aa022f]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-floorplan-three@14.0.2
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-urban@1.0.2
  - @adatechnology/game-urban-three@0.8.0
  - @adatechnology/game-floorplan@0.7.10
  - @adatechnology/game-floorplan-structure@6.3.7
  - @adatechnology/game-kit-defaults@1.9.1
  - @adatechnology/game-terrain-three@0.7.8
  - @adatechnology/game-vegetation@0.3.2
  - @adatechnology/game-vehicles@0.14.5
  - @adatechnology/game-vehicles-three@0.19.6
  - @adatechnology/game-weather@0.3.46
  - @adatechnology/game-weather-three@0.6.30

## 0.2.7

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-floorplan@0.7.9
  - @adatechnology/game-floorplan-structure@6.3.6
  - @adatechnology/game-floorplan-three@14.0.1
  - @adatechnology/game-kit-defaults@1.8.3
  - @adatechnology/game-terrain-three@0.7.7
  - @adatechnology/game-urban@1.0.1
  - @adatechnology/game-urban-three@0.7.7
  - @adatechnology/game-vegetation@0.3.1
  - @adatechnology/game-vehicles@0.14.4
  - @adatechnology/game-vehicles-three@0.19.5
  - @adatechnology/game-weather@0.3.45
  - @adatechnology/game-weather-three@0.6.29

## 0.2.6

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [6299565]
- Updated dependencies [8f92f2f]
- Updated dependencies [2fa8113]
- Updated dependencies [dc97a9e]
- Updated dependencies [35babfc]
- Updated dependencies [aca8447]
- Updated dependencies [46f0787]
- Updated dependencies [499d75c]
- Updated dependencies [f9b37c3]
- Updated dependencies [851e2d1]
- Updated dependencies [756a954]
- Updated dependencies [8623a7d]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-floorplan-three@14.0.0
  - @adatechnology/game-vegetation@0.3.0
  - @adatechnology/game-vegetation-species@0.4.0
  - @adatechnology/game-vehicles@0.14.2
  - @adatechnology/game-urban@1.0.0
  - @adatechnology/game-urban-three@0.7.6
  - @adatechnology/game-kit-defaults@1.8.1
  - @adatechnology/game-vehicles-three@0.19.3
  - @adatechnology/game-weather-three@0.6.28
  - @adatechnology/game-floorplan-structure@6.3.5
  - @adatechnology/game-floorplan@0.7.8
  - @adatechnology/game-terrain-three@0.7.6
  - @adatechnology/game-weather@0.3.44

## 0.2.5

### Patch Changes

- Updated dependencies [f76943c]
- Updated dependencies [be385b3]
  - @adatechnology/game-floorplan-three@13.5.0
  - @adatechnology/game-kit-defaults@1.7.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-vehicles@0.14.0
  - @adatechnology/game-vehicles-three@0.19.0
  - @adatechnology/game-urban-three@0.7.4
  - @adatechnology/game-vehicles-fleet@17.0.0
  - @adatechnology/game-floorplan@0.7.7
  - @adatechnology/game-floorplan-structure@6.3.4
  - @adatechnology/game-terrain-three@0.7.5
  - @adatechnology/game-urban@0.9.5
  - @adatechnology/game-weather@0.3.43
  - @adatechnology/game-weather-three@0.6.26

## 0.2.4

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-vehicles@0.13.0
  - @adatechnology/game-floorplan@0.7.6
  - @adatechnology/game-floorplan-structure@6.3.3
  - @adatechnology/game-floorplan-three@13.4.3
  - @adatechnology/game-kit-defaults@1.6.3
  - @adatechnology/game-terrain-three@0.7.4
  - @adatechnology/game-urban@0.9.4
  - @adatechnology/game-urban-three@0.7.3
  - @adatechnology/game-vehicles-fleet@16.0.0
  - @adatechnology/game-vehicles-three@0.18.2
  - @adatechnology/game-weather@0.3.42
  - @adatechnology/game-weather-three@0.6.25

## 0.2.3

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-vehicles-three@0.18.1
  - @adatechnology/game-floorplan@0.7.5
  - @adatechnology/game-floorplan-structure@6.3.2
  - @adatechnology/game-floorplan-three@13.4.2
  - @adatechnology/game-kit-defaults@1.6.2
  - @adatechnology/game-terrain-three@0.7.3
  - @adatechnology/game-urban@0.9.3
  - @adatechnology/game-urban-three@0.7.2
  - @adatechnology/game-vehicles@0.12.1
  - @adatechnology/game-weather@0.3.41
  - @adatechnology/game-weather-three@0.6.24

## 0.2.2

### Patch Changes

- Updated dependencies [fd5d541]
  - @adatechnology/game-vehicles@0.12.0
  - @adatechnology/game-vehicles-three@0.18.0
  - @adatechnology/game-vehicles-fleet@15.0.0
  - @adatechnology/game-kit-defaults@1.6.0
  - @adatechnology/game-urban@0.9.2

## 0.2.1

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-floorplan@0.7.4
  - @adatechnology/game-floorplan-structure@6.3.1
  - @adatechnology/game-floorplan-three@13.4.1
  - @adatechnology/game-kit-defaults@1.5.2
  - @adatechnology/game-terrain-three@0.7.1
  - @adatechnology/game-urban@0.9.1
  - @adatechnology/game-urban-three@0.7.1
  - @adatechnology/game-vehicles@0.11.4
  - @adatechnology/game-vehicles-three@0.17.3
  - @adatechnology/game-weather@0.3.40
  - @adatechnology/game-weather-three@0.6.22

## 0.2.0

### Minor Changes

- 54cef9d: Casa na rua (spec 011): a rua das casas (planta, obra em etapas, redes, árvores, estacionamento) vira composição do SDK em `game-kit-scene`; chuva que escorre do telhado à boca de lobo (`createRunoff`), chão molhado que escurece e forma poça, vagas marcadas (com motos) e carros do mix civil da frota, quatro árvores pequenas de rua que convivem com postes e redes, vala em corte limpo até o cano com a terra por volume, e `?teste=fuga` no distrito.

### Patch Changes

- Updated dependencies [93fd867]
- Updated dependencies [54cef9d]
- Updated dependencies [1d8e2d4]
  - @adatechnology/game-urban-three@0.7.0
  - @adatechnology/game-terrain-three@0.7.0
  - @adatechnology/game-urban@0.9.0
  - @adatechnology/game-floorplan-structure@6.3.0
  - @adatechnology/game-floorplan-three@13.4.0
  - @adatechnology/game-vegetation-species@0.3.0
  - @adatechnology/game-vehicles-fleet@14.1.0
  - @adatechnology/game-kit-defaults@1.5.1
