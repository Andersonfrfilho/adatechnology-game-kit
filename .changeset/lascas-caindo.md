---
'@adatechnology/game-contracts': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': minor
---

Lascas que continuam caindo: alguns pontos danificados (borda do furo, lasca, cratera, borda da brecha) soltam por 2 a 5 s o que o material solta (`MaterialDef.trickle`): tijolo, farelo vermelho e pó de argamassa; concreto, pó e grão; reboco, flocos finos; madeira, um pouco de serragem. Cada ponto solta menos com o tempo e para no fim da vida; no máximo 12 pontos e 6 partículas por quadro (metade na qualidade baixa). O evento `spall` passa a dizer o material que saiu (`material`).
