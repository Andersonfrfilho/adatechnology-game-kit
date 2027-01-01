import { groundOf } from './ground/clips'
import { lowestOf } from './ground/volume'
import { limitsOf, turnBody } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import { WALL_LIMBS, depthInWall } from './wall-clearance'
import type { WallAcross } from './wall-clearance'

/**
 * Hands on the top of a wall and feet on the face of it: a limb turned at its own joints until its end is where it holds on, the hand flat on the top, and nothing of the limb is in the wall, all in one solve
 * (damped least squares on the limb's own joints, each inside its range). `createArmIk` knows no wall and keeps the last solve of one arm; this one starts from the pose it is given, so that one serves a crowd.
 */

/** Where the wrist of a hand on the top of a wall is: over the top and past its edge (m; less than 0: short of it, the forearm down the face and only the hand over), and the flesh under its fingers (m). */
export const WALL_GRIP = { over: 0.045, past: -0.02, flesh: 0.018 } as const

/** What a limb is asked for, in the body's own place (metres). The weights go from 0, nothing, to 1. */
export type LimbAim = {
  /** Where its end is to be (the wrist; the joint of the toes), and how much of that it is held to. */
  x: number
  y: number
  z: number
  holds: number
  /** The hand flat, its fingers ahead and their tips at the height `tip`; of a foot, pointing ahead with its ankle that high. */
  lies: number
  tip: number
  /** Where its elbow or its knee would rather be. */
  midX: number
  midY: number
  midZ: number
  bends: number
  /** The limb goes over the top: how much what of it is in the wall comes out up there, by neither face. */
  over: number
}
export const createLimbAim = (): LimbAim => ({ x: 0, y: 0, z: 0, holds: 0, lies: 0, tip: 0, midX: 0, midY: 0, midZ: 0, bends: 0, over: 0 })

export type WallLimb = 'armL' | 'armR' | 'legL' | 'legR'
const SIDES = ['L', 'R'] as const
const LEG_AXES = [['hip', 'flexion'], ['hip', 'abduction'], ['hip', 'internalRotation'], ['knee', 'flexion'], ['ankle', 'dorsiflexion']] as const
const ARM_AXES = [['shoulder', 'flexion'], ['shoulder', 'abduction'], ['shoulder', 'internalRotation'], ['elbow', 'flexion'], ['forearm', 'pronation'], ['wrist', 'flexion'], ['wrist', 'radialDeviation']] as const
/** The joints that are posed again as a limb is turned, parents first. */
const LEG_CHAIN = ['hip', 'knee', 'ankle', 'toes'] as const
const ARM_CHAIN = ['shoulder', 'elbow', 'forearm', 'wrist', 'indexMCP', 'littleMCP', 'middleMCP', 'middlePIP', 'middleDIP'] as const
/** Points looked at along a stretch of a limb. */
const LOOKS = 9
/** What each thing asked for counts: metres to metres, and a degree off the pose it is given (m). */
const COUNTS = { lies: 0.6, aims: 0.08, bends: 0.5, wall: 2.5, keeps: 0.00025 } as const
/** Metres in the wall that are let be. */
const LETS = 0.003
/** Metres from a face in which what has to come out over the top starts to count. */
const FACE_EASE = 0.03
/** The same for the chest that comes over it, and how far that is lifted at most (m): more is a body that does not go over this wall. */
const [CHEST_EASE, CHEST_MOST] = [0.045, 0.05]
/** Radians off square to the wall up to which the chest is lifted over it, and by twice which not at all: one still turning to it has a shoulder past it before the other. */
const SQUARE = 0.08
/** Metres farther a face is than the top for a limb that goes over it. */
const FACES = 0.4
/** Shares of an arm's length it is never straighter than, and the least its two bones leave between its ends, folded (m). */
const [STRAIGHT, FOLDED] = [0.985, 0.03]
/** Degrees a joint turns at most in a step, and the one that tells its slope. */
const [STRIDE, PROBE] = [14, 0.5]
/** A limb is first put roughly where it is asked for: by its first angles and joints alone, in longer steps. */
const PLACING = { axes: 4, links: 4, stride: 30, steps: 10 } as const
/** Damping of a step, metres a degree. */
const DAMPING = 0.0007 ** 2
/** What has come this near (m, all of it) is there. */
const THERE = 4e-4
/** What is asked for: the end, the hand (its tip's height, its roll, its heading), the joint between, each stretch in the wall. */
const ROWS = 12
const AXES = ARM_AXES.length

export type WallHold = {
  /** The joint angles being solved, those of the last pose opened (degrees, the layout of a pose; the root's are 0). */
  readonly angles: Float64Array
  /** The joint angles each limb is turned by. */
  readonly slots: Readonly<Record<WallLimb, Int32Array>>
  /** `turn`: the radians its place is turned from square to the wall, which is what everything here is square to. */
  open(pose: MixablePose, turn?: number): void
  /** Remembers the limbs of `pose`, the frame before. */
  keep(pose: MixablePose): void
  /** Leaves each joint of a limb no farther than `most` degrees from where the frame before had it, and neither its end nor the joint between farther than `reach` metres. */
  slow(limb: WallLimb, most: number, reach: number): void
  /** Leaves a limb `share` of the way from the pose that was opened to what it was turned to. */
  ease(limb: WallLimb, share: number): void
  /** Turns a limb of the open pose to what it is asked for, out of `wall`. Returns how far its end is from there (m). */
  solve(limb: WallLimb, aim: Readonly<LimbAim>, wall: WallAcross, steps: number): number
  /** Where a joint of the open pose is, in the body's own place, into `into`. */
  placeOf(joint: number, into: Float64Array): void
  /** The side of the line from its shoulder to its hand that the elbow of an arm is on by `angles` (m), into `into`. */
  sideOf(limb: 'armL' | 'armR', into: Float64Array): void
  /** Lifts the open pose until neither shoulder is in the top of `wall`: no turn of an arm gets that out. */
  liftChest(wall: WallAcross): void
  /**
   * Has the elbow of `limb` be where its bones let it as its hand is at `aim`, to the side (x, y, z) of the line from its shoulder. A hand asked for out of the arm's reach, or nearer than it folds and `room` metres
   * more, is moved to where it is not.
   */
  bend(limb: 'armL' | 'armR', aim: LimbAim, x: number, y: number, z: number, room?: number): void
  /** Writes the open pose, its limbs as they were turned. */
  close(pose: MixablePose): void
}

/** Made once for a skeleton; no allocation per call. */
const createWallHold = (skeleton: Skeleton): WallHold => {
  const { min, max } = limitsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const angles = createPose(skeleton)
  const q = new Float64Array(4)
  const p = new Float64Array(3)
  const limbOf = (isLeg: boolean, side: 'L' | 'R') => ({
    isLeg,
    stretches: WALL_LIMBS[isLeg ? 0 : 1]!.map(([from, to, a, b]) => [skeleton.index.get(from + side)!, skeleton.index.get(to + side)!, a, b] as const),
    slots: Int32Array.from((isLeg ? LEG_AXES : ARM_AXES).map(([joint, axis]) => poseSlot(skeleton, joint + side, axis))),
    chain: Int32Array.from((isLeg ? LEG_CHAIN : ARM_CHAIN).map((joint) => skeleton.index.get(joint + side)!)),
    end: skeleton.index.get((isLeg ? 'toes' : 'wrist') + side)!,
    from: skeleton.index.get((isLeg ? 'hip' : 'shoulder') + side)!,
    mid: skeleton.index.get((isLeg ? 'knee' : 'elbow') + side)!,
    tip: skeleton.index.get((isLeg ? 'ankle' : 'middleDIP') + side)!,
    index: skeleton.index.get(`indexMCP${side}`)!,
    little: skeleton.index.get(`littleMCP${side}`)!,
  })
  poseSkeleton(skeleton, angles, posed, false)
  const lengthOf = (from: string, to: string): number => {
    const [i, j] = [skeleton.index.get(from)! * 3, skeleton.index.get(to)! * 3]
    return Math.hypot(posed.position[i]! - posed.position[j]!, posed.position[i + 1]! - posed.position[j + 1]!, posed.position[i + 2]! - posed.position[j + 2]!)
  }
  const [upper, fore] = [lengthOf('shoulderL', 'elbowL'), lengthOf('elbowL', 'wristL')]
  // the arm at the end of its fold
  const least = Math.sqrt(upper * upper + fore * fore + 2 * upper * fore * Math.cos((max[poseSlot(skeleton, 'elbowL', 'flexion')]! * Math.PI) / 180)) + FOLDED
  const limbs = { armL: limbOf(false, 'L'), armR: limbOf(false, 'R'), legL: limbOf(true, 'L'), legR: limbOf(true, 'R') } as const
  const [off, tried] = [new Float64Array(ROWS), new Float64Array(ROWS)]
  const slopes = new Float64Array(ROWS * AXES)
  const normal = new Float64Array(AXES * AXES)
  const pull = new Float64Array(AXES)
  const turn = new Float64Array(AXES)
  const ended = new Uint8Array(AXES)
  const given = new Float64Array(AXES)
  const [opened, kept] = [createPose(skeleton), createPose(skeleton)]
  const [a, b, c] = [new Float64Array(3), new Float64Array(3), new Float64Array(3)]
  const placeOf = (joint: number, into: Float64Array): void => {
    const at = posed.position
    const [x, y, z] = [at[joint * 3]! - at[0]!, at[joint * 3 + 1]! - at[1]!, at[joint * 3 + 2]! - at[2]!]
    const tx = 2 * (q[1]! * z - q[2]! * y)
    const ty = 2 * (q[2]! * x - q[0]! * z)
    const tz = 2 * (q[0]! * y - q[1]! * x)
    into[0] = p[0]! + x + q[3]! * tx + q[1]! * tz - q[2]! * ty
    into[1] = p[1]! + y + q[3]! * ty + q[2]! * tx - q[0]! * tz
    into[2] = p[2]! + z + q[3]! * tz + q[0]! * ty - q[1]! * tx
  }
  let aside = 0
  /** Turns the open body about the vertical of its place. */
  const turnPlace = (by: number): void => {
    if (by === 0) return
    const [c, s] = [Math.cos(by), Math.sin(by)]
    const [x, z] = [p[0]!, p[2]!]
    p[0] = x * c + z * s
    p[2] = z * c - x * s
    const [half, up] = [Math.cos(by / 2), Math.sin(by / 2)]
    const [qx, qy, qz, qw] = [q[0]!, q[1]!, q[2]!, q[3]!]
    q[0] = half * qx + up * qz
    q[1] = half * qy + up * qw
    q[2] = half * qz - up * qx
    q[3] = half * qw - up * qy
  }
  /** How far the limb is from each thing it is asked for, weighed, into `into`. */
  const weigh = (limb: (typeof limbs)[WallLimb], aim: Readonly<LimbAim>, wall: WallAcross | null, into: Float64Array): void => {
    into.fill(0)
    placeOf(limb.end, a)
    into[0] = (a[0]! - aim.x) * aim.holds
    into[1] = (a[1]! - aim.y) * aim.holds
    into[2] = (a[2]! - aim.z) * aim.holds
    if (wall && aim.lies > 0) {
      placeOf(limb.tip, b)
      into[3] = (b[1]! - aim.tip) * aim.lies * COUNTS.lies
      into[4] = (b[0]! - a[0]!) * aim.lies * (limb.isLeg ? COUNTS.aims : COUNTS.aims / 8)
      if (!limb.isLeg) {
        placeOf(limb.index, a)
        placeOf(limb.little, b)
        into[5] = (a[1]! - b[1]!) * aim.lies * COUNTS.lies
      }
    }
    if (aim.bends > 0) {
      placeOf(limb.mid, a)
      into[6] = (a[0]! - aim.midX) * aim.bends * COUNTS.bends
      into[7] = (a[1]! - aim.midY) * aim.bends * COUNTS.bends
      into[8] = (a[2]! - aim.midZ) * aim.bends * COUNTS.bends
    }
    if (wall) for (let s = 0; s < limb.stretches.length; s++) {
      const [from, to, atFrom, atTo] = limb.stretches[s]!
      placeOf(from, a)
      placeOf(to, b)
      let sum = 0
      for (let n = 0; n <= LOOKS; n++) {
        const share = n / LOOKS
        const [y, z, flesh] = [a[1]! + (b[1]! - a[1]!) * share, a[2]! + (b[2]! - a[2]!) * share, atFrom + (atTo - atFrom) * share]
        const past = wall.half + flesh - Math.abs(z + wall.along)
        const depth = aim.over > 0 && past > 0 ? Math.max(0, Math.min(wall.height + flesh - y, past + FACES * aim.over)) * Math.min(1, past / FACE_EASE) : depthInWall(y, z, flesh, wall)
        sum += Math.max(0, depth - LETS) ** 2
      }
      into[9 + s] = Math.sqrt(sum) * COUNTS.wall
    }
  }
  /** Steps of the solve: with `wall`, all of the limb; without, only where its end and the joint between go. */
  const stepTo = (limb: (typeof limbs)[WallLimb], aim: Readonly<LimbAim>, wall: WallAcross | null, steps: number): void => {
    const { slots, chain } = limb
    const [axes, links, stride] = wall ? [slots.length, chain.length, STRIDE] : [PLACING.axes, PLACING.links, PLACING.stride]
    poseJoints(skeleton, angles, posed, chain, 0, links)
    weigh(limb, aim, wall, off)
    for (let step = 0; step < steps; step++) {
      let far = 0
      for (let r = 0; r < ROWS; r++) far += off[r]! * off[r]!
      if (far < THERE * THERE) break
      for (let n = 0; n < axes; n++) {
        const slot = slots[n]!
        const was = angles[slot]!
        const way = was + PROBE > max[slot]! ? -PROBE : PROBE
        angles[slot] = was + way
        poseJoints(skeleton, angles, posed, chain, 0, links)
        weigh(limb, aim, wall, tried)
        for (let r = 0; r < ROWS; r++) slopes[r * AXES + n] = (tried[r]! - off[r]!) / way
        angles[slot] = was
      }
      for (let n = 0; n < axes; n++) {
        pull[n] = (given[n]! - angles[slots[n]!]!) * COUNTS.keeps ** 2
        for (let r = 0; r < ROWS; r++) pull[n]! -= slopes[r * AXES + n]! * off[r]!
        for (let m = 0; m < axes; m++) {
          let sum = n === m ? DAMPING + COUNTS.keeps ** 2 : 0
          for (let r = 0; r < ROWS; r++) sum += slopes[r * AXES + n]! * slopes[r * AXES + m]!
          normal[n * AXES + m] = sum
        }
      }
      // a joint at its end stays there, and the others make up for it
      ended.fill(0)
      for (let isFree = false, tries = 0; !isFree && tries < axes; tries++) {
        isFree = true
        eliminate(normal, pull, ended, turn, axes)
        for (let n = 0; n < axes; n++) {
          if (ended[n] === 1) continue
          const was = angles[slots[n]!]!
          const to = Math.min(Math.max(max[slots[n]!]!, was), Math.max(Math.min(min[slots[n]!]!, was), was + Math.min(stride, Math.max(-stride, turn[n]!))))
          if (Math.abs(to - was - turn[n]!) < 1e-9) continue
          turn[n] = to - was
          ended[n] = 1
          isFree = false
        }
      }
      for (let n = 0; n < axes; n++) angles[slots[n]!]! += turn[n]!
      poseJoints(skeleton, angles, posed, chain, 0, links)
      // the swing of a ball joint ends on a cone: what it was clamped to is what it has
      for (let n = 0; n < axes; n++) angles[slots[n]!] = posed.angles[slots[n]!]!
      weigh(limb, aim, wall, off)
    }
  }
  return {
    angles,
    slots: { armL: limbs.armL.slots, armR: limbs.armR.slots, legL: limbs.legL.slots, legR: limbs.legR.slots },
    placeOf,
    open(pose, turned = 0) {
      angles.set(pose.angles)
      for (let k = 0; k < 3; k++) angles[k] = 0
      for (let k = 0; k < skeleton.slotCount[0]!; k++) angles[skeleton.slot[0]! + k] = 0
      for (let k = 0; k < 4; k++) q[k] = pose.orientation[k]!
      for (let k = 0; k < 3; k++) p[k] = pose.position[k]!
      opened.set(angles)
      aside = turned
      turnPlace(aside)
      poseSkeleton(skeleton, angles, posed, false)
    },
    keep(pose) {
      kept.set(pose.angles)
    },
    slow(name, most, reach) {
      const { slots, chain, mid, end } = limbs[name]
      for (let n = 0; n < slots.length; n++) {
        const slot = slots[n]!
        turn[n] = Math.min(most, Math.max(-most, angles[slot]! - kept[slot]!))
        angles[slot] = kept[slot]!
      }
      poseJoints(skeleton, angles, posed, chain, 0, chain.length)
      placeOf(end, a)
      placeOf(mid, c)
      for (let n = 0; n < slots.length; n++) angles[slots[n]!] = kept[slots[n]!]! + turn[n]!
      poseJoints(skeleton, angles, posed, chain, 0, chain.length)
      placeOf(end, b)
      // each joint within its own pace, they still add up at the hand
      let far = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!)
      placeOf(mid, b)
      far = Math.max(far, Math.hypot(b[0]! - c[0]!, b[1]! - c[1]!, b[2]! - c[2]!))
      if (far > reach) for (let n = 0; n < slots.length; n++) angles[slots[n]!] = kept[slots[n]!]! + (turn[n]! * reach) / far
    },
    ease(name, share) {
      if (share < 1) for (const slot of limbs[name].slots) angles[slot] = opened[slot]! + (angles[slot]! - opened[slot]!) * share
    },
    solve(name, aim, wall, steps) {
      const limb = limbs[name]
      for (let n = 0; n < limb.slots.length; n++) given[n] = angles[limb.slots[n]!]!
      if (aim.holds > 0) stepTo(limb, aim, null, PLACING.steps)
      stepTo(limb, aim, wall, steps)
      return Math.hypot(off[0]!, off[1]!, off[2]!)
    },
    sideOf(name, into) {
      const { chain, from, mid, end } = limbs[name]
      poseJoints(skeleton, angles, posed, chain, 0, chain.length)
      placeOf(from, a)
      placeOf(mid, b)
      placeOf(end, into)
      let [line, far] = [0, 1e-9]
      for (let c = 0; c < 3; c++) {
        line += (into[c]! - a[c]!) * (b[c]! - a[c]!)
        far += (into[c]! - a[c]!) ** 2
      }
      for (let c = 0; c < 3; c++) into[c] = b[c]! - a[c]! - ((into[c]! - a[c]!) * line) / far
    },
    liftChest(wall) {
      let lift = 0
      for (const limb of [limbs.armL, limbs.armR]) {
        placeOf(limb.from, a)
        const flesh = limb.stretches[0]![2]
        const past = wall.half + flesh - Math.abs(a[2]! + wall.along)
        if (past > 0) lift = Math.max(lift, (wall.height + flesh - a[1]!) * Math.min(1, past / CHEST_EASE))
      }
      p[1]! += Math.min(CHEST_MOST, lift) * Math.min(1, Math.max(0, 2 - Math.abs(aside) / SQUARE))
    },
    bend(name, aim, x, y, z, room = 0) {
      placeOf(limbs[name].from, a)
      let [dx, dy, dz] = [aim.x - a[0]!, aim.y - a[1]!, aim.z - a[2]!]
      const far = Math.max(1e-6, Math.hypot(dx, dy, dz))
      const reach = Math.min((upper + fore) * STRAIGHT, Math.max(least + room, far))
      dx /= far
      dy /= far
      dz /= far
      aim.x = a[0]! + dx * reach
      aim.y = a[1]! + dy * reach
      aim.z = a[2]! + dz * reach
      const along = (upper * upper - fore * fore + reach * reach) / (2 * reach)
      const line = x * dx + y * dy + z * dz
      const [sx, sy, sz] = [x - line * dx, y - line * dy, z - line * dz]
      const round = Math.sqrt(Math.max(0, upper * upper - along * along)) / Math.max(1e-6, Math.hypot(sx, sy, sz))
      aim.midX = a[0]! + dx * along + sx * round
      aim.midY = a[1]! + dy * along + sy * round
      aim.midZ = a[2]! + dz * along + sz * round
      aim.bends = aim.holds
    },
    close(pose) {
      turnPlace(-aside)
      poseSkeleton(skeleton, angles, posed, false)
      turnBody(posed, skeleton.count, q[0]!, q[1]!, q[2]!, q[3]!, p[0]!, p[1]!, p[2]!)
      pose.position.set(posed.position)
      pose.orientation.set(posed.orientation)
      const root = skeleton.slot[0]!
      for (let k = 3; k < angles.length; k++) if (k < root || k >= root + skeleton.slotCount[0]!) pose.angles[k] = posed.angles[k]!
      pose.low = lowestOf(groundOf(skeleton).volume, posed)
    },
  }
}

const ROWS_LEFT = new Float64Array(AXES * AXES)
/** Solves the symmetric positive definite `normal` x = `pull` of `count` unknowns into `x`; those that are `ended` are known: `x` has them. */
const eliminate = (normal: Float64Array, pull: Float64Array, ended: Uint8Array, x: Float64Array, count: number): void => {
  const rows = ROWS_LEFT
  rows.set(normal)
  for (let i = 0; i < count; i++) {
    if (ended[i] === 1) continue
    let sum = pull[i]!
    for (let c = 0; c < count; c++) if (ended[c] === 1) sum -= normal[i * AXES + c]! * x[c]!
    x[i] = sum
  }
  for (let i = 0; i < count; i++) for (let r = i + 1; r < count; r++) {
    if (ended[i] === 1 || ended[r] === 1) continue
    const f = rows[r * AXES + i]! / rows[i * AXES + i]!
    for (let c = i; c < count; c++) rows[r * AXES + c]! -= f * rows[i * AXES + c]!
    x[r]! -= f * x[i]!
  }
  for (let i = count - 1; i >= 0; i--) {
    if (ended[i] === 1) continue
    for (let c = i + 1; c < count; c++) if (ended[c] === 0) x[i]! -= rows[i * AXES + c]! * x[c]!
    x[i]! /= rows[i * AXES + i]!
  }
}

const HOLDS = new WeakMap<Skeleton, WallHold>()
export const wallHoldOf = (skeleton: Skeleton): WallHold => {
  let hold = HOLDS.get(skeleton)
  if (!hold) HOLDS.set(skeleton, (hold = createWallHold(skeleton)))
  return hold
}

// ---- a change of what it does, at a wall

/** The wall a body changes what it does at, from where it is now. `turn`: radians the body is still turned from square to it (a yaw). `since`: seconds since the frame that `out` still has, of the same change; its limbs go on from there, no faster than a limb goes. `starts`: this is the first frame of the change, and the one before had the body as it was. `hands`: they take hold of the top of it, let go of it on the way over, or go over it from wherever they were; left out, none of it. */
export type WallAtHand = WallAcross & { readonly turn?: number; readonly since?: number | undefined; readonly starts?: boolean; readonly hands?: 'take' | 'leave' | 'over' | undefined }
/** Seconds the hand that is nearer takes to the top, and how much later the other is there. */
const [TAKES, LATER] = [0.19, 0.1]
/** Seconds in which a hand that does not hold on comes up to the top. */
const COMES_UP = 0.2
/** Where its shoulder is past the middle of the wall (m) from when to when a hand goes over the top to the other side, and from when to when it goes down there; the other hand does that much later. */
const LEAVES = { ahead: [-0.28, 0], down: [-0.02, 0.2], later: 0.05 } as const
/** The heel of a hand that holds on comes up as the body goes over it, the wrist at its end: from when to when (s), and how far (m). */
const HEEL = { from: 0, to: 0.1, up: 0.07 } as const
/** Metres a hand goes higher than it holds on its way, and how far off the face it comes up. */
const [CLEARS, UP_FACE] = [0.05, 0.15]
/** How much of its place a hand on its way is held to: the wall goes before it. */
const LOOSE = 0.4
/** How far to its side and up an elbow goes as the hand goes over the top, to what it does before and after. */
const WINGS = { out: 0.5, up: 0.6, hand: 0.1, room: 0.08, take: 2.6 } as const
/** How far short of where a hand holds on the joint of the toes stays (m). */
const FOOT = 0.025
/** Seconds of the end of the change in which a limb goes over to what it does next. */
const LETS_GO = [0.5, 0.6] as const
/** And from when on a leg, which has farther to go. */
const LEGS_GO = 0.4
/** Steps of a solve a frame, and of the one after it that only takes the limb off the wall. */
const [STEPS, LAST_STEPS] = [7, 4]
const smoothBetween = (from: number, to: number, seconds: number): number => {
  const t = Math.min(1, Math.max(0, (seconds - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
/** How near to where a hand holds on it is there (m). */
const HELD_BY = 0.03
/** Whether a body in `pose` has both its hands on the top of a wall `height` metres over its feet. */
export const isOnWallTop = (skeleton: Skeleton, pose: MixablePose, height: number): boolean =>
  SIDES.every((side) => Math.abs(pose.position[skeleton.index.get(`wrist${side}`)! * 3 + 1]! - height - WALL_GRIP.over) < HELD_BY)
/** Degrees a second at most that a joint of an arm turns. */
const FASTEST = 1200
/** Metres a second at most that a hand goes from its own body: one that is thrown at an edge. */
const HAND_FASTEST = 6
const AIM = createLimbAim()
const SIDE = new Float64Array(3)
const CHEST = new Float64Array(3)

/**
 * `out`, a body `seconds` into the change from `was` to `next`, with its limbs out of the wall it does it at: two clips that each clear a wall do not when their angles are mixed. A hand that takes hold goes up
 * the face and only then over the top, one ahead of the other; one that lets go stays where it holds until the chest is up, then goes over the top and down the other side. No allocation.
 */
export const followAtWall = (skeleton: Skeleton, was: MixablePose, next: MixablePose, seconds: number, out: MixablePose, wall: WallAtHand): void => {
  const hold = wallHoldOf(skeleton)
  const turn = wall.turn ?? 0
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  hold.open(out, turn)
  if (wall.hands === 'leave' || wall.hands === 'over') hold.liftChest(wall)
  const edge = -wall.along - wall.half + WALL_GRIP.past
  const on = wall.height + WALL_GRIP.over
  const [left, right] = [skeleton.index.get('wristL')! * 3, skeleton.index.get('wristR')! * 3]
  const [shoulderLeft, shoulderRight] = [skeleton.index.get('shoulderL')! * 3, skeleton.index.get('shoulderR')! * 3]
  const [toesLeft, toesRight] = [skeleton.index.get('toesL')!, skeleton.index.get('toesR')!]
  const isLeftFirst = was.position[left + 1]! >= was.position[right + 1]! - 1e-3
  const share = 1 - smoothBetween(LEGS_GO, LETS_GO[1], seconds)
  for (let n = 0; n < SIDES.length; n++) {
    const at = n === 0 ? left : right
    // what it was turns with it; what it goes over to is square to the wall
    const [fromX, fromY, fromZ] = [was.position[at]! * c + was.position[at + 2]! * s, was.position[at + 1]!, was.position[at + 2]! * c - was.position[at]! * s]
    const isFirst = isLeftFirst === (n === 0)
    const limb = n === 0 ? 'armL' : 'armR'
    const shoulder = n === 0 ? shoulderLeft : shoulderRight
    let [turned, wings, lifts, rooms] = [0, 0, 0, 0]
    // as far from its shoulder as it will be, wherever the change has the shoulder by now: an arm it can have
    hold.placeOf(shoulder / 3, CHEST)
    const ofChest = wall.hands === 'take' ? 0 : 1
    const toX = next.position[at]! + (CHEST[0]! - next.position[shoulder]!) * ofChest
    const toY = next.position[at + 1]! + (CHEST[1]! - next.position[shoulder + 1]!) * ofChest
    const toZ = next.position[at + 2]! + (CHEST[2]! - next.position[shoulder + 2]!) * ofChest
    AIM.holds = AIM.lies = AIM.bends = 0
    AIM.over = 0
    AIM.tip = wall.height + WALL_GRIP.flesh
    if (wall.hands === 'take') {
      const u = seconds / (isFirst ? TAKES : TAKES + LATER)
      const over = smoothBetween(0.5, 1, u)
      const off = Math.min(fromZ, edge - UP_FACE)
      const start = fromZ + (off - fromZ) * smoothBetween(0, 0.05, seconds)
      AIM.x = fromX + (toX - fromX) * smoothBetween(0, 1, u)
      AIM.y = fromY + (on - fromY) * smoothBetween(0, 0.85, u) + CLEARS * smoothBetween(0.2, 0.7, u) * (1 - smoothBetween(0.75, 1, u))
      AIM.z = start + (edge - start) * over
      AIM.holds = smoothBetween(0, 0.04, seconds) * (LOOSE + (1 - LOOSE) * over)
      AIM.lies = over
      turned = smoothBetween(0, 1, u)
      wings = WINGS.take * turned * (1 - turned)
    } else if (wall.hands) {
      const isHeld = wall.hands === 'leave'
      const past = CHEST[2]! + wall.along - (isFirst ? 0 : LEAVES.later)
      const rise = isHeld ? 1 : smoothBetween(0, COMES_UP, seconds)
      const ahead = Math.min(isHeld ? 1 : smoothBetween(0.4 * COMES_UP, 1.7 * COMES_UP, seconds), smoothBetween(LEAVES.ahead[0], LEAVES.ahead[1], past))
      const down = smoothBetween(LEAVES.down[0], LEAVES.down[1], past)
      const passes = 4 * ahead * (1 - ahead)
      const start = isHeld ? edge : fromZ + (Math.min(fromZ, edge - UP_FACE) - fromZ) * smoothBetween(0, 0.05, seconds)
      const up = isHeld ? on + HEEL.up * smoothBetween(HEEL.from, HEEL.to, seconds) : fromY + (on - fromY) * rise
      // (a hand that comes over before the chest has the arm folded across it: it goes by the side)
      AIM.x = fromX + (toX - fromX) * ahead + (n === 0 ? WINGS.hand : -WINGS.hand) * passes
      AIM.y = up + (toY - up) * down + CLEARS * passes
      AIM.z = start + (toZ - start) * ahead
      AIM.holds = (isHeld ? 1 : smoothBetween(0, 0.04, seconds)) * (1 - (1 - LOOSE) * smoothBetween(0, 0.2, ahead)) * (1 - smoothBetween(LETS_GO[0], LETS_GO[1], seconds))
      AIM.lies = smoothBetween(0.7, 1, rise) * (1 - smoothBetween(0, 0.4, down))
      turned = smoothBetween(LEAVES.ahead[0], LEAVES.down[1], past)
      // out to its side before it is up: an elbow does not go through the arm's own line
      wings = smoothBetween(0, COMES_UP, seconds) * (1 - down)
      lifts = Math.max(passes, wings)
      // (one that still holds on folds all the way: to keep it from that would push the hand along the top)
      rooms = isHeld ? passes : lifts
      AIM.over = smoothBetween(0.7, 1, rise) * (1 - smoothBetween(0, 0.4, down))
    }
    if (AIM.holds > 0) {
      // from the joints of the one or the other, as far as it has turned: the same arm is said by more than one set of angles
      for (let m = 0; m < hold.slots[limb].length; m++) {
        const slot = hold.slots[limb][m]!
        const own = was.angles[slot]! + (next.angles[slot]! - was.angles[slot]!) * turned
        hold.angles[slot] = own + (hold.angles[slot]! - own) * (1 - AIM.holds) * (seconds > LETS_GO[0] ? 1 : 0)
      }
      hold.sideOf(limb, SIDE)
      hold.bend(limb, AIM, SIDE[0]! + (n === 0 ? WINGS.out : -WINGS.out) * wings, SIDE[1]! + WINGS.up * lifts, SIDE[2]!, WINGS.room * rooms)
    }
    hold.solve(limb, AIM, wall, STEPS)
    // the same place may be had by the arm turned another way: it does not go over to that at once
    if (wall.since !== undefined) hold.slow(limb, FASTEST * wall.since, HAND_FASTEST * wall.since)
    // the wall has the last word
    AIM.holds = AIM.lies = AIM.bends = 0
    hold.solve(limb, AIM, wall, LAST_STEPS)
  }
  // each foot straight from where it was to where it goes, by no way through the face
  const steps = wall.hands === 'take' ? smoothBetween(0, 0.3, seconds) : smoothBetween(0, 0.26, seconds)
  for (let n = 0; n < SIDES.length; n++) {
    const at = (n === 0 ? toesLeft : toesRight) * 3
    AIM.lies = AIM.bends = AIM.over = 0
    AIM.holds = wall.hands && steps < 1 ? LOOSE * smoothBetween(0, 0.04, seconds) * (1 - smoothBetween(0.8, 1, steps)) : 0
    const [fromX, fromZ] = [was.position[at]! * c + was.position[at + 2]! * s, was.position[at + 2]! * c - was.position[at]! * s]
    AIM.x = fromX + (next.position[at]! - fromX) * steps
    AIM.y = was.position[at + 1]! + (next.position[at + 1]! - was.position[at + 1]!) * (wall.hands === 'take' ? smoothBetween(0, 0.17, seconds) : steps)
    AIM.z = Math.min(edge - FOOT, fromZ + (next.position[at + 2]! - fromZ) * steps)
    hold.solve(n === 0 ? 'legL' : 'legR', AIM, wall, STEPS)
    AIM.holds = 0
    hold.solve(n === 0 ? 'legL' : 'legR', AIM, wall, LAST_STEPS)
    hold.ease(n === 0 ? 'legL' : 'legR', share)
  }
  hold.close(out)
}
