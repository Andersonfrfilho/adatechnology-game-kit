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
}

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
  let going: { readonly start: GestureStart; readonly hand: BodyHand; readonly timeline: GestureTimeline; progress: GestureProgress } | null = null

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
      going = { start, hand, timeline, progress: timeline.advance(0) }
      return true
    },
    step(dt) {
      if (!going) return
      const now = going
      now.progress = now.timeline.advance(dt)
      if (now.progress.acted) now.start.onAct()
      if (now.progress.done && going === now) going = null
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
    },
  }
}
