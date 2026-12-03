---
'@adatechnology/game-vehicles': patch
'@adatechnology/game-vehicles-three': patch
---

O jogador entra no carro na sala: cada item da área de veículos traz o banco do motorista (ou do piloto, em aviões e helicópteros) e `room.sit` senta nele. O quadril de um banco desenhado num grupo vai para o quadro do veículo pelas matrizes locais, e não depende mais de quem atualizou as matrizes antes da primeira leitura de `seats`.
