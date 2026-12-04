# 025 — Plano

## Desenho comum

```
SDK (catálogo vivo)                         fontes de ação (as que actions.mjs já lê + dano)
  tests/catalog-cases.ts de cada pacote       Action, UseSpec (game-interactables), listActions (sala),
  houseCatalogueCases() (024 T0.1)            hand-uses.json, item-uses.json, weapon-commands.ts,
  WEAPONS, fleetVehicleIds, GOODS_ITEMS,      comandos de game-vehicles-driving, CALIBERS, melee-families,
  SPECIES, MATERIALS ...                      EXPLOSIVES, fogo
        │                                              │
        └──────────────► A0 tools/kit-audit/matrix.mjs ◄┘   (CI, audit.mjs --check)
                           action-matrix.json: célula = { test, guard } | { na: razão }
                           célula faltando → falha · teste citado com vetor literal de ids → "amostra" (matrix-samples.json, só diminui)
        │
        ▼
guarda An (pacote dono, it.each por item, REPORT=1 → ledger, checkCatalogueLedger da 024)
   + invariantes da linha (I1…I11)
   + casos extremos (calibre mais fraco/forte, tamanho mín./máx., 5°/45°/90°, mira no limite)
   + actionFuzz (test-support/action-fuzz.ts): CI 3 sementes × 64 casos; noturno semente do dia × 2000
```

- **Por que a matriz é um arquivo do `kit-audit` e não um teste por pacote:** as linhas e as colunas cruzam pacotes (a ação vem de um, o catálogo de
  outro). O `kit-audit` já lê as fontes de ação (`actions.mjs`) e já roda no CI sem montar three.js; o `coverage.mjs` do z-fighting é o modelo de
  "pacote novo sem guarda falha". O arquivo diz **onde** está o teste; o teste continua no pacote dono (§4).
- **Por que `catalog-cases.ts`:** o §13 já obriga todo pacote que desenha a ter esse arquivo, montado das listas do próprio pacote. Reaproveitá-lo dá
  o catálogo vivo de graça e põe peça nova nas guardas novas no mesmo instante em que entra no z-fighting. Pacote sem `catalog-cases.ts` e com
  catálogo (`game-weapons`, `game-items-goods`, `game-destruction` por material) exporta o enumerador do SDK direto; a A0 aceita os dois.
- **Ledger:** o `checkCatalogueLedger` da 024 (T0.1). Esta spec **não** escreve outro; se a T0.1 da 024 não estiver na main quando a Fase 1 começar,
  as guardas ficam em `REPORT=1` (relatório em `evidence.md`) e ligam quando ele entrar.
- **Sorteio:** puro e determinístico; o caso que falha imprime `seed`, `index`, catálogo, id, ação, ponto, ângulo e intensidade, e o comando para
  repetir (`ACTION_FUZZ_SEED=<s> ACTION_FUZZ_INDEX=<i> pnpm --filter <pacote> test <arquivo>`).
- **Um teste por item:** `it.each` com `yield-between-tests.ts`; nenhum `it` acima de 60 s; cada arquivo novo entra em `test-support/test-durations.json`.
- **Prova de que pega:** (1) os itens do dono da coluna "Cobertura" do Anexo A da spec aparecem no relatório da task `.1` — item que não aparece vai
  para `evidence.md` e para a pergunta "a guarda está errada ou a classe é outra?"; (2) a mutação da spec faz a guarda falhar e é desfeita no mesmo
  commit, com a saída em `evidence.md`.
- **Nada de GPU ou navegador no CI (§9).** O que só a GPU vê (aparência do fogo, do rastro, do reflexo; tempo de quadro) vai para a rodada noturna, com
  print, por `nightly-gpu.mjs`. Todas as guardas An deste plano rodam no Node: pose, geometria, raio, estado, plano de som e unidades de trabalho.

## Ordem de execução

Critério: primeiro o que o dono pediu (§1 pistolas e revólveres), depois as guardas que pegam mais itens por esforço. A coluna "Itens" conta os itens
do checklist que a guarda pega como cobertura principal ou parcial.

| Fase | Guardas | Itens que pegam | Custo de escrever | Por que nesta ordem |
|---|---|---|---|---|
| 0 | A0 matriz, `actionFuzz`, contrato `ActionCase` | 0 (pega o futuro) | médio | toda guarda seguinte se registra na matriz |
| 1 | A1, A3, A4, A2 (armas) | 13 (1.3–1.8, 2.1–2.4, 2.7 + extensões de 1.1, 1.2) | alto (A2) | §1 é a prioridade do dono; §2 sai junto, mesmo pacote |
| 2 | A12, A13 (veículos) | 7 (4.1, 4.3, 4.4, 4.7, 4.9, 4.11, 4.12) | médio | maior bloco depois das armas; o sedã D3/D4 entra como dívida |
| 3 | A15, A14 (corpo) | 8 (7.1–7.7, 7.9) | médio | §7 inteira em dois testes |
| 4 | A9, A5 (dano e peça solta) | 8 (5.1, 5.8, 5.10, 5.12, 5.13, 2.7, 4.5, 4.10) | alto (A5 em todo pacote) | A5 é mecânica depois do predicado: `haiku` por pacote |
| 5 | A10, A11 (estado e item) | 4 (5.2, 5.14, 7.8, 7.10) | médio | depende do G2 da 024 (estado) |
| 6 | A16, A7, A8 | 7 (6b.1, 8.8.2, 8.8.4, 2.5, 3.3, 3.4, 3.5) | médio | A16 antes: é desempenho, a régua de 60 fps do dono |
| 7 | A17, A6 | 3 (6.1, 6b.3, 2.8) | baixo | pequenas, `haiku` |
| 8 | Fechamento | — | baixo | regra para o futuro no §4, checklist ligado às guardas, sorteio noturno |

**Em andamento, não duplicar:** 3.1 (#779 e seguintes: a A16 mede corpo dormindo, não o pico da explosão), sedã D3/D4 (`fix/sedan-lateral`,
`fix/door-glass-fits-door`: a A12 só mede e registra), 024 P1 e G0 (frentes de aquecimento e a T0.1). Nenhuma task desta spec mexe nos arquivos
dessas frentes; se uma guarda precisar de um arquivo que uma delas está mudando, a task espera o merge.

## Por guarda: o que reaproveita (o predicado, a mutação e o "não cobre" estão na spec)

| Guarda | Reaproveita | Ledger |
|---|---|---|
| A0 | `actions.mjs` (leitura das fontes de ação), `tools/z-fighting/coverage.mjs` (achar pacotes), `audit.mjs --check` | `matrix-samples.json` |
| A1 | `reload-stages.ts`, `handgun-actions.test.ts`, `hammer-key.test.ts`, `animation.test.ts` (clipes por estágio) | `mechanism-ledger.json` |
| A2 | `support/arm-joints.ts` (ids e limites), `hand-on-grip-*`, `melee-hold` (limites de pega), `first-person-real-size` (1ª ↔ 3ª) | `hands-through-action-ledger.json` |
| A3 | `sights-seated.test.ts`, `sight-measure-once.test.ts`, `view-clearance.test.ts`, `attachments.json` | `sights-on-axis-ledger.json` |
| A4 | `holstered.test.ts`, `flamethrower-worn-pack.test.ts`, `actions.mjs` (§18) | `stow-ledger.json` |
| A5 | `coincidentFacesOf` (forma do predicado genérico), `catalog-cases.ts` de cada pacote, `catalogue-one-group` (agrupamento) | `loose-parts-ledger.json` por pacote |
| A6 | `hotbar-icons.test.ts`, `thumbnails.test.ts` | — (zero desde o início; são 3 ícones) |
| A7 | `launched-fuze.test.ts`, `projectile-model.test.ts`, voo de `arrow-flight.ts`, superfícies de `game-terrain` | `projectile-media-ledger.json` |
| A8 | `vfx/tests/catalog.test.ts` (perfis por explosivo), receitas de `game-audio` | `effect-envelope-ledger.json` |
| A9 | `MATERIALS`, `debris-recipes`, `impact-keys`, `cloth-tear-decal`, `planFragments`, `EXPLOSIVES` | `material-response-ledger.json` + um por pacote |
| A10 | mundo de interativos de `game-interactables/tests/interactions.test.ts`, G2(b) da 024 | `state-draws-ledger.json` |
| A11 | `wearable`, `use` de `game-items-goods`, `maxCarryKg`, `item-use.test.ts` | `item-actions-ledger.json` |
| A12 | `vehicle-acceptance`, `surface-ray-exact`, `leaves-open-shots-land`, `driver-seat-room` (`stand()`), `vehicles-rest-on-ground` | `vehicle-actions-ledger.json` |
| A13 | `fit-matrix`, `cabin-spaces`, `seats-clear-of-wheel-housings` | `seat-room-ledger.json` |
| A14 | `first-person-whole-body.test.ts`, `crouch.test.ts`, `hand-use-third-person.test.ts` | `body-in-view-ledger.json` |
| A15 | `hand-uses.json`, `item-uses.json`, `hands-test.mjs`/`hygiene`/`sink-uses` (só para achar as poses; ficam no navegador) | `hand-uses-ledger.json` |
| A16 | `game-physics` contrato de motor, `game-physics-jolt`, `steps-to-sleep.json` (cenas) | `sleeping-cost-ledger.json` |
| A17 | `key-legend.ts`, `log.ts` (`MAX_ENTRIES`) | — (zero desde o início) |

## Noturno (o que só a GPU vê)

`nightly-gpu.mjs` ganha uma etapa `action-matrix-prints.mjs` (em `tools/gpu/`): para cada guarda com parte visual (A2, A3, A4, A7, A8, A12, A14, A15),
abre a área da sala, roda 3 casos sorteados com a semente do dia e grava o print em `~/Documents/personal/adatechnology-game-kit-shots/nightly/AAAA-MM-DD/`.
Não reprova por pixel (exceto o que a 024 G11 já faz com o espelho): é a galeria que o dono abre. O sorteio grande (semente do dia × 2000) também roda
lá, sem GPU, e a falha abre o aviso como as outras etapas.

## Custo no CI

Soma estimada das guardas novas: ≈ 5–8 min de CPU, espalhados pelos shards do `ci.yml` (cada arquivo em `test-durations.json`). A2 é a maior
(60–120 s); se passar, as miras alta/baixa e o andar vão para o sorteio por semente no CI e completos para o noturno (pergunta 2).

## Perguntas ao dono

1. **(bloqueia A0)** Quem pode marcar uma célula da matriz como "não se aplica"? **Recomendo:** o agente escreve a razão citando o dado do SDK que a
   justifica (parte sem `motion`, massa acima de `maxCarryKg`, ação inexistente para o catálogo), e o corpo do PR lista toda célula `na` nova para o
   senhor ver. Razão sem dado do SDK reprova na A0.
2. **(bloqueia o custo da A2)** Rodar toda arma × 2 câmeras × parado/andando × mira alta/reta/baixa × toda ação no CI pode passar de 2 min.
   **Recomendo:** no CI, a mira reta completa e o resto por sorteio com semente fixa (3 × 64 casos); a matriz completa na rodada noturna. Um caso que
   o noturno achar vira semente fixa do CI no PR da correção.
3. **(bloqueia A4)** "Sem bandoleira, solta a arma": de onde vem "tem bandoleira"? **Recomendo:** do acessório `sling` em `attachments.json` (já é dado
   da arma); arma longa sem ele solta no chão. Se o senhor prefere que toda arma longa tenha bandoleira por padrão, a A4 muda para "toda arma longa vai
   às costas".
4. **(bloqueia o número da A13)** Largura mínima por lugar do banco de trás. **Recomendo:** 0,40 m nas pontas e 0,32 m no meio, provisórios; a task
   A13.1 mede a frota e mostra a lista antes de a guarda ligar (como a 024 fez com a profundidade dos recipientes).
