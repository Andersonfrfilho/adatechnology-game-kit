---
'@adatechnology/game-characters-three': minor
---

Níveis de detalhe e envio parcial dos ossos no manequim da GPU (multidões e hordas).

- O assado termina com 3 níveis de detalhe (`MANNEQUIN_LEVELS`, um por fatia): os mesmos vértices agrupados em células de 4,5, 6 e 12 cm dentro das regiões dos ossos (os dedos se juntam à mão), sem misturar cores (cabelo e couro cabeludo, olhos e rosto, roupa e pele) nem, no nível 1, os dois lados de uma casca fina; cada grupo desenhado por um dos próprios vértices, então o nível mantém os ossos e os pesos do ajuste; as dobras que o colapso deixa (dois triângulos no mesmo plano, um sobre o outro) saem pela guarda de z-fighting do kit, e os triângulos sem área também. Homem médio: 54.028 triângulos cheio, 4.976, 1.553 e 501.
- O lote desenha cada corpo no nível da sua distância à câmera (`commit(count, view)`; cheio até 8 m, depois 20 e 50 m, faixa de 10 % para não piscar na borda), uma chamada por superfície e nível com corpos; só os 20 corpos em movimento mais perto ficam no nível cheio (`fullBudget`, contado na multidão inteira, com faixa de um quarto para não trocar), os outros no nível 1; cadáver (`setStill`) um nível abaixo; `createMannequinCrowd().commit(view)`, a horda e a rua passam a câmera.
- A textura de ossos sobe só nas linhas escritas entre os corpos desenhados (um `texSubImage2D`), nada quando nada mexeu; antes subia inteira a cada quadro (5,8 MB por lote).
