import { describe, expect, it } from 'vitest'

import { MELEE_GRIPS, THROW_STYLES, createArsenal, defaultMeleeHands, throwSpecOf, throwStylesOf } from '../src'
import type { ThrowStyleId } from '../src'

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })

/** Every weapon thrown by hand: the throwables that are not set down, and the blades the grips table marks throwable. */
const thrown = (): string[] => {
  const ids: string[] = []
  for (const [id, def] of arsenal.weapons) {
    if (def.action.kind === 'throwable' && !def.tags?.includes('placed')) ids.push(id)
    if (MELEE_GRIPS[id]?.throwable) ids.push(id)
  }
  return ids.sort()
}

describe('throw contract (CLAUDE.md §19, TA.5.0): every hand-thrown weapon says how it leaves the hand', () => {
  it('every hand-thrown weapon has a contract, and the contract has no weapon that is not thrown', () => {
    expect(Object.keys(THROW_STYLES).sort()).toEqual(thrown())
  })

  it.each(thrown())('%s: the style, the grip and the requirements are consistent', (id) => {
    const spec = throwSpecOf(id)!
    expect(spec.alt).not.toBe(spec.style)
    expect(spec.grip === 'two').toBe(spec.style === 'overhead_two_hand')
    if (MELEE_GRIPS[id]) expect(spec.grip === 'two', id).toBe(defaultMeleeHands(id) === 2)
    const def = arsenal.weapons.get(id)!
    if (def.action.kind === 'throwable') expect(spec.requires?.length, id).toBeGreaterThan(0)
    else expect(spec.requires, id).toBeUndefined()
  })

  it('the owner’s split (2026-12-11): grenades overhand with underhand as the alternative, molotov overhand only, blades overhand, the two-hand axe over the head', () => {
    const style = (id: string): ThrowStyleId[] => [...throwStylesOf(id)]
    expect(style('frag_grenade')).toEqual(['overhand', 'underhand'])
    expect(style('molotov')).toEqual(['overhand'])
    expect(style('knife')).toEqual(['overhand'])
    expect(style('axe')).toEqual(['overhead_two_hand'])
    expect(throwSpecOf('molotov')?.requires).toEqual(['lit'])
    expect(throwSpecOf('frag_grenade')?.requires).toEqual(['pin'])
    expect(throwSpecOf('pistol_9mm')).toBeUndefined()
    expect(throwStylesOf('pistol_9mm')).toEqual([])
  })
})
