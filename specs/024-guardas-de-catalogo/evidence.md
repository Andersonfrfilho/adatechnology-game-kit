# Spec 024: evidência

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
