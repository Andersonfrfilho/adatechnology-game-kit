# 021 — Evidência

Worktree `regra-ponto-unico`, base `origin/main` em `ccfbd5a04` (2026-11-28). Medido, Jolt (`physicsOption()`), passo de 1/60.

## A1 — `kit-energy` passa

`pnpm --filter @adatechnology/game-destruction-three test -- kit-energy`: 7 testes, 7 passam (cinco tamanhos × 6 móveis × 3 cenários, e os dois da régua).
Em todo tamanho as quatro regras ligadas são exercitadas (`pushes > 0`).

## A2 — revertendo o #610 a régua nomeia a regra

`const reach = this.reachAlong(...)` trocado por `Math.max(...body.halfExtents)` só para a prova (desfeito): 5 dos 5 tamanhos reprovam, todas as linhas
novas começam por `goOverIfBalanced`:

| Tamanho | Caso (perdendo os pés um a um) | Deu | Queda |
|---|---|---|---|
| desenho | mesa 4,4 m (duas vezes) | 440,7 J e 300,6 J | 216,0 J e 163,0 J |
| 3x mais comprido | mesa 4,4 m | 11.877,8 J | 648,0 J |
| 3x mais comprido | cama / bancada / mesa / banco | 1.581,0 / 532,2 / 489,5 / 22,5 J | 395,1 / 254,3 / 256,0 / 6,3 J |
| 3x mais fundo | banco (duas vezes) | 25,6 J e 22,5 J | 23,2 J e 6,7 J |
| 3x mais alto | mesa 4,4 m | 403,7 J | 99,9 J (a linha de `KNOWN` aceita até 2,0 da queda: piorou, reprova) |
| 1/3 | mesa 4,4 m (duas vezes), mesa, bancada, banco | 39,9 / 11,9 / 0,76 / 0,76 / 0,029 J | 0,46 / 1,75 / 0,27 / 0,27 / 0,018 J |

## Resolução da régua

Antes do 1 mm de resolução, o `topple` aparecia centenas de vezes em tampos deitados (queda 0): o maior desses empurrões deu 0,003 mm de altura de energia,
três ordens abaixo de 1 mm. Com a resolução, nenhum.

## A3 — guardas, sem mudar limite

- `game-destruction-three`: `kit-energy`, `long-debris-settles`, `undermined-feet`, `support-lost`, `topple-energy`, `hold-push`, `pieces-tipping`,
  `determinism`, `energy-ruler`: 9 arquivos, 87 passam, 1 pulado (já pulado na main).
- `game-floorplan-three`: `broken-catalogue`, `-spin`, `-settles`, `destruction-pieces-never-rise`, `furniture-laid-still`, `exact-golden`: 6 arquivos,
  183 passam (256 s).
- `game-test-room`: `step-equivalence`, `room`, `invariant-log`: 3 arquivos, 41 passam.
- Nenhum golden nem linha de base regravado.

## A4 — `room.ts`

5222 linhas antes e depois.

## T2.5 — dívida de `KNOWN` corrigida (autorizada pelo dono em 2026-11-28)

Worktree `regra-energia-divida`, base `origin/main`. Medido com a régua (`kineticEnergyOf`/`fallEnergyOf`), Jolt, passo de 1/60.

**Diagnóstico confirmado por medida.**
- Braço: na mesa de 4,4 m três vezes mais alta, já deitada de lado, o centro das caixas desenhadas (`centreOfBoxes`) estava a 1,084 m do centro em volta do qual
  `PieceSystem.impulse` gira a peça (`centerOf`, o meio da caixa) e a 0,059 m do `massCentre`; o alcance era 1,170 m e o braço real 2,253 m. O mesmo desvio, menor,
  existia em outras peças (bancada no desenho: 0,348 m de braço onde o alcance é 0,559 m). `checkUndermined` não tinha o defeito: empurra no meio dos pés que
  perderam o chão (ponto absoluto), braço medido 1,151 m = distância real.
- Tamanho: com 0,6 m/s fixos a cama dá 0,591 da queda no desenho e 1,948 a um terço (`goOverIfBalanced`), 0,530 e 1,744 (`checkUndermined`): 1 / tamanho.

**Correção.** O ponto de `goOverIfBalanced` passa a sair de `pieceSys.centerOf(body)`. A velocidade do empurrão das duas regras passa a ser
`v = 0,13 · √(g · h)`, h a altura do centro (o mesmo que a regra usa para o equilíbrio) sobre o chão dos pés: número de Froude constante, a fração da queda fica
igual em todo tamanho. Calibração: 0,13 = 0,6 m/s no centro mais alto do catálogo (pérgola, 2,06 m); nenhuma peça do catálogo no tamanho dele é empurrada mais
que antes.

Por que não a altura de queda da régua (`fallEnergyOf / m g`): numa cama de malha única (`undermined-feet`, "one mesh merged") a caixa em pé tem queda 0
(a régua não vê o buraco), o empurrão vira 0 e a cama não desce. Por que não 0,3 (cama do catálogo com os mesmos 0,6 m/s): a pérgola (centro a 2,06 m) recebia
1,35 m/s e `broken-catalogue-spin` reprovava (4,7 m/s no desenho, 6,9 três vezes mais comprida, 6,5 três vezes mais funda; limite 4,5, na main 1,7 / 2,7 / 2,5).

| Caso de `KNOWN` | Antes: deu / queda (fração) | Depois |
|---|---|---|
| 3x mais alto, `goOverIfBalanced`, mesa 4,4 m | 199,2 / 99,9 J (1,975) | 6,9 / 99,9 J (0,068) |
| 1/3, `goOverIfBalanced`, cama | 2,11 / 1,07 J (1,948) | 0,124 / 1,07 J (0,114) |
| 1/3, `checkUndermined`, cama | 1,82 / 1,03 J (1,744) | 0,107 / 1,03 J (0,102) |

Mesma cama, os três tamanhos (fração da queda, `goOverIfBalanced` / `checkUndermined`): desenho 0,591 / 0,530 → 0,116 / 0,103; 3x mais alto 0,110 / 0,108 → 0,064 /
0,064; 1/3 1,948 / 1,744 → 0,114 / 0,102. Pior fração de toda a varredura: 1,975 → 0,171; giro logo depois do empurrão, o maior: 18,0 → 4,0 rad/s.
`KNOWN` vazio.

**Guardas (sem mudar limite).**
- `game-destruction-three`: `kit-energy`, `undermined-feet`, `hold-push`, `support-lost` 32/32; `long-debris-settles`, `scale-sweep`, `fragment-analytic`,
  `support-lost` 32/32; pacote inteiro 933 passam, 74 pulados, 1 falha `jit-warmup` por tempo (5 s, carga 30+ na máquina; sozinho 5/5).
- `game-floorplan-three`: `broken-catalogue-spin` 5/5; `broken-catalogue`, `destruction-pieces-never-rise`, `furniture-laid-still`, `exact-golden` passam;
  `broken-catalogue-settles` **reprova**: `dresser: 'debris'` entra na lista. É uma lasca de 6 × 1 × 5 cm no chão (y = 7 mm) que andou 1,9 cm no segundo
  observado, o defeito já contado ("lascas que escorregam sem fim", o nome muda com a ordem em que são lançadas); a cômoda é empurrada 8 vezes por
  `goOverIfBalanced` (0,29 a 0,33 m/s, antes 0,6) e as lascas caem em outra ordem. Determinístico (duas rodadas iguais). Lista não alterada: decisão do dono.
- `game-test-room`: `step-equivalence`, `room` 39/39. `node tools/kit-audit/audit.mjs --check`: saída 0. Nenhum golden regravado.
