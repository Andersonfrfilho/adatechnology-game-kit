---
'@adatechnology/game-characters': minor
---

O que um corpo ferido ainda consegue fazer, conforme o lugar da ferida: `createWoundCapabilities` soma as feridas por região (tiro, corte, golpe, queda) e diz como ele anda (normal, manca, arrasta a perna, rasteja), se corre e a que velocidade, o que cada mão segura, se cada braço levanta a arma, a recarga com uma mão, o tronco curvado com a mão na ferida e o cambaleio. Cura com o tempo e com curativo ou tala; membro perdido não volta. `woundSeverityOf` dá a gravidade de uma ferida e `readBody` lê o corpo de segmentos ou de regiões. Só a regra: nenhum corpo muda de comportamento. Os números ficam em `data/wound-capabilities.json` e cada jogo troca os seus.
