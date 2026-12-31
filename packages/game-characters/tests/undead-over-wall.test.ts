import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'
import { WALL_LIMBS, depthInWall, overTopOf } from '../src/skeleton/wall-clearance'

const bodyOf = (stature: number, sex: 'male' | 'female', build: number): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build }))
const body = bodyOf(1.76, 'male', 1)
const proneOf = (skeleton: pure.Skeleton): pure.MixablePose => {
  const clip = pure.ground.groundAnimationsOf(skeleton).find((one) => one.id === 'prone_idle')!
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, clip), 0, pose)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, clip, 0, posed)
  return pure.limpFaceDown(skeleton, pure.mixablePoseOf(skeleton, posed))
}
const overOf = (skeleton: pure.Skeleton): pure.UndeadRiseFrames => pure.overWallFramesOf(skeleton, pure.undeadStancesOf(skeleton)[0]!, proneOf(skeleton))
const standing = pure.undeadStancesOf(body)[0]!
const prone = proneOf(body)
/** The wall of the test room, and what its plaster may take of a sleeve or a trouser leg. */
const [HALF, GIVES] = [0.1, 0.012]
const jointOf = (skeleton: pure.Skeleton, pose: pure.MixablePose, name: string): readonly number[] => [...pose.position.slice(skeleton.index.get(name)! * 3, skeleton.index.get(name)! * 3 + 3)]

/** Degrees the bone of `joint` turns at most between two frames next to each other, as its chest sees it (`from` a joint of the trunk), up to `until` seconds, and when. */
const snapOf = (skeleton: pure.Skeleton, frames: readonly pure.MixablePose[], joint: string, from: string, secondsAt: (k: number) => number, until: number): readonly [degrees: number, seconds: number] => {
  const seenOf = ({ orientation }: pure.MixablePose): readonly number[] => {
    const [a, b] = [skeleton.index.get(from)! * 4, skeleton.index.get(joint)! * 4]
    const [x, y, z, w] = [-orientation[a]!, -orientation[a + 1]!, -orientation[a + 2]!, orientation[a + 3]!]
    const [p, q, r, s] = [orientation[b]!, orientation[b + 1]!, orientation[b + 2]!, orientation[b + 3]!]
    return [w * p + x * s + y * r - z * q, w * q - x * r + y * s + z * p, w * r + x * q - y * p + z * s, w * s - x * p - y * q - z * r]
  }
  let [most, at] = [0, 0]
  for (let k = 1; k < frames.length && secondsAt(k) <= until; k++) {
    const [was, now] = [seenOf(frames[k - 1]!), seenOf(frames[k]!)]
    const turn = (360 / Math.PI) * Math.acos(Math.min(1, Math.abs(was.reduce((sum, value, n) => sum + value * now[n]!, 0))))
    if (turn > most) [most, at] = [turn, secondsAt(k)]
  }
  return [most, at]
}
/** At 40 frames a second: some 750 degrees a second. The one pushed over throws its arms across in 0.16 s, which is 94 degrees of its shoulder. */
const [SNAPS, THROWS] = [19, 21]
const LIMB_BONES = [['shoulder', 'thoracic'], ['elbow', 'thoracic'], ['hip', 'pelvis'], ['knee', 'pelvis']] as const

describe('over a low wall', () => {
  const { frames, duration } = overOf(body)
  const secondsAt = (k: number): number => (k / (frames.length - 1)) * duration
  it.each([['average', 1.76, 'male', 1], ['short', 1.58, 'female', 1], ['tall', 1.88, 'male', 1]] as const)('no limb goes into the wall, flesh and all: %s', (_, stature, sex, build) => {
    const skeleton = bodyOf(stature, sex, build)
    const over = overOf(skeleton)
    for (const top of [0.9, 0.95, 1]) over.frames.forEach((frame, k) => {
      const seconds = secondsAt(k)
      const wall = { along: pure.overWallAlongAt(seconds), half: HALF, height: top - pure.overWallLiftAt(seconds, top) }
      for (const side of ['L', 'R']) for (const [from, to, atFrom, atTo] of WALL_LIMBS.flat()) {
        const [a, b] = [jointOf(skeleton, frame, from + side), jointOf(skeleton, frame, to + side)]
        for (let share = 0; share <= 1; share += 0.05) {
          const deep = depthInWall(a[1]! + (b[1]! - a[1]!) * share, a[2]! + (b[2]! - a[2]!) * share, atFrom + (atTo - atFrom) * share, wall)
          expect(deep, `${from}-${to} ${side} at ${seconds.toFixed(2)} s, wall of ${top}`).toBeLessThan(GIVES)
        }
      }
    })
  })
  it.each([['average', 1.76, 'male'], ['short', 1.58, 'female'], ['tall', 1.88, 'male']] as const)('lies on the top as long as it is over it, belly first and then its thighs: no air under it: %s', (_, stature, sex) => {
    const skeleton = bodyOf(stature, sex, 1)
    const { volume } = pure.ground.groundOf(skeleton)
    overOf(skeleton).frames.forEach((frame, k) => {
      const seconds = secondsAt(k)
      if (seconds < 0.98 || seconds > 1.5) return
      const over = overTopOf(volume, frame, { along: pure.overWallAlongAt(seconds), half: HALF, height: pure.OVER_WALL_HEIGHT })
      expect(over, `at ${seconds.toFixed(2)} s`).toBeLessThan(0.02)
      expect(over, `at ${seconds.toFixed(2)} s`).toBeGreaterThan(-0.045)
    })
  })
  it.each([['average', 1.76, 'male'], ['short', 1.58, 'female'], ['tall', 1.9, 'male']] as const)('its limbs are on their way before the wall is: none snaps over it: %s', (_, stature, sex) => {
    const skeleton = bodyOf(stature, sex, 1)
    const over = overOf(skeleton).frames
    for (const [bone, from] of LIMB_BONES) for (const side of ['L', 'R']) {
      const [degrees, seconds] = snapOf(skeleton, over, bone + side, from, secondsAt, duration)
      expect(degrees, `${bone}${side} at ${seconds.toFixed(3)} s`).toBeLessThan(SNAPS)
    }
  })
  it('goes down curled up: its knees bent from when its hips are past the wall until it is on its shoulders', () => {
    const slots = ['L', 'R'].map((side) => pure.poseSlot(body, `knee${side}`, 'flexion'))
    frames.forEach((frame, k) => {
      if (secondsAt(k) < 1.38 || secondsAt(k) > 1.95) return
      for (const slot of slots) expect(frame.angles[slot], `at ${secondsAt(k).toFixed(2)} s`).toBeGreaterThan(50)
    })
  })
  it('its bones stay over the top', () => {
    frames.forEach((frame, k) => {
      const along = pure.overWallAlongAt(secondsAt(k))
      for (const [from, to] of [['pelvis', 'thoracic'], ['thoracic', 'head']] as const) {
        const [a, b] = [jointOf(body, frame, from), jointOf(body, frame, to)]
        for (let share = 0; share <= 1; share += 0.05) if (Math.abs(a[2]! + (b[2]! - a[2]!) * share + along) < HALF) expect(a[1]! + (b[1]! - a[1]!) * share, `${from}-${to} at ${secondsAt(k).toFixed(2)} s`).toBeGreaterThan(pure.OVER_WALL_HEIGHT + 0.06)
      }
    })
  })
  it('goes down in one fall: the head never stops between the top and the floor', () => {
    const heads = frames.map((frame) => jointOf(body, frame, 'head')[1]!)
    const down = heads.findIndex((height) => height < 0.3)
    // from where its hips are past the wall
    const from = frames.findIndex((_, k) => pure.overWallAlongAt(secondsAt(k)) > 2 * HALF)
    expect(secondsAt(down) - secondsAt(from)).toBeLessThan(0.65)
    for (let k = from; k < down; k++) expect(heads[k]! - heads[k + 1]!, `at ${secondsAt(k).toFixed(2)} s`).toBeGreaterThan(0)
    // its feet come down after it, and it lies half a second later
    const feet = frames.map((frame) => Math.max(jointOf(body, frame, 'ankleL')[1]!, jointOf(body, frame, 'ankleR')[1]!))
    const lies = feet.reduce((last, height, k) => (height > 0.35 ? k : last), -1)
    expect(lies).toBeGreaterThan(down)
    expect(secondsAt(lies) - secondsAt(down)).toBeLessThan(0.6)
  })
  it('its chest stays where it hit the floor: it does not slide on from the wall', () => {
    const chestAt = (k: number): readonly [number, number] => {
      const [x, , z] = jointOf(body, frames[k]!, 'thoracic')
      return [x! + pure.overWallAsideAt(secondsAt(k)), z! + pure.overWallAlongAt(secondsAt(k))]
    }
    const down = frames.findIndex((_, k) => secondsAt(k) >= pure.OVER_WALL_DOWN)
    const [x, z] = chestAt(down)
    for (let k = down; k < frames.length; k++) expect(Math.hypot(chestAt(k)[0] - x, chestAt(k)[1] - z), `at ${secondsAt(k).toFixed(2)} s`).toBeLessThan(0.07)
  })
  it('ends as the others lie', () => {
    expect(jointOf(body, frames.at(-1)!, 'head')[1]).toBeCloseTo(jointOf(body, prone, 'head')[1]!, 2)
  })
})

describe('onto its face', () => {
  const { frames } = pure.undeadFrontFallOf(body, standing, prone, 30)
  it('is on the floor all the way and goes through its poses without a stop', () => {
    for (const frame of frames) expect(Math.abs(frame.low)).toBeLessThan(1e-6)
    const heights = frames.map((frame) => jointOf(body, frame, 'head')[1]!)
    const down = heights.findIndex((height) => height < 0.3)
    for (let k = 4; k < down - 2; k++) expect(heights[k]! - heights[k + 1]!).toBeGreaterThan(0)
  })
  it('never moves both arms alike', () => {
    const changesOf = (joint: string): readonly number[] => frames.slice(1).map((frame, k) => frame.angles[pure.poseSlot(body, joint, 'flexion')]! - frames[k]!.angles[pure.poseSlot(body, joint, 'flexion')]!)
    for (const joint of ['shoulder', 'elbow']) {
      const [left, right] = [changesOf(`${joint}L`), changesOf(`${joint}R`)]
      const [ml, mr] = [left, right].map((values) => values.reduce((sum, value) => sum + value, 0) / values.length) as [number, number]
      const [ll, rr, lr] = left.reduce(([a, b, c], value, k) => [a + (value - ml) ** 2, b + (right[k]! - mr) ** 2, c + (value - ml) * (right[k]! - mr)] as const, [0, 0, 0] as readonly [number, number, number])
      expect(lr / Math.sqrt(ll * rr), joint).toBeLessThan(0.9)
    }
  })
  it('goes over on its knees, not on its hands', () => {
    const { volume } = pure.ground.groundOf(body)
    const knees = (['kneeL', 'kneeR'] as const).map(pure.ground.partIndex)
    frames.forEach((frame, k) => {
      const seconds = (k / (frames.length - 1)) * 1.5
      if (seconds > 0.75 && seconds < 1) expect(pure.ground.lowestOfParts(volume, frame as unknown as pure.PosedSkeleton, knees, new Float64Array(3)), `at ${seconds.toFixed(2)} s`).toBeLessThan(0.02)
    })
  })
})

describe('pushed over it by the ones behind', () => {
  const [, way] = pure.OVER_WALL_WAYS
  const backOf = (skeleton: pure.Skeleton): pure.MixablePose => {
    const clip = pure.ground.groundAnimationsOf(skeleton).find((one) => one.id === 'knockout_back')!
    const compiled = pure.compileSequence(skeleton, clip)
    const lasts = compiled.times.at(-1)!
    const [posed, pose] = [pure.createPosedSkeleton(skeleton), pure.createPose(skeleton)]
    pure.samplePose(compiled, lasts, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, clip, lasts, posed)
    return pure.limpFaceUp(skeleton, pure.mixablePoseOf(skeleton, posed))
  }
  const rollOf = (skeleton: pure.Skeleton) => pure.overWallFramesOf(skeleton, pure.undeadStancesOf(skeleton)[0]!, backOf(skeleton), 101, 1)
  const BODIES = [['average', 1.76, 'male'], ['short', 1.58, 'female'], ['tall', 1.88, 'male']] as const
  const lookAt = (skeleton: pure.Skeleton, frame: pure.MixablePose, axis: number): number => {
    const [a, b] = [jointOf(skeleton, frame, 'pelvis'), jointOf(skeleton, frame, 'thoracic')]
    return b[axis]! - a[axis]!
  }
  it.each(BODIES)('no limb goes into the wall: %s', (_, stature, sex) => {
    const skeleton = bodyOf(stature, sex, 1)
    const { frames } = rollOf(skeleton)
    for (const top of [0.9, 0.95, 1]) frames.forEach((frame, k) => {
      const seconds = (k / (frames.length - 1)) * way!.seconds
      const wall = { along: way!.alongAt(seconds), half: HALF, height: top - pure.overWallLiftAt(seconds, top, 1) }
      for (const side of ['L', 'R']) for (const [from, to, atFrom, atTo] of WALL_LIMBS.flat()) {
        const [a, b] = [jointOf(skeleton, frame, from + side), jointOf(skeleton, frame, to + side)]
        for (let share = 0; share <= 1; share += 0.05) expect(depthInWall(a[1]! + (b[1]! - a[1]!) * share, a[2]! + (b[2]! - a[2]!) * share, atFrom + (atTo - atFrom) * share, wall), `${from}-${to} ${side} at ${seconds.toFixed(2)} s, wall of ${top}`).toBeLessThan(GIVES)
      }
      const head = jointOf(skeleton, frame, 'head')
      expect(depthInWall(head[1]!, head[2]!, 0.09, wall), `head at ${seconds.toFixed(2)} s`).toBeLessThan(GIVES)
    })
  })
  it.each(BODIES)('no arm snaps over the wall: %s', (_, stature, sex) => {
    const skeleton = bodyOf(stature, sex, 1)
    const { frames } = rollOf(skeleton)
    for (const [bone, from] of LIMB_BONES) for (const side of ['L', 'R']) {
      const [degrees, seconds] = snapOf(skeleton, frames, bone + side, from, (k) => (k / (frames.length - 1)) * way!.seconds, way!.seconds)
      expect(degrees, `${bone}${side} at ${seconds.toFixed(3)} s`).toBeLessThan(THROWS)
    }
  })
  it.each(BODIES)('it goes round over its head, touching the floor from its shoulders on, and ends on its back: %s', (_, stature, sex) => {
    const skeleton = bodyOf(stature, sex, 1)
    const { frames } = rollOf(skeleton)
    const secondsAt = (k: number): number => (k / (frames.length - 1)) * way!.seconds
    // the trunk points up, ahead, down, back to the wall and lies: all the way round
    let turned = 0
    let was = Math.atan2(lookAt(skeleton, frames[0]!, 2), lookAt(skeleton, frames[0]!, 1))
    for (const frame of frames) {
      const now = Math.atan2(lookAt(skeleton, frame, 2), lookAt(skeleton, frame, 1))
      turned += Math.atan2(Math.sin(now - was), Math.cos(now - was))
      was = now
    }
    expect((turned * 180) / Math.PI).toBeGreaterThan(200)
    const { volume } = pure.ground.groundOf(skeleton)
    frames.forEach((frame, k) => {
      if (process.env.SHOW && k % 10 === 0) console.log('R', secondsAt(k).toFixed(2), pure.ground.lowestOf(volume, frame as unknown as pure.PosedSkeleton).toFixed(3), JSON.stringify(jointOf(skeleton, frame, 'pelvis').map((v) => +v.toFixed(2))))
      if (secondsAt(k) > 1.36) expect(Math.abs(pure.ground.lowestOf(volume, frame as unknown as pure.PosedSkeleton)), `at ${secondsAt(k).toFixed(2)} s`).toBeLessThan(0.02)
    })
    if (process.env.SHOW) console.log('BACK', JSON.stringify(jointOf(skeleton, backOf(skeleton), 'pelvis').map((v) => +v.toFixed(3))))
    expect(jointOf(skeleton, frames.at(-1)!, 'head')[1]).toBeCloseTo(jointOf(skeleton, backOf(skeleton), 'head')[1]!, 2)
  })
})
