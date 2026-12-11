/**
 * The work each system of a frame asks for, counted where it is asked: rays of the destruction world, queries to the physics world, rays into three.js meshes
 * and the triangles a ray tested. Turned on by the host (`TestRoomOptions.perfWork`, `?perf=work` on the room page): the counters are wrapped around those
 * methods only then, and taken off when the room goes, so a room that does not measure pays nothing.
 */
const MAX_DEPTH = 64
const TOP_SYSTEMS = 6
const round1 = (value: number): number => Math.round(value * 10) / 10

/** The kinds of work counted, in the order of the counters. */
export const WORK_KINDS = ['worldRays', 'physicsQueries', 'meshRays', 'triangles'] as const
export type WorkKind = (typeof WORK_KINDS)[number]
export type WorkCounts = Record<WorkKind, number>

const KINDS = WORK_KINDS.length

/** What a second of frames asked for: per frame, in all and for the systems that asked most (inclusive: a system that runs another counts its work too). */
export interface WorkSecond {
  readonly work: WorkCounts
  readonly workTop: Readonly<Record<string, WorkCounts>>
}

export interface WorkTally {
  /** The running totals the counters add to (one per kind). */
  readonly totals: Float64Array
  frameStart(): void
  frameEnd(): void
  enter(depth: number): void
  leave(id: string, depth: number): void
  /** The work of the systems of the frame now closing, the most first, for a slow frame's line. */
  frameTop(): Readonly<Record<string, WorkCounts>>
  takeSecond(): WorkSecond | undefined
}

const countsOf = (values: Float64Array, offset: number, frames: number): WorkCounts => {
  const out = {} as WorkCounts
  for (let k = 0; k < KINDS; k++) out[WORK_KINDS[k]!] = round1((values[offset + k] ?? 0) / Math.max(1, frames))
  return out
}

const sumOf = (values: Float64Array): number => {
  let sum = 0
  for (let k = 0; k < values.length; k++) sum += values[k]!
  return sum
}

const topOf = (by: Map<string, Float64Array>, frames: number): Record<string, WorkCounts> =>
  Object.fromEntries(
    [...by]
      .filter(([, values]) => sumOf(values) > 0)
      .sort((a, b) => sumOf(b[1]) - sumOf(a[1]))
      .slice(0, TOP_SYSTEMS)
      .map(([id, values]) => [id, countsOf(values, 0, frames)]),
  )

export function createWorkTally(): WorkTally {
  const totals = new Float64Array(KINDS)
  const open = new Float64Array(MAX_DEPTH * KINDS)
  const frameAt = new Float64Array(KINDS)
  const second = new Float64Array(KINDS)
  const frameBy = new Map<string, Float64Array>()
  const secondBy = new Map<string, Float64Array>()
  let frames = 0
  const add = (by: Map<string, Float64Array>, id: string, from: Float64Array | null, offset: number): void => {
    let values = by.get(id)
    if (!values) by.set(id, (values = new Float64Array(KINDS)))
    for (let k = 0; k < KINDS; k++) values[k]! += totals[k]! - (from ? from[offset + k]! : 0)
  }
  return {
    totals,
    frameStart() {
      frameAt.set(totals)
      for (const values of frameBy.values()) values.fill(0)
    },
    frameEnd() {
      for (let k = 0; k < KINDS; k++) second[k]! += totals[k]! - frameAt[k]!
      for (const [id, values] of frameBy) {
        let into = secondBy.get(id)
        if (!into) secondBy.set(id, (into = new Float64Array(KINDS)))
        for (let k = 0; k < KINDS; k++) into[k]! += values[k]!
      }
      frames++
    },
    enter(depth) {
      if (depth >= MAX_DEPTH) return
      open.set(totals, depth * KINDS)
    },
    leave(id, depth) {
      if (depth >= MAX_DEPTH) return
      add(frameBy, id, open, depth * KINDS)
    },
    frameTop: () => topOf(frameBy, 1),
    takeSecond() {
      if (frames === 0) return undefined
      const out: WorkSecond = { work: countsOf(second, 0, frames), workTop: topOf(secondBy, frames) }
      second.fill(0)
      for (const values of secondBy.values()) values.fill(0)
      frames = 0
      return out
    },
  }
}

type Method = (...args: never[]) => unknown

/** Wraps `names` of `target` so each call adds one to `totals[kind]`; returns what puts them back. */
function countCalls(target: object, names: readonly string[], totals: Float64Array, kind: number): () => void {
  const methods = target as Record<string, Method | undefined>
  const undo: Array<() => void> = []
  for (const name of names) {
    const own = methods[name]
    if (typeof own !== 'function') continue
    const hadOwn = Object.prototype.hasOwnProperty.call(target, name)
    methods[name] = function (this: unknown, ...args: never[]): unknown {
      totals[kind]!++
      return own.apply(this, args)
    }
    undo.push(() => {
      if (hadOwn) methods[name] = own
      else delete methods[name]
    })
  }
  return () => {
    for (const step of undo) step()
  }
}

/** What the counters are put on: the room's destruction world, its physics world (when it has one) and the three.js the room draws with. */
export interface WorkSources {
  readonly world: object
  readonly physics?: object
  readonly THREE: { readonly Mesh: { readonly prototype: object }; readonly Ray: { readonly prototype: object } }
}

/** Puts the counters of `tally` on `sources`; returns what takes them off. */
export function countWork(tally: WorkTally, sources: WorkSources): () => void {
  const totals = tally.totals
  const undo = [
    countCalls(sources.world, ['raycast', 'raycastInto'], totals, 0),
    ...(sources.physics ? [countCalls(sources.physics, ['rayAll', 'rayFirst', 'overlapSphere', 'overlapShape', 'sphereCastAll', 'boundsCastAll', 'contactBodies', 'penetration'], totals, 1)] : []),
    countCalls(sources.THREE.Mesh.prototype, ['raycast'], totals, 2),
    countCalls(sources.THREE.Ray.prototype, ['intersectTriangle'], totals, 3),
  ]
  return () => {
    for (const step of undo.reverse()) step()
  }
}
