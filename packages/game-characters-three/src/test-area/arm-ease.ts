import type { skeleton as pure } from '@adatechnology/game-characters'
import { skeleton as solver } from '@adatechnology/game-characters'

/** What the arm that let go does with its joints: from the shoulder to the last finger. */
const ARM = /^(shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)/
/** An arm is back from what it let go of after this long, seconds. CHOSEN: as long as one takes from a gun (`PARTS` of the disarmer). */
const BACK = 0.45

export type ArmEase = {
  /** The arm as it is laid on what it holds, in every frame of it. */
  keep(side: 'R' | 'L', pose: Float64Array): void
  /** It let go. */
  parts(side: 'R' | 'L'): void
  step(dt: number): void
  /** Lays the arms on their way back over what the body does with them now, and poses it again. */
  lay(pose: Float64Array, posed: pure.PosedSkeleton): void
}

/** The arms of a body that lets go of something on its way: each goes from how it held it to what it does now, and no joint jumps. */
export const createArmEase = (skeleton: pure.Skeleton): ArmEase => {
  const armOf = (side: 'R' | 'L') => {
    const slots = skeleton.defs.flatMap(({ id }, i) => (ARM.test(id) && id.endsWith(side) ? Array.from({ length: skeleton.slotCount[i]! }, (_, k) => skeleton.slot[i]! + k) : []))
    return { slots, was: new Float64Array(slots.length), left: 0 }
  }
  const arms = { R: armOf('R'), L: armOf('L') }
  const back = ({ slots, was, left }: ReturnType<typeof armOf>, pose: Float64Array): boolean => {
    if (left <= 0) return false
    const share = left * left * (3 - 2 * left)
    for (let i = 0; i < slots.length; i++) pose[slots[i]!]! += (was[i]! - pose[slots[i]!]!) * share
    return true
  }
  return {
    keep(side, pose) {
      const { slots, was } = arms[side]
      for (let i = 0; i < slots.length; i++) was[i] = pose[slots[i]!]!
    },
    parts(side) {
      arms[side].left = 1
    },
    step(dt) {
      arms.R.left = Math.max(0, arms.R.left - dt / BACK)
      arms.L.left = Math.max(0, arms.L.left - dt / BACK)
    },
    lay(pose, posed) {
      const isRight = back(arms.R, pose), isLeft = back(arms.L, pose)
      if (isRight || isLeft) solver.poseSkeleton(skeleton, pose, posed, false)
    },
  }
}
