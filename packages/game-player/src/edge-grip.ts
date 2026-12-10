/**
 * A thing held up in both hands by its two side edges (game-items `HandUseDef.body: 'two_hands'` with nothing worked between the palms: a letter, a flyer, a map or a book read;
 * checklist §10.4 and §9.2.9). Each hand takes the end of the thing's x on its own side (the right hand the +x end, as the thing is read), the palm behind it, the fingers
 * pointing in behind it and the edge in the web of the thumb, so the thumb closes over the front at the edge and the face stays clear. The face is the thing's thinner of y and z,
 * its + side toward the eye (a sheet lying flat has its print on +y). The two hands are each other's mirror image across the thing's middle plane square to its x.
 */
import { HAND_PALM } from '@adatechnology/game-contracts'

import type { BodyHand } from './hands'
import { composePose, conjugateQuaternion, quaternionOfBasis, rotateVector } from './hand-math'
import type { Pose, Vec3Tuple } from './hand-math'
import { ITEM_GRIP, mirroredHand } from './item-grip'
import type { ItemGrip } from './item-grip'

export const EDGE_GRIP = {
  /** How far the middle of the palm stands out past the edge it holds (m): the edge lies in the web of the thumb, the fingers behind the thing and the thumb free to close over its front (at 2 to 3.5 cm the body's thumb, closing, stopped on the back of a sheet). */
  out: 0.05,
  /** How closed the fingers are behind the thing (`HandTargets.grip`): loosely curled, as a hand that holds on (`ITEM_GRIP.open`). */
  grip: ITEM_GRIP.open,
} as const

const cross = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** The grip of `hand` on the edge of a thing of box `size` (its own frame, metres) on that hand's side. */
export function edgeGripOf(size: readonly number[], hand: BodyHand): ItemGrip {
  const side = hand === 'R' ? 1 : -1
  const faceAxis = (size[2] ?? 0) < (size[1] ?? 0) ? 2 : 1
  const face: Vec3Tuple = faceAxis === 1 ? [0, 1, 0] : [0, 0, 1]
  // the hand in the thing's frame: the fingers in toward its middle, the back of the hand away from the face, the palm on the back of the thing
  const fingers: Vec3Tuple = [-side, 0, 0]
  const back: Vec3Tuple = [-face[0], -face[1], -face[2]]
  const turn = quaternionOfBasis(fingers, back, cross(fingers, back))
  const behind = HAND_PALM.halfThickness + (size[faceAxis] ?? 0) / 2
  const palm: Vec3Tuple = [side * ((size[0] ?? 0) / 2 + EDGE_GRIP.out), -face[1] * behind, -face[2] * behind]
  // the thing in the hand's frame is the inverse of the hand in the thing's
  const inverse = conjugateQuaternion(turn)
  const at = rotateVector(inverse, palm)
  return { local: { position: [-at[0], -at[1], -at[2]], quaternion: inverse }, grip: EDGE_GRIP.grip }
}

/** The other hand of a thing held by its two edges (`edgeGripOf`): the mirror image of the hand that holds it (`holding`) across the thing's middle plane square to its x (`item`, its middle and turn). Any frame. */
export function edgeHand(holding: Pose, item: Pose): Pose {
  const inverse = conjugateQuaternion(item.quaternion)
  const from: Vec3Tuple = [holding.position[0] - item.position[0], holding.position[1] - item.position[1], holding.position[2] - item.position[2]]
  const local: Pose = { position: rotateVector(inverse, from), quaternion: composePose({ position: [0, 0, 0], quaternion: inverse }, holding).quaternion }
  return composePose(item, mirroredHand(local))
}
