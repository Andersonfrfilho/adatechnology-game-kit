import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createLyingLegs } from '../src/avatar/mannequin-lying-legs'

/** The body goes on for a fist short this very frame: read for the next frame alone, what is struck went on for one more and the fist stopped short by it. */
const DT = 1 / 60
/** What the body goes in a frame (2.5 m/s), metres. */
const A_FRAME = 2.5 * DT
const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 30, build: 1 }))

describe('an arm short this very frame', () => {
  const at = (pose: Float64Array, joint: string): readonly number[] => {
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, true)
    const j = skeleton.index.get(joint)! * 3
    return [...posed.position.subarray(j, j + 3)]
  }
  const REACH = 0.5
  it.each([
    ['a little', 0.02, 0.02],
    ['by more than a frame gives', 0.1, A_FRAME],
  ] as const)('%s: the shoulder goes on at once, the feet stay', (_name, short, gone) => {
    const legs = createLyingLegs(skeleton)
    const pose = pure.createPose(skeleton)
    // knees bent, as a body down for a punch: straight ones have nowhere to go on to
    for (const side of ['L', 'R']) {
      pose[pure.poseSlot(skeleton, `hip${side}`, 'flexion')] = 40
      pose[pure.poseSlot(skeleton, `knee${side}`, 'flexion')] = 80
      pose[pure.poseSlot(skeleton, `ankle${side}`, 'flexion')] = 40
    }
    legs.lay(pose, true, null, { x: 0, y: 0, z: 0, yaw: 0 }, 0, DT)
    const before = { shoulder: at(pose, 'shoulderR'), toesL: at(pose, 'toesL'), toesR: at(pose, 'toesR') }
    expect(legs.giveNow(pose, true, 0, 0, REACH + short, REACH, DT)).toBe(true)
    expect(at(pose, 'shoulderR')[2]! - before.shoulder[2]!).toBeCloseTo(gone, 3)
    for (const foot of ['toesL', 'toesR'] as const) for (let k = 0; k < 3; k++) expect(at(pose, foot)[k]).toBeCloseTo(before[foot][k]!, 2)
    // what the frame had to give is given
    if (short > A_FRAME) expect(legs.giveNow(pose, true, 0, 0, REACH + short - gone, REACH, DT)).toBe(false)
  })
})
