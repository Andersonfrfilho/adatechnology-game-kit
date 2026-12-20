import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructionEvent, PartSpec, Vec3 } from '../src'

/**
 * A ray past the gaps a burst left in a spun pole's wall looks only at the blocks of the rows it crosses (`SweepProbe.blockTests`), not at every block of the wall at
 * every step: the debris of an RPG's blast at the street's pole swept against the pole 2.4 s of the blast's frame that way (2026-12-19, sala-casas, pole 03).
 */
const OUTER = 0.2
const WALL = 0.05
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120 } }

const tube = (): PartSpec => ({
  id: 'stretch',
  material: 'concrete',
  anchored: true,
  structure: { role: 'column' },
  reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 },
  units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'cylinder', radius: OUTER, height: 1.2 },
  thickness: WALL,
  fill: 1 - ((OUTER - WALL) / OUTER) ** 2,
  position: [0, 0.6, 0],
})

describe('a sweep past the gaps of a pole', () => {
  it('compares each point with the blocks of its own row, and meets the pole as before', () => {
    const world = createDestruction({ seed: 3 })
    world.add({ name: 'tube', fixed: true, parts: [tube()] }, { id: 't' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    // a burst into the near wall at four heights: blocks out of it in several rows
    for (const y of [0.4, 0.55, 0.7, 0.85]) for (let k = 0; k < 30; k++) world.shoot([0.01, y, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    const chips = events.filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip')
    expect(chips.length).toBeGreaterThan(0)
    // a piece of debris (a box 6 cm across) flying at the gap, as the blast's debris does
    const size = 0.03
    const centre: Vec3 = [0.01, 0.55, -0.6]
    const hit = world.sweepBox({ min: [centre[0] - size, centre[1] - size, centre[2] - size], max: [centre[0] + size, centre[1] + size, centre[2] + size] }, [0, 0, 1], 1, { spacing: 0.05 })
    // through the gap it meets the far wall from the bore, or the near wall's edge: the pole all the same
    expect(hit?.object).toBe('t')
    const probe = world.sweepProbe()
    // 9 rays from the box's lead face; each step of a ray looks at the row of the wall it is in and the blocks out of its rows: 1401 blocks here, where looking at
    // every block of the wall and every block out at every step took 28163
    expect(probe.blockTests).toBeGreaterThan(0)
    expect(probe.blockTests).toBeLessThan(3000)
  })
})
