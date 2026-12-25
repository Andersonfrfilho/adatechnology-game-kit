import { describe, expect, it } from 'vitest'

import { ATTACHMENTS, HANDGUNS, WEAPONS, createArsenal } from '../src'
import type { WeaponState } from '../src'

const arsenal = createArsenal({ rules: { faults: false } })
const FOREVER = 60
const handguns = WEAPONS.filter(({ id }) => id in HANDGUNS)
const OWN = ['pistol_suppressor', 'pistol_red_dot', 'pistol_light', 'pistol_laser', 'extended_magazine'] as const

/** What each handgun takes, by the letters: silencer, dot sight, rail (light or laser), longer magazine. A new handgun has to be put here on purpose. */
const TAKES: Readonly<Record<string, string>> = {
  glock_17: 'S D R M', glock_18: 'R M', glock_19: 'S D R M', sig_sauer_p226: 'S D R M', sig_sauer_p320: 'S D R M', hk_usp: 'S R', walther_p99: 'R M', fn_five_seven: 'S D R M',
  beretta_92fs: 'S M', cz_75: 'S', colt_m1911: 'S', makarov_pm: '', desert_eagle_mark_xix: 'D',
  taurus_g2c: 'R', taurus_ts9: 'R', taurus_th380: 'R', taurus_pt100: '',
  taurus_82: '', sw_686: '', sw_model_29: '', colt_python: '',
}
const LETTER = { pistol_suppressor: 'S', pistol_red_dot: 'D', pistol_light: 'R', pistol_laser: 'R', extended_magazine: 'M' } as const

const put = (gun: WeaponState, id: string): WeaponState => {
  const done = gun.fit(id)
  if (!done.ok) throw new Error(`${gun.def.id}: ${id} refused (${done.reason})`)
  gun.update(FOREVER)
  gun.drain()
  return gun
}
const named = Object.entries(TAKES)

describe('what a handgun takes', () => {
  it.each(named)('%s takes %s, and nothing else of the catalogue', (id, takes) => {
    const offered = ATTACHMENTS.filter((part) => arsenal.canFit(id, part.id).ok).map((part) => part.id)
    expect(new Set(offered)).toEqual(new Set(OWN.filter((part) => takes.includes(LETTER[part]))))
  })

  it('every handgun with a make of its own is in the list', () => {
    expect(handguns.filter(({ id, mounts }) => !(id in TAKES) && (mounts ?? []).some(({ kind }) => kind !== 'magazine')).map(({ id }) => id)).toEqual([])
  })

  it('no other weapon takes a handgun’s parts', () => {
    const wrong = WEAPONS.filter(({ id }) => !(id in HANDGUNS)).flatMap(({ id }) => OWN.slice(0, 4).filter((part) => arsenal.canFit(id, part).ok).map((part) => `${id}: ${part}`))
    expect(wrong).toEqual([])
  })

  it.each([['glock_17', 33], ['glock_18', 33], ['glock_19', 33], ['sig_sauer_p226', 20], ['sig_sauer_p320', 21], ['walther_p99', 20], ['fn_five_seven', 30], ['beretta_92fs', 30]] as const)('%s with its longer magazine holds %i', (id, rounds) => {
    const gun = put(arsenal.create(id, { reserve: 90 }), 'extended_magazine')
    expect(gun.capacity).toBe(rounds)
    gun.remove('extended_magazine')
    gun.update(FOREVER)
    expect(gun.capacity).toBe(arsenal.create(id).capacity)
  })

  it('they all go on in the field, and are heavier than nothing', () => {
    for (const id of OWN) {
      const def = arsenal.attachments.get(id)!
      expect(def.install, id).toBe('field')
      expect(def.mass, id).toBeGreaterThan(0)
    }
  })
})

describe('a dot sight with a switch', () => {
  it('is on as it goes on, helps the aim only while on, and turns off and on', () => {
    const gun = arsenal.create('glock_17')
    const bare = gun.aimSeconds
    put(gun, 'pistol_red_dot')
    const lit = gun.aimSeconds
    expect(gun.attachments[0]).toMatchObject({ id: 'pistol_red_dot', on: true })
    expect(lit).toBeLessThan(bare)
    expect(gun.toggle('pistol_red_dot')).toBe(false)
    expect(gun.aimSeconds).toBeGreaterThan(lit)
    expect(gun.toggle('pistol_red_dot')).toBe(true)
    expect(gun.aimSeconds).toBeCloseTo(lit, 9)
  })

  it('a sight without one has nothing to turn', () => {
    const rifle = arsenal.create('colt_m4a1')
    if (!rifle.attachments.some(({ id }) => id === 'red_dot')) {
      rifle.fit('red_dot', { install: 'bench' })
      rifle.update(FOREVER)
    }
    expect(rifle.toggle('red_dot')).toBeNull()
  })
})
