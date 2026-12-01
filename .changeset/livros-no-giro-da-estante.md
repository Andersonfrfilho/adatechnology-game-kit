---
'@adatechnology/game-physics-jolt': patch
'@adatechnology/game-physics': patch
---

Um passo fixo é cortado em quantos passos o giro pede (nenhum menor que 1/960 s) enquanto um corpo gira contra um corpo que se move e que ele toca mais do que a parte mais fina dele num passo: os livros
de uma estante empurrada com força não entram mais nas prateleiras (7 a 16 cm antes, até 0,6 cm agora a 1400 N·s, com passo fixo de 1/60 e 1/120 s e a 60, 30 e 15 quadros por segundo). O
corte é feito com passos do próprio adaptador, não com os passos de colisão do Jolt, que contavam o tempo para dormir só pelo último deles: com eles um corpo parado
em qualquer lugar do mundo dormia quatro vezes mais tarde.
