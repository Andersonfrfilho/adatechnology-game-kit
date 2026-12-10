/**
 * A use that works a held thing between both palms (game-items `HandUseDef.between: 'palms'`; with `'body'` the keys turn the hand that holds it the same way, `forearmUnder`): soap rubbed into the hands, a dish held in one hand and scrubbed by the
 * other. Its keys name how the pair of hands is turned, from palms together before the chest, never how the thing itself is turned: turned by the thing's own axes, the hand
 * that holds it came out of each thing's grip another way round (the fingers toward the face and the palm out for a bar of soap), and the other hand, given the same turn,
 * lay beside it with its palm the same way instead of facing it.
 */
import type { BodyHand } from './hands'
import { handPoseOnItem, itemPoseInHand, mirroredHand } from './item-grip'
import type { ItemGrip } from './item-grip'
import { multiplyQuaternions, quaternionOfBasis, rotateVector } from './hand-math'
import type { Pose, QuatTuple, Vec3Tuple } from './hand-math'

/**
 * The right hand of palms put together before the chest, in the eye's frame (x right, y up, z back toward the eye), at a key with no turn: the fingers ahead, the back of
 * the hand out to the right, the thumb up. The left hand is its mirror image across the eye's middle plane, palm to palm with it.
 */
export const PALMS_HAND = { fingers: [0, 0, -1], back: [1, 0, 0] } as const

// the hand's frame (`HandPose`): x along the fingers, y the back, z = x × y (a right hand's thumb at -z)
const PALMS_HAND_TURN = quaternionOfBasis(PALMS_HAND.fingers, PALMS_HAND.back, [
  PALMS_HAND.fingers[1] * PALMS_HAND.back[2] - PALMS_HAND.fingers[2] * PALMS_HAND.back[1],
  PALMS_HAND.fingers[2] * PALMS_HAND.back[0] - PALMS_HAND.fingers[0] * PALMS_HAND.back[2],
  PALMS_HAND.fingers[0] * PALMS_HAND.back[1] - PALMS_HAND.fingers[1] * PALMS_HAND.back[0],
])

/** The turn of the right hand at a key of a use between the palms whose turn (in the eye's frame) is `turn`: `PALMS_HAND`, then turned by the key. */
export const palmsHandTurn = (turn: QuatTuple): QuatTuple => multiplyQuaternions(turn, PALMS_HAND_TURN)

export type BetweenPalmsParams = {
  /** The key as the hand plays it, in the eye's frame: where the thing's middle goes, and the turn of the hands from `PALMS_HAND` (a left hand's key is the mirror image, game-items `handUseForSide`). */
  readonly played: Pose
  readonly hand: BodyHand
  /** How each hand holds this thing (`gripOfItem`). */
  readonly grips: { readonly R: ItemGrip; readonly L: ItemGrip }
}

/**
 * The thing's pose (its middle and turn, in the eye's frame) at a key of a use between the palms: the right hand turned as `PALMS_HAND` and then by the key, holding the thing by
 * its grip with the thing's middle where the key says; a left hand is that right hand's mirror image and holds it by its own grip.
 */
export function itemPoseBetweenPalms({ played, hand, grips }: BetweenPalmsParams): Pose {
  const [x, y, z, w] = played.quaternion
  const written: Pose = hand === 'L' ? { position: [-played.position[0], played.position[1], played.position[2]], quaternion: [x, -y, -z, w] } : played
  const handTurn = palmsHandTurn(written.quaternion)
  const right = handPoseOnItem({ position: written.position, quaternion: multiplyQuaternions(handTurn, grips.R.local.quaternion) }, grips.R)
  const item = itemPoseInHand(hand === 'L' ? mirroredHand(right) : right, grips[hand])
  return { position: [played.position[0], played.position[1], played.position[2]], quaternion: item.quaternion }
}

/** Half a turn about the hand's own x (the fingers): the back of the hand to the other side, the thumb with it. */
const HALF_TURN_ABOUT_X = [1, 0, 0, 0] as const

/**
 * The other hand of a use between the palms: the mirror image of the hand that holds the thing (`holding`) across the plane through the thing's middle (`middle`) square to
 * that hand's palm, so the two palms face each other with the thing between them, the fingers the same way and both thumbs on the same side. Any frame (world or the eye's).
 */
export function facingHand(holding: Pose, middle: Vec3Tuple): Pose {
  const back = rotateVector(holding.quaternion, [0, 1, 0])
  const off = (holding.position[0] - middle[0]) * back[0] + (holding.position[1] - middle[1]) * back[1] + (holding.position[2] - middle[2]) * back[2]
  return {
    position: [holding.position[0] - 2 * off * back[0], holding.position[1] - 2 * off * back[1], holding.position[2] - 2 * off * back[2]],
    quaternion: multiplyQuaternions(holding.quaternion, HALF_TURN_ABOUT_X),
  }
}
