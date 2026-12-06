/**
 * How a hand closes on a thing it picks up (decision of the owner, 2026-11-25: the hand on the thing's real grip, the fingers closed around it, the thing in the palm, aligned with
 * the hand in both views). Engine-agnostic: the thing is its box (`size`, metres, in its own frame), the hand frame is the one of `HandTargets`: +x along the fingers, +y the back
 * of the hand, the thumb at -z for a right hand and +z for a left one. The thing's longest side runs through the fist along the thumb (a bottle stands up in a hand held thumb up),
 * its thinnest side across the palm (the palm lies on its broad face), and its middle sits a palm's thickness plus half that side under the middle of the palm.
 */
import { HAND_FIST, HAND_PALM } from '@adatechnology/game-contracts'

import type { BodyHand } from './hands'
import { composePose, multiplyQuaternions, poseHolding, quaternionOfBasis } from './hand-math'
import type { Pose, Vec3Tuple } from './hand-math'

export const ITEM_GRIP = {
  /** Half the thickness of a palm (m): what lies between the middle of the palm and the thing. */
  palm: HAND_PALM.halfThickness,
  /** The closure of the fingers (0 open, 1 a fist) on a thing this thick (m) or thinner. */
  fistAt: 0.03,
  closed: 0.95,
  /** How much the closure opens per metre the thing is thicker than `fistAt`, and the most it opens to. */
  openPerMetre: 4,
  open: 0.35,
  /** The fingers before they close on it, as the hand comes to the thing. */
  reaching: 0.15,
  /** How much of a thing's end the lips close over (m, about a lip's thickness): the end that goes into the mouth sticks out of the fist (`HAND_FIST.thumbSide`) by this much at least. */
  lips: 0.01,
} as const

export interface ItemGrip {
  /** The thing's middle and turn in the frame of the hand. */
  readonly local: Pose
  /** How closed the fingers are on it (`HandTargets.grip`). */
  readonly grip: number
  /** The hand holds it by a carry handle (a bucket's bail) and it hangs under the hand, upright: carried with the arm down at the side, not in front of the chest. */
  readonly hanging?: boolean
  /** The hand holds it by a bar (a pan's handle, a glass's stem) and carries it as it stands in the world, facing the way the body does: the hand turns to the grip, not the grip to the hand. */
  readonly carriedUpright?: boolean
}

const AXES: readonly Vec3Tuple[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

const cross = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const scaled = (v: Vec3Tuple, k: number): Vec3Tuple => [v[0] * k, v[1] * k, v[2] * k]

/** A bar of a thing a fist closes on: where its middle is in the thing's own frame (metres from the thing's middle) and the way it runs there (a unit vector, the thing's own axes). */
export type GripBar = { readonly center: readonly number[]; readonly direction: readonly number[] }

const dot = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: readonly number[]): Vec3Tuple => {
  const length = Math.hypot(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0) || 1
  return [(v[0] ?? 0) / length, (v[1] ?? 0) / length, (v[2] ?? 0) / length]
}

/**
 * The grip of a fist on a bar of a thing: the bar lies through the hollow of the closed fingers (`HAND_FIST`) across the hand (along z, so the fingers curl round it), and the rest of
 * the thing is held out from it on the side it lies (toward the thumb, whichever the hand). With `hangs` (a bail) the thing's up goes along the way back up the fingers, so the fist carried
 * with the fingers down has it hang upright under it; otherwise (a pan's handle, a glass's stem) its up goes up the thumb when the bar runs along it, and out of the back of the hand otherwise.
 */
const gripOnBar = (bar: GripBar, hand: BodyHand, hangs: boolean): ItemGrip => {
  const thumb: Vec3Tuple = hand === 'R' ? [0, 0, -1] : [0, 0, 1]
  const center: Vec3Tuple = [bar.center[0] ?? 0, bar.center[1] ?? 0, bar.center[2] ?? 0]
  const runs = unit(bar.direction)
  // the bar's end that lies toward the rest of the thing goes toward the thumb
  const side = dot(runs, scaled(center, -1)) >= 0 ? 1 : -1
  const along = scaled(runs, side)
  const alongInHand = scaled(thumb, 1)
  // the thing's up, taken off the bar's direction (a bar along y has no up of its own: the thing's x stands for it)
  const up: Vec3Tuple = Math.abs(dot(along, [0, 1, 0])) > 0.99 ? [1, 0, 0] : [0, 1, 0]
  const across = unit([up[0] - dot(up, along) * along[0], up[1] - dot(up, along) * along[1], up[2] - dot(up, along) * along[2]])
  const third = cross(along, across)
  // where the thing's up goes in the hand: back up the fingers for a hanging thing, up the thumb for a bar along y (the glass stands up), out of the back of the hand otherwise
  const upInHand: Vec3Tuple = hangs ? [-1, 0, 0] : Math.abs(dot(along, [0, 1, 0])) > 0.99 ? [1, 0, 0] : [0, 1, 0]
  const thirdInHand = cross(alongInHand, upInHand)
  const image = (axis: Vec3Tuple): Vec3Tuple => {
    const a = dot(along, axis)
    const b = dot(across, axis)
    const c = dot(third, axis)
    return [alongInHand[0] * a + upInHand[0] * b + thirdInHand[0] * c, alongInHand[1] * a + upInHand[1] * b + thirdInHand[1] * c, alongInHand[2] * a + upInHand[2] * b + thirdInHand[2] * c]
  }
  const quaternion = quaternionOfBasis(image([1, 0, 0]), image([0, 1, 0]), image([0, 0, 1]))
  const centerInHand = composePose({ position: [0, 0, 0], quaternion }, { position: center, quaternion: [0, 0, 0, 1] }).position
  const local: Pose = { position: [HAND_FIST.along - centerInHand[0], -HAND_FIST.depth - centerInHand[1], -centerInHand[2]], quaternion }
  return { local, grip: ITEM_GRIP.closed, ...(hangs ? { hanging: true } : { carriedUpright: true }) }
}

/**
 * The grip of a hand on the carry handle of a thing (a bucket's bail, a jerrycan's or a toolbox's handle), `handle` the middle of the handle in the thing's own frame (metres from its
 * middle) and `direction` the way the bail runs (default the thing's x): the bail lies in the hollow of the closed fingers, across the hand, and the thing hangs from it upright.
 */
export function gripOnHandle(handle: readonly number[], hand: BodyHand, direction: readonly number[] = [1, 0, 0]): ItemGrip {
  return gripOnBar({ center: handle, direction }, hand, true)
}

/** How a thing is held besides its size: by its carry handle, or upright (a thing that stands on its base: a cup, a bottle, a jar, `standsUpright` of game-items). */
export type ItemGripOptions = {
  /** The middle of its carry handle in its own frame (`gripOnHandle`). */
  readonly handle?: readonly number[] | null
  /** The way the carry handle runs, a unit vector in the thing's own axes (default x, as a bucket's bail). */
  readonly handleDirection?: readonly number[]
  /** A bar the fist holds it by without it hanging (a pan's handle, a glass's stem): the rest of the thing is held out from it. */
  readonly part?: GripBar | null
  /** It stands on its base: its own +y goes along the thumb (up in the hand), whatever its proportions; the thinner of its other sides goes across the palm. */
  readonly upright?: boolean
  /** It goes into the mouth (a bite, a sip, game-items `entersTheMouth`): its end on the thumb's side must stand out of the fist for the lips, so a short thing is held toward its base. */
  readonly intoTheMouth?: boolean
}

/** The order the thing's sides take in the hand: along the thumb, along the fingers, across the palm. */
const sidesInHand = (size: readonly number[], upright: boolean): [number, number, number] => {
  const sides = [0, 1, 2].map((axis) => ({ axis, length: Math.max(0, size[axis] ?? 0) }))
  if (upright) {
    // its +y up the thumb; of x and z the thinner across the palm (a mug's handle out of the hand, a flat bottle's broad side in the palm)
    const [wide, narrow] = [sides[0]!, sides[2]!].sort((a, b) => b.length - a.length) as [(typeof sides)[0], (typeof sides)[0]]
    return [1, wide.axis, narrow.axis]
  }
  const [long, mid, thin] = sides.sort((a, b) => b.length - a.length) as [(typeof sides)[0], (typeof sides)[0], (typeof sides)[0]]
  return [long.axis, mid.axis, thin.axis]
}

/**
 * The grip of a hand on a thing of box `size` (its own frame, metres): by its carry handle when it has one (`gripOnHandle`), upright when it stands on its base, otherwise by
 * its longest side along the thumb. `options` may still be the handle alone (the older form).
 */
export function gripOfItem(size: readonly number[], hand: BodyHand, options?: ItemGripOptions | readonly number[] | null): ItemGrip {
  const given: ItemGripOptions = !options ? {} : isHandle(options) ? { handle: options } : options
  if (given.handle) return gripOnHandle(given.handle, hand, given.handleDirection ?? [1, 0, 0])
  if (given.part) return gripOnBar(given.part, hand, false)
  const [longAxis, midAxis, thinAxis] = sidesInHand(size, given.upright === true)
  const long = { axis: longAxis, length: Math.max(0, size[longAxis] ?? 0) }
  const mid = { axis: midAxis, length: Math.max(0, size[midAxis] ?? 0) }
  const thin = { axis: thinAxis, length: Math.max(0, size[thinAxis] ?? 0) }
  const thumb: Vec3Tuple = hand === 'R' ? [0, 0, -1] : [0, 0, 1]
  // where each of the thing's own axes goes in the hand: the long one along the thumb, the thin one across the palm, the last one keeps the frame right-handed
  const columns: Vec3Tuple[] = [AXES[0] as Vec3Tuple, AXES[1] as Vec3Tuple, AXES[2] as Vec3Tuple]
  columns[long.axis] = thumb
  columns[thin.axis] = [0, 1, 0]
  const next = (axis: number): number => (axis + 1) % 3
  // x × y = z for the thing's frame: the column after `mid` crossed with the one after that names it
  const before = columns[next(next(mid.axis))] as Vec3Tuple
  const after = columns[next(mid.axis)] as Vec3Tuple
  columns[mid.axis] = cross(after, before)
  const quaternion = quaternionOfBasis(columns[0] as Vec3Tuple, columns[1] as Vec3Tuple, columns[2] as Vec3Tuple)
  const depth = ITEM_GRIP.palm + thin.length / 2
  const across = (mid.length + thin.length) / 2
  const grip = Math.max(ITEM_GRIP.open, Math.min(ITEM_GRIP.closed, ITEM_GRIP.closed - ITEM_GRIP.openPerMetre * Math.max(0, across - ITEM_GRIP.fistAt)))
  // fingers that close on it wrap it ahead of the palm, in the hollow of the fist, where the wrist and the sleeve are not; a thing the hand only lies under keeps the palm's middle
  const wrapped = (grip - ITEM_GRIP.open) / (ITEM_GRIP.closed - ITEM_GRIP.open)
  // a thing for the mouth shorter than the fist and the lips held by its middle hides its end in the fist: the fist slides toward its base until the end stands clear
  const towardBase = given.intoTheMouth ? Math.max(0, HAND_FIST.thumbSide + ITEM_GRIP.lips - long.length / 2) : 0
  return { local: { position: [HAND_FIST.along * wrapped, -Math.max(depth, HAND_FIST.depth * wrapped), thumb[2] * towardBase], quaternion }, grip }
}

const isHandle = (options: ItemGripOptions | readonly number[]): options is readonly number[] => Array.isArray(options)

/** Where the thing is with the hand at `hand` holding it by `grip`. */
export function itemPoseInHand(hand: Pose, grip: ItemGrip): Pose {
  return composePose(hand, grip.local)
}

/** Where the hand goes to take the thing where it lies (`item`, its middle and turn) by `grip`. */
export function handPoseOnItem(item: Pose, grip: ItemGrip): Pose {
  return poseHolding(item, grip.local)
}

/** A turn of half a revolution about y: the mirror across the eye's middle plane followed by the swap of the left hand's thumb side (`HandPose`: the thumb at -z or +z). */
const HALF_TURN_ABOUT_Y = [0, 1, 0, 0] as const

/**
 * The thing's pose in a use played by the left hand. A use is written for the right hand (`handUseForSide` mirrors its keys), but a thing is not its own mirror image: held
 * by the left hand it lies in the hand another way round (`gripOfItem`), so the mirrored key turns the thing, and the hand with it, the wrong way (the fingers away from the
 * mouth). The hand of the left use is the right hand's mirror image across the middle plane of the eye (x = 0 of `mirrored`'s frame: x right, y up), and the thing goes where
 * the left hand's own grip holds it. `mirrored` is the thing's pose from the mirrored key; `rightGrip` and `leftGrip` are how each hand holds this thing.
 */
export function itemPoseForLeftUse(mirrored: Pose, rightGrip: ItemGrip, leftGrip: ItemGrip): Pose {
  const [x, y, z, w] = mirrored.quaternion
  // the key as the right hand has it: the mirror of the mirror
  const written: Pose = { position: [-mirrored.position[0], mirrored.position[1], mirrored.position[2]], quaternion: [x, -y, -z, w] }
  return itemPoseInHand(mirroredHand(handPoseOnItem(written, rightGrip)), leftGrip)
}

/** The left hand that is the image of a right hand (`right`, in a frame whose x = 0 is the eye's middle plane: x right, y up) across that plane. */
export function mirroredHand(right: Pose): Pose {
  const [hx, hy, hz, hw] = right.quaternion
  return { position: [-right.position[0], right.position[1], right.position[2]], quaternion: multiplyQuaternions([hx, -hy, -hz, hw], HALF_TURN_ABOUT_Y) }
}
