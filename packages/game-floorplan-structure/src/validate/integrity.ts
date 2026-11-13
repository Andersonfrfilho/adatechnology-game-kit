import { isFooting } from '../footing'
import { wallAxisOf } from '../pillar-design'
import { GROUND } from '../types'
import type { Structure, StructurePart } from '../types'
import { STRUCTURAL_VIOLATION } from './codes'
import type { StructuralViolation } from './codes'

/** Least plan area two parts may share before they are one inside the other, m² (1 cm²), and least shared height, metres. */
const SHARED_AREA = 1e-4
const SHARED_HEIGHT = 0.01
/** Most a pillar may stand proud of each face of the wall it is cast in, metres. */
export const MAX_PILLAR_PROUD = 0.1
/** NBR 6118 14.4.2.4: a section longer than five times its width is a wall pillar (pilar-parede), which the kit does not design. */
export const MAX_PILLAR_ASPECT = 5
/** Most a slab may run past the supports under it, metres, and the least thickness of the part that does (a tenth of the overhang). */
export const MAX_SLAB_CANTILEVER = 1.5
const CANTILEVER_RATIO = 10
const OUTLINE_SLACK = 0.02
const EPSILON = 0.005

type Parts = Pick<Structure, 'parts' | 'supports'>

const shared = (a: readonly number[], b: readonly number[]): number => Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)) * Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!))
const sharedHeight = (a: StructurePart, b: StructurePart): number => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
const pillarsOf = (structure: Parts): StructurePart[] => structure.parts.filter((p) => p.role === 'column' && p.material === 'concrete' && !isFooting(p, structure.supports))

/** Two concrete pillars in the same volume (one grown into the other). */
function overlappingPillars(structure: Parts): StructuralViolation[] {
  const pillars = pillarsOf(structure).sort((a, b) => a.aabb[0] - b.aabb[0])
  const out: StructuralViolation[] = []
  for (let i = 0; i < pillars.length; i++) {
    const a = pillars[i]!
    for (let j = i + 1; j < pillars.length && pillars[j]!.aabb[0] < a.aabb[2]; j++) {
      const b = pillars[j]!
      if (sharedHeight(a, b) > SHARED_HEIGHT && shared(a.aabb, b.aabb) > SHARED_AREA)
        out.push({ code: STRUCTURAL_VIOLATION.PILLARS_OVERLAPPING, part: a.id, message: `${a.id} and ${b.id} share ${(shared(a.aabb, b.aabb) * 1e4).toFixed(0)} cm² of plan over ${sharedHeight(a, b).toFixed(2)} m` })
    }
  }
  return out
}

/**
 * A pillar cast in a wall stays within the building's outline (the box of its walls) and stands proud of each face of its wall by at most
 * `MAX_PILLAR_PROUD`; a free-standing column (a porch's post, an eave's pillar) is not held to either. Any pillar is at most five times as long as wide.
 */
function pillarShapeViolations(structure: Parts): StructuralViolation[] {
  const walls = structure.parts.filter((p) => p.role === 'wall' && p.id.startsWith('wall_'))
  const out: StructuralViolation[] = []
  if (!walls.length) return out
  const outline = [Math.min(...walls.map((w) => w.aabb[0])), Math.min(...walls.map((w) => w.aabb[1])), Math.max(...walls.map((w) => w.aabb[2])), Math.max(...walls.map((w) => w.aabb[3]))]
  for (const pillar of pillarsOf(structure)) {
    const [du, dv] = [pillar.aabb[2] - pillar.aabb[0], pillar.aabb[3] - pillar.aabb[1]]
    if (Math.max(du, dv) > MAX_PILLAR_ASPECT * Math.min(du, dv) + EPSILON)
      out.push({ code: STRUCTURAL_VIOLATION.WALL_PILLAR, part: pillar.id, message: `${pillar.id} is ${(du * 100).toFixed(0)}×${(dv * 100).toFixed(0)} cm: longer than ${MAX_PILLAR_ASPECT} times its width, a wall pillar (NBR 6118 14.4.2.4)` })
    const wall = wallAxisOf(pillar, structure.parts)
    if (!wall) continue
    const beyond = Math.max(outline[0]! - pillar.aabb[0], outline[1]! - pillar.aabb[1], pillar.aabb[2] - outline[2]!, pillar.aabb[3] - outline[3]!)
    if (beyond > OUTLINE_SLACK)
      out.push({ code: STRUCTURAL_VIOLATION.PILLAR_OUTSIDE_FOOTPRINT, part: pillar.id, message: `${pillar.id} runs ${beyond.toFixed(2)} m out of the building's outline` })
    const [low, high] = wall.axis === 'u' ? [wall.box[1] - pillar.aabb[1], pillar.aabb[3] - wall.box[3]] : [wall.box[0] - pillar.aabb[0], pillar.aabb[2] - wall.box[2]]
    if (Math.max(low, high) > MAX_PILLAR_PROUD + EPSILON)
      out.push({ code: STRUCTURAL_VIOLATION.PILLAR_PROTRUDING, part: pillar.id, message: `${pillar.id} stands ${Math.max(low, high).toFixed(2)} m proud of a face of the wall it is cast in (at most ${MAX_PILLAR_PROUD} m)` })
  }
  return out
}

/** Slabs: none in another's volume, none on a single pillar, none running more than `MAX_SLAB_CANTILEVER` past its supports or thinner than a tenth of it. */
function slabPathViolations(structure: Parts): StructuralViolation[] {
  const byId = new Map(structure.parts.map((part) => [part.id, part]))
  const slabs = structure.parts.filter((p) => p.role === 'slab')
  const out: StructuralViolation[] = []
  for (let i = 0; i < slabs.length; i++) {
    for (let j = i + 1; j < slabs.length; j++) {
      const [a, b] = [slabs[i]!, slabs[j]!]
      if (sharedHeight(a, b) > SHARED_HEIGHT && shared(a.aabb, b.aabb) > SHARED_AREA)
        out.push({ code: STRUCTURAL_VIOLATION.SLABS_OVERLAPPING, part: a.id, message: `${a.id} and ${b.id} occupy the same volume (${shared(a.aabb, b.aabb).toFixed(2)} m² over ${sharedHeight(a, b).toFixed(2)} m)` })
    }
  }
  for (const slab of slabs) {
    const under = structure.supports.filter((s) => s.part === slab.id && s.bears !== false)
    if (!under.length || under.some((s) => s.on === GROUND)) continue
    const carriers = under.map((s) => byId.get(s.on)).filter((p): p is StructurePart => p !== undefined)
    if (carriers.length === 1 && carriers[0]!.role === 'column')
      out.push({ code: STRUCTURAL_VIOLATION.SLAB_ON_SINGLE_PILLAR, part: slab.id, message: `${slab.id} rests on ${carriers[0]!.id} alone` })
    const held = [Math.min(...carriers.map((c) => c.aabb[0])), Math.min(...carriers.map((c) => c.aabb[1])), Math.max(...carriers.map((c) => c.aabb[2])), Math.max(...carriers.map((c) => c.aabb[3]))]
    const overhang = Math.max(held[0]! - slab.aabb[0], held[1]! - slab.aabb[1], slab.aabb[2] - held[2]!, slab.aabb[3] - held[3]!, 0)
    const thick = slab.y1 - slab.y0
    if (overhang > MAX_SLAB_CANTILEVER + EPSILON || (overhang > 0.3 && thick < overhang / CANTILEVER_RATIO - EPSILON))
      out.push({ code: STRUCTURAL_VIOLATION.SLAB_CANTILEVER, part: slab.id, message: `${slab.id} runs ${overhang.toFixed(2)} m past its supports, ${thick.toFixed(2)} m thick (at most ${MAX_SLAB_CANTILEVER} m, at least a tenth of it thick)` })
  }
  return out
}

/** The integrity of the members as built: pillars apart, in their walls and outline and no wall pillars; slabs apart, on more than one pillar, not cantilevered far. */
export function integrityViolations(framed: Parts): StructuralViolation[] {
  return [...overlappingPillars(framed), ...pillarShapeViolations(framed), ...slabPathViolations(framed)]
}
