---
'@adatechnology/game-audio': patch
---

Laço de som gravado (fogo, chuva, motor): cada laço sorteia um take quando começa e fica nele, emendando o take em si mesmo com o crossfade; outro laço do mesmo id sorteia de novo. Antes o laço cruzava para outro take a cada passada, e os takes são gravações diferentes (o `fire_loop_01` é um ronco grave de 2,2 kHz de centroide e -19,7 dB RMS; o `fire_loop_03` e o `fire_loop_04` são chiados de 5,3 e 6,6 kHz, até 9 dB mais baixos): o fogo mudava de som do nada aos 23 s.
