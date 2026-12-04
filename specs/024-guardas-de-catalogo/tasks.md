# 024 — Tarefas

Cada guarda segue o mesmo ciclo de três tasks:

1. **Relatório** (`.1`): o predicado em modo `REPORT=1`, sobre todos os casos do G0, imprime cada item que falha com o número medido. A lista vai para
   `evidence.md` (inteira, sem cortar) e é conferida contra os itens do dono da coluna "Pega do dono" da spec. Item do dono que não aparece: parar e
   registrar (a guarda está errada ou o defeito é de outra classe).
2. **Guarda ligada** (`.2`): o relatório vira o ledger da guarda (dívida que só diminui, `checkCatalogueLedger`), o teste entra no CI (`it.each`, um por
   item) e na `test-durations.json`. Nenhum item corrigido nesta spec.
3. **Prova** (`.3`): a mutação do `plan.md` faz a guarda falhar; desfeita no mesmo commit; saída em `evidence.md`.

Aceite de toda task: `pnpm --filter <pacote> typecheck`, `pnpm --filter <pacote> test` (e `node tools/kit-audit/audit.mjs --check` quando mexer no
audit), commit isolado. Nada de build pesado em paralelo com outras duas sessões pesadas (CLAUDE.md global).

## Fase 0 — Base comum
> 🤖 Modelo: `sonnet` (T0.1 é 🧠 — validar o desenho com `architect` em `opus` antes de implementar)

| Task | O quê | Mecânica? | Aceite por comando? | Estado |
|---|---|---|---|---|
| T0.1 🧠 | `houseCatalogueCases()` em `game-floorplan-three` (household pelo caminho da casa, furniture pelos dois caminhos do §17, goods, yard) e o exemplo passa a importá-lo; `checkCatalogueLedger` em `tools/golden` generalizando `checkZFightingLedger` | não | sim | ○ |
| T0.2 | Teste: a lista do SDK == a lista da sala; teste do ledger (piora, item novo, melhora sem baixar, id velho, `UPDATE_*` só para baixo) | sim | sim | ○ |

## Fase 1 — G1 Origem, domínio e clone
> 🤖 Modelo: `sonnet` (T1.2 e T1.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T1.1 | Relatório: `catalog-domain` (kit_owner por id e nome) e `catalog-clone` (assinaturas por `tests/catalogue-signatures.test.ts`) + estilo por categoria só relatório | ○ |
| T1.2 | Ledger `catalog-pending.json`, regra no `audit.mjs --check` | ○ |
| T1.3 | Mutação (`crate` → `FURNITURE.table`) e `evidence.md` | ○ |

## Fase 2 — G2 Interação
> 🤖 Modelo: `sonnet` (T2.2 e T2.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T2.1 | Relatório: (a) parte móvel sem ação, (b) ação que não muda estado, (c) conteúdo que não se pega, (d) vestível sem vestir, (e) fonte de fogo sem acender, (f) caminho até o assento atravessa o objeto | ○ |
| T2.2 | Ledger e guarda (`interaction-catalogue.test.ts`, `parts-have-actions.test.ts`) | ○ |
| T2.3 | Mutação (porta da geladeira sem `label`) e `evidence.md` | ○ |

## Fase 3 — G9 Fogo
> 🤖 Modelo: `haiku` (T3.1 → `sonnet`)

| Task | O quê | Estado |
|---|---|---|
| T3.1 | Relatório: regra estática `fire-owner` + acender cada fonte e procurar o nó do `game-vfx` | ○ |
| T3.2 | Ledger (`allowlist.json` `pending`) e guarda | ○ |
| T3.3 | Mutação (cone laranja num construtor de teste) e `evidence.md` | ○ |

## Fase 4 — G7 Energia
> 🤖 Modelo: `sonnet` (T4.2 e T4.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T4.1 | Relatório: cenários do `kit-energy.test.ts` em cada caso real, tamanho do catálogo; os cinco tamanhos no `nightly-gpu.mjs` | ○ |
| T4.2 | Ledger `kit-energy-ledger.json` e guarda | ○ |
| T4.3 | Mutação (`topple` com o dobro) e `evidence.md` | ○ |

## Fase 5 — G4 Nada no ar
> 🤖 Modelo: `sonnet` (T5.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T5.1 | Relatório: nascer no chão (e suporte declarado de parede/teto), grafo de apoio no lugar da heurística de pé, explosão, conteúdo de dentro; espécies do `game-vegetation-species` com raiz no chão | ○ |
| T5.2 | Ledger e guarda (o `broken-catalogue.test.ts` estendido mantém o que já passava) | ○ |
| T5.3 | Mutação e `evidence.md` | ○ |

## Fase 6 — G3 Destruição que responde
> 🤖 Modelo: `sonnet` (T6.2 e T6.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T6.1 | Relatório: tiro, golpe e explosão por tipo; inflamável acende | ○ |
| T6.2 | Ledger e guarda | ○ |
| T6.3 | Mutação (`fracture: 'none'` em madeira) e `evidence.md` | ○ |

## Fase 7 — G8 Parte desenhada destrutível e presa
> 🤖 Modelo: `sonnet` (T7.2 e T7.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T7.1 | Relatório: malha sem parte, partes encostadas sem junta nem apoio, vidro quebrado que volta a ser desenhado | ○ |
| T7.2 | Ledger e guarda | ○ |
| T7.3 | Mutação e `evidence.md` | ○ |

## Fase 8 — G6 Fragmento
> 🤖 Modelo: `sonnet` (T8.3 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T8.1 | Relatório: matriz de materiais no kernel (tamanho, razão furo/face, forma reta, tecido não despedaça, faixa de tiro) e por tipo | ○ |
| T8.2 | Ledger e guarda | ○ |
| T8.3 | Mutação (`fabric` com `shatter`) e `evidence.md` | ○ |

## Fase 9 — G5 Marcas
> 🤖 Modelo: `sonnet`

| Task | O quê | Estado |
|---|---|---|
| T9.1 | Relatório: marca longe de superfície que fica, marca na caixa do objeto, marca que não segue a peça | ○ |
| T9.2 | Ledger e guarda | ○ |
| T9.3 | Mutação e `evidence.md` | ○ |

## Fase 10 — G10 Forma e G11 Espelho
> 🤖 Modelo: `haiku` (T10.1 → `sonnet`)

| Task | O quê | Estado |
|---|---|---|
| T10.1 | Relatório: volume interno, frente, caixa lisa; espelho sem `MirrorSpec` | ○ |
| T10.2 | Ledgers e guardas | ○ |
| T10.3 | Mutações; `examples/test-room/mirror-test.mjs` entra no `browser-checks.mjs` (só rodada noturna, §9) | ○ |

## Fase 11 — P1 e P2 Desempenho
> 🤖 Modelo: `sonnet`

| Task | O quê | Estado |
|---|---|---|
| T11.1 | P1: contrato `warmup-on-module` no `game-test-room` (renderizador falso), relatório contra o log (3) | ○ |
| T11.2 | P2: `blast-budget.test.ts` (unidades de trabalho por passo, resultado igual ao sem orçamento), entra como dívida | ○ |
| T11.3 | `perf-gate`: quadro > 100 ms nos 20 s da abertura e pico da explosão grande ≤ 16,7 ms (rodada noturna) | ○ |

## Fase 12 — Fechamento
> 🤖 Modelo: `haiku` (revisão → `code-reviewer` `sonnet`)

| Task | O quê | Estado |
|---|---|---|
| T12.1 | `docs/checklist-ajustes.md` §8: cada item ganha a guarda que o acha (nome do teste e do ledger); `specs/regras/12-objetos-quebrados.md` cita as guardas novas de §12 | ○ |
| T12.2 | Tabela final em `evidence.md`: guarda, itens no ledger, custo medido no CI | ○ |

## Prompt de execução

```text
/oh-my-claudecode:autopilot Execute a spec specs/024-guardas-de-catalogo/ do adatechnology-game-kit (leia spec.md, plan.md e tasks.md antes de começar,
e CLAUDE.md, specs/regras/04, 09, 12, 13 e 17). Trabalhe num worktree próprio a partir da origin/main. Uma fase por vez, na ordem do tasks.md
(P1 → G0 → G1 → G2 → G9 → G7 → G4 → G3 → G8 → G6 → G5 → G10/G11 → P2; ordem pedida pelo dono em 2026-12-04), um PR por fase.
Modelos: T0.1 🧠 → validar o desenho com architect model=opus antes de implementar; tasks .1 (relatório) → executor model=sonnet;
tasks .2 e .3 (ledger, guarda ligada, mutação) → executor model=haiku, salvo onde o tasks.md diz outro; revisão de cada PR → code-reviewer model=sonnet.
Escalada: gate falhou 2x → sobe um nível (haiku→sonnet→opus) e registra em evidence.md.
Regras do ciclo: o relatório lista TODOS os itens que falham e vai inteiro para evidence.md; item do dono (coluna "Pega do dono") que não aparece = parar e
registrar. A guarda entra com o relatório como dívida que só diminui (ledger); não corrija item nesta spec. Um teste por item (it.each), nenhum teste
síncrono > 60 s. Nada de GPU ou navegador no CI (§9): o que só a GPU vê vai para a rodada noturna.
Cada task fecha com typecheck + testes do pacote (+ audit.mjs --check quando mexer no audit) + commit isolado, evidência em evidence.md.
Máquina ocupada (pre-push estourando tempo): git push --no-verify só em branch de PR e acompanhar o CI.
Pare e pergunte antes de: mexer em golden, mudar limite de guarda existente, apagar teste ou entrada de ledger, merge, e qualquer uma das
"Perguntas ao dono" do plan.md ainda sem resposta (1, 2, 6 e 7 já respondidas em "Respostas do dono").
```
