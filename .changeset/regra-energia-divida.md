---
'@adatechnology/game-destruction-three': patch
---

O empurrão que começa a queda do que ficou sem pé ou sem chão (`goOverIfBalanced`, `checkUndermined`) não cria mais energia. O ponto do empurrão de
`goOverIfBalanced` é medido a partir do centro em volta do qual o impulso gira a peça (`PieceSystem.centerOf`), não do centro das caixas desenhadas: a mesa
de 4,4 m deitada de lado era empurrada com um braço de 2,25 m onde o alcance é 1,17 m. E a velocidade do empurrão deixa de ser 0,6 m/s fixos: é
0,13·√(g·h), h a altura do centro sobre o chão dos pés (número de Froude constante), então a fração da queda que ele dá é a mesma em todo tamanho. O 0,13 dá
os 0,6 m/s de antes no centro mais alto do catálogo (pérgola, 2,06 m): nenhuma peça no tamanho do catálogo é empurrada mais forte; as baixas, mais devagar
(uma cama, 0,26 m/s).
