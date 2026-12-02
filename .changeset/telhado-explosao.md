---
'@adatechnology/game-destruction': minor
'@adatechnology/game-floorplan-structure': minor
'@adatechnology/game-floorplan-three': minor
---

Granada no telhado abre um buraco do tamanho do alcance dela, não uma faixa de 4,4 m, e a madeira que sobra não fica pendurada numa parede distante.

- game-floorplan-structure: as telhas de cada vão entre tesouras são assentadas em faixas de até `ROOF_PATCH` (0,6 m) subindo o caimento, cada uma do vão inteiro e apoiada nas duas tesouras dele (`roof_<lado>_<vão>_<faixa>`); o peso por metro quadrado é o mesmo.
- game-destruction: a explosão só afrouxa, numa peça mais comprida que o trecho que ela quebra (`2 × BREACH_BLAST_REACH × ∛kJ`), as juntas dentro desse trecho, não as pontas da peça (a peça curta, como uma almofada, continua saindo inteira): uma granada no meio de um caibro não solta mais os parafusos dele no frechal e na cumeeira (nem as telhas a metros dali), e o vão inteiro não cai.
- game-floorplan-three: cada trecho da madeira do telhado é pregado no que ele apoia (`RoofTimberPiece.rests`, `RESTS_ON`: ripa nos caibros, caibro nas terças, terça nos pontaletes) em vez de num muro a até 3 m; só o frechal procura a parede embaixo (0,3 m). `PieceHold.restsOn` serve a qualquer peça que se apoie em outras.
