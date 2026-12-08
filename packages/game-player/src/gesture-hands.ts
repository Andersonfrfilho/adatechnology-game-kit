/**
 * The body working a control (CLAUDE.md §18): one gesture at a time, by the hand the gesture calls for (`gestureHandOf`: the free one for a button, the one that holds the
 * thing to put in or pour), played over whatever the hands do already (the weapon's targets, a carried thing); the body steps up to the point, stoops for a low one, and the
 * thing is worked when the hand gets there. Any host with a body plays it (the test room, a game): it says where the shoulders, the hands at rest and the feet are, and puts
 * the hands where `targets` says. The timing and the pose are `createGestureTimeline` and `gestureHandPose`.
 */
import type { BodyGesture, HandPose, HandTargets, KnobTurn, Vec3 } from '@adatechnology/game-contracts'

import { GESTURE_CARRY_SHARE, braceHandPose, createGestureTimeline, gestureHandOf, gestureHandPose } from './gesture'
import type { GestureProgress, GestureTimeline } from './gesture'
import { blendPoses } from './hand-math'
import type { Pose } from './hand-math'
import type { BodyHand } from './hands'

export interface GestureBody {
  /** Where the body's middle stands, metres on the floor (x, z). */
  at(): readonly [number, number]
  /** Steps by (dx, dz) metres, stopped by what is in the way. */
  moveBy(dx: number, dz: number): void
  /** Turns the head and the body a share `k` (0..1) of the way toward the point. */
  face(point: Vec3, k: number): void
  /** Stoops while `on`: the hand reaches something lower than the arm reaches standing (a stove's knob). */
  stoop?(on: boolean): void
  /** The body is on its feet and can work a thing (false once it is knocked down or falls): a gesture going on stops without working the thing. */
  able?(): boolean
}

export interface GestureHandDeps {
  /** The shoulder of a hand, world space; null for a body without one. */
  shoulder(hand: BodyHand): Vec3 | null
  /** Where a hand rests when the frame's targets have nothing for it (by the chest), world space. */
  restOf(hand: BodyHand): Pose
  /** Whether each hand holds something (a weapon, a carried thing). */
  holding(): { readonly R: boolean; readonly L: boolean }
  /** The hand that carries the thing a `put_in` puts in or a `pour` pours (not a weapon), or null when no hand carries one. */
  carrying?(): BodyHand | null
  /** The body's facing about the vertical, radians. */
  yaw(): number
  /** The body on the floor, for the steps up to a point out of the arm's reach; without it the hand goes from where the body stands. */
  readonly body?: GestureBody
}

/** How far from the point the body's middle stands to work it with a bent arm, metres on the floor; how fast it steps up, m/s; the longest walk, seconds. */
const STAND_OFF = 0.5
const STEP_SPEED = 2.5
const MAX_WALK_SECONDS = 1.5
const TURN_RATE = 8
/** How far under the shoulder a point is before the body stoops to reach it, metres (an arm hanging down and a little forward reaches about this low). */
const STOOP_BELOW = 0.5

export interface GestureStart {
  readonly gesture: BodyGesture
  /** The point the hand works, world space, asked every frame (a thing that moves is followed). */
  at(): Vec3
  /** The hand got there: the thing is worked now. */
  onAct(): void
  /** How the knob a `turn` works turns (world space, `KnobTurn`), asked once as the gesture starts (the knob's way before it is worked): the hand turns with it. */
  turn?(): KnobTurn | null
  /** The point the other hand is braced on, flat, while this one works (`pull_out`). */
  brace?(): Vec3
  /** Where the hand carries what it took once the act is done (the quiver). */
  carryTo?(): Vec3
  /** The hand's pose while it holds the thing (from the act's start until it lets go where `carryTo` is), then null once: the thing goes with the hand. */
  carry?(hand: HandPose | null): void
}

/** Why a gesture did not start: another one goes on, no hand can do it (both hold something, or none holds the thing to put in), or the body has no arm for it. */
export type GestureRefusal = 'busy' | 'hands_full' | 'no_body'
export type GestureStartResult = { readonly ok: true; readonly hand: BodyHand } | { readonly ok: false; readonly reason: GestureRefusal }

export interface GestureHands {
  /** A gesture is going on. */
  readonly busy: boolean
  /** The hand of the gesture going on. */
  readonly hand: BodyHand | null
  /** Starts a gesture; nothing is done when it is refused (the reason says why). */
  start(start: GestureStart): GestureStartResult
  step(dt: number): void
  /** The frame's targets with the working hand put on the gesture; the other hand keeps what it had. */
  targets(base: HandTargets | null): HandTargets | null
  /** Stops the gesture going on, without working the thing. */
  cancel(): void
}

type Going = { readonly start: GestureStart; readonly hand: BodyHand; readonly turn: KnobTurn | null; readonly timeline: GestureTimeline; progress: GestureProgress; walked: number; there: boolean; held: boolean }

/** Whether the hand holds the thing now: from the act's start until it gets to where it is kept. */
const holds = (progress: GestureProgress): boolean => progress.phase === 'act' || (progress.phase === 'back' && progress.progress < GESTURE_CARRY_SHARE && !progress.done)

/** How much the other hand is on the brace: it goes there as the hand reaches, stays through the act and comes off as the hand carries the thing away. */
const braceWeight = (progress: GestureProgress, carries: boolean): number => {
  if (progress.phase === 'reach') return progress.progress
  if (progress.phase === 'act') return 1
  return carries ? Math.max(0, 1 - progress.progress / GESTURE_CARRY_SHARE) : 1 - progress.progress
}

/** The body steps up to the point until the arm reaches it (true once there, in the way, or walked too long). */
function stepUp(body: GestureBody | undefined, now: Going, dt: number): boolean {
  if (!body) return true
  const point = now.start.at()
  body.face(point, Math.min(1, dt * TURN_RATE))
  const [x, z] = body.at()
  const dx = point[0] - x
  const dz = point[2] - z
  const d = Math.hypot(dx, dz)
  if (d <= STAND_OFF + 0.03 || now.walked > MAX_WALK_SECONDS) return true
  const go = Math.min(d - STAND_OFF, STEP_SPEED * dt)
  if (go < 1e-4) return false
  body.moveBy((dx / d) * go, (dz / d) * go)
  const [x1, z1] = body.at()
  now.walked += dt
  // something in the way: the hand goes from here
  return Math.hypot(x1 - x, z1 - z) < go * 0.2
}

export function createGestureHands(deps: GestureHandDeps): GestureHands {
  let going: Going | null = null
  const stop = (): void => {
    const was = going
    going = null
    deps.body?.stoop?.(false)
    if (was?.held) was.start.carry?.(null)
  }
  /** The working hand's pose now, for a gesture whose thing goes with the hand. */
  const handPoseOf = (now: Going, rest: Pose): HandPose | null => {
    const shoulder = deps.shoulder(now.hand)
    if (!shoulder) return null
    const { start, progress } = now
    const worked = gestureHandPose({ gesture: start.gesture, hand: now.hand, phase: progress.phase, progress: progress.progress, shoulder, rest, at: start.at(), yaw: deps.yaw(), turn: now.turn, carryTo: start.carryTo?.() ?? null })
    return { position: [worked.pose.position[0], worked.pose.position[1], worked.pose.position[2]], quaternion: [worked.pose.quaternion[0], worked.pose.quaternion[1], worked.pose.quaternion[2], worked.pose.quaternion[3]] }
  }
  /** Hands the thing the hand's pose while the hand holds it, and lets it go (null) once the hand gets to where it is kept. */
  const carryStep = (now: Going): void => {
    if (!now.start.carry) return
    if (holds(now.progress)) {
      now.held = true
      now.start.carry(handPoseOf(now, deps.restOf(now.hand)))
    } else if (now.held) {
      now.held = false
      now.start.carry(null)
    }
  }

  return {
    get busy() {
      return going !== null
    },
    get hand() {
      return going?.hand ?? null
    },
    start(start) {
      if (going) return { ok: false, reason: 'busy' }
      const hand = gestureHandOf({ busy: deps.holding(), gesture: start.gesture, carrying: deps.carrying?.() ?? null })
      if (!hand) return { ok: false, reason: 'hands_full' }
      const shoulder = deps.shoulder(hand)
      if (!shoulder || deps.body?.able?.() === false) return { ok: false, reason: 'no_body' }
      const timeline = createGestureTimeline(start.gesture, undefined, start.carryTo !== undefined)
      going = { start, hand, turn: start.turn?.() ?? null, timeline, progress: timeline.advance(0), walked: 0, there: false, held: false }
      // a point under the reach of the arm hanging from the shoulder standing: the body stoops for it
      if (shoulder[1] - start.at()[1] > STOOP_BELOW) deps.body?.stoop?.(true)
      return { ok: true, hand }
    },
    step(dt) {
      if (!going) return
      const now = going
      // the body knocked down or fallen in the middle: the hand never gets there, nothing is worked
      if (deps.body?.able?.() === false) return stop()
      if (!now.there) {
        now.there = stepUp(deps.body, now, dt)
        if (!now.there) return
      }
      now.progress = now.timeline.advance(dt)
      carryStep(now)
      if (now.progress.acted) now.start.onAct()
      if (now.progress.done && going === now) stop()
    },
    targets(base) {
      if (!going) return base
      const { hand, start, progress, turn } = going
      const shoulder = deps.shoulder(hand)
      if (!shoulder) return base
      const rest = base?.[hand] ?? deps.restOf(hand)
      const carryTo = start.carryTo?.() ?? null
      const worked = gestureHandPose({ gesture: start.gesture, hand, phase: progress.phase, progress: progress.progress, shoulder, rest, at: start.at(), yaw: deps.yaw(), turn, carryTo })
      const [x, y, z] = worked.pose.position
      const [qx, qy, qz, qw] = worked.pose.quaternion
      const pose: HandPose = { position: [x, y, z], quaternion: [qx, qy, qz, qw] }
      const out: HandTargets =
        hand === 'R'
          ? { ...(base ?? {}), R: pose, grip: worked.grip, fingers: { index: worked.index } }
          : { ...(base ?? {}), L: pose, gripL: worked.grip, fingersL: { index: worked.index }, slideL: null }
      return start.brace ? braced(out, going, start.brace(), carryTo !== null, base) : out
    },
    cancel: stop,
  }

  /** The other hand on the brace (flat on the face), blended in from where it was by how far the gesture is. */
  function braced(out: HandTargets, now: Going, at: Vec3, carries: boolean, base: HandTargets | null): HandTargets {
    const other: BodyHand = now.hand === 'R' ? 'L' : 'R'
    const shoulder = deps.shoulder(other)
    if (!shoulder) return out
    const from = base?.[other] ?? deps.restOf(other)
    const pose = blendPoses(from, braceHandPose({ shoulder, at, yaw: deps.yaw() }), braceWeight(now.progress, carries))
    const placed: HandPose = { position: [pose.position[0], pose.position[1], pose.position[2]], quaternion: [pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3]] }
    return other === 'R' ? { ...out, R: placed, grip: 0.15 } : { ...out, L: placed, gripL: 0.15, slideL: null }
  }
}
