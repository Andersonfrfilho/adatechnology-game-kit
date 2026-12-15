---
'@adatechnology/game-floorplan-structure': minor
'@adatechnology/game-floorplan-three': patch
---

Portões do lote passáveis e pendurados nos pilares do muro.

- O portão basculante tem no mínimo 2,25 m até o eixo (`lotGateLeafHeight`) e aberto fica deitado no alto: passa uma pessoa em pé e os carros e picapes da frota.
- O portão de correr perde a viga sobre o vão e o poste que atravessava a folha; onde a folha não tem lado livre (cruzaria o portão de pedestre, mesmo fechada) ele é construído basculante (`lotGateModel`).
- Os dois lados de cada portão são pilares da estrutura (`lot_column_gate_*`), com broca e chapim; o `gate_post` que era desenhado em volta do pilar do muro saiu.
- A cinta do muro é rebocada como o muro (aparecia como uma faixa cinza sob o chapim).
- Sem frota de veículos, o carro da planta não é desenhado e agora também não colide.
- O toco de muro que cabia inteiro dentro do pilar do portão deixou de existir, então a numeração das cintas (`lot_bond_beam_*`) muda nos lotes que tinham esse toco.
