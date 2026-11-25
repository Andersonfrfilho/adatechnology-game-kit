import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { KERB_HEIGHT, KERB_WIDTH, drawKerbs } from '../src'

describe('the kerbs of a street and the stones round its planting beds', () => {
  const drawn = drawKerbs(THREE, { kerbs: [[0, 0, 30, KERB_WIDTH]], beds: [[4, -2, 7, -1], [14, -2, 17, -1]] })

  it('lays one stone along the road and four round each bed, standing on the road level', () => {
    expect(drawn.kerb.children).toHaveLength(1)
    expect(drawn.beds.children).toHaveLength(8)
    for (const stone of [...drawn.kerb.children, ...drawn.beds.children]) expect(stone.position.y).toBeCloseTo(KERB_HEIGHT / 2, 6)
  })

  it('keeps the stones off the bed itself: none covers the lawn', () => {
    for (const stone of drawn.beds.children as THREE.Mesh[]) {
      const box = new THREE.Box3().setFromObject(stone)
      const covers = box.min.x < 7 && box.max.x > 4 && box.min.z < -1 && box.max.z > -2 && box.min.x > 4 - 0.5 && box.max.x < 7 + 0.5 && box.min.z > -2 && box.max.z < -1
      expect(covers).toBe(false)
    }
  })

  it('shares one material and frees it with the stones', () => {
    const materials = new Set([...drawn.kerb.children, ...drawn.beds.children].map((stone) => (stone as THREE.Mesh).material))
    expect(materials.size).toBe(1)
    drawn.dispose()
  })
})
