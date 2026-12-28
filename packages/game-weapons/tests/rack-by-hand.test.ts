import { describe, expect, it } from 'vitest'
import { createArsenal } from '../src'

const arsenal = createArsenal({ rules: { faults: false } })

describe('working the action of a pump gun by hand', () => {
  it('throws the chambered round out: one round less, the reserve untouched', () => {
    const weapon = arsenal.create('remington_870')
    weapon.update(5)
    const { ammo, reserve } = weapon
    expect(weapon.rackByHand()).toBe(true)
    expect(weapon.ammo).toBe(ammo - 1)
    expect(weapon.reserve).toBe(reserve)
  })

  it('takes nothing from an empty gun or from one being loaded', () => {
    const weapon = arsenal.create('remington_870')
    weapon.update(5)
    while (weapon.ammo > 0) weapon.rackByHand()
    expect(weapon.rackByHand()).toBe(false)
    expect(weapon.ammo).toBe(0)
    weapon.reload()
    expect(weapon.rackByHand()).toBe(false)
  })
})
