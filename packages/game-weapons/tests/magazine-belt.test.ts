import { describe, expect, it } from 'vitest'
import { GUN_MAGAZINES, createArsenal, createMagazineBelt, magazineKg, magazineSpecOf, sumMagazines } from '../src'
import type { MagazineBelt, OldMagazine, WeaponEvent, WeaponState } from '../src'

const arsenal = createArsenal({ seed: 7 })
const CHANGERS = [...arsenal.weapons.values()].filter(({ action }) => action.kind === 'firearm' && ['pistol', 'magazine', 'top_magazine', 'bolt_magazine'].includes(action.family ?? ''))

const specOf = (id: string, capacity: number, rounds = capacity) => {
  const caliber = arsenal.create(id).caliber
  if (!caliber) throw new Error(id)
  return { ...magazineSpecOf([id], caliber, capacity), rounds }
}

/** The weapon drawn, `fired` rounds short, with a belt of magazines of these rounds. */
const armed = (id: string, belt: MagazineBelt, spent: number, old: OldMagazine = 'keep'): { gun: WeaponState; events: WeaponEvent[]; run: (seconds: number) => void } => {
  const fresh = arsenal.create(id)
  const gun = arsenal.restore({ ...fresh.snapshot(), ammo: fresh.capacity - spent }, { seed: 3 })
  gun.oldMagazine = old
  expect(gun.carry(belt)).toBe(true)
  const events: WeaponEvent[] = []
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      gun.update(1 / 60)
      events.push(...gun.drain())
    }
  }
  return { gun, events, run }
}

describe('magazines counted one by one', () => {
  it('gives each its number, never used again, and adds up what is carried', () => {
    const belt = createMagazineBelt([specOf('hk_mp5a3', 30), specOf('hk_mp5a3', 15, 5)])
    expect(belt.carried.map(({ number }) => number)).toEqual([1, 2])
    belt.take(2)
    expect(belt.add(specOf('hk_mp5a3', 15)).number).toBe(3)
    const sum = sumMagazines(belt.carried)
    expect(sum).toMatchObject({ magazines: 2, rounds: 45, capacity: 45, unweighed: 0 })
    expect(sum.kg).toBeCloseTo(belt.carried.reduce((kg, one) => kg + (magazineKg(one) ?? Number.NaN), 0), 9)
    expect(sum.kg).toBeGreaterThan(45 * 0.008)
  })

  it('says how many have no mass on record instead of weighing them as nothing', () => {
    expect(sumMagazines(createMagazineBelt([specOf('uzi', 32), specOf('sig_mpx', 50)]).carried).unweighed).toBe(1)
  })

  it('weighs the magazine of the gun, not one of the same calibre and capacity', () => {
    expect(specOf('vz61', 20).emptyKg).toBe(0.11)
    expect(specOf('hk_ump_45', 25).emptyKg).toBe(0.17)
    expect(specOf('mp40', 32).emptyKg).not.toBe(specOf('uzi', 32).emptyKg)
  })

  it('every figure of a gun names a gun that takes it, and its source', () => {
    for (const [key, { emptyKg, source }] of Object.entries(GUN_MAGAZINES)) {
      const id = key.slice(0, key.lastIndexOf('_'))
      expect(arsenal.weapons.has(id), key).toBe(true)
      expect(emptyKg, key).toBeGreaterThan(0)
      expect(source, key).not.toBe('')
    }
  })

  it('refuses more rounds than it holds, and the same number twice', () => {
    expect(() => createMagazineBelt([specOf('hk_mp5a3', 30, 31)])).toThrow()
    const belt = createMagazineBelt([specOf('hk_mp5a3', 30)])
    expect(() => belt.put(belt.carried[0]!)).toThrow()
  })

  it.each(['keep', 'drop'] as const)('%s: the old one goes where the player said, with its number and its rounds', (old) => {
    const belt = createMagazineBelt([specOf('hk_mp5a3', 30)])
    const { gun, events, run } = armed('hk_mp5a3', belt, 10, old)
    const before = gun.magazine
    expect(before?.rounds).toBe(19)
    expect(gun.reload()).toBe(true)
    run(8)
    expect(gun.ammo).toBe(31)
    expect(gun.magazine?.number).toBe(1)
    expect(belt.carried).toEqual(old === 'keep' ? [before] : [])
    expect(gun.reserve).toBe(old === 'keep' ? 19 : 0)
    expect(events.filter(({ type }) => type === 'magazine_out')).toMatchObject([{ magazine: before, to: old === 'keep' ? 'belt' : 'ground' }])
  })

  it('an empty one falls even when the player keeps them', () => {
    const belt = createMagazineBelt([specOf('hk_mp5a3', 30)])
    const { gun, events, run } = armed('hk_mp5a3', belt, 30)
    gun.reload()
    run(8)
    expect(gun.ammo).toBe(30)
    expect(events.find(({ type }) => type === 'magazine_out')).toMatchObject({ to: 'ground', magazine: { rounds: 0 } })
  })

  it('takes longer to keep the old one than to drop it', () => {
    const lasting = (old: OldMagazine): number => {
      const { gun } = armed('glock_17', createMagazineBelt([specOf('glock_17', 17)]), 8, old)
      gun.reload()
      return (gun.phase?.end ?? 0) - (gun.phase?.start ?? 0)
    }
    expect(lasting('keep')).toBeGreaterThan(lasting('drop') * 1.1)
  })

  it('puts in the fullest, or the one chosen; the gun then holds what that one holds', () => {
    const belt = createMagazineBelt([specOf('hk_mp5a3', 15), specOf('hk_mp5a3', 30)])
    const { gun, run } = armed('hk_mp5a3', belt, 20)
    expect(belt.next('hk_mp5a3')?.number).toBe(2)
    belt.choose(1)
    gun.reload()
    run(8)
    expect([gun.capacity, gun.ammo, gun.magazine?.number]).toEqual([15, 16, 1])
  })

  it('does not change for one with no more in it, nor for another gun’s', () => {
    const { gun } = armed('hk_mp5a3', createMagazineBelt([specOf('hk_mp5a3', 30, 5), specOf('glock_17', 17)]), 10)
    expect(gun.reload()).toBe(false)
    expect(gun.reserve).toBe(5)
  })

  it('put down mid change, no round is lost or made', () => {
    const { gun: probe } = armed('hk_mp5a3', createMagazineBelt([specOf('hk_mp5a3', 30)]), 10)
    probe.reload()
    const whole = (probe.phase?.end ?? 0) - (probe.phase?.start ?? 0)
    for (let part = 0; part <= 1; part += 0.1) {
      const belt = createMagazineBelt([specOf('hk_mp5a3', 30)])
      const { gun, run } = armed('hk_mp5a3', belt, 10)
      gun.reload()
      run(whole * part)
      gun.letGo()
      expect(gun.ammo + sumMagazines(belt.carried).rounds, `let go at ${part.toFixed(1)}`).toBe(50)
    }
  })

  it('comes back from a snapshot with its number, its size and its rounds', () => {
    const belt = createMagazineBelt([specOf('hk_mp5a3', 15)])
    const { gun, run } = armed('hk_mp5a3', belt, 30)
    gun.reload()
    run(8)
    const again = arsenal.restore(gun.snapshot())
    again.carry(createMagazineBelt())
    expect(again.magazine).toEqual(gun.magazine)
    expect([again.ammo, again.capacity]).toEqual([15, 15])
  })

  it('a gun that does not change magazines has none to count', () => {
    for (const id of ['remington_870', 'colt_python', 'fn_minimi']) expect(arsenal.create(id).carry(createMagazineBelt()), id).toBe(false)
  })

  it.each(CHANGERS.map(({ id }) => id))('%s: every round is accounted for over three changes, kept or dropped', (id) => {
    for (const old of ['keep', 'drop'] as const) {
      const capacity = arsenal.create(id).capacity
      const belt = createMagazineBelt([1, 2, 3].map(() => specOf(id, capacity)))
      const { gun, events, run } = armed(id, belt, capacity - 1, old)
      const total = gun.ammo + sumMagazines(belt.carried).rounds
      for (let change = 0; change < 3; change++) {
        gun.reload()
        run(14)
      }
      const fallen = events.reduce((sum, event) => sum + (event.type === 'magazine_out' && event.to === 'ground' ? event.magazine.rounds : 0), 0)
      expect(gun.ammo + sumMagazines(belt.carried).rounds + fallen, old).toBe(total)
      expect(gun.reserve, old).toBe(sumMagazines(belt.carried).rounds)
    }
  })
})
