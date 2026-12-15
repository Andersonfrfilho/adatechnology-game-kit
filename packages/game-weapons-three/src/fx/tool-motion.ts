/**
 * The motions a tool in hand makes (a shovel's shovelful, its swing): keyframes of where it goes from where it is held, in the frame of the view (x to the
 * right, y up, z back towards the eye) and turned about its own grip. The hands close on the tool's grips, so they follow it: one motion moves the tool and
 * the arms alike, in the first-person view and on the body.
 */

import type * as THREE_NS from 'three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

/** One key of a motion: the share of its time (0..1), the offset from the hold (metres) and the turn (radians, Euler x then y then z: x raises the point, y swings it to the left, z rolls it about itself). */
export interface ToolMotionKey {
  readonly at: number
  readonly offset: readonly [number, number, number]
  readonly turn: readonly [number, number, number]
  /**
   * The turn (radians) of a tool on a side handle (a tonfa, the `sideHandle` mark) about that handle, which the fist round it does not follow: the shaft spins in the loosened grip
   * (positive swings the long arm out to the working hand's side). 0 when absent.
   */
  readonly spin?: number
}

/**
 * A motion of a tool: its keys, from the hold back to the hold. `pivot: 'grip'` turns the tool about the hand that holds it (a wrist's cut, a bat's swing written as
 * the hands' path); left out, the turn is about where the hold hangs from (the eye in first person, the shoulder on the body), as the shovel's motions were written.
 */
export interface ToolMotion {
  readonly keys: readonly ToolMotionKey[]
  readonly pivot?: 'grip'
}

const HOLD: Omit<ToolMotionKey, 'at'> = { offset: [0, 0, 0], turn: [0, 0, 0] }

/**
 * A shovelful, as one digs: the blade goes up and points down, the foot drives it into the ground, the handle is levered down and back, the load comes up
 * and is thrown to the right, and the tool comes back to the hold. Its `bite` share is when the earth comes loose (the body clip's impact).
 */
const SHOVEL_DIG: ToolMotion = {
  keys: [
    { at: 0, ...HOLD },
    { at: 0.14, offset: [0, 0.025, -0.04], turn: [-0.275, 0, 0] },
    { at: 0.32, offset: [0.01, -0.1, -0.06], turn: [-0.4, 0, 0] },
    { at: 0.5, offset: [0.01, -0.08, -0.02], turn: [-0.2, 0, 0] },
    { at: 0.66, offset: [0.03, -0.05, -0.09], turn: [-0.125, 0, -0.05] },
    { at: 0.82, offset: [0.12, 0.02, -0.06], turn: [-0.15, -0.175, -0.475] },
    { at: 1, ...HOLD },
  ],
}

/** Earth thrown back into a hole: the blade scoops low at the heap, comes up loaded and is turned over the hole. */
const SHOVEL_FILL: ToolMotion = {
  keys: [
    { at: 0, ...HOLD },
    { at: 0.25, offset: [0.125, -0.175, -0.125], turn: [-0.45, 0.15, 0] },
    { at: 0.5, offset: [0.05, -0.06, -0.1], turn: [-0.175, 0.05, 0] },
    { at: 0.75, offset: [-0.025, -0.09, -0.16], turn: [-0.3, 0, 0.45] },
    { at: 1, ...HOLD },
  ],
}

/** A shovel swung flat from the right shoulder across the body: drawn back, swept through where it hits, carried past and back. */
const SHOVEL_SWING: ToolMotion = {
  keys: [
    { at: 0, ...HOLD },
    { at: 0.3, offset: [0.17, 0.04, 0.06], turn: [0.05, 0.2, 0.1] },
    { at: 0.47, offset: [-0.025, 0, -0.08], turn: [0, -0.15, 0] },
    { at: 0.67, offset: [-0.16, -0.03, -0.1], turn: [0, -0.5, -0.075] },
    { at: 1, ...HOLD },
  ],
}

/**
 * A knife's cut (`short_blade` of game-weapons' melee families), turned about the grip: drawn up and back by the right shoulder with the edge laid back, then the hand
 * sweeps down and across the chest with the blade laid flat, point ahead and to the left (the clip's impact, 0.2 s of 0.46): pointed square to the left, the hand's sweep
 * ran along the blade and the edge did not lead the cut. Rolled 0.45 at the impact so the edge still leads with the body clip mirrored for the left hand. Carried on
 * past the left hip and back.
 */
const KNIFE_SLASH: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.28, offset: [0.07, 0.2, 0.05], turn: [0.5, -0.9, 0] },
    { at: 0.43, offset: [-0.14, 0.06, 0], turn: [0.45, 0.85, 0] },
    { at: 0.62, offset: [-0.2, -0.08, 0], turn: [-0.2, 1.3, 0] },
    { at: 1, ...HOLD },
  ],
}

/**
 * A knife's thrust, turned about the grip: the hand drawn back to the ribs, then driven out at chest height toward the aim with the point forward and leaning in, so the
 * blade shows beside the fist instead of behind it (the impact, 0.18 s of 0.42), held a moment and pulled back.
 */
const KNIFE_STAB: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.28, offset: [0.03, -0.05, 0.08], turn: [0.15, -0.1, 0] },
    { at: 0.43, offset: [-0.1, 0.07, -0.12], turn: [0.1, 0.55, 0] },
    { at: 0.6, offset: [-0.1, 0.07, -0.11], turn: [0.1, 0.52, 0] },
    { at: 1, ...HOLD },
  ],
}

/**
 * A bat's swing (`bat_swing`), the hands' path with the bat turned about them (the haft through the fists, `holdOfProp`): drawn back behind the right shoulder, the hands
 * level with it so the barrel clears the head, the barrel laid back and down over it and the wrists cocked (rolled about the haft, the knuckles turned up and back: with the
 * knuckles toward the edge, the left wrist could not follow a load drawn without that roll and its fist stood 3 cm off the haft); swung level
 * through the chest, the bat across the view pointing left where it hits (the clip's impact, 0.3 s of 0.7); carried round and up over the left shoulder with the
 * wrists rolled over (follow-through: with the knuckles toward the edge, a crowbar's claw or a nail bat's nails laid over that shoulder unrolled went into the head), and back.
 */
const BAT_SWING: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.14, offset: [0.14, 0.03, 0.05], turn: [0.7, -0.9, 0] },
    { at: 0.29, offset: [0.17, 0, 0.1], turn: [1.9, -0.85, 0.4] },
    { at: 0.43, offset: [-0.1, 0.04, -0.07], turn: [-0.3, 1.2, 0] },
    { at: 0.64, offset: [-0.28, 0.1, 0], turn: [1.7, 1, -0.7] },
    { at: 0.8, offset: [-0.2, 0.06, 0.02], turn: [1.6, 0.8, -0.7] },
    { at: 1, ...HOLD },
  ],
}

/**
 * A short heavy thing in one hand (machete, hatchet, hammer) chopped down (the impact, 0.2 s of 0.46), turned about the grip: the hand raised by the right shoulder with the head laid back
 * over it, brought down in front of the face and on to the middle of the chest, the head driven down past level by the wrist. The hand's own path stays in front of the eye (a turn about
 * the eye dropped it 0.4 m, out of the view); the head carries the blow.
 */
const ONE_HAND_CHOP: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.3, offset: [0.05, 0.16, 0.04], turn: [1, 0, -0.2] },
    { at: 0.43, offset: [-0.02, 0.06, -0.1], turn: [-0.3, 0, 0.1] },
    { at: 0.62, offset: [-0.05, -0.05, -0.1], turn: [-0.9, 0, 0.2] },
    { at: 1, ...HOLD },
  ],
}

/**
 * An axe, a pickaxe or a katana cut down in both hands (`two_hand_swing`), the hands' path with the tool turned about them: raised back over the right shoulder, the hands by it and
 * the head laid back above and behind it, then brought down on a slant across the body through where it hits, in front of the chest with the tool held up a little ahead and to the left
 * (the clip's impact, 0.28 s of 0.6: pointed down there, a katana's long blade went along its length, point first), carried on down toward the left hip and back. The head goes across its length, so the edge leads it (`edgeLeadRoll`); swung flat as a shovel's
 * swing, the head hardly crossed the body and no turn of the tool could make its edge lead.
 */
const TWO_HAND_CHOP: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.3, offset: [0.14, 0.12, 0.08], turn: [1.9, -0.7, 0.3] },
    { at: 0.47, offset: [-0.04, -0.02, -0.06], turn: [0.15, 0.45, 0] },
    { at: 0.67, offset: [-0.16, -0.12, -0.04], turn: [-0.8, 0.8, -0.2] },
    { at: 1, ...HOLD },
  ],
}

/**
 * A tonfa's jab (`side_handle`), in its guard (the shaft along the forearm, the short end ahead of the fist, the handle up: `BoxFx` lays a side-handled tool so), turned about the grip:
 * the fist drawn back to the ribs with the short end tipped up, then driven straight out at chest height at the aim with the short end leading (the clip's impact, 0.18 s of 0.42),
 * held a moment and drawn back into the guard.
 */
const TONFA_JAB: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.28, offset: [0.03, 0.02, 0.05], turn: [0.15, 0, 0] },
    { at: 0.43, offset: [0, 0.2, -0.12], turn: [0.05, 0.12, 0] },
    { at: 0.6, offset: [0, 0.2, -0.11], turn: [0.05, 0.12, 0] },
    { at: 1, ...HOLD },
  ],
}

/**
 * A tonfa's flip-out swing (`side_handle`), from its guard: the fist drawn back to the working side as the long arm starts to spin out round the handle (`spin`, the fist does not
 * turn with it), then the fist swept in across the chest while the long arm comes round ahead through the aim, its far end leading (the clip's impact, 0.2 s of 0.46), carried on
 * across and flicked back to lie along the forearm.
 */
const TONFA_FLIP: ToolMotion = {
  pivot: 'grip',
  keys: [
    { at: 0, ...HOLD },
    { at: 0.28, offset: [0.07, 0.05, 0.05], turn: [0, -0.3, 0], spin: 0.9 },
    { at: 0.43, offset: [-0.05, 0.08, -0.12], turn: [0, 0.25, 0], spin: 2.9 },
    { at: 0.62, offset: [-0.15, 0.04, -0.06], turn: [0, 0.5, 0], spin: 3.5 },
    { at: 0.8, offset: [-0.06, 0, 0], turn: [0, 0.2, 0], spin: 1.6 },
    { at: 1, ...HOLD },
  ],
}

/** The motions of each family of melee blows (`MELEE_FAMILIES` of game-weapons), by the motion names of its blows. */
export const FAMILY_MOTIONS: ReadonlyMap<string, ReadonlyMap<string, ToolMotion>> = new Map([
  ['short_blade', new Map([['slash', KNIFE_SLASH], ['stab', KNIFE_STAB]])],
  ['one_hand_swing', new Map([['chop', ONE_HAND_CHOP]])],
  ['bat_swing', new Map([['bat_swing', BAT_SWING]])],
  ['two_hand_swing', new Map([['swing', TWO_HAND_CHOP]])],
  ['side_handle', new Map([['jab', TONFA_JAB], ['flip_swing', TONFA_FLIP]])],
])

/** The motions of each tool by weapon id, then by motion name: the shovel's own, and every weapon of a melee family moves as its family. A game adds its own tools' motions to this map. */
export const TOOL_MOTIONS: ReadonlyMap<string, ReadonlyMap<string, ToolMotion>> = new Map([
  ['shovel', new Map([['dig', SHOVEL_DIG], ['fill', SHOVEL_FILL], ['swing', SHOVEL_SWING]])],
  ...MELEE_FAMILIES.flatMap((family) => {
    const motions = FAMILY_MOTIONS.get(family.id)
    return motions ? family.weapons.map((weapon) => [weapon, motions] as const) : []
  }),
])

/** The steps the strike is taken in when its edge's way is summed (`edgeLeadRoll`). */
const EDGE_STEPS = 16

/** The mirror images of motions, made once each (`mirrorToolMotion`). */
const MIRRORED = new WeakMap<ToolMotion, ToolMotion>()

/**
 * A motion for the left hand: the mirror image of one written for the right across the body's middle plane (x), its offsets to the other side and its turns about y and z the other
 * way. Drawn as written, a left-handed two-hand chop was raised by the right shoulder across the body, the right arm held it back and the head hardly moved.
 */
export function mirrorToolMotion(motion: ToolMotion): ToolMotion {
  const known = MIRRORED.get(motion)
  if (known) return known
  const keys = motion.keys.map((key) => ({
    at: key.at,
    offset: [-key.offset[0], key.offset[1], key.offset[2]] as const,
    turn: [key.turn[0], -key.turn[1], -key.turn[2]] as const,
    ...(key.spin ? { spin: -key.spin } : {}),
  }))
  const mirrored: ToolMotion = { ...motion, keys }
  MIRRORED.set(motion, mirrored)
  return mirrored
}

/** The turn of a side-handled tool about its handle at a share of a motion's time (`ToolMotionKey.spin`), eased between the keys as `sampleToolMotion` eases the rest. */
export function sampleToolSpin(motion: ToolMotion, at: number): number {
  const keys = motion.keys
  const t = Math.min(1, Math.max(0, at))
  let k = 0
  while (k + 1 < keys.length - 1 && keys[k + 1]!.at <= t) k++
  const a = keys[k]!, b = keys[Math.min(k + 1, keys.length - 1)]!
  const s = b.at > a.at ? ease((t - a.at) / (b.at - a.at)) : 1
  return (a.spin ?? 0) + ((b.spin ?? 0) - (a.spin ?? 0)) * s
}

/** Smooth in and out between two keys. */
const ease = (s: number): number => s * s * (3 - 2 * s)

/** Where a motion has the tool at a share of its time (0..1): its offset and turn, eased between the keys. */
export function sampleToolMotion(motion: ToolMotion, at: number): Omit<ToolMotionKey, 'at'> {
  const keys = motion.keys
  const t = Math.min(1, Math.max(0, at))
  let k = 0
  while (k + 1 < keys.length - 1 && keys[k + 1]!.at <= t) k++
  const a = keys[k]!, b = keys[Math.min(k + 1, keys.length - 1)]!
  const s = b.at > a.at ? ease((t - a.at) / (b.at - a.at)) : 1
  const mix = (p: readonly number[], q: readonly number[]): [number, number, number] => [p[0]! + (q[0]! - p[0]!) * s, p[1]! + (q[1]! - p[1]!) * s, p[2]! + (q[2]! - p[2]!) * s]
  return { offset: mix(a.offset, b.offset), turn: mix(a.turn, b.turn) }
}

/** `sampleToolMotion` written into `out` (its `offset` and `turn`, kept by the caller), for the frame loop that may not allocate. */
export function sampleToolMotionInto(motion: ToolMotion, at: number, out: { offset: [number, number, number]; turn: [number, number, number] }): void {
  const keys = motion.keys
  const t = Math.min(1, Math.max(0, at))
  let k = 0
  while (k + 1 < keys.length - 1 && keys[k + 1]!.at <= t) k++
  const a = keys[k]!, b = keys[Math.min(k + 1, keys.length - 1)]!
  const s = b.at > a.at ? ease((t - a.at) / (b.at - a.at)) : 1
  for (let i = 0; i < 3; i++) {
    out.offset[i] = a.offset[i]! + (b.offset[i]! - a.offset[i]!) * s
    out.turn[i] = a.turn[i]! + (b.turn[i]! - a.turn[i]!) * s
  }
}

/**
 * The turn about a tool's own length (radians, about the placement's z: the tool lies down -z with its edge toward +x) that has its edge (`bladeEdge`) lead the blow: facing the way the
 * head goes through the motion's fastest stretch between two keys (the strike), summed step by step in the tool's frame of each step, square to the length. `toHead`: from the point the motion turns about (the
 * grip, or where the hold hangs from) to the middle of the head, at the hold, in the placement's frame. 0 when no stretch moves the head across its length (a thrust leads with the point).
 */
export function edgeLeadRoll(THREE: typeof THREE_NS, motion: ToolMotion, toHead: THREE_NS.Vector3): number {
  const keys = motion.keys
  const euler = new THREE.Euler()
  const turn = new THREE.Quaternion()
  const head = (at: number, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    const key = sampleToolMotion(motion, at)
    return out.copy(toHead).applyEuler(euler.set(key.turn[0], key.turn[1], key.turn[2])).add(new THREE.Vector3(key.offset[0], key.offset[1], key.offset[2]))
  }
  let fastest = -1
  let from = 0
  let to = 0
  for (let k = 1; k < keys.length; k++) {
    const a = keys[k - 1]!, b = keys[k]!
    const speed = head(b.at, new THREE.Vector3()).sub(head(a.at, new THREE.Vector3())).length() / Math.max(1e-6, b.at - a.at)
    if (speed > fastest) [fastest, from, to] = [speed, a.at, b.at]
  }
  if (fastest <= 0) return 0
  // step by step through that stretch, the way the head goes in the tool's own frame as it is turned then: the tool turns as it cuts, and the edge faces the sum
  const sum = new THREE.Vector3()
  const before = head(from, new THREE.Vector3())
  const after = new THREE.Vector3()
  for (let step = 1; step <= EDGE_STEPS; step++) {
    const at = from + ((to - from) * step) / EDGE_STEPS
    head(at, after)
    const middle = sampleToolMotion(motion, at - (to - from) / (2 * EDGE_STEPS)).turn
    sum.add(before.sub(after).negate().applyQuaternion(turn.setFromEuler(euler.set(middle[0], middle[1], middle[2])).invert()))
    before.copy(after)
  }
  if (Math.hypot(sum.x, sum.y) < 0.3 * sum.length()) return 0
  return Math.atan2(sum.y, sum.x)
}
