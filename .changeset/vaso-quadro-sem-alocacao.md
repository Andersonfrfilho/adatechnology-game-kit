---
'@adatechnology/game-interactables': patch
'@adatechnology/game-interactables-three': patch
---

O vaso parado não aloca por quadro (CLAUDE.md §15): `BasinDrain.state()` é montado uma vez e devolvido igual enquanto nada muda, o passo (`BasinDrainStep`) é reaproveitado, o filtro do que está na bacia só roda quando algo sai, o giro assenta em vez de tender a zero para sempre, os usos leem o dreno por `litres`/`level`/`clog`/`cause`/`dirty` sem montar o estado e o desenho pula a bacia cujo estado não mudou (sem `new Map` nem `slice` por quadro).
