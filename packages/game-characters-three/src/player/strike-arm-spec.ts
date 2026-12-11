import type { ArmChainSpec } from '@adatechnology/game-characters'
import type { ArmBones, ToolHand, Vec3 } from '@adatechnology/game-contracts'

import { ARM_JOINT_LIMITS } from '../joint-limits'
import { ARM_REACH } from './arm-reach'

/** The most any joint of the arm turns per second through a blow (radians): twice an arm's 1000°/s, the strike's own swing. */
export const STRIKE_JOINT_RATE = (2 * 1000 * Math.PI) / 180

/**
 * The arm chain (`armStep`, game-characters) of the rich body's `hand` arm in a blow, in the chest's frame: its bones and the body's right (`ArmBones`), the elbow's bend, the
 * forearm's twist and the wrist's swing inside the body's ranges (`ARM_REACH`, `ARM_JOINT_LIMITS`), every joint at most `STRIKE_JOINT_RATE`. The elbow's pole and the body's
 * forward reference are `ARM_REACH.elbowPole` and the body's out-and-forward, taken off `bones.right` with the chest's up its y (forward = up × right). The hand's z is the little
 * finger's side of the right hand and the thumb's of the left, so the wrist's sideways limits swap. The forearm's twist is counted from the hand at rest on the forearm as
 * `arm-reach` draws it (`HAND_GROUP_BASIS`: the thumb on the side the forearm folds toward, the palm to the body), so its range is the one `limitTwist` keeps: the back of the right
 * hand lies along the elbow's hinge (`hinge: -1`), the left one's against it. With the signs the other way the zero was the thumb turned down, half a turn off the drawn arm: the
 * chain held a tool at rest only with the twist and the swivel at their ends (`strike-track-rest.test.ts` of game-weapons-three). A blow passes `reference` (unit, the mean of
 * its shoulder-to-wrist lines, `HandStrikeTrack.reference`) so none of its lines comes near the reference's opposite, where the swivel's zero turns over (the elbow flipped 175° in
 * one sample of the knife's backhand with the body's out-and-forward). Pure: a new spec each call.
 */
export const strikeArmSpecOf = (hand: ToolHand, bones: ArmBones, along?: Readonly<Vec3>): ArmChainSpec => {
  const out = hand === 'R' ? 1 : -1
  const right = bones.right
  const forward = [right[2], 0, -right[0]] as const
  const [poleOut, poleUp, poleForward] = ARM_REACH.elbowPole
  const reference: [number, number, number] = [0, 0, 0]
  const pole: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    const up = i === 1 ? 1 : 0
    reference[i] = along ? along[i]! : 0.6 * out * right[i]! + 0.8 * forward[i]!
    pole[i] = poleOut * out * right[i]! + poleUp * up + poleForward * forward[i]!
  }
  return {
    upper: bones.upper,
    fore: bones.fore,
    bendMin: ARM_REACH.elbowMin,
    bendMax: ARM_JOINT_LIMITS.elbowFlexion,
    swivel: ARM_REACH.elbowSwivel,
    twist: ARM_REACH.wristTwist,
    swing: {
      towardY: ARM_JOINT_LIMITS.wristExtension,
      awayY: ARM_JOINT_LIMITS.wristFlexion,
      towardZ: hand === 'R' ? ARM_JOINT_LIMITS.wristUlnar : ARM_JOINT_LIMITS.wristRadial,
      awayZ: hand === 'R' ? ARM_JOINT_LIMITS.wristRadial : ARM_JOINT_LIMITS.wristUlnar,
    },
    rate: STRIKE_JOINT_RATE,
    reference,
    pole,
    hinge: hand === 'R' ? -1 : 1,
    swivelCost: ARM_REACH.swivelCost,
  }
}
