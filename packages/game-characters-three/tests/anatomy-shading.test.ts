import { describe, expect, it } from 'vitest'

import { shadeBone } from '../src/mannequin/anatomy/shading'

/** A grid of `n` x `n` quads in the plane z = height(x, y), 2 triangles each, facing +z, with the seam column duplicated (as a piece cut along a seam would be). */
const grid = (n: number, height: (x: number, y: number) => number): { positions: number[]; indices: number[] } => {
  const positions: number[] = []
  const indices: number[] = []
  const at = (i: number, j: number): number => j * (n + 1) + i
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) positions.push(i / n, j / n, height(i / n, j / n))
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) indices.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1))
  // a seam: the vertices of the column i = n / 2 are repeated for the triangles right of it
  const seam = n / 2
  const copy = new Map<number, number>()
  for (let j = 0; j <= n; j++) {
    copy.set(at(seam, j), positions.length / 3)
    positions.push(positions[at(seam, j) * 3]!, positions[at(seam, j) * 3 + 1]!, positions[at(seam, j) * 3 + 2]!)
  }
  for (let k = 0; k < indices.length; k += 3) {
    const cx = (positions[indices[k]! * 3]! + positions[indices[k + 1]! * 3]! + positions[indices[k + 2]! * 3]!) / 3
    if (cx > seam / n) for (let c = 0; c < 3; c++) indices[k + c] = copy.get(indices[k + c]!) ?? indices[k + c]!
  }
  return { positions, indices }
}

describe('anatomy: the bones\' baked shading', () => {
  it('keeps the normal smooth across a seam where the surface is smooth', () => {
    const { positions, indices } = grid(10, (x, y) => 0.1 * Math.sin(3 * x) * Math.cos(2 * y))
    const { normals } = shadeBone(positions, indices)
    for (let v = 0; v < positions.length / 3; v++) {
      const [x, y] = [positions[v * 3]!, positions[v * 3 + 1]!]
      // the exact normal of the surface z = h(x, y)
      const hx = 0.3 * Math.cos(3 * x) * Math.cos(2 * y)
      const hy = -0.2 * Math.sin(3 * x) * Math.sin(2 * y)
      const length = Math.hypot(hx, hy, 1)
      const dot = (-hx * normals[v * 3]! - hy * normals[v * 3 + 1]! + normals[v * 3 + 2]!) / length
      expect(dot, `vertex ${v} at ${x}, ${y}`).toBeGreaterThan(0.99)
    }
  })

  it('darkens a hollow and leaves a crest and a plane at the albedo', () => {
    const pit = shadeBone(...(Object.values(grid(12, (x, y) => -0.08 * Math.exp(-((x - 0.5) ** 2 + (y - 0.5) ** 2) / 0.01))) as [number[], number[]]))
    const bump = shadeBone(...(Object.values(grid(12, (x, y) => 0.08 * Math.exp(-((x - 0.5) ** 2 + (y - 0.5) ** 2) / 0.01))) as [number[], number[]]))
    const plane = shadeBone(...(Object.values(grid(12, () => 0)) as [number[], number[]]))
    const centre = (6 * 13 + 6) * 3
    expect(pit.colors[centre]!, 'the pit is darker').toBeLessThan(0.9)
    // browner as it darkens: the blue falls further than the red
    expect(pit.colors[centre + 2]!).toBeLessThan(pit.colors[centre]!)
    expect(bump.colors[centre]!, 'the bump keeps the albedo').toBe(1)
    expect(Math.min(...plane.colors), 'a plane keeps the albedo').toBe(1)
  })
})
