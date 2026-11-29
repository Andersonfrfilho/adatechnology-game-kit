import type { Drawn } from './drawn.js'
import { CLOTH_COVER, COVER, SPRING, SPRING_WIDTH, bothSides, piece } from './upholstery-part.js'

/** Where the frame of a sofa or an armchair stands, read from the blocks the builder drew (metres, origin at the centre of the footprint on the floor). */
export type SeatLayout = {
  hw: number
  hd: number
  /** z of the rear face of the back. */
  rear: number
  armWidth: number
  armTop: number
  armBottom: number
  backTop: number
  backDepth: number
  /** Bottom of the cloth skirt and of the arms. */
  skirt: number
  /** Where the cushions rest (the top of the springs and of the front ledge). */
  support: number
  /** Centre x of the posts, and z of the front and back ones. */
  postX: number
  postFront: number
  postBack: number
  /** The floor, or the top of the plinth the posts stand on. */
  postFloor: number
  /** Outer face of the cloth at the front, and how deep the front rail is under it. */
  coverFront: number
  railDepth: number
  /** Where the springs stop at the front. */
  springEnd: number
  /** Back face of the back frame, and the z where the arms start. */
  backFrame: number
  armBack: number
  armFront: number
  /** The back, between the arms (`backHalf`) and the cloth behind it (`rearHalf`): wider than the seat between arms when the back stands over the arms. */
  rearHalf: number
  /** The back's uprights: the posts themselves (an armchair) or two stiles on the back rail (a sofa). */
  stiles: 'posts' | 'rail'
}

export type SeatColours = { wood: number; skirt: number; back: number; arm: number }

const RAIL_HEIGHT = 0.08
const POST = 0.05
const BOARD = 0.05

type Seat = { x: number; seam?: number }

/** Frame, springs and covers of the base, with the dividers under the cushion seams. `seats` are the x of each cushion centre. */
function base(L: SeatLayout, c: SeatColours, seats: readonly Seat[], plinth: boolean): Drawn[] {
  const { hw, hd, armWidth: aT, postX: px } = L
  const ix = hw - aT
  const railTop = L.support - 0.006
  const railBottom = railTop - RAIL_HEIGHT
  const zFrom = L.backFrame + BOARD
  const zTo = L.coverFront - L.railDepth
  const out: Drawn[] = []
  const wood = (id: string, min: [number, number, number], max: [number, number, number], material = 'wood_hard'): number => out.push(piece(id, 'wood', material, min, max, c.wood))
  if (plinth) {
    wood('seat_plinth_front', [-hw, 0, hd - 0.06], [hw, L.postFloor, hd])
    wood('seat_plinth_back', [-hw, 0, L.rear], [hw, L.postFloor, L.rear + 0.04])
    for (const [k, [x0, x1]] of bothSides(hw - 0.04, hw).entries()) wood(`seat_plinth_side_${k}`, [x0, 0, L.rear + 0.04], [x1, L.postFloor, hd - 0.06])
  }
  const upright = (id: string, x: number, z: number, top: number): number => wood(id, [x - POST / 2, L.postFloor, z - POST / 2], [x + POST / 2, top, z + POST / 2])
  for (const [k, sx] of [-1, 1].entries()) {
    upright(`seat_post_front_${k}`, sx * px, L.postFront, railTop)
    upright(`seat_post_back_${k}`, sx * px, L.postBack, L.stiles === 'posts' ? L.armTop - 0.03 : railTop)
  }
  wood('seat_rail_front', [-(px - POST / 2), railBottom, zTo], [px - POST / 2, railTop, L.coverFront])
  wood('seat_rail_back', [-(px - POST / 2), railBottom, L.backFrame], [px - POST / 2, railTop, zFrom])
  for (const [k, [x0, x1]] of bothSides(hw - aT + COVER, px - POST / 2).entries()) wood(`seat_rail_side_${k}`, [x0, railBottom, zFrom], [x1, railTop, zTo])
  for (const seat of seats) if (seat.seam !== undefined) wood(`seat_divider_${out.length}`, [seat.seam - 0.02, railBottom, zFrom], [seat.seam + 0.02, railTop, zTo])
  for (const [k, seat] of seats.entries()) {
    for (const [j, dx] of [-0.12, 0.12].entries()) {
      const x = seat.x + dx
      out.push(piece(`seat_spring_${k * 2 + j}`, 'metal', 'spring_steel', [x - SPRING_WIDTH / 2, railTop, L.backFrame + BOARD / 2], [x + SPRING_WIDTH / 2, railTop + SPRING, L.springEnd], 0x4a4c50))
    }
  }
  out.push(piece('seat_cover_front', 'fabric', 'fabric', [-ix, L.skirt, L.coverFront], [ix, L.support, L.coverFront + COVER], c.skirt))
  if (L.springEnd < L.coverFront - 0.03) out.push(piece('seat_ledge', 'fabric', 'fabric', [-ix, railTop, L.springEnd], [ix, L.support, L.coverFront + COVER], c.skirt))
  return out
}

/** The back: rails and stiles between the posts, foam in front of and behind them, cloth on the rear and the top. */
function back(L: SeatLayout, c: SeatColours): Drawn[] {
  const { hw, armWidth: aT } = L
  const ix = hw - aT
  const railTop = L.support - 0.006
  const top = L.backTop - COVER
  const zFrame: [number, number] = [L.backFrame, L.backFrame + BOARD]
  const out: Drawn[] = []
  if (L.stiles === 'rail') {
    for (const [k, [x0, x1]] of bothSides(ix - POST, ix).entries()) out.push(piece(`back_stile_${k}`, 'wood', 'wood_hard', [x0, railTop, zFrame[0]], [x1, top, zFrame[1]], c.wood))
    out.push(piece('back_top_rail', 'wood', 'wood_hard', [-(ix - POST), top - BOARD, zFrame[0]], [ix - POST, top, zFrame[1]], c.wood))
  }
  const midX = L.stiles === 'rail' ? ix - POST : L.postX - POST / 2
  out.push(piece('back_mid_rail', 'wood', 'wood_hard', [-midX, 0.5, zFrame[0]], [midX, 0.5 + POST, zFrame[1]], c.wood))
  if (L.backFrame > L.rear + COVER + 0.01) out.push(piece('back_pad_rear', 'fabric', 'foam', [-ix, L.skirt, L.rear + COVER], [ix, top, L.backFrame], c.skirt))
  out.push(piece('back_pad', 'fabric', 'foam', [-ix, L.support, zFrame[1]], [ix, top, L.rear + L.backDepth], c.back))
  out.push(piece('back_cover_rear', 'fabric', 'fabric', [-L.rearHalf, L.skirt, L.rear], [L.rearHalf, L.backTop, L.rear + COVER], c.skirt))
  out.push(piece('back_cover_top', 'fabric', 'fabric', [-L.rearHalf, top, L.rear + COVER], [L.rearHalf, L.backTop, L.rear + L.backDepth], c.back))
  if (L.rearHalf > ix) {
    for (const [k, [x0, x1]] of bothSides(ix, L.rearHalf).entries()) out.push(piece(`back_shoulder_${k}`, 'fabric', 'foam', [x0, L.armTop, L.rear + COVER], [x1, top, L.rear + L.backDepth], c.back))
  }
  return out
}

/** One arm per side: a board on the posts, foam inside and outside it and over it, cloth on every face. */
function arms(L: SeatLayout, c: SeatColours, boardBack: number): Drawn[] {
  const { hw, armWidth: aT, postX: px } = L
  const railTop = L.support - 0.006
  const padTop = L.armTop - 0.03
  const front = L.armFront
  const out: Drawn[] = []
  const sides = [bothSides(px - POST / 2, px + POST / 2), bothSides(px + POST / 2, hw - COVER), bothSides(hw - aT + COVER, px - POST / 2), bothSides(hw - aT + COVER, hw - COVER), bothSides(hw - COVER, hw), bothSides(hw - aT, hw - aT + COVER)]
  const [board, outer, inner, top, coverOuter, coverInner] = sides
  for (const k of [0, 1]) {
    const z0 = L.armBack
    out.push(piece(`arm_board_${k}`, 'wood', 'wood_hard', [board![k]![0], railTop, boardBack], [board![k]![1], padTop, L.postFront + POST / 2], c.wood))
    out.push(piece(`arm_pad_outer_${k}`, 'fabric', 'foam', [outer![k]![0], railTop, z0], [outer![k]![1], padTop, front - COVER], c.arm))
    out.push(piece(`arm_pad_inner_${k}`, 'fabric', 'foam', [inner![k]![0], railTop, z0], [inner![k]![1], padTop, front - COVER], c.arm))
    out.push(piece(`arm_pad_top_${k}`, 'fabric', 'foam', [top![k]![0], padTop, z0], [top![k]![1], L.armTop - COVER, front - COVER], c.arm))
    out.push(piece(`arm_cover_outer_${k}`, 'fabric', 'fabric', [coverOuter![k]![0], L.armBottom, z0], [coverOuter![k]![1], L.armTop, front], c.arm))
    out.push(piece(`arm_cover_inner_${k}`, 'fabric', 'fabric', [coverInner![k]![0], L.armBottom, z0], [coverInner![k]![1], L.armTop, front], c.arm))
    out.push(piece(`arm_cover_top_${k}`, 'fabric', 'fabric', [top![k]![0], L.armTop - COVER, z0], [top![k]![1], L.armTop, front - COVER], c.arm))
    out.push(piece(`arm_cover_front_${k}`, 'fabric', 'fabric', [top![k]![0], L.armBottom, front - COVER], [top![k]![1], L.armTop - COVER, front], c.arm))
    if (z0 > L.rear + 0.01) out.push(piece(`arm_cover_back_${k}`, 'fabric', 'fabric', [top![k]![0], L.armBottom, z0], [top![k]![1], L.armTop - COVER, z0 + COVER], c.arm))
  }
  return out
}

/** Everything under the cushions and around them, as parts. `boardBack` is where the arm boards start (z). */
export function seatStructure(L: SeatLayout, c: SeatColours, seats: readonly Seat[], options: { plinth: boolean; boardBack: number }): Drawn[] {
  return [...base(L, c, seats, options.plinth), ...back(L, c), ...arms(L, c, options.boardBack)]
}

/** A cushion drawn as a block of cloth is foam in a cloth cover, held to the frame by its tie joints. */
export function cushion(block: Drawn, id: string): Drawn {
  return { ...block, id, material: 'foam', layers: CLOTH_COVER }
}
