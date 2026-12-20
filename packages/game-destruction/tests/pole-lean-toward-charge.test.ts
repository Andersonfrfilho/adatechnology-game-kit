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
 * The way the top of the pole leans (level, world) once a charge of 1.5 kg of TNT (game-weapons `propane_p13`) goes off in contact at `at` (x, z from the axis), 0.8 m up:
 * 0.23 m/kg^(1/3) of 26 cm of concrete, a contact charge whose wave crushes the section through from any face (an M67 only crushes a crater in it, and 0.76 kg of C4
 * cuts it from the face its blocks are layered along but not from the other, `plastic-hinge.test.ts`).
 */
const leanFrom = (at: [number, number]): [number, number] => {
  const world = createDestruction({ seed: 3 })
  world.add(pole(), { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  world.explode([at[0], 0.8, at[1]], 200000, 14, 'test', { charge: { tnt: 1.5 } })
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
