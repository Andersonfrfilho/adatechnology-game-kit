---
'@adatechnology/game-characters-three': minor
'@adatechnology/game-crowd': minor
'@adatechnology/game-characters-undead': minor
---

O boneco vira peça de runtime: `createPlayerMannequin` (o corpo do jogador sem sala de teste), `createMannequinHorde` (a horda do `game-crowd` desenhada como bonecos na GPU, com corrida, golpe ao alcance e a queda do nocaute ao morrer) e `createOffFrame` saem de `./testing`/`test-area`; `CrowdLook.colors` leva o tom de pele ao bake. `game-crowd` ganha `CrowdOptions.hunt` (`always`: a horda caça o alvo onde ele estiver; `minChaseSpeed`: corre). `game-characters-undead` ganha `UNDEAD_MANNEQUIN_LOOKS` (cores do morto-vivo por sexo).
