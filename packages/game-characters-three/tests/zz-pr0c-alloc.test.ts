import { appendFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { ROW_BODIES, SEQUENCES } from './helpers/mannequin-volumes'

/** PR 0c experiment: bytes per frame of mannequin.apply per variant (the kit's frame meter). Not a guard. */
const OUT = process.env.PR0_OUT ?? '/tmp/pr0c-alloc.jsonl'
const VARIANTS: readonly [string, boolean, string, boolean, number, boolean][] = [['head', false, '', false, 0, false], ['A', true, 'A', false, 0, false], ['A-nocontact', true, 'A', true, 0, false], ['C1', true, 'A', false, 1, true]]
const only = process.env.PR0C_VARIANTS?.split(',')
const bodies = process.env.PR0C_BODIES?.split(',')
it('alloc', async () => {
  const g = globalThis as { __PR0?: boolean; __PR0B?: string; __PR0B_H?: number; __PR0_NOCONTACT?: boolean; __PR0C_HB?: number; __PR0C_HALF?: boolean }
  for (const body of ROW_BODIES.filter((b) => !bodies || bodies.includes(b.id))) {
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
    for (const [id, pr0, variant, nocontact, hb, half] of VARIANTS.filter((v) => !only || only.includes(v[0]))) {
      g.__PR0 = pr0
      g.__PR0B = variant
      g.__PR0_NOCONTACT = nocontact
      g.__PR0B_H = 1
      g.__PR0C_HB = hb
      g.__PR0C_HALF = half
      const mannequin = createMannequin(skeleton, { THREE })
      const posed = pure.createPosedSkeleton(skeleton)
      let at = 0
      const frame = (): void => {
        pure.poseSkeleton(skeleton, poses[at++ % poses.length]!, posed)
        mannequin.apply(posed)
      }
      let alloc = { medianBytes: Infinity, frames: 0 }
      let batch = 0
      for (; batch < 30 && !(alloc.frames > 10 && alloc.medianBytes <= 512); batch++) {
        for (let i = 0; i < 200; i++) frame()
        await new Promise((done) => setTimeout(done, 10))
        alloc = await measureFrames(frame, 40)
      }
      appendFileSync(OUT, `${JSON.stringify({ body: body.id, variant: id, allocMedianBytes: alloc.medianBytes, allocFrames: alloc.frames, batches: batch, node: process.version })}\n`)
      mannequin.dispose()
    }
  }
}, 3_600_000)
