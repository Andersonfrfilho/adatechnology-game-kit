---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
---

Empurrão: `fallOf`/`staggerOf` com causa `shove` (limiar por energia, base, direção e fôlego em `SHOVE_RULES`, números escolhidos): empurrão fraco faz o corpo cambalear em 1 a 3 passos reais com os braços abrindo e o tronco voltando, o forte derruba sentado, de costas ou de lado com as mãos amortecendo; guarda resiste ao fraco. Clips `shove_fall_*` e `shove_get_up_*`, reação do peito do duelo melhorada, `npcWantsShove` (NPC lutador encostado empurra o jogador). Área de personagens: Shift + botão esquerdo empurra, o jogador também toma o empurrão (corpo em 3ª pessoa, câmera recuando e balançando em 1ª) via `room.shovePlayer`.
