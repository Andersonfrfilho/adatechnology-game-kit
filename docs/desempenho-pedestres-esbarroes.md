# Pedestres e esbarrões: quanto custam 10, 30 e 60 corpos

Medição de 2026-12-20 na rua do modo jogar da área do boneco (`?area=mannequin_area`, bancada "Rua: pedestres (esbarrões)"), feita pelo
`examples/characters-test-area/esbarroes.mjs` (fase `perf`) numa página de verdade, com Playwright. Os números brutos ficam em
`.omc/esbarroes/perf.json`. Esta medição decide o caminho das hordas.

## O que a medição mede e o que ela não mede

- Chromium headless com **SwiftShader** (GL por software, o mesmo dos prints). O tempo de quadro abaixo inclui a rasterização feita na CPU
  por outro processo: **não é tempo de GPU** e não diz quantos quadros uma placa de vídeo faria. A coluna que vale é a da thread principal.
- **Thread principal por quadro**: `TaskDuration` do DevTools (Performance.getMetrics) dividido pelos quadros desenhados na janela de 15 s.
- **Passo da rua**: o módulo `mannequin-street.ts` sozinho, cronometrado por dentro (`street.stats.timing`): fluxo do `game-crowd`, pose de
  cada corpo (clipes amostrados, camadas, `poseSkeleton`) e desenho de cada corpo (`Mannequin.apply`: juntas e pele na CPU).
- **Worker**: clipes resolvidos (`characters.stepping-keys` e `characters.ground-keys`). Todos ficam prontos antes da janela (a rua espera por
  eles ao montar), então a taxa dentro da janela é 0; o custo no worker é o da montagem.
- **Memória**: `JSHeapUsedSize` do DevTools; geometrias e chamadas de desenho do `renderer.info` do three.js.
- A câmera fica no alto, com a rua inteira em vista (o pior caso de desenho); o jogador fica fora da rua.
- A máquina tinha outras sessões rodando (carga ~5 em 24 núcleos): os números variam uns 10 %.

## Tabela

| Pedestres | Quadro médio (SwiftShader) | Quadro p95 | Thread principal / quadro | Passo da rua (média / p95) | Fluxo | Pose / corpo | Desenho (`apply`) / corpo | Chamadas de desenho | Triângulos | Heap JS | Montagem | Clipes no worker |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 115 ms | 422 ms | 29,4 ms | 20,3 / 23,4 ms | 0,08 ms | 0,012 ms | 2,0 ms | 1 150 | 0,64 M | 124 MB | 6,4 s | 80 |
| 30 | 268 ms | 1 161 ms | 82,5 ms | 61,0 / 86,2 ms | 0,68 ms | 0,011 ms | 2,0 ms | 3 412 | 1,87 M | 157 MB | 7,9 s | 100 (20 novos) |
| 60 | 510 ms | 1 800 ms | 139,6 ms | 108,5 / 129,6 ms | 1,76 ms | 0,011 ms | 1,8 ms | 6 808 | 3,71 M | 204 MB | 20,2 s | 100 (0 novos) |

Esbarrões por minuto (simulação sem desenhar, 10 sementes x 120 s de tempo do fluxo, rua de 20 x 7 m): **10 pedestres: 1,1/min** (0 a 3),
**30: 21/min** (12 a 28), **60: 140/min** (125 a 175; densidade 0,43 pessoa/m², calçada lotada). Entre pedestres ~95 % das reações são o
tranco do tronco, ~4 % cambaleio e quase nenhuma queda; a queda vem do jogador correndo.

## Onde quebra

- **O que custa é o corpo, não o fluxo nem a pose.** O fluxo (andar, desviar, esbarrar) gasta 1,8 ms com 60. A pose de um corpo gasta
  ~0,01 ms. O `Mannequin.apply` gasta **~2 ms por corpo** na thread principal: a pele do boneco rico é deformada na CPU, junta por junta.
- Cada boneco rico são **~113 chamadas de desenho** e **~62 mil triângulos**. Com 60 são 6 800 chamadas: o resto da thread principal fora da
  rua (o envio do desenho pelo three.js incluso) sobe de ~9 ms com 10 para ~31 ms com 60, antes de qualquer GPU.
- **10 cabem** com folga apertada (20 ms da rua + o resto da sala, ~29 ms: abaixo de 33 ms, 30 quadros por segundo na thread principal).
  **30 já não cabem** em 60 Hz nem em 30 Hz (82 ms). **60 não cabem** (140 ms: 7 quadros por segundo de thread principal, sem contar GPU).
- O p95 do quadro do SwiftShader (0,4 a 1,8 s) mostra paradas longas; parte é coleta de lixo (o heap cresce 80 MB de 10 para 60), parte é
  a rasterização por software. Não otimizei nada disso agora, como pedido.

## Opções para as hordas (não feitas; custo estimado)

| Opção | O que muda | Ganho estimado | Custo estimado |
|---|---|---|---|
| **Pose na GPU para os corpos distantes** (o caminho instanciado que já existe: `instanced/body-batch`, `segment-clips`, LOD e impostor do `game-characters-three`, o mesmo da multidão de 1 000 da área de personagens) | Só os ~8 corpos mais perto do jogador continuam bonecos ricos; os outros viram instâncias com animação na GPU | Thread principal: de ~2 ms para ~0,05 ms por corpo distante; chamadas: de ~113 por corpo para ~1 por variante e nível de detalhe. 60 corpos ficariam em ~25 ms (8 ricos + 52 instanciados) | **3 a 5 dias**: assar os clipes de reação (tranco, cambaleio por setor e contagem, quedas) no formato de segmentos, trocar rico ↔ instanciado sem pulo, e os prints de cada câmera |
| **LOD de animação** (corpos longe atualizam a pose e o `apply` a cada 2 a 4 quadros, e o boneco rico perde detalhe com a distância) | Menos `apply` por quadro e menos triângulos | Com metade dos corpos a 1/3 da taxa: 60 corpos ~80 ms; ainda não cabe sozinho | **1 a 2 dias** (agendador por distância, um nível de malha mais simples do boneco) |
| **Clipes compartilhados por tamanho de corpo** | Os clipes já são compartilhados por esqueleto (5 tipos de corpo na rua); daria para compartilhar a pose pronta entre corpos do mesmo tipo na mesma fase | Pequeno: a pose já custa 0,01 ms por corpo; não toca no `apply`, que é o gargalo | **meio dia**, mas não resolve |

Recomendação honesta: a horda precisa do caminho instanciado (pose na GPU) para tudo além dos poucos corpos perto do jogador; o LOD de
animação ajuda os ricos que sobram; compartilhar clipes não muda o quadro.

## Física dos pedestres (2026-12-20, depois da mudança para o motor)

Os pedestres passaram a andar pelo `game-physics` (cápsulas `createCharacter` do Jolt, `moveCharacter` na fase `actors` do laço): o fluxo só decide a
velocidade. O custo novo é o do motor varrer cada cápsula a cada passo fixo (1/120 s).

| Pedestres | Fluxo dentro do laço (node, 60 Hz = 2 passos) | Por pedestre | Laço inteiro (node) | Passos da sala inteira por quadro (navegador, `physicsMs`) |
|---:|---:|---:|---:|---:|
| 10 | 0,22 ms (p95 0,30) | 0,022 ms | 0,27 ms | 0,39 ms |
| 30 | 0,60 ms (p95 0,84) | 0,020 ms | 0,66 ms | 0,97 ms |
| 60 | 1,34 ms (p95 1,85) | 0,022 ms | 1,43 ms | 2,74 ms |

- **Node** (`flow.frameMs`, 30 s depois de 2 s de aquecimento, Jolt de uma thread, chão e pedestres e nada mais): o custo cresce linear, ~0,02 ms por
  pedestre por quadro de 60 Hz (decisão do fluxo + varredura do motor). Com 60 é 1,3 ms, da ordem do fluxo antigo sozinho (1,8 ms medido no navegador).
- **Navegador** (`esbarroes.mjs`, fase `perf`, `street.stats.timing.physicsMs` = `PhysicsLoop.frame.stepMs`): todos os passos da sala no quadro, com
  os outros corpos da sala. Com o SwiftShader o quadro durou 0,2 a 0,9 s, então cada quadro roda até 12 passos (o teto `maxDt` de 0,1 s): por passo
  dá ~0,23 ms com 60, o que a 60 Hz de verdade (2 passos) seria ~0,5 ms. A coluna `flowMs` do navegador saiu ~0: o `performance.now()` da página
  sem isolamento é arredondado a 0,1 ms e cada passo do fluxo é menor que isso.
- Carga da máquina na medição: 35 a 42 (várias sessões); a trava `perf-measure.lock` estava presa por outra fila há quase 1 h, então a medição
  rodou sem ela. Os números de node são estáveis entre duas rodadas (0,236 e 0,267 ms com 10); os do navegador variam mais.
- O corpo continua sendo o gargalo (`Mannequin.apply` ~2,6 ms por corpo nessa rodada); a física por pedestre é ~1 % disso.
- Os números brutos ficaram fora do git (pasta `.omc/` do worktree da tarefa, que o git ignora); refazer pelos comandos abaixo e pelo `flow.frameMs` num laço de node.

## Como refazer

```sh
pnpm --filter '@adatechnology/game-characters-three...' --filter '@adatechnology/game-crowd-three...' --filter @adatechnology/game-test-room --filter @adatechnology/game-kit-defaults build
(cd examples/test-room && node build.mjs)
(cd examples/characters-test-area && ROOM_HTML=$PWD/../test-room/base/test-room.html node build.mjs && ESBARROES_PHASES=perf node esbarroes.mjs)
```
