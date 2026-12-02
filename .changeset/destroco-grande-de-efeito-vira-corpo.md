---
"@adatechnology/game-vfx": minor
"@adatechnology/game-kit-defaults": minor
---

O destroço grande de efeito (capô, porta, roda, laje de um desabamento) vira corpo do mundo: `WorkshopEngine.setRigidDebris` recebe um `EffectRigidDebris` (no desenho do `RigidDebris` do `game-destruction-three`, sem malha), e a peça com `mass`/`material` na receita, ou com lado de 0,3 m ou mais, é movida por um corpo do host; o pool copia a pose, mantém a vida e o desaparecimento e devolve o corpo. No máximo 12 corpos vivos; o que passa disso segue no integrador leve e conta em `rigidOverflow`. `game-kit-defaults` empresta os corpos do motor (camada `debris`) a toda oficina do mundo do kit (`lendEffectBodies`). Receitas do capô, da porta, da roda e da tampa do barril com massa e material do SDK.
