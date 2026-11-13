import { ALLOWABLE_SOIL_PRESSURE, footingLoad, isFooting, onStripFooting } from '../footing'
import type { LoadFlows } from '../footing'
import { loadFlowsAtRest } from '../loads'
import { isConcreteSlab } from '../slab-panels/apply'
import { bracedLength, pillarDesign, pillarLoad, sectionOf, withinCapacity } from '../pillar-design'
import { roofOn, roofOver, slabLoads, slabThicknessFor } from '../slab-design'
import { eaveOverhang, MAX_ROOF_OVERHANG } from '../roof-overhang'
import { GROUND } from '../types'
import type { Structure, StructurePart, Support } from '../types'
import { isMasonryWall } from './masonry'
import { isPedestal } from './load-path'
import { MAX_COLUMN_SLENDERNESS, STRUCTURAL_VIOLATION } from './codes'
import type { StructuralViolation } from './codes'

/** How far two parts may share a volume at a joint and still be two parts that meet (a bar's cover, the bed of a bearing), metres in each direction. */
const JOINT = 0.03
const EPSILON = 0.005

const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0)
const inPlan = (a: StructurePart, b: StructurePart, by = EPSILON): boolean => overlap(a.aabb[0], a.aabb[2], b.aabb[0], b.aabb[2]) > by && overlap(a.aabb[1], a.aabb[3], b.aabb[1], b.aabb[3]) > by
const leastSide = (part: StructurePart): number => Math.min(part.aabb[2] - part.aabb[0], part.aabb[3] - part.aabb[1])
const isConcreteColumn = (part: StructurePart): boolean => part.role === 'column' && part.material === 'concrete' && !isPedestal(part)

/** A pillar cast in a masonry wall (confined masonry): the wall it is cast against holds it all along its height. */
const inWall = (column: StructurePart, parts: readonly StructurePart[]): boolean =>
  parts.some((p) => isMasonryWall(p) && inPlan(p, column) && overlap(p.y0, p.y1, column.y0, column.y1) >= (column.y1 - column.y0) / 2)

/** Free concrete pillars no slenderer than NBR 6118 allows without second-order analysis: λ = l_e √12 / b over their longest braced stretch. */
function slendernessViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const out: StructuralViolation[] = []
  for (const column of structure.parts.filter(isConcreteColumn)) {
    if (inWall(column, structure.parts)) continue
    const length = bracedLength(column, structure)
    const lambda = (length * Math.sqrt(12)) / leastSide(column)
    if (lambda > MAX_COLUMN_SLENDERNESS + EPSILON)
      out.push({ code: STRUCTURAL_VIOLATION.COLUMN_TOO_SLENDER, part: column.id, message: `${column.id} runs ${length.toFixed(2)} m unbraced on a ${leastSide(column).toFixed(2)} m side: λ ${lambda.toFixed(0)} passes ${MAX_COLUMN_SLENDERNESS} (NBR 6118 15.8)` })
  }
  return out
}

/**
 * A concrete pillar standing on the soil stands on a foundation: its own footing (a pedestal under it), or the strip footing under a ground beam or a wall it
 * stands in. On the bare soil, nothing spreads its load.
 */
function foundationViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const onSoil = new Set(structure.supports.filter((s) => s.on === GROUND && s.bears !== false).map((s) => s.part))
  return structure.parts
    .filter((p) => isConcreteColumn(p) && onSoil.has(p.id) && !onStripFooting(p.aabb, structure))
    .map((p) => ({ code: STRUCTURAL_VIOLATION.PILLAR_WITHOUT_FOUNDATION, part: p.id, message: `${p.id} stands on the soil with no footing under it` }))
}

/** A beam held at one point only turns about it (a mechanism): it needs two supports, or a bearing along its length. */
function singleSupportViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const byId = new Map(structure.parts.map((part) => [part.id, part]))
  const out: StructuralViolation[] = []
  for (const beam of structure.parts.filter((p) => p.role === 'beam' && p.material === 'concrete')) {
    const supports = structure.supports.filter((s: Support) => s.part === beam.id && s.bears !== false)
    if (supports.length !== 1 || supports[0]!.on === GROUND) continue
    const on = byId.get(supports[0]!.on)
    if (!on) continue
    const alongU = beam.aabb[2] - beam.aabb[0] >= beam.aabb[3] - beam.aabb[1]
    const held = alongU ? overlap(beam.aabb[0], beam.aabb[2], on.aabb[0], on.aabb[2]) : overlap(beam.aabb[1], beam.aabb[3], on.aabb[1], on.aabb[3])
    const length = alongU ? beam.aabb[2] - beam.aabb[0] : beam.aabb[3] - beam.aabb[1]
    if (held < length / 2)
      out.push({ code: STRUCTURAL_VIOLATION.BEAM_SINGLE_SUPPORT, part: beam.id, message: `${beam.id} rests on ${on.id} alone, over ${Math.max(0, held).toFixed(2)} of its ${length.toFixed(2)} m: it needs a second support` })
  }
  return out
}

/** The long plan axis of a linear member (a beam, a wall), its width across it; none for a part as wide as long (a slab, a pillar). */
function axisOf(part: StructurePart): { alongU: boolean; width: number } | undefined {
  const du = part.aabb[2] - part.aabb[0]
  const dv = part.aabb[3] - part.aabb[1]
  if (Math.max(du, dv) < 2 * Math.min(du, dv)) return undefined
  return { alongU: du >= dv, width: Math.min(du, dv) }
}

const isFrame = (part: StructurePart): boolean => part.role === 'beam' && part.unit === undefined

/**
 * A beam laid on the line of another linear member it is not joined to, the two in the same volume beyond a joint: one is built through the other (an eave
 * beam run into the masonry over a door, two beams cast into each other end to end with no bearing). Members that cross meet at a node, and masonry laid on
 * one line is one masonry: those are no overlap.
 */
function overlapViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const joined = new Set(structure.supports.flatMap((s) => [`${s.part}|${s.on}`, `${s.on}|${s.part}`]))
  const linear = structure.parts.filter((p) => (isFrame(p) || p.role === 'wall' || p.role === 'partition') && p.unit === undefined && axisOf(p) !== undefined)
  const out: StructuralViolation[] = []
  const byId = new Map(structure.parts.map((part) => [part.id, part]))
  const onPillars = (part: StructurePart): boolean => {
    const under = structure.supports.filter((s) => s.part === part.id && s.bears !== false).map((s) => byId.get(s.on))
    return under.length > 0 && under.every((p) => p?.role === 'column')
  }
  for (const a of linear.filter((p) => isFrame(p) && onPillars(p))) {
    const axis = axisOf(a)!
    for (const b of linear) {
      if (b === a || a.host === b.id || b.host === a.id || joined.has(`${a.id}|${b.id}`)) continue
      if (axisOf(b)!.alongU !== axis.alongU || !inPlan(a, b, JOINT) || overlap(a.y0, a.y1, b.y0, b.y1) <= JOINT) continue
      // (two members of one line meet end to end over their width: their boxes run past the end of their centre lines by half of it)
      const along = axis.alongU ? overlap(a.aabb[0], a.aabb[2], b.aabb[0], b.aabb[2]) : overlap(a.aabb[1], a.aabb[3], b.aabb[1], b.aabb[3])
      if (along <= Math.max(axis.width, axisOf(b)!.width) + JOINT) continue
      out.push({ code: STRUCTURAL_VIOLATION.OVERLAPPING_PARTS, part: a.id, message: `${a.id} runs ${along.toFixed(2)} m into ${b.id} along their line, not joined to it: the two occupy the same volume` })
    }
  }
  return out
}

/** Each footing on the soil (`isFooting`: a pillar's, a porch's, a crawl space's pier) within the allowable pressure: 1.05 N_k / A ≤ σ_adm. */
function soilPressureViolations(structure: Pick<Structure, 'parts' | 'supports'>, allowable: number, flows: LoadFlows): StructuralViolation[] {
  const footings = structure.parts.filter((p) => isFooting(p, structure.supports))
  if (!footings.length) return []
  const out: StructuralViolation[] = []
  for (const footing of footings) {
    const load = footingLoad(flows, footing.id)
    const pressure = load / ((footing.aabb[2] - footing.aabb[0]) * (footing.aabb[3] - footing.aabb[1]))
    if (pressure > allowable + 0.5)
      out.push({ code: STRUCTURAL_VIOLATION.SOIL_PRESSURE_EXCEEDED, part: footing.id, message: `${footing.id} presses ${pressure.toFixed(0)} kPa on the soil under ${load.toFixed(0)} kN: the soil takes ${allowable} kPa` })
  }
  return out
}

/** A pillar standing on infill masonry (a wall of confined masonry, with no bond beam or pillar under it): the bricks take no point load. */
function bearingViolations(structure: Pick<Structure, 'parts' | 'supports'>, isInfill: (part: StructurePart) => boolean): StructuralViolation[] {
  const byId = new Map(structure.parts.map((part) => [part.id, part]))
  return structure.parts
    .filter(isConcreteColumn)
    .flatMap((column) =>
      structure.supports
        .filter((s) => s.part === column.id && s.bears !== false)
        .map((s) => byId.get(s.on))
        .filter((on): on is StructurePart => on !== undefined && isInfill(on))
        .map((on) => ({ code: STRUCTURAL_VIOLATION.PILLAR_ON_INFILL, part: column.id, message: `${column.id} stands on ${on.id}, infill masonry: a pillar bears on a beam, a pillar or the foundation` })),
    )
}

/** A rafter or truss running more than `MAX_ROOF_OVERHANG` past the last thing joined to it (what it rests on, the ridge resting on it): a timber cantilever. */
function overhangViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const byId = new Map(structure.parts.map((part) => [part.id, part]))
  const out: StructuralViolation[] = []
  for (const member of structure.parts.filter((p) => p.role === 'beam' && /^(rafter|truss)/.test(p.id))) {
    const holds = structure.supports
      .filter((s) => s.bears !== false && (s.part === member.id || s.on === member.id))
      .map((s) => byId.get(s.part === member.id ? s.on : s.part))
      .filter((p): p is StructurePart => p !== undefined && p.role !== 'roof')
    if (!holds.length) continue
    const past = eaveOverhang(member, holds.map((h) => h.aabb))
    if (past > MAX_ROOF_OVERHANG + EPSILON)
      out.push({ code: STRUCTURAL_VIOLATION.ROOF_OVERHANG_TOO_LONG, part: member.id, message: `${member.id} runs ${past.toFixed(2)} m past the last thing that holds it (at most ${MAX_ROOF_OVERHANG} m)` })
  }
  return out
}

/**
 * Each concrete slab panel as thick as its loads ask (`slabThicknessFor`): its finishes, its live load and the roof standing on it on struts, each member's share
 * spread along it over the panels of its slab. A slab on the soil (a raft) or laid on another slab is not a spanning panel.
 */
function slabViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const byId = new Map(structure.parts.map((p) => [p.id, p]))
  // (a slab on the soil, or one lying on top of another slab within it, a topping, spans nothing)
  const lyingOn = (slab: StructurePart | undefined, under: StructurePart | undefined): boolean =>
    slab !== undefined && under?.role === 'slab' && Math.abs(slab.y0 - under.y1) <= 0.02 && slab.aabb[0] >= under.aabb[0] - 0.02 && slab.aabb[1] >= under.aabb[1] - 0.02 && slab.aabb[2] <= under.aabb[2] + 0.02 && slab.aabb[3] <= under.aabb[3] + 0.02
  const onSoil = new Set(structure.supports.filter((s) => s.on === GROUND || lyingOn(byId.get(s.part), byId.get(s.on))).map((s) => s.part))
  const groups = new Map<string, StructurePart[]>()
  for (const slab of structure.parts.filter((p) => p.role === 'slab' && (p.slab !== undefined || isConcreteSlab(p, 'concrete')) && !onSoil.has(p.id))) groups.set(slab.slab ?? slab.id, [...(groups.get(slab.slab ?? slab.id) ?? []), slab])
  const out: StructuralViolation[] = []
  for (const [id, panels] of groups) {
    const struts = roofOn(new Set(panels.map((p) => p.id)), structure)
    for (const panel of panels) {
      const loads = slabLoads({ id, ...(panel.cover ? { cover: true } : {}) }, (panel.aabb[2] - panel.aabb[0]) * (panel.aabb[3] - panel.aabb[1]), roofOver(panel.aabb, panels.map((p) => p.aabb), struts))
      const needed = slabThicknessFor(panel.aabb, loads)
      if (panel.y1 - panel.y0 < needed - EPSILON)
        out.push({ code: STRUCTURAL_VIOLATION.SLAB_UNDERSIZED, part: panel.id, message: `${panel.id} is ${(panel.y1 - panel.y0).toFixed(2)} m thick: its loads (${loads.dead.toFixed(1)} kN/m² dead besides its weight, ${loads.live.toFixed(1)} live) ask ${needed.toFixed(2)} m` })
    }
  }
  return out
}

/**
 * Each concrete pillar within its section: N_d and M_d with the minimum eccentricity and the second order of the approximate curvature (NBR 6118 15.8.3.3.2)
 * over its braced length, against concrete and at most 4% of steel, with ν = N_d / (A_c f_cd) at most `MAX_AXIAL_RATIO`.
 */
function pillarCapacityViolations(structure: Pick<Structure, 'parts' | 'supports'>, flows: LoadFlows): StructuralViolation[] {
  const columns = structure.parts.filter(isConcreteColumn)
  if (!columns.length) return []
  const out: StructuralViolation[] = []
  for (const column of columns) {
    const load = pillarLoad(flows, column)
    const design = pillarDesign(sectionOf(column), load, bracedLength(column, structure))
    if (!withinCapacity(design))
      out.push({ code: STRUCTURAL_VIOLATION.PILLAR_OVERLOADED, part: column.id, message: `${column.id} carries N_k ${load.toFixed(0)} kN: ν ${design.nu.toFixed(2)}, M_d ${design.moment.toFixed(0)} kN·m (λ ${design.lambda.toFixed(0)}) ask ${(design.steel * 100).toFixed(1)}% of steel` })
  }
  return out
}

/** What the member checks read besides the structure: which parts are infill masonry, and the soil's allowable pressure (kPa). */
export interface MemberCheckOptions {
  readonly isInfill: (part: StructurePart) => boolean
  readonly soilPressure?: number
  /** Whether the slabs were cut into panels and sized (`applySlabPanels` ran): a tall building keeps whole slabs on its frame, sized as a frame. */
  readonly slabsFramed?: boolean
}

/**
 * The members as members: free pillars braced within NBR 6118 slenderness, standing on a foundation within the soil's pressure and never on infill, beams on
 * two supports, roof members with no long overhang (`framed`: the house with its slabs cut into panels on their beams), and no beam between pillars built
 * through a member of its line (`built`, before the slabs are framed).
 */
export function memberViolations(framed: Pick<Structure, 'parts' | 'supports'>, built: Pick<Structure, 'parts' | 'supports'>, options: MemberCheckOptions): StructuralViolation[] {
  const { flows } = loadFlowsAtRest(framed.parts, framed.supports)
  return [
    ...slendernessViolations(framed), ...foundationViolations(framed), ...soilPressureViolations(framed, options.soilPressure ?? ALLOWABLE_SOIL_PRESSURE, flows),
    ...bearingViolations(framed, options.isInfill), ...pillarCapacityViolations(framed, flows), ...singleSupportViolations(framed), ...overhangViolations(framed), ...(options.slabsFramed ? slabViolations(framed) : []), ...overlapViolations(built),
  ]
}
