# 028 — SDK de Postes, Iluminação e Redes Aéreas e Subterrâneas Destrutíveis

## Resumo e objetivo

Especificar a evolução do ecossistema de utilidades urbanas do kit (`game-urban`, `game-urban-three`, `game-contracts`, `game-load-path`, `game-shapes`/`-three`, `game-destruction`/`-three`, `game-interactables`/`-three`/`-household`, `game-kit-scene`) para compor **mapas completos — cidades, vilas, bairros e rodovias —** com postes modulares, iluminação pública, mobiliário técnico viário, redes aéreas (BT, MT, AT, telecom, catenária ferroviária) e redes subterrâneas (bancos de dutos ao lado de esgoto/drenagem/água), **totalmente destrutíveis** por tiros, explosões e colisões de veículos, com física acoplada de cabos e desligamento real de energia, **sem duplicar física ou materiais**.

---

## 1. Mapeamento das 4 imagens de referência

### Imagem 1 — 12 categorias de postes (`TIPOS DE POSTES`)

| # | Categoria na imagem | Subtipo no SDK (`poleClass` / `shape`) | Materiais (`game-destruction`) | Destruição e comportamento específico |
|---|---|---|---|---|
| 1 | **Postes de Hormigón** (concreto, dupla cruzeta, isoladores, base escalonada) | `distribution_concrete` (`double_t` / `circular`), suporte a 1–3 cruzetas MT | `concrete` + `reinforcement` (`rebar`), `ceramic` (isoladores), `steel` (ferragens/trafo) | Lascamento por tiro/explosão, exposição de vergalhão (`exposeRebar`), dobradiça plástica (`yield`) quando rompe concreto mantendo gaiola até corte das barras (`severBars`), `postEmbedment` na base |
| 2 | **Postes de Acero** (aço cônico/octogonal, cruzetas metálicas com mãos francesas, base flangeada) | `distribution_steel` | `steel` (casca tubular / chapa) | Dobra tubular plástica (`wearsShell` / `yieldShell`), amassamento/perfuração local, arrasto de cabos ao inclinar |
| 3 | **Postes de Madera** (madeira tratada, cruzeta simples/dupla, mãos francesas) | `distribution_wood` (`wood_crossarm` evoluído com `slots` e ferragens) | `wood_hard` (`grain`), `steel` (ferragens), `ceramic` (isoladores) | Estilhaçamento ao longo da fibra (`splinterBox` / `severAt`), quebra brusca (`snap`) por colisão ou explosão |
| 4 | **Postes de Alumbrado** (braço curvo/cônico com base flangeada) | `lighting_column` (modular da Imagem 2) | `steel` ou `aluminium` + `tempered_glass` (lente) | Dobra tubular (`yieldShell`), quebra da lente por tiro apaga a lâmpada local sem derrubar o circuito inteiro |
| 5 | **Postes de Bandera** (mastro fino com esfera no topo e bandeira em tecido) | `flagpole` | `steel` / `aluminium` + `fabric` (bandeira, `fracture: 'tear'`) | Tecido rasga por perfuração (`cloth-tear.ts` / `raggedHoleGeometry`), solta do mastro por junta `tears` se o mastro cair |
| 6 | **Postes de CCTV** (mastro com braços múltiplos, dome PTZ e câmeras bullet) | `cctv_pole` | `steel` + `plastic` (carcaça) + `glass` (lentes) | Cada câmera é parte separada no `DestructibleSpec`; tiro na câmera quebra só o sensor/lente e emite evento de perda de câmera |
| 7 | **Postes de Semáforos** (coluna + braço/cantiléver + caixa 3 focos R/A/V) | `traffic_signal` (reto e em balanço `cantilever`) | `steel` + `plastic` / `aluminium` + `glass` (lentes R/A/V) | Lentes emissivas dirigidas por controlador de interseção; corte de energia apaga o semáforo; tiro em foco apaga/quebra a lente individual |
| 8 | **Postes de Telecomunicações** (monoposto com coroa de painéis RF e enlaces micro-ondas) | `telecom_monopole` | `steel` + `plastic` (radomes RF) | Antenas como partes destacadas por `bolt`/`bracket`; danos nas antenas reduzem/cortam cobertura local de telecom |
| 9 | **Postes Solares** (painel fotovoltaico inclinado no topo + caixa de bateria no fuste + luminária LED) | `solar_lamp` | `steel` + `tempered_glass` (painel/lente) + `plastic` (bateria) | **Autônomo (off-grid):** continua aceso mesmo quando a rede elétrica da rua cai (`powerOutageOf`); apaga apenas se o painel, a caixa de bateria ou o fuste forem destruídos |
| 10 | **Postes de Ferrocarril** (perfil H ou treliça perfurada, base flangeada, cantiléver de registro, tirante diagonal, fio mensageiro + fio de contato + pêndulos) | `rail_catenary_mast` e `rail_catenary_portal` | `steel` (`h_beam` ou `truss`) + `copper` (fio de contato/mensageiro) + `ceramic` (isoladores) | Catenária com dois condutores acoplados (mensageiro superior + contato inferior com `penders` verticais); ruptura rompe tração ao longo do vão ferroviário |
| 11 | **Postes de Alta Densidad** (mastro alto 12–30 m com anel/coroa de 6–12 projetores e para-raios) | `high_mast_lighting` | `steel` (tubular segmentado) + `tempered_glass` (projetores) | Longo braço de alavanca; `yieldShell` com momento elevado na base flangeada; projetores individuais quebráveis |
| 12 | **Postes de Transmisión** (torre metálica treliçada 4 pés, múltiplos níveis de cruzetas, isoladores de suspensão, cabos fase + para-raios) | `transmission_tower` (Img. 3 e 4) | `steel` (`structure.role: 'truss'`) + `concrete` (sapatas/blocos) + `ceramic`/`glass` (cadeia de isoladores) + `aluminium`/`steel` (ACSR) | Caminho de carga treliçado real (`game-load-path` + `truss`); perda de pernas/diagonais redistribui carga até colapso progressivo; cabos pesados exercem tração real nas torres vizinhas |

### Imagem 2 — Sistema modular de mastro flangeado + 19 cabeçotes de iluminação

Em vez de criar 19 construtores isolados de poste de iluminação, o SDK adota **composição modular**:
- **Base (`BaseMountSpec`)**: `flanged_gusset` (placa quadrada 4 parafusos + 4 nervuras triangulares), `pedestal_concrete`, `buried_embedment` (`postEmbedment`), `pad_footing` (sapata de concreto para torres/pórticos).
- **Fuste (`MastProfileSpec`)**: `tapered_steel`, `tubular_steel`, `octagonal_steel`, `concrete_double_t`, `concrete_circular`, `wood_round`, `h_beam_steel`, `lattice_column`.
- **Braço / Suporte (`BracketSpec`)**: `top_tenon` (encaixe reto no topo), `single_arm`, `double_arm`, `v_twin_arm`, `l_cantilever`, `gooseneck_single`, `gooseneck_double`, `shepherd_crook`, `t_bar`, `ring_headframe`, `cctv_cluster`, `signal_cantilever`, `rail_cantilever`, `crossarm_single`, `crossarm_double`, `h_portal_beam`.
- **Cabeçote / Luminária (`LuminaireHeadSpec`) — 19 perfis da Imagem 2 + variantes**:
  `flood_asymmetric`, `shoebox_led`, `slim_bar_cantilever`, `heritage_hex_lantern`, `bell_pendant`, `heritage_double_gooseneck`, `bollard_column`, `t_bar_linear`, `twin_globe_horizontal`, `ufo_conical_diffuser`, `twin_globe_vertical`, `trapezoid_angled_led`, `v_twin_shoebox`, `acorn_post_top`, `twin_round_pods`, `victorian_twin_lantern`, `modern_disc_ufo`, `glass_skirt_pendant`, `crook_hanging_globe`.
- Todos os encaixes respeitam `GAP >= 0.002` m (regra §13, zero faces coplanares / `coincidentFacesOf` = 0).

### Imagem 3 — Torres treliçadas, pórticos, postes H e estaiados

Tipologias estruturais adicionadas ao catálogo de suportes:
- **Torres treliçadas (`truss`)**: `lattice_monopole_angle` (torre fina 4 pés com braço lateral), `lattice_waisted_double` (cintura estreita dupla cruzeta), `lattice_y_wishbone` (Y / forquilha), `lattice_delta_v` (torre em V estaiada/articulada na base), `lattice_barrel_double` (circuito duplo com 3 níveis), `lattice_wide_t` (T largo com cruzetas treliçadas), `lattice_heavy_anchor` (ancoragem/fim de linha com base aberta e 4 sapatas).
- **Pórticos (`portal` / `h_frame`)**: dois postes/colunas paralelos com travessa superior e contraventamento em X (`x_brace`) — usados em cruzamentos de rodovia, travessias de rio, pórticos de sinalização/rodovia, subtransmissão e pórticos ferroviários multi-via.
- **Postes escorados e estaiados**:
  - `strut_braced`: poste principal + escora inclinada comprimida até o solo (`diagonal_strut`).
  - `guyed_pole`: poste com cabos de estai (`guy`) ancorados em hastes no solo (`guy_anchor`), com **tração real no cabo de estai** — cortar o estai num poste de canto/fim de linha desequilibra o poste sob tração dos vãos!

### Imagem 4 — Torres de transmissão 69 kV a 500 kV (`Torres de Transmissão`)

Famílias parametrizadas por classe de tensão (`VoltageClass = '69kV' | '138kV' | '230kV' | '400kV' | '500kV'`):
- `tx_69kv_double`: poste/torre esbelta dupla-circuito 3 níveis verticais (~18–22 m).
- `tx_138kv_double`: torre treliçada cônica 3 cruzetas + cabo para-raios no pico (~26–30 m).
- `tx_230kv_double`: torre treliçada 3 cruzetas largas + cadeias de isoladores de suspensão (~32–38 m).
- `tx_500kv_double_suspension` e `tx_500kv_double_strain`: torres pesadas (~42–52 m) com grandes cruzetas treliçadas, duplos picos para-raios e cadeias longas de isoladores (suspensão vertical ou ancoragem horizontal).
- `tx_400kv_portal_guyed`: pórtico 2 mastros treliçados + viga ponte + estais em X.
- `tx_400kv_y_delta`: torre "Y / cara de gato" monocêntrica com braços superiores em V.
- `tx_400kv_monopole_double`: monoposto tubular de aço circuito duplo com 3 níveis de braços metálicos e 2 picos.
- `tx_400kv_cathead_double`: torre circuito duplo com janela em V central ("cara de gato" larga).

---

## 2. Estado atual do repositório e lacunas fechadas por esta spec

Levantamento direto em `packages/`:

| Domínio | O que já existe (reutilizar 100%) | Lacunas que esta spec fecha |
|---|---|---|
| `game-contracts` | `DestructibleSpec`, `PartSpec`, `JointSpec.tears`, `Reinforcement`, `UtilityConnection`, `TestableModule`, `ModuleHost` | `StructureRole` não tem `'truss'`; falta contrato leve de porta para promoção de postes/cabos e controle de energia sem acoplar adaptadores `-three` |
| `game-load-path` | `solveSupports`, `distributeLoads`, `capacitiesByLoad`, `restsOver` | Suporte a membros treliçados (`truss`) com triangulação/contraventamento e transferência de carga entre pernas/diagonais |
| `game-destruction` & `-three` | `MATERIALS` (`concrete`, `steel`, `wood_hard`, `aluminium`, `copper`, `ceramic`, `fabric`, `glass`, `tempered_glass` — incluindo `tension: { elasticGPa, ultimateMPa }`), `rebar.ts`, `wearsShell`/`yieldShell`, `embedment.ts` (`postEmbedment`), `soil.ts`, `buried-charge.ts`, `ground-loss.ts`, `cloth-tear.ts`, `JointSpec.tears` + `tetherTorn` | `StructureRole = 'truss'` não resolvido em `world.ts`; `MaterialTension.elasticGPa` não é consumido; não existe construtor canônico de `DestructibleSpec` para postes/torres a partir das specs de rede; **não tocar enquanto Bloco 1 fecha em `butterflyray`** |
| `game-interactables` & `-three` & `-household` | `span.ts` (`solveSpan`, `hangTail`, `polylineLength`, `spanStrength`), `span-wire.ts` (`createSpanWire`), `World.power` (`grid`, `main`, `breaker`), `service_entrance` (`network`, `gato`, `own`) e `service_mast` | `solveSpan` está isolado em `game-interactables` e `createSpanWire` em `-interactables-three`, enquanto `game-shapes-three` já tem `createHangingCord`; precisam convergir para uma única matemática/tubo sem duplicação |
| `game-urban` (`poles`, `cities`, `networks`) | 6 `DEFAULT_POLES` (`led_double`, `concrete_arm`, `cast_iron`, `wood_crossarm`, `flood_tower`, `concrete_distribution`), `distributionHardwareOf`, `DEFAULT_POLE_SLOTS`, `generateNetworks` (MT/BT/IP/telecom/água/esgoto/drenagem aéreo e enterrado em banco de dutos), `breachOf`, `powerOutageOf`, `validateNetworks` | `streetRunsOf` só aceita `street`/`avenue` estritamente ortogonais (`x`/`z`) e ignora `highway` e `rail`; faltam categorias 2–12 (aço, madeira com slots, bandeira, CCTV, semáforo, telecom, solar, catenária ferroviária, alta densidade, transmissão 69–500 kV, pórticos, estais reais, 19 cabeçotes modulares); falta poste de transição aéreo↔subterrâneo (`riser_pole`) e subestação (`substation`); `cities/` não gera redes automaticamente para seus planos (`metropolis`..`mountain_village`); semáforo/CCTV/bandeira/solar sem estado runtime |
| `game-urban-three` | Instancing de mastros/ferragens/lentes/tampas/dutos/tubos (`draw-pieces.ts`, `draw-wires.ts`, `draw-surface.ts`, `draw-buried.ts`), `setFocus` (troca perto/longe), `createStreetUnderground` + `createStreetLeaks` (tampas arremessadas + vazamentos + corte de energia subterrâneo) | Postes e cabos aéreos são 100% estáticos (sem promoção para `DestructibleSpec`, sem `SpanWire` ativo, sem quebra de isolador, sem corte de energia aéreo); `guysOf` desenha tirante estático sem âncora/tração destrutível |
| `game-kit-scene` | `attachStreet` liga `createStreetSewers` + `createStreetLeaks` + `houses` (`setLotGrid`/`setLotWater`) + `lamps` | Falta `attachPowerNetwork` / runtime unificado que integre promoção sob demanda de postes + cabos + ramal da casa (`service_entrance`/`service_mast`) + apagão em cascata (aéreo + subterrâneo) + exceção off-grid dos postes solares |

---

## 3. Presets por contexto viário e urbano

O gerador de redes e composição de cena seleciona o preset adequado pelo tipo de via (`PlanLine.kind`), escala da cidade (`CityScale`) e zona do distrito (`DistrictKindDef.zone` / `pattern`):

| Contexto | Vias e corredores | Postes e estruturas padrão | Iluminação e mobiliário técnico | Rede de distribuição e transição |
|---|---|---|---|---|
| **Vila / Zona rural** (`village`, `rural`, `railway_village`, `stilt_village`) | Estradas rurais/ruas simples (inclusive poligonais/curvas sobre terreno), trilhos ferroviários (`rail`) | `distribution_wood` (ou `concrete_distribution` simples), postes de canto com estai (`guyed_pole`) ou escora (`strut_braced`), **catenária ferroviária** (`rail_catenary_mast` / `rail_catenary_portal`) quando houver trilho | Espaçamento amplo (45–60 m), luminária simples (braço curto ou `crook_hanging_globe` / `heritage_hex_lantern`), `solar_lamp` em entroncamentos isolados | 100% aérea esparsa (MT monofásica/trifásica + BT opcional), ramal aéreo até `service_entrance` / `service_mast`, subestação rural ou derivação da linha de 69 kV |
| **Bairro residencial** (`suburb`, `working_class`, `residential_*`) | Ruas e avenidas locais com calçada (`sidewalk`) | `distribution_concrete` / `distribution_steel` / `distribution_wood` (MT + BT + telecom + trafo + `service_drop`), `solar_lamp` e `flagpole` em praças/escolas | Espaçamento 30–40 m, braço único LED ou sódio, cabeçotes de praça (`twin_globe_horizontal`, `ufo_conical_diffuser`, `bollard_column`) | Aérea padrão OU **transição aéreo→subterrâneo** via `riser_pole` na entrada do setor enterrado (banco de dutos `mv_duct`/`lv_duct`/`telecom_duct` compartilhando a vala da calçada junto a esgoto/drenagem/água) |
| **Cidade / Centro urbano** (`downtown`, `commercial_center`, `historic`, `institutional`, `industrial`, `port`) | Avenidas com canteiro, ruas centrais, cruzamentos semaforizados, praças | Colunas metálicas flangeadas modulares (Imagem 2), `traffic_signal` (reto/balanço) em cruzamentos, `cctv_pole` em esquinas comerciais/praças, `telecom_monopole` em quadras técnicas, `high_mast_lighting` em praças/estádios/portos | Espaçamento 20–28 m, cabeçotes modulares (`shoebox_led`, `v_twin_shoebox`, `heritage_double_gooseneck`, `victorian_twin_lantern`, `modern_disc_ufo`), `flood_tower` / `high_mast_lighting` | Distribuição **subterrânea** (`powerMode: 'underground'`): caixas de passagem (`box`), transformadores em pedestal (`mount: 'pad'`), tampas de ferro fundido destrutíveis ao lado de PVs de esgoto/bocas de lobo, alimentando colunas de iluminação, semáforos, CCTV e edifícios |
| **Rodovia / Entroncamento / Transmissão** (`highway`, `corridor`, interligação entre cidades/vilas) | Rodovias de pistas duplas/simples (poligonais em terreno irregular), trevos/entroncamentos, corredores de linhas de transmissão | Postes duplos de rodovia (`led_double` alto / `v_twin_shoebox`), **pórticos rodoviários (`h_frame` / `portal`)** para iluminação/sinalização/travessias, `high_mast_lighting` em trevos, **torres treliçadas 69 kV–500 kV** | Iluminação contínua apenas em trevos, praças de pedágio e travessias urbanas; sinalização em pórticos | Corredores de **transmissão (69–500 kV)** ligando `substation` ↔ `substation` entre cidades e vilas, alimentando os `feed` das redes MT municipais |

---

## 4. Física integrada de postes, cabos e dutos (desempenho em mapa grande)

### 4.1 Arquitetura em dois níveis (Tier 0 Instanciado → Tier 1 Ativo sob Demanda)

Regra §15 ("laço por quadro percorre só o que está acordado, sem alocação por quadro"):

1. **Tier 0 — Estático / Instanciado (padrão para 100% do mapa no boot):**
   - Todos os mastros, bases, braços, cabeçotes, ferragens, isoladores, transformadores e tampas de superfície são desenhados em `InstancedMesh` agrupados por arquétipo/peça (`game-urban-three`).
   - Todos os cabos aéreos (MT, BT, telecom, `service_drop`, estais, catenária ferroviária, linhas de transmissão) ficam em buffers estáticos mesclados por classe (`WireClass`), com troca automática para `LineSegments` distantes (`setFocus`).
   - **Zero corpos rígidos dinâmicos no Jolt em Tier 0.** Apenas descritores espaciais em grade/BVH registram sólidos estáticos leves (ou caixas de proxy por célula) para interseção de tiros, ondas de explosão e colisão de veículos.

2. **Tier 1 — Promoção sob Demanda (`promotePole`):**
   - Disparado quando um poste/torre ou seu entorno imediato sofre:
     - **Impacto balístico / corte** (tiro ou estilhaço no mastro, cruzeta, isolador, cabo, luminária, câmera ou semáforo);
     - **Explosão** dentro do raio efetivo (`blastReach`, aérea ou cratera no solo);
     - **Colisão de veículo** ou corpo rígido acima do limiar de impulso (`impulseThreshold`).
   - **Passos atômicos da promoção:**
     1. O poste promovido tem suas instâncias zeradas (`makeScale(0, 0, 0)`) nos `InstancedMesh` estáticos de `game-urban-three`.
     2. Os vãos de cabos ligados a ele têm seus intervalos ocultados (`SpanRange`) nos buffers estáticos mesclados.
     3. Um `DestructibleSpec` completo do poste/torre é montado via construtor único do SDK (`buildPoleDestructibleSpec`) com os materiais reais de `game-destruction`:
        - Base engastada (`postEmbedment` + `soil` + `embedmentResistance`) ou sapata com chumbadores (`bolt` / `foundation`);
        - Fuste em `concrete` + `reinforcement` (vergalhão), `steel` (`wearsShell`/`yieldShell`), `wood_hard` (`grain`), `cast_iron` (`snap`) ou `steel` (`structure.role: 'truss'` em torres);
        - Cruzetas, braços, transformador, luminárias, câmeras CCTV, semáforos, painéis solares, antenas e bandeira (`fabric`) como partes ligadas por juntas reais (`bolt`, `weld`, `clip`, `tie`, `hinge`);
        - Isoladores (`ceramic` / `glass`) como partes frágeis no topo das cruzetas/cadeias.
     4. Cada vão adjacente (inclusive `service_drop` ligado ao `service_entrance`/`service_mast` da casa e `guy` ligado ao solo) é promovido para uma instância de **cabo vivo** (`SpanCord` / `SpanWire` com geometria pré-alocada em pool de `game-shapes-three`, sem alocação por quadro), usando o solver único `solveSpan` + `MaterialTension` (`steel`, `aluminium`, `copper`).
   - **Orçamento e dormência:**
     - Limite configurável de promoções por quadro (`DeferredQueue`) e teto de cabos dinâmicos ativos simultâneos (`maxActiveSpans`).
     - Quando todos os corpos de um poste caído dormem no Jolt e os cabos atingem repouso (`MOVED < 1e-3`), o poste sai da lista acordada (custo por quadro = 0).

### 4.2 Física acoplada: cabos, isoladores, postes vizinhos e ramal da casa

1. **Tiro ou estilhaço no isolador ou no vão de cabo:**
   - Acertar um isolador (`ceramic`) ou diretamente o cabo de um vão rompe apenas aquele condutor/vão (`snap` via `hangTail` ou junta `tears`), fazendo as duas pontas (ou a ponta solta a partir do poste sobrevivente) caírem até o chão sem derrubar o poste inteiro — disparando evento de arco elétrico (VFX/áudio) se energizado e cortando o circuito downstream no grafo elétrico.
2. **Inclinação ou queda de poste (tração acoplada em cascata):**
   - Ao inclinar por dobra plástica (`yieldShell` em aço, `yield` em concreto com gaiola) ou tombar por perda de base/estai, as posições mundiais dos pontos de ancoragem no poste se movem.
   - Em cada passo fixo (`fixedSimulate`), `solveSpan` calcula a catenária ou estiramento elástico (`tension = elasticGPa * 1e9 * section * strain`) de cada vão conectado e devolve a força de tração nas duas extremidades (`pullFrom`, `pullTo`).
   - Essa força é aplicada de volta ao poste caído **e ao poste vizinho**:
     - Se o poste vizinho ainda está em Tier 0 e a tração excede um limiar configurável (`neighborWakePullN`), **o poste vizinho é promovido para Tier 1**;
     - Na disputa mecânica, vence o elo mais fraco real pelas propriedades dos materiais:
       1. Isolador/grampo rompe (`tears` / quebra do isolador `ceramic`), liberando o vão; OU
       2. O cabo atinge `ultimateMPa * 1e6 * section` (`spanStrength`) e arrebenta (`onSnap`), caindo no chão com `hangTail`; OU
       3. Se o cabo e o isolador aguentarem (ex.: cabo pesado de AT/MT ou poste vizinho já avariado/escorado sem estai), a tração puxa e inclina/derruba o poste vizinho em efeito dominó limitado pela ruptura dos cabos/juntas.
3. **Acoplamento com a casa (`service_entrance` / `service_mast`):**
   - O ramal (`service_drop`) usa exatamente o mesmo par de âncoras `PoleAttachments.lv` ↔ `UtilityConnection('power').at` (`service_entrance` ou `service_mast`).
   - Se o poste da rua cai, o ramal estica e puxa o `service_mast` / `service_entrance` da casa (podendo arrancar/entortar o pontalete ou estourar o ramal em `ultimateMPa`). Se o pontalete da casa cai ou o ramal rompe, o grafo corta a energia daquela casa.

### 4.3 Corte de energia integrado (aéreo + subterrâneo + autônomos)

O estado elétrico do mapa passa a ser mantido por um único resolvedor de grafo reativo (`PowerNetworkRuntime` no núcleo `game-urban/networks`):
- **Causas de corte (edges ou nodes offline):**
  1. Duto enterrado (`mv_duct`, `lv_duct`, `light_cable`, `service_lateral`) rompido por cratera (`breachOf`);
  2. Vão aéreo (`tx_line`, `mv_span`, `lv_span`, `light_feed`, `service_drop`) rompido por tiro/estilhaço/tração;
  3. Nó crítico destruído ou desligado (`substation`, `feed`, `transformer` aéreo ou `pad`, `pole` com fuste/cruzeta colapsados, `box` de passagem inundada/explodida).
- **Propagação:**
  - `powerOutageOf` percorre o grafo da(s) subestação(ões)/`feed` até transformadores, postes de iluminação, semáforos, câmeras CCTV e lotes (`UtilityConnection` → `house.interactives.world.power.setGrid(false)`).
  - **Exceção off-grid:** postes `solar_lamp` mantêm energia própria local se o painel fotovoltaico e o módulo de bateria estiverem íntegros.
  - **Restauração:** reparo/reset (`mend` / `reset`) recompõe o grafo e reenergiza casas, luzes de rua, semáforos e CCTV.

---

## 5. Requisitos de qualidade, auditoria e guardas do SDK

Toda entrega desta spec deve obedecer às regras do `CLAUDE.md` sem exceção:
- **§1 & §17 (SDK primeiro / Uma montagem por objeto):** cada categoria de poste, luminária, pórtico e torre tem **um único construtor de geometria/peças** e **um único `buildPoleDestructibleSpec`** compartilhado entre ruas da cidade, salas de teste (`urban-test-area`, `interactables-test-area`) e jogos. Nenhum pacote ou exemplo desenha postes/cabos ad-hoc. Todos retornam raiz marcada com `markKitOrigin`.
- **§2 (Motor genérico / Camadas):** `three.js` apenas em `*-three`; zero import de conteúdo em núcleo/adaptador; zero import adaptador→adaptador (`.dependency-cruiser.cjs` verde). Tudo configurável por registries (`mergeById`/`applyPatches`/`removeIds`) e regras (`NetworkRules`).
- **§10 (Tudo tipado):** TypeScript `strict`, zero `any`, zero `@ts-ignore`/`@ts-nocheck`.
- **§11 (Construção / Estrutura real):** torres treliçadas (`truss`), pórticos (`portal`) e fundações passam pelo `engenheiro-estrutural` e por testes de validação estrutural (`validateNetworks` + `validateStructure` / `checkSpec`), sem membros flutuantes nem caminho de carga quebrado.
- **§12 (Objetos quebrados):** guarda de catálogo (`pole-broken-catalogue.test.ts` sem GPU) quebra cada poste/torre do catálogo (base, meio, cruzeta, braço, perna de treliça) e exige: (1) nada quebrado fica no ar sem apoio, (2) nenhuma peça solta gira acima do limite, (3) todo destroço e poste caído sossega dentro do tempo limite, (4) cabos rompidos caem até o chão (`hangTail`) e nunca ficam congelados no ar.
- **§13 (Sem z-fighting):** `coincidentFacesOf` = 0 em todo o catálogo de postes, 19 cabeçotes, pórticos, torres e tampas (`pole-z-fighting.test.ts` no CI).
- **§15 (Desempenho / Quadro):** Tier 0 sem alocação por quadro; `SpanCord` reescreve `Float32Array` em place sem criar geometria/material por quadro; promoção controlada por `DeferredQueue`; medição gravada de draw calls, instâncias e tempo de quadro com cidade/bairro/rodovia completos (`urban-test-area` e `reference-district`).
- **§4 & §9 (Salas de teste):** módulos de teste em `game-urban-three/src/test-area/` (`examples/urban-test-area`) com cenários determinísticos sem GPU no CI e bateria visual/GPU sob demanda (`pnpm check:urban` e `pnpm check:interactables`).

---

## 6. Decisões fechadas nesta spec

1. **Dono do catálogo modular:** Os registries de fustes, bases, braços, 19 cabeçotes de iluminação, postes especiais (bandeira, CCTV, semáforo, telecom, solar, catenária ferroviária, alta densidade), pórticos e torres de transmissão 69–500 kV moram em `game-urban` (dados puros) e `game-urban-three` (desenho instanciado + `DestructibleSpec` visual), evitando criar pacotes L3 extras que exigiriam mudar regras de nomes no `.dependency-cruiser.cjs`.
2. **Matemática e tubo únicos de cabo (`MaterialTension`):** A matemática pura de catenária/estiramento/ruptura (`solveSpan`, `hangTail`, `polylineLength`, `spanStrength`) converge para `game-shapes` (L1, re-exportada por `game-interactables` sem quebrar callers atuais), e o tubo dinâmico sem alocação (`createHangingCord` / `createSpanCord`) converge para `game-shapes-three` (L4 compartilhado), eliminando duplicação entre `game-interactables-three` e `game-urban-three`.
3. **Desacoplamento de destruição em `game-urban-three`:** `game-urban-three` não importa `game-destruction-three` (regra `no-domain-adapter-to-adapter`). Em vez disso, define/consome contratos estruturais em `game-contracts` (como já faz em `underground.ts` com `LeakWorld.destruction`), enquanto `game-kit-scene` (L5) conecta o mundo real (`KitWorld`) na cena do jogo.
4. **Concorrência com Bloco 1 (`butterflyray`):** Toda a fundação de contratos, solver de cabos em `game-shapes*`, catálogo/corredores/grafo de energia em `game-urban*` e testes de `urban-test-area` executam **sem editar nenhum arquivo de `game-destruction*` ou `game-interactables-household`**. As extensões em `game-destruction*` (`StructureRole = 'truss'`) e a validação integrada com `service_entrance`/`service_mast` ficam explicitamente na **Fase 3**, condicionadas ao merge do Bloco 1.
