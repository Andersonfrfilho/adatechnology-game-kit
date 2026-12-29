# @adatechnology/game-urban

## 1.2.2

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0
  - @adatechnology/game-floorplan@0.8.3

## 1.2.1

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0
  - @adatechnology/game-floorplan@0.8.2

## 1.2.0

### Minor Changes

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
  - @adatechnology/game-floorplan@0.8.1
  - @adatechnology/game-vehicles-fleet@18.0.0

## 1.1.0

### Minor Changes

- c1a17be: Postes de concreto armado sob tiro, explosão e batida: lascam, mostram o vergalhão, perdem seção e caem com o que carregam.

  - `game-urban`: o mastro de concreto é armado (`riser_mast` ganha a gaiola) e moldado em trechos que são peças estruturais (`castInStretches`, `CAST_STRETCH_SIDES`, NBR 6118 22.4); o mastro de quatro lados colide como caixa quadrada, onde está desenhado; os vãos dos fios se prendem ao trecho da altura deles (`partHolding`).
  - `game-destruction`: o bloco de uma peça moldada mais rasa que ela (`units.size[2]`) é uma camada (`unitGrid(..., depth)`): o tiro arranca o cobrimento e segue para o bloco de trás, nunca abre um túnel de face a face; o tiro procura o bloco onde entrou um pouco para dentro da face (o arredondamento perdia os blocos dos pilares de 15 cm); uma peça moldada em blocos quebrada por um golpe não fica de pé como gaiola nua: o que estava em cima apoia nos vergalhões e cai para o lado do golpe.
  - `game-urban-three`: desenha os trechos do mastro e prende os vãos ao trecho certo.

### Patch Changes

- Updated dependencies [27b8380]
- Updated dependencies [18dae89]
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-floorplan@0.8.0

## 1.0.3

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-load-path@0.2.0
  - @adatechnology/game-floorplan@0.7.11
  - @adatechnology/game-vegetation-species@0.4.1

## 1.0.2

### Patch Changes

- f20cf7e: Map power composition (spec 028, T4.2 and T4.3): `composeCity`, `composeVillage`, `composeNeighborhood` and `composeHighway` in `game-kit-scene` lay the networks of a plan by context preset (`composeCityNetworks` takes `avoid` now); a blast reaches the poles still drawn as instances (`PoleDestructionPort.applyBlast` gives them the explosive hit of the blast's own point and energy, `PolePromotionManager.hitByBlast` takes `energy` instead of an invented `impulse`; `attachPowerNetworks` hears the world's `blast` and `explode` events and has `blast()` for a host whose blast tells nothing); the pole port follows the pieces of a pole by the meshes the renderer tags and takes any host with a destruction world and a renderer (`PoleWorldHost`), so the interactables test area uses it instead of its own copy.
- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-floorplan@0.7.10

## 1.0.1

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-floorplan@0.7.9

## 1.0.0

### Major Changes

- 8623a7d: The urban kit draws no tree of its own: `drawPine`, `drawTree`, `kit.props.pine`, `kit.props.tree`, the `crown` part (`CrownPart`, `b.crown`) and the `trunk`, `pines` and `crowns` colours of `PropColors` are gone. A neighbourhood pattern always plants through the plant provider: without `providers.plant` it uses `createPlantProvider()` (species of `game-vegetation-species`, drawn by the plant resolver of `game-urban-three`).

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [46f0787]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-vegetation-species@0.4.0
  - @adatechnology/game-floorplan@0.7.8

## 0.9.5

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-vehicles-fleet@17.0.0
  - @adatechnology/game-floorplan@0.7.7

## 0.9.4

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-floorplan@0.7.6
  - @adatechnology/game-vehicles-fleet@16.0.0

## 0.9.3

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-floorplan@0.7.5

## 0.9.2

### Patch Changes

- Updated dependencies [fd5d541]
  - @adatechnology/game-vehicles-fleet@15.0.0

## 0.9.1

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-floorplan@0.7.4

## 0.9.0

### Minor Changes

- 54cef9d: Casa na rua (spec 011): a rua das casas (planta, obra em etapas, redes, árvores, estacionamento) vira composição do SDK em `game-kit-scene`; chuva que escorre do telhado à boca de lobo (`createRunoff`), chão molhado que escurece e forma poça, vagas marcadas (com motos) e carros do mix civil da frota, quatro árvores pequenas de rua que convivem com postes e redes, vala em corte limpo até o cano com a terra por volume, e `?teste=fuga` no distrito.

### Patch Changes

- 1d8e2d4: O ramal de água de cada lote passa no meio da faixa de recobrimento (0,7 m) e não no mínimo (0,6 m): o esgoto da casa, na profundidade mínima da NBR 8160, cruza por cima dele com os 0,2 m de afastamento.
- Updated dependencies [54cef9d]
  - @adatechnology/game-vegetation-species@0.3.0
  - @adatechnology/game-vehicles-fleet@14.1.0

## 0.8.0

### Minor Changes

- ed9920b: Energia enterrada como opção da rede do bairro (spec 011): banco de dutos concretado sob a calçada (BT em cima, telecom, MT no fundo), caixas de passagem, transformador em pedestal, ramal subterrâneo até o padrão e coluna de iluminação alimentada por baixo, com validador (separação, energia nunca abaixo do esgoto, espaçamento das caixas). Cratera que alcança o banco corta os cabos (`powerOutageOf`). A planta aceita `street: 'network_underground'`; a casa sem rede não acende cômodo, janela nem lâmpada de fora.

## 0.7.16

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0
  - @adatechnology/game-floorplan@0.7.3

## 0.7.15

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0
  - @adatechnology/game-floorplan@0.7.2

## 0.7.14

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0
  - @adatechnology/game-floorplan@0.7.1
  - @adatechnology/game-vehicles-fleet@14.0.0

## 0.7.13

### Patch Changes

- Updated dependencies [ba73da5]
  - @adatechnology/game-floorplan@0.7.0

## 0.7.12

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0
  - @adatechnology/game-floorplan@0.6.2

## 0.7.11

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0
  - @adatechnology/game-vehicles-fleet@13.0.0
  - @adatechnology/game-floorplan@0.6.1

## 0.7.10

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0
  - @adatechnology/game-floorplan@0.6.0

## 0.7.9

### Patch Changes

- Updated dependencies [991b2e8]
  - @adatechnology/game-vehicles-fleet@12.0.0

## 0.7.8

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0
  - @adatechnology/game-floorplan@0.5.11

## 0.7.7

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0
  - @adatechnology/game-floorplan@0.5.10

## 0.7.6

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0
  - @adatechnology/game-floorplan@0.5.9

## 0.7.5

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0
  - @adatechnology/game-floorplan@0.5.8

## 0.7.4

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0
  - @adatechnology/game-floorplan@0.5.7

## 0.7.3

### Patch Changes

- Updated dependencies [5aa401f]
  - @adatechnology/game-vehicles-fleet@11.0.0

## 0.7.2

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0
  - @adatechnology/game-floorplan@0.5.6
  - @adatechnology/game-vehicles-fleet@10.0.0

## 0.7.1

### Patch Changes

- Updated dependencies [9412886]
- Updated dependencies [d75f761]
  - @adatechnology/game-contracts@0.42.0
  - @adatechnology/game-vehicles-fleet@9.0.0
  - @adatechnology/game-floorplan@0.5.5

## 0.7.0

### Minor Changes

- d7fa717: A cratera de uma carga no chão usa a energia real da carga. Os `specificEnergy` do solo são de joules reais (1 kg de TNT = 4,184 MJ; a granada de 800 kJ, a carga de contato de 4,2 MJ), mas o mundo de destruição entregava ao terreno o `energy` da escala de dano do arsenal (0,24 kg = 200 kJ): toda cratera saía com 1/5 da energia. `applyHit` explosivo agora lê `hit.tnt` vezes `TNT_JOULES` (exportado de `game-contracts`) quando o golpe traz `hasCharge` (novo em `Hit`: o mundo de destruição o marca quando a explosão recebeu `charge.tnt`, como a sala faz com toda carga do arsenal); sem carga dita, segue o `energy`. O PG-7V (0,45 kg) passa de 0,19 m para 0,39 m de fundo no solo do quintal.

  Os canos enterrados da casa (esgoto da NBR 8160 e águas pluviais da NBR 10844) quebram com cratera como a rede da rua: `createHouseBuriedPipes` (`game-floorplan-three`) lê o estágio de instalações e pergunta a `breachOf` de `game-urban`; o cano que a bacia alcança aparece no buraco, o que ela corta até a linha de centro quebra (vão) e vaza (`leakOfPipe`, novo em `game-urban`). `ModuleHost` ganha `onCrater` e `addTap` (`HostTap`), que a sala implementa com o terreno e o `game-fluids`; a área de casas liga os dois.

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0
  - @adatechnology/game-floorplan@0.5.4

## 0.6.0

### Minor Changes

- b3670e1: A chuva não passa por nada que tenha teto. Além das casas, agora alimentam o `RainCover` do host: os carros, ônibus e caminhões (`createVehicleRainCover` em `game-vehicles`, a cabine do `cabinEnclosure` mais o teto e as janelas que sobraram; caçamba aberta, moto, barco, avião, helicóptero e trator ficam descobertos; teto arrancado, para-brisa quebrado ou furo de 30 cm ou mais deixam a chuva entrar; o carro em movimento só gira o retângulo e a versão só sobe a cada 1 m ou 5 graus, `createVehicleRainCovers` em `game-vehicles-three` liga isso ao host), os prédios, torres de vigia, contêineres e barracas do `game-urban` (`builder.covers`, fora de `scene()`, então nada do que é desenhado muda; a área de teste e o distrito de referência alimentam o host) e, nas casas, a edícula, a sauna, a casinha de cachorro e o banheiro externo do lote (`createItemRainCover`). O `game-contracts` ganha `createFootprintRainCover` (retângulos girados que se movem) e `createFixedFootprintRainCover` (retângulos fixos respondidos por uma grade). Copas de árvore não seguram a chuva.

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0
  - @adatechnology/game-floorplan@0.5.3
  - @adatechnology/game-vehicles-fleet@8.0.0

## 0.5.4

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0
  - @adatechnology/game-floorplan@0.5.2

## 0.5.3

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0
  - @adatechnology/game-floorplan@0.5.1

## 0.5.2

### Patch Changes

- Updated dependencies [32547af]
  - @adatechnology/game-floorplan@0.5.0

## 0.5.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0
  - @adatechnology/game-floorplan@0.4.1

## 0.5.0

### Minor Changes

- 30a8199: Desenho das redes do bairro (spec 011, T2.8d). `game-urban/networks`: `distributionHardwareOf` (cruzeta e isoladores na faixa MT, trafo com buchas, grampo da BT, uma braçadeira por cabo de telecom, braço e luminária, olhal do estai, tudo lido das `slots`), `networkLampsOf` (o estado da lâmpada do #470 por nó `light`) e o `DistributionSpec` com `crossarm`, `insulators`, `bushings`, `lowVoltage`, `telecom` e `guy`. `game-urban-three`: `createUrbanThree(...).drawNetworks(networks, { isNight, lamps, surfaceAt, poles })` com mastros e ferragem instanciados, vãos fundidos por classe com catenária (`spans`: faixa de índices por vão), estai nos postes de esquina e fim de linha ancorado na calçada, LOD de longe em `LineSegments` (`setFocus`), luzes pelo `LightBudget` do host; cerca de 10 chamadas perto. `game-floorplan-three`: em `street: 'network'` a casa não desenha mais o ramal aéreo (é da rede). O poste `concrete_distribution` desenhado sozinho pelo registro continua o braço simples (golden da área de teste sem diff).

  Rua de verdade (revisão do dono): a MT corre por todo poste de rua do alimentador (cruzeta e 3 fases em todos), não só até o trafo. O ramal sai do poste em frente ao lote ou atravessa a rua em linha reta (no máximo `power.dropMaxSkew` = 30° da normal), nunca passa sobre outro lote, e cada poste leva no máximo `power.dropsPerPole` = 4 ramais; sem poste que sirva, o gerador acrescenta um na estação do lote. O `validateNetworks` ganha `frontages` (de `GeneratedNetworks.frontages`) e os códigos `drop_skewed`, `drop_off_frontage`, `drop_over_other_lot` e `pole_too_many_drops`; aviso novo `drop_off_practice`. O padrão de entrada em `street: 'network'` é um poste fino de concreto de 6 m (`NETWORK_POST`) com o ramal ancorado na face da rua, a caixa do medidor no pé (`meter.place: 'post'`) e o eletroduto descendo pela face: nenhum fio do topo do poste até outro ponto (o objeto `service_entrance` ganha a variante `network`).

## 0.4.0

### Minor Changes

- f9d5dbc: `lampStateOf({ seed, x, z, shares: { lit, flicker } })`: escolhe por semente e pelo lugar quais postes acendem, quais falham (piscam) e quais estão queimados, sem tirar número do `b.random` da cena.
- 3a0d4fb: Postes de verdade à noite, tudo opcional (quem não liga as opções desenha igual a antes):

  - `game-urban`: o poste falhando (`flicker: true`) põe o mesmo `flickerPhase` (`flickerPhaseOf(x, z)`) na lente e na luz. As peças sem falha não mudam.
  - `game-urban-three`, `physicalLights: true` (com `lights`): a luz do poste recebe `physicalIntensityOf(part)` e o holofote `physicalIntensityOf(part, feixe)`. Os números do time foram afinados no r128 sem luz fisicamente correta; o fator faz o chão no pé do poste (ou onde o feixe bate) ficar tão claro quanto na página. Sem a opção, as fontes mantêm os números da página.
  - `game-urban-three`, `flickerLenses: true`: o poste falhando pisca a cabeça junto com a luz. A fase é arredondada para 4 grupos, com um material de lente por cor e grupo, e as duas seguem `flickerLevel` (`LAMP_FLICKER`). Assim a cabeça pisca mesmo sem luz real. Sem a opção, a lente fica acesa e a luz segue a fórmula da página (`sin(23t + x)`...), nos dois caminhos.
  - Exporta `physicalIntensityOf`, `flickerLevel`, `flickerGroupOf`, `flickerGroupPhase` e `LAMP_FLICKER`.

- a4637d8: `generateNetworks` em `@adatechnology/game-urban/networks`: as redes do bairro geradas do plano de cidade e dos lotes do site, como dado. Postes de um lado da rua a 0,4 m do meio-fio, vãos de 30 a 40 m na divisa dos lotes, longe de portão (`avoid`), poste de esquina e de fim de linha com estai, intermediário a 5 m da pista transversal; trafos pela demanda diversificada no centro de carga, MT só até eles, BT até 200 m para cada lado, ramal do poste mais próximo; luminária em todo poste; telecom com feixe de 3 a 5 cabos e alguns gatos sem medidor na periferia (pela semente); esgoto no eixo com PV em todo cruzamento e a cada 80 m até o interceptor da margem e a ETE na borda; galeria de drenagem com bocas de lobo nas esquinas e a cada 60 m até o muro de ala; água sob a calçada oposta com registro e hidrante no cruzamento. Regras de traçado em `rules.layout` (`DEFAULT_NETWORK_LAYOUT`), aresta nova `storm_gutter` (sarjeta, canal aberto) e poste `concrete_distribution` no registro com as faixas (`slots`). Poste a mais para o lote fora do alcance do ramal, esquina de T e esquinas ligadas por vão, circuito acima do maior trafo dividido, elevatória (`pumping_station`) onde o esgoto passaria de 4,5 m ou a galeria desceria abaixo do rio, ETE na borda sem rio; `warnings` diz o que foi assentado contra a regra por falta de lugar. Mesma entrada, mesmos bytes (spec 011, T2.8b).
- b3fb084: Entrada nova `@adatechnology/game-urban/networks`: as redes do bairro (energia MT e BT, iluminação, telecom, esgoto, drenagem, água) como dado, sem three.js. Tipos de nó e aresta, regras com `resolveNetworkRules` (folgas por classe, demanda diversificada e trafos, declividade, recobrimento, cruzamentos), faixas do poste de distribuição (`DEFAULT_POLE_SLOTS`, `checkPoleSlots`; `PoleSlots` e `DistributionSpec` no registro de postes), o grafo (`buildNetworkGraph`, `connectedNodes`, `circuitOf`) e `validateNetworks` com códigos estáveis em `NETWORK_VIOLATION`. O lado do lote é o `UtilityConnection` do `game-contracts`. Nada muda na saída de `createUrban` (spec 011, T2.8a).

### Patch Changes

- Updated dependencies [cd5113c]
- Updated dependencies [ff1a27b]
- Updated dependencies [f1c7229]
- Updated dependencies [e3a9ee8]
- Updated dependencies [78ac539]
- Updated dependencies [5e05bb2]
- Updated dependencies [f17aebb]
- Updated dependencies [6fb91f5]
- Updated dependencies [c8b5c71]
- Updated dependencies [6356f68]
- Updated dependencies [65b522a]
- Updated dependencies [631d9d0]
- Updated dependencies [c394683]
- Updated dependencies [8d26913]
  - @adatechnology/game-contracts@0.36.0
  - @adatechnology/game-floorplan@0.4.0
  - @adatechnology/game-vehicles-fleet@7.0.0

## 0.3.13

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0
  - @adatechnology/game-floorplan@0.3.13

## 0.3.12

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0
  - @adatechnology/game-floorplan@0.3.12

## 0.3.11

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0
  - @adatechnology/game-floorplan@0.3.11

## 0.3.10

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0
  - @adatechnology/game-floorplan@0.3.10

## 0.3.9

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0
  - @adatechnology/game-floorplan@0.3.9

## 0.3.8

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0
  - @adatechnology/game-floorplan@0.3.8

## 0.3.7

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0
  - @adatechnology/game-floorplan@0.3.7

## 0.3.6

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0
  - @adatechnology/game-floorplan@0.3.6

## 0.3.5

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0
  - @adatechnology/game-floorplan@0.3.5

## 0.3.4

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0
  - @adatechnology/game-floorplan@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0
  - @adatechnology/game-floorplan@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0
  - @adatechnology/game-floorplan@0.3.2

## 0.3.1

### Patch Changes

- 106c0f5: No `any` in the public types: `ShapeGenerator<TParams>`, `Composer<TParams>` and `PoleShapeBuilder<TSpec>` take the params type of the entry (a registry still holds entries with different params), and `Devtools.db` is a typed `MarksDatabase`.
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9314e78]
- Updated dependencies [f5cc423]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0
  - @adatechnology/game-floorplan@0.3.1

## 0.3.0

### Minor Changes

- f48b676: Lights go through the `LightBudget` of `game-render-three` (spec 005, D4 and D2). New optional `lights` (a `LightBudget`) on `createVfxRenderer`, `HouseRenderer.lighting` (`budget`), `createWeaponFx`, `createMeshApi` and `createThreeAdapter`, `createPersonBuilder`, `createWeatherRenderer`, `createHeadlights` (rules), `createLightning` and `createUrbanThree`: blast, fire and Workshop lights, the rooms' lights (their masks are written at `handle.slot`, which fixes the 12-entry mask), the rocket, the weapon light, the lamps, the flare, the headlights, the lightning flash (a leased hemisphere slot) and the street lights become requests or sources of the budget, so no light appears or goes while the game runs and no lit material recompiles. Without the option every package creates its own lights as before; that path is deprecated and goes in the next major, and the goldens that read light nodes stay on it. `ModuleHost` gains `lights` and `pools` (`unknown`: read them with `isLightBudget` and `isRenderPools`), the test room creates both and exposes `lights` and `webgl`. `game-urban` renames its counter to `LightAllowance`/`createLightAllowance`/`DEFAULT_LIGHT_ALLOWANCE` (the old names stay, deprecated). `game-render-three` gains `shadowSettings` and `LightLease.invalidateShadow`. `game-vehicles` takes `particleMaterials` (a structural pool) so the puffs' shader programs survive them; `game-weapons-three` takes `pools` for the flamethrower droplets and ground flames. The lint rule that forbids creating a light outside the budget is now an error.
- 7abe6b1: `game-urban` has two new optional options (spec 005, D1 and D7): `createVehicleProvider({ ids })` and `createPlantProvider({ pickSpecies })` take the fleet and the species by option. Without them nothing changes: `ids` still defaults to `PARKED_VEHICLE_IDS` and the species still come from the `region` table of `game-vegetation-species`. The default is deprecated and will be removed in the next major; `PARKED_VEHICLE_IDS` and `region` are `@deprecated` too. Recommended path: `defaultUrbanProviders()` of `@adatechnology/game-kit-defaults`, or your own `ids` and `pickSpecies`.

  `game-urban-three`: `createPlantResolver({ toSpec })` and the `providers` and `plantSpec` options of `createUrbanTestModule` are new and optional; the defaults (`toSpec` of `game-vegetation-species`, the providers of `game-urban`) are deprecated and will be removed in the next major.

### Patch Changes

- Updated dependencies [15046ce]
- Updated dependencies [3dbca8c]
- Updated dependencies [7b77aa7]
- Updated dependencies [d97cf9f]
- Updated dependencies [81bd9c0]
- Updated dependencies [351d09e]
- Updated dependencies [b97f318]
- Updated dependencies [f48b676]
- Updated dependencies [fab813c]
  - @adatechnology/game-contracts@0.22.0
  - @adatechnology/game-floorplan@0.3.0
  - @adatechnology/game-vehicles-fleet@6.0.0

## 0.2.8

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-contracts@0.21.0
  - @adatechnology/game-vehicles-fleet@5.0.0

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

## 0.2.6

### Patch Changes

- Updated dependencies [73f3cf2]
  - @adatechnology/game-contracts@0.19.0
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.5

### Patch Changes

- Updated dependencies [2c9c963]
- Updated dependencies [2961d53]
- Updated dependencies [3aec7f3]
  - @adatechnology/game-contracts@0.18.0
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.4

### Patch Changes

- Updated dependencies [da5261d]
- Updated dependencies [50d8074]
- Updated dependencies [2a371c7]
  - @adatechnology/game-contracts@0.17.0
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.3

### Patch Changes

- Updated dependencies [bf68a04]
  - @adatechnology/game-contracts@0.16.0
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.2

### Patch Changes

- Updated dependencies [df42f4b]
  - @adatechnology/game-contracts@0.15.0
  - @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.1

### Patch Changes

- @adatechnology/game-vehicles-fleet@4.0.0

## 0.2.0

### Minor Changes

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
- 5af569f: Skyscrapers are limited to 60 storeys by default (owner, 2026-10-25), configurable. `game-floorplan-structure`: `SKYSCRAPER_MAX_STOREYS` (60), the
  default `range` is `[20, 60]` and `SkyscraperOptions.range` raises it. The office and residential tower presets follow it, and the zone `zt` is now 60
  storeys and 240 m. `game-urban`: `towers.maxStoreys` (default 60), per-preset `minStoreys`/`maxStoreys` and `towerPresetOf`.

  `skyscraperLayout` sizes the bays by the wind (`sizeForWind`, default on, above 180 m): a 60-storey tower passes H/500 (1/521) with 14.5 m bays; `false` keeps the raw layout.

- dfb86ba: City plans (zoning): `urban.cities` with the registries of district kinds (22) and city plans (6: metropolis, regional city, port city, rail town, country town, mountain village), `layout(plan, { maxFloors, locale })` with `districtAt` (the last district wins) and the grid of `blocks` of a district, `stats` by kind and `fillBlock`, which fills a block through `block.fill` with the heights of its storeys. Opt-in data: nothing is drawn unless called. Options `cities.maxFloors` (60) and `districtKinds` / `cityPlans` under `packs`, `patch` and `remove`.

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
- Updated dependencies [20cc300]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [3be5d21]
- Updated dependencies [dbe8de3]
- Updated dependencies [b3f1cf1]
  - @adatechnology/game-contracts@0.14.0
  - @adatechnology/game-floorplan@0.2.2
  - @adatechnology/game-vehicles-fleet@3.0.0

## 0.1.0

### Minor Changes

- 528db5a: Novos pacotes `game-urban` e `game-urban-three` (spec 001, T7.3a): o padrão urbano da Galeria do Vale Cinzento. `game-urban` (sem three.js) traz os cinco postes (`led_double`, `concrete_arm`, `cast_iron`, `wood_crossarm`, `flood_tower`) com o orçamento de luzes do time (16 luzes reais por cena, contador que fica negativo como o `LB`), ruas com faixa a cada 5 m, calçadas, grade de ruas, quarteirões preenchidos com os prédios do `game-floorplan` pela mesma sequência de sorteio da página, e os adereços (cerca, barraca, pinheiro, árvore, contêiner, torre de vigia com holofote, sacos de areia, letreiro, fios); catálogos por registro (`packs`, `patch`, `remove`, `shapes`) e todos os números por opção. `game-urban-three` desenha as cenas em three.js (r128 ou mais nova): caixas de borda arredondada, instâncias, janelas acesas e apagadas, placas em canvas, luzes e as animações. `neighbourhoods` traz os dez padrões de bairro da amostra da Galeria (centro, subúrbio, bairro popular, rua histórica, industrial e porto, vila ferroviária, serra, palafitas, militar, rural) como dados com compositores, textos em pt-BR e en, marcadores e provedores de casa, veículo e planta. `terrain` traz o terreno por camadas (relevo, cidades niveladas, rios, lagos, floresta, cor dos vértices) e a malha para o desenho, com os números do Vale Cinzento fora do SDK (`game-slice/urban`). Teste de ouro contra 34 casos da página e contra a folha de amostra inteira (G-padrao) e contra a malha do terreno e `hW`/`forestF` da página (G-terrain) (hash da cena, listas de instâncias, sombras e materiais). `createVehicleProvider` e `createPlantProvider` (T7.3d) ligam os padrões à frota (`game-vehicles-fleet`) e às espécies (`game-vegetation-species`) por partes `placement`; `game-urban-three` as desenha com `createVehicleResolver` (veículo `lite`) e `createPlantResolver`. `game-floorplan` passa a exportar `boxRadius`.

### Patch Changes

- Updated dependencies [528db5a]
- Updated dependencies [54419e4]
- Updated dependencies [5718964]
- Updated dependencies [1ea43bd]
  - @adatechnology/game-floorplan@0.2.1
  - @adatechnology/game-vegetation-species@0.2.0
  - @adatechnology/game-vehicles-fleet@2.0.0
