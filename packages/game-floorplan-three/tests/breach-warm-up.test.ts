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

function activeHouse(template: string, seed = 3) {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(planOf(template, seed), { destruction: world, destructionRenderer: renderer })
  scene.add(house.group)
  house.destruction.activate()
  return { house, source: house.group.userData[WARM_UP_PROBES_KEY] as WarmUpProbesSource, scene }
}

describe.each(['sobrado', 'casaA', 'mercado', 'media_terrea_moderna'])('the breach warm-up probe of a house (%s)', (template) => {
  it('the house carries the probe of its breach on its group, and every mesh a blast makes in its walls draws with a program the probe has', () => {
    const plan = planOf(template, 3)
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

  it('says which programs it links without building them, the same for equal houses, and nothing while the house is out of the world', () => {
    const a = activeHouse(template)
    const b = activeHouse(template)
    expect(typeof a.source.key?.()).toBe('string')
    expect(b.source.key?.()).toBe(a.source.key?.())
    a.house.destruction.deactivate()
    expect(a.source.key?.()).toBeNull()
  })

  it('frees both meshes of bricks it made when its probes are disposed, and gives nothing once the house released its shapes', () => {
    const { house, source } = activeHouse(template)
    const probes = source()!
    const bricks = (probes.group as Object3D).children.filter((child) => (child as InstancedMesh).isInstancedMesh === true)
    expect(bricks).toHaveLength(2)
    const freed = bricks.map((mesh) => {
      let count = 0
      mesh.addEventListener('dispose', () => count++)
      return () => count
    })
    probes.dispose()
    expect(freed.map((count) => count())).toEqual([1, 1])
    house.destruction.breach!.release()
    expect(source()).toBeNull()
    expect(source.key?.()).toBeNull()
  })

  it('makes a shell material that no longer reads the wall material once made: what its anchor keeps does not hold the wall', () => {
    const { house, source } = activeHouse(template)
    const probes = source()!
    const shells = (probes.group as Object3D).children.filter((child) => (child as Mesh).isMesh === true && (child as InstancedMesh).isInstancedMesh !== true)
    const before = shells.map((shell) => ((shell as Mesh).material as Material).customProgramCacheKey())
    house.group.traverse((object) => {
      const material = (object as Mesh).material as Material | undefined
      if (material && !Array.isArray(material) && before.includes('breachMask' + (material.customProgramCacheKey?.() ?? ''))) material.customProgramCacheKey = () => 'changed-later'
    })
    expect(shells.map((shell) => ((shell as Mesh).material as Material).customProgramCacheKey())).toEqual(before)
    probes.dispose()
  })
})

describe('the dedupe key of the breach warm-up', () => {
  const keyOf = (template: string) => activeHouse(template).source.key!()

  it('differs between houses whose walls link other programs, and is the same between equal houses', () => {
    const keys = new Map(['sobrado', 'casaA', 'mercado', 'media_terrea_moderna'].map((template) => [template, keyOf(template)]))
    expect(keys.get('mercado')).not.toBe(keys.get('sobrado'))
    expect(new Set(keys.values()).size).toBeGreaterThan(1)
    expect(keyOf('sobrado')).toBe(keys.get('sobrado'))
  })

  it('differs for the same material when the geometry the probe copies has no uv or has a colour of 4 channels', () => {
    const base = activeHouse('sobrado')
    const plain = base.source.key!()
    const meshesOf = (house: typeof base.house) => {
      const found: Mesh[] = []
      house.group.traverse((object) => { if ((object as Mesh).isMesh === true) found.push(object as Mesh) })
      return found
    }
    const noUv = activeHouse('sobrado')
    for (const mesh of meshesOf(noUv.house)) mesh.geometry.deleteAttribute('uv')
    expect(noUv.source.key!()).not.toBe(plain)
    const rgba = activeHouse('sobrado')
    for (const mesh of meshesOf(rgba.house)) {
      const position = mesh.geometry.getAttribute('position')
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(position.count * 4), 4))
    }
    expect(rgba.source.key!()).not.toBe(plain)
  })
})
