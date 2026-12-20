import { describe, expect, it } from 'vitest'

import { createDestruction, MATERIALS } from '../src'
import type { DestructibleSpec, DestructionEvent } from '../src'

/** The cage of a cast member as the houses lay it (`MEMBER_CAGE` of game-floorplan-structure): 10 mm bars 10 cm apart, 3 cm of cover (`REBAR_COVER`). */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const COVER = 0.03
const UNITS = { size: [0.1, 0.1, 0.2] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }

/** A 20 × 20 cm bond beam over a 3 m opening, cast in blocks round its cage (each block 10 cm along it, half the height, half the depth: `unitDepth`), on two pillars. */
const beamOverOpening = (): DestructibleSpec => ({
  parts: [
    { id: 'post_a', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.4, 0.2] }, position: [-1.6, 1.2, 0], anchored: true, structure: { role: 'column' }, reinforcement: { ...CAGE } },
    { id: 'post_b', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.4, 0.2] }, position: [1.6, 1.2, 0], anchored: true, structure: { role: 'column' }, reinforcement: { ...CAGE } },
    { id: 'bond_beam', material: 'concrete', shape: { kind: 'box', size: [3.4, 0.2, 0.2] }, position: [0, 2.5, 0], structure: { role: 'beam' }, reinforcement: { ...CAGE }, units: UNITS },
  ],
  joints: [
    { a: 'bond_beam', b: 'post_a', kind: 'rebar', bears: 'a_on_b' },
    { a: 'bond_beam', b: 'post_b', kind: 'rebar', bears: 'a_on_b' },
  ],
})

type Chip = Extract<DestructionEvent, { type: 'chip' }>
type Expose = Extract<DestructionEvent, { type: 'expose' }>

const strike = (energy: number) => {
  const world = createDestruction({ seed: 3 })
  const id = world.add(beamOverOpening())
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const before = world.part(id, 'bond_beam')!.mass
  world.hit(id, { type: 'blunt', point: [0, 2.5, -0.1], direction: [0, 0, 1], energy, radius: 0.3, part: 'bond_beam' })
  const chips = events.filter((e): e is Chip => e.type === 'chip' && e.part === 'bond_beam')
  const exposed = events.filter((e): e is Expose => e.type === 'expose' && e.part === 'bond_beam').at(-1)
  return { world, id, events, before, chips, lumps: exposed?.lumps ?? [] }
}

describe('the concrete a blow crushing a cast member leaves on its bars (bondShells)', () => {
  it('a band the blow crushes through keeps lumps of concrete on its bars: the bond zone round each bar is not thrown with its block', () => {
    const { chips, lumps } = strike(2e5)
    // the bands along the beam (10 cm, one block long) every block of which the blow knocked out: the section is 0.2 × 0.2 m, four blocks of 0.1 × 0.1 × 0.1
    const out = new Map<number, number>()
    for (const c of chips) for (const u of c.units ?? []) out.set(Math.round(u.center[0] * 100), (out.get(Math.round(u.center[0] * 100)) ?? 0) + u.size[1] * u.size[2])
    const through = [...out].filter(([, area]) => area >= 0.04 - 1e-9).map(([cm]) => cm / 100)
    expect(through.length, 'the blow crushed the beam through over some bands').toBeGreaterThan(0)
    for (const x of through) {
      const on = lumps.filter((l) => Math.abs(l.center[0] - x) <= l.size[0] / 2 + 1e-6)
      expect(on.length, `the band at x = ${x.toFixed(2)} m keeps concrete on its bars`).toBeGreaterThan(0)
    }
    // and each lump is on a bar it is drawn round: nothing of it floats (CLAUDE.md §12)
    for (const l of lumps) {
      expect(l.bar, 'a lump says the bar it is on').toBeDefined()
      const mid = [0, 1, 2].map((k) => (l.bar![0][k]! + l.bar![1][k]!) / 2)
      for (const k of [1, 2]) expect(Math.abs(mid[k]! - l.center[k]!), 'the bar runs through its lump').toBeLessThanOrEqual(l.size[k]! / 2)
    }
  })

  it('what a lump keeps and what flies add up to the blocks the blow knocked out: the bond zone is a cover round the bar, smaller than its block', () => {
    // 16 kJ knocks out the four blocks the blow lands on (the front half of the section over 20 cm, 13.8 kJ of `hits.blunt`; the four behind them would take as much
    // again): each has a bar along the beam through it, 3.5 cm in from two faces
    const { world, id, before, chips, lumps } = strike(1.6e4)
    const rho = MATERIALS.find((m) => m.id === 'concrete')!.density
    const blocks = chips.flatMap((c) => c.units ?? [])
    expect(blocks.map((u) => u.size.map((v) => Math.round(v * 1000) / 1000))).toEqual([[0.1, 0.1, 0.1], [0.1, 0.1, 0.1], [0.1, 0.1, 0.1], [0.1, 0.1, 0.1]])
    const blockMass = rho * blocks.reduce((sum, u) => sum + u.size[0] * u.size[1] * u.size[2], 0)
    // each bar keeps the concrete within its radius and the cover of it, out to the faces: 7 cm square round it, as long as the block (4 bars' worth over the 2 blocks)
    const side = CAGE.diameter / 2 + COVER + (COVER + CAGE.diameter / 2)
    const kept = rho * 2 * 2 * 0.1 * side * side
    const thrown = chips.reduce((sum, c) => sum + c.fragments.reduce((s, f) => s + f.mass, 0), 0)
    expect(thrown + kept).toBeCloseTo(blockMass, 6)
    expect(kept, 'a lump is smaller than its block').toBeLessThan(blockMass)
    // the member loses what flies and keeps the lumps on its bars
    expect(before - world.part(id, 'bond_beam')!.mass).toBeCloseTo(thrown, 6)
    expect(lumps.length, 'one lump along each bar of the front over the two blocks').toBe(2)
  })

  it('the lumps on the bars of a band go with those bars when a blow tears them: none is left where the cage was', () => {
    const { world, id, events, lumps } = strike(2e5)
    expect(lumps.some((l) => Math.abs(l.center[0]) <= l.size[0] / 2), 'lumps on the bars where the blow landed').toBe(true)
    // a blow with far more than the concrete and the kinks take tears the bars across their bare run (A·L·f_st·A_gt): the cage holds nothing and is gone with its lumps
    world.hit(id, { type: 'blunt', point: [0, 2.5, -0.1], direction: [0, 0, 1], energy: 1e7, radius: 0.3, part: 'bond_beam' })
    for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
    expect(world.part(id, 'bond_beam')!.status).toBe('broken')
    expect(world.part(id, 'bond_beam')!.mass, 'no concrete is left on the bars').toBe(0)
    const last = events.filter((e): e is Expose => e.type === 'expose' && e.part === 'bond_beam').at(-1)!
    expect(last.bars, 'no bar is drawn').toEqual([])
    expect(last.lumps ?? [], 'no lump is drawn without its bar').toEqual([])
  })
})
