---
'@adatechnology/game-characters': patch
---

O braço do boneco não entra mais no próprio tronco nas interações (aperto de mão, abraço, aceno, conversa).

- Causa: o IK dos contatos mantinha o braço fora do parceiro, nunca do tronco do próprio corpo, e só os pontos do cotovelo, antebraço e mão eram vigiados (o braço superior não). Em corpo largo (IMC alto) e em criança o braço superior saía de dentro do tronco. O gesto do abraço também soltava os braços a 12 graus fixos, menos que o braço em repouso do corpo largo.
- Correção: o solver evita o tronco do próprio corpo (a casca do `game-characters`), com pontos ao longo do braço superior, e deixa cada ponto afundar só o que afunda em repouso (`armRestPress`); o gesto do abraço solta os braços a no mínimo `armRestAbduction`. Verificação nova `self` em `checkInteraction` (todas as interações, todos os quadros).
