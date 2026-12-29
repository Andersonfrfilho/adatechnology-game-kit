import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

const ID = 'tall_m'
/** The legs of the fighting layer's guard stand with the back knee bent this far or more, degrees; a step's clip begins with it straight. */
const BENT = 30
/** The most a knee turns in a frame (1/60 s), degrees: a step under way turns it 14. */
const IN_A_FRAME = 20

/** A step begun out of the guard brings its legs in from the guard's: put on at once, the back knee went straight in one frame (46 to 50 degrees, several times a bout). */
describe('a step begun out of the guard', { timeout: 400_000 }, () => {
  it('straightens no knee in a single frame', async () => {
    const { play, frames, untilHeld, untilFree, bodyOf, room } = await openPlayerClinch('third')
    expect(untilHeld(ID)).toBe(true)
    untilFree(ID)
    const { skeleton } = play.npcOf(ID)!
    const knees = ['kneeL', 'kneeR'].map((id) => skeleton.slot[skeleton.index.get(id)!]!)
    const kneesNow = (): number[] => knees.map((slot) => play.shownPoseOf(ID)![slot]!)
    const turns: number[] = []
    let last = kneesNow()
    let was = play.npcOf(ID)!.state
    for (let i = 0; i < 1200 && turns.length < 2; i++) {
      const body = bodyOf(ID)
      const [x, , z] = room.playerPosition
      const d = Math.hypot(body.x - x, body.z - z)
      const go = Math.min(1.2 / 60, Math.max(0, d - 0.55)) / d
      room.look([x, 1.6, z], [body.x, 1.45, body.z])
      room.viewControl.moveBy((body.x - x) * go || 1e-6, (body.z - z) * go)
      frames(1)
      const now = kneesNow()
      const { state } = play.npcOf(ID)!
      if (was === 'guard' && state === 'stepping' && Math.max(...last) >= BENT) turns.push(Math.max(...now.map((angle, k) => Math.abs(angle - last[k]!))))
      last = now
      was = state
    }
    // (it did step out of the guard)
    expect(turns.length).toBeGreaterThan(0)
    expect(Math.max(...turns)).toBeLessThan(IN_A_FRAME)
  })
})
