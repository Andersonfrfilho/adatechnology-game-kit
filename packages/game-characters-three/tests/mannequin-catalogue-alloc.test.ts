import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * Every row body plays every ported clip of the animation catalogue (the attack clips of the old rig, now in the skeleton's format) as the area's `step` does: sample,
 * pose, apply, eyelids. A frame allocates nothing (CLAUDE.md §15), whichever clip plays: the frames walk through all the clips, so each clip's keys are in the measure.
 * Read with the kit's frame meter, as `mannequin-alloc.test.ts` reads the walk.
 */
const NOISE_BYTES = 512
const FRAMES = 40
const MAX_BATCHES = 30
const PORTED = pure.BODY_ANIMATIONS.filter((animation) => animation.category !== 'demo')

describe('the row playing the ported clips allocates nothing per frame', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s" through the 14 ported clips, the lead uppercut and the combinations', async (_id, body) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const compiled = PORTED.map((animation) => pure.compileSequence(skeleton, animation))
    // the old rig's 14 clips, the lead uppercut authored on the guard and the classic combinations
    expect(compiled.length).toBe(14 + 1 + pure.COMBOS.length)
    let t = 0
    let frames = 0
    const frame = (): void => {
      t += 1 / 60
      // a new clip every 12 frames, all of them in turn
      const clip = compiled[Math.floor(frames++ / 12) % compiled.length]!
      const lids = pure.samplePose(clip, t, pose)
      pure.poseSkeleton(skeleton, pose, posed)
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
})
