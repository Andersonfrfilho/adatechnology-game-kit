import { describe, expect, it } from 'vitest'

import { WEAPONS, createArsenal, handlingOf } from '../src'

const of = (id: string) => handlingOf(WEAPONS.find((def) => def.id === id)!)

describe('how a handgun handles for its weight and its round', () => {
  it('a heavy magnum kicks more than a service 9 mm, a small 9×18 less, and the heavier gun comes out slower', () => {
    expect(of('glock_17')).toEqual({ kick: 1, slower: 1 })
    expect(of('desert_eagle_mark_xix').kick).toBeGreaterThan(2)
    expect(of('sw_model_29').kick).toBeGreaterThan(of('sw_686').kick)
    expect(of('makarov_pm').kick).toBeLessThan(0.7)
    expect(of('desert_eagle_mark_xix').slower).toBeGreaterThan(1.1)
    expect(of('desert_eagle_mark_xix').slower).toBeLessThan(1.2)
  })

  it('fired with one hand it spreads and climbs more, and still comes to the eye', () => {
    const arsenal = createArsenal({ rules: { faults: false } }), gun = arsenal.create('glock_17')
    const recoil = () => (gun.def.action.kind === 'firearm' ? gun.trigger([0, 0, 0], [0, 0, -1], 1 / 60, false).recoil?.[0] ?? 0 : 0)
    gun.update(5)
    const both = recoil()
    gun.update(5)
    gun.setStance({ oneHanded: true, aiming: true })
    expect(recoil() / both).toBeCloseTo(arsenal.rules.dualWield.recoil, 5)
    gun.setStance({ oneHanded: false })
    gun.update(5)
    expect(recoil()).toBeCloseTo(both, 9)
  })
})
