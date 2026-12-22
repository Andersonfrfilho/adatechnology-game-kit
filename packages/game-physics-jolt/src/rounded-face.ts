import type { Jolt } from './constants'

/** Where a `CollideShapeResult` keeps what the correction reads, in floats from its address. */
export interface ResultLayout {
  readonly point1: number
  readonly point2: number
  readonly axis: number
  readonly face1: number
  readonly face2: number
}

/** The floats from a face's address to its first vertex (Jolt's `StaticArray<Vec3, 32>`: the count, then the vertices, 16 bytes each). */
const VERTICES = 4
/** The layout of the Jolt build in use, read off a result made for it: another build fails here, loudly, not as a wrong contact later (as `checkVec3Layout`). */
export const resultLayout = (J: Jolt): ResultLayout => {
  const result = new J.CollideShapeResult()
  const vertex = new J.Vec3(1.5, -2.5, 3.5)
  const base = J.getPointer(result) >> 2
  const at = (member: unknown): number => (J.getPointer(member) >> 2) - base
  const layout = { point1: at(result.mContactPointOn1), point2: at(result.mContactPointOn2), axis: at(result.mPenetrationAxis), face1: at(result.mShape1Face), face2: at(result.mShape2Face) }
  result.mShape2Face.push_back(vertex)
  result.mShape2Face.push_back(vertex)
  const face = base + layout.face2
  const second = face + VERTICES + 4
  const matches = J.HEAP32[face] === 2 && J.HEAPF32[second] === 1.5 && J.HEAPF32[second + 1] === -2.5 && J.HEAPF32[second + 2] === 3.5
  J.destroy(vertex)
  J.destroy(result)
  if (!matches) throw new Error('game-physics-jolt: this Jolt build does not lay a contact face out as its count and then its vertices, four floats each')
  return layout
}

/** Moves the face at `face` back along (nx, ny, nz), the way out of its shape, until none of it lies more than `slop` past the shape's contact point. */
const pullBack = (J: Jolt, face: number, point: number, nx: number, ny: number, nz: number, slop: number): void => {
  const heap = J.HEAPF32
  const count = J.HEAP32[face] as number
  let past = -Infinity
  for (let i = 0, v = face + VERTICES; i < count; i++, v += 4) {
    past = Math.max(past, (heap[v] as number) * nx + (heap[v + 1] as number) * ny + (heap[v + 2] as number) * nz)
  }
  past -= (heap[point] as number) * nx + (heap[point + 1] as number) * ny + (heap[point + 2] as number) * nz + slop
  if (!(past > 0)) return
  for (let i = 0, v = face + VERTICES; i < count; i++, v += 4) {
    heap[v] = (heap[v] as number) - past * nx
    heap[v + 1] = (heap[v + 1] as number) - past * ny
    heap[v + 2] = (heap[v + 2] as number) - past * nz
  }
}

/**
 * Jolt finds a contact on the rounded shape (its convex radius r) and takes the contact's points from the sharp face it clips (`GetSupportingFace`, the shape at its full size).
 * On a flat face the two are the same surface; on an edge the sharp one lies r (sqrt 2 - 1) past the rounded one and on a corner r (sqrt 3 - 1). A piece resting on a corner of
 * one of its parts (a broken branch on two twigs and a corner of its foliage) had it 3.7 cm into the ground under a 5 cm rounding: the solver pushed the points out, the
 * rounded corner then no longer touched, the piece fell back, and it rocked and walked for good. The contact point found is the deepest of the rounded shape along the
 * contact's axis, so a face that goes past it is the sharp one past the rounding: it is moved back until it goes past by no more than
 * `slop` (the world's penetration slop, the depth the solver leaves alone). Nothing changes on a flat face.
 */
export const facesOnRounding = (J: Jolt, layout: ResultLayout, collision: number, slop: number): void => {
  const heap = J.HEAPF32
  const base = collision >> 2
  const axis = base + layout.axis
  const x = heap[axis] as number, y = heap[axis + 1] as number, z = heap[axis + 2] as number
  const length = Math.hypot(x, y, z)
  if (!(length > 0)) return
  // the axis moves shape 2 out of shape 1: it leaves shape 1 along it and shape 2 against it
  pullBack(J, base + layout.face1, base + layout.point1, x / length, y / length, z / length, slop)
  pullBack(J, base + layout.face2, base + layout.point2, -x / length, -y / length, -z / length, slop)
}
