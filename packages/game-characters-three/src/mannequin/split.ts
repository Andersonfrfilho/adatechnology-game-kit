import type { THREE_NS, Three } from '../three'

/** A vertex of the surface being cut: position then normal. */
type Vertex = readonly [number, number, number, number, number, number]
/** A half-space: the signed distance of a vertex to its plane, zero or more inside. */
export type HalfSpace = (v: Vertex) => number

const between = (a: Vertex, b: Vertex, t: number): Vertex => {
  const n: [number, number, number] = [a[3] + (b[3] - a[3]) * t, a[4] + (b[4] - a[4]) * t, a[5] + (b[5] - a[5]) * t]
  const length = Math.hypot(...n) || 1
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, n[0] / length, n[1] / length, n[2] / length]
}

/** Sutherland-Hodgman: the part of a convex polygon inside the half-space, the cut edge on its plane. */
const clip = (polygon: readonly Vertex[], side: HalfSpace): Vertex[] => {
  const out: Vertex[] = []
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!
    const da = side(a)
    const db = side(b)
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) out.push(between(a, b, da / (da - db)))
  })
  return out
}

/**
 * The parts of an indexed, lit surface that lie in any of the `regions` (each one the intersection of half-spaces), as a new surface: triangles cut exactly on the planes, the
 * normals kept from the whole surface so two pieces cut from it shade as one where they meet.
 */
export const cutSurface = (THREE: Three, source: THREE_NS.BufferGeometry, regions: readonly (readonly HalfSpace[])[]): THREE_NS.BufferGeometry => {
  const position = source.getAttribute('position')
  const normal = source.getAttribute('normal')
  const index = source.getIndex()!
  const vertex = (k: number): Vertex => {
    const i = index.getX(k)
    return [position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i)]
  }
  const positions: number[] = []
  const normals: number[] = []
  for (let k = 0; k < index.count; k += 3) {
    const triangle = [vertex(k), vertex(k + 1), vertex(k + 2)]
    for (const region of regions) {
      const polygon = region.reduce<Vertex[]>((rest, side) => (rest.length ? clip(rest, side) : rest), triangle)
      for (let t = 1; t < polygon.length - 1; t++) {
        const [a, b, c] = [polygon[0]!, polygon[t]!, polygon[t + 1]!]
        const area = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
        if (area < 1e-12) continue
        for (const v of [a, b, c]) {
          positions.push(v[0], v[1], v[2])
          normals.push(v[3], v[4], v[5])
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}
