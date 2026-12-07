---
'@adatechnology/game-characters-three': patch
---

Fechar os dedos na coisa segurada (`createFingerWrap`) custa uma fração de quadro: o fechamento fica guardado por pose relativa, a busca se reparte em vários quadros por um orçamento de unidades (`FINGER_WRAP.budget`) e mantém as pontas fora da arma enquanto anda, peças que são caixas viram 12 triângulos e cada peça passa por uma caixa no quadro da mão antes da grade. Recarga da M240B em 1ª pessoa: de 4,3 ms por quadro na média (pico 56 ms) para 0,1 ms (sob carga). `FINGER_WRAP` e `FINGER_WRAP_WORK` saem em `/testing`.
