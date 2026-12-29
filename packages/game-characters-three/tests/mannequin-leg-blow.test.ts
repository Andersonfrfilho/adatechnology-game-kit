import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A blow to a leg is seen on the body that takes it (owner, 2026-12-25: "ela não pareceu recebendo o golpe"): the leg gives and the hips come down, the trunk bends over it, from the frames right after the
 * contact, on an adult and on the elder, on one that never fought and, less, on a fighter. Measured on the bodies as they are drawn, in the 0.75 s after the contact.
 */

/** What is seen at a glance: the hips this far down (metres) and the trunk turned this much (degrees); a fighter shows less, a fist less than a foot. Chosen. */
const SEEN = { untrained: { hips: 0.06, trunk: 15 }, fighter: { hips: 0.035, trunk: 9 }, fist: { hips: 0.03, trunk: 8 } } as const
/** The reaction has begun this many frames after the contact: the hips 5 mm down or the trunk turned 2 degrees. */
const BEGINS = 2
/** The most a joint turns from a frame to the next (degrees: the trunk's limit is `mannequin-blow-reaction.test.ts`'s; a knee that gives turns at some 900 degrees a second). */
const TRUNK_STEP = 16
const KNEE_STEP = 16
/** The most the ball of a foot that is on the floor goes along it from a frame to the next, beside the push of the whole body (metres). */
const FOOT_STEP = 0.012
const ON_FLOOR = 0.012
const FRAMES = 45

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

type Blow = 'front' | 'side' | 'punch_right'
const turned = (a: pure.PosedSkeleton, b: pure.PosedSkeleton, j: number): number => {
  let dot = 0
  for (let c = 0; c < 4; c++) dot += a.orientation[j * 4 + c]! * b.orientation[j * 4 + c]!
  return (2 * Math.acos(Math.min(1, Math.abs(dot))) * 180) / Math.PI
}

const shotOf = (id: string, temperament: 'untrained' | 'fighter', blow: Blow, region: 'thighL' | 'thighR' | 'shinL' | 'shinR') => {
  const { play, frames, standAt, placeOf, posedOf, bodyOf, rested } = bench
  expect(play.cast(id, temperament)).toBe(true)
  // a kick is misread, whoever reads it: this is about the one that lands
  play.setKickRoll(() => 0)
  frames(900, () => play.npcOf(id)!.kick.down === null)
  rested(id)
  const at = blow === 'punch_right' ? 0.7 : 0.8
  standAt(id, at, placeOf(id, region))
  frames(20)
  standAt(id, at, placeOf(id, region))
  frames(1)
  const { contacts, landed } = play.fight
  expect(blow === 'punch_right' ? play.act(blow) : play.kick(blow, false)).toBe(true)
  frames(120, () => play.fight.contacts > contacts)
  const { skeleton } = play.npcOf(id)!
  const joint = (name: string): number => skeleton.index.get(name)!
  const [pelvis, chest] = [joint('pelvis'), joint('thoracic')]
  const start = posedOf(id)
  const knees = ['kneeL', 'kneeR'].map((name) => skeleton.slot[joint(name)]!)
  const toes = ['toesL', 'toesR'].map(joint)
  const sole = toes.map((j) => skeleton.reference[j * 3 + 1]!)
  let last = start
  let pose = Float64Array.from(play.shownPoseOf(id)!)
  let place = bodyOf(id)
  const shot = { landed: play.fight.landed > landed, hips: 0, trunk: 0, begins: Infinity, trunkStep: 0, kneeStep: 0, slid: 0, end: 0, down: null as string | null }
  for (let i = 1; i <= FRAMES; i++) {
    frames(1)
    const now = posedOf(id)
    const shown = Float64Array.from(play.shownPoseOf(id)!)
    const here = bodyOf(id)
    const { state, kick } = play.npcOf(id)!
    shot.down ??= kick.down
    const hips = start.position[pelvis * 3 + 1]! - now.position[pelvis * 3 + 1]!
    const trunk = turned(start, now, chest)
    shot.hips = Math.max(shot.hips, hips)
    shot.trunk = Math.max(shot.trunk, trunk)
    if (shot.begins === Infinity && (hips > 0.005 || trunk > 2)) shot.begins = i
    shot.trunkStep = Math.max(shot.trunkStep, turned(last, now, chest), turned(last, now, joint('lumbar')))
    shot.kneeStep = Math.max(shot.kneeStep, ...knees.map((slot) => Math.abs(shown[slot]! - pose[slot]!)))
    // (its own steps, a pivot, move the feet by their clip)
    if (state !== 'turning' && state !== 'backing' && here.yaw === place.yaw)
      toes.forEach((j, k) => {
        if (now.position[j * 3 + 1]! - sole[k]! > ON_FLOOR || last.position[j * 3 + 1]! - sole[k]! > ON_FLOOR) return
        shot.slid = Math.max(shot.slid, Math.hypot(now.position[j * 3]! - last.position[j * 3]!, now.position[j * 3 + 2]! - last.position[j * 3 + 2]!))
      })
    last = now
    pose = shown
    place = here
  }
  shot.end = start.position[pelvis * 3 + 1]! - last.position[pelvis * 3 + 1]!
  kicks.depthNow(id, 'L')
  return shot
}

const BODIES = ['average_f', 'elder_m'] as const
const CASES = [
  ...(['thighL', 'thighR', 'shinL', 'shinR'] as const).map((region) => ['average_f', 'untrained', 'front', region] as const),
  ...(['thighL', 'shinL'] as const).flatMap((region) => [
    ['elder_m', 'untrained', 'front', region] as const,
    ['average_f', 'untrained', 'side', region] as const,
    ...BODIES.flatMap((id) => [[id, 'fighter', 'front', region] as const, [id, 'untrained', 'punch_right', region] as const]),
  ]),
]

describe('a blow to a leg is seen on the body that takes it', () => {
  it.each(CASES)('%s, %s: %s on %s', (id, temperament, blow, region) => {
    const shot = shotOf(id, temperament, blow, region)
    console.log(`${id} ${temperament} ${blow} ${region}: hips ${(shot.hips * 100).toFixed(1)} cm, trunk ${shot.trunk.toFixed(1)} deg, from frame ${shot.begins}, a frame: trunk ${shot.trunkStep.toFixed(1)} knee ${shot.kneeStep.toFixed(1)} deg foot ${(shot.slid * 100).toFixed(1)} cm; hips still down ${(shot.end * 100).toFixed(1)} cm; ${shot.down ?? 'up'}`)
    expect(shot.landed).toBe(true)
    const least = blow === 'punch_right' ? SEEN.fist : SEEN[temperament]
    expect(shot.hips, 'the hips come down').toBeGreaterThan(least.hips)
    expect(shot.trunk, 'the trunk bends').toBeGreaterThan(least.trunk)
    expect(shot.begins).toBeLessThanOrEqual(BEGINS)
    expect(shot.trunkStep).toBeLessThan(TRUNK_STEP)
    expect(shot.kneeStep).toBeLessThan(KNEE_STEP)
    expect(shot.slid).toBeLessThan(FOOT_STEP)
  }, 600000)
})
