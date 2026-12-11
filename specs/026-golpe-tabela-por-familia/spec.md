# 026 — Golpe: a tabela do golpe por família, derivada do alcance do braço

**Dono:** Anderson · **Aberta em:** 2026-12-11 · **Regras:** CLAUDE.md §1 (SDK primeiro), §2 (motor genérico), §5 (todas as câmeras), §9 (GPU fora do CI), §10 (tudo tipado), §14 (workers)
**Depende de:** PRs #790 (golpe na mira), #795 (cotovelo ≤ 130°), #797 (trilha de juntas, `HandStrike.track`). Esta spec continua o #797, que fechou sem corrigir o que aparece na tela.

## Problema

Defeito do dono, 3ª pessoa, 2026-12-11 (`bugs-prints/PROMPT-golpe-faca-pose.md`): no golpe de facão o antebraço dobra todo contra o braço, a mão fica enfiada no
ombro, a lâmina aponta para trás da cabeça e, no impacto, a lâmina fica deitada de chapa, perpendicular ao arco. O #795 baixou o cotovelo para ≤ 130° em 38/38. Sobram:

- **lâmina de chapa:** `strike-pose-through-blow` (lâmina ≤ 15° do plano do arco no impacto e no seguimento, ponta a mais de 0,15 m da cabeça): **20 de 38** (ferramenta e mão) falham;
- **saltos de giro:** `strike-arm-playback` (a mão desenhada gira como a mão da trilha, sem salto de ramo > 90° entre quadros, mão na tela em 1ª pessoa): **72 de 76** falham, porque 3ª e 1ª pessoa ainda
  não desenham pela trilha; o cutelo (85°, quadro 16→17 na 3ª pessoa) e a faca (125–179° na volta da estocada) giram o antebraço pelo lado longo.

## A raiz medida

A tabela do golpe (`melee-families.json`, caminho da mão por fase em `strike-hand-path.ts`) e a pegada pedem o punho num ponto que a **trilha de juntas não alcança**:
no impacto o punho fica 0,08–0,11 m além do alcance do braço (mão esquerda, faca, taco). O alcance real do braço conta a protração da escápula
(`ArmShell.far` = punho + 0,11 m + palma); a marcha (`armChain`) não tinha a escápula. Enquanto a tabela pedir esse ponto, só uma das duas coisas segue a trilha:

- o braço desenhado segue a trilha e a mão sai do cabo (as guardas de pegada estouram);
- a ferramenta segue a mão da tabela e o golpe erra a mira, ou o braço desenhado não toca a trilha (os saltos).

Seis tentativas de desenho, todas revertidas (medições em `bugs-prints/golpe-antebraco/progresso-r5.md`, `progresso-r6.md`, `A-DONE.md`):

| # | tentativa | resultado medido | por que falhou |
|---|---|---|---|
| 1 | limitar o `shell` do golpe a 0,95·(braço+antebraço)+palma | aim-strike 18 → 45–49/125 | a linha da mira fica fora do braço sem escápula (facas, cutelo, frigideira sem pega) |
| 2 | ferramenta posta pela cinemática direta do braço marchado (passo 1b/1c) | aim-strike 93–113/125 | a ferramenta sai da mira que a tabela garante |
| 3 | assento (`seat`) pela cinemática direta (passo 2) | guardas não melhoraram (A-DONE, `passo2/seat-fk.patch`) | mesma raiz: a mão da trilha não é a mão da tabela |
| 4 | `wip-q7`: giro só no plano do arco, estado do braço por rolagem | aim-strike 94/125 com a ferramenta assentada na mão desenhada | a mão direita melhora (torção ~0, machadinha passa); mão esquerda e 1ª pessoa desenham outro ombro |
| 5 | escápula na marcha + 3ª e 1ª pessoa tocam a trilha (`5ad3d2499`) | pegada 66 → 68, mãos 20 → 36, assento 11 → 16, lateral 2 → 4, tool-grip 1 → 3; playback 72 → 44/76 (s3) | o braço desenhado vem da trilha e a ferramenta e a mão de apoio seguem a tabela |
| 6 | q7 + IK de dois ossos do punho em 1ª e 3ª pessoa (`d16fb7c14`) | aim 19, mãos 26, assento 16, clear 21/39, lateral 3, tool-grip 10, edge 0 → 9, pose 30/38; playback 12/76 | a IK conserta o toque na trilha e quebra o resto: a ferramenta deixa a mão da tabela |

Mais três tentativas de estabilizar o giro (r6: `armStateOf` nas pontas, referência do polo pelo cone mais estreito, punho nunca mais perto do ombro que o cotovelo a 130°): playback 8/76 → 9/76, nenhuma
guarda melhorou. A raiz do que sobra é o transporte do polo do swivel (`frameAt`, menor giro a partir de uma só referência) quando a linha ombro→punho varre mais de 90° num golpe
com giro e swivel presos no limite (±1,5/±1,6 rad) quase o golpe inteiro.

Conclusão: o defeito não está no desenho e sim na **tabela**: ela descreve a mão onde a trilha não chega. Remendar o desenho (tentativas 1–6) move o erro para as guardas vizinhas.

## Abordagem

1. **Tabela do golpe por família, derivada do alcance do braço.** O arco de cada família (`MELEE_FAMILIES`) passa a vir do alcance do braço com escápula (ombro → mira), não do traço desenhado
   à mão por família: o punho fica dentro de 0,95 do alcance no impacto e em todo o golpe. Muda `decide`/`input.axis` em `game-weapons` (`strike-hand-path.ts`, `strike-decision.ts`).
2. **Pegada junto.** A mão de apoio e a palma no cabo saem do mesmo arco: a tabela de pegada (`melee-grip.ts`) lê o ponto que a tabela do golpe entrega, nunca outro.
3. **Mira no impacto da lâmina.** O ponto que bate (a parte da lâmina no fio, no cabo do martelo, na cabeça do taco) cai na mira; o resto do arco só tem de ficar no plano.
4. **Só depois**, 3ª e 1ª pessoa tocam a trilha (reaplicar a escápula do `5ad3d2499` e o `wip-q7` de `bugs-prints/golpe-antebraco/passo3`), porque então a trilha e a tabela coincidem e as
   guardas de pegada não dependem de qual das duas o desenho segue. Se o polo ainda saltar, a trilha leva o polo amostra a amostra (contrato v3 em `game-contracts`, muda `arm-chain` e as duas vistas).
5. A marcha continua dentro do job diferido `BLOW_DECISION` (§14): nenhum cálculo novo no quadro.

Cada família é medida inteira (nunca uma arma só): faca, lâmina curta, média e longa, machado, martelo, taco, cassetete, picareta, katana.

## Critérios do dono

De `bugs-prints/PROMPT-golpe-faca-pose.md`, por família inteira, amostra a amostra, 3ª e 1ª pessoa:

- **Preparação:** mão acima e atrás do ombro do braço que golpeia, cotovelo entre 90 e 120°, lâmina para trás e para cima, a mais de 15 cm da cabeça.
- **Impacto e seguimento:** lâmina no plano do arco, fio na frente, apontando para baixo e para a frente; desvio do plano do arco ≤ 15°.
- **Volta:** o caminho inverso da preparação, cotovelo nunca além de 130°.
- **Limites humanos não mudam:** giro do antebraço, desvio e flexão do punho e dobra do cotovelo ficam onde estão.
- **Prova (§5):** prints de machete, meat_cleaver, police_baton, baseball_bat e sledgehammer em preparação, meio, impacto e volta, em 3ª pessoa de lado (90°), por cima do ombro e 1ª pessoa, lado a lado
  com a main, com o ângulo do cotovelo e o da lâmina impressos em cada quadro.
- Sem lista de exceções; golden só intencional, com a lista; commits e PR dizem se a correção é na raiz ou remendo.

## Guardas e tetos

Tetos em falhas por total de casos, escritos antes da correção, **nunca subidos**; cada guarda vai a zero por queda do número, não por lista de nomes.

| guarda (pacote `game-weapons-three`) | medido na base | teto desta spec | meta |
|---|---|---|---|
| `strike-pose-through-blow` (cotovelo, lâmina, ponta) | 20/38 | 20 | 0 |
| `strike-arm-playback` (3ª e 1ª pessoa tocam a trilha) | 72/76 | 72 | 0 |
| `strike-arm-track` (trilha nos limites, sem salto) | 0/39 | 0 | 0 |
| `edge-forward` | 0/129 | 0 | 0 |
| `aim-strike` | 18/125 | 18 | 0 |
| `melee-grip` | 66/97 | 66 | 0 |
| `melee-hands-first` | 20/58 | 20 | 0 |
| `two-hand-seat` | 11/16 | 11 | 0 |
| `strike-clear-of-body` | 13/39 | 13 | 0 |
| `side-handle-baton` | 2/9 | 2 | 0 |
| `tool-grip-body` | 1/41 | 1 | 0 |

Regra de passagem: nenhuma guarda sobe; cada passo da abordagem mede todas, uma suíte por vez (`--maxWorkers=4`, carga < 16), antes e depois.

## Fora de escopo

Animação de golpe de animais e de veículos; mudar limites humanos do braço; recriar a tabela de armas de fogo (§5 de armas é outra spec).
