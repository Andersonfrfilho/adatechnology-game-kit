---
'@adatechnology/game-characters': minor
'@adatechnology/game-crowd': minor
'@adatechnology/game-characters-three': patch
---

Quem levanta na horda fica de pé onde o levantar o deixou, virado para onde ficou, e só então se vira para o alvo pelo giro da multidão: antes o desenho desfazia o giro (180 graus de costas, 90 de lado) e o deslocamento (até 0,5 m) em 0,2 s, e um osso saltava até 1,3 m num quadro.

Novos: `skeleton.KNOCKOUT_RISE_EXITS`, `skeleton.RiseExit` e `skeleton.movePose` em `game-characters`; a opção `balance.getUpExits` (padrão `KNOCKOUT_RISE_EXITS`; o agente para antes de uma célula bloqueada) e o evento `stand` em `game-crowd`. Quem desenha a horda com um levantar que termina no lugar passa as saídas zeradas.
