/**
 * A long thin thing (a broom, a spear, a sword, a bow) takes both hands but is held by the working hand's grip (`gripOfItem`: the longest side along the thumb), and the support hand
 * closes on the same bar further along it, the way that hand's own grip would hold the thing there (the left hand is the right one's mirror through its own `gripOfItem`).
 */
import type { HandTargets } from '@adatechnology/game-contracts'

import type { BodyHand } from './hands'
import { conjugateQuaternion, rotateVector } from './hand-math'
import type { Pose } from './hand-math'
import { handPoseOnItem } from './item-grip'
import type { ItemGrip } from './item-grip'

/** The second longest side (m) up to which a thing too long for one hand is still a bar one fist closes on. */
const BAR_SECOND_SIDE = 0.35
/** Longer than this (m) it takes both hands (`HANDS_DEFAULTS.oneHand.maxLength`). */
const TWO_HAND_LENGTH = 0.7
/** Where the support hand closes when the thing does not say (`ItemDef.supportGrip`): a share of its length from the working hand, within these bounds (m). */
const SUPPORT_SHARE = 0.4
const SUPPORT_RANGE = { least: 0.2, most: 0.5 } as const

export type StaffParams = {
  readonly size: readonly number[]
  /** How far along the bar (m) the support hand is from the working one, when the thing declares it. */
  readonly supportDistance?: number
  readonly working: BodyHand
  /** The working hand's grip on the thing and the support hand's. */
  readonly grips: { readonly working: ItemGrip; readonly support: ItemGrip }
  /** Where the thing is now (its middle and turn, world space). */
  readonly item: Pose
}

/** Is the thing a bar the working hand's grip holds although it is too long for one hand: it says where the support hand closes (`ItemDef.supportGrip`), and it is thin. A bulky one (a plank) is carried by its sides. */
export const isHeldAsBar = (size: readonly number[], declaredDistance: number | undefined): boolean => {
  const [longest = 0, second = 0] = [...size].sort((a, b) => b - a)
  return declaredDistance !== undefined && longest > TWO_HAND_LENGTH && second <= BAR_SECOND_SIDE
}

/** How far along the bar (m) the support hand is from the working one. */
export const supportDistanceOf = (size: readonly number[], declared?: number): number => declared ?? Math.min(SUPPORT_RANGE.most, Math.max(SUPPORT_RANGE.least, SUPPORT_SHARE * Math.max(0, ...size)))

/** The support hand's pose and the other targets: it sits on the thing's long axis, `supportDistanceOf` from the working fist, toward the side the thumb points. */
export function supportHandOf(params: StaffParams): Pose {
  const { size, working, grips, item } = params
  const axis = [0, 1, 2].reduce((best, index) => ((size[index] ?? 0) > (size[best] ?? 0) ? index : best), 0)
  const unit: [number, number, number] = [0, 0, 0]
  unit[axis] = 1
  // the thing's long axis goes along the hand's thumb: the working hand's own turn tells which way
  const thumbSign = working === 'R' ? -1 : 1
  const along = rotateVector(item.quaternion, unit)
  const toward = rotateVector(conjugateQuaternion(grips.working.local.quaternion), [0, 0, thumbSign])[axis] ?? 1
  const shift = supportDistanceOf(size, params.supportDistance) * (toward >= 0 ? 1 : -1)
  const moved: Pose = { position: [item.position[0] + along[0] * shift, item.position[1] + along[1] * shift, item.position[2] + along[2] * shift], quaternion: item.quaternion }
  return handPoseOnItem(moved, grips.support)
}

export const staffTargets = (working: BodyHand, workingTargets: HandTargets, support: Pose, closure: number): HandTargets =>
  working === 'R' ? { ...workingTargets, L: { position: [...support.position], quaternion: [...support.quaternion] }, gripL: closure } : { ...workingTargets, R: { position: [...support.position], quaternion: [...support.quaternion] }, grip: closure, working: 'L' }

