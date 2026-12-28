import { describe, expect, it } from 'vitest'

import { createArsenal } from '../src'
import type { Vec3, WeaponEvent, WeaponState } from '../src'

const ORIGIN: Vec3 = [0, 1.5, 0]
const AIM: Vec3 = [0, 0, -1]
const arsenal = createArsenal({ rules: { faults: false } })

const pull = (gun: WeaponState) => {
  const result = gun.trigger(ORIGIN, AIM, 1 / 60, false)
  gun.release()
  return result
}
const run = (gun: WeaponState, seconds: number): WeaponEvent[] => {
  const events: WeaponEvent[] = []
  for (let t = 0; t < seconds; t += 1 / 60) {
    gun.update(1 / 60)
    events.push(...gun.drain())
  }
  return events
}
const stages = (events: readonly WeaponEvent[]): string[] => events.flatMap((event) => (event.type === 'reload_stage' ? [event.stage] : []))
/** The 870 run dry, its reload started, `fed` rounds in. */
const loading = (fed: number): WeaponState => {
  const gun = arsenal.create('remington_870', { reserve: 100 })
  run(gun, 5)
  while (gun.ammo > 0) {
    pull(gun)
    run(gun, 2)
  }
  expect(gun.reload()).toBe(true)
  for (let n = 0; gun.ammo < fed && n < 600; n++) run(gun, 1 / 60)
  return gun
}

describe('a tube filled from empty has nothing chambered until the action is worked', () => {
  it('the trigger in the middle of the loading stops it and pumps; only then it fires', () => {
    const gun = loading(2)
    expect(pull(gun).status).toBe('reloading')
    const events = run(gun, 3)
    expect(stages(events)).toContain('pump_cycle')
    expect(events.some((event) => event.type === 'feed')).toBe(false)
    expect(gun.reloading).toBe(false)
    expect(gun.ammo).toBe(2)
    expect(pull(gun).status).toBe('ok')
    expect(gun.ammo).toBe(1)
  })

  it('pulled again while it pumps, it still waits', () => {
    const gun = loading(2)
    pull(gun)
    run(gun, 0.2)
    expect(pull(gun).status).toBe('reloading')
    expect(gun.ammo).toBe(2)
  })

  it('kept in a snapshot: the trigger pumps first', () => {
    const gun = loading(3)
    const back = arsenal.restore(gun.snapshot())
    run(back, 5)
    expect(pull(back).status).toBe('reloading')
    expect(stages(run(back, 3))).toContain('pump_cycle')
    expect(back.ammo).toBe(3)
    expect(pull(back).status).toBe('ok')
  })

  it('worked by hand, a round is chambered and none thrown out', () => {
    const gun = arsenal.restore({ ...loading(3).snapshot() })
    run(gun, 5)
    expect(gun.rackByHand()).toBe(false)
    expect(gun.ammo).toBe(3)
    expect(pull(gun).status).toBe('ok')
  })

  it('topped up over a round in the chamber, the trigger still fires at once', () => {
    const gun = arsenal.create('remington_870', { reserve: 100 })
    run(gun, 5)
    pull(gun)
    run(gun, 2)
    expect(gun.reload()).toBe(true)
    expect(pull(gun).status).toBe('ok')
  })
})
