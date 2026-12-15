---
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': minor
---

Variações de corpo na sala do boneco: grupos de corpos e testes na grade.

- `anthropometry.json` ganha `body.variants` com as estaturas de fonte: P5/P95 do ANSUR II por sexo (altura baixa e alta), adolescente de 15 anos (CDC 2000 P50), perda de altura do idoso (Sorkin 1999) e a perda de músculo com a idade (Mitchell 2012).
- Sala do boneco: seletor de grupo de corpos (atual, alturas, idades, gordura, músculo) que troca a fileira; cada grupo tem os extremos e o meio do seu eixo. A fileira padrão não muda. Corpos novos: baixa e alta (f/m), adolescente, idoso, androide e ginoide, músculo fraco.
- `mannequinGridOf` (todos os corpos de todos os grupos) e `mannequinMeasuresOf`; os testes do boneco rodam na grade.
