import { describe, expect, it } from 'vitest'

import { createArsenal, DOUBLE_ACTION_SECONDS, HANDGUNS, REVOLVER_CLOSE_SECONDS, REVOLVER_OPEN_SECONDS } from '../src'
import type { WeaponEvent } from '../src'

/** A revolver is loaded one round at a time by default (spec 032): the rule's seconds are those the hands take, and the trigger cuts it short. */
const calm = createArsenal({ seed: 1, rules: { faults: false } })
type Weapon = ReturnType<typeof calm.create>
const ORIGIN: [number, number, number] = [0, 0, 0]
const AIM: [number, number, number] = [0, 0, -1]
const revolvers = Object.keys(HANDGUNS).filter((id) => HANDGUNS[id]!.cylinder !== null)

/** A revolver with `shots` of its rounds fired, at rest. */
const fired = (id: string, shots: number): Weapon => {
  const weapon = calm.create(id)
  for (let i = 0; i < shots; i++) {
    weapon.trigger(ORIGIN, AIM, 0, false)
    weapon.update(1)
  }
  weapon.drain()
  return weapon
}
const run = (weapon: Weapon, seconds: number): WeaponEvent[] => {
  weapon.update(seconds)
  return weapon.drain()
}

describe('the reload of a revolver by the rule', () => {
  it('has revolvers that load round by round', () => expect(revolvers.length).toBeGreaterThanOrEqual(6))

  it.each(revolvers)('%s: it says how many go in, each after the cylinder is opened, and it closes after the last', (id) => {
    const weapon = fired(id, 3)
    const capacity = weapon.capacity
    expect(weapon.reload()).toBe(true)
    expect(weapon.drain().find((event) => event.type === 'reload')).toMatchObject({ phase: 'start', kind: 'one_by_one', rounds: 3 })
    run(weapon, REVOLVER_OPEN_SECONDS + 0.99)
    expect(weapon.ammo).toBe(capacity - 3)
    run(weapon, 0.02)
    expect(weapon.ammo).toBe(capacity - 2)
    run(weapon, 2)
    expect(weapon.ammo).toBe(capacity)
    expect(weapon.reloading, 'still closing').toBe(true)
    expect(run(weapon, REVOLVER_CLOSE_SECONDS).some((event) => event.type === 'reload' && event.phase === 'end')).toBe(true)
  })

  it.each(revolvers)('%s: cut short by the trigger it keeps what went in, and fires only once closed', (id) => {
    const weapon = fired(id, 4)
    const before = weapon.ammo
    weapon.reload()
    run(weapon, REVOLVER_OPEN_SECONDS + 3.3)
    expect(weapon.ammo).toBe(before + 3)
    expect(weapon.trigger(ORIGIN, AIM, 0, false).status).toBe('cooldown')
    expect(weapon.reloading).toBe(false)
    expect(weapon.ammo).toBe(before + 3)
    weapon.release()
    run(weapon, REVOLVER_CLOSE_SECONDS)
    expect(weapon.trigger(ORIGIN, AIM, 0, false).status).toBe('pulling')
    run(weapon, DOUBLE_ACTION_SECONDS)
    expect(weapon.ammo).toBe(before + 2)
  })

  it.each(revolvers)('%s: a round already in its chamber stays in it when the trigger cuts in', (id) => {
    for (const { share, kept } of [{ share: 0.95, kept: 1 }, { share: 0.7, kept: 0 }]) {
      const weapon = fired(id, 4)
      const before = weapon.ammo
      weapon.reload()
      run(weapon, REVOLVER_OPEN_SECONDS + share)
      weapon.trigger(ORIGIN, AIM, 0, false)
      expect(weapon.ammo, `cut at ${share} of the trip`).toBe(before + kept)
    }
  })

  it('all at once with a speed loader it says no count', () => {
    const weapon = fired('sw_686', 2)
    weapon.reload('full')
    expect(weapon.drain().find((event) => event.type === 'reload')).not.toHaveProperty('rounds')
  })
})
