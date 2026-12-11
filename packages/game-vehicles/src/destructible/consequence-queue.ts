import { costUnits, isCostKind } from './consequence-cost'

/**
 * The consequences of a blast that need not show in the blast's own frame (a door's skin hung on its hinge, the band round its edge, the strip
 * across it, the throw of what came off), each run in a fixed later step of the vehicle's simulation instead of all in the frame of the flash.
 *
 * A table, never a clock (as `EVENT_APPLY_WEIGHT` of game-destruction-three): every step carries a weight in fixed units, and the step it runs in is
 * decided when it is queued, from the weights already queued and the budget of a step alone. The same blast gives the same schedule on any machine,
 * with the doors' skins cut by the workers or by the main thread (§14): what may differ from cutting it all in the blast's frame is only the delay.
 */

/** Units one fixed step runs at most: ~4 ms of the costs the weights were measured from (node, midsize sedan, 2026-12-11). */
export const CONSEQUENCE_UNITS_PER_STEP = 1000

/**
 * What a step of each kind costs, in units of `CONSEQUENCE_UNITS_PER_STEP` (a step's 1000 units aimed at 4 ms). Measured in node on the midsize sedan
 * (2026-12-11, idle machine): hanging a door's cut skin on its hinge 1.0-1.6 ms; a step of the scan of the car for its edge (`edgeScan`, per thousand
 * triangles scanned) 0.4-6.7 ms, the rays of a side 0.3-3.3 ms, the band 0.7 ms; a step of the strips across a door (`strips`, per thousand triangles
 * of the meshes that may be one) 0.15-4.8 ms; throwing a part off 0.1-0.2 ms; any other part's visual up to 0.4 ms.
 */
export const CONSEQUENCE_WEIGHT = {
  // `skin`, `surface`, `strips`, `edgeScan` and `edgeSide` reserve less than they cost (`consequence-cost.ts`, `COST_PER_THOUSAND`): giving the step its truthful units
  // (edgeScan 250, strips 225 per 1000 triangles) made 26 of the 69 models drain in more than the 40 steps `blast-consequences` allows, so they stay as measured
  // before and the pairs are on the ratchet list of the fleet's `consequence-cost.test.ts`, which may only shrink.
  skin: 400,
  edgeScan: 40,
  edgeSide: 500,
  edgeBand: 150,
  strips: 25,
  fling: 150,
  part: 500,
  /** Hanging a dented mesh on the car (`blast-dent-apply.ts`), per thousand vertices; the blast's marks on the surface (`findSurface`, stain, scratches); the snapshot a blast's job is made from. */
  dent: 2,
  surface: 800,
  snapshot: 400,
  /** The kernel of the blast's shape (`blast-shape.ts`) run here, no worker: a mesh's dent and normals per thousand vertices, and a door's cut in a step of its own. */
  shapeDent: 60,
  shapeCut: 1000,
} as const

export type ConsequenceKind = keyof typeof CONSEQUENCE_WEIGHT

/** One step as it was queued: what it is, its weight, and the step of the queue it runs in. */
export interface ConsequenceEntry {
  readonly kind: ConsequenceKind
  /** Whose step it is (a part's id), for the schedule a test compares. */
  readonly key: string
  readonly units: number
  /** The step it was queued in, and the step it runs in. */
  readonly queued: number
  readonly step: number
  /** What the step was handed to process (vertices or triangles, by kind) and what that costs by `consequence-cost.ts`: kept for the guard, never used to schedule. */
  readonly count?: number
  readonly cost?: number
}

export interface ConsequenceQueue {
  /**
   * Queues `run` with `units` (at least 1) and answers the step it runs in: after what is queued, in the last step that still has room, or alone
   * in a step of its own when it weighs more than a step holds. Never the step being run: what is queued in a step runs from the next one on.
   */
  push(kind: ConsequenceKind, key: string, units: number, run: () => void, count?: number): number
  /**
   * Queues `run` in the first step not before `from` with room for it (a step that is not after the one being run is the next one; a step heavier than the budget
   * takes an empty step): a step with a frame of its own, as a cut the workers give back in a frame that is known when it is submitted (`door-tear.ts`). The units
   * count against that step's budget, and the steps `push` queues later go around them. Answers the step, decided now from the table and never from a clock.
   */
  pushFrom(kind: ConsequenceKind, key: string, from: number, units: number, run: () => void, tag?: object, count?: number): number
  /** Takes out every queued step that `pushFrom` gave this `tag` and gives its units back to its step: what a job superseded by another no longer needs. */
  retire(tag: object): void
  /** The last step anything is queued in (the step being run when the queue is empty). */
  lastStep(): number
  /** Runs the steps due now, then moves to the next step. Call once per fixed step of the simulation. */
  tick(): void
  /** Steps queued and not yet run. */
  pending(): number
  /** The step `tick` runs next. */
  now(): number
  /** Units the step `step` was given: the budget it was filled to. */
  unitsAt(step: number): number
  /** Runs everything queued now, in order (a car rebuilt or disposed, a test that settles). */
  flush(): void
  /** Every step queued since the queue was made, in order, with its step: the schedule two runs of the same blast must share. */
  schedule(): readonly ConsequenceEntry[]
}

/** The count a step was handed and its cost, for the kinds that walk geometry. */
const counted = (kind: ConsequenceKind, count: number | undefined): { count?: number; cost?: number } =>
  count !== undefined && isCostKind(kind) ? { count, cost: costUnits(kind, count) } : {}

type Queued = ConsequenceEntry & { readonly run: () => void; readonly tag?: object }

export function createConsequenceQueue(budget = CONSEQUENCE_UNITS_PER_STEP): ConsequenceQueue {
  const queued: Queued[] = []
  const log: ConsequenceEntry[] = []
  const filled = new Map<number, number>()
  let current = 0
  let running = false
  let tail = 0

  const runDue = (all: boolean): void => {
    if (running) return
    running = true
    try {
      // a step may queue more (a door's edge queues its rays once its probe is built); those run in their own step, never this one
      while (queued.length > 0 && (all || queued[0]!.step <= current)) queued.shift()!.run()
    } finally {
      running = false
    }
  }

  /** In order of step; entries of one step in the order they were queued. */
  const insert = (entry: Queued): void => {
    let at = queued.length
    while (at > 0 && queued[at - 1]!.step > entry.step) at--
    queued.splice(at, 0, entry)
  }

  return {
    pushFrom(kind, key, from, units, run, tag, count) {
      // a piece the queue cannot split (a mesh's normals, a door's cut) is as heavy as the step it takes alone
      const weight = Math.min(budget, Math.max(1, Math.ceil(units)))
      let step = Math.max(current + 1, Math.floor(from))
      while ((filled.get(step) ?? 0) > 0 && (filled.get(step) ?? 0) + weight > budget) step++
      filled.set(step, (filled.get(step) ?? 0) + weight)
      const entry: ConsequenceEntry = { kind, key, units: weight, queued: current, step, ...counted(kind, count) }
      log.push(entry)
      insert({ ...entry, run, ...(tag ? { tag } : {}) })
      return step
    },
    push(kind, key, units, run, count) {
      const weight = Math.max(1, Math.ceil(units))
      // after what is queued, in the first step with room (the steps `pushFrom` filled count): never the step being run
      let step = Math.max(tail, current + 1)
      while ((filled.get(step) ?? 0) > 0 && (filled.get(step) ?? 0) + weight > budget) step++
      tail = step
      filled.set(step, (filled.get(step) ?? 0) + weight)
      const entry: ConsequenceEntry = { kind, key, units: weight, queued: current, step, ...counted(kind, count) }
      log.push(entry)
      insert({ ...entry, run })
      return step
    },
    retire(tag) {
      for (let at = queued.length - 1; at >= 0; at--) {
        const e = queued[at]!
        if (e.tag !== tag) continue
        queued.splice(at, 1)
        filled.set(e.step, Math.max(0, (filled.get(e.step) ?? 0) - e.units))
        const logged = log.findIndex((l) => l.step === e.step && l.kind === e.kind && l.key === e.key && l.queued === e.queued && l.units === e.units)
        if (logged >= 0) log.splice(logged, 1)
      }
    },
    lastStep: () => (queued.length ? queued[queued.length - 1]!.step : current),
    tick() {
      runDue(false)
      filled.delete(current)
      current++
    },
    pending: () => queued.length,
    now: () => current,
    unitsAt: (step) => filled.get(step) ?? 0,
    flush() {
      runDue(true)
    },
    schedule: () => log,
  }
}
