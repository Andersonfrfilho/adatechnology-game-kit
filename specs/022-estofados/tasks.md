# 022 — Estofados: tarefas

> 🤖 Modelo: `sonnet` (T2 é 🧠 — `opus`)

| Task | O quê | Estado |
|---|---|---|
| T1 | Materiais: espuma amarela por dentro, derrete (meltC 200), tufo no tiro e no corte; tecido rasga em tiras (`MaterialHit.tear: 'strips'`); `spring_steel` | ✓ 43496afb8 |
| T2 🧠 | Capa que rasga por progressão: cada tiro/golpe perto de um rasgo da capa alarga o rasgo (hoje o tiro que cai no miolo já exposto não alarga nada; `spallOuter` em `world.ts`) e capa em todas as faces (`SurfaceLayer.faces` só cobre o eixo fino) | ○ |
| T3 | Household: sofá, poltrona, camas com quadro de madeira, molas `spring_steel`, espuma, capa; almofada de espuma amarrada (`tie`) ao quadro | ✓ 57ea1d848 (8 goldens e custo regravados com ok do dono) |
| T4 | Planta (`game-floorplan-three/src/furniture/upholstery*.ts`): sofás, poltronas, camas, colchão com estrutura real; almofadas `foam` com capa (`layers`) e juntas `tie` | ✓ 9bb17be3f (56 testes) |
| T5 | Sala: a espuma de estofado ganha a capa de tecido como `layers` | ✓ c4ba4da4b |
| T6 | Peças que ainda não existem no catálogo: pufe, cama box, cadeira estofada (tipo novo em `game-interactables-household`: `types.json`, locales, builder, `destruction.ts`, catálogo e custo) | ○ |
| T7 | Golpe de facão na sala (o roteiro de prints não alcançou a peça com a arma branca) e prints de explosão e fogo | ○ |
| T8 | Prints na 4280 de cada peça × (tiro, vários tiros, golpe, explosão, fogo) depois do merge do #649 (os tufos de espuma só viram torrão com o `splitForm` do #649) | ○ |

Roteiro de prints: `~/Documents/personal/shots-moveis/shots-quebra.mjs <worktree> <url> <saída> item:modo[:s:arma:tiros]` (`SPOT=1` mira tudo no mesmo ponto).
Prints parciais: `~/Documents/personal/adatechnology-game-kit-prints/estofados/{tiro,tiros}`.
