---
'@adatechnology/game-kit-scene': patch
---

O topo cortado de um poste (ou de uma árvore) da rua fica onde estava no quadro do corte, em vez de saltar 4,19 m e ficar parado no alto.

- Causa: a rua (`street-site.ts`) dá à sala uma caixa da altura inteira do poste (e do tronco da árvore) como corpo fixo do motor, e a mantinha enquanto a peça do pé (`mast`, `trunk`) estivesse de pé. Depois do primeiro toque o renderer já desenha o poste como objeto próprio e o colide pelas peças desenhadas; a caixa ficava ao lado como corpo invisível. O topo cortado nascia dentro dela, o motor o tirava de lá (para cima, 4,19 m no corte de `mast_1`; 0,30 m de lado no corte do pé) e ele ficava apoiado nela.
- Correção: a caixa só existe enquanto as instâncias (poste) ou o lote mesclado (árvore) desenham o objeto. `KitPoleDestructionPort.isDrawn` e `StandingTrees.isDrawn` dizem quando o desenho próprio assumiu; a partir daí ele não tem caixa da rua.
- Teste: `tests/street-cut-top.test.ts` (o poste e a árvore tocados saem da lista de caixas; o topo cortado de um poste fica onde estava no quadro do corte e nunca sobe). Reprova no código antigo (0,36 m de salto).
