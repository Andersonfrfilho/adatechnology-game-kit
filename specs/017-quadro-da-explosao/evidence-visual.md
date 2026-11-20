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
