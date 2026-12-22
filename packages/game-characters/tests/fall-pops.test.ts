import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * No pop in a fall or a rise (review, 2026-12-20: an elbow went 10.6 to 137.5 degrees in one frame of a sweep and the pelvis 27 cm with it; every rise swung the front hip 34 degrees in one
 * frame into the half kneel; on main a rise moved at most 4 degrees a frame). Played at 60 frames a second as the game plays them (`fallMotionOf` through the lie, `createRiseMotion`), the
 * largest change of any joint angle and of the placed pelvis between two frames stays under a ceiling near what the clips give.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const ground = pure.ground.groundOf(MAN)
const animationOf = (id: string): pure.ground.GroundAnimation => pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!
const PELVIS = MAN.index.get('pelvis')! * 3
const DT = 1 / 60

const nameOf = (k: number): string => {
  for (let j = 0; j < MAN.count; j++) if (k >= MAN.slot[j]! && k < MAN.slot[j]! + MAN.slotCount[j]!) return `${MAN.defs[j]!.id}[${k - MAN.slot[j]!}]`
  return `root[${k}]`
}

type Pop = { angle: number; joint: string; angleAt: number; pelvis: number; pelvisAt: number }
/** The largest step between two frames of `play` (the pose and the clip time to place the frame at) over `seconds`. */
const popsOf = (animation: pure.ground.GroundAnimation, seconds: number, play: (t: number, pose: Float64Array) => number): Pop => {
  const pose = pure.createPose(MAN)
  const before = pure.createPose(MAN)
  const posed = pure.createPosedSkeleton(MAN)
  const pop: Pop = { angle: 0, joint: '', angleAt: 0, pelvis: 0, pelvisAt: 0 }
  let last: [number, number, number] | null = null
  for (let t = 0; t < seconds; t += DT) {
    const at = play(t, pose)
    pure.poseSkeleton(MAN, pose, posed, false)
    pure.ground.placeGroundFrame(ground.volume, animation, at, posed)
    const pelvis: [number, number, number] = [posed.position[PELVIS]!, posed.position[PELVIS + 1]!, posed.position[PELVIS + 2]!]
    if (last) {
      for (let k = 3; k < pose.length; k++) {
        const d = Math.abs(pose[k]! - before[k]!)
        if (d > pop.angle) Object.assign(pop, { angle: d, joint: nameOf(k), angleAt: t })
      }
      const d = Math.hypot(pelvis[0] - last[0], pelvis[1] - last[1], pelvis[2] - last[2])
      if (d > pop.pelvis) Object.assign(pop, { pelvis: d, pelvisAt: t })
    }
    before.set(pose)
    last = pelvis
  }
  return pop
}

/**
 * The ceilings a frame (declared, from the measures of 2026-12-20). A fall: the pure clips played at the fall's rate move up to 21 degrees and 13 cm a frame (the sweep's elbows into the
 * belly, a knockout's pelvis), the motion on them up to 25 degrees (the sweep's hips at the impact) and 15.5 cm (a knockout). A rise: 11 degrees and 6 cm (the forearm turning the hand onto
 * the thigh, the pelvis up off the half crouch); before, 36 degrees and 7 cm.
 */
const FALL_CEILING = { degrees: 26, metres: 0.16 } as const
const RISE_CEILING = { degrees: 12, metres: 0.065 } as const

const FALLS: readonly [string, pure.FallRequest, pure.FallOutcome | undefined][] = [
  ['sweep', { direction: [0, 1], cause: 'sweep', energy: 1 }, 'complete'],
  ['sweep from in front', { direction: [0, -1], cause: 'sweep', energy: 1 }, 'complete'],
  ['shove from behind', { direction: [0, 1], cause: 'shove', energy: 1 }, 'complete'],
  ['shove from behind caught on the hands', { direction: [0, 1], cause: 'shove', energy: 0.9 }, 'partial'],
  ['shove back', { direction: [0, -1], cause: 'shove', energy: 0.7 }, undefined],
  ['shove to the right', { direction: [-1, 0], cause: 'shove', energy: 0.9 }, undefined],
  ['shove to the left', { direction: [1, 0], cause: 'shove', energy: 0.9 }, undefined],
  ['bump', { direction: [1, 0.2], cause: 'bump', energy: 1 }, 'complete'],
  ['knockout back', { direction: [0, -1], cause: 'knockout', energy: 1 }, undefined],
  ['knockout left', { direction: [1, -0.2], cause: 'knockout', energy: 1 }, undefined],
  ['knockout right', { direction: [-1, -0.2], cause: 'knockout', energy: 1 }, undefined],
  ['knockout forward', { direction: [0, 1], cause: 'knockout', energy: 1 }, undefined],
]

describe('no pop in a fall or a rise', () => {
  it.each(FALLS)('%s: the fall played through its lie', (name, request, outcome) => {
    for (const seed of [0.1, 0.5, 0.9]) {
      const plan = pure.fallOf(MAN, request, seed, outcome)!
      const motion = pure.fallMotionOf(MAN, plan, undefined, true, seed)
      const pop = popsOf(animationOf(plan.down), motion.settle, (t, pose) => motion.sample(t, pose))
      expect(pop.angle, `${name}, seed ${seed}: ${pop.joint} at ${pop.angleAt.toFixed(2)} s`).toBeLessThan(FALL_CEILING.degrees)
      expect(pop.pelvis, `${name}, seed ${seed}: the pelvis at ${pop.pelvisAt.toFixed(2)} s`).toBeLessThan(FALL_CEILING.metres)
    }
  })

  it.each(pure.ground.groundAnimationsOf(MAN).filter((a) => a.id.includes('get_up')).map((a) => a.id))('%s: the rise as a body plays it', (id) => {
    const animation = animationOf(id)
    const compiled = pure.compileSequence(MAN, animation)
    const raw = popsOf(animation, animation.duration, (t, pose) => (pure.samplePose(compiled, t, pose), t))
    const rise = pure.createRiseMotion(MAN, compiled, animation)
    const played = popsOf(animation, rise.duration, (t, pose) => rise.sample(t, pose))
    for (const [how, pop] of [['the clip', raw], ['played', played]] as const) {
      expect(pop.angle, `${id}, ${how}: ${pop.joint} at ${pop.angleAt.toFixed(2)} s`).toBeLessThan(RISE_CEILING.degrees)
      expect(pop.pelvis, `${id}, ${how}: the pelvis at ${pop.pelvisAt.toFixed(2)} s`).toBeLessThan(RISE_CEILING.metres)
    }
    // the first rise solves the body's floor postures (cold, past 5 s on a loaded machine): the limit of `rise-fluid.test.ts`, so a slow solve does not leave the rises unchecked
  }, 120000)
})
