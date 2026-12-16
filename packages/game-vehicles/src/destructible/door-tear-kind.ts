/**
 * The blast's dent and the cut of every door or lid it tears off, as one task kind of the sim lane (`vehicles.door-tear`, CLAUDE.md §14): one job per car, submitted
 * in the frame of the blast with a copy of the body's arrays, collected in a fixed frame (`BLAST_DENT_FRAME`), by the worker when it is back and by the same kernel
 * (`blast-shape.ts`) on the main thread when it is not: the same bytes either way. What it answers is ready to hang: the dented arrays and the pieces of each door's cut.
 */
import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskKind } from '@adatechnology/game-contracts'
import { blastShape } from './blast-shape'
import { shellBuffers } from './door-shell-build'
import type { BlastShapeJob, BlastShapeResult } from './blast-shape'

const IDENTITY = Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)

const WARMUP: BlastShapeJob = {
  cut: {
    meshes: [
      {
        names: ['position'],
        sizes: [3],
        arrays: [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0)],
        index: null,
        rel: IDENTITY,
        piece: IDENTITY,
        box: Float64Array.of(0, 0, 0, 1, 1, 0),
      },
    ],
    deform: [0],
    doors: [{ id: 'door', box: [0.2, 0.2, -0.1, 0.8, 0.8, 0.1], axis: 2, rect: [0.25, 0.75, 0.25, 0.75], side: 1, depth: 0.09, panel: 0.1, targets: [{ mesh: 0, whole: false }] }],
  },
  dents: [{ px: 0.5, py: 0.5, pz: 0.3, dx: 0, dy: 0, dz: -1, R: 0.6, depth: 0.05, ph: 1, cx: 0.5, cy: 0.5, cz: 0, maxD: 0.1, cab: null }],
  dentMeshes: [{ mesh: 0, irel: IDENTITY, sphere: Float64Array.of(0.5, 0.5, 0, 0.8), p0: null, smooth: true, specs: [0], frames: null }],
}

const buffers = (result: BlastShapeResult): ArrayBuffer[] => [
  ...result.dents.flatMap((d) => (d ? [d.positions.buffer as ArrayBuffer, d.bounds.buffer as ArrayBuffer, ...(d.normals ? [d.normals.buffer as ArrayBuffer] : []), ...(d.p0 ? [d.p0.buffer as ArrayBuffer] : [])] : [])),
  ...result.doors.flatMap((door) => [
    door.shellPositions.buffer as ArrayBuffer,
    door.shellPoints.buffer as ArrayBuffer,
    door.shellFree.buffer as ArrayBuffer,
    door.shellFirst.buffer as ArrayBuffer,
    ...shellBuffers(door.shell),
    ...door.parts.map((p) => p.skin.buffer as ArrayBuffer),
    ...door.cuts.flatMap((c) => [c.boxes.buffer as ArrayBuffer, c.blocks.buffer as ArrayBuffer, c.subs.buffer as ArrayBuffer, c.bounds.buffer as ArrayBuffer, ...c.piece.map((a) => a.buffer as ArrayBuffer), ...c.body.map((a) => a.buffer as ArrayBuffer)]),
  ]),
]

export const doorTearKind: TaskKind<BlastShapeJob, BlastShapeResult> = Object.freeze({
  id: WORKER_KIND_ID.VEHICLE_DOOR_TEAR,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.VEHICLE_DOOR_TEAR],
  run: blastShape,
  transferOutput: buffers,
  warmup: WARMUP,
})
