import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A change of clip rests the mixed body on the floor by how high its lowest point is (`MixablePose.low`). A clip that wrote that down before the last of its work, or a body that lies on a wall with its
 * arms still late, sank a fifth of a metre into the wall within four frames.
 */
const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const { volume } = pure.ground.groundOf(body)
const standing = pure.undeadStancesOf(body)[0]!
const lying = (() => {
  const clip = pure.ground.groundAnimationsOf(body).find((one) => one.id === 'prone_idle')!
  const [posed, pose] = [pure.createPosedSkeleton(body), pure.createPose(body)]
  pure.samplePose(pure.compileSequence(body, clip), 0, pose)
  pure.poseSkeleton(body, pose, posed, false)
  pure.ground.placeGroundFrame(volume, clip, 0, posed)
  return pure.limpFaceDown(body, pure.mixablePoseOf(body, posed))
})()
const overs = pure.OVER_WALL_WAYS.map((way, n) => ({ way, ...pure.overWallFramesOf(body, standing, lying, 101, n) }))

describe('a dead body off the floor', () => {
  const clips = { brake: pure.undeadBrakeOf(body), lunge: pure.undeadLungeOf(body), hauls: pure.undeadClimbOf(body, 'hauls'), over: overs[0]!, rolled: overs[1]! }
  it.each(Object.entries(clips))('each frame knows how high its lowest point is: %s', (_, { frames }) => {
    frames.forEach((frame, k) => expect(Math.abs(frame.low - pure.ground.lowestOf(volume, frame as unknown as pure.PosedSkeleton)), `frame ${k}`).toBeLessThan(0.002))
  })
  it.each([[0, 0.5], [0, 0.9], [1, 0.3], [1, 0.45], [1, 0.6]] as const)('goes over onto the wall without sinking into it as it leaves its run: way %i from %f s', (n, from) => {
    const { frames, way } = overs[n]!
    const at = (seconds: number): pure.MixablePose => frames[Math.min(frames.length - 1, Math.round((seconds / way.seconds) * (frames.length - 1)))]!
    const out = pure.createMixablePose(body)
    let before: number | undefined
    for (let since = 0; since < pure.UNDEAD_FOLLOW_SECONDS; since += 1 / 60) {
      const sample = at(from + since)
      pure.undeadFollow(body, standing, sample, since, out)
      const high = out.position[1]!
      if (sample.low > 0.3) expect(high - Math.min(sample.position[1]!, standing.position[1]!), `${since.toFixed(2)} s into it`).toBeGreaterThan(-0.06)
      if (before !== undefined) expect(Math.abs(high - before) * 60, `m/s at ${since.toFixed(2)} s`).toBeLessThan(4.5)
      before = high
    }
  })
})
