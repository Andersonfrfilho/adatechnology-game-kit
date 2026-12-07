import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

const FRAME = 1 / 60
/** A round climbing at 285 m/s (an AT4 shot straight up): 4.75 m a frame. */
const climb = (frame: number): [number, number, number] => [0, 1.5 + (frame * 285) / 60, 0]

describe('tracer: the bright point a burning tracer makes of a round in flight', () => {
  it('is an emitter the host can play', () => {
    expect(createVfx().effectIds()).toContain('tracer')
  })

  it('rides on the round every frame with a halo and a light, for as long as it burns', () => {
    const vfx = createVfx({ seed: 3 })
    let frame = 0
    const handle = vfx.play('tracer', climb(0), { values: { life: 2.3 }, track: () => ({ point: climb(frame) }) })
    expect(handle).not.toBeNull()
    for (frame = 1; frame <= 60; frame++) {
      vfx.update(FRAME)
      const glow = vfx.pools().glows.items.find((item) => item.outIntensity > 0)
      expect(glow?.outY).toBeCloseTo(climb(frame)[1], 5)
      const light = vfx.workshop().lights.lights.find((item) => item.intensity > 0)
      expect(light?.y).toBeCloseTo(climb(frame)[1], 5)
    }
  })

  it('goes out when its burn is over, though the round flies on', () => {
    const vfx = createVfx({ seed: 3 })
    let frame = 0
    vfx.play('tracer', climb(0), { values: { life: 0.5 }, track: () => ({ point: climb(frame) }) })
    for (frame = 1; frame <= 40; frame++) vfx.update(FRAME)
    expect(vfx.pools().glows.count).toBe(0)
    expect(vfx.workshop().lights.lights.every((light) => light.intensity === 0)).toBe(true)
  })

  it('goes out with the round (track answers null) and with stop(handle)', () => {
    const vfx = createVfx({ seed: 3 })
    let gone = false
    vfx.play('tracer', climb(0), { values: { life: 2.3 }, track: () => (gone ? null : { point: climb(1) }) })
    const stopped = vfx.play('tracer', climb(0), { values: { life: 2.3 }, track: () => ({ point: climb(2) }) })
    vfx.update(FRAME)
    expect(vfx.pools().glows.count).toBe(2)
    gone = true
    vfx.stop(stopped!)
    vfx.update(FRAME)
    vfx.update(FRAME)
    expect(vfx.pools().glows.count).toBe(0)
    expect(vfx.workshop().lights.lights.every((light) => light.intensity === 0)).toBe(true)
  })

  // a tracer is a point of light: far away it still covers a few pixels on the screen (the eye sees a bright point, not a speck smaller than a pixel)
  it('keeps the same size on the screen far away: a few metres across at 1 km, its own size close by', () => {
    const vfx = createVfx({ seed: 3 })
    vfx.setCamera([0, 1.6, 0])
    let point: [number, number, number] = [0, 1.6, -10]
    vfx.play('tracer', point, { values: { life: 2.3 }, track: () => ({ point }) })
    vfx.update(FRAME)
    const near = vfx.pools().glows.items[0]!.outSize
    point = [0, 1.6, -1000]
    vfx.update(FRAME)
    const far = vfx.pools().glows.items[0]!.outSize
    expect(near).toBeLessThan(0.5)
    expect(far / 1000).toBeGreaterThan(0.004)
  })
})
