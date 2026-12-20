import * as THREE from 'three'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../src/pieces'
import type { PieceBody } from '../src/internal'

/** What the tests read of the system: the grid's query, the surfaces it indexes, and the awake list (all private to it). */
interface Surface {
  readonly c: readonly number[]
  readonly r: number
}
interface Inside {
  surfacesAt(x: number, z: number): readonly Surface[]
  surfaces: readonly Surface[]
  awake: { items: readonly unknown[] }
}

const CELL = 0.5
const ACROSS = 24

const newWorld = async (): Promise<PhysicsWorld> => (await createJoltEngine()).createWorld({ fixedStep: 1 / 120, velocityIterations: 20, sleepAfter: 1000, sleepSpeed: 0.08 })

const makeSystem = (world: PhysicsWorld): PieceSystem => new PieceSystem(THREE, { groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene(), physics: world })

const add = (system: PieceSystem, id: string, x: number, y: number, z: number, half = 0.1): PieceBody => {
  const root = new THREE.Object3D()
  root.position.set(x, y, z)
  return system.create(id, root, [half, half, half], new THREE.Vector3(), 1)
}

/** The grid written from scratch, in a structure of its own (the system's is not touched), from the surfaces' circles as they are now. */
const fresh = (inside: Inside): ((x: number, z: number) => readonly Surface[]) => {
  const cells = new Map<string, Surface[]>()
  const wide: Surface[] = []
  for (const one of inside.surfaces) {
    const x0 = Math.floor((one.c[0] - one.r) / CELL)
    const x1 = Math.floor((one.c[0] + one.r) / CELL)
    const z0 = Math.floor((one.c[2] - one.r) / CELL)
    const z1 = Math.floor((one.c[2] + one.r) / CELL)
    if (x1 - x0 > ACROSS || z1 - z0 > ACROSS) {
      wide.push(one)
      continue
    }
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) (cells.get(`${ix},${iz}`) ?? cells.set(`${ix},${iz}`, []).get(`${ix},${iz}`)!).push(one)
  }
  for (const one of wide) for (const list of cells.values()) list.push(one)
  return (x, z) => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? wide
}

/** Where the system's grid and the one from scratch differ over the area the pieces move in: the points, as `x,z`, whose surfaces differ (by place in `surfaces`, in order). */
const differences = (inside: Inside): string[] => {
  const reference = fresh(inside)
  const index = new Map(inside.surfaces.map((s, i) => [s, i] as const))
  const ids = (list: readonly Surface[]): string => list.map((s) => index.get(s) ?? -1).join(',')
  const out: string[] = []
  for (let x = -14; x < 24; x += 0.25) for (let z = -14; z < 24; z += 0.25) if (ids(inside.surfacesAt(x, z)) !== ids(reference(x, z))) out.push(`${x},${z}`)
  return out
}

describe('the surface grid is written again only when a surface changes cells', () => {
  it('pieces awake and still in their cells cause no remount of the grid', async () => {
    const world = await newWorld()
    const system = makeSystem(world)
    const inside = system as unknown as Inside
    // centres at the middle of a cell (0.5 m) with a circle that stays inside it: a few millimetres of settling never change cells
    for (let i = 0; i < 30; i++) add(system, `still-${i}`, (i % 6) * 1.5 + 0.25, 0.1, Math.floor(i / 6) * 1.5 + 0.25)
    for (let i = 0; i < 60; i++) system.update(1 / 60)
    expect(inside.awake.items.length).toBe(30)
    let remounts = 0
    const original = (system as unknown as { gridSurfaces: () => void }).gridSurfaces.bind(system)
    ;(system as unknown as { gridSurfaces: () => void }).gridSurfaces = (): void => {
      remounts++
      original()
    }
    for (let i = 0; i < 60; i++) system.update(1 / 60)
    expect(inside.awake.items.length).toBe(30)
    expect(remounts).toBe(0)
    world.dispose()
  }, 60_000)

  it('the grid answers as one written from scratch, many steps running with no remount of ours', async () => {
    const world = await newWorld()
    const system = makeSystem(world)
    const inside = system as unknown as Inside
    for (let i = 0; i < 24; i++) add(system, `fall-${i}`, 0.3 + (i % 6) * 1.1 + (i % 5) * 0.13, 0.5 + (i % 7) * 0.4, 0.2 + Math.floor(i / 6) * 1.3 + (i % 3) * 0.17, i % 4 === 0 ? 0.3 : 0.12)
    // a slab whose circle covers more than 24 cells: it goes through `wideSurfaces`
    add(system, 'wide', 4, 6, 4, 4.5)
    // a piece of several parts held in place and turned about its own centre: its parts change cells, its whole box does not
    const turner = add(system, 'turner', 6, 1, 6, 1.6)
    turner.partBoxes = [
      { center: [1.2, 0, 0], half: [0.1, 0.1, 0.1] },
      { center: [-1.2, 0, 0.3], half: [0.1, 0.1, 0.1] },
      { center: [0, 0, 1.3], half: [0.15, 0.1, 0.15] },
    ]
    turner.held = true
    // one that sleeps, is pushed and wakes
    const sleeper = add(system, 'sleeper', 2, 0.1, 7)
    // one whose box is swapped for a bigger and a smaller one (a scale, a radius) in the course
    const scaled = add(system, 'scaled', 8, 0.1, 2)
    // one with parts whose centre moves with `setCenter`, and later its parts cut (the same boxes in a new list)
    const cut = add(system, 'cut', 9, 0.6, 9, 0.5)
    cut.partBoxes = [
      { center: [0.3, 0, 0], half: [0.1, 0.1, 0.1] },
      { center: [-0.3, 0, 0], half: [0.1, 0.1, 0.1] },
    ]
    let compared = 0
    for (let step = 0; step < 240; step++) {
      turner.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), step * 0.07)
      if (step === 40) {
        sleeper.sleeping = true
      }
      if (step === 90) system.impulse(sleeper, [3, 1, 2])
      if (step === 60) scaled.halfExtents = [0.9, 0.1, 0.9]
      if (step === 120) scaled.halfExtents = [0.05, 0.05, 0.05]
      if (step === 100) system.setCenter(cut, new THREE.Vector3(0.4, 0, 0.2))
      if (step === 150) cut.partBoxes = [...(cut.partBoxes ?? [])]
      system.update(1 / 60)
      // compared every few steps: the grid has had several measures with nothing written again by the test
      if (step % 4 === 3) {
        expect(differences(inside)).toEqual([])
        compared++
      }
    }
    expect(compared).toBe(60)
    expect(inside.awake.items.length).toBeGreaterThan(0)
    expect(inside.surfaces.length).toBeGreaterThan(30)
    world.dispose()
  }, 120_000)

  it('a piece of parts turned about its own centre, alone: its parts change cells while its whole box does not', async () => {
    const world = await newWorld()
    const system = makeSystem(world)
    const inside = system as unknown as Inside
    const turner = add(system, 'turner', 6.25, 1, 6.25, 1.6)
    turner.partBoxes = [
      { center: [1.2, 0, 0], half: [0.1, 0.1, 0.1] },
      { center: [-1.2, 0, 0.3], half: [0.1, 0.1, 0.1] },
      { center: [0, 0, 1.3], half: [0.15, 0.1, 0.15] },
    ]
    turner.held = true
    system.update(1 / 60)
    for (let step = 0; step < 120; step++) {
      turner.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), step * 0.07)
      system.update(1 / 60)
      expect(differences(inside)).toEqual([])
    }
    expect(inside.surfaces.length).toBe(3)
    world.dispose()
  }, 60_000)

  it('a piece alone, held still: a new box size and a new centre that change its cells are read by the next update', async () => {
    const world = await newWorld()
    const system = makeSystem(world)
    const inside = system as unknown as Inside
    const lone = add(system, 'lone', 6.25, 1, 6.25)
    lone.held = true
    system.update(1 / 60)
    expect(differences(inside)).toEqual([])
    // the circle grows over other cells, shrinks to a point, and grows back to the first size: the cells follow the radius of now
    for (const half of [0.9, 0.05, 0.1]) {
      lone.halfExtents = [half, half, half]
      system.update(1 / 60)
      expect(differences(inside)).toEqual([])
    }
    // the centre of mass moves a metre and a half: the circle is over other cells though its radius is the same
    for (const x of [1.5, -1.5, 0]) {
      system.setCenter(lone, new THREE.Vector3(x, 0, 0))
      system.update(1 / 60)
      expect(differences(inside)).toEqual([])
    }
    expect(inside.surfaces.length).toBe(1)
    world.dispose()
  }, 60_000)
})
