# Evidência — T2.2, segunda metade: eventos visuais fora do quadro do golpe

Branch `spec/017-visual` (de `spec/017-quadro-da-explosao`). **O ganho em ms NÃO foi medido** (sem navegador/GPU, por regra de máquina); o que
está provado aqui é o comportamento por quadro e a igualdade dos goldens.

## O que mudou

- `packages/game-destruction-three/src/renderer.ts`
  - `destruction.events` segue `mustDrain` (única fila `mustDrain` do renderer; nenhuma nova). No quadro do golpe aplica os estruturais (no tique,
    como antes) e os **primeiros `IMPACT_VISUAL_EVENTS = 16` visuais** do quadro (`putOffVisual`, linha ~1305). O excedente vai para o
    `VisualBacklog`.
  - Fila nova `destruction.visual-events` (`visualQueue`, linha ~488): **não** é `mustDrain`; 1 unidade = 1 evento, ordem de emissão; id em
    `DEFERRED_QUEUE_ID`, prioridade 245 / `present` / `minEveryFrames: 1` em `DEFERRED_PRIORITY` (`game-contracts/src/frame.ts`).
  - Mesma disciplina da pintura da T3.1: com folga aplica enquanto cabe (`visualFits`: sobra do prazo >= custo do último evento); sem folga não
    começa; janela `VISUAL_WINDOW_FRAMES = 3` (quadro do golpe incluído): vencidos aplicam de qualquer jeito, e antes disso o devido é
    `ceil(mais antigos / (janela - idade do mais velho))` (`VisualBacklog.owed`). Sem relógio próprio: usa o `clock`/`deadline` do `run` e a
    contagem de quadros de `pending(frame)`.
  - "Um golpe" = os visuais drenados no mesmo número de quadro (`impactFrame`); reinicia quando chega visual em quadro diferente.
  - Ordem (item 3): `releaseVisualsBefore` aplica o backlog dos objetos que têm estrutural, antes dele, no fim do tique
    (`applyStructuralEvents`) e em qualquer drain que leve estrutural. Acréscimo além do pedido: `releaseVisualsBeforeSplit` aplica o backlog de
    objetos em `looseToCheck` antes de `splitChecked` (depois do split a peça sai de `partVis` e a marca se perdia; o teste de cena com grupo solto
    pegou isso).
  - Sem host nada muda: o adiamento só liga com a fila visual registrada num orçamento (`visualAttached`), `structuralInTick`, sem `workBudget`,
    sem flush e com número de quadro visto. `flush`, `detach` e `runWork` aplicam o backlog inteiro; `clear`/`dispose` o descartam; `releasePieces` tira os
    eventos do objeto.
- `packages/game-destruction-three/src/visual-backlog.ts` (novo): fila com idade em quadros, sem alocação por evento.
- Testes ajustados por causa da fila nova: lista de filas em `deferred-queues.test.ts` e `game-test-room/tests/room.test.ts`.

## Item 5 — visual não toca simulação (conferido)

`hole`, `crack`, `ricochet`, `debris`, `damage`, `melt`, `disassemble_progress` e os sem `case` (`reveal`, `stress`, `sway`, `blast`, `body`,
`fragment_hit`): nenhum sorteia em `this.rng`, cria corpo, mexe em malha de colisão ou escreve no `log`. Marcas usam `hashNumbers` e o gerador do
vfx (outro gerador). `damage`/`melt` só fazem `activate` (mapa de apresentação). O prólogo de todo `applyEvent` (`staticDirty`, `releaseBatched`,
`hitPoints.note`) só marca nova medição e recência; o evento estrutural do mesmo objeto vê o backlog já aplicado. Nenhum tipo foi movido na tabela.

## Limites conhecidos

- Visuais que precedem o último estrutural de um tique continuam aplicados no tique (não entram na contagem de `K`).
- Um evento do backlog pode ser aplicado depois de visuais de um golpe novo do mesmo objeto (a ordem é de emissão só dentro de cada golpe).
- `checkDeferredQueue` não foi aplicado à fila visual: com o orçamento ligado ela pode correr 0 unidades com eventos esperando (como a fila de pintura
  da T3.1; a janela é o que a move). Sem orçamento (sem `attach`) corre 1.

## Testes novos (`tests/visual-events-deferral.test.ts`, 13)

Com `createFrameBudget` real (`ms: 0`, relógio parado): 100 visuais -> quadro 1: 16; quadro 2: 58 (16 + 42); quadro 3: 100, na ordem. Com folga
(`ms: 100`): 100 no quadro 1. Tiro isolado (4): inteiro no quadro. Golpe seguinte reinicia o `K` (16 + 16 + 12). Estrutural segue esperando o tique.
Visual adiado de objeto que ganha `detach` é aplicado antes dele. Objeto com grupo solto: nada adiado. Standalone (`update`): 100 no mesmo
quadro, ordem; fila visual sem orçamento: nada adiado; `flush` aplica backlog e tudo; `detach` aplica o backlog; `dispose` e `release` descartam.

## Gates (um pacote por vez)

- `pnpm install --frozen-lockfile`; build das dependências.
- typecheck: game-contracts, game-destruction-three, game-test-room, game-floorplan-three: 0 erros.
- game-destruction-three: 88 arquivos passaram, 19 pulados (681 testes).
- game-test-room: 66 arquivos, 480 + 1 (a lista de filas, ajustada), incluindo `step-equivalence` e `step-equivalence-window` sem mudar fixture.
- game-floorplan-three (golden-scene, exact-golden, team-golden-house-area, blast-*, breach-*, destruction): 9 arquivos, 125 testes.
- game-contracts (119) e game-runtime (61): passam.
- `pnpm check:layers`: sem violações novas. `kit-audit --check --strict-clocks`: 0 novos, 0 relógios novos.
- Nenhum golden/fixture mudou. `room.ts`: 5621 linhas (igual).

## Revisão (código reprovou `083277451`)

1. **Tique antes do quadro.** `applyStructuralEvents` agora deixa na fila, para o dreno do quadro, o visual de objeto sem estrutural no lote, sem
   split à vista e que não é peça acordada (`isLeftForFrame`); o visual de objeto com estrutural no lote segue aplicado antes dele, no tique.
   Só vale com o orçamento dono do backlog (`canPutOffVisuals`); sem host tudo sai no tique como antes. Testes na ordem de produção
   (tique, depois quadro): emite `detach` + 50 marcas em `o1` e 100 em `o2`: o tique aplica as 50 de `o1` antes do `detach` e nenhuma de `o2`; o quadro
   aplica as 16 primeiras de `o2` (mais 1 da fila, o piso do item 4) e deixa 83 no backlog. **Limite:** objeto que tem estrutural no lote (casa
   com `chip`/`stage` num golpe) continua com todos os visuais no tique; o ganho é nos objetos sem estrutural no lote.
2. `redraw`, `restore` e `unbind` descartam o backlog do objeto (testes dos três, mais `release` e `dispose`).
3. Peça acordada não adia (`isMovingPiece`); `runVisualBacklog` aplica, no começo, o backlog de objeto que virou peça (`releaseMovingPieces`).
4. `owed` no mínimo 1 com pendentes; `checkDeferredQueue` passa na fila (teste, com o prazo vencido corre uma unidade). Numa fila de quadro real,
   as vencidas além da primeira correm de qualquer jeito (a janela), como na pintura.
5. Teto `VISUAL_EVENTS_PER_FRAME = 96` por quadro sem folga; a janela estica além de 3 quadros quando o backlog passa do teto. 100 marcas saem
   em até 3 quadros; 1000 saem com no máximo 96 por quadro (mais as primeiras do golpe no primeiro), todas, em ordem.
6. O ponto de impacto (`HitPoints`) é gravado quando o evento é adiado, e a aplicação do backlog não grava de novo (`isBacklogApply`): o mais novo vence.
7. Cota `K` por objeto por quadro (`impactCounts`).
8. Testes por comportamento (tudo aplicado até o quadro N, ordem, monotonia, teto) em vez da fórmula 16/58/100; relógio falso que anda
   (cada som custa 0,1 ms, `ms: 2`) exercita `visualFits`/`lastVisualMs`. 24 testes, nenhum pulado.

Gates: typecheck destruction-three sem erro; destruction-three 692 testes; game-test-room 481 (inclui `step-equivalence*`); floorplan-three (golden,
blast, breach, destruction) 125; `check:layers` e `kit-audit --strict-clocks` sem novidade; nenhum golden mudou; `room.ts` 5621. Ganho em ms não medido aqui.

## Revisão 2 — por peça

A regra "objeto com estrutural no lote" mata o ganho quando a casa é um objeto só. Agora é por (objeto, peça): `TouchedParts` (`touched-parts.ts`),
reaproveitado entre lotes (sem alocação por evento).

### Levantamento: o que cada estrutural toma

| Tipo | Peças que nomeia / alcance |
|---|---|
| `fracture` | `part` (some: `visuals.hide`); depois `splitLoose` separa TODOS os grupos soltos do mundo: as peças de `world.state(obj).groups[1..]` mudam de dono |
| `detach` | `parts` (as 2 do junta) e `groups` (os do fim da operação); `splitLoose` igual: peças de `groups[1..]` do estado |
| `collapse` | `parts` (a lista) e `splitLoose`: `groups[1..]` |
| `chip` | `part`, mas `clearDecals` varre os decals de TODAS as peças do objeto dentro da caixa do chip (centro, tamanho/2 + 0,05 m, `rotation`) e `decals.clearInside` do vfx: alcance por REGIÃO do mundo, delimitável porque a caixa vem no evento (`torn` volta antes: conta mesmo assim, por cautela) |
| `stage`, `dent`, `bend`, `burnout`, `expose`, `spall`, `drip`, `leak`, `ignite`, `primed`, `extinguish` | só a `part` (deformam, queimam ou soltam fragmento daquela peça; nenhum limpa marca de outra) |
| `explode` | nenhuma peça: empurra peças/objetos (viram corpo, as marcas seguem a malha); o objeto em movimento já não adia (`isMovingPiece`) |
| `settle`, `subside`, `destroyed` | o objeto inteiro (`settle`/`subside` mexem no nó do solo de todas as peças; `destroyed` encerra o objeto): regra por objeto só nesses |

`adoptSplit` move para o objeto novo as peças de `world.state(newId).parts` (os grupos soltos), com seus `PartVis`, malhas e decals; o `partVis` das peças
sai do objeto de origem: marca aplicada depois se perde. Por isso o grupo solto entra no conjunto.

### O que foi implementado

- Conjunto tocado = peças nomeadas + peças de `groups[1..]` (estado do mundo e `groups` do `detach`) + caixas de `chip`. Um visual vai no tique, antes
  do estrutural, só se `touches(evento)`: peça no conjunto, caixa de chip contendo o ponto do decal (`hole`/`exitPoint`/`crack`/`ricochet`/`debris`),
  objeto inteiro tocado, ou visual sem `part` de objeto com peça tocada. Os outros vão para o dreno (K por objeto) e o resto para o backlog.
- `releaseVisualsBefore` (backlog antes do estrutural) e `releaseVisualsBeforeSplit` (antes de `splitChecked`, com as peças dos grupos soltos de
  `looseToCheck`) e a decisão de não adiar passam a usar o mesmo critério por peça; `VisualBacklog.take` recebe o evento.
- `EventOrder` não mudou (o caminho síncrono, sem host, fica idêntico; os goldens dependem dele).
- Frequência (T2.0, 1 explosão): 11 `fracture`, 559 `damage` e 1 `explode`; `settle`/`subside`/`destroyed` não aparecem nas explosões medidas, então a
  regra por objeto que sobra quase nunca dispara.

### Teste na ordem de produção (`visual-events-per-part.test.ts`)

Um muro de 100 peças, bloqueio com `chip` em 3 peças e `fracture` em 1, 301 marcas (3 por peça + 1 numa vizinha dentro da caixa do primeiro chip):
**no tique 13 visuais** (as 12 das peças tocadas + a da vizinha dentro da caixa); **no quadro do golpe 17** (os 16 primeiros do objeto + 1 do piso da
fila); **no backlog 271**. Depois de drenar, as marcas por peça são idênticas ao caminho síncrono sem host, e um `chip` depois de marcas que esperavam
no backlog apaga as da sua caixa e só elas. Limite: acima de 48 marcas por malha (o teto do `Visuals`) quais são descartadas depende da ordem de aplicação.

Gates: typecheck destruction-three sem erro; destruction-three 695 testes; game-test-room 481 (inclui `step-equivalence*`); floorplan-three (golden,
exact-golden, blast, breach, destruction) 125, sem diff; `check:layers` e `kit-audit --strict-clocks` sem novidade; `room.ts` 5621. Ganho em ms não medido.
