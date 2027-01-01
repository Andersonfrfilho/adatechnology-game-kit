import type { LungePoses } from './long-gun-lunge'

/**
 * The butt stroke of a long gun seen from its own eyes: the feet and the hips stay where they are, the trunk and the arms do it. The butt is drawn low by the working side with the muzzle up before the other
 * shoulder, and comes up into the middle of the view with the muzzle back over that shoulder, by the side of the head: at the height of the face, of the chest and of the belly. Found by search on the drawn
 * bodies of a man and of a woman, with a stock and with a pistol grip: both wrists inside their ranges (past the end of one the hand came 10 to 18 cm off the grip), the gun clear of the eye, the neck and the arms.
 */
export const VIEW_BLOW_POSES: LungePoses = {
  drawn: { across: -0.073, up: 0.035, ahead: -0.035, yaw: 0.833, pitch: 1.289, roll: 2.047 },
  high: { across: -0.22, up: 0.144, ahead: -0.055, yaw: 2.673, pitch: 0.106, roll: 3.954 },
  level: { across: -0.154, up: -0.047, ahead: -0.273, yaw: 2.862, pitch: 0.908, roll: 3.936 },
  low: { across: -0.105, up: 0.136, ahead: -0.261, yaw: 2.336, pitch: 1.21, roll: 3.571 },
}
/** How high from the pocket the butt lands for each, metres. */
export const VIEW_BLOW_HEIGHTS = { high: 0.28, level: -0.08, low: -0.33 } as const
/** The butt's way off the shoulder before the gun turns, for this blow (`LONG_GUN_CLEAR` is the other gestures'). */
export const VIEW_BLOW_CLEAR = { across: -0.069, up: 0.096, ahead: 0.167, yaw: 0.184, pitch: 0.709, roll: 0.348, straight: 0.95, hold: 0.076 } as const
/**
 * The trunk, radians: turned back as the butt is drawn, round and ahead with the blow. `rolls`: how far the support hand goes round the forend with it (`LUNGE.rolls` is the other blow's). `ahead`: with nobody
 * there, the butt lands on the line of the eye, this far down it, metres.
 */
export const VIEW_BLOW = { trunk: { lean: 0.18, back: 0.049, round: 0.699 }, rolls: 1.4, ahead: 0.435 } as const
