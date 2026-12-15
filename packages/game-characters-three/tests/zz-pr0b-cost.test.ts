import { appendFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { ROW_BODIES, SEQUENCES } from './helpers/mannequin-volumes'

/** PR 0b experiment: mannequin.apply per body per frame (median of rounds, variants alternated in this one process) and bytes allocated per frame. Not a guard. */
const OUT = process.env.PR0_OUT ?? '/tmp/pr0b-cost.jsonl'
const VARIANTS: readonly [string, boolean, string, number][] = [['head', false, '', 4], ['pr0', true, '', 4], ['A', true, 'A', 4], ['B', true, 'B', 4], ['C2', true, 'C', 2], ['C4', true, 'C', 4], ['C8', true, 'C', 8], ['CA4', true, 'CA', 4], ['D4', true, 'D', 4]]
const only = process.env.PR0B_VARIANTS?.split(',')
it('cost', async () => {
  const g = globalThis as { __PR0?: boolean; __PR0B?: string; __PR0B_ITERS?: number }
  for (const body of ROW_BODIES) {
    const { skeleton } = body
    const poses: Float64Array[] = []
    for (const id of ['walk', 'run', 'legs', 'hip_turn']) {
      const compiled = pure.compileSequence(skeleton, SEQUENCES(skeleton).find((q) => q.id === id)!)
      for (let f = 0; f < 16; f++) {
        const pose = pure.createPose(skeleton)
        pure.sampleSequence(compiled, (f / 16) * compiled.sequence.duration, pose)
        poses.push(pose)
      }
    }
    const runs = VARIANTS.filter((v) => !only || only.includes(v[0])).map(([id, pr0, variant, iters]) => {
      g.__PR0 = pr0
      g.__PR0B = variant
      g.__PR0B_ITERS = iters
      const mannequin = createMannequin(skeleton, { THREE })
      const posed = pure.createPosedSkeleton(skeleton)
      let at = 0
      const frame = (): void => {
        pure.poseSkeleton(skeleton, poses[at++ % poses.length]!, posed)
        mannequin.apply(posed)
      }
      return { id, mannequin, frame, times: [] as number[] }
    })
    for (const r of runs) for (let i = 0; i < 400; i++) r.frame()
    // rounds alternate the variants: 7 rounds x 64 frames each
    for (let round = 0; round < 7; round++) for (const r of runs) {
      const t0 = performance.now()
      for (let i = 0; i < 64; i++) r.frame()
      r.times.push((performance.now() - t0) / 64)
    }
    for (const r of runs) {
      let alloc = { medianBytes: Infinity, frames: 0 }
      for (let batch = 0; batch < 20 && !(alloc.frames > 10 && alloc.medianBytes <= 512); batch++) {
        for (let i = 0; i < 200; i++) r.frame()
        await new Promise((done) => setTimeout(done, 10))
        alloc = await measureFrames(r.frame, 40)
      }
      const sorted = [...r.times].sort((a, b) => a - b)
      appendFileSync(OUT, `${JSON.stringify({ body: body.id, variant: r.id, medianMs: sorted[3], minMs: sorted[0], maxMs: sorted[6], allocMedianBytes: alloc.medianBytes, allocFrames: alloc.frames, load: Number((await import('node:os')).loadavg()[0].toFixed(1)) })}\n`)
      r.mannequin.dispose()
    }
  }
}, 3_600_000)
