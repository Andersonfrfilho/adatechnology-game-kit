import { describe, expect, it } from 'vitest'

import { CLEARANCE, separateSheets } from '../src/mannequin/anatomy/separate'

/** Two squares 10 cm wide facing +z, the first at z = 0 and the second `gap` below it (its muscle's centroid below both, so +z is outward for both). */
const sheets = (gap: number, depths: readonly [number, number]) => {
  const square = (z: number): number[] => [0, 0, z, 0.1, 0, z, 0.1, 0.1, z, 0, 0.1, z]
  const positions = new Float32Array([...square(0), ...square(-gap)])
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]
  const owner = [0, 0, 0, 0, 1, 1, 1, 1]
  const centroids = [0.05, 0.05, -0.1, 0.05, 0.05, -0.1]
  return { positions, indices, owner, centroids, depths }
}
const zOf = (positions: Float32Array, v: number): number => positions[v * 3 + 2]!

describe('anatomy: sheets flush on each other (§13)', () => {
  it('pushes the face behind CLEARANCE into its muscle, and leaves the one in front', () => {
    const mesh = sheets(0.0004, [Number.NaN, Number.NaN])
    expect(separateSheets(mesh)).toBeGreaterThan(0)
    for (let v = 0; v < 4; v++) expect(zOf(mesh.positions, v)).toBe(0)
    for (let v = 4; v < 8; v++) expect(zOf(mesh.positions, v)).toBeCloseTo(-0.0004 - CLEARANCE, 6)
  })

  it('goes by the declared depth: the deeper muscle goes in even when it is the one in front', () => {
    const mesh = sheets(0.0004, [1, 2])
    separateSheets(mesh)
    for (let v = 4; v < 8; v++) expect(zOf(mesh.positions, v), 'the superficial one (the lower sheet) stays').toBeCloseTo(-0.0004, 6)
    for (let v = 0; v < 4; v++) expect(zOf(mesh.positions, v), 'the deeper one (the upper sheet) goes in, along its own inward').toBeCloseTo(-CLEARANCE, 6)
  })

  it('leaves faces already apart by more than the depth buffer tells', () => {
    const mesh = sheets(0.01, [Number.NaN, Number.NaN])
    expect(separateSheets(mesh)).toBe(0)
    expect(zOf(mesh.positions, 4)).toBeCloseTo(-0.01, 6)
  })
})
