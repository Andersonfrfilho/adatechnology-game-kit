/** The feet under a trunk that turns step and are laid with no allocation (`skeleton/footing.ts`), measured alone, once tiered up (as `strike-stoop-alloc.test.ts`). */
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** Heap a tiered-up frame may touch, bytes: boxed doubles. One Float64Array of a pose would be ~1.5 KB. */
const BYTES_PER_FRAME = 700
const WARM = 5000
/** Frames of a window, and windows measured, the middle one counts (`strike-stoop-alloc.test.ts`). */
const MEASURED = 100
const WINDOWS = 41
const held = (): number => {
  const { heapUsed, arrayBuffers } = process.memoryUsage()
  return heapUsed + arrayBuffers
}

it.each(['stands', 'kneels'] as const)('allocates nothing a frame: %s', (mode) => {
  setFlagsFromString('--expose-gc')
  // tiered up on the thread that runs the frames: on another one, a busy machine measured `step` before its turn came (2002 bytes in the CI, 508 once optimised)
  setFlagsFromString('--no-concurrent-recompilation')
  const collect = runInNewContext('gc') as () => void
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), footing = pure.createFooting(skeleton)
  const frame = { x: 0, z: 0, yaw: 0 }, view = { mode, crouched: true, toward: 0, slant: 0, knee: 'R' as const }
  const clip = pure.compileSequence(skeleton, pure.ground.groundAnimationsOf(skeleton).find((animation) => animation.id === 'aim_kneel_held_r')!)
  const run = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      frame.yaw += 0.025
      if (mode === 'kneels') pure.samplePose(clip, 0, pose)
      else pose.fill(0)
      pure.poseSkeleton(skeleton, pose, posed)
      const lower = footing.step(posed, frame, view, 1 / 60)
      pose[1] = posed.angles[1]! - lower
      footing.lay(pose, posed, frame)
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
