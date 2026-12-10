/**
 * A use that puts a held thing into the mouth (a bite, a sip, a pill). Its end that goes in is the end that sticks out of the fist on the thumb's side: `gripOfItem` lays the
 * thing's longest side (or its up, when it stands on its base) along the thumb with the fist round its middle, so that end is the top of a bottle, the far end of a root or a bar,
 * the point of a wedge as the hand offers it; it is the same rule for every thing.
 *
 * The use's keys name where that end goes and how the hand is turned, never where the thing's middle goes nor how the thing itself is turned: anchored by the middle and turned by
 * the thing's own axes, a long thing put the fist or its other end at the lips, a short one never reached them, and the hand came from the side, from the front or from below
 * depending on which of the thing's sides is the longest.
 */
import type { BodyHand } from './hands'
import { composePose, conjugateQuaternion, multiplyQuaternions, quaternionOfBasis, rotateVector } from './hand-math'
import type { Pose, Vec3Tuple } from './hand-math'
import { handPoseOnItem, itemPoseInHand, mirroredHand } from './item-grip'
import type { ItemGrip } from './item-grip'

const THUMB: Readonly<Record<BodyHand, Vec3Tuple>> = { R: [0, 0, -1], L: [0, 0, 1] }

/**
 * The right hand that brings a thing to the mouth, at a key with no turn, in the eye's frame (x right, y up, z back toward the eye): the thumb's end goes to the mouth from
 * below, ahead and the hand's own side, so the fist stays under the thing and off the lips; the back of the hand faces out to that side, the fingers wrap the thing from the
 * other side, toward the middle of the body (the forearm comes up from the hand's side, as a right arm does). A drink's tilt turns this hand about x until the end points down
 * into the mouth.
 */
export const MOUTH_HAND = { thumb: [-0.25, 0.45, 0.86], back: [0.8, 0, -0.6] } as const

const unit = (v: readonly number[]): [number, number, number] => {
  const length = Math.hypot(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0) || 1
  return [(v[0] ?? 0) / length, (v[1] ?? 0) / length, (v[2] ?? 0) / length]
}
const MOUTH_HAND_TURN = ((): [number, number, number, number] => {
  const thumb = unit(MOUTH_HAND.thumb)
  const along = MOUTH_HAND.back[0] * thumb[0] + MOUTH_HAND.back[1] * thumb[1] + MOUTH_HAND.back[2] * thumb[2]
  const back = unit([MOUTH_HAND.back[0] - along * thumb[0], MOUTH_HAND.back[1] - along * thumb[1], MOUTH_HAND.back[2] - along * thumb[2]])
  // the hand's frame (`HandPose`): x along the fingers, y the back, z away from the thumb (a right hand's thumb is at -z)
  const z: [number, number, number] = [-thumb[0], -thumb[1], -thumb[2]]
  const x: [number, number, number] = [back[1] * z[2] - back[2] * z[1], back[2] * z[0] - back[0] * z[2], back[0] * z[1] - back[1] * z[0]]
  return quaternionOfBasis(x, back, z)
})()

/**
 * The tips of a drawn thing, in its own frame from its middle (metres), one per way along its own axes in the order +x, -x, +y, -y, +z, -z: the middle of what is drawn at that
 * far side (a box's face, a bottle's cap, a wedge's thin edge). The host measures them on the model; without them the box's faces stand for them.
 */
export type UseTips = ReadonlyArray<readonly [number, number, number]>

/** Where that end is in the thing's own frame, from its middle (metres): its tip (`tips`) on the side the thumb points through, or the middle of that face of its box (`size`). */
export function useEndOf(grip: ItemGrip, size: readonly number[], hand: BodyHand, tips?: UseTips): [number, number, number] {
  // the thumb's way, seen from the thing: one of its own axes, either way round
  const way = rotateVector(conjugateQuaternion(grip.local.quaternion), THUMB[hand])
  const axis = [0, 1, 2].reduce((best, next) => (Math.abs(way[next]!) > Math.abs(way[best]!) ? next : best), 0)
  const tip = tips?.[axis * 2 + (way[axis]! > 0 ? 0 : 1)]
  if (tip) return [tip[0], tip[1], tip[2]]
  const end: [number, number, number] = [0, 0, 0]
  end[axis] = (Math.sign(way[axis]!) * Math.max(0, size[axis] ?? 0)) / 2
  return end
}

/** The same grip told by that end: its pose in the hand is the end's. */
export function gripAtUseEnd(grip: ItemGrip, size: readonly number[], hand: BodyHand, tips?: UseTips): ItemGrip {
  return { ...grip, local: composePose(grip.local, { position: useEndOf(grip, size, hand, tips), quaternion: [0, 0, 0, 1] }) }
}

export type IntoTheMouthParams = {
  /** The key as the hand plays it, in the eye's frame: where the end goes, and the turn of the hand from `MOUTH_HAND` (a left hand's key is the mirror image, game-items `handUseForSide`). */
  readonly played: Pose
  readonly hand: BodyHand
  /** How each hand holds this thing (`gripOfItem`). */
  readonly grips: { readonly R: ItemGrip; readonly L: ItemGrip }
  /** The thing's box as it is now (metres; a bitten food is smaller). */
  readonly size: readonly number[]
  /** Its tips as drawn now (`UseTips`), when the host measured them. */
  readonly tips?: UseTips
}

/**
 * The thing's pose (its middle and turn, in the eye's frame) at a key of a use that puts it into the mouth: the right hand turned as `MOUTH_HAND` and then by the key, placed so
 * the end lands where the key says; a left hand is that right hand's mirror image and holds the thing by its own grip (the thing is not its own mirror image).
 */
export function itemPoseIntoMouth({ played, hand, grips, size, tips }: IntoTheMouthParams): Pose {
  const [x, y, z, w] = played.quaternion
  const written: Pose = hand === 'L' ? { position: [-played.position[0], played.position[1], played.position[2]], quaternion: [x, -y, -z, w] } : played
  const atEnd = gripAtUseEnd(grips.R, size, 'R', tips)
  const handTurn = multiplyQuaternions(written.quaternion, MOUTH_HAND_TURN)
  const right = handPoseOnItem({ position: written.position, quaternion: multiplyQuaternions(handTurn, atEnd.local.quaternion) }, atEnd)
  const item = itemPoseInHand(hand === 'L' ? mirroredHand(right) : right, grips[hand])
  // the left hand's thumb end is the thing's own end on that side, not the mirror of the right one's (a bag knotted at one end, a cup with a lip): the hand and the thing
  // move together until it is at the key
  const end = composePose(item, { position: useEndOf(grips[hand], size, hand, tips), quaternion: [0, 0, 0, 1] }).position
  return { position: [item.position[0] + played.position[0] - end[0], item.position[1] + played.position[1] - end[1], item.position[2] + played.position[2] - end[2]], quaternion: item.quaternion }
}

/**
 * How far the eyes look down (radians) at a thing being put into the mouth, by how far its end still is from the mouth (metres): none when it is a forearm away, `MOUTH_NOD.most`
 * at the lips. The mouth is under and a little behind the eyes, so a view that kept the look would see nothing of the bite; a person looks down at the food as it comes up.
 * A first-person view turns by it (the look itself is kept); a body seen from outside does not need it.
 */
export const MOUTH_NOD = { most: 0.6, from: 0.3 } as const
export function mouthNod(endToMouth: number): number {
  const near = 1 - Math.max(0, Math.min(1, endToMouth / MOUTH_NOD.from))
  return MOUTH_NOD.most * near * near * (3 - 2 * near)
}
