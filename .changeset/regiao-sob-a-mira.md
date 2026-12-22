---
'@adatechnology/game-characters': minor
---

`skeleton.createRegionAim()`: a linha da mira escolhe o corpo ao alcance, a região (cabeça, pescoço, peito, costelas, barriga, quadril, braços, pernas) e o ponto de contato na pele dela, com a normal e o `SegmentId`. Genérico (não conhece punho nem arma), estável na divisa e sem alocar por quadro. `skeleton.SEGMENT_OF_JOINT` diz o `SegmentId` de cada junta do esqueleto.
