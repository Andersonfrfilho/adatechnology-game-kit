/**
 * The arm through a whole blow, as one continuous arm (specs/golpe-na-mira-design.md §12.17, §12.18; the diagnosis of 2026-12-10): the hands' path of every melee weapon's blows
 * (`solveHandPath` of game-weapons, on the synthetic body of its own tests, at a level, a high and a low aim) walked by the arm's chain from the hold it starts from, sample by
 * sample, with either hand working. Drawn at 60 frames a second between the samples, joint by joint, the forearm turns about its own axis and the elbow goes round the
 * shoulder-to-wrist line by no more than an arm turns in a frame: measured off the drawn joints, not read off the chain's state. A recovery laid on the forearm's +92° end at one
 * sample and its -92° end at the next drew the hand 19-54° off any arm between them.
 *
 * The hand asked at each sample: the grip in the fist, the haft across it (out of the thumb's side), the knuckles leading the way the stroke turns (square to the haft and to the
 * stroke's axis, where an edge held in the fist faces). Weapons
 * with no family of blows have no hands' path (their strike is their clip's), and are listed as such.
 */
import { describe, expect, it } from 'vitest'

import { HAND_PATH_SAMPLES, MELEE_FAMILIES, WEAPONS, createHandPath, meleeFamilyOf, solveHandPath } from '@adatechnology/game-weapons'
import type { HandPathSample } from '@adatechnology/game-weapons'

import { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armBlend, armForward, armStep, armTrack } from '../src'
import type { ArmChainSpec } from '../src'
import { AIMS, fullReach, inputOf } from '../../game-weapons/tests/support/hand-path-body'
import type { Case } from '../../game-weapons/tests/support/hand-path-body'
import { ARM_TURN_RATE, FRAME, LEFT_ARM, LEFT_SHOULDER, RIGHT_ARM, RIGHT_SHOULDER, swivelBetween, turnsOf } from './helpers/arm-spec'

const DEGREES = 180 / Math.PI
/** The most either turn moves in one drawn frame: what an arm turns in that time, twice over for the strike's own swing. */
const MOST_PER_FRAME = 2 * ARM_TURN_RATE * FRAME
/** The blow's phases as the strike tests of game-weapons-three lay them (shares of its length). */
const PHASES = { strike: 0.2, impact: 0.32, recover: 0.5 } as const
/** From the wrist to the middle of the fist, along the knuckles. */
const FIST = 0.08
/** The working grip: this share of the farthest the arms land the impact. */
const GRIP_SHARE = 0.85
const BARE = new Set(['hand', 'kick', 'shove', 'fists'])

const weapons = Object.values(WEAPONS).filter((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && !BARE.has(def.id))
const striking = weapons.filter((def) => meleeFamilyOf(def.id))
const unstruck = weapons.filter((def) => !meleeFamilyOf(def.id)).map((def) => def.id)

type V = [number, number, number]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V): V => {
  const length = Math.hypot(...a)
  return [a[0] / length, a[1] / length, a[2] / length]
}
const along = (a: V, k: number, b: V): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]
const wrapped = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle))

/** The quaternion of the axes x, y, z (columns). */
const quaternionOf = (x: V, y: V, z: V): [number, number, number, number] => {
  const trace = x[0] + y[1] + z[2]
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2])
    return [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]
  }
  if (y[1] > z[2]) {
    const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2])
    return [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]
  }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1])
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]
}

/** A hand's sample of the path, as the arm is asked it: mirrored across the body's middle for the left hand. */
const targetOf = (sample: Readonly<HandPathSample>, axis: Readonly<V>, mirror: boolean, out: Float64Array, at: number): void => {
  const lead = unit(cross([...sample.tool], [...axis]))
  const m = mirror ? -1 : 1
  const grip: V = [m * sample.grip[0], sample.grip[1], sample.grip[2]]
  const tool = unit([m * sample.tool[0], sample.tool[1], sample.tool[2]])
  const knuckles: V = [m * lead[0], lead[1], lead[2]]
  // the haft leaves the fist on the thumb's side: the right hand's z (little finger) runs against it, the left hand's (thumb) along it
  const z: V = mirror ? tool : [-tool[0], -tool[1], -tool[2]]
  const y = cross(z, knuckles)
  const wrist = along(grip, -FIST, knuckles)
  out.set(wrist, at)
  out.set(quaternionOf(knuckles, y, z), at + 3)
}

interface Walked {
  readonly twist: number
  readonly swivel: number
  readonly wrist: number
  readonly hand: number
}

/** Walks the blow of `each` with one hand and measures every drawn frame. */
const walk = (each: Case, spec: ArmChainSpec, shoulder: V, mirror: boolean): Walked => {
  const input = inputOf(each, GRIP_SHARE * fullReach(each, createHandPath()))
  const path = solveHandPath(input, createHandPath())
  const count = path.samples.length
  const targets = new Float64Array(count * ARM_TARGET_SIZE)
  const times = new Float64Array(count)
  const seconds = each.attack.seconds
  const spans = { windup: [0, PHASES.strike], strike: [PHASES.strike, PHASES.impact], follow: [PHASES.impact, PHASES.recover], recover: [PHASES.recover, 1] } as const
  path.samples.forEach((sample, k) => {
    targetOf(sample, input.axis, mirror, targets, k * ARM_TARGET_SIZE)
    const [from, to] = spans[sample.section]
    times[k] = seconds * (from + (to - from) * sample.share)
  })
  // the hold the blow starts from: the arm laid on the first sample, free within its limits
  const seed = Float64Array.of(shoulder[0], shoulder[1] - 0.55, shoulder[2], 0, 0, 0, 0)
  armStep(spec, shoulder, seed, 0, targets, 0, Infinity, seed, 0, null, 0)
  const states = new Float64Array(count * ARM_STATE_SIZE)
  const residuals = new Float64Array(count * ARM_RESIDUAL_SIZE)
  armTrack(spec, shoulder, seed, targets, times, count, states, residuals)
  let wrist = 0
  let hand = 0
  for (let k = 0; k < count; k++) {
    wrist = Math.max(wrist, residuals[k * ARM_RESIDUAL_SIZE]!)
    hand = Math.max(hand, residuals[k * ARM_RESIDUAL_SIZE + 1]!)
  }
  const state = new Float64Array(ARM_STATE_SIZE)
  const pose = new Float64Array(ARM_POSE_SIZE)
  let before: ReturnType<typeof turnsOf> | null = null
  let twist = 0
  let swivel = 0
  let k = 0
  for (let t = times[0]!; t <= times[count - 1]!; t += FRAME) {
    while (k < count - 2 && times[k + 1]! <= t) k++
    const span = times[k + 1]! - times[k]!
    armBlend(spec, shoulder, states, k * ARM_STATE_SIZE, states, (k + 1) * ARM_STATE_SIZE, span > 0 ? Math.min(1, (t - times[k]!) / span) : 1, state, 0)
    armForward(spec, shoulder, state, 0, pose, 0)
    const now = turnsOf(shoulder, pose)
    if (before) {
      twist = Math.max(twist, Math.abs(wrapped(now.twist - before.twist)))
      swivel = Math.max(swivel, Math.abs(swivelBetween(before, now)))
    }
    before = now
  }
  return { twist, swivel, wrist, hand }
}

describe('the arm through a whole blow turns as one arm', () => {
  it('the arsenal has its melee weapons, and the ones with no hands\' path are named', () => {
    expect(weapons.length).toBe(28)
    expect(striking.length + unstruck.length).toBe(weapons.length)
    expect(HAND_PATH_SAMPLES.windup + HAND_PATH_SAMPLES.strike + HAND_PATH_SAMPLES.follow + HAND_PATH_SAMPLES.recover).toBe(36)
    expect(MELEE_FAMILIES.every((family) => family.weapons.every((id) => weapons.some((def) => def.id === id)))).toBe(true)
  })

  for (const [hand, spec, shoulder, mirror] of [
    ['right', RIGHT_ARM, RIGHT_SHOULDER, false],
    ['left', LEFT_ARM, LEFT_SHOULDER, true],
  ] as const) {
    it.each(striking.map((def) => def.id))(`${hand} hand, %s: no drawn frame turns the forearm or swings the elbow faster than an arm`, (id) => {
      const family = meleeFamilyOf(id)!
      for (const attack of family.attacks) {
        const twoHands = attack.stroke.pivot === 'shoulders'
        for (const [aim, pitch] of Object.entries(AIMS)) {
          const each: Case = { name: `${family.id}/${attack.id} ${aim}`, attack, twoHands, toolLength: twoHands ? 0.7 : 0.3, pitch }
          const walked = walk(each, spec, shoulder as V, mirror)
          expect(walked.twist * DEGREES, `${each.name}: forearm twist in a frame (°)`).toBeLessThanOrEqual(MOST_PER_FRAME * DEGREES + 1e-6)
          expect(walked.swivel * DEGREES, `${each.name}: elbow swivel in a frame (°)`).toBeLessThanOrEqual(MOST_PER_FRAME * DEGREES + 1e-6)
        }
      }
    })
  }
})
