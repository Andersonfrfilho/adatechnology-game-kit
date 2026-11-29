---
'@adatechnology/game-vehicles': patch
'@adatechnology/game-vehicles-fleet': patch
'@adatechnology/game-vehicles-three': patch
---

Vão da porta aberta sem sobras: a linha da porta é desenhada na borda onde ela abre (`seamOnDoorEdge`) e some com a porta aberta; a pele da porta para onde a lateral dobra para baixo do carro (a soleira fica na carroceria); o vidro fixo pequeno atrás da porta fica; o forro do teto segue um teto que desce até o vidro de trás, numa peça só, e não é casco de colisão (`userData.liner`).

Terceira rodada: a faixa do vão segue o arco da roda em vez de cruzar o pneu; a linha da porta é um fio contínuo sobre a lataria (`userData.doorSeam`, fora dos cascos); o canal do vidro da porta (`userData.doorChannel`) some com a porta aberta; o painel de dentro da porta é o plano reto atrás do forro da cabine (`flat` em `doorShell`, `DOOR_SHELL_MIN_DEPTH`) e a casca fecha só a chapa, não os frisos.
