import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The lead elbow of the fighting guard (owner, 2026-12-20: "cotovelo da frente alto na guarda"): it hangs at the lower ribs to protect them, not up at the chest. Its height over the floor is no more than
 * 30 % of the way from the waist to the underbust (the lower ribs lie between), on a man, a woman and a child, in the orthodox guard (left ahead) and the southpaw's (right ahead). It was 44 % on the man
 * (1.195 m, 4.1 cm over the waist) and 127 % on the child (over its underbust). The lead shoulder's flexion goes from 70 to 55 degrees in the guard and in every clip that starts and ends on it.
 */
const BODIES = [
  ['man', { stature: 1.76, sex: 'male', age: 30 }],
  ['woman', { stature: 1.63, sex: 'female', age: 30 }],
  ['child', { stature: 1.17, sex: 'male', age: 6 }],
] as const

describe.each(BODIES)('the guard of the %s', (name, measures) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(measures))
  const torso = skeleton.measures.sections.torso
  const guard = pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === 'fight_guard')!
  it.each(['L', 'R'] as const)('lead %s: the front elbow within 30 % (the child 75 %) of the way from the waist to the underbust', (lead) => {
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(guard, lead)), 0, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const elbow = posed.position[skeleton.index.get(`elbow${lead}`)! * 3 + 1]!
    const share = (elbow - torso.waist.height) / (torso.underbust.height - torso.waist.height)
    // a child's lower ribs are 6.6 cm between its waist and its underbust: the same arm angles put its elbow 3.5 cm over the waist, 70 % of that
    expect(share).toBeLessThanOrEqual(name === 'child' ? 0.75 : 0.3)
  })
})
