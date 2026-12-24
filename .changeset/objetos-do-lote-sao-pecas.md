---
'@adatechnology/game-floorplan-three': patch
---

Os objetos do kit de interativos desenhados no lote (churrasqueira, tanque, casinha, caixa de medidor, caixa de correio, lixeira, varal) viram peça da casa: o material e a massa vêm da montagem do tipo em `game-interactables-household` (`lotObjectPieceOf`), os triângulos desenhados são o sólido (o tiro e a explosão os acham), e o chão ou a parede os segura. Antes o desenho ia para a malha do lote sem dono e o tiro o atravessava (R16).
