---
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-weapons-three': minor
---

O cano da arma na mão aponta para o que a mira cobre. `ModuleHost.aimTarget()` (novo, opcional) diz onde a linha da mira encontra o mundo (o raio do olho na 1ª pessoa, o da câmera de ombro na 3ª); a sala de teste o empresta (`body-frames.ts`, um raio por quadro) e o `game-weapons-three` gira o que atira (`turnBoreOnto`) em volta do ponto do cano junto da empunhadura até a linha do cano passar por esse ponto, nas duas câmeras e em toda mira; duas armas convergem nele. Mirando pela alça o cano fica paralelo sob ela, e a arma em recarga (ou o arco sem puxar) sai da mira aos poucos. Antes a arma ficava paralela à mira fora da linha do olho (e pistola, submetralhadora curta e duas armas seguiam só metade da inclinação): o cano passava ao lado da mira (até 51° a −70°) e o traçante saía da boca em ângulo com ele.

Os lugares das mãos são assentados na arma com o grupo da mão em repouso: a palma no meio de uma peça (o punho do arco) saía pela face que o giro da arma anterior escolhia, e o arco depois de uma arma girada ficava 7,6 cm fora da pegada dele.
