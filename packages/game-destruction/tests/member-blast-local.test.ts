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

/** A pillar 0.3 m square (the base of the padrão de entrada) and 2.1 m tall standing on its footing. */
const pillar30 = (): DestructibleSpec => ({
  parts: [FOOTING, { id: 'pillar', material: 'concrete', shape: { kind: 'box', size: [0.3, 2.1, 0.3] }, position: [0, 1.05, 0], structure: { role: 'column' }, reinforcement: { ...CAGE }, units: UNITS }],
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

/** A spun-free square pole of stretches 0.7 m long and 26 cm across on its set foot (the one of `pole-lean-toward-charge.test.ts`), its blocks cast as the poles cast them. */
const pole = (): DestructibleSpec => {
  const side = 0.26
  const cage = { reinforcement: { ...CAGE }, units: { size: [0.1, 0.1, side] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }, structure: { role: 'column' as const } }
  const parts: PartSpec[] = [{ id: 'foot', material: 'concrete', shape: { kind: 'box', size: [0.32, 0.3, 0.32] }, position: [0, 0.15, 0], mass: 18, anchored: true, ...cage }]
  const joints: DestructibleSpec['joints'] = []
  let below = 'foot'
  for (let i = 0; i < 3; i++) {
    const id = i === 0 ? 'pillar' : `shaft_${i}`
    parts.push({ id, material: 'concrete', shape: { kind: 'box', size: [side, 0.7, side] }, position: [0, 0.3 + 0.7 * (i + 0.5), 0], mass: 26, ...cage })
    joints.push({ a: below, b: id, kind: 'rebar' })
    below = id
  }
  return { name: 'pole', fixed: true, parts, joints }
}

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
  it('a charge in contact takes more of the face toward it than of the far face, and the far face spalls only where UFC 3-340-02 says the slab is thin enough', () => {
    // `blastUnits` emptied every layer behind a disc on the plane of the member's thin axis: from +x, the axis its blocks were layered along, half of what a C4 took
    // was on the far face, whatever its thickness
    const halves = (spec: () => DestructibleSpec, at: Vec3, axis: 0 | 2, charge: Charge) => {
      const { chips, pieces } = blast(spec(), at, charge)
      for (const p of pieces) expect(p.stripped, `${p.id} is never stripped`).toBeFalsy()
      const sign = Math.sign(at[axis])
      // the blocks of the near half and of the far half of the section (a middle layer is neither)
      const volume = (near: boolean) => chips.filter((c) => Math.abs(c.center[axis]) > 1e-6 && (sign * c.center[axis] > 0) === near).reduce((sum, c) => sum + c.size[0] * c.size[1] * c.size[2], 0)
      return { near: volume(true), far: volume(false) }
    }
    for (const axis of [0, 2] as const) {
      const on = (off: number, y: number): Vec3 => (axis === 0 ? [off, y, 0] : [0, y, off])
      for (const charge of [PG7V, C4]) {
        // 40 cm is past the spall threshold of both (0.30 m and 0.35 m): the far face keeps every block
        const pillar40 = halves(pillar, on(0.24, 1), axis, charge)
        expect(pillar40.near, `40 cm, ${charge.tnt} kg, axis ${axis}`).toBeGreaterThan(0)
        expect(pillar40.far, `40 cm, ${charge.tnt} kg, axis ${axis}: the far face`).toBe(0)
        // 26 cm is within both: the far face spalls (and the section is cut, `pole-lean-toward-charge.test.ts`)
        expect(halves(pole, on(0.135, 0.8), axis, charge).far, `26 cm, ${charge.tnt} kg, axis ${axis}: the far face spalls`).toBeGreaterThan(0)
      }
      // 30 cm is within the spall threshold of the C4 and past that of the warhead: the C4 spalls the far face, less than it crushes the near one
      const c4 = halves(pillar30, on(0.19, 1), axis, C4)
      expect(c4.far, `30 cm, C4, axis ${axis}: the far face spalls`).toBeGreaterThan(0)
      expect(c4.near, `30 cm, C4, axis ${axis}: the near face loses more`).toBeGreaterThan(c4.far)
      expect(halves(pillar30, on(0.19, 1), axis, PG7V).far, `30 cm, PG7V, axis ${axis}: the far face`).toBe(0)
      // an M67 spalls 26 cm of C25 only up to 0.24 m: the far face keeps every block
      expect(halves(pole, on(0.135, 0.8), axis, M67).far, `26 cm, M67, axis ${axis}: the far face`).toBe(0)
    }
  })

  it('a member of square section loses the same concrete and is cut the same by the same charge on any of its four faces (the grid of its blocks has no favoured axis)', () => {
    // the blocks of a member were cast as deep as the member across its thin axis and 10 cm wide along the other: from the thin axis a charge met every block of
    // the section at once and cut it, from the other only one row, so the same C4 cut the 26 cm pole from +x and not from +z
    const cases: Array<[string, () => DestructibleSpec, number, number, Charge, boolean]> = [
      ['gate pillar, C4', gate, 1, 0.15, C4, true],
      ['26 cm pole, C4', pole, 0.8, 0.135, C4, true],
      ['26 cm pole, M67', pole, 0.8, 0.135, M67, false],
      ['40 cm pillar, C4', pillar, 1, 0.25, C4, false],
    ]
    for (const [name, spec, y, off, charge, cuts] of cases) {
      const faces = ([[off, 0], [0, off], [-off, 0], [0, -off]] as const).map(([x, z]) => {
        const { volume, events } = blast(spec(), [x, y, z], charge)
        const sever = events.find((e): e is Extract<DestructionEvent, { type: 'sever' }> => e.type === 'sever' && e.part === 'pillar')
        const lean = events.find((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield' && e.part === 'pillar')
        return { volume, sever, toward: lean ? lean.toward[0] * Math.sign(x) + lean.toward[2] * Math.sign(z) : 0 }
      })
      for (const [i, f] of faces.entries()) {
        expect(Boolean(f.sever), `${name}, face ${i}: ${cuts ? 'cut' : 'not cut'}`).toBe(cuts)
        if (f.sever) {
          // the cut at the same height, and what stood over it leaning to the face the charge was on; the blocks either side of the cut break off at random (`breakRagged`)
          expect(Math.abs(f.sever.point[1] - faces[0]!.sever!.point[1]), `${name}, face ${i}: cut at the same height`).toBeLessThan(1e-6)
          expect(f.toward, `${name}, face ${i}: leans to the charge`).toBeGreaterThan(0.9)
        } else expect(Math.abs(f.volume - faces[0]!.volume), `${name}, face ${i}: the same concrete taken (${faces.map((g) => g.volume.toFixed(5)).join(', ')})`).toBeLessThan(1e-6)
      }
    }
  })

  it('the charge, not the arsenal energy, sets how much it crushes: at the same 200 kJ an RPG warhead (0.45 kg of TNT) takes more than a grenade (0.24 kg)', () => {
    // the reach of `blastUnits` was the cube root of the arsenal's joules: both took the same blocks
    // on the 26 cm pole: on the 40 cm pillar both take the four blocks nearest the charge and wear the ring of eight round them, which neither breaks out whole
    const rpg = blast(pole(), [0.135, 0.8, 0], PG7V).volume
    const grenade = blast(pole(), [0.135, 0.8, 0], M67).volume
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
