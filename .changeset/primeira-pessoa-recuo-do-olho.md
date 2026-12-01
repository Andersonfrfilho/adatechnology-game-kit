---
'@adatechnology/game-characters-three': patch
'@adatechnology/game-test-room': patch
---

Quando algo fica mais perto do meio do jogador do que o olho, a sala recuava a câmera em linha reta até o meio, na altura do olho, e ela podia entrar no tronco ou ficar sobre a abertura do colarinho (que o pescoço fecha e a primeira pessoa esconde), mostrando o corpo por dentro. Agora quem recua o olho é o próprio corpo (`PlayerAvatar.eyeWithin`, `RoomAvatar.eyeWithin`): primeiro o pescoço endireita, depois as costas, o olho girando em torno do quadril até no máximo ficar sobre ele. O tronco do jogador ganha tampa no colarinho e na barra (`closeTrunk`), feitas do próprio perfil do tronco.
