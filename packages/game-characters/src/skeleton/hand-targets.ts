import { createArmIk } from './arm-ik'
import type { ArmIk } from './arm-ik'
import type { Side } from './joints'
import { createPosedSkeleton, faceLandmarksOf, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/** The body landmarks a hand is placed on: the chin (gnathion) and the nose (subnasale) on the head, the sternal notch (suprasternale) on the thoracic spine. */
export type HandLandmark = 'chin' | 'nose' | 'sternum'

/**
 * Where a key puts a wrist, on the body instead of in joint angles: from the landmark, in the chest's frame, `across` shares of the shoulder breadth (biacromial) toward the hand's
 * own side, `forward` and `up` shares of the stature. The same target lands the fist at the chin of a man, a woman and a child (their arms' angles are solved per body), where
 * the same angles put a child's fist at its eyes (its head is larger for its arm).
 */
export type HandTarget = { readonly at: HandLandmark; readonly across: number; readonly forward: number; readonly up: number }
export type HandTargets = Readonly<Partial<Record<Side, HandTarget>>>

const SIDES: readonly Side[] = ['L', 'R']
/** A wrist nearer its target than this (metres) is left as the angles put it: the reference body the keys were made on solves to itself. */
const CLOSE_ENOUGH = 0.001

const rotateInto = (posed: PosedSkeleton, joint: number, x: number, y: number, z: number, out: Float64Array, at = 0): void => {
  const q = posed.orientation
  const [qx, qy, qz, qw] = [q[joint * 4]!, q[joint * 4 + 1]!, q[joint * 4 + 2]!, q[joint * 4 + 3]!]
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[at] = x + qw * tx + qy * tz - qz * ty
  out[at + 1] = y + qw * ty + qz * tx - qx * tz
  out[at + 2] = z + qw * tz + qx * ty - qy * tx
}

/** The places and frame a hand target is read in, on one posed body: the landmark's position and the chest's across, forward and up axes. */
const createFrame = (skeleton: Skeleton) => {
  const face = faceLandmarksOf(skeleton.measures)
  const head = skeleton.index.get('head')!
  const thoracic = skeleton.index.get('thoracic')!
  const sternumAbove = skeleton.measures.suprasternaleHeight - skeleton.reference[thoracic * 3 + 1]!
  const landmark = new Float64Array(3)
  const axes = new Float64Array(9)
  const read = (posed: PosedSkeleton, at: HandLandmark): void => {
    const [joint, y, z] = at === 'sternum' ? [thoracic, sternumAbove, 0] : at === 'chin' ? [head, face.gnathion[0], face.gnathion[1]] : [head, face.subnasale[0], face.subnasale[1]]
    rotateInto(posed, joint, 0, y, z, landmark)
    for (let k = 0; k < 3; k++) landmark[k] = landmark[k]! + posed.position[joint * 3 + k]!
    rotateInto(posed, thoracic, 1, 0, 0, axes, 0)
    rotateInto(posed, thoracic, 0, 0, 1, axes, 3)
    rotateInto(posed, thoracic, 0, 1, 0, axes, 6)
  }
  return { landmark, axes, read }
}

/** Where `target` puts the wrist of `side` on the posed body, into `out` (3 numbers). */
export const handTargetPosition = (skeleton: Skeleton, posed: PosedSkeleton, side: Side, target: HandTarget, out: Float64Array): void => {
  const frame = createFrame(skeleton)
  frame.read(posed, target.at)
  const { stature, biacromial } = skeleton.measures
  const across = (side === 'L' ? 1 : -1) * target.across * biacromial
  for (let k = 0; k < 3; k++) out[k] = frame.landmark[k]! + across * frame.axes[k]! + target.forward * stature * frame.axes[3 + k]! + target.up * stature * frame.axes[6 + k]!
}

/** The target that names where the wrist of `side` stands on the posed body, from `at`: the inverse of `handTargetPosition` (the generator writes the keys' targets with it). */
export const handTargetOf = (skeleton: Skeleton, posed: PosedSkeleton, side: Side, at: HandLandmark): HandTarget => {
  const frame = createFrame(skeleton)
  frame.read(posed, at)
  const wrist = skeleton.index.get(`wrist${side}`)!
  const d = [0, 1, 2].map((k) => posed.position[wrist * 3 + k]! - frame.landmark[k]!)
  const dot = (o: number): number => d[0]! * frame.axes[o]! + d[1]! * frame.axes[o + 1]! + d[2]! * frame.axes[o + 2]!
  const { stature, biacromial } = skeleton.measures
  return { at, across: (side === 'L' ? 1 : -1) * (dot(0) / biacromial), forward: dot(3) / stature, up: dot(6) / stature }
}

export type HandReach = {
  /**
   * Solves the arms of `pose` (a full pose of the body, its root included) so each wrist with a target reaches it, the shoulder and the elbow moving; the forearm's turn and the
   * wrist's bend stay the key's (a shove's palm on the chest keeps its sourced extension; where the wrist is does not depend on them). Written into `pose`. A target past the
   * arm's reach leaves it straight toward it.
   */
  reach(pose: Float64Array, hands: HandTargets): void
}

/**
 * The hands of a body placed on their targets: the arm's own IK (`createArmIk`) toward the target read on this body's landmarks and lengths. Made once per body; a sequence is
 * compiled with it (`compileSequence`), so playing allocates nothing.
 */
export const createHandReach = (skeleton: Skeleton): HandReach => {
  const posed = createPosedSkeleton(skeleton)
  const frame = createFrame(skeleton)
  const target = new Float64Array(3)
  const quaternion = new Float64Array(4)
  const arms: Record<Side, ArmIk> = { L: createArmIk(skeleton, 'L'), R: createArmIk(skeleton, 'R') }
  const hand: Record<Side, Int32Array> = {
    L: Int32Array.of(poseSlot(skeleton, 'forearmL', 'pronation'), poseSlot(skeleton, 'wristL', 'flexion'), poseSlot(skeleton, 'wristL', 'radialDeviation')),
    R: Int32Array.of(poseSlot(skeleton, 'forearmR', 'pronation'), poseSlot(skeleton, 'wristR', 'flexion'), poseSlot(skeleton, 'wristR', 'radialDeviation')),
  }
  const kept = new Float64Array(3)
  const { stature, biacromial } = skeleton.measures
  return {
    reach(pose, hands) {
      for (const side of SIDES) {
        const placed = hands[side]
        if (!placed) continue
        poseSkeleton(skeleton, pose, posed, false)
        frame.read(posed, placed.at)
        const across = (side === 'L' ? 1 : -1) * placed.across * biacromial
        for (let k = 0; k < 3; k++) target[k] = frame.landmark[k]! + across * frame.axes[k]! + placed.forward * stature * frame.axes[3 + k]! + placed.up * stature * frame.axes[6 + k]!
        const wrist = skeleton.index.get(`wrist${side}`)!
        const miss = Math.hypot(posed.position[wrist * 3]! - target[0]!, posed.position[wrist * 3 + 1]! - target[1]!, posed.position[wrist * 3 + 2]! - target[2]!)
        if (miss < CLOSE_ENOUGH) continue
        for (let k = 0; k < 4; k++) quaternion[k] = posed.orientation[wrist * 4 + k]!
        for (let k = 0; k < 3; k++) kept[k] = pose[hand[side][k]!]!
        arms[side].reset()
        arms[side].solve(pose, target, quaternion)
        for (let k = 0; k < 3; k++) pose[hand[side][k]!] = kept[k]!
      }
    },
  }
}
