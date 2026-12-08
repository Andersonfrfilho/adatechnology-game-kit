// The drawing of the masonry laid by `bricks()`: each brick drawn over half of every joint round it, so no line of sight crosses a wall between its bricks.
import type { Ctx } from '../ctx'

const EPSILON = 1e-6

/** A box of masonry or of one brick's place in it: x0, y0, z0, x1, y1, z1. */
export type MasonryBox = readonly [number, number, number, number, number, number]

/** The boxes of masonry laid so far in each drawing, so a box laid against another closes the joint between them. */
const laidIn = new WeakMap<Ctx, MasonryBox[]>()

/** The boxes of masonry laid so far in the drawing of `c`; the list `bricks()` adds its box to. */
export function laidMasonryOf(c: Ctx): MasonryBox[] {
  let laid = laidIn.get(c)
  if (!laid) laidIn.set(c, (laid = []))
  return laid
}

interface DrawnBrickParams {
  /** The box of masonry the brick is laid in. */
  readonly box: MasonryBox
  /** The brick's place in it: the brick and half of each joint round it. */
  readonly cell: MasonryBox
  /** Half the joint between two bricks, metres. */
  readonly half: number
  /** The boxes of masonry laid before this one in the same drawing. */
  readonly laid: readonly MasonryBox[]
}

/** Whether `other` lies against side `side` of `box` across `axis` and covers the whole of that side of `cell` (a brick's place on it). */
function covers(other: MasonryBox, cell: MasonryBox, axis: number, side: number, bound: number): boolean {
  if (Math.abs(other[axis + 3 * (1 - side)] - bound) > EPSILON) return false
  return [(axis + 1) % 3, (axis + 2) % 3].every((k) => other[k] <= cell[k] + EPSILON && other[k + 3] >= cell[k + 3] - EPSILON)
}

/**
 * The box one brick is drawn as: its place in the box (the brick and half of every joint round it), so it meets the bricks round it in the middle of each joint. On a
 * side of the box it keeps the brick's face, flush with the other bricks', but for its bed, drawn down to the faces of what the box stands on (never under the floor),
 * and a side against masonry laid before, drawn up to the faces of that one's bricks.
 */
export function drawnBrickOf({ box, cell, half, laid }: DrawnBrickParams): MasonryBox {
  const drawn = [...cell] as [number, number, number, number, number, number]
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [0, 1]) {
      const k = axis + 3 * side
      if (Math.abs(cell[k] - box[k]) > EPSILON) continue
      const inward = side ? -1 : 1
      if (axis === 1 && side === 0) drawn[k] = Math.max(0, box[k] - half)
      else if (laid.some((other) => covers(other, cell, axis, side, box[k]))) drawn[k] = box[k] - inward * half
      else drawn[k] = box[k] + inward * half
    }
  }
  return drawn
}
