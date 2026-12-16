import { describe, expect, it } from 'vitest'

import { createVfx } from '../src'

/**
 * A lasting fire rises as high as its size: a rag's flame 6 cm wide stands a hand's breadth over the rag, a full fire's flames stand as the Lab's. The flames' climb, the
 * smoke's birth over the flames and the embers' start all scale with the fire's share of a full one, so a small flame is not a big fire's plume drawn with small balls.
 */
type Seen = { readonly flames: number[]; readonly smokeBirths: number[]; readonly bornWidest: number }

const at = [0, 0, 0] as const

/** Burns a lasting fire `radius` wide for 3 s and answers the height of every flame each frame and where each puff of smoke was born. */
function burn(radius: number): Seen {
  const vfx = createVfx({ seed: 7 })
  vfx.play('volumetric_fire', at, { values: { radius, life: 60, smoke: 1 } })
  const flames: number[] = []
  const smokeBirths: number[] = []
  let bornWidest = 0
  for (let frame = 0; frame < 180; frame++) {
    vfx.update(1 / 60)
    for (const puff of vfx.pools().puffs.items) {
      if (puff.t <= 1 / 60 + 1e-9) bornWidest = Math.max(bornWidest, puff.s0)
      if (puff.h0 >= 1) flames.push(puff.y)
      // the pool reuses its records: a puff of smoke is new while its age is within this frame
      else if (puff.t <= 1 / 60 + 1e-9) smokeBirths.push(puff.y)
    }
  }
  return { flames, smokeBirths, bornWidest }
}

describe('a lasting fire rises as high as it is big', () => {
  it("a rag's flame (3 cm radius) stays within a hand's breadth over the rag, and its smoke is born there", () => {
    const radius = 0.03
    const { flames, smokeBirths, bornWidest } = burn(radius)
    // a flame or a puff of smoke is born no wider than the rag: the Lab's flames are born 0.1 m balls, a white ball over a rag 3 cm wide
    expect(bornWidest).toBeLessThanOrEqual(radius)
    expect(flames.length).toBeGreaterThan(10)
    expect(Math.max(...flames)).toBeLessThan(radius * 10)
    expect(smokeBirths.length).toBeGreaterThan(0)
    expect(Math.max(...smokeBirths)).toBeLessThan(radius * 10)
  })

  it('a smaller fire rises lower than a bigger one, and a full one as high as before', () => {
    const top = (radius: number): number => Math.max(...burn(radius).flames)
    expect(top(0.1)).toBeLessThan(top(0.3))
    expect(top(0.3)).toBeLessThan(top(0.6))
    expect(top(0.6)).toBeGreaterThan(1)
  })
})
