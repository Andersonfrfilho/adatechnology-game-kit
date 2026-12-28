import { describe, expect, it } from 'vitest'

import { HANDGUNS, WEAPONS, createArsenal } from '../src'
import type { WeaponState } from '../src'

const arsenal = createArsenal({ rules: { faults: false } })
const pistols = WEAPONS.filter(({ id, action }) => id in HANDGUNS && action.kind === 'firearm' && action.family === 'pistol').map(({ id }) => id)

const fire = (gun: WeaponState, rounds: number): void => {
  for (let i = 0; i < rounds; i++) {
    gun.trigger([0, 1.5, 0], [0, 0, -1], 1 / 60, false)
    gun.update(1)
  }
}
const reload = (gun: WeaponState): boolean => {
  const starts = gun.reload()
  gun.update(10)
  return starts
}

describe('the round in the chamber of a pistol', () => {
  it.each(pistols)('%s: stays there while the magazine is changed; from empty there is none', (id) => {
    const gun = arsenal.create(id)
    gun.update(5)
    const { capacity, reserve } = gun
    fire(gun, 2)
    expect(gun.ammo).toBe(capacity - 2)
    expect(reload(gun)).toBe(true)
    expect(gun.ammo).toBe(capacity + 1)
    expect(gun.reserve).toBe(reserve - 3)
    // nothing more goes in
    expect(reload(gun)).toBe(false)
    fire(gun, capacity + 1)
    expect(gun.ammo).toBe(0)
    gun.reserve = 100
    expect(reload(gun)).toBe(true)
    expect(gun.ammo).toBe(capacity)
  })

  it('a revolver counts what it holds, and a rifle that fires from a closed bolt keeps its round in the chamber', () => {
    for (const [id, chambered] of [['colt_python', 0], ['ak_12', 1]] as const) {
      const gun = arsenal.create(id)
      gun.update(5)
      fire(gun, 1)
      expect(reload(gun)).toBe(true)
      expect(gun.ammo).toBe(gun.capacity + chambered)
    }
  })

  it('is kept through a snapshot and through the change of a magazine for a shorter one', () => {
    const gun = arsenal.create('glock_17')
    expect(gun.fit('extended_magazine').ok).toBe(true)
    gun.update(60)
    gun.refill()
    fire(gun, 1)
    reload(gun)
    expect(gun.ammo).toBe(gun.capacity + 1)
    gun.remove('extended_magazine')
    gun.update(60)
    expect(gun.ammo).toBe(gun.capacity + 1)
    expect(arsenal.restore(gun.snapshot()).ammo).toBe(gun.ammo)
  })
})
