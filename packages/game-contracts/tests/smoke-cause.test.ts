import { describe, expect, it } from 'vitest'

import { SMOKE_COLOR_OF_CAUSE, SmokeCause, SustainedFires } from '../src'

/** The brightest channel, 0 to 1: steam white, oil black, a fire's smoke dark grey. */
const lightnessOf = (color: number): number => Math.max((color >> 16) & 255, (color >> 8) & 255, color & 255) / 255
const BANDS = { [SmokeCause.STEAM]: [0.8, 1], [SmokeCause.OIL]: [0, 0.15], [SmokeCause.FIRE]: [0.2, 0.45] } as const

describe('the colour of a smoke follows its cause', () => {
  it('steam is white, oil black and a fire\'s smoke dark grey', () => {
    for (const cause of Object.values(SmokeCause)) {
      const lightness = lightnessOf(SMOKE_COLOR_OF_CAUSE[cause])
      expect(lightness, cause).toBeGreaterThanOrEqual(BANDS[cause][0])
      expect(lightness, cause).toBeLessThanOrEqual(BANDS[cause][1])
    }
  })

  it('a lasting smoke asks the host for the colour of its cause, and a fire with no cause gives its own smoke the fire\'s', () => {
    const asked: { effect: string; color: number | undefined }[] = []
    const fires = new SustainedFires(() => ({ play: (request) => (asked.push({ effect: request.effect, color: request.values.smokeColor }), asked.length) }))
    fires.begin()
    for (const cause of Object.values(SmokeCause)) fires.burn({ key: cause, kind: 'smoke', smokeCause: cause, pos: [0, 0, 0], size: 0.4, intensity: 1 })
    fires.burn({ key: 'plain', kind: 'smoke', pos: [0, 0, 0], size: 0.4, intensity: 1 })
    fires.burn({ key: 'flames', kind: 'fire', pos: [0, 0, 0], size: 0.4, intensity: 1, ownSmoke: 0.3 })
    fires.settle()
    expect(asked).toEqual([
      { effect: 'volumetric_smoke', color: SMOKE_COLOR_OF_CAUSE.steam },
      { effect: 'volumetric_smoke', color: SMOKE_COLOR_OF_CAUSE.oil },
      { effect: 'volumetric_smoke', color: SMOKE_COLOR_OF_CAUSE.fire },
      { effect: 'volumetric_smoke', color: SMOKE_COLOR_OF_CAUSE.fire },
      { effect: 'volumetric_fire', color: SMOKE_COLOR_OF_CAUSE.fire },
    ])
  })
})
