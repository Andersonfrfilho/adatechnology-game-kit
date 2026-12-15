---
'@adatechnology/game-destruction': patch
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-contracts': patch
---

Marcas de tiro (bugs-rua R34, R35). game-destruction: a cratera da face nua diz a face em que está (`normal` do `spall` de camada -1) e tem o tamanho da cratera que o tiro abre numa unidade (`craterAcross`: 6 cm pistola, 10 cm fuzil), não 22 cm. game-destruction-three: cratera e lasca de reboco irregulares (contornos compartilhados `crater-look.ts`, girados, esticados e dimensionados pelo tiro, nada criado por tiro em face plana), com a borda de material novo e o fundo escuro; o furo em alvenaria e concreto é irregular; a cratera no concreto ou tijolo sob o reboco que a casa desenha também é desenhada; marca sem face desenhada perto não é desenhada (nada no ar ao lado da peça); a mancha perto da borda encolhe até ficar na face; `reseatMarks` leva para o tijolo as marcas do reboco que caiu, ou as tira quando nada fica atrás. game-floorplan-three: o recorte da casa chama `reseatMarks` depois de pintar o recorte.
