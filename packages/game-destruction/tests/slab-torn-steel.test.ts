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
