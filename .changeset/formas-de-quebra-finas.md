---
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': minor
---

Plástico, papel, tecido, couro, borracha e chapa de metal quebram pela forma do material e não mais em caixas lisas: `SplitForm` ganha `plates` (plástico: placas de trincas retas e cantos vivos), `strips` (tecido, couro, borracha, papel: tiras rasgadas, com as pontas desfiadas e caídas) e `sheets` (aço, alumínio, cobre: pedaço de bordas rasgadas, dobrado num vinco), e o `FragmentSystem` desenha cada uma com formas compartilhadas (`fragment-shapes-thin.ts`). A forma vale só para o fragmento fino (o lado mais fino até um quarto do mais longo, `isThinFragment`): um bloco grosso de aço ou de plástico maciço continua bloco.
