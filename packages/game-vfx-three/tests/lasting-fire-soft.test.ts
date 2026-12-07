import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LASTING_SMOKE_OPACITY } from '@adatechnology/game-vfx'

import { createVfxRenderer } from '../src'
import { createFakeCanvas } from './fake-canvas'

type PuffMesh = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>

/**
 * The flames and smoke of a lasting fire (a hearth, a campfire, a burning part, a car) are drawn soft and see-through, in the default faceted style too: never as the
 * Lab's solid opaque balls, which stay a blast's.
 */
function setup(options: { readonly lastingSmokeOpacity?: number } = {}) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(48, 1.6, 0.1, 600)
  const renderer = createVfxRenderer(THREE, { scene, camera, vfx: { seed: 5 }, createCanvas: createFakeCanvas, reducedMotion: true, ...options })
  const solid = scene.getObjectByName('vfx-puffs') as PuffMesh
  const soft = scene.getObjectByName('vfx-puffs-soft') as PuffMesh | undefined
  return { renderer, solid, soft }
}

describe('the flames and smoke of a lasting fire are drawn soft and see-through', () => {
  it('a hearth fire goes to the soft layer, transparent, with the smoke at the lasting opacity; nothing of it to the solid layer', () => {
    const { renderer, solid, soft } = setup()
    renderer.world.play('volumetric_fire', [0, 0, 0], { values: { radius: 0.2, life: 60, smoke: 1 } })
    for (let frame = 0; frame < 120; frame++) renderer.update(1 / 60)
    expect(renderer.world.pools().puffs.count).toBeGreaterThan(0)
    expect(soft).toBeDefined()
    expect(soft!.material.transparent).toBe(true)
    expect(soft!.material.depthWrite).toBe(false)
    expect(soft!.material.uniforms.uOpacity!.value).toBe(LASTING_SMOKE_OPACITY)
    expect(soft!.geometry.instanceCount).toBe(renderer.world.pools().puffs.count)
    expect(solid.geometry.instanceCount).toBe(0)
  })

  it("a blast's puffs stay in the Lab's solid layer", () => {
    const { renderer, solid, soft } = setup()
    renderer.play({ effect: 'm67', point: [0, 0.1, 0] })
    for (let frame = 0; frame < 30; frame++) renderer.update(1 / 60)
    expect(solid.geometry.instanceCount).toBeGreaterThan(0)
    expect(soft!.geometry.instanceCount).toBe(0)
  })

  it('the host sets how see-through the smoke is', () => {
    expect(setup({ lastingSmokeOpacity: 0.3 }).soft!.material.uniforms.uOpacity!.value).toBe(0.3)
  })
})
