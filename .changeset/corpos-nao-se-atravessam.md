---
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': patch
'@adatechnology/game-characters-three': patch
---

O jogador não entra mais no corpo de ninguém: fora da borda da arena o andar passa a respeitar o que está no caminho, a trava de um módulo (`addBlocker`) recebe `from`, de onde o jogador parte, e só barra o passo que aprofunda; quem cai, está no chão ou se levanta barra onde é desenhado, e o jogador em cima de quem se levanta recua.
