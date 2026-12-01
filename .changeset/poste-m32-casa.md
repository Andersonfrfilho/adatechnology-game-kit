---
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-interactables': minor
'@adatechnology/game-test-room': patch
---

Padrão de entrada sob AK e M32 na casa completa: o pé do poste é o próprio pilar, a granada não atravessa mais o poste, os estilhaços de uma granada que explode no buraco cortam o aço, e as marcas seguem a superfície curva.

- game-interactables: `castWithMember` (com `wrapsMember` e `endsMember`): o colar e o pé ou o topo desenhados num trecho de pilar são a mesma concretagem dele.
- game-destruction: balas e estilhaços que cruzam uma gaiola nua (`stripped`) cortam as barras que atingem; ela segura pelo que sobra e, sem barras, cai o que estava sobre ela. `RaycastOptions.body` — o raio de um corpo em voo bate no miolo atrás do cobrimento que saiu e nos vergalhões de pé na faixa cortada; o raio que começa dentro de um buraco (uma carga que explode ali) encontra a peça a partir de onde sai.
- game-destruction-three: a marca (furo, lasca, sombra do vão) numa face curva é assentada sobre ela, sem sair da silhueta.
- game-test-room: o voo das granadas e foguetes usa `body: true`.
