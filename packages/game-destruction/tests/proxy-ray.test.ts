import { describe, expect, it } from 'vitest'

import { createDestruction } from '../src'
import type { DestructibleImpl, DestructibleSpec, DestructionEvent, ObjectState, Vec3 } from '../src'
import type { ProxyBox } from '@adatechnology/game-contracts'

/** A body like a car: one part, a surface that counts what it is asked, and a proxy of two boxes (body and cabin) turned within it. */
function car(proxy: readonly ProxyBox[]): { impl: DestructibleImpl; surface: { rays: number } } {
  const spec: DestructibleSpec = { name: 'car', parts: [{ id: 'shell', material: 'steel', shape: { kind: 'box', size: [4.4, 1.6, 2] }, position: [0, 0.8, 0] }] }
  const surface = { rays: 0 }
  const impl: DestructibleImpl = {
    id: 'car',
    describe: () => spec,
    hit: () => [] as DestructionEvent[],
    state: (): ObjectState => ({ id: 'car', position: [0, 0, 0], rotation: [0, 0, 0, 1], groups: [['shell']], destroyed: false, joints: [], parts: [] }),
    surfaceRay: (ray) => (surface.rays++, { part: 'shell', point: [...ray.origin], normal: [0, 1, 0], distance: 0.5, pathLen: 0.01 }),
    proxy: () => proxy,
  }
  return { impl, surface }
}

const quarterAboutY = (angle: number): [number, number, number, number] => [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)]

const PROXY: readonly ProxyBox[] = [
  { center: [0, 0.6, 0], half: [2.2, 0.4, 0.95], rotation: [0, 0, 0, 1] },
  { center: [-0.3, 1.3, 0], half: [1.1, 0.3, 0.8], rotation: quarterAboutY(0.2) },
]

/** The first entry of the ray into the boxes, worked out on its own: each box's axes from its quaternion as a rotation matrix, the slabs from the corners. */
function expected(boxes: readonly ProxyBox[], place: { position: Vec3; rotation: [number, number, number, number] }, origin: Vec3, direction: Vec3, far: number): { t: number; normal: Vec3 } | null {
  const matrixOf = ([x, y, z, w]: readonly number[]): number[][] => [
    [1 - 2 * (y! * y! + z! * z!), 2 * (x! * y! - z! * w!), 2 * (x! * z! + y! * w!)],
    [2 * (x! * y! + z! * w!), 1 - 2 * (x! * x! + z! * z!), 2 * (y! * z! - x! * w!)],
    [2 * (x! * z! - y! * w!), 2 * (y! * z! + x! * w!), 1 - 2 * (x! * x! + y! * y!)],
  ]
  const apply = (m: number[][], v: readonly number[]): Vec3 => [0, 1, 2].map((r) => m[r]![0]! * v[0]! + m[r]![1]! * v[1]! + m[r]![2]! * v[2]!) as Vec3
  const body = matrixOf(place.rotation)
  let best: { t: number; normal: Vec3 } | null = null
  for (const box of boxes) {
    const own = matrixOf(box.rotation)
    const axes = [0, 1, 2].map((k) => apply(body, apply(own, [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0])))
    const centre = apply(body, box.center).map((value, k) => value + place.position[k]!) as Vec3
    const rel = origin.map((value, k) => value - centre[k]!)
    const along = axes.map((axis) => axis[0]! * rel[0]! + axis[1]! * rel[1]! + axis[2]! * rel[2]!)
    const speed = axes.map((axis) => axis[0]! * direction[0] + axis[1]! * direction[1] + axis[2]! * direction[2])
    if (along.every((value, k) => Math.abs(value) < box.half[k]!)) return null
    let enter = -Infinity
    let leave = Infinity
    let normal: Vec3 = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      if (Math.abs(speed[k]!) < 1e-12) {
        if (Math.abs(along[k]!) > box.half[k]!) enter = Infinity
        continue
      }
      const a = (-box.half[k]! - along[k]!) / speed[k]!
      const b = (box.half[k]! - along[k]!) / speed[k]!
      if (Math.min(a, b) > enter) {
        enter = Math.min(a, b)
        normal = axes[k]!.map((value) => value * (speed[k]! > 0 ? -1 : 1)) as Vec3
      }
      leave = Math.min(leave, Math.max(a, b))
    }
    if (enter <= leave && enter >= 0 && enter <= far && (!best || enter < best.t)) best = { t: enter, normal }
  }
  return best
}

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

describe('a hosted body met by its proxy (`RaycastOptions.bodies`)', () => {
  const place = { position: [3, 0, -2] as Vec3, rotation: quarterAboutY(0.7) }

  it('answers as the boxes of the proxy, turned and placed with the body, for rays all round it; never asking its surface', () => {
    const { impl, surface } = car(PROXY)
    const world = createDestruction()
    world.register(impl, place)
    const next = rng(5)
    let met = 0
    for (let i = 0; i < 4000; i++) {
      const origin: Vec3 = [place.position[0] - 4 + next() * 8, -0.5 + next() * 3, place.position[2] - 4 + next() * 8]
      const towards: Vec3 = [place.position[0] - 2 + next() * 4, next() * 2, place.position[2] - 2 + next() * 4]
      const length = Math.hypot(towards[0] - origin[0], towards[1] - origin[1], towards[2] - origin[2])
      const direction = towards.map((value, k) => (value - origin[k]!) / length) as Vec3
      const far = next() * 6
      const want = expected(PROXY, place, origin, direction, far)
      const got = world.raycast(origin, direction, far, { bodies: 'proxy' })
      if (!want) {
        expect(got).toBeNull()
        continue
      }
      met++
      expect(got?.object).toBe('car')
      expect(got?.part).toBe('')
      expect(got!.distance).toBeCloseTo(want.t, 9)
      for (let k = 0; k < 3; k++) expect(got!.normal[k]).toBeCloseTo(want.normal[k]!, 9)
    }
    expect(met).toBeGreaterThan(1000)
    expect(surface.rays).toBe(0)
  })

  it('a ray from inside a box meets none of the body; one from on its face meets it where it starts; raycastInto says it met a proxy', () => {
    const { impl } = car(PROXY)
    const world = createDestruction()
    world.register(impl)
    expect(world.raycast([0, 0.6, 0], [1, 0, 0], 10, { bodies: 'proxy' })).toBeNull()
    expect(world.raycast([0, 0.6, 0], [0, 1, 0], 10, { bodies: 'proxy' })).toBeNull()
    const onFace = world.raycast([2.2, 0.6, 0], [-1, 0, 0], 10, { bodies: 'proxy' })
    expect(onFace?.distance).toBe(0)
    expect(onFace?.normal[0]).toBeCloseTo(1, 12)
    // one leaving the face, and one sliding along a face, never go in: they meet nothing
    expect(world.raycast([2.2, 0.6, 0], [1, 0, 0], 10, { bodies: 'proxy' })).toBeNull()
    expect(world.raycast([-3, 0.6, 0.95], [1, 0, 0], 10, { bodies: 'proxy' })).toBeNull()
    expect(world.raycast([1.5, 1, 0], [1, 0, 0], 10, { bodies: 'proxy' })).toBeNull()
    const out = { object: '', part: '', point: [0, 0, 0] as [number, number, number], normal: [0, 0, 0] as [number, number, number], distance: 0, terrain: false, proxy: false }
    expect(world.raycastInto([5, 0.6, 0], [-1, 0, 0], 10, out, { bodies: 'proxy' })).toBe(true)
    expect(out.proxy).toBe(true)
    expect(out.distance).toBeCloseTo(2.8, 12)
    expect(world.raycastInto([5, 0.6, 0], [-1, 0, 0], 10, out)).toBe(true)
    expect(out.proxy).toBe(false)
  })

  it('drawn (the default) asks the surface as before; none leaves the body out but not a body without a proxy (the ground)', () => {
    const { impl, surface } = car(PROXY)
    const world = createDestruction()
    world.register(impl)
    const ground: DestructibleImpl = {
      id: 'ground',
      describe: () => ({ name: 'ground', parts: [{ id: 'ground', material: 'concrete', shape: { kind: 'box', size: [40, 1, 40] }, position: [0, -0.5, 0] }] }),
      hit: () => [] as DestructionEvent[],
      state: (): ObjectState => ({ id: 'ground', position: [0, 0, 0], rotation: [0, 0, 0, 1], groups: [['ground']], destroyed: false, joints: [], parts: [] }),
    }
    world.register(ground)
    expect(world.raycast([5, 0.6, 0], [-1, 0, 0], 10)?.part).toBe('shell')
    expect(surface.rays).toBe(1)
    expect(world.raycast([5, 0.6, 0], [-1, 0, 0], 10, { bodies: 'none' })).toBeNull()
    expect(world.raycast([0, 3, 0], [0, -1, 0], 10, { bodies: 'none' })?.object).toBe('ground')
    expect(world.raycast([0, 3, 0], [0, -1, 0], 10, { bodies: 'proxy' })?.object).toBe('car')
    expect(surface.rays).toBe(1)
    // a body that has no proxy to give (it draws nothing it could measure) answers by its drawn surface
    const bare = car(PROXY)
    const none = createDestruction()
    none.register({ ...bare.impl, proxy: () => undefined })
    expect(none.raycast([5, 0.6, 0], [-1, 0, 0], 10, { bodies: 'proxy' })?.part).toBe('shell')
    expect(bare.surface.rays).toBe(1)
  })
})
