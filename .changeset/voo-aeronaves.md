---
'@adatechnology/game-vehicles-driving': minor
'@adatechnology/game-vehicles-three': minor
---

Aviões e helicópteros da frota voam em cena. O `game-vehicles-driving` ganha `createFlightPath` e `createFlyBy` (sem three.js): caminho por pontos de passagem em curva suave, perfil de velocidade (avião mantém a velocidade; helicóptero acelera, freia até pairar e sai), atitude que decorre dele (avião inclina nas curvas e arfa na subida; helicóptero inclina o nariz ao acelerar e rola nas curvas; pairado, oscila de leve), tudo determinístico por semente, entrando e saindo fora da cena. O `game-vehicles-three` ganha `createAircraftFlight`: aplica a pose ao grupo do veículo com interpolação entre passos fixos, gira rotores e hélices (`context.spin`) pela velocidade de voo usando o `kit.tick`, e ao sair esconde a aeronave (para `restart`) ou a libera (`discardObject3D`). A aeronave em voo não tem pegada de navegação nem é peça parada.
