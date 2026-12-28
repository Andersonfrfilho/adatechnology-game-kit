---
'@adatechnology/game-characters': minor
---

O que um corpo ferido ainda consegue fazer, conforme o lugar da ferida: `createWoundCapabilities` soma as feridas por região (tiro, corte, golpe, queda) e diz como ele anda (normal, manca, arrasta a perna, rasteja), se corre e a que velocidade, o que cada mão segura, se cada braço levanta a arma, a recarga com uma mão, o tronco curvado com a mão na ferida e o cambaleio. Cura com o tempo e com curativo ou tala; membro perdido não volta. `woundSeverityOf` dá a gravidade de uma ferida e `readBody` lê o corpo de segmentos ou de regiões. Na cabeça vale a soma: um soco só não faz nada, e os seguintes no mesmo lugar fazem cambalear, com teto de segundos. Uma pancada fraca não desfaz o curativo (`treatmentHolds`). Este módulo é só a regra: quem a aplica no corpo é o andar do ferido (`createWoundGait`) e o jogo. Os números ficam em `data/wound-capabilities.json` e cada jogo troca os seus.
