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
