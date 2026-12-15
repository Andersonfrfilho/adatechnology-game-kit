---
'@adatechnology/game-destruction': minor
'@adatechnology/game-urban': minor
'@adatechnology/game-urban-three': patch
---

Postes de concreto armado sob tiro, explosão e batida: lascam, mostram o vergalhão, perdem seção e caem com o que carregam.

- `game-urban`: o mastro de concreto é armado (`riser_mast` ganha a gaiola) e moldado em trechos que são peças estruturais (`castInStretches`, `CAST_STRETCH_SIDES`, NBR 6118 22.4); o mastro de quatro lados colide como caixa quadrada, onde está desenhado; os vãos dos fios se prendem ao trecho da altura deles (`partHolding`).
- `game-destruction`: o bloco de uma peça moldada mais rasa que ela (`units.size[2]`) é uma camada (`unitGrid(..., depth)`): o tiro arranca o cobrimento e segue para o bloco de trás, nunca abre um túnel de face a face; o tiro procura o bloco onde entrou um pouco para dentro da face (o arredondamento perdia os blocos dos pilares de 15 cm); uma peça moldada em blocos quebrada por um golpe não fica de pé como gaiola nua: o que estava em cima apoia nos vergalhões e cai para o lado do golpe.
- `game-urban-three`: desenha os trechos do mastro e prende os vãos ao trecho certo.
