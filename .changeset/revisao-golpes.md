---
'@adatechnology/game-characters-three': patch
---

Golpes seguidos do jogador (revisão dos golpes completos).

- Chute ou empurrão com outro golpe apertado antes do contato: o quadro do contato é desenhado antes de o golpe guardado começar, e o primeiro é respondido por onde o pé ou as palmas chegaram. O empurrão deixou de sumir, e o chute deixou de errar conforme o momento do quadro.
- O corpo afastado de quem caiu nas pernas dele (`MannequinAvatar.pushed`) volta ao lugar aos poucos com qualquer golpe seguinte, e não sobra nada depois de uma queda.
- Chute em quem está caído: o quadro do aperto procura a região uma vez só, e não de cada lugar em volta do corpo (os lugares escolhidos são os mesmos).
