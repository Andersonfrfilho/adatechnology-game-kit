---
'@adatechnology/game-characters-three': patch
---

Os músculos da pelve e da coxa do boneco (nível anatômico) não saem mais da pele com o quadril flexionado fundo.

- Causa: a pele sobre a pelve não mistura duas juntas, ela dobra (`skinLower` em `mannequin.ts`: setores girados, comprimidos e esticados em torno do eixo lateral dos quadris), e a camada de músculos misturava a pelve e o quadril linearmente, sem a dobra. Com o quadril a 110 graus o tensor da fáscia lata saía 25 mm, o glúteo médio 23 mm, o ilíaco 22 mm, o sartório 19 mm e o glúteo mínimo 14 mm; as origens dos isquiotibiais 6 mm a 30 e 70 graus.
- Correção: os pontos dos músculos presos à pelve ou ao quadril passam pelos mesmos estágios da pele (`flexStage`, `hipStage`, `waistStage`, repartidos em preparar e aplicar; os mesmos `share` de `pelvis.ts` e `shareGroin`), sem segunda implementação (`anatomy/fold.ts`, `lowerFold`). Depois: tensor 9 mm, ilíaco 4,4 mm, sartório 4,4 mm, glúteo médio 2,7 mm, glúteo mínimo e isquiotibiais abaixo de 1,5 mm. Restam o joelho (a pele dele não dobra) e as quinas do setor da dobra, com teto declarado em `anatomy-muscles-hip-fold.test.ts`.
