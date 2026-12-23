---
"@adatechnology/game-characters": minor
"@adatechnology/game-characters-three": minor
---

Golpes de perto: abaixo da distância em que o golpe cabe, ele sai na variante curta do mesmo golpe (cotovelo dobrado, giro do tronco, menos força), e os braços param na superfície do corpo à frente em vez de atravessar (`createFightArms`, `createArmClearance`, `CLOSE_STRIKE_DEFAULTS`). Vale para o jogador, os NPCs e a luta entre dois corpos (Shift+L); nesta última a força do golpe não cai com o espaço. As três são só para o punho.

A mão desenhada tem um teto único de velocidade em metros por segundo (`handSpeed`), igual a 30 e a 60 quadros por segundo: ela não salta ao recolher, ao dobrar, na troca de alvo nem na troca do braço que cede; e os braços desviam de onde a cabeça e o tronco do outro corpo estão indo (`ClearanceBody.late`).
