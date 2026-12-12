# 028 — Plano Técnico e Arquitetura do SDK de Postes e Redes

## 1. Arquitetura em camadas (`.dependency-cruiser.cjs`)

O desenho respeita integralmente a hierarquia L0 → L5 do kit, sem ciclos e sem imports adaptador→adaptador:

```text
L0  game-contracts
      ├─ StructureRole (+ 'truss')
      ├─ UtilityConnection ('power' | 'telecom' | 'sewer' | 'storm' | 'water')
      └─ Contratos de porta: PoleDestructionPort, PowerGridSink, SpanMaterialDef
           │
L1  game-shapes                         game-load-path
      └─ span.ts (solveSpan, hangTail,    └─ truss.ts (estabilidade axial /
         spanStrength — solver único)        contraventamento para torres/pórticos)
           │                                   │
L2  game-destruction                    game-urban                    game-interactables
      ├─ MATERIALS (tension, rebar,       ├─ pole-specs / modular       ├─ re-exporta span.ts
      │  yieldShell, embedment, soil)     ├─ networks/ (poligonal,      └─ World.power (setGrid)
      └─ solveStructure (+ 'truss')       │  highway, rail, hv, riser)
                                          └─ PowerNetworkRuntime
           │                                   │                           │
L4  game-shapes-three                   game-urban-three              game-interactables-three
      └─ createSpanCord (tubo in-place)   ├─ Instancing Tier 0          └─ span-wire usa
                                          ├─ buildPoleDestructibleSpec     game-shapes-three
    game-destruction-three                └─ PolePromotionManager
      └─ bind/split/yield/tears/rebar        (usa PoleDestructionPort)
           │                                   │                           │
L5  game-kit-scene / game-kit-defaults (KitWorld) / examples/urban-test-area & interactables-test-area
      └─ attachPowerNetworks(world, ...) liga urban-three ↔ KitWorld.destruction ↔ houses.interactives
```

### Garantias de não-duplicação
- **Materiais:** zero material novo em `game-urban`. Tudo referencia IDs canônicos de `game-destruction/src/data/materials.json` (`concrete`, `steel`, `spring_steel`, `cast_iron`, `wood_hard`, `aluminium`, `copper`, `ceramic`, `glass`, `tempered_glass`, `fabric`, `plastic`).
- **Física de postes/torres:** zero integrador próprio. Usa `postEmbedment` + `embedmentResistance` (`embedment.ts`), `rebar` (`rebar.ts`), `wearsShell`/`yieldShell` (`world.ts`), `cloth-tear` (`cloth-tear.ts`), `JointSpec.tears` (`tetherTorn`) e `solveStructure` (`game-load-path`).
- **Física e desenho de cabos:** `solveSpan`/`hangTail`/`spanStrength` vivem em `game-shapes` (L1) e `createSpanCord` em `game-shapes-three` (L4 compartilhado). `game-interactables` e `game-interactables-three` delegam para lá (sem regressão no `span-wires.js`), e `game-urban-three` usa a mesma base.
- **Montagem única (§17):** o mesmo `PoleAssembly` (partes + `userData.solids` + `userData.destructionPart`) gera tanto as instâncias do Tier 0 quanto a raiz do `DestructibleSpec` do Tier 1 e os itens das salas de teste.

---

## 2. Firewall de concorrência (Bloco 1 em `butterflyray`)

Enquanto outra sessão fecha o Bloco 1 no worktree `/home/miyazaki/orca/workspaces/adatechnology-game-kit/butterflyray`, **nenhuma task das Fases 0, 1 e 2 pode editar `packages/game-destruction*` ou `packages/game-interactables-household`**:

| Fase | Pacotes tocados | Toca Bloco 1? | Pode rodar em paralelo com `butterflyray`? |
|---|---|---|---|
| **Fase 0** | `game-contracts`, `game-load-path`, `game-shapes`, `game-shapes-three`, `game-interactables` (somente re-export `span.ts`), `game-interactables-three` (somente delegação para `createSpanCord`) | **Não** | **Sim** (nota: conferir apenas `game-interactables/span.ts` no rebase se houver dúvida) |
| **Fase 1** | `game-urban` (catálogo modular 12 categorias, 19 cabeçotes, torres 69–500 kV, pórticos, catenária, `riser_pole`, traçado poligonal, `PowerNetworkRuntime`) | **Não** | **Sim** |
| **Fase 2** | `game-urban-three` (instancing modular, `draw-wires` para AT/catenária/estai, `buildPoleAssembly`, `PolePromotionManager` via porta de contrato, `test-area`), `examples/urban-test-area` | **Não** | **Sim** |
| **Fase 3** | `game-destruction` (`StructureRole = 'truss'`, acoplamento com `game-load-path` truss, ajuste de porcelana/isolador se necessário), `game-destruction-three`, `game-interactables-household` (teste integrado `service_entrance` / `service_mast`) | **Sim** | **Não — aguarda merge do Bloco 1 na `main` + rebase de `driftfish`** |
| **Fase 4** | `game-kit-scene` (`attachPowerNetworks`, presets completos cidade/vila/bairro/rodovia), `examples/reference-district`, `examples/interactables-test-area` | Indireto | **Após Fase 2 e Fase 3** |
| **Fase 5** | Guardas de catálogo (`z-fighting`, `broken-catalogue`, `shapes-bench`), `pnpm check:urban`, `pnpm check:interactables`, `tools/kit-audit` | Não | **Sim (fechamento final)** |

---

## 3. Modelo de dados modular (`game-urban`)

### 3.1 Composição de suportes (`pole-modular.ts`)

Em vez de multiplicar structs rígidas por combinação visual, todo suporte é composto por peças modulares no registro do `createUrban`:

```ts
export type BaseMountKind = 'buried_embedment' | 'flanged_gusset' | 'pedestal_concrete' | 'pad_footing'
export type MastProfileKind =
  | 'concrete_double_t'
  | 'concrete_circular'
  | 'steel_tapered'
  | 'steel_tubular'
  | 'steel_octagonal'
  | 'steel_h_beam'
  | 'wood_round'
  | 'lattice_column'
  | 'lattice_tower'
  | 'h_frame_portal'

export type LuminaireHeadId =
  | 'flood_asymmetric' | 'shoebox_led' | 'slim_bar_cantilever' | 'heritage_hex_lantern'
  | 'bell_pendant' | 'heritage_double_gooseneck' | 'bollard_column' | 't_bar_linear'
  | 'twin_globe_horizontal' | 'ufo_conical_diffuser' | 'twin_globe_vertical'
  | 'trapezoid_angled_led' | 'v_twin_shoebox' | 'acorn_post_top' | 'twin_round_pods'
  | 'victorian_twin_lantern' | 'modern_disc_ufo' | 'glass_skirt_pendant' | 'crook_hanging_globe'
```

Cada parte declarada na especificação carrega metadados físicos **sem importar `game-destruction`**:
- `material`: `'concrete' | 'steel' | 'cast_iron' | 'wood_hard' | 'aluminium' | 'copper' | 'ceramic' | 'glass' | 'tempered_glass' | 'fabric' | 'plastic'`
- `role`: `'foundation' | 'column' | 'beam' | 'truss' | 'equipment' | 'insulator' | 'lens' | 'fabric'`
- `jointKind`: `'rebar' | 'bolt' | 'weld' | 'clip' | 'tie' | 'tears'`
- `reinforcement?`: `{ material: 'steel'; spacing: number; diameter: number }` (para postes de concreto)
- `thickness?`: número em metros (habilita `wearsShell` / `yieldShell` automático em tubos de aço `steel` com `thickness <= 0.005`)
- `grain?`: `'vertical' | 'horizontal'` (habilita `splinterBox` / `severAt` em postes/cruzetas de madeira)
- `solids`: sólidos locais exatos (`BuiltSolid[]`) garantindo **zero caixas ocas** (§12) e `GAP >= 0.002` m (§13).

### 3.2 Categorias 1–12 e estruturas especiais

| Categoria | Registro padrão (`DEFAULT_POLES` / `DEFAULT_TOWERS`) | Notas de engenharia e interação |
|---|---|---|
| 1–3 Distribuição | `concrete_distribution`, `concrete_distribution_double`, `steel_distribution`, `wood_distribution` | Compartilham `PoleSlots` (`mv`, `transformer`, `lv`, `lighting`, `telecom`), com suporte a `riser_pole` (eletroduto descendo pelo fuste até `box` subterrânea). |
| 4 Iluminação modular | `lighting_<head>` ou composição `flanged_tapered` + `LuminaireHeadId` + `BracketSpec` | 19 cabeçotes da Imagem 2; base `flanged_gusset` (placa + 4 nervuras + 4 chumbadores `bolt`). |
| 5 Bandeira | `flagpole_6m`, `flagpole_10m` | Haste `steel`/`aluminium` + tecido `fabric` (`fracture: 'tear'`) preso por juntas `tears` no topo e adriça. |
| 6 CCTV | `cctv_street`, `cctv_plaza` | Mastro com 2–4 braços, dome PTZ + câmeras bullet (`glass` + `plastic`), nós ligados ao `power_lv` e `telecom`. |
| 7 Semáforo | `traffic_signal_post`, `traffic_signal_cantilever` | 3 lentes (`red`, `amber`, `green`) em grupo emissivo controlado por `SignalPhaseController` (tempo/ciclo); apaga se perder energia da rede. |
| 8 Telecom | `telecom_monopole_18m`, `telecom_monopole_25m` | Mastro tubular reforçado + coroa superior de 3–6 painéis RF + tambores micro-ondas inferiores + abrigo/armário na base. |
| 9 Solar | `solar_lamp_6m`, `solar_lamp_8m` | Painel PV no topo + caixa de bateria mid-mast + braço LED; flag `offGrid: true` no `NetworkNode` (não entra em `powerOutageOf` da rua, só apaga por dano no painel/bateria/fuste). |
| 10 Ferrovia | `rail_catenary_mast`, `rail_catenary_portal` | Mastro `steel_h_beam` ou `lattice_column` + cantiléver + tirante diagonal + fio mensageiro superior + fio de contato inferior + pêndulos (`penders`) a cada 8–10 m. |
| 11 Alta densidade | `high_mast_18m`, `high_mast_28m` | Coroa anelar com 6–12 projetores e para-raios; consome 1 slot agrupado no `LightBudget` (ou cluster priorizado) para não estourar orçamento de luzes (§15). |
| 12 Transmissão + Pórticos | `tx_69kv_double`, `tx_138kv_double`, `tx_230kv_double`, `tx_400kv_portal_guyed`, `tx_400kv_y_delta`, `tx_400kv_monopole_double`, `tx_400kv_cathead_double`, `tx_500kv_double_suspension`, `tx_500kv_double_strain`, `highway_portal_gantry`, `strut_braced_pole` | Geometria paramétrica gerando pernas, montantes, diagonais X/K e cruzetas com `structure.role = 'truss'` e cadeias de isoladores (`ceramic`/`glass`) com `JointSpec.tears`. |

---

## 4. Evolução das redes (`game-urban/src/networks/`)

### 4.1 Traçados não ortogonais e corredores (`runs.ts` → `corridors.ts`)
- Hoje `streetRunsOf` lança erro se um segmento de `PlanLine` não for paralelo a `x` ou `z`, e ignora `highway` e `rail`.
- Novo suporte mantém `streetRunsOf` 100% compatível para grades ortogonais existentes (preservando goldens), e adiciona `corridorRunsOf(plan)`:
  - Aceita polilinhas arbitrárias (`[x, z][]`) com quadro local tangente/normal `(T, N)` por vértice/trecho para `street`, `avenue`, `highway`, `rail` e `transmission`;
  - Calcula ângulo de deflexão nos vértices: se `|Δθ| > angleThreshold` (ex.: `> 5°`), marca automaticamente o poste/torre do vértice como `guyed: true` (estaiado no bissetor externo) ou `strain` (ancoragem dupla);
  - Projeta altura sobre `groundAt(x, z)` e valida folga mínima da catenária ao terreno/pista em pontos amostrados do vão.

### 4.2 Transição Aéreo ↔ Subterrâneo e Subestações
- **Subestação (`NetworkNodeKind: 'substation'`):** substitui o nó abstrato `'feed'` quando há linhas de transmissão ou saída MT real; recebe `tx_line` (69–500 kV) e alimenta múltiplos alimentadores `mv_span` / `mv_duct`.
- **Poste de transição (`riser_pole`):** nó na fronteira entre rua aérea (`overhead`) e setor subterrâneo (`underground`) — recebe `mv_span`/`lv_span`/`telecom_span` no topo e conecta via descida em eletroduto no fuste diretamente ao `mv_duct`/`lv_duct`/`telecom_duct` da primeira caixa de passagem (`box`).
- **Novos tipos em `NetworkEdgeKind`:**
  - `tx_line` (alta tensão 69–500 kV + cabo para-raios `shield_wire`)
  - `rail_messenger`, `rail_contact` (catenária ferroviária)
  - `guy_wire` (cabo de estai entre `attachments.guy` e nó `guy_anchor` no solo, agora como aresta explícita simulável!)
  - `riser_drop` (descida no poste de transição para o banco de dutos)

### 4.3 `PowerNetworkRuntime` (grafo vivo de energia)
Estado reativo puro em `game-urban/src/networks/power-runtime.ts`:
- Mantém `brokenEdges: Set<string>`, `brokenNodes: Set<string>`, `damagedSolarPoles: Set<string>` e `damagedLamps: Set<string>`.
- Métodos: `severEdge(id)`, `mendEdge(id)`, `destroyNode(id)`, `restoreNode(id)`, `damageLamp(nodeId)`, `isNodePowered(id)`, `isLotPowered(lotId)`.
- Diferencia estritamente:
  - Nós ligados à rede (`power_mv`, `power_lv`, `lighting`, `signal`, `cctv`) → seguem conectividade BFS/DFS a partir das `feed`/`substation` ativas;
  - Nós `offGrid` (`solar_lamp`) → dependem apenas de integridade própria (`!damagedSolarPoles.has(id)` && `!damagedLamps.has(id)`).
- Emite diff incremental `{ newlyDarkLots, newlyRestoredLots, newlyDarkLights, newlyRestoredLights, newlyDarkSignals, newlyDarkCctv }` em O(|afetados|), sem varrer o mapa inteiro se nada mudou.

---

## 5. Runtime 3D, promoção sob demanda e acoplamento de cabos (`game-urban-three` + `game-kit-scene`)

### 5.1 Fluxo por quadro (Tier 0 ↔ Tier 1)

```text
[Boot / Carga de Mapa]
  └─ drawNetworks / drawBuried / drawSurface
       ├─ Tier 0: InstancedMesh (mastros, braços, cabeçotes, ferragens, lentes, tampas, dutos)
       ├─ Tier 0: Buffers mesclados por WireClass + far LineSegments (setFocus)
       └─ SpatialGrid de proxies estáticos (cápsulas dos postes + AABB dos vãos)

[Evento de Dano: Tiro / Explosão / Colisão de Veículo]
  ├─ Acerto em solo (GroundBlow) ──► breachOf() ──► drawBuried.sever() + openHole() + PowerNetworkRuntime.severEdge()
  ├─ Acerto em cabo / isolador ────► promoteSpan(spanId) ──► SpanCord rompe (hangTail) + faísca + PowerNetworkRuntime.severEdge()
  └─ Acerto em poste / torre ──────► DeferredQueue.enqueue(promotePole(poleId))
                                       ├─ Zera instâncias Tier 0 do poste
                                       ├─ Oculta SpanRange dos vãos vizinhos
                                       ├─ Cria DestructibleSpec no KitWorld.destruction
                                       └─ Cria SpanCords ativos ligados aos attachments dos postes vizinhos
                                            (ou UtilityConnection da casa no service_drop!)

[Passo Fixo (fixedSimulate) — APENAS postes/cabos acordados]
  ├─ Jolt avança corpos do poste (dobra yieldShell / gaiola rebar / queda por tombamento)
  ├─ Para cada SpanCord ativo:
  │    ├─ Lê posição mundo dos dois extremos (poste A e poste B / casa / solo)
  │    ├─ solveSpan() calcula catenária + tração (elasticGPa / ultimateMPa)
  │    ├─ Se tension > spanStrength() → onSnap(): rompe vão, hangTail(), severEdge()
  │    └─ Senão → aplica força de tração nos dois extremos;
  │              se extremo oposto for Tier 0 e pull > neighborWakePullN → promove poste vizinho!
  └─ Se todos os corpos do cluster dormirem e MOVED < 1e-3 → move para lista dormida (0 CPU/quadro)
```

### 5.2 Acoplamento com `LightBudget` (`game-render-three`)
- Postes em Tier 0 e Tier 1 nunca criam `PointLight`/`SpotLight` avulsos (regra do `CLAUDE.md` / `arquitetura-plug-sdks.md`).
- Todos registram `SourceHandle` em `world.lights` (`LightBudget`).
- Quando `PowerNetworkRuntime` desliga uma lâmpada (ou tiro quebra sua lente), `SourceHandle.wanted = false` e a instância da lente em `network:lenses` muda para a cor `unlit` (zero recompilação de shader!).
- Torres de alta densidade (`high_mast_lighting`) usam no máximo 1–2 fontes agrupadas no `LightBudget` com prioridade de praça/entroncamento e N lentes emissivas instanciadas.

### 5.3 Contrato `PoleDestructionPort` (`game-contracts`)
Para que `game-urban-three` promova postes sem importar `game-destruction-three`:
- `PoleDestructionPort` define apenas as assinaturas mínimas (`spawnSpec(spec, transform) => BoundPoleHandle`, `applyImpulse(handle, partId, impulse, point)`, `dispose(handle)`, `readPartTransform(handle, partId, outMatrix)`, `onPartBroken(handle, cb)`).
- `game-kit-scene` implementa `PoleDestructionPort` adaptando `world.destruction.world` + `world.destruction.renderer` + `world.physics`.

---

## 6. Testes e critérios de aceite

1. **Testes unitários puros (CI, sem GPU):**
   - `pole-modular.test.ts`: todas as 12 categorias + 19 cabeçotes + torres 69–500 kV + pórticos passam em `validatePoleSlots`, `GAP >= 0.002` e `BuiltSolid[]` válidos;
   - `corridors.test.ts`: ruas diagonais/curvas, rodovias, ferrovias (catenária) e linhas de transmissão 69–500 kV com terreno irregular e validação de flecha/folga (`validateNetworks`);
   - `power-runtime.test.ts`: cortes em duto, vão aéreo, isolador, trafo, subestação e postes solares autônomos (`offGrid` permanece aceso);
   - `span-coupling.test.ts`: `solveSpan` com `MaterialTension` (`steel`, `aluminium`, `copper`), `hangTail` após ruptura e cascata de tração em 3 postes consecutivos;
   - `truss-load-path.test.ts` (Fase 3): torre treliçada (`truss`) redistribui carga com 1 diagonal rompida e colapsa ao perder 2 pernas do mesmo lado, sem peça flutuando.
2. **Guardas de catálogo (CI, sem GPU):**
   - `z-fighting.test.ts` (`coincidentFacesOf` = 0 em todo o catálogo novo);
   - `pole-broken-catalogue.test.ts` (nenhuma peça quebrada fica no ar, todo destroço sossega);
   - `node tools/shapes-bench/dist/cli.js --cost-check` e `pnpm check:layers` (`depcruise`).
3. **Salas de teste e medição (sob demanda / noturno §9):**
   - `examples/urban-test-area`: grade das 12 categorias, painel dos 19 cabeçotes modulares, pista com bairro (transição aérea→subterrânea), vila rural + ferrovia com catenária, centro urbano (semáforos + CCTV + solar + tampas), e corredor de rodovia + torres 69–500 kV; cenários interativos de tiro no isolador, colisão de veículo derrubando poste e arrastando cabos vizinhos, cratera rompendo banco de dutos.
   - `examples/interactables-test-area`: cenário cruzado de poste da rua tombando e tracionando o `service_drop` até romper ou puxar o `service_mast` da casa e cortar a energia interna.
