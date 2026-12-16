---
'@adatechnology/game-destruction': patch
---

O topo de um poste, pilar ou viga cortado por uma carga cai para o lado em que a carga está, em volta do eixo, e não só ao longo do eixo mais fino da seção.

- Causa: `awayFromCharge` (`world.ts`) dava a direção da onda só pelo eixo fino da peça (`axis[p.thin] = ±1`), certo para parede (uma face) e errado para peça de seção quadrada. A dobra do corte (`leanToward`) herdava essa direção: com a carga em +x ou em +z o poste do kit dobrava sempre para +z, e com a carga em −x, para o sinal do z da carga.
- Correção: para um elemento (`isMember`) a direção é a horizontal do eixo até a carga; parede e painel ficam como estavam. Teste `pole-lean-toward-charge.test.ts` (quatro faces e diagonal) reprova no código antigo.
