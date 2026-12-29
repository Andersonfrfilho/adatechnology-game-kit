import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createFirstPersonLayer } from '../src/first-person-layer'

/** Through a telescopic sight the world's camera draws from past the muzzle on; the layer had a near plane of its own, a centimetre away, and drew the gun and its tube over the view in the glass. */
describe('the first-person layer and the near plane of the eye', () => {
  const setup = () => {
    const seen: THREE.PerspectiveCamera[] = []
    const gl = { autoClear: true, clearDepth: () => undefined, render: (_: THREE.Scene, lens: THREE.PerspectiveCamera) => void seen.push(lens.clone()) }
    const eye = new THREE.PerspectiveCamera(72, 1, 0.05, 100)
    const layer = createFirstPersonLayer({ THREE, gl, scene: new THREE.Scene() })
    const draw = (near: number): THREE.PerspectiveCamera => {
      eye.near = near
      layer(eye, 72)
      return seen.at(-1)!
    }
    return draw
  }
  /** Where a point `ahead` metres before the eye falls in depth: under -1 it is cut away. */
  const depthOf = (lens: THREE.PerspectiveCamera, ahead: number): number => new THREE.Vector3(0, 0, -ahead).applyMatrix4(lens.projectionMatrix).z

  it.each([0.02, 0.05, 0.1])('draws what is in the hands while the world is drawn from %s m', (near) => {
    expect(depthOf(setup()(near), 0.03)).toBeGreaterThan(-1)
  })

  it('leaves the gun out once the eye draws from past it, and draws it again afterwards', () => {
    const draw = setup()
    draw(0.05)
    const through = draw(1.19)
    for (const ahead of [0.03, 0.4, 1.1]) expect(depthOf(through, ahead), `${ahead} m`).toBeLessThan(-1)
    expect(depthOf(draw(0.05), 0.03)).toBeGreaterThan(-1)
  })
})
