import { skeleton } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

const { FLINCH, FLINCH_SIZE, hitFlinch } = skeleton

const hit = (region: 0 | 1 | 2, isNumb: boolean): Float32Array => {
  const state = new Float32Array(FLINCH_SIZE)
  hitFlinch(state, 0, { region, x: 0, z: -1, twist: 0.5, side: 1, share: 0.8, isNumb })
  return state
}
const moved = (state: Float32Array, channel: number): boolean => state.slice(channel * 3, channel * 3 + 3).some((value) => value !== 0)

describe('a body that feels no pain', () => {
  it('keeps its knees under a hit to the head, the trunk or an arm, where a living body gives', () => {
    for (const region of [0, 1, 2] as const) {
      expect(moved(hit(region, false), FLINCH.LEG_L)).toBe(true)
      expect(moved(hit(region, true), FLINCH.LEG_L)).toBe(false)
    }
  })

  it('does not throw its arms out on a trunk hit, and still turns with it', () => {
    expect(moved(hit(1, true), FLINCH.ARM_L_X)).toBe(false)
    expect(moved(hit(1, true), FLINCH.ARM_L_Z)).toBe(false)
    expect(moved(hit(1, true), FLINCH.TWIST)).toBe(true)
  })
})
