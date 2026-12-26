import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { loadAnatomy } from '../src/mannequin/anatomy/load'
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

/** The mean thickness of a closed surface (metres): twice its volume over its area; below zero inside out. */
const meanThickness = (positions: Uint16Array, indices: Uint16Array, min: readonly number[], max: readonly number[]): number => {
  const at = (v: number): Vector3 => new Vector3(...([0, 1, 2].map((k) => min[k]! + (positions[v * 3 + k]! / 65535) * (max[k]! - min[k]!)) as [number, number, number]))
  let volume = 0
  let area = 0
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = [at(indices[k]!), at(indices[k + 1]!), at(indices[k + 2]!)]
    const normal = b.sub(a).cross(c.sub(a))
    area += normal.length() / 2
    volume += a.dot(normal) / 6
  }
  return (2 * volume) / area
}

describe('anatomy: the asset\'s pieces', () => {
  it('none is inside out or folded flat (the generator\'s parting left the diaphragm at -1.5 mm and the teres major at 0.3)', async () => {
    const { asset, data } = await loadAnatomy()
    // the thinnest true piece is the hyoid, 1.54 mm
    const flat = asset.pieces.flatMap(({ id, offset, vertices, triangles, min, max }) => {
      const bytes = data.slice(offset, offset + vertices * 6 + triangles * 6)
      const thickness = meanThickness(new Uint16Array(bytes.buffer, 0, vertices * 3), new Uint16Array(bytes.buffer, vertices * 6), min, max)
      return thickness >= 0.0015 ? [] : [`${id}: ${(thickness * 1000).toFixed(2)} mm`]
    })
    expect(flat).toEqual([])
  })
})
