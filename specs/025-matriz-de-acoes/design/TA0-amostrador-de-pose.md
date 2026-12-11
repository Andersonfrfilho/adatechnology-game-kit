# TA.0 — Amostrador de pose da linha do tempo (desenho validado com `architect` em `opus`, 2026-12-11)

## Princípio
Nenhum caminho de pose novo. Toda varredura de hoje (`arm-joints`, `reload-grip`, `melee-grip`, `mouth-sweep`, `aim-grab`, `lying-grab`) posa o corpo
dirigindo a sala sem tela (`createTestRoom` com happy-dom, `stubRenderer`, Jolt) pelas entradas públicas. O amostrador faz o mesmo: entradas por um
host injetado, o dono do corpo lê os próprios ossos, cada pacote dono de ação entrega o seu driver (§17).

## A. Onde mora e API
- Tipos (sem three.js): `packages/game-contracts/src/action-case.ts` (`ActionCase`, `CatalogueSource`, T0.3) e `src/action-timeline.ts`:
  ```ts
  type PoseCamera = 'first' | 'third'; type Gait = 'still' | 'walking' | 'running' | 'crouched'; type Aim = 'high' | 'level' | 'low'
  interface TimelineCase { subject: string; action: string; camera: PoseCamera; gait: Gait; aim: Aim }
  interface JointSample { name: string; position: Vec3; quaternion: Quat; parent: string | null }
  interface PoseSample { phase: string; u: number; k: number; joints: readonly JointSample[];
    hands: { R: HandPose | null; L: HandPose | null }; targets: HandTargets | null;
    camera: { position: Vec3; quaternion: Quat; fov: number; near: number };
    held: { position: Vec3; quaternion: Quat; scale: Vec3 } | null; freeHands: readonly ('R' | 'L')[] }
  interface ActionPhase { label: string; start(h: PoseHost): void; done(h: PoseHost): boolean; maxSeconds: number; freeHands?: readonly ('R' | 'L')[] }
  interface ActionDriver { id: string; setup(h: PoseHost): void; phases: readonly ActionPhase[] }
  ```
  `PoseHost` = subconjunto estrutural de `TestRoom` (`update`, `look`, `setCameraMode`, `setAvatarState`, `handState`, `setTool`, `use`, `reload`,
  `spawn`, `grab`, `key(code, down)`, `scene`, `camera`, `log`), reescrito no contrato como `room-avatar.ts:14` faz com `RoomAvatar`.
- Amostrador: `packages/game-characters-three/src/testing/action-timeline.ts`, exportado por `./testing`:
  `sampleActionTimeline(host, body: { avatar: PlayerAvatar; arms: FirstPersonArms }, driver, c: TimelineCase): readonly PoseSample[]` (24 por fase).
  3ª lê o `RichRig` (`rich/animator.ts:14`); 1ª lê `arms.joints()`/`handPose()` no espaço da câmera × `camera.matrixWorld`
  (absorve `game-weapons-three/tests/support/arm-joints.ts:72-82`, não copia).
- Drivers: `game-weapons-three/src/testing.ts` → `weaponDrivers(def)` (sacar, mirar, atirar, uma fase por estágio de recarga a partir dos eventos de
  `reloadClips`/`feedClip`, lançadores pelo mesmo caminho, golpe, arremesso, guardar); `game-characters-three/testing` → `handUseDrivers(HAND_USES, ITEM_USES)`,
  `pickUpDrivers`, `locomotionDriver`.
- Sem GPU hoje: tiro e recarga (com lançador), golpe (andando, mira alta/baixa), comer e beber, pegar (chão, deitado), locomoção. Arremesso: as mãos sim;
  a soltura é da sala até a TA.5.0. Com GPU só: as tiras da folha de aprovação (§9).

## B. Dependências
`game-contracts` só tipos. `game-characters-three/testing` não importa sala nem armas (host injetado; evita ciclo, `game-weapons-three` já tem
`game-characters-three` como devDependency). Novo `createHeadlessRoom(opts)` genérico em `game-test-room` (regra 04), que substitui a montagem duplicada de
`game-weapons-three/tests/support/reload-room.ts` e `hand-measure.ts`. A arbitragem de alvos da mão (`game-test-room/src/room.ts:1683-1716`) e a soltura do
arremesso ficam na sala por enquanto; a TA.0 amostra através delas.

## C. Catálogo
`WEAPONS` / `createArsenal({ seed: 1, rules: { faults: false } }).weapons` filtrado por `hasWeaponModel`; `HAND_USES`, `ITEM_USES`, `ATTACK_CLIPS`, `GOODS_ITEMS`
por `nutrition`/`fluid`. Câmeras da lista da sala. Ledger: `checkCatalogueLedger` (`tools/golden/src/catalogue-ledger.ts`), um `it.each` por caso.

## D. Determinismo e custo
Cada fase roda em dt fixo de 1/60 (sem salto: as misturas têm estado); grava um retrato leve por quadro e reduz a 24 amostras em `u_k = k/23` pelo quadro
mais próximo. Semente fixa, sem panes: duas rodadas dão bytes iguais (teste). Medido: `arm-joints-first` = 262 s para ≈130 armas (≈ 3 ms por quadro).
Um caso A2 ≈ 5 s de jogo ≈ 1–1,2 s → 2160 casos ≈ 40 min de CPU: **6 arquivos não cabem em 150 s** (≈ 6,5 min cada). Corte: uma sala por arquivo com
`setTool`, 2 tiros em vez de esvaziar, ossos lidos só nos quadros gravados.

## E. Passos
1. Tipos em `game-contracts` (`action-case.ts`, `action-timeline.ts`). Aceite: `pnpm --filter @adatechnology/game-contracts typecheck`.
2. `test-support/action-fuzz.ts` (`mulberry32`, `actionFuzz`, `extremesOf(source, key)`) + `packages/game-contracts/tests/action-fuzz.test.ts`.
3. `createHeadlessRoom` em `game-test-room`; `reload-room.ts` e `hand-measure.ts` passam a usá-lo. Aceite: `reload-grip` continua verde.
4. Amostrador + drivers de locomoção e uso da mão; `action-timeline.test.ts` (24 por fase, determinismo, I6 ± 2 cm em beber, parado e andando).
   Conferir que, em 1ª pessoa, o avatar escondido continua sendo posado (senão a A14 mede ossos velhos).
5. `weaponDrivers` + teste com 1 pistola, 1 lançador e 1 ferramenta de golpe que **reproduz os números de `arm-joints` e `melee-grip`** parado e mira reta.
6. Medir 20 armas × 12 combinações; gravar em `test-durations.json`; isso fixa a divisão da A2.

## F. Decisões do dono
1. Divisão da A2 (6 arquivos não cabem).
2. §17 só vale para o jogo se o jogo usa a arbitragem da sala.
3. A19: o `RichRig` não tem tornozelo nem clavícula.

## Respostas do dono (2026-12-11)
1. A2: matriz completa no CI em ≈ 20 arquivos (câmera × mira × terço do arsenal) e ≈ 16 shards; o número exato sai do passo 6.
2. Arbitragem dos alvos da mão vai para `game-player` (TA.0b), antes de a A2 ligar.
3. A19: tornozelo, clavícula e os demais ossos e juntas que a anatomia e as guardas pedirem entram no `RichRig` (TA.4.0 🧠) antes da A19.
4. Teclas no `PoseHost` (desvio do passo 1): `createHeadlessRoom` devolve o host com `key(code, down)`, que despacha o `KeyboardEvent` na janela; a sala não ganha método novo e o amostrador não conhece o DOM.
