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

describe('the bolt of a gun with a notch left behind by hand', () => {
  const ready = () => {
    const weapon = arsenal.create('hk_mp5a3')
    weapon.update(5)
    return weapon
  }

  it('throws the chambered round out, fires nothing while it is there, and takes the next one as it is let go', () => {
    const weapon = ready(), { ammo, reserve } = weapon
    expect(weapon.holdOpen(true)).toBe(true)
    expect([weapon.ammo, weapon.reserve, weapon.chambered, weapon.locked]).toEqual([ammo - 1, reserve, false, true])
    expect(weapon.holdOpen(true), 'it is there already').toBe(false)
    expect(weapon.trigger([0, 0, 0], [0, 0, -1], 1 / 60).status).toBe('empty')
    expect(weapon.ammo).toBe(ammo - 1)
    expect(weapon.holdOpen(false)).toBe(true)
    expect([weapon.ammo, weapon.chambered, weapon.locked]).toEqual([ammo - 1, true, false])
  })

  it('worked by its handle from there it goes home and throws nothing', () => {
    const weapon = ready()
    weapon.holdOpen(true)
    const { ammo } = weapon
    expect(weapon.rackByHand()).toBe(false)
    expect([weapon.ammo, weapon.chambered]).toEqual([ammo, true])
  })

  it('a magazine changed with it there leaves none over the magazine, and the bolt home', () => {
    const weapon = ready()
    weapon.holdOpen(true)
    expect(weapon.reload()).toBe(true)
    weapon.update(10)
    expect([weapon.ammo, weapon.chambered, weapon.locked]).toEqual([weapon.capacity, true, false])
  })

  it('an empty gun is left open too', () => {
    const weapon = ready()
    while (weapon.ammo > 0) weapon.rackByHand()
    expect(weapon.holdOpen(true)).toBe(true)
    expect([weapon.ammo, weapon.locked, weapon.chambered]).toEqual([0, true, false])
    expect(weapon.holdOpen(false)).toBe(true)
    expect(weapon.chambered).toBe(false)
  })

  it('only a gun whose contract has the notch can', () => {
    for (const id of ['colt_m4a1', 'remington_870', 'uzi'] as const) {
      const weapon = arsenal.create(id)
      weapon.update(5)
      expect(weapon.holdOpen(true), id).toBe(false)
    }
  })
})
