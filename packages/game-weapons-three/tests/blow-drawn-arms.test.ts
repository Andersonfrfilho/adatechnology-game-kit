/**
 * Both arms as they are drawn through a blow, both bones of each (the review of 2026-12-26): the guards measured the tool and the working hand, and the upper arm of the working side
 * went 16 cm into the head on a blow aimed high, the support elbow through the trunk and once round the head in a single frame, a shoulder 69° behind the body, and in the first
 * person both arms turned 67° in the frame the blow ended.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { TestRoom } from '@adatechnology/game-test-room'

import { BLOW_LOOKS, drawnArmsOf } from './support/drawn-arms'
import type { ArmSide, BlowCamera, BlowLook, DrawnArm } from './support/drawn-arms'

/** How deep (m) the middle of a bone may go into the box of the head. */
const HEAD_CLEAR = 0.01
/** How much deeper (m) in the trunk's box a support arm may be than the tool's own rest has it. */
const PAST_REST = 0.015
/** The shoulder's extension (`ARM_JOINT_LIMITS.shoulderExtension`), degrees. */
const SHOULDER_BEHIND = 60
/** The most an upper arm goes round in one frame of a blow, degrees: a strike's fastest is 33 at the arm's rate, its shoulder carried by the trunk besides. */
const UPPER_STEP = 45
/** The most an arm moves in one frame as a blow begins and once it is over, in the first person: the elbow (m), the hand (degrees). It went 0.30 m and 67° there. */
const SWITCH_ELBOW = 0.2
const SWITCH_HAND = 45

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const known = new Map<string, readonly DrawnArm[]>()
/** The frames of a blow, worked out once whatever asks for them. */
const framesOf = (id: string, hand: ArmSide, camera: BlowCamera, look: BlowLook): readonly DrawnArm[] => {
  const key = `${id} ${hand} ${camera} ${look}`
  let frames = known.get(key)
  if (!frames) known.set(key, (frames = drawnArmsOf(id, hand, camera, look, rooms)))
  return frames
}
const worst = (frames: readonly DrawnArm[], of: (arm: DrawnArm) => number): { value: number; where: string } => {
  let value = -Infinity
  let where = 'nowhere'
  for (const arm of frames) {
    const each = of(arm)
    if (!(each > value)) continue
    value = each
    where = `${arm.attack} frame ${arm.frame}, the ${arm.works ? 'working' : 'support'} arm`
  }
  return { value, where }
}
const HANDS = ['R', 'L'] as const
const LOOKS = Object.keys(BLOW_LOOKS) as BlowLook[]
const cases = (ids: readonly string[], looks: readonly BlowLook[]): Array<[string, ArmSide, BlowLook]> => ids.flatMap((id) => HANDS.flatMap((hand) => looks.map((look): [string, ArmSide, BlowLook] => [id, hand, look])))
const blowOf = (frames: readonly DrawnArm[]): DrawnArm[] => frames.filter((arm) => arm.attack !== 'rest')

describe('third person: both bones of both arms through a blow', () => {
  it.each(cases(['katana', 'pickaxe', 'crowbar'], ['high']))('%s %s aimed %s: out of the head', (id, hand, look) => {
    const { value, where } = worst(blowOf(framesOf(id, hand, 'third', look)), (arm) => arm.inHead)
    expect(value, where).toBeLessThan(HEAD_CLEAR)
  }, 120000)

  it.each(cases(['katana', 'pickaxe', 'crowbar', 'baseball_bat'], LOOKS))('%s %s aimed %s: the support arm no deeper in the trunk than at rest', (id, hand, look) => {
    const frames = framesOf(id, hand, 'third', look)
    const support = (arm: DrawnArm): number => (arm.works ? 0 : arm.inTrunk)
    const rest = worst(frames.filter((arm) => arm.attack === 'rest'), support).value
    const { value, where } = worst(blowOf(frames), support)
    expect(value, where).toBeLessThan(rest + PAST_REST)
  }, 120000)

  it.each(cases(['katana', 'pickaxe', 'crowbar'], ['high']))('%s %s aimed %s: no arm goes round the head in a frame', (id, hand, look) => {
    const { value, where } = worst(blowOf(framesOf(id, hand, 'third', look)), (arm) => arm.upperStep)
    expect(value, where).toBeLessThan(UPPER_STEP)
  }, 120000)

  it.each([...cases(['police_baton', 'knife', 'crowbar'], LOOKS)])('%s %s aimed %s: no shoulder behind its range', (id, hand, look) => {
    const { value, where } = worst(blowOf(framesOf(id, hand, 'third', look)), (arm) => arm.behind)
    expect(value, where).toBeLessThanOrEqual(SHOULDER_BEHIND)
  }, 120000)
})

describe('first person: the arms come into a blow and leave it as they go through it', () => {
  it.each(cases(['baseball_bat', 'katana', 'hammer'], ['low', 'level']))('%s %s aimed %s: no jump as the blow begins or ends', (id, hand, look) => {
    const frames = blowOf(framesOf(id, hand, 'first', look)).filter((arm) => arm.frame < 2 || arm.after >= -2)
    const elbow = worst(frames, (arm) => arm.elbowStep)
    const turned = worst(frames, (arm) => arm.handStep)
    expect(elbow.value, elbow.where).toBeLessThan(SWITCH_ELBOW)
    expect(turned.value, turned.where).toBeLessThan(SWITCH_HAND)
  }, 120000)

  it.each(cases(['hammer', 'knife', 'crowbar'], ['high']))('%s %s aimed %s: the hands never go round to the other side in a frame', (id, hand, look) => {
    const { value, where } = worst(blowOf(framesOf(id, hand, 'first', look)), (arm) => arm.handStep)
    expect(value, where).toBeLessThan(90)
  }, 120000)
})
