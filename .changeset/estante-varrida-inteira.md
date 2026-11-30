---
'@adatechnology/game-destruction-three': patch
---

Peça de várias partes (estante, armário, box de chuveiro) só é varrida pelo motor (linear cast do Jolt) enquanto anda num passo fixo mais que três quartos da espessura dela inteira. Antes toda peça era varrida o tempo todo, e o Jolt mede um corpo composto pela parte mais fina: a estante de tábuas de 2 cm era varrida como se tivesse 2 cm a cada passo da queda, e entre dois corpos varridos que se tocam (a estante e os livros nela) o Jolt leva um até o encontro sem resposta. A estante parava de ir para onde caía e seguia girando, e o fundo e as tábuas passavam pelos livros (14 a 17 cm). Peça de uma parte só (livro, puxador, lasca) continua varrida sempre, como antes.

O chão padrão do motor (onde o host não diz a superfície) passa a ter o amortecimento de rolamento que o kit promete para um piso duro (`GROUND_ROLLING_DAMPING`, 0,3/s), como no solver leve. Antes só o amortecimento da própria peça a freava: um cano de aço solto do chuveiro rolava mais de 8 s no piso.

Peça cuja última parte desenhada se foi (quebrou, virou cinza ou derreteu) sai do motor. Antes ela mantinha o corpo, a caixa do que tinha sido, sem nada desenhado: o fundo da estante caída de frente ficava 26 cm no ar sobre os livros já quebrados.
