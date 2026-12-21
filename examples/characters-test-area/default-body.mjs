// The room's body on the mannequin page, recorded in the browser: the mannequin is the body from the start (CLAUDE.md §5: first and third person), with the bodies about and the pair,
// without pressing "Jogar"; the first jab on the woman is answered. Prints go to examples/characters-test-area/shots/default-body/ (or DEFAULT_BODY_OUT), index.json lists them with the measures.
// Run: node build.mjs && node default-body.mjs. Software GL, file:// with the network blocked.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.DEFAULT_BODY_OUT ?? join(here, 'shots/default-body')
if (!existsSync(page)) {
  console.log('default-body: no room page (build examples/test-room and run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('default-body: playwright not found: skipped')
  process.exit(0)
}

/** @type {{ file: string, note: string }[]} */
const prints = []
/** @type {Record<string, unknown>} */
const measures = {}

/** Opens the page at `query`, waits until the mannequin is the room's body and its stagings are in. @param {string} query */
const openPage = async (query) => {
  const opened = await openRoomPage({ chromium, pageFile: page, query })
  const tab = opened.page
  await tab.waitForFunction(() => {
    const w = /** @type {any} */ (window)
    return w.__mannequin?.play?.active && w.__testRoom.avatar === w.__mannequin.play.avatar
  }, null, { timeout: 300000, polling: 250 })
  await tab.evaluate(() => /** @type {any} */ (window).__mannequin.play.ready())
  await tab.waitForTimeout(1500)
  // the room's own key help covers the view on a first visit: put away for the prints
  await tab.evaluate(() => {
    for (const el of document.querySelectorAll('div')) if ((el.textContent ?? '').startsWith('Teclas (F1') && el.children.length < 6) /** @type {HTMLElement} */ (el.parentElement ?? el).style.display = 'none'
  })
  /** @param {string} file @param {string} note */
  const shot = async (file, note) => {
    await tab.screenshot({ path: join(out, file) })
    prints.push({ file, note })
    console.log(`default-body: ${file} — ${note}`)
  }
  /** @param {'first' | 'third'} mode */
  const camera = async (mode) => {
    await tab.evaluate((/** @type {string} */ m) => /** @type {any} */ (window).__testRoom.setCameraMode(m), mode)
    await tab.waitForTimeout(600)
  }
  return { ...opened, tab, shot, camera }
}

/** Lets the room run until the player's fighting layer has reached `contacts` contacts, then holds it there (paused) for the print. @param {any} tab @param {number} contacts */
const atContact = async (tab, contacts) => {
  await tab.waitForFunction((/** @type {number} */ n) => /** @type {any} */ (window).__mannequin.play.avatar.fight.contacts >= n, contacts, { timeout: 20000, polling: 'raf' }).catch(async () => {
    console.log('default-body: the contact never came', JSON.stringify(await strikeLog(tab)))
    throw new Error('no contact')
  })
  await tab.evaluate(() => /** @type {any} */ (window).__testRoom.pause())
  await tab.waitForTimeout(700)
}
/** A print from the side of the player and the body `who` (the room's debug camera), where the arm or the leg and what it reaches are seen. @param {any} tab @param {(file: string, note: string) => Promise<void>} shot @param {string} file @param {string} note @param {string} who */
const sideShot = async (tab, shot, file, note, who) => {
  await tab.evaluate((/** @type {string} */ id) => {
    const w = /** @type {any} */ (window)
    const room = w.__testRoom
    const [px, , pz] = room.playerPosition
    const found = w.__mannequin.play.others.find((/** @type {any} */ o) => o.id === id && !o.pair)
    const target = found.position ?? { x: found.x, z: found.z }
    const dx = target.x - px
    const dz = target.z - pz
    const length = Math.hypot(dx, dz) || 1
    const mx = (px + target.x) / 2
    const mz = (pz + target.z) / 2
    room.setDebugCamera({ position: [mx - (dz / length) * 2.6, 1.1, mz + (dx / length) * 2.6], target: [mx, 1.0, mz], fov: 40 })
  }, who)
  await tab.waitForTimeout(700)
  await shot(file, note)
  await tab.evaluate(() => /** @type {any} */ (window).__testRoom.setDebugCamera(null))
}
const resume = (/** @type {any} */ tab) => tab.evaluate(() => /** @type {any} */ (window).__testRoom.resume())
const strikeLog = (/** @type {any} */ tab) => tab.evaluate(() => /** @type {any} */ (window).__testRoom.log.entries({ type: 'strike' }).map((/** @type {any} */ e) => ({ text: e.text, impactIn: e.data?.impactIn })))

// the mannequin area: the mannequin with the bodies about and the pair, and the first jab on the woman
{
  const { tab, shot, camera, browser, errors } = await openPage('?area=mannequin_area')
  const state = await tab.evaluate(() => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    return { body: w.__testRoom.avatar === play.avatar, bodies: play.others.filter((/** @type {any} */ o) => !o.pair).length, pair: play.others.filter((/** @type {any} */ o) => o.pair).length, prewarmed: play.prewarmed, status: play.status }
  })
  measures.mannequinArea = state
  await camera('third')
  await shot('07-mannequin-third-standing.png', 'mannequin area, third person, standing among the bodies about, without pressing Jogar')
  await camera('first')
  await shot('08-mannequin-first-standing.png', 'mannequin area, first person, standing')
  // the first jab on the woman: she stands within reach of it, looking at the player; the staging was asked while the mode was laid
  await tab.evaluate(() => {
    const w = /** @type {any} */ (window)
    const play = w.__mannequin.play
    const all = play.others
    const body = all.find((/** @type {any} */ o) => o.id === 'average_f' && !o.pair)
    const rest = all.filter((/** @type {any} */ o) => o !== body)
    const cx = rest.reduce((/** @type {number} */ s, /** @type {any} */ o) => s + o.x, 0) / rest.length
    const cz = rest.reduce((/** @type {number} */ s, /** @type {any} */ o) => s + o.z, 0) / rest.length
    const dx = body.x - cx
    const dz = body.z - cz
    const length = Math.hypot(dx, dz) || 1
    const d = play.strikeReach('jab') - 0.1
    const eye = play.avatar.eye().y
    w.__testRoom.look([body.x + (dx / length) * d, eye, body.z + (dz / length) * d], [body.x, Math.min(1.3, eye), body.z])
  })
  await tab.waitForTimeout(2500)
  await camera('third')
  const before = await tab.evaluate(() => /** @type {any} */ (window).__mannequin.play.fight)
  await tab.evaluate(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
  await atContact(tab, 1)
  // a moment after the contact, where her answer (the dodge, the block, the flinch) shows
  await resume(tab)
  await tab.waitForTimeout(250)
  await tab.evaluate(() => /** @type {any} */ (window).__testRoom.pause())
  await tab.waitForTimeout(700)
  await shot('09-first-jab-on-woman-third.png', 'the first jab on the woman, third person, a moment after the contact: her answer')
  await sideShot(tab, shot, '09b-first-jab-on-woman-side.png', 'the same moment from the side (debug camera): the jab and her answer', 'average_f')
  const after = await tab.evaluate(() => {
    const play = /** @type {any} */ (window).__mannequin.play
    return { fight: play.fight, woman: { state: play.npcOf('average_f').state, outcome: play.npcOf('average_f').outcome, temperament: play.npcOf('average_f').temperament } }
  })
  measures.firstJab = { before, after }
  await resume(tab)
  await tab.waitForTimeout(3500)
  await camera('first')
  await tab.evaluate(() => /** @type {any} */ (window).__mannequin.play.act('jab'))
  await atContact(tab, 2)
  await resume(tab)
  await tab.waitForTimeout(250)
  await tab.evaluate(() => /** @type {any} */ (window).__testRoom.pause())
  await tab.waitForTimeout(700)
  await shot('10-second-jab-on-woman-first.png', 'the second jab on the woman, first person, a moment after the contact')
  await resume(tab)
  measures.mannequinErrors = errors
  await browser.close()
}

writeFileSync(join(out, 'index.json'), JSON.stringify({ prints, measures }, null, 2))
console.log(JSON.stringify(measures, null, 1))
process.exit(0)
