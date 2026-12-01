---
'@adatechnology/game-vehicles': minor
'@adatechnology/game-vehicles-three': patch
---

Carro parado custa zero e o carro queimado apaga. `game-vehicles`: `engineRunning` no contexto do veículo (o escapamento só solta fumaça com o motor
ligado; `createVehicleDestructible` estaciona o veículo, quem dirige liga); o estado mecânico, a lista de eventos e a lista de malhas do raio são
guardados e só refeitos quando uma peça muda; o laço do quadro anda só pelo que queima, vaza ou desgasta. Emissor com tempo de queima
(`EmitterOptions.burns`, `VehicleEmitter.left`, `SHELL_FIRE`, `burnShare`): o fogo da carcaça queimada baixa e apaga em minutos (cabine 150 s, motor
180 s), a fumaça some aos 300 s e a carcaça fria não emite mais nada. `game-vehicles-three`: a fumaça da cabine e a cobertura de chuva só refazem a conta
quando o carro se move ou uma peça muda; o carro físico parado não refaz as matrizes. O raio curto lê só os triângulos do próprio trecho (`tri-index`).
