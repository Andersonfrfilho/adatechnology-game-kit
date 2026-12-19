import { describe, expect, it } from 'vitest'

import { createDestruction, MATERIALS } from '../src'
import type { DestructibleSpec, DestructionEvent, PartSpec } from '../src'

/** The cage of a cast member as the houses lay it (`MEMBER_CAGE` of game-floorplan-structure): 10 mm bars 10 cm apart. */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
/** Its concrete in blocks of one bay, through the depth of the member. */
const UNITS = { size: [0.1, 0.1, 0.2] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }

/** A 2.4 m pillar on its footing under a bond beam that runs on to a post 2.8 m away. */
const pillarUnderBeam = (pillar: Partial<PartSpec> = {}): DestructibleSpec => ({
  parts: [
    { id: 'footing', material: 'concrete', shape: { kind: 'box', size: [0.8, 0.3, 0.8] }, position: [0, -0.15, 0], anchored: true, structure: { role: 'foundation' } },
    { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.4, 0.2] }, position: [0, 1.2, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS, ...pillar },
    { id: 'bond_beam', material: 'concrete', shape: { kind: 'box', size: [3, 0.2, 0.2] }, position: [1.4, 2.5, 0], structure: { role: 'beam' }, reinforcement: { ...CAGE }, units: UNITS },
    { id: 'post', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.4, 0.2] }, position: [2.8, 1.2, 0], anchored: true, structure: { role: 'column' }, reinforcement: { ...CAGE } },
  ],
  joints: [
    { a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' },
    { a: 'bond_beam', b: 'pillar', kind: 'rebar', bears: 'a_on_b' },
    { a: 'bond_beam', b: 'post', kind: 'rebar', bears: 'a_on_b' },
  ],
})

/** A bond beam over a 3 m opening, cast in blocks round its cage, on two pillars. */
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

const settle = (world: ReturnType<typeof createDestruction>, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) world.update(1 / 60)
}

describe('the bars a blow kinks in a cast member (crushMember)', () => {
  it('a pillar crushed where it cannot part (cast in one lift: no seam to part it at) kinks its own bars only: the bond beam on it keeps its cage', () => {
    for (const energy of [4e5, 1e6]) {
      const world = createDestruction({ seed: 3 })
      // one block the height of the pillar each side of its bars: a cut through it has no seam to part it at (`partAtCut`), so it hinges on its joint to the beam
      const id = world.add(pillarUnderBeam({ units: { ...UNITS, size: [0.1, 2.4, 0.2] } }))
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      world.hit(id, { type: 'blunt', point: [0, 1.0, -0.1], direction: [0, 0, 1], energy, radius: 0.2, part: 'pillar' })
      settle(world, 0.5)
      expect(events.some((e) => e.type === 'yield' && e.part === 'pillar' && e.joint === 'bond_beam~pillar'), `${energy / 1000} kJ: the pillar gave at its cut, hinged on its joint to the beam`).toBe(true)
      expect(events.filter((e) => e.type === 'expose' && e.part === 'bond_beam'), `${energy / 1000} kJ: no bar of the bond beam shows`).toEqual([])
      expect(world.part(id, 'bond_beam')!.status, `${energy / 1000} kJ: the beam is untouched`).toBe('intact')
    }
  })

  it('a bond beam over an opening struck at midspan until its concrete is crushed off hangs on its kinked bars between its pillars: kinked is not cut', () => {
    const world = createDestruction({ seed: 3 })
    const id = world.add(beamOverOpening())
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    // a car into it, again and again (60 kJ each): every blow crushes what is nearest, so the crushed stretch grows from the middle out to the pillars
    for (let k = 0; k < 8; k++) {
      world.hit(id, { type: 'blunt', point: [0, 2.5, -0.1], direction: [0, 0, 1], energy: 60000, radius: 0.3, part: 'bond_beam' })
      settle(world, 1)
    }
    expect(events.some((e) => e.type === 'debris' && e.part === 'bond_beam' && e.kind === 'sparks'), 'the blows bared and kinked its bars').toBe(true)
    expect(world.part(id, 'bond_beam')!.chipped?.length, 'its concrete is crushed off').toBeGreaterThan(0)
    // a kinked bar has buckled and carries no compression, but pulled it still holds: the cage hangs from the pillars it is anchored in
    expect(world.part(id, 'bond_beam')!.status).toBe('damaged')
    expect(world.state(id)!.joints.filter((j) => j.open).map((j) => j.id), 'it stays on its pillars').toEqual([])
    expect(events.filter((e) => e.type === 'collapse')).toEqual([])
    // a blow with far more than the concrete and the kinks take goes on stretching the kinked bars across their bare run until they tear (A·L·f_st·A_gt, NBR 7480):
    // cut, the cage holds nothing and the beam is gone
    const heavy = createDestruction({ seed: 3 })
    const beam = heavy.add(beamOverOpening())
    heavy.hit(beam, { type: 'blunt', point: [0, 2.5, -0.1], direction: [0, 0, 1], energy: 1e7, radius: 0.3, part: 'bond_beam' })
    settle(heavy, 1)
    expect(heavy.part(beam, 'bond_beam')!.status, 'a 10 MJ blow tears its bars').toBe('broken')
  })

  it('blows too weak to kink a bared bar each bend it a little: they add up, kink it and go on, so the blows that come bring the mast down', () => {
    const steel = MATERIALS.find((m) => m.id === 'steel')!
    const concrete = MATERIALS.find((m) => m.id === 'concrete')!
    // the work a kink takes, plastic hinges turning a right angle (`crushMember`), and what one blow brings past the floor of a blunt blow on concrete
    const kink = 2 * Math.PI * ((steel.rebar!.yieldMPa * 1e6 * CAGE.diameter ** 3) / 6)
    const blow = 300
    expect(blow - concrete.hits!.blunt!.floor!, 'each blow brings less than one kink').toBeLessThan(kink)
    const column: PartSpec = {
      id: 'column', material: 'concrete', anchored: true, structure: { role: 'column' }, reinforcement: { ...CAGE },
      units: { size: [0.1, 0.1, 0.1], bond: 'stack', mortar: 'concrete' }, shape: { kind: 'box', size: [0.3, 1, 0.3] }, position: [0, 0.5, 0],
    }
    const above: PartSpec = { id: 'above', material: 'concrete', structure: { role: 'column' }, shape: { kind: 'box', size: [0.3, 6, 0.3] }, position: [0, 4, 0] }
    const world = createDestruction({ seed: 5 })
    world.add({ name: 'mast', fixed: true, parts: [column, above], joints: [{ a: 'column', b: 'above', kind: 'rebar' }] }, { id: 'm' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    // a sledgehammer at the foot of the mast, blow after blow: every one is spent on the blocks and the bars in its way
    let blows = 0
    for (; blows < 1000 && !events.some((e) => e.type === 'collapse'); blows++) {
      world.hitPart('m', 'column', { type: 'blunt', point: [0, 0.5, -0.15], direction: [0, 0, 1], energy: blow, radius: 0.2 })
      settle(world, 0.05)
    }
    expect(events.some((e) => e.type === 'debris' && e.part === 'column' && e.kind === 'sparks'), 'the blows kinked bars they could not kink one by one').toBe(true)
    const collapse = events.find((e): e is Extract<DestructionEvent, { type: 'collapse' }> => e.type === 'collapse')
    expect(collapse?.parts, `the mast comes down (${blows} blows)`).toContain('above')
  })

  it('a bare cage standing free buckles under what it carries: its bars hold by their slenderness over the length they stand bare, not a fixed share of the pillar', () => {
    // a charge at contact strips a 2.4 m pillar of its concrete: four 10 mm bars stand bare from its footing to what it carries. Each holds some 170 N there (Euler,
    // K = 1: `cageHolds`), the cage some 70 kg; the reinforcement's residual share (15% of a concrete pillar) would be tonnes
    for (const [mass, falls] of [[30, false], [300, true]] as const) {
      const world = createDestruction({ seed: 5 })
      const id = world.add({
        parts: [
          { id: 'footing', material: 'concrete', shape: { kind: 'box', size: [0.8, 0.3, 0.8] }, position: [0, -0.15, 0], anchored: true, structure: { role: 'foundation' } },
          { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.2, 2.4, 0.2] }, position: [0, 1.2, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, breach: {} },
          { id: 'beam', material: 'concrete', mass, shape: { kind: 'box', size: [1, 0.2, 0.2] }, position: [0, 2.5, 0], structure: { role: 'beam' } },
        ],
        joints: [{ a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' }, { a: 'beam', b: 'pillar', kind: 'rebar', bears: 'a_on_b' }],
      })
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      world.hit(id, { type: 'explosive', point: [0, 1.2, 0.1], energy: 2e5, radius: 1.5 })
      settle(world, 3)
      expect(world.part(id, 'pillar')!.stripped, `${mass} kg: the pillar is a bare cage`).toBe(true)
      const down = events.some((e) => e.type === 'collapse' && e.parts.includes('beam'))
      expect(down, `${mass} kg on the bare cage: ${falls ? 'it buckles and what it carried comes down' : 'it holds that much'}`).toBe(falls)
    }
  })
})
