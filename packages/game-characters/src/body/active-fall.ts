import { blastBodySpeed, DEFAULT_BLAST_IMPULSE, knockOf } from '@adatechnology/game-contracts'
import type { BlastSource } from '@adatechnology/game-contracts'
import type { SeamWorld, Vec3 } from '@adatechnology/game-physics'

import { compileSequence, samplePose } from '../skeleton/demo-sequences'
import type { CompiledSequence } from '../skeleton/demo-sequences'
import { groundAnimationsOf, groundOf, placeGroundFrame } from '../skeleton/ground/clips'
import type { GroundAnimation } from '../skeleton/ground/clips'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton/skeleton'
import { ACTIVE_DOLL_BODIES, activeDollSpeed, activeDollTracking, createActiveDoll, createActiveDollDrive, driveActiveDoll, placeActiveDoll, placeActiveDollMoving, quatAngle, readActiveDoll } from './active-doll'
import type { ActiveDoll, ActiveDollDrive } from './active-doll'
import { BRACE_RULE, braceOf, braceScript, faintScript, faintWayOf, RELAXED_ANGLES, riseAndDieScript, sweepScript, sweepWay, SWEEP_IMPULSE, WINDED_PUSH, windedScript } from './active-reactions'
import type { BraceKind, BraceRule, FaintWay, FallScript, FallTouch, Side, SweepFrom } from './active-reactions'

/**
 * One physical fall with a control on top (prototype `poc/queda-fisica`): the body is animated until a hit, then a ragdoll whose motors pull to a pose (`active-doll.ts`).
 * conscious: strong motors to a protective pose (the hands toward the fall, the chin in); unconscious: motors off; recovering: the motors come back toward the start of the
 * get-up clip whose pelvis is nearest the body's, then the body blends into that clip and stands (Just Cause 2's "get up from the nearest pose").
 */

/**
 * `reacting`: a reaction's target poses (`active-reactions.ts`) one after another; `dying`: a body too hurt to stand starts to get up (the get-up clip to the half kneel), the motors take it
 * from there and fade, and it goes down limp; `dead`: it stays there.
 */
export type FallState = 'animated' | 'conscious' | 'unconscious' | 'reacting' | 'recovering' | 'blending' | 'clip' | 'dead' | 'standing'

/**
 * The get-up clips there are, by the way the body lies at their start. The kit's `knockout_get_up_back` is left out: its first pose has the arms raised (the wrists 0.45 m off the floor
 * with the chest at 0.12 m), and the motors pulled a body lying on its back into it right after the fall (the arms went up). A body on its back sits up into `shove_get_up_back`.
 */
export const GET_UP_CLIPS: readonly { readonly id: string; readonly lying: string }[] = [
  { id: 'get_up', lying: 'de bruços' },
  { id: 'shove_get_up_forward', lying: 'de quatro' },
  { id: 'shove_get_up_back', lying: 'sentado' },
]

export type FallTuning = {
  /** Strength of the motors while conscious and falling (0..1). */
  readonly conscious: number
  /** Strength once the trunk is on the floor, conscious. */
  readonly landed: number
  /** Strength the recovery ramps to. */
  readonly recover: number
  /** Seconds the motors take to bring the body to the clip's first pose before the blend. */
  readonly gather: number
  readonly blend: number
  /** Below this speed (m/s) for `settleFor` seconds the body has come to rest. */
  readonly settleSpeed: number
  readonly settleFor: number
  /** Seconds an unconscious body lies after it came to rest. */
  readonly lie: number
  /** Longest a fall runs before the recovery starts anyway. */
  readonly longest: number
  /** Measure how well the motors hold the pose (`FallMetrics.trackDeg`): 16 more pose reads a step. */
  readonly measure: boolean
  /** Spring frequency of the motors at strength 1 (Hz): the strength scales it and the torques (the sweep in RELATORIO.md: 8 Hz tracks 20 degrees off, 25 Hz about 10). */
  readonly frequency: number
  /** A conscious body thrown by a blast is limp in the air; its reflexes come back when its lowest trunk part is this low (m, at 1.75 m) and coming down. */
  readonly reflexBelow: number
  /**
   * The tone a limp body keeps (0..1 of the motors, toward `RELAXED_ANGLES`): with none the joints' friction holds a limb balanced upright and the doll falls asleep that way (an arm left
   * standing in the air); this little lets the limbs fall over by their weight and lie.
   */
  readonly slack: number
  /**
   * While a limp body is still coming down (its trunk not yet on the floor, its pelvis dropping): the trunk and the legs keep `fallingSlack`, the arms `fallingArms`. With the arms as slack as the rest they
   * swing up over the head as the shoulders drop back (a pendulum whose pivot falls away: measured, both wrists 0.7 m above the chest at the touch, the arms pointing at the sky), and
   * that was the first pose on the floor; held this much they come down along the body. The legs stay slack: the body does not fall like a board.
   */
  readonly fallingSlack: number
  readonly fallingArms: number
  /** Seconds a conscious body keeps its guard after its trunk is on the floor; then it lets go toward `RELAXED_ANGLES` (the arm on top falls onto the body). */
  readonly guardFor: number
  /**
   * The strength of the last try of a body that dies (`riseAndDieScript`): the doll's torques at 1 do not lift its chest off the floor on its arms (measured: 0.8 moves it 2 cm), an
   * all-out push takes more. Above 1 the motors' torques go past the doll's nominal ones by this much.
   */
  readonly riseEffort: number
  /** Seconds a fainted body lies before it gets up. */
  readonly faintLie: number
}

export const FALL_TUNING: FallTuning = { conscious: 0.8, landed: 0.3, recover: 0.9, gather: 0.9, blend: 0.3, settleSpeed: 0.3, settleFor: 0.4, lie: 1, longest: 4, measure: false, frequency: 25, reflexBelow: 0.6, slack: 0.05, fallingSlack: 0.05, fallingArms: 1, guardFor: 0.25, riseEffort: 1.5, faintLie: 2.5 }

export type FallMetrics = {
  /** The clip chosen to get up (the nearest whole pose: mean angle of the 16 body joints, the yaw fitted on the pelvis) and how far its first pelvis was from the body's (degrees, yaw free). */
  clip: string
  pelvisErrorDeg: number
  /** The clip the pelvis alone would have chosen. */
  pelvisClip: string
  /** Per clip: the pelvis error and the whole-pose error (degrees). */
  candidates: Record<string, { readonly pelvis: number; readonly pose: number }>
  /** Mean angle between each body's turn and the motors' target while conscious and in the air (degrees): how well the motors hold the pose. */
  trackDeg: number
  /** At the hand-over to the clip: mean and worst angle (degrees) of the 16 body joints against the clip's first pose, and the pelvis gap (m). */
  handoffMeanDeg: number
  handoffMaxDeg: number
  handoffGapM: number
  /** Turn of the worst joint from the last animated frame to the first frame of the doll (degrees): the pop when physics takes over. */
  takeoverDeg: number
  /** Biggest turn of any joint between two drawn frames, per state (degrees). */
  jumpDeg: Partial<Record<FallState, number>>
  /** Speed of the head when it first touched (m/s), and whether a hand or forearm touched before it. */
  headTouchSpeed: number
  handsFirst: boolean
  /** Seconds from the hit to rest, and from the hit to standing. */
  restAt: number
  standAt: number
  /** The reaction played (`FallScript.id`), or '' (the general protective pose, or limp). */
  reaction: string
  /** The first part of the body to touch the floor (its joint: 'wristL', 'pelvis', 'kneeR'...), the feet left out. */
  firstTouch: string
  /** How far the pelvis went on the floor plane from where the body stood (m): the most, and where it came to rest. */
  pelvisShiftM: number
  restShiftM: number
  /** A blast: the speed the kit's model gives the body (`blastBodySpeed` at the chest, through `knockOf`), the speed of the centre of mass the doll left with, the highest the centre of mass went (m above the floor), and how far it was (floor plane, m) when the trunk first came down. */
  predictedSpeed: number
  launchSpeed: number
  peakHeight: number
  landingDistance: number
}

type GetUpStart = { readonly id: string; readonly animation: GroundAnimation; readonly compiled: CompiledSequence; readonly start: PosedSkeleton }

const DEG = 180 / Math.PI
const HIT_IMPULSE_SHARE = [0.7, 0.3] as const
/** The arms' bodies (upper arms, forearms, hands). */
const ARM_BODIES = [4, 5, 6, 7, 8, 9] as const

const angleSlot = (skeleton: Skeleton, name: string): number => {
  const [joint, axis] = name.split('.') as [string, string]
  return poseSlot(skeleton, joint, axis)
}

/**
 * The protective pose for a fall toward `toward` (the body's own frame: x left, z forward): the arms reach the way it falls, elbows a little bent, the chin in (the face up when it falls forward), the back
 * rounded and the hips and knees bent going backward (the body sits into it), the far arm across the chest going sideways. Degrees on the reference pose.
 */
export const protectivePose = (skeleton: Skeleton, toward: readonly [number, number], out: Float64Array): Float64Array => {
  out.fill(0)
  const forward = Math.max(0, toward[1])
  const back = Math.max(0, -toward[1])
  const left = Math.max(0, toward[0])
  const right = Math.max(0, -toward[0])
  const set = (name: string, value: number): void => {
    const slot = angleSlot(skeleton, name)
    if (slot >= 0) out[slot] = (out[slot] ?? 0) + value
  }
  for (const [side, toSide, away] of [['L', left, right], ['R', right, left]] as const) {
    set(`shoulder${side}.flexion`, 75 * forward - 35 * back + 50 * away)
    set(`shoulder${side}.abduction`, 15 * forward + 45 * back + 75 * toSide)
    set(`elbow${side}.flexion`, 25 * forward + 20 * back + 15 * toSide + 80 * away)
    set(`wrist${side}.flexion`, -40 * forward - 30 * back - 30 * toSide)
    set(`hip${side}.flexion`, 15 * forward + 45 * back + 25 * (toSide + away))
    set(`knee${side}.flexion`, 20 * forward + 60 * back + 30 * (toSide + away))
  }
  // the chin in: the whole neck and the head bow (most going backward)
  // forward the face lifts away from the floor (the neck extends); backward and sideways the chin goes in
  set('neck.flexion', -20 * forward + 30 * back + 20 * (left + right))
  set('head.flexion', -10 * forward + 15 * back + 10 * (left + right))
  set('neck.lateralFlexion', 20 * (right - left))
  set('lumbar.flexion', 5 * forward + 20 * back + 10 * (left + right))
  set('thoracic.flexion', 5 * forward + 15 * back)
  return out
}

/** Yaw-free angle (radians) between two orientations, and the yaw (about +y) that takes `b` nearest `a`. */
export const tiltBetween = (a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number): { readonly angle: number; readonly yaw: number } => {
  // d = a * conj(b); the nearest rotation about y has half-angle atan2(d.y, d.w)
  const ax = a[ao]!, ay = a[ao + 1]!, az = a[ao + 2]!, aw = a[ao + 3]!
  const bx = -b[bo]!, by = -b[bo + 1]!, bz = -b[bo + 2]!, bw = b[bo + 3]!
  const dy = aw * by - ax * bz + ay * bw + az * bx
  const dw = aw * bw - ax * bx - ay * by - az * bz
  return { angle: 2 * Math.acos(Math.min(1, Math.hypot(dy, dw))), yaw: 2 * Math.atan2(dy, dw) }
}

/** The first frame of every get-up clip there is, on the floor at the origin. */
export const getUpStartsOf = (skeleton: Skeleton): GetUpStart[] => {
  const all = groundAnimationsOf(skeleton)
  const volume = groundOf(skeleton).volume
  const pose = createPose(skeleton)
  return GET_UP_CLIPS.flatMap(({ id }) => {
    const animation = all.find((a) => a.id === id)
    if (!animation) return []
    const compiled = compileSequence(skeleton, animation)
    const start = createPosedSkeleton(skeleton)
    samplePose(compiled, 0, pose)
    poseSkeleton(skeleton, pose, start, false)
    placeGroundFrame(volume, animation, 0, start)
    return [{ id, animation, compiled, start }]
  })
}

/** Moves a posed body by a turn about +y through `pivot` and then puts the pivot at `to` (x, z; y kept). */
export const placeTurned = (posed: PosedSkeleton, count: number, yaw: number, pivot: Vec3, to: readonly [number, number], out: PosedSkeleton): void => {
  const s = Math.sin(yaw / 2)
  const c = Math.cos(yaw / 2)
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  for (let i = 0; i < count; i++) {
    for (const [from, into] of [[posed.position, out.position], [posed.end, out.end]] as const) {
      const x = from[i * 3]! - pivot[0]
      const z = from[i * 3 + 2]! - pivot[2]
      into[i * 3] = to[0] + cos * x + sin * z
      into[i * 3 + 1] = from[i * 3 + 1]!
      into[i * 3 + 2] = to[1] - sin * x + cos * z
    }
    const qx = posed.orientation[i * 4]!, qy = posed.orientation[i * 4 + 1]!, qz = posed.orientation[i * 4 + 2]!, qw = posed.orientation[i * 4 + 3]!
    // (0, s, 0, c) * q
    out.orientation[i * 4] = c * qx + s * qz
    out.orientation[i * 4 + 1] = c * qy + s * qw
    out.orientation[i * 4 + 2] = c * qz - s * qx
    out.orientation[i * 4 + 3] = c * qw - s * qy
  }
  out.angles.set(posed.angles)
  out.clamped.set(posed.clamped)
}


const HEAD_BODY = 3
const HAND_BODIES: readonly number[] = [6, 7, 8, 9]
const TRUNK_BODIES: readonly number[] = [0, 1, 2]
const KNEE_BODIES: readonly number[] = [12, 13]
const SHIN_BODIES: readonly number[] = [12, 13]
const FOOT_BODIES: readonly number[] = [14, 15]
/** The bodies that may touch first (not the feet: they stand on the floor). */
const TOUCH_BODIES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
/** A trunk body this low (m, at 1.75 m) is on the floor. */
const LANDED_HEIGHT = 0.3
const FLOOR_BAND = 0.03
/** A knee this low (its joint, m at 1.75 m: the kneecap's thickness and a little) is on the floor. */
const KNEE_BAND = 0.08
/** A limp body whose pelvis comes down faster than this (m/s) is dropping (`FallTuning.fallingArms`). */
const FALLING_SPEED = 0.5
/** And the first moments of a limp fall from a hit (s), before the pelvis has started down: the shove's first tenths are when the arms would start their swing (not after a reaction, whose body may already be folded on the floor). */
const FALLING_FIRST = 0.3
/** The impulse (N s) that wakes a sleeping part when a new phase starts: nothing it would show. */
const WAKE: Vec3 = [0, 1e-6, 0]
/** The share of the strength each body keeps in a `loose` phase: the arms and the head without motors. */
const LOOSE_SHARE = Float64Array.from(ACTIVE_DOLL_BODIES, (_, b) => (b >= 3 && b <= 9 ? 0 : 1))

/** Where a body was a moment ago and is now (a walking or running body taken by the physics): the doll starts from this pose with each part's speed (`placeActiveDollMoving`). */
export type FallFrom = { readonly posed: PosedSkeleton; readonly before: PosedSkeleton; readonly dt: number }

export type ActiveFall = {
  readonly state: FallState
  readonly strength: number
  readonly metrics: FallMetrics
  readonly doll: ActiveDoll | null
  /**
   * A shove of `impulse` (N s, world) at the chest: the body falls conscious, guarding itself (forward, one of the ways of `braceOf`, or `brace` forced). `conscious` false: limp from the start
   * (a knockout).
   */
  push(impulse: Vec3, conscious?: boolean, brace?: BraceKind | 'auto'): void
  /**
   * A blast (`blast-knock`): every part of the doll leaves at the kit's speed for its own distance to the charge (`blastBodySpeed`), scaled so the parts' momentum is the whole body's
   * (`knockOf` at the chest): the nearer parts faster, so the body turns in the air. Limp in the air; `conscious`, the reflexes come back near the floor. Returns false when the blast does
   * nothing to it.
   */
  blast(source: BlastSource, options?: { readonly conscious?: boolean; readonly from?: FallFrom }): boolean
  /** A sweep of the feet from `from` (the body's own frame): the shins and the feet are kicked out, the trunk falls with no base. `conscious`: the reflexes (`sweepScript`); else limp. */
  sweep(from: SweepFrom, conscious?: boolean): void
  /** A faint where the body stands (`faintScript`): forward over a side, to a side or (rarely) on its back, from the seed and the body's lean when left out. */
  faint(way?: FaintWay): void
  /** Winded by a blow to the stomach (`windedScript`): the draws come from the seed when left out. */
  winded(draws?: Partial<{ readonly hands: 1 | 2; readonly hand: Side; readonly side: Side; readonly support: boolean }>): void
  /** Knocked out for good: when it comes to rest it stays down (a body the host's damage left alive but out). */
  stayDown(): void
  /** Too hurt to stand: the next time it would get up it tries from the floor (`riseAndDieScript`), the arms give, it drops and stays (a body standing goes down face first). */
  riseAndDie(): void
  /** Before each fixed step of the physics (`h` seconds): the motors, the clocks. */
  beforeStep(h: number): void
  /** The drawn pose now, into `out`. */
  pose(out: PosedSkeleton): void
  dispose(): void
}

export type ActiveFallParams = {
  readonly world: SeamWorld
  readonly skeleton: Skeleton
  /** Where the body stands (feet, x and z) and its heading (radians about +y, 0 looks to +z). */
  readonly at: readonly [number, number]
  readonly heading?: number
  readonly tuning?: Partial<FallTuning>
  /** The get-up starts (`getUpStartsOf`), shared between bodies of the same skeleton. */
  readonly starts?: readonly GetUpStart[]
  /** Solver passes of the doll (default the kit's ragdoll passes, 20 and 8). */
  readonly solverSteps?: { readonly velocity: number; readonly position: number }
  /** The seed of the fall's draws (which hand, which side). */
  readonly seed?: number
  /** The rule of the forward falls (`braceOf`). */
  readonly brace?: BraceRule
  /**
   * Whether the body is alive, asked when it would get up (the host's own life: `FightVitals`, the damage model's `body.alive` under its `deathRule`): a body that is not stays down limp.
   * Left out: alive.
   */
  readonly alive?: () => boolean
  /** Where the body is now when it is not standing still at `at` (a walker, or a body already down): every hit takes the doll from this pose and its speed. */
  readonly from?: FallFrom
}

const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const createActiveFall = (params: ActiveFallParams): ActiveFall => {
  const { world, skeleton, at, heading = 0 } = params
  const tuning: FallTuning = { ...FALL_TUNING, ...params.tuning }
  const rule = params.brace ?? BRACE_RULE
  // the seed spread first (Knuth's multiplier): consecutive seeds gave close first draws (0.63, 0.73, 0.72...), so the bodies of a row all chose the same way
  const draw = mulberry32(Math.imul(params.seed ?? 1, 2654435761))
  const starts = params.starts ?? getUpStartsOf(skeleton)
  const count = skeleton.count
  const scale = skeleton.measures.stature / 1.75
  const standing = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), standing, true)
  const stand = createPosedSkeleton(skeleton)
  placeTurned(standing, count, heading, [0, 0, 0], at, stand)
  const target = createPosedSkeleton(skeleton)
  const drawn = createPosedSkeleton(skeleton)
  const previous = createPosedSkeleton(skeleton)
  const frozen = createPosedSkeleton(skeleton)
  const clipPosed = createPosedSkeleton(skeleton)
  const placed = createPosedSkeleton(skeleton)
  const pose = createPose(skeleton)
  const scratch = new Float64Array(7)
  const speeds = new Float64Array(ACTIVE_DOLL_BODIES.length)
  let state: FallState = 'animated'
  let strength = 0
  let doll: ActiveDoll | null = null
  let drive: ActiveDollDrive | null = null
  let clock = 0
  let since = 0
  let still = 0
  let landed = false
  let chosen: GetUpStart | null = null
  let yaw = 0
  let pivot: Vec3 = [0, 0, 0]
  let to: [number, number] = [0, 0]
  let hasPrevious = false
  let firstDollFrame = false
  const metrics: FallMetrics = {
    clip: '', pelvisErrorDeg: 0, pelvisClip: '', candidates: {}, trackDeg: 0, takeoverDeg: 0, handoffMeanDeg: 0, handoffMaxDeg: 0, handoffGapM: 0, jumpDeg: {}, headTouchSpeed: -1, handsFirst: false, restAt: -1, standAt: -1,
    reaction: '', firstTouch: '', pelvisShiftM: 0, restShiftM: -1, predictedSpeed: -1, launchSpeed: -1, peakHeight: -1, landingDistance: -1,
  }
  let handTouched = false
  let trackSum = 0
  let trackSteps = 0
  const lookFrom = createPosedSkeleton(skeleton)
  const look = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')!
  /** The motors as last written: a target or a strength that did not change is not written again (the motors keep it). */
  let driven = -1
  let targetDirty = true
  let script: FallScript | null = null
  let phase = 0
  let phaseSince = 0
  /** A conscious body thrown by a blast, still in the air: limp until near the floor. */
  let flying = false
  let doomed = false
  /** Knocked out for good: it does not get up (`stayDown`). */
  let stay = false
  /** The target is `RELAXED_ANGLES` (the limbs let go); `loose`: the arms and the head have no motors (a `loose` phase). */
  let lax = false
  let loose = false
  let landedClock = -1
  /** A limp body still coming down: the arms held more than the rest (`fallingArms`). */
  let falling = false
  const fallingShare = Float64Array.from(ACTIVE_DOLL_BODIES, (_, b) => (b >= 4 && b <= 9 ? 1 : tuning.fallingSlack / Math.max(tuning.fallingArms, 1e-6)))
  let lieFor = tuning.lie
  let tracking = false
  const startPelvis: [number, number] = [0, 0]
  const startCom: [number, number] = [0, 0]

  const enter = (next: FallState): void => {
    state = next
    since = 0
    still = 0
  }

  const driveTo = (s: number): void => {
    if (!doll || !drive) return
    // a fiftieth of strength: a ramp writes the motors a few times, not every step
    const q = Math.round(s * 50) / 50
    if (q === driven && !targetDirty) return
    driveActiveDoll(world, doll, drive, target, q, tuning.frequency, loose ? LOOSE_SHARE : falling && state === 'unconscious' ? fallingShare : undefined)
    driven = q
    targetDirty = false
  }

  const setTarget = (angles: Readonly<Record<string, number>>): void => {
    pose.fill(0)
    for (const name in angles) {
      const slot = angleSlot(skeleton, name)
      if (slot >= 0) pose[slot] = angles[name]!
    }
    poseSkeleton(skeleton, pose, target, false)
    targetDirty = true
    lax = false
  }

  /** The limbs let go: toward `RELAXED_ANGLES` (the arms along the body), all the motors on. */
  const relax = (): void => {
    setTarget(RELAXED_ANGLES)
    loose = false
    lax = true
  }

  const takeOver = (given?: FallFrom): ActiveDoll => {
    const from = given ?? params.from
    const start = from?.posed ?? stand
    if (!doll) {
      doll = createActiveDoll(world, skeleton, start, params.solverSteps)
      drive = createActiveDollDrive(doll)
    } else placeActiveDoll(world, doll, start)
    if (from) placeActiveDollMoving(world, doll, from.posed, from.before, from.dt)
    driven = -1
    targetDirty = true
    script = null
    loose = false
    lax = false
    landedClock = -1
    flying = false
    tracking = false
    lieFor = tuning.lie
    clock = 0
    trackSum = 0
    trackSteps = 0
    metrics.trackDeg = 0
    landed = false
    handTouched = false
    metrics.headTouchSpeed = -1
    metrics.handsFirst = false
    metrics.jumpDeg = {}
    metrics.restAt = -1
    metrics.standAt = -1
    metrics.reaction = ''
    metrics.firstTouch = ''
    metrics.pelvisShiftM = 0
    metrics.restShiftM = -1
    metrics.predictedSpeed = -1
    metrics.launchSpeed = -1
    metrics.peakHeight = -1
    metrics.landingDistance = -1
    startPelvis[0] = start.position[pelvis * 3]!
    startPelvis[1] = start.position[pelvis * 3 + 2]!
    return doll
  }

  /** The body's own frame (x left, z forward) of a world direction. */
  const bodyFrame = (x: number, z: number): [number, number] => {
    const n = Math.hypot(x, z) || 1
    const c = Math.cos(heading)
    const s = Math.sin(heading)
    return [(c * x - s * z) / n, (s * x + c * z) / n]
  }
  /** The world direction (x, z) of one in the body's own frame. */
  const worldFrame = (x: number, z: number): [number, number] => {
    const c = Math.cos(heading)
    const s = Math.sin(heading)
    return [c * x + s * z, -s * x + c * z]
  }

  const copyPosed = (from: PosedSkeleton, into: PosedSkeleton): void => {
    into.position.set(from.position)
    into.orientation.set(from.orientation)
    into.end.set(from.end)
    into.angles.set(from.angles)
    into.clamped.set(from.clamped)
  }

  const sampleClip = (t: number, out: PosedSkeleton): void => {
    if (!chosen) return
    samplePose(chosen.compiled, Math.min(t, chosen.animation.duration - 1e-6), pose)
    poseSkeleton(skeleton, pose, clipPosed, false)
    placeGroundFrame(groundOf(skeleton).volume, chosen.animation, Math.min(t, chosen.animation.duration - 1e-6), clipPosed)
    placeTurned(clipPosed, count, yaw, pivot, to, out)
  }

  /** Instead of getting up: a dead or knocked-out body stays where it lies (motors off, the doll asleep). True when it stays. */
  const staysDown = (): boolean => {
    if (!stay && (!params.alive || params.alive())) return false
    enter('dead')
    return true
  }

  const chooseGetUp = (): void => {
    if (!doll) return
    readActiveDoll(world, doll, target, drawn)
    let best: GetUpStart | null = null
    let bestPose = Infinity
    let bestPelvis = Infinity
    for (const start of starts) {
      const tilt = tiltBetween(drawn.orientation, pelvis * 4, start.start.orientation, pelvis * 4)
      placeTurned(start.start, count, tilt.yaw, [start.start.position[pelvis * 3]!, 0, start.start.position[pelvis * 3 + 2]!], [drawn.position[pelvis * 3]!, drawn.position[pelvis * 3 + 2]!], placed)
      let sum = 0
      for (let b = 0; b < doll.joints.length; b++) sum += quatAngle(drawn.orientation, doll.joints[b]! * 4, placed.orientation, doll.joints[b]! * 4)
      const poseError = (sum / doll.joints.length) * DEG
      metrics.candidates[start.id] = { pelvis: tilt.angle * DEG, pose: poseError }
      if (tilt.angle < bestPelvis) {
        bestPelvis = tilt.angle
        metrics.pelvisClip = start.id
      }
      if (poseError < bestPose) {
        bestPose = poseError
        best = start
        yaw = tilt.yaw
      }
    }
    chosen = best
    metrics.clip = best?.id ?? ''
    metrics.pelvisErrorDeg = best ? (metrics.candidates[best.id]?.pelvis ?? 0) : 0
    if (!best) return
    pivot = [best.start.position[pelvis * 3]!, 0, best.start.position[pelvis * 3 + 2]!]
    to = [drawn.position[pelvis * 3]!, drawn.position[pelvis * 3 + 2]!]
    // the joints that are not bodies turn from the pose they had to the clip's over the gathering; the motors pull the bodies to the clip's first pose
    copyPosed(target, lookFrom)
    copyPosed(best.start, target)
    targetDirty = true
  }

  /** Whether a body is on the floor: its centre within its radius and `band` of it (contacts would count the body's own parts too). */
  const onFloor = (b: number, band = FLOOR_BAND): boolean => {
    const d = doll!
    world.readPose(d.bodies[b]!, scratch, 0)
    return scratch[1]! < d.radius[b]! + band
  }

  /** Whether the knee of shin body `b` is on the floor: the shin's top end (its joint, half its length up its axis from the centre) within `KNEE_BAND`. */
  const kneeDown = (b: number): boolean => {
    const d = doll!
    world.readPose(d.bodies[b]!, scratch, 0)
    const half = Math.hypot(d.centre[b * 3]!, d.centre[b * 3 + 1]!, d.centre[b * 3 + 2]!)
    const qx = scratch[3]!
    const qz = scratch[5]!
    return scratch[1]! - (1 - 2 * (qx * qx + qz * qz)) * half < KNEE_BAND * scale
  }

  const touches = (what: FallTouch): boolean => {
    if (what === 'hand') return HAND_BODIES.some((b) => onFloor(b))
    if (what === 'knee') return KNEE_BODIES.some(kneeDown)
    if (what === 'hip') return onFloor(0)
    if (what === 'head') return onFloor(HEAD_BODY)
    return landed
  }

  const comOf = (out: Float64Array): void => {
    const d = doll!
    let m = 0
    out[0] = out[1] = out[2] = 0
    for (let b = 0; b < d.bodies.length; b++) {
      world.readPose(d.bodies[b]!, scratch, 0)
      const w = d.mass[b]!
      out[0] += scratch[0]! * w
      out[1] += scratch[1]! * w
      out[2] += scratch[2]! * w
      m += w
    }
    out[0] /= m
    out[1] /= m
    out[2] /= m
  }
  const COM = new Float64Array(3)

  const watchContacts = (): void => {
    if (!doll) return
    if (!handTouched) handTouched = HAND_BODIES.some((b) => onFloor(b))
    if (!metrics.firstTouch) {
      for (const b of TOUCH_BODIES) {
        if (b === 12 || b === 13 ? kneeDown(b) : onFloor(b)) {
          metrics.firstTouch = ACTIVE_DOLL_BODIES[b]!.joint
          break
        }
      }
    }
    if (metrics.headTouchSpeed < 0 && onFloor(HEAD_BODY)) {
      world.readVelocity(doll.bodies[HEAD_BODY]!, scratch, 0)
      metrics.headTouchSpeed = Math.hypot(scratch[0]!, scratch[1]!, scratch[2]!)
      metrics.handsFirst = handTouched
    }
    if (metrics.restAt < 0) {
      world.readPose(doll.bodies[0]!, scratch, 0)
      metrics.pelvisShiftM = Math.max(metrics.pelvisShiftM, Math.hypot(scratch[0]! - startPelvis[0], scratch[2]! - startPelvis[1]))
    }
    if (tracking) {
      comOf(COM)
      metrics.peakHeight = Math.max(metrics.peakHeight, COM[1]!)
    }
    // on the floor: the trunk down near it (contacts would count the body's own parts too)
    if (!landed) {
      for (const b of TRUNK_BODIES) {
        world.readPose(doll.bodies[b]!, scratch, 0)
        if (scratch[1]! < LANDED_HEIGHT * scale) landed = true
      }
      if (landed) landedClock = clock
      if (landed && tracking) metrics.landingDistance = Math.hypot(COM[0]! - startCom[0], COM[2]! - startCom[1])
    }
  }

  const settle = (h: number): boolean => {
    if (!doll) return false
    still = activeDollSpeed(world, doll, scratch) < tuning.settleSpeed ? still + h : 0
    if (still >= tuning.settleFor && metrics.restAt < 0) {
      metrics.restAt = clock
      world.readPose(doll.bodies[0]!, scratch, 0)
      metrics.restShiftM = Math.hypot(scratch[0]! - startPelvis[0], scratch[2]! - startPelvis[1])
      tracking = false
    }
    return still >= tuning.settleFor || since >= tuning.longest
  }

  const startPhase = (k: number): void => {
    if (!script || !doll) return
    phase = k
    phaseSince = 0
    const p = script.phases[k]!
    setTarget(p.angles)
    loose = p.loose === true
    // a doll at rest sleeps, and the motors alone do not wake it: a touch of impulse does
    for (const body of doll.bodies) world.addImpulse(body, WAKE)
    if (p.push) {
      const [x, z] = worldFrame(p.push[0], p.push[2])
      world.addImpulse(doll.bodies[2]!, [x, p.push[1], z])
    }
  }

  const startScript = (next: FallScript): void => {
    script = next
    metrics.reaction = next.id
    enter('reacting')
    startPhase(0)
  }

  const runScript = (h: number): void => {
    if (!script) return
    phaseSince += h
    const p = script.phases[phase]!
    strength = p.strength + ((p.fadeTo ?? p.strength) - p.strength) * Math.min(1, phaseSince / p.seconds)
    driveTo(strength)
    const done = phaseSince >= p.seconds && (!p.until || phaseSince >= (p.most ?? Infinity) || touches(p.until))
    if (!done) return
    if (phase + 1 < script.phases.length) startPhase(phase + 1)
    else enter(script.after === 'guard' ? 'conscious' : 'unconscious')
  }

  /**
   * A body too hurt to stand tries all the same (`riseAndDieScript`): face down it pushes up from there, on its back it rolls to a side first. One knee under it or not, a second try or not,
   * from the seed. It stays down after.
   */
  const tryAndDie = (): void => {
    if (!doll) return
    readActiveDoll(world, doll, target, drawn)
    // the chest's forward axis (z of the reference pose) in the world: up, the body lies on its back
    const t = skeleton.index.get('thoracic')! * 4
    const [qx, qy, qz, qw] = [drawn.orientation[t]!, drawn.orientation[t + 1]!, drawn.orientation[t + 2]!, drawn.orientation[t + 3]!]
    const faceUp = 2 * (qy * qz - qw * qx) > 0.3
    const side: Side = draw() < 0.5 ? 'L' : 'R'
    stay = true
    startScript(riseAndDieScript(draw() < 0.5 ? side : null, draw() < 0.5, tuning.riseEffort, faceUp ? side : null))
  }

  /** The body would get up now: a dead or knocked-out one stays, a doomed one tries and dies, the others take the nearest get-up clip. */
  const getUp = (): void => {
    if (staysDown()) return
    if (doomed) {
      doomed = false
      tryAndDie()
      return
    }
    chooseGetUp()
    enter('recovering')
  }

  const beforeStep = (h: number): void => {
    clock += h
    since += h
    if (state === 'blending') {
      if (since >= tuning.blend) enter('clip')
    } else if (state === 'clip' && chosen) {
      if (since + tuning.blend >= chosen.animation.duration) {
        metrics.standAt = clock
        enter('standing')
      }
    }
    if (!doll || !drive) return
    if (state === 'reacting') {
      watchContacts()
      runScript(h)
      settle(h)
    } else if (state === 'conscious') {
      watchContacts()
      if (flying) {
        // limp in the air; the reflexes come back when the trunk is near the floor and coming down
        world.readVelocity(doll.bodies[0]!, scratch, 0)
        const vx = scratch[0]!
        const vy = scratch[1]!
        const vz = scratch[2]!
        world.readPose(doll.bodies[0]!, scratch, 0)
        if (since > 0.1 && vy < 0 && scratch[1]! < tuning.reflexBelow * scale) {
          flying = false
          protectivePose(skeleton, bodyFrame(vx, vz), pose)
          poseSkeleton(skeleton, pose, target, false)
          targetDirty = true
        } else {
          strength = 0
          driveTo(0)
          if (settle(h)) flying = false
          return
        }
      }
      // on the floor a while: the guard goes (the arm on top falls onto the body); winded, the hands stay on the belly
      if (landed && !lax && clock - landedClock >= tuning.guardFor && !metrics.reaction.startsWith('winded')) relax()
      // let go, the body lies by its weight with the same little tone as a limp one
      strength = lax ? tuning.slack : landed ? tuning.landed : tuning.conscious
      driveTo(strength)
      if (tuning.measure && !landed && since > 0.1) {
        trackSum += activeDollTracking(world, doll, drive) * DEG
        trackSteps++
        metrics.trackDeg = trackSum / trackSteps
      }
      if (settle(h)) getUp()
    } else if (state === 'unconscious') {
      // limp, with the little tone that lets a limb fall over instead of standing balanced on its joint
      if (!lax) relax()
      // dropping: the trunk not on the floor yet and the pelvis coming down (a body folded on its heels is not dropping: its arms would stand up along the trunk)
      world.readVelocity(doll.bodies[0]!, scratch, 0)
      falling = !landed && ((since < FALLING_FIRST && !script) || scratch[1]! < -FALLING_SPEED)
      strength = falling ? tuning.fallingArms : tuning.slack
      driveTo(strength)
      // at rest the motors are not written again and the bodies sleep: only the clock runs
      if (still >= tuning.settleFor) {
        still += h
        if (still >= tuning.settleFor + lieFor) getUp()
        return
      }
      watchContacts()
      if ((settle(h) && still >= tuning.settleFor + lieFor) || since >= tuning.longest + lieFor) getUp()
    } else if (state === 'recovering') {
      strength = tuning.recover * Math.min(1, since / (tuning.gather * 0.5))
      driveTo(strength)
      if (since >= tuning.gather) {
        readActiveDoll(world, doll, target, frozen)
        // where the clip starts now that the body moved: pelvis to pelvis, the yaw that fits
        if (chosen) {
          yaw = tiltBetween(frozen.orientation, pelvis * 4, chosen.start.orientation, pelvis * 4).yaw
          to = [frozen.position[pelvis * 3]!, frozen.position[pelvis * 3 + 2]!]
        }
        sampleClip(0, placed)
        let sum = 0
        let worst = 0
        for (let b = 0; b < doll.joints.length; b++) {
          const i = doll.joints[b]!
          const a = quatAngle(frozen.orientation, i * 4, placed.orientation, i * 4) * DEG
          sum += a
          worst = Math.max(worst, a)
        }
        metrics.handoffMeanDeg = sum / doll.joints.length
        metrics.handoffMaxDeg = worst
        metrics.handoffGapM = Math.hypot(frozen.position[pelvis * 3]! - placed.position[pelvis * 3]!, frozen.position[pelvis * 3 + 1]! - placed.position[pelvis * 3 + 1]!, frozen.position[pelvis * 3 + 2]! - placed.position[pelvis * 3 + 2]!)
        driveTo(0)
        // the bodies leave the world while the clip plays: nothing to simulate
        world.removeRagdoll(doll.ragdoll)
        doll = null
        drive = null
        enter('blending')
      }
    } else if (state === 'dead') {
      if (!lax) relax()
      strength = tuning.slack
      driveTo(strength)
      if (still < tuning.settleFor) settle(h)
    }
  }

  const blendInto = (a: PosedSkeleton, b: PosedSkeleton, u: number, out: PosedSkeleton): void => {
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        out.position[i * 3 + k] = a.position[i * 3 + k]! + (b.position[i * 3 + k]! - a.position[i * 3 + k]!) * u
        out.end[i * 3 + k] = a.end[i * 3 + k]! + (b.end[i * 3 + k]! - a.end[i * 3 + k]!) * u
      }
      // nlerp on the short way
      const dot = a.orientation[i * 4]! * b.orientation[i * 4]! + a.orientation[i * 4 + 1]! * b.orientation[i * 4 + 1]! + a.orientation[i * 4 + 2]! * b.orientation[i * 4 + 2]! + a.orientation[i * 4 + 3]! * b.orientation[i * 4 + 3]!
      const sign = dot < 0 ? -1 : 1
      let len = 0
      for (let k = 0; k < 4; k++) {
        const v = a.orientation[i * 4 + k]! * (1 - u) + sign * b.orientation[i * 4 + k]! * u
        out.orientation[i * 4 + k] = v
        len += v * v
      }
      len = Math.sqrt(len) || 1
      for (let k = 0; k < 4; k++) out.orientation[i * 4 + k] = out.orientation[i * 4 + k]! / len
    }
    out.angles.set(b.angles)
    out.clamped.set(b.clamped)
  }

  const poseNow = (out: PosedSkeleton): void => {
    if (state === 'animated') copyPosed(stand, out)
    else if (state === 'recovering' && doll) {
      blendInto(lookFrom, target, Math.min(1, since / tuning.gather), look)
      readActiveDoll(world, doll, look, out)
    } else if (doll) {
      readActiveDoll(world, doll, target, out)
    } else if (state === 'blending') {
      sampleClip(since, placed)
      blendInto(frozen, placed, Math.min(1, since / tuning.blend), out)
    } else sampleClip(chosen ? (state === 'standing' ? chosen.animation.duration : since + tuning.blend) : 0, out)
    if (hasPrevious && state !== 'animated') {
      let worst = 0
      for (let i = 0; i < count; i++) worst = Math.max(worst, quatAngle(previous.orientation, i * 4, out.orientation, i * 4))
      metrics.jumpDeg[state] = Math.max(metrics.jumpDeg[state] ?? 0, worst * DEG)
      if (firstDollFrame) metrics.takeoverDeg = worst * DEG
    }
    previous.orientation.set(out.orientation)
    hasPrevious = true
    firstDollFrame = false
  }

  /** The doll takes the body, with the protective pose toward `direction` (world x, z) as its target when conscious (an unconscious body's target only seeds the joints that are not bodies). */
  const fall = (direction: readonly [number, number], conscious: boolean, from?: FallFrom): void => {
    takeOver(from)
    firstDollFrame = true
    protectivePose(skeleton, conscious ? bodyFrame(direction[0], direction[1]) : [0, 0], pose)
    poseSkeleton(skeleton, pose, target, false)
    targetDirty = true
    enter(conscious ? 'conscious' : 'unconscious')
  }

  const limp = (from?: FallFrom): void => {
    takeOver(from)
    firstDollFrame = true
    pose.fill(0)
    poseSkeleton(skeleton, pose, target, false)
    targetDirty = true
  }

  return {
    get state() {
      return state
    },
    get strength() {
      return strength
    },
    get doll() {
      return doll
    },
    metrics,
    push(impulse, conscious = true, brace = 'auto') {
      fall([impulse[0], impulse[2]], conscious)
      const d = doll!
      if (conscious) {
        const way = bodyFrame(impulse[0], impulse[2])
        const speed = Math.hypot(impulse[0], impulse[1], impulse[2]) / skeleton.measures.mass
        const lean: Side = way[0] > 0.15 ? 'L' : way[0] < -0.15 ? 'R' : rule.dominant
        const chosenBrace = brace === 'auto' ? braceOf(way, speed, draw(), rule) : { kind: brace, side: lean }
        if (chosenBrace) startScript(braceScript(chosenBrace.kind, chosenBrace.side, tuning.conscious))
      }
      // the arms rest on the trunk and the shoulder girdle carries them: they take their share by mass and leave with the chest (a shove on the chest alone left them behind, so
      // they swung up over the head as the trunk dropped)
      let arms = 0
      let carried = d.mass[1]! + d.mass[2]!
      for (const b of ARM_BODIES) arms += d.mass[b]!
      carried += arms
      for (const b of ARM_BODIES) world.addImpulse(d.bodies[b]!, [(impulse[0] * d.mass[b]!) / carried, (impulse[1] * d.mass[b]!) / carried, (impulse[2] * d.mass[b]!) / carried])
      const trunk = 1 - arms / carried
      for (const [b, share] of [[2, HIT_IMPULSE_SHARE[0]], [1, HIT_IMPULSE_SHARE[1]]] as const) world.addImpulse(d.bodies[b]!, [impulse[0] * share * trunk, impulse[1] * share * trunk, impulse[2] * share * trunk])
    },
    blast(source, options = {}) {
      const mass = skeleton.measures.mass
      const from = options.from ?? params.from
      const feet: Vec3 = from ? [from.posed.position[pelvis * 3]!, 0, from.posed.position[pelvis * 3 + 2]!] : [at[0], 0, at[1]]
      const knock = knockOf(source, [feet[0], feet[1], feet[2]], mass)
      if (!knock) return false
      fall([knock.velocity[0], knock.velocity[2]], false, from)
      if (options.conscious) {
        enter('conscious')
        flying = true
      }
      const d = doll!
      const o = DEFAULT_BLAST_IMPULSE
      const tnt = source.tnt ?? source.energy * o.tntPerJoule
      const reach = Math.max(0, Math.min(1, source.reach ?? 1))
      const predicted = Math.hypot(knock.velocity[0], knock.velocity[1], knock.velocity[2])
      metrics.predictedSpeed = predicted
      // each part at the kit's speed for its own distance to the charge (`blastBodySpeed`), all scaled so the parts' momentum is the whole body's at the chest (`knockOf`)
      let momentum = 0
      let total = 0
      for (let b = 0; b < d.bodies.length; b++) {
        world.readPose(d.bodies[b]!, scratch, 0)
        speeds[b] = blastBodySpeed(tnt, Math.hypot(scratch[0]! - source.point[0], scratch[1]! - source.point[1], scratch[2]! - source.point[2]), mass, reach, o)
        momentum += d.mass[b]! * speeds[b]!
        total += d.mass[b]!
      }
      const k = momentum > 0 ? (predicted * total) / momentum : 0
      let px = 0
      let py = 0
      let pz = 0
      comOf(COM)
      startCom[0] = COM[0]!
      startCom[1] = COM[2]!
      for (let b = 0; b < d.bodies.length; b++) {
        world.readPose(d.bodies[b]!, scratch, 0)
        const dx = scratch[0]! - source.point[0]
        const dz = scratch[2]! - source.point[2]
        const horizontal = Math.hypot(dx, dz)
        const dir: Vec3 = horizontal > 1e-4 ? [dx / horizontal, o.lift, dz / horizontal] : [0, 1, 0]
        const length = Math.hypot(dir[0], dir[1], dir[2])
        const s = (speeds[b]! * k) / length
        world.readVelocity(d.bodies[b]!, scratch, 0)
        const v: Vec3 = [scratch[0]! + dir[0] * s, scratch[1]! + dir[1] * s, scratch[2]! + dir[2] * s]
        world.setVelocity(d.bodies[b]!, v, [0, 0, 0])
        px += v[0] * d.mass[b]!
        py += v[1] * d.mass[b]!
        pz += v[2] * d.mass[b]!
      }
      metrics.launchSpeed = Math.hypot(px, py, pz) / total
      metrics.peakHeight = COM[1]!
      tracking = true
      return true
    },
    sweep(from, conscious = true) {
      limp()
      const d = doll!
      const [wx, wz] = sweepWay(from)
      const [x, z] = worldFrame(wx, wz)
      for (const b of SHIN_BODIES) world.addImpulse(d.bodies[b]!, [x * SWEEP_IMPULSE.shin, SWEEP_IMPULSE.shin * SWEEP_IMPULSE.lift, z * SWEEP_IMPULSE.shin])
      for (const b of FOOT_BODIES) world.addImpulse(d.bodies[b]!, [x * SWEEP_IMPULSE.foot, SWEEP_IMPULSE.foot * SWEEP_IMPULSE.lift, z * SWEEP_IMPULSE.foot])
      if (conscious) startScript(sweepScript(from, draw() < 0.5 ? 'L' : 'R', tuning.conscious))
      else enter('unconscious')
    },
    faint(way) {
      limp()
      // the balance of the moment: the side the body leans to now (its chest off its feet), else the draw
      world.readPose(doll!.bodies[2]!, scratch, 0)
      const [lx] = bodyFrame(scratch[0]! - at[0], scratch[2]! - at[1])
      const lean: Side | null = Math.abs(scratch[0]! - at[0]) + Math.abs(scratch[2]! - at[1]) > 0.05 ? (lx > 0 ? 'L' : 'R') : null
      startScript(faintScript(way ?? faintWayOf(draw(), lean, draw() < 0.5 ? 'L' : 'R')))
      lieFor = tuning.faintLie
    },
    winded(draws = {}) {
      limp()
      const d = doll!
      const pick = (): Side => (draw() < 0.5 ? 'L' : 'R')
      startScript(windedScript({ hands: draws.hands ?? (draw() < 0.5 ? 1 : 2), hand: draws.hand ?? pick(), side: draws.side ?? pick(), support: draws.support ?? draw() < 0.5 }, tuning.conscious))
      // the blow itself: small, backward at the belly
      const [x, z] = worldFrame(0, -WINDED_PUSH)
      world.addImpulse(d.bodies[1]!, [x, 0, z])
    },
    stayDown() {
      stay = true
    },
    riseAndDie() {
      doomed = true
      if (state === 'animated' || state === 'standing') {
        // standing: it goes down first (face down, so the try starts from the floor)
        limp()
        startScript(faintScript(draw() < 0.5 ? 'front-L' : 'front-R'))
        lieFor = tuning.lie
      }
    },
    beforeStep,
    pose: poseNow,
    dispose() {
      if (doll) world.removeRagdoll(doll.ragdoll)
      doll = null
    },
  }
}
