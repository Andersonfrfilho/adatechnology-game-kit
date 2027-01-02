# @adatechnology/game-urban-three

## 0.10.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-render-three@0.8.2
  - @adatechnology/game-shapes@0.7.2
  - @adatechnology/game-urban@1.2.2
  - @adatechnology/game-vegetation@0.6.3

## 0.10.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-render-three@0.8.1
  - @adatechnology/game-shapes@0.7.1
  - @adatechnology/game-urban@1.2.1
  - @adatechnology/game-vegetation@0.6.2

## 0.10.0

### Minor Changes

- 3518393: A rua da sala das casas (`?street=1`) lê a seção da rua do `game-urban`: a pista desce 12 cm por uma zona de terreno com `level`, a guia fica rente ao passeio de 2,00 m, a guia rebaixada e a rampa de acesso ficam só na faixa de serviço no vão de cada garagem (uma zona para a rampa e uma por coluna de vértices em cada aba), a sarjeta corre nos dois lados, inclusive no rebaixo, e o que está na pista (tampas e grades pela cota da rede, tinta das baias, carros estacionados, água da chuva) desce para o nível novo. `StreetFrame.roadLevel` e `StreetFrame.gutter` (`game-urban-three`) dizem a cota da pista e a largura da sarjeta; as linhas das baias começam depois da sarjeta e o canteiro encostado na guia não desenha pedra própria. O site recusa uma célula de terreno acima de 0,2 m (`STREET_MAX_CELL`, arena de 100 m).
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

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [e2d3525]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [e1f0979]
- Updated dependencies [ac0e219]
- Updated dependencies [3de5b97]
- Updated dependencies [51d3001]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [22f8efd]
- Updated dependencies [32f4776]
- Updated dependencies [cec636c]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0
  - @adatechnology/game-render-three@0.8.0
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-urban@1.2.0
  - @adatechnology/game-shapes-three@0.7.0
  - @adatechnology/game-vegetation@0.6.1

## 0.9.3

### Patch Changes

- c1a17be: Postes de concreto armado sob tiro, explosão e batida: lascam, mostram o vergalhão, perdem seção e caem com o que carregam.

  - `game-urban`: o mastro de concreto é armado (`riser_mast` ganha a gaiola) e moldado em trechos que são peças estruturais (`castInStretches`, `CAST_STRETCH_SIDES`, NBR 6118 22.4); o mastro de quatro lados colide como caixa quadrada, onde está desenhado; os vãos dos fios se prendem ao trecho da altura deles (`partHolding`).
  - `game-destruction`: o bloco de uma peça moldada mais rasa que ela (`units.size[2]`) é uma camada (`unitGrid(..., depth)`): o tiro arranca o cobrimento e segue para o bloco de trás, nunca abre um túnel de face a face; o tiro procura o bloco onde entrou um pouco para dentro da face (o arredondamento perdia os blocos dos pilares de 15 cm); uma peça moldada em blocos quebrada por um golpe não fica de pé como gaiola nua: o que estava em cima apoia nos vergalhões e cai para o lado do golpe.
  - `game-urban-three`: desenha os trechos do mastro e prende os vãos ao trecho certo.

- Updated dependencies [cf70d61]
- Updated dependencies [27b8380]
- Updated dependencies [c1a17be]
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-urban@1.1.0
  - @adatechnology/game-shapes-three@0.6.1

## 0.9.2

### Patch Changes

- Updated dependencies [5f23085]
  - @adatechnology/game-vegetation@0.6.0
  - @adatechnology/game-vegetation-species@0.4.3

## 0.9.1

### Patch Changes

- c6629cd: `showLotPlant` and `returnPlantToLot` undo the hide of a plant of a merged lot. A pole or tree brought down stops no walk, a tree or wire taken out of its merged drawing goes back when its stage is taken down, and the street's obstacles are one list, rebuilt only on a world event of theirs or a change of level.
- Updated dependencies [c6629cd]
  - @adatechnology/game-vegetation@0.5.0
  - @adatechnology/game-vegetation-species@0.4.2

## 0.9.0

### Minor Changes

- d651052: The street of the houses room stands in the world by the assemblies `attachStreet` uses: parked cars, poles and trees stop shots and walking bodies, and the lamps follow the hour of the room's weather. `AreaSite` takes `step`, `collide` and `solids`; `standTrees`, `standParking` and `bindPlantParts` are new; a standing pole is drawn by its instanced pieces until it is first touched (`attachPowerNetworks` option `standPoles`).

  `StreetWorld.destruction` of `createStreetSite` now takes the world and renderer of a `KitWorld`.

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-vegetation@0.4.0
  - @adatechnology/game-render-three@0.7.3
  - @adatechnology/game-shapes@0.5.18
  - @adatechnology/game-urban@1.0.3
  - @adatechnology/game-vegetation-species@0.4.1

## 0.8.0

### Minor Changes

- f20cf7e: Map power composition (spec 028, T4.2 and T4.3): `composeCity`, `composeVillage`, `composeNeighborhood` and `composeHighway` in `game-kit-scene` lay the networks of a plan by context preset (`composeCityNetworks` takes `avoid` now); a blast reaches the poles still drawn as instances (`PoleDestructionPort.applyBlast` gives them the explosive hit of the blast's own point and energy, `PolePromotionManager.hitByBlast` takes `energy` instead of an invented `impulse`; `attachPowerNetworks` hears the world's `blast` and `explode` events and has `blast()` for a host whose blast tells nothing); the pole port follows the pieces of a pole by the meshes the renderer tags and takes any host with a destruction world and a renderer (`PoleWorldHost`), so the interactables test area uses it instead of its own copy.

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-urban@1.0.2
  - @adatechnology/game-render-three@0.7.2
  - @adatechnology/game-shapes@0.5.17
  - @adatechnology/game-vegetation@0.3.2

## 0.7.7

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-render-three@0.7.1
  - @adatechnology/game-urban@1.0.1
  - @adatechnology/game-vegetation@0.3.1

## 0.7.6

### Patch Changes

- 8623a7d: The urban kit draws no tree of its own: `drawPine`, `drawTree`, `kit.props.pine`, `kit.props.tree`, the `crown` part (`CrownPart`, `b.crown`) and the `trunk`, `pines` and `crowns` colours of `PropColors` are gone. A neighbourhood pattern always plants through the plant provider: without `providers.plant` it uses `createPlantProvider()` (species of `game-vegetation-species`, drawn by the plant resolver of `game-urban-three`).
- Updated dependencies [87cf302]
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [2fa8113]
- Updated dependencies [dc97a9e]
- Updated dependencies [46f0787]
- Updated dependencies [499d75c]
- Updated dependencies [f9b37c3]
- Updated dependencies [756a954]
- Updated dependencies [8623a7d]
  - @adatechnology/game-render-three@0.7.0
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-vegetation@0.3.0
  - @adatechnology/game-vegetation-species@0.4.0
  - @adatechnology/game-urban@1.0.0

## 0.7.5

### Patch Changes

- Updated dependencies [ca75301]
  - @adatechnology/game-render-three@0.6.0

## 0.7.4

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-render-three@0.5.14
  - @adatechnology/game-urban@0.9.5

## 0.7.3

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-render-three@0.5.13
  - @adatechnology/game-urban@0.9.4

## 0.7.2

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-render-three@0.5.12
  - @adatechnology/game-urban@0.9.3

## 0.7.1

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-render-three@0.5.11
  - @adatechnology/game-urban@0.9.1

## 0.7.0

### Minor Changes

- 93fd867: Água corrente da sarjeta como malha própria (largura e fundura por célula, borda irregular, ondas na direção do fluxo, esteiras, espuma, aneis da chuva, céu por Fresnel) e cascata na boca de lobo; a água escurece o concreto sob ela e o chão molhado tem rugosidade 0,28.
- 54cef9d: Casa na rua (spec 011): a rua das casas (planta, obra em etapas, redes, árvores, estacionamento) vira composição do SDK em `game-kit-scene`; chuva que escorre do telhado à boca de lobo (`createRunoff`), chão molhado que escurece e forma poça, vagas marcadas (com motos) e carros do mix civil da frota, quatro árvores pequenas de rua que convivem com postes e redes, vala em corte limpo até o cano com a terra por volume, e `?teste=fuga` no distrito.

### Patch Changes

- Updated dependencies [54cef9d]
- Updated dependencies [1d8e2d4]
  - @adatechnology/game-urban@0.9.0
  - @adatechnology/game-vegetation-species@0.3.0

## 0.6.0

### Minor Changes

- ed9920b: Energia enterrada como opção da rede do bairro (spec 011): banco de dutos concretado sob a calçada (BT em cima, telecom, MT no fundo), caixas de passagem, transformador em pedestal, ramal subterrâneo até o padrão e coluna de iluminação alimentada por baixo, com validador (separação, energia nunca abaixo do esgoto, espaçamento das caixas). Cratera que alcança o banco corta os cabos (`powerOutageOf`). A planta aceita `street: 'network_underground'`; a casa sem rede não acende cômodo, janela nem lâmpada de fora.

### Patch Changes

- Updated dependencies [ed9920b]
  - @adatechnology/game-urban@0.8.0

## 0.5.18

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-render-three@0.5.10
  - @adatechnology/game-urban@0.7.16

## 0.5.17

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-render-three@0.5.9
  - @adatechnology/game-urban@0.7.15

## 0.5.16

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-render-three@0.5.8
  - @adatechnology/game-urban@0.7.14

## 0.5.15

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-render-three@0.5.7
  - @adatechnology/game-urban@0.7.12

## 0.5.14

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
  - @adatechnology/game-render-three@0.5.6
  - @adatechnology/game-urban@0.7.11

## 0.5.13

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
  - @adatechnology/game-render-three@0.5.5
  - @adatechnology/game-urban@0.7.10

## 0.5.12

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-render-three@0.5.4
  - @adatechnology/game-urban@0.7.8

## 0.5.11

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-render-three@0.5.3
  - @adatechnology/game-urban@0.7.7

## 0.5.10

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-render-three@0.5.2
  - @adatechnology/game-urban@0.7.6

## 0.5.9

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-render-three@0.5.1
  - @adatechnology/game-urban@0.7.5

## 0.5.8

### Patch Changes

- Updated dependencies [a41cb89]
- Updated dependencies [5c3c88c]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-render-three@0.5.0
  - @adatechnology/game-shapes-three@0.4.2
  - @adatechnology/game-urban@0.7.4

## 0.5.7

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-render-three@0.4.7
  - @adatechnology/game-urban@0.7.2

## 0.5.6

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-render-three@0.4.6
  - @adatechnology/game-urban@0.7.1

## 0.5.5

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-urban@0.7.0
  - @adatechnology/game-render-three@0.4.5

## 0.5.4

### Patch Changes

- b3670e1: A chuva não passa por nada que tenha teto. Além das casas, agora alimentam o `RainCover` do host: os carros, ônibus e caminhões (`createVehicleRainCover` em `game-vehicles`, a cabine do `cabinEnclosure` mais o teto e as janelas que sobraram; caçamba aberta, moto, barco, avião, helicóptero e trator ficam descobertos; teto arrancado, para-brisa quebrado ou furo de 30 cm ou mais deixam a chuva entrar; o carro em movimento só gira o retângulo e a versão só sobe a cada 1 m ou 5 graus, `createVehicleRainCovers` em `game-vehicles-three` liga isso ao host), os prédios, torres de vigia, contêineres e barracas do `game-urban` (`builder.covers`, fora de `scene()`, então nada do que é desenhado muda; a área de teste e o distrito de referência alimentam o host) e, nas casas, a edícula, a sauna, a casinha de cachorro e o banheiro externo do lote (`createItemRainCover`). O `game-contracts` ganha `createFootprintRainCover` (retângulos girados que se movem) e `createFixedFootprintRainCover` (retângulos fixos respondidos por uma grade). Copas de árvore não seguram a chuva.
- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-urban@0.6.0
  - @adatechnology/game-render-three@0.4.4

## 0.5.3

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-render-three@0.4.3
  - @adatechnology/game-urban@0.5.4

## 0.5.2

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-render-three@0.4.2
  - @adatechnology/game-urban@0.5.3

## 0.5.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-render-three@0.4.1
  - @adatechnology/game-urban@0.5.1

## 0.5.0

### Minor Changes

- 30a8199: Desenho das redes do bairro (spec 011, T2.8d). `game-urban/networks`: `distributionHardwareOf` (cruzeta e isoladores na faixa MT, trafo com buchas, grampo da BT, uma braçadeira por cabo de telecom, braço e luminária, olhal do estai, tudo lido das `slots`), `networkLampsOf` (o estado da lâmpada do #470 por nó `light`) e o `DistributionSpec` com `crossarm`, `insulators`, `bushings`, `lowVoltage`, `telecom` e `guy`. `game-urban-three`: `createUrbanThree(...).drawNetworks(networks, { isNight, lamps, surfaceAt, poles })` com mastros e ferragem instanciados, vãos fundidos por classe com catenária (`spans`: faixa de índices por vão), estai nos postes de esquina e fim de linha ancorado na calçada, LOD de longe em `LineSegments` (`setFocus`), luzes pelo `LightBudget` do host; cerca de 10 chamadas perto. `game-floorplan-three`: em `street: 'network'` a casa não desenha mais o ramal aéreo (é da rede). O poste `concrete_distribution` desenhado sozinho pelo registro continua o braço simples (golden da área de teste sem diff).

  Rua de verdade (revisão do dono): a MT corre por todo poste de rua do alimentador (cruzeta e 3 fases em todos), não só até o trafo. O ramal sai do poste em frente ao lote ou atravessa a rua em linha reta (no máximo `power.dropMaxSkew` = 30° da normal), nunca passa sobre outro lote, e cada poste leva no máximo `power.dropsPerPole` = 4 ramais; sem poste que sirva, o gerador acrescenta um na estação do lote. O `validateNetworks` ganha `frontages` (de `GeneratedNetworks.frontages`) e os códigos `drop_skewed`, `drop_off_frontage`, `drop_over_other_lot` e `pole_too_many_drops`; aviso novo `drop_off_practice`. O padrão de entrada em `street: 'network'` é um poste fino de concreto de 6 m (`NETWORK_POST`) com o ramal ancorado na face da rua, a caixa do medidor no pé (`meter.place: 'post'`) e o eletroduto descendo pela face: nenhum fio do topo do poste até outro ponto (o objeto `service_entrance` ganha a variante `network`).

### Patch Changes

- Updated dependencies [30a8199]
  - @adatechnology/game-urban@0.5.0

## 0.4.0

### Minor Changes

- 3a0d4fb: Postes de verdade à noite, tudo opcional (quem não liga as opções desenha igual a antes):

  - `game-urban`: o poste falhando (`flicker: true`) põe o mesmo `flickerPhase` (`flickerPhaseOf(x, z)`) na lente e na luz. As peças sem falha não mudam.
  - `game-urban-three`, `physicalLights: true` (com `lights`): a luz do poste recebe `physicalIntensityOf(part)` e o holofote `physicalIntensityOf(part, feixe)`. Os números do time foram afinados no r128 sem luz fisicamente correta; o fator faz o chão no pé do poste (ou onde o feixe bate) ficar tão claro quanto na página. Sem a opção, as fontes mantêm os números da página.
  - `game-urban-three`, `flickerLenses: true`: o poste falhando pisca a cabeça junto com a luz. A fase é arredondada para 4 grupos, com um material de lente por cor e grupo, e as duas seguem `flickerLevel` (`LAMP_FLICKER`). Assim a cabeça pisca mesmo sem luz real. Sem a opção, a lente fica acesa e a luz segue a fórmula da página (`sin(23t + x)`...), nos dois caminhos.
  - Exporta `physicalIntensityOf`, `flickerLevel`, `flickerGroupOf`, `flickerGroupPhase` e `LAMP_FLICKER`.

### Patch Changes

- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [08c5801]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [b37d94f]
- Updated dependencies [f9d5dbc]
- Updated dependencies [3a0d4fb]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [a4637d8]
- Updated dependencies [b3fb084]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-render-three@0.4.0
  - @adatechnology/game-urban@0.4.0
  - @adatechnology/game-shapes-three@0.4.1

## 0.3.16

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes-three@0.4.0

## 0.3.15

### Patch Changes

- Updated dependencies [f4cf94f]
- Updated dependencies [33d2474]
- Updated dependencies [71b5bef]
  - @adatechnology/game-render-three@0.3.0

## 0.3.14

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-urban@0.3.13

## 0.3.13

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-urban@0.3.12

## 0.3.12

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-urban@0.3.11

## 0.3.11

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-urban@0.3.10

## 0.3.10

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-urban@0.3.9

## 0.3.9

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-urban@0.3.8

## 0.3.8

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-urban@0.3.7

## 0.3.7

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-urban@0.3.6

## 0.3.6

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-urban@0.3.5

## 0.3.5

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-urban@0.3.4

## 0.3.4

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-urban@0.3.3

## 0.3.3

### Patch Changes

- Updated dependencies [157b90d]
  - @adatechnology/game-render-three@0.2.0

## 0.3.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-urban@0.3.2

## 0.3.1

### Patch Changes

- fd68284: No `any` in the three.js adapters of interactables, vegetation and urban: they take three's own types (`typeof THREE`, `Object3D`, `IUniform`, `HTMLCanvasElement`). New exported types: `SwayMaterial` and `UrbanLight`.
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [106c0f5]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-urban@0.3.1
  - @adatechnology/game-vegetation@0.2.1
  - @adatechnology/game-shapes-three@0.3.1

## 0.3.0

### Minor Changes

- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 455522d: New `./testing` subpath on each package that ships a test area or bench (spec 005, D6): `import { createXTestModule } from '@adatechnology/game-<pkg>/testing'`. The test areas, benches and their texts moved behind it so the runtime entry does not carry them. Nothing is removed: every export that used to be on the package root is still there, `@deprecated`, and will be removed in the next major. The ESM build splits chunks (`splitting: true`), so the root and `./testing` share one copy of the module-level registries.
- 7abe6b1: `game-urban` has two new optional options (spec 005, D1 and D7): `createVehicleProvider({ ids })` and `createPlantProvider({ pickSpecies })` take the fleet and the species by option. Without them nothing changes: `ids` still defaults to `PARKED_VEHICLE_IDS` and the species still come from the `region` table of `game-vegetation-species`. The default is deprecated and will be removed in the next major; `PARKED_VEHICLE_IDS` and `region` are `@deprecated` too. Recommended path: `defaultUrbanProviders()` of `@adatechnology/game-kit-defaults`, or your own `ids` and `pickSpecies`.

  `game-urban-three`: `createPlantResolver({ toSpec })` and the `providers` and `plantSpec` options of `createUrbanTestModule` are new and optional; the defaults (`toSpec` of `game-vegetation-species`, the providers of `game-urban`) are deprecated and will be removed in the next major.

### Patch Changes

- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [455522d]
- Updated dependencies [7b77aa7]
- Updated dependencies [41b9dd4]
- Updated dependencies [d97cf9f]
- Updated dependencies [05fbba9]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
- Updated dependencies [7abe6b1]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-render-three@0.1.0
  - @adatechnology/game-urban@0.3.0

## 0.2.9

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-vehicles-three@0.4.0
  - @adatechnology/game-urban@0.2.8

## 0.2.8

### Patch Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.
- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0
  - @adatechnology/game-vehicles-three@0.3.7

## 0.2.7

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
  - @adatechnology/game-urban@0.2.7
  - @adatechnology/game-vehicles-three@0.3.6

## 0.2.6

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-urban@0.2.6
  - @adatechnology/game-vehicles-three@0.3.5

## 0.2.5

### Patch Changes

- 2961d53: Deformable ground: new `game-terrain` and `game-terrain-three` (height field with strata per column, digging by material and blow, marks under a budget, clods, fire). The test room's floor is now a terrain, and each area lays its own ground through `TestableModule.ground`. The room's `craters` option is gone: the floor always digs. Adds the catalogue materials `asphalt`, `sand`, `gravel`, `turf` and `mortar`.
- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-vehicles-three@0.3.4
  - @adatechnology/game-urban@0.2.5

## 0.2.4

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-vehicles-three@0.3.3
  - @adatechnology/game-urban@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies [bf68a04]
- Updated dependencies [2e89152]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-vehicles-three@0.3.2
  - @adatechnology/game-urban@0.2.3

## 0.2.2

### Patch Changes

- df42f4b: Every builder of the kit marks what it draws with its origin (`markKitOrigin`, `kitOriginOf`, `unmarkedDrawings` of `game-contracts`): a car of the fleet, a house or wall, a piece of furniture, a person, an animal, a plant, an item (and whether it is still a stand-in shape), a weapon, the street, effects and the room. The test room lists its modules (`room.modules()`), and `tools/kit-audit/scene.mjs` opens each area and fails on anything drawn on the spot instead of coming from the SDK that owns it.
- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-vehicles-three@0.3.1
  - @adatechnology/game-urban@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [d64e58a]
  - @adatechnology/game-vehicles-three@0.3.0
  - @adatechnology/game-urban@0.2.1

## 0.2.0

### Minor Changes

- 3be5d21: Testes e ferramentas no three r160 (o pacote do three passa a pedir `>=0.160.0`); os goldens que o r160 muda foram regravados uma vez: torno dos pneus (ordem dos índices), cores misturadas no espaço linear, um tampo extrudado pelo earcut 2.2.4 e as cores do terreno urbano.

### Patch Changes

- a6d6e09: Planos, cilindros, cones, caixas (e a caixa arredondada), o prisma extrudado e as esferas de alcance da área de teste passam pelo `shapeGeometries` do game-shapes-three: mesmos bytes do three (goldens exatos), com cache por parâmetros.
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
- Updated dependencies [20cc300]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [fcd0be6]
- Updated dependencies [3be5d21]
- Updated dependencies [5af569f]
- Updated dependencies [dfb86ba]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-vehicles-three@0.2.0
  - @adatechnology/game-floorplan@0.2.2
  - @adatechnology/game-urban@0.2.0
  - @adatechnology/game-shapes-three@0.1.1

## 0.1.0

### Minor Changes

- 8762b85: Módulo de teste da cidade (spec 001, T7.3e): `createUrbanTestModule` e `loadUrbanTestModule` põem na sala os cinco postes, a grade de ruas com quarteirão, um trecho de terreno e os dez bairros da amostra da Galeria como itens, com os catálogos do jogo (`urban: { packs, patch, remove }`). A bancada desenha qualquer bairro à frente do jogador com semente, fração de lampiões acesos, orçamento de luzes e, se pedido, os veículos da frota e as espécies da região; camadas do alcance das luzes e da caixa de cada amostra; métricas de chamadas, triângulos, luzes reais e instâncias; oito cenários `urban_*` (altura dos postes, orçamento de luzes, faixas, altura dos prédios, semente, lampiões queimados, terreno e provedores). `examples/urban-test-area` (global `UrbanArea`, `?area=urban`) e o módulo também na `interactables-test-area`.
- 528db5a: Novos pacotes `game-urban` e `game-urban-three` (spec 001, T7.3a): o padrão urbano da Galeria do Vale Cinzento. `game-urban` (sem three.js) traz os cinco postes (`led_double`, `concrete_arm`, `cast_iron`, `wood_crossarm`, `flood_tower`) com o orçamento de luzes do time (16 luzes reais por cena, contador que fica negativo como o `LB`), ruas com faixa a cada 5 m, calçadas, grade de ruas, quarteirões preenchidos com os prédios do `game-floorplan` pela mesma sequência de sorteio da página, e os adereços (cerca, barraca, pinheiro, árvore, contêiner, torre de vigia com holofote, sacos de areia, letreiro, fios); catálogos por registro (`packs`, `patch`, `remove`, `shapes`) e todos os números por opção. `game-urban-three` desenha as cenas em three.js (r128 ou mais nova): caixas de borda arredondada, instâncias, janelas acesas e apagadas, placas em canvas, luzes e as animações. `neighbourhoods` traz os dez padrões de bairro da amostra da Galeria (centro, subúrbio, bairro popular, rua histórica, industrial e porto, vila ferroviária, serra, palafitas, militar, rural) como dados com compositores, textos em pt-BR e en, marcadores e provedores de casa, veículo e planta. `terrain` traz o terreno por camadas (relevo, cidades niveladas, rios, lagos, floresta, cor dos vértices) e a malha para o desenho, com os números do Vale Cinzento fora do SDK (`game-slice/urban`). Teste de ouro contra 34 casos da página e contra a folha de amostra inteira (G-padrao) e contra a malha do terreno e `hW`/`forestF` da página (G-terrain) (hash da cena, listas de instâncias, sombras e materiais). `createVehicleProvider` e `createPlantProvider` (T7.3d) ligam os padrões à frota (`game-vehicles-fleet`) e às espécies (`game-vegetation-species`) por partes `placement`; `game-urban-three` as desenha com `createVehicleResolver` (veículo `lite`) e `createPlantResolver`. `game-floorplan` passa a exportar `boxRadius`.

### Patch Changes

- Updated dependencies [528db5a]
- Updated dependencies [0b3c030]
- Updated dependencies [54419e4]
- Updated dependencies [35c2caa]
- Updated dependencies [537b5b0]
- Updated dependencies [0aafb73]
- Updated dependencies [8d50353]
  - @adatechnology/game-urban@0.1.0
  - @adatechnology/game-floorplan@0.2.1
  - @adatechnology/game-vegetation@0.2.0
  - @adatechnology/game-vegetation-species@0.2.0
  - @adatechnology/game-vehicles-three@0.1.0
