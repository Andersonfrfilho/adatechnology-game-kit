import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'

import type { StaticSolid } from '../src/engine-pieces'
import { PieceSystem } from '../src/pieces'

const solid = (center: [number, number, number], half: [number, number, number]): StaticSolid => ({ center, half, rotation: [0, 0, 0, 1] })

describe("a fixed object's boxes changing in the engine", () => {
  it('a part whose material changed (its friction only) keeps its body and takes the new friction', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120 })
    const materials: Array<{ readonly frictionStatic: number }> = []
    const counted: PhysicsWorld = Object.create(world) as PhysicsWorld
    counted.setMaterial = (...a: Parameters<PhysicsWorld['setMaterial']>) => {
      materials.push(a[1])
      world.setMaterial(...a)
    }
    const floor = (fs: number): StaticSolid => ({ ...solid([0, 0.25, 0], [2, 0.25, 2]), friction: { static: fs, dynamic: fs * 0.8, rolling: 0.01 } })
    let boxes: StaticSolid[] = [floor(0.6)]
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: counted, staticSolids: () => new Map([['house', boxes]]) })
    system.update(0.05)
    const bodies = world.bodyCount
    boxes = [floor(0.6)]
    system.update(0.05)
    expect(materials).toHaveLength(0)
    boxes = [floor(0.2)]
    system.update(0.05)
    expect(world.bodyCount).toBe(bodies)
    expect(materials.map((m) => m.frictionStatic)).toEqual([0.2])
    // the box moving with the same surface takes its new shape, not the material again
    boxes = [{ ...floor(0.2), center: [0, 0.2, 0] }]
    system.update(0.05)
    expect(materials).toHaveLength(1)
    world.dispose()
  })

  it('one of its boxes changing every update keeps its body and wakes only what was near that box, not what lies on its others', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
    let made = 0
    let removed = 0
    const counted: PhysicsWorld = Object.create(world) as PhysicsWorld
    counted.createBody = (...a: Parameters<PhysicsWorld['createBody']>) => {
      made++
      return world.createBody(...a)
    }
    counted.removeBody = (...a: Parameters<PhysicsWorld['removeBody']>) => {
      removed++
      world.removeBody(...a)
    }
    // a house: a slab the piece lies on, and a water tank 10 m off whose drawn box changes every update (it leaks: the room's single_storey_a after a blast)
    const slab = solid([0, 0.25, 0], [2, 0.25, 2])
    let tank = solid([10, 0.5, 0], [0.5, 0.4, 0.5])
    let boxes: StaticSolid[] = [slab, tank]
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: counted, staticSolids: () => new Map([['house', boxes]]) })
    const root = new THREE.Object3D()
    root.position.set(0, 0.6, 0)
    const piece = system.create('box', root, [0.1, 0.1, 0.1], new THREE.Vector3(), 2)
    for (let i = 0; i < 40; i++) system.update(0.05)
    expect(piece.sleeping).toBe(true)
    expect(root.position.y).toBeCloseTo(0.6, 1)
    made = 0
    removed = 0
    let woke = 0
    for (let i = 0; i < 20; i++) {
      tank = solid([10, 0.5 - i * 0.004, 0], [0.5 + i * 0.003, 0.4 - i * 0.004, 0.5 + i * 0.003])
      // a new list each update, the slab equal by value (measured again, as the renderer does)
      boxes = [solid([0, 0.25, 0], [2, 0.25, 2]), tank]
      system.update(0.05)
      if (!piece.sleeping) woke++
    }
    expect(woke).toBe(0)
    // the same body, its shape changed in place
    expect(made).toBe(0)
    expect(removed).toBe(0)
    // the slab itself moving down wakes the piece on it
    boxes = [solid([0, 0.2, 0], [2, 0.25, 2]), tank]
    system.update(0.05)
    expect(piece.sleeping).toBe(false)
    for (let i = 0; i < 60; i++) system.update(0.05)
    expect(piece.sleeping).toBe(true)
    expect(root.position.y).toBeCloseTo(0.55, 1)
    world.dispose()
  })
  it('a box part that becomes a mesh (a plate that bent) stays where it is drawn, not where the box was', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120 })
    const key = 'sheet'
    const plate: StaticSolid = { ...solid([0, 1.1, -3.3], [0.5, 0.5, 0.0135]), key }
    // the same plate drawn as triangles in world coordinates (a flat sheet of two triangles in the plane z = -3.3)
    const mesh: StaticSolid = {
      ...plate,
      mesh: { vertices: new Float32Array([-0.5, 0.6, -3.3, 0.5, 0.6, -3.3, 0.5, 1.6, -3.3, -0.5, 1.6, -3.3]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) },
    }
    let boxes: StaticSolid[] = [plate]
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world, staticSolids: () => new Map([['wall', boxes]]) })
    system.update(0.05)
    const hitAt = (): number | null => world.rayFirst([0, 1.1, -2], [0, 0, -1], 3, { layers: ['static'] })?.distance ?? null
    expect(hitAt()).toBeCloseTo(1.3 - 0.0135, 2)
    boxes = [mesh]
    system.update(0.05)
    expect(hitAt()).toBeCloseTo(1.3, 2)
    boxes = [plate]
    system.update(0.05)
    expect(hitAt()).toBeCloseTo(1.3 - 0.0135, 2)
    world.dispose()
  })

  it('panels whose triangles changed take their new shapes out of the per-update triangle budget, in list order, and the object stays covered meanwhile', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120 })
    const shaped: string[] = []
    const ids = new Map<number, string>()
    const counted: PhysicsWorld = Object.create(world) as PhysicsWorld
    counted.createBodies = (...a: Parameters<PhysicsWorld['createBodies']>) => {
      const made = world.createBodies(...a)
      for (const id of made) ids.set(id as number, `p${ids.size}`)
      return made
    }
    counted.setShape = (...a: Parameters<PhysicsWorld['setShape']>) => {
      shaped.push(ids.get(a[0] as number) ?? '?')
      world.setShape(...a)
    }
    // a strip of `n` triangles in the plane z = z0, sagging by `dent` in its middle (a panel dented)
    const strip = (x0: number, n: number, dent: number): StaticSolid => {
      const columns = n / 2 + 1
      const vertices = new Float32Array(columns * 2 * 3)
      for (let c = 0; c < columns; c++) {
        const x = x0 + c / (columns - 1)
        const z = -3 - (c === Math.floor(columns / 2) ? dent : 0)
        vertices.set([x, 0.5, z, x, 1.5, z], c * 6)
      }
      const indices = new Uint32Array(n * 3)
      for (let c = 0; c < columns - 1; c++) indices.set([c * 2, c * 2 + 2, c * 2 + 1, c * 2 + 1, c * 2 + 2, c * 2 + 3], c * 6)
      return { center: [x0 + 0.5, 1, -3 - dent / 2], half: [0.5, 0.5, 0.01 + dent / 2], rotation: [0, 0, 0, 1], key: `panel${x0}`, mesh: { vertices, indices } }
    }
    const panels = (dent: number): StaticSolid[] => [strip(0, 800, dent), strip(2, 800, dent), strip(4, 800, dent)]
    let boxes = panels(0)
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: counted, staticSolids: () => new Map([['car', boxes]]) })
    for (let i = 0; i < 3; i++) system.update(0.05)
    const broad = system.rayBroadPhase()!.candidates!
    expect(broad.covers('car')).toBe(true)
    boxes = panels(0.2)
    const perUpdate: string[][] = []
    for (let i = 0; i < 4; i++) {
      shaped.length = 0
      system.update(0.05)
      perUpdate.push([...shaped])
      expect(broad.covers('car')).toBe(true)
    }
    // 800 triangles each against 1200 an update: one panel an update, the first of the list first, then nothing left to do
    expect(perUpdate).toEqual([['p0'], ['p1'], ['p2'], []])
    // the last shape is the new one: a ray down the middle of the third panel meets the dent
    expect(world.rayFirst([4.5, 1, -2], [0, 0, -1], 3, { layers: ['static'] })?.distance).toBeCloseTo(1.2, 2)
    // the first panel dented again at every update does not keep the others waiting: a panel that waited goes before it
    let flip = 0
    const dent = (): StaticSolid[] => [strip(0, 800, 0.3 + 0.05 * (flip++ % 2)), strip(2, 800, 0.5), strip(4, 800, 0.5)]
    const served: string[][] = []
    for (let i = 0; i < 4; i++) {
      boxes = dent()
      shaped.length = 0
      system.update(0.05)
      served.push([...shaped])
    }
    expect(served).toEqual([['p0'], ['p1'], ['p2'], ['p0']])
    world.dispose()
  })

  it('an object the host calls unsure (measured in part, or with a part left out) is not covered until it is whole, and the revision moves with it', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120 })
    let unsure = new Set<string>(['house'])
    const system = new PieceSystem(THREE, {
      groundAt: () => 0,
      gravity: 9.81,
      onHardLanding: () => undefined,
      scene: new THREE.Scene(),
      physics: world,
      staticSolids: () => new Map([['house', [solid([0, 0.25, 0], [2, 0.25, 2])]]]),
      staticUnsure: () => unsure,
    })
    system.update(0.05)
    const broad = system.rayBroadPhase()!.candidates!
    expect(broad.covers('house')).toBe(false)
    const revision = broad.revision()
    unsure = new Set()
    system.update(0.05)
    expect(broad.covers('house')).toBe(true)
    expect(broad.revision()).not.toBe(revision)
    world.dispose()
  })
  it('the part a body draws is the key without its mesh number, also for a part whose id has a colon', async () => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120 })
    const system = new PieceSystem(THREE, {
      groundAt: () => 0,
      gravity: 9.81,
      onHardLanding: () => undefined,
      scene: new THREE.Scene(),
      physics: world,
      staticSolids: () => new Map([['house', [{ ...solid([0, 0.25, 0], [2, 0.25, 2]), key: 'wall:north:0' }, { ...solid([5, 0.25, 0], [1, 0.25, 1]), key: 'door:1' }, { ...solid([8, 0.25, 0], [1, 0.25, 1]), key: 'hosted:left' }]]]),
    })
    system.update(0.05)
    const { statics } = (system as unknown as { engine: { statics: { partOf: ReadonlyMap<number, string> } } }).engine
    expect([...statics.partOf.values()].sort()).toEqual(['door', 'hosted:left', 'wall:north'])
    world.dispose()
  })
})

describe("a hosted body's triangles in its own frame (a car thrown up by its tank)", () => {
  /** A 2 x 2 m plate of two triangles, 10 cm thick at its frame's origin: its top at y = 0. */
  const PLATE = { vertices: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), indices: new Uint32Array([0, 2, 1, 0, 3, 2]) }
  const framed = (y: number): StaticSolid => ({ center: [0, y, 0], half: [1, 0.01, 1], rotation: [0, 0, 0, 1], key: 'roof', mesh: { ...PLATE, frame: { position: [0, y, 0], rotation: [0, 0, 0, 1] } } })
  const inWorld = (y: number): StaticSolid => {
    const vertices = PLATE.vertices.map((v, i) => (i % 3 === 1 ? v + y : v))
    return { center: [0, y, 0], half: [1, 0.01, 1], rotation: [0, 0, 0, 1], key: 'roof', mesh: { vertices, indices: PLATE.indices } }
  }

  /** The plate rises 1 cm an update for 30 updates, then a box is dropped on it: how many shapes the engine made, and where the box came to lie. */
  const run = async (part: (y: number) => StaticSolid): Promise<{ shapes: number; poses: number; restY: number }> => {
    const engine = await createJoltEngine()
    const world = engine.createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 0.5, sleepSpeed: 0.08 })
    let shapes = 0
    let poses = 0
    const counted: PhysicsWorld = Object.create(world) as PhysicsWorld
    counted.setShape = (...a: Parameters<PhysicsWorld['setShape']>) => {
      shapes++
      world.setShape(...a)
    }
    counted.setPose = (...a: Parameters<PhysicsWorld['setPose']>) => {
      poses++
      world.setPose(...a)
    }
    let y = 0.5
    const system = new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: counted, staticSolids: () => new Map([['car', [part(y)]]]) })
    system.update(0.05)
    for (let i = 0; i < 30; i++) {
      y += 0.01
      system.update(0.05)
    }
    const root = new THREE.Object3D()
    root.position.set(0.2, y + 0.4, -0.1)
    system.create('box', root, [0.1, 0.1, 0.1], new THREE.Vector3(), 2)
    for (let i = 0; i < 60; i++) system.update(0.05)
    world.dispose()
    return { shapes, poses, restY: root.position.y }
  }

  it('moving, the same triangles keep their shape: the body only goes to the new place', async () => {
    const moved = await run(framed)
    expect(moved.shapes).toBe(0)
    expect(moved.poses).toBeGreaterThanOrEqual(30)
    // the box lies on the plate where it went: its top at 0.8 m, the box's half 0.1 m over it
    expect(moved.restY).toBeCloseTo(0.9, 2)
  })

  it('collides as the same triangles given in world space, which are made again at each move', async () => {
    const framedRun = await run(framed)
    const worldRun = await run(inWorld)
    expect(worldRun.shapes).toBe(30)
    expect(framedRun.restY).toBeCloseTo(worldRun.restY, 3)
  })
})
