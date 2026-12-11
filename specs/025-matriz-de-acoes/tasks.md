# 025 — Tarefas

Cada guarda An segue o ciclo de três tasks da 024:

1. **Relatório** (`.1`): o predicado em `REPORT=1` sobre o catálogo vivo inteiro, mais os casos extremos e o sorteio com as sementes fixas, imprime
   cada item que falha com o número medido. A lista vai inteira para `evidence.md` e é conferida contra o Anexo A da spec. Item do dono que não
   aparece: parar e registrar (a guarda está errada ou a classe é outra).
2. **Guarda ligada** (`.2`): o relatório vira o ledger (`checkCatalogueLedger` da 024), o teste entra no CI (`it.each`, um por item), na
   `test-durations.json` e na célula da `action-matrix.json`. **Nenhum item corrigido nesta spec.**
3. **Prova** (`.3`): a mutação da spec faz a guarda falhar; desfeita no mesmo commit; saída em `evidence.md`.

Aceite de toda task: `pnpm --filter <pacote> typecheck`, `pnpm --filter <pacote> test -- <arquivo>`, `node tools/kit-audit/audit.mjs --check`
(roda a A0), commit isolado. Sem build pesado com mais de duas sessões pesadas na máquina (CLAUDE.md global).

Estado: ○ a fazer · ◐ em andamento · ● feito.

## Fase A — Animação primeiro (régua de animação; decisão do dono em 2026-12-11)
> 🤖 Modelo: `sonnet` (tasks `.2`/`.3` → `haiku`; TA.0 e TA.5.0 são 🧠 — validar com `architect` em `opus` antes de implementar)

Por quê: cerca de 18% dos últimos 300 commits corrigem animação uma arma por vez, cada uma com o seu teste (130 arquivos em `game-weapons-three/tests`),
e os itens voltam reabertos por falta de prova. Esta fase constrói a régua antes de qualquer outra guarda. Ela não depende da A0: cada guarda anota a sua
célula em `evidence.md` e a registra na `action-matrix.json` quando a T0.1 existir. Nenhum item é corrigido nesta fase: o que falha vira ledger.

| Task | O quê | Mecânica? | Aceite por comando? | Estado |
|---|---|---|---|---|
| TA.0 🧠 | T0.3 adiantada: `ActionCase` e `CatalogueSource` em `game-contracts`, `test-support/action-fuzz.ts` com teste de determinismo; e o amostrador da linha do tempo de uma ação (arma ou uso × câmera × andar × mira → 24 amostras de pose), exportado pelo pacote dono do corpo, que A2, A14, A15, A18 e A19 usam (um caminho só, §17) | não | sim | ○ |
| TA.0b | Arbitragem dos alvos da mão (porta > uso > carregar > arma > gesto > outra mão > empurrar) sai de `game-test-room/src/room.ts:1683-1716` para `game-player` como função pura sobre `HandTargets`; a sala só chama; testes da sala verdes; teste unitário da ordem (decisão do dono 2026-12-11: não se sabe se o jogo usa a sala) | não | sim | ○ |
| TA.1 | = T1.4.1 – T1.4.4 (A2 mãos na arma em toda a ação, com golpe, toda recarga, lançadores e arremesso; matriz completa no CI em ≈ 20 arquivos e ≈ 16 shards, número exato da medição do passo 6 da TA.0 — decisão do dono 2026-12-11) | ver Fase 1 | sim | ○ |
| TA.1.0 | Antes da A2 (achados da revisão da TA.0): (a) o host ganha o botão de mirar (ADS, botão direito) e Shift+tecla, para a A2 cobrir a mira de verdade e os usos além do primeiro; (b) teste que o registro de eventos de estágio da sala cai dentro das janelas de recarga dos drivers (a recarga pode ser escalada por `timings.reload`); (c) determinismo de bytes também numa arma (tiro e recuo); (d) `sample.camera` em 3ª pessoa é o olho, não a câmera do ombro (`room.ts:1720-1733`): ler a pose da câmera de 3ª para a A14; (e) em pegar, a mira do caso é sobrescrita: a A2 e a A14 não contam mira em pegar; (f) medir de novo `action-timeline-weapons.test.ts` em `test-durations.json` (o 13,6 s parece copiado) | não | sim | ○ |
| TA.2 | = T3.1.1 – T3.1.3 (A15 usos do corpo), com o item (e): comida e bebida na boca durante toda a janela | ver Fase 3 | sim | ○ |
| TA.3 | = T3.2.1 – T3.2.3 e T3.3 (A14 corpo na câmera, 1ª ↔ 3ª ± 2 cm) | ver Fase 3 | sim | ○ |
| TA.4.0 🧠 | Tornozelo, clavícula e os demais ossos e juntas que a anatomia e as guardas pedirem no `RichRig` (`game-characters-three/src/rich/`; autorizado pelo dono em 2026-12-11): desenho com `architect` em `opus`; toda animação existente igual fora desses ossos; validação do §5 com print por câmera | não | parcial (print) | ○ |
| TA.4.1 | A19 relatório: `BODY_JOINT_LIMITS` (ombro, coluna, pescoço, quadril, joelho, tornozelo; fonte anatômica por número) e varredura de toda pose de ação; **mostrar a lista de limites ao dono antes da TA.4.2** | não | sim | ○ |
| TA.4.2 / TA.4.3 | A19 ledger e guarda em 2 arquivos (câmera); mutação (joelho hiperestendido 10° no correr) | sim | sim | ○ |
| TA.5.0 🧠 | Soltura do arremesso vira dado do SDK: o clipe declara a amostra de soltura, a do pino e a do pavio; `game-test-room/src/weapon-throw.ts` passa a só ler (§1, §17) | não | sim | ○ |
| TA.5.1 | A18 relatório: todo arremessável × câmera × mira | não | sim | ○ |
| TA.5.2 / TA.5.3 | A18 ledger e guarda; mutação (soltura 6 amostras atrasada) | sim | sim | ○ |
| TA.6 | Folha de aprovação: `pnpm check:<área> --sheet=<ação>` gera família × ação × câmera × mira com o `writeStrip` de `tools/check-area/phase-zero.mjs`; a rodada noturna (`nightly-gpu.mjs`) gera as das classes cujos arquivos de animação mudaram; fora do CI (§9) | não | sim (gera e lista os arquivos) | ○ |
| TA.7 | `docs/checklist-ajustes.md`: cada item de animação aberto (§1, §2, §7, §9.2, §10) ganha a guarda e o ledger que o acham; item sem guarda = parar e registrar | sim | sim (grep) | ○ |

Depois da Fase A, toda correção de animação é medida assim: a entrada sai do ledger da guarda e a folha da classe vai anexada ao PR.

## Fase 0 — Matriz viva e sorteio
> 🤖 Modelo: `sonnet` (T0.1 é 🧠 — validar o desenho da matriz com `architect` em `opus` antes de implementar; T0.4 → `haiku`)

| Task | O quê | Mecânica? | Aceite por comando? | Estado |
|---|---|---|---|---|
| T0.1 🧠 | A0: tipos `ActionRequirement` e `TypeRequirement` em `game-contracts`; `tools/kit-audit/matrix.mjs` lê linhas (catálogos e itens), colunas (fontes de `actions.mjs` + dano), cruza com os `requires` e calcula as células; reprova ação sem `requires`, célula sem guarda e catálogo sem contrato de tipo; detecção de "amostra" (vetor literal de ids no teste citado) | não | sim (`audit.mjs --check`) | ○ |
| T0.2 | `action-requires.ts` em cada pacote dono de ação (`game-weapons`, `game-interactables`, `game-items`, `game-vehicles`, `game-destruction`) com o `requires` e o `test` de cada ação (testes existentes; Gn da 024 e An desta spec como `pending`); `matrix-samples.json` com as amostras do inventário | sim | sim | ○ |
| T0.2b | `type-requires.ts` em cada pacote dono de catálogo (categoria → propriedades: cadeira → assento, revólver → tambor, pistola → ferrolho, carro de passageiro → banco com porta...); relatório dos itens que não cumprem, ledger `type-contract-ledger.json` | sim | sim | ○ |
| T0.3 | (adiantada para a TA.0) `ActionCase` e `CatalogueSource` em `game-contracts` (só tipos); `test-support/action-fuzz.ts` (mulberry32, extremos calculados do SDK) com teste próprio de determinismo | não | sim | ○ |
| T0.4 | Mutações da A0 (ação nova sem `requires`; cadeira sem assento; `holstered` com vetor literal) e `evidence.md` | sim | sim | ○ |

Não existe célula marcada à mão como "não se aplica": a célula é calculada pelas propriedades (resposta do dono 1). A regra de ação cuja guarda ainda
não existe (Gn da 024 ou An desta spec) declara `{ guard, pending: true }`, aceito só enquanto a spec dona tiver a task aberta; quando a guarda entra,
a regra passa a apontar o teste.

## Fase 1 — Armas (§1 e §2, prioridade do dono)
> 🤖 Modelo: `sonnet` (tasks `.2` e `.3` → `haiku`; T1.4.4 → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T1.1.1 | A1 relatório: ferrolho no tiro (pistolas), tambor e cão em todo revólver (câmaras cheias/vazias, giro por tiro, tecla de engatilhar), bomba, ferrolho de ação | ○ |
| T1.1.2 / T1.1.3 | A1 ledger e guarda; mutação (tambor fixo) | ○ |
| T1.2.1 | A3 relatório: linha da mira no eixo, nada entre câmera e massa, ponto no plano da lente andando | ○ |
| T1.2.2 / T1.2.3 | A3 ledger e guarda; mutação (massa da calibre 12 deslocada) | ○ |
| T1.3.1 | A4 relatório: coldre e costas (acessório `sling`) no catálogo vivo, 1ª pessoa fora do frustum; arma longa sem `sling` guardada cai no chão | ○ |
| T1.3.2 / T1.3.3 | A4 ledger e guarda; mutação (coldre no centro do quadril) | ○ |
| T1.4.1 | (roda na Fase A) A2 relatório: matriz completa (toda arma × 1ª/3ª × parado/andando × mira alta/reta/baixa, toda ação da linha do tempo); (b) mão de apoio municia; (c) mãos visíveis; (d) lâmina–pega | ○ |
| T1.4.2 / T1.4.3 | (roda na Fase A) A2 ledger e guarda em 6 arquivos (câmera × mira), `it.each` por arma × andar; mutações (mão do `round_in` do Colt Python invertida; escala zero na CBC Pump) | ○ |
| T1.4.4 | (roda na Fase A) CI: `game-weapons-three` de 4 para 8 em `SHARDS` (`ci.yml`), tempos em `test-durations.json`; conferir no CI que nenhum teste passa de 60 s, nenhum arquivo de 150 s e nenhum shard de 8 min (números em `evidence.md`) | ○ |
| T1.5 | Noturno: prints de A2/A3/A4 (3 casos sorteados por dia) em `action-matrix-prints.mjs` | ○ |

## Fase 2 — Veículos
> 🤖 Modelo: `sonnet` (`.2`/`.3` → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T2.1.1 | A12 relatório: (a) 512 raios de fora, (b) tiro na peça desenhada e na de destruição, (c) porta até o batente, (d) entrar em todo banco com porta e sair, (g) nascer nivelado e dormir em 2 s. O sedã fica no relatório como está (frente D3/D4 em andamento) | ○ |
| T2.1.2 / T2.1.3 | A12 ledger e guarda em 4 arquivos (frota dividida como `vehicle-hulls-fleet-1..4`); mutações (fresta capô–para-lama; porta fora do mundo de destruição) | ○ |
| T2.2.1 | A13 relatório: caixa de quadril por lugar, 0,40 m nas pontas e 0,32 m no meio (provisórios); **mostrar a lista da frota ao dono e esperar o ok antes da T2.2.2** | ○ |
| T2.2.2 / T2.2.3 | A13 ledger e guarda; mutação (banco do `boxy_hatch` estreitado) | ○ |

## Fase 3 — Corpo e câmera
> 🤖 Modelo: `sonnet` (`.2`/`.3` → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T3.1.1 | (roda na Fase A) A15 relatório: palma, cápsula da mão, cotovelo e punho, mãos espelhadas, sentido do giro, em todo uso de `hand-uses.json` e `item-uses.json`, 1ª e 3ª | ○ |
| T3.1.2 / T3.1.3 | (roda na Fase A) A15 ledger e guarda; mutação (giro do registro invertido) | ○ |
| T3.2.1 | (roda na Fase A) A14 relatório: contrato da câmera no `game-test-room`; corpo no frustum e no plano próximo em toda pose de ação (deitar, sentar, pegar no armário, usos, mirar); 1ª ↔ 3ª ± 2 cm | ○ |
| T3.2.2 / T3.2.3 | (roda na Fase A) A14 ledger e guarda; mutação (câmera deitada 10 cm mais baixa) | ○ |
| T3.3 | (roda na Fase A) CI: A14 e A15 em 2 arquivos cada (por câmera); `game-characters-three` entra em `SHARDS` com 2; tempos em `test-durations.json` | ○ |

## Fase 4 — Dano e peça solta
> 🤖 Modelo: `sonnet` para A9 e T4.2.1; `haiku` para T4.2.2 (ligar a A5 pacote por pacote é mecânico)

| Task | O quê | Estado |
|---|---|---|
| T4.1.1 | A9 relatório: matriz material × ação no kernel; resposta e marca por objeto nos pacotes fora da casa | ○ |
| T4.1.2 / T4.1.3 | A9 ledgers e guardas; mutações (`fabric` sem estilo; vidro do forno trocado; madeira sem `burns`) | ○ |
| T4.2.1 | A5: `looseParts(root)` em `game-shapes-three` com teste próprio; relatório em `game-vehicles-fleet` e `game-weapons-three` primeiro | ○ |
| T4.2.2 | A5 nos outros pacotes com `catalog-cases.ts` (um commit por pacote), ledger por pacote; `matrix.mjs` reprova pacote sem `loose-parts.test.ts` | ○ |
| T4.2.3 | Mutações (antena do sedã 5 cm acima; lâmina do machado 2 cm fora) | ○ |

## Fase 5 — Estado, desenho e item
> 🤖 Modelo: `sonnet` (`.2`/`.3` → `haiku`). Espera o G2 da 024 (estado depois da ação).

| Task | O quê | Estado |
|---|---|---|
| T5.1.1 | A10 relatório: estado → desenho em toda ação oferecida; conteúdo retirado sai do desenho; programa anima e soa; líquido na mão | ○ |
| T5.1.2 / T5.1.3 | A10 ledger e guarda; mutação (lixeira esvaziada com o lixo desenhado) | ○ |
| T5.2.1 | A11 relatório: pegar, vestir, usar no contexto, inventário ida e volta, em todo `GOODS_ITEMS` | ○ |
| T5.2.2 / T5.2.3 | A11 ledger e guarda; mutação (shampoo sem o lugar `shower`) | ○ |

## Fase 6 — Desempenho, projétil e efeito no tempo
> 🤖 Modelo: `sonnet` (`.2`/`.3` → `haiku`)

| Task | O quê | Estado |
|---|---|---|
| T6.1.1 | A16 relatório: unidades de trabalho por passo com N dormindo (100 → 5000) e k fixo; noturno: mediana da `house_complete` parada | ○ |
| T6.1.2 / T6.1.3 | A16 ledger e guarda; mutação (acordar tudo a cada passo) | ○ |
| T6.2.1 | A7 relatório: lançador × munição × {reto, céu, água, chão} | ○ |
| T6.2.2 / T6.2.3 | A7 ledger e guarda; mutação (rastro desligado acima de 30°) | ○ |
| T6.3.1 | A8 relatório: envelope de toda receita de fogo e explosão × material; continuidade de todo som em laço | ○ |
| T6.3.2 / T6.3.3 | A8 ledger e guarda; mutação (chama do míssil piscando) | ○ |

## Fase 7 — Ferramentas da sala e ícones
> 🤖 Modelo: `haiku`

| Task | O quê | Estado |
|---|---|---|
| T7.1 | A17: F1 lista toda tecla; log cobre a sessão ou avisa o corte (testes + mutação) | ○ |
| T7.2 | A6: `hotbar-icons` cobre tudo o que a barra aceita (testes + mutação) | ○ |

## Fase 8 — Fechamento
> 🤖 Modelo: `haiku` (revisão → `code-reviewer` `sonnet`)

| Task | O quê | Estado |
|---|---|---|
| T8.1 | `specs/regras/04-testes-contratos.md`: a regra para o futuro (item, catálogo ou ação novos entram na matriz; célula sem cobertura reprova; pacote que desenha entra com `catalog-cases.ts`, `z-fighting.test.ts` e `loose-parts.test.ts`). Resumo de uma linha no `CLAUDE.md` §4 | ○ |
| T8.2 | Sorteio noturno: semente do dia × 2000 em `nightly-gpu.mjs`, com o aviso e o comando para repetir | ○ |
| T8.3 | `docs/checklist-ajustes.md`: cada item ganha a guarda que o acha (nome do teste e do ledger); itens 🟡 continuam abertos até o print do dono | ○ |
| T8.4 | Tabela final em `evidence.md`: guarda, itens no ledger, custo medido no CI, células calculadas por ação e itens no `type-contract-ledger.json` | ○ |

## Prompt de execução

```text
/oh-my-claudecode:autopilot Execute a spec specs/025-matriz-de-acoes/ do adatechnology-game-kit (leia spec.md, plan.md e tasks.md antes de começar,
e CLAUDE.md, specs/regras/04, 05, 07, 09, 12, 13, 17 e 18, e a spec 024, da qual esta usa o checkCatalogueLedger e o houseCatalogueCases()).
Trabalhe num worktree próprio a partir da origin/main. Uma fase por vez, na ordem do tasks.md (A animação → 0 → 1 armas → 2 veículos → 3 corpo → 4 dano e peça
solta → 5 estado e item → 6 desempenho, projétil e efeito → 7 → 8), um PR por fase.
Fase A: TA.0 e TA.5.0 🧠 → validar com architect model=opus antes de implementar; TA.4.1 para e mostra a lista de limites das articulações ao dono
antes da TA.4.2; a TA.6 (folha de aprovação) usa a GPU da máquina, nunca no CI, e só com no máximo duas sessões pesadas.
Modelos: T0.1 🧠 → validar o desenho da matriz por propriedades com architect model=opus antes de implementar; tasks .1 (relatório) → executor model=sonnet;
tasks .2 e .3 (ledger, guarda ligada, mutação) → executor model=haiku, salvo onde o tasks.md diz outro; T4.2.2 → executor model=haiku por pacote;
revisão de cada PR → code-reviewer model=sonnet.
Escalada: gate falhou 2x → sobe um nível (haiku→sonnet→opus) e registra em evidence.md.
Regras do ciclo: catálogo sempre do SDK (catalog-cases.ts ou o enumerador exportado), nunca vetor literal de ids. O relatório lista TODOS os itens
que falham e vai inteiro para evidence.md; item do Anexo A da spec que não aparece = parar e registrar. A guarda entra com o relatório como dívida
que só diminui (ledger); não corrija item nesta spec. Cada guarda registra a sua célula em tools/kit-audit/action-matrix.json. Um teste por item
(it.each), nenhum teste síncrono > 60 s. Nada de GPU ou navegador no CI (§9): o que só a GPU vê vai para a rodada noturna.
Não toque nos arquivos das frentes em andamento (explosão a 60 fps #779 e seguintes, sedã D3/D4, spec 024 P1/G0 e o tasks.md da 024).
Cada task fecha com typecheck + testes do pacote + node tools/kit-audit/audit.mjs --check + commit isolado, evidência em evidence.md.
Máquina ocupada (pre-push estourando tempo): git push --no-verify só em branch de PR e acompanhar o CI.
Respostas do dono (spec.md, "Respostas do dono (2026-12-04)"): a matriz se monta pelas propriedades (cada ação declara o requires; nada de "não se
aplica" à mão; item sem a propriedade do seu tipo vai para o type-contract-ledger); as guardas pesadas rodam inteiras no CI em shards paralelos
(divisão em "Divisão no CI": game-weapons-three 4→8 shards, A2 em 6 arquivos, nenhum teste > 60 s, nenhum arquivo > 150 s, nenhum shard > 8 min);
bandoleira = acessório sling, sem ele a arma longa guardada cai no chão; banco de trás 0,40/0,32 m provisórios.
Pare e pergunte antes de: mexer em golden, mudar limite de guarda existente, apagar teste ou entrada de ledger, merge, e ligar a A13 (T2.2.2): mostre
antes a lista da frota ao dono.
```
