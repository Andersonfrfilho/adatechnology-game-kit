import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const RATE = 30
const bodyOf = (stature: number, sex: 'male' | 'female'): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
const BODIES = [['short', 1.6, 'female'], ['average', 1.76, 'male'], ['tall', 1.9, 'male']] as const

describe('a dead body that eats on its knees', () => {
  it.each(BODIES)('is carried by its knees all the way round, never by its hands: %s', (_, stature, sex) => {
    const body = bodyOf(stature, sex)
    const { volume } = pure.ground.groundOf(body)
    const point = new Float64Array(3)
    const lowestOf = (frame: pure.MixablePose, ...parts: readonly pure.ground.GroundPart[]): number => pure.ground.lowestOfParts(volume, frame as unknown as pure.PosedSkeleton, parts.map(pure.ground.partIndex), point)
    const pelvis = body.index.get('pelvis')! * 3 + 1
    for (const isMirrored of [false, true]) {
      const { frames } = pure.undeadFeedingOf(body, RATE, isMirrored)
      frames.forEach((frame, k) => {
        const at = `at ${(k / RATE).toFixed(2)} s`
        for (const knee of ['kneeL', 'kneeR'] as const) expect(Math.abs(lowestOf(frame, knee)), `${knee} ${at}`).toBeLessThan(0.02)
        for (const side of ['L', 'R'] as const) expect(lowestOf(frame, `elbow${side}`, `forearm${side}`, `hand${side}`, `fingers${side}`), `arm ${side} ${at}`).toBeGreaterThan(-0.002)
        if (k > 0) expect(Math.abs(frame.position[pelvis]! - frames[k - 1]!.position[pelvis]!) * RATE, `pelvis ${at}, m/s`).toBeLessThan(0.3)
      })
      // down to a body that lies there, not to the floor under it
      const face = Math.min(...frames.map((frame) => lowestOf(frame, 'head')))
      expect(face).toBeGreaterThan(0.15)
      expect(face).toBeLessThan(0.3)
    }
  })
  it.each(BODIES)('no arm snaps as the floor stops it or lets it go: %s', (_, stature, sex) => {
    const body = bodyOf(stature, sex)
    const { frames } = pure.undeadFeedingOf(body, RATE)
    for (const joint of ['shoulderL', 'shoulderR', 'elbowL', 'elbowR']) {
      const slot = pure.poseSlot(body, joint, 'flexion')
      for (let k = 1; k < frames.length; k++) expect(Math.abs(frames[k]!.angles[slot]! - frames[k - 1]!.angles[slot]!), `${joint} at ${(k / RATE).toFixed(2)} s`).toBeLessThan(10)
    }
  })
})
