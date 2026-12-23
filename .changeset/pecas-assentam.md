---
'@adatechnology/game-physics': minor
'@adatechnology/game-physics-jolt': minor
'@adatechnology/game-destruction-three': patch
---

As peças quebradas assentam. O contato de uma quina arredondada usa a superfície arredondada, a emenda entre duas lajes do piso é piso plano (a lata não salta, a caixa atravessada fica deitada) e o amortecimento do rolamento age em volta do pé da peça (`Rolling.parts`: só as partes redondas rolam). O retalho apoiado num caco e no lado de algo mais alto fica como está, em vez de tombar e ser deitado de novo para sempre.

- Uma peça que ganha outra forma deixa de girar com a medida da forma antiga (a conta era guardada pelo endereço da forma, que o motor reaproveita): a mesma cena sai igual em qualquer máquina.
- Uma pilha posta para dormir não é mais acordada para sempre por um apoio lido de outra pose, nem por uma peça que já ficou parada numa rampa segura por outra.
- O carro que bate em algo fixo entra no máximo 5 cm nele, de onde quer que o último passo tenha partido.
