import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/**
 * The player kept right against a body in the fight (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): whatever the player does there, the
 * body hops out or grabs it, over and over, and never hops on and on. The rule is `close-quarters.test.ts`'s; this checks the play mode lets the body come to it.
 */
const SECONDS = 20
/** Seconds: the longest the two stay against each other with neither, once the fight has begun (`WARM`: the first blow is still being answered). */
const LONGEST = 3
const WARM = 5
const WALK = 1.2 / 60

describe('the player stays right against a body in the fight', { timeout: 170_000 }, () => {
  it.each([['walks into it', 'tall_m'], ['walks into it', 'average_f'], ['walks into it', 'elder_m'], ['strikes at it', 'tall_m'], ['strikes at it', 'average_f'], ['strikes at it', 'elder_m']])('%s: %s hops out or grabs', async (what, id) => {
    const { room, play, frames, bodyOf, clinching, button, distance } = await openPlayerClinch('third')
    const start = bodyOf(id)
    room.look([start.x + Math.sin(start.yaw) * 1.4, 1.6, start.z + Math.cos(start.yaw) * 1.4], [start.x, 1.6, start.z])
    room.viewControl.moveBy(1e-4, 0)
    button('mousedown', 2)
    frames(40)
    play.act('jab')
    let grabs = 0, hops = 0, run = 0, longest = 0, was = '', isHeld = false
    for (let i = 0; i < SECONDS * 60; i++) {
      const body = bodyOf(id)
      const [x, , z] = room.playerPosition
      const away = distance(id)
      if (!clinching(id)) {
        room.look([x, 1.6, z], [body.x, 1.45, body.z])
        const way = Math.min(WALK, Math.max(1e-6, away - 0.5)) / away
        room.viewControl.moveBy((body.x - x) * way, (body.z - z) * way)
      }
      if (what === 'strikes at it' && i % 75 === 0) play.act(i % 150 === 0 ? 'punch_right' : 'jab')
      frames(1)
      const { hopping, kick, clinch } = play.npcOf(id)!
      isHeld ||= clinch?.phase === 'hold'
      const now = clinching(id) ? 'grab' : hopping ? 'hop' : ''
      if (now !== was && now === 'grab') grabs++
      if (now !== was && now === 'hop') hops++
      was = now
      run = now === '' && !kick.down && distance(id) < 0.6 ? run + 1 : 0
      if (i >= WARM * 60) longest = Math.max(longest, run / 60)
    }
    console.log(`player close: ${what}, ${id}: ${grabs} grabs, ${hops} hops, against it ${longest.toFixed(2)} s at most`)
    expect(grabs).toBeGreaterThan(0)
    expect(isHeld).toBe(true)
    expect(hops).toBeGreaterThan(0)
    expect(hops).toBeLessThanOrEqual(3)
    expect(longest).toBeLessThan(LONGEST)
  })
})
