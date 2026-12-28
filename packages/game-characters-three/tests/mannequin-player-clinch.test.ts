import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/**
 * A body about takes the player in its arms (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): as the room plays it, in both views. The
 * posture and the feet are the SDK's (`clinch-move.test.ts`), the skins of two bodies `mannequin-clinch.test.ts`'s.
 */
const DEEP = 0.03
const ARMS = 0.065
const ARM = /(clavicle|shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)/

describe('a body about grabs the player', { timeout: 170_000 }, () => {
  it.each(['average_f', 'elder_m', 'tall_m'])('%s: hands on it, nobody in anybody, and it ends by itself', async (id) => {
    const { frames, clinching, untilHeld, reader, distance } = await openPlayerClinch('third')
    expect(untilHeld(id)).toBe(true)
    const read = reader(id)
    let deep = 0, what = '', arms = 0, off = 0, n = 0
    for (; n < 300 && clinching(id); n++) {
      frames(1)
      if (n % 8 !== 0) continue
      const depth = read.deepest()
      if (ARM.test(depth.what)) arms = Math.max(arms, depth.depth)
      else if (depth.depth > deep) [deep, what] = [depth.depth, `${depth.what} frame ${n}`]
      if (n > 34 && n < 80) off = Math.max(off, Math.min(read.palm(0, 'L'), read.palm(0, 'R')), Math.min(read.palm(1, 'L'), read.palm(1, 'R')))
    }
    console.log(`${id} grabs the player: deep ${(deep * 1000).toFixed(0)} (${what}) arms ${(arms * 1000).toFixed(0)} off ${(off * 1000).toFixed(0)} mm, ${(n / 60).toFixed(2)} s, end ${distance(id).toFixed(2)} m`)
    expect(n).toBeLessThan(290)
    expect(deep).toBeLessThan(DEEP)
    expect(arms).toBeLessThan(ARMS)
    expect(off).toBeLessThan(0.035)
    expect(distance(id)).toBeGreaterThan(0.9)
  })
})
