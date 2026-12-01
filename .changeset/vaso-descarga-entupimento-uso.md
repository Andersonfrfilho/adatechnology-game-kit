---
'@adatechnology/game-contracts': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-household': minor
'@adatechnology/game-interactables-three': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-items-goods': minor
'@adatechnology/game-items-three': minor
---

Vaso sanitário com sifão de verdade. `BasinSpec.drain` (`createBasinDrain`): a água parada fica no selo do sifão; a descarga despeja a caixa pela borda, o nível sobe, escorva o sifão, a bacia gira e desce abaixo do selo, e o tubo de enchimento traz a água de volta enquanto a caixa enche de novo (20 s). O que está na bacia (cocô, papel, objeto solto) gira com a água e desce ao sifão pelos litros que ele puxa; coisa mais larga que a passagem do sifão (5 cm) entala, e mais dejeto mole do que uma descarga leva compacta: o sifão entope e a descarga seguinte sobe além da borda e vaza no chão (`ItemControlsHost.spill`, poça de esgoto). O desentupidor (item novo `plunger`, uso `plunge`) quebra o entupimento compactado em poucos golpes e puxa o objeto entalado de volta para a bacia; a água desce. Fazer 1 e 2 (`relieve`) dependem do corpo: homem urina em pé de frente para o vaso com tampa e assento levantados (assento agora é peça com dobradiça), mulher urina sentada, os dois evacuam sentados; o que o corpo deixa cai na água ao fim. `ItemControlResult.body` diz à sala o que o corpo faz (sentar no assento, ficar em pé no ponto, bombear), `createBodyActions` da sala anima, e o avatar ganha as poses `fixture` (`relieve_stand`, `plunge`) e `sex`. A água da bacia é o recipiente do `game-fluids` da sala (`setBasin`), o objeto engolido sai pelo ralo (`swallow`).
