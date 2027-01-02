import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { createHousesUpdate } from '../src/game/assemble/houses'

const focus = { x: 0, y: 0, z: 0 }

describe('the per-frame step of the houses (`createHousesUpdate`)', () => {
  it('replans the LOD every 0.25 s of game time and steps each house once per call', () => {
    let plans = 0
    let steps = 0
    const update = createHousesUpdate({ houses: [{ update: () => void steps++ }], plan: () => void plans++, rooms: undefined })
    for (let frame = 0; frame < 60; frame++) update(1 / 60, frame / 60, focus) // one second at 60 Hz
    expect(steps).toBe(60)
    expect(plans).toBe(4) // frame 0 plans, then every 15 frames (0.25 s); the old double call gave 8 and 120 steps
  })

  it('reads the night rooms once per call, with the focus it was given', () => {
    const seen: unknown[] = []
    const update = createHousesUpdate({ houses: [], plan: () => undefined, rooms: (at) => void seen.push(at) })
    update(0.016, 0, focus)
    expect(seen).toEqual([focus])
    expect(seen[0]).toBe(focus)
  })

  it('is called exactly once per frame by the district frame step', () => {
    const main = readFileSync(new URL('../src/game/main.ts', import.meta.url), 'utf8')
    expect(main.match(/houses\.update\(/g)).toHaveLength(1)
  })
})
