// Prints of the fighting guard and of three blows of the characters area's mannequin (the guard, the jab, the cross and the two-handed shove at the moment of contact), on the man, the
// woman and the child, each from the front, the side and above, in one PNG per body and pose (three tiles). Then the phases of the hook, the uppercut and the shove on the man at
// each skill level (the loaded pose at the end of the set-up, the drive with the hips ahead of the fist, the impact, the way back) and the guard at the top of a breath. Software GL, file:// with the network blocked, like mannequin.mjs.
// Then every blow of each classic combination (1-2, 1-1-2, 1-2-3, 1-2-3-2, 1-6-3-2, 1-2-5-2) at its impact, on the man, at each skill level.
// Run: node build.mjs && node guarda.mjs   (GUARDA_OUT=<dir> chooses where the prints go, default shots/guarda; GUARDA_PART=combos prints only the combinations). The mannequin area has no first-person camera: the arms of the
// first-person view are the people package's (`first-person-clips.json`), not this body's, so §5's first-person print belongs to that PR.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { skeleton as pure } from '../../packages/game-characters/dist/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const page = join(here, 'dist/sala-personagens.html')
const out = process.env.GUARDA_OUT ?? join(here, 'shots/guarda')
if (!existsSync(page)) {
  console.log('guarda: no room page (run node build.mjs): skipped')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('guarda: playwright not found: skipped')
  process.exit(0)
}
const opened = await openRoomPage({ chromium, pageFile: page, query: '?area=mannequin_area' })
const { page: tab } = opened
/** @param {(...args: any[]) => any} fn @param {any} [arg] */
const run = (fn, arg) => tab.evaluate(fn, arg)
/** The time of the first key with this label, or of the first event of this type, in the strike as the room plays it at a skill level. */
const phaseAt = (/** @type {string} */ id, /** @type {'untrained' | 'trained'} */ skill, /** @type {string} */ label) => {
  const animation = pure.composeStrikes([id], skill)
  if (label === 'impact') return /** @type {number} */ (animation.events.find((/** @type {{ type: string }} */ e) => e.type === 'impact')?.t)
  const keys = animation.keys.filter((/** @type {{ label?: string }} */ k) => k.label !== undefined)
  const k = animation.keys.findIndex((/** @type {{ label?: string }} */ key) => key.label === label)
  // the way back: half way through the retraction
  if (label === 'back') return ((keys.find((/** @type {{ label?: string }} */ key) => key.label === 'retraction')?.t ?? 0) + animation.duration) / 2
  return animation.keys[k].t
}
/** @type {[string, 'untrained' | 'trained'][]} */
const SKILLS = [['sem-treino', 'untrained'], ['treinado', 'trained']]
/** @type {[string, string][]} */
const STRIKES = [['jab', 'jab'], ['direto', 'punch_right'], ['gancho', 'hook'], ['uppercut', 'uppercut'], ['uppercut-frente', 'uppercut_lead'], ['empurrao', 'shove_two_hands']]
/** @type {[string, string][]} */
const PHASES = [['1-carregado', 'drive'], ['2-impulso', 'throw'], ['3-impacto', 'impact'], ['4-volta', 'back']]
/** The front kick has no drive or throw: its chamber, the impact, the recovery and the way back. @type {[string, string][]} */
const KICK_PHASES = [['1-recolhe', 'strike'], ['2-impacto', 'impact'], ['3-recupera', 'recover'], ['4-volta', 'back']]
const timeOf = (/** @type {string} */ id, /** @type {string} */ type) => /** @type {number} */ (pure.BODY_ANIMATIONS.find((/** @type {{ id: string }} */ a) => a.id === id)?.events.find((/** @type {{ type: string }} */ e) => e.type === type)?.t)
/** @type {[string, string, number][]} */
const POSES = [['guarda', 'fight_guard', 0], ['jab', 'jab', timeOf('jab', 'impact')], ['direto', 'punch_right', timeOf('punch_right', 'impact')], ['uppercut-frente', 'uppercut_lead', timeOf('uppercut_lead', 'impact')], ['empurrao', 'shove_two_hands', timeOf('shove_two_hands', 'impact')]]
/** @type {[string, string][]} */
const BODIES = [['homem', 'average_m'], ['mulher', 'average_f'], ['crianca', 'child']]
/** @type {[string, number, number[]][]} */
const VIEWS = [['frente', 0, [0, 0, 1]], ['lado', -Math.PI / 2, [0, 0, 1]], ['cima', 0, [0, 1, 0.0001]]]
const SIZE = 700
try {
  await run((id) => {
    const room = /** @type {any} */ (window).__testRoom
    room.clear()
    room.openArea(id)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) /** @type {HTMLElement} */ (element).style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  }, 'mannequin_area')
  await tab.waitForTimeout(2000)
  await run(() => { const m = /** @type {any} */ (window).__mannequin; m.setRowPlays(false); m.setRowVisible(false); m.setStageVisible(true, false); m.stage.setLayers({}) })
  const viewport = tab.viewportSize() ?? { width: 1600, height: 900 }
  const clip = { x: Math.round((viewport.width - SIZE) / 2), y: Math.round((viewport.height - SIZE) / 2), width: SIZE, height: SIZE }
  /** One PNG of the stage body at `t` of `id`, three tiles (front, side, above). @param {string} bodyId @param {string} id @param {number} t @param {string} file */
  const print = async (bodyId, id, t, file) => {
    await run(([s, at]) => { const m = /** @type {any} */ (window).__mannequin; m.select(s); m.seek(at) }, [id, t])
    await tab.waitForTimeout(400)
    const tiles = []
    for (const [, yaw, direction] of VIEWS) {
      await run((y) => /** @type {any} */ (window).__mannequin.turn(y), yaw)
      const pelvis = await run(() => { const n = /** @type {any} */ (window).__mannequin.stage.nodes.get('pelvis'); const p = n.getWorldPosition(new n.position.constructor()); return [p.x, p.y, p.z] })
      const height = bodyId === 'child' ? 1.6 : 2.4
      const fov = 12
      const distance = height / 2 / Math.tan((fov * Math.PI) / 360)
      const length = Math.hypot(...direction)
      const target = [pelvis[0], bodyId === 'child' ? 0.62 : 0.92, pelvis[2]]
      await run(([e, t, f]) => /** @type {any} */ (window).__testRoom.setDebugCamera({ position: e, target: t, fov: f }), [target.map((v, k) => v + (direction[k] / length) * distance), target, fov])
      await tab.waitForTimeout(600)
      tiles.push((await tab.screenshot({ clip })).toString('base64'))
    }
    const composer = await opened.context.newPage()
    const png = await composer.evaluate(async (/** @type {string[]} */ data) => {
      const images = await Promise.all(data.map((/** @type {string} */ b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
      const first = /** @type {HTMLImageElement} */ (images[0])
      const canvas = document.createElement('canvas')
      canvas.width = first.width * images.length
      canvas.height = first.height
      const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
      images.forEach((image, k) => context.drawImage(/** @type {HTMLImageElement} */ (image), k * first.width, 0))
      return canvas.toDataURL('image/png').split(',')[1]
    }, tiles)
    await composer.close()
    const { writeFileSync } = await import('node:fs')
    writeFileSync(join(out, file), Buffer.from(/** @type {string} */ (png), 'base64'))
    console.log(`guarda: ${file}`)
  }
  const onlyCombos = process.env.GUARDA_PART === 'combos'
  if (!onlyCombos) for (const [bodyName, bodyId] of BODIES) {
    await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), bodyId)
    for (const [poseName, id, t] of POSES) await print(bodyId, id, t, `${poseName}-${bodyName}.png`)
  }
  // the phases of every strike and of the kick on the man, at each skill level, and the guard idle out and in its breath
  await run((b) => /** @type {any} */ (window).__mannequin.setBody(b), 'average_m')
  if (!onlyCombos) await print('average_m', 'fight_guard', 0, 'guarda-expirando-homem.png')
  if (!onlyCombos) await print('average_m', 'fight_guard', 1.5, 'guarda-inspirando-homem.png')
  if (!onlyCombos) for (const [skillName, skill] of SKILLS) {
    await run((level) => /** @type {any} */ (window).__mannequin.setSkill(level), skill)
    for (const [strikeName, id] of STRIKES) for (const [phaseName, label] of PHASES) await print('average_m', id, phaseAt(id, skill, label), `${strikeName}-${skillName}-${phaseName}-homem.png`)
    for (const [phaseName, label] of KICK_PHASES) await print('average_m', 'front_kick', phaseAt('front_kick', skill, label), `chute-${skillName}-${phaseName}-homem.png`)
  }
  // every blow of each combination at its impact (the free hand at the chin, the hips turned towards the blow), the room's composition at each skill level
  for (const [skillName, skill] of SKILLS) {
    await run((level) => /** @type {any} */ (window).__mannequin.setSkill(level), skill)
    for (const combo of pure.COMBOS) {
      const impacts = pure.composeStrikes(combo.strikes, skill).events.filter((/** @type {{ type: string }} */ e) => e.type === 'impact')
      for (let k = 0; k < impacts.length; k++) await print('average_m', combo.id, impacts[k].t, `combo-${combo.numbers}-${skillName}-${k + 1}-${combo.numbers.split('-')[k]}-homem.png`)
    }
  }
  await run((level) => /** @type {any} */ (window).__mannequin.setSkill(level), pure.DEFAULT_SKILL)
  if (opened.errors.length) console.log(`guarda: page errors: ${opened.errors.slice(0, 3).join(' | ')}`)
} finally {
  await opened.browser.close()
}
