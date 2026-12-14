import { densityOf } from '../density'
import { round2 } from '../geometry'
import { LOT_PILE_BARS, lotPileRowFor, lotWallHeightAt } from '../lot-piles'
import { GROUND } from '../types'
import type { StructurePart } from '../types'
import type { BuildContext } from './context'

/** Volume of a round pile over that of its square box. */
const ROUND_FILL = Math.PI / 4

/**
 * The bored pile under each pillar of the lot's wall, from `headY` down: the pillar comes down through the ground beam onto its head, with the same bars.
 * A pillar higher than the table gets none and stays on the ground, for the validator to refuse.
 */
export function addLotPiles(context: BuildContext, pillars: readonly StructurePart[], headY: number): void {
  const { builder, construction } = context
  const parts = new Map(builder.parts.map((part) => [part.id, part]))
  pillars.forEach((pillar, k) => {
    const row = lotPileRowFor(lotWallHeightAt(pillar, parts, builder.supports))
    if (!row) return
    const [u, v] = [(pillar.aabb[0] + pillar.aabb[2]) / 2, (pillar.aabb[1] + pillar.aabb[3]) / 2]
    const half = row.diameter / 2
    const bars = { count: LOT_PILE_BARS, diameter: row.barDiameter }
    const pile = builder.add(
      { id: `lot_pile_${k}`, role: 'column', material: construction.frame.pillars, aabb: [u - half, v - half, u + half, v + half], y0: headY - row.length, y1: headY },
      { floor: 0, fill: ROUND_FILL, pile: { diameter: row.diameter }, bars },
    )
    builder.rest(pile, GROUND, 'rebar')
    const [p0, q0, p1, q1] = pillar.aabb
    pillar.y0 = round2(headY)
    pillar.mass = Math.max(1, Math.round((p1 - p0) * (q1 - q0) * (pillar.y1 - pillar.y0) * densityOf(pillar.material)))
    pillar.bars = bars
    const footing = builder.supports.find((s) => s.part === pillar.id && s.on === GROUND)
    if (footing) footing.on = pile.id
    else builder.rest(pillar, pile, 'rebar')
  })
}
