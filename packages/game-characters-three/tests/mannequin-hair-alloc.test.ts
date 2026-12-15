import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import type { HairStyle } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The hanging hair is shaped again in `apply` whenever the head turns (CLAUDE.md section 15: no allocation per frame): its chains, the turn of every node, the normals of the surface
 * all work in buffers made once. Read with the kit's frame meter, over the toe-touch (the head goes down and up, so the hair is shaped in every frame), the walk and the run, with the
 * cuts that hang: the median frame must allocate nothing beyond the meter's own noise.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure

/** What a frame may read as allocated: the meter's noise, far under one array per vertex (thousands of vertices). */
const NOISE_BYTES = 512
const FRAMES = 40
/** Batches of 200 frames, each followed by a measure, before the test gives up on a clean frame. */
const MAX_BATCHES = 30
const CUTS: readonly HairStyle[] = ['long_loose', 'ponytail', 'pigtails']

/**
 * One mannequin for all the cuts, warmed up bare before any hair is drawn: the optimiser's feedback on the skinning is taken from the first mannequin of the run, and building a hair
 * (a surface of thousands of vertices out of the same helpers) before that code is hot was seen to leave it boxing its numbers (about 170 KB a frame, with or without hair) for every mannequin after it, which would read as hair; the bare baseline is asserted first.
 */
describe('mannequin hair allocates nothing per frame while it moves', () => {
  it('long, ponytail and pigtails, in the toe-touch, the walk and the run', async () => {
    const body = MANNEQUIN_ROW.find((entry) => entry.id === 'average_f')!
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    // the poses are sampled before the measure: the frame is only pose -> apply
    const poses: Float64Array[] = []
    for (const id of ['touch_toes', 'walk', 'run']) {
      const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === id)!)
      for (let f = 0; f < 24; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / 24) * compiled.sequence.duration, pose)
        poses.push(pose)
      }
    }
    let at = 0
    const frame = (): void => {
      poseSkeleton(skeleton, poses[at++ % poses.length]!, posed)
      mannequin.apply(posed)
    }
    const steady = async (): Promise<{ medianBytes: number; frames: number }> => {
      let run = { medianBytes: Infinity, frames: 0 }
      for (let batch = 0; batch < MAX_BATCHES && !(run.frames > FRAMES / 4 && run.medianBytes <= NOISE_BYTES); batch++) {
        for (let i = 0; i < 200; i++) frame()
        await new Promise((done) => setTimeout(done, 10))
        run = await measureFrames(frame, FRAMES)
      }
      return run
    }
    // the bare head first: the baseline this measure stands on
    const bare = await steady()
    expect(bare.medianBytes, 'bytes the middle frame allocated with no hair').toBeLessThanOrEqual(NOISE_BYTES)
    for (const cut of CUTS) {
      mannequin.setHair(cut)
      const mesh = mannequin.nodes.get('head')!.getObjectByName('hair')!.children[0] as THREE.Mesh
      const before = Float32Array.from(mesh.geometry.getAttribute('position').array)
      const run = await steady()
      expect(run.frames, `${cut}: frames measured (a collection cut every one)`).toBeGreaterThan(FRAMES / 4)
      expect(run.medianBytes, `${cut}: bytes the middle frame allocated`).toBeLessThanOrEqual(NOISE_BYTES)
      // and the hair does move in these poses (the measure is of a hair that is shaped, not of one that stands still): in the middle of the toe-touch
      poseSkeleton(skeleton, poses[12]!, posed)
      mannequin.apply(posed)
      const after = mesh.geometry.getAttribute('position').array
      let moved = 0
      for (let k = 0; k < before.length; k++) moved = Math.max(moved, Math.abs(after[k]! - before[k]!))
      expect(moved, `${cut}: the largest move of a vertex (m)`).toBeGreaterThan(0.01)
    }
    mannequin.dispose()
  })
})
