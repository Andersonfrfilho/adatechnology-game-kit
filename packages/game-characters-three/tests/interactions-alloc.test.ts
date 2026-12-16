import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * A staged interaction plays as any animation of the catalogue: per frame each body samples its staged animation, poses, applies and sets its eyelids, and nothing is allocated
 * (CLAUDE.md §15). The staging itself runs once when the bodies are chosen, never per frame. Read with the kit's frame meter, as `mannequin-catalogue-alloc.test.ts` reads the clips.
 */
const NOISE_BYTES = 512
const FRAMES = 40
const MAX_BATCHES = 30
const bodyOf = (id: string): pure.Skeleton => {
  const body = MANNEQUIN_ROW.find((entry) => entry.id === id) ?? MANNEQUIN_ROW[0]!
  return pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}

describe('a staged interaction allocates nothing per frame', () => {
  it.each([...pure.interaction.BODY_INTERACTIONS, ...pure.interaction.DUEL_INTERACTIONS].map((entry) => [entry.id, entry] as const))('"%s" between two bodies', async (_id, entry) => {
    const skeletons = [bodyOf(MANNEQUIN_ROW[0]!.id), bodyOf(MANNEQUIN_ROW[MANNEQUIN_ROW.length - 1]!.id)]
    const staged = pure.interaction.stageInteraction(entry, skeletons)
    const mannequins = skeletons.map((skeleton) => createMannequin(skeleton, { THREE }))
    const poses = skeletons.map((skeleton) => pure.createPose(skeleton))
    const posed = skeletons.map((skeleton) => pure.createPosedSkeleton(skeleton))
    let t = 0
    const frame = (): void => {
      t = (t + 1 / 60) % entry.duration
      for (let i = 0; i < 2; i++) {
        const lids = pure.samplePose(staged.compiled[i]!, t, poses[i]!)
        pure.poseSkeleton(skeletons[i]!, poses[i]!, posed[i]!)
        mannequins[i]!.apply(posed[i]!)
        mannequins[i]!.setEyelids(lids)
      }
    }
    let run = { medianBytes: Infinity, frames: 0 }
    for (let batch = 0; batch < MAX_BATCHES && !(run.frames > FRAMES / 4 && run.medianBytes <= NOISE_BYTES); batch++) {
      for (let i = 0; i < 200; i++) frame()
      await new Promise((done) => setTimeout(done, 10))
      run = await measureFrames(frame, FRAMES)
    }
    expect(run.frames, 'frames measured (a collection cut every one)').toBeGreaterThan(FRAMES / 4)
    expect(run.medianBytes, 'bytes the middle frame allocated').toBeLessThanOrEqual(NOISE_BYTES)
    for (const mannequin of mannequins) mannequin.dispose()
  }, 120_000)
})
