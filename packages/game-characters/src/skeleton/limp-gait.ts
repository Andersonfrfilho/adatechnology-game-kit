import { limitsOf } from './pose-mix'
import { createPose, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * How a living person walks on a leg that hurts (an antalgic gait): the leg is loaded as little and as short as it can be, its knee kept bent and stiff, the trunk thrown over it while it carries, the
 * hip hiked to bring it forward without bending it, no push from its toes, and the good leg takes the weight early. Laid over the gait the body has, by where in the cycle it is. The signs are those of
 * the antalgic gait of the clinic (Perry & Burnfield, *Gait Analysis*, pathological gait, in docs/referencias-tecnicas.md); the degrees are design values, no source.
 */

/** Where in a cycle of the kit's gaits each foot lands: the left at 0, the right half a cycle later. */
const LANDS = { L: 0, R: 0.5 } as const
/** Share of the cycle a foot is on the floor. */
const STANCE = 0.6

/** A leg that hurts: which, and how much (0 none, 1 as much as still carries). */
export type Limp = { readonly side: 'L' | 'R'; readonly share: number }

/** Share of its speed a body keeps walking and running on it, at the worst, and how much faster it gets off the leg that hurts than off the other. */
export const LIMP_SPEED = { walk: 0.58, run: 0.42, haste: 0.24 } as const

/** Degrees at the worst: while the leg carries, while it swings, and standing with the weight off it. The sides are of the leg that hurts (`own`) and the other. */
const CARRIES = { 'own knee.flexion': 20, 'own hip.flexion': 13, 'own ankle.dorsiflexion': 8, 'lumbar.flexion': 6, 'lumbar.lateralFlexion': 9, 'thoracic.lateralFlexion': 7, 'pelvis.lateralFlexion': -3, 'thoracic.flexion': 11, 'neck.flexion': 8, 'other shoulder.abduction': 16, 'other elbow.flexion': 14, 'jaw.opening': 3 } as const
const SWINGS = { 'own knee.flexion': -20, 'own hip.abduction': 8, 'own hip.flexion': -6, 'own ankle.dorsiflexion': 9, 'pelvis.lateralFlexion': 6, 'lumbar.lateralFlexion': -6, 'thoracic.flexion': 2, 'other shoulder.abduction': 5 } as const
const STANDS = { 'own knee.flexion': 19, 'own hip.flexion': 15, 'own hip.abduction': 4, 'own ankle.dorsiflexion': -4, 'pelvis.lateralFlexion': 4, 'lumbar.lateralFlexion': -5, 'thoracic.flexion': 5, 'neck.flexion': 3 } as const

const bump = (t: number): number => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) ** 1.4)
const wrap = (phase: number): number => phase - Math.floor(phase)

/** How much of the speed of a gait is left at `phase` of its cycle (0 to 1; null: not known, the mean). */
export const limpSpeedOf = ({ side, share }: Limp, gait: 'walk' | 'run', phase: number | null): number => {
  const mean = 1 - (1 - LIMP_SPEED[gait]) * share
  if (phase === null) return mean
  return mean * (1 + LIMP_SPEED.haste * share * Math.sin((wrap(phase - LANDS[side]) + 0.05) * Math.PI * 2))
}

/** Lays the limp over `pose`: at `phase` of the gait's cycle, or standing (null). `weight` 0 to 1 of it. No allocation. */
export type LimpLayer = (pose: Float64Array, limp: Limp, phase: number | null, weight?: number) => void
export const createLimpLayer = (skeleton: Skeleton): LimpLayer => {
  const slotsOf = (angles: Readonly<Record<string, number>>, side: 'L' | 'R'): Float64Array => {
    const out = createPose(skeleton)
    for (const [name, degrees] of Object.entries(angles)) {
      const [whose, axisName] = name.includes(' ') ? (name.split(' ') as [string, string]) : ['', name]
      const [joint, axis] = axisName.split('.') as [string, string]
      const own = whose === 'own' ? side : side === 'L' ? 'R' : 'L'
      // the trunk's lean to a side is to the left: over the leg that hurts
      const sign = whose === '' && axis === 'lateralFlexion' && side === 'R' ? -1 : 1
      out[poseSlot(skeleton, whose === '' ? joint : joint + own, axis)] = degrees * sign
    }
    return out
  }
  const made = { L: [CARRIES, SWINGS, STANDS].map((one) => slotsOf(one, 'L')), R: [CARRIES, SWINGS, STANDS].map((one) => slotsOf(one, 'R')) }
  const { min, max } = limitsOf(skeleton)
  const [kneeL, kneeR] = [poseSlot(skeleton, 'kneeL', 'flexion'), poseSlot(skeleton, 'kneeR', 'flexion')]
  return (pose, { side, share }, phase, weight = 1) => {
    const [carries, swings, stands] = made[side] as [Float64Array, Float64Array, Float64Array]
    const at = phase === null ? 0 : wrap(phase - LANDS[side])
    const [c, s, r] = phase === null ? [0, 0, 1] : [bump(at / STANCE), bump((at - STANCE * 0.9) / (1 - STANCE * 0.9)), 0]
    const whole = share * weight
    for (let k = 0; k < pose.length; k++) {
      const more = (carries[k]! * c + swings[k]! * s + stands[k]! * r) * whole
      // only the room the gait leaves the joint: an ankle a deep step has bent all the way bends no further
      if (more > 0) pose[k] = Math.max(pose[k]!, Math.min(max[k]!, pose[k]! + more))
      else if (more < 0) pose[k] = Math.min(pose[k]!, Math.max(min[k]!, pose[k]! + more))
    }
    const knee = side === 'L' ? kneeL : kneeR
    // stiff, never past straight
    pose[knee] = Math.max(2, pose[knee]!)
  }
}
