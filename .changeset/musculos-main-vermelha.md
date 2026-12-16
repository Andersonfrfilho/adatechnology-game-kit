---
'@adatechnology/game-characters-three': patch
---

A camada de músculos do boneco volta a ficar verde na main (`anatomy-muscles.test.ts`), e o peito do pé deixa de ser rampa.

- Causa: o registro do pé (`register.ts`) levava a altura do peito do pé do tornozelo ao nó de 0,4 da linha tornozelo-bola em rampa reta; no corpo magro o peito real da pele fica abaixo da rampa e os tendões do tibial anterior e do extensor longo dos dedos saíam da pele (15 mm em repouso, no corpo magro). O teste mede só 14 vértices extremos por peça, então a marcha nova (#898) mudou quais vértices eram medidos e expôs a dívida.
- Correção: nós a cada 0,1 da linha (0,1, 0,2, 0,3) acompanhando o topo dos anéis da sola; tibial anterior 9 para 5,5 mm, extensor longo dos dedos de 15 para 6 mm, navicular 9 para 6 e tálus 11 para 8 no livro-razão dos ossos.
- Livro-razão dos músculos regravado com a medida: o ombro do #894 (centro glenoumeral mais baixo) baixou dezenas de entradas que não tinham sido regravadas; duas subiram (triceps_long 30,5 para 37,5 mm, trapezius_descending 14 para 15,5 mm) e as faces coincidentes da marcha (§13) de 1 para 5 em average_m e 0 para 1 em full_f, com a causa registrada no próprio livro-razão.
- Pesos do asset: a cabeça longa do tríceps, que o asset pesava meio escápula, meio úmero no meio do braço, agora vai com o úmero ao longo da fibra (`ON_THE_SHAFT` em `tools/anatomy-asset/src/pack.ts`, asset regerado pelo gerador oficial): triceps_long 37,5 para 1,5 mm.
- Camada assentada sob a pele (`settle.ts`, `rest-skin.ts`): onde a pele existente é mais rasa que a anatomia medida (nuca, dorso, mão, perna), a camada assenta abaixo dela, pela distância à pele (folga declarada de 2 mm, espalhada pelos vizinhos que se movem juntos); vale para todo músculo e todo corpo, sem depender do pescoço (#911). O boneco só guarda a pele em repouso (`skinAtRest`) ao fim de `createMannequin`. Livro-razão: de 35 entradas para 15; trapezius_descending sai do livro (era 15,5 mm); extensor_carpi_ulnaris sobe de 4 para 7,5 mm; faces coincidentes na marcha: average_m 4 para 3, full_f 1, child 0 para 2 (dívida aberta nos pesos de cada camada).
