---
'@adatechnology/game-weapons': minor
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-crowd': minor
'@adatechnology/game-test-room': patch
---

Revólver em ação dupla: o tambor gira e o cão recua durante o aperto do gatilho, e o tiro sai 0,14 s depois do clique (`DOUBLE_ACTION_SECONDS`), com som, clarão, recuo, dano e munição no instante do tiro. Com o cão já armado o tiro é imediato; pistolas não mudam.

Quem chama `trigger` de um revólver recebe `status: 'pulling'` e pega o resultado em `followPull(origin, direction)` a cada passo, antes e depois de `update`; `dropPull()` cancela quando a arma sai da mão; `pulling` (e `HostTool.pulling`) diz o quanto a puxada andou.
