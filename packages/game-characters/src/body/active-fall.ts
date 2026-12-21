import { knockOf } from '@adatechnology/game-contracts'
import type { BlastSource } from '@adatechnology/game-contracts'
import type { SeamWorld, Vec3 } from '@adatechnology/game-physics'

import { compileSequence, samplePose } from '../skeleton/demo-sequences'
import type { CompiledSequence } from '../skeleton/demo-sequences'
import { groundAnimationsOf, groundOf, placeGroundFrame } from '../skeleton/ground/clips'
import type { GroundAnimation } from '../skeleton/ground/clips'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton/skeleton'
import { activeDollSpeed, activeDollTracking, createActiveDoll, createActiveDollDrive, driveActiveDoll, placeActiveDoll, quatAngle, readActiveDoll } from './active-doll'
import type { ActiveDoll, ActiveDollDrive } from './active-doll'

/**
 * One physical fall with a control on top (prototype `poc/queda-fisica`): the body is animated until a hit, then a ragdoll whose motors pull to a pose (`active-doll.ts`).
 * conscious: strong motors to a protective pose (the hands toward the fall, the chin in); unconscious: motors off; recovering: the motors come back toward the start of the
 * get-up clip whose pelvis is nearest the body's, then the body blends into that clip and stands (Just Cause 2's "get up from the nearest pose").
 */

export type FallState = 'animated' | 'conscious' | 'unconscious' | 'recovering' | 'blending' | 'clip' | 'standing'

/** The get-up clips there are, by the way the body lies at their start. */
export const GET_UP_CLIPS: readonly { readonly id: string; readonly lying: string }[] = [
  { id: 'knockout_get_up_back', lying: 'de costas' },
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
}

export const FALL_TUNING: FallTuning = { conscious: 0.8, landed: 0.3, recover: 0.9, gather: 0.9, blend: 0.3, settleSpeed: 0.3, settleFor: 0.4, lie: 1, longest: 4, measure: false, frequency: 25 }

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
}

type GetUpStart = { readonly id: string; readonly animation: GroundAnimation; readonly compiled: CompiledSequence; readonly start: PosedSkeleton }

const DEG = 180 / Math.PI
const HIT_IMPULSE_SHARE = [0.7, 0.3] as const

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
const placeTurned = (posed: PosedSkeleton, count: number, yaw: number, pivot: Vec3, to: readonly [number, number], out: PosedSkeleton): void => {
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

export type ActiveFall = {
  readonly state: FallState
  readonly strength: number
  readonly metrics: FallMetrics
  readonly doll: ActiveDoll | null
  /** A shove of `impulse` (N s, world) at the chest: the body falls conscious, guarding itself. `conscious` false: limp from the start (a knockout). */
  push(impulse: Vec3, conscious?: boolean): void
  /** A blast (`blast-knock`): the body is thrown with the wave's speed, out cold, and gets up once it comes to rest. Returns false when the blast does nothing to it. */
  blast(source: BlastSource): boolean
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
}

const HEAD_BODY = 3
const HAND_BODIES: readonly number[] = [6, 7, 8, 9]
const TRUNK_BODIES: readonly number[] = [0, 1, 2]
/** A trunk body this low (m, at 1.75 m) is on the floor. */
const LANDED_HEIGHT = 0.3
const FLOOR_BAND = 0.03

export const createActiveFall = (params: ActiveFallParams): ActiveFall => {
  const { world, skeleton, at, heading = 0 } = params
  const tuning: FallTuning = { ...FALL_TUNING, ...params.tuning }
  const starts = params.starts ?? getUpStartsOf(skeleton)
  const count = skeleton.count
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
  const speedScratch = new Float64Array(6)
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
  const metrics: FallMetrics = { clip: '', pelvisErrorDeg: 0, pelvisClip: '', candidates: {}, trackDeg: 0, takeoverDeg: 0, handoffMeanDeg: 0, handoffMaxDeg: 0, handoffGapM: 0, jumpDeg: {}, headTouchSpeed: -1, handsFirst: false, restAt: -1, standAt: -1 }
  let handTouched = false
  let trackSum = 0
  let trackSteps = 0
  const lookFrom = createPosedSkeleton(skeleton)
  const look = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis')!

  const enter = (next: FallState): void => {
    state = next
    since = 0
    still = 0
  }

  const takeOver = (): ActiveDoll => {
    if (!doll) {
      doll = createActiveDoll(world, skeleton, stand, params.solverSteps)
      drive = createActiveDollDrive(doll)
    } else placeActiveDoll(world, doll, stand)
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
    return doll
  }

  /** The body's own frame (x left, z forward) of a world direction. */
  const bodyFrame = (x: number, z: number): [number, number] => {
    const n = Math.hypot(x, z) || 1
    const c = Math.cos(heading)
    const s = Math.sin(heading)
    return [(c * x - s * z) / n, (s * x + c * z) / n]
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
  }

  const sampleClip = (t: number, out: PosedSkeleton): void => {
    if (!chosen) return
    samplePose(chosen.compiled, Math.min(t, chosen.animation.duration - 1e-6), pose)
    poseSkeleton(skeleton, pose, clipPosed, false)
    placeGroundFrame(groundOf(skeleton).volume, chosen.animation, Math.min(t, chosen.animation.duration - 1e-6), clipPosed)
    placeTurned(clipPosed, count, yaw, pivot, to, out)
  }

  const copyPosed = (from: PosedSkeleton, into: PosedSkeleton): void => {
    into.position.set(from.position)
    into.orientation.set(from.orientation)
    into.end.set(from.end)
    into.angles.set(from.angles)
    into.clamped.set(from.clamped)
  }

  /** Whether a body is on the floor: its centre within its radius and 3 cm of it (contacts would count the body's own parts too). */
  const onFloor = (b: number): boolean => {
    const d = doll!
    world.readPose(d.bodies[b]!, speedScratch, 0)
    return speedScratch[1]! < d.radius[b]! + FLOOR_BAND
  }

  const watchContacts = (): void => {
    if (!doll) return
    if (!handTouched) handTouched = HAND_BODIES.some(onFloor)
    if (metrics.headTouchSpeed < 0 && onFloor(HEAD_BODY)) {
      world.readVelocity(doll.bodies[HEAD_BODY]!, speedScratch, 0)
      metrics.headTouchSpeed = Math.hypot(speedScratch[0]!, speedScratch[1]!, speedScratch[2]!)
      metrics.handsFirst = handTouched
    }
    // on the floor: the trunk down near it (contacts would count the body's own parts too)
    if (!landed) {
      for (const b of TRUNK_BODIES) {
        world.readPose(doll.bodies[b]!, speedScratch, 0)
        if (speedScratch[1]! < LANDED_HEIGHT * (skeleton.measures.stature / 1.75)) landed = true
      }
    }
  }

  const settle = (h: number): boolean => {
    if (!doll) return false
    still = activeDollSpeed(world, doll, speedScratch) < tuning.settleSpeed ? still + h : 0
    if (still >= tuning.settleFor && metrics.restAt < 0) metrics.restAt = clock
    return still >= tuning.settleFor || since >= tuning.longest
  }

  const beforeStep = (h: number): void => {
    clock += h
    since += h
    if (state === 'blending') {
      if (since >= tuning.blend) enter('clip')
    } else if (state === 'clip' && chosen && since + tuning.blend >= chosen.animation.duration) {
      metrics.standAt = clock
      enter('standing')
    }
    if (!doll || !drive) return
    if (state === 'conscious') {
      watchContacts()
      strength = landed ? tuning.landed : tuning.conscious
      driveActiveDoll(world, doll, drive, target, strength, tuning.frequency)
      if (tuning.measure && !landed && since > 0.1) {
        trackSum += activeDollTracking(world, doll, drive) * DEG
        trackSteps++
        metrics.trackDeg = trackSum / trackSteps
      }
      if (settle(h)) {
        chooseGetUp()
        enter('recovering')
      }
    } else if (state === 'unconscious') {
      watchContacts()
      strength = 0
      driveActiveDoll(world, doll, drive, target, 0, tuning.frequency)
      if (settle(h) && still >= tuning.settleFor + tuning.lie) {
        chooseGetUp()
        enter('recovering')
      } else if (since >= tuning.longest + tuning.lie) {
        chooseGetUp()
        enter('recovering')
      }
    } else if (state === 'recovering') {
      strength = tuning.recover * Math.min(1, since / (tuning.gather * 0.5))
      driveActiveDoll(world, doll, drive, target, strength, tuning.frequency)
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
        driveActiveDoll(world, doll, drive, target, 0, tuning.frequency)
        // the bodies leave the world while the clip plays: nothing to simulate
        world.removeRagdoll(doll.ragdoll)
        doll = null
        drive = null
        enter('blending')
      }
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
    if (state === 'animated') {
      out.position.set(stand.position)
      out.orientation.set(stand.orientation)
      out.end.set(stand.end)
      out.angles.set(stand.angles)
      out.clamped.set(stand.clamped)
    } else if (state === 'recovering' && doll) {
      blendInto(lookFrom, target, Math.min(1, since / tuning.gather), look)
      readActiveDoll(world, doll, look, out)
    } else if ((state === 'conscious' || state === 'unconscious') && doll) readActiveDoll(world, doll, target, out)
    else if (state === 'blending') {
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

  const fall = (direction: readonly [number, number], conscious: boolean): void => {
    takeOver()
    // the target: the protective pose toward the fall (an unconscious body has none; its target only seeds the joints that are not bodies)
    firstDollFrame = true
    protectivePose(skeleton, conscious ? bodyFrame(direction[0], direction[1]) : [0, 0], pose)
    poseSkeleton(skeleton, pose, target, false)
    enter(conscious ? 'conscious' : 'unconscious')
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
    push(impulse, conscious = true) {
      fall([impulse[0], impulse[2]], conscious)
      const d = doll!
      world.addImpulse(d.bodies[2]!, [impulse[0] * HIT_IMPULSE_SHARE[0], impulse[1] * HIT_IMPULSE_SHARE[0], impulse[2] * HIT_IMPULSE_SHARE[0]])
      world.addImpulse(d.bodies[1]!, [impulse[0] * HIT_IMPULSE_SHARE[1], impulse[1] * HIT_IMPULSE_SHARE[1], impulse[2] * HIT_IMPULSE_SHARE[1]])
    },
    blast(source) {
      const mass = skeleton.measures.mass
      const knock = knockOf(source, [at[0], 0, at[1]], mass)
      if (!knock) return false
      fall([knock.velocity[0], knock.velocity[2]], false)
      const d = doll!
      // the wave takes the body whole: every part at the knock's speed, the upper body a little faster (it is struck higher, the feet hold to the floor)
      d.bodies.forEach((id, b) => {
        const lift = b <= 9 ? 1.1 : 0.85
        world.setVelocity(id, [knock.velocity[0] * lift, knock.velocity[1] * lift, knock.velocity[2] * lift], [0, 0, 0])
      })
      return true
    },
    beforeStep,
    pose: poseNow,
    dispose() {
      if (doll) world.removeRagdoll(doll.ragdoll)
      doll = null
    },
  }
}
