---
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-contracts': minor
'@adatechnology/weapon-thumbnails-tool': patch
---

Lança-chamas M2: os tanques de combustível são do corpo, não da mão. O modelo na mão é só a lança (`ModelParts.worn`, `buildWeaponModelById(id, { worn: 'separate' })`); em terceira pessoa o corpo carrega os tanques no slot `back` com a mangueira ligada à lança, e em primeira pessoa o jogador não os vê (antes ficavam 2 a 22 cm à frente do olho e a tela inteira ficava verde: 52% dos pixels). A moldura da visão (`viewKindOf`) passa a ter teste de cobertura da tela para todo o catálogo.

Barra de armas: cada slot mostra o ícone da arma. O módulo diz o ícone de cada ferramenta do arsenal (`TestableModule.toolThumbnails`, contrato novo e opcional), inclusive das que nenhum item representa (armas genéricas, mão, chute, empurrão, punhos); os quatro que faltavam são gerados pelo gerador de miniaturas (`buildBodyActionModel`).
