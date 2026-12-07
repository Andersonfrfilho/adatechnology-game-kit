import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

// docs/checklist-ajustes.md: "the fire of a missile's blast blinks, alternating". The flash of a blast lights the whole scene; once past its peak it only fades.
// A light that goes up and down while it fades makes the scene strobe (the old 0.85 + 0.15 sin(60 t) wobbled it about 10 times a second).
const FRAME = 1 / 60
/** Share a frame may add to the light while it fades: none, past rounding. */
const RISE_TOLERANCE = 1e-9

/** Times a blast light, once past its peak, gives more light than the frame before (a light the next blast takes over starts again: not a rise). */
const risesWhileFading = (id: string): number => {
  const vfx = createVfx({ seed: 3, profile: 'high' })
  vfx.explosion(id, [0, 0, 0])
  const lights = vfx.pools().lights.blast
  const before = lights.map((light) => ({ t: light.t, intensity: light.intensity, peak: light.intensity }))
  let rises = 0
  for (let frame = 1; frame <= 120; frame++) {
    vfx.update(FRAME)
    lights.forEach((light, index) => {
      const last = before[index]!
      const restarted = light.t < last.t
      if (!restarted && last.intensity < last.peak && light.intensity > last.intensity * (1 + RISE_TOLERANCE)) rises++
      last.peak = restarted ? light.intensity : Math.max(last.peak, light.intensity)
      last.t = light.t
      last.intensity = light.intensity
    })
  }
  return rises
}

describe('the flash of a blast fades without blinking', () => {
  it('the missile blasts (M72, AT4, PG-7V, Carl Gustaf) never light up again once they start to fade', () => {
    for (const id of ['m72_66mm', 'at4_84mm', 'pg7v', 'carl_gustaf_84mm'].filter((one) => createVfx({ seed: 1 }).catalog().includes(one))) expect(risesWhileFading(id), id).toBe(0)
  })

  it('every blast of the catalogue', () => {
    const catalog = createVfx({ seed: 1 }).catalog()
    const blinking = catalog.map((id) => ({ id, rises: risesWhileFading(id) })).filter((one) => one.rises > 0)
    expect(blinking).toEqual([])
  })
})
