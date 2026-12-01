---
'@adatechnology/game-characters-three': patch
---

Em primeira pessoa, olhando para baixo, o corpo aparece inteiro: o peito, a barriga e, agachado ou sentado, as coxas e os joelhos, sem o quadril sumir e o topo das coxas aparecer como dois discos. O corte do tronco era um plano infinito 4 cm à frente dos olhos: tirava todo o tronco de um corpo normal e o quadril junto, deixando à mostra as tampas das coxas. O corte agora é um plano que passa pela própria câmera e pela junta do pescoço (`createEyeClip({ roots, neck })`): tira só o que a cabeça esconde dos olhos (a nuca e o alto do colarinho) e, por passar pela câmera, nunca deixa ver o lado de dentro de uma peça. Tronco, quadril e pernas levam os mesmos cortes; o corte de lente continua. `EYE_CLIP_AHEAD` e as opções `front`, `behind` e `lensRoots` saem.

Olhando para baixo, o pescoço dobra para a frente na base (`neckBendFor`, até 50°, a amplitude de flexão cervical), na mesma proporção do olhar: a cabeça e o olho giram em torno da base do pescoço, o olho sai à frente do peito e, em pé, o jogador vê as coxas e os pés. Olhando reto ou para cima o olho fica exatamente onde estava.
