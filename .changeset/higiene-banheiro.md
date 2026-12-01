---
'@adatechnology/game-items': minor
'@adatechnology/game-items-goods': minor
'@adatechnology/game-items-three': minor
'@adatechnology/game-fluids': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-three': minor
'@adatechnology/game-interactables-household': minor
'@adatechnology/game-test-room': patch
---

Higiene no banheiro. Modelos do sabonete (barra de cera), shampoo (frasco de plástico que fura e vaza), pasta de dente (tubo) e escova; líquidos `shampoo` e
`toothpaste`. Usos na mão `lather_body`, `shampoo_hair`, `brush_teeth` e `wash_hands`, com as ações `dose`, `lather`, `rinse`, `spit`, `dry` e a superfície de cada
uma. O corpo ganha as poses `body` (ensaboar antebraço, peito e barriga) e `scalp` (as duas mãos no alto da cabeça) e a espuma por superfície (`AvatarUpdate.foam`).
O box vem com sabonete e shampoo na prateleira e a pia do banheiro com sabonete, escova e pasta deitadas e um copo, como conteúdo explícito do construtor
(`ctx.container({ contents })`, que a lista de uma planta só substitui nas posições que preenche). Item deitado num encaixe (`SlotSpec.lay`, `laidSize`,
`placeOnSlot`). Usos `wash` no box (`lather_body`, `shampoo_hair`, só com o chuveiro ligado) e na pia (`wash_hands`, `brush_teeth`).
