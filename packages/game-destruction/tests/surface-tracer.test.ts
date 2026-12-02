import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructionEvent, PartSurfaceQuery } from '../src'

/** A round post of 11 cm radius drawn by the host; the world knows it as a box 26 cm on a side (as a drawing a little smaller than its box: a coat, a taper). */
const RADIUS = 0.11
const post = () => {
  const world = createDestruction({ seed: 1 })
  world.add({ parts: [{ id: 'post', material: 'concrete', shape: { kind: 'box', size: [0.26, 2, 0.26] }, position: [0, 1, 0], anchored: true }] }, { id: 'pole' })
  const asked: PartSurfaceQuery[] = []
  // the drawn cylinder along the ray (a ray along -z at height y, offset x): it meets the round face where the box face is in front of it, or misses it past the radius
  world.setSurfaceTracer((query) => {
    asked.push(query)
    const x = query.origin[0]
    if (Math.abs(x) >= RADIUS) return null
    const z = Math.sqrt(RADIUS * RADIUS - x * x)
    return { distance: query.origin[2] - z, normal: [x / RADIUS, 0, z / RADIUS] }
  })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  return { world, asked, events }
}

describe('a round meets the surface the host drew, not the shape around it', () => {
  it('a shot beside the middle of a round post lands on its round face, with the face normal', () => {
    const { world, asked, events } = post()
    const x = 0.1
    world.shoot([x, 1, 5], [0, 0, -1], 2000, 7.62, 'test')
    expect(asked.length).toBeGreaterThan(0)
    expect(asked[0]!.near).toBeLessThanOrEqual(5 - RADIUS)
    const hole = events.find((e): e is Extract<DestructionEvent, { type: 'hole' }> => e.type === 'hole')!
    expect(hole, 'the shot made a hole').toBeDefined()
    const onFace = Math.hypot(hole.worldPoint[0], hole.worldPoint[2])
    expect(onFace, 'the hole is on the round face, not 5 cm in front of it on the box').toBeCloseTo(RADIUS, 3)
  })

  it('a shot through the box past the drawn post goes on: it hits nothing and leaves no hole', () => {
    const { world, events } = post()
    world.shoot([0.12, 1, 5], [0, 0, -1], 2000, 7.62, 'test')
    expect(events.filter((e) => e.type === 'hole' || e.type === 'damage')).toEqual([])
  })

  it('aim and reach (`raycast`) keep the shape: the tracer is for rounds only', () => {
    const { world, asked } = post()
    expect(world.raycast([0.12, 1.5, 5], [0, 0, -1])?.object, 'the box is what a hand or a sight line meets').toBe('pole')
    expect(asked).toEqual([])
  })

  it('without a tracer the shape is the surface, as before', () => {
    const world = createDestruction({ seed: 1 })
    world.add({ parts: [{ id: 'post', material: 'concrete', shape: { kind: 'box', size: [0.26, 2, 0.26] }, position: [0, 1, 0], anchored: true }] }, { id: 'pole' })
    const holeAt = (): number => {
      const events: DestructionEvent[] = []
      const off = world.on('*', (e) => events.push(e))
      world.shoot([0.1, 1, 5], [0, 0, -1], 300, 7.62, 'test')
      off()
      return events.find((e): e is Extract<DestructionEvent, { type: 'hole' }> => e.type === 'hole')!.worldPoint[2]
    }
    expect(holeAt()).toBeCloseTo(0.13, 5)
    world.setSurfaceTracer(() => undefined)
    expect(holeAt(), 'a part the host does not draw keeps its shape').toBeCloseTo(0.13, 5)
  })
})
