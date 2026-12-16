import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createFluids } from '@adatechnology/game-fluids'
import { createFluidRenderer } from '../src/index'

describe('385: ground stains drape over terrain steps instead of floating in mid-air', () => {
  it('drapes rim vertices onto groundAt(vx, vz) when the ground drops beside the stain centre', () => {
    const groundAt = (x: number) => (x > 0.04 ? -0.5 : 0)
    const world = createFluids({ seed: 5, groundAt })
    world.splash('paint', [0, 0.2, 0], 0.25)
    for (let i = 0; i < 10; i++) world.update(0.05)

    const scene = new THREE.Scene()
    const renderer = createFluidRenderer(THREE, { scene, fluids: world, groundAt })
    renderer.update(0.016)

    const film = scene.getObjectByName('fluid_stain_film') as THREE.Mesh
    expect(film).toBeDefined()
    const pos = film.geometry.getAttribute('position') as THREE.BufferAttribute
    let lowStepVerts = 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      if (x > 0.04) {
        lowStepVerts++
        expect(y).toBeLessThan(-0.45)
      }
    }
    expect(lowStepVerts).toBeGreaterThan(0)
    renderer.dispose()
  })
})
