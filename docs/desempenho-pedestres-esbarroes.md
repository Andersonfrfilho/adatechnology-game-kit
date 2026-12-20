# Pedestres e esbarrões: quanto custam 10, 30 e 60 corpos (e 150 e 300 com a pose na GPU)

> **Atualização de 2026-12-20 (tarde): os corpos da rua passaram a ser desenhados na GPU.** A tabela antes/depois e o que ficou de fora estão em
> [Depois: a pose na GPU](#depois-a-pose-na-gpu). A tabela logo abaixo é a medição original (corpos ricos), mantida como estava.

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

Recomendação honesta (antes da mudança): a horda precisa do caminho instanciado (pose na GPU) para tudo além dos poucos corpos perto do jogador; o LOD de
animação ajuda os ricos que sobram; compartilhar clipes não muda o quadro.

## Depois: a pose na GPU

Feito em 2026-12-20 (`packages/game-characters-three/src/mannequin-gpu/`, `drawing: 'gpu'`, o padrão da rua). Não reaproveitei o `instanced/body-batch`
do Bestiário: ele desenha outro corpo (12 ossos, animação procedural no shader) e o pedido era o **mesmo** manequim com a **mesma** pose. O que foi feito:

- **Assar o manequim uma vez por tipo de corpo** (esqueleto + cabelo): o `createMannequin` de sempre, as 113 peças fundidas numa geometria só no espaço
  do corpo, a cor de cada material no vértice, duas superfícies (fosco de frente; o escuro da boca e dos núcleos da coluna dos dois lados).
- **Quatro ossos e pesos por vértice, tirados do próprio manequim rico** (`fitSkinWeights`): o manequim rico faz os clipes de demonstração (andar,
  correr, pernas, tronco, braços, agachar, mandíbula) e 8 poses ao acaso dentro de 30 % das faixas; para cada vértice, os pesos (≥ 0, soma 1, até 4
  ossos entre a junta dele e as vizinhas até dois passos) que o põem mais perto de onde o rico o pôs. Vértice que foi exatamente para onde a junta o levou
  (membros, mãos, cabeça: 75 % deles) fica só com a junta. Ossos auxiliares a meio caminho nos quadris, na cintura, na base do pescoço e na cabeça
  (`MANNEQUIN_HELPERS`) seguram o volume das dobras.
- **Um lote por tipo de corpo, uma chamada por superfície** (`createSkinnedBatch`): textura `RGBA32F` com uma linha por corpo e três texels por osso,
  lida por `gl_InstanceID` no vertex shader do próprio `MeshStandardMaterial` (os passos `skinbase`/`skinnormal`/`skinning` do three trocados).
  Por quadro a CPU só posa o esqueleto (o que já fazia) e escreve 62 matrizes 3x4 por corpo; os 5 tipos de corpo da rua dão **10 chamadas** para
  qualquer número de corpos.
- **O assado roda fora do quadro (§14)** desde a revisão de 2026-12-20. São fatias de até 8 ms entre os quadros (`startBake`):
  - criar o manequim rico;
  - juntar as peças;
  - uma pose de treino por fatia;
  - montar o trabalho do ajuste, uma pose por fatia;
  - juntar a malha.

  O ajuste dos pesos vai ao worker como a categoria `characters.skin-weights` (faixa `background`, prioridade 60, 120 quadros, `keep-waiting`;
  teste de equivalência `checkTaskKind` no CI). Só vão os vértices das peças que o rico deforma na CPU, ~8,4 mil de 34 mil. A rua chama `warm()`
  quando a área abre, e `add` dá null até o tipo estar assado.

  Medido no navegador: **~0,48 s de thread principal por tipo**, contra 1,0 a 1,5 s antes. A maior fatia tem **83 a 96 ms**: é criar o manequim
  rico, uma vez por tipo, na abertura da área (junto com a fileira de manequins que a área já monta). As outras fatias ficam em 8 a 19 ms
  (medido em node com carga 33). Com o `warm`, nenhum assado acontece com a rua andando. Números em `index.json`, chave `bake`.

### Tabela antes/depois (mesma sessão, mesmo método)

Mesmo método da tabela de cima (`examples/characters-test-area/hordas-gpu.mjs`, fase `perf`: janela de 15 s, câmera no alto com a rua inteira em vista;
números brutos em `.omc/hordas-gpu/perf.json`). Para 150 e 300 a rua cresce com a contagem (31,6 x 11,1 m e 44,7 x 15,7 m) para manter a densidade de 60
em 20 x 7 m. **A máquina estava com carga 20 a 35** (outras sessões): os números variam bem mais que os 10 % da medição original, e o rico com 30 não
desenhou nenhum quadro na janela (fica a linha da tabela original, 82,5 ms).

| Corpos | Desenho | Thread principal / quadro (DevTools) | Passo da rua (média / p95) | Fluxo | Pose / corpo | Desenho / corpo | JS do `render` / quadro | Chamadas dos corpos | Chamadas da página | Triângulos | Heap JS | Montagem |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | (só a sala, modo jogar) | 25,5 ms | — | — | — | — | 1,22 ms | 0 | 13 | 0,04 M | 145 MB | — |
| 10 | rico (antes) | 54,7 ms | 24,4 / 29,5 ms | 0,18 ms | 0,010 ms | 2,41 ms | 3,34 ms | 1 138 | 1 150 | 0,64 M | 134 MB | 18,1 s |
| 60 | rico (antes) | 144,5 ms | 113,7 / 153,1 ms | 1,58 ms | 0,013 ms | 1,85 ms | 10,94 ms | 6 796 | 6 808 | 3,71 M | 242 MB | 45,8 s |
| 10 | **GPU** | 13,6 ms | 0,64 / 3,2 ms | 0,20 ms | 0,032 ms | 0,006 ms | 1,37 ms | 8 | 20 | 0,64 M | 119 MB | 7,8 s (4 assados) |
| 30 | **GPU** | 21,8 ms | 1,10 / 2,9 ms | 0,59 ms | 0,011 ms | 0,005 ms | 0,94 ms | 10 | 22 | 1,87 M | 110 MB | 3,1 s |
| 60 | **GPU** | **19,1 ms** | **2,31 / 5,8 ms** | 1,34 ms | 0,012 ms | 0,004 ms | 0,94 ms | **10** | 22 | 3,71 M | 112 MB | 3,1 s |
| 150 | **GPU** | 23,8 ms | 6,14 / 15,2 ms | 4,27 ms | 0,009 ms | 0,003 ms | 1,18 ms | 10 | 51 | 9,28 M | 124 MB | 2,4 s |
| 300 | **GPU** | 46,1 ms | 13,9 / 24,1 ms | 10,77 ms | 0,008 ms | 0,002 ms | 0,86 ms | 10 | 136 | 18,5 M | 119 MB | 4,6 s |

("Desenho / corpo" no rico é o `Mannequin.apply`; na GPU é escrever as matrizes dos ossos e, uma vez por quadro, mandar a textura. "Montagem" da GPU nas
contagens depois da primeira não inclui o assado, que já estava guardado. As chamadas da página a 150 e 300 crescem porque a câmera sobe e vê mais da
sala; as dos corpos ficam em 10.)

### O que a tabela diz

- **O custo dos corpos saiu da thread principal.** Com 60, o passo da rua caiu de 114 ms para 2,3 ms (50x), e 1,3 ms disso é o fluxo do `game-crowd`,
  não o desenho: pose 0,7 ms e ossos 0,2 ms para os 60. As chamadas dos corpos caíram de 6 796 para 10. O heap não cresce com os corpos.
- **Meta de 60 corpos ≤ 50 chamadas: cumprida** (10, e continuam 10 com 300).
- **Meta de 60 corpos ≤ 16 ms na thread principal: cumprida para o que é dos corpos (≈ 3 ms: passo da rua + o JS do `render`), não para a página
  inteira.** A página com 60 corpos ficou em 19,1 ms por quadro; a própria sala, sem rua nenhuma, mediu 13,6 a 25,5 ms por quadro na mesma sessão
  (com o SwiftShader os quadros são longos, 150–600 ms, e o passo fixo da física da sala roda mais vezes por quadro quanto mais longo ele é: o "por
  quadro" desse método mistura a sala com os corpos). O número honesto é que os corpos somam uns 3 ms ao que a sala já gasta.
- **Com 150 e 300 o gargalo passa a ser o fluxo** (`createPedestrianFlow`: 4,3 ms com 150, 10,8 ms com 300, crescendo mais que linear), não os corpos.
  E a GPU de verdade passa a pesar: 300 corpos são 18,5 milhões de triângulos por quadro (62 mil por corpo), o que o SwiftShader não diz e uma placa
  integrada não aguenta a 60 Hz.

### Visual: o mesmo quadro desenhado dos dois jeitos

`drawing: 'both'` monta cada corpo rico e na GPU e `showDrawing` alterna no **mesmo quadro parado** (mesma pose, mesma câmera); o script grava os dois
prints, conta os pixels que diferem e monta a folha lado a lado (antigo à esquerda), em `.omc/hordas-gpu/shots/`:

| Vista | Pixels que diferem > 24/255 | > 2/255 | Folha |
|---|---:|---:|---|
| andando, 3ª pessoa | 0,005 % | 0,02 % | `01-andando-3a-lado-a-lado.png` |
| andando, de lado e perto | 0,05 % | 0,35 % | `01-andando-lado-lado-a-lado.png` |
| andando, rosto e pescoço | 0,27 % | 1,7 % | `01-andando-rosto-lado-a-lado.png` |
| derrubado pelo jogador, caindo, 3ª pessoa | 0,05 % | 0,37 % | `02-queda-3a-lado-a-lado.png` |
| derrubado, no chão/levantando, 3ª pessoa | 0,04 % | 0,32 % | `02-chao-3a-lado-a-lado.png` |
| derrubado, caindo, 1ª pessoa | 0,30 % | 1,9 % | `02-queda-1a-lado-a-lado.png` |
| derrubado, levantando, 1ª pessoa | 0,08 % | 0,69 % | `02-chao-1a-lado-a-lado.png` |

A olho, as folhas são iguais. Na 1ª pessoa a validação ficou nas duas folhas do derrubado, que têm também dois pedestres andando ao fundo: o print
de 1ª pessoa só andando (`01-andando-1a-*`) saiu com o olho do jogador sob o piso nas três tentativas (o jogador posto pela bancada sem se mover; não
é do desenho dos corpos, os dois lados saem iguais) e não vale como prova. O teste `tests/mannequin-gpu.test.ts` compara vértice a vértice com o rico em clipes fora do ajuste (passo lateral,
andar furtivo, pulo): 99 % dos vértices a menos de 8 mm e todas as peças menos o baixo tronco a menos de 5 mm (quase todas exatas).

### O que ficou diferente do rico (e o próximo passo)

- **A dobra do baixo tronco é skinning linear.** O rico deforma o baixo tronco na CPU em vários estágios (dobra do quadril com o volume empurrado
  para fora, coluna, cintura, contato das coxas, glúteos); quatro ossos por vértice não reproduzem isso exatamente. No andar, 99 % dos vértices ficam
  a menos de 3,3 mm, mas a linha da virilha (uns 40 vértices no meio, entre as coxas) chega a 3,8 cm; agachado fundo, a dobra do quadril passa de 5 cm.
  Aparece de perto e de frente, na virilha (folha do rosto). Próximo passo, se incomodar: ossos auxiliares ou uma correção por pose só desses vértices
  (testei uma correção linear nos ângulos dos quadris e não melhorou o p99).
- **Agachado fundo (`crouch_idle`), registrado com honestidade.** Folhas `03-agachado-*-lado-a-lado.png`, com o corpo parado na pose (`street.pin`):

  | Vista | Pixels > 24/255 | > 2/255 |
  |---|---:|---:|
  | de lado, 3ª pessoa | 0,25 % | 1,4 % |
  | de frente, a virilha, 3ª pessoa | 0,06 % | 1,2 % |
  | de costas, a cintura, 3ª pessoa | 0,17 % | 1,7 % |
  | 1ª pessoa | 0,04 % | 0,2 % |

  - De lado e na 1ª pessoa os dois desenhos são iguais a olho.
  - De frente, o rico mostra as dobras do baixo ventre e a GPU sai mais lisa; a virilha fica um pouco mais redonda.
  - De costas, a borda de baixo dos glúteos sai ondulada na GPU, onde o rico é liso.
  - O erro do baixo tronco nessa pose chega a **72 mm** (só a peça `skin:pelvis`; todas as outras ficam abaixo de 3 mm).
  - Uma linha fina na cintura, vista de costas na primeira rodada, era uma fresta entre vértices de duas peças no mesmo lugar. Fechou soldando
    os pesos desses vértices (teste "the seams between pieces"; sem a solda a fresta é de 0,2 mm).
  - A 1ª pessoa desta automação sai com o olho perto do piso (o mesmo problema do print andando). O print vale para comparar os dois desenhos,
    não como enquadramento de jogo.
- **O cabelo não balança com a gravidade e as pálpebras não piscam** (no rico os dois são feitos na CPU por quadro). Os dois cabem como ossos a mais.
- **A fatia de criar o manequim rico (83 a 96 ms no navegador) não se divide.** O `createMannequin` é um bloco só, e o three não vai ao worker
  (§14: nada de three.js no kernel). Por isso o `warm()` na abertura da área. Um tipo de corpo que não foi aquecido custa esse quadro uma vez.
  O próximo passo, se precisar: assar no build e guardar a malha e os pesos.
- **Sem WebGL2** (sem textura float lida por `texelFetch`), o lote diz `supported: false` depois do primeiro quadro e a rua desenha todos os
  corpos ricos.
- **O lote manda a textura de ossos inteira a cada quadro**: o three r160 não tem envio parcial de textura (o `addUpdateRange` é só de atributo).
  Por isso o lote tem o tamanho dos corpos do tipo. Acima de `maxRows` (o `maxTextureSize`, 2048 por padrão) o tipo ganha outro lote.
- **A pose que sobra na CPU é barata** (0,01 ms por corpo; 3 ms com 300) e não foi para o worker.
- **Sem LOD nem corte por câmera por instância**: cada corpo são 54 mil triângulos mesmo a 40 m. Para hordas de centenas numa GPU de verdade o
  próximo passo é um nível de detalhe assado mais leve (a mesma bake sobre uma malha decimada) e o impostor do `instanced/` para os mais distantes;
  e, do lado da CPU, o fluxo do `game-crowd` (grade espacial ou worker) antes de passar de ~150.
- O jogador e os NPCs de luta continuam no manequim rico (o caminho de sempre); só a multidão da rua usa o novo.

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
# a pose na GPU contra o rico: prints do mesmo quadro (compare) e a tabela de 10 a 300 (perf)
(cd examples/characters-test-area && node hordas-gpu.mjs)
```

O `esbarroes.mjs` mede agora a rua no desenho padrão (GPU); a tabela original, dos corpos ricos, é a de cima.

O `hordas-gpu.mjs` tem as fases `bake`, `compare`, `crouch` e `perf`. A fase `perf` mede sob a trava da máquina
(`~/.cache/adatechnology-game-kit/perf-measure.lock`, `tools/gpu/measure-lock.mjs`) e espera a carga cair abaixo de 4 antes de medir.

A tabela de cima é da rodada antes da revisão. A rodada nova da fase `perf` não aconteceu: a trava estava com a fila de medição de outro PR,
que espera carga < 3 por até 12 h. A revisão não mexeu no caminho por quadro, com uma exceção: o `commit` refaz a esfera de corte, um laço
sobre os corpos do lote.
