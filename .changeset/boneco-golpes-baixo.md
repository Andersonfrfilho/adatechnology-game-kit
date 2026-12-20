---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
---

Golpes por baixo no modo jogar do boneco. O lutador lê a guarda do jogador: contra a guarda alta, ele testa com um soco no rosto e, depois que a guarda o para (ou depois de dois socos no rosto bloqueados), mira o estômago ou as costelas (o lado aberto), alternando os dois, e emenda a combinação: corpo e depois rosto. Com o botão direito e o olhar para baixo, o jogador baixa a guarda: os antebraços cobrem o tronco, e o golpe baixo para no antebraço. Olhando para baixo, o jogador também soca o estômago ou as costelas do corpo, e o lutador baixa o cotovelo quando lê o golpe. As reações: no golpe no estômago o tronco dobra para a frente e a mão vai à barriga; no golpe nas costelas o tronco inclina para o lado atingido. Em primeira pessoa, a vista dá um tranco para baixo no golpe no estômago (`RoomBodyHit.fold`, `blowJoltOf`). A lógica fica em `game-characters`: `guardLevelOf`, `blowHeightFor`, `bodyComboOf`, `lowGuardPoseOf`, `lowBlockPointOf` e `createBodyBlowLayer`.
