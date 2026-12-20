import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, PartSpec, PartState, Vec3 } from '../src'

/** The cage of a cast member as the houses lay it (`MEMBER_CAGE` of game-floorplan-structure): 10 mm bars 10 cm apart. */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const UNITS = { size: [0.1, 0.1, 0.2] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }
const FOOTING: PartSpec = { id: 'footing', material: 'concrete', shape: { kind: 'box', size: [4, 0.3, 0.8] }, position: [1.5, -0.15, 0], anchored: true, structure: { role: 'foundation' } }

// the charges as game-weapons gives them (`explosives.json`): the arsenal's energy and the TNT of the charge, as the room passes them (`BlastOptions.charge`)
const M67 = { energy: 200000, radius: 15, tnt: 0.24 }
const PG7V = { energy: 200000, radius: 16, tnt: 0.45 }
const C4 = { energy: 345600, radius: 18, tnt: 0.76 }
type Charge = { readonly energy: number; readonly radius: number; readonly tnt: number }

/** A pillar 0.4 m square and 2.1 m tall standing on its footing. */
const pillar = (): DestructibleSpec => ({
  parts: [FOOTING, { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.4, 2.1, 0.4] }, position: [0, 1.05, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS }],
  joints: [{ a: 'pillar', b: 'footing', kind: 'rebar', bears: 'a_on_b' }],
})

/** The room's gate: two 0.2 m pillars 3 m apart on one footing, the bond beam on both. */
const gate = (): DestructibleSpec => ({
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
})

const blast = (spec: DestructibleSpec, at: Vec3, charge: Charge, seconds = 0) => {
  const world = createDestruction({ seed: 3 })
  const id = world.add(spec)
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  world.explode(at, charge.energy, charge.radius, 'player', { charge: { tnt: charge.tnt } })
  for (let t = 0; t < seconds; t += 1 / 60) world.update(1 / 60)
  const state = world.state(id)!
  const pieces = state.parts.filter((p) => p.id === 'pillar' || p.id.startsWith('pillar.cut'))
  const chips = pieces.flatMap((p) => p.chipped ?? [])
  const volume = chips.reduce((sum, c) => sum + c.size[0] * c.size[1] * c.size[2], 0)
  const open = (a: string, b: string) => state.joints.some((j) => j.open && (j.id === `${a}~${b}` || j.id === `${b}~${a}`))
  return { events, state, pieces, chips, volume, open }
}

const isDown = (p: PartState): boolean => p.status === 'broken' || p.status === 'collapsed'

describe('a blast crushes a member cast in blocks where its wave reaches, by the law of a blow (crushMember), never strips it whole', () => {
  it('a charge in contact takes the blocks of the face toward it, not those of the far face: on either axis of its section', () => {
    // `blastUnits` emptied every layer behind a disc on the plane of the member's thin axis: from +x, the axis its blocks are layered along, half of what a
    // C4 took was on the far face
    for (const charge of [PG7V, C4]) {
      for (const axis of [0, 2] as const) {
        const at: Vec3 = [0, 1, 0]
        at[axis] = 0.25
        const { chips, pieces } = blast(pillar(), at, charge)
        expect(chips.length, `${charge.tnt} kg on the ${axis === 0 ? 'x' : 'z'} face takes blocks`).toBeGreaterThan(0)
        for (const c of chips) expect(c.center[axis], `a block of the far face (${charge.tnt} kg, axis ${axis})`).toBeGreaterThan(0)
        for (const p of pieces) expect(p.stripped, `${p.id} is never stripped`).toBeFalsy()
      }
    }
  })

  it('the charge, not the arsenal energy, sets how much it crushes: at the same 200 kJ an RPG warhead (0.45 kg of TNT) takes more than a grenade (0.24 kg)', () => {
    // the reach of `blastUnits` was the cube root of the arsenal's joules: both took the same blocks
    const rpg = blast(pillar(), [0.25, 1, 0], PG7V).volume
    const grenade = blast(pillar(), [0.25, 1, 0], M67).volume
    expect(rpg).toBeGreaterThan(grenade)
  })

  it('more charge crushes more: the concrete taken grows with the TNT, at contact and 20 cm off', () => {
    for (const off of [0.05, 0.2]) {
      const volumes = [0.1, 0.24, 0.45, 0.76, 1.5].map((tnt) => blast(pillar(), [0.2 + off, 1, 0], { energy: 200000, radius: 15, tnt }).volume)
      for (let i = 1; i < volumes.length; i++) expect(volumes[i]!, `${off} m off: ${volumes.join(', ')}`).toBeGreaterThanOrEqual(volumes[i - 1]!)
      expect(volumes.at(-1)!, `${off} m off`).toBeGreaterThan(volumes[0]!)
    }
  })

  it('a grenade 2 m from a pillar takes no block off it (its scaled distance, 3.2 m/kg^(1/3), is far past where concrete spalls) and the pillar stands whole', () => {
    const { chips, pieces, open } = blast(pillar(), [2.2, 1, 0], M67, 2)
    expect(chips).toEqual([])
    expect(pieces.map((p) => p.id)).toEqual(['pillar'])
    expect(isDown(pieces[0]!)).toBe(false)
    expect(open('pillar', 'footing')).toBe(false)
  })

  it('an RPG warhead going off on a gate pillar breaks it out where it went off: the stub stands on its footing, the beam stays on it, nothing comes off far from the blast', () => {
    const { chips, state, open, events } = blast(gate(), [0.15, 1, 0], PG7V, 3)
    expect(chips.length).toBeGreaterThan(0)
    // what comes out is round the charge, not along the pillar's length (the chips in the world, 1 m up)
    for (const e of events) if (e.type === 'chip' && e.part.startsWith('pillar')) expect(Math.abs(e.center[1] - 1), 'a chip far from the charge').toBeLessThan(0.45)
    expect(isDown(state.parts.find((p) => p.id === 'pillar')!), 'the stub stands').toBe(false)
    expect(open('pillar', 'footing'), 'on its footing').toBe(false)
    expect(open('beam', 'post_far'), 'the beam keeps the far post').toBe(false)
  })

  it('a block of C4 against a gate pillar cuts it at its height and what stood over the cut comes down; the stub stands', () => {
    const { events, state, open } = blast(gate(), [0.15, 1, 0], C4, 3)
    const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever' && e.part === 'pillar')
    expect(sever, 'the pillar is cut').toBeDefined()
    expect(Math.abs(sever!.point[1] - 1), 'at the height of the charge').toBeLessThan(0.3)
    expect(isDown(state.parts.find((p) => p.id === 'pillar')!), 'the stub stands').toBe(false)
    expect(open('pillar', 'footing'), 'on its footing').toBe(false)
    // nothing over the cut is left up on it (CLAUDE.md §12)
    const above = state.parts.filter((p) => p.id.startsWith('pillar.cut'))
    expect(above.length).toBeGreaterThan(0)
    for (const p of above) expect(isDown(p), `${p.id} came down`).toBe(true)
  })
})
