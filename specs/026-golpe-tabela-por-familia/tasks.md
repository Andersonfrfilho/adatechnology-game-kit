# 026 — Tarefas (revisão 2, 2026-12-11)

Aceite de toda task: `pnpm --filter <pacote> typecheck`, `pnpm --filter <pacote> test`, as guardas da spec medidas antes e depois (uma suíte por vez, `--maxWorkers=4`, carga < 16),
commit isolado que diz se é raiz ou remendo. Nenhum teto sobe. Mesmo passo falhou duas vezes pelo mesmo motivo: parar e levar a escolha ao dono.

## Fase 0 — Guardas antes da correção
> 🤖 Modelo: `sonnet`

- [x] T0.1 `strike-track-rest` e o sinal do `hinge` (#797, `7dca6b4db`).
- [ ] T0.2 `strike-path-step` em `game-weapons` (puro): capturar da sala as entradas reais da tabela das 18 armas × 2 mãos × 3 miras como fixture (o corpo sintético não cruza a
      cabeça) e medir o passo entre amostras vizinhas. Teto escrito no valor medido.
- [ ] T0.3 `strike-hand-speed` e `strike-table-residual` em `game-weapons-three`, com tetos no valor medido. 🧠 os tetos-meta de velocidade precisam de fonte: conferir a
      referência de anatomia nas fontes primárias antes de virarem régua.
- [ ] T0.5 **Guarda de entrada** (pedido do dono, 2026-12-11): toda arma de `action.kind` `melee` ou `tool` do catálogo tem família de golpe ou está na lista de pendentes com
      motivo (padrão do `kit-audit`, regra `every-action-animated`: a lista só diminui, entrada nova sem família falha no CI). Hoje entram como pendentes as 8 ferramentas sem família.
      Todas as guardas desta spec iteram `MELEE_FAMILIES` e o catálogo, nunca uma lista de nomes: arma nova numa família cai sozinha em todas.
- [ ] T0.6 Regra escrita em `specs/regras/` ao fechar a spec: o que um golpe de arma branca tem de cumprir (repouso igual ao braço desenhado, passo entre amostras, velocidade da
      mão por fase, limites das juntas, lâmina no plano do arco, folga da cabeça, mão de apoio no cabo) e como uma arma nova entra. Mesmo molde para os grupos seguintes (pistolas,
      revólveres, submetralhadoras, metralhadoras, lançadores, granadas): cada grupo fecha com a sua regra e a sua guarda de entrada.
- [ ] T0.4 `architecture` do #797: `strikeArmSpecOf` sai do import adaptador→adaptador (a spec do braço vai pelo contrato ou o corpo entrega a spec pronta em `ArmShell`).

## Fase 1 — Caminho contínuo (abordagem A, B, E)
> 🤖 Modelo: `sonnet` (T1.1 é 🧠: decide o construtor do caminho que as outras herdam)

- [ ] T1.1 🧠 Desenho do construtor do preparo e da volta em `strike-hand-path.ts` (`fillBetween`/`solveBetween`/`carryOut`): caminho único em torno do ombro, folga do corpo como
      envelope contínuo, passo igual. Decide também o preparo compacto quando o caminho não cabe no tempo do clipe.
- [ ] T1.2 Implementar; `strike-path-step` ≤ 2×; `strike-hand-path*` (38), `strike-stroke`, `strike-hand-path-alloc` verdes.
- [ ] T1.3 Emendas com derivada contínua em `strike-stroke.ts` (`endsInto`, `strokeInto`); `strike-hand-speed` cai ao teto-meta.
- [ ] T1.4 Medir todas as guardas; folha quadro a quadro de machete, hammer, baseball_bat, axe contra a main.

## Fase 2 — Alcance e pegada (C, D, H)
> 🤖 Modelo: `sonnet` (T2.2 é 🧠)

- [ ] T2.1 Escápula na marcha (só essa parte do `5ad3d2499`), contrato v2 de `HandStrikeTrack`.
- [ ] T2.2 🧠 Pegada por golpe: segunda pegada da estocada e junta do cabo do cassetete; onde mora o dado e quem lê. Diagnóstico do `side_handle/jab` (sem causa confirmada).
- [ ] T2.3 Implementar a pegada da estocada; `strike-table-residual` da `short_blade/stab` ao teto.
- [ ] T2.4 Implementar a junta do cabo; `side-handle-baton` e o resíduo do cassetete ao teto.
- [ ] T2.5 Ferramentas sem família: família ou fora com motivo, uma task por ferramenta (`haiku` onde for só dado).

## Fase 3 — As vistas tocam a trilha (F, G)
> 🤖 Modelo: `sonnet` (T3.1 é 🧠)

- [ ] T3.1 🧠 Ferramenta na mão da trilha sem a compensação de rolo; como cada vista alcança o punho da trilha do próprio ombro.
- [ ] T3.2 3ª pessoa; T3.3 1ª pessoa; T3.4 mão de apoio na marcha (`strike-support-held`).
- [ ] T3.5 Todas as guardas da spec a zero ou com o número e o motivo; prova visual completa (§5) contra a main e a referência real.

## Fase 1b — postura de guarda (decisão do dono, 2026-12-11) · `sonnet`, desenho 🧠 na sessão principal
- [ ] T1.3 🧠 Desenho: a guarda de cada família (onde ficam mão, ferramenta e mão de apoio; fonte por família) e de onde o jogo a lê (um dado por família, no pacote dono).
- [ ] T1.4 Guarda como pose de repouso com arma branca na mão, 3ª e 1ª pessoa, parado e andando; o preparo sai dela. Aceite: `strike-hand-speed` preparo e volta ≤ 8 m/s nas
      famílias de uma mão e de duas mãos; `strike-track-rest` em zero; print por câmera.
- [ ] T1.5 Cotovelo preso solta o punho de uma vez (`holdWrist`) e soma do giro entre intervalos (`arm-blow-track` 10 de 37).
- [ ] T1.6 Degrau da tabela na estocada e no golpe de virada com mira baixa.
- [ ] T1.7 Empurrão de `tipInside` contínuo.

### Requisitos do dono para a guarda e os golpes (2026-12-11)
- [ ] T1.8 **Escudo na outra mão**: guarda e golpe de arma de uma mão com escudo de defesa na mão livre (o escudo fica à frente do corpo na guarda e não é atravessado pelo
      golpe). Levantar primeiro o que o kit já tem de escudo (catálogo de itens/armas, `kit_owner`); se não existir, a peça nasce no pacote dono (§1) antes de entrar aqui.
- [ ] T1.9 **Destro e canhoto**: toda guarda e todo golpe valem para as duas mãos dominantes (canhoto = espelho; arma na esquerda, escudo na direita). As guardas da spec já
      rodam R e L; a guarda de postura entra nas mesmas.
- [ ] T1.10 **Armas de duas mãos**: guarda própria (as duas mãos no cabo, mão de apoio medida no cabo o golpe inteiro), destro e canhoto (qual mão vai à frente).
- Guarda de entrada (T0.5) cobre os três: arma de uma mão, arma de uma mão + escudo, arma de duas mãos, cada uma × destro/canhoto.
- [ ] T1.11 **Defesa com o item da mão** (dono, 2026-12-11): sem escudo, o personagem defende com o que segura, se o item consegue defender. Dado por item/família
      `canBlock` derivado de propriedades (comprimento do cabo ou da lâmina, rigidez, massa; faca curta e frigideira têm respostas diferentes: tabela com motivo, sem lista de
      nomes), e pose de defesa por família (uma mão: arma atravessada à frente da cabeça/tronco; duas mãos: cabo na horizontal entre as mãos; com escudo: o escudo). Destro e
      canhoto, 1ª e 3ª pessoa. Guarda de entrada: item que pode defender sem pose de defesa falha. O efeito no dano recebido é do pacote de combate/jogador: levantar o que
      existe antes (§1) e, se não existir, spec própria; aqui entram o dado, a pose e a transição guarda ↔ defesa.
- [ ] T1.12 **Golpes de mão** (dono, 2026-12-11): mão vazia é uma família como as outras (`unarmed`): guarda de punhos, soco direto, cruzado, empurrão (levantar primeiro o que
      o `game-player` já tem de empurrão, §1), defesa com os antebraços. Destro e canhoto, 1ª e 3ª pessoa. Mesma tabela, mesma trilha de braço e mesmas guardas de teste das
      armas (passo, velocidade, juntas, repouso), com a "ferramenta" de comprimento zero: o ponto de impacto são os nós dos dedos. Entra na guarda de entrada (T0.5).
- [ ] T1.13 **Perna: chute e defesa** (dono, 2026-12-11: "defesa com a perna de chute"; leitura da sessão: chute como ataque e a perna erguida como defesa, a confirmar com o
      dono). A perna não tem hoje a cadeia do braço (trilha de juntas com limites e velocidade): levantar primeiro o que o corpo já faz com as pernas (clipes, IK de pé) e
      decidir se o núcleo `arm-chain` vira uma cadeia genérica de dois ossos (quadril/joelho/tornozelo com os seus limites) antes de desenhar o golpe. Chute frontal (empurra,
      já existe empurrão no `game-player`?) e defesa com a canela; equilíbrio: o corpo fica num pé só, o clipe do corpo tem de acompanhar. Destro e canhoto, 1ª e 3ª pessoa.
      Depois dos golpes de mão (T1.12).
- [ ] T1.14 **Levar golpe** (dono, 2026-12-11: "a levada de golpes"; leitura da sessão: a reação do corpo de quem apanha, a confirmar). Levantar primeiro o que já existe
      (feridas e empurrão no `game-player`, reação dos zumbis em `game-characters-undead`, §1). Reação por onde bateu (cabeça, tronco, braço, perna), de que lado e com que
      força (massa e velocidade do golpe); golpe defendido reage diferente (a arma ou o escudo recua, o corpo quase não). Vale para jogador e para personagens, 1ª e 3ª pessoa
      (em 1ª pessoa a câmera e os braços reagem). Guarda: toda combinação zona × lado tem reação e nenhuma atravessa os limites das juntas.
