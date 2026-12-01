---
'@adatechnology/game-vehicles': minor
'@adatechnology/game-vehicles-three': minor
---

A fumaça do motor não atravessa mais o capô fechado. O cofre do motor é um espaço fechado para os efeitos do host, como a cabine: `bayEnclosure`,
`trackBayEnclosure`, `bayBoxOf` e `BAY_LEAK` (`game-vehicles`) e a declaração `<id>/bay` em `game-vehicles-three` (`cabin-smoke`). Com o capô fechado a
fumaça e o vapor nascem embaixo da tampa (`underLid`, `UNDER_LID`) e saem pelas frestas de verdade: a grade de ventilação junto ao para-brisa, as
frestas dos para-lamas e a grade da frente. Com o capô aberto ou arrancado, sobem direto. A causa era a fonte nascer acima da chapa do capô.
