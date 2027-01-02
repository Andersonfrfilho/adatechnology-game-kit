import { skeleton as pure } from '@adatechnology/game-characters'

const DEGREES = 180 / Math.PI
/** How the bend of the trunk is shared by the loin and the chest, and how much of it the neck gives back for the eyes to stay ahead. */
const LOIN = 0.6
const NECK = 0.8

/** The most each part of the trunk turns, degrees (`rangeOf` of the skeleton holds it too). */
const TURN_CHEST = 0.7

/** The trunk bent forward by `lean` radians over the standing hips (back when negative), and turned by `turn` (its left side ahead) and bent to its left by `aside`, for what the body puts its weight into; `posed` follows. For the frame, before the arms. */
export const createLeanInto = (skeleton: pure.Skeleton): ((pose: Float64Array, posed: pure.PosedSkeleton, lean: number, turn?: number, aside?: number) => void) => {
  const [loin = 0, chest = 0, neck = 0] = ['lumbar', 'thoracic', 'neck'].map((joint) => pure.poseSlot(skeleton, joint, 'flexion'))
  const [loinTurn = 0, chestTurn = 0, neckTurn = 0] = ['lumbar', 'thoracic', 'neck'].map((joint) => pure.poseSlot(skeleton, joint, 'twist'))
  const [loinAside = 0, chestAside = 0, neckAside = 0] = ['lumbar', 'thoracic', 'neck'].map((joint) => pure.poseSlot(skeleton, joint, 'lateralFlexion'))
  return (pose, posed, lean, turn = 0, aside = 0) => {
    if (lean === 0 && turn === 0 && aside === 0) return
    // the root stays at the height the standing pose used
    pose[1] = posed.angles[1]!
    pose[loin] = pose[loin]! + lean * DEGREES * LOIN
    pose[chest] = pose[chest]! + lean * DEGREES * (1 - LOIN)
    pose[neck] = pose[neck]! - lean * DEGREES * NECK
    if (aside !== 0) {
      pose[loinAside] = pose[loinAside]! + (aside * DEGREES) / 2
      pose[chestAside] = pose[chestAside]! + (aside * DEGREES) / 2
      pose[neckAside] = pose[neckAside]! - aside * DEGREES * NECK
    }
    if (turn !== 0) {
      pose[loinTurn] = pose[loinTurn]! + turn * DEGREES * (1 - TURN_CHEST)
      pose[chestTurn] = pose[chestTurn]! + turn * DEGREES * TURN_CHEST
      pose[neckTurn] = pose[neckTurn]! - turn * DEGREES
    }
    pure.poseSkeleton(skeleton, pose, posed, false)
  }
}
