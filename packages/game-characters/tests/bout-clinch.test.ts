import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** Plain vitals: `health` and nothing else; a blow takes 10 of it. */
const vitalsOf = (health: number): pure.BoutVitals => {
  const state = { health, stamina: 90, stun: 0, knockedOut: false, cause: null as 'stun' | 'health' | null }
  return {
    state,
    maxHealth: health,
    maxStamina: 90,
    spend: () => true,
    canAfford: () => true,
    take() {
      state.health -= 10
      state.knockedOut = state.health <= 0
      return { damage: 10, stun: 0, knockout: state.knockedOut ? 'health' : null }
    },
    step: () => undefined,
    speed: () => 1,
    guard: () => 1,
    wake: () => undefined,
  }
}

/** A bout whose two stand in their guards, `health` each. */
const inGuard = (health = 100): pure.Bout => {
  const bout = pure.createBout({ seed: 4, fighters: [{ id: 'a', skill: 'trained', style: 'block' }, { id: 'b', skill: 'trained', style: 'block' }], vitals: [vitalsOf(health), vitalsOf(health)] })
  for (let i = 0; i < 2000 && !bout.fighters.every(({ phase }) => phase === 'guard'); i++) bout.step(1 / 60)
  expect(bout.fighters.map(({ phase }) => phase)).toEqual(['guard', 'guard'])
  return bout
}

describe('bout: a clinch', () => {
  it('holds both: neither walks, strikes nor steps until it parts, and then they fight on', () => {
    const bout = inGuard()
    const at = bout.fighters.map(({ place }) => ({ ...place }))
    expect(bout.clinch(0)).toBe(true)
    expect(bout.clinch(1)).toBe(false)
    for (let i = 0; i < 180; i++) expect(bout.step(1 / 60)).toEqual([])
    expect(bout.fighters.map(({ phase }) => phase)).toEqual(['clinch', 'clinch'])
    expect(bout.fighters.map(({ place }) => place)).toEqual(at)
    bout.part()
    expect(bout.fighters.map(({ phase }) => phase)).toEqual(['guard', 'guard'])
    const kinds = new Set<string>()
    for (let i = 0; i < 600; i++) for (const event of bout.step(1 / 60)) kinds.add(event.type)
    expect(kinds.has('contact')).toBe(true)
  })

  it('takes a knee without letting go, told once with the next step', () => {
    const bout = inGuard()
    bout.clinch(0)
    bout.knee(1)
    expect(bout.fighters[0].vitals.state.health).toBe(90)
    expect(bout.fighters[0].phase).toBe('clinch')
    expect(bout.step(1 / 60)).toMatchObject([{ type: 'contact', by: 1, move: pure.BOUT_KNEE, outcome: 'landed' }])
    expect(bout.step(1 / 60)).toEqual([])
  })

  it('a knee that lays the other out: the one left wins as it parts', () => {
    const bout = inGuard(10)
    bout.clinch(0)
    bout.knee(0)
    expect(bout.step(1 / 60).map(({ type }) => type)).toEqual(['contact', 'knockout'])
    expect(bout.fighters[1].phase).toBe('fall')
    bout.part()
    expect(bout.fighters[0].phase).toBe('won')
    expect(bout.fighters[1].phase).toBe('fall')
  })

  it('is refused out of the guard, and a knee out of a clinch is nothing', () => {
    const bout = pure.createBout({ seed: 4, fighters: [{ id: 'a', skill: 'trained', style: 'block' }, { id: 'b', skill: 'trained', style: 'block' }], vitals: [vitalsOf(100), vitalsOf(100)] })
    bout.step(1 / 60)
    expect(bout.clinch(0)).toBe(false)
    bout.knee(0)
    expect(bout.fighters[1].vitals.state.health).toBe(100)
  })
})
