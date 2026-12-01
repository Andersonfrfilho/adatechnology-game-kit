---
'@adatechnology/game-kit-defaults': minor
'@adatechnology/game-test-room': minor
---

Switch "Placa de vídeo: economia / alto desempenho" na BANCADA da sala (recarrega pedindo a GPU escolhida e mostra a que entrou de fato); o kit cria o renderer
pedindo alto desempenho por padrão (`KitWorldOptions.powerPreference`). Quando o navegador ignora o pedido (o Chrome no Linux), o switch diz isso e dá o comando
testado para abrir o Chrome na NVIDIA, com botão de copiar. Uma sala que não consegue criar o contexto WebGL diz isso na tela de carregamento (`explainingBootErrors`).
