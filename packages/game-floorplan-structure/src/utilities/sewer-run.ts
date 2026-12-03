import { round2 } from './shared'
import type { PlumbingPoint } from './types'

const round3 = (value: number): number => Math.round(value * 1000) / 1000

/** What drains into the sewer (NBR 8160): the bore of its pipe is the house's, the kinds are the plan's plumbing points'. */
export const SEWER_DRAIN_KINDS: ReadonlySet<string> = new Set(['flush', 'shower', 'tap', 'tub', 'machine'])
/** Fall of a sewer run, metres per metre (NBR 8160: 1 % for 100 mm and up, 2 % under it); where the fixtures' branches start, metres under the ground; the collector's bore; the v (in front of the facade) where it leaves the house. */
export const SEWER_RUN = { fall: { main: 0.01, branch: 0.02 }, start: -0.251, bore: 0.1, outletMax: -0.35, leaveV: -0.75 } as const

/** A branch joins the collector at 45 degrees (NBR 8160's junção simples): at least this far across and this far along the collector, metres, from the elbow to the joint. */
export const JUNCTION_LEG = 0.3
/** A box's floor lies this far under the axis of the pipe that runs through it, metres (the pipe's half bore, the bed and the floor slab). */
export const BOX_FLOOR_BELOW_AXIS = 0.12
/** NBR 8160: an inspection box is at most this deep (its floor under the ground, metres); deeper takes a poço de visita of at least `MANHOLE_SIZE`. */
export const INSPECTION_MAX_DEPTH = 1
export const MANHOLE_SIZE = 1.2
export const INSPECTION_SIZE = 0.6

/** Two branches run at least this far apart across their runs and join the collector at least this far apart along it, metres (a bore and a margin): no two lie one over the other or cross at one point. */
export const JOINT_GAP = 0.2

/** The plane of a ground beam's underside, metres under the ground, and how far from it a riser's foot (the cap of its pipe) is kept: faces within a depth step of each other fight (rule 13). */
const GROUND_BEAM_UNDERSIDE = -0.3
const BEAM_CLEAR = 0.0025

/** The level a branch starts at, metres under the ground: the one its joint asks (to the millimetre, never lower, so it falls at least its minimum), off the plane of a ground beam's underside. */
export function branchStartOf(level: number): number {
  const start = Math.ceil(level * 1000 - 1e-9) / 1000
  return Math.abs(start - GROUND_BEAM_UNDERSIDE) < BEAM_CLEAR ? GROUND_BEAM_UNDERSIDE + BEAM_CLEAR : start
}

export type SewerJunction = {
  /** Which side of the collector the fixture is on. */
  readonly side: 1 | -1
  /** How far its branch jogs at 45 degrees from the riser (across and along) onto its lane before running straight to the collector, metres: a fixture whose lane another run already holds. */
  readonly jog: number
  /** The v of the branch's straight run (its lane), and of its joint on the collector, `JUNCTION_LEG` downstream of it. */
  readonly laneV: number
  readonly jointV: number
  /** The u where the jog ends, and where the straight run ends and the 45 degree stretch starts. */
  readonly jogU: number
  readonly elbowU: number
  /** The branch's whole length in plan, from its riser to the joint, metres. */
  readonly length: number
}

/**
 * Where each fixture's branch runs and joins the collector at `collectorU` (NBR 8160's junção simples, 45 degrees, in the flow's direction): the nearest fixtures keep the v of their riser for their run
 * (the lane); a farther one whose lane another holds within `JOINT_GAP` jogs downstream at 45 degrees onto a free lane, so no two runs lie one over the other and no two joints meet. In the order of `drains`.
 */
export function sewerJunctionsOf({ drains, collectorU }: { readonly drains: readonly { readonly u: number; readonly v: number }[]; readonly collectorU: number }): SewerJunction[] {
  const order = drains.map((_, index) => index).sort((a, b) => Math.abs(drains[a]!.u - collectorU) - Math.abs(drains[b]!.u - collectorU) || drains[b]!.v - drains[a]!.v)
  const lanes: number[] = []
  const junctions: SewerJunction[] = []
  for (const index of order) {
    const drain = drains[index]!
    const side = drain.u >= collectorU ? 1 : -1
    const room = Math.abs(drain.u - collectorU) - JUNCTION_LEG
    let jog = 0
    while (lanes.some((other) => Math.abs(other - (drain.v - jog)) < JOINT_GAP - 1e-9)) jog += JOINT_GAP
    const laneV = drain.v - jog
    lanes.push(laneV)
    const jogU = drain.u + (jog <= room + 1e-9 ? -side : side) * jog
    const elbowU = collectorU + side * JUNCTION_LEG
    junctions[index] = { side, jog, laneV, jointV: laneV - JUNCTION_LEG, jogU, elbowU, length: jog * Math.SQRT2 + Math.abs(jogU - elbowU) + JUNCTION_LEG * Math.SQRT2 }
  }
  return junctions
}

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
  /** The v of its far end (the first joint, `JUNCTION_LEG` downstream of the farthest drain), where its axis is `top`. */
  readonly farV: number
  /** The v where it leaves the house and runs straight to the outlet, and its whole length. */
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
  const { start, fall, bore } = SEWER_RUN
  // the collector runs down the middle of the drains: the farthest branch is the shortest it can be, so the whole run is as shallow as the plan lets it
  const collectorU = round2((Math.min(...served.map((point) => point.u)) + Math.max(...served.map((point) => point.u))) / 2)
  const junctions = sewerJunctionsOf({ drains: served, collectorU })
  const farV = Math.max(...junctions.map((junction) => junction.jointV))
  // each branch joins this deep at the earliest (it starts at `start` and falls); the collector, falling toward the outlet, must be no higher than that at every joint
  const ends = served.map((point, index) => {
    const junction = junctions[index]!
    return { v: junction.jointV, depth: start - sewerBranchOf({ kind: point.kind, distance: Math.abs(point.u - collectorU), bore: 0 }).fall * junction.length }
  })
  const deepest = Math.min(...ends.map((join) => join.depth))
  const top = Math.min(...ends.map((join) => join.depth + fall.main * (farV - join.v)))
  // straight down the drains' depth to where it leaves the house (a box there), then straight to the outlet: the diagonal is shorter than going across, so the run ends shallower
  const bendV = Math.min(farV, Math.max(SEWER_RUN.leaveV, outlet[1]))
  const length = farV - bendV + Math.hypot(bendV - outlet[1], collectorU - outlet[0])
  // never shallower than the street's usual inspection box outlet (the lateral crosses the gutters and mains under it): a short run falls steeper, still at its minimum or more
  const end = Math.floor(Math.min(top - fall.main * length, SEWER_RUN.outletMax) * 1000) / 1000
  return { collectorU, farV, bendV, length, top, end, invert: round3(end - bore / 2), deepest }
}

/** The farthest between two inspection boxes of a sewer run, metres (NBR 8160). */
export const INSPECTION_SPACING = 25

export type SewerStop = { readonly u: number; readonly v: number; readonly depth: number }

/**
 * The inspection boxes of the collector short of the outlet's: one where it leaves the house and turns toward the outlet (a change of direction takes a box), and as many between
 * as keep every two boxes within `INSPECTION_SPACING` of each other, the outlet's included.
 */
export function sewerStopsOf({ run, outlet }: { readonly run: SewerCollector; readonly outlet: readonly [number, number] }): SewerStop[] {
  const { collectorU, farV, bendV, length, top, end } = run
  const straight = farV - bendV
  const diagonal = length - straight
  const at = (along: number): SewerStop => {
    const depth = top + ((end - top) * along) / Math.max(1e-6, length)
    if (along <= straight || diagonal < 1e-6) return { u: collectorU, v: farV - Math.min(along, straight), depth }
    const share = (along - straight) / diagonal
    return { u: round3(collectorU + (outlet[0] - collectorU) * share), v: round3(bendV + (outlet[1] - bendV) * share), depth }
  }
  const along: number[] = []
  let previous = 0
  for (const mark of [straight, length]) {
    const gaps = Math.ceil((mark - previous) / INSPECTION_SPACING)
    for (let step = 1; step < gaps; step++) along.push(previous + ((mark - previous) * step) / gaps)
    if (mark < length) along.push(mark)
    previous = mark
  }
  return along.map(at)
}
