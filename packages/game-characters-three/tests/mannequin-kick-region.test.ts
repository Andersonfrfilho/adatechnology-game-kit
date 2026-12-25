import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The player's kicks go to the region of the body the aim points at, as the punches (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"): the foot or the shin on the skin of that region, the
 * standing foot where it is, the leg out of the body on its way, and in the first person as in the third. The side kick and the roundhouse: `mannequin-kick-region-side.test.ts`; the sweep: `mannequin-sweep-region.test.ts`.
 */

const LEGS = ['thighL', 'thighR', 'shinL', 'shinR'] as const

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

describe('the kicks go to the region under the aim', () => {
  it('the front kick, at 0.8 m, on every region it takes', () => {
    expect(kicks.check('average_f', 'front', 0.8, ['chest', 'stomach', 'ribsL', 'ribsR', 'pelvis', ...LEGS], true)).toEqual([])
  }, 600000)
  it('the front kick, at 0.6 m: the legs, and the nearest it gets to of the trunk', () => {
    expect([...kicks.check('tall_m', 'front', 0.6, ['shinL', 'shinR'], true), ...kicks.check('tall_m', 'front', 0.6, ['chest', 'pelvis', 'thighL'], false)]).toEqual([])
  }, 600000)
  it('the front kick in the third person', () => {
    expect(kicks.check('elder_m', 'front', 0.8, ['chest', 'pelvis', 'thighL', 'shinR'], true, 'third')).toEqual([])
  }, 600000)
})
