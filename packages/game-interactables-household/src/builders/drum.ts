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

/** A ring of boards round an axis along z: where it is, its outer radius (the corners of its outside), how thick and how long it is, and of how many boards. */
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
}

/** A ring of boards round the z axis, each turned to face it (the middle of the ring is empty): a drum's wall, the frame of a porthole, the gasket round it. */
export function staveRing(c: Ctx, o: StaveRing): void {
  const middle = o.outerRadius * Math.cos(Math.PI / o.staves) - o.thickness / 2
  const width = 2 * middle * Math.tan(Math.PI / o.staves)
  for (let k = 0; k < o.staves; k++) {
    const angle = (2 * Math.PI * k) / o.staves
    c.box(o.material ?? 'metal', o.x + middle * Math.cos(angle), o.y + middle * Math.sin(angle) - width / 2, o.z0 + o.length / 2, o.thickness, width, o.length, o.color, 0, 0, angle)
  }
}

function ring(c: Ctx, drum: DrumOptions, outerRadius: number, thickness: number, z0: number, length: number, color: number): void {
  staveRing(c, { x: drum.x, y: drum.y, outerRadius, thickness, z0, length, color, staves: STAVES })
}

/**
 * The drum of a washing machine: a hollow wall of boards with a collar round the opening, a back plate with its hub, and three paddles that carry the clothes round, so
 * the open door shows an inside with depth. The wall and the collar meet at the middle of their thickness, never sharing a face.
 */
export function laundryDrum(c: Ctx, drum: DrumOptions): void {
  const { x, y, frontZ, radius, depth, color } = drum
  const backZ = frontZ - depth
  const wallOuter = radius + WALL
  ring(c, drum, wallOuter, WALL, backZ, depth - COLLAR, color)
  ring(c, drum, radius + COLLAR, COLLAR, frontZ - COLLAR, COLLAR, shade(color, 1.1))
  c.rod('plain', 'z', x, y, backZ + BACK_PLATE / 2 + 0.002, radius - 0.01, BACK_PLATE, shade(color, 0.55))
  c.rod('metal', 'z', x, y, backZ + BACK_PLATE + 0.006, 0.035, 0.012, shade(color, 0.85))
  for (let k = 0; k < PADDLES; k++) {
    const angle = (2 * Math.PI * k) / PADDLES + Math.PI / 2
    const middle = radius - PADDLE_HEIGHT / 2 + 0.002
    c.box('metal', x + middle * Math.cos(angle), y + middle * Math.sin(angle) - PADDLE_WIDTH / 2, backZ + BACK_PLATE + PADDLE_END_GAP + (depth - COLLAR - BACK_PLATE - 2 * PADDLE_END_GAP) / 2, PADDLE_HEIGHT, PADDLE_WIDTH, depth - COLLAR - BACK_PLATE - 2 * PADDLE_END_GAP, shade(color, 0.92), 0, 0, angle)
  }
}
