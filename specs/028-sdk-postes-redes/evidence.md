# 028 — Evidências de Execução

Branch: `Andersonfrfilho/feat-sdk-postes-iluminacao`
Worktree: `/home/miyazaki/orca/workspaces/adatechnology-game-kit/driftfish`
Regra de concorrência: Fases 0–2 não alteram `packages/game-destruction*` nem `packages/game-interactables-household` até o merge do Bloco 1 (`butterflyray`).

---

## Registro por Task

| Task | Modelo | Status | Resumo | Gates |
|---|---|---|---|---|
| T0.1 | `pro` | Concluída | `pole-port.ts` criado e exportado em `game-contracts` (`PoleDestructionPort`, `PoleAssemblySpec`, `PowerGridControl`) + `tests/pole-port.test.ts` | `build`, `typecheck`, `test` (27/27, 161 testes), `check:layers` verdes |
| T0.2 | `pro` | Concluída | Solver `solveSpan`/`hangTail`/`spanStrength` unificado em `game-shapes/src/span.ts` (com vetores `forceFrom`/`forceTo`); `game-interactables/src/span.ts` re-exporta de `@adatechnology/game-shapes` | `game-shapes` (9/9, 206), `game-interactables` (19/19, 233), `check:layers` verdes |
| T0.3 | `flash` | Concluída | `createSpanCord` in-place em `game-shapes-three/src/cord.ts` + delegação de `game-interactables-three/src/span-wire.ts` | `game-shapes-three` (6/6, 51), `game-interactables-three` (30/30, 807), `check:layers` verdes |
| T0.4 | `flash_lite` | Concluída | `checkTrussStability` em `game-load-path/src/truss.ts` (tombamento por polígono de apoio/segmento + flambagem de vãos sem contraventamento) | `game-load-path` (2/2, 11), `check:layers` verdes |
| T1.1 | `pro` | Concluída | Modelo modular (`pole-modular.ts`): 12 categorias, 19 cabeçotes, `flangedGussetBaseParts`, `toPoleAssemblySpec`, `validateModularSupport` | `game-urban` (32/32, 281), `check:layers` verdes |
| T1.2 | `flash_lite` | Concluída | 19 cabeçotes modulares da Imagem 2 em `poles/luminaires.ts` (`composeModularLuminaire`, `DEFAULT_MODULAR_LUMINAIRES`) + `poles-luminaires.test.ts` | `poles-luminaires.test.ts` (3/3), `game-urban` (34/34, 289), `check:layers` verdes |
| T1.3 | `flash` (escalada de `flash_lite`) | Concluída | `flash_lite` gerou `JointKind` inválidos (`flange`/`solid`/`strap`); escalada para `flash` concluiu as 12 categorias, pórticos, estaiados/escorados (`categories.ts`) e 9 topologias 69–500 kV (`transmission.ts` + `toTrussStabilityInput`) + registry `modularPoles` em `createUrban` | `build`, `typecheck`, `game-urban` (34/34, 289), `check:layers` verdes |
| T1.4 | `pro` | Concluída | `corridors.ts`, `types.ts`, `classes.ts`, `graph.ts`, `rules.ts` (`CORRIDOR_CLEARANCE` preservando golden), `substation`, `riser_pole`, catenária, rodovia, transmissão 69–500 kV e presets (`composeCityNetworks`) | `build`, `typecheck`, `game-urban` (35/35, 295), `check:layers` verdes |
| T1.5 | `flash` | Concluída | `PowerNetworkRuntime` em `networks/power-runtime.ts` (cortes por duto/vão/subestação/lâmpada + resiliência `offGrid` solar + diffs incrementais) | `build`, `typecheck`, `game-urban` (36/36, 301), `eslint` verdes |
| T2.1 | `pro` | Concluída | `buildModularPoleObject` em `game-urban-three/src/networks/pole-assembly.ts` (`markKitOrigin`, `userData.solids`, `destructionPart`, `PoleAssemblySpec`) + ajuste `riser_conduit` em `categories.ts` | `pole-assembly.test.ts` (zero z-fighting em todo catálogo modular), `z-fighting.test.ts`, `check:layers` verdes |
| T2.2 | `flash` | Concluída | `modular-draw.ts`, `wire-runs.ts`, `draw-wires.ts`, `draw-networks.ts`: instancing Tier 0 para 12 categorias/19 cabeçotes/torres 69–500 kV/catenária, `hidePole`/`restorePole`, `setSpanVisible`, `setSignalAspect`, `setCctvPowered` | `build`, `typecheck`, `game-urban-three` (17/17, 178), `eslint` verdes |
| T2.3 | `pro` | Concluída | `PolePromotionManager` em `pole-promotion.ts` (Tier 0→1 on-demand, `SpanCord` pool, cascata de tração no vizinho, quebra de isolador, resiliência solar, dormência) | `build`, `typecheck`, `game-urban-three` (18/18, 180), `eslint`, `check:layers` verdes |
| T2.4 | `flash` | Concluída | `equipment-controller.ts` (ciclo R/A/V de semáforos + sync `PowerNetworkRuntime` sem alocações) + registro de luminárias modulares/solares/alta densidade no `LightBudget` (`draw-networks.ts`) | `build`, `typecheck`, `game-urban-three` (19/19, 183), `eslint` verdes |
| T2.5 | `flash` (escalado de `flash_lite`) | Concluída | Escalada após `flash_lite` encerrar sem gravar arquivos; adicionados `includeModularScenarios` + 3 cenários determinísticos (`urban_modular_categories`, `urban_19_luminaires`, `urban_corridors_and_power`), ação de bancada `compose_modular` com dispose completo e `modular-test-area.test.ts` mantendo 18 itens / 8 cenários base intactos | `build`, `typecheck`, `game-urban-three` (20/20, 185 incl. `urban-area.test.ts` e `exact-golden.test.ts`), `check:layers` (0 violações), `eslint` verdes |
| T3.1 | `pro` | Concluída | Adicionado `StructureRole = 'truss'` em `game-contracts` (`destruction.ts`, `spec.ts`), `game-destruction/src/locale.ts`, `game-floorplan-structure/src/to-destructible-spec.ts` e `game-urban/src/pole-modular.ts` (com `id` único nas juntas); implementado `truss-stability.ts` acoplado a `solveStructure` (`world.ts`) com redistribuição de carga em diagonal rompida, tombamento em 2 pernas do mesmo lado e flambagem de 2 vãos sem peça flutuando | `game-contracts` (27/27, 161), `game-destruction` (123/123, 881), `game-floorplan-structure` (31/31), `game-urban` (36/36, 301), `check:layers` (0 violações), `eslint` verdes |
