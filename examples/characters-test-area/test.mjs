// Checks the build output (the bundle carries the mannequin area and none of the old characters module, and the room page carries it with the boot that opens the area), then records the player body's
// locomotion with Playwright (Chromium, software GL, file:// with the network blocked): walk, run and crouch strips and the foot numbers (locomotion.mjs). The old bodies (13 undead types, the professions) are not on this page any more.
// Prints and shots/index.json go to examples/characters-test-area/shots (the PNGs are not tracked, see .gitignore; index.json is). The sheets and what they are for: tools/check-area/contact-sheet.mjs.
// Run: node build.mjs && node test.mjs
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createSheetRecorder, openRoomPage } from '../../tools/check-area/contact-sheet.mjs'
import { recordPlayerLocomotion } from './locomotion.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const bundle = join(here, 'dist/characters-area.js')
const page = join(here, 'dist/sala-personagens.html')
if (!existsSync(bundle)) throw new Error('dist/characters-area.js missing: run node build.mjs')
const code = readFileSync(bundle, 'utf8')
if (!code.includes('mannequin_area')) throw new Error('the bundle does not carry the mannequin_area module')
// the old characters module (25 bodies, its scenarios and checks) is not on this page: nothing of it may ride in the bundle
for (const id of ['characters_area', 'hit_preset', 'death_rule', 'region_x_caliber', 'benchmark_1000']) {
  if (code.includes(id)) throw new Error(`the bundle still carries "${id}" of the old characters module`)
}
if (existsSync(page) && !readFileSync(page, 'utf8').includes('CharactersArea.loadInto(window.__testRoom)')) throw new Error('dist/sala-personagens.html does not boot the area')
if (!existsSync(page)) {
  console.log('ok: bundle (no room page: build examples/test-room first)')
  process.exit(0)
}
console.log('ok: bundle and room page')

const require = createRequire(import.meta.url)
const { chromium } = /** @type {Partial<typeof import('playwright')>} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean) ?? {})
if (!chromium) {
  console.log('ok: bundle and room page (playwright not found: contact sheets skipped)')
  process.exit(0)
}

const opened = await openRoomPage({ chromium, pageFile: page })
try {
  const recorder = createSheetRecorder({ page: opened.page, context: opened.context, outDir: join(here, 'shots'), area: 'characters', seed: 'none (the player body only)', catalogue: { count: 0, source: 'none: the page has no catalogue, the player body is recorded by locomotion.mjs' } })
  let number = 0
  // the player body: walk, run, crouch strips and the foot numbers at 0 to 7 m/s (T0.1 and T0.2)
  const player = await recordPlayerLocomotion({ opened, outDir: join(here, 'shots'), firstNumber: number, recorder })
  const summary = recorder.finish({ playerStrips: player.strips, gaps: [] })
  if (opened.external.length) throw new Error(`a request left the page: ${opened.external.slice(0, 3).join(', ')}`)
  process.exitCode = summary.exitCode
} finally {
  await opened.browser.close()
}
// the anatomical mannequin (spec 027): its prints in shots/mannequin, on a page of their own
if (!process.env.SKIP_MANNEQUIN) await import('./mannequin.mjs')
// the interactions between two mannequins: each interaction, two pairs, side, third and first person, in shots/interactions
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_INTERACTIONS) await import('./interactions.mjs')
// the fighting guard and three blows of the mannequin (front, side, above; man, woman, child): shots/guarda
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_GUARDA) await import('./guarda.mjs')
// blows to the body in the play mode (the stomach and the ribs, the low guard, the reactions, the first-person dip): shots/golpes-baixo
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_GOLPES_BAIXO) await import('./golpes-baixo.mjs')
// a fighter struck at from the side or behind pivots to face the player (0.3 s a quarter turn): shots/giro
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_GIRO) await import('./giro.mjs')
// kicks in the play mode (front, side, roundhouse and sweep, both legs; the defences, the reactions, the fall and the getting up, a fighter's kick at the player): shots/chutes
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_CHUTES) await import('./chutes.mjs')
// knockouts (a bout of two bodies about to the knockout, the player knocking a body out backwards and sideways, the player knocked out in both cameras): shots/nocaute
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_NOCAUTE) await import('./nocaute.mjs')
// shoves (a weak one stumbling in steps, a strong one falling with the hands out, a lateral one, a guard resisting, a fighter shoving the player in both cameras): .omc/empurrao/shots
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_EMPURRAO) await import('./empurrao.mjs')
// bumps on a street of walkers (the flow from above with 10 and 30, two shoulders brushing, the player running into a walker in both cameras, the one bumped looking) and the cost of 10/30/60: .omc/esbarroes
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_ESBARROES) await import('./esbarroes.mjs')
// the player's punch, kick, sweep and shove on the walkers of the street (the reaction, the fall, back in the flow; first and third person): .omc/golpes-rua
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_GOLPES_RUA) await import('./golpes-rua.mjs')
// the shoulder bump (two bodies twisting chest and head, arms by the body, light and medium, close third person; the three things done after it; the player bumping in both cameras): .omc/esbarrao-ombro
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_ESBARRAO_OMBRO) await import('./esbarrao-ombro.mjs')
// lying down with C twice, crawling, getting up, the dive and a shove from behind ending prone (first, third person and side): .omc/chao-c-duplo
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_DEITAR) await import('./deitar.mjs')
// the falls and the rises after them (a sweep, knockouts to the back and the side, shoves back and to the side, a bump), the player's body in both cameras: QUEDAS_OUT or shots/quedas
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_QUEDAS) await import('./quedas.mjs')
// the arms of the player's body while the view looks down, level and up (they go on hanging, the trunk bows alone), standing and walking, both cameras: .omc/olhar-baixo
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_OLHAR_BAIXO) await import('./olhar-baixo.mjs')
// the free walk in third person (Shift+S turns and runs to the camera) and the camera recentred behind the body: shots/terceira-livre
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_TERCEIRA_LIVRE) await import('./terceira-livre.mjs')
// the planted foot of the side step and the side run (stage, close, and the play mode with and without the guard, first and third person), the child's roll and guard: shots/pe-apoio
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_PE_APOIO) await import('./pe-apoio.mjs')
// the sweep (J) on the old man: the contact lands and the fall follows (fails when not), close prints in third and first person: shots/rasteira
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_RASTEIRA) await import('./rasteira.mjs')
// the player shoved from behind falls onto the hands, first and third person: shots/jogador-cai
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_JOGADOR_CAI) await import('./jogador-cai.mjs')
// the first-person view of the player felled never snaps nor turns past 60 degrees: shots/camera-queda
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_CAMERA_QUEDA) await import('./camera-queda.mjs')
// kicking a body on the floor (the stomp and the low kick; fails when one does not land), third and first person: shots/chute-no-chao
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_CHUTE_NO_CHAO) await import('./chute-no-chao.mjs')
// the region of the body under the aim, read on the screen (fails when it is not the one aimed at), first and third person: shots/mira
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_MIRA) await import('./mira.mjs')
// the cold opening of the play mode: the time to the first playable frame and to everything ready, in shots/abertura
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_ABERTURA) await import('./abertura.mjs')
// the ground clips (crouch, kneel, sit): the man, the woman and the child in each held posture, front, side and three quarters, in shots/ground
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_GROUND) await import('./ground.mjs')
// the mannequin's hair cuts: every cut of each body in shots/mannequin-hair, and the toe-touch with the hair falling
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_MANNEQUIN_HAIR) await import('./mannequin-hair.mjs')
// the mannequin's face by sex and age: front, three quarters and side of a man, a woman and the child, bald, with hair and with the jaw open (shots/mannequin-face)
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_MANNEQUIN_FACE) await import('./mannequin-face.mjs')
// the levels of the body (skin, translucent skin, bones of BodyParts3D): one sheet per level and body in shots/anatomy, front, side and back, at rest and walking
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_ANATOMY) await import('./anatomy-levels.mjs')
// the body groups of the mannequin area (heights, ages, fat, muscle): front and side prints of each group's row, walking and bent to the toes
if (!process.env.SKIP_VARIACOES) await import('./variacoes.mjs')
// the mannequin as the player's body (play mode): the strikes, the pair and the bodies standing about, in shots/play
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_PLAY) await import('./play.mjs')
// the mannequin as the room's body from the start: the room's punch and kick through it, first and third person, in shots/default-body
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_DEFAULT_BODY) await import('./default-body.mjs')
// the player body's jump, landing, head pitch and the first-person look down, in shots/play
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_BODY_VIEWS) await import('./body-views.mjs')
// the player body's sideways gaits (side step, side run, diagonal, backwards), in shots/side
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_SIDE) await import('./side.mjs')
// right-handed and left-handed fighters: the guards side by side, the blows and the kicks of each, a bout of a left-handed against a right-handed fighter (prints, CLAUDE.md §5)
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_CANHOTO) await import('./canhoto.mjs')
// the player's combo from clicks in a row (jab, cross, hook, uppercut), close frames at each seam, right- and left-handed, first and third person, in .omc/combo-jogador/shots
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_COMBO) await import('./combo.mjs')
// the weak points of the fight (defence by reading, early dodge, aim cone, pain hand, roundhouse hip, pivot pelvis), first and third person, in .omc/pontos-fracos
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_PONTOS_FRACOS) await import('./pontos-fracos.mjs')
// the street crowd drawn on the GPU (baked skinning, instanced bones): the step time and draw calls by crowd size, in .omc/hordas-gpu
// here only the prints: the perf phase re-runs itself under the machine's measure lock and exits, so it is run by hand (HORDAS_PHASES=perf node hordas-gpu.mjs)
if (!process.env.SKIP_MANNEQUIN && !process.env.SKIP_HORDAS_GPU) {
  process.env.HORDAS_PHASES ??= 'bake,compare,crouch,rua'
  await import('./hordas-gpu.mjs')
}
