import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { cases } from './catalog-cases'

/**
 * Debris that fell together lies one on the other, never one inside the other: the catalog's drops (`catalog-cases`, a dozen fragments of a shape let go 5 cm apart in
 * height and 2 to 3 cm apart across, so they start overlapping, and settled for 4 s at 60 updates a second with the fragment system's fixed seed) end with no two
 * pieces sharing more than `OVERLAP_SHARE` of the smaller one's volume. Before the pile looked at the pieces moving in the same step, three pairs of chunks ended
 * inside each other (635 cm³ in all), which the z-fighting guard (§13) only saw once they lay exactly flat.
 */
const OVERLAP_SHARE = 0.01
const SHAPES = ['chunk', 'slab'] as const

/** The pairs of resting meshes of a settled case whose world boxes share more than `OVERLAP_SHARE` of the smaller box, as `i × j: cm³`. */
function overlaps(scene: THREE.Object3D): string[] {
  const boxes: THREE.Box3[] = []
  scene.traverse((node) => {
    if ((node as THREE.Mesh).isMesh && node.name !== 'floor' && !(node as THREE.InstancedMesh).isInstancedMesh) boxes.push(new THREE.Box3().setFromObject(node))
  })
  const volume = (box: THREE.Box3): number => {
    const size = box.getSize(new THREE.Vector3())
    return size.x * size.y * size.z
  }
  const found: string[] = []
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const shared = (boxes[i] as THREE.Box3).clone().intersect(boxes[j] as THREE.Box3)
      if (shared.isEmpty()) continue
      const common = volume(shared)
      if (common > OVERLAP_SHARE * Math.min(volume(boxes[i] as THREE.Box3), volume(boxes[j] as THREE.Box3))) found.push(`${i} × ${j}: ${(common * 1e6).toFixed(0)} cm³`)
    }
  }
  return found
}

describe('debris that fell together does not end inside itself', () => {
  for (const [id, build] of cases.filter(([id]) => SHAPES.some((shape) => id.startsWith(`${shape}/`)))) {
    it(`${id}: no two settled pieces overlap`, () => {
      expect(overlaps(build())).toEqual([])
    })
  }
})
