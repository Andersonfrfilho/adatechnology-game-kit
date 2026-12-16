import { describe, expect, it } from 'vitest'

import { createDestruction, rebarBars, ringBarRadius, ringSectionOf } from '../src'
import type { DestructionEvent, PartSpec } from '../src'

/**
 * A spun concrete pole is a tube: the concrete flung against the mould leaves a wall round an open bore (DIS-ETE-011 rev. 06 of Neoenergia, 4.2.2.3, after ABNT NBR 8451-1:
 * the hole at the base stays open), its cage of bars in the middle of the wall with at least 15 mm of concrete over them (4.3.5.1). A stretch of it is a cylinder whose
 * `thickness` leaves the bore: its blocks are its wall only, its bars stand round it, a round that breaks a block out of the near wall goes on through the bore to the far one.
 */
const OUTER = 0.2
const WALL = 0.05
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
/** A 7.62x51 ball round at the muzzle (`game-weapons`: 9.7 g at 850 m/s, 120 mm into concrete). */
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120 } }

const tube = (): PartSpec => ({
  id: 'stretch',
  material: 'concrete',
  anchored: true,
  structure: { role: 'column' },
  reinforcement: { ...CAGE },
  units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'cylinder', radius: OUTER, height: 1.2 },
  thickness: WALL,
  fill: 1 - ((OUTER - WALL) / OUTER) ** 2,
  position: [0, 0.6, 0],
})

const stand = () => {
  const world = createDestruction({ seed: 3 })
  world.add({ name: 'tube', fixed: true, parts: [tube()] }, { id: 't' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  return { world, events }
}

describe('a member cast as a tube (a spun concrete pole)', () => {
  it('has its bars round the middle of its wall, none in the bore', () => {
    const ring = ringSectionOf({ kind: 'cylinder', radius: OUTER, height: 1.2 }, WALL)!
    expect(ring).toEqual({ inner: OUTER - WALL, outer: OUTER })
    const bars = rebarBars([2 * OUTER, 1.2, 2 * OUTER], 0, CAGE.spacing, 'column', ring)
    expect(bars.length).toBeGreaterThanOrEqual(6)
    for (const [a] of bars) expect(Math.hypot(a[0], a[2])).toBeCloseTo(ringBarRadius(ring), 9)
    // a solid cylinder, and a box, are no tube
    expect(ringSectionOf({ kind: 'cylinder', radius: OUTER, height: 1.2 }, undefined)).toBeUndefined()
    expect(ringSectionOf({ kind: 'box', size: [0.4, 1.2, 0.4] }, WALL)).toBeUndefined()
  })

  it('a rifle round goes through the near wall into the bore and strikes the far wall from inside: the 5 cm wall is no solid round 40 cm deep', () => {
    const { world, events } = stand()
    const hits = world.shoot([0.01, 0.6, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    // the near wall, then the far wall, the same part
    expect(hits.map((h) => h.part)).toEqual(['stretch', 'stretch'])
    expect(hits[0]!.point![2]).toBeCloseTo(-Math.sqrt(OUTER * OUTER - 0.01 * 0.01), 3)
    expect(hits[1]!.point![2]).toBeCloseTo(Math.sqrt((OUTER - WALL) ** 2 - 0.01 * 0.01), 3)
    // the hole through the near wall comes out in the bore
    const hole = events.find((e): e is Extract<DestructionEvent, { type: 'hole' }> => e.type === 'hole' && e.hole.through)
    expect(hole).toBeDefined()
  })

  it('rounds break the near wall out to its bars, and past the gap a ray crosses the bore and meets the far wall, not the air inside it', () => {
    const { world, events } = stand()
    let rounds = 0
    for (; rounds < 40 && !events.some((e) => e.type === 'chip'); rounds++) world.shoot([0.01, 0.6, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    const chip = events.find((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip')
    expect(chip, `no block out after ${rounds} rounds`).toBeDefined()
    // what came out is a block of the wall: it lies in the ring, not across the bore
    for (const unit of chip!.units ?? []) {
      expect(Math.hypot(unit.center[0], unit.center[2])).toBeGreaterThan(OUTER - WALL - WALL / 2)
      expect(unit.size[2]).toBeLessThanOrEqual(WALL + 1e-9)
    }
    // the bars bared there stand in the wall the block was
    const expose = events.find((e): e is Extract<DestructionEvent, { type: 'expose' }> => e.type === 'expose')
    expect(expose?.bars.length).toBeGreaterThan(0)
    for (const [a, b] of expose!.bars) {
      const r = Math.hypot((a[0] + b[0]) / 2, (a[2] + b[2]) / 2)
      expect(r).toBeGreaterThan(OUTER - WALL)
      expect(r).toBeLessThan(OUTER)
    }
    // through the gap the ray meets the inside face of the far wall: the bore is open
    const hit = world.raycast([0.01, 0.6, -3], [0, 0, 1], 10)
    expect(hit?.object).toBe('t')
    expect(hit!.point[2]).toBeGreaterThan(OUTER - WALL - 0.03)
    expect(hit!.point[2]).toBeLessThan(OUTER + 1e-6)
  })

  it('the rounds that go on wear the far wall from the bore, and a band worn through cuts the tube', () => {
    const { world, events } = stand()
    const across = [0, 0.05, -0.05, 0.1, -0.1, 0.13, -0.13, 0.03, -0.03, 0.08, -0.08]
    for (let i = 0; i < 400 && !events.some((e) => e.type === 'yield' || e.type === 'collapse'); i++) {
      world.shoot([across[i % across.length]!, 0.6, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
      world.shoot([-3, 0.6, across[(i + 3) % across.length]!], [1, 0, 0], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
    }
    const chips = events.filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip')
    // blocks of the far wall (z > 0) came out too, reached through the bore
    expect(chips.some((c) => (c.units ?? []).some((u) => u.center[2] > OUTER - WALL - 0.01))).toBe(true)
  })
})
