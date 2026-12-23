import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/** The sweep takes the leg under the aim, by the ankle (`mannequin-kick-region.test.ts` has what is measured). */

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

describe('the kicks go to the region under the aim', () => {
  it('the sweep takes the leg under the aim, by the ankle, with the leg on its side', () => {
    const { play, rested, standAt, placeOf, frames } = bench
    const wrong: string[] = []
    for (const id of ['tall_m', 'elder_m', 'average_f']) wrong.push(...kicks.check(id, 'sweep', 0.6, ['shinL', 'shinR'], true), ...kicks.check(id, 'sweep', 0.8, ['shinL'], true))
    wrong.push(...kicks.check('tall_m', 'sweep', 0.6, ['shinR'], true, 'third'))
    // the lead leg does not get to the far shin from there: the rear leg takes the one across from it
    wrong.push(...kicks.check('average_f', 'sweep', 0.8, ['shinR'], false))
    expect(play.fight.kick?.region).toBe('shinL')
    expect(wrong).toEqual([])
    // the other's left is on the right of who faces it
    for (const [region, leg] of [['shinL', 'R'], ['shinR', 'L']] as const) {
      frames(900, () => play.npcOf('tall_m')!.kick.down === null)
      rested('tall_m')
      standAt('tall_m', 0.6, placeOf('tall_m', region))
      frames(1)
      expect(kicks.kick('tall_m', 'sweep').side).toBe(leg)
    }
    expect(play.fight.kick?.settled).toBe(true)
  }, 600000)
})
