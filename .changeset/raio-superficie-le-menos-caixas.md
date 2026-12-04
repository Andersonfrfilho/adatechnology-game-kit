---
'@adatechnology/game-vehicles': patch
---

O raio na superfície desenhada do veículo lê menos caixas para achar os mesmos triângulos. O índice ganhou uma caixa para cada 4 triângulos, mantida junto com a do bloco (a amassada atualiza as duas), e uma árvore de 8 em 8 acima dos blocos no lugar dos grupos de 16. O teste da caixa é a mesma conta do three.js r160 feita sobre números soltos. A esfera e a inversa de cada malha ficam guardadas enquanto a matriz e a esfera da geometria não mudam em nenhum número. Na fumaça de um carro em chamas, cada passo lia 25,4 caixas e agora lê 10,7. Os acertos são os mesmos, acerto por acerto.
