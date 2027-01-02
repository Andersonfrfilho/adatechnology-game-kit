// The cold opening of the mannequin area's play mode, measured in the browser with the page's workers: the time from the press of "play" to the first playable frame (the
// bodies laid, the player in its body), to everything ready (`play.ready()`: every staging and ground clip asked at the opening back), and the worst gap between frames and
// the long tasks over the whole load. The worker coordinator's counters say what ran in a worker and what on the main thread (fallbacks).
// Writes ABERTURA_OUT (default examples/characters-test-area/shots/abertura/abertura.json). Run: node build.mjs && node abertura.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const outFile = process.env.ABERTURA_OUT ?? join(here, 'shots/abertura/abertura.json')
if (!existsSync(page)) {
  console.log('abertura: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(dirname(outFile), { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('abertura: playwright not found: skipped')
  process.exit(0)
}

const loading = Date.now()
const opened = await openRoomPage({ chromium, pageFile: page, query: `?area=mannequin_area${process.env.ABERTURA_QUERY ?? ''}` })
const areaOpenMs = Date.now() - loading
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)

try {
  // the frame gaps and the long tasks from here on, and the marks of the opening (all on the page's own clock)
  await run(() => {
    const w = /** @type {any} */ (window)
    /** @type {{ last: number, worst: number, worstPlayable: number, frames: number, long: number[], gaps: number[], recording?: boolean, pressed?: boolean, since?: number, playableAt?: number, worstAfter?: number, after?: number, afterOver33?: number }} */
    const state = { last: performance.now(), worst: 0, worstPlayable: 0, frames: 0, long: [], gaps: [] }
    w.__abertura = state
    const tick = () => {
      const now = performance.now()
      const gap = now - state.last
      state.worst = Math.max(state.worst, gap)
      if (state.recording) state.gaps.push(gap)
      if (state.recording && state.playableAt !== undefined) {
        state.worstAfter = Math.max(state.worstAfter ?? 0, gap)
        state.after = (state.after ?? 0) + 1
        if (gap > 33.4) state.afterOver33 = (state.afterOver33 ?? 0) + 1
      }
      state.last = now
      state.frames++
      // the first frame drawn with the mode playable: the player in its body and every body laid (the status leaves "montando")
      const play = w.__mannequin?.play
      if (state.pressed && state.playableAt === undefined && play?.active && !String(play.status).includes('montando')) {
        state.playableAt = now
        state.worstPlayable = state.worst
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    try {
      new PerformanceObserver((list) => list.getEntries().forEach((entry) => entry.startTime >= (state.since ?? 0) && state.long.push(entry.duration))).observe({ type: 'longtask', buffered: false })
    } catch {}
  })
  await tab.waitForTimeout(1500)
  const result = await run(async () => {
    const w = /** @type {any} */ (window)
    const state = w.__abertura
    state.worst = 0
    state.long = []
    state.recording = true
    state.since = performance.now()
    const stats0 = w.__kitWorkers?.stats?.() ?? null
    const pressed = performance.now()
    state.pressed = true
    w.__testRoom.bench('mannequin_area').act('play')
    const enterMs = performance.now() - pressed
    const play = w.__mannequin.play
    await play.ready()
    const readyAt = performance.now()
    // one more frame after ready
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
    state.recording = false
    const stats1 = w.__kitWorkers?.stats?.() ?? null
    const kinds = (stats1?.kinds ?? []).filter((/** @type {any} */ k) => k.id.startsWith('characters.')).map((/** @type {any} */ k) => {
      const before = (stats0?.kinds ?? []).find((/** @type {any} */ b) => b.id === k.id) ?? {}
      /** @param {string} f */
      const d = (f) => Math.round((k[f] ?? 0) - (before[f] ?? 0))
      return { id: k.id, submitted: d('submitted'), answered: d('answered'), fallback: d('fallback'), workerMs: d('workerMs'), mainMs: d('mainMs'), queueMs: d('queueMs') }
    })
    // the frames once everything is in, for the same span of play: what the load is compared with (software GL draws slowly on its own)
    const after = { worstGapMs: Math.round(state.worstAfter ?? 0), frames: state.after ?? 0, over33ms: state.afterOver33 ?? 0 }
    const loadGaps = state.gaps.slice()
    const loadLong = state.long.slice()
    state.gaps = []
    state.recording = true
    await new Promise((resolve) => setTimeout(resolve, 5000))
    state.recording = false
    const steady = state.gaps.slice().sort((/** @type {number} */ a, /** @type {number} */ b) => a - b)
    state.gaps = loadGaps
    state.long = loadLong
    const gaps = state.gaps.slice().sort((/** @type {number} */ a, /** @type {number} */ b) => a - b)
    const over33 = gaps.filter((/** @type {number} */ g) => g > 33.4).length
    return {
      enterMs: Math.round(enterMs),
      firstPlayableMs: state.playableAt === undefined ? null : Math.round(state.playableAt - pressed),
      worstGapToPlayableMs: Math.round(state.worstPlayable),
      readyMs: Math.round(readyAt - pressed),
      playableToReady: after,
      worstGapMs: Math.round(state.worst),
      p99GapMs: Math.round(gaps[Math.floor(gaps.length * 0.99)] ?? 0),
      frames: gaps.length,
      framesOver33ms: over33,
      longTasks: state.long.length,
      longestTaskMs: Math.round(Math.max(0, ...state.long)),
      longTasksSumMs: Math.round(state.long.reduce((/** @type {number} */ s, /** @type {number} */ x) => s + x, 0)),
      steadyFps: Math.round((steady.length / 5) * 10) / 10,
      steadyWorstGapMs: Math.round(steady[steady.length - 1] ?? 0),
      steadyP99GapMs: Math.round(steady[Math.floor(steady.length * 0.99)] ?? 0),
      loadFps: Math.round((gaps.length / ((readyAt - pressed) / 1000)) * 10) / 10,
      workers: stats1?.workers ?? 0,
      kinds,
      status: play.status,
    }
  })
  const report = { at: new Date().toISOString(), query: process.env.ABERTURA_QUERY ?? '', areaOpenMs, ...result, errors: opened.errors.slice(0, 10) }
  writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`abertura: playable ${report.firstPlayableMs} ms, ready ${report.readyMs} ms, worst frame ${report.worstGapMs} ms (${outFile})`)
} finally {
  await opened.browser.close()
}
