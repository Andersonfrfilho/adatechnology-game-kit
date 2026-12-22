import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { ProxyBox } from '@adatechnology/game-contracts'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleImpl, HostedSolid } from '@adatechnology/game-destruction'
import type { BodyId, PhysicsWorld, ShapeDesc, Vec3 } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import { PieceSystem } from '../src/pieces'

/**
 * The bad case of the car blast (docs/checklist-ajustes.md §3): a car's hull (hundreds of convex pieces) inside a parked car whose drawn pieces are fixed meshes. On the
 * engine's layers (`LAYER_PAIRS`) the hull never meets those pieces, only the parked car's few stand-in boxes (`DestructibleImpl.proxy`), so the work the narrow phase
 * does for that pair is bounded by the boxes, whatever the drawing. Counted in units of work (the bodies the hull is in contact with: one narrow phase pair each), never in
 * milliseconds.
 */

type Piece = NonNullable<DestructibleImpl['colliders']> extends () => readonly (infer P)[] ? P : never

const CAR_HALF: Vec3 = [2.25, 0.7, 0.9]
const PIECES_ALONG = 5
const PIECES_ACROSS = 2
const PIECES_UP = 2
/** The hull: a grid of small convex hulls through the car's volume, as many as a sedan's (method B). */
const HULL_GRID: Vec3 = [12, 4, 6]
const STEPS = 10

/** A closed box of 12 triangles, in the car's frame. */
const boxMesh = (center: Vec3, half: Vec3): { vertices: Float32Array; indices: Uint32Array } => {
  const vertices = new Float32Array(24)
  for (let k = 0; k < 8; k++) {
    vertices[k * 3] = center[0] + (k & 1 ? half[0] : -half[0])
    vertices[k * 3 + 1] = center[1] + (k & 2 ? half[1] : -half[1])
    vertices[k * 3 + 2] = center[2] + (k & 4 ? half[2] : -half[2])
  }
  const faces = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]
  return { vertices, indices: new Uint32Array(faces) }
}

/** The parked car's drawn pieces: a grid of closed meshes through its volume, each its own fixed body. */
const parkedPieces = (): Piece[] => {
  const out: Piece[] = []
  const half: Vec3 = [CAR_HALF[0] / PIECES_ALONG, CAR_HALF[1] / PIECES_UP, CAR_HALF[2] / PIECES_ACROSS]
  for (let i = 0; i < PIECES_ALONG; i++) for (let j = 0; j < PIECES_UP; j++) for (let k = 0; k < PIECES_ACROSS; k++) {
    const center: Vec3 = [-CAR_HALF[0] + half[0] * (2 * i + 1), half[1] * (2 * j + 1), -CAR_HALF[2] + half[2] * (2 * k + 1)]
    out.push({ id: `p${i}${j}${k}`, key: `p${i}${j}${k}`, center, half, rotation: [0, 0, 0, 1], mesh: boxMesh(center, half) } as Piece)
  }
  return out
}

/** The nose, the cabin and the tail, as `createVehicleProxy` cuts a sedan. */
const PROXY: readonly ProxyBox[] = [
  { center: [-1.5, 0.45, 0], half: [0.75, 0.45, 0.9], rotation: [0, 0, 0, 1] },
  { center: [0, 0.7, 0], half: [0.75, 0.7, 0.9], rotation: [0, 0, 0, 1] },
  { center: [1.5, 0.45, 0], half: [0.75, 0.45, 0.9], rotation: [0, 0, 0, 1] },
]

const parkedCar = (collidesAs: 'vehicle' | undefined): DestructibleImpl => {
  const pieces = parkedPieces()
  return {
    id: 'parked',
    ...(collidesAs ? { collidesAs } : {}),
    describe: () => ({ id: 'parked', parts: [], joints: [] }) as unknown as ReturnType<DestructibleImpl['describe']>,
    hit: () => [],
    state: () => ({ id: 'parked', position: [0, 0, 0], rotation: [0, 0, 0, 1], parts: [], joints: [], groups: [], destroyed: false }),
    colliders: () => pieces,
    proxy: () => PROXY,
  }
}

const hullShape = (): ShapeDesc => {
  const children: Array<{ shape: ShapeDesc; position: Vec3 }> = []
  const cell: Vec3 = [(2 * CAR_HALF[0]) / HULL_GRID[0], (2 * CAR_HALF[1]) / HULL_GRID[1], (2 * CAR_HALF[2]) / HULL_GRID[2]]
  const h: Vec3 = [cell[0] * 0.45, cell[1] * 0.45, cell[2] * 0.45]
  const points = new Float32Array([-h[0], -h[1], -h[2], h[0], -h[1], -h[2], -h[0], h[1], -h[2], h[0], h[1], -h[2], -h[0], -h[1], h[2], h[0], -h[1], h[2], -h[0], h[1], h[2], h[0], h[1], h[2]])
  for (let i = 0; i < HULL_GRID[0]; i++) for (let j = 0; j < HULL_GRID[1]; j++) for (let k = 0; k < HULL_GRID[2]; k++) {
    children.push({ shape: { kind: 'convex', points: [...points] }, position: [-CAR_HALF[0] + cell[0] * (i + 0.5), -CAR_HALF[1] + cell[1] * (j + 0.5), -CAR_HALF[2] + cell[2] * (k + 0.5)] })
  }
  return { kind: 'compound', children }
}

interface Work {
  readonly piecesTouched: number
  readonly bodiesTouched: number
}

/** The parked car laid by the engine's fixed bodies (`EngineStatics`, through the pieces' system) and a hull dropped half into it: what the hull meets in `STEPS` steps. */
const hullInsideParkedCar = async (collidesAs: 'vehicle' | undefined): Promise<Work> => {
  const world = (await createJoltEngine()).createWorld({ fixedStep: 1 / 60 })
  const destruction = createDestruction()
  destruction.register(parkedCar(collidesAs))
  const solids = (): ReadonlyMap<string, readonly HostedSolid[]> => new Map([['parked', destruction.hostedSolids?.('parked') ?? []]])
  const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world as PhysicsWorld, staticSolids: solids })
  for (let i = 0; i < 4; i++) system.update(0.05)
  const pieces: BodyId[] = []
  world.overlapShape({ kind: 'box', half: [10, 10, 10] }, [0, 0, 0], [0, 0, 0, 1], pieces, { layers: ['static', 'vehiclePiece'] })
  // as a vehicle, a body per piece; filed as the fixed world, its pieces are children of one static compound (`EngineStatics`, an object of many parts)
  expect(pieces.length).toBe(collidesAs ? PIECES_ALONG * PIECES_ACROSS * PIECES_UP : 1)
  const hull = world.createBody({ shape: hullShape(), motion: 'dynamic', mass: 1300, layer: 'vehicle', user: 0, position: [1.2, 0.9, 0.3] })
  const touched = new Set<BodyId>()
  const found: BodyId[] = []
  for (let i = 0; i < STEPS; i++) {
    world.step(1 / 60)
    world.contactBodies(hull, found)
    for (const id of found) touched.add(id)
  }
  const piecesTouched = pieces.filter((id) => touched.has(id)).length
  world.dispose()
  return { piecesTouched, bodiesTouched: touched.size }
}

describe("a hull inside a parked car's pieces (the car blast's bad case)", () => {
  it("meets none of the parked car's drawn pieces, only its stand-in boxes: the pairs are bounded by the boxes, whatever the drawing", async () => {
    const work = await hullInsideParkedCar('vehicle')
    expect(work.piecesTouched).toBe(0)
    expect(work.bodiesTouched).toBeGreaterThan(0)
    expect(work.bodiesTouched).toBeLessThanOrEqual(PROXY.length)
  }, 30000)

  it('the count sees the class: a car whose pieces are filed as the fixed world puts the hull against its pieces (their compound)', async () => {
    const work = await hullInsideParkedCar(undefined)
    expect(work.piecesTouched).toBe(1)
  }, 30000)
})
