# 028 — Tarefas (SDK de Postes, Iluminação e Redes)

Aceite de toda task:
- `pnpm --filter <pacote> typecheck` e `pnpm --filter <pacote> test` verdes;
- `pnpm check:layers` (`depcruise`) sem novas violações;
- Commit isolado por task para rollback barato;
- Registro de medições/evidências em `specs/028-sdk-postes-redes/evidence.md`.
- **Firewall Bloco 1:** Fases 0, 1 e 2 **não editam** `packages/game-destruction*` nem `packages/game-interactables-household` enquanto `butterflyray` fecha o Bloco 1. A Fase 3 inicia somente após merge do Bloco 1 na `main` + rebase.

---

## Fase 0 — Contratos base e unificação do solver de cabos (sem tocar Bloco 1)
> 🤖 Modelo: `flash` (`T0.1` e `T0.2` são 🧠 — validar com `pro` antes; `T0.4` → `flash_lite`)

- [x] T0.1 🧠 Contratos L0 em `packages/game-contracts/src/`: definir `PoleDestructionPort`, `PoleAssemblySpec`, `PoleStructuralKind` (incluindo `'truss'` para mapeamento estrutural), `PowerGridControl` (`pole-port.ts`, exportado no `index.ts`). *(Nota de concorrência: adicionar `'truss'` ao `StructureRole` global fica em T3.1 pois `game-destruction/src/locale.ts` usa `Record<StructureRole, string>` e não pode ser editado antes do Bloco 1.)* Aceite: `pnpm --filter @adatechnology/game-contracts typecheck && pnpm --filter @adatechnology/game-contracts test`.
- [x] T0.2 🧠 Unificação do solver puro de cabos: mover `solveSpan`, `hangTail`, `polylineLength`, `spanStrength` (`game-interactables/src/span.ts`) para `packages/game-shapes/src/span.ts` (L1), preservando re-export compatível em `@adatechnology/game-interactables`. Aceite: testes existentes de `game-shapes` e `game-interactables` 100% verdes.
- [x] T0.3 Tubo dinâmico único sem alocação em `packages/game-shapes-three/src/cord.ts`: evoluir `createHangingCord` / exportar `createSpanCord` com escrita em place (`Float32Array`) + modo `hangTail` para cabo rompido; fazer `game-interactables-three/src/span-wire.ts` delegar para ele. Aceite: `pnpm --filter @adatechnology/game-shapes-three test` e `pnpm --filter @adatechnology/game-interactables-three test`.
- [x] T0.4 Regras de estabilidade de treliça (`truss`) em `packages/game-load-path/src/truss.ts`: validar triangulação/contraventamento e redistribuição de carga entre pernas/diagonais, mantendo `load-path` com zero dependências externas. Aceite: `pnpm --filter @adatechnology/game-load-path test`.

---

## Fase 1 — Catálogo modular, corredores, torres e grafo elétrico (`game-urban`)
> 🤖 Modelo: `flash` (`T1.1` e `T1.4` são 🧠 — `pro`; `T1.2` e `T1.3` são dados/builders mecânicos — `flash_lite`)

- [ ] T1.1 🧠 Desenho do modelo modular em `packages/game-urban/src/pole-modular.ts`: `BaseMountSpec`, `MastProfileSpec`, `BracketSpec`, `LuminaireHeadSpec`, metadados físicos (`material`, `role`, `jointKind`, `reinforcement`, `thickness`, `grain`, `solids`) e regra `GAP >= 0.002` m.
- [ ] T1.2 Catálogo de bases, fustes, braços e os **19 cabeçotes de iluminação** (Imagem 2) em `game-urban/src/data/luminaires.ts` + registry extensível em `createUrban`. Aceite: `pole-modular.test.ts` sem sobreposições nem `GAP < 0.002`.
- [ ] T1.3 Catálogo das **12 categorias** (Imagem 1) + **pórticos / postes H / estaiados / escorados** (Imagem 3) + **torres 69–500 kV** (Imagem 4) em `game-urban/src/poles/` (`distribution_steel`, `distribution_wood`, `flagpole`, `cctv_pole`, `traffic_signal`, `telecom_monopole`, `solar_lamp`, `rail_catenary`, `high_mast_lighting`, `transmission_towers`, `portal_gantry`).
- [ ] T1.4 🧠 Evolução de `packages/game-urban/src/networks/`:
      - `corridors.ts`: traçados poligonais/curvos sobre `groundAt` (aceitando `street`, `avenue`, `highway`, `rail`, `transmission`) + marcação automática de estai (`guyed`) em deflexões de ângulo;
      - `substation` + `riser_pole` (transição aéreo ↔ banco de dutos subterrâneo) + arestas `tx_line`, `shield_wire`, `rail_messenger`, `rail_contact`, `guy_wire`, `riser_drop`;
      - presets de geração por contexto (`village_rural`, `suburb_residential`, `urban_center`, `highway_corridor`) conectando `cities/` ao `generateNetworks`.
- [ ] T1.5 `PowerNetworkRuntime` em `packages/game-urban/src/networks/power-runtime.ts`: estado vivo de cortes por duto enterrado, vão aéreo, isolador, trafo e subestação, mantendo `solar_lamp` (`offGrid: true`) aceso até dano próprio. Aceite: `power-runtime.test.ts` + `corridors.test.ts` + `validate-networks` verdes.

---

## Fase 2 — Render instanciado, montagem destrutível e promoção Tier 0 → Tier 1 (`game-urban-three`)
> 🤖 Modelo: `flash` (`T2.1` e `T2.3` são 🧠 — `pro`; `T2.5` → `flash_lite`)

- [ ] T2.1 🧠 Desenho do `buildPoleAssembly` único (§17) em `packages/game-urban-three/src/networks/pole-assembly.ts`: a mesma descrição gera matrizes para `InstancedMesh` (Tier 0) e raiz `THREE.Group` com `userData.solids` + `userData.destructionPart` + `markKitOrigin` (Tier 1 e sala de teste).
- [ ] T2.2 Instancing e buffers mesclados estendidos em `game-urban-three/src/networks/`: suportar os 19 cabeçotes modulares, bandeira, CCTV, semáforo (lentes R/A/V), solar (painel + bateria), catenária ferroviária (mensageiro + contato + pêndulos), pórticos, torres 69–500 kV, `riser_pole` e `guy_wire` + âncoras.
- [ ] T2.3 🧠 `PolePromotionManager` em `game-urban-three/src/networks/pole-promotion.ts`:
      - espacialização leve (Tier 0) para tiro/explosão/veículo;
      - promoção via `DeferredQueue` + `PoleDestructionPort` (sem importar `game-destruction-three`);
      - pool de `SpanCord` (`game-shapes-three`) ligando extremidades móveis, cálculo de `solveSpan`, propagação de tração para postes vizinhos (`neighborWakePullN`) e demolição/dormência após repouso.
- [ ] T2.4 Controladores de semáforo, CCTV e luminárias solares ligados ao `PowerNetworkRuntime` e ao `LightBudget` (`game-render-three`, zero `PointLight`/`SpotLight` avulso).
- [ ] T2.5 Atualizar `packages/game-urban-three/src/test-area/` e `examples/urban-test-area` com as 12 categorias, painel dos 19 cabeçotes, presets (vila/bairro/centro/rodovia+transmissão) e cenários determinísticos. Aceite: `pnpm --filter @adatechnology/game-urban-three typecheck && pnpm --filter @adatechnology/game-urban-three test && pnpm check:layers`.

---

## Fase 3 — Integração em `game-destruction*` e `game-interactables-household` (APÓS merge do Bloco 1)
> 🤖 Modelo: `pro` para `T3.1` 🧠; `flash` para `T3.2` e `T3.3`

**Pré-requisito obrigatório:** confirmar merge do Bloco 1 (`butterflyray`) na `main` e fazer rebase de `driftfish`.
- [ ] T3.1 🧠 Adicionar `'truss'` em `StructureRole` (`game-contracts`, `game-destruction/src/locale.ts`, `game-floorplan-structure/src/to-destructible-spec.ts`) e implementar estabilidade treliçada em `packages/game-destruction/src/world.ts` usando `@adatechnology/game-load-path` (`truss.ts`), validando redistribuição de carga em torres treliçadas e colapso sem peças flutuando (§11, §12).
- [ ] T3.2 Verificar/ajustar `ceramic` (isoladores frágeis) e `yieldShell` (mastros cônicos/tubulares flangeados) em `game-destruction` e `game-destruction-three` para garantir dobra realista sem spin excessivo (`broken-catalogue-spin`).
- [ ] T3.3 Conectar `service_entrance` / `service_mast` (`game-interactables-household`) às âncoras `UtilityConnection` do `PolePromotionManager` para que o `service_drop` estique, puxe o pontalete e rompa por `MaterialTension` (`aluminium`/`copper`) no `examples/interactables-test-area`.

---

## Fase 4 — Composição completa de mapa (`game-kit-scene` e `reference-district`)
> 🤖 Modelo: `flash` (`T4.1` é 🧠 — `pro`)

- [ ] T4.1 🧠 Criar `attachPowerNetworks` em `packages/game-kit-scene/src/power-networks.ts` (implementando `PoleDestructionPort` sobre `KitWorld.destruction` + `KitWorld.physics`, ligando `PowerNetworkRuntime` ↔ `houses.setLotGrid` ↔ `lamps` ↔ `traffic_signal` ↔ `cctv`, e unificando com `createStreetUnderground` / `createStreetLeaks`).
- [ ] T4.2 Presets de composição em `game-kit-scene` (`composeCity`, `composeVillage`, `composeNeighborhood`, `composeHighway`) + exemplo atualizado em `examples/reference-district`.
- [ ] T4.3 Cenários integrados no `examples/interactables-test-area` e `examples/urban-test-area`:
      1. Tiro no isolador rompe só um vão e apaga ramal/casas downstream;
      2. Colisão de veículo em poste de concreto (exposição de vergalhão) / aço (dobra tubular) arrasta cabos e derruba/puxa poste vizinho ou `service_mast` da casa;
      3. Explosão em cratera rompe banco de dutos enterrados ao lado do esgoto e apaga rua + semáforos, mantendo `solar_lamp` aceso;
      4. Tiro em diagonal/perna de torre 230/500 kV causa colapso progressivo da treliça.

---

## Fase 5 — Guardas de catálogo, revisão especialista e fechamento
> 🤖 Modelo: `flash_lite` (guardas mecânicas e docs) + `flash` (checagens de sala e perf)

- [ ] T5.1 Adicionar todo o novo catálogo em `tests/z-fighting.test.ts` (`coincidentFacesOf` = 0) e `tests/pole-broken-catalogue.test.ts` (nenhuma peça flutuando, todas sossegam, §12).
- [ ] T5.2 Gravar custos de desenho com `node tools/shapes-bench/dist/cli.js --cost-check` / `--cost-update`, conferir `node tools/kit-audit/audit.mjs --check` e `pnpm check:layers`.
- [ ] T5.3 Rodar revisão dos agentes `.claude/agents/engenheiro-estrutural.md`, `revisor-z-fighting`, `revisor-destruicao-vfx` e `perf-render`/`perf-fisica`, registrar resultados em `specs/028-sdk-postes-redes/evidence.md`.
- [ ] T5.4 Rodar `pnpm check:urban` e `pnpm check:interactables` (salas no navegador com prints) e atualizar `README.md` dos pacotes alterados.

---

## Prompt de execução

```text
Execute a Spec 028 em `/home/miyazaki/orca/workspaces/adatechnology-game-kit/driftfish` (branch `Andersonfrfilho/feat-sdk-postes-iluminacao`).
Antes de começar, leia integralmente:
- `specs/028-sdk-postes-redes/spec.md`
- `specs/028-sdk-postes-redes/plan.md`
- `specs/028-sdk-postes-redes/tasks.md`
- `CLAUDE.md` (em especial §§1, 2, 3, 10, 11, 12, 13, 15, 17).

Regras obrigatórias de execução:
1. Concorrência com Bloco 1 (`butterflyray`): execute as Fases 0, 1 e 2 SEM editar nenhum arquivo em `packages/game-destruction*` ou `packages/game-interactables-household`. Ao chegar na Fase 3, verifique se o Bloco 1 já foi mesclado na `main` e faça rebase antes de prosseguir (ou pare e peça confirmação humana se ainda estiver aberto).
2. Economia de modelos por fase/task: use `flash_lite` nas tasks mecânicas de catálogo/dados/guardas, `flash` nas implementações padrão e `pro` (ou revise a arquitetura antes) em toda task marcada com 🧠; se um gate falhar 2x seguidas no mesmo tier, escale para o próximo tier e registre em `specs/028-sdk-postes-redes/evidence.md`.
3. Gates obrigatórios por task: `pnpm --filter <pacote> typecheck`, `pnpm --filter <pacote> test`, `pnpm check:layers`, commit isolado por task e registro objetivo em `specs/028-sdk-postes-redes/evidence.md`.
4. Pontos que exigem parada/aprovação humana: conflito com Bloco 1, quebra de golden existente que exija regravação autorizada, ou qualquer dúvida estrutural da `engenheiro-estrutural`.
```
