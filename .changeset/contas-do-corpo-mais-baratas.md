---
'@adatechnology/game-characters': patch
---

As contas pesadas do corpo (clipes de chão, rastejar, encenação dos golpes) somadas, custam na abertura fria do modo jogar cerca de um terço do que custavam (99 s para 34 s de quadro principal numa máquina carregada), com a mesma saída byte a byte: os solucionadores posam de novo só as juntas que cada ângulo move, em vez do corpo inteiro, e não somam as linhas zeradas. Vale também para quem joga sem workers, onde elas rodam no quadro principal.
