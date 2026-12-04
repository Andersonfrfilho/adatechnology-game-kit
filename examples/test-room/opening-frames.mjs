// The frames of the room's opening: loads dist/test-room.html (every area) and times each frame the page draws for the first OPEN_SECONDS (default 20)
// from the moment the page starts, the way the owner's log (spec 024, P1) shows them. Frames over 100 ms and the longest one go in the table.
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

/** @typedef {{ at: number, gap: number }} OpeningFrame */

/** The recorder installed before the page's own scripts: a frame is the gap between two animation frames. */
const installRecorder = () => {
  /** @type {OpeningFrame[]} */
  const frames = []
  const started = performance.now()
  let last = started
  const tick = (/** @type {number} */ now) => {
    frames.push({ at: now - started, gap: now - last })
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
    await tab.waitForTimeout(OPEN_SECONDS * 1000)
    const frames = /** @type {OpeningFrame[]} */ (await tab.evaluate((seconds) => /** @type {OpeningFrame[]} */ (/** @type {any} */ (window).__openingFrames).filter((frame) => frame.at <= seconds * 1000), OPEN_SECONDS))
    await tab.close()
    const slow = frames.filter((frame) => frame.gap > SLOW_FRAME_MS)
    const result = { round, frames: frames.length, over100: slow.length, maxMs: Math.round(Math.max(0, ...frames.map((frame) => frame.gap))), slow: slow.map((frame) => [Math.round(frame.at), Math.round(frame.gap)]) }
    rounds.push(result)
    console.log(`round ${round}: ${result.frames} frames, ${result.over100} over ${SLOW_FRAME_MS} ms, longest ${result.maxMs} ms`)
  }
} finally {
  await browser.close()
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify({ page, openSeconds: OPEN_SECONDS, rounds }, null, 2)}\n`)
console.log(`${out}`)
