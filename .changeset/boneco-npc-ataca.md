---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-test-room': minor
---

Os bonecos da área socam o jogador, e o jogador sente e se defende.

- `createStrikeArm` (SDK): o braço de um golpe levado do clipe até a mira pela cinemática inversa do braço, um só para o soco do jogador e os dos bonecos.
- Lutador ataca primeiro um jogador em guarda perto dele (alcance do golpe e mais um passo) a cada 1,5 a 3 s (sorteio fixo por corpo), jab ou direto pela distância; dá no máximo um passo, nunca persegue. Defensivo só quando encurralado (jogador ao alcance do braço por mais de 2 s enquanto bloqueia); destreinado nunca. Andar até um corpo continua pacífico. O contra-ataque também passou a ser mirado.
- O punho segue o rosto do jogador até 0,15 s antes do contato e acerta só se chegar a 3 cm dele; quem sai na hora (S, A/D) leva um erro.
- Sala: `strikePlayer` (tranco da vista de 3 a 6 graus na 1ª pessoa, volta em 0,25 s; borda da tela pisca; `RoomAvatar.hitBy` faz o corpo reagir; `playerHits`), `RoomAvatar.guard` (botão direito com as mãos livres levanta a guarda; com algo na mão continua arremessando) e `addKeyHelp` (teclas da página na ajuda F1).
