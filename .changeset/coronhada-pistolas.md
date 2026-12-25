---
'@adatechnology/game-weapons': minor
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
---

Coronhada em toda pistola e revólver de `HANDGUNS`: `whipOf` (tempos, velocidade e energia pelo peso da arma), ação `whip` da arma na mão, com som, e na sala de tiro a tecla G, que bate na região do corpo sob a mira, dá o passo que falta e recua depois. Marca de golpe contundente na pele do manequim: `bluntWoundOf` (`game-characters`) e `mannequin.holes.addBlow` desenham o hematoma, que passa de vermelho a roxo, e, sobre o crânio, o corte que sangra. Corrigido: ao trocar de clipe, a mistura partia de uma pose que já tinha a inclinação do olhar e a do golpe, e o tronco mergulhava ao começar ou parar de andar olhando para baixo. A mão que solta a arma desce e volta dobrada (`HeldTool.released.folded`), e quem bate firma os pés (`RoomPlayerShove.planted`): com W apertado o corpo entrava em quem apanhava.
