import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createStreetParking } from '../src'

const FRAME = { x0: 0, x1: 80, axisZ: 0, halfRoad: 5, sidewalk: 1.8 } as const

describe('the parking of a street at a lowered kerb', () => {
  const parking = createStreetParking({ THREE, scene: new THREE.Group(), frame: FRAME, inlets: [], driveways: [{ x0: 40, x1: 43.6, side: 0 }], seed: 4 })

  it('lays no ramp on the road: the access ramp belongs to the sidewalk, never to the lane (a tilted board with no ground behind it)', () => {
    expect(parking.drawn.root.children.filter((child) => Math.abs(child.rotation.x) > 1e-6)).toEqual([])
  })

  it('draws nothing in the gap of the kerb: only the bay paint is on the road, all of it flat', () => {
    parking.drawn.root.updateMatrixWorld(true)
    for (const child of parking.drawn.root.children) {
      const box = new THREE.Box3().setFromObject(child)
      expect(box.max.y, child.name).toBeLessThan(0.02)
    }
  })
})
