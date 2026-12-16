// Allocation budget of the room's frame (CLAUDE.md §15: no allocation per frame), in Node without a GPU: the same scenes as `pnpm check:gc` (tools/gpu/room-gc.mjs),
// stepped by `room.update`, measured in exact heap bytes per frame once the scene is steady. The render is a stub here: what three.js allocates to draw is the GPU
// check's to see. Each V8 allocates its own way (the quiet room: ~56 KB a frame on Node 24, ~50 on Node 22), so the budget is kept per Node major, the one CI runs included.
// A Node with no budget fails and says so. A change that allocates more per frame fails here and says which scene; one that allocates less lowers the numbers.
// The bytes are exact, but not the same in every run of the code: V8 boxes each double a function computes until it tiers it up (three.js `Matrix4.invert`: ~5 KB a call for its first
// ~4000 calls), and a blast in a fresh room leaves a different number of awake pieces (1 run in 4 keeps ~800 KB a frame for 100 frames where the others keep ~65). A budget held to the mean of
// one cold run (759 KB for shelf_table on Node 22, where the cold run reads 800-850) failed on CI at random and could not tell a regression from the run it landed on. So every scene is run
// `HEAT_PASSES` times first, then `MEASURED_RUNS` times, and the lowest mean is the number (`sceneAllocation`). 5 process runs read, on Node 22 / 24: quiet 44-50 / 46 KB, m32_wall 96-104 / 130-133,
// shelf_table 363-368 / 405-412, fire 221-227 / 237-241 (the Node 24 column as it was on 2026-12-08). Since the debris layer, the bearing of the weights and the debris step stopped allocating
// in the frame (2026-12-15, Node 22, load 33): quiet 41.5, m32_wall 89.5, shelf_table 344-353 (it had gone to ~397 with more debris awake), fire 213. The budget is the highest of those + 10%, and only goes down.
import { beforeAll, describe, expect, it } from 'vitest'

import { makeRoom } from '../helpers'
import { measureFrames } from './frame-alloc'
import budget from './alloc-budget.json'

const FRAME = 1 / 60
const SETTLE_FRAMES = 120

type Vec3 = [number, number, number]

/** The scenes: what goes off, the frames left to pass after it (the blast's own frames are not steady), and the frames measured. */
export const ALLOC_SCENES = {
  quiet: { blasts: [] as Array<[string, Vec3]>, warm: 60, measure: 180 },
  m32_wall: { blasts: [['m79_40mm', [0, 1.2, -10.75]]] as Array<[string, Vec3]>, warm: 30, measure: 180 },
  shelf_table: { blasts: [['m67', [3.5, 1.0, 0.7]], ['m67', [-3.5, 1.0, 0.7]]] as Array<[string, Vec3]>, warm: 30, measure: 180 },
  fire: { blasts: [['molotov', [3.5, 0.85, 0]]] as Array<[string, Vec3]>, warm: 60, measure: 180 },
} as const

export type AllocScene = keyof typeof ALLOC_SCENES

/** What a run of a scene measured: KB per frame (mean and 95th percentile) over the frames no collection touched, and how many that was and how many a collection cut. */
export interface SceneAllocation {
  readonly meanKB: number
  readonly p95KB: number
  readonly frames: number
  readonly cutFrames: number
}

/** Passes through every scene before any is measured, and runs measured per scene after them (the scene's number is the lowest of their means, see `sceneAllocation`). */
const HEAT_PASSES = 14
const MEASURED_RUNS = 6

const extraSink: unknown[] = []
let heating: Promise<void> | undefined

/** One run of the scene in a fresh room: KB per frame once it is steady. `extraBytes` is allocated in every measured frame on top (the proof that the guard sees a regression). */
async function runScene(id: AllocScene, extraBytes: number): Promise<SceneAllocation> {
  const scene = ALLOC_SCENES[id]
  const room = makeRoom()
  try {
    for (let index = 0; index < SETTLE_FRAMES; index++) room.update(FRAME)
    for (const [explosive, point] of scene.blasts) expect(room.blastAt(explosive, point), `${explosive} went off`).toBe(true)
    for (let index = 0; index < scene.warm; index++) room.update(FRAME)
    globalThis.gc?.()
    const extraSlots = Math.floor(extraBytes / 8)
    const run = await measureFrames(() => {
      room.update(FRAME)
      if (extraSlots > 0) extraSink[0] = new Array<unknown>(extraSlots)
    }, scene.measure)
    return { meanKB: run.meanBytes / 1024, p95KB: run.p95Bytes / 1024, frames: run.frames, cutFrames: run.cutFrames }
  } finally {
    room.dispose()
  }
}

/**
 * Runs every scene `HEAT_PASSES` times before any is measured. A cold run allocates 2-3x what the same frames do once V8 has tiered the functions up (a three.js `invert` boxes ~5 KB a call for
 * its first ~4000 calls; the quiet room reads 135 KB in its first run and ~46 after 14), and the count, not the clock, is what tiers them: the same runs give the same numbers on a slow machine.
 */
async function heatUp(): Promise<void> {
  for (let pass = 0; pass < HEAT_PASSES; pass++) {
    for (const id of Object.keys(ALLOC_SCENES) as AllocScene[]) await runScene(id, 0)
  }
}

/**
 * One scene, in the code V8 has tiered up (`heatUp`, once per process), as the lowest mean of `MEASURED_RUNS` runs: a blast in a fresh room leaves a different number of awake pieces from run
 * to run (one in four keeps ~800 KB a frame for 100 frames, where the others keep ~65), which only adds to a run, never takes from it, so the lowest is what the code allocates, and a real
 * regression moves every run, the lowest included.
 */
export async function sceneAllocation(id: AllocScene, extraBytes = 0): Promise<SceneAllocation> {
  await (heating ??= heatUp())
  const runs: SceneAllocation[] = []
  for (let run = 0; run < MEASURED_RUNS; run++) runs.push(await runScene(id, extraBytes))
  return runs.reduce((lowest, run) => (run.meanKB < lowest.meanKB ? run : lowest))
}

/** What the regression proof adds to every frame, as a share of the shelf_table budget. */
const REGRESSION_SHARE = 0.25

const NODE_MAJOR = process.versions.node.split('.')[0] ?? ''
const budgets = (budget.meanKBPerFrameByNodeMajor as Record<string, Record<AllocScene, number> | undefined>)[NODE_MAJOR]

describe('allocation per frame of the room, by scene (budget)', () => {
  beforeAll(async () => {
    if (budgets) await (heating ??= heatUp())
  }, 900_000)

  it(`has a budget for this Node (${NODE_MAJOR}): record one in alloc-budget.json, measured on it`, () => {
    expect(budgets).toBeDefined()
  })
  for (const id of Object.keys(ALLOC_SCENES) as AllocScene[]) {
    it(`${id}: a steady frame allocates no more than its budget on Node ${NODE_MAJOR} (${budgets?.[id] ?? 'none'} KB)`, async () => {
      if (!budgets) return
      const result = await sceneAllocation(id)
      console.info(`alloc ${id}: ${result.meanKB.toFixed(1)} KB/frame (p95 ${result.p95KB.toFixed(1)}), ${result.frames} frames, ${result.cutFrames} cut by a collection`)
      expect(result.frames, 'too many frames met a collection to read the scene').toBeGreaterThan(ALLOC_SCENES[id].measure / 2)
      expect(result.meanKB).toBeLessThanOrEqual(budgets[id])
    })
  }

  // The proof that the number moves with the code: bytes added to every frame show in the reading, and enough of them put the scene over its budget (the budget sits 10% over what the scene reads).
  it('catches a regression: 25% of the shelf_table budget more in every frame goes over the budget', async () => {
    if (!budgets) return
    const extraKB = budgets.shelf_table * REGRESSION_SHARE
    const regressed = await sceneAllocation('shelf_table', extraKB * 1024)
    expect(regressed.meanKB, 'the extra bytes read').toBeGreaterThan(extraKB)
    expect(regressed.meanKB).toBeGreaterThan(budgets.shelf_table)
  })
})
