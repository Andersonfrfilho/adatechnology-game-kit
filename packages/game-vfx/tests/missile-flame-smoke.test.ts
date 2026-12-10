import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

/** Owner's rule (2026-12-07): a missile gives 1 s of flame and 4 s of smoke, in its blast and along its flight. The rocket round family is every shaped-charge warhead of the catalogue. */
const MISSILE_BLASTS = ['m72_66mm', 'at4_84mm', 'pg7v']
const FLAME_SECONDS = 1
const SMOKE_SECONDS = 4
const FRAME = 1 / 60

describe('a missile blast shows flame for 1 s and smoke for 4 s', () => {
  it.each(MISSILE_BLASTS)('%s: no hot puff after 1 s, nothing of the smoke after 4 s', (id) => {
    const vfx = createVfx({ seed: 3, profile: 'high' })
    vfx.explosion(id, [0, 0, 0])
    let lastHot = 0
    let lastAlive = 0
    for (let frame = 1; frame <= 600; frame++) {
      vfx.update(FRAME)
      const puffs = vfx.pools().puffs.items
      if (puffs.some((puff) => puff.heat > 0.02)) lastHot = frame * FRAME
      if (puffs.length > 0) lastAlive = frame * FRAME
    }
    expect(lastHot).toBeLessThanOrEqual(FLAME_SECONDS)
    expect(lastAlive).toBeLessThanOrEqual(SMOKE_SECONDS + 0.1)
  })

  it('the smoke a motor lays along the flight is gone 4 s after its last puff, its flame after 1 s', () => {
    const vfx = createVfx({ seed: 3 })
    let frame = 0
    const flightFrames = 60
    vfx.play('smoke_trail', [0, 1.5, 0], { track: () => (frame < flightFrames ? { point: [0, 1.5, frame * 2] } : null) })
    let lastHot = 0
    let lastAlive = 0
    for (; frame < flightFrames + 600; frame++) {
      vfx.update(FRAME)
      const puffs = vfx.pools().puffs.items
      if (puffs.some((puff) => puff.heat > 0.02)) lastHot = (frame - flightFrames) * FRAME
      if (puffs.length > 0) lastAlive = (frame - flightFrames) * FRAME
    }
    expect(lastHot).toBeLessThanOrEqual(FLAME_SECONDS)
    expect(lastAlive).toBeLessThanOrEqual(SMOKE_SECONDS + 0.1)
  })
})
