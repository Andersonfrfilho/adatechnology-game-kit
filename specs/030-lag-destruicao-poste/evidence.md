# Evidência: lag da destruição do poste (PR #945, §15)

Medição oficial do PR #945 (`perf/rpg-lag`, já mesclado quando a medição rodou) pela régua `tools/gpu/room-explosion.mjs`.

## Como foi medido

- **Lados.** A = `18a68b0d0` (a main antes das correções do PR, o merge-base do último merge de main no PR). B = `8f81c0dd7` (cabeça do PR; a árvore é a mesma de `origin/main` `f1ca6a7ea`, onde o PR entrou).
  Cada lado num worktree próprio (o de A, temporário, foi removido): `pnpm build`, `pnpm check:area room --no-unit --no-browser --room`, `pnpm check:area floorplan --no-unit --no-browser`.
- **Páginas.** `sala-casas.html`: `pageSha256` A `a1582f7fc15f`, B `c80264245f7d` (a régua para se forem iguais e confere, pelos bytes lidos da URL, que a página servida é o arquivo). A página de área não leva carimbo `kit-build` (`pageBuild` null): o commit de cada lado está acima.
- **Configuração da página.** Servida por `serve-room --isolate` (COOP/COEP, Jolt multithread, o padrão da página) em portas 4310 (A) e 4311 (B); variante `page` (sem parâmetros). Como A não tem a correção `9b22daab4` (a página de área buscava o Jolt multithread ao lado de si, 404), o `jolt-physics.multithread.wasm-compat.js` foi copiado para a pasta da página de A: **os dois lados rodam o mesmo Jolt multithread**.
- **Régua.** `ROOM_EXPLOSION_FRAME_PARTS=1`, `ROOM_EXPLOSION_BUDGET=deadline`, 1x (sem estrangulamento), quadros pacejados a 1/60 s, todos os quadros no JSON (`FRAME_SERIES`). Cenários novos da régua (commit `dfb9a6a6d`): `pole-rpg` (um tiro de RPG-7 no poste `net:pole:main_street:03`, 660 quadros) e `pole-mg` (seis rajadas de 1 s da PKM em seis pontos do poste, uma rajada por quadro, 300 quadros). **`room.use(1)` (room.ts:4983) roda 60 passos dentro de um quadro, fora do modo de prazo: o número da metralhadora é o custo de CPU de 1 s de rajada, relativo entre A e B, não um quadro que o jogador vê.**. Mesma cena do relato do lag.
- **Trava e carga.** Fila inteira sob `flock ~/.cache/adatechnology-game-kit/perf-measure.lock`; cada rodada só começa com carga de 1 min < 3 e só vale com a carga final < 4 (laço `until` no shell). Pares alternados (A,B / B,A). Rodadas inválidas (carga final ≥ 4) foram descartadas e repetidas; não entram. Fila: `medicoes/queue.jsonl`, script `medicoes/queue.sh`, `medicoes/run1.sh`, tabela por `medicoes/analyze.mjs`.
- **Máquina.** Intel Core Ultra 9 275HX (24 threads), GPU de verdade: ANGLE NVIDIA GeForce RTX 5070 Laptop GPU (discreta, driver 620.85.02), Chrome 159.0.8154.112, node 24.22.0.
- **Os dois cenários são medidos com o mesmo Jolt e a mesma GPU nos dois lados.**

## n de cada comparação

| Cenário | Pares válidos (A e B no mesmo par) |
|---|---|
| `pole-rpg` | **5** (pares 1 a 5) |
| `pole-mg` | **4** (pares 1 a 4), mais **1 rodada B extra** (par 5; o A do par 5 saiu inválido nas 3 tentativas, carga final 5,8 a 6,7 por outras sessões) declarada à parte |

A metralhadora ficou com 4 pares: o prazo acabou com a máquina em carga 20 a 40 de outras sessões. A rodada B extra: soma dos quadros 57 672 ms, pior quadro 14 389 ms (dentro da faixa de B nos 4 pares).

## Tabela por módulo (ms; mediana [mín–máx] das rodadas; soma dos quadros da rodada, salvo "pior quadro")

Quadro = `updateMs` + CPU do desenho + espera da GPU. `pt:` = rótulo do quadro (exclusivo, sem a física), `st:` = estágio da física, `physics` = coluna da física.

### pole-rpg: 5 rodadas A, 5 rodadas B (mediana [min–max], ms; soma dos 660 quadros, salvo onde dito)

| módulo | A (antes) | B (depois) | B−A (medianas) |
|---|---|---|---|
| **worstFrame** | 137.8 [129.9–155.2] | 74.2 [68–76.1] | -63.6 |
| **total** | 10327.2 [10223.9–11972.4] | 9357.8 [9316.6–10362.5] | -969.3 |
| **slowSum** | 362.2 [262.5–502.6] | 0 [0–0] | -362.2 |
| **slowN** | 3 [2–4] | 0 [0–0] | -3 |
| renderCpu | 5720.3 [5411.6–6047.2] | 5487.9 [5404.3–6291.7] | -232.4 |
| update | 4786.2 [4603.3–6176.3] | 3952 [3826.8–4068.8] | -834.2 |
| physics | 2293.9 [2221.3–3814.3] | 2106.9 [2034.3–2154.1] | -187.1 |
| pt:vfxSim | 1067.3 [981.8–1242.7] | 544.7 [511.7–573.7] | -522.6 |
| st:joltStep | 741.3 [673.1–1147] | 729.8 [710.4–778.9] | -11.4 |
| st:readBack | 463.5 [414.9–704.3] | 218.4 [206.9–229.5] | -245.1 |
| pt:modules | 304.3 [267.8–333] | 288.9 [277.5–325.6] | -15.4 |
| pt:matrices | 289.6 [275.6–339.6] | 279.4 [270.5–378.1] | -10.2 |
| pt:fragments | 118.6 [97.8–126.2] | 99.7 [98.9–111.8] | -18.9 |
| pt:sysPresent | 110.1 [103–114.5] | 108.8 [107.2–119.8] | -1.4 |
| pt:world | 87.6 [79.8–97.7] | 83.9 [81.9–96.9] | -3.7 |
| pt:vfxLayers | 73.1 [68.6–82.4] | 75.7 [68.6–87.4] | 2.6 |
| pt:sysInput | 60.1 [56.3–69.4] | 58 [57.1–69.5] | -2.1 |
| pt:sysSimulate | 43.5 [38.6–48.4] | 42.7 [37.3–49.6] | -0.7 |
| pt:audio | 38.7 [36.6–58.6] | 40.8 [37.9–43.4] | 2.1 |
| pt:sysOther | 34.3 [33–38.3] | 34 [32.9–40.1] | -0.3 |
| pt:settled | 29.8 [24.9–32.6] | 27.9 [24.3–36.1] | -1.9 |

Rodadas (carga 1 min no início → fim): A 1:2.82→2.88 2:2.62→3.18 3:2.75→2.65 4:2.73→2.45 5:2.86→3.51; B 1:2.88→2.76 2:2.85→3.08 3:2.65→2.87 4:2.91→2.84 5:2.98→3.25
pageSha256 A a1582f7fc15f, B c80264245f7d; GPU ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)

### pole-mg: 4 rodadas A, 4 rodadas B (mediana [min–max], ms; soma dos 660 quadros, salvo onde dito)

| módulo | A (antes) | B (depois) | B−A (medianas) |
|---|---|---|---|
| **worstFrame** | 26024.8 [24328.4–28369.4] | 13577.9 [11972.4–14918.3] | -12446.9 |
| **total** | 93638.6 [88692.6–101470.8] | 51744.7 [47792.3–57279.8] | -41893.8 |
| **slowSum** | 89262.9 [84814.6–96853.1] | 48471.1 [44708.7–53542.3] | -40791.8 |
| **slowN** | 6 [6–6] | 6 [6–6] | 0 |
| update | 91405.8 [86641.5–99065.8] | 50029.6 [46594.2–54974.6] | -41376.2 |
| pt:destrEvents | 80108.4 [76110.7–87216.3] | 42389.7 [39336.1–46421.5] | -37718.7 |
| pt:vfxSim | 6991.7 [6622.1–7202] | 3610.1 [3471.6–3984.5] | -3381.5 |
| renderCpu | 2231.9 [2050.3–2403.9] | 1734.1 [1157.3–2304.1] | -497.7 |
| physics | 1702.4 [1546.6–1833.5] | 1742.7 [1577–1879.7] | 40.3 |
| pt:fragments | 616.6 [604.2–684.5] | 620.1 [543.1–737] | 3.5 |
| pt:action | 575.5 [546.2–603.8] | 538 [494.5–595.1] | -37.5 |
| st:joltStep | 452.4 [416.9–500.4] | 470.2 [431.1–488.7] | 17.8 |
| pt:matrices | 313.2 [270.1–358.6] | 291.6 [253.5–349.5] | -21.6 |
| pt:modules | 312.9 [263.8–368.7] | 280.5 [246.5–329.9] | -32.4 |
| pt:audio | 234.3 [225.6–251.5] | 149.4 [145.6–157] | -84.9 |
| pt:vfxLayers | 160.2 [146–173.9] | 154.7 [140.9–172.3] | -5.5 |
| st:readBack | 149 [137–172] | 155.5 [154.9–195.7] | 6.6 |
| pt:queues | 97 [87.2–104.2] | 74.6 [68.3–79] | -22.5 |
| pt:world | 72.1 [57.1–85.7] | 66.1 [55.1–79.5] | -6 |
| pt:sysPresent | 59 [51.8–66.7] | 55.6 [49.7–64] | -3.4 |
| pt:partFx | 51.5 [49.2–61.4] | 16.6 [14.4–19.4] | -34.9 |
| pt:stagesOut | 37.9 [35.3–41.1] | 39.8 [34.5–40.5] | 1.8 |
| pt:sysOther | 32.9 [27.1–40] | 29.9 [26.2–33.8] | -3 |
| pt:sysInput | 32.6 [25.1–39.4] | 29.8 [25–33.1] | -2.8 |
| pt:sysSimulate | 21.2 [16.4–25.3] | 20.8 [16.8–23.7] | -0.4 |
| pt:settled | 20.3 [14.6–23.7] | 19 [14–21.6] | -1.3 |
| rest | -96.7 [-100.5–-89.2] | -75 [-80.1–-68.6] | 21.7 |

Rodadas (carga 1 min no início → fim): A 1:2.76→2.36 2:2.85→2.75 3:2.87→3.97 4:2.57→3.94; B 1:2.36→2.19 2:2.77→2.85 3:2.97→3.61 4:2.45→2.57
pageSha256 A a1582f7fc15f, B c80264245f7d; GPU ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)

Rodada B extra (pole-mg, par 5, sem A válido, fora da tabela): soma 57671.9 ms, pior rajada 14389.4 ms (carga 2,94 → 3,78).

## Leitura

- **Metralhadora (4 pares, nenhuma rodada de A se sobrepõe às de B): custo de CPU das seis rajadas de 1 s, soma 93,6 s → 51,7 s (−45%); pior rajada 26,0 s → 13,6 s.** O `room.use(1)` roda 60 passos dentro de um quadro, fora do modo de prazo: é medida relativa entre A e B, não um quadro que o jogador vê. O ganho vem de `destrEvents` (80,1 s → 42,4 s, −47%) e de `vfxSim` (7,0 → 3,6 s). `destrEvents` é o maior módulo e é o que o PR ataca. Depois do PR ele ainda é ~85% do custo: **a PR não fecha o lag da metralhadora** (custo de CPU de 1 s de rajada ~8,5 s, em B).
- **RPG (5 pares): pior quadro 138 ms → 74 ms; quadros acima de 100 ms: 3 → 0.** Os três maiores módulos do pior quadro (`worstFrames`, par 3): A `vfxSim` 87,6, `joltStep` 18,2, `renderCpu` 9,9 ms; B `joltStep` 27,7, `groundFallback` 15,7, `renderCpu` 10,4 ms. Neste cenário e GPU o RPG não reproduz os ~2,3 s relatados antes (Intel integrado, Jolt single). Na soma dos 660 quadros, `vfxSim` e `readBack` caem (−523 e −245 ms), mas o total dos quadros: **sem diferença mensurável** (as faixas se sobrepõem; ganho abaixo de 3 ms por quadro exigiria carga < 1,5, e a medição foi com carga < 3).
- A dispersão de `joltStep` (A 673 a 1147 ms no RPG) mostra o ruído entre sessões.
- Não medido: 4x de estrangulamento; sem base (`ROOM_EXPLOSION_BASE`): os cenários `pole-*` são opt-in e não bloqueiam. `pole-*+storm` ignora o clima (o aviso sai na régua).

# #954 (tubo em worker) e lote #956 + #957 + #960

Medição de 2026-12-21 (madrugada, máquina quieta), mesma régua e mesmo critério do #953: `perf-measure.lock`, carga de 1 min < 3 no início e < 4 no fim (rodadas inválidas descartadas e repetidas), pares alternados com a ordem de A, B e C girando, `FRAME_PARTS=1`, modo de prazo, 1x, GPU NVIDIA RTX 5070 (discreta), Jolt multithread na página servida isolada (`serve-room --isolate`), variante `page`.

## Lados

| Lado | Commit | O que é | `pageSha256` |
|---|---|---|---|
| A | `3fc2f2204` | `origin/main` com o #945 e o #953, sem o #954 | `26f9f8ac9132` |
| B | `ba4573ebd` + contadores (`tubeStats`) | cabeça do `perf/rpg-lag-2` (o #954), mais o commit só de contadores | `360ef0f0b4b0` |
| C | `565ce1249` | `origin/main` com o #954 e o lote #956 (grade de superfícies) + #957 (shaders aquecidos) + #960 (tiro sem montar tubo) | `d363e628db0b` |

- Os contadores (`tubeStats` em `visual.ts`: tubos entregues ao worker, vencidos, unidades de `destruction.tubes`, `settleTubeJobs`) só existem no lado B e não mudam comportamento (só incrementos). **Não entraram nesta branch**: o patch (`medicoes/954/counters.patch`) não aplica sobre a main atual (o `visual.ts` mudou com o #960). O custo deles não foi medido à parte; são incrementos de inteiros, no máximo ~60 por rodada.
- O código medido em B é o que entrou na main (mais os contadores). A ruler lê `renderer.visuals.tubeStats` se existir.
- Cenários: `pole-rpg` (um RPG-7 no poste 03, 660 quadros) e `pole-mg` (seis rajadas de 1 s da PKM, 300 quadros). **Metralhadora é custo de CPU de 1 s de rajada**: `room.use(1)` roda 60 passos dentro de um quadro, fora do modo de prazo; o número é relativo entre os lados, não um quadro que o jogador vê.
- Cortado por tempo e carga: a variante B0 (`?tubeWorker=0`). Não há, portanto, comparação B contra B0: não se isola o efeito do worker do resto do #954.
- Uma primeira fila foi perdida por erro do meu script (o JSON de cada rodada sobrescrevia o anterior); foi refeita inteira, e os números abaixo são só da segunda fila (`medicoes/954/queue.jsonl`).
- **Lançamento:** `flock ~/.cache/adatechnology-game-kit/perf-measure.lock ./queue.sh` (`medicoes/954/queue.sh`, que chama `run2.sh`: `node tools/gpu/perf-gate.mjs room-explosion` com `ROOM_EXPLOSION_PAGE`/`_OTHER_PAGE`/`_URL`, `VARIANTS=page`, `KINDS=pole-rpg|pole-mg`, `THROTTLES=1`, `ROUNDS=0`, `STAGE_ROUNDS=1`, `FRAME_PARTS=1`, `BUDGET=deadline`, `PACE=1`, `FRAME_SERIES=700`).
- **`pageBuild` é null** nas páginas de área (`sala-casas.html` não leva carimbo `kit-build`), e a conferência de `dist` velho (`assertDistsAreFresh`) não rodou (só roda quando a régua refaz a página; aqui as páginas eram salvas): o commit de cada lado vem do worktree em que foi montada, não do JSON.
- **Isolamento:** a página isolada (COOP/COEP, Jolt multithread) como padrão só foi conferida para B na metralhadora (`__joltInfo` não foi lido nos lados A e C nem no RPG); a mesma `serve-room --isolate` serviu os três lados.

## n

| Cenário | A | B | C | Página não isolada (B) |
|---|---|---|---|---|
| `pole-rpg` | 4 pares | 4 | 4 | 1 rodada |
| `pole-mg` | 4 pares | 4 | 4 | 1 rodada |

Os 4 pares têm os três lados, todos válidos. Raw: `medicoes/954/pole-*-{A,B,C,BN}-N.json.gz`, tabela completa e gerador: `medicoes/954/summary.md`, `analyze.mjs`.

## Tabelas (ms, mediana [mín–máx]; B−A é o efeito do #954, C−B o do lote 956+957+960)

#### pole-rpg — n = A 4, B 4, C 4 pares válidos (quadros); ms, mediana [mín–máx]

| medida | A (antes do #954) | B (#954) | C (+956/957/960) | B−A | C−B |
|---|---|---|---|---|---|
| **pior quadro** | 60.7 [58.2–78.3] | 63.5 [62.3–66.4] | 64.1 [62.4–74] | 2.8 | 0.6 |
| **soma dos 660 quadros** | 8489.7 [8439–8599.4] | 7551.6 [7457.2–7661.5] | 7488.9 [7335.5–7576.1] | -938.2 | -62.7 |
| **quadros > 100 ms** | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 | 0 |
| **destrEvents p50 por quadro** | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 | 0 |
| **destrEvents p95 por quadro** | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 | 0 |
| **destrEvents pior quadro** | 0.7 [0.2–1.6] | 0.6 [0.4–1.6] | 0.6 [0.3–1.5] | -0.1 | 0 |
| destrEvents soma | 2.2 [1.1–2.8] | 2 [1.3–3.3] | 1.8 [1–3.5] | -0.2 | -0.3 |
| **renderCpu** | 4961.1 [4876.7–5043.5] | 4889.6 [4849.1–5005.6] | 4929.3 [4852.9–5009.3] | -71.5 | 39.7 |
| **update** | 3538.3 [3519.4–3572.8] | 2640.2 [2597.4–2703.5] | 2555 [2481.2–2570.8] | -898.2 | -85.2 |
| **physics** | 1919.8 [1902.9–1952.7] | 1090.4 [1080.2–1121.4] | 1024.7 [1015.7–1064.5] | -829.3 | -65.7 |
| pt:vfxSim | 502.3 [473.7–514.7] | 435.9 [416.1–456.3] | 419.3 [384.9–460.3] | -66.4 | -16.5 |
| st:joltStep | 665.9 [644.1–688.9] | 423.9 [412.2–445.8] | 445.6 [431.7–460.9] | -242 | 21.7 |
| pt:modules | 259.7 [258.3–274.3] | 260.9 [250.3–267.9] | 252.1 [241.8–254.9] | 1.3 | -8.8 |
| pt:matrices | 241.6 [237.5–243.3] | 242.6 [240.3–246.8] | 238.7 [232.9–244.6] | 1 | -3.8 |
| st:readBack | 201.2 [190.1–218] | 170.1 [166.2–179.3] | 176.4 [173.4–178.6] | -31.1 | 6.3 |
| pt:sysPresent | 99.7 [96.8–102.2] | 98.6 [97.8–99.8] | 100.1 [98.2–101] | -1 | 1.4 |
| pt:fragments | 92.6 [89.9–99.7] | 96.4 [90.2–99.9] | 93.7 [89.6–99.5] | 3.8 | -2.7 |
| pt:world | 77.8 [75.3–79] | 76.6 [74.5–81.5] | 77.4 [72.9–79.3] | -1.2 | 0.9 |
| pt:vfxLayers | 63.6 [63.2–65.5] | 65.8 [65.3–66.8] | 64.6 [62.6–67.1] | 2.1 | -1.1 |
| pt:sysInput | 54.8 [52.3–55.7] | 52.7 [51.7–55.4] | 52.6 [51.1–54] | -2.2 | 0 |
| pt:audio | 42.7 [39.8–46.5] | 46.3 [37.9–48.8] | 43.1 [42.6–47.9] | 3.6 | -3.2 |
| pt:sysOther | 30.4 [29.9–30.6] | 30.8 [30.1–31.9] | 30.6 [28.8–31.3] | 0.4 | -0.2 |
| pt:sysSimulate | 37 [34.6–37.8] | 25.3 [23.7–26.2] | 23.8 [23.3–24.2] | -11.7 | -1.6 |
| pt:settled | 22.5 [20.8–25.8] | 25 [24.6–26] | 23.2 [22.7–24.8] | 2.4 | -1.7 |
| pt:queues | 18.9 [15.5–21] | 20.4 [16.1–23.6] | 16.9 [14.8–17.7] | 1.5 | -3.5 |

Contadores dos tubos no lado B (por rodada: entregues ao worker / vencidos (60 quadros) / unidades de `destruction.tubes` no máx. por quadro / `settleTubeJobs`: desenhados com o resultado do worker / construídos no quadro principal): 3/0/0/0/0; 3/0/0/0/0; 3/0/0/0/0; 3/0/0/0/0

Carga 1 min (início→fim): A 1:0.38→0.89 2:2.07→1.74 3:2.29→1.83 4:2.4→1.94; B 1:0.89→1.69 2:1.74→1.51 3:1.64→2.18 4:2.09→2.4; C 1:1.69→1.83 2:2.06→2.07 3:2.18→2.29 4:2.03→2.09
pageSha256 A 26f9f8ac9132, B 360ef0f0b4b0, C d363e628db0b; GPU ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)

Página **não isolada** (lado B, 1 rodada, sem SharedArrayBuffer): soma dos quadros 8034.3 ms, pior 72.2 ms, destrEvents soma 2.8 ms, contadores {"handed":3,"overdue":0,"units":0,"unitsMax":0,"settledDrawn":0,"settledBuilt":0,"unitsThisUpdate":0} (isolada, mediana de B: 7551.6 ms).

#### pole-mg — n = A 4, B 4, C 4 pares válidos (custo de CPU de rajadas de 1 s (fora do modo de prazo: relativo, não é quadro do jogo)); ms, mediana [mín–máx]

| medida | A (antes do #954) | B (#954) | C (+956/957/960) | B−A | C−B |
|---|---|---|---|---|---|
| **pior rajada de 1 s** | 10953.9 [10949.3–11201.8] | 4298.6 [4293.7–4337.8] | 13836.3 [13618.2–14224.9] | -6655.4 | 9537.7 |
| **soma das 6 rajadas + 294 quadros** | 43904.3 [43755.6–44335] | 20590 [20487.4–20607.6] | 42079.1 [41199–42484.3] | -23314.3 | 21489 |
| **quadros > 100 ms** | 6 [6–6] | 6 [6–6] | 7.5 [7–8] | 0 | 1.5 |
| **destrEvents p50 por quadro** | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 | 0 |
| **destrEvents p95 por quadro** | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 | 0 |
| **destrEvents pior quadro** | 10063.2 [10042.3–10284.4] | 1202.7 [1162.2–1216.8] | 12025.6 [11817.5–12414.5] | -8860.5 | 10822.9 |
| destrEvents soma | 36019.2 [35858.8–36393.9] | 2200.1 [2181.7–2217.6] | 29102 [28625.3–29923.5] | -33819.1 | 26901.9 |
| **update** | 42833.3 [42627.4–43240.9] | 19517.8 [19448.5–19549.6] | 40132.4 [40081.6–40596.8] | -23315.6 | 20614.6 |
| pt:action | 465.6 [464.8–469.6] | 9955.6 [9900.4–10011.8] | 2735.4 [2708–2746] | 9490 | -7220.2 |
| pt:vfxSim | 3315.6 [3277.2–3377.3] | 3569.1 [3494.9–3607] | 3376.2 [3309.9–3438.4] | 253.5 | -192.9 |
| **physics** | 1485.1 [1469.3–1527.2] | 1657.4 [1601.9–1679.8] | 1197.1 [1114–1248.4] | 172.2 | -460.3 |
| **renderCpu** | 1088.7 [1056.4–1127.4] | 1059 [1038.1–1082.2] | 1916.4 [1053.1–2009.1] | -29.7 | 857.4 |
| pt:fragments | 530.3 [514.5–545.5] | 568.9 [565.8–655.7] | 538.3 [530.3–584.9] | 38.6 | -30.5 |
| st:joltStep | 399.7 [377.9–443.3] | 492.6 [433.2–541.5] | 451.8 [383.6–534.6] | 92.9 | -40.8 |
| pt:audio | 141.9 [141.3–179] | 340.6 [333.6–382.2] | 259.8 [257.1–264.2] | 198.6 | -80.7 |
| pt:queues | 61.6 [60.2–63.2] | 301.6 [293.5–355.7] | 2012.8 [1805.8–2659.6] | 239.9 | 1711.2 |
| pt:matrices | 231.5 [229.4–237] | 272.3 [265–275.6] | 242 [236.5–245.2] | 40.9 | -30.4 |
| pt:modules | 228.5 [224.8–233.7] | 259.9 [254.4–263.2] | 232.4 [228.2–242] | 31.4 | -27.5 |
| st:readBack | 142.8 [123.9–148.3] | 149.5 [138.4–163] | 137.2 [132.1–158.1] | 6.8 | -12.4 |
| pt:vfxLayers | 134 [131.2–135.5] | 147 [146.2–148.1] | 136.1 [132.5–143.1] | 13 | -10.9 |
| pt:world | 51.8 [50.2–53.9] | 58.8 [56.3–59.2] | 51.7 [49.1–53.2] | 7 | -7.1 |
| pt:sysPresent | 48.4 [47.4–49.8] | 47.5 [46.6–48.8] | 49.2 [48.6–49.5] | -0.9 | 1.6 |
| pt:stagesOut | 32.4 [31.6–33.6] | 36.5 [35.3–36.6] | 33 [32.6–42.6] | 4.1 | -3.6 |
| pt:destrOwn | 9.4 [9.2–10] | 30.1 [29.2–31.3] | 24.8 [18.1–26.1] | 20.7 | -5.3 |
| pt:sysOther | 24.2 [23.8–25] | 28.8 [28.1–29.4] | 26.3 [25.7–26.7] | 4.6 | -2.5 |
| pt:sysInput | 24 [22.9–24.9] | 23.5 [22.9–25.2] | 24.8 [23.1–25.6] | -0.5 | 1.2 |

Contadores dos tubos no lado B (por rodada: entregues ao worker / vencidos (60 quadros) / unidades de `destruction.tubes` no máx. por quadro / `settleTubeJobs`: desenhados com o resultado do worker / construídos no quadro principal): 58/1/1/0/47; 58/1/1/0/47; 58/1/1/0/47; 58/1/1/0/47

Carga 1 min (início→fim): A 1:1.83→2.26 2:1.64→1.42 3:2.34→2.03 4:1.52→1.45; B 1:2.26→2.76 2:1.42→1.64 3:1.83→2.08 4:1.81→1.52; C 1:2.76→2.06 2:1.51→1.64 3:2.08→2.34 4:1.94→1.81
pageSha256 A 26f9f8ac9132, B 360ef0f0b4b0, C d363e628db0b; GPU ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)

Página **não isolada** (lado B, 1 rodada, sem SharedArrayBuffer): soma 20595.5 ms, pior 4218.8 ms, destrEvents soma 2211.1 ms, contadores {"handed":58,"overdue":1,"units":1,"unitsMax":1,"settledDrawn":0,"settledBuilt":47,"unitsThisUpdate":0} (isolada, mediana de B: 20590 ms).

## Leitura

- **#954 corta 53% do custo de CPU no quadro principal da rajada sintética de 1 s (`room.use(1)`, 60 passos num quadro, fora do modo de prazo): 43,9 s → 20,6 s nas seis rajadas, pior rajada 10,95 s → 4,30 s (4 pares, faixas sem sobreposição). O ganho vem de agrupar a construção dos tubos dentro do lote, não do worker, e não foi medido com tiros cadenciados quadro a quadro; não é tempo de quadro do jogador.** `destrEvents` cai de 36,0 s para 2,2 s, mas 8,5 s a mais aparecem em `action` (0,5 s → 10,0 s). Contadores de B (metralhadora): 58 tubos entregues ao worker, 1 vencido (passou dos 60 quadros), máximo de 1 unidade de `destruction.tubes` por quadro, 47 construções forçadas por `settleTubeJobs` no quadro principal e 0 desenhadas com o resultado do worker. **Dos 58 entregues, 10 não têm destino contado (58 − 47 − 1 = 10): não foram explicados.** Hipótese, não verificada: tubos descartados por `dropTube` (a malha foi pedida de novo ou restaurada antes da resposta), que o contador não conta.
- **#954 no RPG (4 pares): sem quadro lento em nenhum lado (pior quadro 60 ms contra 64 ms, dentro do ruído); soma dos 660 quadros 8,49 s → 7,55 s (−11%), todo em `physics` (−829 ms; `joltStep` −242 ms, o resto da física) e `update`.** `destrEvents` do RPG é desprezível (soma ~2 ms) nos três lados; o RPG de 2,3 s de antes não aparece nesta máquina quieta. Contadores de B no RPG: 3 tubos entregues, 0 vencidos, 0 `settle`.
- **Lote 956+957+960 (B→C), rajada sintética: soma 20,6 → 42,1 s (4% abaixo de A, faixas sem sobreposição) e pior rajada 4,3 → 13,8 s (26% pior que A, 10,95 s); `destrEvents` 2,2 → 29,1 s, `queues` 0,3 → 2,0 s.** RPG sem diferença mensurável (soma 7,55 → 7,49 s, faixas se sobrepõem). Cada rodada de C está acima de todas as de B. O lote não foi isolado: #960 é suspeito por ser o único que mexe em `visual.ts`/`tube.ts`. **A confirmar com `2316c24b8` contra `565ce1249`** (um bisect está rodando).
- **Página não isolada (sem SharedArrayBuffer), B, 1 rodada:** RPG soma 8,03 s (isolada: 7,55 s) e metralhadora 20,6 s (igual à isolada), com os mesmos contadores: o caminho sem SAB funciona e a metralhadora não depende do worker.
- Faltou: B0 (cortado), p50 e p95 de `destrEvents` por quadro são 0 nos três lados (o custo está em poucos quadros: veja o "pior quadro" e a soma), e a medição em 4x.

## Prints (mesma cena e câmera; `medicoes/954/shot-{A,B,C}-pole-{rpg,mg}-{before,after}.jpg`)

Antes e depois do tiro, lados A, B e C (uma rodada de 200 quadros cada; só confirma que o poste cai e a cena é a mesma, não mede nada).

## Regressão do `pole-mg` depois do #960: o leitor do tubo pedido (`perf/leitor-tubo`)

O #960 fez o tiro ler o tubo pedido perto do raio (`tubeArraysNear`) em vez de montá-lo. Cada leitura inundava de novo as lascas inteiras do trecho quebrado
(`askedStretch`: `flatBefore` → `flakeOf`, e por `passTo` as da outra face): ~790 leituras por rodada, ~41 ms cada, e `destrEvents` foi de ~2,2 s a ~29 s (bisect de
outra sessão, sem par alternado: indicativo).

**Correção (game-shapes):** `tubeNearReader(tube, gaps, before?)` guarda o que leu (pontos, triângulos inteiros, tamanho de cada pedaço de lasca, lascas) entre as
leituras do mesmo pedido; o leitor do pedido seguinte da mesma malha herda tudo o que as crateras e furos novos não alcançam (1,35 do raio da cratera; o alcance da
casca de um furo e da parede) e só refaz a vizinhança deles. Os bytes são os do cálculo do zero (`tube-reader.test.ts`, `Object.is`). Em `game-destruction-three`,
`raycastTubeAsked` e `askedAround` leem pelo leitor da malha (`MeshVis.tubeReader`), solto em `forgetTube` (malha restaurada ou descartada, §8).

**Medição.** Régua `tools/gpu/room-explosion.mjs`, cenário `pole-mg`, `FRAME_PARTS=1`, modo de prazo, 1x, pacejado, página servida `--isolate`, variante `page`, sob
`flock perf-measure.lock`, carga de 1 min < 3 no início e < 4 no fim. A = `35e07eb8f` (a main na base do PR), B = `a179e7b27` (`perf/leitor-tubo`); `pageBuild` null nos JSON (a página de área não leva carimbo), o commit de cada
lado vem do `build.log` (copiado em `medicoes/regressao-mg/`); cada lado num worktree próprio
(`pnpm build`, `check:area room --room`, `check:area floorplan`). 3 pares alternados (A B B A A B). Modo de prazo nos quadros comuns; cada rajada é `room.use(1)`,
60 passos num quadro, fora do prazo: custo relativo de CPU entre A e B, não quadro que o jogador vê. Arquivos em `medicoes/regressao-mg/` (JSON em gzip; `analyze.mjs` lê os
JSON descompactados e o `queue.log`).

pole-mg — n = A 3, B 3 (ms, mediana [mín–máx])

| medida | A (main) | B (leitor do tubo) | B−A |
|---|---|---|---|
| **destrEvents (soma)** | 30645.9 [28830.8–30958.7] | 4185.8 [4184.9–4224.9] | -26460.1 |
| **soma das rajadas e quadros** | 43319.4 [41962.2–43742.4] | 15238.7 [14639.9–15455.8] | -28080.8 |
| **pior rajada de 1 s** | 14908.4 [13318.6–14983.8] | 2731 [2726.5–2840.7] | -12177.3 |
| destrEvents na pior rajada | 13062.8 [11447.9–13118.9] | 1414.9 [1413.7–1426.1] | -11647.9 |
| update | 41819.2 [40105.3–42261] | 14208.7 [13576.2–14397.1] | -27610.5 |
| pt:world | 51.2 [51.2–53] | 50.6 [49–50.7] | -0.6 |
| pt:fragments | 547 [543.7–555.7] | 551.8 [537.9–556.4] | 4.8 |
| pt:destrOwn | 24.1 [17.5–25.7] | 16.6 [16.3–17.8] | -7.4 |
| pt:vfxSim | 3391.2 [3319.4–3465.8] | 3395.4 [3387.4–3419.3] | 4.2 |
| pt:vfxLayers | 135.6 [135.2–136.6] | 138.3 [137.7–138.6] | 2.7 |
| pt:audio | 272 [270.2–274.6] | 250.1 [249.6–253.4] | -21.8 |
| pt:modules | 229.7 [229.6–233.8] | 225.2 [224.9–235.2] | -4.5 |
| pt:matrices | 239.9 [238.1–241.1] | 238.2 [237–245.2] | -1.7 |
| pt:stagesOut | 40.2 [32.6–40.9] | 33 [32.4–34.2] | -7.2 |
| pt:action | 2756.9 [2754.2–2767.9] | 1426 [1409.5–1441.4] | -1330.9 |
| pt:sysInput | 24.1 [22.8–26] | 21.5 [21.1–21.7] | -2.6 |
| pt:sysPresent | 49.3 [49.1–50.3] | 47.6 [47.3–48.3] | -1.7 |
| pt:sysOther | 26.2 [25.5–26.7] | 25.2 [24.8–25.5] | -1 |
| pt:queues | 2274.2 [2188.5–2362] | 2354.8 [1815.5–2592.8] | 80.6 |

Carga 1 min (início→fim): A 1:2.57→1.94 4:1.69→1.52 5:1.52→1.85; B 2:1.94→1.94 3:1.94→1.69 6:1.85→1.83
pageSha256 A 54d87b475d79, B 2c2c0d8982e8; GPU ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)

`destrEvents` cai de 30,6 s para 4,2 s (−86%), a pior rajada de 14,9 s para 2,7 s. Antes do #960 eram ~2,2 s de `destrEvents` e ~19,3 s de `update` (indicativo, de
outra sessão, sem par alternado): o leitor fica acima no primeiro e abaixo no segundo (14,2 s), porque o tubo continua sem ser montado no quadro. O que resta no leitor é o desenho das células perto
de cada raio e a nova inundação das lascas grandes que a cratera nova toca (as do mesmo campo de crateras); não medido à parte nesta rodada.
