import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/** The other ways a kick is pressed: with the lead leg (Alt), turned into the side kick by a second K, and from the shoulder camera (`mannequin-kick-region.test.ts` has what is measured). */

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

describe('the kicks go to the region under the aim', () => {
  it('with the lead leg', () => {
    const wrong = [...kicks.check('elder_m', 'front', 0.7, ['stomach', 'thighL', 'thighR', 'shinL'], false, 'first', true), ...kicks.check('elder_m', 'round', 0.7, ['thighL', 'thighR'], false, 'first', true)]
    expect(wrong).toEqual([])
  }, 600000)

  it('from the shoulder camera, the side kick and the roundhouse', () => {
    const wrong = [...kicks.check('elder_m', 'side', 0.8, ['chest', 'thighR'], true, 'third'), ...kicks.check('average_f', 'round', 0.8, ['ribsL', 'thighL'], true, 'third')]
    expect(wrong).toEqual([])
  }, 600000)

  it('a second K on the way turns it into the side kick, on the same region, with no jump of a limb', () => {
    const { play, frames, rested, standAt, placeOf, avatar } = bench
    for (const region of ['chest', 'thighL'] as const) {
      const id = 'average_f'
      expect(play.cast(id, 'untrained')).toBe(true)
      rested(id)
      for (const wait of [20, 1]) {
        standAt(id, 0.8, placeOf(id, region))
        frames(wait)
      }
      const thrown = new Set<string | null>()
      const shot = kicks.kick(id, 'front', false, (frame) => {
        if (frame === 6) expect(play.kick('front')).toBe(true)
        thrown.add(avatar().fight.strike)
      })
      console.log(`K K at ${region} -> ${shot.region}: contact ${(shot.contact * 100).toFixed(1)}, inside ${(shot.deepest * 100).toFixed(1)}, standing foot ${(shot.slid * 100).toFixed(1)}, bend ${(shot.jump * 100).toFixed(1)} ${shot.jumped}`)
      expect([...thrown]).toContain('kick_side_R')
      expect(shot).toMatchObject({ landed: true, region })
      expect(shot.contact).toBeLessThan(0.03)
      expect(shot.deepest).toBeLessThan(0.02)
      // the side kick thrown by itself bends the way of a limb by 0.26 m a frame squared
      expect(shot.jump).toBeLessThan(0.4)
    }
  }, 600000)
})
