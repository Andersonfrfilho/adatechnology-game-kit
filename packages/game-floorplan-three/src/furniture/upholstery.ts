import type { Drawn } from './drawn.js'
import { COVER } from './upholstery-part.js'
import { bedParts } from './upholstery-bed.js'
import { cushion, seatStructure } from './upholstery-seat.js'
import type { SeatColours, SeatLayout } from './upholstery-seat.js'

const SOFAS = /^sofa_/
const ARMCHAIRS = /^armchair/
const BEDS = /^(double_bed|queen_bed|king_bed|single_bed|mattress)$/

const seatsOf = (cushions: readonly Drawn[]): Array<{ x: number; seam?: number }> =>
  cushions.map((block, k) => ({ x: block.position[0], ...(cushions[k + 1] ? { seam: (block.position[0] + cushions[k + 1]!.position[0]) / 2 } : {}) }))

/** A sofa the builder draws as a hardwood base with solid cloth blocks on it: posts, rails, springs and a back frame under foam cushions and cloth. */
function sofaParts(drawn: readonly Drawn[]): Drawn[] {
  const woods = drawn.filter((p) => p.key === 'wood')
  const cloth = drawn.filter((p) => p.key === 'fabric')
  const count = (cloth.length - 5) / 2
  const [skirt, ...rest] = cloth
  const seatCushions = rest.slice(0, count)
  const [back] = rest.slice(count, count + 1)
  const backCushions = rest.slice(count + 1, 2 * count + 1)
  const [armLeft, , pillow] = rest.slice(2 * count + 1)
  const feet = woods.slice(1)
  if (!skirt || !back || !armLeft || !pillow || feet.length !== 4) return [...drawn]
  const hd = (armLeft.max[2] - armLeft.min[2]) / 2 + 0.02
  const hw = (woods[0]!.max[0] - woods[0]!.min[0]) / 2
  const frontFoot = Math.max(...feet.map((foot) => foot.position[2]))
  const backFoot = Math.min(...feet.map((foot) => foot.position[2]))
  const layout: SeatLayout = {
    hw, hd, rear: -hd, armWidth: armLeft.max[0] - armLeft.min[0], armTop: armLeft.max[1], armBottom: armLeft.min[1], backTop: back.max[1], backDepth: back.max[2] - back.min[2],
    skirt: skirt.min[1], support: skirt.max[1], postX: Math.abs(feet[0]!.position[0]), postFront: frontFoot, postBack: backFoot, postFloor: 0, coverFront: skirt.max[2] - COVER, railDepth: 0.07,
    springEnd: skirt.max[2] - 0.05, backFrame: backFoot - 0.025, armBack: armLeft.min[2], armFront: armLeft.max[2], rearHalf: hw - (armLeft.max[0] - armLeft.min[0]), stiles: 'rail',
  }
  const colours: SeatColours = { wood: feet[0]!.color, skirt: skirt.color, back: back.color, arm: armLeft.color }
  const structure = seatStructure(layout, colours, seatsOf(seatCushions), { plinth: false, boardBack: layout.backFrame })
  const cushions = [...seatCushions.map((block, k) => cushion(block, `seat_cushion_${k}`)), ...backCushions.map((block, k) => cushion(block, `back_cushion_${k}`)), cushion(pillow, 'accent_pillow')]
  return [...structure, ...cushions]
}

const ARMCHAIR_SUPPORT = 0.28

/** An armchair the builder draws as a hardwood slab with a cloth seat, back and two arms: a plinth, posts, rails, springs, a back frame, foam and cloth. */
function armchairParts(drawn: readonly Drawn[]): Drawn[] {
  const plinth = drawn.find((p) => p.key === 'wood')
  const [seat, back, armLeft] = drawn.filter((p) => p.key === 'fabric')
  if (!plinth || !seat || !back || !armLeft) return [...drawn]
  const [hw, hd] = [(plinth.max[0] - plinth.min[0]) / 2, (plinth.max[2] - plinth.min[2]) / 2]
  const armWidth = armLeft.max[0] - armLeft.min[0]
  const rear = back.min[2]
  const backFrame = rear + COVER
  const coverFront = hd - 0.04
  const layout: SeatLayout = {
    hw, hd, rear, armWidth, armTop: armLeft.max[1], armBottom: armLeft.min[1], backTop: back.max[1], backDepth: back.max[2] - rear, skirt: plinth.max[1], support: ARMCHAIR_SUPPORT,
    postX: hw - 0.07, postFront: hd - 0.065, postBack: backFrame + 0.025, postFloor: plinth.max[1], coverFront, railDepth: 0.05, springEnd: coverFront - 0.02, backFrame,
    armBack: backFrame, armFront: armLeft.max[2], rearHalf: (back.max[0] - back.min[0]) / 2, stiles: 'posts',
  }
  const colours: SeatColours = { wood: plinth.color, skirt: seat.color, back: back.color, arm: armLeft.color }
  const structure = seatStructure(layout, colours, [{ x: 0 }], { plinth: true, boardBack: backFrame + 0.05 })
  const ix = hw - armWidth
  const seatCushion: Drawn = { ...seat, id: 'seat_cushion_0', min: [-(ix - 0.002), ARMCHAIR_SUPPORT, rear + layout.backDepth], max: [ix - 0.002, seat.max[1], seat.max[2]] }
  const size: [number, number, number] = [seatCushion.max[0] - seatCushion.min[0], seatCushion.max[1] - seatCushion.min[1], seatCushion.max[2] - seatCushion.min[2]]
  const position: [number, number, number] = [0, (seatCushion.min[1] + seatCushion.max[1]) / 2, (seatCushion.min[2] + seatCushion.max[2]) / 2]
  return [...structure, cushion({ ...seatCushion, shape: { kind: 'box', size }, position }, 'seat_cushion_0')]
}

/**
 * Sofas, armchairs and beds as they are built, not as solid blocks: wood frame to the floor, spring steel between the rails or slats, foam cushions and
 * mattress in cloth covers, held by their tie joints so a blast lifts them off whole. Replaces what the builder drew in `drawn`; false when `type` is not upholstery.
 */
export function upholster(drawn: Drawn[], type: string): boolean {
  const made = SOFAS.test(type) ? sofaParts(drawn) : ARMCHAIRS.test(type) ? armchairParts(drawn) : BEDS.test(type) ? bedParts(drawn) : undefined
  if (!made) return false
  drawn.splice(0, drawn.length, ...made)
  return true
}
