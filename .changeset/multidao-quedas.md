---
'@adatechnology/game-crowd': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-test-room': patch
---

Multidão e quedas: o corpo caído ocupa no chão a pegada deitada (`lieAt`, `footprintOf`, `lyingFloor`), a maioria dos pedestres desvia dele e uma minoria, por semente (`tripChance`), tropeça pela regra do esbarrão sem atravessar; o jogador passa pela mesma regra de multidão apertada e cadeia que os pedestres; quem levanta na rua não escorrega nem pisca (a pelve desenhada fica onde estava). O jogador pego de surpresa cai como o pedestre: tropeçando ou caindo ele não se firma para o próximo esbarrão (`toppling`, como o pedestre fora de `walking`); de costas e de lado cai, de frente cambaleia. O avatar da sala levanta onde o corpo levantou: a sala leva o jogador até lá (`MannequinPlayerSlot.rose`) e o corpo não escorrega de volta; `TestRoom.walk` anda pelo lugar do jogador, não pela câmera (na terceira pessoa a câmera fica atrás dele).
