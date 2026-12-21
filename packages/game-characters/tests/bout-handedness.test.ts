import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A bout of left-handed and right-handed fighters (owner, 2026-12-20): the same seed gives the same bout, every blow of a southpaw is thrown with the side its guard leads or trails with, and its
 * kicks are the southpaw's clips (the rear leg is the left one).
 */
const vitals = (): pure.BoutVitals => {
  const state = { health: 100, stamina: 90, stun: 0, knockedOut: false, cause: null as 'stun' | 'health' | null }
  return {
    state,
    maxHealth: 100,
    maxStamina: 90,
    spend: () => ((state.stamina -= 4), true),
    canAfford: () => !state.knockedOut,
    take({ zone, force, blocked }) {
      const damage = (zone === 'head' ? 14 : 10) * force * (blocked ? 0.15 : 1)
      const stun = zone === 'head' && !blocked ? 0.3 * force : 0
      state.health -= damage
      state.stun += stun
      const knockout = state.knockedOut ? null : state.health <= 0 ? 'health' : state.stun >= 1 ? 'stun' : null
      if (knockout) {
        state.knockedOut = true
        state.cause = knockout
      }
      return { damage, stun, knockout }
    },
    step: () => undefined,
    speed: () => 1,
    guard: () => 1,
    wake() {
      state.knockedOut = false
      state.stun = 0
      state.health = Math.max(state.health, 25)
    },
  }
}
const fight = (leads: readonly ['L' | 'R', 'L' | 'R'], seed: number): readonly pure.BoutEvent[] => {
  const bout = pure.createBout({
    seed,
    fighters: [
      { id: 'a', skill: 'trained', style: 'block', lead: leads[0] },
      { id: 'b', skill: 'trained', style: 'dodge', lead: leads[1] },
    ],
    vitals: [vitals(), vitals()],
  })
  const events: pure.BoutEvent[] = []
  while (!bout.over && bout.clock < 300) events.push(...bout.step(1 / 60))
  return events
}
const LEADS: readonly (readonly ['L' | 'R', 'L' | 'R'])[] = [['L', 'R'], ['R', 'L'], ['R', 'R'], ['L', 'L']]

describe('the bout of a southpaw against an orthodox fighter', () => {
  it.each(LEADS)('lead %s against lead %s: the same seed gives the same bout, it ends in a knockout', (a, b) => {
    const first = fight([a, b], 7)
    const log = (events: readonly pure.BoutEvent[]): string => events.map((event) => (event.type === 'contact' ? `${event.by}${event.move.id}${event.outcome}` : event.type)).join(',')
    expect(log(first)).toBe(log(fight([a, b], 7)))
    expect(first.some((event) => event.type === 'knockout')).toBe(true)
    expect(first.filter((event) => event.type === 'strike').length).toBeGreaterThan(3)
  })

  it('every blow is thrown with the side its fighter leads or trails with: the jab and the hook the lead hand, the cross and the uppercut the rear hand; the kicks name the southpaw\'s clips', () => {
    for (const [a, b] of LEADS) {
      const leads = [a, b]
      for (const event of fight([a, b], 11)) {
        if (event.type !== 'strike') continue
        const lead = leads[event.by]!
        const side = pure.boutSideOf(event.move, lead)
        expect(side).toBe(event.move.limb === 'lead' ? lead : lead === 'L' ? 'R' : 'L')
        if (event.move.kind === 'kick') {
          const clip = pure.boutClipOf(event.move, lead)
          expect(pure.kickOfClip(clip)?.side).toBe(side)
          expect(clip.endsWith('_southpaw')).toBe(lead === 'R')
        }
      }
    }
  })
})
