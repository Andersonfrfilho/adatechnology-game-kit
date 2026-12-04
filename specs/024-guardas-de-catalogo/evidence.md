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

**Medição na sala (§9, fora do CI).** Pendente por carga da máquina (outros agentes, carga 8 a 14): a trava de máquina quieta (< 6) desistiu. Ver a tabela no PR.
