import { LOT_PILE_BARS, lotPileRowFor, lotWallHeightAt } from '../lot-piles'
import { isLotPart } from '../lot-parts'
import { GROUND } from '../types'
import type { Structure, StructurePart } from '../types'
import { STRUCTURAL_VIOLATION } from './codes'
import type { StructuralViolation } from './codes'

const TOLERANCE = 0.015

const centre = (part: StructurePart): [number, number] => [(part.aabb[0] + part.aabb[2]) / 2, (part.aabb[1] + part.aabb[3]) / 2]

/** Every pillar of the lot's wall stands on the bored pile the table asks for its height, with its bars running on into the pillar. */
export function lotPileViolations(structure: Pick<Structure, 'parts' | 'supports'>): StructuralViolation[] {
  const byId = new Map(structure.parts.map((part) => [part.id, part]))
  const out: StructuralViolation[] = []
  for (const pillar of structure.parts) {
    if (!isLotPart(pillar) || pillar.role !== 'column' || pillar.pile) continue
    const height = lotWallHeightAt(pillar, byId, structure.supports)
    const row = lotPileRowFor(height)
    if (!row) {
      out.push({ code: STRUCTURAL_VIOLATION.LOT_WALL_HEIGHT_WITHOUT_PILE, part: pillar.id, message: `${pillar.id} holds a wall ${height} m high: the pile table has no row for it` })
      continue
    }
    const [u, v] = centre(pillar)
    const pile = structure.supports
      .filter((s) => s.part === pillar.id && s.bears !== false)
      .map((s) => byId.get(s.on))
      .find((on) => on?.pile && Math.hypot(centre(on)[0] - u, centre(on)[1] - v) <= TOLERANCE)
    // the pile's head is where the pillar starts: short of it the pillar bears on nothing, past it the two fill one volume
    const joined = pile !== undefined && Math.abs(pile.y1 - pillar.y0) <= TOLERANCE
    if (!pile || !joined || !structure.supports.some((s) => s.part === pile.id && s.on === GROUND)) {
      out.push({ code: STRUCTURAL_VIOLATION.LOT_PILLAR_WITHOUT_PILE, part: pillar.id, message: `${pillar.id} has no bored pile under it, up to its foot` })
      continue
    }
    const thinSteel = [pile, pillar].some((part) => !part.bars || part.bars.count < LOT_PILE_BARS || part.bars.diameter < row.barDiameter - 1e-6)
    if (pile.pile!.diameter < row.diameter - 1e-6 || pile.y1 - pile.y0 < row.length - TOLERANCE || thinSteel)
      out.push({ code: STRUCTURAL_VIOLATION.LOT_PILE_BELOW_TABLE, part: pile.id, message: `${pile.id} is less than a ${height} m wall asks: ø${row.diameter} x ${row.length} m with ${LOT_PILE_BARS} bars of ${row.barDiameter * 1000} mm up into the pillar` })
  }
  return out
}
