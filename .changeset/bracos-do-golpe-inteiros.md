---
'@adatechnology/game-weapons-three': patch
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
'@adatechnology/game-contracts': minor
---

O golpe planeja os dois braços inteiros, não só a mão que segura a arma: o antebraço e o braço ficam fora da cabeça num golpe mirado para cima, o ombro não vai além de 60° para trás do corpo, e o braço de apoio é marchado pelo golpe todo com o limite de velocidade do outro, sem atravessar o tronco nem dar a volta na cabeça num quadro.

Em primeira pessoa, os dois braços e a arma entram no golpe e voltam dele em 0,16 s, em vez de saltar no primeiro e no último quadro.

`HandStrikeTrack` ganha `support` (`HandStrikeArm`), o braço de apoio do golpe, e `game-characters` ganha `armThread`, `armEasiest` e `armLay`.
