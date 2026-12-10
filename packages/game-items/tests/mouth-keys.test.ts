import { describe, expect, it } from 'vitest'

import { entersTheMouth, HAND_USE_MOUTH, HAND_USES } from '../src'

/** The keys that put the thing at the mouth: the bite, the swallow, the talk into a radio, the brushing and the spit. */
const MOUTH_ACTIONS: ReadonlySet<string> = new Set(['bite', 'swallow', 'talk', 'lather', 'spit'])
/** How far (m) a mouth key's place for the middle of the thing may be from the mouth, for a use that only brings the thing to the face (a radio, a toothbrush). */
const AROUND_THE_MOUTH = 0.08
/** How far (m) a bite or a swallow may put the thing's end from the mouth: it names the end itself, so it is the mouth. */
const AT_THE_MOUTH = 0.005

describe('every use that goes to the mouth aims at the mouth of the head', () => {
  for (const def of HAND_USES.filter((use) => use.body === 'mouth')) {
    const limit = entersTheMouth(def) ? AT_THE_MOUTH : AROUND_THE_MOUTH
    it(`${def.id}: its mouth keys are within ${limit * 100} cm of HAND_USE_MOUTH`, () => {
      for (const key of def.keys.filter((entry) => entry.action !== undefined && MOUTH_ACTIONS.has(entry.action))) {
        const [x, y, z] = key.position
        const off = Math.hypot(x - HAND_USE_MOUTH[0], y - HAND_USE_MOUTH[1], z - HAND_USE_MOUTH[2])
        expect(off, `${def.id} t=${key.t} ${key.action}`).toBeLessThan(limit)
      }
    })
  }

  it('the bite, the swallow and the brushing put the thing into the mouth (water from the cupped hands too, with no thing held); the radio only goes to the face', () => {
    expect(HAND_USES.filter(entersTheMouth).map((def) => def.id)).toEqual(['eat_food', 'eat_with_cutlery', 'drink', 'take_medicine', 'drink_cupped_hands', 'brush_teeth'])
  })
})
