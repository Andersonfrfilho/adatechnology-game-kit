---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-weapons-three': minor
---

Meia-volta mirando: com a pistola na mira, S duas vezes rápido vira o corpo 180° (S segurado continua recuando de frente para o alvo). A arma recolhe à guarda, a cabeça vira primeiro, depois o tronco e o quadril, os pés dão a volta em passos sem deslizar, e a arma volta à mira olhando para trás, em cerca de um segundo, à vista o tempo todo em primeira pessoa (`FirearmInHand.lead`); a câmera gira junto nas duas visões, somada ao mouse, e nenhum tiro sai no caminho. Vale com uma mão, duas, par de pistolas ou escudo, de pé, andando para a frente ou de costas, agachado ou ajoelhado (levanta ao agachado, gira e volta ao joelho); sentado no calcanhar e deitado não. Em primeira pessoa, com o tronco inclinado, a pistola fica mais ao centro e a mão de apoio alcança o cabo. A regra e a pose são genéricas (`skeleton.createAboutFace`, `skeleton.createAboutFaceBody`, números em `ABOUT_FACE`) e servem a outra arma trocando só a guarda; a ligação ao boneco é `createAboutFaceTurn`, e o estande recebe `player.turnView`.
