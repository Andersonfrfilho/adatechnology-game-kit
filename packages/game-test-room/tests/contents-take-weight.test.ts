import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { takeContents } from '../src/contents-take'
import type { ContentsHit } from '../src/contents-take'

/** A drawn stack of `size` hanging from a shelf, as the furniture draws what is inside it. */
const stack = (size: [number, number, number]): ContentsHit => {
  const shelf = new THREE.Group()
  const node = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial())
  node.userData.contents = { item: 'mystery_crate' }
  shelf.add(node)
  shelf.updateMatrixWorld(true)
  return { node, tag: { item: 'mystery_crate' }, point: [0, 0, 0], distance: 1 }
}

describe('what comes out of a piece the catalogue does not know is weighed by its drawing', () => {
  it('a small stack is light and goes in one hand; a big one weighs its volume and takes two', () => {
    const small = takeContents(THREE, stack([0.06, 0.1, 0.06]), undefined)
    expect(small.physical?.weightKg).toBeCloseTo(0.06 * 0.1 * 0.06 * 500, 5)
    expect(small.hands).toBe(1)
    const big = takeContents(THREE, stack([0.5, 0.4, 0.4]), undefined)
    expect(big.physical?.weightKg).toBeCloseTo(40, 3)
    expect(big.physical?.size[0]).toBeCloseTo(0.5, 5)
    expect(big.hands).toBe(2)
  })
})
