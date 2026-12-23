// The player's punches by region (owner, 2026-12-22: "é por região mesmo", "eu mirei em baixo e não abaixamos para acertar lá"), recorded in the browser at the contact: the head, the chest, the belly, the
// ribs, the hips, a thigh and a shin, in first and third person and from the side (CLAUDE.md §5). Prints go to examples/characters-test-area/shots/socos-regiao/ (or SOCOS_OUT), with a sheet.png per view.
// Run: node build.mjs && node socos-regiao.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.SOCOS_OUT ?? join(here, 'shots/socos-regiao')
if (!existsSync(page)) {
  console.log('socos-regiao: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('socos-regiao: playwright not found: skipped')
  process.exit(0)
}
const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** @type {{ file: string, view: string, note: string }[]} */
const prints = []
const ID = 'average_f'
/** Region, punch, height looked at (metres, on her axis) and how far to her left (metres). @type {[string, string, number, number][]} */
const CASES = [['head', 'jab', 1.52, 0], ['chest', 'punch_right', 1.2, 0], ['stomach', 'jab', 0.99, 0], ['ribs', 'hook', 1.06, -0.12], ['pelvis', 'punch_right', 0.84, 0], ['thigh', 'jab', 0.62, 0.09], ['shin', 'punch_right', 0.3, 0.09]]

try {
  await run(() => {
    const w = /** @type {any} */ (window)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (w.__testRoom.paused) w.__testRoom.resume()
    w.__testRoom.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  })
  await tab.waitForTimeout(1500)
  await run(() => /** @type {any} */ (window).__testRoom.bench('mannequin_area').act('play'))
  await run(async () => {
    const play = /** @type {any} */ (window).__mannequin.play
    for (let i = 0; i < 600 && play.status.includes('montando'); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    await play.ready()
    for (const other of play.others) if (!other.pair) play.cast(other.id, 'untrained')
  })
  await tab.keyboard.down('KeyW')
  await tab.waitForTimeout(250)
  await tab.keyboard.up('KeyW')
  for (const [region, strike, height, beside] of CASES) {
    // thrown in first person, where the look is the aim; the third person and the side show the same held frame
    await run(() => /** @type {any} */ (window).__testRoom.setCameraMode('first'))
    /** @param {number} at */
    const stand = (at) =>
      run(([who, d, h, b]) => {
        const w = /** @type {any} */ (window)
        const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
        const s = Math.sin(body.yaw), c = Math.cos(body.yaw)
        w.__testRoom.look([body.x + s * d, w.__mannequin.play.avatar.eye().y, body.z + c * d], [body.x + c * b, h, body.z - s * b])
      }, [ID, at, height, beside])
    await stand(3.4)
    await tab.waitForFunction(/** @param {string} who */ (who) => { const p = /** @type {any} */ (window).__mannequin.play; const n = p.npcOf(who); return n.hurt === null && n.kick.kicked === null && n.armed < 0.05 && p.avatar.fight.state === 'off' }, ID, { timeout: 90000 })
    await run((who) => /** @type {any} */ (window).__mannequin.play.fightVitals(who)?.reset(), ID)
    await stand(0.68)
    await tab.waitForTimeout(400)
    const contacts = await run((s) => { const p = /** @type {any} */ (window).__mannequin.play; const n = p.fight.contacts; p.act(s); return n }, strike)
    await tab.waitForFunction(/** @param {number} n */ (n) => {
      const w = /** @type {any} */ (window)
      if (w.__mannequin.play.fight.contacts <= n) return false
      w.__testRoom.pause()
      return true
    }, contacts, { timeout: 30000, polling: 'raf' })
    const note = await run(() => { const p = /** @type {any} */ (window).__mannequin.play; const a = p.avatar; return `${a.fight.strike} -> ${p.fight.punch?.region ?? 'air'}, short ${((a.aimed?.shortBy ?? 0) * 100).toFixed(1)} cm, down ${a.stooped.toFixed(2)}` })
    for (const view of ['1a', '3a', 'lado']) {
      await run((m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), view === '1a' ? 'first' : 'third')
      if (view === 'lado')
        await run((who) => {
          const w = /** @type {any} */ (window)
          const me = w.__mannequin.play.avatar.root.position
          const body = w.__mannequin.play.others.find((/** @type {any} */ other) => other.id === who && !other.pair)
          const x = (me.x + body.x) / 2, z = (me.z + body.z) / 2
          const l = Math.hypot(body.x - me.x, body.z - me.z) || 1
          const ux = (body.x - me.x) / l, uz = (body.z - me.z) / l
          w.__testRoom.setDebugCamera({ position: [x - uz * 1.7, 1.2, z + ux * 1.7], target: [x, 0.9, z], fov: 60 })
        }, ID)
      await tab.waitForTimeout(700)
      const file = `${view}-${region}.png`
      await tab.screenshot({ path: join(out, file) })
      prints.push({ file, view, note: `${region}: ${note}` })
      await run(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
    }
    console.log(`socos-regiao: ${region}: ${note}`)
    await run(() => /** @type {any} */ (window).__testRoom.resume())
  }
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  if (opened.errors.length) console.log(`socos-regiao: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
  // one sheet: a row per view
  const sheet = await opened.browser.newPage({ viewport: { width: 1960, height: 760 } })
  const cells = ['1a', '3a', 'lado'].flatMap((view) => prints.filter((print) => print.view === view)).map(({ file, note }) => `<figure><img src="data:image/png;base64,${readFileSync(join(out, file)).toString('base64')}"><figcaption>${note}</figcaption></figure>`)
  await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(7,1fr);font:11px sans-serif}figure{margin:0}img{width:100%;height:225px;object-fit:cover}</style>${cells.join('')}`)
  await sheet.screenshot({ path: join(out, 'sheet.png') })
  writeFileSync(join(out, 'index.json'), `${JSON.stringify(prints, null, 2)}\n`)
  console.log(`socos-regiao: ${prints.length} prints in ${out}`)
} finally {
  await opened.browser.close()
}
