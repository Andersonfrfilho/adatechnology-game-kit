import { describe, expect, it } from 'vitest'

import { createArsenal } from '../src/index'

// A weapon that leaves the hands in the middle of a reload keeps what was in it by then (owner, 2026-12-27): what was not finished is not given.
const held = (id: string, fired: number) => {
  const weapon = createArsenal().create(id, { seed: 7, reserve: 60 })
  const pull = (): void => {
    weapon.release()
    weapon.trigger([0, 1.6, 0], [0, 0, -1], 0.3, false)
    weapon.update(0.6)
  }
  weapon.update(3)
  for (let i = 0; i < fired; i++) pull()
  return weapon
}
/** Runs `share` of the reload just begun. */
const reloads = (weapon: ReturnType<typeof held>, share: number, kind?: 'full'): void => {
  expect(weapon.reload(kind)).toBe(true)
  const { start, end } = weapon.phase!
  weapon.update(0)
  for (let i = 0; i < 40; i++) weapon.update(((end - start) * share) / 40)
}

describe('a weapon let go of', () => {
  it('in the middle of a magazine change: the magazine is out and only the round in the chamber is left, for good', () => {
    const weapon = held('glock_17', 5)
    expect(weapon.ammo).toBe(12)
    reloads(weapon, 0.3)
    expect(weapon.letGo()).toBe(true)
    expect([weapon.reloading, weapon.ammo, weapon.reserve]).toEqual([false, 1, 60])
    weapon.update(10)
    expect([weapon.ammo, weapon.reserve]).toEqual([1, 60])
    // and it is reloaded as any other
    reloads(weapon, 1.01)
    expect(weapon.ammo).toBe(18)
  })
  it('with the new magazine already in it, that one stays; empty, only once a round is chambered', () => {
    const weapon = held('glock_17', 5)
    reloads(weapon, 0.7)
    weapon.letGo()
    expect(weapon.ammo).toBe(18)
    const empty = held('glock_17', 17)
    expect(empty.ammo).toBe(0)
    reloads(empty, 0.7)
    empty.letGo()
    empty.update(10)
    expect([empty.ammo, empty.reserve]).toEqual([0, 60])
  })
  it('a revolver keeps the rounds that went in one by one; with a loader, its cases out, it is empty', () => {
    const weapon = held('colt_python', 4)
    const { ammo } = weapon
    reloads(weapon, 0.55)
    weapon.letGo()
    const { ammo: now, reserve } = weapon
    expect(now).toBeGreaterThan(ammo)
    expect(now).toBeLessThan(6)
    expect(reserve).toBe(60 - (now - ammo))
    weapon.update(10)
    expect(weapon.ammo).toBe(now)
    const quick = held('colt_python', 4)
    reloads(quick, 0.4, 'full')
    quick.letGo()
    expect([quick.ammo, quick.reserve]).toEqual([0, 60])
  })
  it('says so when it was at no reload, and changes nothing', () => {
    const weapon = held('glock_17', 2)
    expect(weapon.letGo()).toBe(false)
    expect(weapon.ammo).toBe(15)
  })
})

describe('an arm that shakes', () => {
  const shots = (stance?: object) => {
    const weapon = createArsenal().create('glock_17', { seed: 11, reserve: 60 })
    weapon.update(3)
    if (stance) weapon.setStance(stance)
    return Array.from({ length: 10 }, () => {
      weapon.release()
      const [shot] = weapon.trigger([0, 1.6, 0], [0, 0, -1], 0.016, false).shots
      weapon.update(1.5)
      return shot!.direction
    })
  }
  const off = (ways: ReturnType<typeof shots>): number => Math.max(...ways.map(([, , z]) => (Math.acos(-z) * 180) / Math.PI))

  it('sends the rounds that much farther off the aim, and a steady one shoots exactly as before', () => {
    const before = shots()
    expect(shots({ unsteadyDeg: 0 })).toEqual(before)
    const shaken = off(shots({ unsteadyDeg: 2.5 }))
    expect(shaken).toBeGreaterThan(off(before) + 1)
    expect(shaken).toBeLessThan(off(before) + 2.6)
  })
})

// Where `round_in` only opens the loading, nothing is in until the action is closed (bolt, pump, lever, tube).
describe('a long gun let go of in the middle of its loading', () => {
  const loading = (id: string, fired: number, share: number) => {
    const weapon = held(id, fired)
    const { ammo, reserve } = weapon
    reloads(weapon, share, 'full')
    expect(weapon.letGo()).toBe(true)
    weapon.update(10)
    return { got: [weapon.ammo, weapon.reserve], had: [ammo, reserve] }
  }
  it.each(['mauser_kar98k', 'm1_garand', 'sks', 'remington_870', 'winchester_1894', 'benelli_m4'])('%s gets no round 20% in', (id) => {
    for (const fired of [1, 30]) {
      const { got, had } = loading(id, fired, 0.2)
      expect(got, `${fired} fired`).toEqual(had)
    }
  })
  it.each([['mauser_kar98k', 1], ['m1_garand', 30], ['sks', 30], ['remington_870', 30], ['winchester_1894', 30], ['benelli_m4', 30]] as const)('%s keeps them once the action is closed', (id, fired) => {
    const { got, had } = loading(id, fired, 0.95)
    expect(got[0]).toBeGreaterThan(had[0]!)
    expect(got[0]! + got[1]!).toBe(had[0]! + had[1]!)
  })
})

// The stroke that chambers the first round of a tube, cut short: nothing goes in, and it is still owed.
describe('a pump gun let go of while its action is worked', () => {
  const working = (id: string) => {
    const weapon = held(id, 30)
    weapon.reload()
    for (let i = 0; i < 400 && weapon.ammo === 0; i++) weapon.update(0.02)
    expect(weapon.ammo).toBeGreaterThan(0)
    expect(weapon.trigger([0, 0, 0], [0, 0, 1], 0.001).status).toBe('reloading')
    return weapon
  }
  it.each(['remington_870', 'mossberg_500'])('%s keeps its rounds and still has none chambered', (id) => {
    const weapon = working(id)
    const { ammo, reserve } = weapon
    expect(weapon.letGo()).toBe(true)
    weapon.update(5)
    expect([weapon.ammo, weapon.reserve]).toEqual([ammo, reserve])
    expect(weapon.snapshot().unchambered).toBe(true)
  })
})
