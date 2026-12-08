// The pieces drawn enclosed (`HouseholdApi.enclosed`, a brick inside a solid pier) and the pieces around them: what the host shows them for when one of those leaves.
import type { Box6, RecordedPrimitive } from './geometry'

/** Farthest a neighbour's face may stand from the enclosed piece's face and still cover it, metres: the mortar joint between two bricks, and some. */
const COVER_GAP = 0.012
/** Share of each face of the enclosed piece its neighbours must cover; the rest is the mortar joints between them. */
const COVER_SHARE = 0.85

interface Piece {
  readonly id: string
  readonly indices: readonly number[]
  readonly mover: boolean
}

interface RevealersParams {
  readonly pieces: readonly Piece[]
  readonly statics: readonly RecordedPrimitive[]
}

const overlap = (a: Box6, b: Box6, axis: number): number => Math.max(0, Math.min(a[axis + 3], b[axis + 3]) - Math.max(a[axis], b[axis]))

/** The area of `face` (side `side` of `box` across `axis`) that `other` covers, lying against it within `COVER_GAP`. */
function coveredArea(box: Box6, other: Box6, axis: number, side: 0 | 1): number {
  const gap = side ? other[axis] - box[axis + 3] : box[axis] - other[axis + 3]
  if (gap < -1e-9 || gap > COVER_GAP) return 0
  return overlap(box, other, (axis + 1) % 3) * overlap(box, other, (axis + 2) % 3)
}

/**
 * The pieces around each piece drawn wholly enclosed whose six faces they cover (`COVER_SHARE` of each): it is drawn hidden until one of them leaves. A piece the
 * builder marked enclosed whose faces are not all covered is left out, drawn as any other.
 */
export function revealersOf({ pieces, statics }: RevealersParams): Map<string, string[]> {
  const boxes = pieces.filter((piece) => !piece.mover).flatMap((piece) => piece.indices.map((i) => ({ id: piece.id, box: statics[i].aabb as Box6 })))
  const out = new Map<string, string[]>()
  for (const piece of pieces) {
    if (piece.mover || piece.indices.length !== 1 || statics[piece.indices[0]].enclosed !== true) continue
    const box = statics[piece.indices[0]].aabb as Box6
    const covered = [0, 0, 0, 0, 0, 0]
    const around = new Set<string>()
    for (const other of boxes) {
      if (other.id === piece.id) continue
      for (let axis = 0; axis < 3; axis++) {
        for (const side of [0, 1] as const) {
          const area = coveredArea(box, other.box, axis, side)
          if (area <= 0) continue
          covered[axis * 2 + side] += area
          around.add(other.id)
        }
      }
    }
    const whole = (axis: number): number => (box[(axis + 1) % 3 + 3] - box[(axis + 1) % 3]) * (box[(axis + 2) % 3 + 3] - box[(axis + 2) % 3])
    if (covered.every((area, face) => area >= whole(face >> 1) * COVER_SHARE)) out.set(piece.id, [...around].sort())
  }
  return out
}
