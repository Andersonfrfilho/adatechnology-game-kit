---
'@adatechnology/game-vehicles': patch
---

O raio do carro (`surfaceRay`) não refaz mais todas as matrizes do carro a cada raio: só as dos nós cujo transform (ou o do pai) mudou desde o último, e cada malha guarda a esfera no mundo, de modo que o raio descarta as malhas que não alcança sem tocar nas matrizes delas. Os acertos são os mesmos do three.js depois de `updateWorldMatrix(true, true)`. A fumaça de um fogo ao lado do carro pede uns cem raios curtos por quadro: o cenário "derreter" da sala de veículos caiu de 53 s para 33 s, e o trecho síncrono que estourava os 60 s do vitest no CI some.
