import { describe, expect, it } from 'vitest'

import estimates from '../src/skeleton/estimates.json'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

/**
 * The jaw opens about the temporomandibular joint, with the condyle's glide (owner: "a animação da boca está muito defeituosa"). It hinged at the head joint (the skull base,
 * behind and below the ear) and turned 40 degrees with no source: the chin swung back into the neck. Sources: PMID 15777532 (maximal habitual opening, 12 men and 15 women
 * aged 19-30: incisal point 56 / 46 mm, rotation 34 / 32 degrees, rotation 77% of the displacement), K16 tragion-gnathion depth (the measures' `face.lowerDepth`).
 */
const J = estimates.fractions.jawJoint
const SOURCE = { male: { opening: 0.056, rotation: 34 }, female: { opening: 0.046, rotation: 32 } } as const
const BODIES = [
  ['male', 1.756],
  ['female', 1.628],
  ['male', 1.6],
  ['female', 1.8],
] as const
const skeletonOf = (sex: 'male' | 'female', stature: number): Skeleton => buildSkeleton(bodyMeasuresOf({ stature, sex, age: 30 }))
const sub = (a: readonly number[], b: readonly number[]): number[] => a.map((v, k) => v - b[k]!)

/** The incisal point (at the mouth, `stomionOfLowerFace` of subnasale-gnathion above the chin) in the jaw's frame, and its world place at the given opening. */
const incisalAt = (skeleton: Skeleton, opening: number): number[] => {
  const m = skeleton.measures
  const jaw = skeleton.index.get('jaw')!
  const chin = [0, 1, 2].map((k) => skeleton.endOffset[jaw * 3 + k]!)
  const local = [0, chin[1]! + J.stomionOfLowerFace * (m.sections.head.face.height - m.sections.head.face.noseLength), chin[2]!]
  const pose = createPose(skeleton)
  pose[skeleton.slot[jaw]!] = opening
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed)
  const [x, y, z, w] = [0, 1, 2, 3].map((k) => posed.orientation[jaw * 4 + k]!) as [number, number, number, number]
  // rotate `local` by the jaw's world orientation
  const [lx, ly, lz] = local as [number, number, number]
  const tx = 2 * (y * lz - z * ly)
  const ty = 2 * (z * lx - x * lz)
  const tz = 2 * (x * ly - y * lx)
  const rotated = [lx + w * tx + (y * tz - z * ty), ly + w * ty + (z * tx - x * tz), lz + w * tz + (x * ty - y * tx)]
  return rotated.map((v, k) => v + posed.position[jaw * 3 + k]!)
}

describe('the jaw', () => {
  it.each(BODIES)('hinges at the temporomandibular joint, in front of the ear and not at the skull base (%s, %f m)', (sex, stature) => {
    const skeleton = skeletonOf(sex, stature)
    const m = skeleton.measures
    const jaw = skeleton.index.get('jaw')!
    const head = skeleton.index.get('head')!
    const joint = sub([0, 1, 2].map((k) => skeleton.reference[jaw * 3 + k]!), [0, 1, 2].map((k) => skeleton.reference[head * 3 + k]!))
    const chin = joint.map((v, k) => v + skeleton.endOffset[jaw * 3 + k]!)
    // at the tragion's height (ANSUR II tragion-top of head under the vertex), and the tragion (the joint less the condyle's lead, beside the midline by half the cited
    // tragion-tragion breadth) the cited tragion-gnathion depth from the chin
    expect(m.headAboveJoint - joint[1]!).toBeCloseTo(m.sections.head.tragionBelowVertex, 6)
    const tragion = [m.sections.head.face.bitragion / 2, joint[1]!, joint[2]! - J.condyleForwardOfHeadHeight * m.headHeight]
    expect(Math.hypot(...sub(tragion, chin))).toBeCloseTo(m.sections.head.face.lowerDepth, 6)
    expect(Math.hypot(...joint)).toBeGreaterThan(0.01)
  })

  it.each(BODIES)('opens to the measured maximal opening, rotation and glide in the measured share (%s, %f m)', (sex, stature) => {
    const skeleton = skeletonOf(sex, stature)
    const jaw = skeleton.index.get('jaw')!
    const max = skeleton.max[jaw * 3]!
    // the rotation range is between the source's men and women
    expect(max).toBeGreaterThanOrEqual(SOURCE.female.rotation)
    expect(max).toBeLessThanOrEqual(SOURCE.male.rotation)
    const closed = incisalAt(skeleton, 0)
    const open = incisalAt(skeleton, max)
    const displacement = Math.hypot(...sub(open, closed))
    // within a fifth of the source's mean for the sex (its range is wider still)
    expect(displacement).toBeGreaterThanOrEqual(SOURCE[sex].opening * 0.8)
    expect(displacement).toBeLessThanOrEqual(SOURCE[sex].opening * 1.2)
    // the glide is what rotation does not explain
    const glide = Math.hypot(skeleton.glide[jaw * 3]!, skeleton.glide[jaw * 3 + 1]!, skeleton.glide[jaw * 3 + 2]!)
    expect(glide).toBeGreaterThan(0)
    const radius = Math.hypot(...sub(closed, [0, 1, 2].map((k) => skeleton.reference[jaw * 3 + k]!)))
    const rotation = 2 * radius * Math.sin((max * Math.PI) / 360)
    expect(rotation / (rotation + glide)).toBeCloseTo(J.rotationShare, 2)
  })

  it('glides forward late in the opening (rotation first)', () => {
    const skeleton = skeletonOf('male', 1.756)
    const jaw = skeleton.index.get('jaw')!
    const max = skeleton.max[jaw * 3]!
    const posed = createPosedSkeleton(skeleton)
    const pose = createPose(skeleton)
    const jointZ = (opening: number): number => {
      pose[skeleton.slot[jaw]!] = opening
      poseSkeleton(skeleton, pose, posed)
      return posed.position[jaw * 3 + 2]!
    }
    const rest = jointZ(0)
    const half = jointZ(max / 2) - rest
    const full = jointZ(max) - rest
    expect(full).toBeGreaterThan(0)
    expect(half).toBeLessThan(full / 2)
  })
})
