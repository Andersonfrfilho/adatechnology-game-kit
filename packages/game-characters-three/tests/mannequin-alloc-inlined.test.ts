import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setFlagsFromString } from 'node:v8'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The frame of the row with the optimiser's choices fixed instead of left to the machine's load. The optimiser compiles a hot function with its callees inlined until a budget of
 * bytecode runs out, and a call left out of it takes its numbers boxed, a heap number each. When it compiled the row's frame (sample, pose, apply, eyelids: the game's frame is
 * such a caller too) while the mannequin's own functions had no optimised code yet, as on a loaded runner where their compile jobs lag, `apply` and the seam's normals were inlined
 * into the frame and the budget ran out on the seam's per-vertex calls (Vector3.set, BufferAttribute.setXYZ): every frame of every body after that allocated some 9.5 kB, and
 * `mannequin-alloc.test.ts` failed on the runner and never here. Here the optimiser runs on the main thread, in step with the calls (no compile job finishes at a moment the load
 * picks), and the frame is compiled as its own root after a little feedback: that state, every run. The frame must still allocate nothing.
 *
 * The flags are V8's and hold for this file's process only (vitest runs each file in a process of its own). The budget and the order the optimiser inlines in are V8's and change
 * between its versions, so the state is reproduced on the Node the project runs (`.nvmrc`, the CI's): with another Node the file is skipped, and moving `.nvmrc` runs it there.
 */
const PROJECT_NODE = readFileSync(join(process.cwd(), '../../.nvmrc'), 'utf8').trim()
const ON_PROJECT_NODE = process.versions.node.split('.')[0] === PROJECT_NODE.replace(/^v/, '').split('.')[0]
setFlagsFromString('--allow-natives-syntax')
setFlagsFromString('--no-concurrent-recompilation')
// the natives syntax is only parsed by a function made at run time (the flag is set above, after this file was parsed)
const prepare = new Function('f', '%PrepareFunctionForOptimization(f)') as (f: () => void) => void
const optimiseOnNextCall = new Function('f', '%OptimizeFunctionOnNextCall(f)') as (f: () => void) => void
const statusOf = new Function('f', 'return %GetOptimizationStatus(f)') as (f: () => void) => number
/** V8's OptimizationStatus bit for code from TurboFan (src/runtime/runtime.h). */
const TURBOFANNED = 1 << 6

const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, samplePose } = pure

/** What a frame may read as allocated: the meter's noise, as in mannequin-alloc.test.ts. */
const NOISE_BYTES = 512
const FRAMES = 40
/** Frames of a body before its frame is compiled: its feedback, while the functions it calls have no optimised code yet (as on a loaded runner, where their compile jobs lag). */
const FEEDBACK_FRAMES = 200
/**
 * Frames after it, before the measure. The first body's frames are the interpreter's until every function the frame does not inline has its own optimised code, and a later
 * body's objects send some of the shared code back to the interpreter once. How many frames that takes grows with the mannequin's code (the 6187th call or more for the first
 * body today), so the measure waits for the frame to have kept its own optimised code for `STEADY_FRAMES` (what it calls gets its own in them), and fails when it has not by `MOST_FRAMES`.
 */
const FIRST_BODY_FRAMES = 5000
const BODY_FRAMES = 1500
const STEADY_FRAMES = 4000
const MOST_FRAMES = 30_000

/** The row's frame of one body, as mannequin-alloc.test.ts and the area's `step` play it: sample, pose, apply, eyelids. */
const playing = async (body: (typeof MANNEQUIN_ROW)[number]): Promise<{ readonly frame: () => void; readonly dispose: () => void }> => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  // the skeleton level on: its radius pivots turn with the forearm every frame
  mannequin.setLevel('skeleton')
  await mannequin.levelReady()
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
  return { frame, dispose: () => mannequin.dispose() }
}

describe.runIf(ON_PROJECT_NODE)('mannequin apply allocates nothing per frame when its caller is what the optimiser compiles', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('the row body "%s" playing the walk', async (_id, body) => {
    const { frame, dispose } = await playing(body)
    prepare(frame)
    for (let i = 0; i < FEEDBACK_FRAMES; i++) frame()
    optimiseOnNextCall(frame)
    frame()
    for (let i = 0; i < (body === MANNEQUIN_ROW[0] ? FIRST_BODY_FRAMES : BODY_FRAMES); i++) frame()
    for (let steady = 0, i = 0; steady < STEADY_FRAMES && i < MOST_FRAMES; i++) {
      frame()
      steady = statusOf(frame) & TURBOFANNED ? steady + 1 : 0
    }
    const run = await measureFrames(frame, FRAMES)
    expect(statusOf(frame) & TURBOFANNED, 'the frame ran as optimised code of its own').not.toBe(0)
    expect(run.frames, 'frames measured (a collection cut every one)').toBeGreaterThan(FRAMES / 4)
    expect(run.medianBytes, 'bytes the middle frame allocated').toBeLessThanOrEqual(NOISE_BYTES)
    dispose()
  })
})
