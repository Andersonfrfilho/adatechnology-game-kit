---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-crowd': patch
---

As quedas caem no tempo de um corpo real. O nocaute andava pelo quadrado do tempo em ângulo, parava com os joelhos dobrados e descia os últimos 70 cm em 0,11 s: a cabeça chegava a 9,5 a 10,5 m/s, e um corpo de 1,76 m cai a no máximo 7,2 (`sqrt(3 g L)`). O relógio novo (`fall-clock.ts`) mede a altura: a bacia desce com aceleração crescente, nunca acima de 0,85 g, e passa da altura medida no tempo medido; depois quem cai é a cabeça; nenhuma junta passa do limite, com qualquer corpo e semente. Vale para nocaute, rasteira, empurrão e esbarrão que derruba; o chute na virilha continua no ritmo dele. A cabeça do nocaute fica em 5,6 a 6,1 m/s e a queda leva de 0,65 a 0,73 s até a bacia pousar (era 0,55 s). Os joelhos não esperam mais a bacia no meio do caminho e os pés ficam onde estavam na queda de costas (deslizavam meio metro). Na queda de lado do nocaute o joelho daquele lado cede primeiro, o quadril chega ao chão, depois o ombro e por último a cabeça (`ko_give_*` e `ko_hip_*` no lugar de `ko_seat_side_*`). A horda e a rua tocavam o clipe cru e agora usam o movimento do SDK (`fallMotionOf`).
