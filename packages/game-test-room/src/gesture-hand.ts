/**
 * The room's hand working a control (CLAUDE.md §18): one gesture at a time, by the free hand (`gestureHandOf` of game-player: a weapon in the right hand stays there and the left
 * one works), played over whatever the hands do already (the weapon's targets, a carried thing), and the thing worked when the hand gets there. The timing and the pose are
 * game-player's (`createGestureTimeline`, `gestureHandPose`); this keeps the gesture going, says when to act and merges the working hand into the targets of the frame.
 */
import type { BodyGesture, HandPose, HandTargets, Vec3 } from '@adatechnology/game-contracts'
import { createGestureTimeline, gestureHandOf, gestureHandPose } from '@adatechnology/game-player'
import type { BodyHand, GestureProgress, GestureTimeline, Pose } from '@adatechnology/game-player'

export interface GestureHandDeps {
  /** The shoulder of a hand, world space; null for a body without one. */
  shoulder(hand: BodyHand): Vec3 | null
  /** Where a hand rests when the frame's targets have nothing for it (by the chest), world space. */
  restOf(hand: BodyHand): Pose
  /** Whether each hand holds something (a weapon, a carried thing). */
  holding(): { readonly R: boolean; readonly L: boolean }
  /** The body's facing about the vertical, radians. */
  yaw(): number
  /** The body on the floor, for the steps up to a point out of the arm's reach; without it the hand goes from where the body stands. */
  readonly body?: {
    /** Where the body's middle stands, metres on the floor (x, z). */
    at(): readonly [number, number]
    /** Steps by (dx, dz) metres, stopped by what is in the way. */
    moveBy(dx: number, dz: number): void
    /** Turns the head and the body a share `k` (0..1) of the way toward the point. */
    face(point: Vec3, k: number): void
    /** Stoops while `on`: the hand reaches something lower than the arm reaches standing (a stove's knob). */
    stoop?(on: boolean): void
  }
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
}

export interface GestureHands {
  /** A gesture is going on. */
  readonly busy: boolean
  /** The hand of the gesture going on. */
  readonly hand: BodyHand | null
  /** Starts a gesture; false (nothing done) while another goes on or the body has no shoulder for the hand. */
  start(start: GestureStart): boolean
  step(dt: number): void
  /** The frame's targets with the working hand put on the gesture; the other hand keeps what it had. */
  targets(base: HandTargets | null): HandTargets | null
  /** Stops the gesture going on, without working the thing. */
  cancel(): void
}

export function createGestureHands(deps: GestureHandDeps): GestureHands {
  let going: { readonly start: GestureStart; readonly hand: BodyHand; readonly timeline: GestureTimeline; progress: GestureProgress; walked: number; there: boolean } | null = null

  /** The body steps up to the point until the arm reaches it (true once there, in the way, or walked too long). */
  const stepUp = (now: NonNullable<typeof going>, dt: number): boolean => {
    const body = deps.body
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

  return {
    get busy() {
      return going !== null
    },
    get hand() {
      return going?.hand ?? null
    },
    start(start) {
      if (going) return false
      const hand = gestureHandOf(deps.holding())
      if (!deps.shoulder(hand)) return false
      const timeline = createGestureTimeline(start.gesture)
      going = { start, hand, timeline, progress: timeline.advance(0), walked: 0, there: false }
      // a point under the reach of the arm hanging from the shoulder standing: the body stoops for it
      const shoulder = deps.shoulder(hand)
      if (shoulder && shoulder[1] - start.at()[1] > STOOP_BELOW) deps.body?.stoop?.(true)
      return true
    },
    step(dt) {
      if (!going) return
      const now = going
      if (!now.there) {
        now.there = stepUp(now, dt)
        if (!now.there) return
      }
      now.progress = now.timeline.advance(dt)
      if (now.progress.acted) now.start.onAct()
      if (now.progress.done && going === now) {
        going = null
        deps.body?.stoop?.(false)
      }
    },
    targets(base) {
      if (!going) return base
      const { hand, start, progress } = going
      const shoulder = deps.shoulder(hand)
      if (!shoulder) return base
      const rest = base?.[hand] ?? deps.restOf(hand)
      const worked = gestureHandPose({ gesture: start.gesture, hand, phase: progress.phase, progress: progress.progress, shoulder, rest, at: start.at(), yaw: deps.yaw() })
      const [x, y, z] = worked.pose.position
      const [qx, qy, qz, qw] = worked.pose.quaternion
      const pose: HandPose = { position: [x, y, z], quaternion: [qx, qy, qz, qw] }
      return hand === 'R'
        ? { ...(base ?? {}), R: pose, grip: worked.grip, fingers: { index: worked.index } }
        : { ...(base ?? {}), L: pose, gripL: worked.grip, fingersL: { index: worked.index }, slideL: null }
    },
    cancel() {
      going = null
      deps.body?.stoop?.(false)
    },
  }
}
