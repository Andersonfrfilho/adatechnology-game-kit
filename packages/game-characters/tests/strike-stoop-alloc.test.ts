/** The stoop of a blow lays its frame with no allocation (`skeleton/strike-stoop.ts`), measured alone, once tiered up (as `arm-chain-alloc.test.ts`). */
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/** Heap a tiered-up frame may touch, bytes: boxed doubles. One Float64Array of a pose would be ~1.5 KB. */
const BYTES_PER_FRAME = 700
const WARM = 20_000
const MEASURED = 1000
/** Windows measured, the least one counts: V8 may still swap code in one of them on a busy machine, and what the frame itself allocates is in every one. */
const WINDOWS = 5

it('allocates nothing a frame', () => {
  setFlagsFromString('--expose-gc')
  const collect = runInNewContext('gc') as () => void
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
  const guard = pure.bodyAnimationsOf(skeleton).find((a) => a.id === 'fight_guard')!
  const contactPose = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, guard), 0, contactPose)
  const j = skeleton.index.get('middleMCPR')! * 3
  const stoop = pure.createStrikeStoop(skeleton)
  stoop.begin({ point: { joint: 'middleMCPR', at: [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!] }, contactPose, target: [0, 0.3, 0.55], contactIn: 1e4, recoverIn: 1 })
  stoop.step(5e3)
  const pose = contactPose.slice()
  const run = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      pose.set(contactPose)
      stoop.step(1e-3)
      stoop.apply(pose, true)
    }
  }
  run(WARM)
  const perFrame = Math.min(...Array.from({ length: WINDOWS }, () => {
    collect()
    const before = process.memoryUsage().heapUsed
    run(MEASURED)
    return (process.memoryUsage().heapUsed - before) / MEASURED
  }))
  expect(stoop.depth).toBeGreaterThan(0.2)
  expect(perFrame, `${perFrame.toFixed(0)} bytes a frame`).toBeLessThan(BYTES_PER_FRAME)
})
