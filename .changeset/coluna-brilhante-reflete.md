---
'@adatechnology/game-vehicles': patch
---

O ambiente de estúdio vai para todo material opaco brilhante (aspereza até `GLOSSY_ROUGHNESS`, 0,3), não só para metalicidade a partir de 0,6: a coluna B preto-piano dos sedãs (aspereza 0,18, metalicidade 0,5) não tinha o que refletir e saía como um retângulo preto opaco entre as janelas das portas. `reflects(material)` diz quais materiais o recebem.
