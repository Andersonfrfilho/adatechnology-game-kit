---
'@adatechnology/game-contracts': minor
'@adatechnology/game-weapons': minor
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-player': minor
'@adatechnology/game-test-room': minor
---

Pistolas e revólveres na primeira pessoa: recarga com arco e ferrolho, tambor e cão que guardam o lugar, miras no centro da tela, tecla de engatilhar (vírgula) e tecla de guardar (J).

- Recarga da pistola: a arma inclina e sobe para o carregador cair, volta ao nível para o novo, é empurrada com a base da mão e, vazia, o ferrolho que o último tiro deixou travado atrás é solto para a frente (`slide_release`). Uma pistola pega vazia já vem com o ferrolho travado. Antes a recarga era reta e o ferrolho nem aparecia andando.
- Revólver: a mão que atira segura o cabo enquanto a mão de apoio abre o tambor, traz o carregador do cinto e fecha (`data/reload-feed.json`); o cano sobe para os estojos caírem e desce só 0,05 rad para as balas entrarem (mais que isso passava o cotovelo do braço que atira à frente do plano próximo da câmera; remendo, a raiz é o solver do cotovelo em `game-characters-three`).
- O tambor do revólver mostra um furo vazio ou a cabeça de uma bala em cada câmara (`ModelParts.rounds`), conforme a munição que a regra diz, e gira uma câmara por tiro, de qualquer revólver (6 ou 7 câmaras), guardando o ângulo entre os tiros (`fx/revolver-cylinder.ts`). Antes girava sempre um sexto, sem guardar o ângulo.
- Cão do revólver: `WeaponState.setHammer(cocked)`, `hammerCocked` e o evento `hammer` (`HostEvent` `hammer`, clipes `cock`/`uncock`). O gatilho da ação dupla continua engatilhando e soltando sozinho; com o cão atrás o tiro só o solta (`shot_cocked`), e engatilhar já gira o tambor.
- Mira (botão direito): a pistola e o revólver levam a mira à linha do olho (`sightTop`), no meio da tela; antes ficava 2 cm abaixo.
- `planStow` (`game-player`) e `HeldHands.stow()` (`game-test-room`): guardar o que está nas mãos no lugar que a regra lista para cada arma (coldre, bandoleira, nenhum), com a mão indo até lá. Teclas da sala: `,` (vírgula) engatilha, `J` guarda (`hammer.keys`, `stow.keys`).
