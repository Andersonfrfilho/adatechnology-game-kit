---
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
---

O jogador que se levanta (ou está no chão) leva golpe e empurrão, pelas mesmas regras de quem se levanta entre os NPCs: o golpe acerta o corpo como ele está desenhado, na região, com o som e o dano de quem está de pé. Com o quadril abaixo de 75% da altura de pé ele volta ao chão a partir da pose em que está; acima disso fica de pé onde está e reage (balança, tropeça). Deitado, leva a reação na região sem se levantar por isso. A vista em primeira pessoa segue o olho do corpo o tempo todo. O jogador não fica preso no chão: cada queda tem no máximo uma recaída, e depois dela nenhum NPC começa golpe até ele estar de pé, quando a espera de sempre entre os ataques recomeça. `TestRoom.standPlayer` e `MannequinPlayerSlot.stood` acabam com o nocaute da sala antes da hora; `MannequinPlay.blowFrom` e `playerStruck` são dos testes. Limite conhecido: no começo do levantar (cabeça ainda no chão) o soco dado de pé não alcança e erra; o chute alcança.
