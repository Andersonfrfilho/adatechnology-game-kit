---
'@adatechnology/game-test-room': minor
'@adatechnology/game-kit-defaults': minor
---

O registro diz em que GPU a sala desenha: linha `gpu` no começo da sessão (nome, tipo, WebGL e limites), o nome em toda linha de desempenho e de travada, linha
na BANCADA e aviso `gpu_weaker` com o comando para abrir o Chrome na placa quando a página desenha na integrada e a máquina tem uma dedicada parada (o servidor
de dev informa as placas em `GET /__room-gpus`). O aquecimento de shaders diz se é o da cena carregada ou uma troca de luzes durante o jogo (`KitWarmUpEvent.reason`).
