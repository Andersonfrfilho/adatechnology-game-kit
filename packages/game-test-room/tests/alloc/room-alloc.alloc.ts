// Allocation budget of the room's frame (CLAUDE.md §15: no allocation per frame), in Node without a GPU: the same scenes as `pnpm check:gc` (tools/gpu/room-gc.mjs),
// stepped by `room.update`, measured in exact heap bytes per frame once the scene is steady. The render is a stub here: what three.js allocates to draw is the GPU
// check's to see. A budget is the mean of 10 runs on the branch that set it plus 10% (10 runs varied 0.2–2.3%; 100 `new Vector3` per frame added 13–16 KB to the
// blast and fire scenes, 1000 failed every scene): a change that allocates more per frame fails here and says which scene. A change that allocates less lowers it.
import { describe, expect, it } from 'vitest'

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

/** One scene in a fresh room: KB per frame once it is steady. */
export async function sceneAllocation(id: AllocScene): Promise<{ meanKB: number; p95KB: number; frames: number; cutFrames: number }> {
  const scene = ALLOC_SCENES[id]
  const room = makeRoom()
  try {
    for (let index = 0; index < SETTLE_FRAMES; index++) room.update(FRAME)
    for (const [explosive, point] of scene.blasts) expect(room.blastAt(explosive, point), `${explosive} went off`).toBe(true)
    for (let index = 0; index < scene.warm; index++) room.update(FRAME)
    globalThis.gc?.()
    const run = await measureFrames(() => room.update(FRAME), scene.measure)
    return { meanKB: run.meanBytes / 1024, p95KB: run.p95Bytes / 1024, frames: run.frames, cutFrames: run.cutFrames }
  } finally {
    room.dispose()
  }
}

describe('allocation per frame of the room, by scene (budget)', () => {
  for (const id of Object.keys(ALLOC_SCENES) as AllocScene[]) {
    it(`${id}: a steady frame allocates no more than ${budget.meanKBPerFrame[id]} KB`, async () => {
      const result = await sceneAllocation(id)
      console.info(`alloc ${id}: ${result.meanKB.toFixed(1)} KB/frame (p95 ${result.p95KB.toFixed(1)}), ${result.frames} frames, ${result.cutFrames} cut by a collection`)
      expect(result.frames, 'too many frames met a collection to read the scene').toBeGreaterThan(ALLOC_SCENES[id].measure / 2)
      expect(result.meanKB).toBeLessThanOrEqual(budget.meanKBPerFrame[id])
    })
  }
})
