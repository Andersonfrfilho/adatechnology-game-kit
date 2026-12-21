// @ts-check
// The stress scene's ruler: does the whole game hold 30 fps (33 ms a frame, worst frame and p99) on the integrated GPU? Opt-in, never CI (CLAUDE.md §9).
//   node tools/gpu/stress-scene.mjs            (takes ~/.cache/adatechnology-game-kit/perf-measure.lock itself, as every measure does)
// The page is the reference district at `?cena=estresse` (examples/reference-district/data/recorte-1.stress.json): the night of `pior` (heavy rain, zone fog, failing lamps) with the 2000 zombies,
// the houses, the parked cars, a motorcycle, two helicopters and a turboprop of the fleet parked in the street, the body standing still with the camera fixed, and a fixed sequence fired through the
// SDK, in two cases. `longo` (the gate): five minutes of play in six phases (arriving on foot in third and first person with the view turning, among the parked cars and aircraft, the
// shooting at poles, wall, car and horde, the blasts at house, pole, cars and helicopter, the horde's reserve invading, the aftermath), the time told per phase as well as in all. `curto`
// (diagnosis): the body still, a pistol at a pole, an AK-12 burst at it and at a brick lot wall, an RPG-7 warhead at the pole and an M67 at the wall. The page runs on its own loop (the game's frames,
// rAF-paced, the frame budget in its deadline mode); the probe (`src/test/stress.ts`) writes every frame down: its wall time (start of a frame to the next one's: what the player sees), each group of
// scheduler systems (exclusive time, `scheduler.systemProbe`), each deferred queue (`queue:<id>`, the change of its `spentMs`), the draw calls, particles, pieces and bodies.
//
// Rules of the official ruler (tools/gpu/room-explosion.mjs, specs/regras/15): the machine-wide lock; the 1-minute load under 3 at the start of a round and under 4 at its end, or the round is
// INVALID (it is kept, marked, and never decides); the page served cross-origin isolated by tools/serve-room on a port of its own (never the 4280); the rounds alternate between the pages
// (STRESS_PAGES: a before and an after build); one JSON per round, never written over. Every frame over 100 ms keeps its slice of the Chrome trace (`round-N-frame-F.trace.json`, open in DevTools).
//
// Environment (all optional):
//   STRESS_CASES=longo,curto    the cases measured       STRESS_ROUNDS=2   rounds per case and page   STRESS_CAMERA=third|first   the camera the page opens in (the long script switches it)
//   STRESS_LIMIT_MS=33          the gate: worst frame and p99 of every valid round at or under it, else exit 1 (no valid round: no verdict, exit 0)
//   STRESS_START_LOAD=3  STRESS_END_LOAD=4   the load a round must start and end under to count
//   STRESS_WAIT_MIN=0           minutes to wait for the start load before a round (the nightly passes its own); 0 measures at once and marks the round
//   STRESS_PAGES=<a.html,b.html> built district pages to alternate (default: this worktree's examples/reference-district/dist/district.html, built first unless STRESS_NO_BUILD=1)
//   STRESS_OUT_DIR=<dir>        where the reports go (default ~/.cache/adatechnology-game-kit/stress-scene/<date>); a file already there is never written over
//   STRESS_SHOTS=1              before the rounds, a print pass: the overview and each action (examples/reference-district/shots/estresse-*.png, or STRESS_SHOTS_DIR)
//   STRESS_TRACE=curto          the cases traced, to keep the slices of the frames over 100 ms (`longo,curto`, or 0 for none): the five minutes of the long case fill Chrome's trace buffer   STRESS_TRACE_MAX=10   the longest frames whose slice is kept (all of them are counted)
//   STRESS_ANY_GPU=1            measure on whatever GPU the browser picks (by default a round on a discrete or software GPU is INVALID: the floor is the integrated one)
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, loadavg } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { isSoftwareRenderer, readGpuIdentity } from './gpu-info.mjs'
import { flockExists, lockDecision, rerunUnderLock, waitForQuietMachine } from './measure-lock.mjs'

/** The groups of systems a frame is told in (`STRESS_SYSTEMS` of examples/reference-district/src/test/stress.ts, same order). */
export const SYSTEM_GROUPS = ['desenho', 'fisica', 'destruicao', 'mundo', 'hordaIA', 'hordaDesenho', 'jogador', 'casasClima', 'ruaRedes', 'tiros', 'outros']
export const LONG_FRAME_MS = 100
/** The mode of the frame budget the game runs in (`GAME_BUDGET_MODE` of examples/reference-district/src/test/stress.ts). */
export const GAME_BUDGET_MODE = 'deadline'
/** The row of what no system nor queue holds in a frame (GPU and display wait, GC, the browser). */
export const OUTSIDE = 'foraDosSistemas'
export const TRACE_CATEGORIES = ['devtools.timeline', 'blink.user_timing', 'v8.execute', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-v8.cpu_profiler', 'gpu']

/** The value at a share of the sorted list (nearest rank). @param {number[]} sorted @param {number} share */
export const percentileOf = (sorted, share) => (sorted.length === 0 ? 0 : (sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(share * sorted.length) - 1))] ?? 0))

/**
 * Whether a round counts: the load under the start and end limits, the integrated GPU (unless any is allowed), the page cross-origin isolated, every frame in the budget's deadline mode (the game's), no page error.
 * @param {{ loadStart: number, loadEnd: number, gpu: { renderer: string, tier: string }, isolated: boolean, errors: string[], frames?: Array<{ mode?: string }> }} round
 * @param {{ startLoad: number, endLoad: number, anyGpu: boolean }} limits
 * @returns {string[]} the reasons it does not count (empty: it counts)
 */
export const invalidReasonsOf = (round, limits) => {
  const reasons = []
  if (round.loadStart >= limits.startLoad) reasons.push(`carga ${round.loadStart.toFixed(1)} no início (>= ${limits.startLoad})`)
  if (round.loadEnd >= limits.endLoad) reasons.push(`carga ${round.loadEnd.toFixed(1)} no fim (>= ${limits.endLoad})`)
  if (isSoftwareRenderer(round.gpu.renderer)) reasons.push(`GPU de software (${round.gpu.renderer})`)
  else if (!limits.anyGpu && round.gpu.tier !== 'integrated') reasons.push(`GPU ${round.gpu.tier} (${round.gpu.renderer}): o piso é a integrada`)
  if (!round.isolated) reasons.push('página sem isolamento entre origens')
  if (round.errors.length > 0) reasons.push(`${round.errors.length} erro(s) na página`)
  const outOfDeadline = (round.frames ?? []).filter((frame) => frame.mode !== GAME_BUDGET_MODE).length
  if (outOfDeadline > 0) reasons.push(`${outOfDeadline} quadro(s) fora do modo ${GAME_BUDGET_MODE} do orçamento (o do jogo)`)
  return reasons
}

/**
 * @typedef {{ frame: number, t: number, ms: number, systems: Record<string, number>, queues: Record<string, number>, mode?: string, substeps: number, droppedSeconds: number, calls: number, triangles: number, particles: number, pieces: number, fragments: number, decals: number, bodies: number, activeBodies: number, zombies: number, alive: boolean, px: number, pz: number, actions: string[] }} StressFrame
 */

/**
 * The numbers of one round: frame times (p50, p99, worst, frames over 33 and 100 ms), each group's mean, p99 and its share of the worst frame, the queues, the peaks of the counts.
 * @param {StressFrame[]} frames @param {number} limitMs
 */
export const summaryOf = (frames, limitMs) => {
  const times = frames.map((frame) => frame.ms).sort((a, b) => a - b)
  const worst = frames.reduce((found, frame) => (frame.ms > (found?.ms ?? -1) ? frame : found), /** @type {StressFrame | undefined} */ (undefined))
  /** @type {Record<string, { mean: number, p99: number, max: number, atWorst: number }>} */
  const systems = {}
  for (const group of SYSTEM_GROUPS) {
    const spent = frames.map((frame) => frame.systems[group] ?? 0)
    const sorted = [...spent].sort((a, b) => a - b)
    systems[group] = { mean: spent.reduce((sum, value) => sum + value, 0) / Math.max(1, spent.length), p99: percentileOf(sorted, 0.99), max: sorted[sorted.length - 1] ?? 0, atWorst: worst?.systems[group] ?? 0 }
  }
  // the rest of the frame no system and no queue holds: the wait for the GPU and the display, the garbage collector, the browser's own work
  const restOf = (/** @type {StressFrame} */ frame) => Math.max(0, frame.ms - Object.values(frame.systems).reduce((sum, value) => sum + value, 0) - Object.values(frame.queues).reduce((sum, value) => sum + value, 0))
  const rest = frames.map(restOf)
  const sortedRest = [...rest].sort((a, b) => a - b)
  systems[OUTSIDE] = { mean: rest.reduce((sum, value) => sum + value, 0) / Math.max(1, rest.length), p99: percentileOf(sortedRest, 0.99), max: sortedRest[sortedRest.length - 1] ?? 0, atWorst: worst ? restOf(worst) : 0 }
  /** @type {Record<string, { total: number, max: number, atWorst: number }>} */
  const queues = {}
  for (const frame of frames) {
    for (const [id, spent] of Object.entries(frame.queues)) {
      const queue = (queues[id] ??= { total: 0, max: 0, atWorst: 0 })
      queue.total += spent
      queue.max = Math.max(queue.max, spent)
      if (frame === worst) queue.atWorst = spent
    }
  }
  const peak = (/** @type {(frame: StressFrame) => number} */ read) => frames.reduce((top, frame) => Math.max(top, read(frame)), 0)
  return {
    frames: frames.length,
    p50: percentileOf(times, 0.5),
    p99: percentileOf(times, 0.99),
    worst: worst?.ms ?? 0,
    worstFrame: worst ? { frame: worst.frame, t: worst.t, actionsNear: frames.filter((frame) => Math.abs(frame.t - worst.t) <= 0.5 && frame.actions.length > 0).flatMap((frame) => frame.actions) } : null,
    over33: frames.filter((frame) => frame.ms > limitMs).length,
    over100: frames.filter((frame) => frame.ms > LONG_FRAME_MS).length,
    droppedSeconds: frames.reduce((sum, frame) => sum + frame.droppedSeconds, 0),
    systems,
    queues,
    peaks: { calls: peak((frame) => frame.calls), triangles: peak((frame) => frame.triangles), particles: peak((frame) => frame.particles), pieces: peak((frame) => frame.pieces), fragments: peak((frame) => frame.fragments), decals: peak((frame) => frame.decals), bodies: peak((frame) => frame.bodies), activeBodies: peak((frame) => frame.activeBodies), zombies: peak((frame) => frame.zombies) },
    aliveAtEnd: frames[frames.length - 1]?.alive ?? false,
  }
}

/**
 * The slice of a Chrome trace around a long frame: the events from the frame's start (its mark minus its time, minus a margin) to just after the mark, with the metadata events.
 * @param {{ traceEvents: Array<{ name?: string, ph?: string, ts?: number }> }} trace @param {string} mark `stress-long:<frame>:<ms>` @param {number} marginMs
 * @returns {{ traceEvents: unknown[] } | null}
 */
export const traceSliceOf = (trace, mark, marginMs = 5) => {
  const marked = trace.traceEvents.find((event) => event.name === mark && typeof event.ts === 'number')
  if (!marked || marked.ts === undefined) return null
  const ms = Number(mark.split(':')[2] ?? 0)
  const from = marked.ts - (ms + marginMs) * 1000
  const to = marked.ts + marginMs * 1000
  return { traceEvents: trace.traceEvents.filter((event) => event.ph === 'M' || (typeof event.ts === 'number' && event.ts >= from && event.ts <= to)) }
}

/** A path that does not exist yet: `name`, else `name` with -2, -3... before its extension. @param {string} dir @param {string} name */
export const freshPathOf = (dir, name) => {
  const dot = name.lastIndexOf('.')
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  for (let index = 1; ; index++) {
    const path = join(dir, index === 1 ? name : `${stem}-${index}${ext}`)
    if (!existsSync(path)) return path
  }
}

/** The order the rounds open the pages in: alternating, round by round. @param {string[]} pages @param {number} rounds */
export const roundOrderOf = (pages, rounds) => Array.from({ length: rounds * pages.length }, (_, index) => ({ round: Math.floor(index / pages.length), page: pages[(index + Math.floor(index / pages.length)) % pages.length] ?? '' }))

const fmt = (/** @type {number} */ value) => value.toFixed(1)

/**
 * The summary of each phase of the case: the frames whose second of simulation falls in it.
 * @param {StressFrame[]} frames @param {Array<{ id: string, from: number, to: number }>} phases @param {number} limitMs
 */
export const phaseSummariesOf = (frames, phases, limitMs) => phases.map((phase) => ({ id: phase.id, from: phase.from, to: phase.to, ...summaryOf(frames.filter((frame) => frame.t > phase.from && frame.t <= phase.to), limitMs) }))

/** The groups that cost most in a summary, by their p99. @param {ReturnType<typeof summaryOf>} summary @param {number} count */
const topSystemsOf = (summary, count) =>
  Object.entries(summary.systems)
    .sort((a, b) => b[1].p99 - a[1].p99)
    .slice(0, count)
    .map(([id, system]) => `${id} ${fmt(system.p99)}`)
    .join(', ')

/** The table of the phases, markdown: where in the game the frame breaks. @param {ReturnType<typeof phaseSummariesOf>} phases */
export const phaseTableOf = (phases) =>
  ['| fase | quadros | p50 ms | p99 ms | pior ms | > 33 ms | > 100 ms | mais caros no p99 (ms) |', '|---|---:|---:|---:|---:|---:|---:|---|', ...phases.map((phase) => `| ${phase.id} | ${phase.frames} | ${fmt(phase.p50)} | ${fmt(phase.p99)} | ${fmt(phase.worst)} | ${phase.over33} | ${phase.over100} | ${topSystemsOf(phase, 3)} |`)].join('\n')

/** The table of a round, markdown. @param {ReturnType<typeof summaryOf>} summary */
export const tableOf = (summary) => {
  const lines = ['| sistema | média ms | p99 ms | pior ms | no pior quadro ms |', '|---|---:|---:|---:|---:|']
  for (const group of [...SYSTEM_GROUPS, OUTSIDE]) {
    const system = summary.systems[group]
    if (system) lines.push(`| ${group} | ${fmt(system.mean)} | ${fmt(system.p99)} | ${fmt(system.max)} | ${fmt(system.atWorst)} |`)
  }
  for (const [id, queue] of Object.entries(summary.queues).sort((a, b) => b[1].max - a[1].max)) lines.push(`| ${id} | ${fmt(queue.total / Math.max(1, summary.frames))} | - | ${fmt(queue.max)} | ${fmt(queue.atWorst)} |`)
  lines.push(`| **quadro inteiro** | p50 ${fmt(summary.p50)} | **${fmt(summary.p99)}** | **${fmt(summary.worst)}** | > 33 ms: ${summary.over33}, > 100 ms: ${summary.over100} |`)
  return lines.join('\n')
}

/** @typedef {{ id: string, settleSeconds: number, seconds: number, phases: Array<{ id: string, from: number, to: number }>, shots: Array<{ label: string, at: number }> }} StressPlanLike */
/** @typedef {{ frames: StressFrame[], systemTotals: Record<string, { ms: number, worst: number, group: string }>, longMarks: string[], pending: string[], revives: number }} StressResultLike */
/** @typedef {{ time: number, done: boolean, result(): StressResultLike, dispose(): void }} StressRunLike */
/** @typedef {{ __district?: { stressPlan?: StressPlanLike, startStress(): StressRunLike }, __districtError?: string, __stressRun?: StressRunLike }} StressWindow */
/** @typedef {{ type(): string, text(): string }} ConsoleLine */
/** @typedef {{ evaluate<T, A>(fn: (arg: A) => T, arg?: A): Promise<Awaited<T>>, goto: (url: string, options?: object) => Promise<unknown>, waitForFunction<A>(fn: (arg: A) => unknown, arg?: A, options?: object): Promise<unknown>, waitForTimeout: (ms: number) => Promise<void>, screenshot: (options?: { path?: string }) => Promise<Buffer>, on(event: 'console', handler: (line: ConsoleLine) => void): void, on(event: 'pageerror', handler: (error: Error) => void): void }} Page */
/** @typedef {{ newPage: () => Promise<Page>, close: () => Promise<void> }} Context */
/** @typedef {{ newContext: (options?: object) => Promise<Context>, startTracing: (page: Page, options: object) => Promise<void>, stopTracing: () => Promise<Buffer>, close: () => Promise<void> }} Browser */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DISTRICT = join(root, 'examples/reference-district')

function loadPlaywright() {
  const require = createRequire(join(root, 'tools/gpu/package.json'))
  const store = join(root, 'node_modules/.pnpm')
  const entry = existsSync(store) ? readdirSync(store).find((name) => name.startsWith('playwright-core@')) : undefined
  for (const id of ['playwright', 'playwright-core', ...(entry ? [join(store, entry, 'node_modules/playwright-core')] : [])]) {
    try {
      return /** @type {{ chromium: { launch: (options?: object) => Promise<Browser> } }} */ (require(id))
    } catch {
      /* the next one */
    }
  }
  return null
}

/** Serves a page's folder cross-origin isolated on a free port (tools/serve-room), never the 4280. @param {string} dir */
async function serve(dir) {
  const serveRoom = join(root, 'tools/serve-room/dist/index.js')
  if (!existsSync(serveRoom)) throw new Error('stress-scene: tools/serve-room is not built (pnpm --filter ./tools/serve-room run build)')
  const { createRoomServer } = /** @type {{ createRoomServer: (options: { root: string, isolation: string }) => import('node:http').Server }} */ (await import(pathToFileURL(serveRoom).href))
  const server = createRoomServer({ root: dir, isolation: 'require-corp' })
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)))
  const address = server.address()
  return { server, port: typeof address === 'object' && address ? address.port : 0 }
}

/** Opens the stress scene and waits for the district. @param {Browser} browser @param {string} url */
async function openScene(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  /** @type {string[]} */
  const errors = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  await page.goto(url, { timeout: 120000 })
  await page.waitForFunction(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__district || /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__districtError, null, { timeout: 600000, polling: 500 })
  const failure = await page.evaluate(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__districtError ?? null)
  if (failure) throw new Error(`stress-scene: the page did not come up: ${failure}`)
  return { context, page, errors }
}

/** The print pass: each of the case's prints at its second of simulation. @param {Page} page @param {string} dir */
async function takeShots(page, dir) {
  const plan = await page.evaluate(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__district?.stressPlan)
  if (!plan) throw new Error('stress-scene: the page has no stress plan (?cena=estresse)')
  await page.waitForTimeout(plan.settleSeconds * 1000)
  mkdirSync(dir, { recursive: true })
  /** @type {string[]} */
  const written = []
  const write = async (/** @type {string} */ name) => {
    const path = join(dir, `estresse-${name}.png`)
    await page.screenshot({ path })
    written.push(path)
  }
  await page.evaluate(() => void (/** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun = /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__district?.startStress()))
  for (const moment of [...plan.shots].sort((a, b) => a.at - b.at)) {
    await page.waitForFunction((/** @type {number} */ at) => (/** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun?.time ?? 0) >= at, moment.at, { timeout: 1800000, polling: 16 })
    await write(moment.label)
  }
  await page.waitForFunction(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun?.done, null, { timeout: 1800000, polling: 500 })
  await page.evaluate(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun?.dispose())
  return written
}

async function main() {
  const rounds = Number(process.env.STRESS_ROUNDS ?? 2)
  const cases = (process.env.STRESS_CASES ?? 'longo,curto').split(',').filter((id) => id === 'longo' || id === 'curto')
  const traced = new Set(process.env.STRESS_TRACE === '0' ? [] : (process.env.STRESS_TRACE ?? 'curto').split(','))
  const camera = process.env.STRESS_CAMERA === 'first' ? 'first' : 'third'
  const limitMs = Number(process.env.STRESS_LIMIT_MS ?? 33)
  const limits = { startLoad: Number(process.env.STRESS_START_LOAD ?? 3), endLoad: Number(process.env.STRESS_END_LOAD ?? 4), anyGpu: process.env.STRESS_ANY_GPU === '1' }
  const waitMs = Number(process.env.STRESS_WAIT_MIN ?? 0) * 60000
  const outDir = resolve(process.env.STRESS_OUT_DIR ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'adatechnology-game-kit', 'stress-scene', new Date().toISOString().replace(/[:.]/g, '-')))
  mkdirSync(outDir, { recursive: true })
  const ownPage = join(DISTRICT, 'dist/district.html')
  const pages = (process.env.STRESS_PAGES ? process.env.STRESS_PAGES.split(',') : [ownPage]).map((page) => resolve(page))
  if (pages.includes(ownPage) && process.env.STRESS_NO_BUILD !== '1') execFileSync('node', ['build.mjs'], { cwd: DISTRICT, stdio: 'inherit' })
  for (const page of pages) if (!existsSync(page)) throw new Error(`stress-scene: no page at ${page}`)
  const playwright = loadPlaywright()
  if (!playwright) {
    console.log('stress-scene: skipped (no playwright)')
    return 0
  }
  const browser = await playwright.chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
  const servers = new Map(await Promise.all([...new Set(pages.map((page) => dirname(page)))].map(async (dir) => /** @type {const} */ ([dir, await serve(dir)]))))
  const urlOf = (/** @type {string} */ page, /** @type {string} */ caseId) => `http://127.0.0.1:${servers.get(dirname(page))?.port}/${basename(page)}?cena=estresse&caso=${caseId}&camera=${camera}&avisos=0`
  /** @type {Array<{ case: string, page: string, round: number, file: string, valid: boolean, invalid: string[], summary: ReturnType<typeof summaryOf>, phases: ReturnType<typeof phaseSummariesOf> }>} */
  const results = []
  try {
    for (const caseId of process.env.STRESS_SHOTS === '1' ? cases : []) {
      const { context, page } = await openScene(browser, urlOf(pages[0] ?? ownPage, caseId))
      const written = await takeShots(page, resolve(process.env.STRESS_SHOTS_DIR ?? join(DISTRICT, 'shots')))
      console.log(`stress-scene: prints\n${written.map((path) => `  ${path}`).join('\n')}`)
      await context.close()
    }
    for (const { round, page: pageFile, caseId } of cases.flatMap((caseId) => roundOrderOf(pages, rounds).map((entry) => ({ ...entry, caseId })))) {
      const isTraced = traced.has(caseId)
      const quiet = await waitForQuietMachine({ label: 'stress-scene', maxMs: waitMs, quietLoad: limits.startLoad })
      const loadStart = loadavg()[0] ?? 0
      const { context, page, errors } = await openScene(browser, urlOf(pageFile, caseId))
      const gpu = await readGpuIdentity(page)
      const isolated = await page.evaluate(() => crossOriginIsolated)
      const plan = await page.evaluate(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__district?.stressPlan)
      await page.waitForTimeout((plan?.settleSeconds ?? 6) * 1000)
      if (isTraced) await browser.startTracing(page, { categories: TRACE_CATEGORIES })
      await page.evaluate(() => void (/** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun = /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__district?.startStress()))
      await page.waitForFunction(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun?.done, null, { timeout: 3600000, polling: 1000 })
      const result = await page.evaluate(() => {
        const run = /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun
        if (!run) throw new Error('stress-scene: the measure did not start')
        return run.result()
      })
      const trace = isTraced ? await browser.stopTracing() : null
      await page.evaluate(() => /** @type {StressWindow} */ (/** @type {unknown} */ (window)).__stressRun?.dispose())
      const loadEnd = loadavg()[0] ?? 0
      await context.close()
      const summary = summaryOf(result.frames, limitMs)
      const phases = phaseSummariesOf(result.frames, plan?.phases ?? [], limitMs)
      const invalid = invalidReasonsOf({ loadStart, loadEnd, gpu, isolated, errors, frames: result.frames }, limits)
      if (quiet.busy) invalid.push('máquina ocupada (a espera pela carga acabou)')
      const traces = []
      if (trace && result.longMarks.length > 0) {
        const parsed = JSON.parse(trace.toString('utf8'))
        const longest = [...result.longMarks].sort((a, b) => Number(b.split(':')[2]) - Number(a.split(':')[2])).slice(0, Number(process.env.STRESS_TRACE_MAX ?? 10))
        for (const mark of longest) {
          const slice = traceSliceOf(parsed, mark)
          if (!slice) continue
          const file = freshPathOf(outDir, `${caseId}-round-${round + 1}-frame-${mark.split(':')[1]}.trace.json`)
          writeFileSync(file, JSON.stringify(slice))
          traces.push(file)
        }
      }
      const file = freshPathOf(outDir, `${caseId}-round-${round + 1}-${basename(dirname(dirname(pageFile)))}.json`)
      writeFileSync(file, JSON.stringify({ date: new Date().toISOString(), case: caseId, page: pageFile, camera, round: round + 1, revives: result.revives, phases, valid: invalid.length === 0, invalid, loadStart, loadEnd, gpu, isolated, errors, limitMs, summary, systemTotals: result.systemTotals, pending: result.pending, traces, frames: result.frames }, null, 1))
      results.push({ case: caseId, page: pageFile, round: round + 1, file, valid: invalid.length === 0, invalid, summary, phases })
      console.log(`\nstress-scene: ${caseId} round ${round + 1} ${pageFile} (${gpu.renderer}) ${invalid.length === 0 ? 'VÁLIDA' : `INVÁLIDA: ${invalid.join('; ')}`}`)
      console.log(tableOf(summary))
      if (phases.length > 1) console.log(`\n${phaseTableOf(phases)}`)
      console.log(`peaks ${JSON.stringify(summary.peaks)}; vivo no fim: ${summary.aliveAtEnd}; o corpo caiu e levantou ${result.revives} vez(es); ${traces.length} trace(s) de quadro > ${LONG_FRAME_MS} ms; ${file}`)
    }
  } finally {
    await browser.close()
    for (const { server } of servers.values()) server.close()
  }
  const valid = results.filter((round) => round.valid)
  const failing = valid.filter((round) => round.summary.worst > limitMs || round.summary.p99 > limitMs)
  const verdict = valid.length === 0 ? 'SEM VEREDITO: nenhuma rodada válida' : failing.length > 0 ? `REPROVA: ${failing.length} de ${valid.length} rodada(s) válida(s) acima de ${limitMs} ms (pior quadro ou p99)` : `PASSA: ${valid.length} rodada(s) válida(s) com pior quadro e p99 <= ${limitMs} ms`
  writeFileSync(freshPathOf(outDir, 'summary.json'), JSON.stringify({ date: new Date().toISOString(), limitMs, verdict, rounds: results }, null, 1))
  console.log(`\nstress-scene: ${verdict}\nstress-scene: relatórios em ${outDir}`)
  return failing.length > 0 ? 1 : 0
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  if (lockDecision({ env: process.env, hasFlock: flockExists() }) === 'reexec') process.exit(rerunUnderLock(fileURLToPath(import.meta.url), process.argv.slice(2)))
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(error)
      process.exit(1)
    },
  )
}
