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
| T3.2 | `flash` | Concluída | `wearsShell`/`yieldShell` (`world.ts`) habilitado para tubos cilíndricos/flangeados, `hang` (`engine-pieces.ts`) corrigido com `v = ω × r` evitando tranco na etapa 1 e `plasticHinges` (`renderer.ts`) indexado por `${newId}\|${jointId}`, defaults finos/frágeis (`thickness: 0.01`, `fill: 0.25`) em isoladores `ceramic` (`pole-modular.ts`) + `pole-yield-ceramic.test.ts` e `pole-hinge-spin.test.ts` | `game-urban` (36/36, 302), `game-destruction` (5/5, 24), `game-destruction-three` (3/3, 13 incl. `kit-energy`), `check:layers` (0 violações), `eslint` verdes |
| T3.3 | `flash` | Concluída | Exportado `serviceDropAnchorOf` em `game-interactables-household` (`electrical.ts`); adicionado `ExternalConnectionEndpoint`, `resolveConnectionEndpoint` e `activateEdge` em `PolePromotionManager` (`game-urban-three`) com puxão por `MaterialTension` (`aluminium`/`copper`) e desligamento de lote via `powerGrid.setLotGrid`; integrado em `examples/interactables-test-area/src/house-connections-lot.ts` + `service-anchor.test.ts` e `service-drop-coupling.test.ts` | `game-interactables-household` (4/4, 2026), `game-urban-three` (21/21, 188), `check:layers` (0 violações), `eslint` verdes |
| T4.1 | `opus` | Concluída | `createKitPoleDestructionPort` + `attachPowerNetworks` em `game-kit-scene/src/power-networks.ts` (porta sobre `KitWorld.destruction`, um `PowerNetworkRuntime` para aéreo e enterrado, `EquipmentController` ligado ao runtime, `houses.setLotGrid`); `createStreetLeaks`/`createStreetUnderground`/`attachStreet` aceitam `power: StreetPowerGrid` e cortam os dutos no mesmo runtime | `game-urban-three` (21/21, 189), `game-kit-scene` (6/6, 361), `typecheck`, `eslint`, `kit-audit --check`, `check:packages`, `check:layers` verdes |

---

## Retomada (sessão antigravity expirada) — PR 1: Fases 0–3

Branch `feat/sdk-postes-redes-028` = trabalho da sessão (T0.1–T3.3) cherry-picked limpo sobre a `main` (sem conflitos).

- `kit-audit --check` reprovava `crown` (copa de árvore) nos ids da torre de transmissão em `game-urban/src/poles/transmission.ts`; renomeado para `peak` (sem entrada na allowlist; nenhum outro arquivo referencia os ids).
- Gates na `main` + 18 commits: `pnpm build`, `typecheck`, `check:layers`, `lint`, `shapes-bench --cost-check`, `kit-audit --check` verdes; `game-urban` 36/36 (302).
- `pnpm test` raiz: falham só `tools/characters-catalog` (postura da Corredor) e `tools/weapons-catalog` (`explosives.json` desatualizado); nenhum arquivo dessas ferramentas ou de `game-weapons`/`game-characters` foi tocado por este PR.
- Próxima tarefa: T4.1 (🧠 opus), pendente. Rascunho da sessão (`power-networks.ts` + teste, 717 linhas) fora deste PR.

## T4.1 — onde mora e por quê (decisão, opus)

1. A porta e a ligação ficam em `game-kit-scene` (L5): é a única camada que vê ao mesmo tempo o `KitWorld` (`game-kit-defaults`: mundo de destruição, renderer, Jolt) e o `game-urban-three`; o spec (decisão 3) e o plano (§5.3) já dizem isso.
2. `game-urban-three` não pode importar `game-destruction-three` (depcruise `no-domain-adapter-to-adapter`); `game-urban`, `game-interactables` e `game-floorplan-structure/utilities` são dados puros sem three nem mundo: nenhum deles pode implementar a porta.
3. O que é do dono foi para o dono (§1/§3): o corte de duto enterrado entra no runtime por um parâmetro novo de `createStreetLeaks` (`power: StreetPowerGrid`, em `game-urban-three`), em vez de um segundo `createStreetUnderground` na cena.
4. Nada reimplementado: promoção, cabos, semáforos/CCTV e runtime são os do SDK (`createPolePromotionManager`, `createEquipmentController`, `createPowerNetworkRuntime`); a cena só os compõe e implementa a porta.
5. A porta duplicada de `examples/interactables-test-area/src/house-connections-lot.ts` (T3.3) migra para esta em T4.3 (§17).

### O que mudou em relação ao rascunho da sessão antigravity
- Sem `as never`: eventos pela união tipada `DestructionEvent`; um ouvinte do mundo por porta (não um por poste).
- Pedaço que se solta do poste vira objeto novo (`splitGroups`): seguido pelo evento `piece` do renderer e pela malha da peça; o rascunho usava `loosened`, que não dispara em separação.
- Ponto de uma peça lido da malha dela (o renderer a reanexa no pedaço); `detach` avisa só o lado que caiu (o rascunho mandava `parts[0]`, e reportar os dois matava o poste quando só o isolador caía).
- Impulso em peça ainda fixa: golpe com a energia que daria à peça solta, J²/2m (o rascunho: `min(50000, mag²·0,25)`, número mágico).
- `isSleeping` é consulta pura (o rascunho decrementava um contador de carência dentro dela).
- O rascunho criava um segundo subsolo (sewers desenhados duas vezes sobre os do `attachStreet`, ruptura tratada em dobro) e duas autoridades de energia: o runtime e o `powerOutageOf` dos vazamentos, que no `reset` religava lotes ainda cortados pelo aéreo. Agora uma só (`grid`).
- O rascunho copiava `applyOutageDiff` (forçando semáforo `green` contra a fase do controlador); aqui os desenhados seguem o runtime pelo `EquipmentController`.
- Explosão → poste Tier 0 tirada: o rascunho convertia energia em impulso com números mágicos (`√E·8`, `raio·3000`). Fica para T4.3 (reaplicar no poste recém-promovido o mesmo `Hit` explosivo que o mundo aplicou, fora do `explode`).
- `drawn` é parâmetro (a página desenha as redes uma vez); sem `reset` (o `KitWorld` não tem gancho de reset; o `reset` dos vazamentos remenda pelo `grid`).
- Puxão estático de cabo sobre poste ainda fixo não derruba (o mundo de destruição não recebe carga lateral estática; o golpe J²/2m por passo é desprezível, e o poste fixo dorme): o tombamento do vizinho em cascata (cenário 2 de T4.3) precisa de modelo próprio.

## Retomada 2 (T4.2 + T4.3) — branch `feat/sdk-postes-redes-028-t42`

- Modelos de `tasks.md` trocados para os degraus do dono (`flash`→`sonnet`, `flash_lite`→`haiku`, `pro`→`opus`); a tabela acima guarda os nomes de quando cada task rodou.
- O PR #824 (T4.1) foi mesclado na branch do PR #822 **depois** que o #822 já estava na `main`: os 3 commits do T4.1 nunca chegaram à `main`. Esta branch parte da `main` e traz esses 3 commits por `cherry-pick` (`attachPowerNetworks`, duto enterrado no `game-urban-three`, notas), então o PR leva T4.1 + T4.2 + T4.3.

## T4.2 e T4.3 — o que entregou, o que ficou aberto (sonnet)

| Task | Modelo | Resumo | Gates |
|---|---|---|---|
| T4.2 | `sonnet` | `compose.ts` em `game-kit-scene`: `composeCity`/`composeVillage`/`composeNeighborhood`/`composeHighway` sobre `composeCityNetworks` (que ganhou `avoid`); `reference-district` monta as redes por `composeNeighborhood` (saída igual à do `generateNetworks` do plano dele) e liga `attachPowerNetworks` (subsolo da rua corta na mesma rede, `District.power`) | `compose.test.ts` (5), `reference-district` (160), typecheck, eslint |
| T4.3 | `sonnet` | explosão alcança poste Tier 0 (`PoleDestructionPort.applyBlast`; `hitByBlast` recebe `energy`; `attachPowerNetworks` ouve `blast`/`explode` e tem `blast()`); a porta do `interactables-test-area` saiu e a sala usa `createKitPoleDestructionPort` (`PoleWorldHost`); `tests/power-scenarios.test.ts` roda os 4 cenários em mundo real | `game-kit-scene` (373), `game-urban-three` (189), `game-urban` (302), `game-contracts` (161), `check:packages`, `check:layers`, `kit-audit --check`, `typecheck:scripts` |

Decisões e limites medidos:
- **Aviso de explosão**: o mundo só emite `blast` quando a explosão tem abrigo, fragmentos ou confinamento ligados (`blast-shelter.test.ts` exige que a explosão simples não emita), e `explode` só para peça explosiva. Emitir `blast` sempre mudaria os goldens de eventos de `game-destruction` (12 falhas medidas), então não foi feito; um host cuja explosão não avisa chama `pack.blast(...)`.
- **Porta sem evento `piece`**: o renderer da sala de testes não expõe `on('piece')` e `room.ts` só diminui; a porta acha a peça solta pelo primeiro evento do objeto (a malha da peça é filha de uma malha do poste) e dorme pela etiqueta `destructionObject` das malhas.
- **Cenário 1 (isolador)**: o tiro quebra o isolador (`fracture`) e corta os vãos presos àquele poste (os cabos se prendem ao mastro, não ao isolador): a casa a jusante apaga, a de montante não. Cortar só um dos dois vãos do poste pede âncora por isolador em `pole-promotion.ts`: aberto.
- **Cenário 2 (veículo)**: 1,5 t a 54 km/h (168,75 kJ) no mastro: poste de concreto fratura e expõe o vergalhão (`expose`), o de aço dobra (`bend`) e não expõe; o poste cai e apaga o que pendura nele. Aberto: o poste vizinho em pé **não** é promovido nem derrubado (medido: 0 vizinhos no mundo após 120 passos; a tração do cabo da parte que cai não passa de `neighborWakePullN` e o mundo de destruição não recebe carga lateral estática). A tração estática de cabo sobre poste em pé segue sem modelo: pede carga lateral estática em `game-destruction` (dono), decisão fora desta task.
- **Cenário 3 (cratera)**: o golpe no solo corta o duto, a rede da rua apaga casas, semáforo (`off`) e câmera, e o poste solar (`offGrid`) segue aceso.
- **Cenário 4 (torre 230 kV)**: carga na perna do primeiro vão: mais de um `collapse` e `detach` em sequência, o nó da torre apaga.
- Revisores `engenheiro-estrutural` e `revisor-z-fighting` não rodaram: nenhuma geometria nem caminho de carga mudou nestas tasks. Sem afirmação de desempenho.
- Falta: T5.1–T5.4 (guardas de catálogo, custos, revisão dos agentes, salas no navegador com prints).
