---
'@adatechnology/game-terrain': patch
'@adatechnology/game-terrain-three': patch
'@adatechnology/game-destruction-three': patch
---

O chão queimando só redesenha o pedaço quando a queima muda um passo visível (1/64 de fuligem, 1 mm de chão comido), não todo quadro; a chama não monta objeto por célula. O pedaço do chão se preenche sem fazer nada (sem `Math.hypot`, sem caminho de geometria nova dentro do laço), e o ladrilho do chão do motor físico não refaz séries, vistas e máscara a cada ladrilho.
