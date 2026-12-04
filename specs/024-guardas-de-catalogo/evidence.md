# 024 — Evidências

## Fase 0 — G0 Base comum (2026-12-04)

### T0.1 🧠 — desenho validado pelo `architect` (opus)

**Veredito: APPROVE WITH CHANGES.** Os fatos da proposta conferem com o código, com uma lacuna (o bundle IIFE). As mudanças pedidas, todas feitas:

1. **Exportar por `./testing`, não pela raiz.** O `tsup` monta um IIFE de `src/index.ts` com `noExternal: [/^@adatechnology\//]`; exportar pela raiz
   embutiria os interativos e os achados no `dist/index.global.js`. `houseCatalogueCases` e o resto saem de `src/testing.ts`.
   `game-interactables-household` e `game-items-goods` entram como `peerDependencies` opcionais (o `game-floorplan-interactables`, que já é dependência,
   declara o household como peer) e `devDependencies`. `residentialItems` é importado direto de `game-floorplan-residential` (dependência que já existe);
   `game-kit-defaults` não, porque arrasta a frota e a multidão.
2. **O caminho se chama pela montagem declarada:** `household-assembly` (a do `tools/kit-audit/assembly.json`, `assembleHouseholdType`), nunca o adaptador
   da casa, que é caminho pendente. Ids: `furniture:<tipo>@plan` e `furniture:<tipo>@household-assembly`.
3. **Vegetação é o mesmo caso de dois caminhos do `TYPE_MAP`.** A fonte se chama `vegetation` (o `VEG_POT` tem tipos de dentro de casa), com um caso por
   espécie; as tabelas `VEG_MAP`/`VEG_PLANTER` saíram de dentro de `installVegetationBridge` para `src/vegetation/house-species.ts`
   (`houseVegetationMaps()`, cópias novas na mesma ordem; a ponte usa a mesma função).
4. **`OTHER_DOMAIN_FURNITURE` falha quando fica velho:** o teste exige que cada categoria declarada ainda exista em `residentialItems`.
5. **Teste por item basta com a API separada:** `catalogueLedgerProblem` (por item, para o `it.each`), `catalogueLedgerGone` (ids velhos) e
   `writeLoweredLedger` (a atualização), usados pelo teste final da guarda; `checkZFightingLedger` mantém as mensagens exatas (nenhum dos 14 testes de
   z-fighting confere o texto, só o próprio teste do `golden-tool`).
6. **O enumerador só lista:** `house-catalogue.ts` não chama `createHousehold`, `hh.build`, `renderer.types[` nem `K.buildItem`
   (`node tools/kit-audit/audit.mjs --check` sai 0, 0 caminhos novos).

**Onde a execução se afastou do desenho, e por quê:** o architect pediu que as espécies entrassem na sala já. A sala não consegue montá-las: o módulo de
vegetação da sala (`game-vegetation-three`, `PLANT_DEFS`) oferece 18 plantas, e das 37 espécies que a casa desenha só 13 estão lá (`potted_fern`,
`mandacaru`, `prickly_pear`, `crown_cactus`, `potted_cactus`, `mango_tree`, `coconut_palm`, `hibiscus_shrub`, `lawn_tuft`, `banana_with_bunch`,
`yellow_ipe`, `boxwood_hedge`, `rose_bush_red`). Faltam 24: `potted_areca`, `potted_snake_plant`, `xique_xique`, `guava_tree`, `lemon_tree`,
`pitanga_bush_tree`, `oak_like`, `avocado_tree`, `jabuticaba_tree`, `generic_round_shrub`, `azalea`, `croton`, `potted_succulents`, `pink_ipe`,
`bougainvillea_vine`, `ivy`, `ixora_hedge`, `rose_bush_pink`, `rose_bush_white`, `marigold`, `periwinkle_pink`, `periwinkle_white`, `daisy`,
`wild_flowers`. Pôr as espécies na sala faria o
cenário `house_complete_catalogue` (rodada noturna) reprovar por 24 ids ausentes, e mudar o `PLANT_DEFS` mexe nos testes da área de vegetação. Então:
as espécies são casos das guardas (`inRoom: false`) e a sala continua pondo as plantas da planta pelo caminho `@plan` (como na `origin/main`). Levar a sala
para as espécies é a correção do item "Árvores, plantas e arbustos locais" do §8.6 (G1), que precisa do módulo de vegetação oferecendo toda espécie.

### O que saiu da sala

Resposta do dono 2 (2026-12-04): `car`, `car_small`, `motorcycle`, `bicycle` (veículos) e `outbuilding` (estrutura) não são casos nem são postos na
`?area=house_complete`; também saem da lista de móveis que a sala de móveis registra (`planFurnitureTypes`). Continuam em `residentialItems` porque as
bibliotecas de planta ainda os põem (`libraries.ts`: bicicleta, edícula; `outbuildings.ts` vira a edícula em construção): tirar de lá muda a geração das
casas e os goldens, e fica para o G1 com o ok do dono. Piscinas, TVs e guarda-roupas de tamanhos diferentes ficam.

### Catálogo (contagem por fonte, `houseCatalogueCases()`)

| Fonte | Caminho | Casos | Na sala |
|---|---|---|---|
| household | `household-assembly` | 55 | 55 |
| furniture | `plan` (um caminho só) | 44 | 44 |
| furniture | `plan` de tipo de planta (`@plan`; a casa desenha a espécie) | 11 | 11 |
| furniture | `plan` de tipo do `TYPE_MAP` (`@plan`) | 62 | 0 |
| furniture | `household-assembly` de tipo do `TYPE_MAP` | 62 | 0 (a sala mostra o interativo, já contado em household) |
| vegetation | `species` | 37 | 0 (ver acima) |
| goods | `goods` | 90 | 90 |
| **Total** | | **361** | **200** |

Antes (origin/main) a sala punha 205 ids: 55 + 60 móveis + 90 achados. Agora 200: saem os 5 tipos de outro domínio; os 11 de planta continuam.
Tipos de planta só por `@plan` na sala: `planter_bed`, `planter_bed_small`, `tree_small`, `tree_large`, `shrub`, `outdoor_pot`, `floor_plant`,
`table_plant`, `garden_bed`, `fruit_tree`, `palm_tree`.

### T0.2 — testes

- `packages/game-floorplan-three/tests/house-catalogue.test.ts` (12 testes, < 10 ms): ids únicos; cada fonte igual à lista do SDK (`HOUSEHOLD_TYPES`,
  `GOODS_HOUSE_POOLS`, tabelas de vegetação, `residentialItems` menos os declarados); os dois caminhos de cada tipo do `TYPE_MAP` e de planta; espécies
  existem no `game-vegetation-species`; os 5 tipos de outro domínio fora e cada categoria declarada ainda existe; tirar um tipo de `HOUSEHOLD_TYPES`
  derruba um caso; **a sala usa a lista do SDK** (o `house-complete-layout.ts` monta `houseCatalogue()` de `houseCatalogueCases()` e nenhum arquivo da
  sala lê `HOUSEHOLD_TYPES`, `defaultFurnitureCatalog`, `residentialItems` ou `TYPE_MAP`). A prova em execução continua sendo o
  `HOUSE_COMPLETE_MISSING_LOG` da sala (rodada noturna, §9).
- `tools/golden/tests/catalogue-ledger.test.ts` (11 testes): piora, item novo com defeito, item novo limpo, melhora sem baixar (nomeia a variável da
  guarda), id velho, `UPDATE_*` só baixa e tira os limpos e os velhos, atualização ainda relata item novo e piora, ledger gravado em ordem, ledger
  ausente = vazio, o veredito por item é igual ao da verificação inteira, e o teste final (ids velhos + gravação).
- Mudança de comportamento: no modo de atualização, `checkZFightingLedger` passa a relatar também a peça que **piorou** (antes só a nova; a piora passava
  calada com `UPDATE_ZFIGHT=1`). As mensagens são as mesmas.

### Revisão (`code-reviewer`, sonnet)

Sem defeito crítico ou alto. Corrigido o que apontou:

- O cenário `house_complete_catalogue` conferia "peça da planta posta em dobro" contra a própria lista da sala (circular): agora reprova todo id que a
  sala pôs e que é de um caso só das guardas (`inRoom: false`, o tipo do `TYPE_MAP` pelo caminho da planta).
- O teste da sala acha a pasta do exemplo por `import.meta.url`, não pelo diretório de onde o vitest roda.
- Id estável: todo móvel da planta é `furniture:<tipo>@plan` (mais `@household-assembly` quando a casa o troca pelo interativo), para o id não mudar no
  ledger quando um tipo ganha ou perde o segundo caminho.
- `Object.hasOwn` no lugar de `in` nas tabelas (chave do protótipo não classifica tipo).

### Camadas (`pnpm check:layers`, job `architecture` do CI)

O CI reprovou a primeira versão: um adaptador (`-three`) não importa conteúdo (`-household`, `-goods`, `-residential`), nem no `test-area/`
(regra `adapter-not-content`: o adaptador recebe o conteúdo por opção e o padrão é ligado pela camada de composição). Mudança:

- `houseCatalogueCases(content)` (`src/test-area/house-catalogue.ts`) recebe as listas (`HouseCatalogueContent`: household, furniture, goods); o
  `TYPE_MAP` (ponte `game-floorplan-interactables`) e as tabelas de vegetação continuam lidos dentro do pacote.
- O padrão do kit é `defaultHouseCatalogueContent()` de `game-kit-defaults` (composição, como o `defaultFurnitureCatalog()`), que passa a depender de
  `game-interactables-household` e `game-items-goods`. As `peerDependencies` novas do `game-floorplan-three` saíram.
- A sala e as guardas passam as duas o `defaultHouseCatalogueContent()`; o teste confere que o padrão é a própria lista do SDK (`toBe`) e que a sala chama
  `houseCatalogueCases(defaultHouseCatalogueContent())` sem ler lista própria. É a opção (a) que o architect evitou ("a sala poderia ter lista própria"):
  o risco fica coberto pelo teste da sala. `pnpm check:layers`: 0 violações.

## T11.1 — P1: aquecer cada módulo e área antes do primeiro desenho

**Diagnóstico (log `test-room-log (3).ndjson`).** Um só `shader_warmup` (`reason: first`, t=0,05 s, sala vazia). Os quadros de 0,7 a 1,9 s estão em
`render.main` (772, 674, 1358, 1053 e 1896 ms, t=12,5 a 14,1 s), logo depois de clima, veículos, multidão e "Móveis e objetos" entrarem na cena: o
`lights-check` só reaquecia quando as luzes mudavam, e conteúdo novo não as muda; os programas eram ligados dentro do primeiro quadro que os desenhava.
Reproduzido na `main` (Chrome com GPU real, `examples/test-room/opening-frames.mjs`): 27 quadros > 100 ms nos 20 s da abertura, o maior com 2283 ms.

**Guarda.** `packages/game-test-room/tests/warmup-on-module.test.ts` (renderizador falso, a sala dona do laço): depois de `loadModule` e de `openArea`, o primeiro
uso do renderizador é `compile`, nunca `render`.

**Mutação.**

| Mutação | Resultado |
|---|---|
| tirar `kit.invalidateWarmUp()` do fim de `loadModuleSteps` (`room.ts`) | os 2 casos reprovam (`expected 1 to be 2`: o aquecimento não roda) |
| tirar `kit.invalidateWarmUp()` do fim de `openAreaSteps` (`room.ts`) | o caso `openArea` reprova (`expected 2 to be 3`); `loadModule` passa |

Desfeitas no mesmo commit.

**Medição na sala (§9, fora do CI; Chrome com GPU real, Intel ARL, carga 3 a 5).** A janela fixa de 20 s do primeiro script só via a tela de
carregamento: aqui a abertura inteira leva ~50 s (23 áreas). O `opening-frames.mjs` agora espera a sala abrir e separa os quadros por fase
(`loading`, `warmup` = "Preparando a imagem…", `open` = 20 s depois de aberta). Main (build de 2026-12-04 14:36) × esta branch, 4 rodadas cada:

| Fase | main: maior quadro | main: soma dos quadros > 100 ms | branch: maior quadro | branch: soma |
|---|---|---|---|---|
| Preparando a imagem | 1683 / 1783 / 1967 / 2100 ms | 5449 / 5700 / 5900 / 6217 ms | 800 / 867 / 883 / 950 ms | 1933 / 2466 / 2633 / 3767 ms |
| Sala aberta (20 s) | 34 ms, nenhum > 100 ms | 0 | 50 ms, nenhum > 100 ms | 0 |

A travada que o dono viu (1,9 s em `render.main` logo depois de o conteúdo entrar) é a da fase de preparar: cai para menos da metade e a
soma para um terço a metade. **Não zerou:** ainda há quadros de 0,8 a 0,95 s na tela "Preparando a imagem…" (programas ligados num passo do
`warmUpAsync`) e o carregamento das áreas tem tarefas de 1,2 a 2,8 s (Veículos, Banco de provas, armas), ambos atrás da tela de carregamento. Ficam
como próximo passo da P1.
