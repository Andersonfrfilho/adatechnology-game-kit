import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'
import { limitsOf } from '../src/skeleton/pose-mix'

const RATE = 60
const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const FEARS = ['watches', 'recoils', 'cowers', 'begs'] as const
const CYCLES = ['watches', 'cowers', 'begs'] as const
const framesOf = (fear: pure.PersonFear): readonly pure.MixablePose[] => pure.personFearOf(body, fear, RATE).frames
const placeOf = (frame: pure.MixablePose, joint: string): readonly number[] => [0, 1, 2].map((c) => frame.position[body.index.get(joint)! * 3 + c]!)
const farOf = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, c) => v - b[c]!))
const JOINTS = ['head', 'elbowL', 'elbowR', 'wristL', 'wristR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const

describe('a frightened person', () => {
  it.each(CYCLES)('%s goes round without a jump', (fear) => {
    const frames = framesOf(fear)
    for (const joint of JOINTS) expect(farOf(placeOf(frames.at(-1)!, joint), placeOf(frames[0]!, joint))).toBeLessThan(0.04)
  })

  it.each(FEARS)('%s keeps every joint within its limits and a foot on the floor', (fear) => {
    const { min, max } = limitsOf(body)
    for (const frame of framesOf(fear)) {
      frame.angles.forEach((angle, slot) => {
        if (max[slot]! <= min[slot]!) return
        expect(angle).toBeGreaterThanOrEqual(min[slot]! - 1e-6)
        expect(angle).toBeLessThanOrEqual(max[slot]! + 1e-6)
      })
      expect(Math.abs(frame.low)).toBeLessThan(0.02)
    }
  })

  it.each(FEARS)('%s does not do the same with both arms', (fear) => {
    const slot = (name: string): number => pure.poseSlot(body, name, 'flexion')
    const apart = framesOf(fear).map((frame) => Math.abs(frame.angles[slot('shoulderL')]! - frame.angles[slot('shoulderR')]!) + Math.abs(frame.angles[slot('elbowL')]! - frame.angles[slot('elbowR')]!))
    expect(Math.max(...apart)).toBeGreaterThan(12)
  })

  // the legs of `stepMoveOf` stand a little astraddle, so a foot drifts sideways by under 3 cm as the hips go down
  it.each(CYCLES)('%s does not slide its feet', (fear) => {
    const frames = framesOf(fear)
    for (const joint of ['toesL', 'toesR']) for (const frame of frames) {
      const [x, , z] = placeOf(frame, joint) as [number, number, number]
      const [wasX, , wasZ] = placeOf(frames[0]!, joint) as [number, number, number]
      expect(Math.hypot(x - wasX, z - wasZ)).toBeLessThan(0.03)
    }
  })

  it('recoils with a step back of each foot', () => {
    const { frames, duration } = pure.personFearOf(body, 'recoils', RATE)
    for (const joint of ['ankleL', 'ankleR']) expect(placeOf(frames.at(-1)!, joint)[2]! + pure.personRecoilAt(duration) - placeOf(frames[0]!, joint)[2]!).toBeLessThan(-0.25)
  })

  it('cowers with its head low', () => {
    for (const frame of framesOf('cowers')) expect(placeOf(frame, 'head')[1]!).toBeLessThan(1.15)
  })

  it.each(['cowers', 'begs'] as const)('%s stays before the wall behind it', (fear) => {
    for (const frame of framesOf(fear)) for (let n = 2; n < frame.position.length; n += 3) expect(frame.position[n]!).toBeGreaterThan(-pure.PERSON_FEAR_WALL[fear])
  })
})
