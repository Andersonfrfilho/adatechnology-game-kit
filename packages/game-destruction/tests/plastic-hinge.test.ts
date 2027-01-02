import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec } from '../src'

type Yield = Extract<DestructionEvent, { type: 'yield' }>
const yields = (events: readonly DestructionEvent[]): Yield[] => events.filter((e): e is Yield => e.type === 'yield')
const settle = (world: ReturnType<typeof createDestruction>, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) world.update(1 / 60)
}

/** A concrete pole of stretches 0.7 m long and `side` across (default 26 cm) cast with one cage (10 mm bars, 10 cm apart), its foot set in the ground. */
const pole = (side = 0.26): DestructibleSpec => {
  const cage = { reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.1, 0.1, side] as [number, number, number], bond: 'stack' as const, mortar: 'concrete' }, structure: { role: 'column' as const } }
  const parts: PartSpec[] = [{ id: 'foot', material: 'concrete', shape: { kind: 'box', size: [0.32, 0.3, 0.32] }, position: [0, 0.15, 0], mass: 18, anchored: true, ...cage }]
  const joints: JointSpec[] = []
  let below = 'foot'
  for (let i = 0; i < 8; i++) {
    const id = `shaft_${i}`
    parts.push({ id, material: 'concrete', shape: { kind: 'box', size: [side, 0.7, side] }, position: [0, 0.3 + 0.7 * (i + 0.5), 0], mass: 26, ...cage })
    joints.push({ a: below, b: id, kind: 'rebar' })
    below = id
  }
  return { name: 'pole', fixed: true, parts, joints }
}

/** A galvanised pipe (4.2 cm, 2.6 mm wall) in stretches welded to each other, the lowest set in the ground. */
const mast = (): DestructibleSpec => {
  const parts: PartSpec[] = []
  const joints: JointSpec[] = []
  for (let i = 0; i < 30; i++) {
    parts.push({ id: `pipe_${i}`, material: 'steel', shape: { kind: 'box', size: [0.042, 0.105, 0.042] }, position: [0, 0.105 * (i + 0.5), 0], fill: 0.24, thickness: 0.0026, mass: 0.27, ...(i === 0 ? { anchored: true } : {}) })
    if (i > 0) joints.push({ a: `pipe_${i - 1}`, b: `pipe_${i}`, kind: 'weld' })
  }
  return { name: 'mast', fixed: true, parts, joints }
}

describe('the steel left across a cut holds what stood above it as a plastic hinge', () => {
  it('a pole cut by rifle rounds at 1 m: the hinge is at the height of the rounds and holds what the bars hold; rounds through the cut cut the bars one by one until nothing holds', () => {
    const world = createDestruction({ seed: 3 })
    world.add(pole(), { id: 'pole' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    // a rifle round digs its crater two calibres deep and its tunnel past it: the 26 cm section is cut after some 350 of them
    for (let i = 0; i < 600 && yields(events).length === 0; i++) {
      world.shoot([0.04 * ((i % 5) - 2), 1.0 + 0.01 * (i % 3), 6], [0, 0, -1], 2000, 7.62, 'test')
      settle(world, 0.05)
    }
    const first = yields(events)[0]!
    expect(first, 'the cut leaves a hinge').toBeDefined()
    expect(Math.abs(first.point[1] - 1.0), 'at the height the rounds cut, not at a seam of the stretches').toBeLessThan(0.1)
    // the cage's 8 bars (3 a face, 10 mm of CA-50, 500 MPa: NBR 7480): the 3 of the near face pressed and the 3 of the far face pulled, each 10 cm off the axis, the 2
    // on the axis carrying the weight and turning nothing: 6 × 39.3 kN × 0.1 m, about 23.6 kN·m (`barsMoment`)
    expect(first.moment).toBeGreaterThan(20000)
    expect(first.moment).toBeLessThan(30000)
    // the hinge is on the far row of bars: what stood above leans back toward where the rounds came from
    expect(first.toward[2]).toBeGreaterThan(0.9)
    expect(first.point[2]).toBeLessThan(-0.05)
    // more rounds through the gap meet the bars
    for (let i = 0; i < 60 && yields(events).at(-1)!.moment > 0; i++) {
      world.shoot([-0.1 + 0.1 * (i % 3), 1.0, 6], [0, 0, -1], 2000, 7.62, 'test')
      settle(world, 0.05)
    }
    const moments = yields(events).map((e) => e.moment)
    expect(moments.at(-1), 'every bar cut through').toBe(0)
    for (let i = 1; i < moments.length; i++) expect(moments[i]!).toBeLessThanOrEqual(moments[i - 1]!)
    expect(events.some((e) => e.type === 'debris' && e.kind === 'sparks'), 'a bar cut through throws sparks').toBe(true)
  })

  it('a pole standing anywhere in the world: rounds through its cut band cut the bars as at the origin (the face a round enters lies on the side of the cells that came out)', () => {
    // the room's padrão: 26.8 cm across, its last cell 6.8 cm deep, whose side is the face (at z = 5 m that face fell outside the cell by rounding)
    for (const at of [[0, 0, 5], [0, 0, -12.3], [3.7, 0, 27.9]] as const) {
      const world = createDestruction({ seed: 3 })
      world.add(pole(0.268), { id: 'pole', position: [at[0], at[1], at[2]] })
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      // from the street side (-z) toward the pole, as the room fires at a post with its meter box behind it
      for (let i = 0; i < 600 && yields(events).length === 0; i++) {
        world.shoot([at[0] + 0.004 * ((i % 3) - 1), 1.95 + 0.006 * (i % 4), at[2] - 3], [0, 0, 1], 2000, 7.62, 'test')
        settle(world, 0.05)
      }
      const cut = yields(events)[0]
      expect(cut, `cut at ${at.join(', ')}`).toBeDefined()
      for (let i = 0; i < 60 && yields(events).at(-1)!.moment > 0; i++) {
        world.shoot([at[0] - 0.1 + 0.1 * (i % 3), cut!.point[1], at[2] - 3], [0, 0, 1], 2000, 7.62, 'test')
        settle(world, 0.05)
      }
      expect(yields(events).at(-1)!.moment, `every bar cut through at ${at.join(', ')}`).toBe(0)
    }
  })

  it('a pipe holed at 30 % of its height: past half its section it yields there, each hole after that leaves it less, holed all round nothing holds', () => {
    const world = createDestruction({ seed: 2 })
    world.add(mast(), { id: 'mast' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    const height = 30 * 0.105 * 0.3
    for (let i = 0; i < 60 && yields(events).at(-1)?.moment !== 0; i++) {
      world.shoot([0.006 * ((i % 3) - 1), height + 0.01 * (i % 4), 5], [0, 0, -1], 2000, 7.62, 'test')
      settle(world, 0.05)
    }
    const all = yields(events)
    expect(all.length).toBeGreaterThan(1)
    expect(Math.abs(all[0]!.point[1] - height)).toBeLessThan(0.06)
    expect(all[0]!.moment, 'what is left of a 1¼" pipe at half its section').toBeLessThan(400)
    expect(all.at(-1)!.moment).toBe(0)
    for (let i = 1; i < all.length; i++) expect(all[i]!.moment).toBeLessThanOrEqual(all[i - 1]!.moment)
    expect(world.state('mast')!.joints.find((j) => j.id === all[0]!.joint)!.yields).toBeDefined()
  })

  it('a charge at the foot crushes the face toward it by the work its wave does there: a grenade in contact chips it, a block of C4 in contact cuts it where it went off and the bars hold the rest as a hinge; half a metre off neither breaks it', () => {
    const blast = (distance: number, energy: number, tnt?: number) => {
      const world = createDestruction({ seed: 3 })
      world.add(pole(), { id: 'pole' })
      const events: DestructionEvent[] = []
      world.on('*', (e) => events.push(e))
      world.explode([distance, 0.8, 0], energy, 15, 'test', tnt === undefined ? undefined : { charge: { tnt } })
      settle(world, 2)
      const chips = world.state('pole')!.parts.flatMap((p) => p.chipped ?? [])
      return { yields: yields(events), chips }
    }
    // an M67 (0.18 kg of Composition B, 0.24 kg of TNT) on a 26 cm pole: the work of its wave on the face (`WaveWork.shock`) crushes a crater by Kick's law, and on
    // 26 cm of C25 its far face does not spall (UFC 3-340-02 §4-55, Eq. 4-178: up to 0.24 m, `concreteSpall`): it does not cut it
    const grenade = blast(0.135, 200000)
    expect(grenade.yields, 'a grenade in contact: chips only').toEqual([])
    expect(grenade.chips.length, 'it crushes the face it went off on').toBeGreaterThan(0)
    expect(blast(0.5, 200000).chips, 'half a metre off: nothing comes out').toEqual([])
    expect(blast(2, 200000).chips).toEqual([])
    // 0.76 kg of C4 in contact spalls the far face of up to 0.35 m (Eq. 4-178): the crater on the near face and the scab on the far one take the section where it went off
    const near = blast(0.135, 345600, 0.76).yields
    expect(near.length, 'C4 in contact cuts it').toBeGreaterThan(0)
    for (const y of near) expect(Math.abs(y.point[1] - 0.8), 'at the height of the charge').toBeLessThan(0.3)
    // the blast bares the bars a band or two up and down from the charge: pressed, they buckle over that length (`barsMoment`), and still hold the 200 kg above upright
    expect(near[0]!.moment, 'the bars still hold it: it does not drop off them').toBeGreaterThan(3000)
    expect(blast(0.5, 345600, 0.76).yields, 'C4 half a metre off: no cut').toEqual([])
  })
})
