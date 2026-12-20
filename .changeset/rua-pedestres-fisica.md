---
'@adatechnology/game-crowd': minor
'@adatechnology/game-kit-scene': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': patch
---

Pedestres andam pelo motor de física e a rua deles é montada pelo game-kit-scene.

- `createPedestrianFlow` (game-crowd) pede `physics: { loop }`: cada pedestre é uma cápsula que anda no mundo do host (`createCharacter`, sombra na camada `character`). O fluxo decide a velocidade (desvio, separação, borda da rua) e entrega a `moveCharacter` na fase `actors` do laço; o motor move, separa e o fluxo lê onde o corpo foi. Sai o integrador próprio (`agent.x += agent.vx * dt`) e o empurrão por posição. `flow.step(dt)` devolve os esbarrões dos passos que o laço deu; quem é dono do laço o avança. Novos: `dispose()`, `frameMs`, `PEDESTRIAN_DEFAULTS.height`, `strength`, `touch`.
- Esbarrões da semente 1 (30 pedestres, 60 s): 25 → 16. Duas cápsulas nunca entram uma na outra: só se tocam apertadas na pele de 2 cm do motor, e a separação as vira antes.
- `attachStreetStretch` e `drawStreetKerbs` (game-kit-scene, entrada própria `@adatechnology/game-kit-scene/stretch`): um trecho reto de rua sem mundo (asfalto do game-urban e a guia do `attachStreet`, que agora usa o mesmo `drawStreetKerbs`).
- A sala de personagens recebe a rua da página (`streetGround`) e os pedestres andam na física da sala (`host.physics`).
- Pedestre caído vira cápsula baixa (sem coluna invisível) e volta a ficar em pé ao levantar; o fim do cambaleio e o `moveBy` andam o corpo pelo motor (varrido, nunca dentro de outro) em vez de teleportar. Esbarrões da semente 1: 16 → 15.
- `PlayerState.radius` (game-contracts, opcional; a sala de teste passa `PLAYER_RADIUS`): a rua usa o raio real da cápsula do jogador, e o jogador correndo volta a derrubar o pedestre.
