import { describe, expect, it } from 'vitest'

import { carryPlan } from '../src/test-area/carry-plan'

const HOLSTERS = ['waist', 'thigh', 'chest'] as const
const POUCHES = ['waist', 'thigh', 'chest', 'side'] as const

/** The part of the body a thing lies over: the belt of one side is a single place. */
const placeOf = (side: 'firing' | 'other', at: string, isPouch: boolean): string => {
  if (!isPouch) return at === 'chest' ? 'chest holster' : `${side} ${at} holster`
  return `${side === 'firing' ? 'other' : 'firing'} ${at === 'waist' || at === 'front' ? 'belt' : at} pouch`
}

describe('where several guns are carried', () => {
  const cases = HOLSTERS.flatMap((holster) => POUCHES.flatMap((pouch) => [undefined, ...HOLSTERS].flatMap((second) => [undefined, ...HOLSTERS].flatMap((third) => [false, true].map((vest) => ({ holster, pouch, vest, ...(second ? { second } : {}), ...(third ? { third } : {}) }))))))

  it('never puts two things in one place, and wears a vest for what hangs on it', () => {
    for (const asked of cases) {
      const { places, vest } = carryPlan(asked)
      const all = Object.values(places)
      const held = all.flatMap(({ side, holster, pouch }) => [placeOf(side, holster, false), placeOf(side, pouch, true)])
      expect(new Set(held).size, JSON.stringify(asked)).toBe(held.length)
      for (const side of ['firing', 'other']) expect(held.includes(`${side} thigh holster`) && held.includes(`${side} thigh pouch`), JSON.stringify(asked)).toBe('second' in asked || 'third' in asked ? false : held.includes(`${side} thigh holster`) && held.includes(`${side} thigh pouch`))
      if (all.some(({ holster, pouch }) => holster === 'chest' || pouch === 'chest' || pouch === 'side')) expect(vest).toBe(true)
      expect(Object.keys(places)).toEqual(['main', ...('second' in asked ? ['second'] : []), ...('third' in asked ? ['third'] : [])])
    }
  })

  it('hangs a thigh’s holster lower under one on the same hip', () => {
    expect(carryPlan({ holster: 'waist', pouch: 'waist', vest: false, third: 'thigh' }).places.third?.low).toBe(true)
    expect(carryPlan({ holster: 'thigh', pouch: 'waist', vest: false, third: 'waist' }).places.main?.low).toBe(true)
    expect(carryPlan({ holster: 'waist', pouch: 'waist', vest: false, second: 'thigh' }).places.second?.low).toBeUndefined()
  })

  it('leaves one gun where it was asked for', () => {
    expect(carryPlan({ holster: 'thigh', pouch: 'waist', vest: false })).toEqual({ places: { main: { side: 'firing', holster: 'thigh', pouch: 'waist' } }, vest: false })
  })
})
