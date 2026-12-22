import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The stoop over the whole ground a blow is thrown at: straight, jab, hook and uppercut at the hip, the knee, the shin and the floor, in front and up to 60 degrees to either side, 0.4 to 0.7 m away. The feet
 * hold, the weight stays over them, and the fist lands or the plan says that it does not.
 */
const BODIES = {
  short: { stature: 1.55, sex: 'female', age: 30 },
  middle: { stature: 1.76, sex: 'male', age: 30 },
  tall: { stature: 1.95, sex: 'male', age: 30 },
  elder: { stature: 1.66, sex: 'male', age: 75 },
} as const
const BLOWS = [['punch_right', 'R'], ['jab', 'L'], ['hook', 'L'], ['uppercut', 'R']] as const
const HEIGHTS = { hip: 0.93, knee: 0.48, shin: 0.28, floor: 0.15 } as const
const SLIP = 0.01
/** How far the centre of mass may be past the edge of the soles (metres): what a body in motion through a blow catches by itself. */
const OUTSIDE = 0.05

describe.each(Object.keys(BODIES) as (keyof typeof BODIES)[])('the %s body', (name) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
  const animations = pure.bodyAnimationsOf(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const com = new Float64Array(3)
  const place = (id: string): number[] => [0, 1, 2].map((k) => posed.position[skeleton.index.get(id)! * 3 + k]!)
  const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

  it.each(BLOWS)('%s: feet still, weight over them, joints in range', (id, hand) => {
    const animation = animations.find((a) => a.id === id)!
    const contactPose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, animation), animation.events.find((e) => e.type === 'impact')!.t, contactPose)
    pure.poseSkeleton(skeleton, contactPose, posed)
    const feet = [place('toesL'), place('toesR')]
    const j = skeleton.index.get(`middleMCP${hand}`)! * 3
    const point = { joint: `middleMCP${hand}`, at: [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!] as const }
    const stoop = pure.createStrikeStoop(skeleton)
    for (const [where, y] of Object.entries(HEIGHTS)) {
      for (const angle of [0, 20, -20, 40, -40, 60, -60]) {
        for (const away of [0.4, 0.5, 0.6, 0.7]) {
          const tag = `${where} ${angle} deg ${away} m`
          const target = [away * Math.sin((angle * Math.PI) / 180), y, away * Math.cos((angle * Math.PI) / 180)]
          stoop.begin({ point, contactPose, target, contactIn: 0.5, recoverIn: 0.35 })
          stoop.step(0.5)
          const pose = contactPose.slice()
          stoop.apply(pose, true)
          pure.poseSkeleton(skeleton, pose, posed)
          expect(Math.max(apart(place('toesL'), feet[0]!), apart(place('toesR'), feet[1]!)), `slip, ${tag}`).toBeLessThan(SLIP)
          expect(pure.clampedNames(skeleton, posed), tag).toEqual([])
          pure.interaction.centreOfMass(skeleton, posed, com)
          expect(pure.interaction.outsideHull(pure.interaction.solePointsOf(skeleton, posed), com[0]!, com[2]!), `balance, ${tag}`).toBeLessThan(OUTSIDE)
          stoop.release()
          stoop.step(5)
        }
      }
    }
  })
})
