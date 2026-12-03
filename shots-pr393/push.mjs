// A soda can shot on its right side, and a character shot: pose change and console errors.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const require = createRequire('/home/miyazaki/Documents/personal/adatechnology-game-kit-shotcar/node_modules/.pnpm/playwright-core@1.58.2/node_modules/')
const { chromium } = require('playwright-core')
const [url, label, prints] = process.argv.slice(2)
Object.assign(process.env, { __NV_PRIME_RENDER_OFFLOAD: '1', __GLX_VENDOR_LIBRARY_NAME: 'nvidia' })
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()) })
page.on('response', (r) => { if (r.status() >= 400) missing.add(new URL(r.url()).pathname) })
const missing = new Set()
await page.goto(url, { timeout: 120000 })
await page.waitForFunction(() => window.__testRoom && window.__testRoom.testTable.items().some((i) => i.id === 'item_soda_can'), null, { timeout: 120000 })
await page.waitForTimeout(4000)
const ids = await page.evaluate(() => window.__testRoom.testTable.items().map((i) => i.id).filter((id) => /soda|can|bottle|garraf|lata|mannequin|dummy|character|person|npc|human|zombie|boneco/i.test(id)))
console.log(label, 'candidates:', ids.slice(0, 40).join(' '))
const results = []
const shootCan = async (k) => {
  const errorsBefore = errors.length
  const id = await page.evaluate((k) => {
    const room = window.__testRoom
    const s = room.spawn('item_soda_can', [-3 + k * 1.2, 0, 8], 0)
    window.__can = s
    return s.objectId
  }, k)
  await page.waitForTimeout(2000)
  const r = await page.evaluate(() => {
    const room = window.__testRoom
    const root = window.__can.root
    root.updateWorldMatrix(true, true)
    const box = new (root.position.constructor)()
    // the can's middle: its world bounding box centre, from the meshes
    let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]
    root.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], b.min.getComponent(i)); max[i] = Math.max(max[i], b.max.getComponent(i)) } } })
    const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
    const radius = (max[0] - min[0]) / 2
    room.setTool('pistol_9mm')
    // the shooter 3 m behind (+z) looking along -z: its right is +x, so the round lands on the can's right side
    const target = [c[0] + radius * 0.6, c[1], c[2]]
    room.look([target[0], target[1], target[2] + 3], target)
    room.waitUntilReady()
    const p0 = root.position.clone(), q0 = root.quaternion.clone()
    const status = room.use()
    window.__p0 = p0; window.__q0 = q0
    return { status, c, radius: +radius.toFixed(4), box }
  })
  await page.waitForTimeout(1500)
  const after = await page.evaluate(() => {
    const root = window.__can.root
    const d = root.position.clone().sub(window.__p0)
    const angle = 2 * Math.acos(Math.min(1, Math.abs(window.__q0.clone().invert().multiply(root.quaternion).w)))
    const log = window.__testRoom.log.entries({ type: 'shoot' }).at(-1)?.text
    return { dx: +d.x.toFixed(3), dy: +d.y.toFixed(3), dz: +d.z.toFixed(3), turnedDeg: +(angle * 180 / Math.PI).toFixed(1), log }
  })
  results.push({ can: id, status: r.status, radius: r.radius, ...after, newErrors: errors.slice(errorsBefore) })
}
for (let k = 0; k < 3; k++) await shootCan(k)
if (prints) {
  await page.evaluate(() => {
    const room = window.__testRoom
    room.setTool('hand')
    const p = window.__can.root.position
    room.look([p.x + 0.9, 0.9, p.z + 1.4], [p.x - 0.2, 0.05, p.z - 0.3])
    const canvas = room.webgl.domElement
    const keep = new Set(); for (let e = canvas; e; e = e.parentElement) keep.add(e)
    for (const e of document.body.querySelectorAll('*')) if (!keep.has(e) && !e.contains(canvas)) e.style.visibility = 'hidden'
  })
  await page.waitForTimeout(1200)
  mkdirSync(prints, { recursive: true })
  await page.screenshot({ path: join(prints, 'lata-empurrada-pr393.png') })
}
// a character, if the catalogue has one
const character = ids.find((id) => /mannequin|dummy|character|person|npc|human|zombie|boneco/i.test(id))
let characterResult = null
if (character) {
  const errorsBefore = errors.length
  characterResult = await page.evaluate((character) => {
    const room = window.__testRoom
    const s = room.spawn(character, [6, 0, 10], 0)
    return s.objectId
  }, character)
  await page.waitForTimeout(2000)
  const status = await page.evaluate(() => {
    const room = window.__testRoom
    room.setTool('pistol_9mm')
    room.look([6, 1.3, 13], [6, 1.2, 10])
    room.waitUntilReady()
    return room.use()
  })
  await page.waitForTimeout(1500)
  const log = await page.evaluate(() => window.__testRoom.log.entries({ type: 'shoot' }).at(-1)?.text)
  characterResult = { id: character, objectId: characterResult, status, log, newErrors: errors.slice(errorsBefore) }
}
const report = { label, results, characterResult, errors }
console.log(JSON.stringify(report, null, 1))
writeFileSync(`push-${label}.json`, JSON.stringify(report, null, 1))
console.log('http errors:', missing.size, [...missing].slice(0, 5).join(' '))
await browser.close()
