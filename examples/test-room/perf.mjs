// Explosion frame budget of the test room: opens dist/test-room.html?area=vfx, lets the room's own loop run (real frames, real renders) and fires every explosive of the
// arsenal, first one at a time (cold), then again (warm), then all of them at once with a burst of grenades (burst), and checks the budget below in every phase.
//   node perf.mjs                      counters only (CI, software GL): shaders compiled after load, GPU buffers created per warm explosion, draw calls back to idle
//   PERF_MODE=gpu node perf.mjs        also frame times and long tasks (a machine with a real GPU; on a PRIME laptop run it with the NVIDIA offload env, see README)
//   PERF_CHROME=/usr/bin/google-chrome-stable   a Chrome to drive instead of Playwright's Chromium
//   PERF_SHARD=cold[:K/N] | warm | burst | horde   one share: the first uses (the K-th of N slices), warm_all, burst + after_burst, or the horde phases (PERF_PHASES picks which);
//                                      `storm` is the old name of `burst` (it read as weather): still taken, with a warning
//   PERF_HORDE=2000                    agents of the horde phases (default 2000 in gpu mode, 300 in counters mode, where software GL pays per agent)
//   PERF_TIER=integrated | discrete    the GPU tier of the plan's D12 (crowd step budget); PERF_GPU=intel|nvidia is its deprecated alias
//   PERF_PIXEL_RATIO=0.5               the resolution scale of the run: separates pixel cost from vertex cost
//   PERF_CALIBRATE=1                   also draws a fixed scene for the machine's score and reports each subsystem as a multiple of it
//   PERF_PHASES=dense_horde,chain_horde   which horde phases run (default both)
//   PERF_QUERY='&framesInFlight=2'     extra page parameters
//   PERF_OUT=/path/perf.json   where the report goes (default dist/perf.json)
//   PERF_PAGE=/path/to/test-room.html   drive another build of the page (to compare two builds)
//   PERF_OTHER_PAGE=/path/to/test-room.html   the other build of a before/after pair: the run stops when both pages are the same bytes
//   PERF_ONLY=light_slots   only the phase that checks pointLights[slot] and spotLights[slot] against the lights of the budget
//   PERF_STACKS=1                      also lists, per phase, the attributes uploaded to the GPU during play (kind, element count, item size, array type)
//   PERF_PROFILE=cold_molotov          also saves dist/perf-<phase>.cpuprofile of that phase (open it in Chrome DevTools)
// Writes dist/perf.json with every phase. Exit code 1 when any budget fails.
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

import { flockExists, lockDecision, rerunUnderLock, waitForQuietMachine } from '../../tools/gpu/measure-lock.mjs'
import { BURST_SHARD, shardOf } from '../../tools/gpu/perf-shard.mjs'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {NonNullable<TestRoom['webgl']>} WebGL */
/** @typedef {NonNullable<TestRoom['lights']>} LightBudget */
/** @typedef {TestRoom & { readonly webgl: WebGL; readonly lights: LightBudget }} LitRoom */
/** @typedef {{ eye: number[]; target: number[] }} PerfAim */
/** @typedef {{ finalDetailScale: number; settleSeconds: number; swing: number }} Adaptation */
/** @typedef {{ [name: string]: unknown; name: string; adaptation: Adaptation }} HordeResult */
/** @typedef {{ color: import('three').Color; position: import('three').Vector3 }} LightUniform */
/** @typedef {{ pointLights: { value: LightUniform[] }; spotLights: { value: LightUniform[] } }} LightUniforms */
/** @typedef {{ sourceFunctionName: string; invoker: string; sourceCharPosition: number; duration: number }} LoafScript */
/** @typedef {PerformanceEntry & { scripts?: LoafScript[]; renderStart?: number }} LoafEntry */
/** @typedef {(this: unknown, ...args: unknown[]) => unknown} GlMethod */

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

const EXPLOSIVES = ['frag_grenade', 'molotov', 'pipe_bomb', 'm79', 'rpg_7', 'at4', 'dynamite', 'c4', 'claymore']
const sliceOf = (/** @type {string[]} */ list) => list.filter((_, at) => at % SLICE_COUNT === SLICE_AT - 1)
const GPU_MODE = process.env.PERF_MODE === 'gpu'
// Frame times only mean something alone on a quiet machine: a gpu run takes the machine-wide measure lock and waits for a load under 4 (counters mode, CI's, times nothing).
// A caller that already holds ~/.cache/adatechnology-game-kit/perf-measure.lock (`flock ... node perf.mjs`) sets PERF_MEASURE_LOCKED=1.
if (GPU_MODE && lockDecision({ env: process.env, hasFlock: flockExists() }) === 'reexec') process.exit(rerunUnderLock(fileURLToPath(import.meta.url), process.argv.slice(2)))
const { loadAtStart: LOAD_AT_START } = GPU_MODE ? await waitForQuietMachine({ label: 'perf' }) : { loadAtStart: undefined }
// PERF_SHARD=cold|warm|burst|horde runs one share (CI runs them in parallel); cold:K/N runs the K-th of N slices of the explosives; unset runs everything
const { shard: SHARD, slice: SLICE, warning: SHARD_WARNING } = shardOf(process.env.PERF_SHARD)
if (SHARD_WARNING) console.warn(`perf: ${SHARD_WARNING}`)
const runs = (/** @type {string} */ part) => SHARD === 'all' || SHARD === part || (part === 'warm' && SHARD === BURST_SHARD)
const [SLICE_AT, SLICE_COUNT] = (SLICE ?? '1/1').split('/').map(Number)
// A hitch is a frame that misses two 60 Hz refreshes; a long task blocks input for more than 50 ms.
const BUDGET = {
  hitchMs: 33.4,
  p99Ms: 20,
  maxLongTaskMs: 50,
  // the deferred queues: no unit of work may wait longer than the 250 ms the sound queue tolerates (15 frames at 60 Hz)
  maxFramesWaiting: 15,
  programsAfterLoad: 0,
  buffersPerWarmExplosion: Number(process.env.PERF_BUFFERS_PER_EXPLOSION ?? 40),
  drawGrowthAfterBurst: 1.1,
  // what the blasts dent or tear off draws on its own again, out of its batch: the car's parts and the room's furniture (~56 measured after the burst)
  releasedParts: 60,
}
const HORDE = Number(process.env.PERF_HORDE ?? (GPU_MODE ? 2000 : 300))
const HORDE_PHASES = (process.env.PERF_PHASES ?? 'dense_horde,chain_horde').split(',')
const HORDE_SEED = 21
const TIER = process.env.PERF_TIER ?? /** @type {Record<string, string>} */ ({ intel: 'integrated', nvidia: 'discrete' })[/** @type {string} */ (process.env.PERF_GPU)]
if (process.env.PERF_GPU) console.log('PERF_GPU is deprecated: use PERF_TIER=integrated|discrete')
const PIXEL_RATIO = Number(process.env.PERF_PIXEL_RATIO ?? 0)
// a run without vsync draws far faster than the display, so "twice the median" only means something from a 60 Hz frame up
const SIXTY_HZ_MS = 16.7
const CONVERGE_SECONDS = 2
const SETTLED_SHARE = 0.05
const MAX_SWING = 0.1
const applyPixelRatio = () => (PIXEL_RATIO > 0 ? page.evaluate((/** @type {number} */ ratio) => /** @type {WebGL} */ (window.__testRoom.webgl).setPixelRatio(ratio), PIXEL_RATIO) : undefined)
let chainSetupBuffers = 0
const CHAIN_THROWN = (process.env.PERF_CHAIN_THROWN ?? 'frag_grenade,frag_grenade,frag_grenade,rpg_7,molotov').split(',').filter(Boolean)
// the horde phases: the budgets of `design-chain-horde.md` §14; the crowd step is provisional until the measured baseline (docs/desempenho-explosoes.md)
const HORDE_BUDGET = {
  crowdMsP99: TIER === 'integrated' ? 6 : 4,
  drawsPerFrame: Number(process.env.PERF_HORDE_DRAWS ?? 95),
  drawGrowth: 1.5,
  // a vehicle far off draws fused (~10 draws); hit, it draws in full, one draw per part, for good: the street's car adds that to the idle count.
  // Absolute, not a share of idle: batching the room's still furniture took idle from 81 to 34 draws without making the car cheaper (~240 measured)
  damagedVehicleDraws: 240,
  buffersDense: 50,
  // no program: the room's warm-up covers every material the blasts draw (the ground marks included). Buffers: eight explosions' worth, plus what the street's seven destructibles
  // (six gas cylinders, a car) own once they are dented and shot (a part clones its geometry on its first dent, a hit makes a decal, a shard or a scratch): ~100 buffers each, measured
  chainPrograms: 0,
  chainDestructibles: 7,
  buffersPerDamagedObject: 100,
  denseSeconds: 30,
}
const chainBuffers = 8 * BUDGET.buffersPerWarmExplosion + HORDE_BUDGET.chainDestructibles * HORDE_BUDGET.buffersPerDamagedObject
const DRAW_MS = 300
// what the trigger answers while it cannot take a pull yet (pullUntilItGoes pulls again on the next frames): a launcher fired once is `empty`, the bench
// asks for the reload as the player does with R (the room no longer reloads by itself on an empty pull), and the next pulls answer `reloading` until the round is in
const NOT_YET = ['drawing', 'busy', 'cooldown', 'empty', 'reloading']
const ROOM_AIM = { eye: [0, 1.6, 4], target: [0, 0.5, -4] }
// software GL in CI runs a frame in 0.3–0.8 s and the room caps dt, so a 4 s fuse takes minutes of real time there
const SETTLE_TIMEOUT_MS = GPU_MODE ? 20000 : 360000
// a first use is checked for the programs it links, which happens in its first frames: in counters mode the room does not wait for the smoke to clear
const FIRST_USE_SETTLE_MS = GPU_MODE ? SETTLE_TIMEOUT_MS : 45000

/** @returns {typeof import('playwright')} */
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
    try {
      return require(id)
    } catch {
      /* try the next one */
    }
  }
  throw new Error('playwright not found (set NODE_PATH or install it)')
}

const dist = process.env.PERF_PAGE ?? join(here, 'dist/test-room.html')
if (!existsSync(dist)) execFileSync(process.execPath, [join(here, 'build.mjs')], { stdio: 'inherit' })
const sha256Of = (/** @type {string} */ path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const pageSha256 = sha256Of(dist)
const otherPage = process.env.PERF_OTHER_PAGE
if (otherPage && !existsSync(otherPage)) throw new Error(`PERF_OTHER_PAGE does not exist: ${otherPage}`)
if (otherPage && sha256Of(otherPage) === pageSha256) {
  throw new Error(`PERF_PAGE and PERF_OTHER_PAGE are the same page (sha256 ${pageSha256.slice(0, 12)}): the page was not rebuilt, so this pair would compare a build with itself`)
}
const outDir = join(here, 'dist')
mkdirSync(outDir, { recursive: true })

const SOFTWARE_GL = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
const REAL_GL = ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--no-sandbox']
// software GL pays per pixel, so the counters mode draws a small window; PERF_VIEWPORT=WxH sets another (the budgets of each size are in VIEWPORT_BUDGETS)
const [VIEW_WIDTH, VIEW_HEIGHT] = (process.env.PERF_VIEWPORT ?? (GPU_MODE ? '1600x900' : '320x180')).split('x').map(Number)
const VIEWPORT = `${VIEW_WIDTH}x${VIEW_HEIGHT}`
const { chromium } = loadPlaywright()
// PERF_HEADED=1: a real window (X11), as a player sees it; headless Chrome composites off screen and reads several times slower on the same GPU
const HEADED = GPU_MODE && process.env.PERF_HEADED === '1'
const browser = await chromium.launch({
  args: GPU_MODE ? [...REAL_GL, ...(HEADED ? ['--ozone-platform=x11', `--window-size=${VIEW_WIDTH},${VIEW_HEIGHT}`] : [])] : SOFTWARE_GL,
  ...(HEADED ? { headless: false } : {}),
  ...(process.env.PERF_CHROME ? { executablePath: process.env.PERF_CHROME } : {}),
})
const page = await browser.newPage({ viewport: { width: VIEW_WIDTH, height: VIEW_HEIGHT }, deviceScaleFactor: 1 })
/**
 * @type {string[]}
 */
const pageErrors = []
page.on('pageerror', (/** @type {{ message: string; }} */ error) => pageErrors.push(error.message))
await page.addInitScript(countWebGlCalls)
if (process.env.PERF_STACKS) await page.addInitScript(tagAttributeCreators)
await page.goto(`${pathToFileURL(dist).href}?area=vfx${process.env.PERF_QUERY ?? ''}`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom, null, { timeout: 600000 })
await page.evaluate(installFrameRecorder)
await page.evaluate(installDrawTap)
await applyPixelRatio()
await pause(2000)

const gpu = await page.evaluate(() => {
  const gl = document.querySelector('canvas')?.getContext('webgl2')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  return info ? /** @type {WebGL2RenderingContext} */ (gl).getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
})
console.log(`PERF  mode=${GPU_MODE ? 'gpu' : 'counters'}  viewport=${VIEWPORT}  tier=${TIER ?? 'none'}  pixelRatio=${PIXEL_RATIO || 'default'}  gpu=${gpu}`)
const calibration = process.env.PERF_CALIBRATE ? await page.evaluate(measureCalibration) : undefined
const subsystems = calibration ? await page.evaluate(measureRoomCost) : undefined
if (calibration) console.log(`CALIBRATION ${calibration.toFixed(2)} ms; room ${(/** @type {{ room: number; shadows: number }} */ (subsystems).room / calibration).toFixed(2)}x, shadows ${(/** @type {{ room: number; shadows: number }} */ (subsystems).shadows / calibration).toFixed(2)}x`)

/** @type {PerfPhaseResult[]} */
const phases = []
/** @type {{ point: number[]; spot: number[]; problems: string[] }} */
let lightSlotReport = { point: [], spot: [], problems: ['light_slots did not run'] }
const idle = await phase('idle', () => pause(3000))
// the light slots are a load-time property of the room: the cold shard (or the whole run) checks them, the warm shard skips them
const slots = runs('cold') && SLICE_AT === 1 ? await phase('light_slots', async () => {
  lightSlotReport = await page.evaluate(readLightSlots)
}) : undefined
if (slots) console.log(`SLOTS ${JSON.stringify(lightSlotReport)}`)
if (process.env.PERF_ONLY === 'light_slots') {
  await browser.close()
  process.exit(lightSlotReport.problems.length === 0 && slots?.programs === 0 ? 0 : 1)
}
if (runs('cold')) for (const id of sliceOf(EXPLOSIVES)) await phase(`cold_${id}`, () => fireAndSettle([id], { settleMs: FIRST_USE_SETTLE_MS }))
// the warm shard alone first uses every explosive once, unmeasured, so warm_all measures second uses as in a full run
if (!runs('cold') && runs('warm')) await fireAndSettle(EXPLOSIVES, { gapMs: 300, settleMs: FIRST_USE_SETTLE_MS })
const warm = runs('warm') && SHARD !== BURST_SHARD ? await phase('warm_all', () => fireAndSettle(EXPLOSIVES, { gapMs: 1200 })) : undefined
const burst = runs('warm') && SHARD !== 'warm' ? await phase('burst', () => fireAndSettle([...EXPLOSIVES, ...EXPLOSIVES, ...EXPLOSIVES, ...Array(20).fill('frag_grenade')], { gapMs: 120 })) : undefined
const after = runs('warm') && SHARD !== 'warm' ? await phase('after_burst', () => pause(3000)) : undefined

// the horde phases reload the page on their own bench state (seed, scene, physics, count: applied in that order whatever the URL says)
/** @type {Record<string, HordeResult>} */
const hordeMetrics = {}
if (runs('horde')) for (const id of HORDE_PHASES) hordeMetrics[id] = await hordePhase(id)

// `hard`: a broken contract on any machine (a shader linked in play, a page error, a light in the wrong slot, a horde that does not do what the phase is for);
// `target`: a time or a count the machine's own speed moves (frames, long tasks, draws, buffers). PERF_TARGETS=report keeps the targets in the report and
// out of the exit code: tools/gpu/perf-gate.mjs blocks those against main measured on the same machine instead.
/** @type {{ text: string, kind: 'hard' | 'target' }[]} */
const failures = []
const fail = (/** @type {string} */ text, /** @type {'hard' | 'target'} */ kind = 'target') => failures.push({ text, kind })
const hard = (/** @type {string} */ text) => fail(text, 'hard')
for (const p of phases) {
  const programBudget = p.name === 'chain_horde' ? HORDE_BUDGET.chainPrograms : BUDGET.programsAfterLoad
  if (p.programs > programBudget) hard(`${p.name}: ${p.programs} shader programs compiled during play (budget ${programBudget}): ${p.programNames.join(' | ')}`)
  if (!GPU_MODE) continue
  if (p.overTwiceMedian > 0) fail(`${p.name}: ${p.overTwiceMedian} frames over twice the median (${p.p50} ms, from ${SIXTY_HZ_MS} ms up)`)
  if (p.hitches > 0) fail(`${p.name}: ${p.hitches} frames over ${BUDGET.hitchMs} ms (worst ${p.max} ms)`)
  if (p.p99 > BUDGET.p99Ms) fail(`${p.name}: p99 ${p.p99} ms (budget ${BUDGET.p99Ms} ms)`)
  if (p.worstLongTask > BUDGET.maxLongTaskMs) fail(`${p.name}: long task of ${p.worstLongTask} ms`)
  if (/** @type {number} */ (p.maxFramesWaiting) >= BUDGET.maxFramesWaiting) fail(`${p.name}: a deferred queue waited ${p.maxFramesWaiting} frames (budget under ${BUDGET.maxFramesWaiting})`)
}
if (slots) for (const problem of lightSlotReport.problems) hard(`light_slots: ${problem}`)
if (slots && slots.programs > 0) hard(`light_slots: ${slots.programs} shader programs linked while the slots were lit one by one`)
const warmBuffers = warm ? warm.buffers / EXPLOSIVES.length : 0
if (warmBuffers > BUDGET.buffersPerWarmExplosion) fail(`warm_all: ${warmBuffers.toFixed(0)} GPU buffers created per explosion (budget ${BUDGET.buffersPerWarmExplosion})`)
if (after && after.drawsPerFrame > idle.drawsPerFrame * BUDGET.drawGrowthAfterBurst + BUDGET.releasedParts) fail(`after_burst: ${after.drawsPerFrame} draws per frame, idle was ${idle.drawsPerFrame}: the explosions left drawn things behind`)
for (const [id, found] of Object.entries(hordeMetrics)) checkHorde(id, found)
if (pageErrors.length > 0) hard(`page errors: ${pageErrors.slice(0, 3).join(' | ')}`)

writeFileSync(process.env.PERF_OUT ?? join(outDir, 'perf.json'), JSON.stringify({ pageSha256, mode: GPU_MODE ? 'gpu' : 'counters', viewport: VIEWPORT, tier: TIER, pixelRatio: PIXEL_RATIO || undefined, loadAtStart: LOAD_AT_START, gpu, calibration, subsystems, budget: BUDGET, phases, shard: SHARD, burst: burst?.name, lightSlots: lightSlotReport, horde: { agents: HORDE, gpuMachine: process.env.PERF_GPU ?? 'nvidia', budget: HORDE_BUDGET, metrics: hordeMetrics }, failures }, null, 1))
const REPORT_TARGETS = process.env.PERF_TARGETS === 'report'
for (const { text, kind } of failures) console.log(`${kind === 'hard' || !REPORT_TARGETS ? 'FAIL ' : 'TARGET'}  ${text}`)
const blocking = failures.filter((failure) => failure.kind === 'hard' || !REPORT_TARGETS)
console.log(failures.length === 0 ? 'PERF  every budget holds' : `PERF  ${failures.length} budget(s) broken${REPORT_TARGETS ? ` (${blocking.length} hard, the rest are targets)` : ''}`)
await browser.close()
process.exit(blocking.length === 0 ? 0 : 1)

/**
 * @param {number} ms
 */
function pause(ms) {
  return page.evaluate((/** @type {number | undefined} */ delay) => new Promise((resolve) => setTimeout(resolve, delay)), ms)
}

/**
 * @param {string[]} ids
 * @param {{ gapMs?: number; aim?: PerfAim; settleMs?: number }} [options]
 */
async function fireAndSettle(ids, { gapMs = 0, aim = ROOM_AIM, settleMs = SETTLE_TIMEOUT_MS } = {}) {
  for (const id of ids) {
    // a player draws the weapon in real time; waitUntilReady would simulate the draw inside one task and stall the page like no player does
    await page.evaluate((/** @type {string} */ weapon) => window.__testRoom.equip(weapon), id)
    await page.waitForFunction(() => window.__testRoom.tool?.phase == null, null, { timeout: SETTLE_TIMEOUT_MS, polling: 100 }).catch(() => pageErrors.push(`${id} never got ready`))
    await pause(DRAW_MS)
    const fired = await pullUntilItGoes(id, aim)
    if (fired.id !== id) pageErrors.push(`could not fire ${id} (holding ${fired.id})`)
    else if (fired.status !== 'ok') pageErrors.push(`could not fire ${id} (the trigger answered ${fired.status})`)
    if (gapMs > 0) await pause(gapMs)
  }
  // charges set down wait for their trigger: Y sets off the remote ones, and the player walks through the trip wire of the claymore
  await page.keyboard.press('KeyY')
  if (ids.includes('claymore')) await page.evaluate(() => window.__testRoom.walk([0, 0, -6], 1.5))
  // thrown and fused explosives go off seconds after the use: wait for the blast before waiting for it to end
  await page.waitForFunction(effectsAreOn, null, { timeout: SETTLE_TIMEOUT_MS, polling: 50 }).catch(() => pageErrors.push(`no blast after ${ids.join(', ')}`))
  await page.waitForFunction(effectsAreOver, null, { timeout: settleMs, polling: 250 }).catch(() => undefined)
  await pause(500)
}

// `tool.phase` turns null in the frame that ends the draw, and that frame is the trigger's too: a pull before the next frame still answers `drawing` and throws nothing.
// Software GL draws a frame in 0.3–1.3 s, longer than DRAW_MS, so the pull waits for frames until the trigger takes it (as a player clicking again would).
// Before UseStatus the second use of each launcher (warm_all, burst) answered `empty` and fired nothing, unnoticed: the other blasts hid it.
/** @param {string} id @param {PerfAim} aim */
async function pullUntilItGoes(id, aim) {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS
  for (;;) {
    const fired = await page.evaluate(([weapon, view]) => {
      const room = window.__testRoom
      room.look(/** @type {Vec3} */ (view.eye), /** @type {Vec3} */ (view.target))
      const status = room.use()
      if (status === 'empty') room.reload()
      return { id: room.tool?.def.id ?? weapon, status }
    }, /** @type {[string, PerfAim]} */ ([id, aim]))
    if (fired.id !== id || !NOT_YET.includes(fired.status) || Date.now() > deadline) return fired
    await nextFrames(2)
  }
}

/**
 * Resolves after `count` frames of the page (the room's loop runs first in each of them).
 * @param {number} count
 */
function nextFrames(count) {
  return page.evaluate((/** @type {number} */ frames) => /** @type {Promise<void>} */ (new Promise((resolve) => {
    const step = (/** @type {number} */ left) => (left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1)))
    step(frames)
  })), count)
}

/** The metrics of the module the room shows (the crowd area is the active bench), by id. */
function readHorde() {
  return page.evaluate(() => /** @type {NumericMetrics} */ (window.__testRoom.metrics().module))
}

// the horde phases: a page of their own, the bench state in the URL, the crowd baked at load (`eager`), the measurement from the first frame the room is ready
/**
 * @param {string} id
 * @returns {Promise<HordeResult>}
 */
async function hordePhase(id) {
  const scene = id === 'dense_horde' ? 'dense_wall' : 'chain_line'
  await page.goto(`${pathToFileURL(dist).href}?area=crowd_area&bench.crowd_area=scene=${scene};count=${HORDE};physics=1;seed=${HORDE_SEED}${process.env.PERF_QUERY ?? ''}`, { timeout: 0 })
  await page.waitForFunction(() => window.__testRoom, null, { timeout: 600000 })
  await page.evaluate(installFrameRecorder)
  await page.evaluate(installDrawTap)
  await applyPixelRatio()
  await page.evaluate(sampleDetailScale)
  const buffersAtStart = await page.evaluate(() => window.__glCounts.buffers)
  await phase(id, id === 'dense_horde' ? playDenseHorde : playChainHorde)
  const found = await readHorde()
  if (id === 'chain_horde') console.log(`CHAIN buffers created before the first blast: ${chainSetupBuffers - buffersAtStart}, after: ${(await page.evaluate(() => window.__glCounts.buffers)) - chainSetupBuffers}`)
  console.log(`HORDE ${id} ${JSON.stringify(found)}`)
  const adaptation = adaptationOf(await page.evaluate(() => window.__detailSamples))
  console.log(`ADAPT ${id} ${JSON.stringify(adaptation)}${calibration ? ` horde ${((found.crowd_gpu_ms ?? 0) / calibration).toFixed(2)}x` : ''}`)
  return { ...found, name: id, adaptation }
}

/**
 * @param {() => boolean} condition
 * @param {number} seconds
 */
async function waitForHorde(condition, seconds) {
  const timeout = GPU_MODE ? seconds * 1000 : SETTLE_TIMEOUT_MS
  await page.waitForFunction(condition, null, { timeout, polling: 250 }).catch(() => undefined)
}

async function playDenseHorde() {
  await page.waitForFunction((/** @type {number} */ n) => /** @type {NumericMetrics} */ (window.__testRoom.metrics().module).agents >= n, HORDE, { timeout: SETTLE_TIMEOUT_MS, polling: 250 })
  // gpu mode plays the 30 s of the plan; software GL plays until the horde has done what the phase is for (falls by pressure, climbers) or the timeout
  if (GPU_MODE) await pause(HORDE_BUDGET.denseSeconds * 1000)
  else await waitForHorde(() => {
    const m = /** @type {NumericMetrics} */ (window.__testRoom.metrics().module)
    return (m.falls_pressure ?? 0) > 0 && (m.climbers ?? 0) > 0
  }, HORDE_BUDGET.denseSeconds)
}

// the horde comes down the street; grenades, a rocket, a molotov and rifle fire go into it from the end of the street
async function playChainHorde() {
  /** @type {PerfAim} */
  const aim = { eye: [0, 1.6, -31], target: [0, 0.5, -57] }
  await waitForHorde(() => (/** @type {NumericMetrics} */ (window.__testRoom.metrics().module).agents ?? 0) > 0, 30)
  await pause(GPU_MODE ? 6000 : 1000)
  chainSetupBuffers = await page.evaluate(() => window.__glCounts.buffers)
  await fireAndSettle(CHAIN_THROWN, { gapMs: 300, aim })
  await page.evaluate(([view]) => {
    window.__testRoom.equip('rifle_5_56')
    window.__testRoom.look(/** @type {Vec3} */ (view.eye), /** @type {Vec3} */ (view.target))
  }, [aim])
  await page.waitForFunction(() => window.__testRoom.tool?.phase == null, null, { timeout: SETTLE_TIMEOUT_MS, polling: 100 }).catch(() => pageErrors.push('the rifle never got ready'))
  for (let shot = 0; shot < 10; shot++) {
    await page.evaluate(() => window.__testRoom.use())
    await pause(GPU_MODE ? 120 : 400)
  }
  await pause(GPU_MODE ? 5000 : 1000)
}

/** @param {string} id @param {HordeResult} found */
function checkHorde(id, found) {
  const own = phases.find((p) => p.name === id)
  const crowd = /** @type {Record<string, number> & { adaptation: Adaptation }} */ (/** @type {unknown} */ (found))
  if (crowd.agents === undefined) return hard(`${id}: the crowd area published no metrics (${Object.keys(crowd).join(', ')})`)
  if (crowd.draw_calls > HORDE_BUDGET.drawsPerFrame) fail(`${id}: the horde makes ${crowd.draw_calls} draw calls (budget ${HORDE_BUDGET.drawsPerFrame})`)
  const drawAllowance = id === 'chain_horde' ? HORDE_BUDGET.damagedVehicleDraws : 0
  if (own && own.drawsPerFrame > idle.drawsPerFrame * HORDE_BUDGET.drawGrowth + drawAllowance) fail(`${id}: ${own.drawsPerFrame} draws per frame, idle was ${idle.drawsPerFrame}`)
  if (own && own.buffers > (id === 'dense_horde' ? HORDE_BUDGET.buffersDense : chainBuffers)) fail(`${id}: ${own.buffers} GPU buffers created during play`)
  if (id === 'dense_horde') {
    if (!(crowd.falls_pressure > 0)) hard(`dense_horde: no fall by pressure (${crowd.falls_pressure})`)
    if (!(crowd.climbers > 0)) hard(`dense_horde: nobody climbed the mound (${crowd.climbers})`)
  }
  if (id === 'chain_horde') {
    if (!(crowd.falls_chain > 0)) hard(`chain_horde: no chain fall beyond the blasts (${crowd.falls_chain})`)
  }
  if (GPU_MODE && crowd.adaptation.settleSeconds > CONVERGE_SECONDS) fail(`${id}: the detail took ${crowd.adaptation.settleSeconds} s to settle (budget ${CONVERGE_SECONDS} s)`)
  if (GPU_MODE && crowd.adaptation.swing > MAX_SWING) fail(`${id}: the detail keeps swinging by ${crowd.adaptation.swing} after settling (budget ${MAX_SWING})`)
  if (GPU_MODE && crowd.crowd_ms_p99 > HORDE_BUDGET.crowdMsP99) fail(`${id}: crowd step p99 ${crowd.crowd_ms_p99} ms (budget ${HORDE_BUDGET.crowdMsP99} ms)`)
}

/** @param {string} name @param {() => Promise<unknown>} run */
async function phase(name, run) {
  const before = await page.evaluate(() => window.__perf.mark())
  if (process.env.PERF_STACKS) await page.evaluate(listUploads)
  const profiler = process.env.PERF_PROFILE === name ? await page.context().newCDPSession(page) : undefined
  if (profiler) await profiler.send('Profiler.enable').then(() => profiler.send('Profiler.setSamplingInterval', { interval: 100 })).then(() => profiler.send('Profiler.start'))
  await run()
  if (profiler) writeFileSync(join(outDir, `perf-${name}.cpuprofile`), JSON.stringify((await profiler.send('Profiler.stop')).profile))
  const result = await page.evaluate(([label, start]) => window.__perf.read(label, start), /** @type {[string, PerfMark]} */ ([name, before]))
  // the most frames any deferred queue had work waiting so far (the frame scheduler keeps it per queue), and each queue's forced runs
  const queues = await page.evaluate(() => window.__testRoom.frameStats?.().budget.queues ?? [])
  result.maxFramesWaiting = Math.max(0, ...queues.map((queue) => queue.maxFramesWaiting))
  result.queues = Object.fromEntries(queues.map((queue) => [queue.id, { maxFramesWaiting: queue.maxFramesWaiting, forced: queue.forced, ranUnits: queue.ranUnits }]))
  if (process.env.PERF_DRAWLIST) result.drawList = await page.evaluate(installDrawTap).then(() => page.evaluate(listDraws))
  if (process.env.PERF_STACKS) result.bufferStacks = await page.evaluate(() => Object.entries(window.__bufferStacks).sort((a, b) => b[1] - a[1]).slice(0, 80))
  phases.push(result)
  console.log(`PHASE ${JSON.stringify(result)}`)
  return result
}

/** When the detail settled (the last time it was off its final value by more than the share) and how much it still moves after that. */
/** @param {Window['__detailSamples']} samples @returns {Adaptation} */
function adaptationOf(samples) {
  const final = samples.at(-1)?.scale ?? 1
  const lastOff = samples.findLast((/** @type {{ scale: number; }} */ sample) => Math.abs(sample.scale - final) > final * SETTLED_SHARE)
  const settled = lastOff ? samples.filter((/** @type {{ seconds: number; }} */ sample) => sample.seconds > lastOff.seconds) : samples
  const scales = settled.map((sample) => sample.scale)
  return {
    finalDetailScale: Math.round(final * 100) / 100,
    settleSeconds: lastOff ? Math.round(lastOff.seconds * 10) / 10 : 0,
    swing: scales.length ? Math.round((Math.max(...scales) - Math.min(...scales)) * 100) / 100 : 0,
  }
}

// --- in the page ---

function sampleDetailScale() {
  const samples = (window.__detailSamples = /** @type {Window['__detailSamples']} */ ([]))
  /** @type {number | undefined} */
  let started
  let peak = 0
  setInterval(() => {
    const { agents, detail_scale: scale } = /** @type {NumericMetrics} */ (window.__testRoom.metrics().module)
    // the clock starts when the horde stopped growing: while it spawns the detail is following the load, not settling
    if (scale === undefined || !(agents > 0) || (agents > peak && (peak = agents))) return
    started ??= performance.now()
    samples.push({ seconds: (performance.now() - started) / 1000, scale })
  }, 250)
}

/** The machine's score: the median ms of a fixed lit scene (a pixel loop over the lights the room pays, drawn as 200 instanced quads), on a canvas of its own, waited for with readPixels so it works without the timer extension. */
function measureCalibration() {
  const canvas = document.createElement('canvas')
  canvas.width = innerWidth
  canvas.height = innerHeight
  const gl = /** @type {WebGL2RenderingContext} */ (canvas.getContext('webgl2'))
  const compile = (/** @type {number} */ type, /** @type {string} */ source) => {
    const shader = /** @type {WebGLShader} */ (gl.createShader(type))
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return shader
  }
  const program = gl.createProgram()
  gl.attachShader(program, compile(gl.VERTEX_SHADER, `#version 300 es
    out vec2 uv;
    void main() {
      vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
      vec2 offset = vec2(float(gl_InstanceID % 20), float(gl_InstanceID / 20)) * 0.1 - 1.0;
      uv = corner;
      gl_Position = vec4(offset + corner * 0.1, 0.0, 1.0);
    }`))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec2 uv;
    out vec4 color;
    void main() {
      vec3 light = vec3(0.0);
      for (int i = 0; i < 20; i++) {
        vec3 toLight = vec3(float(i) * 0.1 - uv.x, uv.y, 1.0);
        light += vec3(max(dot(normalize(toLight), vec3(0.0, 0.0, 1.0)), 0.0) / (1.0 + dot(toLight, toLight)));
      }
      color = vec4(light, 1.0);
    }`))
  gl.linkProgram(program)
  gl.useProgram(program)
  const pixel = new Uint8Array(4)
  /** @type {number[]} */
  const times = []
  for (let frame = 0; frame < 40; frame++) {
    const started = performance.now()
    for (let pass = 0; pass < 8; pass++) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 400)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if (frame >= 10) times.push(performance.now() - started)
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return times.sort((a, b) => a - b)[times.length >> 1]
}

/** What the room costs in the machine's own frame, with and without the shadow pass, waited for with readPixels. */
function measureRoomCost() {
  const { webgl, scene, camera } = /** @type {LitRoom} */ (window.__testRoom)
  const context = webgl.getContext()
  const pixel = new Uint8Array(4)
  const median = () => {
    /** @type {number[]} */
    const times = []
    for (let frame = 0; frame < 20; frame++) {
      const started = performance.now()
      webgl.render(scene, camera)
      context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel)
      if (frame >= 5) times.push(performance.now() - started)
    }
    return times.sort((a, b) => a - b)[times.length >> 1]
  }
  const room = median()
  webgl.shadowMap.autoUpdate = false
  const withoutShadows = median()
  webgl.shadowMap.autoUpdate = true
  return { room, shadows: Math.max(0, room - withoutShadows) }
}

/**
 * Lights every point and spot slot of the room's LightBudget at once, each with a colour and a position of its own, draws a frame and reads what three.js sent the shader for a lit material:
 * `pointLights[slot]` and `spotLights[slot]` must hold the light of that slot (colour times intensity, position in view space). A slot that points at another light is the bug the budget removes.
 */
async function readLightSlots() {
  const THREE = window.__THREE
  const room = /** @type {LitRoom} */ (window.__testRoom)
  const { lights, webgl, scene, camera } = room
  /** @type {string[]} */
  const problems = []
  const near = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ tolerance) => Math.abs(a - b) <= tolerance
  const lease = (() => {
    for (let count = lights.sizes.point; count > 0; count--) {
      const taken = lights.lease({ owner: 'perf.light_slots', point: count })
      if (taken) return taken
    }
    return null
  })()
  /** @type {import('@adatechnology/game-render-three').LightHandle[]} */
  const spots = []
  for (let index = 0; index < lights.sizes.spot; index++) {
    const spot = lights.acquire({ owner: 'perf.light_slots', kind: 'spot', priority: 1e6, color: [1, 1, 1], intensity: 1, distance: 30, position: [0, 3, 0], angle: 0.5 })
    if (spot) spots.push(spot)
  }
  const colourOf = (/** @type {number} */ k, /** @type {number} */ total) => /** @type {Vec3} */ ([(k + 1) / (total + 1), 1 - (k + 1) / (total + 1), 0.25 + 0.5 * ((k * 7) % total) / total])
  const worldOf = (/** @type {number} */ k) => /** @type {Vec3} */ ([-6 + k * 0.8, 1.2 + (k % 3) * 0.7, -4 - (k % 5) * 0.9])
  const handles = lease ? lease.handles : []
  handles.forEach((handle, k) => handle.update({ color: colourOf(k, handles.length), intensity: 1.5, distance: 20, position: worldOf(k) }))
  spots.forEach((handle, k) => handle.update({ color: colourOf(k + 3, spots.length + 3), intensity: 2, distance: 30, position: worldOf(k + 20), target: [worldOf(k + 20)[0], 0, worldOf(k + 20)[2]] }))
  camera.updateMatrixWorld(true)
  webgl.render(scene, camera)
  // a lit material the frame drew
  /** @type {LightUniforms | null} */
  let uniforms = null
  scene.traverse((node) => {
    const material = /** @type {import('three').Mesh} */ (node).isMesh && node.visible ? /** @type {import('three').Mesh} */ (node).material : null
    const found = /** @type {LightUniforms | null} */ (material && !Array.isArray(material) ? /** @type {{ uniforms: unknown }} */ (webgl.properties.get(material)).uniforms : null)
    if (!uniforms && found?.pointLights && found?.spotLights) uniforms = found
  })
  if (!uniforms) problems.push('no lit material drew in the frame')
  else {
    const expectedView = (/** @type {Vec3} */ world) => new THREE.Vector3(...world).applyMatrix4(camera.matrixWorldInverse)
    /** @param {string} kind @param {readonly { slot: number }[]} list @param {{ value: LightUniform[] }} shaderLights @param {(k: number) => Vec3} colourFor @param {(k: number) => Vec3} worldFor @param {number} intensity */
    const check = (kind, list, shaderLights, colourFor, worldFor, intensity) => {
      list.forEach((handle, k) => {
        const entry = shaderLights.value[handle.slot]
        const colour = colourFor(k)
        const view = expectedView(worldFor(k))
        if (!entry) problems.push(`${kind} slot ${handle.slot}: the shader has no light there`)
        else if (![entry.color.r - colour[0] * intensity, entry.color.g - colour[1] * intensity, entry.color.b - colour[2] * intensity].every((d) => near(d, 0, 2e-3))) problems.push(`${kind} slot ${handle.slot} holds another light (colour ${entry.color.r.toFixed(3)},${entry.color.g.toFixed(3)},${entry.color.b.toFixed(3)}, wanted ${(colour[0] * intensity).toFixed(3)},${(colour[1] * intensity).toFixed(3)},${(colour[2] * intensity).toFixed(3)})`)
        else if (!(near(entry.position.x, view.x, 1e-2) && near(entry.position.y, view.y, 1e-2) && near(entry.position.z, view.z, 1e-2))) problems.push(`${kind} slot ${handle.slot} holds a light at another place`)
      })
    }
    // the colours are linear numbers the budget wrote as linear, so the uniform equals colour x intensity exactly
    check('point', handles, /** @type {LightUniforms} */ (uniforms).pointLights, (/** @type {number} */ k) => colourOf(k, handles.length), worldOf, 1.5)
    check('spot', spots, /** @type {LightUniforms} */ (uniforms).spotLights, (/** @type {number} */ k) => colourOf(k + 3, spots.length + 3), (/** @type {number} */ k) => worldOf(k + 20), 2)
  }
  const report = { point: handles.map((handle) => handle.slot), spot: spots.map((handle) => handle.slot), problems }
  lease?.release()
  for (const handle of spots) handle.release({ fadeMs: 0 })
  return report
}

function countWebGlCalls() {
  // firstUses: programs drawn with for the first time (linked earlier, at load, but never used: the driver finishes a program on its first draw, a stall in play)
  /** @type {PerfGlCounts} */
  const counts = { programs: 0, buffers: 0, draws: 0, programNames: [], firstUses: 0, firstUseNames: [] }
  window.__glCounts = counts
  const nameOf = new WeakMap()
  const used = new WeakSet()
  for (const Context of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const proto = Context.prototype
    const wrap = (/** @type {string} */ name, /** @type {'programs' | 'buffers' | 'draws'} */ key) => {
      const original = /** @type {Record<string, GlMethod>} */ (/** @type {unknown} */ (proto))[name]
      if (!original) return
      ;/** @type {Record<string, GlMethod>} */ (/** @type {unknown} */ (proto))[name] = function (...args) {
        counts[key]++
        return original.apply(this, args)
      }
    }
    wrap('linkProgram', 'programs')
    // the name three gives each shader says which material made the program
    const link = proto.linkProgram
    proto.linkProgram = function (program) {
      const sources = (this.getAttachedShaders(program) ?? []).map((shader) => this.getShaderSource(shader) ?? '')
      const name = [...new Set(sources.join('\n').match(/#define (?:USE_\w+|NUM_\w+ \d+|DISTANCE|DEPTH_PACKING \d+|SHADOWMAP_TYPE_\w+|SHADER_NAME \w+|FLAT_SHADED|MATCAP|LAMBERT|PHONG|STANDARD|BASIC)/g) ?? [])].join(' ').replace(/#define /g, '')
      counts.programNames.push(name)
      nameOf.set(program, name)
      return link.call(this, program)
    }
    const useProgram = proto.useProgram
    proto.useProgram = function (program) {
      if (program && !used.has(program)) {
        used.add(program)
        counts.firstUses++
        counts.firstUseNames.push(`${nameOf.get(program) ?? 'unnamed'}${window.__drawing ? ` <- ${window.__drawing()}` : ''}`)
      }
      return useProgram.call(this, program)
    }
    wrap('createBuffer', 'buffers')
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(name, 'draws')
  }
}

/** Tags every attribute with the code that made its geometry (the stack outside three.js), so an upload can be traced to the feature that asked for it. */
function tagAttributeCreators() {
  /** @type {typeof import('three') | undefined} */
  let namespace
  Object.defineProperty(window, '__THREE', {
    configurable: true,
    get: () => namespace,
    set(/** @type {typeof import('three')} */ value) {
      namespace = value
      const proto = value.BufferGeometry.prototype
      const setAttribute = proto.setAttribute
      proto.setAttribute = function (name, attribute) {
        if (attribute && !/** @type {{ __by?: string }} */ (attribute).__by) {
          const lines = (new Error().stack ?? '').split('\n').slice(2).map((line) => line.trim().replace(/^at /, ''))
          ;/** @type {{ __by?: string }} */ (attribute).__by = `${this.type} ` + lines.filter((line) => !/ (BufferGeometry|[A-Za-z]*Geometry|Object\.setAttribute)\b|new [A-Za-z]*Geometry/.test(line)).slice(0, 7).join(' < ')
        }
        return setAttribute.call(this, name, attribute)
      }
    },
  })
}

/** Starts a fresh tally of the buffer attributes three.js uploads (its upload callback also runs on every refill, so an attribute counts once). */
function listUploads() {
  window.__bufferStacks = {}
  const proto = /** @type {import('three').BufferAttribute & { __tallied?: boolean }} */ (window.__THREE.BufferAttribute.prototype)
  if (proto.__tallied) return
  proto.__tallied = true
  const original = proto.onUploadCallback
  const seen = new WeakSet()
  proto.onUploadCallback = function () {
    if (seen.has(this)) return original.call(this)
    seen.add(this)
    const key = `${this.constructor.name} count=${this.count} item=${this.itemSize} ${/** @type {{ __by?: string }} */ (/** @type {unknown} */ (this)).__by ?? ''}`
    window.__bufferStacks[key] = (window.__bufferStacks[key] ?? 0) + 1
    return original.call(this)
  }
}

/** Names what three.js is drawing (renderBufferDirect runs before the program is chosen): a program used for the first time is reported with the object that asked for it. */
function installDrawTap() {
  const webgl = /** @type {WebGL & { __tapped?: boolean }} */ (window.__testRoom.webgl)
  if (webgl.__tapped) return
  webgl.__tapped = true
  /** @type {{ object: import('three').Object3D; material: import('three').Material } | null} */
  let current = null
  /** @param {import('three').Object3D} object @param {import('three').Material & { isShaderMaterial?: boolean; uniforms?: object }} material */
  const describe = (object, material) => {
    const path = []
    for (let node = /** @type {import('three').Object3D | null} */ (object); node && path.length < 4; node = node.parent) if (node.name) path.push(node.name)
    const uniforms = material.isShaderMaterial ? `{${Object.keys(material.uniforms ?? {}).slice(0, 4).join(',')}}` : ''
    const parents = path.length > 0 ? path.join('<') : `${object.parent?.type ?? '-'}<${object.parent?.parent?.type ?? '-'}`
    return `${object.type}:${parents} ${material.type}:${material.name || '-'}${uniforms}${object.receiveShadow ? ' receives-shadow' : ''}`
  }
  window.__drawing = () => (current ? describe(current.object, current.material) : 'outside the renderer')
  window.__drawTally = null
  const direct = webgl.renderBufferDirect.bind(webgl)
  webgl.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    current = { object, material }
    if (window.__drawTally) {
      const key = describe(object, material)
      window.__drawTally[key] = (window.__drawTally[key] ?? 0) + 1
    }
    direct(camera, scene, geometry, material, object, group)
    current = null
  }
}

/** One frame's draws by object and material, most first (PERF_DRAWLIST=1). */
function listDraws() {
  return /** @type {Promise<[string, number][]>} */ (new Promise((resolve) => {
    requestAnimationFrame(() => {
      window.__drawTally = {}
      requestAnimationFrame(() => {
        const tally = window.__drawTally
        window.__drawTally = null
        resolve(Object.entries(/** @type {Record<string, number>} */ (tally)).sort((a, b) => b[1] - a[1]).slice(0, 60))
      })
    })
  }))
}

function installFrameRecorder() {
  /**
     * @type {number[]}
     */
  const frames = []
  /**
     * @type {number[]}
     */
  const longTasks = []
  let last = performance.now()
  const tick = (/** @type {number} */ now) => {
    frames.push(now - last)
    last = now
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  /** @type {PerfSlowFrame[]} */
  const slowFrames = []
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) longTasks.push(entry.duration)
  }).observe({ type: 'longtask' })
  // what ran in each frame over budget, so a failure names its culprit
  new PerformanceObserver((list) => {
    for (const entry of /** @type {LoafEntry[]} */ (list.getEntries())) {
      if (entry.duration <= 33.4) continue
      const scripts = (entry.scripts ?? []).map((script) => `${script.sourceFunctionName || script.invoker}@${script.sourceCharPosition} ${Math.round(script.duration)}ms`)
      slowFrames.push({ at: frames.length, ms: Math.round(entry.duration), render: Math.round(entry.renderStart ? entry.startTime + entry.duration - entry.renderStart : 0), scripts })
    }
  }).observe({ type: 'long-animation-frame' })
  window.__perf = {
    mark: () => ({ ...window.__glCounts, programNames: window.__glCounts.programNames.length, firstUseNames: window.__glCounts.firstUseNames.length, frame: frames.length, longTask: longTasks.length, slowFrame: slowFrames.length }),
    read(name, start) {
      const counts = window.__glCounts
      const slice = frames.slice(start.frame + 2).sort((a, b) => a - b)
      const at = (/** @type {number} */ q) => slice[Math.min(slice.length - 1, Math.floor(slice.length * q))] ?? 0
      const round = (/** @type {number} */ value) => Math.round(value * 10) / 10
      const frameCount = Math.max(1, frames.length - start.frame)
      return {
        name,
        frames: slice.length,
        overTwiceMedian: slice.filter((frame) => frame > 2 * Math.max(at(0.5), 16.7)).length,
        p50: round(at(0.5)),
        p95: round(at(0.95)),
        p99: round(at(0.99)),
        max: round(slice.at(-1) ?? 0),
        hitches: slice.filter((ms) => ms > 33.4).length,
        worstLongTask: Math.round(Math.max(0, ...longTasks.slice(start.longTask))),
        programs: counts.programs - start.programs,
        buffers: counts.buffers - start.buffers,
        programNames: counts.programNames.slice(start.programNames),
        firstUses: counts.firstUses - start.firstUses,
        firstUseNames: counts.firstUseNames.slice(start.firstUseNames),
        drawsPerFrame: Math.round((counts.draws - start.draws) / frameCount),
        slowFrames: slowFrames.slice(start.slowFrame).slice(0, 5),
      }
    },
  }
}

function effectsAreOn() {
  return (window.__testRoom.metrics().room.particles ?? 0) > 0
}

function effectsAreOver() {
  const metrics = window.__testRoom.metrics().room
  return (metrics.particles ?? 0) === 0 && (metrics.fragments ?? 0) === 0
}
