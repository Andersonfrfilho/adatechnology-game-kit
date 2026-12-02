import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec } from '../src'

/** A galvanised mast as the furniture room lays it: a 4.2 cm pipe, 2.6 mm wall, in stretches of one pipe welded to each other, the lowest set in the ground. */
const mast = (): DestructibleSpec => {
  const parts: PartSpec[] = []
  const joints: JointSpec[] = []
  const stretch = 0.105
  for (let i = 0; i < 30; i++) {
    parts.push({ id: `pipe_${i}`, material: 'steel', shape: { kind: 'box', size: [0.042, stretch, 0.042] }, position: [0, stretch * (i + 0.5), 0], fill: 0.24, thickness: 0.0026, mass: 0.27, ...(i === 0 ? { anchored: true } : {}) })
    if (i > 0) joints.push({ a: `pipe_${i - 1}`, b: `pipe_${i}`, kind: 'weld' })
  }
  return { name: 'service_mast', fixed: true, parts, joints }
}

describe('a thin steel pipe shot through in one place', () => {
  it('each round dents it and holes it through; when the holes took half the section of a stretch it yields there and what stands above lets go of it whole, leaning on the steel left', () => {
    const world = createDestruction({ seed: 2 })
    world.add(mast(), { id: 'mast' })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    let rounds = 0
    while (rounds < 20 && !events.some((e) => e.type === 'detach')) {
      world.shoot([0.006 * ((rounds % 3) - 1), 1.6 + 0.01 * (rounds % 4), 5], [0, 0, -1], 2000, 7.62, 'test')
      for (let t = 0; t < 0.05; t += 1 / 60) world.update(1 / 60)
      rounds++
    }
    expect(events.some((e) => e.type === 'dent'), 'the pipe is dented where it is hit').toBe(true)
    expect(events.filter((e) => e.type === 'hole' && e.hole.through).length).toBeGreaterThan(0)
    expect(rounds, 'a handful of rounds in the same stretch, not one').toBeGreaterThan(2)
    const cut = Math.floor(1.6 / 0.105)
    expect(world.part('mast', `pipe_${cut}`)!.status, 'the holed stretch stays, bent: it is the steel the rest leans on').not.toBe('broken')
    expect(events.some((e) => e.type === 'yield' && e.part === `pipe_${cut}`), 'it yields there').toBe(true)
    // one piece below, set in the ground with the holed stretch; one piece above, the whole rest of the mast: it comes down whole, not stretch by stretch
    expect(world.state('mast')!.groups).toEqual([
      Array.from({ length: cut + 1 }, (_, i) => `pipe_${i}`),
      Array.from({ length: 30 - cut - 1 }, (_, i) => `pipe_${cut + 1 + i}`),
    ])
    expect(world.fixedInPlace('mast')).toBe(true)
  })

  it('a plate of the same steel (a panel) takes the same holes and never gives way for them', () => {
    const world = createDestruction({ seed: 2 })
    world.add({ parts: [{ id: 'panel', material: 'steel', shape: { kind: 'box', size: [0.6, 1, 0.0026] }, position: [0, 0.5, 0], thickness: 0.0026, mass: 12, anchored: true }] }, { id: 'p' })
    for (let i = 0; i < 20; i++) world.shoot([0.006 * ((i % 3) - 1), 0.6, 5], [0, 0, -1], 2000, 7.62, 'test')
    expect(world.part('p', 'panel')!.status).not.toBe('broken')
  })
})
