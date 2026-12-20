// The interactions between two mannequins of the characters area (category "interactions" of the mannequin area): for each interaction and two pairs of bodies (two adults; an
// adult and the child), one moment of the interaction seen from the side, in third person over body A's shoulder and in first person from body A's eyes (CLAUDE.md §5), on the
// room page with the network blocked. 1600 x 900 each. Prints go to examples/characters-test-area/shots/interactions/ (or INTERACTIONS_OUT).
// Run: node build.mjs && node interactions.mjs (test.mjs runs it at the end unless SKIP_INTERACTIONS=1).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.INTERACTIONS_OUT ?? join(here, 'shots/interactions')
if (!existsSync(page)) {
  console.log('interactions: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('interactions: playwright not found: skipped')
  process.exit(0)
}

/** The moment printed of each interaction, seconds: the hand up, the grip, the hold of the embrace, the first speaker's turn. */
const MOMENTS = /** @type {Record<string, number>} */ ({ wave: 1.6, handshake: 1.9, embrace: 2.5, conversation: 1.5 })
/** The pairs, body A then body B (ids of the grid of the area): two adults, an adult and a child, and the pair of the grid test with the most embrace failures. */
const PAIRS = /** @type {[string, string][]} */ ([['average_m', 'average_f'], ['average_m', 'child'], ['gynoid_m', 'gynoid_m']])

const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @type {string[]} */
const written = []
try {
  /** @param {(...args: any[]) => any} fn @param {any} [arg] */
  const run = (fn, arg) => tab.evaluate(fn, arg)
  const ids = await run(() => /** @type {any} */ (window).__mannequin.interactionIds)
  const grid = await run(() => /** @type {any} */ (window).__mannequin.gridIds)
  for (const [a, b] of PAIRS) if (!grid.includes(a) || !grid.includes(b)) throw new Error(`interactions: ${a} or ${b} is not a body of the grid`)
  // the stage of the area as mannequin.mjs lays it: the page's panels hidden, day, no rain or wind; the row of the area stays out of the prints, only the pair on the stage
  await run((area) => {
    const room = /** @type {any} */ (window).__testRoom
    room.clear()
    room.openArea(area)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  }, 'mannequin_area')
  await tab.waitForTimeout(2000)
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowVisible(false) })
  for (const id of ids) {
    for (const [a, b] of PAIRS) {
      await run(async ([i, x, y, t]) => { const m = /** @type {any} */ (window).__mannequin; m.selectInteraction(i, x, y); await m.ready(); m.seek(t) }, [id, a, b, MOMENTS[id] ?? 1])
      await tab.waitForTimeout(500)
      // the heads (and eyes) of the two bodies, in the world
      const [headA, headB] = await run(() => {
        const pair = /** @type {any} */ (window).__mannequin.pair
        return pair.bodies.map((/** @type {any} */ body) => {
          const node = body.nodes.get('head')
          const p = node.getWorldPosition(new node.position.constructor())
          return [p.x, p.y, p.z]
        })
      })
      const toward = [headB[0] - headA[0], 0, headB[2] - headA[2]]
      const length = Math.hypot(toward[0], toward[2]) || 1
      const f = [toward[0] / length, 0, toward[2] / length]
      // body A's left, seen from above: up x forward
      const left = [f[2], 0, -f[0]]
      const middle = [(headA[0] + headB[0]) / 2, 0.95, (headA[2] + headB[2]) / 2]
      const span = Math.max(2.4, (length + 1.2) * (9 / 16))
      const views = /** @type {[string, number[], number[], number][]} */ ([
        // the side: square to the line between the two, far, a long lens
        ['side', middle.map((v, k) => v + left[k] * (span / 2 / Math.tan((12 * Math.PI) / 360))), middle, 12],
        // third person: behind body A and over its right shoulder, on body B's chest
        ['third', [headA[0] - f[0] * 1.1 - left[0] * 0.35, headA[1] + 0.3, headA[2] - f[2] * 1.1 - left[2] * 0.35], [headB[0], headB[1] - 0.35, headB[2]], 50],
        // first person: from body A's eyes (in front of its face), on body B's face and hands
        ['first', [headA[0] + f[0] * 0.14, headA[1] + 0.05, headA[2] + f[2] * 0.14], [headB[0], headB[1] - 0.4, headB[2]], 70],
      ])
      for (const [view, eye, target, fov] of views) {
        await run(([e, t, v]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: v }), [eye, target, fov])
        await tab.waitForTimeout(600)
        const file = `${id}-${a}-${b}-${view}.png`
        await tab.screenshot({ path: join(out, file) })
        written.push(file)
      }
    }
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`interactions: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ files: written }, null, 2)}\n`)
  console.log(`interactions: ${written.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
