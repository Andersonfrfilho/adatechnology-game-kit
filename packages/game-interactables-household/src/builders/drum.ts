import type { Material } from '@adatechnology/game-props3d'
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

const STAVES = 12
const WALL = 0.006
const COLLAR = 0.02
const BACK_PLATE = 0.008
const PADDLES = 3
const PADDLE_HEIGHT = 0.04
const PADDLE_WIDTH = 0.03
/** Each paddle stops short of the drum's two ends, so no face of it lies in the plane of the wall's ends or the back plate's. */
const PADDLE_END_GAP = 0.012
/** How far every other board of a ring's ends stand off its neighbours' (CLAUDE.md §13: a detail comes out or goes in 2 mm). */
export const STAGGER = 0.002
/** How deep the drum's wall runs into its collar. */
const WALL_INTO_COLLAR = 0.004

/**
 * A ring of boards round an axis along z: where it is, its outer radius (the corners of its outside), how thick and how long it is, and of how many boards. `stagger`
 * moves the ends of every other board along z (`back` its back end, `front` its front end, + toward +z), at least 2 mm each, so no two neighbours share an end plane.
 */
export type StaveRing = {
  readonly x: number
  readonly y: number
  readonly outerRadius: number
  readonly thickness: number
  readonly z0: number
  readonly length: number
  readonly color: number
  readonly staves: number
  readonly material?: Material
  readonly stagger: { readonly back: number; readonly front: number }
}

/**
 * A ring of boards round the z axis, each turned to face it (the middle of the ring is empty): a drum's wall, the frame of a porthole, the gasket round it. Each board is
 * as wide as its side of the outer polygon, so the outside closes with no notch between boards; neighbours then cross inside the ring, which hides it, and their ends
 * are staggered (`StaveRing.stagger`) so the crossing never puts two faces on one plane.
 */
export function staveRing(c: Ctx, o: StaveRing): void {
  const half = Math.PI / o.staves
  const apothem = o.outerRadius * Math.cos(half)
  const middle = apothem - o.thickness / 2
  const width = 2 * apothem * Math.tan(half)
  for (let k = 0; k < o.staves; k++) {
    const angle = (2 * Math.PI * k) / o.staves
    const odd = k % 2 === 1
    const z0 = o.z0 + (odd ? o.stagger.back : 0)
    const z1 = o.z0 + o.length + (odd ? o.stagger.front : 0)
    c.box(o.material ?? 'metal', o.x + middle * Math.cos(angle), o.y + middle * Math.sin(angle) - width / 2, (z0 + z1) / 2, o.thickness, width, z1 - z0, o.color, 0, 0, angle)
  }
}

function ring(c: Ctx, drum: DrumOptions, ring: Pick<StaveRing, 'outerRadius' | 'thickness' | 'z0' | 'length' | 'color' | 'stagger'>): void {
  staveRing(c, { x: drum.x, y: drum.y, staves: STAVES, ...ring })
}

/**
 * The drum of a washing machine: a hollow wall of boards with a collar round the opening, a back plate with its hub, and three paddles that carry the clothes round, so
 * the open door shows an inside with depth. The wall runs on into the collar, whose inside stands 2 mm in from the wall's, so they never share a face.
 */
export function laundryDrum(c: Ctx, drum: DrumOptions): void {
  const { x, y, frontZ, radius, depth, color } = drum
  const backZ = frontZ - depth
  const wallOuter = radius + WALL
  // the wall runs on into the collar, so its staggered front ends lie inside the collar's boards
  ring(c, drum, { outerRadius: wallOuter, thickness: WALL, z0: backZ, length: depth - COLLAR + WALL_INTO_COLLAR, color, stagger: { back: STAGGER, front: -STAGGER } })
  // the collar's inside stands 2 mm in from the wall's, so where the wall runs into it their inner faces are not one plane
  const flat = Math.cos(Math.PI / STAVES)
  const collarThickness = (radius + COLLAR) * flat - (wallOuter * flat - WALL) + STAGGER
  ring(c, drum, { outerRadius: radius + COLLAR, thickness: collarThickness, z0: frontZ - COLLAR, length: COLLAR, color: shade(color, 1.1), stagger: { back: STAGGER, front: -STAGGER } })
  c.rod('plain', 'z', x, y, backZ + BACK_PLATE / 2 + 0.002, radius - 0.01, BACK_PLATE, shade(color, 0.55))
  c.rod('metal', 'z', x, y, backZ + BACK_PLATE + 0.006, 0.035, 0.012, shade(color, 0.85))
  for (let k = 0; k < PADDLES; k++) {
    const angle = (2 * Math.PI * k) / PADDLES + Math.PI / 2
    const middle = radius - PADDLE_HEIGHT / 2 + 0.002
    c.box('metal', x + middle * Math.cos(angle), y + middle * Math.sin(angle) - PADDLE_WIDTH / 2, backZ + BACK_PLATE + PADDLE_END_GAP + (depth - COLLAR - BACK_PLATE - 2 * PADDLE_END_GAP) / 2, PADDLE_HEIGHT, PADDLE_WIDTH, depth - COLLAR - BACK_PLATE - 2 * PADDLE_END_GAP, shade(color, 0.92), 0, 0, angle)
  }
}
