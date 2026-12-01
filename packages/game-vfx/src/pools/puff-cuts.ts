import type { ConfineMove, ConfineResult, Confiner } from '../enclosures'

/** The face of a wall a puff's drawn ball is cut at: unit normal towards the puff and offset (`n · point`). `on` false: no face. */
export interface PuffCut {
  on: boolean
  nx: number
  ny: number
  nz: number
  d: number
}

/** The cut-relevant part of a puff (see `Puff`). */
export interface CutPuff {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly vx: number
  readonly vy: number
  readonly vz: number
  readonly t: number
  readonly size: number
  /** How far its drawn surface reaches from its middle, in sizes: `PUFF_REACH` when absent (a puff's ball); a point sprite says its own. */
  readonly reachOfSize?: number
  readonly cuts: readonly [PuffCut, PuffCut]
}

/** How far a puff's drawn surface reaches from its middle, in sizes: the renderer bulges the ball by up to this much (`game-vfx-three`'s puff shader). */
export const PUFF_REACH = 1.28
/** The ways a puff looks for a wall within its reach, one a frame in turn: across (the walls) and up (a ceiling); the floor is the ground's. */
const PROBES: readonly Way[] = [{ x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 }]
/** A puff's turns per second of its life: one a frame at 60 Hz, counted from its own age so a run repeats. */
const PROBES_PER_SECOND = 60
/** Frames between two probes of one puff: the walls it is near change slowly (it drifts a few centimetres a frame), and a probe is a ray in the world. */
const FRAMES_PER_PROBE = 3
/** A face whose normal points up more than this is ground, not a wall to cut a puff at: the ground is drawn over what is under it. */
const GROUND_FACING = 0.7
/** Two faces whose normals agree this much are the same wall (the cut found again). */
const SAME_WALL = 0.9
/** The step a probe hands the confiner, reused. */
const PROBE: ConfineMove = { x0: 0.5, y0: 0.5, z0: 0.5, x1: 0.5, y1: 0.5, z1: 0.5, pad: 0.5 }

/** A cut as the pool keeps it: a class with fractional fields from the start, so writing a face into it never boxes a number. */
class KeptCut implements PuffCut {
  on = false
  nx = 0.5
  ny = 0.5
  nz = 0.5
  d = 0.5
}

export function createCut(): PuffCut {
  return new KeptCut()
}

export function clearCuts(puff: CutPuff): void {
  puff.cuts[0].on = false
  puff.cuts[1].on = false
}

/** A way to look along (unit), in an object: numbers passed one by one to a call that is not inlined are boxed on the heap, a reused object is not. */
interface Way {
  x: number
  y: number
  z: number
}

/** A way written as the puff looks (a class: its own shape, its fields always fractions, never the shape of the fixed ways' whole numbers). */
class WrittenWay implements Way {
  x = 0.5
  y = 0.5
  z = 0.5
}

/** The way a probe looks this time, reused. */
const WAY: Way = new WrittenWay()

/** A face: unit normal towards the puff and offset (`n · point`). Both a cut and the confiner's `out` are one. */
interface Face {
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly d: number
}

/** Whether a wall's face is within the puff's reach along `way`: when one is, it is in the confiner's `out`. */
function probe(confiner: Confiner, puff: CutPuff, way: Way): boolean {
  const reach = puff.size * (puff.reachOfSize ?? PUFF_REACH)
  if (!(reach > 0)) return false
  PROBE.x0 = puff.x
  PROBE.y0 = puff.y
  PROBE.z0 = puff.z
  PROBE.x1 = puff.x + way.x * reach
  PROBE.y1 = puff.y + way.y * reach
  PROBE.z1 = puff.z + way.z * reach
  PROBE.pad = 0
  return confiner.confineMove(PROBE, 0) && confiner.out.ny <= GROUND_FACING
}

/**
 * Whether the puff's middle is farther in front of face `a` than of face `b` (their planes). A comparison, not two distances: a number a call that is not
 * inlined gives back is boxed on the heap.
 */
const isFartherFrom = (puff: CutPuff, a: Face, b: Face): boolean =>
  a.nx * puff.x + a.ny * puff.y + a.nz * puff.z - a.d > b.nx * puff.x + b.ny * puff.y + b.nz * puff.z - b.d

/** Whether the puff's middle is behind a face (on the far side of its plane). */
const isBehind = (puff: CutPuff, face: Face): boolean => face.nx * puff.x + face.ny * puff.y + face.nz * puff.z < face.d

/** Whether a cut is on and its face is the same wall as `face`. */
const sameWall = (cut: PuffCut, face: Face): boolean => cut.on && cut.nx * face.nx + cut.ny * face.ny + cut.nz * face.nz > SAME_WALL

/**
 * The cut a newly found face goes in: the one of the same wall, else a free one, else the one whose face is farther from the puff than the new face, which
 * shows more of the ball through (a wall and the skirting in front of it: both near, the farther goes). Undefined: both cuts are nearer.
 */
function cutFor(puff: CutPuff, face: Face): PuffCut | undefined {
  const first = puff.cuts[0]
  const second = puff.cuts[1]
  if (sameWall(first, face)) return first
  if (sameWall(second, face)) return second
  if (!first.on) return first
  if (!second.on) return second
  const farther = isFartherFrom(puff, first, second) ? first : second
  return isFartherFrom(puff, farther, face) ? farther : undefined
}

/** Cuts the puff at `face` (a face the confiner met), unless it is ground or both cuts are nearer walls. */
function cutAtFace(puff: CutPuff, face: Face): void {
  if (face.ny > GROUND_FACING) return
  const cut = cutFor(puff, face)
  if (!cut) return
  cut.on = true
  cut.nx = face.nx
  cut.ny = face.ny
  cut.nz = face.nz
  cut.d = face.d
}

/** Cuts the puff at the face its step just met (`out` of the confiner's step): the step already found it, no probe is needed. */
export function cutFrom(puff: CutPuff, out: ConfineResult): void {
  cutAtFace(puff, out)
}

/** Cuts the puff at the wall within its reach along `way`, if there is one. Answers whether a wall was there. */
function cutAt(confiner: Confiner, puff: CutPuff, way: Way): boolean {
  if (!probe(confiner, puff, way)) return false
  cutAtFace(puff, confiner.out)
  return true
}

/** Points `WAY` back along the puff's velocity, where it came from (a still puff: nowhere, `null`). Written in place: numbers passed to a call are boxed on the heap. */
function backward(puff: CutPuff): Way | null {
  const speed = Math.sqrt(puff.vx * puff.vx + puff.vy * puff.vy + puff.vz * puff.vz)
  if (!(speed > 0)) return null
  WAY.x = -puff.vx / speed
  WAY.y = -puff.vy / speed
  WAY.z = -puff.vz / speed
  return WAY
}

/** Points `WAY` along a cut's normal (`sign` 1, away from its wall) or against it (`sign` -1, into its wall). */
function along(cut: PuffCut, sign: 1 | -1): Way {
  WAY.x = sign * cut.nx
  WAY.y = sign * cut.ny
  WAY.z = sign * cut.nz
  return WAY
}

/**
 * A cut the puff went round (the wall's edge, its hole) is behind it: the puff is on the other side of the face. Through a hole it now has the wall's other
 * face at its back, where it came from: that is looked for at once (one probe, only when a puff goes through).
 */
function dropPassed(confiner: Confiner, puff: CutPuff): void {
  for (let i = 0; i < 2; i++) {
    const cut = puff.cuts[i]!
    if (!cut.on || !isBehind(puff, cut)) continue
    cut.on = false
    cutAt(confiner, puff, along(cut, 1))
  }
}

/** The cut is still a wall in front of the puff (a blast may have opened it). */
function keep(confiner: Confiner, puff: CutPuff, cut: PuffCut): void {
  if (!cut.on) return
  if (!probe(confiner, puff, along(cut, -1))) {
    cut.on = false
    return
  }
  cut.d = confiner.out.d
}

/**
 * A puff just born looks every way at once, so a ball born against a wall is cut from its first frame. Then one probe every `FRAMES_PER_PROBE` frames, in turn: each
 * of its cuts still there, back where it came from (the wall a blast threw it off) and each way it could have come up against a wall. A cut the puff went round is dropped every frame (no probe for that); a wall its step meets is cut at with no probe (`cutFrom`).
 */
export function lookForWalls(confiner: Confiner, puff: CutPuff): void {
  dropPassed(confiner, puff)
  const turn = Math.round(puff.t * PROBES_PER_SECOND)
  if (turn <= 1) {
    const back = backward(puff)
    if (back) cutAt(confiner, puff, back)
    for (let i = 0; i < PROBES.length; i++) cutAt(confiner, puff, PROBES[i]!)
    return
  }
  if (turn % FRAMES_PER_PROBE !== 0) return
  const slot = (turn / FRAMES_PER_PROBE) % (PROBES.length + 3)
  if (slot < 2) keep(confiner, puff, puff.cuts[slot]!)
  else if (slot === 2) {
    const back = backward(puff)
    if (back) cutAt(confiner, puff, back)
  } else cutAt(confiner, puff, PROBES[slot - 3]!)
}
