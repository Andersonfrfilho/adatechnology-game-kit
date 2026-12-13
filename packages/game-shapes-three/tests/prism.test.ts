import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { prismGeometry } from '../src'

describe('prismGeometry draws a prism part where the destruction world holds it', () => {
  it('half a 1 m sheet cut along its diagonal: its outline in x-z, its height about y, nothing in the cut corner', () => {
    const geometry = prismGeometry(THREE, { outline: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]], height: 0.07 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(box.min.y).toBeCloseTo(-0.035, 9)
    expect(box.max.y).toBeCloseTo(0.035, 9)
    expect(box.min.x).toBeCloseTo(-0.5, 9)
    expect(box.max.z).toBeCloseTo(0.5, 9)
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) expect(position.getX(i) + position.getZ(i)).toBeLessThanOrEqual(1e-9)
    geometry.dispose()
  })
})
