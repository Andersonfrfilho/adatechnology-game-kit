// Street trees that live with the poles and the networks: where a tree may stand in a planting bed and which species fit under the wires. The rules are those of the urban arborization manuals of the
// power utilities (CEMIG, COPEL): a trunk keeps off the pole, the canopy never goes through the conductors (a small species under the lines, or the canopy pruned in a V or L round them), the luminaire's
// light is not blocked, and roots stay clear of what is buried. `planTrees` picks the positions and species that satisfy them; `validateTrees` finds what any placement breaks.

import { pipePiecesOf } from './pipes'
import { surfacePiecesOf } from './surface'
import type { ParkingBay } from './parking'
import type { UtilityNetworks } from './types'

export const TREE_RULES = {
  /** Trunk to pole, metres. */
  poleClear: 4,
  /** Trunk to a hydrant, an inlet grate or a box. */
  fixtureClear: 2,
  /** Roots to the side of a buried duct bank or pipe (its half width is added). */
  buriedClear: 1,
  /** The canopy top stays this far under the lowest conductor over it (the sag is taken off the attachment height). */
  wireClear: 1.2,
  /** The light cone: a canopy within the crown radius plus this of a luminaire stays this far under it. */
  lampReach: 2,
  lampClear: 3,
  /** A tree keeps off the driveways and their lowered kerbs by this much on each side, and off the ends of a run of bays. */
  drivewayClear: 1.5,
  bayEndClear: 1,
} as const

export const TREE_VIOLATION = {
  NEAR_POLE: 'tree_near_pole',
  BLOCKS_LAMP: 'tree_blocks_lamp',
  NEAR_FIXTURE: 'tree_near_fixture',
  UNDER_WIRES: 'tree_under_wires',
  OVER_BURIED: 'tree_over_buried',
  AT_DRIVEWAY: 'tree_at_driveway',
  AT_BAY_END: 'tree_at_bay_end',
} as const
export type TreeViolationCode = (typeof TREE_VIOLATION)[keyof typeof TREE_VIOLATION]

/** A species as the planner reads it: its mature size (`game-vegetation-species`: `params.height`, `crownRadius`, `trunkRadius`). */
export type TreeSpecies = { readonly id: string; readonly height: number; readonly crownRadius: number; readonly trunkRadius: number }

type Point = readonly [number, number]
export type TreeSite = {
  readonly poles: readonly Point[]
  /** Luminaires: where they hang (x, z) and how high. */
  readonly lamps: readonly { readonly at: Point; readonly height: number }[]
  /** Hydrants, inlets and boxes at the kerb. */
  readonly fixtures: readonly Point[]
  /** Conductors over the street: the ends (x, z) and the height of the lowest of each end, less its sag. */
  readonly wires: readonly { readonly from: Point; readonly to: Point; readonly height: number }[]
  /** Buried pipes and ducts: their ends (x, z) and their diameter. */
  readonly buried: readonly { readonly from: Point; readonly to: Point; readonly diameter: number }[]
  readonly driveways: readonly { readonly x0: number; readonly x1: number }[]
  /** x of the first and last bay line of each run of bays. */
  readonly bayEnds: readonly number[]
}

export type PlacedTree = { readonly bed: number; readonly at: Point; readonly species: TreeSpecies }
export type TreeViolation = { readonly code: TreeViolationCode; readonly bed: number; readonly detail: string }

const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Distance of a point to a segment, in plan. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
  const length2 = dx * dx + dz * dz
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length2))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz))
}

/** Every rule a tree of this species standing here breaks. */
export function violationsOf({ at, species, bed = 0, site, rules = TREE_RULES }: { readonly at: Point; readonly species: TreeSpecies; readonly bed?: number; readonly site: TreeSite; readonly rules?: typeof TREE_RULES }): TreeViolation[] {
  const found: TreeViolation[] = []
  const add = (code: TreeViolationCode, detail: string): void => void found.push({ code, bed, detail })
  for (const pole of site.poles) if (distance(at, pole) < rules.poleClear) add(TREE_VIOLATION.NEAR_POLE, `pole at ${pole[0].toFixed(1)}, ${pole[1].toFixed(1)}`)
  for (const lamp of site.lamps) {
    if (distance(at, lamp.at) < species.crownRadius + rules.lampReach && species.height + rules.lampClear > lamp.height) add(TREE_VIOLATION.BLOCKS_LAMP, `lamp at ${lamp.at[0].toFixed(1)}, ${lamp.at[1].toFixed(1)}`)
  }
  for (const fixture of site.fixtures) if (distance(at, fixture) < rules.fixtureClear) add(TREE_VIOLATION.NEAR_FIXTURE, `fixture at ${fixture[0].toFixed(1)}, ${fixture[1].toFixed(1)}`)
  for (const wire of site.wires) {
    if (distanceToSegment(at, wire.from, wire.to) < species.crownRadius && species.height + rules.wireClear > wire.height) add(TREE_VIOLATION.UNDER_WIRES, `wire ${wire.from[0].toFixed(1)}..${wire.to[0].toFixed(1)} at ${wire.height.toFixed(1)} m`)
  }
  for (const pipe of site.buried) if (distanceToSegment(at, pipe.from, pipe.to) < rules.buriedClear + pipe.diameter / 2 + species.trunkRadius) add(TREE_VIOLATION.OVER_BURIED, `buried at ${pipe.from[0].toFixed(1)}`)
  for (const way of site.driveways) if (at[0] > way.x0 - rules.drivewayClear && at[0] < way.x1 + rules.drivewayClear) add(TREE_VIOLATION.AT_DRIVEWAY, `driveway ${way.x0.toFixed(1)}..${way.x1.toFixed(1)}`)
  for (const end of site.bayEnds) if (Math.abs(at[0] - end) < rules.bayEndClear) add(TREE_VIOLATION.AT_BAY_END, `bay end at ${end.toFixed(1)}`)
  return found
}

export const validateTrees = (trees: readonly PlacedTree[], site: TreeSite, rules = TREE_RULES): TreeViolation[] => trees.flatMap((tree) => violationsOf({ at: tree.at, species: tree.species, bed: tree.bed, site, rules }))

const hashOf = (text: string): number => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967296
}

/**
 * A tree for each planting bed that can have one: along the bed, from its middle outward, one of the species that satisfy every rule at that spot, by seed. Under the
 * wires that means a small species; where none of any size fits (a bed next to a pole, a hydrant, a driveway) the bed stays without a tree. Deterministic by seed.
 */
export function planTrees({ beds, species, site, seed, rules = TREE_RULES }: { readonly beds: readonly (readonly [number, number, number, number])[]; readonly species: readonly TreeSpecies[]; readonly site: TreeSite; readonly seed: number | string; readonly rules?: typeof TREE_RULES }): { readonly trees: PlacedTree[]; readonly bare: readonly number[] } {
  const trees: PlacedTree[] = []
  const bare: number[] = []
  const tallFirst = [...species].sort((a, b) => b.height - a.height || a.id.localeCompare(b.id))
  beds.forEach((bed, index) => {
    const [x0, z0, x1, z1] = bed
    const z = (z0 + z1) / 2
    const middle = (x0 + x1) / 2
    const offsets = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2].filter((offset) => middle + offset > x0 + 0.3 && middle + offset < x1 - 0.3)
    // every species that fits somewhere in the bed is a candidate; one is taken by the seed, so a street of trees under the same wires is not one species repeated
    const fits = tallFirst.flatMap((choice) => {
      const offset = offsets.find((candidate) => violationsOf({ at: [middle + candidate, z], species: choice, bed: index, site, rules }).length === 0)
      return offset === undefined ? [] : [{ choice, offset }]
    })
    if (fits.length > 0) {
      const taken = fits[Math.floor(hashOf(`${seed}|${index}|species`) * fits.length) % fits.length]!
      trees.push({ bed: index, at: [middle + taken.offset, z], species: taken.choice })
      return
    }
    bare.push(index)
  })
  return { trees, bare }
}

/**
 * What the trees of a street must live with, read from its networks: the poles, the luminaires (their height), the hydrants, inlets and boxes at the kerb, the conductors (the lowest height of each span less its sag),
 * the buried pipes and ducts, the driveways and the ends of the runs of bays.
 */
export function treeSiteOf({ networks, driveways, bays }: { readonly networks: Pick<UtilityNetworks, 'nodes' | 'edges'>; readonly driveways: readonly { readonly x0: number; readonly x1: number }[]; readonly bays: readonly ParkingBay[] }): TreeSite {
  const { nodes, edges } = networks
  const at = new Map(nodes.map((node) => [node.id, node.at]))
  const runs = ([0, 1] as const).flatMap((side) => {
    const own = bays.filter((bay) => bay.side === side).sort((a, b) => a.x0 - b.x0)
    return own.flatMap((bay, index) => [...(index === 0 || own[index - 1]!.x1 < bay.x0 - 1e-6 ? [bay.x0] : []), ...(index === own.length - 1 || own[index + 1]!.x0 > bay.x1 + 1e-6 ? [bay.x1] : [])])
  })
  return {
    poles: nodes.filter((node) => node.kind === 'pole').map((node) => [node.at[0], node.at[2]] as const),
    lamps: nodes.filter((node) => node.kind === 'light').map((node) => ({ at: [node.at[0], node.at[2]] as const, height: node.at[1] })),
    fixtures: surfacePiecesOf(networks).filter((piece) => ['hydrant', 'inlet_grate', 'meter_box', 'inspection_cover'].includes(piece.kind)).map((piece) => [piece.at[0], piece.at[2]] as const),
    wires: edges.filter((edge) => /^(lv|mv|telecom)_span$/.test(edge.kind)).flatMap((edge) => {
      const [from, to] = [at.get(edge.from), at.get(edge.to)]
      const heights = (edge as { heights?: readonly number[] }).heights ?? []
      if (!from || !to || heights.length === 0) return []
      return [{ from: [from[0], from[2]] as const, to: [to[0], to[2]] as const, height: Math.min(...heights) - ((edge as { sag?: number }).sag ?? 0) }]
    }),
    buried: pipePiecesOf(networks).map((pipe) => ({ from: [pipe.from[0], pipe.from[2]] as const, to: [pipe.to[0], pipe.to[2]] as const, diameter: pipe.diameter })),
    driveways,
    bayEnds: runs,
  }
}
