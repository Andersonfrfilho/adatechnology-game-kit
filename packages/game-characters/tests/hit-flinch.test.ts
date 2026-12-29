import { describe, expect, it } from 'vitest'

import { createRng, skeleton as pure } from '../src'
import type { FlinchHit } from '../src/skeleton/hit-flinch'

/** The flinch of a body hit by a round: where each part goes, that it comes back, and that no burst takes a channel past its end. */

const { FLINCH } = pure
const BACK: Pick<FlinchHit, 'x' | 'z' | 'twist' | 'side'> = { x: 0, z: -1, twist: 0, side: 1 }
const DT = 1 / 240

const stateOf = (hit: FlinchHit): Float32Array => {
  const state = new Float32Array(pure.FLINCH_SIZE)
  pure.hitFlinch(state, 0, hit)
  return state
}
const peakAt = (state: Float32Array, channel: number): { readonly value: number; readonly at: number } => {
  let best = { value: 0, at: 0 }
  for (let t = 0; t <= pure.FLINCH_SECONDS; t += DT) {
    const value = pure.flinchValueAt(state, 0, channel, t)
    if (Math.abs(value) > Math.abs(best.value)) best = { value, at: t }
  }
  return best
}

describe('the flinch of a hit', () => {
  it('throws the part that was hit the way the round goes, and it more than any other', () => {
    const head = stateOf({ region: 0, ...BACK, share: 0.5 })
    expect(peakAt(head, FLINCH.HEAD_Z).value).toBeCloseTo(-0.5 * pure.FLINCH_RULES.headGain, 2)
    expect(Math.abs(peakAt(head, FLINCH.TRUNK_Z).value)).toBeLessThan(0.5)
    const side = stateOf({ region: 0, x: 1, z: 0, twist: 0, side: 1, share: 0.5 })
    expect(peakAt(side, FLINCH.HEAD_X).value).toBeCloseTo(0.5 * pure.FLINCH_RULES.headGain, 2)
    // off the middle, the shoulder that was hit goes back: the trunk turns to it, and the head is left behind
    const shoulder = stateOf({ region: 1, x: 0, z: -1, twist: 0.8, side: -1, share: 0.5 })
    // its own turn, less the one of the side it goes over to
    expect(peakAt(shoulder, FLINCH.TWIST).value).toBeCloseTo(0.4 - 0.5 * pure.FLINCH_RULES.turnOfTrunk, 2)
    expect(peakAt(shoulder, FLINCH.TRUNK_Z).value).toBeCloseTo(-0.5, 2)
    expect(peakAt(shoulder, FLINCH.HEAD_Z).value).toBeGreaterThan(0)
    const arm = stateOf({ region: 2, ...BACK, share: 0.5 })
    // half at once, half after the shoulder: the two do not peak together
    expect(peakAt(arm, FLINCH.ARM_L_Z).value).toBeLessThan(-0.35)
    expect(peakAt(arm, FLINCH.ARM_R_Z).value).toBe(0)
    const leg = stateOf({ region: 5, ...BACK, share: 0.5 })
    expect(peakAt(leg, FLINCH.LEG_R).value).toBeCloseTo(0.5, 2)
    expect(peakAt(leg, FLINCH.LEG_L).value).toBe(0)
    // the trunk goes over the leg that gave (its right)
    expect(peakAt(leg, FLINCH.TRUNK_X).value).toBeLessThan(0)
  })

  it('every part is up within 0.19 s, never swings past the pose, and is over by its end', () => {
    for (const region of [0, 1, 2, 3, 4, 5] as const) {
      const state = stateOf({ region, x: 0.3, z: -0.95, twist: 0.5, side: 1, share: 0.6 })
      for (let channel = 0; channel < pure.FLINCH_CHANNELS; channel++) {
        const peak = peakAt(state, channel)
        expect(peak.at).toBeLessThan(0.19)
        for (let t = 0; t <= pure.FLINCH_SECONDS; t += DT) expect(pure.flinchValueAt(state, 0, channel, t) * peak.value).toBeGreaterThanOrEqual(0)
        expect(Math.abs(pure.flinchValueAt(state, 0, channel, pure.FLINCH_SECONDS))).toBeLessThan(0.01)
      }
    }
  })

  it('a trunk hit: the head and the arms peak 40 to 75 ms after the trunk, the legs give last, and the body sinks and leans across the view of who fired', () => {
    const state = stateOf({ region: 1, ...BACK, share: 0.6 })
    const trunk = peakAt(state, FLINCH.TRUNK_Z).at
    expect(trunk).toBeLessThan(0.1)
    for (const channel of [FLINCH.HEAD_Z, FLINCH.ARM_L_X, FLINCH.ARM_R_X]) {
      expect(peakAt(state, channel).at - trunk).toBeGreaterThan(0.04)
      expect(peakAt(state, channel).at - trunk).toBeLessThan(0.075)
    }
    // half the body comes down after them
    expect(peakAt(state, FLINCH.LEG_L).at).toBeGreaterThan(peakAt(state, FLINCH.HEAD_Z).at)
    expect(peakAt(state, FLINCH.LEG_L).at - trunk).toBeLessThan(0.1)
    expect(peakAt(state, FLINCH.TRUNK_X).value).toBeGreaterThan(0.2)
    expect(peakAt(state, FLINCH.ARM_L_X).value).toBeGreaterThan(0.2)
    expect(peakAt(state, FLINCH.ARM_R_X).value).toBeLessThan(-0.2)
  })

  it('a body that is down never gives a leg nor goes into the floor under it: it curls up off it, only its head while its hands hold it', () => {
    for (const region of [0, 1, 2, 3, 4, 5] as const)
      for (const isBraced of [false, true]) {
        const state = stateOf({ region, x: 0.2, z: -0.9, twist: 0.5, side: 1, share: 0.6, down: { x: 0, z: -1 }, isBraced })
        expect(peakAt(state, FLINCH.LEG_L).value).toBe(0)
        expect(peakAt(state, FLINCH.LEG_R).value).toBe(0)
        expect(peakAt(state, FLINCH.HEAD_Z).value).toBeGreaterThan(0.2)
        if (isBraced) expect(peakAt(state, FLINCH.TRUNK_Z).value).toBe(0)
        else expect(peakAt(state, FLINCH.TRUNK_Z).value).toBeGreaterThan(0.2)
      }
  })

  it('goes on the same when it is settled on the way: a hit starts from where the last one is', () => {
    const state = stateOf({ region: 1, x: 0.2, z: -0.9, twist: -0.6, side: -1, share: 0.7 })
    const later = new Float64Array(pure.FLINCH_SIZE)
    pure.settleFlinch(state, 0, 0.07, later, 0)
    for (let channel = 0; channel < pure.FLINCH_CHANNELS; channel++) expect(pure.flinchValueAt(later, 0, channel, 0.1)).toBeCloseTo(pure.flinchValueAt(state, 0, channel, 0.17), 6)
  })

  it('a burst, however fast, hard and from wherever, never takes a channel past its end', () => {
    const random = createRng(9)
    let farthest = 0
    for (let run = 0; run < 60; run++) {
      const state = new Float32Array(pure.FLINCH_SIZE)
      for (let shot = 0; shot < 40; shot++) {
        const turn = random() * Math.PI * 2
        pure.hitFlinch(state, 0, { region: Math.floor(random() * 6) as FlinchHit['region'], x: Math.sin(turn), z: Math.cos(turn), twist: random() * 2 - 1, side: random() < 0.5 ? 1 : -1, share: random() })
        const gap = random() * 0.12
        for (let channel = 0; channel < pure.FLINCH_CHANNELS; channel++) for (let t = 0; t < 0.3; t += 0.01) farthest = Math.max(farthest, Math.abs(pure.flinchValueAt(state, 0, channel, t)))
        pure.settleFlinch(state, 0, gap, state, 0)
      }
    }
    expect(farthest).toBeGreaterThan(0.9)
    expect(farthest).toBeLessThanOrEqual(1 + 1e-6)
  })

  it('automatic fire holds the trunk back: it does not shake it to and fro', () => {
    const state = new Float32Array(pure.FLINCH_SIZE)
    const values: number[] = []
    // 600 rounds a minute, 5.56
    for (let shot = 0; shot < 15; shot++) {
      pure.hitFlinch(state, 0, { region: 1, ...BACK, share: pure.flinchShareOf(2.1) })
      for (let t = 0; t < 0.1; t += 1 / 60) if (shot > 4) values.push(pure.flinchValueAt(state, 0, FLINCH.TRUNK_Z, t))
      pure.settleFlinch(state, 0, 0.1, state, 0)
    }
    expect(Math.max(...values)).toBeLessThan(-0.5)
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(0.25)
  })
})

describe('the flinch of a body on its way to the floor', () => {
  it('a hand in the air does not jump in the frame the other one lands', () => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
    const plan = pure.fallOf(body, { cause: 'knockout', direction: [0, -1], energy: 1 })!
    const motion = pure.fallMotionOf(body, plan)
    const animation = pure.ground.groundAnimationsOf(body).find(({ id }) => id === plan.down)!
    const pose = pure.createPose(body)
    const posed = pure.createPosedSkeleton(body)
    const fall = Array.from({ length: 60 }, (_, frame) => {
      const t = motion.sample(Math.min(motion.settle, frame / 60), pose)
      pure.poseSkeleton(body, pose, posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, animation, t, posed)
      return pure.mixablePoseOf(body, posed)
    })
    // a round in the trunk throws both arms out while it falls, one of them to the floor; the other hand is over 15 cm up
    for (const share of [0.64, 0.68])
      for (const x of [1, -1])
        for (const hit of [21, 24, 27, 30]) {
          const state = stateOf({ region: 1, x, z: 0, twist: 0, side: 1, share })
          const out = pure.createMixablePose(body)
          for (const id of ['wristL', 'wristR']) {
            const k = body.index.get(id)! * 3
            let last: { readonly off: readonly number[]; readonly up: number } | undefined
            for (let frame = hit; frame < fall.length; frame++) {
              pure.flinchPose(body, fall[frame]!, state, 0, (frame - hit) / 60, out)
              const off = [0, 1, 2].map((axis) => out.position[k + axis]! - fall[frame]!.position[k + axis]!)
              const up = out.position[k + 1]!
              // stopped with the other one, it went 23 to 29 cm in that frame
              if (last && Math.min(up, last.up) > 0.15) expect(Math.hypot(...off.map((v, axis) => v - last!.off[axis]!)), `${id}, hit in frame ${hit}, frame ${frame}`).toBeLessThan(0.15)
              last = { off, up }
            }
          }
        }
  }, 30_000)
})
