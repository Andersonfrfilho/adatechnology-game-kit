/**
 * The body works a control with one hand (CLAUDE.md §18, owner 2026-11-30: every action has a body animation): the free hand `reach`es the point, does the `act` of the gesture
 * (presses a button, turns a knob, flips a rocker, strikes a match, pours, lets go inside, tips over, closes on the thing to stow it, holds the paper up to read) and goes `back`.
 * The thing reacts at the act's moment (`GestureProgress.acted`), so the TV goes on when the finger is on the button. One gesture serves every control of its kind: a press is
 * the TV, the microwave and the radio alike. Pure and clock-free: the host advances it by its own frame's `dt`, says where the shoulder, the hand at rest and the point are,
 * and puts the hand where `gestureHandPose` says.
 */
import { HAND_FIST } from '@adatechnology/game-contracts'
import type { BodyGesture, KnobTurn } from '@adatechnology/game-contracts'

import type { BodyHand } from './hands'
import { blendPoses, easeInOut, multiplyQuaternions, quaternionOfBasis, rotateVector } from './hand-math'
import type { Pose, QuatTuple, Vec3Tuple } from './hand-math'

export type GesturePhase = 'reach' | 'act' | 'back'

export interface GestureTiming {
  readonly reach: number
  readonly back: number
  /** Seconds the hand takes back from the act of a gesture that carries what it took to where it is kept (`carryTo`), there and then to rest. */
  readonly carry: number
  /** Seconds the act of each gesture takes. */
  readonly act: Readonly<Record<BodyGesture, number>>
}

export const GESTURE_TIMING: GestureTiming = {
  reach: 0.32,
  back: 0.3,
  carry: 0.7,
  act: { press: 0.22, turn: 0.4, flip: 0.2, strike: 0.35, pour: 0.7, put_in: 0.3, tip: 0.7, stow: 0.25, read: 1.2, pull: 0.45, pick_up: 0.35, pull_out: 0.5 },
}

/** The gestures whose thing reacts as the act begins (the words of a paper are read while it is held up); the others react once the act is done. */
const ACTS_AT_START: ReadonlySet<BodyGesture> = new Set<BodyGesture>(['read'])

/** How far a hand reaches from its shoulder, metres: a point farther than that is touched at the end of the arm, never with the arm stretched past it. */
export const GESTURE_ARM_REACH = 0.62

export interface GestureProgress {
  readonly phase: GesturePhase
  /** How far into the phase, 0..1, eased. */
  readonly progress: number
  /** True on the advance during which the hand got to the act's moment: the host works the thing now. */
  readonly acted: boolean
  readonly done: boolean
}

export interface GestureTimeline {
  readonly gesture: BodyGesture
  readonly duration: number
  /** Moves it on by `dt` seconds (the host's frame). */
  advance(dt: number): GestureProgress
}

/** Share of the back phase of a gesture that carries (`carryTo`) the hand takes to get there: it lets go there and comes back to rest in the rest of it. */
export const GESTURE_CARRY_SHARE = 0.6

/** Where a carried thing is shown on its way to where it is kept: this far ahead of the shoulder and below it, metres, by this share of the carry. */
export const CARRY_SHOWN = { ahead: 0.35, below: 0.3, share: 0.5 } as const
/** Share of the way from where it is shown to where it is kept at which the hand is there: it is there a little before it lets go, so what it carries is put in its place, not let go short of it. */
export const CARRY_ARRIVE = 0.85

export function createGestureTimeline(gesture: BodyGesture, timing: GestureTiming = GESTURE_TIMING, carries = false): GestureTimeline {
  const reach = timing.reach
  const act = timing.act[gesture]
  const back = carries ? timing.carry : timing.back
  const duration = reach + act + back
  const actsAt = ACTS_AT_START.has(gesture) ? reach : reach + act
  let time = 0
  let fired = false
  return {
    gesture,
    duration,
    advance(dt) {
      time = Math.min(duration, time + Math.max(0, dt))
      const acted = !fired && time >= actsAt
      if (acted) fired = true
      const phase: GesturePhase = time < reach ? 'reach' : time < reach + act ? 'act' : 'back'
      const start = phase === 'reach' ? 0 : phase === 'act' ? reach : reach + act
      const length = phase === 'reach' ? reach : phase === 'act' ? act : back
      return { phase, progress: easeInOut((time - start) / Math.max(1e-6, length)), acted, done: time >= duration }
    },
  }
}

/** The gestures done with what the hand holds (the thing put in a bin, the jug poured into a bowl): the hand that carries it does them, never the free one. */
const WITH_THE_HELD_THING: ReadonlySet<BodyGesture> = new Set<BodyGesture>(['put_in', 'pour'])

/** The free hand: the weapon hand only when it holds nothing, else the off hand; null when both hold something (a pistol in one, a torch in the other). */
export function freeHandOf(busy: { readonly R: boolean; readonly L: boolean }): BodyHand | null {
  if (!busy.R) return 'R'
  return busy.L ? null : 'L'
}

export interface GestureHandChoice {
  /** Whether each hand holds something (a weapon, a carried thing). */
  readonly busy: { readonly R: boolean; readonly L: boolean }
  readonly gesture: BodyGesture
  /** The hand that carries the thing a `put_in` or a `pour` is done with, null when none does. */
  readonly carrying?: BodyHand | null
}

/** The hand that works a control: the one that carries the thing for a gesture done with it, the free one for the rest; null when no hand can (the hands are full). */
export function gestureHandOf(choice: GestureHandChoice): BodyHand | null {
  if (WITH_THE_HELD_THING.has(choice.gesture)) return choice.carrying ?? null
  return freeHandOf(choice.busy)
}

export interface GestureHandParams {
  readonly gesture: BodyGesture
  readonly phase: GesturePhase
  readonly progress: number
  /** The hand that works (`gestureHandOf`): a left hand is turned the other way round, its thumb on the other side. */
  readonly hand: BodyHand
  /** The shoulder of the hand that works, world space. */
  readonly shoulder: Vec3Tuple
  /** Where the hand is when it does nothing of this (by the chest, or on the weapon's forend). */
  readonly rest: Pose
  /** The point the hand works, world space. */
  readonly at: Vec3Tuple
  /** The body's facing about the vertical (radians, 0 looks down -z): the way the hand goes when the point is right over the shoulder. */
  readonly yaw: number
  /** The turn the knob makes as it is worked (`KnobTurn` of game-contracts, world space): the hand round it turns with it. Absent, a quarter about the way the hand came. */
  readonly turn?: KnobTurn | null
  /** Where the hand carries what it took once the act is done (the quiver), world space; absent, it comes back to rest with nothing. */
  readonly carryTo?: Vec3Tuple | null
  /** The line of a shaft the hand closes round (a unit vector, world space): the shaft runs through the fist's hollow (`HAND_FIST`), on `at`. */
  readonly shaft?: Vec3Tuple | null
  /** The line what it carries is put on at `carryTo` (a unit vector, world space): the hand arrives a fist round it, the hollow on `carryTo`, the hand's z this way, turned the least from its rest. */
  readonly carryAlong?: Vec3Tuple | null
}

export interface GestureHand {
  readonly pose: Pose
  /** How closed the fingers are, 0 open to 1 closed. */
  readonly grip: number
  /** The index finger alone, 0 straight (a finger that presses) to 1 curled. */
  readonly index: number
}

const add = (a: Vec3Tuple, b: Vec3Tuple, k = 1): [number, number, number] => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a: Vec3Tuple, b: Vec3Tuple): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const axisTurn = (axis: Vec3Tuple, angle: number): QuatTuple => {
  const s = Math.sin(angle / 2)
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}
const UP: Vec3Tuple = [0, 1, 0]

type Frame = { readonly at: Vec3Tuple; readonly way: Vec3Tuple; readonly side: Vec3Tuple; readonly q: QuatTuple; readonly turn: KnobTurn | null; readonly shaft: Vec3Tuple | null }

const dot = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * The fist closed round a shaft through `at`: the hand's z along the shaft (the way of it nearest `z`, or the shaft's own way without one), its knuckles (x) the nearest to `x` across it (to `fallback` when `x` runs
 * almost along the shaft), and the shaft through the hollow of the fist (`HAND_FIST`), not across the open palm.
 */
const fistRound = (at: Vec3Tuple, shaft: Vec3Tuple, axes: { readonly x: Vec3Tuple; readonly z: Vec3Tuple | null; readonly fallback: Vec3Tuple }): Pose => {
  // no `z`: the shaft's own way is the hand's z (what the hand holds has a way in it that must come out right: an arrow's point)
  const z = axes.z && dot(shaft, axes.z) < 0 ? add([0, 0, 0], shaft, -1) : add([0, 0, 0], shaft)
  const ref = Math.abs(dot(axes.x, z)) > 0.9 ? axes.fallback : axes.x
  const across = add(ref, z, -dot(ref, z))
  const length = Math.hypot(across[0], across[1], across[2])
  const x: Vec3Tuple = [across[0] / length, across[1] / length, across[2] / length]
  const y = cross(z, x)
  return { position: add(add(at, x, -HAND_FIST.along), y, HAND_FIST.depth), quaternion: quaternionOfBasis(x, y, z) }
}

/**
 * The fist round a line through `at` (its hollow there, the hand's z along `along`), turned the least from `from`: the swing that brings `from`'s z onto the line, the roll about it
 * kept, so the arm that carries the hand turned as `from` gets it there (a roll chosen anew from the knuckles asked a body's wrist 60 to 75 degrees past its range).
 */
const fistSwung = (at: Vec3Tuple, along: Vec3Tuple, from: QuatTuple): Pose => {
  const z = rotateVector(from, [0, 0, 1])
  const axis = cross(z, along)
  const sine = Math.hypot(axis[0], axis[1], axis[2])
  const cosine = dot(z, along)
  // opposite ways: half a turn about the knuckles
  const swing = sine < 1e-6 ? (cosine > 0 ? ([0, 0, 0, 1] as QuatTuple) : axisTurn(rotateVector(from, [1, 0, 0]), Math.PI)) : axisTurn([axis[0] / sine, axis[1] / sine, axis[2] / sine], Math.atan2(sine, cosine))
  const quaternion = multiplyQuaternions(swing, from)
  return { position: add(at, rotateVector(quaternion, [-HAND_FIST.along, HAND_FIST.depth, 0])), quaternion }
}

/** Where the hand is and how it is turned `k` (0..1) into the act, from the point it works (`at`), the way to it (`way`), the side (`side`) and the hand's turn there (`q`). */
const actPose = (gesture: BodyGesture, frame: Frame, k: number): Pose => {
  const { at, way, side, q, turn } = frame
  // a shaft lying along the way to it: the knuckles turn in across the body, as a wrist turns (out to the side of their own arm, the wrist past its range: the arm left the hand short of the shaft)
  const inward = add([0, 0, 0], side, -1)
  switch (gesture) {
    case 'press':
      // the finger goes in onto the button and comes off it
      return { position: add(at, way, -0.06 + 0.05 * Math.sin(Math.PI * k)), quaternion: q }
    case 'turn':
      // the hand round the knob turns with it, about its axis and the way it goes (on or off); a knob that does not say turns a quarter about the way the hand came
      return { position: add(at, way, -0.02), quaternion: multiplyQuaternions(turn ? axisTurn(turn.axis, k * turn.angle) : axisTurn(way, -k * Math.PI * 0.5), q) }
    case 'flip':
      // the fingers on the rocker push it down
      return { position: add(add(at, way, -0.02), UP, -0.03 * k), quaternion: q }
    case 'strike':
      // the match is struck across the side of the box, by the burner
      return { position: add(add(at, way, -0.04), side, 0.08 * (k - 0.5)), quaternion: q }
    case 'pour':
      // over the bowl, the hand tips what it holds forward
      return { position: add(at, UP, 0.15), quaternion: multiplyQuaternions(axisTurn(side, -k * Math.PI * 0.4), q) }
    case 'tip':
      // the hand on the rim turns the container over
      return { position: add(at, UP, 0.05 * k), quaternion: multiplyQuaternions(axisTurn(side, -k * Math.PI * 0.55), q) }
    case 'pull':
      // the fingers closed on the pull bring it toward the body
      return { position: add(at, way, -0.02 - 0.15 * k), quaternion: q }
    case 'pick_up': {
      // bent down to the ground, the hand over the thing, palm down, closes on it (round its shaft: the shaft through the fist) and lifts it a little
      const flat = quaternionOfBasis(way, UP, cross(way, UP))
      const taken = frame.shaft ? fistRound(at, frame.shaft, { x: way, z: cross(way, UP), fallback: inward }) : { position: add(at, UP, 0.02), quaternion: flat }
      // the fingers close on it first (`TAKE_CLOSE`), then it leaves the ground: it never rises in an open hand
      return { position: add(taken.position, UP, 0.08 * Math.max(0, (k - TAKE_CLOSE) / (1 - TAKE_CLOSE))), quaternion: taken.quaternion }
    }
    case 'pull_out': {
      // the fist round the shaft draws it straight back out of what holds it
      const taken = frame.shaft ? fistRound(at, frame.shaft, { x: way, z: cross(way, side), fallback: inward }) : { position: at, quaternion: q }
      return { position: add(taken.position, way, -0.3 * k), quaternion: taken.quaternion }
    }
    case 'put_in':
    case 'stow':
      return { position: [at[0], at[1], at[2]], quaternion: q }
    case 'read':
      // the paper held up, the palm toward the eyes
      return { position: [at[0], at[1], at[2]], quaternion: multiplyQuaternions(axisTurn(way, Math.PI * 0.5), q) }
  }
}

/** The fingers as the act begins and as it ends: a hand that lets go inside opens, one that stows closes on the thing. */
const GRIP: Readonly<Record<BodyGesture, readonly [number, number]>> = {
  press: [0.85, 0.85],
  turn: [0.9, 0.9],
  flip: [0.55, 0.55],
  strike: [0.95, 0.95],
  pour: [1, 1],
  tip: [1, 1],
  put_in: [1, 0.15],
  stow: [0.2, 0.95],
  read: [0.7, 0.7],
  pull: [0.9, 0.9],
  pick_up: [0.3, 0.95],
  pull_out: [0.95, 0.95],
}
const OPEN_HAND = 0.2
/** Share of a `pick_up`'s act the fingers take to close on the thing before the hand lifts it. */
const TAKE_CLOSE = 0.3

/** The frame of the act: the point (at the end of the arm when it is out of reach), the way to it on the ground, the side, and a hand turned to it with the thumb up. */
function frameOf(params: GestureHandParams): Frame {
  const { shoulder } = params
  const flatX = params.at[0] - shoulder[0]
  const flatZ = params.at[2] - shoulder[2]
  const flat = Math.hypot(flatX, flatZ)
  const way: Vec3Tuple = flat < 1e-4 ? [-Math.sin(params.yaw), 0, -Math.cos(params.yaw)] : [flatX / flat, 0, flatZ / flat]
  // the thumb up on either hand: the little finger (+z) down for a right hand, up for a left one, whose thumb is at +z
  const little: Vec3Tuple = params.hand === 'R' ? [0, -1, 0] : [0, 1, 0]
  const side = cross(little, way)
  const toward: Vec3Tuple = [params.at[0] - shoulder[0], params.at[1] - shoulder[1], params.at[2] - shoulder[2]]
  const reach = Math.hypot(toward[0], toward[1], toward[2])
  const at = reach > GESTURE_ARM_REACH ? add(shoulder, toward, GESTURE_ARM_REACH / reach) : params.at
  return { at, way, side, q: quaternionOfBasis(way, side, little), turn: params.turn ?? null, shaft: params.shaft ?? null }
}

/** The hand of a gesture now: its pose (world space, HandPose of game-contracts: +x to the knuckles, +z to the little finger) and its fingers. */
export function gestureHandPose(params: GestureHandParams): GestureHand {
  const { rest, phase, progress, gesture } = params
  const frame = frameOf(params)
  const [gripIn, gripOut] = GRIP[gesture]
  const index = gesture === 'press' ? 0 : gesture === 'flip' ? 0.2 : 1
  if (phase === 'reach') return { pose: blendPoses(rest, actPose(gesture, frame, 0), progress), grip: OPEN_HAND + (gripIn - OPEN_HAND) * progress, index: 1 + (index - 1) * progress }
  if (phase === 'act') {
    const closed = gesture === 'pick_up' ? Math.min(1, progress / TAKE_CLOSE) : progress
    return { pose: actPose(gesture, frame, progress), grip: gripIn + (gripOut - gripIn) * closed, index }
  }
  // a thing taken is carried to where it is kept (the quiver), let go there, and the hand comes back to rest
  const carryTo = params.carryTo
  if (carryTo) {
    const along = params.carryAlong
    const there: Pose = along ? fistSwung(carryTo, along, rest.quaternion) : { position: carryTo, quaternion: rest.quaternion }
    // by the front of the body first, low in the view, where the eye sees what the hand took; then on down to where it is kept
    const carried = progress / GESTURE_CARRY_SHARE
    const shown: Pose = { position: add(add(params.shoulder, frame.way, CARRY_SHOWN.ahead), UP, -CARRY_SHOWN.below), quaternion: rest.quaternion }
    if (carried < CARRY_SHOWN.share) return { pose: blendPoses(actPose(gesture, frame, 1), shown, carried / CARRY_SHOWN.share), grip: gripOut, index }
    if (progress < GESTURE_CARRY_SHARE) return { pose: blendPoses(shown, there, Math.min(1, (carried - CARRY_SHOWN.share) / ((1 - CARRY_SHOWN.share) * CARRY_ARRIVE))), grip: gripOut, index }
    const home = (progress - GESTURE_CARRY_SHARE) / (1 - GESTURE_CARRY_SHARE)
    return { pose: blendPoses(there, rest, home), grip: gripOut + (OPEN_HAND - gripOut) * home, index: index + (1 - index) * home }
  }
  // a thing stowed goes down to the bag at the hip, closed in the hand, not back to the chest
  const stowed = gesture === 'stow'
  const home: Pose = stowed ? { position: add(rest.position, UP, -0.3), quaternion: rest.quaternion } : rest
  const grip = stowed ? gripOut : gripOut + (OPEN_HAND - gripOut) * progress
  return { pose: blendPoses(actPose(gesture, frame, 1), home, progress), grip, index: index + (1 - index) * progress }
}

/**
 * The other hand braced flat on a face while one works (`pull_out`: the palm on the target round the arrow, fingers up), world space: the palm toward the face, seen from the shoulder.
 */
export function braceHandPose(params: { readonly shoulder: Vec3Tuple; readonly at: Vec3Tuple; readonly yaw: number }): Pose {
  const { shoulder, at } = params
  const flatX = at[0] - shoulder[0]
  const flatZ = at[2] - shoulder[2]
  const flat = Math.hypot(flatX, flatZ)
  const way: Vec3Tuple = flat < 1e-4 ? [-Math.sin(params.yaw), 0, -Math.cos(params.yaw)] : [flatX / flat, 0, flatZ / flat]
  const toward: Vec3Tuple = [at[0] - shoulder[0], at[1] - shoulder[1], at[2] - shoulder[2]]
  const reach = Math.hypot(toward[0], toward[1], toward[2])
  const point: Vec3Tuple = reach > GESTURE_ARM_REACH ? add(shoulder, toward, GESTURE_ARM_REACH / reach) : at
  // the palm (-y of a HandPose) toward the face, the fingers (+x) up
  const back: Vec3Tuple = [-way[0], 0, -way[2]]
  return { position: add(point, way, -0.02), quaternion: quaternionOfBasis(UP, back, cross(UP, back)) }
}
