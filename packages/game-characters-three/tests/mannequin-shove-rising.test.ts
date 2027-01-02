import * as THREE from 'three'
import { expect, it } from 'vitest'

import { drawnDepth } from './helpers/drawn-depth'
import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The shove of a body that is nearly on its feet: it goes back down between the palms, and from the frames before the contact until the arms are back neither hand goes into the skin drawn (the page, 2026-12-25:
 * 76 to 99 mm in the chest of elder_m three to eight frames after the contact).
 */
const IN = 0.03
const AWAY = 0.7
/** The frames of the shove before which the hands are far from anybody. */
const FROM = 24
const LEAST_FRAMES = 60
const CASES = [['elder_m', 'first'], ['average_f', 'third']] as const
/** The height of the hips as it is shoved, of the standing body's. */
const SHARES = [0.6, 0.8, 0.97] as const

const EVERY = CASES.flatMap(([id, camera]) => SHARES.map((share) => [id, camera, share] as const))
const TITLE = '%s shoved (%s person) with its hips at %f of standing: the hands stay out of it'

const shoved = async (id: (typeof CASES)[number][0], camera: (typeof CASES)[number][1], share: number): Promise<void> => {
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, avatar } = bench
  const { phase, fell, reset } = fellerOf(bench, id)
  room.setCameraMode(camera)
  await fell()
  frames(900, () => phase() === 'rise')
  const root = room.scene.getObjectByName(`play-${id}`)!
  const at = (joint: string): THREE.Vector3 => root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const { skeleton } = play.npcOf(id)!
  const standing = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  frames(400, () => phase() !== 'rise' || at('pelvis').y >= share * standing)
  expect(phase()).toBe('rise')
  reset()
  const chest = at('thoracic')
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3(px - chest.x, 0, pz - chest.z).setLength(AWAY).add(chest)
  room.look([from.x, avatar().eye().y, from.z], [chest.x, chest.y, chest.z])
  frames(1)
  const { landed } = play.shoves
  expect(play.shove()).toBe(true)
  let contact = -1
  let most = { depth: 0, part: '-', frame: 0 }
  const deep: string[] = []
  for (let i = 0; i < 90 && (i < LEAST_FRAMES || avatar().fight.state === 'strike'); i++) {
    frames(1)
    if (contact < 0 && play.shoves.landed > landed) contact = i
    if (i < FROM) continue
    const hands = (['L', 'R'] as const).map((side) => drawnDepth(avatar().mannequin.nodes.get(`wrist${side}`)!, root))
    for (const hand of hands) if (hand.depth > most.depth) most = { ...hand, frame: i }
    deep.push(`${i === contact ? '| ' : ''}${hands.map(({ depth }) => (depth * 1000).toFixed(0)).join('/')}`)
  }
  const row = `${id} ${camera} ${(share * 100).toFixed(0)}%: ${contact < 0 ? 'MISSED' : `landed ${contact}`} (${phase()}), most ${(most.depth * 1000).toFixed(0)} mm in ${most.part} at ${most.frame}: ${deep.join(' ')}`
  console.log(`shove rising: ${row}`)
  expect(contact, row).toBeGreaterThan(0)
  expect(most.depth, row).toBeLessThan(IN)
}

it.each(EVERY)(TITLE, shoved, 600000)

/** 60 frames a second and every fifth one four times as long, as a page that stutters. */
const UNEVEN = -15

/**
 * Face down and still coming up off the floor (the page, 2026-12-27: in the third person the palms came onto average_f, the shove was not counted and she went on rising). Each case: where the player stands,
 * past the hips along the legs or beside the middle of the trunk (metres), the frames of her rise as the shove is pressed, and the frames a second.
 */
const PRONE = [
  ['feet', 1.1, 54, 60],
  ['feet', 1.1, 54, 30],
  ['right', 0.7, 54, 60],
  ['right', 0.7, 54, 30],
  // a knuckle was on her with the middle of the palm 30 to 33 mm over the hollow beside: not counted
  ['feet', 1, 47, 60],
  ['feet', 1.2, 61, 60],
  ['right', 0.6, 52, 60],
  ['right', 0.8, 89, 60],
  // the palms were on her the frame before and off again by the end of the long one the contact was in: not counted (the page: 8 to 11 mm for five frames, 36 mm in the last)
  ['feet', 0.96, 48, 15],
  ['feet', 1.1, 62, 15],
  ['feet', 1.1, 54, 20],
  ['feet', 0.96, 48, UNEVEN],
] as const
/**
 * The most the middle knuckle of the nearer hand may be from the skin drawn in the frame of the contact (or, in the slow ones, the one before it), metres: the 3 cm a palm counts from and the 1.5 cm the joint is deep in the hand (logged 2026-12-27:
 * 16 to 38 mm).
 */
const KNUCKLE_OFF = 0.045
/** In these the contact is over by the end of its frame: the hand is measured in the one before it too. */
const SLOW: readonly number[] = [15, 20, UNEVEN]
/** For how many of those frames the player stands there. */
const PLACED_FOR = 30
let fallsReady = false

it.each(PRONE)('average_f face down and getting up, shoved from her %s at %f m, %i frames into it, in the third person at %i fps: it lands and she goes back down', async (from, away, rising, rate) => {
  const id = 'average_f'
  // the clips of her falls are kept from one bench to the next: with none yet she only stumbles from the first shove
  if (!fallsReady) await fellerOf(await openPunchBench({ perTest: true }), id).fell('shove')
  fallsReady = true
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, avatar, standAt, placeOf, drawnGap } = bench
  const { phase, node: at } = fellerOf(bench, id)
  const run = (seconds: number, each: () => void = () => undefined, until: () => boolean = () => false): void => {
    for (let t = 0, i = 0; t < seconds - 1e-9 && !until(); i++) {
      const dt = rate === UNEVEN ? (i % 5 === 4 ? 4 / 60 : 1 / 60) : 1 / rate
      t += dt
      room.update(dt)
      each()
    }
  }
  const root = room.scene.getObjectByName(`play-${id}`)!
  room.setCameraMode('third')
  const faceUp = (): number => new THREE.Vector3(0, 0, 1).applyQuaternion(root.getObjectByName('thoracic')!.getWorldQuaternion(new THREE.Quaternion())).y
  // from behind her as she stands there first: she goes down on her face
  play.setKickRoll(() => 0.99)
  standAt(id, 0.6, placeOf(id, 'chest'), 180)
  frames(10)
  play.shove({ impulse: 400 })
  frames(90, () => phase() !== null)
  frames(400, () => phase() === 'lie')
  expect(phase()).toBe('lie')
  expect(faceUp()).toBeLessThan(-0.5)
  frames(400, () => phase() === 'rise')
  frames(rising - PLACED_FOR)
  const hips = at('pelvis'), chest = at('thoracic')
  const along = at('head').sub(hips).setY(0).normalize()
  const place = from === 'feet' ? hips.clone().addScaledVector(along, -away) : hips.clone().add(chest).multiplyScalar(0.5).add(new THREE.Vector3(along.z, 0, -along.x).multiplyScalar(away))
  room.look([place.x, avatar().eye().y, place.z], [chest.x, chest.y, chest.z])
  run(PLACED_FOR / 60)
  expect(phase()).toBe('rise')
  const { landed } = play.shoves
  const { contacts } = play.fight
  expect(play.shove()).toBe(true)
  let off = Infinity
  let before = Infinity
  let after = '-'
  let drawn = '-'
  run(1.6, () => {
    if (off < Infinity) return
    const now = Math.min(...['L', 'R'].map((side) => drawnGap(avatar().mannequin.nodes.get(`middleMCP${side}`)!.getWorldPosition(new THREE.Vector3()).toArray())))
    if (play.fight.contacts === contacts) {
      before = now
      return
    }
    off = SLOW.includes(rate) ? Math.min(now, before) : now
    drawn = `${(now * 1000).toFixed(0)} mm off (${(before * 1000).toFixed(0)} the frame before)`
    after = `${phase()}`
  })
  const row = `from her ${from} at ${away} m, frame ${rising}, ${rate} fps: ${play.shoves.landed > landed ? 'landed' : 'MISSED'}, knuckles ${drawn}, ${after} in that frame`
  console.log(`shove prone: ${row}`)
  expect(play.shoves.landed, row).toBe(landed + 1)
  expect(after, row).not.toBe('rise')
  expect(off, row).toBeLessThan(KNUCKLE_OFF)
}, 600000)
