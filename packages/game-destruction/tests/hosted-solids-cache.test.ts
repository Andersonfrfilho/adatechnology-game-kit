import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleImpl } from '../src'
import { plate } from './helpers'

type Piece = NonNullable<DestructibleImpl['colliders']> extends () => readonly (infer P)[] ? P : never

const spec = plate('steel', 0.4, 0.4, 0.05, 'door')
const piece = (key: string): Piece => ({ id: key, center: [0, 0, 0], half: [0.2, 0.2, 0.025], rotation: [0, 0, 0, 1], key, mesh: { vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) } }) as Piece

/** A hosted body that draws `pieces` and whose state is a new object on every read, as a burning vehicle's is (the contract allows it: it changed). */
const burning = (pieces: () => readonly Piece[]): DestructibleImpl => ({
  id: 'car',
  describe: () => spec,
  hit: () => [],
  state: () => ({ id: 'car', position: [0, 0, 0], rotation: [0, 0, 0, 1], parts: [], joints: [], groups: [], destroyed: false }),
  colliders: pieces,
})

describe('hostedSolids of a body that draws pieces (T3.8b)', () => {
  it('hands back the same list while its pieces are the same, though its state is a new object each time: an engine measured its hundreds of parts again every update', () => {
    const drawn = [piece('door'), piece('hood')]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    const first = world.hostedSolids?.('car')
    const second = world.hostedSolids?.('car')
    expect(first).toBeDefined()
    expect(second).toBe(first)
  })

  it('makes a new list when a piece changed, and the old one is not handed back', () => {
    let drawn = [piece('door'), piece('hood')]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    const first = world.hostedSolids?.('car')
    drawn = [piece('door'), piece('hood')]
    const second = world.hostedSolids?.('car')
    expect(second).not.toBe(first)
    expect(second?.length).toBe(2)
    drawn = [drawn[0] as Piece]
    expect(world.hostedSolids?.('car')?.length).toBe(1)
  })

  it('makes a new list when the body moves', () => {
    const drawn = [piece('door')]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    const first = world.hostedSolids?.('car')
    world.setTransform('car', [1, 0, 0], [0, 0, 0, 1])
    const second = world.hostedSolids?.('car')
    expect(second).not.toBe(first)
    expect(second?.[0]?.center[0]).toBeCloseTo(1, 9)
  })
})

describe('hostedSolids keeps the solid of a piece that did not change (spec 018 D2)', () => {
  it('a list made again for one new piece hands back the very solids of the unchanged ones, with the same numbers', () => {
    const door = piece('door')
    let drawn = [door, piece('hood')]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    const first = world.hostedSolids?.('car') ?? []
    drawn = [door, piece('hood')]
    const second = world.hostedSolids?.('car') ?? []
    expect(second).not.toBe(first)
    expect(second[0]).toBe(first[0])
    expect(second[1]).not.toBe(first[1])
    expect(second[1]).toEqual(first[1])
  })

  it('a moved body, or a piece without a key at another place in the list, gets a new solid', () => {
    const door = piece('door')
    const loose = { ...piece('x'), key: undefined } as unknown as Piece
    let drawn: Piece[] = [door, loose]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    const first = world.hostedSolids?.('car') ?? []
    drawn = [loose, door]
    const swapped = world.hostedSolids?.('car') ?? []
    expect(swapped[1]).toBe(first[0])
    expect(swapped[0]).not.toBe(first[1])
    expect(swapped[0]?.key).toBe('x:0')
    world.setTransform('car', [1, 0, 0], [0, 0, 0, 1])
    expect(world.hostedSolids?.('car')?.[1]).not.toBe(first[0])
  })

  it('a solid handed back is the one a fresh world makes of the same pieces at the same place, number for number', () => {
    const door = piece('door')
    let drawn = [door, piece('hood')]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    world.setTransform('car', [0.5, 0, -2], [0, 0.3826834, 0, 0.9238795])
    world.hostedSolids?.('car')
    drawn = [door, piece('trunk')]
    const reused = world.hostedSolids?.('car') ?? []
    const fresh = createDestruction()
    fresh.register(burning(() => [piece('door'), piece('trunk')]))
    fresh.setTransform('car', [0.5, 0, -2], [0, 0.3826834, 0, 0.9238795])
    expect(reused).toEqual(fresh.hostedSolids?.('car'))
  })

  it('a body only turned (same position) gets a new solid, and a keyed piece at another place in the list keeps its solid', () => {
    const door = piece('door')
    const hood = piece('hood')
    let drawn = [door, hood]
    const world = createDestruction()
    world.register(burning(() => [...drawn]))
    const first = world.hostedSolids?.('car') ?? []
    drawn = [hood, door]
    const swapped = world.hostedSolids?.('car') ?? []
    expect(swapped[0]).toBe(first[1])
    expect(swapped[1]).toBe(first[0])
    world.setTransform('car', [0, 0, 0], [0, 0.3826834, 0, 0.9238795])
    const turned = world.hostedSolids?.('car') ?? []
    expect(turned[0]).not.toBe(swapped[0])
    expect(turned[1]).not.toBe(swapped[1])
  })
})

describe("a hosted piece's triangles stay in the body's frame", () => {
  it('a moved body hands the very same triangles with its new place, not new world vertices', () => {
    const door = piece('door')
    const world = createDestruction()
    world.register(burning(() => [door]))
    world.setTransform('car', [0.5, 0, -2], [0, 0.3826834, 0, 0.9238795])
    const first = world.hostedSolids?.('car')?.[0]
    world.setTransform('car', [0.5, 1.2, -2], [0, 0.3826834, 0, 0.9238795])
    const thrown = world.hostedSolids?.('car')?.[0]
    expect(thrown).not.toBe(first)
    expect(thrown?.mesh?.vertices).toBe(door.mesh?.vertices)
    expect(thrown?.mesh?.indices).toBe(door.mesh?.indices)
    expect(first?.mesh?.frame).toEqual({ position: [0.5, 0, -2], rotation: [0, 0.3826834, 0, 0.9238795] })
    expect(thrown?.mesh?.frame).toEqual({ position: [0.5, 1.2, -2], rotation: [0, 0.3826834, 0, 0.9238795] })
  })

  it('a piece placed in the body (its own frame) under a turned body lands where its triangles would, walked into the world one by one', () => {
    /** `q` turning `v` (Hamilton product q v q*), as plain numbers. */
    const turn = (q: readonly number[], v: readonly number[]): number[] => {
      const [x, y, z, w] = q as [number, number, number, number]
      const tx = 2 * (y * v[2]! - z * v[1]!), ty = 2 * (z * v[0]! - x * v[2]!), tz = 2 * (x * v[1]! - y * v[0]!)
      return [v[0]! + w * tx + (y * tz - z * ty), v[1]! + w * ty + (z * tx - x * tz), v[2]! + w * tz + (x * ty - y * tx)]
    }
    const place = (frame: { readonly position: readonly number[]; readonly rotation: readonly number[] }, v: readonly number[]): number[] =>
      turn(frame.rotation, v).map((value, axis) => value + frame.position[axis]!)
    const own = { position: [0.3, 0.4, -0.2] as [number, number, number], rotation: [0.258819, 0, 0, 0.9659258] as [number, number, number, number] }
    const posed = { ...piece('wheel'), mesh: { ...piece('wheel').mesh!, frame: own } } as Piece
    const body = { position: [4, 0.5, -1] as [number, number, number], rotation: [0, 0.3826834, 0, 0.9238795] as [number, number, number, number] }
    const world = createDestruction()
    world.register(burning(() => [posed]))
    world.setTransform('car', body.position, body.rotation)
    const solid = world.hostedSolids?.('car')?.[0]
    const frame = solid?.mesh?.frame
    expect(frame).toBeDefined()
    const vertices = posed.mesh!.vertices
    for (let i = 0; i < vertices.length; i += 3) {
      const corner = [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!]
      const expected = place(body, place(own, corner))
      place(frame!, corner).forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]!, 5))
    }
  })
})
