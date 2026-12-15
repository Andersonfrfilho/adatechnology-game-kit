import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * `apply` runs every frame for every mannequin on screen (CLAUDE.md §15: no allocation per frame): the skinning of the lower trunk, its normals and the shared normals of the seam
 * work in buffers and matrices the mannequin made once. Read with the kit's frame meter (exact heap bytes per frame, frames a collection ran in left out), over the walk, the run, the legs and the side split, so
 * every branch of the fold (both hips, flexion and extension, the waist) is taken. The median frame must allocate nothing beyond the meter's own noise: a single tuple per vertex
 * per frame, as before, was some hundreds of kilobytes.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure

/** What a frame may read as allocated: the meter's noise (a heap read now and then lands a few hundred bytes), far under one array per vertex (thousands of vertices). */
const NOISE_BYTES = 512
const FRAMES = 40
/** Batches of 200 frames, each followed by a measure, before the test gives up on a clean frame. */
const MAX_BATCHES = 30

describe('mannequin apply allocates nothing per frame', () => {
  it.each(['child', 'average_f', 'full_m'].map((id) => [id, MANNEQUIN_ROW.find((body) => body.id === id)!] as const))('"%s"', async (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    // the poses are sampled before the measure: the frame is only pose -> apply
    const poses: Float64Array[] = []
    for (const id of ['walk', 'run', 'legs', 'side_split']) {
      const sequence = DEMO_SEQUENCES.find((s) => s.id === id)!
      const compiled = compileSequence(skeleton, sequence)
      for (let f = 0; f < 16; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / 16) * compiled.sequence.duration, pose)
        poses.push(pose)
      }
    }
    let at = 0
    const frame = (): void => {
      poseSkeleton(skeleton, poses[at++ % poses.length]!, posed)
      mannequin.apply(posed)
    }
    // what a frame costs is the steady frame of the optimised code, not the interpreter's (which boxes every number it computes). The optimiser compiles off the main thread and
    // when it likes, so the frames run in batches with a pause between them, and the measure is read after each batch: an allocation of the code itself is in every window, at
    // every tier, so it never reads clean; the interpreter's goes once the code is optimised
    let run = { medianBytes: Infinity, frames: 0 }
    for (let batch = 0; batch < MAX_BATCHES && !(run.frames > FRAMES / 4 && run.medianBytes <= NOISE_BYTES); batch++) {
      for (let i = 0; i < 200; i++) frame()
      await new Promise((done) => setTimeout(done, 10))
      run = await measureFrames(frame, FRAMES)
    }
    expect(run.frames, 'frames measured (a collection cut every one)').toBeGreaterThan(FRAMES / 4)
    expect(run.medianBytes, 'bytes the middle frame allocated').toBeLessThanOrEqual(NOISE_BYTES)
    mannequin.dispose()
  })
})
