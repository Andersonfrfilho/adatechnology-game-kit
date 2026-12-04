import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { SurfaceRay, SurfaceRayHit } from '@adatechnology/game-contracts'

import { createMarkFitter } from '../src/destructible/mark-fit'
import { HOLE_MIN_MARK } from '../src/hole-shape'
import type { BulletHoleShape } from '../src/hole-shape'

/** A flat panel at y = 0 that ends at x = EDGE: past it, a ray down meets nothing. */
const EDGE = 0.1
const panelRay = (ray: SurfaceRay): SurfaceRayHit | null => {
  const [x, y, z] = ray.origin
  if (ray.direction[1] >= 0 || x > EDGE) return null
  const distance = y / -ray.direction[1]
  return distance > ray.maxDistance ? null : { part: 'hood', point: [x, 0, z], normal: [0, 1, 0], distance, pathLen: 0.02 }
}
const fitter = createMarkFitter({
  vector: (x, y, z) => new THREE.Vector3(x, y, z),
  surfaceRay: panelRay,
  toWorld: (v) => [v.x, v.y, v.z],
  dirToWorld: (v) => [v.x, v.y, v.z],
})
const SMALL: BulletHoleShape = { style: 'round', boreDiameter: 0.001, markDiameter: HOLE_MIN_MARK / 2, dentDepth: 0, elongation: 1, petals: 0 }
/** The half size `holeDecal` draws a mark at. */
const drawnHalf = (shape: BulletHoleShape): number => (shape.fitted ? shape.markDiameter : Math.max(HOLE_MIN_MARK, shape.markDiameter)) / 2

describe('a bullet mark is fitted at the size it is drawn', () => {
  it('a mark under the smallest drawn size, hit near the edge of a panel, is drawn no wider than the panel left beside it', () => {
    const fromEdge = HOLE_MIN_MARK * 0.375
    const shape = fitter(SMALL, { point: new THREE.Vector3(EDGE - fromEdge, 0, 0), normal: new THREE.Vector3(0, 1, 0), along: new THREE.Vector3(1, -1, 0) })
    expect(shape.fitted).toBe(true)
    expect(drawnHalf(shape)).toBeLessThanOrEqual(fromEdge)
  })
  it('a mark that fits at the smallest drawn size is left as it is', () => {
    const shape = fitter(SMALL, { point: new THREE.Vector3(0, 0, 0), normal: new THREE.Vector3(0, 1, 0), along: new THREE.Vector3(1, -1, 0) })
    expect(shape).toBe(SMALL)
  })
})
