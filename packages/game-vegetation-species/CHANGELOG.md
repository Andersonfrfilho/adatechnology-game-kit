# @adatechnology/game-vegetation-species

## 0.3.0

### Minor Changes

- 54cef9d: Casa na rua (spec 011): a rua das casas (planta, obra em etapas, redes, árvores, estacionamento) vira composição do SDK em `game-kit-scene`; chuva que escorre do telhado à boca de lobo (`createRunoff`), chão molhado que escurece e forma poça, vagas marcadas (com motos) e carros do mix civil da frota, quatro árvores pequenas de rua que convivem com postes e redes, vala em corte limpo até o cano com a terra por volume, e `?teste=fuga` no distrito.

## 0.2.0

### Minor Changes

- 54419e4: `scatterRulesFor(region, context, seed, options)` (spec 001, T7.2b): sorteia espécies da tabela regional de um contexto, deixa de fora as trepadeiras e, se pedido, as árvores grandes, e separa em árvores, cercas-vivas, plantas médias e forração, cada grupo com a sua regra de dispersão. Porte do `rulesFor` do Viveiro; todo número é opção. Confere com a página (48 casos).

### Patch Changes

- Updated dependencies [0b3c030]
  - @adatechnology/game-vegetation@0.2.0

## 0.1.0

### Minor Changes

- 13c8e6d: Initial release (0.1.0): deterministic procedural low-poly vegetation (15 archetypes, 3 LODs, conditions and seasons, scatter and lot merging, optional three.js adapter with shader wind and actor bend) plus a JSON pack of 71 species with en / pt-BR names and regional planting tables.

### Patch Changes

- Updated dependencies [13c8e6d]
  - @adatechnology/game-vegetation@0.1.0
