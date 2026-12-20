// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { KERB_WIDTH } from '@adatechnology/game-urban-three'

import { attachStreetStretch, drawStreetKerbs } from '../src'

const boundsOf = (object: THREE.Object3D): THREE.Box3 => {
  object.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(object)
}

describe('a bare stretch of street (no world, no lot)', () => {
  it('lays the asphalt and the two kerbs of attachStreet where the frame says, and takes them all away', () => {
    const scene = new THREE.Scene()
    const frame = { x0: -4, x1: 16, axisZ: 6, halfRoad: 3.5 }
    const stretch = attachStreetStretch({ THREE, scene, frame, seed: 1 })
    expect(stretch.root.parent).toBe(scene)
    const box = boundsOf(stretch.root)
    // along x from x0 to x1; across, the road and a kerb stone on each edge
    expect(box.min.x).toBeCloseTo(frame.x0, 2)
    expect(box.max.x).toBeCloseTo(frame.x1, 2)
    expect(box.min.z).toBeCloseTo(frame.axisZ - frame.halfRoad - KERB_WIDTH, 2)
    expect(box.max.z).toBeCloseTo(frame.axisZ + frame.halfRoad + KERB_WIDTH, 2)
    // the asphalt lies 2 mm over a floor at 0 (rule 13), the kerb stands on it
    expect(box.min.y).toBeGreaterThanOrEqual(0)
    // the kerbs are the ones attachStreet lays for the same frame
    const kerbs = drawStreetKerbs(THREE, { ...frame, sidewalk: 0 })
    const own = stretch.root.children.find((child) => child.name === kerbs.kerb.name)!
    expect(boundsOf(own).equals(boundsOf(kerbs.kerb))).toBe(true)
    kerbs.dispose()
    const geometries: THREE.BufferGeometry[] = []
    stretch.root.traverse((object) => {
      if (object instanceof THREE.Mesh) geometries.push(object.geometry as THREE.BufferGeometry)
    })
    expect(geometries.length).toBeGreaterThan(2)
    let freed = 0
    for (const geometry of geometries) geometry.addEventListener('dispose', () => freed++)
    stretch.dispose()
    expect(stretch.root.parent).toBeNull()
    expect(scene.children).toHaveLength(0)
    expect(freed).toBeGreaterThanOrEqual(geometries.length)
  })

  it('breaks the near kerb at a lowered kerb, as the street of a lot does', () => {
    const frame = { x0: 0, x1: 20, axisZ: 0, halfRoad: 4, sidewalk: 2 }
    const whole = drawStreetKerbs(THREE, frame)
    const broken = drawStreetKerbs(THREE, frame, { gaps: [{ x0: 8, x1: 11, side: 0 }] })
    expect(broken.kerb.children.length).toBe(whole.kerb.children.length + 1)
    whole.dispose()
    broken.dispose()
  })
})
