---
'@adatechnology/game-contracts': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': patch
---

Móvel que cede (spec 023): o que está empilhado em cima do que está no móvel passa a pesar nele (`restingOn` só contava a peça que encosta no tampo, então cinco caixotes davam a mesma flecha que dois), e o tampo de tábuas torce como uma superfície só: `PartSettlement` ganha `turn`, o giro da seção em cada ponto, que a conta do móvel já resolvia e não entregava, e `settlementAt` o soma à distância do ponto até a linha. Antes cada tábua era desenhada reta na altura do próprio meio, em degraus de 8 mm na ponta sem pé.
