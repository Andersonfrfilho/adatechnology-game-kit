import { describe, expect, it } from 'vitest'

import { HAND_USE_MOUTH, HAND_USES } from '../src'

/** The keys that put the thing at the mouth: the bite, the swallow, the talk into a radio, the brushing and the spit. */
const MOUTH_ACTIONS: ReadonlySet<string> = new Set(['bite', 'swallow', 'talk', 'lather', 'spit'])
/** How far (m) a mouth key's place for the middle of the thing may be from the mouth: the thing is as long as a hand and is tilted, so its middle is not at the lips. */
const AROUND_THE_MOUTH = 0.08

describe('every use that goes to the mouth aims at the mouth of the head', () => {
  for (const def of HAND_USES.filter((use) => use.body === 'mouth')) {
    it(`${def.id}: its mouth keys are within ${AROUND_THE_MOUTH * 100} cm of HAND_USE_MOUTH`, () => {
      for (const key of def.keys.filter((entry) => entry.action !== undefined && MOUTH_ACTIONS.has(entry.action))) {
        const [x, y, z] = key.position
        const off = Math.hypot(x - HAND_USE_MOUTH[0], y - HAND_USE_MOUTH[1], z - HAND_USE_MOUTH[2])
        expect(off, `${def.id} t=${key.t} ${key.action}`).toBeLessThan(AROUND_THE_MOUTH)
      }
    })
  }
})
