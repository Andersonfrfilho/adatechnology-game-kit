// @ts-check
// Garbage per frame in the real test room (CLAUDE.md §15: no allocation per frame): how many bytes a frame allocates, how often V8 collects and how long the
// collections stop the page, and which lines of the kit allocate, for a few heavy scenes. GPU and browser: never in CI nor in the pre-push (CLAUDE.md §9).
//   pnpm check:gc                         builds the profile page (ROOM_PROFILE=1: readable names, source map to src) and measures every scenario once
//   ROOM_GC_URL=http://localhost:4280/test-room.html pnpm check:gc   measures the page the 4280 serves (no source map: sites by function name)
//   ROOM_GC_SCENARIOS=m32_wall,fire  ROOM_GC_ROUNDS=3  ROOM_GC_SECONDS=8  ROOM_GC_OUT=<dir>  ROOM_GC_HEADED=1  --no-build
// Per scenario it writes NDJSON lines (`scenario`, `second`, `gc`, `site`) and a print of the scene with its numbers into ROOM_GC_OUT
// (default ~/Documents/personal/adatechnology-game-kit-shots/gc/<stamp>/). Exit 1 when a scenario's median allocation per frame passes its budget
// (`room-gc-budget.json`): bytes, which a loaded machine does not change, so the budget holds under load, unlike the frame times.
// How it measures: the room reads the heap at every system's start and end (`preciseHeapReader` of game-runtime, alive because Chrome runs with
// --enable-precise-memory-info) and logs KB per frame and per system on its perf channel; a CDP trace gives each collection on the page's main thread
// (MinorGC/MajorGC: count and pause); the sampling heap profiler, keeping the objects collections already freed, gives the allocating lines.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire, SourceMap } from 'node:module'
import { homedir, loadavg } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { flockExists, lockDecision, rerunUnderLock, waitForQuietMachine } from './measure-lock.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const here = dirname(fileURLToPath(import.meta.url))
const REAL_GL = ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox']
const MEMORY_FLAGS = ['--enable-precise-memory-info']
const SAMPLING_INTERVAL = 8192
const TOP_SITES = 25
const VIEW = { width: 1600, height: 900 }

/** The scenes: where the camera looks and what is set off. Ids of the arsenal (packages/game-weapons/src/data/explosives.json): the M32 fires `m79_40mm`. */
export const SCENARIOS = /** @type {const} */ ({
  quiet: { look: [[0, 1.7, 5], [0, 1, -11]], blasts: [] },
  m32_wall: { look: [[0, 1.7, -3], [0, 1.2, -11]], blasts: [['m79_40mm', [0, 1.2, -10.75]]] },
  shelf_table: { look: [[0, 2.4, 6], [0, 0.6, 0]], blasts: [['m67', [3.5, 1.0, 0.7]], ['m67', [-3.5, 1.0, 0.7]]] },
  fire: { look: [[1.2, 1.8, 3.5], [3.5, 0.7, 0]], blasts: [['molotov', [3.5, 0.85, 0]]] },
})

/** @typedef {keyof typeof SCENARIOS} ScenarioId */
/** @typedef {{ name: string, ph: string, dur?: number, ts: number, pid: number, tid: number, args?: { name?: string } }} TraceEvent */
/** @typedef {{ functionName: string, scriptId: string, url: string, lineNumber: number, columnNumber: number }} CallFrame */
/** @typedef {{ callFrame: CallFrame, selfSize: number, children: ProfileNode[] }} ProfileNode */
/** @typedef {{ send(method: string, params?: object): Promise<any>, on(event: string, fn: (data: any) => void): void }} Cdp */
/** @typedef {{ allocKBAvg?: number, allocKBP95?: number, allocFrames?: number }} Second */

/** The main thread's collections in a trace: count, pause total and the longest, by kind. @param {TraceEvent[]} events */
export function gcPausesOf(events) {
  const main = events.find((event) => event.ph === 'M' && event.name === 'thread_name' && event.args?.name === 'CrRendererMain')
  const isMain = (/** @type {TraceEvent} */ event) => !main || (event.pid === main.pid && event.tid === main.tid)
  /** @type {Record<'minor' | 'major', { count: number, totalMs: number, maxMs: number }>} */
  const kinds = { minor: { count: 0, totalMs: 0, maxMs: 0 }, major: { count: 0, totalMs: 0, maxMs: 0 } }
  for (const event of events) {
    const kind = event.name === 'MinorGC' ? 'minor' : event.name === 'MajorGC' ? 'major' : undefined
    if (!kind || event.ph !== 'X' || !isMain(event)) continue
    const ms = (event.dur ?? 0) / 1000
    kinds[kind].count++
    kinds[kind].totalMs += ms
    kinds[kind].maxMs = Math.max(kinds[kind].maxMs, ms)
  }
  return kinds
}

/**
 * The bytes of a sampling heap profile by allocating line: each sample goes to its nearest frame in a script of the page (a builtin like `map` is charged to the
 * line that called it). `place` turns a frame into a site name (the source map's file:line when there is one).
 * @param {ProfileNode} head @param {(frame: CallFrame) => string | undefined} place
 */
export function sitesOf(head, place) {
  /** @type {Map<string, number>} */
  const bytes = new Map()
  let total = 0
  /** @param {ProfileNode} node @param {string | undefined} site @param {string | undefined} kit the nearest frame in the kit's own code (`packages/`) */
  const walk = (node, site, kit) => {
    const at = node.callFrame.lineNumber >= 0 && node.callFrame.scriptId !== '0' ? place(node.callFrame) ?? site : site
    const ownKit = at?.startsWith('packages/') ? at : kit
    if (node.selfSize > 0) {
      total += node.selfSize
      // a site in a library (three.js, Jolt's glue) is named with the kit's line that called into it: that line is what a fix changes
      const named = at ?? `(native) ${node.callFrame.functionName || '(anonymous)'}`
      const key = named.startsWith('packages/') || !ownKit ? named : `${named} <= ${ownKit}`
      bytes.set(key, (bytes.get(key) ?? 0) + node.selfSize)
    }
    for (const child of node.children) walk(child, at, ownKit)
  }
  walk(head, undefined, undefined)
  return { total, sites: [...bytes].sort((a, b) => b[1] - a[1]).map(([site, size]) => ({ site, bytes: size, share: size / Math.max(1, total) })) }
}

/** p-th quantile of a list (nearest rank). @param {number[]} values @param {number} p */
export const percentileOf = (values, p) => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0
}

/** Runs in the page: the frame clock starts and the scene's blasts go off. @param {{ look: readonly (readonly number[])[], blasts: readonly (readonly [string, readonly number[]])[] }} scene */
function fire(scene) {
  const win = /** @type {any} */ (window)
  const room = win.__testRoom
  /** @type {number[]} */
  const intervals = []
  let last = performance.now()
  const tick = () => {
    const now = performance.now()
    intervals.push(now - last)
    last = now
    if (!win.__gcStop) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  win.__gcFrames = intervals
  win.__gcSeq = room.log.entries().at(-1)?.seq ?? 0
  for (const [explosive, point] of scene.blasts) if (!room.blastAt(explosive, point)) throw new Error(`blastAt ${explosive} did nothing`)
}

/** Runs in the page: the frame intervals and the room's perf lines since the blasts. */
function collect() {
  const win = /** @type {any} */ (window)
  win.__gcStop = true
  const seq = win.__gcSeq
  const seconds = win.__testRoom.log.entries({ channel: 'perf', type: 'perf_second' }).filter((/** @type {{ seq: number }} */ entry) => entry.seq > seq).map((/** @type {{ data: object }} */ entry) => entry.data)
  return { intervals: /** @type {number[]} */ (win.__gcFrames), seconds: /** @type {Second[]} */ (seconds) }
}

/** Runs in the page: a box over the scene with the scenario's numbers, for the print. @param {string} text */
function label(text) {
  const box = document.createElement('pre')
  box.textContent = text
  box.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:99999;margin:0;padding:10px 14px;background:rgba(0,0,0,.78);color:#fff;font:14px/1.35 monospace;border-radius:6px'
  document.body.appendChild(box)
}

/** The source map of a script of the page (the profile build inlines one), or undefined. @param {Cdp} cdp @param {string} scriptId */
const sourceMapOf = async (cdp, scriptId) => {
  const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId })
  const match = /\/\/# sourceMappingURL=data:application\/json;base64,([A-Za-z0-9+/=]+)\s*$/.exec(scriptSource)
  return match?.[1] ? new SourceMap(JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'))) : undefined
}

/** Turns a frame into `packages/<pkg>/src/<file>.ts:<line> <function>` through its script's map, or the function and the bundle line without one. */
const placerOf = async (/** @type {Cdp} */ cdp, /** @type {ProfileNode} */ head, /** @type {Map<string, { line: number, column: number }>} */ starts) => {
  /** @type {Set<string>} */
  const scripts = new Set()
  const gather = (/** @type {ProfileNode} */ node) => {
    if (node.callFrame.lineNumber >= 0 && node.callFrame.scriptId !== '0') scripts.add(node.callFrame.scriptId)
    node.children.forEach(gather)
  }
  gather(head)
  /** @type {Map<string, SourceMap | undefined>} */
  const maps = new Map()
  for (const id of scripts) maps.set(id, await sourceMapOf(cdp, id).catch(() => undefined))
  return (/** @type {CallFrame} */ frame) => {
    // a script inline in the HTML counts its lines from the document's top: the map counts from the script's
    const start = starts.get(frame.scriptId) ?? { line: 0, column: 0 }
    const line = frame.lineNumber - start.line
    const column = line === 0 ? frame.columnNumber - start.column : frame.columnNumber
    const entry = /** @type {{ originalSource?: string, originalLine?: number } | undefined} */ (maps.get(frame.scriptId)?.findEntry(line, column))
    const source = entry?.originalSource
    if (!source || entry?.originalLine === undefined) return `${frame.functionName || '(anonymous)'} (bundle:${frame.lineNumber + 1})`
    const file = source.includes('node_modules/') ? source.replace(/^.*node_modules\/(\.pnpm\/[^/]+\/node_modules\/)?/, '') : source.replace(/^.*?(packages|examples)\//, '$1/')
    return `${file}:${entry.originalLine + 1} ${frame.functionName}`
  }
}

/** The scenario's numbers from what the page, the trace and the profile said. */
const summaryOf = (/** @type {{ id: ScenarioId, round: number, elapsed: number, intervals: number[], seconds: Second[], gc: ReturnType<typeof gcPausesOf>, sampledBytes: number, isPrecise: boolean, errors: string[] }} */ run) => {
  const alloc = run.seconds.filter((second) => typeof second.allocKBAvg === 'number')
  const frames = alloc.reduce((sum, second) => sum + (second.allocFrames ?? 0), 0)
  const allocKB = frames ? alloc.reduce((sum, second) => sum + (second.allocKBAvg ?? 0) * (second.allocFrames ?? 0), 0) / frames : undefined
  const frameIntervals = run.intervals.slice(1)
  const round1 = (/** @type {number} */ value) => Math.round(value * 10) / 10
  const round2 = (/** @type {number} */ value) => Math.round(value * 100) / 100
  return {
    type: 'scenario', scenario: run.id, round: run.round, seconds: round1(run.elapsed), frames: frameIntervals.length, load: round1(loadavg()[0] ?? 0), isPrecise: run.isPrecise,
    allocKBPerFrame: allocKB === undefined ? null : round1(allocKB),
    allocKBP95: alloc.length ? percentileOf(alloc.map((second) => second.allocKBP95 ?? 0), 0.5) : null,
    sampledMBPerSecond: round1(run.sampledBytes / 1048576 / run.elapsed),
    minorGCPerSecond: round1(run.gc.minor.count / run.elapsed), majorGCPerSecond: round2(run.gc.major.count / run.elapsed),
    gcPauseMsPerSecond: round2((run.gc.minor.totalMs + run.gc.major.totalMs) / run.elapsed), gcMaxPauseMs: round1(Math.max(run.gc.minor.maxMs, run.gc.major.maxMs)),
    frameP95Ms: round1(percentileOf(frameIntervals, 0.95)), frameP99Ms: round1(percentileOf(frameIntervals, 0.99)),
    errors: run.errors,
  }
}

/** The print's caption. @param {ReturnType<typeof summaryOf>} summary */
const captionOf = (summary) => [
  `${summary.scenario}  (${summary.frames} quadros em ${summary.seconds} s, carga ${summary.load})`,
  `alocação ${summary.allocKBPerFrame ?? '?'} KB/quadro (p95 ${summary.allocKBP95 ?? '?'}), amostrado ${summary.sampledMBPerSecond} MB/s`,
  `GC menor ${summary.minorGCPerSecond}/s, maior ${summary.majorGCPerSecond}/s, pausa ${summary.gcPauseMsPerSecond} ms/s (máx ${summary.gcMaxPauseMs} ms)`,
  `quadro p95 ${summary.frameP95Ms} ms, p99 ${summary.frameP99Ms} ms`,
].join('\n')

/** One scenario in a fresh page: wait for the room, settle, then trace, sample and set the scene off. */
const measure = async (/** @type {{ browser: any, url: string, id: ScenarioId, seconds: number, outDir: string, round: number }} */ job) => {
  const scene = SCENARIOS[job.id]
  const page = await job.browser.newPage({ viewport: VIEW, deviceScaleFactor: 1 })
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (/** @type {Error} */ error) => errors.push(error.message))
  try {
    await page.goto(job.url, { timeout: 180000 })
    await page.waitForFunction(() => /** @type {any} */ (window).__bootReport !== undefined && /** @type {any} */ (window).__testRoom, null, { timeout: 600000 })
    await page.evaluate((/** @type {readonly (readonly number[])[]} */ look) => /** @type {any} */ (window).__testRoom.look(look[0], look[1]), scene.look)
    await page.waitForTimeout(4000)
    const cdp = /** @type {Cdp} */ (await page.context().newCDPSession(page))
    /** @type {TraceEvent[]} */
    const events = []
    cdp.on('Tracing.dataCollected', (data) => events.push(...data.value))
    const traced = new Promise((done) => cdp.on('Tracing.tracingComplete', done))
    await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.gc'] }, transferMode: 'ReportEvents' })
    await cdp.send('HeapProfiler.enable')
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: SAMPLING_INTERVAL, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
    const startedAt = Date.now()
    await page.evaluate(fire, scene)
    await page.waitForTimeout(job.seconds * 1000)
    const { intervals, seconds } = /** @type {{ intervals: number[], seconds: Second[] }} */ (await page.evaluate(collect))
    const elapsed = (Date.now() - startedAt) / 1000
    const { profile } = await cdp.send('HeapProfiler.stopSampling')
    await cdp.send('Tracing.end')
    await traced
    /** @type {Map<string, { line: number, column: number }>} */
    const starts = new Map()
    cdp.on('Debugger.scriptParsed', (script) => starts.set(script.scriptId, { line: script.startLine, column: script.startColumn }))
    await cdp.send('Debugger.enable')
    const { total, sites } = sitesOf(profile.head, await placerOf(cdp, profile.head, starts))
    const gc = gcPausesOf(events)
    const isPrecise = seconds.some((second) => typeof second.allocKBAvg === 'number')
    const summary = summaryOf({ id: job.id, round: job.round, elapsed, intervals, seconds, gc, sampledBytes: total, isPrecise, errors })
    const text = captionOf(summary)
    // the key legend opens over the scene on load: F1 closes it for the print
    await page.keyboard.press('F1')
    await page.evaluate(label, text)
    await page.screenshot({ path: join(job.outDir, `${job.id}-r${job.round}.png`) })
    const tag = { scenario: job.id, round: job.round }
    const lines = [summary, ...seconds.map((second) => ({ type: 'second', ...tag, ...second })), { type: 'gc', ...tag, ...gc },
      ...sites.slice(0, TOP_SITES).map((site) => ({ type: 'site', ...tag, ...site, share: Math.round(site.share * 1000) / 10 }))]
    return { summary, lines, text }
  } finally {
    await page.close()
  }
}

/** The budgets: KB per frame by scenario (median of the rounds). @returns {Record<string, number>} */
const budgets = () => JSON.parse(readFileSync(join(here, 'room-gc-budget.json'), 'utf8')).allocKBPerFrame

async function main() {
  if (lockDecision({ env: process.env, hasFlock: flockExists() }) === 'reexec') process.exit(rerunUnderLock(fileURLToPath(import.meta.url), process.argv.slice(2)))
  const isBuilding = !process.argv.includes('--no-build') && !process.env.ROOM_GC_URL
  if (isBuilding) execFileSync(process.execPath, [join(root, 'examples/test-room/build.mjs')], { stdio: 'inherit', env: { ...process.env, ROOM_PROFILE: '1' } })
  const pageFile = join(root, 'examples/test-room/dist/test-room.html')
  if (!process.env.ROOM_GC_URL && !existsSync(pageFile)) throw new Error(`room-gc: ${pageFile} is missing: run without --no-build`)
  const url = process.env.ROOM_GC_URL ?? pathToFileURL(pageFile).href
  const ids = /** @type {ScenarioId[]} */ ((process.env.ROOM_GC_SCENARIOS ?? Object.keys(SCENARIOS).join(',')).split(',').filter((id) => id in SCENARIOS))
  const rounds = Number(process.env.ROOM_GC_ROUNDS ?? 1)
  const seconds = Number(process.env.ROOM_GC_SECONDS ?? 8)
  const outDir = process.env.ROOM_GC_OUT ?? join(homedir(), 'Documents/personal/adatechnology-game-kit-shots/gc', new Date().toISOString().replace(/[:.]/g, '-'))
  mkdirSync(outDir, { recursive: true })
  await waitForQuietMachine({ label: 'room-gc', maxMs: Number(process.env.ROOM_GC_WAIT_MS ?? 120000) })
  const { chromium } = createRequire(import.meta.url)('playwright-core')
  const headed = process.env.ROOM_GC_HEADED === '1'
  const browser = await chromium.launch({ args: [...REAL_GL, ...MEMORY_FLAGS, ...(headed ? ['--ozone-platform=x11'] : [])], headless: !headed, ...(process.env.ROOM_GC_CHROME ? { executablePath: process.env.ROOM_GC_CHROME } : {}) })
  const ndjson = join(outDir, 'room-gc.ndjson')
  /** @type {string[]} */
  const out = []
  /** @type {Record<string, number[]>} */
  const perScenario = {}
  try {
    for (let round = 1; round <= rounds; round++) for (const id of ids) {
      const { summary, lines, text } = await measure({ browser, url, id, seconds, outDir, round })
      out.push(...lines.map((line) => JSON.stringify(line)))
      writeFileSync(ndjson, `${out.join('\n')}\n`)
      console.log(`${text}\n`)
      if (summary.allocKBPerFrame !== null) (perScenario[id] ??= []).push(summary.allocKBPerFrame)
      for (const line of lines.filter((entry) => entry.type === 'site').slice(0, 10)) console.log(`  ${JSON.stringify(line)}`)
    }
  } finally {
    await browser.close()
  }
  console.log(`room-gc: NDJSON ${ndjson}, prints in ${outDir}`)
  const limits = budgets()
  if (Object.keys(perScenario).length === 0) console.warn('room-gc: no allocation was read (Chrome without --enable-precise-memory-info?): no budget checked')
  const over = Object.entries(perScenario).filter(([id, values]) => percentileOf(values, 0.5) > (limits[id] ?? Infinity))
  for (const [id, values] of over) console.error(`room-gc: ${id} allocates ${percentileOf(values, 0.5)} KB per frame, over its budget of ${limits[id]} KB (tools/gpu/room-gc-budget.json)`)
  process.exitCode = over.length ? 1 : 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
