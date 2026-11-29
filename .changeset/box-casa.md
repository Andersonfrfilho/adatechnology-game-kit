---
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-interactables-household': patch
---

O box das casas da planta deixa o jogador entrar. A porta do box (`FURNITURE.box`) passa a ter vão livre de 72 cm (antes ~33 cm num box de 90 cm,
porque o vidro fixo comia o resto) e é uma porta que abre com E (`walkInInteractive`, mesmo `togglePiece` das portas do #648). A colisão do box deixa
de ser a caixa inteira do móvel: são os painéis de vidro e a porta (`walkInSolids`), e a porta só colide fechada. Com o kit de interativos, o box
desenhado pelo kit (household `shower`) colide pelos próprios colisores (`kitCollides`, `HouseInteractives.solidColliders`), e a porta de vidro
(`glass_door`, `offWhenOpen`) sai da colisão quando abre; o painel fixo do kit ganhou colisor próprio (`glass_fixed`).
