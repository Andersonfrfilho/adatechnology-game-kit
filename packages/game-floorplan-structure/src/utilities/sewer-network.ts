import { BOX_FLOOR_BELOW_AXIS, INSPECTION_MAX_DEPTH, INSPECTION_SIZE, MANHOLE_SIZE, SEWER_DRAIN_KINDS, SEWER_RUN, branchStartOf, sewerBranchOf, sewerCollectorOf, sewerJunctionsOf, sewerStopsOf } from './sewer-run'
import type { SewerCollector } from './sewer-run'

/** A point of a buried run in the plan's frame: `[u, y, v]` (y under the ground is negative). */
export type SewerPoint = readonly [number, number, number]

export type SewerPipe = {
  readonly role: 'branch' | 'collector'
  /** From where the pipe starts (a branch: its riser's foot) to where it ends (a branch: on the collector's axis). */
  readonly points: readonly SewerPoint[]
  readonly bore: number
  /** The fixture a branch drains. */
  readonly drain?: { readonly u: number; readonly v: number; readonly kind: string }
}

export type SewerBoxKind = 'inspection' | 'manhole' | 'floor_drain'

export type SewerBox = {
  readonly kind: SewerBoxKind
  readonly u: number
  readonly v: number
  readonly size: number
  /** Where its floor lies, metres under the ground. */
  readonly bottom: number
  /** Stays in the yard after the backfill. */
  readonly yard: boolean
}

export type SewerNetwork = { readonly run: SewerCollector; readonly pipes: readonly SewerPipe[]; readonly boxes: readonly SewerBox[] }

type SewerDrainInput = { readonly kind: string; readonly u: number; readonly v: number; readonly bore: number }

/** A ground beam the sewer may pass through: its plan rect `[u0, v0, u1, v1]` and the depth of its underside (metres under the ground, negative). */
export type SewerBeam = { readonly rect: readonly [number, number, number, number]; readonly underside: number }

/** A pipe's bottom keeps at least this far from the plane of a beam's underside over the beam, millimetres to spare (rule 13: faces within a depth step of each other fight). */
const BEAM_BOTTOM_CLEAR = 0.0025
/** A branch is started higher than its minimum asks, in steps of this, to clear a beam's underside; never so high that it falls more than this (NBR 8160's usual 5 % ceiling for a fixture's branch). */
const START_STEP = 0.0005
const BRANCH_MAX_FALL = 0.05

/** The share `[from, to]` of the stretch `a`-`b` that lies in the rect widened by `margin` (none when it misses it). */
function shareInRect(a: SewerPoint, b: SewerPoint, rect: readonly [number, number, number, number], margin: number): readonly [number, number] | undefined {
  let from = 0
  let to = 1
  for (const [start, delta, low, high] of [[a[0], b[0] - a[0], rect[0] - margin, rect[2] + margin], [a[2], b[2] - a[2], rect[1] - margin, rect[3] + margin]] as const) {
    if (Math.abs(delta) < 1e-9) {
      if (start < low || start > high) return undefined
      continue
    }
    const [near, far] = [(low - start) / delta, (high - start) / delta].sort((x, y) => x - y) as [number, number]
    from = Math.max(from, near)
    to = Math.min(to, far)
  }
  return from < to ? [from, to] : undefined
}

/** Whether a pipe of `bore` laid along `points` has its bottom within `BEAM_BOTTOM_CLEAR` of a beam's underside anywhere over that beam. */
function touchesBeamUnderside({ points, bore, beams }: { readonly points: readonly SewerPoint[]; readonly bore: number; readonly beams: readonly SewerBeam[] }): boolean {
  return beams.some((beam) =>
    points.slice(1).some((to, step) => {
      const from = points[step]!
      const share = shareInRect(from, to, beam.rect, bore / 2)
      if (!share) return false
      const bottoms = share.map((at) => from[1] + (to[1] - from[1]) * at - bore / 2)
      return Math.min(...bottoms) < beam.underside + BEAM_BOTTOM_CLEAR && Math.max(...bottoms) > beam.underside - BEAM_BOTTOM_CLEAR
    }),
  )
}

/** The box a collector stop takes: an inspection box, or (NBR 8160) a poço de visita where its floor would lie deeper than the inspection box's limit. */
function collectorBoxOf({ u, v, axis }: { readonly u: number; readonly v: number; readonly axis: number }): SewerBox {
  const bottom = axis - BOX_FLOOR_BELOW_AXIS
  const isManhole = -bottom > INSPECTION_MAX_DEPTH
  return { kind: isManhole ? 'manhole' : 'inspection', u, v, size: isManhole ? MANHOLE_SIZE : INSPECTION_SIZE, bottom, yard: true }
}

/**
 * The house's whole sewer as it is drawn and checked: each fixture's branch falls (NBR 8160) to an elbow `JUNCTION_LEG` off the collector and joins it at 45 degrees, in the flow's
 * direction, on its axis (its riser goes as deep as that asks); the collector falls to the outlet; its boxes are inspection boxes, or poços de visita where deeper than the limit.
 */
export function sewerNetworkOf({ drains, outlet, beams = [] }: { readonly drains: readonly SewerDrainInput[]; readonly outlet: readonly [number, number]; readonly beams?: readonly SewerBeam[] }): SewerNetwork | undefined {
  const run = sewerCollectorOf({ drains, outlet })
  if (!run) return undefined
  const { collectorU, farV, bendV, length: total, top, end } = run
  const axisAt = (v: number): number => (v >= bendV ? top + ((end - top) * (farV - v)) / Math.max(1e-6, total) : end)
  const served = drains.filter((drain) => SEWER_DRAIN_KINDS.has(drain.kind))
  const junctions = sewerJunctionsOf({ drains: served, collectorU })
  const pipes: SewerPipe[] = []
  const boxes: SewerBox[] = []
  served.forEach((drain, index) => {
    const { bore, fall } = sewerBranchOf({ kind: drain.kind, distance: Math.abs(drain.u - collectorU), bore: drain.bore })
    const { jog, laneV, jointV, jogU, elbowU, length } = junctions[index]!
    const jointDepth = axisAt(jointV)
    const pointsFrom = (start: number): SewerPoint[] => {
      const slope = (start - jointDepth) / length
      const at = (travelled: number): number => start - slope * travelled
      const afterJog = jog * Math.SQRT2
      const afterRun = afterJog + Math.abs(jogU - elbowU)
      const corners: SewerPoint[] = jog > 1e-9 ? [[jogU, at(afterJog), laneV]] : []
      return [[drain.u, start, drain.v], ...corners, [elbowU, at(afterRun), laneV], [collectorU, jointDepth, jointV]]
    }
    // the riser goes down as deep as the joint asks, so the branch ends on the collector's axis falling at least its minimum; a little steeper when that keeps its bottom off a beam's underside
    const minimum = jointDepth + fall * length
    let points = pointsFrom(branchStartOf(minimum))
    const reach = Math.max(0, (BRANCH_MAX_FALL - fall) * length)
    for (let tried = 1; touchesBeamUnderside({ points, bore, beams }) && tried * START_STEP <= reach; tried++) points = pointsFrom(branchStartOf(minimum + tried * START_STEP))
    pipes.push({ role: 'branch', points, bore, drain: { u: drain.u, v: drain.v, kind: drain.kind } })
    if (drain.kind === 'shower' || drain.kind === 'tap') boxes.push({ kind: 'floor_drain', u: drain.u, v: drain.v, size: 0.25, bottom: points[0]![1] - 0.2, yard: false })
  })
  const outletPoint: SewerPoint = [outlet[0], end, outlet[1]]
  pipes.push({ role: 'collector', points: [[collectorU, top, farV], [collectorU, axisAt(bendV), bendV], outletPoint], bore: SEWER_RUN.bore })
  for (const stop of sewerStopsOf({ run, outlet })) boxes.push(collectorBoxOf({ u: stop.u, v: stop.v, axis: stop.depth }))
  boxes.push(collectorBoxOf({ u: outlet[0], v: outlet[1], axis: end }))
  return { run, pipes, boxes }
}
