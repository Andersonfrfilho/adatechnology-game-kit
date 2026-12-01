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
  readonly cuts: readonly [PuffCut, PuffCut, PuffCut]
}

/**
 * The faces a puff is cut at, at most: three, the walls of a corner (two walls and the ceiling, or a wall, a door's jamb and its head). With two, a puff in a
 * corner kept the two nearest and the third wall's other side showed it (smoke over a shut door, seen from the next room).
 */
export const PUFF_CUTS = 3
/** How far a puff's drawn surface reaches from its middle, in sizes: the renderer bulges the ball by up to this much (`game-vfx-three`'s puff shader). */
export const PUFF_REACH = 1.28
/** The ways a puff looks for a wall within its reach, one a frame in turn: across (the walls) and up (a ceiling); the floor is the ground's. */
const PROBES: readonly Way[] = [Float64Array.of(1, 0, 0), Float64Array.of(-1, 0, 0), Float64Array.of(0, 0, 1), Float64Array.of(0, 0, -1), Float64Array.of(0, 1, 0)]
/** A puff's turns per second of its life: one a frame at 60 Hz, counted from its own age so a run repeats. */
const PROBES_PER_SECOND = 60
/** Frames between two probes of one puff: the walls it is near change slowly (it drifts a few centimetres a frame), and a probe is a ray in the world. */
const FRAMES_PER_PROBE = 3
/** A face whose normal points up more than this is ground, not a wall to cut a puff at: the ground is drawn over what is under it. */
const GROUND_FACING = 0.7
/** Two faces whose normals agree this much are the same wall (the cut found again). */
const SAME_WALL = 0.9
/** The step a probe hands the confiner, reused. */
const PROBE: ConfineMove = { x0: 0.5, y0: 0.5, z0: 0.5, x1: 0.5, y1: 0.5, z1: 0.5, pad: 0.5, inner: -0.5 }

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
  for (let i = 0; i < PUFF_CUTS; i++) puff.cuts[i]!.on = false
}

/**
 * A way to look along (unit): x, y and z in a typed array. Not an object's fields: a field once holding something other than a fraction in an object of
 * that shape keeps every fraction written to it as a new number on the heap, and the way is written at each probe (`backward`, `along`), three numbers
 * a probe of every puff; a typed array holds them in place. Not passed one by one either: numbers passed to a call that is not inlined are boxed.
 */
type Way = Float64Array

/** The way a probe looks this time, reused. */
const WAY: Way = new Float64Array(3)

/** A face: unit normal towards the puff and offset (`n · point`). Both a cut and the confiner's `out` are one. */
interface Face {
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly d: number
}

/**
 * How far behind a face's plane a puff's middle must be to have gone round it (m). The confiner leaves a stopped puff a skin (5 mm) off a face and it slides on
 * along it: on the plane, by a rounding behind it, the cut was dropped as passed while the puff still pressed on the wall, and a probe from the face meets
 * nothing (`keep` looks again from back off it), so the ball showed whole through the wall (smoke above a shut door, seen from the next room).
 */
const PASSED = 0.02

/** Whether a wall's face is within the puff's reach along `way`: when one is, it is in the confiner's `out`. */
function probe(confiner: Confiner, puff: CutPuff, way: Way): boolean {
  const reach = puff.size * (puff.reachOfSize ?? PUFF_REACH)
  if (!(reach > 0)) return false
  PROBE.x0 = puff.x
  PROBE.y0 = puff.y
  PROBE.z0 = puff.z
  PROBE.x1 = puff.x + way[0]! * reach
  PROBE.y1 = puff.y + way[1]! * reach
  PROBE.z1 = puff.z + way[2]! * reach
  PROBE.pad = 0
  return confiner.confineMove(PROBE, 0) && confiner.out.ny <= GROUND_FACING
}

/**
 * `probe` for the wall a cut holds, looked at again (`keep`): the ray starts `PASSED` back from the middle, off the wall. A puff the confiner left on a face
 * (a skin off it, or on it after a slide) starts a ray from its middle on the face, which the host's solids read as starting inside it and let out: the wall
 * it presses on was not found and its cut was dropped. Only for that wall, ahead along `way`: behind the puff is the room it is in.
 */
function probeAgain(confiner: Confiner, puff: CutPuff, way: Way): boolean {
  const reach = puff.size * (puff.reachOfSize ?? PUFF_REACH)
  if (!(reach > 0)) return false
  PROBE.x0 = puff.x - way[0]! * PASSED
  PROBE.y0 = puff.y - way[1]! * PASSED
  PROBE.z0 = puff.z - way[2]! * PASSED
  PROBE.x1 = puff.x + way[0]! * reach
  PROBE.y1 = puff.y + way[1]! * reach
  PROBE.z1 = puff.z + way[2]! * reach
  PROBE.pad = 0
  return confiner.confineMove(PROBE, 0) && confiner.out.ny <= GROUND_FACING
}

/**
 * Whether the puff's middle is farther in front of face `a` than of face `b` (their planes). A comparison, not two distances: a number a call that is not
 * inlined gives back is boxed on the heap.
 */
const isFartherFrom = (puff: CutPuff, a: Face, b: Face): boolean =>
  a.nx * puff.x + a.ny * puff.y + a.nz * puff.z - a.d > b.nx * puff.x + b.ny * puff.y + b.nz * puff.z - b.d

/** Whether the puff's middle is behind a face (on the far side of its plane, by more than `PASSED`). */
const isBehind = (puff: CutPuff, face: Face): boolean => face.nx * puff.x + face.ny * puff.y + face.nz * puff.z < face.d - PASSED

/** Whether a cut is on and its face is the same wall as `face`. */
const sameWall = (cut: PuffCut, face: Face): boolean => cut.on && cut.nx * face.nx + cut.ny * face.ny + cut.nz * face.nz > SAME_WALL

/**
 * The cut a newly found face goes in: the one of the same wall, else a free one, else the one whose face is farthest from the puff if it is farther than the
 * new face, which shows more of the ball through (a wall and the skirting in front of it: both near, the farther goes). Undefined: every cut is nearer.
 */
function cutFor(puff: CutPuff, face: Face): PuffCut | undefined {
  const cuts = puff.cuts
  for (let i = 0; i < PUFF_CUTS; i++) if (sameWall(cuts[i]!, face)) return cuts[i]
  for (let i = 0; i < PUFF_CUTS; i++) if (!cuts[i]!.on) return cuts[i]
  let farthest = cuts[0]!
  for (let i = 1; i < PUFF_CUTS; i++) if (isFartherFrom(puff, cuts[i]!, farthest)) farthest = cuts[i]!
  return isFartherFrom(puff, farthest, face) ? farthest : undefined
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

/** Cuts the puff at the wall ahead of it, along its velocity, if there is one within its reach (a still puff looks nowhere). */
function lookAhead(confiner: Confiner, puff: CutPuff): void {
  const speed = Math.sqrt(puff.vx * puff.vx + puff.vy * puff.vy + puff.vz * puff.vz)
  if (!(speed > 0)) return
  WAY[0] = puff.vx / speed
  WAY[1] = puff.vy / speed
  WAY[2] = puff.vz / speed
  cutAt(confiner, puff, WAY)
}

/** Points `WAY` back along the puff's velocity, where it came from (a still puff: nowhere, `null`). Written in place: numbers passed to a call are boxed on the heap. */
function backward(puff: CutPuff): Way | null {
  const speed = Math.sqrt(puff.vx * puff.vx + puff.vy * puff.vy + puff.vz * puff.vz)
  if (!(speed > 0)) return null
  WAY[0] = -puff.vx / speed
  WAY[1] = -puff.vy / speed
  WAY[2] = -puff.vz / speed
  return WAY
}

/** Points `WAY` along a cut's normal (`sign` 1, away from its wall) or against it (`sign` -1, into its wall). */
function along(cut: PuffCut, sign: 1 | -1): Way {
  WAY[0] = sign * cut.nx
  WAY[1] = sign * cut.ny
  WAY[2] = sign * cut.nz
  return WAY
}

/**
 * A cut the puff went round (the wall's edge, its hole) is behind it: the puff is on the other side of the face. Through a hole it now has the wall's other
 * face at its back, where it came from; into a recess of the wall (a doorway with its door shut, a window's reveal) it has the face at the recess's bottom
 * ahead, a few centimetres on, the shut leaf or the pane. Both are looked for at once (two probes, only when a puff passes a face's plane): the face it
 * passed was the one between it and the other side, and dropped with nothing in its place the puff shows through the leaf.
 */
function dropPassed(confiner: Confiner, puff: CutPuff): void {
  for (let i = 0; i < PUFF_CUTS; i++) {
    const cut = puff.cuts[i]!
    if (!cut.on || !isBehind(puff, cut)) continue
    cut.on = false
    const nx = cut.nx
    const ny = cut.ny
    const nz = cut.nz
    cutAt(confiner, puff, along(cut, 1))
    WAY[0] = -nx
    WAY[1] = -ny
    WAY[2] = -nz
    cutAt(confiner, puff, WAY)
  }
}

/** The cut is still a wall in front of the puff (a blast may have opened it). */
function keep(confiner: Confiner, puff: CutPuff, cut: PuffCut): void {
  if (!cut.on) return
  if (!probeAgain(confiner, puff, along(cut, -1))) {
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
  // whole numbers (`| 0`, `& 1`, `>> 1`): the turn divided as a float made the step of every puff box a number on the heap once the probe ahead came in
  const probeTurn = (turn / FRAMES_PER_PROBE) | 0
  // every other probe ahead, where it goes: a puff drifting at a wall reaches it with its square long before its middle is stopped there, and waiting for the
  // turn of that way (each way in turn) drew the square through the wall meanwhile (smoke on a shut door, seen from the next room). The other probes go round
  // the cuts and the ways as before, half as often: still one probe a turn, each a ray in the host's world
  if ((probeTurn & 1) === 0) {
    lookAhead(confiner, puff)
    return
  }
  const slot = (probeTurn >> 1) % (PROBES.length + PUFF_CUTS + 1)
  if (slot < PUFF_CUTS) keep(confiner, puff, puff.cuts[slot]!)
  else if (slot === PUFF_CUTS) {
    const back = backward(puff)
    if (back) cutAt(confiner, puff, back)
  } else cutAt(confiner, puff, PROBES[slot - PUFF_CUTS - 1]!)
}
