import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createMannequinRangeModule } from '../src/testing'

type Options = Parameters<typeof createMannequinRangeModule>[0]

const rangeOf = (kept: string | null, set: (hand: 'R' | 'L', kept: string) => void) => {
  const guns = { create: () => null, show: () => undefined, finishesOf: () => [], aim: () => 0 }
  return createMannequinRangeModule({ THREE, register: () => () => undefined, player: { guns, wear: () => undefined, take: () => undefined }, handedness: { current: 'R', set, kept } } as unknown as Options)
}
const chosen = (module: ReturnType<typeof rangeOf>, id: string): unknown => (module.controls!({} as never).find((control) => control.id === id) as { default?: unknown } | undefined)?.default

describe('changing the shooting hand in the range', () => {
  it('gives the page what was chosen, and comes back from the reload with the same body and choices', () => {
    const before = JSON.stringify({ settings: { sex: 'female', holster: 'thigh', pouch: 'chest', vest: true, supportGrip: 'under', finishes: {} }, second: '', third: '', weapon: 'remington_870', parts: [], inside: 'xray' })
    const module = rangeOf(before, () => undefined)
    expect(chosen(module, 'sex')).toBe('female')
    expect(chosen(module, 'holster')).toBe('thigh')
    expect(chosen(module, 'pouch')).toBe('chest')
    expect(chosen(module, 'vest')).toBe(true)
    expect(chosen(module, 'support_grip')).toBe('under')
    expect(chosen(module, 'inside')).toBe('xray')
    expect(module.keptWeapon).toBe('remington_870')
  })

  it('starts as ever with nothing kept', () => {
    const module = rangeOf(null, () => undefined)
    expect(chosen(module, 'sex')).toBe('male')
    expect(module.keptWeapon).toBeNull()
  })
})
