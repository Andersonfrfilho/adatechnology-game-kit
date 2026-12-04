// The frames of the room's opening: loads dist/test-room.html (every area) and times each frame the page draws, by phase: `loading` (the areas
// open behind the loading screen), `warmup` ("Preparando a imagem": the programs link and the scene is drawn once) and `open` (the room is up,
// OPEN_SECONDS after it, default 20). The whole opening takes about a minute here: a fixed window from the start sees only the loading screen.
//   node opening-frames.mjs                         one round on the page of dist/
//   OPENING_PAGE=/path/test-room.html node ...      another build of the page (main x branch)
//   OPENING_ROUNDS=3  OPENING_OUT=/path/opening.json  OPENING_CHROME=/usr/bin/google-chrome-stable
// Real GPU only (a software GL frame is slow by itself): it takes the machine-wide measure lock and waits for a quiet machine, like perf.mjs. Out of the CI (CLAUDE.md §9).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { flockExists, lockDecision, rerunUnderLock, waitForQuietMachine } from '../../tools/gpu/measure-lock.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const SLOW_FRAME_MS = 100
const OPEN_SECONDS = Number(process.env.OPENING_SECONDS ?? 20)
const ROUNDS = Number(process.env.OPENING_ROUNDS ?? 1)
const page = process.env.OPENING_PAGE ?? join(here, 'dist/test-room.html')
const out = process.env.OPENING_OUT ?? join(here, 'dist/opening-frames.json')

if (lockDecision({ env: process.env, hasFlock: flockExists() }) === 'reexec') process.exit(rerunUnderLock(fileURLToPath(import.meta.url), process.argv.slice(2)))
if (!existsSync(page)) throw new Error(`the page does not exist: ${page} (run node build.mjs)`)
await waitForQuietMachine({ label: 'opening-frames' })

/** @typedef {'loading' | 'warmup' | 'open'} OpeningPhase */
/** @typedef {{ at: number, gap: number, phase: OpeningPhase }} OpeningFrame */
const OPENING_PHASES = /** @type {const} */ (['loading', 'warmup', 'open'])
const OPEN_TIMEOUT_MS = 300000

/** The recorder installed before the page's own scripts: a frame is the gap between two animation frames. */
const installRecorder = () => {
  /** @type {OpeningFrame[]} */
  const frames = []
  const started = performance.now()
  let last = started
  // the boot script shows "Preparando a imagem…" (en: "Preparing the picture…") while the room warms up, and publishes __testRoom when it is up
  const phaseOf = () => {
    if (/** @type {any} */ (window).__testRoom) return 'open'
    const step = document.querySelector('.tr-loading-step')?.textContent ?? ''
    return /^(Preparando|Preparing)/.test(step) ? 'warmup' : 'loading'
  }
  const tick = (/** @type {number} */ now) => {
    frames.push({ at: now - started, gap: now - last, phase: phaseOf() })
    last = now
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  Object.assign(window, { __openingFrames: frames })
}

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
const { chromium } = loadPlaywright()
const browser = await chromium.launch({
  args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'],
  ...(process.env.OPENING_CHROME ? { executablePath: process.env.OPENING_CHROME } : {}),
})
const rounds = []
try {
  for (let round = 1; round <= ROUNDS; round++) {
    const tab = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    await tab.addInitScript(installRecorder)
    await tab.goto(pathToFileURL(page).href, { timeout: 180000 })
    await tab.waitForFunction(() => Boolean(/** @type {any} */ (window).__testRoom), undefined, { timeout: OPEN_TIMEOUT_MS, polling: 500 })
    await tab.waitForTimeout(OPEN_SECONDS * 1000)
    const frames = /** @type {OpeningFrame[]} */ (await tab.evaluate(() => /** @type {OpeningFrame[]} */ (/** @type {any} */ (window).__openingFrames)))
    await tab.close()
    const phases = Object.fromEntries(OPENING_PHASES.map((phase) => {
      const inPhase = frames.filter((frame) => frame.phase === phase)
      const slow = inPhase.filter((frame) => frame.gap > SLOW_FRAME_MS)
      return [phase, {
        frames: inPhase.length, over100: slow.length, slowMs: Math.round(slow.reduce((sum, frame) => sum + frame.gap, 0)),
        maxMs: Math.round(Math.max(0, ...inPhase.map((frame) => frame.gap))), slow: slow.map((frame) => [Math.round(frame.at), Math.round(frame.gap)]),
      }]
    }))
    const result = { round, openedAtMs: Math.round(frames.find((frame) => frame.phase === 'open')?.at ?? 0), phases }
    console.log(`round ${round}: open at ${(result.openedAtMs / 1000).toFixed(1)} s; ${OPENING_PHASES.map((phase) => `${phase} ${phases[phase].over100} over ${SLOW_FRAME_MS} ms (${phases[phase].slowMs} ms), longest ${phases[phase].maxMs} ms`).join('; ')}`)
    rounds.push(result)
  }
} finally {
  await browser.close()
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify({ page, openSeconds: OPEN_SECONDS, rounds }, null, 2)}\n`)
console.log(`${out}`)
