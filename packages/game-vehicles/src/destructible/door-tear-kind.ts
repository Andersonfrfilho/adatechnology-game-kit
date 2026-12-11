/**
 * The cut of a door or lid a blast tears off, made AFTER the blast's dent, on the body as the dent left it (CLAUDE.md §14, lane `sim`): the same cut as
 * `door-skin-kind.ts` (`cutDoor`), but the answer comes ready for the main thread to hang. The body each cut mesh keeps (its untouched triangles in order, with
 * what the cut leaves of the triangles it reached), the boxes of its triangles, the piece cut out with its smoothed normals and the shell's corners and edges:
 * applying it is wrapping arrays in geometries, with no walk over the body's triangles (`plan`), no hash and no `assemble`.
 */
import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskKind } from '@adatechnology/game-contracts'
import { cutDoor } from './door-skin-kind'
import type { DoorSkinCut, DoorSkinDoorResult, DoorSkinJob, DoorSkinMesh } from './door-skin-kind'

/** What a door's cut does to one mesh it cuts, ready: the piece cut out and the body the mesh keeps. */
export type DoorTearCut = {
  readonly mesh: number
  readonly names: readonly string[]
  readonly sizes: readonly number[]
  /** The piece cut out, smoothed: the attributes `names` gives, then `normal`. */
  readonly piece: readonly Float32Array[]
  /** The mesh as it stays on the body, without an index: one array per attribute of `names`. */
  readonly body: readonly Float32Array[]
  /** The min and max of each triangle of `body` (6 numbers), as the triangle index of the body stores them. */
  readonly boxes: Float64Array
}

/** One door's cut, ready: `cuts` and `parts` as `DoorSkinDoorResult` has them (a part's `cut` indexes `cuts`), the shell as the cut measured it. */
export type DoorTearResult = Omit<DoorSkinDoorResult, 'cuts'> & { readonly cuts: readonly DoorTearCut[] }

/** The mesh a cut leaves: every triangle in order, the ones the cut reached replaced by what is left of them, and the boxes of the triangles. */
function bodyOf(mesh: DoorSkinMesh, cut: DoorSkinCut): { body: Float32Array[]; boxes: Float64Array } {
  const triangles = ((mesh.index ? mesh.index.length : mesh.arrays[0]!.length / mesh.sizes[0]!) / 3) | 0
  const kept = cut.keptStart[cut.keptStart.length - 1]!
  const total = triangles - cut.touched.length + kept
  const at = cut.names.map((name) => mesh.names.indexOf(name))
  const body = cut.sizes.map((size) => new Float32Array(total * 3 * size))
  const w = cut.sizes.map(() => 0)
  let next = 0
  for (let t = 0; t < triangles; t++) {
    if (next < cut.touched.length && cut.touched[next] === t) {
      cut.sizes.forEach((size, a) => {
        const part = cut.kept[a]!.subarray(cut.keptStart[next]! * 3 * size, cut.keptStart[next + 1]! * 3 * size)
        body[a]!.set(part, w[a])
        w[a]! += part.length
      })
      next++
      continue
    }
    cut.sizes.forEach((size, a) => {
      const A = mesh.arrays[at[a]!]!
      const o = body[a]!
      for (let c = 0; c < 3; c++) {
        const v = mesh.index ? mesh.index[t * 3 + c]! : t * 3 + c
        for (let q = 0; q < size; q++) o[w[a]!++] = A[v * size + q]!
      }
    })
  }
  const P = body[0]!
  const boxes = new Float64Array(total * 6)
  for (let t = 0; t < total; t++) {
    const o = t * 9
    for (let k = 0; k < 3; k++) {
      boxes[t * 6 + k] = Math.min(P[o + k]!, P[o + 3 + k]!, P[o + 6 + k]!)
      boxes[t * 6 + 3 + k] = Math.max(P[o + k]!, P[o + 3 + k]!, P[o + 6 + k]!)
    }
  }
  return { body, boxes }
}

/**
 * The job's last door, cut on the meshes as the doors before it left them: each earlier door of the job is cut first and its body becomes the mesh the next one
 * reads (the leaves of one blast share the meshes of the body's side, and each is hung after the one before it). Only the last door's result is answered.
 */
export function cutDoorTear(job: DoorSkinJob): DoorTearResult {
  const meshes: DoorSkinMesh[] = job.meshes.slice()
  const last = job.doors.length - 1
  for (let d = 0; d <= last; d++) {
    const door = cutDoor({ ...job, meshes }, job.doors[d]!)
    const cuts: DoorTearCut[] = door.cuts.map((cut) => {
      const { body, boxes } = bodyOf(meshes[cut.mesh]!, cut)
      return { mesh: cut.mesh, names: cut.names, sizes: cut.sizes, piece: cut.piece, body, boxes }
    })
    if (d === last) return { id: door.id, bottom: door.bottom, cuts, parts: door.parts, shellPositions: door.shellPositions, shellPoints: door.shellPoints, shellFree: door.shellFree, shellFirst: door.shellFirst }
    for (const cut of cuts) meshes[cut.mesh] = { ...meshes[cut.mesh]!, names: cut.names, sizes: cut.sizes, arrays: cut.body, index: null }
  }
  throw new Error('a door tear job has no door')
}

const WARMUP: DoorSkinJob = {
  meshes: [
    {
      names: ['position'],
      sizes: [3],
      arrays: [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0)],
      index: null,
      rel: Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
      piece: Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
      box: Float64Array.of(0, 0, 0, 1, 1, 0),
    },
  ],
  deform: [0],
  doors: [{ id: 'door', box: [0.2, 0.2, -0.1, 0.8, 0.8, 0.1], axis: 2, rect: [0.25, 0.75, 0.25, 0.75], side: 1, depth: 0.09, panel: 0.1, targets: [{ mesh: 0, whole: false }] }],
}

/**
 * The cut of a torn door as a task kind of the sim lane (`vehicles.door-tear`, CLAUDE.md §14): submitted in the frame of the blast, collected in a fixed frame
 * later (`DOOR_TEAR_FRAMES`), by the worker when it is back and by the same kernel on the main thread when it is not: the same bytes either way.
 */
export const doorTearKind: TaskKind<DoorSkinJob, DoorTearResult> = Object.freeze({
  id: WORKER_KIND_ID.VEHICLE_DOOR_TEAR,
  kind: 'task' as const,
  ...WORKER_KIND_DEFAULTS[WORKER_KIND_ID.VEHICLE_DOOR_TEAR],
  run: cutDoorTear,
  transferOutput: (result: DoorTearResult): ArrayBuffer[] => [
    result.shellPositions.buffer as ArrayBuffer,
    result.shellPoints.buffer as ArrayBuffer,
    result.shellFree.buffer as ArrayBuffer,
    result.shellFirst.buffer as ArrayBuffer,
    ...result.parts.map((p) => p.skin.buffer as ArrayBuffer),
    ...result.cuts.flatMap((c) => [c.boxes.buffer as ArrayBuffer, ...c.piece.map((a) => a.buffer as ArrayBuffer), ...c.body.map((a) => a.buffer as ArrayBuffer)]),
  ],
  warmup: WARMUP,
})
