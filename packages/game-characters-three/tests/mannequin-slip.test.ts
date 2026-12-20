import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { SLIP_LEAN, createSlipLayer } from '../src/test-area/mannequin-slip'

/**
 * The slip's side is the body's own, measured (review 2026-12-20: it assumed +lateralFlexion is the left): the head goes to the side the slip asks for (+x the body's left), on a man and a child,
 * and the trunk never goes past the range of its joints.
 */
const BODIES = [
  ['man', { stature: 1.76, sex: 'male', age: 30 }],
  ['child', { stature: 1.17, sex: 'male', age: 6 }],
] as const

describe.each(BODIES)('the slip of the %s', (_name, measures) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(measures))
  const reading = pure.defenceReadingOf('trained')
  const toContact = 0.55
  const headX = (pose: Float64Array): number => {
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    return posed.position[skeleton.index.get('head')! * 3]!
  }
  it.each([1, -1] as const)('side %i: the head leaves toward that side of the body, out to the contact', (side) => {
    const layer = createSlipLayer(skeleton)
    const rest = pure.createPose(skeleton)
    const shown = Float64Array.from(rest)
    expect(layer.lay(shown, { side, since: 0, toContact, reading }, toContact)).toBeCloseTo(1, 6)
    expect((headX(shown) - headX(rest)) * side).toBeGreaterThan(0.03)
  })
  it.each([1, -1] as const)('side %i: never past the range of the joints, laid on a trunk bent to either end of it already', (side) => {
    const layer = createSlipLayer(skeleton)
    for (const end of ['lo', 'hi'] as const) {
      const shown = pure.createPose(skeleton)
      const limits = ['lumbar', 'thoracic'].map((joint) => {
        const i = skeleton.index.get(joint)!
        const k = skeleton.defs[i]!.axes.findIndex((axis) => axis.name === 'lateralFlexion')
        return { slot: pure.poseSlot(skeleton, joint, 'lateralFlexion'), lo: skeleton.min[i * 3 + k]!, hi: skeleton.max[i * 3 + k]! }
      })
      for (const joint of limits) shown[joint.slot] = joint[end]
      layer.lay(shown, { side, since: 0, toContact, reading }, toContact)
      for (const joint of limits) {
        expect(shown[joint.slot]!).toBeGreaterThanOrEqual(joint.lo)
        expect(shown[joint.slot]!).toBeLessThanOrEqual(joint.hi)
      }
    }
    expect(SLIP_LEAN).toBeGreaterThan(0)
  })
})
