---
'@adatechnology/game-contracts': minor
'@adatechnology/game-crowd': patch
---

A explosão empurra na direção da onda, não mais só na horizontal. `blastDirection` (novo, `game-contracts`) soma o impulso da onda direta (raio da carga ao peito) e o da onda que o chão reflete, vinda da imagem da carga sob o chão com 0,8 da carga (explosão de superfície = 1,8 vezes a carga em chão comum, UFC 3-340-02, cap. 2). Carga no chão perto do corpo joga para cima (8 kg a 1 m: 48°, o centro de massa sobe ~3,5 m); carga na altura do peito empurra de lado (14–22°); longe, o corpo é varrido rente ao chão. A velocidade é a mesma de antes (`blastBodySpeed` no peito): só a direção mudou. `knockOf` usa a regra com o chão sob os pés (o `lift` padrão de `DEFAULT_BLAST_IMPULSE` passa de 0,15 para 0, e entra `groundReflection`); `blastShove` usa a mesma regra quando o alvo diz o `ground` (sem ele, a direção é a de antes), e a multidão passa o chão de cada pessoa.
