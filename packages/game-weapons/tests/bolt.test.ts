import { describe, expect, it } from 'vitest'

import { WEAPONS, createArsenal, magazineGunOf } from '../src'
import type { WeaponState } from '../src'

const arsenal = createArsenal({ rules: { faults: false } })
const guns = WEAPONS.map(({ id }) => ({ id, contract: magazineGunOf(id) })).filter(({ contract }) => contract !== null)
const closed = guns.filter(({ contract }) => contract!.bolt === 'closed').map(({ id }) => id)
const open = guns.filter(({ contract }) => contract!.bolt === 'open').map(({ id }) => id)

const ready = (id: string): WeaponState => {
  const gun = arsenal.create(id)
  gun.update(5)
  return gun
}
const pull = (gun: WeaponState): void => {
  gun.trigger([0, 1.5, 0], [0, 0, -1], 1 / 60, false)
  gun.update(1)
}
const reload = (gun: WeaponState): void => {
  gun.reload()
  gun.update(10)
}
const runDry = (gun: WeaponState): void => {
  for (let i = 0; gun.ammo > 0 && i < 200; i++) pull(gun)
  expect(gun.ammo).toBe(0)
}

describe('the bolt of a long gun fed by magazines', () => {
  it('has both kinds to check', () => {
    expect(closed.length).toBeGreaterThan(5)
    expect(open.length).toBeGreaterThan(3)
  })

  it.each(closed)('%s fires from a closed bolt: the round in the chamber stays there through a change of magazine', (id) => {
    const gun = ready(id)
    expect(gun.chambered).toBe(true)
    pull(gun)
    reload(gun)
    expect(gun.ammo).toBe(gun.capacity + 1)
    runDry(gun)
    gun.reserve = 200
    reload(gun)
    expect(gun.ammo).toBe(gun.capacity)
  })

  it.each(open)('%s fires from an open bolt: nothing is chambered, no round over the magazine, none thrown out by hand', (id) => {
    const gun = ready(id)
    expect(gun.chambered).toBe(false)
    pull(gun)
    const left = gun.ammo
    expect(gun.rackByHand()).toBe(false)
    expect(gun.ammo).toBe(left)
    reload(gun)
    expect(gun.ammo).toBe(gun.capacity)
  })

  it.each(guns.filter(({ contract }) => contract!.holdsOpen !== null))('$id stays open after the last round only if its contract says so', ({ id, contract }) => {
    const gun = ready(id)
    runDry(gun)
    expect(gun.locked).toBe(contract!.holdsOpen)
    gun.reserve = 200
    reload(gun)
    expect(gun.locked).toBe(false)
  })
})
