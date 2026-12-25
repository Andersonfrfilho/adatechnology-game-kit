---
'@adatechnology/game-crowd': patch
'@adatechnology/game-characters-three': patch
---

O sobrevivente morto cai com a queda de nocaute do SDK, para o lado do ataque (`Survivor.blowX`/`blowZ`), a partir da pose e da altura em que está (agachado, não levanta para cair), e fica na pose final dela. Antes ia de em pé a deitado em 0,2 s, pela mistura para o clipe de deitar.
