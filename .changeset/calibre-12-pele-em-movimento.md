---
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-shapes-three': minor
---

O que se veste não entra mais na pele conforme o corpo se move: cinto, colete e tiras seguem a pele que dobra (`holdsOn`, `holdReader` e `followWith` em `game-shapes-three`), os cartuchos e os soquetes vão com o cinto, o braço solto e o que segura a arma contornam o que está vestido (`isWorn` nos obstáculos do `createArmIk`), o coldre da cintura sai da coxa no rastejo e a guarda baixa da arma longa fica mais à frente. Teste de varredura quadro a quadro em `worn-in-motion.test.ts`.
