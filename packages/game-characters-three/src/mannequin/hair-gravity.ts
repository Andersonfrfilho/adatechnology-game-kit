import type { THREE_NS } from '../three'
import { smooth } from './loft'

/**
 * Hair that hangs (the curtain of a long cut, a tail) falls with gravity when the head turns. It is drawn at rest in the head's frame; here every hanging lock is a chain of nodes
 * (a polyline from its root on the head to its end), and the pieces of the surface that hang from the chain are the vertices attached to a node with the offset they had at rest.
 * Nothing is simulated in time: a lock rests, so each frame its shape is the one it takes in the gravity of that frame (a closed form), which needs no step and keeps no state but the
 * last gravity it was shaped for.
 *
 * The lock follows the head near its root and the pull of gravity takes over along it: a segment's direction is the rest direction turned by the change of gravity (in the head's frame)
 * by a share that grows with the distance from the root, in `BEND_LENGTH` of the head's height, the length over which a hair bends under its own weight (the cantilever length
 * (E I / w)^(1/3) of a hair: E about 4 GPa, 80 micrometres thick, 1.3 g/cm3, gives 5 cm, over a head 23 cm high; Robbins, "Chemical and Physical Behavior of Human Hair"). The
 * nodes are kept out of the skull (a lock lies over the head it falls on, not through it). Everything works in buffers made once; `follow` allocates nothing.
 */
export const BEND_LENGTH = 0.22
/** The change of the gravity's direction (in the head's frame) under which the hair is not shaped again. */
const GRAVITY_STEP = 1e-3
/** Where 1 + cos of a turn is too small to turn about: a lock turned right round turns about an arbitrary axis. */
const OPPOSITE = 1e-4

/** The chains and what hangs from them, filled by the drawing of a cut. */
export type HairHang = {
  /** Rest position of every node, xyz. */
  readonly nodeRest: Float32Array
  /** Per node: the length from the node before it in its chain (0 for the root), and the unit direction of that segment at rest, xyz. */
  readonly nodeSegment: Float32Array
  readonly nodeDirection: Float32Array
  /** Per chain: its first node and how many nodes it has. */
  readonly chainFirst: Int32Array
  readonly chainCount: Int32Array
  /** Per hanging vertex: the vertex, its node and its offset from the node at rest, xyz. */
  readonly vertex: Int32Array
  readonly vertexNode: Int32Array
  readonly vertexOffset: Float32Array
  /** The bend length in metres (BEND_LENGTH of the head's height) and how far the nodes keep from the skull's ellipsoid. */
  readonly bendLength: number
  readonly clearance: number
}
/** The skull the hanging hair must not enter: an ellipsoid at x = 0, z = 0, in the head's frame. */
export type HairSkull = { readonly cy: number; readonly semi: readonly [number, number, number] }

export type HairGravity = {
  /**
   * The pull of gravity in the head's frame (a unit vector, xyz), written by the caller before `follow`. It is a buffer and not three arguments: a number passed to a function the optimiser
   * did not inline is a heap number (16 bytes), and so is a number stored in a variable of a closure, in every frame the head moves.
   */
  readonly gravity: Float64Array
  /** Shapes the hair for the pull in `gravity`; false when it was already shaped for this one. */
  follow(): boolean
}

/** The normals of an indexed triangle surface, in the buffer given (no allocation). */
const normalsInto = (position: Float32Array, index: ArrayLike<number>, normal: Float32Array): void => {
  normal.fill(0)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3
    const b = index[t + 1]! * 3
    const c = index[t + 2]! * 3
    const ux = position[b]! - position[a]!
    const uy = position[b + 1]! - position[a + 1]!
    const uz = position[b + 2]! - position[a + 2]!
    const vx = position[c]! - position[a]!
    const vy = position[c + 1]! - position[a + 1]!
    const vz = position[c + 2]! - position[a + 2]!
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    normal[a] = normal[a]! + nx
    normal[a + 1] = normal[a + 1]! + ny
    normal[a + 2] = normal[a + 2]! + nz
    normal[b] = normal[b]! + nx
    normal[b + 1] = normal[b + 1]! + ny
    normal[b + 2] = normal[b + 2]! + nz
    normal[c] = normal[c]! + nx
    normal[c + 1] = normal[c + 1]! + ny
    normal[c + 2] = normal[c + 2]! + nz
  }
  for (let k = 0; k < normal.length; k += 3) {
    const length = Math.sqrt(normal[k]! * normal[k]! + normal[k + 1]! * normal[k + 1]! + normal[k + 2]! * normal[k + 2]!)
    if (length < 1e-12) continue
    normal[k] = normal[k]! / length
    normal[k + 1] = normal[k + 1]! / length
    normal[k + 2] = normal[k + 2]! / length
  }
}

export const createHairGravity = (geometry: THREE_NS.BufferGeometry, hang: HairHang, skull: HairSkull): HairGravity => {
  const positionAttribute = geometry.getAttribute('position') as THREE_NS.BufferAttribute
  const normalAttribute = geometry.getAttribute('normal') as THREE_NS.BufferAttribute
  const position = positionAttribute.array as Float32Array
  const normal = normalAttribute.array as Float32Array
  const index = geometry.index!.array
  const nodes = hang.nodeRest.length / 3
  // per node: where it is now, and the turn from its rest direction to the one it has now (axis xyz and the cosine)
  const at = new Float32Array(nodes * 3)
  const axis = new Float32Array(nodes * 3)
  const cosine = new Float32Array(nodes)
  const sx = skull.semi[0] + hang.clearance
  const sy = skull.semi[1] + hang.clearance
  const sz = skull.semi[2] + hang.clearance
  // the gravity the drawing is at rest for: straight down in the head's frame
  const gravity = new Float64Array(3)
  gravity[1] = -1
  // the one it was shaped for (a buffer: a double kept in a variable of this closure is a heap number made anew at every assignment)
  const last = new Float64Array(3)
  last[1] = -1

  const follow = (): boolean => {
    const gx = gravity[0]!
    const gy = gravity[1]!
    const gz = gravity[2]!
    if (Math.abs(gx - last[0]!) < GRAVITY_STEP && Math.abs(gy - last[1]!) < GRAVITY_STEP && Math.abs(gz - last[2]!) < GRAVITY_STEP) return false
    last[0] = gx
    last[1] = gy
    last[2] = gz
    // how the gravity differs from the one at rest
    const dx = gx
    const dy = gy + 1
    const dz = gz
    for (let chain = 0; chain < hang.chainFirst.length; chain++) {
      const first = hang.chainFirst[chain]!
      let along = 0
      for (let k = first; k < first + hang.chainCount[chain]!; k++) {
        const o = k * 3
        const tx = hang.nodeDirection[o]!
        const ty = hang.nodeDirection[o + 1]!
        const tz = hang.nodeDirection[o + 2]!
        if (k === first) {
          at[o] = hang.nodeRest[o]!
          at[o + 1] = hang.nodeRest[o + 1]!
          at[o + 2] = hang.nodeRest[o + 2]!
          axis[o] = axis[o + 1] = axis[o + 2] = 0
          cosine[k] = 1
          continue
        }
        along += hang.nodeSegment[k]!
        const w = smooth(along / hang.bendLength)
        let ex = tx + w * dx
        let ey = ty + w * dy
        let ez = tz + w * dz
        const length = Math.sqrt(ex * ex + ey * ey + ez * ez)
        if (length < 1e-9) {
          ex = tx
          ey = ty
          ez = tz
        } else {
          ex /= length
          ey /= length
          ez /= length
        }
        const segment = hang.nodeSegment[k]!
        let px = at[o - 3]! + ex * segment
        let py = at[o - 2]! + ey * segment
        let pz = at[o - 1]! + ez * segment
        // out of the skull: a point inside the ellipsoid goes out along the line from its centre
        const qx = px / sx
        const qy = (py - skull.cy) / sy
        const qz = pz / sz
        const r = Math.sqrt(qx * qx + qy * qy + qz * qz)
        if (r < 1 && r > 1e-9) {
          px = (qx / r) * sx
          py = skull.cy + (qy / r) * sy
          pz = (qz / r) * sz
        }
        at[o] = px
        at[o + 1] = py
        at[o + 2] = pz
        // the turn from the rest direction t to the direction e: axis t x e, cosine t . e
        axis[o] = ty * ez - tz * ey
        axis[o + 1] = tz * ex - tx * ez
        axis[o + 2] = tx * ey - ty * ex
        cosine[k] = Math.max(OPPOSITE - 1, tx * ex + ty * ey + tz * ez)
      }
    }
    for (let i = 0; i < hang.vertex.length; i++) {
      const k = hang.vertexNode[i]!
      const o = i * 3
      const n = k * 3
      const ox = hang.vertexOffset[o]!
      const oy = hang.vertexOffset[o + 1]!
      const oz = hang.vertexOffset[o + 2]!
      const vx = axis[n]!
      const vy = axis[n + 1]!
      const vz = axis[n + 2]!
      const c = cosine[k]!
      // Rodrigues: the offset turned by the node's turn
      const along = (vx * ox + vy * oy + vz * oz) / (1 + c)
      const v = hang.vertex[i]! * 3
      position[v] = at[n]! + ox * c + (vy * oz - vz * oy) + vx * along
      position[v + 1] = at[n + 1]! + oy * c + (vz * ox - vx * oz) + vy * along
      position[v + 2] = at[n + 2]! + oz * c + (vx * oy - vy * ox) + vz * along
    }
    normalsInto(position, index, normal)
    positionAttribute.needsUpdate = true
    normalAttribute.needsUpdate = true
    return true
  }
  return { gravity, follow }
}
