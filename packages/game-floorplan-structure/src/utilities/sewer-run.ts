import { round2 } from './shared'
import type { PlumbingPoint } from './types'

const round3 = (value: number): number => Math.round(value * 1000) / 1000

/** What drains into the sewer (NBR 8160): the bore of its pipe is the house's, the kinds are the plan's plumbing points'. */
export const SEWER_DRAIN_KINDS: ReadonlySet<string> = new Set(['flush', 'shower', 'tap', 'tub', 'machine'])
/** Fall of a sewer run, metres per metre (NBR 8160: 1 % for 100 mm and up, 2 % under it); where the fixtures' branches start, metres under the ground; the collector's bore. */
export const SEWER_RUN = { fall: { main: 0.01, branch: 0.02 }, start: -0.251, bore: 0.1, drop: 0.01, outletMax: -0.35 } as const

/** A branch longer than this takes the 100 mm bore, metres: a long run at 2 % would bury the whole house's sewer. */
const LONG_BRANCH = 3

/** The bore and fall of a fixture's branch of `distance` metres to the collector (NBR 8160): the toilet's and a long branch are 100 mm and fall 1 %, the short ones under it fall 2 %. */
export function sewerBranchOf({ kind, distance, bore }: { readonly kind: string; readonly distance: number; readonly bore: number }): { readonly bore: number; readonly fall: number } {
  if (kind === 'flush' || distance > LONG_BRANCH) return { bore: Math.max(bore, SEWER_RUN.bore), fall: SEWER_RUN.fall.main }
  return { bore, fall: SEWER_RUN.fall.branch }
}

export type SewerCollector = {
  /** The u of the collector's far end (the middle of the drains), from where it runs straight to the outlet. */
  readonly collectorU: number
  /** The v of its far end (the deepest drain's), where its axis is `top`. */
  readonly farV: number
  /** The v where it leaves the drains' line and runs straight to the outlet, and its whole length. */
  readonly bendV: number
  readonly length: number
  readonly top: number
  /** Where its axis is at the outlet (the inspection box of the connection), metres under the ground. */
  readonly end: number
  /** The pipe's bottom at the outlet: what the street's lateral takes up (`UtilityConnection.invert`). */
  readonly invert: number
  /** The deepest the branches go before the collector. */
  readonly deepest: number
}

/**
 * The house's sewer collector as the house lays it and the street takes it: the fixtures' branches fall (2 %) to the collector, the collector (1 %) runs straight from its far end
 * to the connection's inspection box at `outlet` (`[u, v]`). One definition: the construction stages draw these points, the connection's invert is the pipe's bottom at its end.
 */
export function sewerCollectorOf({ drains, outlet }: { readonly drains: readonly Pick<PlumbingPoint, 'kind' | 'u' | 'v'>[]; readonly outlet: readonly [number, number] }): SewerCollector | undefined {
  const served = drains.filter((point) => SEWER_DRAIN_KINDS.has(point.kind))
  if (served.length === 0) return undefined
  const { start, fall, drop, bore } = SEWER_RUN
  // the collector runs down the middle of the drains: the farthest branch is the shortest it can be, so the whole run is as shallow as the plan lets it
  const collectorU = round2((Math.min(...served.map((point) => point.u)) + Math.max(...served.map((point) => point.u))) / 2)
  const farV = Math.max(...served.map((point) => point.v))
  // each branch ends this deep where it joins; the collector, falling toward the outlet, must be under every join, and no deeper than that needs
  const ends = served.map((point) => ({ v: point.v, depth: start - sewerBranchOf({ kind: point.kind, distance: Math.abs(point.u - collectorU), bore: 0 }).fall * Math.abs(point.u - collectorU) }))
  const deepest = Math.min(...ends.map((join) => join.depth))
  const top = Math.min(...ends.map((join) => join.depth - drop + fall.main * (farV - join.v)))
  // straight down the drains' depth to the nearest one, then straight to the outlet: the diagonal is shorter than going across, so the run ends shallower
  const bendV = Math.min(farV, Math.max(Math.min(...served.map((point) => point.v)), outlet[1]))
  const length = farV - bendV + Math.hypot(bendV - outlet[1], collectorU - outlet[0])
  // never shallower than the street's usual inspection box outlet (the lateral crosses the gutters and mains under it): a short run falls steeper, still at its minimum or more
  const end = Math.floor(Math.min(top - fall.main * length, SEWER_RUN.outletMax) * 1000) / 1000
  return { collectorU, farV, bendV, length, top, end, invert: round3(end - bore / 2), deepest }
}

/** The farthest between two inspection boxes of a sewer run, metres (NBR 8160). */
export const INSPECTION_SPACING = 25

export type SewerStop = { readonly u: number; readonly v: number; readonly depth: number }

/**
 * The inspection boxes of the collector short of the outlet's: one where it turns toward the outlet (a change of direction takes a box), the building's at `buildingV`, and as
 * many between as keep every two boxes within `INSPECTION_SPACING` of each other, the outlet's included.
 */
export function sewerStopsOf({ run, outlet, buildingV }: { readonly run: SewerCollector; readonly outlet: readonly [number, number]; readonly buildingV: number }): SewerStop[] {
  const { collectorU, farV, bendV, length, top, end } = run
  const straight = farV - bendV
  const diagonal = length - straight
  const at = (along: number): SewerStop => {
    const depth = top + ((end - top) * along) / Math.max(1e-6, length)
    if (along <= straight || diagonal < 1e-6) return { u: collectorU, v: farV - Math.min(along, straight), depth }
    const share = (along - straight) / diagonal
    return { u: round3(collectorU + (outlet[0] - collectorU) * share), v: round3(bendV + (outlet[1] - bendV) * share), depth }
  }
  const building = buildingV >= bendV ? farV - buildingV : straight + (diagonal * (bendV - buildingV)) / Math.max(1e-6, bendV - outlet[1])
  const marks = [Math.min(length, Math.max(0, building)), ...(diagonal > 1e-6 && Math.abs(collectorU - outlet[0]) > 1e-6 ? [straight] : [])].sort((a, b) => a - b)
  const along: number[] = []
  let previous = 0
  for (const mark of [...marks, length]) {
    const gaps = Math.ceil((mark - previous) / INSPECTION_SPACING)
    for (let step = 1; step < gaps; step++) along.push(previous + ((mark - previous) * step) / gaps)
    if (mark < length) along.push(mark)
    previous = mark
  }
  return along.map(at)
}
