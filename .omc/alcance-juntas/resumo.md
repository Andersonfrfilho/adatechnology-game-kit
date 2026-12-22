antes (abertura.mjs, main síncrono): areaOpenMs 69127, firstPlayable 2747, ready 6787, pior quadro 693 (janela de play), steady 7 fps
depois (jointReach no worker): areaOpenMs 43580, firstPlayable 3709, ready 80277 (espera os 9 jobs no worker, máquina carregada), pior quadro 928, steady 9.8 fps
jobs characters.joint-reach: 9 enviados, 9 respondidos em worker, 0 fallback, workerMs 22444, mainMs 0 (os ~22 s saíram da thread principal)
Máquina carregada, GL por software: tempos absolutos só comparam entre si. Cauda de long tasks (3 a 10 s) vem de outros trabalhos da abertura (ground-keys 169 s de worker), não do alcance.
