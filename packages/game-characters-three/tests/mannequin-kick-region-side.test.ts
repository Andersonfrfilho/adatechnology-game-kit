import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/** The side kick and the roundhouse at the region under the aim (`mannequin-kick-region.test.ts` has the front kick and what is measured). */

const LEGS = ['thighL', 'thighR', 'shinL', 'shinR'] as const

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

describe('the kicks go to the region under the aim', () => {
  it('the side kick, at 0.8 m: the legs, and the nearest it gets to of the trunk', () => {
    expect([...kicks.check('average_f', 'side', 0.8, LEGS, true), ...kicks.check('average_f', 'side', 0.8, ['chest', 'ribsR', 'pelvis'], false)]).toEqual([])
  }, 600000)
  it('the roundhouse, at 0.8 m', () => {
    expect([...kicks.check('tall_m', 'round', 0.8, LEGS, true), ...kicks.check('tall_m', 'round', 0.8, ['chest', 'ribsL', 'pelvis'], false)]).toEqual([])
  }, 600000)
})
