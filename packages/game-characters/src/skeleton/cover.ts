import { declaredPose } from './ground/solve'
import { limitsOf } from './pose-mix'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * A body hidden behind a low wall, side on to it: on the knee by the wall, the other foot before it, its seat down by its heel and its back bent as far as it takes for the top of its head to be under the top of the
 * wall, that shoulder against it and what it holds close to its chest. A squat does not do: the knees and the ankles stop it with the head over the wall, or it falls back.
 * Solved for the height of the wall and the stature of the body. Design values, no source: made to read as a person who does not want to be seen.
 */
export type CoverPose = {
  readonly pose: Float64Array
  /** How high the top of its head is, and how far to the side of the wall its outermost part is from its place (metres). */
  readonly top: number
  readonly aside: number
}
type Side = 'L' | 'R'
type Goals = Readonly<Record<string, number>>

/** Metres the top of the head is under the top of the wall. */
const UNDER = 0.06
/** How far a joint is inside the skin round it, and the joint of a knee over the floor it is on (metres). */
const FLESH = 0.07
const KNEE_DOWN = 0.055
/** How high the joint of an ankle is over the one of its toes with the foot flat (metres). */
const FLAT_FOOT = 0.08
/** Degrees under the level its eyes may be with nothing said against it. */
const LOOKS_DOWN = 12
/** What it begins from, for the knee of `down` on the floor and that shoulder to the wall; the arms fold what they hold to the chest. */
const kneltOf = (down: Side): Goals => {
  const [near, far, way] = down === 'L' ? ['L', 'R', -1] : ['R', 'L', 1]
  const arms: Goals = { 'shoulder.flexion': 30, 'shoulder.abduction': 12, 'shoulder.internalRotation': 34, 'elbow.flexion': 124, 'clavicle.elevation': 6 }
  return {
    'pelvis.flexion': 14, 'lumbar.flexion': 14, 'thoracic.flexion': 14, 'neck.flexion': 0, 'head.flexion': 0,
    'lumbar.twist': -3 * way, 'thoracic.twist': -7 * way, 'neck.twist': 8 * way, 'head.twist': 4 * way,
    [`hip${near}.flexion`]: 42, [`knee${near}.flexion`]: 128, [`ankle${near}.dorsiflexion`]: 16, [`toes${near}.extension`]: 55,
    [`hip${far}.flexion`]: 108, [`knee${far}.flexion`]: 104, [`ankle${far}.dorsiflexion`]: 8, [`hip${far}.abduction`]: 10,
    ...Object.fromEntries(['L', 'R'].flatMap((one) => Object.entries(arms).map(([name, value]) => [name.replace('.', `${one}.`), value]))),
  }
}
/** What is solved, and what each goes by at first (degrees). */
const SOLVED: readonly (readonly [string, number])[] = [
  ['pelvis.flexion', 6], ['lumbar.flexion', 6], ['thoracic.flexion', 6], ['neck.flexion', 6], ['head.flexion', 4],
  ['hipNear.flexion', 6], ['kneeNear.flexion', 6], ['ankleNear.dorsiflexion', 5], ['hipFar.flexion', 6], ['kneeFar.flexion', 6], ['ankleFar.dorsiflexion', 5],
]

export const coverPoseOf = (skeleton: Skeleton, wall: number, side: Side = 'L'): CoverPose => {
  const [near, far] = side === 'L' ? ['L', 'R'] : ['R', 'L']
  const slotOf = (name: string): number => poseSlot(skeleton, ...(name.replace('Near', near!).replace('Far', far!).split('.') as [string, string]))
  const { min, max } = limitsOf(skeleton)
  const pose = declaredPose(skeleton, Object.fromEntries(Object.entries(kneltOf(side)).filter(([name]) => slotOf(name) >= 0)))
  const posed = createPosedSkeleton(skeleton)
  const at = (name: string, n: number): number => posed.position[skeleton.index.get(name)! * 3 + n]!
  const head = skeleton.index.get('head')! * 3
  const slots = SOLVED.map(([name]) => slotOf(name))
  const bent = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'].map((name) => slotOf(`${name}.flexion`))
  const first = slots.map((slot) => pose[slot]!)
  const costOf = (): number => {
    poseSkeleton(skeleton, pose, posed, true)
    const over = Math.max(0, posed.end[head + 1]! - (wall - UNDER))
    const knee = Math.abs(at(`knee${near}`, 1) - KNEE_DOWN)
    // both feet on the floor: one by its toes, the other flat
    const feet = Math.abs(at(`toes${near}`, 1) - at(`toes${far}`, 1)) + Math.abs(at(`ankle${far}`, 1) - at(`toes${far}`, 1) - FLAT_FOOT)
    // its weight between the toes behind and the foot before
    const weight = 0.55 * at('pelvis', 2) + 0.33 * at('thoracic', 2) + 0.12 * at('head', 2)
    const off = Math.max(0, at(`toes${near}`, 2) - weight, weight - at(`ankle${far}`, 2))
    // its foot under its knee, not far out: there is a wall
    const reach = Math.max(0, at(`knee${far}`, 2) - at(`ankle${far}`, 2) - 0.1) + Math.max(0, at(`ankle${far}`, 2) - at(`knee${far}`, 2))
    // down by its heel before its back is bent, and its eyes as far off the floor as that leaves them
    const seat = at('pelvis', 1) - at(`ankle${near}`, 1)
    const gaze = Math.max(0, bent.reduce((sum, slot) => sum + pose[slot]!, 0) - LOOKS_DOWN) / 60
    const stray = slots.reduce((sum, slot, n) => sum + ((pose[slot]! - first[n]!) / 60) ** 2, 0)
    return 8 * over + 5 * knee + 5 * feet + 4 * off + 2 * reach + 0.9 * seat + 0.12 * gaze * gaze + 0.02 * stray
  }
  let best = costOf()
  for (let round = 0, scale = 1; round < 120 && scale > 0.02; round++) {
    let isBetter = false
    slots.forEach((slot, n) => {
      for (const way of [1, -1]) {
        const was = pose[slot]!
        pose[slot] = Math.min(max[slot]!, Math.max(min[slot]!, was + way * scale * SOLVED[n]![1]))
        const cost = costOf()
        if (cost < best - 1e-7) {
          best = cost
          isBetter = true
          break
        }
        pose[slot] = was
      }
    })
    if (!isBetter) scale /= 2
  }
  costOf()
  const aside = ['head', 'hip', 'knee', 'toes', 'shoulder', 'elbow', 'wrist'].reduce((most, name) => Math.max(most, at(name === 'head' ? name : name + near, 0) * (side === 'L' ? 1 : -1)), 0) + FLESH
  return { pose, top: posed.end[head + 1]!, aside }
}
