import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'
import { ELEMENT_STRIDE, partIndex } from '../src/skeleton/ground/volume'

const SIDES = { back: [0, -1], left: [1, 0], right: [-1, 0] } as const
/** How far a point may be from the motion the drawing plays (m), on the body the tracks were read from and on others: the trunk and the legs; an arm (a fall's variety swings it) further. */
const WITHIN = { core: 0.1, arm: 0.15 }
/** Another adult's fall and rise go by a clock of their own: this far for the few hundredths of a second it is ahead or behind (the last push of the rise), and no further than `LYING` once it lies. */
const OTHERS = 0.35
const LYING = 0.05
const HZ = 30
/** Seconds of the way up from its face in which the drawing fades from where it lay into the rise. */
const FADES = 0.3
type Placed = Pick<pure.PosedSkeleton, 'position' | 'orientation'>

/** The middle of the head as the floor knows it (the ellipsoid of `GroundVolume`). */
const headOf = (body: pure.Skeleton, posed: Placed): readonly number[] => {
  const { elements, count } = pure.ground.groundOf(body).volume
  let r = 0
  while (r < count * ELEMENT_STRIDE && elements[r + 13] !== partIndex('head')) r += ELEMENT_STRIDE
  const j = elements[r]!
  const [x, y, z] = [elements[r + 1]!, elements[r + 2]!, elements[r + 3]!]
  const [a, b, c, w] = [0, 1, 2, 3].map((k) => posed.orientation[j * 4 + k]!) as [number, number, number, number]
  const [tx, ty, tz] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)]
  return [posed.position[j * 3]! + x + w * tx + b * tz - c * ty, posed.position[j * 3 + 1]! + y + w * ty + c * tx - a * tz, posed.position[j * 3 + 2]! + z + w * tz + a * ty - b * tx]
}
const pointOf = (body: pure.Skeleton, posed: Placed, id: string): readonly number[] => {
  if (id === 'head') return headOf(body, posed)
  const j = body.index.get(id)! * 3
  return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
}

describe('where a body knocked down is (`KNOCKOUT_BODIES`)', () => {
  it.each([
    [{ sex: 'male', stature: 1.75, age: 30 }, true],
    [{ sex: 'female', stature: 1.6, age: 30 }, false],
    [{ sex: 'male', stature: 1.9, age: 30 }, false],
  ] as const)('is where the fall and the rise have it, on %j', (measures, isTheirs) => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf(measures))
    const volume = pure.ground.groundOf(body).volume
    const scale = measures.stature / pure.KNOCKOUT_BODY_STATURE
    const pose = pure.createPose(body)
    const posed = pure.createPosedSkeleton(body)
    const said = new Float64Array(pure.KNOCKOUT_BODY_POINTS.length * 3)
    const compare = (name: string, animation: pure.ground.GroundAnimation, at: number, isStill = false): void => {
      pure.poseSkeleton(body, pose, posed, false)
      pure.ground.placeGroundFrame(volume, animation, at, posed)
      pure.KNOCKOUT_BODY_POINTS.forEach((id, n) => {
        const [x, y, z] = pointOf(body, posed, id) as [number, number, number]
        const off = Math.hypot(x - said[n * 3]! * scale, y - said[n * 3 + 1]! * scale, z - said[n * 3 + 2]! * scale)
        expect(off, `${name}: ${id}`).toBeLessThan(!isTheirs ? (isStill ? LYING : OTHERS) : /elbow|wrist/.test(id) ? WITHIN.arm : WITHIN.core)
      })
    }
    for (const side of Object.keys(SIDES) as (keyof typeof SIDES)[]) {
      const plan = pure.fallOf(body, { cause: 'knockout', direction: SIDES[side], energy: 1 })!
      const motion = pure.fallMotionOf(body, plan)
      const clipOf = (id: string): pure.ground.GroundAnimation => pure.ground.groundAnimationsOf(body).find((one) => one.id === id)!
      const [down, up] = [clipOf(plan.down), clipOf(pure.KNOCKOUT_CLIPS[side].up)]
      const heightAt = (seconds: number): number => {
        const at = motion.sample(seconds, pose)
        pure.poseSkeleton(body, pose, posed, false)
        pure.ground.placeGroundFrame(volume, down, at, posed)
        return pointOf(body, posed, 'pelvis')[1]!
      }
      const standing = heightAt(0)
      let start = 0
      while (heightAt(start) >= 0.9 * standing) start += 1 / 60
      for (let t = start; t < motion.settle + 0.2; t += 1 / HZ) {
        pure.bodyTrackAt(pure.KNOCKOUT_BODIES[side].fall, t - start, said)
        compare(`${side}, falling for ${(t - start).toFixed(2)} s`, down, motion.sample(t, pose), t >= motion.settle)
      }
      const rise = pure.compileSequence(body, up)
      for (let t = 0; t < up.duration; t += 1 / HZ) {
        pure.bodyTrackAt(pure.KNOCKOUT_BODIES[side].rise, t, said)
        pure.samplePose(rise, t, pose)
        compare(`${side}, rising for ${t.toFixed(2)} s`, up, t)
      }
    }
  }, 600_000)

  it('face down (`PRONE_BODY`), is where the dead fall and rise', () => {
    const body = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: pure.KNOCKOUT_BODY_STATURE, age: 30 }))
    const lastOf = (id: string): pure.MixablePose => {
      const clip = pure.ground.groundAnimationsOf(body).find((one) => one.id === id)!
      const [pose, posed, at] = [pure.createPose(body), pure.createPosedSkeleton(body), clip.duration - 1e-6]
      pure.samplePose(pure.compileSequence(body, clip), at, pose)
      pure.poseSkeleton(body, pose, posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, clip, at, posed)
      return pure.mixablePoseOf(body, posed)
    }
    const lying = { back: pure.limpFaceUp(body, lastOf('knockout_back')), left: pure.limpOnSide(body, lastOf('knockout_left'), 'L'), right: pure.limpOnSide(body, lastOf('knockout_right'), 'R'), prone: pure.limpFaceDown(body, lastOf('prone_idle')) }
    const standing = pure.undeadStancesOf(body)[0]!
    const said = new Float64Array(pure.KNOCKOUT_BODY_POINTS.length * 3)
    const compare = (name: string, frame: pure.MixablePose, track: pure.BodyTrack, seconds: number): void => {
      pure.bodyTrackAt(track, seconds, said)
      pure.KNOCKOUT_BODY_POINTS.forEach((id, n) => {
        const off = Math.hypot(...pointOf(body, frame, id).map((v, axis) => v - said[n * 3 + axis]!))
        expect(off, `${name} for ${seconds.toFixed(2)} s: ${id}`).toBeLessThan(/elbow|wrist/.test(id) ? WITHIN.arm : WITHIN.core)
      })
    }
    const fall = pure.undeadFrontFallOf(body, standing, lying.prone, 60)
    const high = pointOf(body, fall.frames[0]!, 'pelvis')[1]!
    const down = fall.frames.slice(fall.frames.findIndex((frame) => pointOf(body, frame, 'pelvis')[1]! < 0.9 * high))
    down.forEach((frame, k) => compare('falling', frame, pure.PRONE_BODY.fall, (k * fall.duration) / (fall.frames.length - 1)))
    const seconds = pure.undeadRiseSecondsOf('hauled')
    const { frames } = pure.undeadRisesOf(body, lying, standing, Math.round(seconds * HZ)).front
    frames.forEach((frame, k) => {
      const at = (k * seconds) / (frames.length - 1)
      if (at > FADES) compare('rising', frame, pure.PRONE_BODY.rise, at)
    })
  }, 120_000)

  it('lies head away from where it stood, the feet about there; to the right it is to the left across the body', () => {
    const { back, left, right } = pure.KNOCKOUT_BODIES
    const at = (track: pure.BodyTrack, id: (typeof pure.KNOCKOUT_BODY_POINTS)[number]): readonly number[] => track[track.length - 1]!.slice(1 + pure.KNOCKOUT_BODY_POINTS.indexOf(id) * 3).slice(0, 3)
    expect(at(back.fall, 'head')[2]).toBeCloseTo(-1.33, 1)
    expect(at(left.fall, 'head')[0]).toBeCloseTo(1.4, 1)
    expect(at(right.fall, 'kneeR')).toEqual([-at(left.fall, 'kneeL')[0]!, ...at(left.fall, 'kneeL').slice(1)])
  })
})
