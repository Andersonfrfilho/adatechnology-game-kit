import { BLOW_REACTION_RULES, createPlant } from './blow-reaction'
import { bodyShellOf } from './interaction/shell'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { ClearanceBody } from './strike-close'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Room for the head of a body that folds over a blow with who struck it right ahead (owner, 2026-12-23: "ninguém atravessa ninguém, nada aparece cortado"). Half a metre from its attacker, a body hit in
 * the belly carried its head some 9 cm forward in the first tenth of a second, before its hips went back, and the attacker leans in by its own punch: the head went through the attacker's face and its
 * camera. Here the hips give way sooner by what the head lacks, the feet where they stand: the fold is all there, behind its place instead of ahead of it; only what the hips cannot give comes off the fold itself.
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
  /** What the hips do not give, late or at their most (a body in its guard folding over the hips it was hit at), the trunk folds less by: this much of the head's way at the most (metres), at `speed` (metres a second). */
  unbend: { most: 0.12, speed: 3 },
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
  /** Moves the hips of `pose` back (in place) by what its head lacks to `other`'s, the body standing at `place`; `wanted`: it takes a blow now (false: it only stands near); `other` null: the hips come home. `more`: kept over all that, metres. Answers how far they went, metres. */
  lay(pose: Float64Array, place: Place, other: ClearanceBody | null, wanted: boolean, dt: number, more?: number): number
  /** The hips are home at once: the body goes down. */
  reset(): void
}

/** The head of a body as an ellipsoid: its joint, its centre off it and its half axes, all in the joint's frame; `widest`: the longest of them. */
const headOf = (skeleton: Skeleton) => {
  const [joint, x, y, z, ...half] = bodyShellOf(skeleton).head as unknown as readonly [number, number, number, number, number, number, number]
  const { reference } = skeleton
  return { joint, off: [x - reference[joint * 3]!, y - reference[joint * 3 + 1]!, z - reference[joint * 3 + 2]!] as const, half, widest: Math.max(...half) }
}
type Head = ReturnType<typeof headOf>
type Vec = [number, number, number]

/** The farthest the middle of the head gets from the root of the body, whatever the pose: the bones up to it end to end, metres. */
const headSpanOf = (skeleton: Skeleton, head: Head): number => {
  let span = Math.hypot(...head.off)
  for (let j = head.joint; j >= 0; j = skeleton.parent[j]!) span += Math.hypot(skeleton.offset[j * 3]!, skeleton.offset[j * 3 + 1]!, skeleton.offset[j * 3 + 2]!)
  return span
}

// every frame for every body near the player: the vectors are kept, nothing is made
/** `v` turned by the orientation of joint `j`, `way` -1 back into the joint's frame, into `out` (which may be `v`). */
const turnBy = (posed: PosedSkeleton, j: number, v: readonly [number, number, number], way: 1 | -1, out: Vec): Vec => {
  const { orientation } = posed
  const qx = orientation[j * 4]! * way, qy = orientation[j * 4 + 1]! * way, qz = orientation[j * 4 + 2]! * way, qw = orientation[j * 4 + 3]!
  const vx = v[0], vy = v[1], vz = v[2]
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  out[0] = vx + qw * tx + qy * tz - qz * ty
  out[1] = vy + qw * ty + qz * tx - qx * tz
  out[2] = vz + qw * tz + qx * ty - qy * tx
  return out
}
const centreOf = (head: Head, posed: PosedSkeleton, out: Vec): Vec => {
  turnBy(posed, head.joint, head.off, 1, out)
  for (let c = 0; c < 3; c++) out[c] = posed.position[head.joint * 3 + c]! + out[c]!
  return out
}
const TURNED: Vec = [0, 0, 0]
/** How far the head reaches from its centre along the unit way `to`. */
const reachOf = (head: Head, posed: PosedSkeleton, to: Vec): number => {
  const way = turnBy(posed, head.joint, to, -1, TURNED)
  return Math.hypot(way[0] * head.half[0]!, way[1] * head.half[1]!, way[2] * head.half[2]!)
}
/** `v` turned `yaw` radians about +y, into `out` (which may be `v`). */
const yawed = (v: readonly [number, number, number], yaw: number, out: Vec): Vec => {
  const x = v[0], z = v[2]
  out[0] = x * Math.cos(yaw) + z * Math.sin(yaw)
  out[1] = v[1]
  out[2] = z * Math.cos(yaw) - x * Math.sin(yaw)
  return out
}

export const createHeadRoom = (skeleton: Skeleton): HeadRoom => {
  const posed = createPosedSkeleton(skeleton)
  const plant = createPlant(skeleton)
  const mine = headOf(skeleton)
  let theirs: { readonly skeleton: Skeleton; readonly head: Head; readonly eyes: readonly [number, number] } | null = null
  let gone = 0
  /** How much of the head's way the trunk folds less by now, metres; the joints that do, and how high the head is over them. */
  let unbent = 0
  const bends = (['lumbar', 'thoracic'] as const).map((id) => {
    const joint = skeleton.index.get(id)!
    const slot = poseSlot(skeleton, id, 'flexion')
    return { slot, low: skeleton.min[joint * 3 + slot - skeleton.slot[joint]!]!, under: skeleton.reference[mine.joint * 3 + 1]! - skeleton.reference[joint * 3 + 1]! }
  })
  let taking = false
  /** The way back, in this body's frame: the last one while nobody is there. */
  const back: [number, number] = [0, 0]
  const span = headSpanOf(skeleton, mine)
  // of the other, in this body's frame
  const at: Vec = [0, 0, 0], theirHead: Vec = [0, 0, 0], eye: Vec = [0, 0, 0], centre: Vec = [0, 0, 0]
  const way: Vec = [0, 0, 0], unit: Vec = [0, 0, 0], was: Vec = [0, 0, 0], across: Vec = [0, 0, 0]
  let turn = 0
  /** How far their head reaches along `to` (this body's frame). */
  const theirReach = (to: Vec): number => reachOf(theirs!.head, drawn!, yawed(to, -turn, across))
  let drawn: PosedSkeleton | null = null
  /** `p` of the other's frame into this one's, in place. */
  const here = (p: Vec): void => {
    yawed(p, turn, p)
    for (let c = 0; c < 3; c++) p[c] = p[c]! + at[c]!
  }
  /** How much farther along `back` the head has to be from `from` once it is `by` back, its own reach and theirs (`headed`: `from` is their head) between them. */
  const lackOf = (from: Vec, by: number, range: Range, headed: boolean): number => {
    way[0] = centre[0] + back[0] * by - from[0]
    way[1] = centre[1] - from[1]
    way[2] = centre[2] + back[1] * by - from[2]
    const apart = Math.hypot(way[0], way[1], way[2]) || 1
    for (let c = 0; c < 3; c++) unit[c] = way[c]! / apart
    const gap = apart - reachOf(mine, posed, unit) - HEAD_ROOM.hair - (headed ? theirReach(unit) : 0)
    // what the head would have where the fold alone leaves it says how much room it keeps
    for (let c = 0; c < 3; c++) was[c] = centre[c]! - from[c]!
    const wide = Math.hypot(was[0], was[1], was[2]) || 1
    for (let c = 0; c < 3; c++) was[c] = was[c]! / wide
    const kept = keptGap(wide - reachOf(mine, posed, was) - HEAD_ROOM.hair - (headed ? theirReach(was) : 0), range)
    return (kept - gap) / Math.max(0.4, unit[0] * back[0] + unit[2] * back[1])
  }
  /** How far back the hips of `pose` have to be for its head to have its room from `other`'s, metres; sets `back`. */
  const neededOf = (pose: Float64Array, place: Place, other: ClearanceBody, asked: { readonly eye: Range; readonly heads: Range }, more: number): number => {
    const ranges = more > 0 ? { eye: { least: asked.eye.least + more, from: asked.eye.from + more }, heads: { least: asked.heads.least + more, from: asked.heads.from + more } } : asked
    if (theirs?.skeleton !== other.skeleton) theirs = { skeleton: other.skeleton, head: headOf(other.skeleton), eyes: [other.skeleton.index.get('eyeL')! * 3, other.skeleton.index.get('eyeR')! * 3] }
    const { head, eyes } = theirs
    turn = other.yaw - place.yaw
    at[0] = other.x - place.x
    at[1] = other.y
    at[2] = other.z - place.z
    yawed(at, -place.yaw, at)
    drawn = other.posed
    here(centreOf(head, drawn, theirHead))
    for (let c = 0; c < 3; c++) eye[c] = (drawn.position[eyes[0] + c]! + drawn.position[eyes[1] + c]!) / 2
    here(eye)
    const far = Math.hypot(at[0], at[2])
    if (far < 1e-6) return 0
    // too far for the head to lack room whatever the pose, and nothing to take back: it is not even posed
    const least = span + mine.widest + HEAD_ROOM.hair
    if (gone === 0 && Math.hypot(eye[0] - pose[0]!, eye[2] - pose[2]!) - least >= ranges.eye.from && Math.hypot(theirHead[0] - pose[0]!, theirHead[2] - pose[2]!) - least - head.widest >= ranges.heads.from) return 0
    back[0] = -at[0] / far
    back[1] = -at[2] / far
    poseSkeleton(skeleton, pose, posed)
    centreOf(mine, posed, centre)
    let needed = 0
    for (let round = 0; round < 4; round++) {
      const lack = Math.max(lackOf(eye, needed, ranges.eye, false), lackOf(theirHead, needed, ranges.heads, true))
      needed = Math.max(0, Math.min(HEAD_ROOM.most + HEAD_ROOM.unbend.most, needed + lack))
    }
    return needed
  }
  return {
    lay(pose, place, other, wanted, dt, more = 0) {
      const { speed } = HEAD_ROOM
      const touched = wanted && !taking
      taking = wanted
      if (!touched) {
        const needed = other ? neededOf(pose, place, other, wanted ? HEAD_ROOM : HEAD_ROOM.near, more) : 0
        const give = wanted ? speed.back : speed.near
        const take = wanted ? speed.back : other ? speed.settle : speed.home
        gone = Math.max(gone - take * dt, Math.min(gone + give * dt, needed, HEAD_ROOM.most))
        const { most, speed: rate } = HEAD_ROOM.unbend
        const short = wanted ? Math.min(most, needed - gone) : 0
        unbent = Math.max(0, unbent - rate * dt, Math.min(unbent + rate * dt, short))
      }
      for (const { slot, low, under } of bends) pose[slot] = Math.max(Math.min(low, pose[slot]!), pose[slot]! - ((unbent / bends.length / under) * 180) / Math.PI)
      if (gone < 1e-5) return (gone = 0)
      plant.move(pose, back[0] * gone, back[1] * gone, gone * BLOW_REACTION_RULES.drop)
      return gone
    },
    reset() {
      gone = 0
      unbent = 0
      taking = false
    },
  }
}
