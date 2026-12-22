import { engine } from '@adatechnology/game-floorplan'
import { createDestruction } from '@adatechnology/game-destruction'
import { register as registerStructure, toDestructibleSpec } from '@adatechnology/game-floorplan-structure'
import type { Structure } from '@adatechnology/game-floorplan-structure'
import { describe, expect, it } from 'vitest'

import { register } from '../src'

register(engine, { region: 'br' })
registerStructure(engine)

/**
 * A crater at the corner of the lot (3 m in radius) and the lot wall over it. A bored pile is held by the soil round its length, not by the soil under its tip: what
 * the bowl leaves of it in the ground decides whether the wall stands, the same in every typology (CLAUDE.md §16), whatever the depth of its tip.
 */
function craterAtLotCorner(id: string, depth: number): { piles: number; lost: string[] } {
  const plan = engine.generate(id, { seed: 1 }) as unknown as { structure: Structure }
  const spec = toDestructibleSpec(plan.structure, { wallDetail: 'coarse' })
  const piles = spec.parts.filter((part) => part.id.startsWith('lot_pile_'))
  const [x0, z0] = [Math.min(...piles.map((p) => p.position[0])), Math.min(...piles.map((p) => p.position[2]))]
  const corner = piles.reduce((a, b) => (Math.hypot(a.position[0] - x0, a.position[2] - z0) <= Math.hypot(b.position[0] - x0, b.position[2] - z0) ? a : b))
  const world = createDestruction({ seed: 1 })
  const house = world.add(spec)
  world.groundLoss({ x: corner.position[0], z: corner.position[2], radius: 3, depth, source: 'crater' })
  for (let t = 0; t < 10; t += 0.25) world.update(0.25)
  const lost = world.state(house)!.parts.filter((part) => part.id.startsWith('lot_') && (part.status === 'collapsed' || part.status === 'broken')).map((part) => part.id)
  return { piles: piles.length, lost }
}

/** The wall's corner is down: its bored pile lost the ground and the pillar that stood on it fell with it. */
const fallen = (lost: string[]): boolean => lost.some((part) => part.startsWith('lot_pile_')) && lost.some((part) => part.startsWith('lot_column_'))

describe('a crater at the corner of the lot', () => {
  for (const id of ['townhouse', 'mansion', 'high_end_contemporary']) {
    it(`${id}: a crater that leaves the pile its length keeps the wall standing`, () => {
      const { piles, lost } = craterAtLotCorner(id, 0.4)
      expect(piles).toBeGreaterThan(0)
      expect(lost).toEqual([])
    })
    // the pile is 1.8 m long under a head 0.3 m down: it holds while 1.8 m x 0.5^(1/3) = 1.43 m of it is left, that is a bowl 0.67 m deep over its axis
    it(`${id}: a crater just short of the limit keeps the wall standing, one just past it brings the pile and the pillar on it down`, () => {
      expect(craterAtLotCorner(id, 0.6).lost).toEqual([])
      expect(fallen(craterAtLotCorner(id, 0.75).lost)).toBe(true)
    })
    it(`${id}: a crater that leaves 10 cm of the pile in the ground, short of its tip, brings the wall down`, () => {
      expect(fallen(craterAtLotCorner(id, 2).lost)).toBe(true)
    })
    it(`${id}: a crater past the tip brings the wall down`, () => {
      expect(fallen(craterAtLotCorner(id, 2.6).lost)).toBe(true)
    })
  }
})
