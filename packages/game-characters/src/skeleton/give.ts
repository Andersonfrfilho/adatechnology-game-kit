import type { Side } from './joints'
import { createPosedSkeleton, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import { createPlantedLegs } from './strike-stoop'

/** What the reactions of a body that gives under a blow and stays on its feet share (`leg-blow.ts`, `trunk-kick.ts`): how much shows by the time, and the hips moved over feet that stay. */

/** How much shows (a share, negative the other way) at a time from the contact, seconds. */
export type GiveKey = readonly [seconds: number, weight: number]

const DEG = Math.PI / 180
const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** How much shows at `t`: all of it `rise` seconds after the contact, at once at its fastest (it is a blow), then from key to key. */
export const giveWeightAt = (keys: readonly GiveKey[], rise: number, t: number): number => {
  if (t <= 0 || keys.length === 0) return 0
  if (t < rise) return Math.sin((t / rise) * (Math.PI / 2))
  let last: GiveKey = [rise, 1]
  for (const key of keys) {
    if (t < key[0]) return last[1] + (key[1] - last[1]) * smooth((t - last[0]) / (key[0] - last[0]))
    last = key
  }
  return last[1]
}

export const createGive = (skeleton: Skeleton) => {
  const joint = (id: string): number => skeleton.index.get(id)!
  const pelvis = joint('pelvis')
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton)
  const now = createPosedSkeleton(skeleton)
  const raise = new Float64Array(2)
  const flat = new Float64Array(2)
  return {
    /** The feet of `pose` are the ones that stay. */
    begin(pose: Float64Array): void {
      poseSkeleton(skeleton, pose, base)
      raise.fill(0)
    },
    /** Adds `degrees` to `joint.axis`: it stops at the joint's end; a pose already past it is not pulled back. */
    add(pose: Float64Array, name: string, degrees: number): void {
      const [id, axis] = name.split('.') as [string, string]
      const slot = poseSlot(skeleton, id, axis)
      const j = joint(id)
      const at = j * 3 + slot - skeleton.slot[j]!
      const was = pose[slot]!
      pose[slot] = Math.max(Math.min(skeleton.min[at]!, was), Math.min(Math.max(skeleton.max[at]!, was), was + degrees))
    },
    /** Moves the foot of `side` (metres) and takes its heel up (degrees). */
    foot(side: Side, x: number, y: number, z: number, heel: number): void {
      const toes = joint(`toes${side}`) * 3
      base.position[toes] = base.position[toes]! + x
      base.position[toes + 1] = base.position[toes + 1]! + y
      base.position[toes + 2] = base.position[toes + 2]! + z
      raise[side === 'L' ? 0 : 1] = Math.max(0, heel * DEG)
    },
    /** Moves the hips by `x` and `z` and `drop` down (metres), and both legs reach their feet. */
    hips(pose: Float64Array, x: number, z: number, drop: number): void {
      pose[0] = pose[0]! + x
      pose[1] = base.position[pelvis * 3 + 1]! - skeleton.reference[pelvis * 3 + 1]! - drop
      pose[2] = pose[2]! + z
      poseJoints(skeleton, pose, now, hips, 0, hips.length)
      plantLegs(pose, base, now, raise, flat)
    },
  }
}
