---
'@adatechnology/game-weapons-three': patch
---

O tambor do revólver gira para o lado que o contrato diz (`cylinder.turns`, visto por trás), igual nas duas câmeras, com as câmaras numeradas contra o giro (a câmara i chega ao cano no passo i, também no carregador rápido e nos estojos soltos). O curso do retém sai de `cylinder.latch` e o do extrator de `cylinder.ejection`. `cylinderAngleOf` passa a receber o sentido.
