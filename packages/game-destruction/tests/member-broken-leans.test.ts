import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructionEvent, PartSpec } from '../src'

/** The cage of a cast member as the houses and the poles lay it: 10 mm bars 10 cm apart, its concrete in blocks of one bay. */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
/** A car of 1.5 t at 54 km/h. */
const CRASH_J = 0.5 * 1500 * 15 * 15

const column: PartSpec = {
  id: 'column',
  material: 'concrete',
  anchored: true,
  structure: { role: 'column' },
  reinforcement: { ...CAGE },
  units: { size: [CAGE.spacing, CAGE.spacing, CAGE.spacing], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'box', size: [0.3, 1, 0.3] },
  position: [0, 0.5, 0],
}
/** What stands on it: the rest of a mast, 6 m of the same concrete. */
const above: PartSpec = { id: 'above', material: 'concrete', structure: { role: 'column' }, shape: { kind: 'box', size: [0.3, 6, 0.3] }, position: [0, 4, 0] }

describe('a member cast in blocks broken by a blow does not hold up what stood on it as a bare cage', () => {
  it('a car into the foot of a mast breaks the concrete out, and the mast above leans on the bars along the blow and comes down', () => {
    const world = createDestruction({ seed: 5 })
    world.add({ name: 'mast', fixed: true, parts: [column, above], joints: [{ a: 'column', b: 'above', kind: 'rebar' }] }, { id: 'm' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    world.hitPart('m', 'column', { type: 'blunt', point: [0, 0.5, -0.15], direction: [0, 0, 1], energy: CRASH_J, radius: 0.4 })
    for (let t = 0; t < 3; t += 1 / 60) world.update(1 / 60)
    // the blow crushes the concrete where it lands and cuts the member there (`crushMember`): it is not broken whole
    expect(events.some((e) => e.type === 'chip' && e.part === 'column')).toBe(true)
    expect(events.some((e) => e.type === 'sever' && e.part === 'column')).toBe(true)
    const collapse = events.find((e): e is Extract<DestructionEvent, { type: 'collapse' }> => e.type === 'collapse')
    expect(collapse, 'the mast still stands on the bare cage of its foot').toBeDefined()
    expect(collapse!.parts).toContain('above')
    // it leans on the bars at the break, along the line of the blow (toward the side the concrete went from, as at a cut: `hingeAcross`), before it comes down
    const lean = events.find((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield' && e.part === 'column')
    expect(lean, 'no hinge at the break').toBeDefined()
    expect(Math.abs(lean!.toward[2])).toBeGreaterThan(0.5)
    expect(lean!.moment).toBeGreaterThan(0)
  })

  it('blows of a few kJ each at the foot of a mast crush it further each time, into the blocks past the gap and the bars bared there, until the mast comes down', () => {
    const world = createDestruction({ seed: 5 })
    world.add({ name: 'mast', fixed: true, parts: [column, above], joints: [{ a: 'column', b: 'above', kind: 'rebar' }] }, { id: 'm' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    // a sledgehammer swung hard lands some 8 kJ: two blocks of the 30 cm mast a blow (`hits.blunt.unitJoules` of concrete)
    let blows = 0
    for (; blows < 30 && !events.some((e) => e.type === 'collapse'); blows++) {
      world.hitPart('m', 'column', { type: 'blunt', point: [0, 0.5, -0.15], direction: [0, 0, 1], energy: 8000, radius: 0.2 })
      for (let t = 0; t < 0.5; t += 1 / 60) world.update(1 / 60)
    }
    expect(blows, 'the first blow only takes the blocks where it lands').toBeGreaterThan(1)
    expect(events.filter((e) => e.type === 'chip' && e.part === 'column').length, 'each blow takes blocks of its own').toBeGreaterThanOrEqual(blows)
    const collapse = events.find((e): e is Extract<DestructionEvent, { type: 'collapse' }> => e.type === 'collapse')
    expect(collapse?.parts, 'the mast still stands on its foot crushed through').toContain('above')
    expect(world.part('m', 'column')!.stripped ?? false, 'the foot is crushed where it was struck, not stripped whole').toBe(false)
  })
})
