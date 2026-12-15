# @adatechnology/game-floorplan-residential

## 11.0.0

### Patch Changes

- Updated dependencies [4e78996]
- Updated dependencies [18dae89]
- Updated dependencies [9438fb1]
  - @adatechnology/game-floorplan-structure@7.0.0
  - @adatechnology/game-floorplan@0.8.0

## 10.0.0

### Patch Changes

- ba73da5: O móvel da planta pode dizer o peso real (`FurnitureDef.massKg`, repartido entre as peças pelo peso de cada uma) e o material de uma peça desenhada pelo id (`partMaterials`): a máquina de lavar pesa 70 kg de aço, o micro-ondas 14 kg de aço e a tela da TV é de vidro.
- Updated dependencies [ba73da5]
  - @adatechnology/game-floorplan@0.7.0
  - @adatechnology/game-floorplan-structure@6.0.0

## 9.0.0

### Patch Changes

- c418774: `FurnitureDef.material`: o corpo de um móvel da planta desenhado como "plain" passa a ser do material real que o catálogo diz (arbusto e árvore frutífera de folhagem, fonte, piscinas, jardineiras e canteiro de concreto, vaso de cerâmica, espelho de vidro, condensadora de aço), e não plástico moldado; `furnitureSpec` lê o material da entrada do catálogo.
- Updated dependencies [cde4203]
- Updated dependencies [c418774]
  - @adatechnology/game-floorplan-structure@5.0.0
  - @adatechnology/game-floorplan@0.6.0

## 8.0.0

### Minor Changes

- 32547af: Móveis sem z-fighting e layout com o espaço real de cada coisa: sofá, geladeira e cuba (e mais 14 móveis do household) sem faces no mesmo plano; portas e gavetas com a faixa de abertura livre (`opening`); criado-mudo ao lado da cabeceira (`beside`), também na edícula; quadro de luz, tomadas e interruptores com a caixa real na parede; cano de gás por cima das portas; gabinete ao lado da pia na altura do tampo; vaso de planta com a copa até onde a parede deixa; cabo só em tomada do mesmo lado da parede.

  Plafon apagado em vidro branco leitoso, aceso emissivo. Conteúdo de gavetas, portas e prateleiras desenhado com o item real do catálogo (`createContainedItemModel`, `createContentsView`, `interactives.itemModel`), filho da parte que o leva desde o primeiro quadro, e cada item pegável com uma mão (`take` com `hands: 1`).

  Os goldens do Visor de casas 3D e do adaptador da equipe seguem iguais com `visorLayout` (planta) e `visor` (adaptador).

### Patch Changes

- Updated dependencies [32547af]
  - @adatechnology/game-floorplan@0.5.0
  - @adatechnology/game-floorplan-structure@4.0.0

## 7.0.0

### Patch Changes

- Updated dependencies [78ac539]
- Updated dependencies [f17aebb]
- Updated dependencies [65b522a]
  - @adatechnology/game-floorplan-structure@3.0.0
  - @adatechnology/game-floorplan@0.4.0

## 6.0.1

### Patch Changes

- 9314e78: Typed floorplan: `Json` is now `unknown`, and the plan records (`PlanDoor`, `PlanWall`, `PlanWindow`, `PlanGate`, `LotPath`, `Lot`, `Facade`), the resolved slots, the walkability grid (`WalkGrid`), the `placeOnFloor` options and the `generate` result (`FloorplanResult`) have their own types. Template-specific fields (`config`, `building`, extension outputs) are `unknown` and narrowed by the pack that writes them. Generated plans are unchanged.

## 6.0.0

### Patch Changes

- Updated dependencies [81bd9c0]
  - @adatechnology/game-floorplan@0.3.0
  - @adatechnology/game-floorplan-structure@2.0.0

## 5.0.0

### Patch Changes

- Updated dependencies [2c9c963]
  - @adatechnology/game-floorplan-structure@1.3.0

## 4.0.0

### Patch Changes

- Updated dependencies [5b69fc2]
  - @adatechnology/game-floorplan-structure@1.2.0

## 3.0.0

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

### Patch Changes

- 5af569f: Skyscrapers are limited to 60 storeys by default (owner, 2026-10-25), configurable. `game-floorplan-structure`: `SKYSCRAPER_MAX_STOREYS` (60), the
  default `range` is `[20, 60]` and `SkyscraperOptions.range` raises it. The office and residential tower presets follow it, and the zone `zt` is now 60
  storeys and 240 m. `game-urban`: `towers.maxStoreys` (default 60), per-preset `minStoreys`/`maxStoreys` and `towerPresetOf`.

  `skyscraperLayout` sizes the bays by the wind (`sizeForWind`, default on, above 180 m): a 60-storey tower passes H/500 (1/521) with 14.5 m bays; `false` keeps the raw layout.

- Updated dependencies [024d0e8]
- Updated dependencies [20cc300]
- Updated dependencies [89807ec]
- Updated dependencies [d24de8a]
- Updated dependencies [cd2d333]
- Updated dependencies [e9a0932]
- Updated dependencies [5af569f]
  - @adatechnology/game-floorplan-structure@1.1.0
  - @adatechnology/game-floorplan@0.2.2

## 2.0.0

### Minor Changes

- b018548: Novo `@adatechnology/game-floorplan-rural` 0.1.0 (spec 001, T2.2f): casa de madeira americana (wood frame), chalé de montanha, cabana de troncos, barraco e camping com barracas, com estilo e paleta `rural`, bibliotecas de slots, itens, nomes en / pt-BR e a marca `region: 'br'`. As 375 plantas gravadas da página do time conferem lista por lista. O motor ganha `TemplateDef.config` (vai para `result.config`), `Plan.options` e `engine.paletteStyles`; o passe de decoração do residencial põe lampiões nos planos sem rede (`power: 'offgrid'`).
- e755d75: Casa de laje de 1 a 3 andares (spec 001, T2.2g): `budget_slab_house` ganha `floorRange: [1, 3]`, as opções `floors` (padrão 1, igual à página do time) e `randomFloors` (sorteio uniforme da semente), andares de cima que repetem a planta com 2 quartos e banheiro, escada externa reta na margem esquerda (`result.config.sideStair`) e esperas de vergalhão na laje do topo em 60% das casas. O barraco do pacote rural marca a ligação clandestina (`gato`) em `result.config.power: 'tap'`.
- 35fa212: Regras do Visor de casas 3D no motor de plantas (spec 001, T2.2b): raio do jogador de 0,24 m na grade de caminho, folgas de porta e janela por modelo, janelas distribuídas no trecho de parede, regra de janela com armário aéreo e box (`windowHeight`, `overhead`), vaga de carro com folga do motorista, caminho para toda porta externa, caixa de correio, abajur, estados com ao menos uma janela tapada. Novos ganchos: `registerResultExtension` (com `seedKey`), `registerFindsProvider`/`findsFor`, `registerViewerLayer` e as opções `playerRadius` e `carClearance`. O tipo de mobília passa a se chamar `FurnitureDef`. As plantas dos 12 modelos deixam de ser iguais às do porte antigo (propositalmente) e passam a conferir com a página do time.

### Patch Changes

- Updated dependencies [6314632]
- Updated dependencies [b018548]
- Updated dependencies [483844f]
- Updated dependencies [35fa212]
- Updated dependencies [eeb9f4e]
  - @adatechnology/game-floorplan@0.2.0

## 1.0.0

### Minor Changes

- 2ec2d1d: Initial release (0.1.0): ten residential templates, furniture catalogue, slot libraries, decor pass and the br region with Brazilian zones, ported to TypeScript with English naming and en / pt-BR locales.

### Patch Changes

- Updated dependencies [2ec2d1d]
  - @adatechnology/game-floorplan@0.1.0
