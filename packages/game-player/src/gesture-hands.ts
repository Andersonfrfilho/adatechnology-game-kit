/**
 * The body working a control (CLAUDE.md §18): one gesture at a time, by the hand the gesture calls for (`gestureHandOf`: the free one for a button, the one that holds the
 * thing to put in or pour), played over whatever the hands do already (the weapon's targets, a carried thing); the body steps up to the point, crouches as deep as a low one
 * needs or rises on its toes for a high one (`planReach`: a point out of reach even so is refused), and the thing is worked when the hand gets there; the body stands back up
 * at its own pace after (`createReachPosture`). Any host with a body plays it (the test room, a game): it says where the shoulders, the hands at rest and the feet are, and puts
 * the hands where `targets` says. The timing and the pose are `createGestureTimeline` and `gestureHandPose`.
 */
import type { BodyGesture, HandPose, HandTargets, KnobTurn, Vec3 } from '@adatechnology/game-contracts'

import { GESTURE_CARRY_SHARE, GESTURE_TIMING, braceHandPose, createGestureTimeline, gestureHandOf, gestureHandPose } from './gesture'
import type { GestureProgress, GestureTimeline } from './gesture'
import { blendPoses } from './hand-math'
import type { Pose } from './hand-math'
import type { BodyHand } from './hands'
import { createReachBody } from './reach'
import type { ReachBody, ReachBodyPort, ReachPlan } from './reach'

/** The body on the floor a gesture moves (`ReachBodyPort`: where it stands, a step, a turn, its posture), and whether it can work a thing at all. */
export interface GestureBody extends ReachBodyPort {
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
  /**
   * The body's one reach (posture, linger, steps) when the host shares it with another hand's take: a gesture plans, aims and releases it as any reach and the host steps it
   * once a frame, so the posture one hand left is the one the other goes on from. Without it the gestures own theirs and step it.
   */
  readonly reach?: ReachBody
}

/** How far short of the end of its reach the hand waits for the body to get down, seconds. */
const REACH_HOLD = 1e-3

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
  /** The line of the shaft the hand closes round, world space (`HostGesture.shaft`): the shaft runs through the fist. */
  shaft?(): Vec3
  /** What the hand holds now, for its fingers to close on (`HostGesture.held`). */
  held?(): unknown
  /** The line what it carries is put on where it is carried (`HostGesture.carryAlong`). */
  carryAlong?(): Vec3 | null
}

/** Why a gesture did not start: another one goes on, no hand can do it (both hold something, or none holds the thing to put in), the body has no arm for it, or the point is above what the arm reaches on tiptoe. */
export type GestureRefusal = 'busy' | 'hands_full' | 'no_body' | 'too_high' | 'no_room'
export type GestureStartResult = { readonly ok: true; readonly hand: BodyHand } | { readonly ok: false; readonly reason: GestureRefusal }

export interface GestureHands {
  /** A gesture is going on. */
  readonly busy: boolean
  /** The hand of the gesture going on. */
  readonly hand: BodyHand | null
  /** The thing the gesture's hand holds now (`GestureStart.held`) and that hand, for its fingers to close on it; null while it holds nothing. */
  readonly held: { readonly hand: BodyHand; readonly thing: unknown } | null
  /** Starts a gesture; nothing is done when it is refused (the reason says why). */
  start(start: GestureStart): GestureStartResult
  step(dt: number): void
  /** The frame's targets with the working hand put on the gesture; the other hand keeps what it had. */
  targets(base: HandTargets | null): HandTargets | null
  /**
   * The gesture's hand as the view draws it (world, `HandPose`), after the arms reached: what it holds goes with that hand, not with the target the arm may stop short of (the
   * first-person hand kept off the floor in front of the eye, a body's arm out of reach). Call it after the arms are drawn, every frame; a hand that is not the gesture's does nothing.
   */
  drawn(hand: BodyHand, pose: HandPose | null): void
  /** Stops the gesture going on, without working the thing. */
  cancel(): void
}

type Going = { readonly start: GestureStart; readonly hand: BodyHand; readonly turn: KnobTurn | null; readonly timeline: GestureTimeline; readonly reach: ReachPlan; progress: GestureProgress; elapsed: number; held: boolean; letGo: boolean; hosted: boolean }

/** What a hand closed round a shaft it holds adds to the targets (`HandTargets.roundFist`), made once. */
const ROUND_FIST = { R: { roundFist: 'R' }, L: { roundFist: 'L' } } as const satisfies Record<BodyHand, Pick<HandTargets, 'roundFist'>>
const NO_FIST: Pick<HandTargets, 'roundFist'> = {}

/** Whether the hand holds the thing now: from the act's start until it gets to where it is kept. */
const holds = (progress: GestureProgress): boolean => progress.phase === 'act' || (progress.phase === 'back' && progress.progress < GESTURE_CARRY_SHARE && !progress.done)

/** How much the other hand is on the brace: it goes there as the hand reaches, stays through the act and comes off as the hand carries the thing away. */
const braceWeight = (progress: GestureProgress, carries: boolean): number => {
  if (progress.phase === 'reach') return progress.progress
  if (progress.phase === 'act') return 1
  return carries ? Math.max(0, 1 - progress.progress / GESTURE_CARRY_SHARE) : 1 - progress.progress
}

/** How much of the reach's posture the body takes once at the point: all of it until the hand is done, then it stands back up as the hand comes back. */
const postureWeight = (now: Going): number => (now.progress.phase === 'back' ? 1 - now.progress.progress : now.progress.done ? 0 : 1)

export function createGestureHands(deps: GestureHandDeps): GestureHands {
  let going: Going | null = null
  const body = deps.reach ?? createReachBody(deps.body)
  const stop = (): void => {
    const was = going
    going = null
    // the body stands back up at its own pace (`step` goes on moving it)
    body.release()
    // let go of what it holds, or of what it went for (a take stopped before the hand had it); once only
    if (was && !was.letGo) was.start.carry?.(null)
  }
  /** The working hand's pose now, for a gesture whose thing goes with the hand. */
  const handPoseOf = (now: Going, rest: Pose): HandPose | null => {
    const shoulder = deps.shoulder(now.hand)
    if (!shoulder) return null
    const { start, progress } = now
    const worked = gestureHandPose({ gesture: start.gesture, hand: now.hand, phase: progress.phase, progress: progress.progress, shoulder, rest, at: start.at(), yaw: deps.yaw(), turn: now.turn, carryTo: start.carryTo?.() ?? null, shaft: start.shaft?.() ?? null, carryAlong: start.carryAlong?.() ?? null })
    return { position: [worked.pose.position[0], worked.pose.position[1], worked.pose.position[2]], quaternion: [worked.pose.quaternion[0], worked.pose.quaternion[1], worked.pose.quaternion[2], worked.pose.quaternion[3]] }
  }
  /** Hands the thing the hand's pose while the hand holds it, and lets it go (null) once the hand gets to where it is kept. */
  const carryStep = (now: Going): void => {
    if (!now.start.carry) return
    if (holds(now.progress)) {
      now.held = true
      // a host that draws the hands (`targets`) hands it the pose the frame draws: the step sees the body as the last frame drew it, and a hand clamped to the arm's reach from a
      // shoulder still on its way down took the arrow 7 cm above where it lay (the page, first person)
      if (!now.hosted) now.start.carry(handPoseOf(now, deps.restOf(now.hand)))
    } else if (now.held) {
      now.held = false
      now.letGo = true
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
    drawn(hand, pose) {
      if (!pose || !going || going.hand !== hand || !going.held || !holds(going.progress)) return
      going.start.carry?.(pose)
    },
    get held() {
      const thing = going && holds(going.progress) ? (going.start.held?.() ?? null) : null
      return going && thing !== null ? { hand: going.hand, thing } : null
    },
    start(start) {
      if (going) return { ok: false, reason: 'busy' }
      const hand = gestureHandOf({ busy: deps.holding(), gesture: start.gesture, carrying: deps.carrying?.() ?? null })
      if (!hand) return { ok: false, reason: 'hands_full' }
      const shoulder = deps.shoulder(hand)
      if (!shoulder || deps.body?.able?.() === false) return { ok: false, reason: 'no_body' }
      const at = start.at()
      const reach = body.plan([shoulder[0], shoulder[1], shoulder[2]], [at[0], at[1], at[2]])
      if (!reach.ok) return { ok: false, reason: reach.reason ?? 'too_high' }
      const timeline = createGestureTimeline(start.gesture, undefined, start.carryTo !== undefined)
      going = { start, hand, turn: start.turn?.() ?? null, timeline, reach, progress: timeline.advance(0), elapsed: 0, held: false, letGo: false, hosted: false }
      return { ok: true, hand }
    },
    step(dt) {
      if (!deps.reach) body.step(dt)
      if (!going) return
      const now = going
      // the body knocked down or fallen in the middle: the hand never gets there, nothing is worked
      if (deps.body?.able?.() === false) return stop()
      if (!body.there && !body.approach(dt, now.start.at(), deps.shoulder(now.hand))) return
      body.aim(postureWeight(now))
      // the hand waits at the end of its reach until the body is down (or up on its toes): the act is done from the posture, never on the way to it
      const move = body.settled || now.elapsed >= GESTURE_TIMING.reach ? dt : Math.min(dt, Math.max(0, GESTURE_TIMING.reach - REACH_HOLD - now.elapsed))
      now.elapsed += move
      now.progress = now.timeline.advance(move)
      body.aim(postureWeight(now))
      carryStep(now)
      if (now.progress.acted) now.start.onAct()
      if (now.progress.done && going === now) stop()
    },
    targets(base) {
      if (!going) return base
      const { hand, start, progress, turn } = going
      going.hosted = true
      const shoulder = deps.shoulder(hand)
      if (!shoulder) return base
      const rest = base?.[hand] ?? deps.restOf(hand)
      const carryTo = start.carryTo?.() ?? null
      const worked = gestureHandPose({ gesture: start.gesture, hand, phase: progress.phase, progress: progress.progress, shoulder, rest, at: start.at(), yaw: deps.yaw(), turn, carryTo, shaft: start.shaft?.() ?? null, carryAlong: start.carryAlong?.() ?? null })
      const [x, y, z] = worked.pose.position
      const [qx, qy, qz, qw] = worked.pose.quaternion
      const pose: HandPose = { position: [x, y, z], quaternion: [qx, qy, qz, qw] }
      // what the hand holds goes with the hand as the frame draws it (the hand's rest and the place it carries to as they are now, after the tools moved), not as the step saw them
      const holding = going.held && holds(progress)
      if (holding) start.carry?.(pose)
      // the hand goes as far as the arm does, as the body's reach was planned (`HandTargets.reachOut`), and turns on the shaft closed in its fist where its wrist turns no further
      const fist = holding && start.shaft ? ROUND_FIST[hand] : NO_FIST
      const out: HandTargets =
        hand === 'R'
          ? { ...(base ?? {}), R: pose, grip: worked.grip, fingers: { index: worked.index }, reachOut: hand, ...fist }
          : { ...(base ?? {}), L: pose, gripL: worked.grip, fingersL: { index: worked.index }, slideL: null, reachOut: hand, ...fist }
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
