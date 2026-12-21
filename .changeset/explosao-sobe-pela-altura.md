---
'@adatechnology/game-contracts': minor
'@adatechnology/game-crowd': patch
'@adatechnology/game-destruction-three': patch
---

A explosão empurra na direção da onda, não mais só na horizontal. `blastDirection` (novo, `game-contracts`) é um modelo de jogo inspirado no método da imagem: soma o impulso da onda direta (raio da carga ao alvo) e o da onda que o chão reflete, vinda da imagem da carga sob o chão com 0,8 da carga (fator 1,8 da UFC 3-340-02, cap. 2, para carga de superfície em chão comum; 2,0 em chão rígido). Carga no chão perto do corpo joga para cima (8 kg a 1 m: 48°); na altura do peito empurra de lado (14–22°); longe, varre rente ao chão. Limitação: na região de reflexão de Mach (longe de carga elevada) o modelo superestima a subida (cerca de 10° a 5 m de uma carga na altura do peito).

- Carga acima do alvo empurra para baixo; num corpo apoiado essa parte vai para o apoio (`restingVelocity`): o corpo cai ou é esmagado onde está, sem velocidade para dentro do chão. Dentro da distância de contato (0,3 m) o empurrão encolhe em vez de virar de uma vez, sem salto quando a carga passa pelo alvo.
- Carga enterrada é lida na superfície (`chargeOnGround`), no raio e na distância.
- `knockOf` aceita `ground` opcional (padrão: altura dos pés). `blastShove` usa a mesma regra quando o alvo diz `ground` (a superfície em que ele se apoia) e `BlastShoveOptions` ganha `groundReflection`; sem `ground` a direção é a de antes.
- **Semântica de `lift` mudou**: agora é somado ao y do vetor unitário 3D da onda (antes, ao horizontal "para longe"). O padrão de `DEFAULT_BLAST_IMPULSE.lift` (corpos) passou de 0,15 para 0; o de `DEFAULT_BLAST_SHOVE.lift` (objetos soltos) continua 0,3.
- A velocidade de uma carga até a altura do peito é a mesma de antes (`blastBodySpeed` no peito); acima, perde a parte que vai para o chão.
- A multidão passa o chão de cada pessoa; o renderer de destruição passa a superfície sob cada peça ou móvel apoiado (terreno, topo fixo ou peça), e nada para uma peça no ar.
