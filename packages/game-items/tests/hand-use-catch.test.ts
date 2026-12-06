import { describe, expect, it } from 'vitest'

import { HAND_USES, handUseCatchAt } from '../src'

const use = (id: string) => HAND_USES.find((candidate) => candidate.id === id)!

describe('water caught in the cupped hands', () => {
  const drink = use('drink_cupped_hands')
  const swallows = drink.keys.filter((key) => key.action === 'swallow').map((key) => key.t)

  it('fills under the tap, is carried full to the mouth and is gone after each sip', () => {
    expect(handUseCatchAt(drink, 0)).toBe(0)
    for (const at of swallows) {
      expect(handUseCatchAt(drink, at - 0.01)).toBe(1)
      const after = drink.keys.find((key) => key.t > at)!.t
      expect(handUseCatchAt(drink, (at + after) / 2)).toBeCloseTo(0.5, 5)
      expect(handUseCatchAt(drink, after)).toBe(0)
    }
    const firstReach = drink.keys.filter((key) => key.reach)
    expect(handUseCatchAt(drink, (firstReach[0]!.t + firstReach[1]!.t) / 2)).toBeCloseTo(0.5, 5)
    expect(handUseCatchAt(drink, drink.duration)).toBe(0)
  })

  it('hands that only go under the stream carry nothing', () => {
    for (const id of ['wash_dishes', 'rinse_dish', 'fill_cup', 'turn_key', 'lather_body']) {
      for (let time = 0; time <= use(id).duration; time += 0.1) expect(handUseCatchAt(use(id), time)).toBe(0)
    }
  })
})
