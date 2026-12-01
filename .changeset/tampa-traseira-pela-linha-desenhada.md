---
'@adatechnology/game-vehicles': minor
'@adatechnology/game-vehicles-fleet': patch
---

A folha traseira de um veículo abre pelo que o modelo desenha, não pela caixa da zona de dano. `lidOpeningOf` (novo, puro) diz o tipo da folha, o recorte, a dobradiça, o ângulo e o espaço do porta-malas: tampa de sedã pela linha da tampa (`VehicleMeta.lidSeam`, gravada por `K.lid`) com a dobradiça no deck; tampa de hatch e de SUV com o vidro traseiro e a moldura dele, dobradiça no teto; tampa da caçamba (`hinge: 'down'`) com a dobradiça no piso, baixando até ficar nivelada, fechada como toda folha. O forro do porta-malas é medido dentro da lataria (atrás da pele traseira, sob o deck, entre as laterais e as rodas) e não aparece onde o veículo não cobre. `cutPanel` aceita uma região (`CutPanelOptions.region`).
