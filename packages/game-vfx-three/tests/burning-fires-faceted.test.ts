import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { VfxWorld } from '@adatechnology/game-vfx'

import { createVfxRenderer, PUFF_FRAGMENT, SOFT_PUFF_FRAGMENT } from '../src'
import { createFakeCanvas } from './fake-canvas'

type PuffMesh = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>

/**
 * Every fire of the game draws its flames and smoke as the SDK's 3D standard, the Lab's faceted puffs (PR #664), through one puff layer: a hearth, a campfire, a burning
 * part (the bookcase, a table: `fire()` with a height and a source, as `BodyFires`), a car (`volumetric_fire`), a molotov (its blast and the burning fuel stain,
 * `fire()` as `PlaceFires`) and a grenade. A second layer for some fires (the soft see-through one of 8eda9b932) is a second look for the same fire (§17).
 */
const at = [0, 0, 0] as const
const SOURCES: readonly { readonly name: string; readonly light: (vfx: VfxWorld) => void }[] = [
  { name: 'fireplace', light: (vfx) => void vfx.play('volumetric_fire', at, { values: { radius: 0.2, life: 60, smoke: 1 } }) },
  { name: 'campfire', light: (vfx) => void vfx.play('volumetric_fire', at, { values: { radius: 0.25, life: 60, smoke: 1 } }) },
  { name: 'burning bookcase', light: (vfx) => void vfx.fire({ point: at, radius: 0.45, height: 1.8, life: 60, smoke: 1, source: 'bookcase' }) },
  { name: 'burning table', light: (vfx) => void vfx.fire({ point: at, radius: 0.6, height: 0.75, life: 60, smoke: 1, source: 'table' }) },
  { name: 'burning car', light: (vfx) => void vfx.play('volumetric_fire', at, { values: { radius: 0.45, life: 60, smoke: 1 } }) },
  { name: 'molotov', light: (vfx) => { vfx.explosion('molotov', [0, 0.1, 0], { seed: 3 }); vfx.fire({ point: at, radius: 0.8, life: 60, source: 'stain' }) } },
  { name: 'grenade', light: (vfx) => void vfx.explosion('m67', [0, 0.1, 0], { seed: 3 }) },
]

function puffMeshes(scene: THREE.Scene): PuffMesh[] {
  const found: PuffMesh[] = []
  scene.traverse((object) => {
    const material = (object as THREE.Mesh).material as THREE.ShaderMaterial | undefined
    if (material && (material.fragmentShader === PUFF_FRAGMENT || material.fragmentShader === SOFT_PUFF_FRAGMENT)) found.push(object as PuffMesh)
  })
  return found
}

describe('every burning thing draws the faceted 3D fire and smoke, in one puff layer', () => {
  it.each(SOURCES)('$name: all its flames and smoke in the one faceted, opaque layer', ({ light }) => {
    const scene = new THREE.Scene()
    const renderer = createVfxRenderer(THREE, { scene, camera: new THREE.PerspectiveCamera(48, 1.6, 0.1, 600), vfx: { seed: 5 }, createCanvas: createFakeCanvas, reducedMotion: true })
    light(renderer.world)
    for (let frame = 0; frame < 90; frame++) renderer.update(1 / 60)
    const meshes = puffMeshes(scene)
    expect(meshes.map((mesh) => mesh.name)).toEqual(['vfx-puffs'])
    const [mesh] = meshes as [PuffMesh]
    // the Lab's look: flat facets of an icosahedron of detail 1 (240 vertices), banded light, opaque and written to depth, dissolved by noise
    expect(mesh.material.fragmentShader).toBe(PUFF_FRAGMENT)
    expect(mesh.material.transparent).toBe(false)
    expect(mesh.material.depthWrite).toBe(true)
    expect(mesh.geometry.getAttribute('position').count).toBe(240)
    const puffs = renderer.world.pools().puffs.count
    expect(puffs).toBeGreaterThan(0)
    expect(mesh.geometry.instanceCount).toBe(puffs)
    renderer.dispose()
  })
})
