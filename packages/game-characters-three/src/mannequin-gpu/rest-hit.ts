import type { THREE_NS } from '../three'

/** A line that meets a body (world, `direction` a unit). */
export type MarkRay = { readonly origin: readonly [number, number, number]; readonly direction: readonly [number, number, number]; readonly radius: number }

type Point = readonly [number, number, number]
/** A point of the skin: in the world as the body is posed, and in the body's rest pose. */
export type RestHit = { readonly point: Point; readonly rest: Point; /** Metres along the ray. */ readonly distance: number; /** The joint that moves the skin there. */ readonly bone: number }

export type RestHitParams = {
  readonly geometry: THREE_NS.BufferGeometry
  /** The level of detail whose vertices are looked at. */
  readonly index: THREE_NS.BufferAttribute
  /** The bones as `packBones` writes them, and where the body's start. */
  readonly bones: Float32Array
  readonly boneOffset: number
  /** The body's place and turn, and where they start. */
  readonly root: Float32Array
  readonly rootOffset: number
  readonly ray: MarkRay
  /** Whether a vertex is off the body (a part it lost). */
  readonly isOff?: (vertex: number) => boolean
}

const FLOATS_PER_BONE = 12
const usedVertices = new WeakMap<THREE_NS.BufferAttribute, Uint32Array>()

const verticesOf = (index: THREE_NS.BufferAttribute): Uint32Array => {
  const known = usedVertices.get(index)
  if (known) return known
  const list = Uint32Array.from(new Set(Array.from(index.array)))
  usedVertices.set(index, list)
  return list
}

/** The bones of `vertex` blended by weight, 3 rows of 4. */
const blend = (params: RestHitParams, vertex: number, out: Float64Array): void => {
  const joints = params.geometry.getAttribute('gSkinIndex')
  const weights = params.geometry.getAttribute('gSkinWeight')
  out.fill(0)
  for (let k = 0; k < 4; k++) {
    const weight = weights.array[vertex * 4 + k]!
    if (weight === 0) continue
    const at = params.boneOffset + joints.array[vertex * 4 + k]! * FLOATS_PER_BONE
    for (let n = 0; n < FLOATS_PER_BONE; n++) out[n]! += weight * params.bones[at + n]!
  }
}

/** Where a line first meets the skin of a body drawn on the GPU: the level's triangles, posed as the shader poses them (once a hit, never once a frame). */
let posed = new Float32Array(0)
export const restHitOf = (params: RestHitParams): RestHit | null => {
  const { root, rootOffset, ray } = params
  const [rx, ry, rz, yaw] = [root[rootOffset]!, root[rootOffset + 1]!, root[rootOffset + 2]!, root[rootOffset + 3]!]
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  // the line in the body's own frame
  const wx = ray.origin[0] - rx
  const wz = ray.origin[2] - rz
  const ox = cos * wx - sin * wz
  const oy = ray.origin[1] - ry
  const oz = sin * wx + cos * wz
  const dx = cos * ray.direction[0] - sin * ray.direction[2]
  const dy = ray.direction[1]
  const dz = sin * ray.direction[0] + cos * ray.direction[2]
  const position = params.geometry.getAttribute('position')
  const m = new Float64Array(FLOATS_PER_BONE)
  if (posed.length < position.count * 3) posed = new Float32Array(position.count * 3)
  const p = posed
  for (const vertex of verticesOf(params.index)) {
    blend(params, vertex, m)
    const x = position.getX(vertex)
    const y = position.getY(vertex)
    const z = position.getZ(vertex)
    p[vertex * 3] = m[0]! * x + m[1]! * y + m[2]! * z + m[3]! - ox
    p[vertex * 3 + 1] = m[4]! * x + m[5]! * y + m[6]! * z + m[7]! - oy
    p[vertex * 3 + 2] = m[8]! * x + m[9]! * y + m[10]! * z + m[11]! - oz
  }
  const list = params.index.array
  let first = Infinity
  let at = -1
  let u = 0
  let v = 0
  for (let t = 0; t + 2 < list.length; t += 3) {
    const a = list[t]! * 3
    const b = list[t + 1]! * 3
    const c = list[t + 2]! * 3
    const e1x = p[b]! - p[a]!, e1y = p[b + 1]! - p[a + 1]!, e1z = p[b + 2]! - p[a + 2]!
    const e2x = p[c]! - p[a]!, e2y = p[c + 1]! - p[a + 1]!, e2z = p[c + 2]! - p[a + 2]!
    const qx = dy * e2z - dz * e2y, qy = dz * e2x - dx * e2z, qz = dx * e2y - dy * e2x
    const det = e1x * qx + e1y * qy + e1z * qz
    if (Math.abs(det) < 1e-12) continue
    const su = -(p[a]! * qx + p[a + 1]! * qy + p[a + 2]! * qz) / det
    if (su < 0 || su > 1) continue
    const rx1 = -p[a + 1]! * e1z + p[a + 2]! * e1y, ry1 = -p[a + 2]! * e1x + p[a]! * e1z, rz1 = -p[a]! * e1y + p[a + 1]! * e1x
    const sv = (dx * rx1 + dy * ry1 + dz * rz1) / det
    if (sv < 0 || su + sv > 1) continue
    const along = (e2x * rx1 + e2y * ry1 + e2z * rz1) / det
    if (along < 0 || along >= first || params.isOff?.(list[t]!)) continue
    first = along
    at = t
    u = su
    v = sv
  }
  if (at < 0) return null
  const [a, b, c] = [list[at]!, list[at + 1]!, list[at + 2]!]
  const w = 1 - u - v
  const restOf = (k: number): number => w * position.array[a * 3 + k]! + u * position.array[b * 3 + k]! + v * position.array[c * 3 + k]!
  const corner = w >= u && w >= v ? a : u >= v ? b : c
  const weights = params.geometry.getAttribute('gSkinWeight').array
  let heaviest = 0
  for (let k = 1; k < 4; k++) if (weights[corner * 4 + k]! > weights[corner * 4 + heaviest]!) heaviest = k
  return {
    rest: [restOf(0), restOf(1), restOf(2)],
    point: [ray.origin[0] + ray.direction[0] * first, ray.origin[1] + ray.direction[1] * first, ray.origin[2] + ray.direction[2] * first],
    distance: first,
    bone: params.geometry.getAttribute('gSkinIndex').array[corner * 4 + heaviest]!,
  }
}
