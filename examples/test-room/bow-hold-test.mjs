// A bow held drawn too long tires the arm (owner, 2026-12-08): steady for the first seconds, then the aim wanders, more the longer it is held, and the string creeps
// forward past what the arm gives. The left button is held down on a recurve in the real room, first and third person; each frame carries the path the crosshair
// pointed along over the last two seconds (yellow, drawn on the frame from the view directions recorded every frame), and the strip of frames is saved.
// Prints the measured sway and saves `<out>/bow-hold-<mode>-<seconds>s.png` and `<out>/bow-hold-<mode>-strip.png`. In the third person each frame is also taken from the front and to
// the side the archer's chest faces once side-on (`third-quarter`: the right for a right-handed archer), where the body does not hide the hands: the bow hand round the riser, the draw
// hand's hook on the string at the corner of the mouth, the arrow along the riser. `left` as the last argument holds the bow as a left-handed player (`?hand=left`).
// Run: node build.mjs && node bow-hold-test.mjs <url> [out] [weapon] [left]   (outside CI, CLAUDE.md §9)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = /** @type {typeof import('playwright')} */ (require(process.env.PLAYWRIGHT_MODULE ?? 'playwright'))
const base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : pathToFileURL(join(here, 'dist/test-room.html')).href
const out = process.argv[3] ?? join(here, 'shots')
const weapon = process.argv[4] && process.argv[4] !== '-' ? process.argv[4] : 'recurve_bow'
const left = process.argv[5] === 'left'
mkdirSync(out, { recursive: true })
const FRAMES = [1, 3, 5, 7, 9, 11, 13, 15]

const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}?table=0&ui=0${left ? '&hand=left' : ''}`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)

/** Runs `code` with the room as `r` and `arg` as `a`. */
const room = (/** @type {string} */ code, /** @type {unknown} */ arg = undefined) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })

// every frame: the view's direction and the room's clock; drawn: the last two seconds of it seen from the current view, and a crosshair at the centre
await page.evaluate(() => {
  const r = window.__testRoom
  const V = /** @type {typeof import('three').Vector3} */ (r.camera.position.constructor)
  /** @type {{ at: number, d: import('three').Vector3 }[]} */
  const trail = []
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999'
  document.body.appendChild(canvas)
  const record = () => {
    const d = new V()
    r.camera.getWorldDirection(d)
    trail.push({ at: performance.now(), d })
    while (trail.length && trail[0].at < performance.now() - 2000) trail.shift()
    requestAnimationFrame(record)
  }
  requestAnimationFrame(record)
  window.__drawTrail = () => {
    canvas.width = innerWidth
    canvas.height = innerHeight
    const g = canvas.getContext('2d')
    if (!g) throw new Error('no 2d context')
    g.clearRect(0, 0, canvas.width, canvas.height)
    const eye = new V()
    r.camera.getWorldPosition(eye)
    const cx = canvas.width / 2
    const cy = canvas.height / 2
    const points = trail.map((p) => {
      const s = eye.clone().addScaledVector(p.d, 20).project(r.camera)
      return /** @type {[number, number]} */ ([((s.x + 1) / 2) * canvas.width, ((1 - s.y) / 2) * canvas.height])
    })
    const path = (/** @type {number} */ scale, /** @type {number} */ ox, /** @type {number} */ oy) => {
      g.beginPath()
      points.forEach(([x, y], i) => (i === 0 ? g.moveTo : g.lineTo).call(g, ox + (x - cx) * scale, oy + (y - cy) * scale))
      g.stroke()
    }
    g.strokeStyle = '#ffd400'
    g.lineWidth = 2
    path(1, cx, cy)
    // the same path eight times larger in the corner, with a bar of half a degree
    const ZOOM = 8
    const box = 200
    const bx = canvas.width - box - 10
    const by = 10
    g.fillStyle = 'rgba(0,0,0,0.55)'
    g.fillRect(bx, by, box, box)
    g.save()
    g.beginPath()
    g.rect(bx, by, box, box)
    g.clip()
    path(ZOOM, bx + box / 2, by + box / 2)
    g.restore()
    const perDegree = (canvas.height / 2 / Math.tan(((r.camera.fov / 2) * Math.PI) / 180)) * Math.tan(Math.PI / 180)
    g.strokeStyle = '#ffffff'
    g.beginPath()
    g.moveTo(bx + 10, by + box - 12)
    g.lineTo(bx + 10 + 0.5 * perDegree * ZOOM, by + box - 12)
    g.stroke()
    g.fillStyle = '#ffffff'
    g.font = '12px sans-serif'
    g.fillText('0.5 deg (x8)', bx + 10, by + box - 18)
    g.fillText('crosshair, last 2 s', bx + 10, by + 16)
    g.strokeStyle = '#ff2a2a'
    g.beginPath()
    g.moveTo(cx - 10, cy)
    g.lineTo(cx + 10, cy)
    g.moveTo(cx, cy - 10)
    g.lineTo(cx, cy + 10)
    g.stroke()
    // the spread of the trail, in degrees
    let most = 0
    const last = /** @type {import('three').Vector3} */ (trail.at(-1)?.d)
    for (const p of trail) most = Math.max(most, (Math.acos(Math.min(1, p.d.dot(last))) * 180) / Math.PI)
    return most
  }
  window.__resetTrail = () => void trail.splice(0)
  window.__clearTrail = () => canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
})

// the first click takes the pointer lock (its first movement would turn the view and stop the draw, as a drag does): taken once before the holds
await page.mouse.move(480, 270)
await page.mouse.click(480, 270)
await page.waitForTimeout(800)

/** @type {Record<string, string[]>} */
const shots = { first: [], third: [], 'third-quarter': [] }
/** The third person seen from ahead of the archer at [0, 1.65, 3] facing -z, on the side its chest faces side-on (the right; the left for a left-handed one), looking at the hands. */
const QUARTER = { position: [left ? -1.5 : 1.5, 1.75, 2.0], target: [0, 1.5, 2.75], fov: 38 }
for (const mode of /** @type {const} */ (['first', 'third'])) {
  console.log(`--- ${weapon}, ${mode} person`)
  await room('r.clear(); r.setSlowMotion(false); r.setDebugCamera(null); r.setCameraMode(a.mode); r.look([0, 1.65, 3], [0, 1.5, -6]); r.setTool(a.weapon)', { mode, weapon })
  await page.waitForTimeout(1500)
  const start = Date.now()
  await page.mouse.down()
  // headless Chromium hands the locked pointer's first movement as the cursor's whole position (a jump of the view): the eye is put back while the string is drawn
  await page.waitForTimeout(300)
  await room('r.look([0, 1.65, 3], [0, 1.5, -6])')
  await page.waitForTimeout(400)
  await page.evaluate(() => window.__resetTrail())
  for (const second of FRAMES) {
    await page.waitForTimeout(Math.max(0, start + second * 1000 - Date.now()))
    const spread = await page.evaluate(() => window.__drawTrail())
    const path = join(out, `bow-hold-${mode}-${String(second).padStart(2, '0')}s.png`)
    await page.screenshot({ path })
    shots[mode].push(path)
    if (mode === 'third') {
      await room('r.setDebugCamera(a)', QUARTER)
      await page.waitForTimeout(120)
      const quarter = join(out, `bow-hold-third-quarter-${String(second).padStart(2, '0')}s.png`)
      await page.screenshot({ path: quarter })
      shots['third-quarter'].push(quarter)
      await room('r.setDebugCamera(null)')
    }
    console.log(`${second}s held: the crosshair wandered ${spread.toFixed(3)} deg over the last 2 s`)
  }
  await page.evaluate(() => window.__clearTrail())
  await page.mouse.up()
  // the shot leaves the bow empty: an arrow is nocked again before the next hold (the button on an empty bow nocks one instead of drawing)
  await page.waitForTimeout(500)
  await page.keyboard.press('KeyR')
  await page.waitForFunction(() => (window.__testRoom.tool?.ammo ?? 0) > 0, null, { timeout: 10000 })
  // the arm rests before the next hold (two thirds back every 5 s): the next one starts steady
  await page.waitForTimeout(25000)
}

// the strips: the frames side by side, the time held under each
for (const mode of /** @type {const} */ (['first', 'third', 'third-quarter'])) {
  const files = shots[mode].map((file) => `data:image/png;base64,${require('node:fs').readFileSync(file).toString('base64')}`)
  const strip = await browser.newPage({ viewport: { width: 4 * 480, height: 2 * 290 } })
  await strip.setContent(
    `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(4,480px);font:16px sans-serif;color:#fff">${files
      .map((src, i) => `<div style="position:relative"><img src="${src}" style="width:480px;height:270px;display:block"><div style="height:20px;text-align:center">${FRAMES[i]} s at full draw</div></div>`)
      .join('')}</body>`,
  )
  await strip.screenshot({ path: join(out, `bow-hold-${mode}-strip.png`), fullPage: true })
  await strip.close()
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors')
await browser.close()
