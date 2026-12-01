---
"@adatechnology/game-vfx": patch
"@adatechnology/game-vfx-three": patch
---

O sopro de fumaça, vapor e poeira desenhado como ponto (`SpriteKindPool`) é cortado na face da parede que alcança, como o sopro das explosões já era (`lookForWalls`): o pool guarda duas faces por sopro (`cutA`, `cutB`) e o shader descarta a parte do quadrado atrás delas. Antes o quadrado, desenhado na profundidade do meio, passava metade pela parede quando ela se afastava do olho, e a fumaça de um cômodo fechado aparecia no cômodo vizinho.

O sopro guarda três faces (`PUFF_CUTS`, o canto de duas paredes e o teto, ou o batente, a verga e a parede), também o das explosões. O sopro parado em cima de uma face volta a achar a parede (a sonda parte de 2 cm antes dela; da face, o raio do mundo começava "dentro" e o corte caía). Quem passa do plano de uma face para o rebaixo de um vão procura a face do fundo à frente.
