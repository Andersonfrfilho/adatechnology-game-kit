---
'@adatechnology/game-audio': patch
---

O banco de sons ajustados (`fittedSoundBank`, `registerFittedSounds`) monta as receitas uma vez por conjunto de dados e todo motor de som usa as mesmas: antes cada motor (um por mundo, um por sala de teste) refazia todas as envoltórias, uns 35 MB idênticos por motor, e as varreduras de pegada e de boca do `game-characters-three` estouravam os 4 GB de heap. Teste: `tests/fitted-memory.test.ts` (dois motores respondem com a mesma receita; oito motores vivos crescem o heap menos de 4 MB cada, antes 35 MB).
