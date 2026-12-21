import { createDestruction } from '@adatechnology/game-destruction'
import { WARM_UP_PROBES_KEY } from '@adatechnology/game-contracts'
import type { WarmUpProbesSource } from '@adatechnology/game-contracts'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import type { InstancedMesh, Material, Mesh, Object3D } from 'three'
import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

/** What makes three link another program for a mesh of the breach: the material's kind, key, texture, colours, faces, blending and fog, and the mesh's instancing and shadow. */
function programKeyOf(object: Object3D): string {
  const mesh = object as Mesh & Partial<InstancedMesh>
  const material = mesh.material as Material & { map?: unknown; vertexColors?: boolean; fog?: boolean }
  return [material.type, material.customProgramCacheKey(), !!material.map, material.vertexColors, material.side, material.transparent, material.fog, mesh.isInstancedMesh === true, !!mesh.instanceColor, mesh.castShadow, mesh.receiveShadow].join('|')
}

function breachMeshesOf(root: Object3D): Object3D[] {
  const found: Object3D[] = []
  root.traverse((object) => {
    if ((object as Mesh).isMesh === true && object.name.startsWith('breach')) found.push(object)
  })
  return found
}

describe('the breach warm-up probe of a house', () => {
  it('the house carries the probe of its breach on its group, and every mesh a blast makes in its walls draws with a program the probe has', () => {
    const plan = planOf('sobrado', 3)
    const world = createDestruction({ seed: 5 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const { house } = houseOf(plan, { destruction: world, destructionRenderer: renderer })
    scene.add(house.group)
    const source = house.group.userData[WARM_UP_PROBES_KEY] as WarmUpProbesSource | undefined
    // a module's area adds its houses to the scene itself: no host registers a probe for them, the house must carry its own
    expect(typeof source).toBe('function')
    // not in the world yet: no breach can happen, nothing to link
    expect(source!()).toBeNull()
    house.destruction.activate()
    const probes = source!()
    expect(probes).not.toBeNull()
    const warmed = new Set(breachMeshesOf(probes!.group as Object3D).concat((probes!.group as Object3D).children).map(programKeyOf))

    const box = new THREE.Box3().setFromObject(house.group)
    const centre = box.getCenter(new THREE.Vector3())
    world.explode([centre.x, 1, centre.z], 200000, 16, 'test')
    for (let t = 0; t < 1; t += 0.05) {
      world.update(0.05)
      renderer.update(0.05)
    }
    for (let guard = 0; guard < 50 && (house.destruction.breach?.flush?.(Infinity) ?? 0) > 0; guard++);
    const played = breachMeshesOf(house.group)
    expect(played.length).toBeGreaterThan(0)
    const missing = [...new Set(played.map(programKeyOf))].filter((key) => !warmed.has(key))
    expect(missing).toEqual([])
    probes!.dispose()
  })
})
