---
"@adatechnology/game-vfx": patch
"@adatechnology/game-vfx-three": patch
---

O sopro de fumaça, vapor e poeira desenhado como ponto (`SpriteKindPool`) é cortado na face da parede que alcança, como o sopro das explosões já era (`lookForWalls`): o pool guarda duas faces por sopro (`cutA`, `cutB`) e o shader descarta a parte do quadrado atrás delas. Antes o quadrado, desenhado na profundidade do meio, passava metade pela parede quando ela se afastava do olho, e a fumaça de um cômodo fechado aparecia no cômodo vizinho.
