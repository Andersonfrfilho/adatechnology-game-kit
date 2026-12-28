import { markShared } from '@adatechnology/game-shapes-three'
import type * as THREE_NS from 'three'
import type { DrawnSolid } from './drawn-solids'
import type { ModelKit, Parent } from './kit'

// The furniture of a shotgun as one closed solid through cross sections along the gun (x from the butt to the muzzle, y up), metres.

const PI = Math.PI
/** Points round one cross section, and how square it is (1: an ellipse; less: nearer a box with rounded corners): the furniture's, and the machined receiver's. */
const AROUND = 16
export const SQUARE = 0.6
export const MACHINED = 0.22
/** One cross section: where along the loft, its two faces across it and its width (z). */
export type Section = readonly [at: number, low: number, high: number, width: number]

const geometries = new WeakMap<ModelKit, Map<string, THREE_NS.BufferGeometry>>()

/** A closed solid through the cross sections, which run along x (`low`, `high` are y). */
function loft(kit: ModelKit, sections: readonly Section[], square: number, owner: string): THREE_NS.BufferGeometry {
  const cache = geometries.get(kit) ?? new Map<string, THREE_NS.BufferGeometry>()
  geometries.set(kit, cache)
  const key = `${owner}${square}:${sections.join(';')}`
  const cached = cache.get(key)
  if (cached) return cached
  const { THREE } = kit
  const round = (value: number): number => Math.sign(value) * Math.abs(value) ** square
  const rings = sections.map(([at, low, high, width]) =>
    Array.from({ length: AROUND }, (_, i): [number, number, number] => {
      const turn = (i * 2 * PI) / AROUND
      const across = (low + high) / 2 + ((high - low) / 2) * round(Math.cos(turn))
      const z = (width / 2) * round(Math.sin(turn))
      return [at, across, z]
    }),
  )
  const positions: number[] = []
  const index: number[] = []
  // wound so that the faces look outward
  const face = (a: number, b: number, c: number): void => void index.push(a, c, b)
  for (const ring of rings) for (const point of ring) positions.push(...point)
  for (let s = 0; s + 1 < rings.length; s++) {
    for (let i = 0; i < AROUND; i++) {
      const a = s * AROUND + i, b = s * AROUND + ((i + 1) % AROUND), c = a + AROUND, d = b + AROUND
      face(a, c, b)
      face(b, c, d)
    }
  }
  // the two ends are flat, with their own corners so that their edges stay sharp
  for (const [ring, outward] of [[rings[0]!, -1], [rings[rings.length - 1]!, 1]] as const) {
    const first = positions.length / 3
    for (const point of ring) positions.push(...point)
    const middle = ring.reduce((sum, p) => [sum[0] + p[0] / AROUND, sum[1] + p[1] / AROUND, sum[2] + p[2] / AROUND], [0, 0, 0])
    positions.push(...middle)
    const centre = first + AROUND
    for (let i = 0; i < AROUND; i++) {
      const a = first + i, b = first + ((i + 1) % AROUND)
      if (outward < 0) face(centre, a, b)
      else face(centre, b, a)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  markShared(geometry)
  cache.set(key, geometry)
  return geometry
}

/** The longest block a stock is cut in, metres. */
const BLOCK = 0.015

/** The loft as blocks, each of the profile's height at its middle. */
const blocksOf = (sections: readonly Section[]): DrawnSolid[] =>
  sections.slice(1).flatMap(([to, low2, high2, width2], i) => {
    const [from, low1, high1, width1] = sections[i]!
    const count = Math.max(1, Math.ceil((to - from) / BLOCK))
    return Array.from({ length: count }, (_, n): DrawnSolid => {
      const share = (n + 0.5) / count
      const mix = (a: number, b: number): number => a + (b - a) * share
      const low = mix(low1, low2), high = mix(high1, high2)
      const at = from + (to - from) * share, across = (low + high) / 2, long = (to - from) / count / 2, tall = (high - low) / 2, wide = mix(width1, width2) / 2
      return { center: [at, across, 0], half: [long, tall, wide], rotation: [0, 0, 0, 1] }
    })
  })

export function solid(kit: ModelKit, parent: Parent, sections: readonly Section[], material: THREE_NS.Material, square = SQUARE, /** Whose piece it is, where two guns have one of the same profile: each keeps its own geometry (a measure taken of one is left on it). */ owner = ''): THREE_NS.Mesh {
  const mesh = new kit.THREE.Mesh(loft(kit, sections, square, owner), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  // the box of the whole stock would be mostly air: what the hands and the body meet is the profile, in blocks
  mesh.userData.solids = blocksOf(sections)
  parent.add(mesh)
  return mesh
}

/** The underside of a loft at x. */
export function underOf(sections: readonly Section[], x: number): number {
  const next = Math.max(1, sections.findIndex(([at]) => at >= x))
  const [a, b] = [sections[next - 1]!, sections[next]!]
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])
}
