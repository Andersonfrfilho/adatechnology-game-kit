/**
 * What stands on a car's roof (the base of the antenna's fin) stands on the roof the shell draws, not on the line the roof
 * is drawn from: `roofAt` is that line, and the shell rounds it off towards the rear glass, so a piece set on the line floats over the rounded end.
 */
import type { BufferGeometry, Mesh, Vector3 } from 'three'
import type { Surf } from './surface-types'

/** The base of the antenna's fin: half its length and width (just inside the fin's own, 0.1 by 0.028), and how far it reaches into the fin, metres. */
export const FIN_BASE_HALF_LENGTH = 0.097
export const FIN_BASE_HALF_WIDTH = 0.026
export const FIN_BASE_INTO_FIN = 0.002
export const FIN_BASE_SEGMENTS = 20
/** How far a foot is set into the roof, metres: clear of the roof face's plane (within a millimetre they would fight), never through its skin. */
const FOOT_INTO_ROOF = 0.003
/** Height a probe starts from, over any roof of the fleet, metres. */
const PROBE_FROM = 6

/** The top of the drawn roof at (x, z) in the vehicle's frame. */
export type RoofTop = (x: number, z: number) => number

export type RoofTopParams = {
  /** The roof shell, read by its own triangles (`mkSurf`): made on the first probe, since most builds stand nothing on the roof. */
  readonly roof: () => Surf
  readonly vector: (x: number, y: number, z: number) => Vector3
  /** Where no triangle is met (a probe off the shell): the line the roof is drawn from. */
  readonly fallback: (x: number) => number
}

export function roofTopOf({ roof, vector, fallback }: RoofTopParams): RoofTop {
  const down = vector(0, -1, 0)
  let surface: Surf | undefined
  return (x, z) => (surface ??= roof()).hit(vector(x, PROBE_FROM, z), down)?.p.y ?? fallback(x)
}

export type RoofBaseParams = {
  readonly top: RoofTop
  /** Where the base stands (its centre), its half extents along the car and across it, and the height its top reaches, in the vehicle's frame. */
  readonly x: number
  readonly z: number
  readonly halfLength: number
  readonly halfWidth: number
  readonly height: number
  readonly vector: (x: number, y: number, z: number) => Vector3
  /** A unit upright cylinder (radius 1, height 1, centred): its lower ring becomes the foot, its upper ring the top. */
  readonly geometry: BufferGeometry
}

/** A base standing on the roof, in the vehicle's frame: its foot follows the drawn roof point by point, set a hair into it, so it never floats nor goes through. */
export function roofBase({ top, x, z, halfLength, halfWidth, height, vector, geometry }: RoofBaseParams): BufferGeometry {
  const pos = geometry.attributes.position
  const at = vector(0, 0, 0)
  for (let i = 0; i < pos.count; i++) {
    at.fromBufferAttribute(pos, i)
    const px = x + at.x * halfLength
    const pz = z + at.z * halfWidth
    pos.setXYZ(i, px, at.y < 0 ? top(px, pz) - FOOT_INTO_ROOF : height, pz)
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}

export type RoofFootParams = {
  readonly top: RoofTop
  readonly x: number
  readonly z: number
  readonly vector: (x: number, y: number, z: number) => Vector3
}

/** The foot of a rod standing on the roof (an antenna): on the drawn roof at (x, z), set a hair into it, never on the line the roof is drawn from plus a guess. */
export function roofFoot({ top, x, z, vector }: RoofFootParams): Vector3 {
  return vector(x, top(x, z) - FOOT_INTO_ROOF, z)
}

/** Marks a piece that stands on the roof: the fleet's guard checks that its base meets the roof. */
export function markRoofMount<T extends Mesh>(mesh: T): T {
  mesh.userData.roofMount = true
  return mesh
}
