# Cortes de apresentação dentro dos eventos da explosão (spec 017)

Base: perfil em `evidence-perfil2.md` (seções A, B, C). Nenhum corte muda a simulação: `step-equivalence*`, `exact-golden` e `blast-presentation` passam sem regravar nada.

## Item 1 — `rebuildHost` uma vez por lote (feito, 6676e2c74)

`applyStructuralEvents` e `runBudgeted` envolvem o lote inteiro em `batchRebuilds` (o mecanismo que já existia, agora reentrante em volta do lote). Cada host da malha
fundida escreve na primeira mudança do lote e uma vez no fim, em vez de duas por fratura.

Quem lê a malha no meio do lote:
- `extract` lê as posições de `plainPositions`/`host.work` (não da geometria reescrita) e as normais da geometria. Normais de uma faixa só mudam com os vértices dela
  (amassado, derretimento, dobra): essas mudanças marcam o host como `urgent` e `extract` descarrega antes de ler. O colapso de outra peça não marca.
- `measureSolids`/`fitBoxes`/`fitSurface`/`positionsOf`: leem `host.work` mais a lista `collapsedRanges`, nunca a geometria reescrita; não dependem da escrita.
- Decals: `onFace` faz raycast na geometria; descarrega todos os hosts pendentes antes.
- `partColor`: escreve o atributo de cor, independente das posições.

Teste novo `packages/game-destruction-three/tests/batched-host-writes.test.ts`: mesma malha final (posições e normais) e 2 escritas em vez de 4; peça extraída no meio do lote
sai com as mesmas normais. Ganho em ms não medido aqui.

## Item 2 — sons sem custo no tique (feito, 3c90bc389)

Causa: `playSample` (game-audio `webaudio/engine.ts`) montava os nós do Web Audio (fontes, ganhos, panner, rota de oclusão) e emitia o evento dentro da chamada de `play`, no tique.
Só a receita passava pela fila `audio.voices`; as gravações (todos os `impact_*`, `shatter_glass`, `detach`) não. Agora, com `deferredStart`, a amostra é reservada em `play`
(limitador, escolha da tomada, vida da voz, choke) e construída pela fila; `urgent` continua síncrono, parar a voz na espera cancela, o início nunca fica no passado.

Teto: o game-audio não tem teto por quadro por som (só `maxConcurrent`/`cooldown` por grupo e `choke`, que mantém os últimos e não os primeiros). `createDestructionSound` ganhou
`samePerFrame` (constante `SAME_SOUND_PER_FRAME = 4`, ligada na sala sem aumentar `room.ts`, 5621 linhas); `update` abre o próximo quadro. Explosão e laços de fogo ficam de fora.
O som não entra no hash de `step-equivalence` (nem o `log`: a sala não registra `onSound`); o `onSound` do renderer e o `options.onSound` do host continuam sendo chamados para todos.

Testes novos: `game-audio/tests/sample.test.ts` (voz reservada e construída pela fila, parada na espera) e `game-destruction-three/tests/same-sound-per-frame.test.ts`. Ganho em ms não medido aqui.

## Item 3 — `case 'damage'` da casa (não feito)

Dois motivos, ambos por leitura:
1. O custo já é pequeno: `evidence-perfil2.md` A3 mede `houseDamage` em 0,10 ms para 337 eventos; o resto dos ouvintes da casa é `breach.spall`/`chip`.
2. Leem `Damageable.hp` na hora: o `case 'fracture'` do mesmo `handleEvent` (`before = d.hp`; `before > 0` decide chamar `cfg.onDamage`; adiar o dano muda quando `onDamage`
   dispara), `strikePiece` em `build/build.ts:257-261` (`hp <= 0 && before > 0` dispara a quebra no mundo) e o contrato público "o jogo lê `hp`" (`types.ts`, `colliderDamage`).
Sem ponto único de descarga garantido antes dessas leituras, não mudei.

## Gates

typecheck: game-audio, game-destruction-three, game-test-room. Suítes: game-audio (279), game-destruction-three (673), game-test-room (481), game-floorplan-three só
`blast-presentation`, `exact-golden`, `breach-*`, `destruction`, `test-area` (118). `pnpm check:layers` e `kit-audit --check --strict-clocks`: limpos.
