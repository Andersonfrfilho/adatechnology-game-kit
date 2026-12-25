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
// the key legend opens with the page, over the middle of the view
await run(() => document.querySelector('.tr-keys')?.classList.remove('open'))
// the line of the aim, by the room's rule: the eye's own in first person; in third, from the eye to where the crosshair of the shoulder camera
// (`applyCamera`) meets the room's world, 200 m off when it meets nothing (`ModuleHost.aimTarget`; the bare floor and the bodies are not in that world)
await run(() => {
  const w = /** @type {any} */ (window)
  w.__miraLine = () => {
    const room = w.__testRoom
    room.camera.updateMatrixWorld(true)
    const e = room.camera.matrixWorld.elements
    const eye = [e[12], e[13], e[14]]
    if (room.cameraMode !== 'third') return { eye, look: [-e[8], -e[9], -e[10]] }
    const back = room.applyCamera()
    const m = [...room.camera.matrixWorld.elements]
    back()
    const t = room.world.raycast([m[12], m[13], m[14]], [-m[8], -m[9], -m[10]], 200)?.distance ?? 200
    const way = [12, 13, 14].map((c, i) => m[c] - m[8 + i] * t - eye[i])
    const length = Math.hypot(way[0], way[1], way[2])
    return { eye, look: way.map((v) => v / length) }
  }
})
const TARGET = 'elder_m'
/**
 * Stands the player 0.8 m in front of the body and turns it until the line of the aim passes through the point asked: the joint `joint` of the body, `up` metres higher and `aside` metres to
 * the side.
 * @param {string} joint @param {number} up @param {number} aside
 */
const aimAt = async (joint, up, aside) => {
  // three times: the body about breathes and turns to the player, and the player's eyes come down with a look down
  for (let turn = 0; turn < 3; turn++) {
    await run(([id, part, h, side]) => {
      const w = /** @type {any} */ (window)
      const room = w.__testRoom
      const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === id && !other.pair)
      const vector = w.__mannequin.play.avatar.eye()
      const eye = [body.x + Math.sin(body.yaw) * 0.8, vector.y, body.z + Math.cos(body.yaw) * 0.8]
      const at = room.scene.getObjectByName(`play-${id}`).getObjectByName(part).getWorldPosition(vector.clone())
      const want = [at.x + Math.cos(body.yaw) * side, at.y + h, at.z - Math.sin(body.yaw) * side]
      /** How far off the line of the aim the point is, across and up (radians), looking along `yaw` and `pitch`. @param {number} yaw @param {number} pitch */
      const offAt = (yaw, pitch) => {
        room.look(eye, [eye[0] - Math.sin(yaw) * Math.cos(pitch), eye[1] + Math.sin(pitch), eye[2] - Math.cos(yaw) * Math.cos(pitch)])
        const { eye: from, look } = w.__miraLine()
        const v = [want[0] - from[0], want[1] - from[1], want[2] - from[2]]
        const turn = Math.atan2(v[0], v[2]) - Math.atan2(look[0], look[2])
        return [Math.atan2(Math.sin(turn), Math.cos(turn)), Math.atan2(v[1], Math.hypot(v[0], v[2])) - Math.asin(look[1])]
      }
      let yaw = Math.atan2(eye[0] - want[0], eye[2] - want[2])
      let pitch = Math.atan2(want[1] - eye[1], Math.hypot(want[0] - eye[0], want[2] - eye[2]))
      // Newton on the two angles: the shoulder camera goes round the player as it turns, and the crosshair's point with it
      for (let n = 0; n < 20; n++) {
        const off = offAt(yaw, pitch)
        if (Math.hypot(off[0], off[1]) < 1e-5) break
        const d = 1e-3
        const byYaw = offAt(yaw + d, pitch).map((value, i) => (value - off[i]) / d)
        const byPitch = offAt(yaw, pitch + d).map((value, i) => (value - off[i]) / d)
        const det = byYaw[0] * byPitch[1] - byYaw[1] * byPitch[0]
        const step = [(off[0] * byPitch[1] - off[1] * byPitch[0]) / det, (byYaw[0] * off[1] - byYaw[1] * off[0]) / det]
        yaw -= Math.max(-0.3, Math.min(0.3, step[0]))
        pitch = Math.max(-1.45, Math.min(1.2, pitch - Math.max(-0.3, Math.min(0.3, step[1]))))
      }
      offAt(yaw, pitch)
    }, [TARGET, joint, up, aside])
    await run(() => new Promise((done) => {
      const renderer = /** @type {any} */ (window).__testRoom.webgl
      const from = renderer.info.render.frame
      const poll = () => (renderer.info.render.frame >= from + 2 ? done(undefined) : requestAnimationFrame(poll))
      poll()
    }))
  }
}
/** How far the line of the aim passes from the point asked, metres. @param {string} joint @param {number} up @param {number} aside */
const missOf = (joint, up, aside) =>
  run(([id, part, h, side]) => {
    const w = /** @type {any} */ (window)
    const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === id && !other.pair)
    const at = w.__testRoom.scene.getObjectByName(`play-${id}`).getObjectByName(part).getWorldPosition(w.__mannequin.play.avatar.eye())
    const { eye, look } = w.__miraLine()
    const v = [at.x + Math.cos(body.yaw) * side - eye[0], at.y + h - eye[1], at.z - Math.sin(body.yaw) * side - eye[2]]
    const t = v[0] * look[0] + v[1] * look[1] + v[2] * look[2]
    return { mode: w.__testRoom.cameraMode, miss: Math.hypot(v[0] - look[0] * t, v[1] - look[1] * t, v[2] - look[2] * t), eye, look }
  }, [TARGET, joint, up, aside])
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
    const camera = await missOf(joint, up, aside)
    const ok = camera.mode === mode && camera.miss < 0.02 && got !== null && regions.includes(got.region) && got.direct === String(direct)
    if (!ok) failed++
    const file = `${mode === 'first' ? '1a' : '3a'}-${name}.png`
    const size = tab.viewportSize() ?? { width: 1280, height: 720 }
    const width = Math.min(720, size.width), height = Math.min(520, size.height)
    await tab.screenshot({ path: join(out, file), clip: { x: (size.width - width) / 2, y: (size.height - height) / 2, width, height } })
    console.log(`mira: ${ok ? 'ok' : 'FAILED'} ${file} ${JSON.stringify(got)} ${JSON.stringify(camera, (_, v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v))}`)
  }
}
await opened.browser.close()
if (failed) throw new Error(`mira: ${failed} readings do not say the region aimed at`)
