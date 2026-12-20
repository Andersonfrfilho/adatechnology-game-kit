import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec } from '../src'

type Yield = Extract<DestructionEvent, { type: 'yield' }>

/** A concrete pole of stretches 0.7 m long, 26 cm across, with one cage (10 mm bars, 10 cm apart), its foot set in the ground (the one of `plastic-hinge.test.ts`). */
const pole = (): DestructibleSpec => {
  const side = 0.26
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

/**
 * The way the top of the pole leans (level, world) once a block of C4 (game-weapons `c4`: 345.6 kJ, 0.76 kg of TNT) goes off in contact at `at` (x, z from the axis),
 * 0.8 m up. An M67 (200 kJ, 0.24 kg) cuts it on no face: on 26 cm of C25 it spalls the far face only up to 0.24 m (UFC 3-340-02 §4-55, Eq. 4-178, `concreteSpall`),
 * and the crater on its own face leaves the section standing, alike on every face (`member-blast-local.test.ts`). An RPG warhead (0.45 kg) spalls it up to 0.30 m
 * and cuts it from each face, not from a corner, where its work is shared between the two slabs either side.
 */
const leanFrom = (at: [number, number]): [number, number] => {
  const world = createDestruction({ seed: 3 })
  world.add(pole(), { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  world.explode([at[0], 0.8, at[1]], 345600, 18, 'test', { charge: { tnt: 0.76 } })
  for (let t = 0; t < 2; t += 1 / 60) world.update(1 / 60)
  const yields = events.filter((e): e is Yield => e.type === 'yield')
  expect(yields.length, `a charge at ${at.join(', ')} cuts the pole`).toBeGreaterThan(0)
  return [yields[0]!.toward[0], yields[0]!.toward[2]]
}

describe('what stood above a cut by a charge leans toward the side the charge is on (round the axis, not along the one axis the section is least in)', () => {
  it('a charge on each of the four faces of a square pole: the top leans to that face', () => {
    const d = 0.135
    const [px, pz] = [leanFrom([d, 0]), leanFrom([0, d])]
    const [nx, nz] = [leanFrom([-d, 0]), leanFrom([0, -d])]
    expect(px[0], '+x face: leans +x').toBeGreaterThan(0.9)
    expect(nx[0], '-x face: leans -x').toBeLessThan(-0.9)
    expect(pz[1], '+z face: leans +z').toBeGreaterThan(0.9)
    expect(nz[1], '-z face: leans -z').toBeLessThan(-0.9)
  })

  it('a charge at the diagonal leans along the diagonal, both ways at once', () => {
    const d = 0.135 / Math.SQRT2
    const [x, z] = leanFrom([d, d])
    expect(x, 'x').toBeGreaterThan(0.5)
    expect(z, 'z').toBeGreaterThan(0.5)
  })
})
