import type { Drawn } from './drawn.js'
import { CLOTH_COVER, SPRING, SPRING_WIDTH, bothSides, piece } from './upholstery-part.js'

const SIDE_RAIL = 0.03
const SLAT_TOP = 0.297
const SLAT_THICK = 0.027
const SLAT_WIDTH = 0.07
const SLAT_PITCH = 0.12
const SPRING_STRIPS = 5
const SUPPORT_RAIL = 0.06

/**
 * The bed the builder draws as a hardwood box with a cloth block on it, as it is bought: side rails between the head and foot boards, softwood slats across
 * them on a centre rail, flat spring strips along the slats from head to foot, and a foam mattress in a cloth cover on the springs. The head and foot boards
 * and the bedclothes stay as drawn.
 */
export function bedParts(drawn: readonly Drawn[]): Drawn[] {
  const [frame, ...otherWood] = drawn.filter((p) => p.key === 'wood')
  const [mattress, ...bedclothes] = drawn.filter((p) => p.key === 'fabric')
  if (!frame || !mattress) return [...drawn]
  const hw = (frame.max[0] - frame.min[0]) / 2
  const [z0, z1] = [frame.min[2], frame.max[2]]
  const wood = frame.color
  const out: Drawn[] = [...otherWood.map((p, k) => ({ ...p, id: k === 0 ? 'bed_headboard' : 'bed_footboard' }))]
  bothSides(hw - SIDE_RAIL, hw).forEach(([x0, x1], k) => out.push(piece(`bed_side_rail_${k}`, 'wood', 'wood_hard', [x0, 0, z0], [x1, frame.max[1], z1], wood)))
  out.push(piece('bed_centre_rail', 'wood', 'wood_soft', [-0.03, 0.2, z0], [0.03, SLAT_TOP - SLAT_THICK, z1], wood))
  // two more rails half way to the sides, as three-rail slat supports are built: the deck of a bed whose side rails are gone lies on a width, not balanced on the 6 cm of one rail
  bothSides(hw / 2 - SUPPORT_RAIL / 2, hw / 2 + SUPPORT_RAIL / 2).forEach(([x0, x1], k) => out.push(piece(`bed_support_rail_${k}`, 'wood', 'wood_soft', [x0, 0.2, z0], [x1, SLAT_TOP - SLAT_THICK, z1], wood)))
  const slats = Math.floor((z1 - z0 - 2 * 0.02 - SLAT_WIDTH) / SLAT_PITCH) + 1
  for (let k = 0; k < slats; k++) {
    const z = z0 + 0.02 + k * SLAT_PITCH
    out.push(piece(`bed_slat_${k}`, 'wood', 'wood_soft', [-hw + SIDE_RAIL, SLAT_TOP - SLAT_THICK, z], [hw - SIDE_RAIL, SLAT_TOP, z + SLAT_WIDTH], wood))
  }
  const span = 2 * (hw - SIDE_RAIL)
  for (let k = 0; k < SPRING_STRIPS; k++) {
    const x = -hw + SIDE_RAIL + ((k + 1) * span) / (SPRING_STRIPS + 1)
    out.push(piece(`bed_spring_${k}`, 'metal', 'spring_steel', [x - SPRING_WIDTH / 2, SLAT_TOP, z0], [x + SPRING_WIDTH / 2, SLAT_TOP + SPRING, z1], 0x4a4c50))
  }
  out.push({ ...mattress, id: 'bed_mattress', material: 'foam', layers: CLOTH_COVER })
  return [...out, ...bedclothes]
}
