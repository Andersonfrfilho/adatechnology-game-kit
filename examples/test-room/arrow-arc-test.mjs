// An arrow falls on its way (owner, 2026-12-08): loosed level it drops below the aim more the farther it flies, a short draw drops sooner; loosed nearly straight up it
// rises nose up, turns over at the top and comes down nose first (the model follows `ArrowFlight.direction`). The recurve is drawn and loosed in the real room, seen from
// the side in slow motion; each frame carries the path flown so far (yellow), the aim line (red) and the arrow (a ring). Prints the drop below the aim at each 10 m and
// the nose angle, and saves `<out>/arrow-<shot>-<n>.png` and `<out>/arrow-<shot>-strip.png`.
// Run: node build.mjs && node arrow-arc-test.mjs <url> [out]   (outside CI, CLAUDE.md §9)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = /** @type {typeof import('playwright')} */ (require(process.env.PLAYWRIGHT_MODULE ?? 'playwright'))
const base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : pathToFileURL(join(here, 'dist/test-room.html')).href
const out = process.argv[3] ?? join(here, 'shots')
mkdirSync(out, { recursive: true })
/** The shots: how long the string is held (ms) and how high the aim is (degrees). */
const SHOTS = [
  { name: 'level-full', holdMs: 1500, pitchDeg: 0 },
  { name: 'level-short', holdMs: 300, pitchDeg: 0 },
  { name: 'up82-snap', holdMs: 0, pitchDeg: 82 },
]
const FRAMES = 8

const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${base}?table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)
const room = (/** @type {string} */ code, /** @type {unknown} */ arg = undefined) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })

// what the scene gains after the loose is recorded every frame; the arrow is the thing among them that flies farthest
await page.evaluate(() => {
  const r = window.__testRoom
  const V = /** @type {typeof import('three').Vector3} */ (r.camera.position.constructor)
  /** @type {ArrowTrack[]} */
  const added = []
  const add = r.scene.add.bind(r.scene)
  r.scene.add = (...objects) => {
    for (const object of objects) if (window.__watch) added.push({ object, path: [] })
    return add(...objects)
  }
  const record = () => {
    for (const item of added) {
      if (!item.object.parent) continue
      const at = new V()
      item.object.getWorldPosition(at)
      const nose = new V(1, 0, 0).applyQuaternion(item.object.getWorldQuaternion(item.object.quaternion.clone()))
      item.path.push({ at, nose })
    }
    requestAnimationFrame(record)
  }
  requestAnimationFrame(record)
  window.__arrow = () => {
    let best = null
    let far = 0
    for (const item of added) {
      if (item.path.length < 2 || !String(item.object.name).startsWith('arrow:')) continue
      const travel = item.path[0].at.distanceTo(item.path[item.path.length - 1].at)
      if (travel > far) {
        far = travel
        best = item
      }
    }
    return best
  }
  window.__resetArrows = () => void added.splice(0)
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999'
  document.body.appendChild(canvas)
  /** Draws the path so far, the aim line and the arrow, seen from the debug view `view` ({ position, target, fov }), with the aim from `eye` along `aim`. */
  window.__drawArc = (view, eye, aim, label) => {
    canvas.width = innerWidth
    canvas.height = innerHeight
    const cam = new (/** @type {typeof import('three').PerspectiveCamera} */ (r.camera.constructor))(view.fov, innerWidth / innerHeight, 0.01, 400)
    cam.position.set(...view.position)
    cam.lookAt(...view.target)
    cam.updateMatrixWorld(true)
    const g = canvas.getContext('2d')
    if (!g) throw new Error('no 2d context')
    g.clearRect(0, 0, canvas.width, canvas.height)
    const screen = (/** @type {import('three').Vector3} */ p) => {
      const s = p.clone().project(cam)
      return /** @type {[number, number]} */ ([((s.x + 1) / 2) * canvas.width, ((1 - s.y) / 2) * canvas.height])
    }
    const from = new V(...eye)
    const dir = new V(...aim)
    g.strokeStyle = '#ff2a2a'
    g.setLineDash([8, 6])
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(...screen(from))
    g.lineTo(...screen(from.clone().addScaledVector(dir, 120)))
    g.stroke()
    g.setLineDash([])
    const arrow = window.__arrow()
    if (arrow) {
      g.strokeStyle = '#ffd400'
      g.beginPath()
      arrow.path.forEach((p, i) => (i === 0 ? g.moveTo : g.lineTo).call(g, ...screen(p.at)))
      g.stroke()
      const last = arrow.path[arrow.path.length - 1]
      const [x, y] = screen(last.at)
      g.strokeStyle = '#00e5ff'
      g.lineWidth = 3
      g.beginPath()
      g.arc(x, y, 12, 0, Math.PI * 2)
      g.stroke()
      // the nose, as the model points
      const [nx, ny] = screen(last.at.clone().addScaledVector(last.nose, 4))
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(nx, ny)
      g.stroke()
    }
    g.fillStyle = '#fff'
    g.font = '16px sans-serif'
    g.fillText(label, 12, 24)
  }
})

// the first click takes the pointer lock (headless Chromium gives its first movement as a jump of the view)
await page.mouse.move(480, 270)
await page.mouse.click(480, 270)
await page.waitForTimeout(800)

// the room's things stand within 30 m of the middle: the shots go out from 30 m along +z, over the open ground
/** @type {[number, number, number]} */
const origin = [0, 1.65, 30]
/** @type {[number, number, number]} */
const ahead = [0, 0, 1]
/** @type {[number, number, number]} */
const side = [ahead[2], 0, -ahead[0]]

for (const shot of SHOTS) {
  const pitch = (shot.pitchDeg * Math.PI) / 180
  const aim = [ahead[0] * Math.cos(pitch), Math.sin(pitch), ahead[2] * Math.cos(pitch)]
  const eye = origin
  const target = [eye[0] + aim[0] * 10, eye[1] + aim[1] * 10, eye[2] + aim[2] * 10]
  console.log(`--- ${shot.name}: held ${shot.holdMs} ms, aimed ${shot.pitchDeg} deg up`)
  await room('r.clear(); r.setSlowMotion(false); r.setDebugCamera(null); r.setCameraMode("third"); r.setTool("recurve_bow")')
  // a bow looses 20 a minute and takes 1.5 s to nock the next arrow: the string is back and an arrow on it before this shot
  await page.waitForTimeout(3500)
  if ((await room('return r.tool.ammo')) < 1) {
    await room('r.reload()')
    await page.waitForTimeout(2500)
  }
  console.log(`arrows on the string: ${await room('return r.tool.ammo')}`)
  await room('r.look(a.eye, a.target)', { eye, target })
  await page.mouse.down()
  // the locked pointer's first movement turns the view: it is put back while the string is drawn
  await page.waitForTimeout(Math.max(60, shot.holdMs / 2))
  await room('r.look(a.eye, a.target)', { eye, target })
  await page.waitForTimeout(Math.max(0, shot.holdMs / 2 - 60))
  // the side view: level shots across the first 50 m, the high one the whole climb
  const level = shot.pitchDeg < 45
  const mid = level ? 25 : 12
  /** @type {[number, number, number]} */
  const centre = [origin[0] + ahead[0] * mid, level ? 2 : 32, origin[2] + ahead[2] * mid]
  const back = level ? 70 : 75
  /** @type {{ position: [number, number, number], target: [number, number, number], fov: number }} */
  const view = { position: [centre[0] + side[0] * back, centre[1], centre[2] + side[2] * back], target: centre, fov: level ? 45 : 50 }
  await room('r.setSlowMotion(true); r.setDebugCamera(a)', view)
  const exact = await room('const d = r.camera.position.clone(); r.camera.getWorldDirection(d); const p = r.camera.position; return { eye: [p.x, p.y, p.z], aim: [d.x, d.y, d.z] }')
  await page.evaluate(() => {
    window.__resetArrows()
    window.__watch = true
  })
  await page.mouse.up()
  const files = []
  const started = Date.now()
  const span = level ? 2800 : 30000
  for (let frame = 0; frame < FRAMES; frame++) {
    await page.waitForTimeout(Math.max(0, started + (span * (frame + 1)) / FRAMES - Date.now()))
    await page.evaluate(({ view, eye, aim, label }) => window.__drawArc(view, eye, aim, label), { view, eye: exact.eye, aim: exact.aim, label: `${shot.name}, ${(((Date.now() - started) / 1000) * 0.25).toFixed(2)} s of flight (slow motion x0.25)` })
    const file = join(out, `arrow-${shot.name}-${frame + 1}.png`)
    await page.screenshot({ path: file })
    files.push(file)
  }
  await page.evaluate(() => (window.__watch = false))
  const measured = await page.evaluate(({ eye, aim }) => {
    const arrow = window.__arrow()
    if (!arrow) return null
    const run = Math.hypot(aim[0], aim[2])
    const rows = []
    let next = 10
    let apex = -Infinity
    for (const p of arrow.path) {
      apex = Math.max(apex, p.at.y)
      const d = run > 1e-6 ? ((p.at.x - eye[0]) * aim[0] + (p.at.z - eye[2]) * aim[2]) / run : 0
      if (run > 0.2 && d >= next) {
        const aimY = eye[1] + (aim[1] / run) * d
        rows.push(`${next} m: ${(aimY - p.at.y).toFixed(2)} m under the aim`)
        next += 10
      }
    }
    const last = arrow.path[arrow.path.length - 1]
    const first = arrow.path[0]
    const angle = (/** @type {import('three').Vector3} */ n) => (Math.atan2(n.y, Math.hypot(n.x, n.z)) * 180) / Math.PI
    return { rows, apex: apex.toFixed(1), landed: last.at.toArray().map((v) => v.toFixed(2)), loosedNose: angle(first.nose).toFixed(1), landingNose: angle(last.nose).toFixed(1), points: arrow.path.length }
  }, exact)
  console.log(JSON.stringify(measured))
  await room('r.setSlowMotion(false); r.setDebugCamera(null)')
  const strip = await browser.newPage({ viewport: { width: 4 * 480, height: 2 * 290 } })
  await strip.setContent(
    `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(4,480px);font:16px sans-serif;color:#fff">${files
      .map((file, i) => `<div><img src="data:image/png;base64,${readFileSync(file).toString('base64')}" style="width:480px;height:270px;display:block"><div style="height:20px;text-align:center">${shot.name} ${i + 1}</div></div>`)
      .join('')}</body>`,
  )
  await strip.screenshot({ path: join(out, `arrow-${shot.name}-strip.png`), fullPage: true })
  await strip.close()
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors')
await browser.close()
