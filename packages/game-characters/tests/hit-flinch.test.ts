import { describe, expect, it } from 'vitest'

import { createRng, skeleton as pure } from '../src'
import type { FlinchHit } from '../src/skeleton/hit-flinch'

/** The flinch of a body hit by a round: where each part goes, that it comes back, and that no burst takes a channel past its end. */

const { FLINCH } = pure
const BACK: Pick<FlinchHit, 'x' | 'z' | 'twist'> = { x: 0, z: -1, twist: 0 }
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
    expect(peakAt(head, FLINCH.HEAD_Z).value).toBeCloseTo(-0.5, 2)
    expect(Math.abs(peakAt(head, FLINCH.TRUNK_Z).value)).toBeLessThan(0.25)
    const side = stateOf({ region: 0, x: 1, z: 0, twist: 0, share: 0.5 })
    expect(peakAt(side, FLINCH.HEAD_X).value).toBeCloseTo(0.5, 2)
    // off the middle, the shoulder that was hit goes back: the trunk turns to it, and the head is left behind
    const shoulder = stateOf({ region: 1, x: 0, z: -1, twist: 0.8, share: 0.5 })
    expect(peakAt(shoulder, FLINCH.TWIST).value).toBeCloseTo(0.4, 2)
    expect(peakAt(shoulder, FLINCH.TRUNK_Z).value).toBeCloseTo(-0.5, 2)
    expect(peakAt(shoulder, FLINCH.HEAD_Z).value).toBeGreaterThan(0)
    const arm = stateOf({ region: 2, ...BACK, share: 0.5 })
    expect(peakAt(arm, FLINCH.ARM_L_Z).value).toBeCloseTo(-0.5, 2)
    expect(peakAt(arm, FLINCH.ARM_R_Z).value).toBe(0)
    const leg = stateOf({ region: 5, ...BACK, share: 0.5 })
    expect(peakAt(leg, FLINCH.LEG_R).value).toBeCloseTo(0.5, 2)
    expect(peakAt(leg, FLINCH.LEG_L).value).toBe(0)
    // the trunk goes over the leg that gave (its right)
    expect(peakAt(leg, FLINCH.TRUNK_X).value).toBeLessThan(0)
  })

  it('is up within 0.12 s, never swings past the pose, and is over by its end', () => {
    for (const region of [0, 1, 2, 3, 4, 5] as const) {
      const state = stateOf({ region, x: 0.3, z: -0.95, twist: 0.5, share: 0.6 })
      for (let channel = 0; channel < pure.FLINCH_SIZE / 2; channel++) {
        const peak = peakAt(state, channel)
        expect(peak.at).toBeLessThan(0.12)
        for (let t = 0; t <= pure.FLINCH_SECONDS; t += DT) expect(pure.flinchValueAt(state, 0, channel, t) * peak.value).toBeGreaterThanOrEqual(0)
        expect(Math.abs(pure.flinchValueAt(state, 0, channel, pure.FLINCH_SECONDS))).toBeLessThan(0.01)
      }
    }
  })

  it('goes on the same when it is settled on the way: a hit starts from where the last one is', () => {
    const state = stateOf({ region: 1, x: 0.2, z: -0.9, twist: -0.6, share: 0.7 })
    const later = new Float64Array(pure.FLINCH_SIZE)
    pure.settleFlinch(state, 0, 0.07, later, 0)
    for (let channel = 0; channel < pure.FLINCH_SIZE / 2; channel++) expect(pure.flinchValueAt(later, 0, channel, 0.1)).toBeCloseTo(pure.flinchValueAt(state, 0, channel, 0.17), 6)
  })

  it('a burst, however fast, hard and from wherever, never takes a channel past its end', () => {
    const random = createRng(9)
    let farthest = 0
    for (let run = 0; run < 60; run++) {
      const state = new Float32Array(pure.FLINCH_SIZE)
      for (let shot = 0; shot < 40; shot++) {
        const turn = random() * Math.PI * 2
        pure.hitFlinch(state, 0, { region: Math.floor(random() * 6) as FlinchHit['region'], x: Math.sin(turn), z: Math.cos(turn), twist: random() * 2 - 1, share: random() })
        const gap = random() * 0.12
        for (let channel = 0; channel < pure.FLINCH_SIZE / 2; channel++) for (let t = 0; t < 0.3; t += 0.01) farthest = Math.max(farthest, Math.abs(pure.flinchValueAt(state, 0, channel, t)))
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
