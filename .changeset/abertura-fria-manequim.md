---
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
---

A primeira abertura do modo jogar da área do manequim fica jogável em ~2 s (antes ~6,5 s): os clipes do jogador além do andar e do correr compilam depois de os corpos estarem postos, e a resposta da encenação (`characters.stage-interaction`) traz as chaves do gesto, de modo que a thread principal não as resolve de novo ao chegar (8,8 s a menos). O alcance das juntas da fileira é lembrado por esqueleto.
