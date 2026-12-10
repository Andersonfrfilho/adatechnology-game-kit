# items-catalog

Writes the reconciled data of the real-world items catalog (`packages/game-items-goods/src/data`) from the team deliveries, so every number has a traceable origin.

| Reads | What |
|---|---|
| Itens do Vale Cinzento data (`sources/armas-itens__itens-vale-cinzento.js`) | `DATA`: 257 items, 14 categories, 24 places, 6 rarities, 33 recipes, 16 containers, regions, region specialties (cut by bracket matching with `golden-tool` and evaluated in an empty `vm` context) |
| Itens do Vale Cinzento page (`artefatos/NKmk….html`) | the storage table and the rules in prose (freshness, protection, carry, spawn, supply events), each kept with its line number and exact words |
| Jogo (`artefatos/2UG1….../jogo.js`) | `CONT_TAB`, `RAR_W`, `EXTRA`, `FIXOS`, `LOOT`, `ITENS` (a drift guard: all inside the team data) and the text of `useItem` (guards the use effects) |
| Visor de casas 3D (`sources/jogo__visor-casas-3d.js`) | `CONTEUDO` (house container pools) and `COMIDA_SUP` |
| `base/household-items.sdk.json` | the 92 items of `game-interactables-household`, frozen |
| `kit-recipes.json`, `kit-use-effects.json`, `kinds-overlay.json` | what the kit adds on top of the team's data (see below) |
| `decisions.json` | every reconciliation choice as `{ value, source, reason }` (merges with the household, English ids, created items, scope, categories, places, stacks, measures with their material, recipe terms, viewer aliases) |

| Writes | |
|---|---|
| `packages/game-items-goods/src/data/{items,categories,places,rarities,storage,recipes,containers,depletion,spawn,house-pools,ammo-boxes,use-effects,melee,provenance}.json` | generated |
| `{documents,regions,uses,damage-points,fixed,faction-loot,supply-events}.json` in `specs/001-migracao-entregas-dos-times/game-slice/items/` (`--game-out <dir>` writes it elsewhere) | the slice that belongs to the game, not to the SDK; `catalog` regenerates it and `catalog:check` compares it with the committed one |

Every item has a definitive English id (`decisions.json.ids`, the household id for the 38 `merge`d pairs; `mergeRejected` keeps the look-alikes that stay apart). `extraItems` creates the 28 items the sources
lack (a viewer pool entry or a recipe term needs them; `provenance.json` marks them `created`). A recipe term that is not an item is a fluid, a thing of the world (furniture, fire, soil) or a trait (`match`), never a hole:
every recipe resolves. `dimensions` holds the measure of every item (metres, `[width, height, depth]`): the household value kept (`household`), a real measure of that kind of object (`REF`), the team's model box times one real scale (`model`, with `modelScaleRef`) or a copy of another item (`derived`); each carries a `material` that `tests/density.test.ts` checks against the weight (`hollow` is the explicit list of empty things). A missing measure fails the build.

```bash
pnpm --filter @adatechnology/items-catalog-tool build
pnpm --filter @adatechnology/items-catalog-tool catalog                          # regenerate
pnpm --filter @adatechnology/items-catalog-tool catalog:check                    # fail when the generated files are stale
node tools/items-catalog/dist/cli.js --game-out ../zombiada/content/items       # write (or, with --check, compare) the slice in another folder, e.g. a checkout of the game repository
```

To change a choice, edit its value in `decisions.json` and regenerate. Fields the kit adds to an item (a `container` capacity, a `consumable`) go in `kinds-overlay.json`; the kit's own use effects, the hand-use clips of the game's effects and the effects of the game it replaces whole (`replaced`, e.g. `swap_bag` listing the worn bags) go in `kit-use-effects.json`; the kit's own recipes (kitchen cooking: brewed coffee, farofa, pancakes, hot dog, seasoned rice), each with its pt-BR name, go in `kit-recipes.json` and are appended after the team's. Tags the kit adds (`worn`, `power_source`), `tools` (`cookware`, `plunger`) and `parts` go in `kinds-overlay.json`; a model drawn by the kit goes in `decisions.json.kitModels`. Not generated: `kinds.json`, `known-gaps.json` and `locales/en.json` (en names of kit recipes included) are edited by hand. Never edit a generated file by hand: the next `catalog` run takes the edit away. `tests/sources.test.ts` checks the generated data against the sources (counts, weight, rarity, places, fields, durability and
recipe round trips through a pt-BR formatter, storage multipliers against the page and `DEFAULT_RULES`, every citation on its line, the game's `ITENS` inside the team data, the viewer pools against the aliases);
`tests/catalog-up-to-date.test.ts` is the same as `catalog:check`.
