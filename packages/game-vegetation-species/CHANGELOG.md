# @adatechnology/game-vegetation-species

## 0.4.3

### Patch Changes

- Updated dependencies [5f23085]
  - @adatechnology/game-vegetation@0.6.0

## 0.4.2

### Patch Changes

- Updated dependencies [c6629cd]
  - @adatechnology/game-vegetation@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies [565e12b]
- Updated dependencies [d651052]
  - @adatechnology/game-vegetation@0.4.0

## 0.4.0

### Minor Changes

- 46f0787: `plantDestructibleSpec` (game-vegetation): a plant as a destructible object of the contract, in the runtime SDK (it lived only in the test area): one part per piece, joints from each piece to what it grows from, the root anchored. A pot can hang from a ceiling hook (`PotSpec.hang`, piece `hanger`), and the new `hanging_fern` species is a Boston fern hung in a cachepot. A mango's stalk reaches into its fruit, a fruit hangs from the piece its stalk is in, a crown clear of its branch hangs from the wood it touches, and a clipped crown's leader reaches its highest branch.

### Patch Changes

- Updated dependencies [2fa8113]
- Updated dependencies [46f0787]
- Updated dependencies [499d75c]
- Updated dependencies [756a954]
  - @adatechnology/game-vegetation@0.3.0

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
