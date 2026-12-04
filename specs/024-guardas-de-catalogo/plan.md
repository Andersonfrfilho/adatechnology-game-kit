# 024 — Plano

## Desenho comum

```
houseCatalogueCases()  (G0, game-floorplan-three: a lista que a casa completa e as guardas usam)
   ├─ household: HOUSEHOLD_TYPES (55), montados como a casa monta (adaptador de game-floorplan-interactables)
   ├─ furniture: defaultFurnitureCatalog() (≈124 tipos), por furnitureSpec e, se o tipo está em TYPE_MAP, também pelo interativo (§17: os dois caminhos)
   ├─ goods: GOODS_HOUSE_POOLS (achados da casa) e, onde a guarda pedir, GOODS_ITEMS (331)
   └─ yard: o que a seção de quintal da casa completa põe (plantas do game-vegetation-species, peças de quintal)
        │
        ▼
guarda (it.each por caso, um teste por item)  ──REPORT=1──▶  relatório: item, predicado, número medido
        │
        ▼
ledger JSON por guarda (tests/fixtures/<guarda>-ledger.json, { id: contagem })  ── checkCatalogueLedger (tools/golden, generaliza checkZFightingLedger)
   piorar falha · item novo com > 0 falha · melhorar falha até UPDATE_<GUARDA>=1 baixar · id velho falha · o comando nunca sobe número nem acrescenta id
```

- **Por que `houseCatalogueCases` sai do exemplo e vai para `game-floorplan-three`:** hoje `houseCatalogue()` mora em
  `examples/interactables-test-area/src/house-complete-layout.ts`, fora do workspace e sem testes unitários. A guarda precisa da mesma lista que a sala
  mostra; com a função no SDK, o exemplo passa a importá-la (§17: um caminho só) e um tipo novo do catálogo entra nas guardas e na sala ao mesmo tempo.
  `game-floorplan-three` já depende de `game-interactables-household`, `game-floorplan-interactables`, `game-kit-defaults`, `game-destruction-three` e
  `game-vegetation-species`, e já hospeda `broken-catalogue*.test.ts`.
- **Por que um ledger genérico:** `checkZFightingLedger` (`tools/golden/src/z-fighting-ledger.ts`) já tem a semântica pedida (só diminui, id velho falha,
  atualização só para baixo). Generalizar com o nome da variável de atualização como parâmetro evita onze cópias. `KNOWN`/`UNSETTLED_DEBT` dentro dos
  testes continuam onde estão; as guardas novas usam o ledger JSON.
- **Um teste por item:** `it.each(cases)` com `yield-between-tests.ts` (já no `setupFiles`) e `await setImmediate` entre passos longos. Nenhum `it` único
  com o catálogo inteiro (o padrão da matriz de crateras, 900 s num `it`, não se repete aqui). Cada guarda nova entra em
  `test-support/test-durations.json` para o `WeightedSequencer`.
- **Prova de que a guarda pega:** (1) os itens do dono da coluna "Pega do dono" estão no relatório da T0 — se um não estiver, a guarda está errada ou o
  defeito é de outra classe, e isso vai para `evidence.md`; (2) uma mutação dirigida por guarda (abaixo) faz o teste falhar e é desfeita no mesmo PR
  (registrada em `evidence.md` com a saída).

## Guardas (em ordem de itens achados por esforço)

Custos são estimativas a partir dos testes vizinhos (`broken-catalogue.test.ts` ≈ 8 s para ≈ 124 tipos; `hollow-catalogue` ≈ 2 s;
`broken-catalogue-settles` ≈ 52 s); a T0 de cada guarda mede e grava o número em `evidence.md`.

### G0 — Enumerador do catálogo da casa
- **Reaproveita:** `houseCatalogue`, `houseCatalogueIds`, `planFurnitureTypes`, `PLAN_FURNITURE_WITHOUT_PIECE`, `SECTIONS` de `house-tables-data.ts`;
  `checkZFightingLedger`.
- **Mora:** `game-floorplan-three/src/catalogue/house-catalogue.ts` (exportado) + `tools/golden/src/catalogue-ledger.ts`.
- **Predicado:** a lista do SDK é igual à da sala (teste: `houseCatalogueIds()` do exemplo == o do SDK, até o exemplo importar o do SDK).
- **Prova:** tirar um tipo de `HOUSEHOLD_TYPES` num teste faz a contagem cair; o teste da sala (`HOUSE_COMPLETE_MISSING_LOG`) continua valendo.
- **Custo:** < 1 s. **Não cobre:** peças de outras áreas da sala (armas, frota, multidão); entram quando uma guarda pedir.

### G1 — Origem, catálogo de outro domínio e desenho clonado (classe 6)
- **Reaproveita:** `rules.json` (domínios, donos, palavras), `kit_owner`, `audit.mjs --json`, `assembly.json` (`sameObject`), os locales do catálogo
  residencial (nome traduzido), `docs/pecas-fora-do-sdk.md` ("peças que o audit não vê": carro da garagem, moto, bicicleta, plantas do lote).
- **Mora:** `tools/kit-audit/catalog.mjs` (regras `catalog-domain` e `catalog-clone`), chamado por `audit.mjs --check`; ledger em
  `tools/kit-audit/catalog-pending.json`. A assinatura do desenho é calculada por um teste de `game-floorplan-three`
  (`tests/catalogue-signatures.test.ts`) que grava `tests/fixtures/catalogue-signatures.json`; o `catalog.mjs` lê o arquivo (o audit não monta three.js).
- **Predicado:** ver spec (domínio dono ≠ domínio do catálogo onde o tipo está; assinaturas iguais; id em dois caminhos; estilo só relatório).
- **Prova:** o relatório tem de listar `car`, `car_small`, `motorcycle`, `bicycle`, as árvores e plantas, `outbuilding`, as quatro piscinas e o grupo
  das 13 mesas de `FURNITURE.table`. Mutação: mapear `crate` para `FURNITURE.table` faz `catalog-clone` falhar.
- **Custo:** audit < 2 s; assinaturas ≈ o tempo de montar o catálogo (≈ 5 s, um teste por tipo).
- **Não cobre:** "deque horrível" (gosto), qualidade do desenho de um tipo que não é clone; tipo cujo id e nome não dizem o domínio (o audit é por
  palavra: o mesmo limite do `audit.mjs`).
- **Noturno:** nada.

### G2 — Interação declarada x montada (classe 1)
- **Reaproveita:** `deriveInteractions` e os tipos `PartSpec`/`ContainerSpec`/`Action` de `game-interactables`; `PLAN_FURNITURE_HAND_PARTS`,
  `PLAN_FURNITURE_SEATS`, `PLAN_FURNITURE_WITHOUT_USE` (`plan-uses.ts`); `wearable` de `game-items-goods/src/contracts.ts`; `actions.mjs` (cada ação com
  animação, §18); o mundo de interativos sem navegador dos testes `game-interactables/tests/interactions.test.ts`.
- **Mora:** `game-floorplan-three/tests/interaction-catalogue.test.ts` (a montagem da casa: planta e interativos pelos dois caminhos) e
  `game-interactables-household/tests/parts-have-actions.test.ts` (só dados: (a), (c), (e) do predicado, sem three.js). Ledger por guarda.
- **Predicado:** (a) a (f) da spec.
- **Prova:** o relatório tem de listar `vanity_table`, `desk`, `cooler`, `mailbox` (pegar as cartas), o item de roupa, `camp_stove`, `fountain`,
  `gourmet_table`, `gourmet_counter`, `sauna`. Mutação: tirar o `label` da porta da geladeira faz (a) falhar.
- **Custo:** dados < 1 s; montagem e execução de cada ação ≈ 10–20 s (≈ 180 casos, um teste por tipo).
- **Não cobre:** se a animação do corpo é boa (§5, print); se o som certo toca; caminho do corpo fora do próprio objeto (parede da sala na frente).
- **Noturno:** o `HouseItemTrial.used` já roda; acrescentar o estado da parte depois da ação.

### G9 — Fogo e fumaça só do `game-vfx` (classe 5)
- **Reaproveita:** `audit.mjs` (palavras e primitivas), `markKitOrigin`, `world.fire` do `game-vfx`, `floating-fire.test.ts`.
- **Mora:** regra `fire-owner` em `tools/kit-audit` (estático, ledger em `allowlist.json` `pending`) + o teste dinâmico em
  `game-floorplan-three/tests/fire-sources.test.ts` (acende cada fonte do G2(e) e procura o nó do `game-vfx`).
- **Prova:** o relatório estático tem de listar `FireEmitter` do `game-destruction-three`, o cone do `hand-tool-use.ts` e o anel do `effects.ts`; o
  dinâmico, `campfire`, `fireplace`, `bbq`, `wood_stove`. Mutação: um `ConeGeometry` laranja num construtor de teste faz a regra falhar.
- **Custo:** < 2 s + ≈ 5 s. **Não cobre:** a aparência do fogo. **Noturno:** print do fogo de cada fonte.

### G7 — Energia do kit no catálogo real (classe 8)
- **Reaproveita:** `KitEnergyLedger`, `fallEnergyOf`, os cenários de `kit-energy.test.ts`, `energy-ruler.ts`, `invariant-log.ts` (mesma mensagem).
- **Mora:** `game-floorplan-three/tests/kit-energy-catalogue.test.ts` (precisa dos tipos reais montados; o teste sintético fica no
  `game-destruction-three`). Ledger `kit-energy-ledger.json` ({ id: overs }).
- **Prova:** o relatório tem de listar `bbq` (`goOverIfBalanced`) e algum destroço com `topple`; mutação: dobrar a velocidade escrita por `topple` faz
  falhar.
- **Custo:** os três cenários × ≈ 180 tipos × 5 tamanhos é caro (o spin leva 372 s); **só o tamanho do catálogo no CI** (≈ 30–60 s, um teste por tipo)
  e os cinco tamanhos na rodada noturna. **Não cobre:** energia vinda do motor (Jolt) e não de uma regra do kit.

### G4 — Nada no ar, ampliado (classe 3)
- **Reaproveita:** `broken-catalogue.test.ts`, `helpers/broken-checks.ts` (`floatingObjects`, `rests`, `REST_GAP`), `onBrokenChecked`,
  `broken_floating`, `solids-catalogue.test.ts`, `hollow-catalogue.test.ts`, `bookcase-shot-sheets.test.ts` (conteúdo).
- **Mora:** `game-floorplan-three/tests/broken-catalogue.test.ts` estendido aos casos do G0 (o interativo pelo caminho da casa) e com o grafo de apoio
  no lugar da heurística de pé; `tests/spawn-grounded.test.ts` (nascer no chão); `game-vegetation-three/tests/rooted.test.ts` (cada espécie).
- **Prova:** relatório com `dining_table_round` (base de pedestal), `outhouse` explodido, `tree_small`, `wall_ac`, `pantry` e `wardrobe` com conteúdo,
  `sink_*` (torneira sobre a base fina), `dog_house`. Mutação: soltar o tampo só quando todas as partes de apoio somem.
- **Custo:** ≈ 8 s hoje → ≈ 25–40 s com interativos e explosão (um teste por tipo × cenário).
- **Não cobre:** apoio que só some no navegador (sala com outros objetos em volta). **Noturno:** `soak-broken.mjs` com os casos do G0.

### G3 — Destruição que responde (classe 4)
- **Reaproveita:** `createDestruction`, `hitPart`, `EXPLOSIVES`/`EXPLOSIONS`, os eventos `fracture`/`hole`/`dent`, `HouseItemTrial.shot/broken`.
- **Mora:** `game-floorplan-three/tests/destruction-responds.test.ts` (montagem da casa).
- **Prova:** relatório com `outhouse`, `well`, `wood_stove`, `camp_stove`, `water_tank`, `fountain`, `gourmet_table`, `gourmet_counter`. Mutação:
  `fracture: 'none'` num material de madeira faz falhar.
- **Custo:** ≈ 15–30 s (três ataques por tipo). **Não cobre:** se a quebra "fica bonita" (lareira): G6 mede o fragmento, o resto é print.

### G8 — Toda parte desenhada é destrutível e presa (classe 2)
- **Reaproveita:** `shownBoxes`, `userData.solids` (spec 019), contrato de destruição das partes, `solids-catalogue.test.ts`.
- **Mora:** `game-floorplan-three/tests/drawn-parts-catalogue.test.ts`.
- **Prova:** relatório com `floor_mirror` (moldura sem parte, vidro que volta), `picture_small`, `picture_large`, `vanity_table`. Mutação: uma malha
  extra sem parte num tipo de teste.
- **Custo:** ≈ 5–10 s. **Não cobre:** malha que é parte certa mas desenhada de novo por outro sistema fora da destruição (o G8 olha a árvore do objeto).

### G6 — Fragmento compatível com o material (classe 4)
- **Reaproveita:** `planFragments`, `materials.json` (`fracture`, `splitForm`, `fragmentSize`), `isBig`, `GROUND_PIECE_MAX_SIDE`, a matriz de
  `crater-debris.test.ts` (o jeito de medir), `cloth-tear-decal` e testes `*fragment*` do `game-destruction-three`.
- **Mora:** kernel em `game-destruction/tests/fragment-shape-catalogue.test.ts` (39 materiais × tiro/explosão, puro); por tipo em
  `game-floorplan-three/tests/fragments-catalogue.test.ts`.
- **Prova:** relatório com `bbq` (polígono grande com furo pequeno), `hamper` (retângulos), `rug` (despedaça), `camp_table` (faixa cinza),
  `fireplace`. Mutação: `fabric` com `fracture: 'shatter'`.
- **Custo:** kernel < 3 s; por tipo ≈ 15–30 s. **Não cobre:** cor e textura do fragmento (só a forma e o tamanho).

### G5 — Marcas só em superfície que fica (classe 3)
- **Reaproveita:** `addDecal`/`clearDecals` (`visual.ts`), `addScorch` (`game-vfx/src/marks.ts`), `workshop.decals`, `floating-fire.test.ts`.
- **Mora:** `game-destruction-three/tests/marks-follow-piece.test.ts` (núcleo, com peças sintéticas) e
  `game-floorplan-three/tests/marks-catalogue.test.ts` (por tipo, depois do G3/G4).
- **Prova:** relatório com `bookcase` (queimada), `dining_table` (explosão de granada), o poste (`game-urban`, caso extra). Mutação: apagar a chamada
  que leva a marca junto.
- **Custo:** ≈ 15–30 s. **Não cobre:** se a marca parece furo (o poste "círculos chapados"): print.

### G10 — Forma: volume interno, frente, caixa lisa (classe 7)
- **Reaproveita:** `userData.solids`, `basins`/`bowls`/`tanks` do `ObjectSpec`, `PLAN_FURNITURE_SEATS` (frente +z).
- **Mora:** `game-floorplan-three/tests/shape-catalogue.test.ts`.
- **Prova:** relatório com `soaking_tub`, `pool*`, `water_tank`, `slide`, `crate`. Mutação: fundo da banheira na altura da borda.
- **Custo:** < 5 s. **Não cobre:** "piscina totalmente errada" além da profundidade (desenho), "deque horrível".

### G11 — Espelho
- **Reaproveita:** `MirrorSpec`, `createMirrors` (`game-interactables-three`), `game-floorplan-three/src/mirrors.ts`.
- **Mora:** `game-floorplan-three/tests/mirrors-catalogue.test.ts` (CI) + `examples/test-room/mirror-test.mjs` na rodada noturna.
- **Prova:** relatório com `floor_mirror`, `mirror`, `vanity_table`. **Custo:** < 2 s CI. **Noturno:** pixels do espelho com e sem objeto na frente.

### P1 — Aquecimento de shader por área (log a)
- **Reaproveita:** o `shader_warmup` que a sala já faz (`reason: first`), `browser-checks.mjs`, `perf-gate.mjs`.
- **Mora:** `game-test-room/tests/warmup-on-module.test.ts` (contrato genérico: aquece a cada módulo, sem saber o que o módulo é: cabe no §4).
- **Prova:** o log (3) já reprova (um só `shader_warmup` e cinco quadros > 700 ms depois). Mutação: tirar o aquecimento do `loadModule`.
- **Custo:** < 1 s. **Não cobre:** programa compilado por troca de luz em tempo de jogo. **Noturno:** quadro > 100 ms nos 20 s da abertura.

### P2 — Fratura de explosão grande com orçamento (log b)
- **Reaproveita:** o mundo de destruição sem GPU dos testes do `game-destruction-three`, `EXPLOSIVES` (Carl Gustaf), o coordenador de workers (§14) se a
  fratura for para fora do quadro, `steps-to-sleep.json` (determinismo).
- **Mora:** `game-destruction-three/tests/blast-budget.test.ts`.
- **Predicado:** unidades de trabalho por passo ≤ orçamento; resultado final igual ao sem orçamento.
- **Prova:** hoje deve falhar (tudo fratura no mesmo passo); a guarda entra com a medida como dívida.
- **Custo:** ≈ 10 s. **Não cobre:** o custo de desenhar os fragmentos. **Noturno:** pico ≤ 16,7 ms (régua de 60 fps).

## Respostas do dono (2026-12-04)

1. **Tamanhos ficam.** As piscinas, TVs e guarda-roupas são variações de tamanho do mesmo objeto. A G1 só acusa cópia quando desenho **e** tamanho são iguais.
2. **Saem do catálogo.** Carro, carro pequeno, moto e bicicleta saem do catálogo de móveis e da sala da casa; veículo fica só na área de veículos (frota). A edícula sai do catálogo e existe só como cômodo da planta. A G1 acusa qualquer tipo de outro domínio no catálogo de móveis.
3. **Corrigido pelo dono (2026-12-04).** Itens podem ter partes, materiais e medidas parecidos. O defeito é outro: **um item chamando o construtor de outro item**. A "mesa externa" desenha a mesa genérica, e o mesmo objeto aparece repetido na sala com outro nome. A G1 acusa o tipo cujo desenho é produzido pelo construtor de outro tipo, seja por alias ou reaproveitamento. Também acusa o mesmo objeto posto mais de uma vez na sala sem motivo. Variação de tamanho declarada dentro de um tipo continua valendo.
4. **Decidido pela sessão.** A G1 gera um relatório de estilo por categoria (materiais e paleta), mas não reprova. O conjunto gourmet é corrigido para o estilo da casa como item do checklist.
5. **Decidido pela sessão.** Banheira: interior com profundidade ≥ 50 % da altura externa. Piscina: profundidade igual à declarada (± 5 cm). Caixa d'água e recipientes: volume interno ≥ 60 % da caixa externa. Valores provisórios; o relatório mostra a lista antes de a guarda ser ligada.
6. **Sim.** No CI, orçamento por unidades de trabalho (fragmentos e partes por passo); o tempo de 16,7 ms só na rodada noturna (§9).
7. **P1 primeiro.** A travada de abertura da sala (aquecer cada área antes de desenhar) vem antes das outras guardas; depois a ordem G0 → G1 → G2 → G9 → G7 → …

## Perguntas ao dono

1. **(bloqueia G1)** As quatro piscinas (`pool`, `pool_small`, `pool_medium`, `pool_large`), as três TVs e os três guarda-roupas são variações de
   tamanho legítimas do mesmo objeto (um tipo com tamanho por opção) ou duplicata a tirar da sala?
2. **(bloqueia G1)** Carro, carro pequeno, moto e bicicleta saem do catálogo de móveis (a casa pede à frota) ou ficam como tipo que delega ao
   `game-vehicles-fleet`? E a edícula: sai do catálogo (é cômodo da planta) ou vira tipo que pede a construção ao `game-floorplan`?
3. "Mesa com o mesmo desenho": o critério de clone pode ser "mesma assinatura de partes, materiais e proporções" (mesas que só mudam de tamanho contam
   como clone)? Ou só quando o tamanho também é igual?
4. Estilo destoante (gourmet): quer um relatório de estilo por categoria (materiais e paleta) para decidir, ou é ajuste de um caso só?
5. Profundidade mínima de recipiente: banheira ≥ 50 % da altura externa e piscina pela profundidade declarada servem?
6. O orçamento por quadro da fratura (P2): é por unidades de trabalho (fragmentos e partes por passo) no CI e tempo só na rodada noturna, como proposto?
7. Ordem de execução: começar pelas guardas que mais acham (G0, G1, G2, G9, G7) e deixar P1/P2 para depois, ou P1 antes por ser a travada que se vê ao
   abrir a sala?
