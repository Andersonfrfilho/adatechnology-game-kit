import { describe, expect, it } from 'vitest'

import { limitSurfaceOfCage, radiiAlong, sectionOf, turningOf } from './helpers/crotch-measure'

/**
 * What the crotch guards read from the limit surface, checked on a surface whose curvature is known: a paraboloid z = (x^2 + y^2) / (2 R) with R = 10 cm. The limit of a cubic B-spline over
 * control points on a quadratic is that quadratic (the control points of the cage lie on it, each limit point is the same quadratic raised by a constant), so the curvature at the apex is
 * exactly 1 / R. (A sphere would not do: the limit of points on a sphere ripples by a millimetre, which at a 7.5 mm window is 20 % of the radius.)
 */
const R = 0.1
const paraboloid = () => {
  const n = 24
  const h = 0.005
  const positions: number[] = []
  const quads: number[] = []
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const [x, y] = [(i - n / 2) * h, (j - n / 2) * h]
      positions.push(x, y, (x * x + y * y) / (2 * R))
    }
  }
  const at = (i: number, j: number): number => i * (n + 1) + j
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) quads.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1))
  return { positions, quads }
}

describe('the limit surface readings of the crotch guards, on a paraboloid of radius of curvature 10 cm at its apex', () => {
  const { positions, quads } = paraboloid()
  const surface = limitSurfaceOfCage(quads, positions, 2)

  it('points the normals up, the way the cage winds (the surface is tilted up to 30 degrees at its edge)', () => {
    for (let v = 0; v < surface.positions.length / 3; v++) if (!Number.isNaN(surface.normals[v * 3]!)) expect(surface.normals[v * 3 + 2]!).toBeGreaterThan(0.7)
  })

  it('reads the normal to turn 1 / R radians per metre (5.73 degrees per centimetre) along the vertical near the apex', () => {
    const field = turningOf(surface, (x, y) => Math.abs(x) < 0.015 && Math.abs(y) < 0.015)
    expect(field.length).toBeGreaterThan(100)
    for (const q of field) expect(q.value).toBeCloseTo(180 / Math.PI / 100 / R, 0)
  })

  it('cuts the apex section in one open polyline and reads its radius of curvature as R with a 7.5 mm window', () => {
    const cuts = sectionOf(surface, 0, 0.0001)
    expect(cuts).toHaveLength(1)
    expect(cuts[0]!.closed).toBe(false)
    const reads = radiiAlong(cuts[0]!.points, 0.0075, false).filter((q) => Math.abs(q.at[1]) < 0.01)
    expect(reads.length).toBeGreaterThan(10)
    for (const q of reads) expect(q.value / R).toBeGreaterThan(0.97)
    for (const q of reads) expect(q.value / R).toBeLessThan(1.03)
  })

  it('reads a closed section of a circle as its radius, wrapping round the start', () => {
    const circle = Array.from({ length: 360 }, (_, i) => [0.05 * Math.cos((i * 2 * Math.PI) / 360), 0.05 * Math.sin((i * 2 * Math.PI) / 360), 0] as const)
    const reads = radiiAlong(circle, 0.0075, true)
    expect(reads.length).toBeGreaterThan(160)
    for (const q of reads) expect(q.value).toBeCloseTo(0.05, 3)
  })

  it('reads an open polyline only where both points of the window exist, and a right-angle kink as its window over twice the sine of 45 degrees', () => {
    const corner = [[-0.02, 0, 0], [-0.01, 0, 0], [0, 0, 0], [0, 0.01, 0], [0, 0.02, 0]] as const
    const reads = radiiAlong(corner, 0.0075, false)
    expect(reads.every((q) => q.at[0] >= -0.0125 - 1e-9 && q.at[1] <= 0.0125 + 1e-9)).toBe(true)
    expect(Math.min(...reads.map((q) => q.value))).toBeCloseTo(0.0075 / (2 * Math.sin(Math.PI / 4)), 4)
  })
})
