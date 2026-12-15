---
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-destruction-three': patch
---

Marcas de tiro no reboco (bugs-rua R34). game-floorplan-three: a peça de alvenaria ou concreto que a casa desenha rebocada (pilar do portão, pilar dentro da parede ou do muro, viga de cinta, chapim, laje) leva no mundo de destruição a mesma camada de reboco das paredes (`brick_wall_plastered`, 2 cm, em todas as faces); o tiro tira o reboco antes de chegar ao concreto, como na parede. O pilar desenhado dentro da parede usa o acabamento da parede em que está (`drawnIn`). game-destruction-three: a cratera do tiro num material que forma cratera (concreto) sob o reboco é desenhada mesmo quando a casa recorta o reboco ela mesma.
