---
'@adatechnology/game-characters-three': patch
---

O soco de lado chega à pele quando um dos dois se mexe no contato: o punho acompanha o corpo golpeado, posado depois do jogador no mesmo quadro (`MannequinAvatar.followStruck`), sem passar do alcance do braço nem entrar mais em nenhum dos dois corpos, e o quadro redesenhado não reinicia o movimento das partes moles (`Mannequin.apply` com `frameSeconds` nulo). Quem golpeia ou empurra andando mira a partir da bacia que o passo gira, não da do clipe (o punho ficava até 13 cm fora do alvo, a segunda palma do empurrão até 26 cm); agachado continua como antes.

Limites que restam: andando para a direita (D) a 0,6 m o punho para a até 2,2 cm da cabeça; com a câmera a 60° e o corpo a 0,5 m, em 1 de 20 fases do movimento do corpo ele para a 2,4 cm, porque o braço chega ao alvo e é recuado para não atravessar os corpos (não há movimento a acompanhar); no empurrão andando a segunda palma ainda pode parar a até 11 cm do peito; agachado, o soco mirado na cabeça pode acertar o tronco, até 6,6 cm fora da pele; o punho que só conta pelo toque (parou antes do alvo) não acompanha o corpo.
