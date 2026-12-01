import type { ConfineMove, Confiner } from '../enclosures'

/** The face of a wall a puff's drawn ball is cut at: unit normal towards the puff and offset (`n · point`). `on` false: no face. */
export interface PuffCut {
  on: boolean
  nx: number
  ny: number
  nz: number
  d: number
}

/** The cut-relevant part of a puff (see `Puff`). */
interface CutPuff {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly vx: number
  readonly vy: number
  readonly vz: number
  readonly t: number
  readonly size: number
  readonly cuts: readonly [PuffCut, PuffCut]
}

/** How far a puff's drawn surface reaches from its middle, in sizes: the renderer bulges the ball by up to this much (`game-vfx-three`'s puff shader). */
export const PUFF_REACH = 1.28
/** The ways a puff looks for a wall within its reach, one a frame in turn: across (the walls) and up (a ceiling); the floor is the ground's. */
const PROBES: readonly (readonly [number, number, number])[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]
/** A puff's turns per second of its life: one a frame at 60 Hz, counted from its own age so a run repeats. */
const PROBES_PER_SECOND = 60
/** Frames between two probes of one puff: the walls it is near change slowly (it drifts a few centimetres a frame), and a probe is a ray in the world. */
const FRAMES_PER_PROBE = 3
/** A face whose normal points up more than this is ground, not a wall to cut a puff at: the ground is drawn over what is under it. */
const GROUND_FACING = 0.7
/** Two faces whose normals agree this much are the same wall (the cut found again). */
const SAME_WALL = 0.9
/** The step a probe hands the confiner, reused. */
const PROBE: ConfineMove = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, pad: 0 }

export function createCut(): PuffCut {
  return { on: false, nx: 0, ny: 0, nz: 0, d: 0 }
}

export function clearCuts(puff: CutPuff): void {
  puff.cuts[0].on = false
  puff.cuts[1].on = false
}

/** Whether a wall's face is within the puff's reach along `(dx, dy, dz)`: when one is, it is in the confiner's `out`. */
function probe(confiner: Confiner, puff: CutPuff, dx: number, dy: number, dz: number): boolean {
  const reach = puff.size * PUFF_REACH
  if (!(reach > 0)) return false
  PROBE.x0 = puff.x
  PROBE.y0 = puff.y
  PROBE.z0 = puff.z
  PROBE.x1 = puff.x + dx * reach
  PROBE.y1 = puff.y + dy * reach
  PROBE.z1 = puff.z + dz * reach
  return confiner.confineMove(PROBE, 0) && confiner.out.ny <= GROUND_FACING
}

/** How far the puff's middle is in front of a face (its plane). */
const clearance = (puff: CutPuff, nx: number, ny: number, nz: number, d: number): number => nx * puff.x + ny * puff.y + nz * puff.z - d

/**
 * The cut a newly found face goes in: the one of the same wall, else a free one, else the one whose face is farther from the puff than the new face, which
 * shows more of the ball through (a wall and the skirting in front of it: both near, the farther goes). Undefined: both cuts are nearer.
 */
function cutFor(puff: CutPuff, nx: number, ny: number, nz: number, d: number): PuffCut | undefined {
  const [first, second] = puff.cuts
  if (first.on && first.nx * nx + first.ny * ny + first.nz * nz > SAME_WALL) return first
  if (second.on && second.nx * nx + second.ny * ny + second.nz * nz > SAME_WALL) return second
  if (!first.on) return first
  if (!second.on) return second
  const farther = clearance(puff, first.nx, first.ny, first.nz, first.d) > clearance(puff, second.nx, second.ny, second.nz, second.d) ? first : second
  return clearance(puff, farther.nx, farther.ny, farther.nz, farther.d) > clearance(puff, nx, ny, nz, d) ? farther : undefined
}

/** Cuts the puff at the wall within its reach along `(dx, dy, dz)`, if there is one. Answers whether a wall was there. */
export function cutAt(confiner: Confiner, puff: CutPuff, dx: number, dy: number, dz: number): boolean {
  if (!probe(confiner, puff, dx, dy, dz)) return false
  const out = confiner.out
  const cut = cutFor(puff, out.nx, out.ny, out.nz, out.d)
  if (!cut) return true
  cut.on = true
  cut.nx = out.nx
  cut.ny = out.ny
  cut.nz = out.nz
  cut.d = out.d
  return true
}

/**
 * A cut the puff went round (the wall's edge, its hole) is behind it: the puff is on the other side of the face. Through a hole it now has the wall's other
 * face at its back, where it came from: that is looked for at once (one probe, only when a puff goes through).
 */
function dropPassed(confiner: Confiner, puff: CutPuff): void {
  for (const cut of puff.cuts) {
    if (!cut.on || cut.nx * puff.x + cut.ny * puff.y + cut.nz * puff.z >= cut.d) continue
    cut.on = false
    cutAt(confiner, puff, cut.nx, cut.ny, cut.nz)
  }
}

/** The cut is still a wall in front of the puff (a blast may have opened it). */
function keep(confiner: Confiner, puff: CutPuff, cut: PuffCut): void {
  if (!cut.on) return
  if (!probe(confiner, puff, -cut.nx, -cut.ny, -cut.nz)) {
    cut.on = false
    return
  }
  cut.d = confiner.out.d
}

/**
 * A puff just born looks every way at once, so a ball born against a wall is cut from its first frame. Then one probe every `FRAMES_PER_PROBE` frames, in
 * turn: each of its cuts still there, back where it came from (the wall a blast threw it off) and each way it could have come up against a wall. A cut the
 * puff went round is dropped every frame (no probe for that).
 */
export function lookForWalls(confiner: Confiner, puff: CutPuff): void {
  dropPassed(confiner, puff)
  const turn = Math.round(puff.t * PROBES_PER_SECOND)
  const speed = Math.hypot(puff.vx, puff.vy, puff.vz)
  if (turn <= 1) {
    if (speed > 0) cutAt(confiner, puff, -puff.vx / speed, -puff.vy / speed, -puff.vz / speed)
    for (const way of PROBES) cutAt(confiner, puff, way[0], way[1], way[2])
    return
  }
  if (turn % FRAMES_PER_PROBE !== 0) return
  const slot = (turn / FRAMES_PER_PROBE) % (PROBES.length + 3)
  if (slot < 2) keep(confiner, puff, puff.cuts[slot]!)
  else if (slot === 2) {
    if (speed > 0) cutAt(confiner, puff, -puff.vx / speed, -puff.vy / speed, -puff.vz / speed)
  } else {
    const way = PROBES[slot - 3]!
    cutAt(confiner, puff, way[0], way[1], way[2])
  }
}
