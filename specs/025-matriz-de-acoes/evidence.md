# Spec 025 — evidências

## TA.0 passos 1–3

Desenho: [`design/TA0-amostrador-de-pose.md`](design/TA0-amostrador-de-pose.md). Máquina com carga 13–23 durante as rodadas.

### Passo 1 — tipos em `game-contracts`

- `src/action-case.ts` (`ActionCase`, `CatalogueSource<T>`) e `src/action-timeline.ts` (`PoseCamera`, `Gait`, `Aim`, `TimelineCase`, `JointSample`,
  `PoseSample`, `ActionPhase`, `ActionDriver`, `PoseHost<TScene, TCamera>`), exportados do índice. Reusa `Vec3`, `Quat` (`destruction.ts`) e
  `HandPose`, `HandTargets` (`hands.ts`), que já moram no pacote; nenhum import de three.js.
- `pnpm --filter @adatechnology/game-contracts typecheck` — passou.
- `pnpm --filter @adatechnology/game-contracts test` — passou (25 arquivos, 152 testes).
- `node tools/kit-audit/audit.mjs --check` — passou.

**Desvio do desenho:** o desenho lista `key(code, down)` no `PoseHost` e diz que ele é um subconjunto estrutural de `TestRoom`; a `TestRoom` não tem
`key` (as teclas entram por `KeyboardEvent` na janela, como `keyR` de `reload-room.ts`). As duas frases não cabem juntas; ficou o subconjunto
(sem `key`), que o teste do passo 3 confirma pelo tipo (`const host: PoseHost<THREE.Scene, THREE.PerspectiveCamera> = room`). Como o driver aperta
uma tecla fica para o passo 4/5 (um método na sala ou um adaptador no host do amostrador). `scene` e `camera` são parâmetros de tipo opacos
(`PoseHost<TScene = unknown, TCamera = unknown>`), já que o contrato não importa three.js; `use()` devolve `string` (o `UseStatus` da sala é união de
strings) e `log` só expõe `entries({ type, objectId })`.

### Passo 2 — `test-support/action-fuzz.ts`

- `mulberry32`, `actionFuzz({ source, actions, seed, samples })` (cada caso com a própria semente; ponto 0–1 na caixa do item, ângulo 0–90°,
  intensidade 0–1) e `extremesOf(source, key)` (chave numérica do item; quem não tem o valor fica de fora). Importa os tipos do contrato por caminho
  relativo e só como tipo, como os outros arquivos de `test-support/` (nada é resolvido da raiz em tempo de execução).
- Teste `packages/game-contracts/tests/action-fuzz.test.ts` (7 testes): mesma semente → mesmos casos byte a byte, semente diferente → casos
  diferentes, faixas e cobertura, catálogo vazio, extremos, e um item novo com valor maior vira o máximo sozinho. Catálogo sintético gerado por
  `Array.from`, sem vetor literal de ids.
- `pnpm --filter @adatechnology/game-contracts typecheck` — passou. `test` — passou (26 arquivos, 159 testes).
- `node tools/kit-audit/audit.mjs --check` — passou.

### Passo 3 — `createHeadlessRoom` em `game-test-room`

- `src/headless-room.ts`: `createHeadlessRoom(options)` (as opções da sala sem `container`/`renderer`; `locale` 'en' e `ui` desligada por padrão;
  a física vem de quem chama, cada pacote tem o próprio motor Jolt) e `headlessRenderer()`; exportados do índice. Teste
  `tests/headless-room.test.ts` (monta, anda 10 quadros, posa a câmera, e a sala serve como `PoseHost`).
- Migrados para ela, sem mudança de comportamento: `game-weapons-three/tests/support/reload-room.ts` (`setup`, `setupWithBody`) e
  `game-characters-three/tests/support/hand-measure.ts` (`setup`). O `stubRenderer` que os dois exportavam (≈ 60 testes o importam) virou
  reexportação de `headlessRenderer`. Observação: `hand-measure.ts` mora em `game-characters-three`, não em `game-weapons-three` como o desenho diz.
- `pnpm --filter @adatechnology/game-test-room typecheck` — passou; `game-weapons-three typecheck` — passou; `game-characters-three typecheck` — passou.
- `game-weapons-three`: os 37 arquivos que importam `reload-room` (inclui `reload-grip`, `melee-grip`, `hammer-key`) — passaram (1884 testes).
- `game-characters-three`: os 14 arquivos que importam `hand-measure` (inclui `mouth-sweep`, `aim-grab-sweep`, `lying-grab-sweep`) — passaram (1107 testes).
- `pnpm --filter @adatechnology/game-test-room test` — passou (177 arquivos: 175 passaram, 2 pulados de antes; 2472 testes; e a suíte de alocação, 6 testes).
- `node tools/kit-audit/audit.mjs --check` — passou.

Sem navegador nem GPU (§9). Logs longos fora do repositório, no scratchpad da sessão.

## TA.0 passos 4–6

### Passo 4 — amostrador e drivers do corpo

- `PoseHost.key(code, down)` voltou ao contrato (resposta 4 do dono). `createHeadlessRoom` devolve `HeadlessRoom` = `TestRoom & { key }`: `key` despacha o
  `KeyboardEvent` na janela, onde a sala e o jogador escutam; a sala não ganhou método. `tests/headless-room.test.ts` confere que W segurado anda e solto para.
- `game-characters-three/src/testing/action-timeline.ts`, exportado por `./testing` (a entrada já existia): `sampleActionTimeline(host, { avatar, arms, held? }, driver, case)`.
  `setup` do driver → câmera do caso → mira (`AIM_LOOK`: as miras de `arm-joints`/`melee-grip`, de [0, 1.7, 5] a y 1.6 | 9 | -6 em z -11) → teclas da marcha
  (W; Shift+W; C) seguradas em todas as fases. Cada fase em dt fixo 1/60, um retrato por quadro, 24 amostras por `u_k = k/23` pelo quadro mais próximo.
  Juntas: as do `RichRig` sempre (também em 1ª pessoa, onde o corpo está escondido) e, em 1ª, as dos braços da vista (`view_shoulder_*`, `view_elbow_*`,
  `view_wrist_*`; só posição: os braços da vista não têm giro de osso, ombro e cotovelo levam o giro da câmera). Mãos: em 3ª a palma do `hand_group` (como
  `arm-joints`), em 1ª `firstPersonArmOf`.
- `firstPersonArmOf(arms, camera, side)` absorve `arm-joints.ts:72-82`; `arm-joints.ts` passou a chamá-lo (um caminho, §17), sem mudança de comportamento.
- `action-drivers.ts`: `locomotionDriver()`, `pickUpDrivers(itemIds, camera)` e `handUseDrivers(handUses, itemUses, subjectOf)`.
  **Desvios:** (a) `handUseDrivers` recebe um terceiro argumento, `subjectOf(use) → { itemId, key? } | null`: o driver precisa de uma coisa do catálogo da sala
  que ofereça o uso, e o pacote não importa `game-items`/`game-fluids` em tempo de execução (os usos entram por parâmetro, tipados por estrutura).
  (b) `pickUpDrivers` recebe a câmera do caso: a sala só mira a pega pela 1ª pessoa, então a fase `take` mira lá e devolve a vista à câmera do caso.
- Teste `game-characters-three/tests/action-timeline.test.ts` (5 testes, ≈ 2,6 s): 24 amostras por fase (beber, locomoção, pegar), determinismo (duas
  rodadas → JSON idêntico), I6 beber parado e andando, corpo escondido posado.
- **Achado 1 (I6, beber parado):** a mão direita fica a **21,5 cm** entre 1ª e 3ª pessoa no início do gole (e ≈ 4 cm no alto, junto da boca). Não é
  desenho: os **alvos** que a sala pede já diferem por câmera (3ª segura a garrafa em z −0,18, 1ª em z +0,03; no gole y 1,57 × 1,53). Andando, as duas
  câmeras recebem os mesmos alvos e o I6 dá 0 cm. Causa: a arbitragem dos alvos da mão na sala (`room.ts`, vai para `game-player` na TA.0b). Ficou na lista
  `KNOWN_I6` do teste (`'drink still': 0.215`), que só diminui; nenhuma pose foi mexida.
- **Achado 2 (corpo escondido):** em 1ª pessoa o `RichRig` escondido **continua sendo posado**: no gole a mão do corpo sobe e desce junto da da vista
  (< 10 cm do pulso da vista), e depois do gole os ossos do corpo em 1ª são idênticos aos da 3ª. A A14 pode ler o corpo em 1ª. Nota: sem alvos (fase
  `after`), os braços da vista (`hideWhenIdle`) e o corpo ficam a ≈ 50 cm um do outro — os braços estão escondidos, não é I6 visível.
- Portões: `typecheck` de `game-contracts`, `game-test-room`, `game-characters-three`, `game-weapons-three` — passaram. `game-contracts` (26 arquivos, 159
  testes), `game-test-room tests/headless-room.test.ts`, `game-characters-three` `action-timeline` + `hand-bite-real-room` + `first-person-arms` (41 testes)
  — passaram. `game-weapons-three` `arm-joints-first`, `arm-joints-third`, `melee-grip`, `reload-grip`: 4 arquivos, 634 testes, passaram (451 s, carga 2–9).
  `node tools/kit-audit/audit.mjs --check` — passou.

### Passo 5 — `weaponDrivers`

- `game-weapons-three/src/test-area/action-drivers.ts`, exportado por `./testing`: `weaponDrivers(def, { THREE, arsenal })` devolve `weapon:<id>:fire` (arma de
  fogo, lançador, lança-chamas: `draw`, `aim`, `shot 1`, `shot 2`, `reload: <passo>`…, `reload: end`, `feed N`, `stow`), `weapon:<id>:blow` (lâmina/ferramenta:
  `draw`, `aim`, `blow N` com o número de golpes da família como `melee-grip`, `stow`) e `weapon:<id>:throw` (lâmina, ferramenta, arremessável: `draw`, `aim`,
  `charge` com G segurado, `throw` até a soltura da sala). Olho e mira de partida de `arm-joints`/`melee-grip` ([0, 1.7, 5] → [0, 1.6, -11]).
- **Desvios:** (a) a assinatura leva `{ THREE, arsenal }`: as fases da recarga vêm dos clipes do modelo (`buildToolClips`), que precisam do three.js e do
  calibre. (b) **Os estágios da recarga nem sempre estão no clipe:** os marcadores `stage` só existem quando a ação tem `family` (o M79 tem: `barrels_open`,
  `casings_eject`, `rounds_in`, `barrels_close`); a pistola de 9 mm não tem `family`, o clipe dela não tem marcador e a regra também não emite `reload_stage`.
  Para esses, uma fase por passo do próprio clipe (`drop_magazine + feed`, `feed 2`…; os `sound` ficam de fora). A última fase vai até o fim do clipe ou dos
  segundos de recarga da regra, o que vier depois (pistola: clipe 0,9 s, regra 2,0 s), mais 0,5 s. As fases são janelas de tempo: o `PoseHost` não expõe
  `tool.reloading`. (c) `aim` é a mira do caso mantida 0,5 s: mirar pela alça (botão direito) é do mouse, não de tecla, e o `PoseHost` só tem teclas.
  (d) `tests/support/arm-joints.ts` `setupRoom` passou a montar a sala por `createHeadlessRoom` e devolve também `avatar` e `arms` (o teste do amostrador usa o
  mesmo corpo da varredura); sem mudança de comportamento.
- Escolha por filtro do enumerador do SDK, sem id literal: a primeira pistola desenhada (`pistol_9mm`), o primeiro lançador (`m79`), a primeira lâmina ou
  ferramenta com massa (`hammer`; o chute e o empurrão têm massa 0, são o corpo).
- Teste `game-weapons-three/tests/action-timeline-weapons.test.ts` (7 testes, 13,6 s): fases de cada família; pistola e lançador nas duas câmeras, parado,
  mira reta: a palma depois do saque fica a < 2 mm da que `arm-joints` lê no mesmo quadro (sala própria, `setTool` + 60 quadros), e em `aim`/`shot N` a
  palma fica < 2 cm do alvo e o giro ≤ 15° (limites de `arm-joints`); martelo nas duas câmeras: palma < 2 cm e giro < 12° em `aim` e nos golpes (limites de
  `melee-grip`). Passou.
- Portões: `game-weapons-three typecheck` — passou; `action-timeline-weapons`, `arm-joints-first`, `arm-joints-third`, `hand-on-grip-first`,
  `hand-on-grip-third`, `handgun-reload-arms`, `melee-grip`, `reload-grip` — 8 arquivos, 986 testes, passaram (579 s, carga 11–14).
  `node tools/kit-audit/audit.mjs --check` — passou. eslint dos arquivos — limpo.

### Passo 6 — medida: 20 armas × 12 combinações pelo amostrador

- Rodada única (arquivo de medida temporário, fora do git), `node`/vitest com happy-dom e Jolt, sem GPU. Carga (`/proc/loadavg`, 1 min) **11,4 no início e
  9,0 no fim** (portão: < 20). 240 casos em 262,5 s de teste (271,8 s com coleta).
- Escolha: o enumerador do SDK (`arsenal.weapons`, `createArsenal({ seed: 1, rules: { faults: false } })`), filtrado como a A2 usará (arma de fogo, lançador e
  lança-chamas com `hasWeaponModel`; lâmina e ferramenta com massa), 20 por passo fixo `floor(i · n / 20)` — determinístico, sem id literal. Driver: o primeiro
  de `weaponDrivers` (`fire`; `blow` nas lâminas). Combinações: câmera (1ª, 3ª) × marcha (parado, andando) × mira (alta, reta, baixa). Corpo de `arm-joints`.
  Cada caso conta a sala nova, o amostrador inteiro e a liberação da sala.

| arma | ação | fases | s de jogo | s por caso (média · mín · máx) |
|---|---|---|---|---|
| pistol_9mm | firearm | 10 | 5,5 | 1,22 · 0,97 · 1,93 |
| rifle_7_62x39 | firearm | 10 | 6,3 | 1,25 · 1,12 · 1,45 |
| hammer | melee | 5 | 4,2 | 0,88 · 0,82 · 0,99 |
| flamethrower | flame | 10 | 4,6 | 0,97 · 0,78 · 1,13 |
| glock_19 | firearm | 8 | 5,2 | 1,25 · 1,12 · 1,36 |
| fn_five_seven | firearm | 8 | 5,3 | 1,24 · 1,08 · 1,47 |
| uzi | firearm | 8 | 5,9 | 1,41 · 1,20 · 1,65 |
| benelli_m4 | firearm | 9 | 5,3 | 1,22 · 1,12 · 1,38 |
| ak_12 | firearm | 8 | 6,0 | 1,26 · 1,16 · 1,35 |
| hk_g3a3 | firearm | 8 | 6,2 | 1,09 · 0,97 · 1,23 |
| cheytac_m200 | firearm | 10 | 6,7 | 1,18 · 1,04 · 1,39 |
| cbc_122 | firearm | 11 | 6,2 | 0,97 · 0,84 · 1,11 |
| remington_700_300wm | firearm | 11 | 5,3 | 0,96 · 0,86 · 1,07 |
| mini_uzi | firearm | 8 | 5,9 | 0,98 · 0,92 · 1,07 |
| sig_mpx | firearm | 8 | 6,1 | 1,05 · 0,93 · 1,17 |
| accuracy_l96a1 | firearm | 10 | 6,7 | 1,10 · 0,95 · 1,20 |
| mp40 | firearm | 8 | 6,4 | 1,00 · 0,85 · 1,16 |
| rpg_7 | launcher | 7 | 8,0 | 1,18 · 0,97 · 1,61 |
| ag36 | launcher | 9 | 5,5 | 0,97 · 0,88 · 1,06 |
| police_baton | melee | 5 | 4,2 | 0,68 · 0,64 · 0,77 |

- Por eixo (média, s): câmera 1ª 1,08 · 3ª 1,11; marcha parado 1,07 · andando 1,12; mira alta 1,08 · reta 1,10 · baixa 1,09. Por ação: arma de fogo 1,15
  (180 casos), lançador 1,07, lança-chamas 0,97, golpe 0,78. Todos: média 1,09, mediana 1,09, p95 1,39, **máx 1,93 s** (≈ 0,2 s por segundo de jogo, o
  desenho previa 1–1,2 s por caso).
- **Tamanho da A2** (contado no mesmo enumerador): 145 armas de `fire`, 28 lâminas/ferramentas (`blow` + `throw`), 9 arremessáveis (`throw`) = 210 drivers por
  combinação. Por combinação ≈ 145 × 1,13 + 28 × 0,78 + 37 × 0,7 (arremesso estimado pelo tempo de jogo: 3,5 s) ≈ **212 s**; × 12 combinações ≈ **2 540 s
  ≈ 42 min de CPU** (o desenho estimou 40).

**Divisão proposta da A2** (limites: arquivo ≤ 150 s, teste ≤ 60 s, job de shard ≤ 8 min):
- **24 arquivos** = câmera (2) × mira (3) × quarto do arsenal (4), em `game-weapons-three/tests/action-matrix/<câmera>-<mira>-q<1..4>.test.ts`; cada um com as
  duas marchas × ≈ 53 drivers ≈ 106 casos ≈ **106 s** de teste + ≈ 10 s de coleta ≈ 116 s (23 % de folga sob 150 s). Os quartos saem do enumerador por
  índice (`i % 4`), não por lista de ids. Com terços (18 arquivos, a resposta 1 do dono) cada arquivo daria ≈ 141 s + coleta ≈ 151 s: no limite, por isso quartos.
- **Teste**: um `it.each` por caso (driver × marcha): ≤ 2 s medido, longe dos 60 s.
- **Shards**: ≈ 2 540 s + 24 × 10 s ≈ 2 780 s ÷ 480 s → mínimo 6; proposta **7 shards só da A2** (≈ 400 s cada, 17 % de folga), repartidos por
  `dealByDuration` com os tempos em `test-durations.json`. Medido nesta máquina com carga 9–14; o CI deve recalibrar com `tools/ci/weights.mjs --update`.
- `test-durations.json`: os arquivos da A2 ainda não existem, então nada deles entrou; entraram os dois arquivos novos destes passos:
  `game-weapons-three tests/action-timeline-weapons.test.ts` 13,6 s e `game-characters-three tests/action-timeline.test.ts` 2,6 s.

## TA.0b — arbitragem da mão no SDK

A escolha de qual alvo cada mão segue saiu de `packages/game-test-room/src/room.ts` (`reachAvatar`) para
`packages/game-player/src/hand-arbitration.ts`: `arbitrateHands(sources: HandSources): HandArbitration`, função pura
(sem estado, sem three.js), exportada por `@adatechnology/game-player`. A sala só a chama. `room.ts`: 5155 → 5152 linhas (−3).

Ordem que o código da sala aplicava, e que a função preserva (da mais forte para a mais fraca, por mão):
empurrão (nenhum alvo) > trilhos da escada > gesto (só a mão dele) > peça da mão de apoio (só essa mão) > maçaneta da porta
(sobre o que as mãos seguram) > o que as mãos seguram: com peça na mão, torção da tampa > carga (uso da peça / carga das mãos);
sem peça, carga (uso de mãos vazias / carga das mãos) > ferramenta na mão. As fontes são lidas na mesma ordem e nas mesmas
condições de antes (a carga é lida mesmo sob empurrão, como antes).

| Comando | Resultado |
|---|---|
| `npx vitest run tests/hand-arbitration.test.ts` (game-player) | 30 passed |
| mutação: trocar gesto ↔ mão de apoio | 3 failed (o teste pega a troca) |
| mutação: trocar torção ↔ carga | 2 failed |
| `pnpm --filter @adatechnology/game-player typecheck` | pass |
| `pnpm --filter @adatechnology/game-player test` | 33 files, 289 tests passed |
| `pnpm --filter @adatechnology/game-test-room typecheck` | pass |
| `pnpm --filter @adatechnology/game-test-room test` (suíte inteira) | 174 files passed, 2 skipped; 2471 tests passed, 7 skipped |
| `node tools/kit-audit/audit.mjs --check` | exit 0 (one-assembly: 0 caminhos novos; every-action-animated: 0 novas) |
| `npx eslint` nos arquivos mudados | 0 errors (room.ts: aviso max-lines antigo) |
