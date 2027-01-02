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

describe('the bays\' lines at a street with a gutter', () => {
  it('start past the gutter, on the road, never over the concrete that rises to the kerb', () => {
    const gutter = 0.5
    const { root } = createStreetParking({ THREE, scene: new THREE.Group(), frame: { ...FRAME, gutter }, inlets: [], driveways: [], seed: 4 }).drawn
    root.updateMatrixWorld(true)
    const across = root.children.filter((child) => Math.abs((child as THREE.Mesh).scale.x - 0.1) < 1e-6)
    expect(across.length).toBeGreaterThan(0)
    for (const line of across) {
      const box = new THREE.Box3().setFromObject(line)
      const kerb = box.min.z < 0 ? -FRAME.halfRoad : FRAME.halfRoad
      expect(Math.abs(box.min.z - kerb) >= gutter - 1e-6 || Math.abs(box.max.z - kerb) >= gutter - 1e-6).toBe(true)
      expect(Math.min(Math.abs(box.min.z - kerb), Math.abs(box.max.z - kerb))).toBeGreaterThanOrEqual(gutter - 1e-6)
    }
  })
})
