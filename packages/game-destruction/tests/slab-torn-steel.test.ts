import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleSpec, Vec3 } from '../src'

/** A floor slab 3.2 x 3 m (with a steel fitting bolted under it `lampAt` metres off its middle), 13 cm of concrete in blocks over an 8 mm mesh every 15 cm, on two walls. */
const spec = (lampAt?: number): DestructibleSpec => ({
  parts: [
    { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [8, 0.5, 8] }, position: [0, -0.25, 0], anchored: true, hp: 1e12, structure: { role: 'foundation' } },
    { id: 'left', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, 3] }, position: [-1.5, 1.4, 0], structure: { role: 'wall' } },
    { id: 'right', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, 3] }, position: [1.5, 1.4, 0], structure: { role: 'wall' } },
    { id: 'slab', material: 'concrete', shape: { kind: 'box', size: [3.2, 0.13, 3] }, position: [0, 2.865, 0], structure: { role: 'slab' }, reinforcement: { material: 'steel', spacing: 0.15, diameter: 0.008 }, units: { size: [0.1, 0.1, 0.13], bond: 'stack', mortar: 'concrete' } },
    ...(lampAt === undefined ? [] : [{ id: 'lamp', material: 'steel', hp: 1e9, shape: { kind: 'box' as const, size: [0.25, 0.07, 0.25] as Vec3 }, position: [lampAt, 2.765, 0] as Vec3 }]),
  ],
  joints: [
    { a: 'left', b: 'ground', kind: 'mortar', bears: 'a_on_b' }, { a: 'right', b: 'ground', kind: 'mortar', bears: 'a_on_b' },
    { a: 'slab', b: 'left', kind: 'rebar', bears: 'a_on_b' }, { a: 'slab', b: 'right', kind: 'rebar', bears: 'a_on_b' },
    ...(lampAt === undefined ? [] : [{ id: 'lamp_on_slab', a: 'lamp', b: 'slab', kind: 'bolt' as const, bears: false, strength: 1e9 }]),
  ],
})

/** A charge of `tnt` kg `below` metres under the middle of the slab: its state and the bars the last `expose` shows. */
function blastUnder(tnt: number, energy: number, below: number, lampAt?: number) {
  const world = createDestruction({ seed: 1 })
  let bars: ReadonlyArray<readonly [Vec3, Vec3]> = []
  world.on('expose', (e) => { if (e.type === 'expose' && e.part === 'slab') bars = e.bars })
  const id = world.add(spec(lampAt))
  world.explode([0, below < 0 ? 2.93 - below : 2.8 - below, 0], energy, 15, undefined, { charge: { tnt } })
  for (let t = 0; t < 1; t += 0.1) world.update(0.1)
  const joint = world.state(id)?.joints.find((j) => j.id === 'lamp_on_slab')
  const lampHeld = joint?.open !== true
  return { slab: world.part(id, 'slab'), bars, lampHeld }
}

/** Whether a bar crosses the disc of `radius` round the slab's middle (world x, z: the slab stands at the origin). */
const crosses = ([a, b]: readonly [Vec3, Vec3], radius: number): boolean => {
  const n = 20
  for (let k = 0; k <= n; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[2] + ((b[2] - a[2]) * k) / n
    if (Math.hypot(x, z) < radius) return true
  }
  return false
}

describe('the steel of a slab under a charge', () => {
  it('a C4 charge at contact tears the mesh out of the hole: no bar is left across its middle', () => {
    const { slab, bars } = blastUnder(0.76, 345_600, 0.03)
    expect(slab?.opening).toBeDefined()
    expect(slab?.torn).toBeDefined()
    expect(slab!.torn!.radius).toBeGreaterThan(0.6 * slab!.opening!.radius)
    expect(slab!.torn!.side).toBe(1)
    expect(bars.length).toBeGreaterThan(0)
    expect(bars.filter((bar) => crosses(bar, 0.5 * slab!.torn!.radius))).toEqual([])
  })

  it('the same charge 30 cm off opens as much concrete but tears less steel: the bars outside its torn middle stand across the hole', () => {
    const near = blastUnder(0.76, 345_600, 0.03).slab!
    const { slab, bars } = blastUnder(0.76, 345_600, 0.3)
    expect(slab?.opening?.radius).toBeCloseTo(near.opening!.radius, 6)
    expect(slab?.torn).toBeDefined()
    expect(slab!.torn!.radius).toBeLessThan(0.5 * near.torn!.radius)
    // inside the opening, past the torn disc, bars still run
    expect(bars.some((bar) => crosses(bar, slab!.opening!.radius) && !crosses(bar, slab!.torn!.radius))).toBe(true)
  })

  it('a fitting bolted under the slab, out of the blast\'s reach to break, falls when the steel over it is torn and hangs on by the mesh when it is not', () => {
    const torn = blastUnder(0.76, 345_600, 0.03, 0.3)
    expect(torn.slab!.torn!.radius).toBeGreaterThan(0.3)
    expect(torn.lampHeld).toBe(false)
    const held = blastUnder(0.76, 345_600, 0.3, 0.3)
    expect(held.slab!.opening!.radius).toBeGreaterThan(0.3)
    expect(held.slab!.torn!.radius).toBeLessThan(0.3)
    expect(held.lampHeld).toBe(true)
  })
})

/** A slab of any plan size, thickness and mesh spacing on two walls, with a fitting under its middle; the charge `below` metres under the slab, `tnt` kg. */
function blastSlab(size: readonly [number, number, number], spacing: number, tnt: number, below: number) {
  const [w, t, d] = size
  const world = createDestruction({ seed: 1 })
  let bars: ReadonlyArray<readonly [Vec3, Vec3]> = []
  world.on('expose', (e) => { if (e.type === 'expose' && e.part === 'slab') bars = e.bars })
  const top = 2.8 + t
  const id = world.add({
    parts: [
      { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [w + 4, 0.5, d + 4] }, position: [0, -0.25, 0], anchored: true, hp: 1e12, structure: { role: 'foundation' } },
      { id: 'left', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, d] }, position: [-w / 2, 1.4, 0], structure: { role: 'wall' } },
      { id: 'right', material: 'brick', shape: { kind: 'box', size: [0.15, 2.8, d] }, position: [w / 2, 1.4, 0], structure: { role: 'wall' } },
      { id: 'slab', material: 'concrete', shape: { kind: 'box', size }, position: [0, top - t / 2, 0], structure: { role: 'slab' }, reinforcement: { material: 'steel', spacing, diameter: 0.008 }, units: { size: [0.1, 0.1, t], bond: 'stack', mortar: 'concrete' } },
      { id: 'lamp', material: 'steel', hp: 1e9, shape: { kind: 'box', size: [0.25, 0.07, 0.25] }, position: [0, top - t - 0.035, 0] },
    ],
    joints: [
      { a: 'left', b: 'ground', kind: 'mortar', bears: 'a_on_b' }, { a: 'right', b: 'ground', kind: 'mortar', bears: 'a_on_b' },
      { a: 'slab', b: 'left', kind: 'rebar', bears: 'a_on_b' }, { a: 'slab', b: 'right', kind: 'rebar', bears: 'a_on_b' },
      { id: 'lamp_on_slab', a: 'lamp', b: 'slab', kind: 'bolt', bears: false, strength: 1e9 },
    ],
  })
  world.explode([0, top - t - below, 0], tnt * 4.5e5, 15, undefined, { charge: { tnt } })
  for (let time = 0; time < 1; time += 0.1) world.update(0.1)
  return { slab: world.part(id, 'slab'), bars, lampOpen: world.state(id)?.joints.find((j) => j.id === 'lamp_on_slab')?.open === true }
}

describe('the torn steel of a slab, for every size of slab, mesh and charge', () => {
  const sizes: ReadonlyArray<readonly [number, number, number]> = [[1.2, 0.08, 1.2], [3.2, 0.13, 3], [6, 0.2, 5], [9, 0.3, 8], [4, 0.05, 2]]
  const spacings = [0.1, 0.15, 0.25]
  const charges: ReadonlyArray<readonly [number, number]> = [[0.05, 0.03], [0.76, 0.03], [0.76, 0.3], [0.76, 1.5], [5, 0.03], [5, 4], [0.001, 0.03]]

  it.each(sizes.flatMap((size) => spacings.map((spacing) => [size, spacing] as const)))('slab %j, mesh every %d m: the torn disc stays inside the opening, no bar is NaN, and the bars inside the torn disc are gone', (size, spacing) => {
    for (const [tnt, below] of charges) {
      const { slab, bars, lampOpen } = blastSlab(size, spacing, tnt, below)
      for (const [a, b] of bars) for (const c of [...a, ...b]) expect(Number.isFinite(c)).toBe(true)
      // a C4 charge at contact tears every size of slab (a very close one may take the slab whole, a far one leaves the steel standing)
      if (tnt === 0.76 && below === 0.03) expect(slab?.torn).toBeDefined()
      if (!slab?.torn) continue
      expect(slab.opening).toBeDefined()
      expect(Number.isFinite(slab.torn.radius)).toBe(true)
      expect(slab.torn.radius).toBeGreaterThan(0)
      expect(slab.torn.radius).toBeLessThanOrEqual(slab.opening!.radius + 1e-9)
      expect([1, -1]).toContain(slab.torn.side)
      // the bars through the middle of the torn disc are gone (only curled stubs, which leave the plane, may stand there)
      expect(bars.filter(([a, b]) => a[1] === b[1] && crosses([a, b], 0.5 * slab.torn!.radius))).toEqual([])
      // a fitting hung at the slab's middle, over the torn disc, is released with it
      if (slab.torn.radius > 0.25) expect(lampOpen).toBe(true)
    }
  })

  it('an unreinforced slab has no steel to tear: no `torn` after the same blast', () => {
    const world = createDestruction({ seed: 1 })
    const id = world.add({
      parts: [
        { id: 'ground', material: 'concrete', shape: { kind: 'box', size: [8, 0.5, 8] }, position: [0, -0.25, 0], anchored: true, hp: 1e12, structure: { role: 'foundation' } },
        { id: 'slab', material: 'concrete', shape: { kind: 'box', size: [3.2, 0.13, 3] }, position: [0, 2.865, 0], structure: { role: 'slab' } },
        { id: 'lamp', material: 'steel', hp: 1e9, shape: { kind: 'box', size: [0.25, 0.07, 0.25] }, position: [0, 2.765, 0] },
      ],
      joints: [{ id: 'lamp_on_slab', a: 'lamp', b: 'slab', kind: 'bolt', bears: false, strength: 1e9 }],
    })
    world.explode([0, 2.77, 0], 345_600, 15, undefined, { charge: { tnt: 0.76 } })
    for (let t = 0; t < 1; t += 0.1) world.update(0.1)
    expect(world.part(id, 'slab')?.torn).toBeUndefined()
  })
})
