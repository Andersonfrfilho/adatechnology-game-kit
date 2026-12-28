# @adatechnology/game-floorplan

## 0.8.3

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.8.2

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.8.1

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

## 0.8.0

### Minor Changes

- 18dae89: Toda porta deixa uma pessoa passar. O vão na alvenaria é de no mínimo 0,80 m (`DOOR_MIN_OPENING`: folha de 70 cm mais o batente); com 0,70 m sobravam 0,60 m entre os marcos para um corpo de 0,64 m, e não se entrava no banheiro. A porta deixou de tirar a altura de um guarda-corpo na mesma linha de parede (saía com 0,95 m, com uma faixa de parede atravessada no vão), e um vão de guarda-corpo (a escada da varanda) não ganha mais batente nem folha. No estado abandonado, casa apertada volta a ter as duas manchas de sangue. O layout do Visor de casas 3D (`visorLayout`) mantém as portas do time.

### Patch Changes

- Updated dependencies [27b8380]
  - @adatechnology/game-contracts@0.62.1

## 0.7.11

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0

## 0.7.10

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.7.9

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.7.8

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.7.7

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-contracts@0.58.0

## 0.7.6

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0

## 0.7.5

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0

## 0.7.4

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0

## 0.7.3

### Patch Changes

- Updated dependencies [f9a1938]
  - @adatechnology/game-contracts@0.54.0

## 0.7.2

### Patch Changes

- Updated dependencies [2ef7deb]
  - @adatechnology/game-contracts@0.53.0

## 0.7.1

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-contracts@0.52.0

## 0.7.0

### Minor Changes

- ba73da5: O móvel da planta pode dizer o peso real (`FurnitureDef.massKg`, repartido entre as peças pelo peso de cada uma) e o material de uma peça desenhada pelo id (`partMaterials`): a máquina de lavar pesa 70 kg de aço, o micro-ondas 14 kg de aço e a tela da TV é de vidro.

## 0.6.2

### Patch Changes

- Updated dependencies [6b6498c]
  - @adatechnology/game-contracts@0.51.0

## 0.6.1

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [fd2ae21]
- Updated dependencies [aa2385b]
- Updated dependencies [aa2385b]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
- Updated dependencies [805d276]
  - @adatechnology/game-contracts@0.50.0

## 0.6.0

### Minor Changes

- c418774: `FurnitureDef.material`: o corpo de um móvel da planta desenhado como "plain" passa a ser do material real que o catálogo diz (arbusto e árvore frutífera de folhagem, fonte, piscinas, jardineiras e canteiro de concreto, vaso de cerâmica, espelho de vidro, condensadora de aço), e não plástico moldado; `furnitureSpec` lê o material da entrada do catálogo.

### Patch Changes

- Updated dependencies [c418774]
- Updated dependencies [a476260]
- Updated dependencies [dfd7dd2]
- Updated dependencies [c418774]
- Updated dependencies [61122e9]
- Updated dependencies [dfd7dd2]
  - @adatechnology/game-contracts@0.49.0

## 0.5.11

### Patch Changes

- Updated dependencies [1a70d56]
  - @adatechnology/game-contracts@0.48.0

## 0.5.10

### Patch Changes

- Updated dependencies [dec8998]
  - @adatechnology/game-contracts@0.47.0

## 0.5.9

### Patch Changes

- Updated dependencies [87d8077]
  - @adatechnology/game-contracts@0.46.0

## 0.5.8

### Patch Changes

- Updated dependencies [573f20a]
  - @adatechnology/game-contracts@0.45.0

## 0.5.7

### Patch Changes

- Updated dependencies [a41cb89]
  - @adatechnology/game-contracts@0.44.0

## 0.5.6

### Patch Changes

- Updated dependencies [4afbea0]
  - @adatechnology/game-contracts@0.43.0

## 0.5.5

### Patch Changes

- Updated dependencies [9412886]
  - @adatechnology/game-contracts@0.42.0

## 0.5.4

### Patch Changes

- Updated dependencies [d7fa717]
  - @adatechnology/game-contracts@0.41.0

## 0.5.3

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-contracts@0.40.0

## 0.5.2

### Patch Changes

- Updated dependencies [2e803a4]
  - @adatechnology/game-contracts@0.39.0

## 0.5.1

### Patch Changes

- Updated dependencies [5682afd]
  - @adatechnology/game-contracts@0.38.0

## 0.5.0

### Minor Changes

- 32547af: Móveis sem z-fighting e layout com o espaço real de cada coisa: sofá, geladeira e cuba (e mais 14 móveis do household) sem faces no mesmo plano; portas e gavetas com a faixa de abertura livre (`opening`); criado-mudo ao lado da cabeceira (`beside`), também na edícula; quadro de luz, tomadas e interruptores com a caixa real na parede; cano de gás por cima das portas; gabinete ao lado da pia na altura do tampo; vaso de planta com a copa até onde a parede deixa; cabo só em tomada do mesmo lado da parede.

  Plafon apagado em vidro branco leitoso, aceso emissivo. Conteúdo de gavetas, portas e prateleiras desenhado com o item real do catálogo (`createContainedItemModel`, `createContentsView`, `interactives.itemModel`), filho da parte que o leva desde o primeiro quadro, e cada item pegável com uma mão (`take` com `hands: 1`).

  Os goldens do Visor de casas 3D e do adaptador da equipe seguem iguais com `visorLayout` (planta) e `visor` (adaptador).

## 0.4.1

### Patch Changes

- Updated dependencies [81e70aa]
  - @adatechnology/game-contracts@0.37.0

## 0.4.0

### Minor Changes

- f17aebb: Janela e parede na explosão, como no mundo real:

  - O vão da janela fica livre: os tijolos que a parede desenha onde foi cortada param no batente, no peitoril e na verga, e nenhum aparece atrás do vidro.
  - O vidro de janela é lido como vidro comum de 4 mm (o desenho segue com 12 mm): uma granada na cozinha quebra as vidraças do cômodo e as próximas.
  - `PlanWindow.frame` e `BuildOptions.windowFrame` (`'wood'`, `'aluminium'`, `'frameless'`): moldura de madeira (lasca), de alumínio (amassa) ou blindex (vidro temperado de 8 mm, sem moldura). O padrão é madeira na casa simples e alumínio nas outras. Na sala: `?windowFrame=`.
  - O pilar de canto quebra nas duas paredes que se encontram nele, e a quina se desfaz.
  - As lascas batem na primeira face no caminho (parede, teto, móvel) e caem (`FragmentSystemOptions.sweep`), em vez de atravessar a parede e ficar presas dentro dela à vista.

### Patch Changes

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

## 0.3.13

### Patch Changes

- Updated dependencies [b0b031b]
  - @adatechnology/game-contracts@0.35.0

## 0.3.12

### Patch Changes

- Updated dependencies [779f9f4]
  - @adatechnology/game-contracts@0.34.0

## 0.3.11

### Patch Changes

- Updated dependencies [08b9519]
  - @adatechnology/game-contracts@0.33.0

## 0.3.10

### Patch Changes

- Updated dependencies [4e2d44b]
  - @adatechnology/game-contracts@0.32.0

## 0.3.9

### Patch Changes

- Updated dependencies [82f44ab]
- Updated dependencies [1dea1ac]
  - @adatechnology/game-contracts@0.31.0

## 0.3.8

### Patch Changes

- Updated dependencies [c4b8218]
  - @adatechnology/game-contracts@0.30.0

## 0.3.7

### Patch Changes

- Updated dependencies [b1f747f]
  - @adatechnology/game-contracts@0.29.0

## 0.3.6

### Patch Changes

- Updated dependencies [624ee79]
- Updated dependencies [b6677b5]
- Updated dependencies [d3f6983]
  - @adatechnology/game-contracts@0.28.0

## 0.3.5

### Patch Changes

- Updated dependencies [49b8d77]
  - @adatechnology/game-contracts@0.27.0

## 0.3.4

### Patch Changes

- Updated dependencies [c8b0e40]
  - @adatechnology/game-contracts@0.26.0

## 0.3.3

### Patch Changes

- Updated dependencies [fb985db]
- Updated dependencies [d9f3302]
- Updated dependencies [61a4a79]
- Updated dependencies [78e76b0]
  - @adatechnology/game-contracts@0.25.0

## 0.3.2

### Patch Changes

- Updated dependencies [8f07024]
  - @adatechnology/game-contracts@0.24.0

## 0.3.1

### Patch Changes

- 9314e78: Typed floorplan: `Json` is now `unknown`, and the plan records (`PlanDoor`, `PlanWall`, `PlanWindow`, `PlanGate`, `LotPath`, `Lot`, `Facade`), the resolved slots, the walkability grid (`WalkGrid`), the `placeOnFloor` options and the `generate` result (`FloorplanResult`) have their own types. Template-specific fields (`config`, `building`, extension outputs) are `unknown` and narrowed by the pack that writes them. Generated plans are unchanged.
- f5cc423: Tipa as instalações da casa (luz, gás, água, solar, edícula): `Json` vira `unknown`, cada instalação tem o seu tipo exportado e o `src` do pacote fica sem `any`. O `link` de um item aceita o id do fogão (botijão).
- Updated dependencies [a27d5ae]
- Updated dependencies [672f918]
- Updated dependencies [ebb9479]
- Updated dependencies [29782fc]
- Updated dependencies [9a151ad]
  - @adatechnology/game-contracts@0.23.0

## 0.3.0

### Minor Changes

- 81bd9c0: Engine by instance (spec 005, D5): `createFloorplan({ packs, patch, remove })` makes an engine with registries, zones and locales of its own (two engines on one page share nothing); packs are `(engine) => void` or `{ register }`. `defaultFloorplan()` is the engine behind the global `engine`, which stays exported and `@deprecated`. The package now depends on `@adatechnology/game-contracts` for `applyPatches` and `removeIds`; the IIFE bundles it.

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

## 0.2.2

### Patch Changes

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

## 0.2.1

### Patch Changes

- 528db5a: Novos pacotes `game-urban` e `game-urban-three` (spec 001, T7.3a): o padrão urbano da Galeria do Vale Cinzento. `game-urban` (sem three.js) traz os cinco postes (`led_double`, `concrete_arm`, `cast_iron`, `wood_crossarm`, `flood_tower`) com o orçamento de luzes do time (16 luzes reais por cena, contador que fica negativo como o `LB`), ruas com faixa a cada 5 m, calçadas, grade de ruas, quarteirões preenchidos com os prédios do `game-floorplan` pela mesma sequência de sorteio da página, e os adereços (cerca, barraca, pinheiro, árvore, contêiner, torre de vigia com holofote, sacos de areia, letreiro, fios); catálogos por registro (`packs`, `patch`, `remove`, `shapes`) e todos os números por opção. `game-urban-three` desenha as cenas em three.js (r128 ou mais nova): caixas de borda arredondada, instâncias, janelas acesas e apagadas, placas em canvas, luzes e as animações. `neighbourhoods` traz os dez padrões de bairro da amostra da Galeria (centro, subúrbio, bairro popular, rua histórica, industrial e porto, vila ferroviária, serra, palafitas, militar, rural) como dados com compositores, textos em pt-BR e en, marcadores e provedores de casa, veículo e planta. `terrain` traz o terreno por camadas (relevo, cidades niveladas, rios, lagos, floresta, cor dos vértices) e a malha para o desenho, com os números do Vale Cinzento fora do SDK (`game-slice/urban`). Teste de ouro contra 34 casos da página e contra a folha de amostra inteira (G-padrao) e contra a malha do terreno e `hW`/`forestF` da página (G-terrain) (hash da cena, listas de instâncias, sombras e materiais). `createVehicleProvider` e `createPlantProvider` (T7.3d) ligam os padrões à frota (`game-vehicles-fleet`) e às espécies (`game-vegetation-species`) por partes `placement`; `game-urban-three` as desenha com `createVehicleResolver` (veículo `lite`) e `createPlantResolver`. `game-floorplan` passa a exportar `boxRadius`.

## 0.2.0

### Minor Changes

- 6314632: The finds of the floorplan come from the item catalog. `FloorplanOptions` takes `day` and `region` and the contents extension passes them (with `place`, `footprint` and `key`) in the query; `FindsProvider.findsFor` may return `null` ("not mine") and an empty array is now an answer, with `engine.findsAnswer` for packs that have their own default. `game-items`: `createFindsProvider` takes `placeAliases`, `poolPlaces` and `unknownContainers: 'pass'`. `game-items-goods`: `createGoodsFindsProvider(catalog)` for `engine.registerFindsProvider`, with the furniture categories of the floorplan packs bound to the house pools of the visor.
- b018548: Novo `@adatechnology/game-floorplan-rural` 0.1.0 (spec 001, T2.2f): casa de madeira americana (wood frame), chalé de montanha, cabana de troncos, barraco e camping com barracas, com estilo e paleta `rural`, bibliotecas de slots, itens, nomes en / pt-BR e a marca `region: 'br'`. As 375 plantas gravadas da página do time conferem lista por lista. O motor ganha `TemplateDef.config` (vai para `result.config`), `Plan.options` e `engine.paletteStyles`; o passe de decoração do residencial põe lampiões nos planos sem rede (`power: 'offgrid'`).
- 35fa212: Regras do Visor de casas 3D no motor de plantas (spec 001, T2.2b): raio do jogador de 0,24 m na grade de caminho, folgas de porta e janela por modelo, janelas distribuídas no trecho de parede, regra de janela com armário aéreo e box (`windowHeight`, `overhead`), vaga de carro com folga do motorista, caminho para toda porta externa, caixa de correio, abajur, estados com ao menos uma janela tapada. Novos ganchos: `registerResultExtension` (com `seedKey`), `registerFindsProvider`/`findsFor`, `registerViewerLayer` e as opções `playerRadius` e `carClearance`. O tipo de mobília passa a se chamar `FurnitureDef`. As plantas dos 12 modelos deixam de ser iguais às do porte antigo (propositalmente) e passam a conferir com a página do time.
- eeb9f4e: Silhuetas de longe (LOD) como dados de geometria, sem three (spec 001, T2.5a): `createTwoStoreyHouse`, `createSlabHouse`, `createColonialHouse`, `createChalet`, `createCompanyHouse`, `createStiltHouse`, `createFarmhouse`, `createDetachedHouse` e `createCityBuilding` devolvem as peças (caixa arredondada, prisma, cilindro, linha, placa), as janelas e a pegada de cada tipologia da Galeria do Vale Cinzento, com o mesmo gerador semeado da página. Os 16 casos conferem com o golden da galeria (hash de cena, Node 22 e 24). A cerca da casa de empresa acompanha a casa (a página a deixa na origem).

### Patch Changes

- 483844f: New package: the structure of every plan from `@adatechnology/game-floorplan` (spec 001, T2.2c). Construction systems (masonry, wood frame, log, improvised, canvas),
  `result.structure` with every part that carries load and what it rests on (foundation, floors, walls, bond beams and plates, pillars, porch posts, trusses or
  rafters, roof, stairs, water tank), `toDestructibleSpec` sized from the loads at rest so a house holds the loss of one pillar and falls with two, and the "Structure"
  layer of the 2D viewer. With `wallDetail: 'coarse'` the structure and the spec are equal to the Visor de casas 3D in 900 recorded plans.

## 0.1.0

### Minor Changes

- 2ec2d1d: Initial release (0.1.0): seeded procedural floor plan engine (plans, lots, slots, seeded fill, colour-harmony palette, state plugins, urban zoning, en / pt-BR locales) and an offline 2D viewer, ported to TypeScript with English naming.
