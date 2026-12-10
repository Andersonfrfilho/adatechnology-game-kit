// The fire-and-smoke look in the real room (docs/checklist-ajustes.md, "Fogo e fumaça: inventário"): a fireplace, a campfire, a barbecue and a stove burner lit by
// the player's own action menu, a sedan set alight by the improvised flamethrower and a grenade's blast. Each source is shot before and after, and the pixels
// that changed are counted: flame (orange or yellow) in the box around the source, smoke (grey or dark, unsaturated) in the box above it, and isolated bright
// dots (a cluster of at most 4 bright pixels in a dark ring: a sprite flake, which the SDK's 3D fire never leaves). Outside CI (§9): GPU and browser.
// Run: node build.mjs && node fire-smoke-visual-test.mjs [page|-] [outDir]; the page may be a URL (the served room) or a file; the shots
// (F-teste-visual-<source>.png) and the counts (fire-smoke-visual.json) go to outDir (default shots/fire-smoke). Fails when a source shows no flame,
// no smoke where it should, or loose bright dots, or when the page throws.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const [pageArg, outArg] = process.argv.slice(2)
const pageUrl = pageArg && pageArg !== '-' ? (/^https?:/.test(pageArg) ? pageArg : pathToFileURL(resolve(pageArg)).href) : pathToFileURL(join(here, 'dist/test-room.html')).href
const outDir = outArg ?? join(here, 'shots/fire-smoke')
const load = createRequire(import.meta.url)
const { chromium } = /** @type {typeof import('playwright')} */ ((() => {
  try {
    return load('playwright')
  } catch {
    return load('playwright-core')
  }
})())

const WIDTH = 1280
const HEIGHT = 720
/** The least changed flame pixels a lit source shows in its box; the least smoke pixels above a source that smokes. */
const MIN_FLAME_PIXELS = 60
const MIN_SMOKE_PIXELS = 150
/** Isolated bright dots new in the shot: a few are allowed (an ember, a spark); a sprite fire leaves dozens. */
const MAX_LOOSE_DOTS = 12

/**
 * The sources: where the object stands, where the camera looks from, how it is lit, and the boxes (in pixels of the 1280x720 shot) where its flame and its
 * smoke are looked for. The player aims from `eye` to light it; the shots are taken from `view` (the room's debug camera, a few metres off), so the
 * source sits near the middle of the frame.
 * @typedef {{ name: string, spawn?: string, at: [number, number, number], eye: [number, number, number], target: [number, number, number], light: 'menu' | 'flamethrower' | 'blast', view: [[number, number, number], [number, number, number]], gas?: boolean, wait: number, smoke: boolean, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] }} Source
 * @type {Source[]}
 */
const SOURCES = [
  { name: 'lareira', spawn: 'fireplace', at: [0, 0, 4], eye: [0, 1.5, 5.8], target: [0, 0.4, 4], light: 'menu', view: [[1.3, 1.3, 6.9], [0, 0.55, 4]], wait: 4000, smoke: false, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] },
  { name: 'fogueira', spawn: 'campfire', at: [0, 0, 4], eye: [0, 1.6, 6.4], target: [0, 0.3, 4], light: 'menu', view: [[2.4, 1.9, 6.8], [0, 0.7, 4]], wait: 4000, smoke: true, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] },
  { name: 'churrasqueira', spawn: 'bbq', at: [0, 0, 4], eye: [0, 1.7, 5.8], target: [0, 0.8, 4], light: 'menu', view: [[2.2, 2.2, 6.8], [0, 1, 4]], wait: 4000, smoke: true, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] },
  { name: 'fogao', spawn: 'stove', at: [0, 0, 4], eye: [0, 1.7, 5.1], target: [0, 0.9, 4], light: 'menu', view: [[1.2, 2.1, 5.6], [0, 0.95, 4]], gas: true, wait: 3000, smoke: false, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] },
  { name: 'carro', spawn: 'sedan', at: [8, 0, -4], eye: [8, 4, 3], target: [8, 0.8, -4], light: 'flamethrower', view: [[13, 4, 4], [8, 1, -4]], wait: 3000, smoke: true, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] },
  { name: 'explosao', at: [0, 0, 6], eye: [0, 3, -2], target: [0, 1, 6], light: 'blast', view: [[6, 4, -3], [0, 1.2, 6]], wait: 250, smoke: true, flameBox: [320, 180, 960, 600], smokeBox: [240, 0, 1040, 420] },
]

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const sep = pageUrl.includes('?') ? '&' : '?'
await page.goto(`${pageUrl}${sep}table=0&ui=0`, { timeout: 180000 })
await page.waitForFunction(() => window.__testRoom && typeof window.__testRoom.spawn === 'function', null, { timeout: 240000 })
await page.waitForTimeout(3000)
/** @param {string} code @param {unknown} [arg] */
const room = (code, arg) => page.evaluate(({ c, a }) => new Function('r', 'a', c)(window.__testRoom, a), { c: code, a: arg })
// a blank page decodes the shots: the pixels are counted there, not in the room's own page
const counter = await browser.newPage()

/**
 * The changed pixels of `after` against `before`: flame-hued in the flame box (orange or yellow; a gas burner's blue or white), unsaturated grey or dark in the smoke box, and the loose bright dots new in the frame.
 * @param {{ before: string, after: string, flameBox: number[], smokeBox: number[], gas: boolean }} shots base64 PNGs, boxes, and whether the flame is a gas burner's
 */
const countPixels = (shots) =>
  counter.evaluate(async ({ before, after, flameBox, smokeBox, gas }) => {
    const decode = async (/** @type {string} */ data) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = new OffscreenCanvas(image.width, image.height)
      const context = /** @type {OffscreenCanvasRenderingContext2D} */ (canvas.getContext('2d'))
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, image.width, image.height)
    }
    const a = await decode(before)
    const b = await decode(after)
    const width = b.width
    const hsl = (/** @type {Uint8ClampedArray} */ d, /** @type {number} */ i) => {
      const r = d[i] / 255
      const g = d[i + 1] / 255
      const bl = d[i + 2] / 255
      const max = Math.max(r, g, bl)
      const min = Math.min(r, g, bl)
      const l = (max + min) / 2
      const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1))
      let h = 0
      if (max !== min) h = max === r ? 60 * (((g - bl) / (max - min)) % 6) : max === g ? 60 * ((bl - r) / (max - min) + 2) : 60 * ((r - g) / (max - min) + 4)
      return { h: (h + 360) % 360, s, l }
    }
    const changed = (/** @type {number} */ i) => Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 36
    let flame = 0
    for (let y = flameBox[1]; y < flameBox[3]; y++)
      for (let x = flameBox[0]; x < flameBox[2]; x++) {
        const i = (y * width + x) * 4
        if (!changed(i)) continue
        const c = hsl(b.data, i)
        if (gas ? (c.h >= 180 && c.h <= 260 && c.s >= 0.3) || c.l >= 0.85 : c.h >= 12 && c.h <= 62 && c.s >= 0.6 && c.l >= 0.5) flame++
      }
    let smoke = 0
    for (let y = smokeBox[1]; y < smokeBox[3]; y++)
      for (let x = smokeBox[0]; x < smokeBox[2]; x++) {
        const i = (y * width + x) * 4
        if (!changed(i)) continue
        const c = hsl(b.data, i)
        if (c.s <= 0.22 && c.l <= 0.85) smoke++
      }
    // loose dots: clusters of at most 4 bright pixels, new in the shot, with a dark ring 3 px out
    const luma = (/** @type {Uint8ClampedArray} */ d, /** @type {number} */ i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255
    const seen = new Uint8Array(width * b.height)
    let dots = 0
    for (let y = 4; y < b.height - 4; y++)
      for (let x = 4; x < width - 4; x++) {
        const p = y * width + x
        if (seen[p] || luma(b.data, p * 4) < 0.8 || luma(a.data, p * 4) >= 0.8) continue
        const stack = [p]
        const cluster = []
        seen[p] = 1
        while (stack.length && cluster.length <= 4) {
          const q = /** @type {number} */ (stack.pop())
          cluster.push(q)
          for (const n of [q - 1, q + 1, q - width, q + width]) if (!seen[n] && luma(b.data, n * 4) >= 0.8) (seen[n] = 1), stack.push(n)
        }
        if (cluster.length > 4) continue
        let dark = 0
        let ring = 0
        for (let dy = -3; dy <= 3; dy++)
          for (let dx = -3; dx <= 3; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== 3) continue
            ring++
            if (luma(b.data, (p + dy * width + dx) * 4) < 0.45) dark++
          }
        if (dark >= ring * 0.85) dots++
      }
    return { flame, smoke, dots }
  }, shots)

/** Lights the object in front of the camera from the action menu (U), with the line that lights it. @param {string} name @param {() => Promise<unknown>} aim */
const lightFromMenu = async (name, aim) => {
  let text = ''
  let line
  // the menu may miss the first press while the view settles: up to three tries, each aimed again
  for (let attempt = 0; attempt < 3 && !line; attempt++) {
    if (attempt > 0) await page.keyboard.press('Escape'), await aim(), await page.waitForTimeout(1000)
    await page.mouse.click(WIDTH / 2, HEIGHT / 2)
    await page.keyboard.press('KeyU')
    await page.waitForTimeout(800)
    text = await page.evaluate(() => document.body.innerText)
    line = text.split('\n').find((row) => /^\d+\.\s*(Acender|Ligar)/i.test(row.trim()))
  }
  if (!line) throw new Error(`${name}: no line to light it in the menu (${text.slice(0, 200).replace(/\n/g, ' | ')}; aimed at ${JSON.stringify(await room('return r.inspect()'))})`)
  await page.keyboard.press(`Digit${line.trim().split('.')[0]}`)
  return line.trim()
}

/** The sedan caught by the flamethrower on its door, as the owner does it (car-fire-perf-test.mjs). */
const lightCar = async () => {
  await room(`window.__lit = false; r.on('event', (e) => { for (const x of Array.isArray(e) ? e : [e]) if (x && x.type === 'ignite') window.__lit = true })`)
  await room('r.setTool("improvised_flamethrower")')
  await page.waitForTimeout(800)
  const t0 = Date.now()
  while (!(await room('return window.__lit')) && Date.now() - t0 < 90000) {
    await room('r.look([5.4, 1.3, -3.4], [7.1, 0.7, -3.4]); r.use(0.05)')
    await page.waitForTimeout(30)
  }
  await room('r.setTool("hand")')
  if (!(await room('return window.__lit'))) throw new Error('carro: the flamethrower never set the car alight in 90 s')
  return 'lança-chamas na porta'
}

/** @type {Record<string, unknown>[]} */
const results = []
for (const source of SOURCES) {
  await room('r.clear(); r.setTool("hand")')
  await page.waitForTimeout(1500)
  if (source.spawn) await room(`r.spawn(${JSON.stringify(source.spawn)}, ${JSON.stringify(source.at)}, 0)`)
  await page.waitForTimeout(2500)
  // the player is brought back to the aiming spot first: it may have stepped aside for a shot
  const look = () => room(`r.walk(${JSON.stringify(source.eye)}, 0); r.look(${JSON.stringify(source.eye)}, ${JSON.stringify(source.target)})`)
  await look()
  await page.waitForTimeout(1200)
  const aimed = source.spawn && source.light === 'menu' ? await room('const i = r.inspect(); return i ? i.itemId : null') : null
  // the player steps aside (a 0 s walk) so its body is in neither shot, then the debug camera frames the source
  const aside = [source.at[0] - 5, 0, source.at[2] - 4]
  const frame = () => room(`r.walk(${JSON.stringify(aside)}, 0); r.setDebugCamera({ position: ${JSON.stringify(source.view[0])}, target: ${JSON.stringify(source.view[1])} })`)
  await frame()
  await page.waitForTimeout(800)
  const before = (await page.screenshot()).toString('base64')
  await room('r.setDebugCamera(null)')
  await look()
  await page.waitForTimeout(1200)
  const how =
    source.light === 'menu' ? await lightFromMenu(source.name, look) : source.light === 'flamethrower' ? await lightCar() : (await room(`return r.blastAt('m67', ${JSON.stringify(source.at)})`), 'granada m67')
  await frame()
  await page.waitForTimeout(source.wait)
  const fires = await room('return r.vfx.fires().length')
  const shotPath = join(outDir, `F-teste-visual-${source.name}.png`)
  const afterBuffer = await page.screenshot({ path: shotPath })
  // the blast's smoke rises after its flash: counted in a second shot
  const smokeBuffer = source.light === 'blast' ? (await page.waitForTimeout(2500), await page.screenshot({ path: shotPath.replace('.png', '-fumaca.png') })) : afterBuffer
  const flameCount = await countPixels({ before, after: afterBuffer.toString('base64'), flameBox: source.flameBox, smokeBox: source.smokeBox, gas: source.gas === true })
  const smokeCount = source.light === 'blast' ? await countPixels({ before, after: smokeBuffer.toString('base64'), flameBox: source.flameBox, smokeBox: source.smokeBox, gas: source.gas === true }) : flameCount
  const measured = { flame: flameCount.flame, smoke: smokeCount.smoke, dots: Math.max(flameCount.dots, smokeCount.dots) }
  const failures = [
    measured.flame < MIN_FLAME_PIXELS ? `flame ${measured.flame} < ${MIN_FLAME_PIXELS}` : '',
    source.smoke && measured.smoke < MIN_SMOKE_PIXELS ? `smoke ${measured.smoke} < ${MIN_SMOKE_PIXELS}` : '',
    measured.dots > MAX_LOOSE_DOTS ? `loose bright dots ${measured.dots} > ${MAX_LOOSE_DOTS}` : '',
  ].filter(Boolean)
  await room('r.setDebugCamera(null)')
  results.push({ source: source.name, aimed, how, fires, ...measured, shot: shotPath, failures })
  console.log(`${source.name}: ${how}; aimed ${aimed ?? '-'}; fires ${fires}; flame ${measured.flame} px, smoke ${measured.smoke} px, loose dots ${measured.dots}${failures.length ? `  FAIL ${failures.join(', ')}` : ''}`)
}
writeFileSync(join(outDir, 'fire-smoke-visual.json'), JSON.stringify({ errors, results }, null, 1))
await browser.close()
const failed = results.filter((row) => /** @type {string[]} */ (row.failures).length > 0)
if (errors.length > 0 || failed.length > 0) {
  console.error(`fire-smoke-visual-test: ${failed.map((row) => row.source).join(', ') || 'no source'} failed; page errors: ${errors.join('; ') || 'none'}`)
  process.exit(1)
}
