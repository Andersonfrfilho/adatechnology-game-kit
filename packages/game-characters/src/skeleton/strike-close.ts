import type { Side } from './joints'
import { bodyShellOf, depthIn } from './interaction/shell'
import type { BodyShell } from './interaction/shell'
import { createReachSolver } from './interaction/reach'
import type { ReachSolver } from './interaction/reach'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { createStrikeArm } from './strike-arm'
import type { StrikeArm, StrikeShort } from './strike-arm'

/**
 * Blows thrown from too near (owner, 2026-12-22: "se eu chego muito perto o soco atravessa, em vez de ser golpes curtos"). Two parts, for any body that fights:
 * - the short blow: how much of its clip's extension a blow has room for (`strikeRoomOf`) says how short it is thrown (`shortShareOf`: 0 the clip's own arc, 1 the arc shrunk whole between the
 *   guard and the target, elbow bent) and what it keeps of its force (`shortForceOf`); both go smoothly with the distance, and a blow short by nature (a hook, an uppercut) is as long as its clip;
 * - the clearance of the arms (`createArmClearance`): the whole arm and the closed hand stay out of the head and trunk of the bodies near, of their arms, and of the body's own other arm; a hand
 *   asked past a surface stops on it, on the way back to its own shoulder, and the elbow bends.
 */
export type CloseStrikeConfig = {
  /** The room a blow has, as a share of its clip's own extension (shoulder to knuckles at the contact), where it starts being thrown short, and where it is all short. */
  readonly shortFrom: number
  readonly shortFull: number
  /** The share of its force a blow keeps with no room at all; the force goes from it to the whole as the room goes from 0 to `shortFrom`. */
  readonly shortForce: number
  /** The way a short blow's fist has to its target at least (metres): with less, it is drawn back first (`StrikeShort.load`). */
  readonly shortLoad: number
  /** How much the arm that is not striking folds at most (0 to 1) to keep out of the arms of another body: they move and give, so it is drawn aside, not stopped as by a wall. */
  readonly armFold: number
  /** Bodies whose places are farther than this many arm's lengths are not looked at. */
  readonly nearArms: number
  /** The least room a blow is thrown with: a target nearer than that to the shoulder (a guard against it) is pushed past, the clip's way, and what stands in it stops the arm. */
  readonly shortLeast: number
  /** How far the trunk keeps a short blow's shoulder back, drawn back and at the contact (degrees): the turn between the two is what drives it; and how fast it turns (degrees a second). */
  readonly shortTurnBack: number
  readonly shortTurnHit: number
  readonly shortTurnRate: number
  /** How fast an arm folds out of what it entered (the way to its shoulder is 1; a second), and the arm that strikes: no hand leaps, and it is out in a frame or two. */
  readonly foldRate: number
  readonly strikeFoldRate: number
  /** How fast a folded arm is let go (its whole fold is 1; a second): the hand does not jump back; and the arm that strikes: held back on its way (an uppercut rising along the chest), it is on its target by the contact. */
  readonly unfoldRate: number
  readonly strikeUnfoldRate: number
}

export const CLOSE_STRIKE_DEFAULTS: CloseStrikeConfig = { shortFrom: 0.95, shortFull: 0.7, shortForce: 0.4, shortLoad: 0.16, shortLeast: 0.45, shortTurnBack: 40, shortTurnHit: 20, shortTurnRate: 500, foldRate: 25, strikeFoldRate: 40, unfoldRate: 2, strikeUnfoldRate: 8, armFold: 0.5, nearArms: 1.8 }

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))
const smoothstep = (x: number): number => x * x * (3 - 2 * x)

/** How far `aim` is from the blow's `shoulder` as a share of how far its clip takes the knuckles from it at the contact (all in the body's frame as it stands). */
export const strikeRoomOf = (aim: ArrayLike<number>, fist: { readonly shoulder: ArrayLike<number>; readonly knuckle: ArrayLike<number> }): number => {
  const { shoulder: s, knuckle: k } = fist
  return Math.hypot(aim[0]! - s[0]!, aim[1]! - s[1]!, aim[2]! - s[2]!) / Math.max(1e-6, Math.hypot(k[0]! - s[0]!, k[1]! - s[1]!, k[2]! - s[2]!))
}
/** How short a blow with `room` (`strikeRoomOf`) is thrown: 0 its clip's arc, 1 the arc shrunk whole. */
export const shortShareOf = (room: number, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): number => smoothstep(clamp01((config.shortFrom - room) / (config.shortFrom - config.shortFull)))
/** The share of its force a blow with `room` lands with. */
export const shortForceOf = (room: number, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): number => config.shortForce + (1 - config.shortForce) * clamp01(room / config.shortFrom)

/** A body the arms keep out of: as it is posed, where it stands and which way it is turned (world). `arms`: its arms too. Filled again every frame by who owns it. */
export type ClearanceBody = { skeleton: Skeleton; posed: PosedSkeleton; x: number; y: number; z: number; yaw: number; arms: boolean }

/** Segments of an arm and its closed hand between joints, each a capsule: the joints (of side `S`), the radii at the two ends. */
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const CAPSULE = 4
type ArmVolume = { readonly shell: BodyShell; readonly capsules: Readonly<Record<Side, Float64Array>> }
const volumes = new WeakMap<Skeleton, ArmVolume>()
const volumeOf = (skeleton: Skeleton): ArmVolume => {
  const known = volumes.get(skeleton)
  if (known) return known
  const shell = bodyShellOf(skeleton)
  const { hand } = skeleton.measures.sections
  const palm = hand.thickness / 2
  const finger = hand.fingerBreadth / 2
  const thumb = hand.thumbBreadth / 2
  const capsulesOf = (side: Side): Float64Array => {
    const j = (id: string): number => skeleton.index.get(`${id}${side}`)!
    const o = side === 'L' ? 0 : 1
    // the upper arm and the forearm as the shell has them, then the palm's two edges, the fingers' phalanges and the thumb
    const rows: number[] = [...shell.capsules.subarray(o * CAPSULE, (o + 1) * CAPSULE), ...shell.capsules.subarray((2 + o) * CAPSULE, (3 + o) * CAPSULE)]
    rows.push(j('wrist'), j('indexMCP'), palm, palm, j('wrist'), j('littleMCP'), palm, palm)
    for (const f of FINGERS) rows.push(j(`${f}MCP`), j(`${f}PIP`), finger, finger, j(`${f}PIP`), j(`${f}DIP`), finger, finger)
    rows.push(j('thumbMCP'), j('thumbIP'), thumb, thumb)
    return Float64Array.from(rows)
  }
  const made: ArmVolume = { shell, capsules: { L: capsulesOf('L'), R: capsulesOf('R') } }
  volumes.set(skeleton, made)
  return made
}

/** How deep a ball of `radius` at (x, y, z) is in the arm of `capsules` as `posed` has it (its own frame, metres; 0 outside). */
const depthInArm = (capsules: Float64Array, posed: PosedSkeleton, x: number, y: number, z: number, radius: number): number => {
  const p = posed.position
  let deepest = 0
  for (let c = 0; c < capsules.length; c += CAPSULE) {
    const a = capsules[c]! * 3
    const b = capsules[c + 1]! * 3
    const ax = x - p[a]!, ay = y - p[a + 1]!, az = z - p[a + 2]!
    const dx = p[b]! - p[a]!, dy = p[b + 1]! - p[a + 1]!, dz = p[b + 2]! - p[a + 2]!
    const length2 = dx * dx + dy * dy + dz * dz
    const s = length2 > 0 ? clamp01((ax * dx + ay * dy + az * dz) / length2) : 0
    const ex = ax - dx * s, ey = ay - dy * s, ez = az - dz * s
    const depth = capsules[c + 2]! + (capsules[c + 3]! - capsules[c + 2]!) * s + radius - Math.sqrt(ex * ex + ey * ey + ez * ez)
    if (depth > deepest) deepest = depth
  }
  return deepest
}

/** The points of an arm that keep out: along the upper arm (its lower half) and the forearm, by their share; then the hand's joints. */
const UPPER_AT = [0.5, 0.75, 1] as const
const FOREARM_AT = [0.2, 0.4, 0.6, 0.8] as const
const HAND_JOINTS = ['wrist', ...FINGERS.flatMap((f) => [`${f}MCP`, `${f}PIP`, `${f}DIP`]), 'thumbMCP', 'thumbIP']
/** The palm half way from the wrist to these knuckles. */
const PALM_TO = ['indexMCP', 'littleMCP'] as const
const POINTS = UPPER_AT.length + FOREARM_AT.length + PALM_TO.length + HAND_JOINTS.length
/** Where a hand is drawn back to: ahead of its shoulder, and below it (shares of the upper arm). */
const HOME_AHEAD = 0.45
const HOME_BELOW = 0.25
/** The steps of the arm's solve for a hand drawn back, at most. */
const DRAW_ITERATIONS = 8
const PALM_FROM = UPPER_AT.length + FOREARM_AT.length
/** An arm folded against its own side (degrees): the elbow back and all bent, the fist before the shoulder. An arm is drawn back toward it; the forearm's turn and the wrist stay as they are. */
const FOLDED = { flexion: -45, abduction: 15, internalRotation: -5, elbow: 150, protraction: 0 } as const
/** How much the elbow leads the shoulder on the way to the folded arm (1: together), and how many of an arm's folding slots are the shoulder's (they come first). */
const FOLD_LEAD = 2
const SHOULDER_SLOTS = 3
/** The way to the folded arm is walked in this many steps, the last one halved this many times. */
const FOLD_STEPS = 12
const FOLD_HALVES = 5
const TRUNK_AND_HEAD = { torso: true, head: true } as const

type Arm = {
  readonly side: Side
  /** The two joints each point is between and its share of the way from the first; its radius. */
  readonly from: Int32Array
  readonly to: Int32Array
  readonly share: Float64Array
  readonly radii: Float64Array
  /** The slots that fold it and their folded angles. */
  readonly slots: Int32Array
  readonly folded: Float64Array
  /** Puts the middle knuckles somewhere with the shoulder and the elbow. */
  readonly solver: ReachSolver
  /** How far its hand is drawn back toward its shoulder now (0 to 1). */
  drawn: number
  /** How much it is folded now (0 to 1), and whether the elbow leads the shoulder on the way there or follows it. */
  fold: number
  elbowFirst: boolean
}

export type ArmClearance = {
  /**
   * Takes the arms of `pose` (the body stood by `stand` at `place`) out of the first `count` of `others` and of each other: `first` is the arm that keeps its way (the one that strikes), the other
   * gives way to it. Answers how far the middle knuckles of `first` were moved (metres). An arm that enters nothing is left as it is. `dt` is the frame (seconds).
   */
  clear(pose: Float64Array, stand: boolean | 'airborne', place: { readonly x: number; readonly y?: number; readonly z: number; readonly yaw: number }, others: readonly ClearanceBody[], count: number, first: Side, dt: number): number
  /** Forgets how the arms were held back: the next `clear` starts from the pose alone. */
  reset(): void
  /** The middle knuckles of a side after the last `clear` (the body's frame as it stands). */
  knuckleOf(side: Side): Float64Array
}

/** The clearance of the arms of one body (`ArmClearance`). Made once per body; `clear` allocates nothing. */
export const createArmClearance = (skeleton: Skeleton, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): ArmClearance => {
  const volume = volumeOf(skeleton)
  const referenceOf = (id: string): [number, number, number] => {
    const j = skeleton.index.get(id)! * 3
    return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
  }
  const armOf = (side: Side): Arm => {
    const joint = (id: string): number => skeleton.index.get(`${id}${side}`)! * 3
    const c = volume.capsules[side]
    const { hand } = skeleton.measures.sections
    const rows = [
      ...UPPER_AT.map((share) => [joint('shoulder'), joint('elbow'), share, c[2]! + (c[3]! - c[2]!) * share]),
      ...FOREARM_AT.map((share) => [joint('elbow'), joint('wrist'), share, c[CAPSULE + 2]! + (c[CAPSULE + 3]! - c[CAPSULE + 2]!) * share]),
      ...PALM_TO.map((id) => [joint('wrist'), joint(id), 0.5, hand.thickness / 2]),
      ...HAND_JOINTS.map((id) => [joint(id), joint(id), 0, id === 'wrist' ? c[CAPSULE + 3]! : (id.startsWith('thumb') ? hand.thumbBreadth : hand.fingerBreadth) / 2]),
    ]
    return {
      side,
      from: Int32Array.from(rows, (row) => row[0]!),
      to: Int32Array.from(rows, (row) => row[1]!),
      share: Float64Array.from(rows, (row) => row[2]!),
      radii: Float64Array.from(rows, (row) => row[3]!),
      slots: Int32Array.from([poseSlot(skeleton, `shoulder${side}`, 'flexion'), poseSlot(skeleton, `shoulder${side}`, 'abduction'), poseSlot(skeleton, `shoulder${side}`, 'internalRotation'), poseSlot(skeleton, `elbow${side}`, 'flexion'), poseSlot(skeleton, `clavicle${side}`, 'protraction')]),
      folded: Float64Array.from([FOLDED.flexion, FOLDED.abduction, FOLDED.internalRotation, FOLDED.elbow, FOLDED.protraction]),
      solver: createReachSolver(skeleton, [`shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`], [{ joint: `middleMCP${side}`, at: referenceOf(`middleMCP${side}`) }], [], false),
      drawn: 0,
      fold: 0,
      elbowFirst: true,
    }
  }
  const arms: Readonly<Record<Side, Arm>> = { L: armOf('L'), R: armOf('R') }
  const posed = createPosedSkeleton(skeleton)
  const asked = new Float64Array(5)
  const knuckles: Readonly<Record<Side, Float64Array>> = { L: new Float64Array(3), R: new Float64Array(3) }
  const reach = config.nearArms * (skeleton.measures.upperArm + skeleton.measures.forearm + skeleton.measures.handLength)

  // the bodies near, in this body's frame: the turn and the shift that take a point of it to each of them
  let bodies: readonly ClearanceBody[] = []
  const near: number[] = []
  const turn: number[] = []

  /** The way from the knuckles of the arm being cleared to where its hand is drawn back to. */
  const home = new Float64Array(3)
  const target = new Float64Array(3)
  const rest = new Float64Array(skeleton.poseSize)
  const one = Float64Array.of(1)

  /** Whether the arm, as it is posed now (its points from `from` on, moved `shift` of the way `home`), is out of the heads and trunks near and of `other` (the body's own other arm), or (`theirs`) out of the arms of the bodies near. */
  const isClear = (arm: Arm, other: Float64Array | null, theirs: boolean, from = 0, shift = 0): boolean => {
    const p = posed.position
    for (let k = from; k < POINTS; k++) {
      const a = arm.from[k]!, b = arm.to[k]!, u = arm.share[k]!
      const x = p[a]! + (p[b]! - p[a]!) * u + home[0]! * shift, y = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * u + home[1]! * shift, z = p[a + 2]! + (p[b + 2]! - p[a + 2]!) * u + home[2]! * shift
      const radius = arm.radii[k]!
      if (other && depthInArm(other, posed, x, y, z, radius) > 0) return false
      for (let n = 0; n < near.length; n++) {
        const body = bodies[near[n]!]!
        const c = turn[n * 5]!, s = turn[n * 5 + 1]!
        const lx = x * c + z * s + turn[n * 5 + 2]!, ly = y + turn[n * 5 + 3]!, lz = z * c - x * s + turn[n * 5 + 4]!
        const its = volumeOf(body.skeleton)
        if (!theirs) {
          if (depthIn(its.shell, body.posed, lx, ly, lz, TRUNK_AND_HEAD, radius) > 0) return false
        } else if (body.arms && (depthInArm(its.capsules.L, body.posed, lx, ly, lz, radius) > 0 || depthInArm(its.capsules.R, body.posed, lx, ly, lz, radius) > 0)) return false
      }
    }
    return true
  }

  /** A hand asked inside a head or a trunk is drawn straight back toward its own shoulder until all of it is out, the elbow bending. */
  const drawBack = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', rate: number, letGo: number, dt: number): void => {
    const p = posed.position
    const { side, solver } = arm
    const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
    const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
    const across = skeleton.index.get(`shoulder${side === 'L' ? 'R' : 'L'}`)! * 3
    const sign = side === 'L' ? 1 : -1
    const wx = (p[shoulder]! - p[across]!) * sign, wz = (p[shoulder + 2]! - p[across + 2]!) * sign
    const width = Math.hypot(wx, wz) || 1
    const upper = skeleton.measures.upperArm
    home[0] = p[shoulder]! - (wz / width) * HOME_AHEAD * upper - p[knuckle]!
    home[1] = p[shoulder + 1]! - HOME_BELOW * upper - p[knuckle + 1]!
    home[2] = p[shoulder + 2]! + (wx / width) * HOME_AHEAD * upper - p[knuckle + 2]!
    let drawn = Math.max(0, arm.drawn - letGo * dt)
    if (!isClear(arm, null, false, PALM_FROM, drawn)) {
      let step = (1 - drawn) / FOLD_STEPS
      for (let tries = 0; tries < FOLD_STEPS; tries++) {
        drawn += step
        if (isClear(arm, null, false, PALM_FROM, drawn)) break
      }
      for (let half = 0; half < FOLD_HALVES; half++) {
        step /= 2
        if (isClear(arm, null, false, PALM_FROM, drawn - step)) drawn -= step
      }
    }
    drawn = Math.min(drawn, arm.drawn + rate * dt)
    arm.drawn = drawn
    if (drawn <= 0) return
    solver.pointsOf(pose, target)
    for (let c = 0; c < 3; c++) target[c] = target[c]! + home[c]! * drawn
    rest.set(pose)
    solver.solve(pose, target, one, rest, undefined, DRAW_ITERATIONS)
    poseSkeleton(skeleton, pose, posed, stand)
  }

  const clearArm = (arm: Arm, pose: Float64Array, stand: boolean | 'airborne', other: Float64Array | null, dt: number): void => {
    const { slots, folded } = arm
    const rate = other ? config.foldRate : config.strikeFoldRate
    const letGo = other ? config.unfoldRate : config.strikeUnfoldRate
    drawBack(arm, pose, stand, rate, letGo, dt)
    for (let s = 0; s < slots.length; s++) asked[s] = pose[slots[s]!]!
    const foldTo = (fold: number): void => {
      // the elbow bends first and the upper arm comes down after it: the fist goes straight back to its shoulder, it does not swing down and out
      const ahead = 1 - (1 - fold) ** FOLD_LEAD
      const after = fold ** FOLD_LEAD
      const bend = arm.elbowFirst ? ahead : after
      const drop = arm.elbowFirst ? after : ahead
      for (let s = 0; s < slots.length; s++) pose[slots[s]!] = asked[s]! + (folded[s]! - asked[s]!) * (s < SHOULDER_SLOTS ? drop : bend)
      poseSkeleton(skeleton, pose, posed, stand)
    }
    /** The first clear fold from `from` on, up to `most`: the arm goes on from where it was, so it stops on the surface it met and does not leap to another. */
    const nextFold = (from: number, most: number, theirs: boolean): number => {
      if (from >= most) return from
      foldTo(from)
      if (isClear(arm, other, theirs)) return from
      let step = (most - from) / FOLD_STEPS
      let fold = from
      for (let tries = 0; tries < FOLD_STEPS; tries++) {
        fold += step
        foldTo(fold)
        if (isClear(arm, other, theirs)) break
      }
      for (let half = 0; half < FOLD_HALVES; half++) {
        step /= 2
        foldTo(fold - step)
        if (isClear(arm, other, theirs)) fold -= step
      }
      return fold
    }
    // folded at once, let go no faster than the rate
    const least = Math.max(0, arm.fold - letGo * dt)
    const knuckle = skeleton.index.get(`middleMCP${arm.side}`)! * 3
    const p = posed.position
    const x = p[knuckle]!, y = p[knuckle + 1]!, z = p[knuckle + 2]!
    let fold = nextFold(least, 1, false)
    if (least === 0 && fold > 0) {
      // it starts to fold: the way (elbow first or shoulder first) that takes the fist less far
      foldTo(fold)
      const far = Math.hypot(p[knuckle]! - x, p[knuckle + 1]! - y, p[knuckle + 2]! - z)
      arm.elbowFirst = !arm.elbowFirst
      const otherway = nextFold(0, 1, false)
      foldTo(otherway)
      if (Math.hypot(p[knuckle]! - x, p[knuckle + 1]! - y, p[knuckle + 2]! - z) < far) fold = otherway
      else arm.elbowFirst = !arm.elbowFirst
    }
    if (other) fold = nextFold(fold, config.armFold, true)
    fold = Math.min(fold, arm.fold + rate * dt)
    arm.fold = fold
    foldTo(fold)
  }
  const readKnuckle = (side: Side): void => {
    const j = skeleton.index.get(`middleMCP${side}`)! * 3
    for (let c = 0; c < 3; c++) knuckles[side][c] = posed.position[j + c]!
  }
  return {
    knuckleOf: (side) => knuckles[side],
    reset() {
      arms.L.drawn = arms.R.drawn = arms.L.fold = arms.R.fold = 0
    },
    clear(pose, stand, place, others, count, first, dt) {
      bodies = others
      near.length = 0
      for (let k = 0; k < count; k++) {
        const body = others[k]!
        const dx = place.x - body.x
        const dz = place.z - body.z
        if (Math.hypot(dx, dz) > reach) continue
        const n = near.length
        const c = Math.cos(body.yaw)
        const s = Math.sin(body.yaw)
        turn[n * 5] = Math.cos(place.yaw - body.yaw)
        turn[n * 5 + 1] = Math.sin(place.yaw - body.yaw)
        turn[n * 5 + 2] = dx * c - dz * s
        turn[n * 5 + 3] = (place.y ?? 0) - body.y
        turn[n * 5 + 4] = dx * s + dz * c
        near.push(k)
      }
      poseSkeleton(skeleton, pose, posed, stand)
      const j = skeleton.index.get(`middleMCP${first}`)! * 3
      const x = posed.position[j]!, y = posed.position[j + 1]!, z = posed.position[j + 2]!
      clearArm(arms[first], pose, stand, null, dt)
      clearArm(arms[first === 'L' ? 'R' : 'L'], pose, stand, volume.capsules[first], dt)
      readKnuckle('L')
      readKnuckle('R')
      return Math.hypot(knuckles[first][0]! - x, knuckles[first][1]! - y, knuckles[first][2]! - z)
    },
  }
}

/** The fist of a blow as its clip has it (the body's frame as it stands): the hand, its middle knuckles at the set-up (`guard`) and at the contact, and its shoulder at the contact. */
export type StrikeFist = { readonly hand: Side; readonly guard: ArrayLike<number>; readonly knuckle: ArrayLike<number>; readonly shoulder: ArrayLike<number> }

export type FightArms = {
  /** A blow starts with `fist` (null: one no fist is aimed with, a kick). The fist of an aimed one still out goes on coming back from where it was aimed at, not from where its clip has it. */
  begin(fist: StrikeFist | null): void
  /**
   * Takes the fist of the blow playing toward `aim` (the body's frame as it stands; null: thrown in the air) by `weight` (`StrikeArm.aim`), short when it has no room, and the one before it back to the
   * guard; `layer` is how much of the blow the body takes. `down` is the fist of the same blow with the body gone down for it (`StrikeStoop`), the pose that is drawn: its room and its way are measured
   * there; null with the body standing. Answers how far the knuckles stopped from where they were asked to go (metres).
   */
  aim(pose: Float64Array, stand: boolean | 'airborne', aim: ArrayLike<number> | null, weight: number, layer: number, dt: number, down?: StrikeFist | null): number
  /** Between blows (the guard): what a short one left turned of the trunk goes back. */
  settle(pose: Float64Array, layer: number, dt: number): void
  /** The room of the blow playing at its last aim (`strikeRoomOf`; 1 with none). */
  readonly room: number
  /** The middle knuckles of the blow playing after its last aim (the body's frame as it stands). */
  readonly knuckle: Float64Array
}

/** A short blow has its shoulder all kept back once its weight is a share of one over this. */
const SHORT_RISE = 4
/** A blow coming back is let go once its fist is this near its guard (the share of the way to its contact). */
const BACK_IN_GUARD = 0.02

/** The two fists of one body in a fight: the blow playing and the one before it, thrown short from near. Made once per body; allocates nothing a frame. */
export const createFightArms = (skeleton: Skeleton, config: CloseStrikeConfig = CLOSE_STRIKE_DEFAULTS): FightArms => {
  const arms: Readonly<Record<Side, StrikeArm>> = { L: createStrikeArm(skeleton, 'L'), R: createStrikeArm(skeleton, 'R') }
  const goal = new Float64Array(3)
  const lastGoal = new Float64Array(3)
  const none = new Float64Array(3)
  const short: StrikeShort = { guard: none, share: 0, weight: 1, load: 0, turn: 0, along: 0 }
  /** The blow's fist as it is thrown now: its clip's, or with the body down. */
  let fist: StrikeFist | null = null
  let last: StrikeFist | null = null
  let aimed = false
  let room = 1
  /** How far along its way the blow playing had its fist last frame, and what the trunk is turned for a short one now (degrees, left positive). */
  let along = 0
  let turn = 0
  const turnTo = (to: number, dt: number): void => {
    const most = config.shortTurnRate * dt
    turn += Math.min(most, Math.max(-most, to - turn))
  }
  /** `aim` into `goal`, no nearer to the shoulder of `of` than `shortLeast` of its clip's extension: from there in, it turns to the way the clip throws the fist. */
  const holdOut = (aim: ArrayLike<number>, of: StrikeFist): void => {
    const lack = 1 - room / config.shortLeast
    let length = 0
    let extension = 0
    for (let c = 0; c < 3; c++) extension += (of.knuckle[c]! - of.shoulder[c]!) ** 2
    extension = Math.sqrt(extension)
    for (let c = 0; c < 3; c++) {
      goal[c] = aim[c]! - of.shoulder[c]!
      if (lack > 0) goal[c] = goal[c]! + lack * (of.knuckle[c]! - of.shoulder[c]!)
      length += goal[c]! ** 2
    }
    const scale = lack > 0 ? Math.max(1, (config.shortLeast * extension) / Math.max(1e-6, Math.sqrt(length))) : 1
    for (let c = 0; c < 3; c++) goal[c] = of.shoulder[c]! + goal[c]! * scale
  }
  return {
    get room() {
      return room
    },
    get knuckle() {
      return fist ? arms[fist.hand].knuckle : none
    },
    begin(next) {
      last = fist && aimed && fist.hand !== next?.hand ? fist : null
      if (last) lastGoal.set(goal)
      fist = next
      aimed = false
      room = 1
      along = 0
      if (next) arms[next.hand].reset()
    },
    settle(pose, layer, dt) {
      turnTo(0, dt)
      arms.L.turn(pose, turn * layer)
    },
    aim(pose, stand, aim, weight, layer, dt, down = null) {
      if (down) fist = down
      const share = fist && aim ? shortShareOf((room = strikeRoomOf(aim, fist)), config) : 0
      turnTo(share * Math.min(1, weight * SHORT_RISE) * (fist?.hand === 'R' ? -1 : 1) * (config.shortTurnBack + (config.shortTurnHit - config.shortTurnBack) * along), dt)
      short.turn = arms.L.turn(pose, turn * layer)
      if (last) {
        short.guard = last.guard
        short.share = 1
        short.weight = layer
        short.load = 0
        // no turn of the trunk for it (weight 0): the trunk is the new blow's
        arms[last.hand].aim(pose, stand, lastGoal, 0, last.knuckle, short)
        if (short.along <= BACK_IN_GUARD) last = null
      }
      if (!fist) return 0
      const arm = arms[fist.hand]
      if (!aim) {
        arm.lock(pose, stand)
        return 0
      }
      short.guard = fist.guard
      short.share = share
      short.weight = layer
      short.load = config.shortLoad
      if (weight < 1e-3 && short.share <= 0) return 0
      holdOut(aim, fist)
      aimed = true
      const off = arm.aim(pose, stand, goal, weight, fist.knuckle, short)
      along = share > 0 ? short.along : 0
      return off
    },
  }
}
