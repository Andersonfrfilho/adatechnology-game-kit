import { loadavg } from 'node:os'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { GRID_ROW, MANNEQUIN_ROW } from './helpers/mannequin-row'
import { mannequinMeasuresOf } from '../src/testing'

/**
 * `apply` runs every frame for every mannequin on screen (CLAUDE.md §15: no allocation per frame): the skinning of the lower trunk, its normals and the shared normals of the seam
 * work in buffers and matrices the mannequin made once. Read with the kit's frame meter (exact heap bytes per frame, frames a collection ran in left out), over the walk, the run, the legs and the side split, so
 * every branch of the fold (both hips, flexion and extension, the waist) is taken. The median frame must allocate nothing beyond the meter's own noise: a single tuple per vertex
 * per frame, as before, was some hundreds of kilobytes.
 */
const { buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, samplePose, sampleSequence } = pure

/** What a frame may read as allocated: the meter's noise (a heap read now and then lands a few hundred bytes), far under one array per vertex (thousands of vertices). */
const NOISE_BYTES = 512
const FRAMES = 40
/** Batches of 200 frames, each followed by a measure, before the test gives up on a clean frame. */
const MAX_BATCHES = 30
/** CLAUDE.md §15: a time read under a one-minute load of 4 or more is not a time. */
const TIME_VALID_LOAD = 4

describe('mannequin apply allocates nothing per frame', () => {
  it.each(['child', 'average_f', 'full_m', 'short_f', 'tall_m', 'teen_m', 'elder_f', 'android_m', 'gynoid_f', 'weak_f'].map((id) => [id, GRID_ROW.find((body) => body.id === id)!] as const))('"%s"', async (_id, body) => {
    const skeleton = buildSkeleton(mannequinMeasuresOf(body))
    const mannequin = createMannequin(skeleton, { THREE })
    // the organ level with the muscles over it shows every anatomy layer: the bones are children of the joint nodes (the radius of a pivot the forearm's pronation turns), and
    // `apply` writes only the nodes and the pivots; the muscles and the organs are skinned on the CPU into buffers made once
    mannequin.setLevel('organs', { muscles: true })
    await mannequin.levelReady()
    const posed = createPosedSkeleton(skeleton)
    // the poses are sampled before the measure: the frame is only pose -> apply
    const poses: Float64Array[] = []
    // blink_jaw: the jaw's skin bends on the CPU while the mouth is open
    for (const id of ['walk', 'run', 'legs', 'side_split', 'blink_jaw']) {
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

  /** The whole row plays the sequence with the stage (the area's `step`): every body of it samples, poses and applies each frame, and each allocates nothing. */
  it.each(GRID_ROW.map((body) => [body.id, body] as const))('the grid body "%s" playing the walk', async (_id, body) => {
    const skeleton = buildSkeleton(mannequinMeasuresOf(body))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const pose = createPose(skeleton)
    const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === 'walk')!)
    let t = 0
    const frame = (): void => {
      t += 1 / 60
      const lids = samplePose(compiled, t, pose)
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.setEyelids(lids)
    }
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

  /**
   * The cost of the nine bodies a frame (sample, pose, apply), logged for the record of the PR. A wall-clock number is only a number where CLAUDE.md §15 says time is valid:
   * off a shared runner (§9: the CI runner read 18.45 ms for what the dev machine reads 8.2 ms under load 9) and under a one-minute load of 4. There the bound catches a
   * collapse; elsewhere the test only logs. What CI keeps of this path is exact: the frame meter above (no allocation per frame), which does not move with the machine.
   */
  it('the nine bodies of the row cost a frame', () => {
    const bodies = MANNEQUIN_ROW.map((body) => {
      const skeleton = buildSkeleton(mannequinMeasuresOf(body))
      return { skeleton, mannequin: createMannequin(skeleton, { THREE }), posed: createPosedSkeleton(skeleton), pose: createPose(skeleton), compiled: compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === 'walk')!) }
    })
    let t = 0
    const frame = (): void => {
      t += 1 / 60
      for (const body of bodies) {
        samplePose(body.compiled, t, body.pose)
        poseSkeleton(body.skeleton, body.pose, body.posed)
        body.mannequin.apply(body.posed)
      }
    }
    for (let i = 0; i < 300; i++) frame()
    const started = performance.now()
    for (let i = 0; i < 300; i++) frame()
    const ms = (performance.now() - started) / 300
    const load = loadavg()[0]!
    console.info(`mannequin row of ${bodies.length}: ${ms.toFixed(3)} ms a frame (load ${load.toFixed(1)}${process.env.CI || load >= TIME_VALID_LOAD ? ', not a valid time: logged only' : ''})`)
    if (!process.env.CI && load < TIME_VALID_LOAD) expect(ms).toBeLessThan(16)
    for (const body of bodies) body.mannequin.dispose()
  })
})
