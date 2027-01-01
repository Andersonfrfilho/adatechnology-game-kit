import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

// The legs of a blow of the whole body snapped (2026-12-31): the knee of the standing leg went 126 mm in a frame as the heel came up all at once, and the other 73 to 92 as its foot left the floor and came down.
const FRAME = 1 / 60
/** No joint of the legs goes farther than this in a frame, metres: what is asked of the blow with the butt at 60 frames a second. */
const MOST = 0.06
/** The ball of the standing foot stays this near to where it stood, metres. */
const STAYS = 0.001
/** When the blow's parts go and come back, seconds, and how far: the butt stroke of the pump guns (`LONG_GUNS`' `butt` and `LUNGE` of `game-weapons-three`). */
const STROKE = { out: [0.1, 0.476], back: [0.628, 0.906], follow: [0.887, 1.031], goes: [0.124, 0.436], comes: [0.608, 0.978], seconds: 1.05, turn: 0.95, ahead: 0.467, drop: 0.027, stride: 0.5 } as const
/** A target out of reach: the body is taken this far along the way of the blow (`LUNGE_REACH.step`), metres, and no joint then goes farther than this in a frame. */
const STEP = 0.2, MOST_WITH_STEP = 0.1
/** The body stands bladed to the blow, radians. */
const BLADE = 0.99

const share = ([from, to]: readonly [number, number], at: number): number => Math.min(1, Math.max(0, (at - from) / (to - from)))
const smooth = (x: number): number => x * x * (3 - 2 * x)
const bodyOf = (sex: 'male' | 'female') => pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: sex === 'male' ? 1.7585 : 1.6266, age: 30 }))

/** The shares of the stroke at `time`, `room` of it, with `rear` the foot that passes. */
const sharesAt = (time: number, room: number, rear: 'L' | 'R') => {
  const gone = smooth(share(STROKE.goes, time)) * (1 - smooth(share(STROKE.comes, time)))
  return { turn: STROKE.turn * gone * (rear === 'L' ? -1 : 1), ahead: STROKE.ahead * room * gone, drop: STROKE.drop * gone, stride: (STROKE.stride * (1 + room)) / 2, out: share(STROKE.out, time), back: share(STROKE.back, time), follow: share(STROKE.follow, time) }
}

type Stroke = { readonly sex: 'male' | 'female'; readonly rear: 'L' | 'R'; readonly room: number; /** How far the body is taken along with it, metres. */ readonly step?: number; /** The trunk turned until this many frames before: the feet are still held where they were, or one is in the middle of its step. */ readonly turned?: number }

/** The stroke frame by frame: the farthest a knee or an ankle goes in one, and how far the standing foot gets off its place before it follows. */
const struck = ({ sex, rear, room, step = 0, turned = -1 }: Stroke) => {
  const skeleton = bodyOf(sex)
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton)
  const lunge = pure.createStrikeLunge(skeleton), footing = pure.createFooting(skeleton)
  const way: [number, number] = [Math.sin(BLADE) * (rear === 'L' ? -1 : 1), Math.cos(BLADE)]
  const frame = { x: 0, z: 0, yaw: 0 }
  const joints = ['kneeL', 'kneeR', 'ankleL', 'ankleR'].map((id) => skeleton.index.get(id)! * 3)
  const ball = skeleton.index.get(rear === 'L' ? 'toesR' : 'toesL')! * 3
  const was = new Float64Array(joints.length * 3), stood = new Float64Array(2)
  const seen = { farthest: 0, slid: 0 }
  const before = turned < 0 ? 2 : 40
  for (let i = -before; i <= Math.ceil(STROKE.seconds / FRAME) + 2; i++) {
    const time = i * FRAME, strikes = time >= 0 && time <= STROKE.seconds
    if (turned >= 0 && i < -turned) frame.yaw += 0.02
    const gone = step * smooth(share(STROKE.goes, time)), cy = Math.cos(frame.yaw), sy = Math.sin(frame.yaw)
    frame.x = gone * (way[0] * cy + way[1] * sy)
    frame.z = gone * (way[1] * cy - way[0] * sy)
    pose.fill(0)
    pure.poseSkeleton(skeleton, pose, posed)
    const lower = footing.step(posed, frame, { mode: strikes ? 'other' : 'stands', crouched: false, toward: 0, slant: 0 }, FRAME)
    pose[1] = posed.angles[1]! - lower
    pure.poseSkeleton(skeleton, pose, posed, false)
    if (strikes) lunge.lay(pose, posed, frame, way, rear, sharesAt(time, room, rear))
    else lunge.end()
    footing.lay(pose, posed, frame)
    const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
    const worldX = (at: number): number => frame.x + posed.position[at]! * c + posed.position[at + 2]! * s
    const worldZ = (at: number): number => frame.z - posed.position[at]! * s + posed.position[at + 2]! * c
    joints.forEach((at, k) => {
      const x = worldX(at), y = posed.position[at + 1]!, z = worldZ(at)
      if (i >= 0) seen.farthest = Math.max(seen.farthest, Math.hypot(x - was[k * 3]!, y - was[k * 3 + 1]!, z - was[k * 3 + 2]!))
      was.set([x, y, z], k * 3)
    })
    if (i === 0) stood.set([worldX(ball), worldZ(ball)])
    if (i > 0 && time < STROKE.follow[0]) seen.slid = Math.max(seen.slid, Math.hypot(worldX(ball) - stood[0]!, worldZ(ball) - stood[1]!))
  }
  return seen
}

const BODIES = (['male', 'female'] as const).flatMap((sex) => (['L', 'R'] as const).map((rear) => ({ sex, rear })))

describe('the legs of a blow of the whole body', () => {
  it.each(BODIES)('go and come back without a snap: $sex, $rear behind', ({ sex, rear }) => {
    for (const room of [1, 0.6, 0.25]) {
      const { farthest, slid } = struck({ sex, rear, room })
      expect(farthest, `room ${room}: ${(farthest * 1000).toFixed(0)} mm in a frame`).toBeLessThanOrEqual(MOST)
      expect(slid, `room ${room}: the standing foot ${(slid * 1000).toFixed(1)} mm off`).toBeLessThan(STAYS)
    }
  })

  it.each(BODIES)('are not let go of when the body steps farther than they reach: $sex, $rear behind', ({ sex, rear }) => {
    for (const step of [STEP * 0.3, STEP]) {
      const { farthest } = struck({ sex, rear, room: 1, step })
      expect(farthest, `a step of ${step} m: ${(farthest * 1000).toFixed(0)} mm in a frame`).toBeLessThanOrEqual(MOST_WITH_STEP)
    }
  })

  it.each(BODIES)('take over from feet still held where they stood: $sex, $rear behind', ({ sex, rear }) => {
    for (let turned = 0; turned <= 24; turned += 2) {
      const { farthest } = struck({ sex, rear, room: 1, turned })
      expect(farthest, `turned until ${turned} frames before: ${(farthest * 1000).toFixed(0)} mm in a frame`).toBeLessThanOrEqual(MOST)
    }
  })
})

/** Boxed doubles, bytes a frame; one Float64Array of a pose would be ~1.5 KB (measured as in `footing-alloc.test.ts`). */
const BYTES_PER_FRAME = 700
const WARM = 3000, MEASURED = 100, WINDOWS = 41

it('allocates nothing a frame', () => {
  setFlagsFromString('--expose-gc')
  setFlagsFromString('--no-concurrent-recompilation')
  const collect = runInNewContext('gc') as () => void
  const skeleton = bodyOf('male')
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), lunge = pure.createStrikeLunge(skeleton)
  const frame = { x: 0, z: 0, yaw: 0 }, way: [number, number] = [Math.sin(BLADE), Math.cos(BLADE)]
  const shares = Array.from({ length: 62 }, (_, i) => sharesAt(i * FRAME, 1, 'R'))
  const run = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      pose.fill(0)
      lunge.lay(pose, posed, frame, way, 'R', shares[i % shares.length]!)
    }
  }
  const held = (): number => process.memoryUsage().heapUsed + process.memoryUsage().arrayBuffers
  run(WARM)
  const windows = Array.from({ length: WINDOWS }, () => {
    collect()
    const before = held()
    run(MEASURED)
    return (held() - before) / MEASURED
  })
  const perFrame = windows.sort((one, other) => one - other)[WINDOWS >> 1]!
  expect(perFrame, `${perFrame.toFixed(0)} bytes a frame`).toBeLessThan(BYTES_PER_FRAME)
}, 30_000) // 3 s here, past the 5 s of the default on the runners
