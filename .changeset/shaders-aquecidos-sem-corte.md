---
'@adatechnology/game-render-three': patch
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-vfx-three': patch
---

O aquecimento de shaders desenha efeitos e cena sem corte de frustum (o corte volta mesmo se o `stop` do efeito lançar erro), toca os efeitos em cada estado de névoa e nomeia pela chave do three (`linkedKeysSince`) os programas que ainda ligam depois dele. As marcas de pedra, placa e arranhão nascem com a cor por instância; os probes da destruição incluem a lasca de pano rasgado e o material do hospedeiro com cores por vértice.
