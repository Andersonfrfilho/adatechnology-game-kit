---
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

O pé de quem anda não entra na parede ao lado: o corpo pergunta à sala se há lugar (`RoomAvatarState.hasRoom`, `Player.hasRoom`), que só conta o que é sólido (parede, móvel, veículo), nunca quem está em pé ou caído ali. A vista de quem gira de joelho ganha e perde velocidade aos poucos.
