---
"@adatechnology/game-physics-jolt": patch
---

`characterSupported` passa a responder não enquanto o corpo ainda sobe de um pulo ou de um empurrão para cima. Apertado entre corpos, ou com dois apertos sem passo de física entre eles, o
`Walker.jump` aceitava um segundo impulso em cima do primeiro (até 3,2 m em vez de 0,81 m). O pulo normal não mudou.
