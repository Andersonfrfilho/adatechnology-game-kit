# 029 — Tarefas (telhado único)

Aceite de toda task:
- `pnpm --filter <pacote> build && pnpm --filter <pacote> typecheck && pnpm --filter <pacote> test` verdes nos pacotes tocados;
- `pnpm lint` sem erro novo; nenhum `test.skip`/`.only`, limite afrouxado ou golden regravado fora da rodada da task;
- commit isolado por task; medições e a lista de testes regravados em `specs/029-telhado-unico/evidence.md`;
- task que mexe em membro, apoio ou parede: revisão do agente `engenheiro-estrutural` antes do PR (§11);
- task que mexe em geometria desenhada: agente `revisor-z-fighting` antes do PR (§13);
- PR com causa raiz por item e teste que reprova no código antigo (§16). Push com a máquina carregada: `--no-verify` e o CI testa.

---

## Fase 0 — `main` verde (P0, empilhado no #838)
> 🤖 Modelo: `sonnet` (T0.3 → `haiku`)

- [ ] T0.1 Caminho de carga do madeiramento atual (`game-floorplan-structure/src/structure/roof.ts`, `addRafters`): a cumeeira deixa de
  descansar nos caibros; passa a ficar em pontaletes sobre a laje de forro (ou nos oitões) e cada caibro descansa no frechal **e** na
  cumeeira. Causa (#840): o caibro só tem apoio no frechal sob a cauda; quebrado o parafuso `rafter_a_2~plate_0_0`, os caibros caem em
  grupo e levam as placas até a cumeeira. Confirmar a causa medindo antes de mudar (§16). Aceite: `roof-tiles.test.ts` "a blast breaks
  only the bays within its reach" verde (hoje 7 baias além de 4 m, até 5,35 m); `validate-structure`, `load-path` e
  `construction.test.ts` das tipologias verdes.
- [ ] T0.2 `roof-blast.test.ts` "a grenade on the tiles…": medir onde a carga detona. Se a altura vem do `y0`/`y1` da placa (inferido
  no #835), pôr a carga pelo raio nas telhas desenhadas (o mesmo `meetAlong` da sala), sem mudar o mínimo de 4 placas. Se a carga já
  está nas telhas e só caem 3, parar e registrar a medida (depende da Fase 4) — não afrouxar.
- [ ] T0.3 Rodada **G0**: regravar `exact-golden`, `split-rebuild-identity` (single_storey_a:1, sobrado:2) e o resultado gravado de
  `blast-presentation`, que mudaram por causa do #835/#838/T0.1. Listar no PR cada hash e a causa. Aceite: CI inteiro verde.

## Fase 1 — Plano de telhado no SDK, sem consumidor (P1–P4)
> 🤖 Modelo: `sonnet` (T1.1 é 🧠 — `opus`; T1.3 → `haiku`, escala para `sonnet` se a paridade falhar 2x)

- [ ] T1.1 🧠 Desenho do `RoofPlan` em `specs/029-telhado-unico/design/roof-plan.md`: tipos (ver `plan.md` §2), ids estáveis,
  entradas (planta, `construction.roof`, caixa-d'água, edículas, configuração da calha), caminho de carga dos membros (R4: entalhe ≤ 1/3,
  pé amarrado, cumeeira e terças em pontaletes), de onde vêm as caixas de corte e de afastamento (`clearStretches`, `clearOfSolids`)
  sem three.js, e como a edícula e o castelo entram como cobertura com seus próprios apoios. Revisão `engenheiro-estrutural` +
  `architect`. Aceite: doc aprovado no PR; nenhuma linha de código.
- [ ] T1.2 Coberturas: portar de `game-floorplan-three/src/roof/roofs.ts` e `rect.ts` (retângulos maximais por pavimento, `pe` → `yb`,
  regra oitão/quatro águas, `touchesU`, beiral, `exterior`, `rm`, edículas, castelo) para `game-floorplan-structure/src/roof-plan/covers.ts`,
  função pura. Teste de paridade `roof-plan-covers.test.ts`: para o catálogo inteiro, sementes 1 e 2, as coberturas iguais às
  `shared.ctx.roofRects` que o desenho grava hoje (1e-6 m). (O teste pode ficar em `-three`, que tem a casa desenhada.)
- [ ] T1.3 Madeiramento: portar `slopesOf`, `frameSlope`, cumeeira/espigões/pontaletes, `clearStretches`, `withRests` de
  `construction-stages/roof-framing-stage.ts` para `roof-plan/frame.ts`, puro. Teste de paridade: os membros do plano iguais aos trechos
  registrados hoje (`RoofTimberPiece`: caixa a 1 mm, massa, `rests`, `chain`).
- [ ] T1.4 Placas, beiral e calhas: polígono de cada placa sobre sua água (a mesma partição de `paneTiles`/`clipToRect`, mas a partir do
  plano, já cortada nos espigões), espessura e massa do registro de coberturas (`weight`, `thickness`); caixas de faixa/forro/testeira de
  `rect.ts`; trechos de calha de `roof/gutters.ts`. Teste de paridade com os polígonos de `roofPortions` e as caixas desenhadas hoje.

## Fase 2 — Os dois lados leem o plano (P5, depois P6 em `feat/telhado-unico-f2`)
> 🤖 Modelo: `sonnet` (T2.4 → `haiku`)

- [ ] T2.1 Desenho a partir do plano, **sem mudar um vértice**: `roofs.ts`/`rect.ts`/`tiles.ts` e `buildRoofFramingStage` recebem o
  `RoofPlan` (de `house.structure` ou calculado no build) em vez de recalcular; o registro de peças continua como hoje. Aceite: goldens de
  malha (`golden-scene`, `exact-golden` de malha, `team-golden-house-area`, prints de `pnpm check:floorplan`) idênticos; nenhum golden
  regravado. Vai direto para a `main`.
- [ ] T2.2 Estrutura a partir do plano (`structure/roof.ts`): `addRoof` cria placas (prisma sobre a água, a forma de `onDrawnPlane`),
  membros (madeira inclinada com seção real, `slope`), pontaletes, frechal sobre a cinta, apoios do plano. Apaga `addRafters`,
  `addTrusses`, `coarseFrames`, `sliceOf`, `baysOf`/`patchesOf` e as opções `rafterRoof`/`roofBays` que perderem sentido. Lajes planas
  passam pela cobertura `slab` do plano. Revisão `engenheiro-estrutural`.
- [ ] T2.3 Desenho marca as peças do plano: telhas, capas, beiral e madeiramento escrevem o id do plano (`cursor.pc`); somem
  `onDrawnRoof`, `onDrawnPlane`, `roofPortions`/`finishRoofPortions`, `pieceOfPane`/`panesUnder` no telhado e o `pieceRecord` de
  `roof_timber` em `build/build.ts:266`. Testes novos `roof-single.test.ts` com os aceites A1–A4 da `spec.md` (A1 com a dívida da
  edícula/calhas contada por nome) e o teste do #840 portado.
- [ ] T2.4 Presets (D1): `presets.ts` de alvenaria passa a 26,6°/0,45 m colonial e 11,3°/0,3 m fibrocimento; demais tipologias mantêm o
  seu. Rodada **G1** no PR de integração: hashes de spec/explosão e visual das tipologias com inclinação própria, com prints antes/depois
  de cada uma. Aceite: CI verde na integração; `pnpm check:floorplan` com prints em primeira e terceira pessoa da casa.

## Fase 3 — Edícula, castelo, calhas e testeira (P7 em `feat/telhado-unico-f3`)
> 🤖 Modelo: `sonnet` (T3.1 é 🧠 — validar com `opus` + `engenheiro-estrutural` antes)

- [ ] T3.1 🧠 Edícula na estrutura: paredes, pilares e cinta da edícula como peças (hoje só portas e janelas são), pelo mesmo caminho das
  paredes da casa (§17, `wallPiece`). Aceite: `construction.test.ts` com edícula; `house.structure` tem as paredes da edícula.
- [ ] T3.2 Cobertura da edícula e do castelo pelo plano: placas e membros com os apoios da T3.1 (e das paredes do castelo); some `noPiece`.
  Aceite: "a edícula tem placas de telhado em `house.structure`" e "uma granada na edícula quebra telhas" (hoje 0).
- [ ] T3.3 Calhas e testeira como peças: um trecho de calha por peça, apoiado nas pontas dos caibros/testeira (`rests` do plano); testeira
  e forro como membros. Aceite: "toda calha é peça e cai quando todos os seus apoios quebram"; A1 sem a dívida de calha.
- [ ] T3.4 Rodada **G2**: regravar uma vez na integração; A1 com dívida zero. `pnpm check:floorplan` com prints da edícula e da calha.

## Fase 4 — Quebra telha a telha (P8 em `feat/telhado-unico-f4`)
> 🤖 Modelo: `sonnet` (T4.3 é 🧠 se o dono responder D4)

- [ ] T4.1 Placas declaram `units` (tamanho da telha no registro de coberturas: colonial e fibrocimento) no plano e no spec.
- [ ] T4.2 Desenho liga cada telha (ou fileira) a uma unidade, como a parede liga tijolos; capas de cumeeira e espigão divididas por placa
  (some o `roof_a_4_9` que cobre o telhado inteiro). Aceite: "uma explosão menor que a placa tira algumas telhas e não outras";
  `roof-blast` granada ≥ 4 placas (se ficou pendente na T0.2). Rodada **G3**.
- [ ] T4.3 🧠 Só com resposta do dono a D4: caminho de falha de placa para `role: 'roof'` em `game-destruction/src/world.ts:6088`.

---

## Modelo por fase

| Fase | Modelo | 🧠 |
|---|---|---|
| 0 | `sonnet` (T0.3 `haiku`) | — |
| 1 | `sonnet` (T1.3 `haiku`) | T1.1 `opus` |
| 2 | `sonnet` (T2.4 `haiku`) | — |
| 3 | `sonnet` | T3.1 validar com `opus` |
| 4 | `sonnet` | T4.3 `opus` (só com D4) |

## Prompt de execução

```text
/oh-my-claudecode:autopilot Execute a spec specs/029-telhado-unico/ (leia spec.md, plan.md e tasks.md antes de começar). Uma task
por vez, na ordem do tasks.md, um agente curto por PR (P0..P8 do plan.md).
Modelos: Fase 0 → executor model=sonnet (T0.3 haiku) · Fase 1 → T1.1 🧠 opus com architect + engenheiro-estrutural, T1.2/T1.4 sonnet,
T1.3 haiku · Fase 2 → sonnet (T2.4 haiku) · Fase 3 → sonnet, T3.1 validada com opus antes · Fase 4 → sonnet ·
revisão final de cada PR → code-reviewer model=sonnet.
Escalada: gate falhou 2x → sobe um nível (haiku→sonnet→opus) e registra em evidence.md.
Cada task fecha com build + typecheck + testes do pacote + commit isolado; engenheiro-estrutural em membro/apoio/parede,
revisor-z-fighting em geometria desenhada; evidência em evidence.md.
Fases 2 (P6), 3 e 4 vão para feat/telhado-unico-fN e só o PR de integração vai à main, com goldens regravados uma vez (G1/G2/G3).
Nunca regravar golden fora da rodada da task; nunca afrouxar limite; nunca fazer merge sem o dono.
Pare e pergunte antes de: merge na main, T4.3 (decisão D4), qualquer mudança nas regras da laje (D3), e se a paridade da T2.1 mexer
um golden de malha.
```
