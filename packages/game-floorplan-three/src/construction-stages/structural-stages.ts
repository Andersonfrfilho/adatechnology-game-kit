import type * as THREE_NS from 'three'
import { PLASTER_PER_FACE, applyPanels, pillarSectionForWidth, applySlabPanels, beamDepthFor, deepenBondBeams, resolveSlabPanels, slabThicknessFor } from '@adatechnology/game-floorplan-structure'
import type { Outbuilding, PlanStructure, StructurePart } from '@adatechnology/game-floorplan-structure'
import type { Three } from '../kernel-types.js'
import { outsideBoxes } from '../house/solids.js'
import type { Aabb } from '../house/solids.js'
import { addStageBox, buildMasonryPanel, coreWidthOf, createMasonryBatches, masonryMeshes } from './masonry-stage.js'
import type { Chase } from './masonry-stage.js'
import { cutOf, subtractRects, wallLineOf } from './wall-plane.js'
import type { WallRect } from './wall-plane.js'
import { BoxBatch } from './box-batch.js'
import { rectMinus } from './installations-stage.js'

export interface StructuralStageGroups {
  readonly foundation: THREE_NS.Group
  /** The pillars' starter bars out of the footings: seen while the foundation is open, inside the pillars once they are cast. */
  readonly starterBars: THREE_NS.Group
  readonly frame: THREE_NS.Group
  readonly masonry: THREE_NS.Group
  readonly roofFraming: THREE_NS.Group
}

/** A solid of the frame as it is drawn: plan box and heights, after it was fitted to the others (a beam stops under the slab it carries). */
interface Solid {
  readonly id: string
  aabb: [number, number, number, number]
  y0: number
  y1: number
  readonly floor: number
}

/** How far an outbuilding's ground beam reaches past each face of its wall, metres. */
const GROUND_BEAM_LIP = 0.025
/** Top of the ground beams and footings: the masonry starts on it. */
const FOUNDATION_TOP = 0.08
const EPS = 1e-4
/** How far a beam or a pillar reaches into the slab cast on it. */
const SLAB_BITE = 0.04
const PANEL_LAP = 0.01
/** The slab's edge stands this far out of the outer faces of what carries it: never on their plane. */
const SLAB_LIP = 0.005

function addRebarCage(THREE: Three, parent: THREE_NS.Group, box: readonly [number, number, number, number], yBase: number, height: number, rebarMat: THREE_NS.Material): void {
  const [u0, v0, u1, v1] = box
  // the bars sit inside the ground beams too (a pillar is wider than the beam under it): no bar face on a beam face
  const inset = Math.min(0.045, (u1 - u0) * 0.25, (v1 - v0) * 0.25)
  const r = 0.006
  for (const x of [u0 + inset, u1 - inset]) for (const z of [v0 + inset, v1 - inset]) addStageBox(THREE, parent, x - r, yBase, z - r, x + r, yBase + height, z + r, rebarMat)
  for (let y = yBase + 0.08; y < yBase + height - 0.03; y += 0.14) addStageBox(THREE, parent, u0 + inset, y, v0 + inset, u1 - inset, y + 0.006, v1 - inset, rebarMat)
}

/** How far inside the footprint's outer faces the compacted bed stops, metres: inside the outer ground beams, so none of it shows outside the walls. */
const DIRT_BED_INSET = 0.03

/** The bed and the ground slab over the trenches: there before they are dug and once they are backfilled, gone while they are open (`applyConstructionLevel`). */
export const BACKFILL_GROUP = 'stage:1:backfill'

type Rect = readonly [number, number, number, number]

/**
 * A layer lying on the ground (the compacted bed, a ground slab) as the trenches leave it: what is never dug, into `parent`, and what goes back over each trench
 * when it is filled, into `backfill`. One mesh each, both under the layer's own part id.
 */
function addGroundLayer(THREE: Three, parent: THREE_NS.Group, backfill: THREE_NS.Group, rect: Rect, y0: number, y1: number, mat: THREE_NS.Material, id: string, trenches: readonly Rect[]): void {
  const kept = rectMinus(rect, trenches)
  // the layer less what stays is what lies over the trenches, each stretch of it once however the trenches cross
  for (const [group, pieces, partId] of [[parent, kept, id], [backfill, rectMinus(rect, kept), `${id}_backfill`]] as const) {
    const batch = new BoxBatch()
    // a side is laid on the layer's own edge only: a cut side lies under the ground (the trench's wall is the terrain's), and on the planes of the beams,
    // the columns and the other layer it would flicker against
    for (const [x0, z0, x1, z1] of pieces) batch.add([x0, y0, z0, x1, y1, z1], false, ([nx, , nz]) => !(nx < 0 && x0 > rect[0]) && !(nx > 0 && x1 < rect[2]) && !(nz < 0 && z0 > rect[1]) && !(nz > 0 && z1 < rect[3]))
    const mesh = batch.mesh(THREE, mat, partId)
    if (!mesh) continue
    mesh.userData.structurePartId = partId
    group.add(mesh)
  }
}

function createStageMaterials(THREE: Three): Record<string, THREE_NS.Material> {
  return {
    dirt: new THREE.MeshStandardMaterial({ color: 0x8a7250, roughness: 0.96 }),
    footing: new THREE.MeshStandardMaterial({ color: 0x7a766e, roughness: 0.92 }),
    // the ground beams are waterproofed (black bitumen on their top and sides) before the masonry goes up on them
    baldrame: new THREE.MeshStandardMaterial({ color: 0x2c2a27, roughness: 0.7 }),
    slab0: new THREE.MeshStandardMaterial({ color: 0xa6a298, roughness: 0.86 }),
    // pillars, beams and slabs are cast in one concrete: where they meet, they are one surface
    concrete: new THREE.MeshStandardMaterial({ color: 0x9c9890, roughness: 0.82 }),
    lintel: new THREE.MeshStandardMaterial({ color: 0x848078, roughness: 0.8 }),
    rebar: new THREE.MeshStandardMaterial({ color: 0x523a28, roughness: 0.55, metalness: 0.65 }),
    brick: new THREE.MeshStandardMaterial({ color: 0xb85a3a, roughness: 0.88 }),
    block: new THREE.MeshStandardMaterial({ color: 0x989690, roughness: 0.88 }),
    mortar: new THREE.MeshStandardMaterial({ color: 0xc2bdb2, roughness: 0.92 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xa87e4c, roughness: 0.82 }),
    log: new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.86 }),
    sheet: new THREE.MeshStandardMaterial({ color: 0x8e949a, roughness: 0.45, metalness: 0.6 }),
    drywall: new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.85 }),
  }
}

const overlapArea = (a: readonly number[], b: readonly number[]): number =>
  Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)) * Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!))

/** Plaster each side of a bare wall: the bricks, and the bond beams and lintels cast in the wall's line, are this much narrower than the finished wall. */
const PLASTER = PLASTER_PER_FACE

/** A beam cast in a wall's line (a bond beam, a lintel, a slab's beam over a partition) as wide as the wall's bricks: the plaster covers both later. */
/** A solid as narrow as a wall's core (`toCoreWidth` took the render off it): it is cast in the wall. */
function isCastInWall(b: Solid): boolean {
  const width = Math.min(b.aabb[2] - b.aabb[0], b.aabb[3] - b.aabb[1])
  return width <= 0.25 - 2 * PLASTER
}

function toCoreWidth(b: Solid): Solid {
  const alongU = b.aabb[2] - b.aabb[0] >= b.aabb[3] - b.aabb[1]
  const width = alongU ? b.aabb[3] - b.aabb[1] : b.aabb[2] - b.aabb[0]
  if (width > 0.25 || width - 2 * PLASTER < 0.1) return b
  b.aabb = alongU ? [b.aabb[0], b.aabb[1] + PLASTER, b.aabb[2], b.aabb[3] - PLASTER] : [b.aabb[0] + PLASTER, b.aabb[1], b.aabb[2] - PLASTER, b.aabb[3]]
  return b
}

const solidOf = (p: StructurePart): Solid => ({ id: p.id, aabb: [...p.aabb] as Solid['aabb'], y0: p.y0, y1: p.y1, floor: p.floor ?? 0 })

/**
 * The centre line of a wall's bricks across it: the line of a pillar standing in the wall as wide as its core (the pillar is cast in the units' form, so the
 * units line up with it), else the box's own centre. The structure keeps boxes to the centimetre: a 17 cm wall's box stands 5 mm off its pillars' line.
 */
function coreLineOf(wall: ReturnType<typeof wallLineOf>, part: StructurePart, columns: readonly Solid[], core: number): number {
  for (const c of columns) {
    if (c.floor !== (part.floor ?? 0)) continue
    const [across0, across1, along0, along1] = wall.alongU ? [c.aabb[1], c.aabb[3], c.aabb[0], c.aabb[2]] : [c.aabb[0], c.aabb[2], c.aabb[1], c.aabb[3]]
    const standsIn = across0 >= wall.line - wall.thickness / 2 - 1e-3 && across1 <= wall.line + wall.thickness / 2 + 1e-3 && along1 > wall.a0 && along0 < wall.a1
    if (standsIn && Math.abs(across1 - across0 - core) <= 0.006) return (across0 + across1) / 2
  }
  return wall.line
}

/** A wall laid in bricks or blocks (not a timber frame, a log wall, a sheet or drywall). */
const isMasonry = (p: StructurePart): boolean => !/^wood|^log|sheet|drywall|steel|zinc|fabric/.test(p.material) && !/wood|log|drywall|sheet/.test(p.assembly ?? '')

/** A lintel or sill cast in a wall, across it as the wall's bricks are (`coreLineOf`, `coreWidthOf`): it is cast in the units' form, flush with them. */
function alignToWall(solid: Solid, walls: readonly StructurePart[], columns: readonly Solid[], unitId: string | undefined): Solid {
  const alongU = solid.aabb[2] - solid.aabb[0] >= solid.aabb[3] - solid.aabb[1]
  const host = walls.find((w) => (w.floor ?? 0) === solid.floor && wallLineOf(w.aabb).alongU === alongU && overlapArea(w.aabb, solid.aabb) > 0 && solid.y0 < w.y1 + 0.3 && solid.y1 > w.y0)
  // only masonry is laid in units that a lintel is cast flush with; a timber, log or sheet wall keeps the lintel as the structure has it
  if (!host || !isMasonry(host)) return solid
  const wall = wallLineOf(host.aabb)
  const width = coreWidthOf(wall.thickness, unitId), line = coreLineOf(wall, host, columns, width)
  const aabb: Solid['aabb'] = wall.alongU ? [solid.aabb[0], line - width / 2, solid.aabb[2], line + width / 2] : [line - width / 2, solid.aabb[1], line + width / 2, solid.aabb[3]]
  return { ...solid, aabb }
}

/** A stretch of a run (a conduit, a pipe) going up or down inside a wall, in plan: where it stands, from where to where, its radius. */
export interface EmbeddedRun {
  readonly u: number
  readonly v: number
  readonly y0: number
  readonly y1: number
  readonly radius: number
  /** Where a level stretch ends, in plan: it lies along a wall, or goes through it (y0 to y1 is then its bore). */
  readonly end?: { readonly u: number; readonly v: number }
  /** A box set in the wall reaches this far in from (u, v), a point of its face: its radius is then its half width along the wall. */
  readonly depth?: number
  /** It is the box of a switch or an outlet (a timber frame's stud beside it is notched for it; a run goes between the studs). */
  readonly box?: boolean
}

/** What a chase leaves round the run in it, metres: the run never touches the brick. */
const CHASE_CLEAR = 0.003

/** The chase of a level stretch: along the wall in its face, or through it, cut from the face it reaches to as deep as the stretch goes. */
function levelChaseOf(wall: ReturnType<typeof wallLineOf>, core: { readonly line: number; readonly y0: number; readonly y1: number }, r: EmbeddedRun, end: { readonly u: number; readonly v: number }): Chase | undefined {
  const along = wall.alongU ? [r.u, end.u] : [r.v, end.v], across = (wall.alongU ? [r.v, end.v] : [r.u, end.u]).map((x) => x - core.line)
  const a0 = Math.min(...along) - r.radius - CHASE_CLEAR, a1 = Math.max(...along) + r.radius + CHASE_CLEAR
  if (a1 < wall.a0 || a0 > wall.a1 || r.y1 <= core.y0 || r.y0 >= core.y1) return undefined
  if (Math.min(...across) > wall.thickness / 2 || Math.max(...across) < -wall.thickness / 2) return undefined
  const side = across[0]! + across[1]! >= 0 ? 1 : -1
  return { a0, a1, y0: Math.max(core.y0, r.y0), y1: Math.min(core.y1, r.y1), side, back: Math.min(side * across[0]!, side * across[1]!) - r.radius - CHASE_CLEAR }
}

/** The chases a wall gets for the runs inside its core: on the face each run is nearer, as deep as it reaches into the units. */
function chasesIn(wall: ReturnType<typeof wallLineOf>, core: { readonly line: number; readonly width: number; readonly y0: number; readonly y1: number }, runs: readonly EmbeddedRun[]): Chase[] {
  const out: Chase[] = []
  for (const r of runs) {
    if (r.end) {
      const chase = levelChaseOf(wall, core, r, r.end)
      if (chase) out.push(chase)
      continue
    }
    const along = wall.alongU ? r.u : r.v, across = (wall.alongU ? r.v : r.u) - core.line
    // a run whose side reaches into the wall's span is cut into it too (a box beside a pillar, its centre past the end of the masonry)
    if (along + r.radius + CHASE_CLEAR < wall.a0 || along - r.radius - CHASE_CLEAR > wall.a1 || r.y1 <= core.y0 || r.y0 >= core.y1) continue
    // a run outside the wall's thickness is not in it; one wholly in the render does not reach the units
    if (Math.abs(across) > wall.thickness / 2 + 1e-6) continue
    // (a run that reaches past the wall's centre line, a box set deep, has its chase's bottom past it: a negative distance, the cut goes on through the centre)
    const back = Math.abs(across) - (r.depth ?? r.radius) - CHASE_CLEAR
    // (whether it reaches the units is told where they are laid, by their own width: a log is wider than a brick core)
    out.push({ a0: along - r.radius - CHASE_CLEAR, a1: along + r.radius + CHASE_CLEAR, y0: Math.max(core.y0, r.y0), y1: Math.min(core.y1, r.y1), side: across >= 0 ? 1 : -1, back, ...(r.box ? { box: true } : {}) })
  }
  return out
}

const isLintel = (id: string): boolean => /lintel|sillbeam|sill_beam/.test(id)
const isGroundBeam = (p: StructurePart): boolean => p.beamKind === 'ground_beam' || /^(ground_beam_|base_beam_)/.test(p.id)
const isFoundation = (p: StructurePart): boolean =>
  isGroundBeam(p) || (p.role === 'slab' && p.floor === 0 && !p.id.includes('top') && p.y0 < 0.3) || /^(footing_pier_|joist_|foundation_raft)/.test(p.id)

/** The concrete of a foundation part as it is drawn (ground beams and footings stand to `FOUNDATION_TOP`, the ground slab a little over the ground). */
function foundationSolid(p: StructurePart): Solid & { readonly kind: 'baldrame' | 'footing' | 'slab0' } {
  const [u0, v0, u1, v1] = p.aabb
  if (isGroundBeam(p)) return { id: p.id, aabb: [u0, v0, u1, v1], y0: Math.min(p.y0, -0.25), y1: Math.max(p.y1, FOUNDATION_TOP), floor: 0, kind: 'baldrame' }
  if (p.id.startsWith('footing_pier_')) return { id: p.id, aabb: [u0 - 0.06, v0 - 0.06, u1 + 0.06, v1 + 0.06], y0: Math.min(p.y0, -0.45), y1: Math.max(p.y1, 0.03), floor: 0, kind: 'footing' }
  return { id: p.id, aabb: [u0, v0, u1, v1], y0: -0.08, y1: 0.02, floor: 0, kind: 'slab0' }
}

/**
 * Slabs reach the outer faces of the bond beams they rest on, and every beam or pillar under a slab stops just inside it: a beam and the slab over it
 * never share a face on one plane (their tops on one plane were the flickering bands of the ceiling), nor leave a seam for light to leak through.
 */
function seatSlabs(slabs: Solid[], carriers: Solid[], beams: readonly Solid[]): void {
  // each slab with its own panels: another slab on the floor (an outbuilding's) never stands for its edge
  const slabOf = (s: Solid): string => `${s.floor}:${s.id.replace(/_p\d+$/, '')}`
  for (const key of new Set(slabs.map(slabOf))) {
    const own = slabs.filter((s) => slabOf(s) === key)
    const f = own[0]!.floor
    const bounds = [Math.min(...own.map((s) => s.aabb[0])), Math.min(...own.map((s) => s.aabb[1])), Math.max(...own.map((s) => s.aabb[2])), Math.max(...own.map((s) => s.aabb[3]))]
    const under = carriers.filter((c) => c.floor === f && own.some((s) => overlapArea(c.aabb, s.aabb) > EPS && c.y1 > s.y0 - 0.05 && c.y1 <= s.y1 + EPS))
    if (!under.length) continue
    // the edge is cast against the bond beam's face, flush with the wall: a pillar deeper than the wall stands out under it, the slab does not follow it
    // (a side is reached by the beams that run along it: the end of a crossing bond beam reaches past the wall's bricks)
    const along = (alongU: boolean): Solid[] => {
      const own = under.filter((c) => beams.includes(c) && c.aabb[2] - c.aabb[0] >= c.aabb[3] - c.aabb[1] === alongU)
      return own.length ? own : under
    }
    const [acrossU, acrossV] = [along(false), along(true)]
    const reach = [Math.min(...acrossU.map((c) => c.aabb[0])), Math.min(...acrossV.map((c) => c.aabb[1])), Math.max(...acrossU.map((c) => c.aabb[2])), Math.max(...acrossV.map((c) => c.aabb[3]))]
    for (const s of own) {
      for (const k of [0, 1] as const) if (Math.abs(s.aabb[k] - bounds[k]!) < EPS && reach[k]! < s.aabb[k] + SLAB_LIP && s.aabb[k] - reach[k]! < 0.3) s.aabb[k] = reach[k]! - SLAB_LIP
      for (const k of [2, 3] as const) if (Math.abs(s.aabb[k] - bounds[k]!) < EPS && reach[k]! > s.aabb[k] - SLAB_LIP && reach[k]! - s.aabb[k] < 0.3) s.aabb[k] = reach[k]! + SLAB_LIP
    }
    // the panels of one slab overlap a little where they meet (one concrete): no seam between them for the sun's shadow to leak through
    for (const s of own) {
      for (const k of [0, 1] as const) if (s.aabb[k] > bounds[k]! + EPS) s.aabb[k] -= PANEL_LAP
      for (const k of [2, 3] as const) if (s.aabb[k] < bounds[k]! - EPS) s.aabb[k] += PANEL_LAP
    }
  }
  for (const c of carriers) {
    const over = slabs.filter((s) => overlapArea(c.aabb, s.aabb) > EPS && c.y1 > s.y0 - 0.05 && c.y1 <= s.y1 + EPS && c.y0 < s.y0 - EPS)
    // cast together: the beam runs a little into the slab (one concrete, one colour), so no seam is left for the sun's shadow to leak light through
    // (into every slab it carries: one thinner than the others over it has its bottom higher)
    if (over.length) c.y1 = Math.max(...over.map((s) => s.y0 + Math.min(SLAB_BITE, (s.y1 - s.y0) / 2)))
  }
}

/**
 * A lintel or sill beam as it is cast: not inside a deeper bond beam that already spans the opening (it is dropped), shortened to the faces of the pillars
 * at its ends (its end on a pillar's face flickered), and under the beam above it.
 */
function fitLintel(l: Solid, beams: readonly Solid[], columns: readonly Solid[], crossing: readonly Solid[] = []): Solid | null {
  const wall = wallLineOf(l.aabb)
  for (const b of beams) {
    if (overlapArea(l.aabb, b.aabb) < EPS || b.y1 <= l.y0 + EPS || b.y0 >= l.y1 - EPS) continue
    if (b.y0 <= l.y0 + EPS) return null
    l.y1 = Math.min(l.y1, b.y0)
  }
  let a0 = wall.a0, a1 = wall.a1
  const mid = (a0 + a1) / 2
  for (const c of columns) {
    const cut = cutOf(wall, c.aabb, c.y0, c.y1)
    if (!cut || cut.y1 <= l.y0 || cut.y0 >= l.y1) continue
    if (cut.a1 <= mid) a0 = Math.max(a0, cut.a1)
    else if (cut.a0 >= mid) a1 = Math.min(a1, cut.a0)
  }
  // a wall crossing the lintel's end keeps its bricks: the lintel bears up to the face of its core, never into it
  for (const c of crossing) {
    if (c.y1 <= l.y0 + EPS || c.y0 >= l.y1 - EPS) continue
    const [c0, c1] = wall.alongU ? [c.aabb[0], c.aabb[2]] : [c.aabb[1], c.aabb[3]]
    const [d0, d1] = wall.alongU ? [c.aabb[1], c.aabb[3]] : [c.aabb[0], c.aabb[2]]
    if (d1 <= wall.line - wall.thickness / 2 + EPS || d0 >= wall.line + wall.thickness / 2 - EPS) continue
    if (c1 > a0 && c0 <= a0 + EPS) a0 = Math.max(a0, c1)
    else if (c0 < a1 && c1 >= a1 - EPS) a1 = Math.min(a1, c0)
  }
  if (a1 - a0 < 0.05 || l.y1 - l.y0 < 0.02) return null
  l.aabb = wall.alongU ? [a0, l.aabb[1], a1, l.aabb[3]] : [l.aabb[0], a0, l.aabb[2], a1]
  return l
}

/** The outbuilding's structure in the terms of the house's: footings, ground beams, corner pillars, bond beams, the slab over them, lintels, sills and walls. */
export function outbuildingParts(e: Outbuilding): { parts: StructurePart[]; openings: { readonly id: string; readonly aabb: readonly number[]; readonly y0: number; readonly y1: number }[] } {
  const [a0, b0, a1, b1] = e.aabb
  const ceiling = e.ceiling || 2.6
  const th = e.thickness || 0.15
  const h = th / 2
  const part = (id: string, role: StructurePart['role'], aabb: readonly number[], y0: number, y1: number, material = 'concrete', extra: Partial<StructurePart> = {}): StructurePart =>
    ({ id: `${e.id}_${id}`, role, material, aabb: aabb as StructurePart['aabb'], y0, y1, floor: 0, mass: 0, ...extra }) as StructurePart
  const parts: StructurePart[] = []
  const sides: readonly [string, readonly number[]][] = [
    ['north', [a0 - h, b0 - h, a1 + h, b0 + h]],
    ['south', [a0 - h, b1 - h, a1 + h, b1 + h]],
    ['west', [a0 - h, b0 - h, a0 + h, b1 + h]],
    ['east', [a1 - h, b0 - h, a1 + h, b1 + h]],
  ]
  for (const [side, box] of sides) {
    // the ground beam is wider than the wall it carries (the render and the pillars' faces stand on it, never on its edge)
    const footing = [box[0]! - GROUND_BEAM_LIP, box[1]! - GROUND_BEAM_LIP, box[2]! + GROUND_BEAM_LIP, box[3]! + GROUND_BEAM_LIP]
    parts.push(part(`ground_beam_${side}`, 'beam', footing, -0.25, FOUNDATION_TOP, 'concrete', { beamKind: 'ground_beam' }))
    parts.push(part(`bond_beam_${side}`, 'beam', box, ceiling - 0.2, ceiling, 'concrete', { beamKind: 'bond_beam' }))
  }
  // the corner pillars of NBR 6118 (360 cm², 14 cm the least side) in its walls' core, flush with the outer corner and running in along the wall, as the
  // house's: never out of the walls' faces nor of the slab's edge
  const section = pillarSectionForWidth(th - 2 * PLASTER_PER_FACE)
  const corners: readonly (readonly [number, number, number])[] = [[a0, b0, 1], [a1, b0, -1], [a0, b1, 1], [a1, b1, -1]]
  corners.forEach(([u, v, inward], k) => {
    const outer = u - inward * h, [s0, s1] = inward > 0 ? [outer, outer + section.along] : [outer - section.along, outer]
    parts.push(part(`column_${k}`, 'column', [s0, v - section.across / 2, s1, v + section.across / 2], 0, ceiling))
  })
  // the same slab system as the house's, by the structure's rule for its span
  const slabThickness = slabThicknessFor([{ short: Math.min(a1 - a0, b1 - b0), long: Math.max(a1 - a0, b1 - b0) }], true)
  parts.push(part('slab', 'slab', [a0 - h, b0 - h, a1 + h, b1 + h], ceiling - slabThickness, ceiling))
  const openings: { id: string; aabb: number[]; y0: number; y1: number }[] = []
  const opening = (o: Outbuilding['doors'][number], y0: number, y1: number, sill: boolean): void => {
    const alongU = o.axis === 'u'
    const at = o.at ?? (alongU ? o.u : o.v)
    const pos = o.pos ?? (alongU ? o.v : o.u)
    const w = o.width || 0.85
    const span = (reach: number): number[] => (alongU ? [at - w / 2 - reach, pos - h, at + w / 2 + reach, pos + h] : [pos - h, at - w / 2 - reach, pos + h, at + w / 2 + reach])
    openings.push({ id: o.id, aabb: span(0), y0, y1 })
    parts.push(part(`${o.id}_lintel`, 'beam', span(0.2), y1, y1 + 0.25))
    if (sill) parts.push(part(`${o.id}_sillbeam`, 'beam', span(0.2), y0 - 0.1, y0))
  }
  for (const d of e.doors || []) opening(d, 0, d.height ?? 2.1, false)
  for (const w of e.windows || []) opening(w, w.y0 ?? 1, w.y1 ?? 2, true)
  e.walls.forEach((w, i) => {
    const aabb = w.axis === 'u' ? [w.u0, w.v0 - h, w.u1, w.v0 + h] : [w.u0 - h, w.v0, w.u0 + h, w.v1]
    parts.push(part(`wall_${i}`, 'wall', aabb, 0, ceiling, 'brick'))
  })
  return { parts, openings }
}

/**
 * The masonry of one wall line laid as one: its collinear parts (piers, sills, spandrels, the panels between pillars) of the same storey, build and thickness
 * joined into one part over their whole stretch, with the openings they leave between them as gaps. Laid part by part, every part boundary was a straight
 * seam through the courses; laid as one, the courses run whole and are only cut round what stands in them.
 */
function wallRuns(walls: readonly StructurePart[]): { part: StructurePart; gaps: WallRect[] }[] {
  const key = (p: StructurePart): string => {
    const w = wallLineOf(p.aabb)
    return [p.floor ?? 0, w.alongU ? 'u' : 'v', w.line.toFixed(2), w.thickness.toFixed(2), p.assembly ?? '', p.material].join('|')
  }
  const byLine = new Map<string, StructurePart[]>()
  for (const p of walls) {
    const k = key(p)
    const list = byLine.get(k)
    if (list) list.push(p)
    else byLine.set(k, [p])
  }
  const runs: { part: StructurePart; gaps: WallRect[] }[] = []
  for (const list of byLine.values()) {
    const sorted = [...list].sort((a, b) => wallLineOf(a.aabb).a0 - wallLineOf(b.aabb).a0)
    let group: StructurePart[] = []
    let end = -Infinity
    const flush = (): void => {
      if (!group.length) return
      const lines = group.map((g) => wallLineOf(g.aabb))
      const a0 = Math.min(...lines.map((l) => l.a0)), a1 = Math.max(...lines.map((l) => l.a1))
      const y0 = Math.min(...group.map((g) => g.y0)), y1 = Math.max(...group.map((g) => g.y1))
      const first = group[0]!, w = lines[0]!
      const aabb = (w.alongU ? [a0, first.aabb[1], a1, first.aabb[3]] : [first.aabb[0], a0, first.aabb[2], a1]) as StructurePart['aabb']
      const gaps = subtractRects({ a0, a1, y0, y1 }, group.map((g, k) => ({ a0: lines[k]!.a0, a1: lines[k]!.a1, y0: g.y0, y1: g.y1 })))
      runs.push({ part: { ...first, id: group.map((g) => g.id).join('+'), aabb, y0, y1 }, gaps })
      group = []
    }
    for (const p of sorted) {
      const l = wallLineOf(p.aabb)
      if (group.length && l.a0 > end + 0.02) flush()
      group.push(p)
      end = Math.max(end, l.a1)
    }
    flush()
  }
  return runs
}


/** The structure the stages draw: the plan's structure in panels (slab panels on beams, walls cut at their pillars and openings), with the outbuildings. */
function detailedParts(rawStructure: PlanStructure): StructurePart[] {
  const resolved = resolveSlabPanels(true)
  const slabOptions = resolved && rawStructure.levels.length <= resolved.maxStoreys ? resolved : undefined
  const slabbed = slabOptions ? applySlabPanels({ parts: rawStructure.parts, supports: rawStructure.supports }, rawStructure, slabOptions) : { parts: rawStructure.parts, supports: rawStructure.supports }
  const walled = applyPanels(slabbed, rawStructure, 'panels', slabOptions && rawStructure.construction.frame.rebar ? (span) => beamDepthFor(span, slabOptions) : undefined)
  return (slabOptions ? deepenBondBeams(walled, rawStructure, slabOptions) : walled).parts
}

/**
 * The bare structure by construction stage: the foundation (footings, ground beams, starter bars), the frame (pillars, bond beams, slabs) and the masonry
 * (walls, lintels and sills, laid between the frame's members). Every solid is fitted to the ones it touches so that no two of them draw a face on the same plane.
 */
/** A piece of the frame, less what the apartment's block (`block`, the boxes it laid) already has there: the unit's frame stops where the block's own slabs carry on. */
function addFrameBox(THREE: Three, parent: THREE_NS.Group, box: Aabb, mat: THREE_NS.Material, id: string, block: readonly Aabb[]): void {
  for (const b of block.length ? outsideBoxes(box, block) : [box]) addStageBox(THREE, parent, b[0], b[1], b[2], b[3], b[4], b[5], mat, id)
}

export function buildStructuralStageGroups(THREE: Three, rawStructure: PlanStructure | undefined, outbuildings?: readonly Outbuilding[], runs: readonly EmbeddedRun[] = [], block: readonly Aabb[] = [], trenches: readonly Rect[] = [], slabOpenings: readonly Aabb[] = []): StructuralStageGroups {
  const foundation = new THREE.Group()
  foundation.name = 'stage:1:foundation'
  const frame = new THREE.Group()
  frame.name = 'stage:2:frame'
  const masonry = new THREE.Group()
  masonry.name = 'stage:3:masonry'
  const roofFraming = new THREE.Group()
  roofFraming.name = 'stage:7:roof_framing'
  const starterBars = new THREE.Group()
  starterBars.name = 'stage:1:starter_bars'
  const groups: StructuralStageGroups = { foundation, starterBars, frame, masonry, roofFraming }
  if (!rawStructure) return groups

  const mats = createStageMaterials(THREE)
  // (the yard tank's timber trestle is put up with the tank, by the installations: the frame never draws its posts and bearers a second time)
  const parts = detailedParts(rawStructure).filter((p) => p.role !== 'roof' && !/^(rafter_|ridge|trestle_)/.test(p.id))
  const openings: { id: string; aabb: readonly number[]; y0: number; y1: number }[] = []
  for (const e of outbuildings ?? []) {
    const ob = outbuildingParts(e)
    parts.push(...ob.parts)
    openings.push(...ob.openings)
  }

  const backfill = new THREE.Group()
  backfill.name = BACKFILL_GROUP
  foundation.add(backfill)
  // the excavated, compacted bed under every footprint
  // what stands on the ground (the roof's rafters are of the ground floor too, but they overhang the walls: they are not the footprint)
  const footprint = rawStructure.parts.filter((p) => p.y0 <= 0.1)
  if (footprint.length) {
    // under the house only, its edge inside the outer ground beams: the backfill round them leaves no band of it outside the walls
    addGroundLayer(THREE, foundation, backfill, [Math.min(...footprint.map((p) => p.aabb[0])) + DIRT_BED_INSET, Math.min(...footprint.map((p) => p.aabb[1])) + DIRT_BED_INSET, Math.max(...footprint.map((p) => p.aabb[2])) - DIRT_BED_INSET, Math.max(...footprint.map((p) => p.aabb[3])) - DIRT_BED_INSET], -0.06, 0.006, mats.dirt!, 'foundation_dirt_bed', trenches)
  }
  for (const e of outbuildings ?? []) addGroundLayer(THREE, foundation, backfill, [e.aabb[0] + DIRT_BED_INSET, e.aabb[1] + DIRT_BED_INSET, e.aabb[2] - DIRT_BED_INSET, e.aabb[3] - DIRT_BED_INSET], -0.06, 0.006, mats.dirt!, `${e.id}_dirt_bed`, trenches)

  const seen = new Set<string>()
  const foundations = parts.filter(isFoundation).filter((p) => !seen.has(p.id) && !!seen.add(p.id)).map(foundationSolid)
  for (const s of foundations) {
    // a ground slab lies on the ground as the bed does: a trench is dug through it (the pipe passes under a ground beam and a footing)
    if (s.kind === 'slab0') addGroundLayer(THREE, foundation, backfill, s.aabb, s.y0, s.y1, mats.slab0!, s.id, trenches)
    else addStageBox(THREE, foundation, s.aabb[0], s.y0, s.aabb[1], s.aabb[2], s.y1, s.aabb[3], mats[s.kind]!, s.id)
  }

  const columnParts = parts.filter((p) => p.role === 'column' && !isFoundation(p))
  const columns: (Solid & { readonly tank: boolean; readonly material: string })[] = columnParts.map((p) => ({ ...solidOf(p), tank: p.id.startsWith('tank_'), material: p.material }))
  const slabs = parts.filter((p) => p.role === 'slab' && !isFoundation(p)).map(solidOf)
  const beamParts = parts.filter((p) => p.role === 'beam' && !isFoundation(p))
  const unitId = rawStructure.construction.walls.unit
  const unit = typeof unitId === 'string' ? unitId : undefined
  const wallParts = parts.filter((x) => x.role === 'wall' || x.role === 'partition')
  // a beam cast in a wall (a bond beam, the beam over an opening) is cast in its units' form: as wide as them and on their line
  const inWall = (b: Solid): Solid => (isCastInWall(b) ? alignToWall(b, wallParts, columns, unit) : b)
  const beams = beamParts.filter((p) => !isLintel(p.id)).map(solidOf).map(toCoreWidth).map(inWall)
  seatSlabs(slabs.filter((s) => !s.id.startsWith('tank_')), [...beams, ...columns.filter((c) => !c.tank)], beams)

  for (const c of columns) {
    const mat = c.material === 'wood_soft' || c.material === 'wood_hard' ? mats.wood! : c.material === 'steel' ? mats.sheet! : mats.concrete!
    addFrameBox(THREE, frame, [c.aabb[0], c.y0, c.aabb[1], c.aabb[2], c.y1, c.aabb[3]], mat, c.id, block)
    if (c.tank || c.y0 > 0.1 || c.material !== 'concrete') continue
    if (c.floor === 0) addRebarCage(THREE, starterBars, c.aabb, 0, 0.42, mats.rebar!)
  }
  for (const b of beams) {
    const p = beamParts.find((x) => x.id === b.id)
    addFrameBox(THREE, frame, [b.aabb[0], b.y0, b.aabb[1], b.aabb[2], b.y1, b.aabb[3]], p && (p.material === 'wood_soft' || p.material === 'wood_hard') ? mats.wood! : mats.concrete!, b.id, block)
  }
  for (const s of slabs) addFrameBox(THREE, frame, [s.aabb[0], s.y0, s.aabb[1], s.aabb[2], s.y1, s.aabb[3]], mats.concrete!, s.id, [...block, ...slabOpenings])

  // lintels and sills are cast with the masonry they bear on, never hanging in the frame
  // the cores of the walls (their bricks as they are laid across them): where a lintel's end meets a crossing wall
  const wallCores: Solid[] = wallParts.filter(isMasonry).map((w) => {
    const line = wallLineOf(w.aabb), width = coreWidthOf(line.thickness, unit), centre = coreLineOf(line, w, columns, width)
    return { ...solidOf(w), aabb: line.alongU ? [w.aabb[0], centre - width / 2, w.aabb[2], centre + width / 2] : [centre - width / 2, w.aabb[1], centre + width / 2, w.aabb[3]] }
  })
  const lintels = beamParts.filter((p) => isLintel(p.id)).map(solidOf).map(toCoreWidth).map(inWall).map((l) => fitLintel(l, beams, columns, wallCores.filter((w) => wallLineOf(w.aabb).alongU !== wallLineOf(l.aabb).alongU))).filter((l): l is Solid => l !== null)
  for (const l of lintels) addStageBox(THREE, masonry, l.aabb[0], l.y0, l.aabb[1], l.aabb[2], l.y1, l.aabb[3], mats.lintel!, l.id)

  const batches = createMasonryBatches()
  const laid: Solid[] = []
  const solids: readonly Solid[] = [...foundations, ...columns, ...beams, ...slabs, ...lintels]
  for (const run of wallRuns(wallParts)) {
    const p = run.part
    const wall = wallLineOf(p.aabb)
    // what the run's parts leave open inside it (the windows and doors between its piers, sills and spandrels) stays open
    const cuts: WallRect[] = [...run.gaps]
    for (const s of [...solids, ...laid]) {
      // a pillar seated into a slab still owns its whole storey in the wall: no unit is laid over its head
      const top = columns.includes(s as (typeof columns)[number]) ? s.y1 + 0.3 : s.y1
      const cut = cutOf(wall, s.aabb, s.y0, top)
      if (cut) cuts.push(cut)
    }
    for (const o of openings) {
      const cut = cutOf(wall, o.aabb, o.y0, o.y1)
      if (cut) cuts.push(cut)
    }
    const coreWidth = coreWidthOf(wall.thickness, unit)
    const coreLine = coreLineOf(wall, p, columns, coreWidth)
    const filled = buildMasonryPanel(batches, p, { cuts, courseBase: (p.floor ?? 0) === 0 ? FOUNDATION_TOP : p.y0, unitId: unit, coreLine, chases: chasesIn(wall, { line: coreLine, width: coreWidth, y0: p.y0, y1: p.y1 }, runs) })
    // a wall already laid stands in the next one's way by its bricks as laid (its core, less what a pillar took of it), not by its box or the render it gets
    // later: the next wall's units butt against them
    const half = coreWidth / 2
    for (const r of filled) laid.push({ id: p.id, aabb: wall.alongU ? [r.a0, coreLine - half, r.a1, coreLine + half] : [coreLine - half, r.a0, coreLine + half, r.a1], y0: r.y0, y1: r.y1, floor: p.floor ?? 0 })
  }
  for (const mesh of masonryMeshes(THREE, batches, mats, 'masonry')) masonry.add(mesh)
  return groups
}
