---
'@adatechnology/game-kit-defaults': minor
'@adatechnology/game-test-room': minor
---

O quadro lento diz onde foi o tempo do desenho: `render.before`, `render.main`, `render.extra` e `render.after` medidos pelo `systemProbe`, quantos programas WebGL ele
ligou e as fases do próprio quadro. O aquecimento de shaders que a troca de luzes da cena dispara vira linha do registro (`KitWorldStartOptions.onWarmUp`): por que
começou (luzes encontradas, esperadas e as fora do orçamento) e quanto durou.
