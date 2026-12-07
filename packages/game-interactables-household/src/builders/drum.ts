import type { Ctx } from '../ctx'
import { shade } from '../util'

/** Where a laundry drum lies: its centre in the front view and where its open front is, along z (the drum runs back from there). */
export type DrumOptions = {
  readonly x: number
  readonly y: number
  readonly frontZ: number
  readonly radius: number
  readonly depth: number
  readonly color: number
}

/** How far every other board of a ring's ends stand off its neighbours' (CLAUDE.md §13: a detail comes out or goes in 2 mm). */
export const STAGGER = 0.002
/**
 * The facets of the coarsest lathe the mesh api turns (`game` quality: 8; `high`: 12). A round piece set into another is sized so it still meets it at this count: a
 * flat of the polygon stands `cos(PI / LATHE_FACETS)` of its corners' radius from the axis.
 */
export const LATHE_FACETS = 8
/** A flat's distance from the axis over a corner's, at the coarsest lathe. */
export const LATHE_FLAT = Math.cos(Math.PI / LATHE_FACETS)
/** The drum's wall, from its inside to its outside: thick enough that a paddle's outer edge, at the inside's corners, is still inside the wall at its flats. */
const WALL = 0.02
const BACK_PLATE = 0.008
const PADDLES = 3
const PADDLE_HEIGHT = 0.04
const PADDLE_WIDTH = 0.03
/** Each paddle stops short of the drum's two ends, so no face of it lies in the plane of the wall's ends or the back plate's. */
const PADDLE_END_GAP = 0.012
/** How far a paddle's outer edge runs into the wall past the inside's corners. */
const PADDLE_INTO_WALL = 0.002

/**
 * The drum of a washing machine: one turned shell, a wall open at the front with a back plate, and three paddles that carry the clothes round (and show the drum turning),
 * so the open door shows an inside with depth. Its outside sits in the cabinet and is never seen; the shell is closed so it has a solid.
 */
export function laundryDrum(c: Ctx, drum: DrumOptions): void {
  const { x, y, frontZ, radius, depth, color } = drum
  const backZ = frontZ - depth
  // profile [r, t]: t from the back toward the open front, along +z (the lathe laid along z)
  c.lathe('metal', x, y, backZ, [[0, 0], [radius + WALL, 0], [radius + WALL, depth], [radius, depth], [radius, BACK_PLATE], [0, BACK_PLATE]], color, Math.PI / 2)
  for (let k = 0; k < PADDLES; k++) {
    const angle = (2 * Math.PI * k) / PADDLES + Math.PI / 2
    const middle = radius + PADDLE_INTO_WALL - PADDLE_HEIGHT / 2
    c.box('metal', x + middle * Math.cos(angle), y + middle * Math.sin(angle) - PADDLE_WIDTH / 2, backZ + BACK_PLATE + PADDLE_END_GAP + (depth - BACK_PLATE - 2 * PADDLE_END_GAP) / 2, PADDLE_HEIGHT, PADDLE_WIDTH, depth - BACK_PLATE - 2 * PADDLE_END_GAP, shade(color, 0.92), 0, 0, angle)
  }
}
