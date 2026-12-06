// The water of the furniture pool (`furnitureSpec('pool')`, laid by the room's areas) is liquid: drawn and bound to the part under it, never a solid. Measured as a solid of
// the pool's floor it was a floor at the water line, and the body walked on the water instead of going into it.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { POOL } from '@adatechnology/game-props3d'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

/** A solid as the physics takes it (`StaticSolid` of game-destruction-three): centre, half sizes and rotation in the world. */
type FixedSolid = { readonly center: readonly number[]; readonly half: readonly number[]; readonly rotation: readonly number[]; readonly key?: string }

/** The box round a turned solid, in the world. */
const worldBox = (solid: FixedSolid): THREE.Box3 => {
  const q = new THREE.Quaternion(solid.rotation[0], solid.rotation[1], solid.rotation[2], solid.rotation[3])
  const box = new THREE.Box3(new THREE.Vector3(-solid.half[0]!, -solid.half[1]!, -solid.half[2]!), new THREE.Vector3(solid.half[0], solid.half[1], solid.half[2]))
  return box.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(solid.center[0], solid.center[1], solid.center[2]), q, new THREE.Vector3(1, 1, 1)))
}

describe('the water of the furniture pool', () => {
  it('nothing solid stands in the pit over its floor: the body goes down into the water to the floor', () => {
    const made = furnitureSpec(THREE, 'pool', { document: fakeDocument, options: { chairs: false } })
    const scene = new THREE.Scene()
    const world = createDestruction()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const id = world.add(made.spec, { id: 'pool' })
    const root = made.build(THREE)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root)
    renderer.update(1 / 60)
    const [x0, z0, x1, z1] = made.pits![0]!.rect
    const floor = POOL.freeboard - POOL.copingThickness - POOL.waterDepth
    const inset = POOL.wall + POOL.tile + 0.3
    // what the physics holds the fixed pool by (the body walks on these): measured from what is drawn
    const fixed = (renderer as unknown as { staticSolids(): Map<string, readonly FixedSolid[]> }).staticSolids().get(id) ?? []
    expect(fixed.length).toBeGreaterThan(0)
    const over: string[] = []
    for (const [fx, fz] of [[0.3, 0.3], [0.5, 0.5], [0.3, 0.7], [0.5, 0.3]] as const) {
      const x = x0 + inset + (x1 - x0 - 2 * inset) * fx
      const z = z0 + inset + (z1 - z0 - 2 * inset) * fz
      for (const solid of fixed) {
        const box = worldBox(solid)
        if (x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z && box.max.y > floor + 1e-3) over.push(`${x.toFixed(2)},${z.toFixed(2)}: ${solid.key ?? '?'} top at ${box.max.y.toFixed(3)}`)
      }
    }
    expect(over).toEqual([])
    const water = root.getObjectByName('water_surface')
    expect(water).toBeDefined()
    // drawn and bound to the part that holds it (it goes when that part breaks), and passable
    expect(made.spec.parts.map((part) => part.id)).toContain(water!.userData.destructionPart)
    expect(water!.userData.destructionPassable).toBe(true)
  })
})
