import { describe, expect, it } from 'vitest'

import { MELEE_GRIPS, canChangeMeleeHands, createArsenal, defaultMeleeHands, meleeHandsScale, meleeSwingOf } from '../src'

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const ids = Object.keys(MELEE_GRIPS)

describe('melee grips (owner, 2026-12-08): data in the SDK, two hands hit harder and slower', () => {
  it('every weapon of the table is a melee weapon of the arsenal', () => {
    for (const id of ids) expect(arsenal.weapons.get(id)?.action.kind, id).toBe('melee')
  })

  it('the owner’s split: two hands, either, one only, and the throwable blades', () => {
    const of = (hands: string): string[] => ids.filter((id) => MELEE_GRIPS[id]?.hands === hands).sort()
    expect(of('two')).toEqual(['axe', 'baseball_bat', 'crowbar', 'iron_pipe', 'katana', 'nail_bat', 'pickaxe', 'sledgehammer'])
    expect(of('either')).toEqual(['hammer', 'hatchet', 'machete'])
    // the police baton is a side-handle baton (a tonfa): the fist on its side handle, the long arm along the forearm, never in two hands (owner, 2026-12-08)
    expect(of('one')).toEqual(['cast_iron_skillet', 'kabar', 'knife', 'meat_cleaver', 'police_baton', 'sickle', 'tactical_knife'])
    expect(ids.filter((id) => MELEE_GRIPS[id]?.throwable).sort()).toEqual(['axe', 'hatchet', 'kabar', 'knife', 'machete', 'meat_cleaver', 'tactical_knife'])
    expect(defaultMeleeHands('axe')).toBe(2)
    expect(defaultMeleeHands('machete')).toBe(1)
    expect(canChangeMeleeHands('knife')).toBe(false)
    expect(canChangeMeleeHands('machete')).toBe(true)
  })

  it.each(ids.filter((id) => canChangeMeleeHands(id)))('%s: the swing in two hands carries more energy than in one, at a person’s head speeds', (id) => {
    const def = arsenal.weapons.get(id)!
    const one = meleeSwingOf(def, 1)
    const two = meleeSwingOf(def, 2)
    expect(two.energy).toBeGreaterThan(one.energy)
    for (const swing of [one, two]) {
      expect(swing.headSpeed).toBeGreaterThan(5)
      expect(swing.headSpeed).toBeLessThan(30)
    }
  })

  // the light ones (one hand by default) swing faster in one hand; a heavy head (a sledgehammer, a pickaxe) the forearm alone cannot bring up to speed, so one hand is no faster there
  it.each(ids.filter((id) => MELEE_GRIPS[id]?.hands === 'either'))('%s: two hands are slower than one', (id) => {
    const def = arsenal.weapons.get(id)!
    expect(meleeSwingOf(def, 2).seconds).toBeGreaterThan(meleeSwingOf(def, 1).seconds)
  })

  it('the data is the default grip: the other grip scales it, the own one leaves it', () => {
    const machete = arsenal.weapons.get('machete')!
    expect(meleeHandsScale(machete, 1)).toEqual({ energy: 1, seconds: 1 })
    expect(meleeHandsScale(machete, 2).energy).toBeGreaterThan(1)
    const axe = arsenal.weapons.get('axe')!
    expect(meleeHandsScale(axe, 1).energy).toBeLessThan(1)
  })

  it('a weapon state swings in the hands it is held in: two hands deliver more energy and wait longer for the next blow', () => {
    const blow = (id: string, hands: 1 | 2): { energy: number; second: string } => {
      const state = arsenal.create(id)
      state.update(5)
      expect(state.setHands(hands)).toBe(hands)
      const first = state.trigger([0, 1.6, 0], [0, 0, -1], 0)
      const use = first.uses[0]
      state.update(60 / (arsenal.weapons.get(id)!.action as { rpm: number }).rpm + 0.01)
      return { energy: use?.kind === 'melee' ? use.energy : 0, second: state.trigger([0, 1.6, 0], [0, 0, -1], 0).status }
    }
    const one = blow('machete', 1)
    const two = blow('machete', 2)
    expect(two.energy).toBeGreaterThan(one.energy)
    // in one hand the next blow is ready after the data's rate; in two it is not yet
    expect(one.second).toBe('ok')
    expect(two.second).toBe('cooldown')
  })

  it('a weapon of one grip keeps it', () => {
    const knife = arsenal.create('knife')
    expect(knife.setHands(2)).toBe(1)
    expect(arsenal.create('axe').hands).toBe(2)
  })
})
