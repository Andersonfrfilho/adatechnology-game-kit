import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { denseLinear } from '../../game-destruction/tests/helpers/dense-linear'
import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'

/**
 * What a frame lets go when it loses a foot is told from the change itself (½ dᵀ K d + dᵀ (K u - L)), not as the difference of two potentials each a joule or more against
 * the millijoules let go. Told that way, the last digits were the order of the sums: the large wardrobe that loses a foot let go 3.3 mJ, and its sparse and dense solves
 * were 1.5e-6 of it apart on Node 22 and 4.5e-6 on Node 24, so how fast it falls over passed the catalogue's test on one Node and failed it on the other.
 */
describe('the energy a frame lets go when it loses a foot', () => {
  it('is the same on the sparse and the dense solve, to the digits the solves share (the large wardrobe, a foot lost)', () => {
    const catalog = defaultFurnitureCatalog()
    const made = furnitureSpec(THREE, 'wardrobe_large', { catalog, document: fakeDocument, options: { chairs: false } })
    const world = createDestruction()
    const id = world.add(made.spec, { id: 'wardrobe_large' })
    const sparse = world.assemblyFlex(id, { lost: ['wood_2_b1'] })
    const dense = world.assemblyFlex(id, { lost: ['wood_2_b1'], linear: denseLinear })
    expect(sparse && dense).toBeTruthy()
    const released = sparse!.released
    expect(released).toBeGreaterThan(1e-3)
    expect(Math.abs(released - dense!.released) / released).toBeLessThan(5e-7)
    expect(Math.abs(sparse!.spin!.rate - dense!.spin!.rate) / sparse!.spin!.rate).toBeLessThan(5e-7)
  })
})
