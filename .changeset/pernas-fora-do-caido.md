---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Ao socar quem está no chão, as pernas do jogador desviam do corpo deitado: `skeleton.createLegsClear` leva os pés, o giro e o corpo para fora da pele dele (`BodySkin`), quadro a quadro. O jogador escolhe o lugar e o caminho com as pernas fora do corpo, dá um passo para fora quando começa sobre ele, e o corpo devolve ao braço o alcance que os pés novos tiram. Em 144 socos (elder_m e average_f, de 0,5 a 1,0 m, 1ª e 3ª pessoa) a média dentro do corpo cai de 7,9 para 3,4 cm e o pior caso de 15,8 para 11,8 cm; o critério de 2 cm ainda não é cumprido em 104 deles, contados no teste como dívida que só diminui.
