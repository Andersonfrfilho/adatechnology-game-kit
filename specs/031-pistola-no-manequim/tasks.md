# 031 — Tarefas

Marcado só o que foi medido **e** visto no print.

## Fase 1 — Pistola na mão
> 🤖 Modelo: `sonnet`

- [x] 1.1 Pegada com duas mãos, destro e canhoto (Glock 17).
- [x] 1.2 Recarga completa com ferrolho, coldre (cintura, coxa, colete), engatilhar, limpar pane, conferir câmara, olhar a arma.
- [x] 1.3 O ferrolho é puxado e solto: a mola o fecha sozinha e a mão não o acompanha (também na conferência da câmara).
- [x] 1.4 Miras abertas em todas: massa com ponto, alça com entalhe e dois pontos, topos nivelados; revólver com ponto vermelho só na massa.
- [x] 1.5 Nada cobre a linha de mira (cão, armação, nariz do ferrolho): subida da linha 0 nas 21 armas de mão nomeadas.
- [x] 1.6 A linha de mira cai no olho do lado da mão que atira, calculada por corpo e por pistola.
- [x] 1.7 Polegar da mão que atira espetado para cima na mulher com a Beretta 92.
- [x] 1.8 Curso do ferrolho maior que o cartucho e cano fixo na armação: `desert_eagle_mark_xix`, `hk_usp`, `walther_p99`, `sig_sauer_p320`, `beretta_92fs`, `pistol_9mm`.
- [ ] 1.9 Ver as 26 armas de mão no manequim: pegada, dedos, gatilho, recarga, ejeção, coldre.
- [x] 1.10 Revólver: abrir o tambor, extrair, carregar (avulso e jet loader), fechar, armar o cão.
- [ ] 1.11 Uma mão, duas pistolas, andando, pegada com a mão embaixo.
- [ ] 1.12 Botão direito: aproximar a câmera até o olho na linha da mira, nas duas câmeras.

## Fase 2 — O que cada pistola aceita (dados)
> 🤖 Modelo: `sonnet` (2.1 🧠 validar com `opus`)

Hoje, no `firearms.json`, toda pistola declara só o encaixe de carregador (`mag_pistol`): nenhuma aceita lanterna, laser, silenciador ou red dot. O SDK já tem os modelos dos acessórios
(`models/attachments/`), a regra de encaixe (`canFit`) e o carregador alongado, usados nas armas longas.

- [x] 2.1 🧠 Encaixes próprios de pistola: trilho sob o cano, rosca do cano, corte do ferrolho para red dot. Silenciador só com cano rosqueado, que é uma peça à parte.
- [x] 2.2 Conferir a tabela abaixo em fonte (manual ou ficha do fabricante) e gravar `mounts` com a fonte. O que vale é o `firearms.json`; sem `source` (trilho da Glock, P320 e Five-seveN, red dot da P226) é de memória.
- [x] 2.3 Lugar de cada acessório em cada modelo desenhado (`mount-frames.ts`), nada atravessando nem tapando a mira.

Tabela de partida, **de memória, a conferir**. "Versão" = só em variante do modelo.

| Pistola | Lanterna e laser (trilho) | Silenciador (cano rosqueado) | Red dot | Carregador alongado |
|---|---|---|---|---|
| Glock 17, 18, 19 | sim | sim | versão MOS | sim |
| Taurus G2C | sim (falta desenhar o trilho) | sim | não | sim |
| Taurus TS9 | sim | sim | a conferir | sim |
| Taurus TH380 | a conferir | a conferir | não | a conferir |
| SIG P226 | versão com trilho | sim | versão | sim |
| SIG P320 | sim | sim | versão | sim |
| HK USP | sim, com adaptador | sim | não | a conferir |
| Walther P99 | sim | sim | não | a conferir |
| FN Five-seveN | sim | sim | versão | sim |
| Beretta 92FS | versão (92A1, M9A1) | sim | não | sim |
| CZ 75 | versão (SP-01) | sim | não | sim |
| Taurus PT100 | versão | a conferir | não | a conferir |
| Colt M1911 | versão com trilho | sim | não | sim |
| Makarov PM | não | a conferir | não | não |
| Desert Eagle | a conferir | não | sim, trilho de cima | não |
| Revólveres (Taurus 82, S&W 686, S&W 29, Python) | não | não (o gás sai pelo vão do tambor) | a conferir | não: jet loader |

## Fase 3 — Acessórios com animação
> 🤖 Modelo: `sonnet`

Todas com som, destro e canhoto, nas duas câmeras.

- [x] 3.1 Lanterna: encaixar e tirar; ligar e desligar com o dedo no botão.
- [x] 3.2 Laser: idem; o ponto cai onde a bala vai.
- [x] 3.3 Silenciador: tirar do corpo, levar à boca do cano, rosquear, voltar à pegada; e o inverso.
- [x] 3.4 Red dot: encaixar e tirar; ligar e desligar; mira pelo vidro.
- [x] 3.5 Carregador alongado: sai do porta-carregador sem atravessar, entra no cabo, sobra embaixo; porta-carregador próprio; peso e quantidade reais.
- [x] 3.6 Coldre conforme o acessório: o que não cabe não é oferecido.
- [x] 3.7 Mira de fibra (massa vermelha, alça verde) como opção; o desenho já existe.

## Fase 4 — Trava e seletor
> 🤖 Modelo: `sonnet`

- [x] 4.1 Trava de alavanca: o polegar sobe e desce a peça, com som; só nas que têm. Glock 17 e 19 não têm: a trava é a lâmina do gatilho.
- [x] 4.2 Desarmador da Beretta 92, P226 e PT100: baixa o cão.
- [x] 4.3 Seletor de rajada: só na Glock 18. Passar para a traseira esquerda do ferrolho (hoje está à direita) e animar.

## Fase 5 — Contrato e regra
> 🤖 Modelo: `sonnet` (5.1 🧠 validar com `opus`)

- [ ] 5.1 🧠 Contrato tipado da pistola em `game-weapons`: peças, comandos, encaixes, coldres, ações, sons.
- [ ] 5.2 Testes que percorrem o catálogo: curso maior que o cartucho, cano fixo, linha de mira livre e nivelada, mãos a menos de 2 mm, nada atravessando, toda ação com animação e som. Pendentes numa lista que só diminui.
- [ ] 5.3 Regra 20 em `specs/regras/` e a linha dela no `CLAUDE.md`.

## Fase 6 — Na sala
> 🤖 Modelo: `sonnet`

- [ ] 6.1 Tudo no menu que já existe: pistola, mão, coldre, porta-carregador, acessórios, ações.
- [ ] 6.2 Sons ligados ao `WeaponAudio`; peso do equipamento.
- [x] 6.3 Reação ao tiro por região do corpo e sangue.
- [ ] 6.4 Limpeza: ajustes de depuração, alocação por quadro, arquivos longos; goldens, custos, changeset; medição de quadros.

## Prompt de execução

```text
/oh-my-claudecode:autopilot Execute a spec specs/031-pistola-no-manequim/ (leia spec.md e tasks.md antes de começar). Uma task por vez, na ordem do tasks.md.
Modelos: todas as fases -> executor model=sonnet · T2.1 e T5.1 🧠 -> opus (validar com architect antes) · revisão final -> code-reviewer model=sonnet.
Escalada: gate falhou 2x -> sobe um nível e registra em evidence.md. Cada task fecha com typecheck + testes + print olhado nas duas câmeras + commit isolado.
Pare e pergunte antes de: push, PR, qualquer dado de encaixe sem fonte.
```

## Decisões do dono (22/12/2026)

- Pistolas e revólver Taurus (`taurus_g2c`, `taurus_ts9`, `taurus_pt100`, `taurus_th380`, `taurus_82`) **desabilitados por enquanto**, não removidos: `"offMenu": true` em `firearms.json`; apagar a linha reabilita.
- Beretta 92FS redesenhada pelas fotos (preta e prata, `finish: 'stainless'`). Redesenhar as outras do mesmo jeito, nesta ordem: S&W 686 (e demais revólveres), 1911, USP, P99, CZ 75, P226, Makarov, Desert Eagle, Five-seveN, P320; Glock só detalhe.
- [x] Polegar puxa o cão (`cock`) e o desarma (`decock`), com som.

## Retorno do dono na sala (22/12/2026)

- [x] R1 Tremor da mão ao mexer a pistola; dedos da esquerda atravessando a direita e a pistola (pegada pela lateral).
- [x] R2 Pegada por baixo do cabo: chegava a 65 mm longe do cabo olhando para o chão (feminino, primeira pessoa); a arma vai para a posição do corpo conforme o olhar desce: no máximo 5 mm (`handgun-hands-any-pitch.test.ts`).
- [x] R3 Alvos reagem, sangram, caem e levantam curados.
- [x] R4 Terceira pessoa: corpo e arma viram para o ponto da mira (erro medido abaixo de 2°). O cano fica ao lado da câmera, então a bala pode acertar antes quem está no meio.
- [x] R5 Terceira pessoa: marca vermelha onde o tiro para antes da mira (`shot-block.ts`), e câmera no ombro ao mirar (`shoulderAimed`), do lado da mão que atira.
- [x] R6 Furo conforme energia, massa e munição; ponta oca abre.
- [x] R7 Ferrolho aberto quando a pistola esvazia, e ao pegar uma vazia.
- [x] R8 Fresta do cão nas pistolas de cão externo; Five-seveN com desenho próprio.
- [x] R9 Fratura exposta nos braços e pernas com tiro forte (`bone-strike.ts`, `fractures.ts`). O membro ainda não dobra na fratura.
- [x] R10 Órgãos no caminho da bala, com consequência, e raio-x dos alvos (`organ-strike.ts`, `organ-shots.ts`; cobre a parte pura de 027 T4.4 a T4.6). Limites e tempos são estimativa nossa, sem fonte.
- [x] R11 Cores de fábrica por pistola (`finishes.ts`), escolhidas no painel e lembradas por arma. Sem lista do fabricante: Glock cinza, qual metade da CZ 75 de duas cores é clara, P226 e M1911 inox.
- [x] R14 Vão vazado no cabo da Desert Eagle (123 mm²) e na cauda da 1911, e fresta na Beretta: fechados, com teste da silhueta em todas as armas curtas (`handgun-silhouette.test.ts`).
- [x] R12 (peças paradas juntas por material no `join-parts.ts`: 78–158 chamadas viraram 18–24 por pistola) Custo de desenho: 8 pistolas passaram do gravado (Five-seveN 80 -> 158 chamadas, Beretta 92 90 -> 134). Juntar as peças paradas do mesmo material (`mergeByMaterial`) depois que a mão achou a pegada; não regravar antes disso.
- [x] R13 Revólver: recarga com carregador rápido (`sidearm-cylinder.ts`), destro e canhoto, nas duas câmeras; coldre e porta-carregador próprios.
- [ ] R15 Escudo balístico (pedido de 23/12/2026, depois das pistolas): uma mão no escudo, pistola na outra; para bala e estilhaço, com marca do tiro; contrato do §19; duas câmeras.
- [ ] R16 Com tudo pronto: medir desempenho e conferir de novo cada item (pedido de 23/12/2026).
