import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec } from '../src'

/** The cage of a small concrete pole: 10 mm bars, 10 cm apart, and the concrete coming off in blocks of one bay. */
const caged = (part: PartSpec): PartSpec => ({
  ...part,
  reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 },
  units: { size: [0.1, 0.1, 0.26], bond: 'stack', mortar: 'concrete' },
  structure: { role: 'column' },
})

/** A service pole as the furniture room gives it: a concrete foot set in the ground, the shaft cast on it (the bars hold them), a wooden cross arm bolted on top. */
const pole = (): DestructibleSpec => ({
  name: 'service_entrance',
  fixed: true,
  parts: [
    caged({ id: 'foot', material: 'concrete', shape: { kind: 'box', size: [0.3, 0.25, 0.3] }, position: [0, 0.125, 0], mass: 40, anchored: true }),
    caged({ id: 'shaft', material: 'concrete', shape: { kind: 'box', size: [0.26, 3.4, 0.26] }, position: [0, 1.95, 0], mass: 180 }),
    caged({ id: 'top', material: 'concrete', shape: { kind: 'box', size: [0.22, 2.8, 0.22] }, position: [0, 5.05, 0], mass: 90 }),
    { id: 'arm', material: 'wood_soft', shape: { kind: 'box', size: [0.56, 0.09, 0.09] }, position: [0, 6.2, 0], mass: 6 },
  ],
  joints: [
    { a: 'foot', b: 'shaft', kind: 'rebar' },
    { a: 'shaft', b: 'top', kind: 'rebar' },
    { a: 'top', b: 'arm', kind: 'bolt' },
  ],
})

const setup = () => {
  const world = createDestruction({ seed: 3 })
  world.add(pole(), { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  // a 7.62 x 39 round: about 2 kJ at the muzzle
  const rifle = (y: number) => world.shoot([0.03, y, 6], [0, 0, -1], 2000, 7.62, 'test')
  const settle = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) world.update(1 / 60)
  }
  return { world, events, rifle, settle }
}

describe('a concrete pole set in the ground', () => {
  it('stands as laid: its foot holds it to the world and nothing breaks under its own weight', () => {
    const { world, events, settle } = setup()
    settle(5)
    expect(world.anchoredParts('pole')).toEqual(['foot'])
    expect(world.fixedInPlace('pole')).toBe(true)
    expect(events.filter((e) => e.type === 'detach' || e.type === 'collapse')).toEqual([])
    expect(world.state('pole')!.groups).toHaveLength(1)
  })

  it('rifle rounds chip the concrete where they land and the bars show there; the pole still stands', () => {
    const { world, events, rifle, settle } = setup()
    // until the bars show: more rounds on the same place take the rest of the band out and cut the pole there (below)
    for (let i = 0; i < 12 && !events.some((e) => e.type === 'expose'); i++) {
      rifle(1.5)
      settle(0.1)
    }
    const chips = events.filter((e): e is Extract<DestructionEvent, { type: 'chip' }> => e.type === 'chip' && e.part === 'shaft')
    expect(chips.length).toBeGreaterThan(0)
    // where the concrete came off, it came off near the hits, not all over the shaft
    for (const chip of chips) expect(Math.abs(chip.center[1] - 1.5)).toBeLessThan(0.4)
    expect(events.some((e) => e.type === 'expose' && e.part === 'shaft')).toBe(true)
    expect(events.filter((e) => e.type === 'collapse')).toEqual([])
    expect(world.anchoredParts('pole')).toEqual(['foot'])
  })

  it('a foot that is lost no longer holds it: what was set in the ground is not anchored any more', () => {
    const world = createDestruction({ seed: 3 })
    world.add({ parts: [
      { id: 'post', material: 'wood_soft', shape: { kind: 'box', size: [0.08, 1.2, 0.08] }, position: [0, 0.6, 0], anchored: true },
      { id: 'sign', material: 'wood_soft', shape: { kind: 'box', size: [0.5, 0.3, 0.02] }, position: [0, 1.35, 0] },
    ], joints: [{ a: 'post', b: 'sign', kind: 'nail' }] }, { id: 'sign_post' })
    expect(world.anchoredParts('sign_post')).toEqual(['post'])
    // anchored but not said to be fixed where it is laid: a host may still let what is left of it go
    expect(world.fixedInPlace('sign_post')).toBe(false)
    for (let i = 0; i < 60 && world.part('sign_post', 'post')!.status !== 'broken'; i++) world.hitPart('sign_post', 'post', { type: 'blunt', point: [0, 0.6, 0.04], direction: [0, 0, -1], energy: 4000, radius: 0.1, source: 'test' })
    expect(world.part('sign_post', 'post')!.status).toBe('broken')
    expect(world.anchoredParts('sign_post')).toEqual([])
    expect(world.anchoredParts('nothing')).toEqual([])
    expect(world.fixedInPlace('nothing')).toBe(false)
  })
})

/** Metres of one stretch of the shaft: a member is at least twice as long as its side (NBR 6118 22.4), so each stretch is a column with its own bands. */
const STRETCH = 0.7

/** The pole as the furniture room lays it: a foot set in the ground and the shaft in stretches of one cast, the bars running through them all; a cross arm bolted on top. */
const stretchedPole = (): DestructibleSpec => {
  const parts: PartSpec[] = [caged({ id: 'foot', material: 'concrete', shape: { kind: 'box', size: [0.32, 0.3, 0.32] }, position: [0, 0.15, 0], mass: 18, anchored: true })]
  const joints: JointSpec[] = []
  let below = 'foot'
  for (let i = 0; i < 8; i++) {
    const id = `shaft_${i}`
    parts.push(caged({ id, material: 'concrete', shape: { kind: 'box', size: [0.26, STRETCH, 0.26] }, position: [0, 0.3 + STRETCH * (i + 0.5), 0], mass: 26 }))
    joints.push({ a: below, b: id, kind: 'rebar' })
    below = id
  }
  parts.push({ id: 'arm', material: 'wood_soft', shape: { kind: 'box', size: [0.56, 0.09, 0.09] }, position: [0, 6, 0], mass: 6 })
  joints.push({ a: below, b: 'arm', kind: 'bolt' })
  return { name: 'service_entrance', fixed: true, parts, joints }
}

describe('a concrete pole cut through at its foot', () => {
  it('rifle rounds on one place break the concrete out down to the bars, and when the blocks took the whole section what stands above the cut comes down whole', () => {
    const world = createDestruction({ seed: 3 })
    world.add(stretchedPole(), { id: 'pole' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    let holes = 0
    for (let i = 0; i < 1000; i++) {
      world.shoot([0.04 * ((i % 5) - 2), 1.0 + 0.01 * (i % 3), 6], [0, 0, -1], 2000, 7.62, 'test')
      for (let t = 0; t < 0.05; t += 1 / 60) world.update(1 / 60)
      holes = events.filter((e) => e.type === 'hole').length
      if (events.some((e) => e.type === 'collapse')) break
    }
    // the craters break the cover out where they land and wear the band behind it; once they took the section the band is cut. Only the cover spalls: the
    // concrete behind it, held by the bars, goes as the craters take it. Each round takes its crater (two calibres deep, 3.4 across) and the tunnel of its
    // calibre (about 15 cm³ for this one, 111 mm into the concrete): 90% of a 10 cm band of the 26 cm section is some 400 of them, a little fewer with the cover
    expect(holes).toBeGreaterThan(250)
    expect(holes).toBeLessThan(420)
    const collapse = events.find((e): e is Extract<DestructionEvent, { type: 'collapse' }> => e.type === 'collapse')
    expect(collapse, 'the pole comes down').toBeDefined()
    // with the piece of the cut stretch above the cut (`sever`): the pole comes down from the height of the rounds, not from the seam above them
    expect(collapse!.parts).toEqual(['shaft_2', 'shaft_3', 'shaft_4', 'shaft_5', 'shaft_6', 'shaft_7', 'arm', 'shaft_1.cut1'])
    expect(events.some((e) => e.type === 'expose' && e.part === 'shaft_1'), 'the bars show at the cut').toBe(true)
    const groups = world.state('pole')!.groups
    expect(groups).toHaveLength(2)
    expect(groups[0]).toEqual(['foot', 'shaft_0', 'shaft_1'])
    expect(world.fixedInPlace('pole'), 'the stub stays set in the ground').toBe(true)
  })
})

