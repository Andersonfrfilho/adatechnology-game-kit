import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructionEvent, DestructibleSpec, PartSpec } from '../src'

/** The cage of a cast member as the houses lay it (`MEMBER_CAGE` of game-floorplan-structure): 10 mm bars 10 cm apart. */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const UNITS = { size: [0.1, 0.1, 0.2] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }
const FOOTING: PartSpec = { id: 'footing', material: 'concrete', shape: { kind: 'box', size: [4, 0.3, 0.8] }, position: [1.5, -0.15, 0], anchored: true, structure: { role: 'foundation' } }

const run = (spec: DestructibleSpec, blows: ReadonlyArray<{ point: [number, number, number]; energy: number; from?: -1 | 1 }>) => {
  const world = createDestruction({ seed: 3 })
  const id = world.add(spec)
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  for (const b of blows) world.hit(id, { type: 'blunt', point: b.point, direction: [-(b.from ?? 1), 0, 0], energy: b.energy, radius: 0.2, part: 'pillar' })
  for (let i = 0; i < 300; i++) world.update(1 / 60)
  const state = world.state(id)!
  const part = (pid: string) => state.parts.find((p) => p.id === pid)
  const open = (a: string, b: string) => state.joints.some((j) => j.open && (j.id === `${a}~${b}` || j.id === `${b}~${a}`))
  return { events, state, part, open }
}

describe('a member cast in blocks gives way where it was worn, not whole (giveAtCut)', () => {
  it('a gate pillar crushed through at its top under the bond beam keeps its lower part standing: its bare bars over the crushed stretch carry none of its weight', () => {
    // the room's gate pillar: a pole's 40 kJ and 60 kJ on the bond beam 10 cm from the pillar crushed the pillar's top through; its own weight then read an infinite
    // stress on the bars bared there (`throughOf` by its length, `cageHolds` zero for kinked bars) and the overload crumbled the whole 2.1 m pillar
    const { events, part, open } = run(
      {
        parts: [
          FOOTING,
          { id: 'post_far', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.1, 0.2] }, position: [3, 1.05, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS },
          { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.1, 0.2] }, position: [0, 1.05, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS },
          { id: 'beam', material: 'concrete', shape: { kind: 'box', size: [3.2, 0.2, 0.13] }, position: [1.5, 2.2, 0], structure: { role: 'beam' }, reinforcement: { ...CAGE }, units: UNITS },
        ],
        joints: [
          { a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' },
          { a: 'post_far', b: 'footing', kind: 'rebar', bears: 'a_on_b' },
          { a: 'beam', b: 'pillar', kind: 'rebar', bears: 'a_on_b' },
          { a: 'beam', b: 'post_far', kind: 'rebar', bears: 'a_on_b' },
        ],
      },
      [{ point: [0.1, 1.95, 0], energy: 4e4 }, { point: [0.1, 1.95, 0], energy: 6e4 }],
    )
    expect(events.some((e) => e.type === 'sever' && e.part === 'pillar'), 'the blows cut the pillar through at its top').toBe(true)
    for (const e of events) if (e.type === 'stress' && e.part === 'pillar') expect(Number.isFinite(e.stress), 'the stub is never overloaded without bound').toBe(true)
    expect(part('pillar')?.status, 'the pillar stands under its crushed top').not.toMatch(/broken|collapsed/)
    expect(open('pillar', 'footing'), 'and stands on its footing').toBe(false)
    // what it carried: the bond beam hangs on the far post by its bars (it is not left resting on the gone top)
    expect(open('beam', 'pillar'), 'the beam no longer rests on the pillar').toBe(true)
    expect(open('beam', 'post_far'), 'the beam hangs on the far post').toBe(false)
  })

  it('a pillar its own weight overloads where a blow wore it parts there: the stub stands, what is over the cut comes down', () => {
    // a column given a small capacity (`structure.capacity`) so its own weight over the section a blow took half of is more than that section holds: half its area,
    // two of the four layers of blocks of its face (the width the blocks out span across it read the first layer of them as the whole section)
    const { part, open, state } = run(
      {
        parts: [
          FOOTING,
          { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.4, 2.1, 0.4] }, position: [0, 1.05, 0], structure: { role: 'column', capacity: 800 }, reinforcement: { ...CAGE }, units: UNITS },
        ],
        joints: [{ a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' }],
      },
      [{ point: [0.2, 0.4, 0], energy: 1e5 }],
    )
    expect(part('pillar')?.status, 'the stub stands').not.toMatch(/broken|collapsed/)
    expect(open('pillar', 'footing'), 'on its footing').toBe(false)
    const above = state.parts.filter((p) => p.id.startsWith('pillar.cut'))
    expect(above.length, 'the pillar parted at the worn section').toBeGreaterThan(0)
    // nothing over the cut stays up on a section that cannot hold it (CLAUDE.md §12)
    for (const p of above) expect(p.status, `${p.id} came down`).toMatch(/broken|collapsed/)
  })

  it('a pillar worn at two places gives where its section left carries least for the load through it, not where the blows took the most', () => {
    // half of the section's area gone 1.75 m up, where little of its weight is over it; three eighths gone 0.35 m up, under nearly all of it: (1 − gone) / share is
    // the least low down, and there the overload of its own weight breaks it (`weakestCut`)
    const { events, part, state } = run(
      {
        parts: [
          FOOTING,
          { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.4, 2.1, 0.4] }, position: [0, 1.05, 0], structure: { role: 'column', capacity: 800 }, reinforcement: { ...CAGE }, units: UNITS },
        ],
        joints: [{ a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' }],
      },
      [{ point: [0.2, 1.75, 0], energy: 1e5 }, { point: [0.2, 0.35, 0], energy: 6e4 }],
    )
    const cuts = events.flatMap((e) => (e.type === 'sever' && e.part.startsWith('pillar') ? [e.point[1]] : []))
    expect(cuts.length, 'the overload parted the pillar').toBeGreaterThan(0)
    for (const y of cuts) expect(y, 'at the lower, less worn stretch that carries more').toBeLessThan(1)
    expect(part('pillar')?.status, 'the stub stands').not.toMatch(/broken|collapsed/)
    for (const p of state.parts.filter((q) => q.id.startsWith('pillar.cut'))) expect(p.status, `${p.id} came down`).toMatch(/broken|collapsed/)
  })
  it('a pillar crushed past its cage\'s residual at two places gives where that residual carries least for the load through it, the section its capacity reads', () => {
    // nearly all the concrete gone 1.7 m up (crushed from both faces: 94% of its area) and three eighths of it 0.3 m up: where the concrete left is less than the cage's residual share, the cage carries that share
    // (`sectionCarries`), so the lower section under nearly all the weight governs; the raw concrete left would have picked the top, where little is over it
    const { events, part } = run(
      {
        parts: [
          FOOTING,
          { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.4, 2.1, 0.4] }, position: [0, 1.05, 0], structure: { role: 'column', capacity: 800 }, reinforcement: { ...CAGE }, units: UNITS },
        ],
        joints: [{ a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' }],
      },
      [{ point: [0.2, 1.75, 0], energy: 1e5 }, { point: [-0.2, 1.75, 0], energy: 7e4, from: -1 }, { point: [0.2, 0.35, 0], energy: 6e4 }],
    )
    const cuts = events.flatMap((e) => (e.type === 'sever' && e.part.startsWith('pillar') ? [e.point[1]] : []))
    expect(cuts.length, 'the overload parted the pillar').toBeGreaterThan(0)
    for (const y of cuts) expect(y, 'at the lower section, the one its capacity reads').toBeLessThan(1)
    expect(part('pillar')?.status, 'the stub stands').not.toMatch(/broken|collapsed/)
  })
})
