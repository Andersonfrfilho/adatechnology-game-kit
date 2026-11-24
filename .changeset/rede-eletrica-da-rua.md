---
'@adatechnology/game-urban': minor
'@adatechnology/game-urban-three': minor
'@adatechnology/game-floorplan-structure': minor
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-floorplan-interactables': patch
---

Rede elétrica da rua no padrão brasileiro. `game-urban`: poste de distribuição `concrete_distribution` (10,5 m, cruzeta com três isoladores da média tensão, transformador opcional, armação secundária de quatro roldanas, braço de iluminação, braçadeira de telecom) e `urban.power` (`attachments`, `draw`): os vãos ligam cada condutor ao mesmo condutor do poste seguinte, com flecha, em três partes `wires` (uma draw call por tipo). `game-urban-three` desenha `wires` como `LineSegments`. `game-floorplan-structure`: com `streetPoles` a entrada é um poste padrão de 6 m atrás do medidor (ou um pontalete na fachada), o ramal amarrado a 5,7 m e o eletroduto descendo até o medidor (`serviceEntrance.street`). `game-floorplan-three` desenha esse poste sem cruzeta e exporta `serviceDropPoint`/`SERVICE_DROP_SAG`. `game-floorplan-interactables` não cria mais o poste com cruzeta e segundo medidor nessa entrada.
