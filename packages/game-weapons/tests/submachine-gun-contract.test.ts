import { describe, expect, it } from 'vitest'

import { SUBMACHINE_GUNS, WEAPONS } from '../src'

/** Submachine guns still without their contract. Only shrinks. */
const PENDING_GUNS = ['taurus_smt9']
/** Facts of a contract still to be read in a manual, a maker's page, an article or a photo. Only shrinks. */
const PENDING_FACTS: Readonly<Record<string, readonly string[]>> = {
  hk_mp5a3: ['seating'],
  hk_mp5sd3: ['seating'],
  hk_mp5k: ['seating'],
  hk_ump_45: ['charging', 'seating'],
  hk_ump9: ['bolt', 'charging', 'ejects', 'holdsOpen', 'release', 'seating', 'selector', 'support'],
  hk_mp7a1: ['bolt', 'ejects', 'holdsOpen', 'selector'],
  fn_p90: ['holdsOpen', 'seating', 'selector', 'support'],
  fn_ps90: ['holdsOpen', 'seating', 'support'],
  kriss_vector: ['ejects', 'release', 'seating', 'selector', 'support'],
  cz_scorpion_evo_3: ['charging', 'ejects', 'seating', 'selector'],
  uzi: ['holdsOpen', 'support'],
  mini_uzi: ['charging', 'ejects', 'holdsOpen', 'release', 'selector', 'support'],
  mac_10: ['holdsOpen', 'selector'],
  sig_mpx: ['ejects', 'holdsOpen', 'seating', 'support'],
  pp19_bizon: ['ejects', 'holdsOpen'],
  vz61: ['seating', 'support'],
  mp40: ['ejects', 'holdsOpen', 'seating'],
  ppsh_41: ['charging', 'holdsOpen', 'seating'],
  thompson_m1a1: ['bolt', 'ejects', 'holdsOpen', 'release', 'seating', 'selector', 'support'],
}
const FACTS = ['bolt', 'charging', 'ejects', 'holdsOpen', 'release', 'seating', 'selector', 'support'] as const
/** The arsenal's generic gun is no maker's. */
const guns = WEAPONS.filter(({ id, category }) => category === 'smg' && id !== 'smg_9mm')

describe('every submachine gun comes in with its contract', () => {
  it('has one, but for those still pending', () => {
    expect(guns.map(({ id }) => id).filter((id) => !SUBMACHINE_GUNS[id]).sort()).toEqual(PENDING_GUNS)
    expect(Object.keys(SUBMACHINE_GUNS).filter((id) => !guns.some((gun) => gun.id === id))).toEqual([])
  })

  it.each(Object.entries(SUBMACHINE_GUNS))('%s says where each fact was read, and claims none that was not', (id, gun) => {
    expect(Object.keys(gun.sources).sort()).toEqual([...FACTS])
    expect(FACTS.filter((fact) => gun.sources[fact] === null)).toEqual(PENDING_FACTS[id] ?? [])
    for (const fact of FACTS) {
      expect(gun[fact] === null, fact).toBe(gun.sources[fact] === null)
      if (gun.sources[fact] !== null) expect(gun.sources[fact]).toMatch(/^https:\/\//)
    }
  })

  it.each(Object.entries(SUBMACHINE_GUNS).filter(([, gun]) => gun.selector))('%s fires in the arsenal the ways its selector has', (id, gun) => {
    const { action } = guns.find((weapon) => weapon.id === id)!
    if (action.kind !== 'firearm') throw new Error(`${id} is no firearm`)
    expect([...action.modes].sort()).toEqual(gun.selector!.positions.filter((position) => position !== 'safe').sort())
  })
})
