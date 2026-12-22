import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructionEvent, PartSpec } from '../src'

/** The cage of a cast member as the houses and the poles lay it: 10 mm bars 10 cm apart, its concrete in blocks of one bay (`MEMBER_CAGE` of game-floorplan-structure). */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
/** A 7.62x51 ball round at the muzzle (`game-weapons`: 9.7 g at 850 m/s, 120 mm into concrete). */
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120 } }

const member = (shape: PartSpec['shape'], side: number, x: number): PartSpec => ({
  id: 'pillar',
  material: 'concrete',
  anchored: true,
  structure: { role: 'column' },
  reinforcement: { ...CAGE },
  units: { size: [CAGE.spacing, CAGE.spacing, side], bond: 'stack', mortar: 'concrete' },
  shape,
  position: [x, 1.4, 0],
})

/** Rifle rounds on one place of the member, and the blocks they broke out of it. */
const chipsAfter = (part: PartSpec, rounds: number, from: [number, number, number], toward: [number, number, number]): number => {
  const world = createDestruction({ seed: 3 })
  world.add({ name: 'pillar', fixed: true, parts: [part] }, { id: 'p' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  for (let i = 0; i < rounds; i++) world.shoot(from, toward, RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  return events.filter((e) => e.type === 'chip').length
}

describe('a round wears the block of a cast member it enters, wherever the member stands', () => {
  // the houses' 15 cm pillar, a 20 and a 26 cm one, each at places along x where the rounding of the face falls either way
  const cases = [0.15, 0.2, 0.26].flatMap((side) => [0, 1.37, 5.003, 12.41].map((x) => [side, x] as const))

  it.each(cases)('a %s m square pillar at x = %s m keeps its block under one rifle round and loses it to eight on one place', (side, x) => {
    // the entry lies on the face, where the blocks of that side end: it was looked up there and fell outside them by the rounding, so the 15 cm pillars of the
    // houses wore nothing and never showed their bars to a rifle
    // a round digs its crater two calibres deep (1.5 cm for a 7.62): the block of the face, up to a bay (10 cm) deep, comes out once the craters dug across it
    expect(chipsAfter(member({ kind: 'box', size: [side, 2.8, side] }, side, x), 1, [x + 0.02, 1, -5], [0, 0, 1])).toBe(0)
    expect(chipsAfter(member({ kind: 'box', size: [side, 2.8, side] }, side, x), 8, [x + 0.02, 1, -5], [0, 0, 1])).toBeGreaterThan(0)
  })
})

describe('a thick member cast in blocks shallower than it breaks out its cover where it is shot, never a block through it', () => {
  // a 30 cm column with blocks one bay deep (a pole's mast): the blocks are layered across it, so what breaks off is the cover at the face the rounds come in by;
  // the concrete behind it, held between the bars, has no free face to spall from and goes only when the craters took the section (the band is cut)
  const SIDE = 0.3
  const column: PartSpec = { ...member({ kind: 'box', size: [SIDE, 2.8, SIDE] }, SIDE, 0), units: { size: [CAGE.spacing, CAGE.spacing, CAGE.spacing], bond: 'stack', mortar: 'concrete' } }

  for (const toward of [[0, 0, 1], [1, 0, 0]] as const) {
    it(`shot along ${toward.join(',')}: the block that breaks off is the cover at the face, one bay deep, and the rounds after it break nothing behind it`, () => {
      const world = createDestruction({ seed: 3 })
      world.add({ name: 'pillar', fixed: true, parts: [column] }, { id: 'p' })
      const chips: Array<Extract<DestructionEvent, { type: 'chip' }>> = []
      world.on('chip', (e) => chips.push(e as Extract<DestructionEvent, { type: 'chip' }>))
      const from: [number, number, number] = [toward[0] ? -5 : 0.02, 1, toward[2] ? -5 : 0.02]
      for (let i = 0; i < 20; i++) world.shoot(from, [...toward], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
      expect(chips.length).toBe(1)
      const axis = toward[0] ? 0 : 2
      expect(chips[0]!.size[axis]).toBeLessThanOrEqual(CAGE.spacing + 1e-9)
      expect(chips[0]!.center[axis]! * toward[axis]!).toBeCloseTo(-SIDE / 2 + CAGE.spacing / 2, 3)
    })
  }
})
