import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskKind } from '@adatechnology/game-contracts'

import { fitSkinWeights } from './fit'
import type { SkinFit, SkinFitInput } from './fit'

/**
 * The fit of a baked body's skin weights off the frame (CLAUDE.md §14): `fitSkinWeights` as a task, plain arrays in and out. A bake sends only the vertices that did not follow
 * their own joint (the lower trunk, the neck, the face under the jaw: some thousands of ~34 thousand) with where the rich body put them in each training pose; ~250 ms a body.
 * `background`, `keep-waiting`: the body is not drawn on the GPU until its weights come, and with a worker the fit never falls back onto the main thread.
 */
export const skinWeightsKind: TaskKind<SkinFitInput, SkinFit> = Object.freeze({
  id: WORKER_KIND_ID.CHARACTER_SKIN_WEIGHTS,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.CHARACTER_SKIN_WEIGHTS],
  run: fitSkinWeights,
  transferOutput: (out: SkinFit) => [out.index.buffer as ArrayBuffer, out.weight.buffer as ArrayBuffer],
})
