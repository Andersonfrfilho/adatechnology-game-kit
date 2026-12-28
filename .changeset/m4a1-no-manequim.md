---
'@adatechnology/game-weapons-three': minor
---

M4A1 com desenho próprio (`rifle-m4a1.ts`): guarda-mão de trilhos, coronha que recolhe e as peças do contrato em pivô próprio (ferrolho, alavanca, retém, botão do carregador, seletor). Na troca com a arma seca, a palma solta o ferrolho no retém (`ModelParts.boltCatch`) quando ele fica preso atrás.
A tampa da janela de ejeção (`ModelParts.portCover`) fica fechada e abre sozinha quando o ferrolho anda. Arma cujo contrato diz `closes: 'handle'` termina a recarga vazia puxando a alavanca e soltando.
