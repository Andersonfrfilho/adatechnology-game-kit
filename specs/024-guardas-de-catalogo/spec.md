# 024 — Guardas de catálogo: cada classe de defeito achada no catálogo inteiro, não item por item

**Dono:** Anderson · **Aberta em:** 2026-12-04 · **Regras:** CLAUDE.md §1 (SDK primeiro), §4 (contrato genérico), §6 (21 critérios), §9 (GPU fora do CI),
§12 (objetos quebrados), §13 (dívida que só diminui), §15 (quadro), §16 (causa raiz), §17 (uma montagem por objeto), §18 (toda ação tem animação)

## Problema

O dono abriu a sala de teste com `?area=house_complete` (todos os ids que uma casa do kit pode ter: os 55 tipos de `game-interactables-household`, os
tipos do catálogo residencial que `furnitureSpec` desenha e os achados de `GOODS_HOUSE_POOLS`) e achou **43 defeitos** à mão
(`docs/checklist-ajustes.md` §8, PR #774), além dos da mesma classe que já tinham aparecido (§3: estante queimada, mesa com marca de explosão no ar;
§5: poste com a luminária no ar, despensa e guarda-roupa com itens flutuando). Pedido literal:

> "vamos precisar add testes para identificar todos os itens que tiverem esses problemas apontados para não ficar precisando ir de item em item verificar"

**Por que o CI não pegou.** As guardas de catálogo que existem cobrem uma fatia do catálogo ou um caminho de montagem só:

- `broken-catalogue*.test.ts` (`game-floorplan-three`) roda só os tipos do **catálogo residencial** por `furnitureSpec`, e só quebra o que a heurística
  chama de "pé" (parte no chão mais alta que larga). A base de pedestal de uma mesa redonda é mais larga que alta: nunca é quebrada no teste
  (hipótese a confirmar na T0 para `dining_table_round`). Os 55 tipos do `game-interactables-household` (banheiro externo, poço, fogareiro, churrasqueira)
  não passam por ele, e explosão não entra em nenhum.
- `kit-energy.test.ts` (`game-destruction-three`, spec 021) mede as regras do kit em **móveis sintéticos** (`FURNITURE` do próprio teste), não no
  catálogo: a churrasqueira (`bbq_136`, `goOverIfBalanced` deu 0,26 J contra 0,0002 J de queda) e o `topple` num destroço (0,068 J contra 0,059 J)
  só apareceram no log da sala.
- `kit-audit` (`audit.mjs`, `scene.mjs`, `assembly.mjs`, `actions.mjs`) acha peça desenhada fora do dono **pela palavra perto da primitiva** e caminho de
  montagem a mais, mas não confere se um tipo do catálogo de móveis é, na verdade, um veículo, uma planta ou um cômodo, nem se dois tipos têm o mesmo
  desenho. Levantamento leve feito para esta spec (`type-table.ts` e `extra-types.ts`): **13 tipos de mesa saem do mesmo `FURNITURE.table`** (mesa
  externa, mesa e bancada gourmet, escrivaninha e mesas de escritório incluídas), 9 de `FURNITURE.cabinet`, `shower` e `shower_large` saem de
  `FURNITURE.box`; o catálogo residencial tem `car`, `car_small`, `motorcycle`, `bicycle`, `tree_small`, `tree_large`, `palm_tree`, `fruit_tree`,
  `shrub`, `plant_*`, `outbuilding` (edícula) e quatro piscinas (`pool`, `pool_small`, `pool_medium`, `pool_large`).
- O roteiro da casa completa (`examples/interactables-test-area/test.mjs`, `HouseItemTrial`: `looked`, `used`, `picked`, `shot`, `broken`) já percorre
  todos os ids, mas é navegador (§9): roda só na rodada noturna e não mede o que o dono viu (se o que estava em cima caiu, se o espelho reflete, se o
  fragmento tem o tamanho do material).
- Nada confere que **toda parte móvel tem ação**: `deriveInteractions` (`game-interactables/src/world.ts`) só dá `toggle_part` a uma parte com `label`
  que nenhum aparelho, interruptor, luminária, boca ou registro reivindicou; parte com `motion` e sem `label` fica muda, e o teste do pacote
  (`checkRefs`) só confere que as referências resolvem. Vestir não é `Action` (é o `wearable` de `game-items-goods`).
- Marca de explosão e de queimado só é apagada quando um tijolo ou bloco de concreto sai (`clearDecals` no `renderer.ts`); nenhuma regra apaga ou leva
  a marca quando a peça que a recebeu cai ou some. O fogo das partes que queimam usa um `FireEmitter` privado do `game-destruction-three`, e há chama
  desenhada à mão no `game-test-room` (`hand-tool-use.ts`, cone) e no `game-interactables-three` (anel do gás), fora do `game-vfx`.
- O espelho tem contrato (`MirrorSpec`, `createMirrors`), mas só as portas de armário o declaram; o espelho de chão e o da penteadeira do catálogo
  residencial são `material: 'glass'` sem `MirrorSpec`. Não existe lógica de vidro que "volta": o vidro que reaparece é desenho de um caminho que a
  destruição não conhece (hipótese da T0 do G8).
- §17: 63 tipos têm **dois construtores** (`tools/kit-audit/assembly.json`, `sameObject.pending`): a casa troca o móvel da planta pelo interativo
  (`TYPE_MAP`), mas `furnitureSpec`, que a casa completa usa (`furniture_<tipo>`), desenha o construtor da planta. Parte dos defeitos de interação
  (penteadeira, escrivaninha, que estão em `PLAN_FURNITURE_HAND_PARTS` e mesmo assim não abrem na sala) é esse caminho a mais.

## O que muda

Uma **guarda por classe de defeito**, cada uma:

1. roda no CI, sem GPU, sobre o **catálogo inteiro**, enumerado pelas listas do próprio SDK (`HOUSEHOLD_TYPES`, `defaultFurnitureCatalog()`,
   `GOODS_HOUSE_POOLS`/`ITEM_CATALOG`, as peças que a sala põe por área), nunca por uma lista escrita à mão;
2. roda **pela montagem do SDK** (§17): onde um tipo ainda tem dois caminhos (`assembly.json`), a guarda roda nos dois e reporta os dois;
3. nasce em **modo relatório** (`REPORT=1`): imprime todos os itens que falham, com o predicado e o número medido. Essa lista é o backlog real e entra
   na guarda como **dívida que só diminui** (ledger JSON por guarda, como `z-fighting-ledger.json` do §13): piorar falha, item novo entra com zero,
   melhorar falha até baixar a conta com `UPDATE_<GUARDA>=1`, que nunca acrescenta item;
4. prova que pega: os itens que o dono viu estão no relatório (ou a guarda está errada) e uma mutação dirigida faz a guarda falhar;
5. é **um teste por item** (`it.each` sobre os ids), para nenhum teste passar de 60 s síncrono (o worker do vitest cai com o RPC preso; ver
   `broken-catalogue-spin.test.ts`), com o orçamento de CI medido na T0 de cada guarda.

As guardas moram no **pacote dono** do que elas conferem (§4): nunca em `game-test-room` nem em `game-contracts` com código específico. O que é transversal
(origem, duplicata, catálogo de outro domínio) mora em `tools/kit-audit`, que já roda no CI.

## Padrão do item (contrato de todo item da casa e do quintal)

Pedido do dono em 2026-12-04: muitos itens da casa falharam nas mesmas coisas, então o padrão vale para todos e as guardas conferem o catálogo inteiro. Todo tipo do catálogo da casa e do quintal cumpre:

1. **Vem do SDK dono** e não está repetido: veículo, planta e cômodo não entram no catálogo de móveis. Nenhum tipo chama o construtor de outro tipo para se desenhar, e a sala não põe o mesmo objeto mais de uma vez com outro nome (G1).
2. **Toda parte que mexe tem ação** (U/E): gaveta, porta, tampa, registro. A ação muda o estado de verdade; o conteúdo se pega; roupa se veste; fonte de fogo acende. O caminho até a ação não atravessa nada (G2).
3. **Responde a tiro, golpe e explosão** conforme o material, com fragmento do tamanho e da forma do material. Tecido rasga, não se despedaça. Vidro e espelho quebram e continuam quebrados, e a moldura recebe dano (G3, G6, G8).
4. **Nada fica no ar:** quebrado o apoio, o que está em cima cai; marca de explosão ou queimado vai só em superfície que fica e sai junto com a peça; nada nasce flutuando (G4, G5).
5. **Fogo e fumaça só do `game-vfx`** (G9).
6. **Física não cria energia** em nenhuma regra do kit (G7).
7. **Forma certa:** recipiente tem interior, a frente aponta para o lado certo, caixa tem detalhe, espelho é declarado como espelho (G10, G11).

Item novo só entra no catálogo cumprindo os 7 pontos. O item antigo que falha fica na dívida, que só diminui.

## As guardas

A numeração é por classe; a **ordem de execução** é por itens achados por esforço: G0 → G1 → G2 → G9 → G7 → G4 → G3 → G8 → G6 → G5 → G10 → G11 → P1 → P2
(detalhe e custo no `plan.md`, fases no `tasks.md`). G0 é a base comum das outras.

| # | Guarda | Classe do pedido | Pega do dono (§8) | Onde mora |
|---|---|---|---|---|
| G0 | Enumerador do catálogo da casa | todas | — | `game-kit-defaults` (`houseCatalogueCases()`) |
| G1 | Origem, catálogo de outro domínio e desenho clonado | 6 | carro, carro pequeno, moto, bicicleta, árvores e plantas, edícula, piscina repetida, mesas clonadas, gourmet destoante | `tools/kit-audit` (regra `catalog-domain` e `catalog-clone`) |
| G2 | Interação declarada x montada | 1 | penteadeira, escrivaninha, caixa térmica, caixa de correio, roupas, fogareiro, fonte, mesa/bancada gourmet, sauna | `game-floorplan-three` (planta) e `game-interactables-household` (interativos) |
| G3 | Destruição que responde | 4 | banheiro externo, poço, fogão a lenha, fogareiro, lareira, caixa d'água, fonte, mesa/bancada gourmet | `game-interactables-household` e `game-floorplan-three` |
| G4 | Nada no ar (§12) ampliado | 3 | mesa redonda, banheiro externo explodido, árvore pequena, ar-condicionado, poste, despensa, guarda-roupa, pia | `game-floorplan-three`, `game-interactables-household`, `game-vegetation-three` |
| G5 | Marca de explosão e de queimado só em superfície que fica | 3 | estante queimada, mesa com marca no ar, poste | `game-destruction-three` (`game-vfx-three` para a marca de chão) |
| G6 | Fragmento compatível com o material | 4 | churrasqueira (polígono grande com furo pequeno), cesto (retângulos), tapete (tecido despedaçado), mesa de camping (faixa cinza), lareira | `game-destruction` (kernel) e `game-destruction-three` |
| G7 | Energia do kit no catálogo real | 8 | churrasqueira (`goOverIfBalanced`), destroço (`topple`) | `game-destruction-three` (com os casos do G0) |
| G8 | Toda parte desenhada é parte destrutível e presa | 2 | espelho de chão (vidro volta, moldura intacta), quadros (voltam e se separam da madeira), espelho da penteadeira | `game-destruction-three` + pacotes donos |
| G9 | Fogo e fumaça só do `game-vfx` | 5 | fogueira, lareira, churrasqueira | `tools/kit-audit` (regra `fire-owner`) + dono de cada fonte |
| G10 | Recipiente tem volume, peça virada certa, caixa com detalhe | 7 | banheira, piscina, caixa d'água, escorregador, caixote | `game-floorplan-three` e `game-interactables-household` |
| G11 | Espelho reflete | 2 | todos os espelhos | dono do espelho + **rodada noturna** (o reflexo só a GPU vê) |
| P1 | Aquecimento de shader a cada área carregada | log (a) | quadros de 0,7 a 1,9 s em `room.render` na abertura | `game-test-room` (contrato) + `perf-gate` noturno |
| P2 | Fratura de explosão grande com orçamento por quadro | log (b) | Carl Gustaf: 300 a 510 ms em `room.simulate` | `game-destruction-three` (CI por unidades de trabalho) + `perf-gate` noturno |

As classes do pedido que **não** viram guarda de CI estão em "Fora do CI".

## Predicados (o que cada guarda mede)

Os números de corte são propostas; a T0 de cada guarda mede o catálogo e o dono confirma os que estão marcados em "Perguntas ao dono".

- **G1 — domínio.** Para cada tipo de catálogo de móveis/interativos, `kit_owner` pelo id e pelo nome traduzido (`rules.json`): tipo cujo domínio dono é
  `vehicles`, `plants` ou `structure` (cômodo, edícula, sauna como construção) e que é desenhado por construtor de outro pacote falha. Correção: o tipo
  delega ao dono (`game-vehicles-fleet`, `game-vegetation-species`) ou sai do catálogo de móveis. **Clone:** assinatura do desenho de cada tipo =
  multiconjunto de (forma, material, posição e tamanho normalizados pela caixa do objeto, quantizados a 5 %) das partes que `furnitureSpec`/`build`
  devolve; dois tipos com a mesma assinatura são clone. Ids repetidos: um mesmo id pelos dois caminhos (`sameObject`) ou duas vezes na lista da área.
  **Estilo destoante** (gourmet): distância do conjunto de materiais e da paleta do tipo à mediana da categoria (`category` do catálogo residencial);
  só relatório, quem decide é o dono.
- **G2 — interação.** Para cada tipo montado pela montagem do SDK: (a) toda `PartSpec` com `motion` (`hinge`, `slide`, `scale`, `rocker`, `knob`) é alvo
  de alguma interação (derivada ou explícita) que a mira oferece, e todo móvel da planta que desenha gaveta/porta/tampa (`DRAWER_CASES`, `CASES`,
  `PLAN_FURNITURE_HAND_PARTS`) registra o alvo na montagem que a sala usa; (b) executar cada ação oferecida, sem navegador, muda o estado de alguma parte (ângulo ou curso > 0, item retirado,
  `lit`/`on` trocou) — a caixa térmica que "vai para frente e nada acontece" falha aqui; (c) todo contêiner com conteúdo (`contents`, achados) oferece
  pegar cada item; (d) item de tipo vestível (`kind` roupa em `game-items-goods`) oferece vestir/trocar; (e) toda fonte de fogo (material ou `use`
  `ignite`) oferece acender e, acesa, liga o fogo do G9; (f) o caminho do corpo da posição de saída (`exit`) até o assento (`pos`) não cruza nenhum
  sólido do próprio objeto que a ação não abriu antes (sauna). Tipos sem uso continuam em `PLAN_FURNITURE_WITHOUT_USE` (lista que só diminui).
- **G3 — destruição que responde.** Para cada tipo destrutível × {tiro 9 mm no centro de cada face exposta, golpe de 4000 J, explosão de granada
  (`EXPLOSIVES` do `game-weapons`) a 1 m}: alguma parte perdeu `hp` ou saiu evento `fracture`/`hole`/`dent`, conforme o material (metal pode só amassar,
  nunca "nada"); com explosão perto, material inflamável (`burns`) acende. Tipo sem parte destrutível ou com material ausente falha.
- **G4 — nada no ar.** (a) **Ao nascer:** a caixa desenhada de todo tipo de chão começa a ≤ 1 cm do chão; tipo de parede/teto declara o suporte
  (`mount`) e a sala lhe dá parede (ar-condicionado); a árvore nasce com a raiz no chão. (b) **Depois de quebrar o apoio:** para cada tipo, quebrar
  cada parte que segura outra (grafo de apoio das partes e juntas, não a heurística de "pé": pedestal, base, perna, parede, prateleira) e também por
  explosão; depois de 5 s nada parado fica sem apoio (`floatingObjects` do `broken-checks`) e nenhum destroço nem item de dentro (conteúdo da despensa,
  do guarda-roupa) fica a mais de `REST_GAP` de algo desenhado. Reaproveita `broken-catalogue.test.ts` e estende o catálogo aos interativos.
- **G5 — marcas.** Depois de cada tiro, explosão e fogo no G3/G4: toda marca (furo, queimado, mancha de explosão, círculo de fogo no chão) está a
  ≤ 2 mm de um triângulo desenhado de uma parte que **ainda está lá** ou é filha da peça que a recebeu e se move/some com ela; nenhuma marca projetada
  na caixa do objeto (painéis no contorno); marca de chão só no terreno ou no piso. Marca chapada de raio fixo sem relação com o material falha
  (ver G6).
- **G6 — fragmento.** Para cada material do `materials.json` × {tiro, explosão}: o maior fragmento cabe no limite do material (ordem de grandeza do
  `GROUND_PIECE_MAX_SIDE` da matriz de crateras, por material: lasca de madeira, caco de vidro, torrão de concreto); a razão área do furo / área da face
  removida não cai abaixo do corte (o "polígono grande com furo pequeno"); a forma não é caixa reta quando o estilo do material é `splinter`/`shatter`
  (contar fragmentos com 8 vértices e faces ortogonais); `fabric`, `foam`, `leather`, `rubber` rasgam ou furam (`tear`), nunca despedaçam; a marca de
  tiro tem área ≤ k vezes a do calibre (a "faixa cinza"). Matriz pura no kernel, mais um teste por tipo do catálogo para os materiais que cada um usa.
- **G7 — energia.** Os cenários do `kit-energy.test.ts` rodam sobre **cada tipo real** do G0 (não sobre os móveis sintéticos), e também a explosão do G3:
  `KitEnergyLedger.overs()` vazio para toda regra (`goOverIfBalanced`, `topple`, `checkUndermined`, `loosenIfFootless`, `frameRelease`, `plasticLean`).
- **G8 — parte desenhada é parte destrutível e presa.** Para cada tipo: toda malha desenhada (fora decalque e efeito) pertence a uma parte do contrato de
  destruição; duas partes que se tocam (caixas a ≤ 2 mm) têm junta entre si ou uma apoia a outra; parte de vidro quebrada não volta a ser desenhada
  em nenhum passo seguinte (mesmo depois de evento de atualização, recarga de malha ou LOD); moldura e vidro do espelho e do quadro são partes
  diferentes, com material próprio, e a moldura recebe dano.
- **G9 — fogo.** Estático: nenhum construtor fora do `game-vfx`/`game-vfx-three` desenha chama ou fumaça nem tem emissor de fogo próprio
  (hoje: `FireEmitter` do `game-destruction-three`, cone do `hand-tool-use.ts`, anel e partículas próprias do `effects.ts` do `game-interactables-three`) (cone ou plano emissivo laranja, nome
  `flame`/`fire`/`smoke`/`fogo`); dinâmico: para toda fonte de fogo do G2(e), acesa, a árvore do objeto tem o nó do fogo com a marca de origem do
  `game-vfx` (`markKitOrigin`) e o material da fonte foi passado ao fogo.
- **G10 — forma.** (a) Recipiente (`category` banheira, piscina, caixa d'água, tanque, pia; ou `use` encher/derramar): o raio vertical no centro, de cima,
  bate no fundo interno a uma profundidade ≥ 50 % da altura externa (piscina ≥ profundidade declarada), e o volume interno medido ≥ volume declarado do
  líquido; (b) peça com frente (`front` +z do catálogo: assento, gaveta, tela, saída do escorregador) tem a feição no lado +z; (c) caixa lisa: tipo cuja
  geometria é uma caixa só com um material e ≤ 12 triângulos é relatado (caixote).
- **G11 — espelho.** CI: todo tipo de categoria `mirror`/`picture` com espelho, e toda parte cujo id ou nome traduzido diz espelho, declara `MirrorSpec`
  na montagem e, montado, tem o nó do `createMirrors` (refletor ou mapa de ambiente do dono), nunca um vidro comum; o reflexo de verdade (a cena aparece
  no espelho) é **rodada noturna**: print e comparação de pixels do espelho com e sem um objeto colorido na frente.
- **P1 — shader.** O log de 2026-12-04 (`test-room-log (3).ndjson`) mostra um único `shader_warmup` (`reason: first`, t = 0,05 s) e os módulos
  carregando depois (armas em 3,2 s, itens em 10 s, clima/veículos/multidão até 14 s), com quadros de 1440, 725, 1544, 1103 e 1944 ms de
  `render.main` entre 12,5 e 14,1 s. CI: contrato do `game-test-room` com renderizador falso — toda `loadModule`/`openArea` que acrescenta material à
  cena dispara aquecimento (`shader_warmup`, `reason: module`) antes do primeiro desenho do módulo, e o conjunto de chaves de programa
  (tipo do material, `defines`, `customProgramCacheKey`, contagem de luzes) da cena depois do módulo está contido no aquecido. Noturno: `perf-gate`
  reprova quadro > 100 ms nos 20 s depois da abertura.
- **P2 — fratura com orçamento.** Log (4): picos de 250 a 330 ms de `room.simulate` em 726 s, 920 s e 977 s, com `room.structural-events` até 96 ms.
  CI, sem relógio: explosão do Carl Gustaf no meio de N tipos do G0 com o mundo de destruição e o renderer sem GPU; por passo, as **unidades de
  trabalho** (partes fraturadas, fragmentos criados, eventos estruturais) ficam ≤ orçamento; o total de fragmentos, a massa e o conjunto de partes
  quebradas no fim são **iguais** ao da mesma explosão sem orçamento (mesma semente): espalhar não perde pedaço. Tempo (≤ 16,7 ms no pico, régua de
  60 fps do dono) fica no `perf-gate` noturno.

## Fora do CI (o que só a GPU vê, §9)

- Reflexo real do espelho (G11), aparência do fogo e da fumaça (G9 só garante a origem), "deque horrível" e "lareira explodida fica horrível"
  (julgamento visual: print da sala no PR, `visual-fix-needs-room-print`), tempo de quadro de P1 e P2.
- A rodada noturna ganha `house-complete-guards.mjs`: abre `?area=house_complete`, roda o `HouseItemTrial` e acrescenta por item: print antes/depois
  da explosão, pixels do espelho, quadro máximo na abertura. Reprova só pelo que é medido; o resto é print para o dono.

## Dívida declarada

- Cada guarda entra com a lista do relatório como dívida; não se corrige item nesta spec. A correção de cada item é uma task/PR à parte que tira o item
  do ledger (e, pelo §17, corrige na montagem do SDK, com print de cada sala onde o objeto aparece).
- G1 não decide estilo: o relatório de estilo destoante é só para o dono.
- Os predicados de corte (profundidade, razão de furo, tamanho de fragmento por material) podem precisar de ajuste depois da T0: ajuste só com o
  relatório na mão e registrado em `evidence.md`, nunca para "fazer passar".

## Perguntas ao dono

Em `plan.md`, seção "Perguntas ao dono" (as que bloqueiam alguma guarda estão marcadas).
