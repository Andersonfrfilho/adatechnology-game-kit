---
'@adatechnology/game-vfx': minor
'@adatechnology/game-test-room': patch
---

Rastro de fumaça dos foguetes: `smoke_trail` é um emissor novo do `game-vfx` (`play('smoke_trail', ponto, { track })`), que deixa a fumaça 3D do mundo ao longo do caminho do que voa, um sopro a cada 25 cm do caminho andado no quadro (sem buraco por mais rápido que seja), com o espaçamento dobrando a cada 160 sopros para caber no pool num voo longo. A sala toca o rastro em todo foguete com motor (RPG-7, M72, AT4, Carl Gustaf) enquanto o motor queima.
