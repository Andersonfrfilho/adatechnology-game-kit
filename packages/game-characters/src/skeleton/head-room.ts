import { BLOW_REACTION_RULES, createPlant } from './blow-reaction'
import { bodyShellOf } from './interaction/shell'
import { createPosedSkeleton, poseSkeleton } from './skeleton'
import type { ClearanceBody } from './strike-close'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Room for the head of a body that folds over a blow with who struck it right ahead (owner, 2026-12-23: "ninguém atravessa ninguém, nada aparece cortado"). Half a metre from its attacker, a body hit in
 * the belly carried its head some 9 cm forward in the first tenth of a second, before its hips went back, and the attacker leans in by its own punch: the head went through the attacker's face and its
 * camera. Here the hips give way sooner by what the head lacks, the feet where they stand: the fold is all there, behind its place instead of ahead of it.
 */
export const HEAD_ROOM = Object.freeze({
  /** The gap from the attacker's eye to the head, and between the two heads: kept over `least`, and the hips begin to give at `from` (metres). A camera's near plane is at 5 cm. */
  eye: { least: 0.075, from: 0.18 },
  heads: { least: 0.035, from: 0.08 },
  /** The same while no blow shows (its guard leans it forward and the punch leans the attacker in): only what a head nearly in the camera lacks. */
  near: { eye: { least: 0.09, from: 0.12 }, heads: { least: 0.035, from: 0.05 } },
  /** What the hair adds to the head's ellipsoid, metres. */
  hair: 0.02,
  /** The most the hips go back by it, metres: farther, the body would not stand on its feet. */
  most: 0.19,
  /**
   * The fastest the hips go, metres a second: `back` folding over a blow, from the frame after the contact on (the skin stays under the fist that touches it), `near` before one and `settle` back from it (the fist on
   * its way follows the skin, read every frame: faster, it touched some millimetres off it), `home` with nobody there.
   */
  speed: { back: 1.5, near: 0.35, settle: 0.25, home: 0.5 },
})
type Range = { readonly least: number; readonly from: number }

/** The gap `range` leaves of `gap`: the same from `from` up, and never `least`, however near; no corner between the two. */
const keptGap = (gap: number, { least, from }: Range): number => (gap >= from ? gap : least + (from - least) * Math.exp((gap - from) / (from - least)))

type Place = { readonly x: number; readonly z: number; readonly yaw: number }
export type HeadRoom = {
  /** Moves the hips of `pose` back (in place) by what its head lacks to `other`'s, the body standing at `place`; `wanted`: it takes a blow now (false: it only stands near); `other` null: the hips come home. Answers how far they went, metres. */
  lay(pose: Float64Array, place: Place, other: ClearanceBody | null, wanted: boolean, dt: number): number
  /** The hips are home at once: the body goes down. */
  reset(): void
}

/** The head of a body as an ellipsoid: its joint, its centre off it and its half axes, all in the joint's frame. */
const headOf = (skeleton: Skeleton) => {
  const [joint, x, y, z, ...half] = bodyShellOf(skeleton).head as unknown as readonly [number, number, number, number, number, number, number]
  const { reference } = skeleton
  return { joint, off: [x - reference[joint * 3]!, y - reference[joint * 3 + 1]!, z - reference[joint * 3 + 2]!] as const, half }
}
type Head = ReturnType<typeof headOf>
type Vec = [number, number, number]

/** `v` turned by the orientation of joint `j`, `way` -1 back into the joint's frame. */
const turnBy = (posed: PosedSkeleton, j: number, v: readonly [number, number, number], way: 1 | -1): Vec => {
  const [qx, qy, qz, qw] = [0, 1, 2, 3].map((k) => posed.orientation[j * 4 + k]! * (k < 3 ? way : 1)) as [number, number, number, number]
  const tx = 2 * (qy * v[2] - qz * v[1])
  const ty = 2 * (qz * v[0] - qx * v[2])
  const tz = 2 * (qx * v[1] - qy * v[0])
  return [v[0] + qw * tx + qy * tz - qz * ty, v[1] + qw * ty + qz * tx - qx * tz, v[2] + qw * tz + qx * ty - qy * tx]
}
const centreOf = (head: Head, posed: PosedSkeleton): Vec => {
  const off = turnBy(posed, head.joint, head.off, 1)
  return [0, 1, 2].map((c) => posed.position[head.joint * 3 + c]! + off[c]!) as Vec
}
/** How far the head reaches from its centre along the unit way `to`. */
const reachOf = (head: Head, posed: PosedSkeleton, to: Vec): number => {
  const way = turnBy(posed, head.joint, to, -1)
  return Math.hypot(way[0] * head.half[0]!, way[1] * head.half[1]!, way[2] * head.half[2]!)
}
const yawed = (v: readonly [number, number, number], yaw: number): Vec => [v[0] * Math.cos(yaw) + v[2] * Math.sin(yaw), v[1], v[2] * Math.cos(yaw) - v[0] * Math.sin(yaw)]

export const createHeadRoom = (skeleton: Skeleton): HeadRoom => {
  const posed = createPosedSkeleton(skeleton)
  const plant = createPlant(skeleton)
  const mine = headOf(skeleton)
  let theirs: { readonly skeleton: Skeleton; readonly head: Head; readonly eyes: readonly [number, number] } | null = null
  let gone = 0
  let taking = false
  /** The way back, in this body's frame: the last one while nobody is there. */
  const back: [number, number] = [0, 0]
  /** How far back the hips of `pose` have to be for its head to have its room from `other`'s, metres; sets `back`. */
  const neededOf = (pose: Float64Array, place: Place, other: ClearanceBody, ranges: { readonly eye: Range; readonly heads: Range }): number => {
    if (theirs?.skeleton !== other.skeleton) theirs = { skeleton: other.skeleton, head: headOf(other.skeleton), eyes: [other.skeleton.index.get('eyeL')! * 3, other.skeleton.index.get('eyeR')! * 3] }
    const { head, eyes } = theirs
    // everything of the other in this body's frame
    const turn = other.yaw - place.yaw
    const at = yawed([other.x - place.x, other.y, other.z - place.z], -place.yaw)
    const here = (p: Vec): Vec => yawed(p, turn).map((v, c) => v + at[c]!) as Vec
    const drawn = other.posed
    const theirHead = here(centreOf(head, drawn))
    const eye = here([0, 1, 2].map((c) => (drawn.position[eyes[0] + c]! + drawn.position[eyes[1] + c]!) / 2) as Vec)
    const far = Math.hypot(at[0], at[2])
    if (far < 1e-6) return 0
    back[0] = -at[0] / far
    back[1] = -at[2] / far
    poseSkeleton(skeleton, pose, posed)
    const centre = centreOf(mine, posed)
    /** How much farther along `back` the head has to be from `from` once it is `by` back, its own reach and `reach` between them. */
    const lackOf = (from: Vec, by: number, range: Range, reach: (way: Vec) => number): number => {
      const way: Vec = [centre[0] + back[0] * by - from[0], centre[1] - from[1], centre[2] + back[1] * by - from[2]]
      const apart = Math.hypot(...way) || 1
      const unit = way.map((v) => v / apart) as Vec
      const gap = (left: number): number => left - reachOf(mine, posed, unit) - HEAD_ROOM.hair - reach(unit)
      // what the head would have where the fold alone leaves it says how much room it keeps
      const alone: Vec = [centre[0] - from[0], centre[1] - from[1], centre[2] - from[2]]
      const wide = Math.hypot(...alone) || 1
      const was = alone.map((v) => v / wide) as Vec
      const kept = keptGap(wide - reachOf(mine, posed, was) - HEAD_ROOM.hair - reach(was), range)
      return (kept - gap(apart)) / Math.max(0.4, unit[0] * back[0] + unit[2] * back[1])
    }
    let needed = 0
    for (let round = 0; round < 4; round++) {
      const lack = Math.max(
        lackOf(eye, needed, ranges.eye, () => 0),
        lackOf(theirHead, needed, ranges.heads, (way) => reachOf(head, drawn, yawed(way, -turn))),
      )
      needed = Math.max(0, Math.min(HEAD_ROOM.most, needed + lack))
    }
    return needed
  }
  return {
    lay(pose, place, other, wanted, dt) {
      const { speed } = HEAD_ROOM
      const touched = wanted && !taking
      taking = wanted
      if (!touched) {
        const needed = other ? neededOf(pose, place, other, wanted ? HEAD_ROOM : HEAD_ROOM.near) : 0
const give = wanted ? speed.back : speed.near
        const take = wanted ? speed.back : other ? speed.settle : speed.home
        gone = Math.max(gone - take * dt, Math.min(gone + give * dt, needed))
      }
      if (gone < 1e-5) return (gone = 0)
      plant.move(pose, back[0] * gone, back[1] * gone, gone * BLOW_REACTION_RULES.drop)
      return gone
    },
    reset() {
      gone = 0
      taking = false
    },
  }
}
