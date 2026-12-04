---
'@adatechnology/game-physics': minor
'@adatechnology/game-physics-jolt': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-vehicles-three': patch
---

Corrige a regressão do #779: as caixas substitutas (camada `vehicleProxy`) passam a morar no motor, e todo corpo dinâmico da camada `vehicle` as ganha, venha de `createBody` ou de `createVehicle`. Antes só os carros do `createPhysicalCar` tinham caixas, e o destroço atravessava os veículos do `game-vehicles-proving`. Contrato novo: `StandInBox`, `PhysicsWorld.setStandIns` (as caixas do host, no lugar da caixa em volta do casco) e `standInOf` (o corpo das caixas); `createProxyFollower` só entrega as caixas do veículo. O corpo das caixas nasce com o casco: cada casco custa um corpo a mais no motor, que conta em `maxBodies` (N carros precisam de 2N corpos) e ocupa nós da broadphase (com 200 carros, uma página de 32 KB do alocador de nós do Jolt); o limite de corpos aparece na chamada que fez o casco. As caixas acompanham `restoreState`, um casco acordado posto longe e a forma nova do casco (nova massa; sem caixas nomeadas, um corpo novo com a nova caixa em volta, que herda os pares ignorados). `readAwakeBounds` não lista as caixas. `sleepEarly` olha só os corpos acordados (lascas dormindo não custam nada por passo). `EngineStatics.has`/`covers` não contam as caixas como peça desenhada, e uma peça que muda de tipo ganha corpo novo na camada certa.
