// The region of the body under the aim (owner, 2026-12-22), read on the screen with `?mira=1`: the crosshair on the head, the stomach and the shin of a body in reach, and beside it, first and third
// person. Fails when the reading does not say the region aimed at. Prints go to examples/characters-test-area/shots/mira/ (or MIRA_OUT).
// Run: node build.mjs && node mira.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.MIRA_OUT ?? join(here, 'shots/mira')
if (!existsSync(page)) {
  console.log('mira: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('mira: playwright not found: skipped')
  process.exit(0)
}
const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area&mira=1' })
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
await run(() => /** @type {any} */ (window).__mannequin.play.ready())
const TARGET = 'elder_m'
/**
 * Stands the player in front of the body and turns it until the camera's own line (the crosshair, over the shoulder in third person) passes through the point asked: the joint `joint` of the
 * body, `up` metres higher and `aside` metres to the side.
 * @param {string} joint @param {number} up @param {number} aside
 */
const aimAt = async (joint, up, aside) => {
  await run(() => void (/** @type {any} */ (window).__miraOff = [0, 0, 0]))
  for (let turn = 0; turn < 8; turn++) {
    await run(([id, part, h, side]) => {
      const w = /** @type {any} */ (window)
      const room = w.__testRoom
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === id && !other.pair)
      const vector = w.__mannequin.play.avatar.eye()
      const eyeY = vector.y
      const at = room.scene.getObjectByName(`play-${id}`).getObjectByName(part).getWorldPosition(vector.clone())
      const want = [at.x + Math.cos(body.yaw) * side, at.y + h, at.z - Math.sin(body.yaw) * side]
      const m = room.camera.matrixWorld.elements
      const off = w.__miraOff
      if (w.__miraAimed) {
        // where the camera's line passes at the target's distance, against where it should
        const t = (want[0] - m[12]) * -m[8] + (want[1] - m[13]) * -m[9] + (want[2] - m[14]) * -m[10]
        for (let c = 0; c < 3; c++) off[c] += want[c] - (m[12 + c] - m[8 + c] * t)
      }
      w.__miraAimed = true
      room.look([body.x + Math.sin(body.yaw) * 0.8, eyeY, body.z + Math.cos(body.yaw) * 0.8], [want[0] + off[0], want[1] + off[1], want[2] + off[2]])
    }, [TARGET, joint, up, aside])
    await tab.waitForTimeout(350)
    if (turn === 0) await run(() => void (/** @type {any} */ (window).__miraOff = [0, 0, 0]))
  }
}
const read = () => run(() => {
  const line = /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="mannequin-aim"]'))
  return line && { region: line.dataset.region, direct: line.dataset.direct, text: line.textContent }
})
/** @type {readonly { name: string, joint: string, up: number, aside: number, regions: readonly string[], direct: boolean }[]} */
const CASES = [
  { name: 'cabeca', joint: 'head', up: 0.05, aside: 0, regions: ['head'], direct: true },
  { name: 'barriga', joint: 'lumbar', up: 0.06, aside: 0, regions: ['stomach'], direct: true },
  { name: 'perna', joint: 'kneeL', up: -0.12, aside: 0, regions: ['shinL'], direct: true },
  { name: 'ao-lado', joint: 'head', up: 0.05, aside: 0.3, regions: ['head'], direct: false },
]
let failed = 0
for (const mode of /** @type {const} */ (['first', 'third'])) {
  await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
  await tab.waitForTimeout(500)
  for (const { name, joint, up, aside, regions, direct } of CASES) {
    await aimAt(joint, up, aside)
    const got = await read()
    const ok = got !== null && regions.includes(got.region) && got.direct === String(direct)
    if (!ok) failed++
    const file = `${mode === 'first' ? '1a' : '3a'}-${name}.png`
    const size = tab.viewportSize() ?? { width: 1280, height: 720 }
    const width = Math.min(720, size.width), height = Math.min(520, size.height)
    await tab.screenshot({ path: join(out, file), clip: { x: (size.width - width) / 2, y: (size.height - height) / 2, width, height } })
    console.log(`mira: ${ok ? 'ok' : 'FAILED'} ${file} ${JSON.stringify(got)}`)
  }
}
await opened.browser.close()
if (failed) throw new Error(`mira: ${failed} readings do not say the region aimed at`)
