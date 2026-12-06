---
'@adatechnology/game-player': minor
'@adatechnology/game-test-room': patch
---

A mão fecha no que está no punho, não na caixa do item: `gripSectionsOf` mede a seção do desenho no meio de cada eixo e `gripOfItem` (opção `sections`) usa essa seção para a profundidade e o fechamento dos dedos. Um item de cabo comprido (o desentupidor) tinha a caixa da largura da cabeça e os dedos ficavam abertos longe do cabo. A sala de testes mede e passa as seções ao pegar uma peça.
