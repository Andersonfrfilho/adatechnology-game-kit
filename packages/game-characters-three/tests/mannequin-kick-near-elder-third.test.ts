import { expect, it } from 'vitest'

import { NEAR_REGIONS, nearKicks } from './helpers/near-kick'

/** The side kick (K K) at elder_m from 0.6 to 0.8 m in the third person (`nearKicks`). */
it.each(NEAR_REGIONS)('K K at the %s of elder_m, near, in the third person', async (region) => {
  expect(await nearKicks('elder_m', 'third', region)).toEqual([])
}, 600000)
