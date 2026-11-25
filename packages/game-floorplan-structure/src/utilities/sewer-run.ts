import { round2 } from './shared'
import type { PlumbingPoint } from './types'

const round3 = (value: number): number => Math.round(value * 1000) / 1000

/** What drains into the sewer (NBR 8160): the bore of its pipe is the house's, the kinds are the plan's plumbing points'. */
export const SEWER_DRAIN_KINDS: ReadonlySet<string> = new Set(['flush', 'shower', 'tap', 'tub', 'machine'])
/** Fall of a sewer run, metres per metre (NBR 8160: 1 % for 100 mm and up, 2 % under it); where the fixtures' branches start, metres under the ground; the collector's bore. */
export const SEWER_RUN = { fall: { main: 0.01, branch: 0.02 }, start: -0.13, bore: 0.1, drop: 0.01, outletMax: -0.35 } as const

export type SewerCollector = {
  /** The u the collector runs along, down the plan's depth, until it turns toward the outlet. */
  readonly collectorU: number
  /** The v of its far end (the deepest drain's), where its axis is `top`. */
  readonly farV: number
  readonly top: number
  /** Where its axis is at the outlet (the inspection box of the connection), metres under the ground. */
  readonly end: number
  /** The pipe's bottom at the outlet: what the street's lateral takes up (`UtilityConnection.invert`). */
  readonly invert: number
  /** The deepest the branches go before the collector. */
  readonly deepest: number
}

/**
 * The house's sewer collector as the house lays it and the street takes it: the fixtures' branches fall (2 %) to the collector, the collector (1 %) runs down the plan's depth
 * and across to the connection's inspection box at `outlet` (`[u, v]`). One definition: the construction stages draw these points, the connection's invert is the pipe's bottom at its end.
 */
export function sewerCollectorOf({ drains, outlet }: { readonly drains: readonly Pick<PlumbingPoint, 'kind' | 'u' | 'v'>[]; readonly outlet: readonly [number, number] }): SewerCollector | undefined {
  const served = drains.filter((point) => SEWER_DRAIN_KINDS.has(point.kind))
  if (served.length === 0) return undefined
  const { start, fall, drop, bore } = SEWER_RUN
  // the collector runs down the middle of the drains: the farthest branch is the shortest it can be, so the whole run is as shallow as the plan lets it
  const collectorU = round2((Math.min(...served.map((point) => point.u)) + Math.max(...served.map((point) => point.u))) / 2)
  const farV = Math.max(...served.map((point) => point.v))
  // each branch ends this deep where it joins; the collector, falling toward the outlet, must be under every join, and no deeper than that needs
  const ends = served.map((point) => ({ v: point.v, depth: start - fall.branch * Math.abs(point.u - collectorU) }))
  const deepest = Math.min(...ends.map((join) => join.depth))
  const top = Math.min(...ends.map((join) => join.depth - drop + fall.main * (farV - join.v)))
  const length = Math.max(0, farV - outlet[1]) + Math.abs(collectorU - outlet[0])
  // never shallower than the street's usual inspection box outlet (the lateral crosses the gutters and mains under it): a short run falls steeper, still at its minimum or more
  const end = Math.floor(Math.min(top - fall.main * length, SEWER_RUN.outletMax) * 1000) / 1000
  return { collectorU, farV, top, end, invert: round3(end - bore / 2), deepest }
}
