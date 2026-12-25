import { skeleton as pure } from '@adatechnology/game-characters'

const DEGREES = 180 / Math.PI
/** How the bend of the trunk is shared by the loin and the chest, and how much of it the neck gives back for the eyes to stay ahead. */
const LOIN = 0.6
const NECK = 0.8

/** The trunk bent forward by `lean` radians over the standing hips, for what the body puts its weight into; `posed` follows. For the frame, before the arms. */
export const createLeanInto = (skeleton: pure.Skeleton): ((pose: Float64Array, posed: pure.PosedSkeleton, lean: number) => void) => {
  const [loin = 0, chest = 0, neck = 0] = ['lumbar', 'thoracic', 'neck'].map((joint) => pure.poseSlot(skeleton, joint, 'flexion'))
  return (pose, posed, lean) => {
    if (lean <= 0) return
    // the root stays at the height the standing pose used
    pose[1] = posed.angles[1]!
    pose[loin] = pose[loin]! + lean * DEGREES * LOIN
    pose[chest] = pose[chest]! + lean * DEGREES * (1 - LOIN)
    pose[neck] = pose[neck]! - lean * DEGREES * NECK
    pure.poseSkeleton(skeleton, pose, posed, false)
  }
}
