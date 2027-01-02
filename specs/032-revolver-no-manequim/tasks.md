# 032 — Tarefas

Marcado só o que foi medido **e** visto no print. "Mec." = o que fazer está todo descrito. "Cmd" = um comando diz se passou.

## Fase 1 — Contrato e fontes
> 🤖 Modelo: `sonnet` (T1.2 é 🧠: `opus`; T1.3 e T1.4 → `haiku`)

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [ ] | 1.1 Ler os manuais de S&W (686, 29), Colt (Python) e Taurus (82): giro, retém, extrator, calibres, encaixes de fábrica | não | não | Tabela em `evidence.md` com URL e página; o não achado fica marcado |
| [ ] | 1.2 🧠 Desenhar o `CylinderContract` e o dono de cada número | não | não | Tipo decidido e registrado em `plan.md` |
| [ ] | 1.3 Gravar o contrato dos seis em `handguns.ts` com os dados da 1.1 | sim | sim | `typecheck` |
| [ ] | 1.4 Teste: todo revólver tem tambor completo, coerente com `firearms.json`, com fonte ou na lista de pendentes | sim | sim | `handgun-contract-complete.test.ts` reprova sem o campo |

## Fase 2 — Bancada
> 🤖 Modelo: `sonnet` (2.1 → `haiku`)

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [ ] | 2.1 Dedos, guarda, dedos na guarda e coronhada passam a percorrer o catálogo inteiro, não o menu | sim | sim | `taurus_82` aparece na saída do teste |
| [x] | 2.2 Escudo, desarme, deitado, ajoelhado, correndo, uma mão e coldre básico percorrem os seis | não | sim | Lista de reprovações em `evidence.md`, cada uma com causa |
| [x] | 2.3 `reload-visible.test.ts`: trocar o `>= 0` por aceite que reprove recarga sem bala visível | não | sim | O teste reprova com a bala escondida de propósito |

Reprovação achada na 2.2 entra como tarefa nova nesta lista, ou como pendente numa lista do teste que só diminui.

## Fase 3 — Estado do tambor e giro
> 🤖 Modelo: `sonnet`

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [x] | 3.1 O tambor do corpo lê a munição da arma; sai a contagem própria de `sidearm-cylinder.ts` | não | sim | `revolver-cylinder-state.test.ts`: pegar a arma com 3 de 6 mostra 3 nas duas câmeras; reprova no código antigo |
| [x] | 3.2 Giro e gesto do retém lidos do contrato | não | sim | Teste compara o sinal do giro e o curso do retém por arma |
| [x] | 3.3 Curso do extrator pelo contrato (inteiro ou parcial) | não | sim | Teste mede quanto do estojo sai |

| [x] | 3.4 Depois do tiro, a câmara deflagrada fica no cano (hoje `revolverView` mostra vazia a 0 com a 1 no cano, nas duas câmeras; achado na 3.2) | não | sim | Teste que reprova no código antigo |

## Fase 4 — Recarga e ações
> 🤖 Modelo: `sonnet`

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [x] | 4.1 Animação bala a bala, vazia e parcial, nas duas câmeras, destro e canhoto; a bala viva fica | não | sim | `revolver-reload-one-by-one.test.ts` + prints |
| [x] | 4.2 Recarga interrompida deixa no tambor o que já entrou | não | sim | Teste: parar na terceira bala deixa três |
| [x] | 4.3 O corpo toca bala a bala ou carregador rápido conforme o plano da recarga | não | sim | Teste reprova `one_by_one` tocando o carregador rápido |
| [x] | 4.4 Conferir o tambor: abrir, olhar, fechar, com som | não | sim | Ação no menu; `tools/kit-audit/actions.mjs` passa |
| [ ] | 4.5 Sons de bala entrando uma a uma | não | sim | `reload-sounds.test.ts` |
| [ ] | 4.6 Recarga bala a bala também nos genéricos `revolver_357` e `revolver_38` (pedido do dono, 27/12): `family` e `timings` com o `perRound` dos de marca | sim | sim | `revolver-reload.test.ts` percorre os seis contratos; `reload-visible.test.ts` e goldens verdes; sala nas duas câmeras |

## Fase 5 — Mãos
> 🤖 Modelo: `sonnet`

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [x] | 5.1 Reproduzir na sala "a mão está esquisita" e "quem põe as balas", depois do retrabalho de 23/12 | não | não | Prints de cima e das duas câmeras em `evidence.md`, com o veredito por item |
| [ ] | 5.2 Corrigir a causa do que a 5.1 e a 2.2 acharem | não | sim | Teste que reprova no código antigo; `revisor-anatomia` e `revisor-naturalidade` sem violação aberta |

## Fase 6 — Desenho
> 🤖 Modelo: `sonnet` (6.4 → `haiku`)

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [x] | 6.1 Anotar arquivo, autor e licença das fotos do 686 e do Python | sim | não | Comentário em `revolver-trace.ts`; sem a origem achada, registrar |
| [x] | 6.2 Traçado próprio do Model 29 de foto licenciada | não | sim | `handgun-silhouette.test.ts`, `z-fighting.test.ts`, `--cost-check` |
| [ ] | 6.3 Traçado próprio do Taurus 82 de foto licenciada (**adiada pelo dono**, 27/12: Taurus desativadas por enquanto) | não | sim | idem |
| [x] | 6.4 Rodar de novo a bancada de mãos e coldre com os traçados novos | sim | sim | Fase 2 verde |

## Fase 7 — Sala e entrega
> 🤖 Modelo: `sonnet` (7.2 → `haiku`)

| | Tarefa | Mec. | Cmd | Aceite |
|---|---|---|---|---|
| [ ] | 7.1 Folha de prints dos cinco revólveres visíveis e do `taurus_82`: quadril, mira, terceira pessoa dos dois lados, por cima e por baixo | não | não | Cada imagem lida por quem fez |
| [ ] | 7.2 README, changeset, miniaturas, custos e goldens (Node 22) | sim | sim | CI verde |
| [ ] | 7.3 `code-reviewer` e os revisores da área; um PR só, aberto quando pronto | não | não | Aprovado, sem achado aberto |

## Prompt de execução

```text
/oh-my-claudecode:autopilot Execute a spec specs/032-revolver-no-manequim/ (leia spec.md, plan.md e tasks.md antes de começar).
Uma task por vez, na ordem do tasks.md; a fase 6 pode correr em paralelo depois da fase 1.
Modelos: fases 1 a 7 -> executor model=sonnet · T1.3, T1.4, T2.1, T6.4 e T7.2 -> executor model=haiku · T1.2 🧠 -> opus (validar com architect antes)
· revisão final -> code-reviewer model=sonnet, mais revisor-anatomia, revisor-naturalidade e revisor-z-fighting.
Um agente por tarefa ou grupo pequeno; subagente que escreve código lê security.md, code-standart.md e feature-review.md.
Escalada: gate falhou 2x -> sobe um nível (haiku->sonnet->opus) e registra em evidence.md.
Cada task fecha com typecheck + testes + lint + commit isolado, evidência em evidence.md; tarefa visual também com print das duas câmeras, lido.
Nunca escrever fonte que não foi lida. Push de branch de PR pode usar --no-verify; não mesclar.
Pare e pergunte antes de: abrir o PR, trocar uma "decisão por padrão" do spec.md, ou usar foto sem licença clara.
```
