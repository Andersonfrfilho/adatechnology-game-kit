import { describe, expect, it } from 'vitest'

import { HANDGUNS, WEAPONS, whipOf } from '../src'

const CASES = Object.keys(HANDGUNS).map((id) => ({ id, def: WEAPONS.find((def) => def.id === id)! }))

describe('the blow with the butt of a handgun', () => {
  it.each(CASES)('$id has one, and its moments follow each other', ({ def }) => {
    const whip = whipOf(def)!
    expect(whip.damage).toBe('blunt')
    expect(whip.raised).toBeLessThan(whip.lands)
    expect(whip.lands).toBeLessThan(whip.off)
    expect(whip.off).toBeLessThan(whip.seconds)
    // what a hand with a kilo in it does: over a slap, under a hammer swung with the whole arm
    expect(whip.energy).toBeGreaterThan(30)
    expect(whip.energy).toBeLessThan(100)
  })

  it('a heavier gun is slower and lands harder', () => {
    const [heavy, light] = ['desert_eagle_mark_xix', 'glock_17'].map((id) => whipOf(WEAPONS.find((def) => def.id === id)!)!)
    expect(heavy!.speed).toBeLessThan(light!.speed)
    expect(heavy!.energy).toBeGreaterThan(light!.energy)
  })

  it('a long gun has none', () => {
    expect(whipOf(WEAPONS.find(({ category }) => category === 'rifle' || category === 'shotgun')!)).toBeNull()
  })
})
