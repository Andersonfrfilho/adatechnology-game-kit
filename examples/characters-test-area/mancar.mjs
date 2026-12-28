// @ts-check
// The walk of a wounded body in the play mode, as strips to look at (CLAUDE.md rule 5): the player unhurt, limping, dragging a leg and bent over the belly, one row each and one print every few frames of its step,
// from its side and from the front (third person), then its first person and a body about walking to and fro. Out: MANCAR_OUT (default shots/mancar).
// Run: node build.mjs && node mancar.mjs (GPU=1 draws with the video card; it takes seconds, software minutes).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.MANCAR_OUT ?? join(here, 'shots/mancar')
if (!existsSync(page)) {
  console.log('mancar: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('mancar: playwright not found: skipped')
  process.exit(0)
}
const launcher = process.env.GPU === '1' ? /** @type {typeof chromium} */ (/** @type {unknown} */ ({ launch: (/** @type {import('playwright').LaunchOptions} */ options) => chromium.launch({ ...options, args: ['--use-angle=gl', '--ignore-gpu-blocklist'] }) })) : chromium

const PLAYER_ROWS = ['none', 'leg_left', 'leg_left_grave', 'belly']
/** @type {{ file: string, who: string, view: 'third' | 'first', azimuth: number, rows: string[], every: number, count: number }[]} */
const SHEETS = [
  { file: 'jogador-lado.jpg', who: 'wound_player', view: 'third', azimuth: 90, rows: PLAYER_ROWS, every: 8, count: 9 },
  { file: 'jogador-frente.jpg', who: 'wound_player', view: 'third', azimuth: 0, rows: PLAYER_ROWS, every: 8, count: 9 },
  { file: 'jogador-primeira-pessoa.jpg', who: 'wound_player', view: 'first', azimuth: 0, rows: PLAYER_ROWS, every: 16, count: 4 },
  { file: 'boneco-lado.jpg', who: 'wound_other', view: 'third', azimuth: 90, rows: ['none', 'leg_right', 'leg_right_grave', 'belly'], every: 8, count: 9 },
]

const opened = await openRoomPage({ chromium: launcher, pageFile: page, query: '?area=mannequin_area' })
const tab = opened.page
try {
  await tab.evaluate(async () => {
    const w = /** @type {any} */ (window)
    const room = w.__testRoom
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
    room.bench('mannequin_area').act('play')
    const { play } = w.__mannequin
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
    // the renderer of the page, given to the scene as it draws
    await new Promise((/** @type {(value?: unknown) => void} */ drawn) => {
      room.scene.onBeforeRender = (/** @type {unknown} */ renderer) => {
        w.__renderer = renderer
        room.scene.onBeforeRender = () => undefined
        drawn()
      }
    })
  })
  for (const sheet of SHEETS) {
    const data = await tab.evaluate(async (/** @type {(typeof SHEETS)[number]} */ sheet) => {
      const w = /** @type {any} */ (window)
      const room = w.__testRoom
      const { play } = w.__mannequin
      const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('canvas'))
      const isFirst = sheet.view === 'first', isOther = sheet.who === 'wound_other'
      const [width, height] = isFirst ? [480, 270] : [190, 330]
      const strip = document.createElement('canvas')
      strip.width = width * sheet.count
      strip.height = height * sheet.rows.length
      const paint = /** @type {CanvasRenderingContext2D} */ (strip.getContext('2d'))
      const key = (/** @type {string} */ type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }))
      // (all of a sheet in one task: no frame of the page comes in between)
      room.setCameraMode(sheet.view)
      let id = ''
      for (const [row, preset] of sheet.rows.entries()) {
        // away from the walls and from the bodies about, along the open side
        room.look([-5, 1.6, 5], [5, 1.6, 5])
        play.setWound(sheet.who, 'none')
        room.update(1 / 60)
        if (isOther && row === 0) {
          const at = room.playerPosition
          id = play.others.filter((/** @type {any} */ other) => !other.pair).sort((/** @type {any} */ a, /** @type {any} */ b) => Math.hypot(a.x - at[0], a.z - at[2]) - Math.hypot(b.x - at[0], b.z - at[2]))[0].id
          play.toggleStroll()
        }
        play.setWound(sheet.who, preset)
        if (!isOther) key('keydown')
        for (let i = 0; i < 110; i++) room.update(1 / 60)
        for (let k = 0; k < sheet.count; k++) {
          for (let i = 0; i < sheet.every; i++) room.update(1 / 60)
          let camera = room.camera
          if (!isFirst) {
            const body = isOther ? play.others.find((/** @type {any} */ other) => other.id === id) : { x: room.playerPosition[0], z: room.playerPosition[2], yaw: play.avatar.root.rotation.y }
            const angle = body.yaw + (sheet.azimuth * Math.PI) / 180
            camera = room.camera.clone()
            camera.fov = 30
            camera.position.set(body.x + Math.sin(angle) * 4.2, 1.1, body.z + Math.cos(angle) * 4.2)
            camera.lookAt(body.x, 0.92, body.z)
            camera.updateProjectionMatrix()
          }
          w.__renderer.render(room.scene, camera)
          const tall = isFirst ? canvas.height : canvas.height * 0.98, wide = (tall * width) / height
          paint.drawImage(canvas, (canvas.width - wide) / 2, (canvas.height - tall) / 2, wide, tall, k * width, row * height, width, height)
        }
        if (!isOther) key('keyup')
        paint.fillStyle = '#000'
        paint.font = '16px sans-serif'
        paint.fillText(preset, 6, row * height + 18)
        for (let i = 0; i < 30; i++) room.update(1 / 60)
      }
      if (isOther) play.toggleStroll()
      return strip.toDataURL('image/jpeg', 0.85)
    }, sheet)
    writeFileSync(join(out, sheet.file), Buffer.from(data.split(',')[1] ?? '', 'base64'))
    console.log(`mancar: ${join(out, sheet.file)}`)
  }
  if (opened.errors.length) console.log(`mancar: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
} finally {
  await opened.browser.close()
}
