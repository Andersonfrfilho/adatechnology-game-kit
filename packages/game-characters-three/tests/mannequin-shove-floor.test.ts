import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { drawnDepth } from './helpers/drawn-depth'
import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The shove of a body on the floor or getting up (owner: with somebody in reach the blow lands, and whoever shoves goes down to them): it counts only with a palm on the skin in the frame of the contact, and here both are (the page,
 * 2026-12-25: counted with the palms 61 to 358 mm off, over a body that had moved on since the press). Whole poses, both views, from every side.
 */

/** The most a palm may be from the skin, and how deep a joint of the hand may be in the body, metres (`mannequin-shove-region.test.ts`). */
const ON_SKIN = 0.03
const INSIDE = 0.012
/** The most of the hand drawn that may be in the skin drawn, over the whole blow, metres (`mannequin-shove-close.test.ts`). */
const DRAWN = 0.03
const mm = (m: number): string => (m * 1000).toFixed(0)
const HAND = ['wrist', 'indexMCP', 'middleMCP', 'middlePIP', 'middleDIP'] as const
const SIDES = ['L', 'R'] as const
/** The frames of the blow before which the hands are far from anybody. */
const NEAR = 24
type From = 'head' | 'left' | 'right' | 'feet'
const FROM: readonly From[] = ['head', 'left', 'right', 'feet']
/** Lying (0), or getting up with the hips at this share of their standing height. */
const HIPS = [0, 0.45, 0.6] as const
/** The player's place: past the head, beside the middle of the trunk, or past the hips along the legs, metres. */
const OFF = { head: 0.4, side: 0.65, feet: 0.75 } as const

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

const shoved = async (id: string, view: 'first' | 'third', hips: number, from: From): Promise<{ readonly row: string; readonly landed: boolean; readonly off: number; readonly inside: number; readonly drawn: number }> => {
  const { play, room, frames, avatar, drawnGap } = bench
  const { node, phase, fell, reset } = fellerOf(bench, id)
  const root = room.scene.getObjectByName(`play-${id}`)!
  const { skeleton } = play.npcOf(id)!
  reset()
  frames(900, () => phase() === null)
  room.setCameraMode(view)
  await fell('shove')
  frames(300, () => phase() === 'lie')
  if (hips > 0) {
    frames(200, () => avatar().fight.state === 'off')
    const standing = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
    frames(900, () => phase() === 'rise' && node('pelvis').y >= hips * standing)
    expect(phase()).toBe('rise')
  }
  reset()
  const pelvis = node('pelvis'), chest = node('thoracic'), head = node('head')
  const along = (hips > 0 ? chest.clone().sub(pelvis) : head.clone().sub(pelvis)).setY(0).normalize()
  const across = new THREE.Vector3(along.z, 0, -along.x)
  const middle = pelvis.clone().add(chest).multiplyScalar(0.5)
  const place = from === 'head' ? head.clone().addScaledVector(along, OFF.head) : from === 'feet' ? pelvis.clone().addScaledVector(along, -OFF.feet) : middle.addScaledVector(across, from === 'left' ? OFF.side : -OFF.side)
  room.look([place.x, 1.6, place.z], [chest.x, chest.y, chest.z])
  frames(1)

  const drawn = pure.createPosedSkeleton(skeleton)
  /** The body as it is drawn now, in the world. */
  const read = (into: pure.BodySkin): void => {
    root.updateMatrixWorld(true)
    skeleton.defs.forEach(({ id: name }, j) => {
      const at = root.getObjectByName(name)
      if (!at) return
      drawn.position.set(at.getWorldPosition(new THREE.Vector3()).toArray(), j * 3)
      drawn.orientation.set(at.getWorldQuaternion(new THREE.Quaternion()).toArray(), j * 4)
    })
    into.read({ skeleton, posed: drawn, frame: { x: 0, y: 0, z: 0, yaw: 0 } })
  }
  const palms = pure.createPalmPush(avatar().skeleton)
  const skin = pure.createBodySkin(), stood = pure.createBodySkin()
  const out = new Float64Array(3)
  const palmOf = (side: pure.Side): readonly [number, number, number] => {
    palms.palmAt(avatar().drawn, side, out)
    const [x, y, z] = new THREE.Vector3(...out).applyMatrix4(avatar().root.matrixWorld).toArray()
    return [x, y, z]
  }
  const { landed } = play.shoves
  const { contacts } = play.fight
  const eye = avatar().eye().y
  const pressed = phase()
  expect(play.shove()).toBe(true)
  let thrown = '-', at = '-'
  let contact = -1, inside = 0, deepest = { depth: 0, part: '-', frame: 0 }, low = eye, when = '-'
  let gaps: readonly number[] = []
  for (let i = 0; i < 130 && (contact < 0 || i < contact + 25); i++) {
    read(stood)
    frames(1)
    low = Math.min(low, avatar().eye().y)
    if (contact < 0 && play.fight.contacts > contacts) {
      contact = i
      thrown = avatar().fight.strike ?? '-'
      at = play.fight.punch?.region ?? play.fight.shove?.place ?? '-'
      when = `${phase()}`
      read(skin)
      avatar().root.updateMatrixWorld(true)
      // it answers in the very frame of the contact: as it was just before counts too
      gaps = SIDES.map((side) => Math.min(drawnGap(palmOf(side)), Math.abs(stood.distance(...palmOf(side)))))
      for (const side of SIDES) for (const joint of HAND) {
        const { x, y, z } = avatar().mannequin.nodes.get(`${joint}${side}`)!.getWorldPosition(new THREE.Vector3())
        inside = Math.max(inside, -Math.max(skin.distance(x, y, z), stood.distance(x, y, z)))
      }
    }
    if (contact >= 0 ? i <= contact + 12 : i > NEAR) for (const side of SIDES) {
      const now = drawnDepth(avatar().mannequin.nodes.get(`wrist${side}`)!, root)
      if (now.depth > deepest.depth) deepest = { ...now, frame: i }
    }
  }
  const counted = play.shoves.landed > landed
  const row = `${id} ${view} hips ${hips} from ${from}: ${counted ? 'landed' : 'MISSED'} ${contact} ${thrown} at ${at} (${pressed} -> ${when}), palms ${gaps.map(mm).join('/')} off, joint ${mm(inside)} in, drawn ${mm(deepest.depth)} in ${deepest.part} at ${deepest.frame}, eyes down ${mm(eye - low)}`
  console.log(`shove floor: ${row}`)
  return { row, landed: counted, off: Math.max(...gaps), inside, drawn: deepest.depth }
}

const VIEWS = [['average_f', 'third'], ['elder_m', 'first']] as const
/**
 * DEBT (2026-12-25), only ever smaller: how far the hand drawn still goes into the skin drawn on its way or as the body goes down again under it, metres, by body, hips and side. That body moves its chest up to
 * 83 mm in the frame it is struck in (`fellAgainOf`, as in `mannequin-shove-rising.test.ts`). Before the palms were laid on the skin these counted 23 to 249 mm off it.
 */
const DEBT: Readonly<Record<string, number>> = {
  'average_f 0 head': 0.031,
  'average_f 0.45 head': 0.094,
  'average_f 0.45 left': 0.035,
  'average_f 0.6 left': 0.035,
  'elder_m 0 head': 0.044,
  'elder_m 0 right': 0.041,
  'elder_m 0.45 head': 0.036,
  'elder_m 0.6 left': 0.095,
  'elder_m 0.6 feet': 0.062,
}

describe('the shove of a body on the floor or getting up', () => {
  it.each(VIEWS.flatMap(([id, view]) => HIPS.flatMap((hips) => FROM.map((from) => [id, view, hips, from] as const))))('%s, %s person, hips at %f, from its %s', async (id, view, hips, from) => {
    const { row, landed, off, inside, drawn } = await shoved(id, view, hips, from)
    expect(landed, row).toBe(true)
    expect(off, row).toBeLessThanOrEqual(ON_SKIN)
    expect(inside, row).toBeLessThanOrEqual(INSIDE)
    expect(drawn, row).toBeLessThanOrEqual(DEBT[`${id} ${hips} ${from}`] ?? DRAWN)
  }, 600000)
})
