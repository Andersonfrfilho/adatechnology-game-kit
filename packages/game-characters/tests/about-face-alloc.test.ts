/** The about-face lays its frame with no allocation (`skeleton/about-face.ts`), measured alone, once tiered up (as `strike-stoop-alloc.test.ts`). */
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** Heap a tiered-up frame may touch, bytes: boxed doubles. One Float64Array of a pose would be ~1.5 KB. */
const BYTES_PER_FRAME = 700
const WARM = 20_000
/** Frames of a window, and windows measured, the middle one counts (`strike-stoop-alloc.test.ts`). */
const MEASURED = 100
const WINDOWS = 41
const held = (): number => {
  const { heapUsed, arrayBuffers } = process.memoryUsage()
  return heapUsed + arrayBuffers
}

it('allocates nothing a frame', () => {
  setFlagsFromString('--expose-gc')
  const collect = runInNewContext('gc') as () => void
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
  const start = pure.createPose(skeleton), pose = start.slice()
  const face = pure.createAboutFace(), body = pure.createAboutFaceBody(skeleton)
  let clock = 0
  const run = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      if (!face.active) {
        clock += 1
        face.press(clock, true, 1)
        face.press(clock + 0.1, true, 1)
        face.gather(body.begin(start, 1, false))
      }
      face.step(1e-3)
      pose.set(start)
      body.lay(pose, face)
    }
  }
  run(WARM)
  const windows = Array.from({ length: WINDOWS }, () => {
    collect()
    const before = held()
    run(MEASURED)
    return (held() - before) / MEASURED
  })
  const perFrame = windows.sort((one, other) => one - other)[WINDOWS >> 1]!
  expect(perFrame, `${perFrame.toFixed(0)} bytes a frame`).toBeLessThan(BYTES_PER_FRAME)
})
