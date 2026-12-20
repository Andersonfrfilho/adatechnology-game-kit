import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskKind } from '@adatechnology/game-contracts'

import { generate } from './generate'
import { transferablesOf } from './merge'
import { tubeArrays } from './tube'
import type { TubeArrays, TubeGaps, TubeShape } from './tube'
import type { GenerateOptions, ShapeBuffers, ShapeSchema } from './types'

/** One shape to generate: the schema and its options without `generators` (functions do not cross threads). */
export interface ShapeGenerateJob {
  readonly schema: ShapeSchema
  readonly options?: Omit<GenerateOptions, 'generators'>
}

const WARMUP: ShapeGenerateJob = { schema: { version: 1, root: { kind: 'box', size: [1, 1, 1] } } }

/**
 * `generate` as a task kind of the worker coordinator (`shapes.generate`, lane `build`, CLAUDE.md §14): the schema in, the buffers per
 * material out with their normals made in the same kernel, every array transferred back. Pure and deterministic, so a job the coordinator
 * runs on the main thread gives the same bytes. `createShapePool({ workers })` hands its jobs to it; a game's worker file lists it in
 * `installWorkerHost` (the kit's worker does, `KIT_WORKER_KINDS`). Custom generators registered globally in the worker apply there too.
 */
export const shapesGenerateKind: TaskKind<ShapeGenerateJob, ShapeBuffers> = Object.freeze({
  id: WORKER_KIND_ID.SHAPES_GENERATE,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.SHAPES_GENERATE],
  run: (job: ShapeGenerateJob): ShapeBuffers => generate(job.schema, job.options ?? {}),
  transferOutput: (buffers: ShapeBuffers): ArrayBuffer[] => transferablesOf(buffers),
  warmup: WARMUP,
})

/** One tube to draw (`tubeArrays`): its shape and the gaps broken in its wall. */
export interface TubeJob {
  readonly shape: TubeShape
  readonly gaps?: TubeGaps
}

/** A stretch of a spun pole with a round through its wall and a block gone: every branch of the kernel, the first job of each worker (`warm`). */
const TUBE_WARMUP: TubeJob = {
  shape: { radiusTop: 0.17, radiusBottom: 0.18, height: 0.6, segments: 16, wall: 0.05 },
  gaps: {
    holes: [{ angle: 0.4, width: 0.05, y0: 0.05, y1: 0.1 }],
    craters: [
      { angle: 0, y: 0, radius: 0.02, depth: 0.02, face: 1, seed: 0.3, caliber: 0.0076, penetration: 0.03 },
      { angle: 0, y: 0, radius: 0.036, depth: 0.03, face: -1, seed: 0.6, exit: true },
    ],
  },
}

/**
 * A broken tube's drawing as a task kind of the worker coordinator (`shapes.tube`, lane `build`, CLAUDE.md §14): the shape and the gaps in, the arrays of game-shapes-three's
 * `tubeGeometry` out (its offset and bounds applied by `tubeGeometryOf` on the thread that draws), every array transferred back. Pure and deterministic, so the job a renderer
 * takes back to run here gives the same bytes. The destruction renderer hands a pole's rebuilds to it (`RendererOptions.tubeWorkers`), the old drawing standing meanwhile.
 */
export const shapesTubeKind: TaskKind<TubeJob, TubeArrays> = Object.freeze({
  id: WORKER_KIND_ID.SHAPES_TUBE,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.SHAPES_TUBE],
  run: (job: TubeJob): TubeArrays => tubeArrays(job.shape, job.gaps),
  transferOutput: (out: TubeArrays): ArrayBuffer[] => [out.positions.buffer as ArrayBuffer, out.normals.buffer as ArrayBuffer, out.uvs.buffer as ArrayBuffer, out.index.buffer as ArrayBuffer],
  warmup: TUBE_WARMUP,
})
