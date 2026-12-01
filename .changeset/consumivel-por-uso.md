---
'@adatechnology/game-items': minor
'@adatechnology/game-items-goods': minor
---

Item consumível por uso (`ItemDef.consumable`, `consumable.ts`): o que ele tem novo (gramas ou mililitros), a dose de um uso e o peso da embalagem. `takeDose` tira
uma dose (ou a que a ação pedir), dá o resto na última e recusa quando acabou (`empty`); `barScale` diz o tamanho da barra gasta (o volume acompanha o que sobrou),
`consumableMassKg` a massa atual e `remainingShare` quanto sobrou. O catálogo dá sabonete (barra de 100 g, 1,5 g por banho), shampoo (300 ml, 8 ml por lavagem) e
pasta de dente (90 g, 1 g por escovação), com a massa cheia igual ao peso do item.
