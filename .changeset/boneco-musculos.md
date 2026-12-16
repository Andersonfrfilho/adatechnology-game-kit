---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Nível de músculos no boneco anatômico (spec 027).

- 74 músculos do BodyParts3D (CC BY 4.0): a árvore IS-A da 4.0 e, para o grande dorsal, o reto do abdome, o masseter e o temporal (que a 4.0 não tem), a 3.0 alinhada à 4.0.
- Cada vértice se move entre os dois grupos de ossos mais próximos da cadeia do músculo, pelas juntas posadas do esqueleto (uma malha, CPU, zero alocação por quadro).
- `muscleScaleOf` e `muscleLeftAt` em `game-characters`: espessura do músculo por sexo (Janssen 2000), idade (Mitchell 2012) e musculatura.
