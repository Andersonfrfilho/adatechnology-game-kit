import type { Ctx } from '../ctx'
import { mix, round3, shade } from '../util'
import { COVER, SPRING_THICK, SPRING_WIDTH, mattress } from './upholstery'

const FACE = 0
const RAIL = 0.04

/** Ottoman: four feet, a plywood box with a deck board, a foam block and a cloth cover wrapped round the box and the block. */
export function pouf(c: Ctx): void {
  const { hw, hd } = c
  const wood = c.wood(0x8a6a48)
  const fab = c.fabric(0x7a5a6a)
  const dark = shade(fab, 0.8)
  const legH = 0.06
  const wall = 0.018
  const deckTop = 0.278
  const foamTop = 0.404
  const top = 0.41
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.b('wood', sx < 0 ? -hw + COVER : hw - COVER - 0.05, 0, sz < 0 ? -hd + COVER : hd - COVER - 0.05, sx < 0 ? -hw + COVER + 0.05 : hw - COVER, legH, sz < 0 ? -hd + COVER + 0.05 : hd - COVER, 0x3a2a1e)
  c.b('wood', -hw + COVER, legH, hd - COVER - wall, hw - COVER, deckTop - wall, hd - COVER, wood) // front wall
  c.b('wood', -hw + COVER, legH, -hd + COVER, hw - COVER, deckTop - wall, -hd + COVER + wall, wood) // back wall
  for (const s of [-1, 1]) c.b('wood', s < 0 ? -hw + COVER : hw - COVER - wall, legH, -hd + COVER + wall, s < 0 ? -hw + COVER + wall : hw - COVER, deckTop - wall, hd - COVER - wall, shade(wood, 0.92)) // side walls
  c.b('wood', -hw + COVER, deckTop - wall, -hd + COVER, hw - COVER, deckTop, hd - COVER, shade(wood, 0.85)) // deck board on the walls
  c.b('fabric', -hw + COVER, deckTop, -hd + COVER, hw - COVER, foamTop, hd - COVER, fab) // foam block
  c.b('fabric', -hw, legH, hd - COVER, hw, foamTop, hd, dark) // front cover
  c.b('fabric', -hw, legH, -hd, hw, foamTop, -hd + COVER, dark) // back cover
  for (const s of [-1, 1]) c.b('fabric', s < 0 ? -hw : hw - COVER, legH, -hd + COVER, s < 0 ? -hw + COVER : hw, foamTop, hd - COVER, dark) // side covers
  c.b('fabric', -hw, foamTop, -hd, hw, top, hd, mix(fab, 0xffffff, 0.08)) // top cover
  c.add('seats', { id: 'seat', pose: 'sit', pos: [0, round3(foamTop), 0], ry: FACE, exit: [0, 0, round3(hd + 0.45)] })
  c.interact('sit', [0, top + 0.3, 0.1], { do: 'sit', seat: 'seat' }, 'prompt.sit', 1.5)
}

/** Box-bed base: four boards on feet, cross boards, springs resting on the head and foot boards and the cloth cover round the base. */
function boxBase(c: Ctx, legH: number, baseTop: number): void {
  const { hw, hd } = c
  const wood = 0x8a6a48
  const dark = 0x4a5058
  const zFront = hd - COVER
  const zBack = -hd + COVER
  c.b('wood', -hw + COVER, legH, zFront - RAIL, hw - COVER, baseTop, zFront, wood) // foot board
  c.b('wood', -hw + COVER, legH, zBack, hw - COVER, baseTop, zBack + RAIL, wood) // head board
  c.b('wood', -hw + COVER + RAIL, legH, -RAIL / 2, hw - COVER - RAIL, baseTop, RAIL / 2, shade(wood, 0.85)) // middle cross board
  for (const s of [-1, 1]) c.b('wood', s < 0 ? -hw + COVER : hw - COVER - RAIL, legH, zBack + RAIL, s < 0 ? -hw + COVER + RAIL : hw - COVER, baseTop, zFront - RAIL, shade(wood, 0.92)) // side boards
  for (const x of [-hw + COVER + RAIL, hw - COVER - RAIL - 0.05, -0.025]) for (const z of [zBack, zFront - 0.05]) c.b('wood', x, 0, z, x + 0.05, legH, z + 0.05, 0x3a2a1e) // corner feet and the middle pair
  const strips = 11
  const x0 = -hw + COVER + RAIL + 0.02
  const x1 = hw - COVER - RAIL - 0.02 - SPRING_WIDTH
  for (let i = 0; i < strips; i++) {
    const x = x0 + (i * (x1 - x0)) / (strips - 1)
    c.b('metal', x, baseTop, zBack + 0.01, x + SPRING_WIDTH, baseTop + SPRING_THICK, zFront - 0.01, 0x4a4c50)
  }
  c.b('fabric', -hw, legH, zFront, hw, baseTop, hd, dark) // foot cover
  c.b('fabric', -hw, legH, -hd, hw, baseTop, zBack, dark) // head cover
  for (const s of [-1, 1]) c.b('fabric', s < 0 ? -hw : hw - COVER, legH, zBack, s < 0 ? -hw + COVER : hw, baseTop, zFront, dark) // side covers
}

/** Box bed: wooden box base with springs, cloth cover, and a separate mattress with two pillows. */
export function boxBed(c: Ctx): void {
  const { hw, hd } = c
  const legH = 0.05
  const baseTop = 0.35
  const matBottom = baseTop + SPRING_THICK
  const matTop = matBottom + 0.22
  boxBase(c, legH, baseTop)
  mattress(c, { x0: -hw + 0.02, x1: hw - 0.02, z0: -hd + 0.02, z1: hd - 0.02, bottom: matBottom, top: matTop })
  const pw = (c.w - 0.14) / 2
  for (let i = 0; i < 2; i++) {
    const cx = -hw + 0.07 + (i + 0.5) * pw
    c.b('fabric', cx - pw / 2 + 0.03, matTop, -hd + 0.09, cx + pw / 2 - 0.03, matTop + 0.13, -hd + 0.5, 0xf6f4ee, 0, 0.08)
    const id = `lie_${i + 1}`
    c.add('seats', { id, pose: 'lie', pos: [round3(cx), round3(matTop), round3(-hd + 0.95)], ry: FACE, eye: 0.26, exit: [round3((i === 0 ? -1 : 1) * (hw + 0.5)), 0, round3(-hd + 1.1)] })
    c.interact(`lie_${id}`, [round3(cx), round3(matTop + 0.3), round3(-hd + 0.95)], { do: 'sit', seat: id }, 'prompt.lie', 1.8)
  }
}

/** Upholstered dining chair: wooden legs, rails and seat board, rear posts carrying a back board, foam seat and back pads with cloth covers. */
export function upholsteredChair(c: Ctx): void {
  const { hw, hd, h } = c
  const wood = c.wood(0x7a5a3a)
  const fab = c.fabric(0x8a7a6a)
  const dark = shade(fab, 0.85)
  const leg = 0.04
  const boardBottom = 0.382
  const boardTop = 0.4
  const padTop = 0.454
  const seatTop = 0.46
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -hw : hw - leg
    c.b('wood', x0, 0, hd - leg, x0 + leg, boardBottom, hd, wood) // front leg
    c.b('wood', x0, 0, -hd, x0 + leg, h, -hd + leg, shade(wood, 0.9)) // rear leg rising into the back post
  }
  c.b('wood', -hw + leg, boardBottom - 0.06, hd - leg + 0.01, hw - leg, boardBottom, hd - 0.01, shade(wood, 0.85)) // front rail
  c.b('wood', -hw + leg, boardBottom - 0.06, -hd + 0.01, hw - leg, boardBottom, -hd + leg - 0.01, shade(wood, 0.85)) // back rail
  for (const sx of [-1, 1]) c.b('wood', sx < 0 ? -hw + 0.01 : hw - leg + 0.01, boardBottom - 0.06, -hd + leg, sx < 0 ? -hw + leg - 0.01 : hw - 0.01, boardBottom, hd - leg, shade(wood, 0.8)) // side rails
  c.b('wood', -hw + 0.01, boardBottom, -hd + leg, hw - 0.01, boardTop, hd - 0.01, wood) // seat board
  // seat pad: foam block with the cover wrapped over it, kept in front of the rear legs
  const sx0 = -hw + 0.012
  const sx1 = hw - 0.012
  const sz0 = -hd + leg + 0.005
  const sz1 = hd - 0.012
  c.b('fabric', sx0 + COVER, boardTop, sz0 + COVER, sx1 - COVER, padTop, sz1 - COVER, fab) // foam pad
  c.b('fabric', sx0, boardTop, sz1 - COVER, sx1, padTop, sz1, dark) // front cover
  c.b('fabric', sx0, boardTop, sz0, sx1, padTop, sz0 + COVER, dark) // back cover
  for (const s of [-1, 1]) c.b('fabric', s < 0 ? sx0 : sx1 - COVER, boardTop, sz0 + COVER, s < 0 ? sx0 + COVER : sx1, padTop, sz1 - COVER, dark) // side covers
  c.b('fabric', sx0, padTop, sz0, sx1, seatTop, sz1, mix(fab, 0xffffff, 0.08)) // top cover
  // back: top rail, board between the posts, foam pad in front with its cover
  const bx0 = -hw + leg
  const bx1 = hw - leg
  c.b('wood', bx0, h - 0.08, -hd + 0.005, bx1, h, -hd + leg - 0.005, wood) // top rail
  c.b('wood', bx0, 0.5, -hd + 0.008, bx1, h - 0.08, -hd + 0.02, shade(wood, 1.05)) // back board
  const pz0 = -hd + 0.02
  const pz1 = -hd + 0.064
  c.b('fabric', bx0 + COVER, 0.5 + COVER, pz0, bx1 - COVER, h - 0.08 - COVER, pz1, fab) // back pad
  c.b('fabric', bx0 + COVER, 0.5 + COVER, pz1, bx1 - COVER, h - 0.08 - COVER, pz1 + COVER, dark) // back cover, front
  c.b('fabric', bx0 + COVER, 0.5, pz0, bx1 - COVER, 0.5 + COVER, pz1 + COVER, dark) // back cover, lower edge
  c.b('fabric', bx0 + COVER, h - 0.08 - COVER, pz0, bx1 - COVER, h - 0.08, pz1 + COVER, dark) // back cover, upper edge
  for (const s of [-1, 1]) c.b('fabric', s < 0 ? bx0 : bx1 - COVER, 0.5, pz0, s < 0 ? bx0 + COVER : bx1, h - 0.08, pz1 + COVER, dark) // back cover, sides
  c.add('seats', { id: 'seat', pose: 'sit', pos: [0, round3(seatTop + 0.04), 0.04], ry: FACE, exit: [0, 0, round3(hd + 0.45)] })
  c.interact('sit', [0, seatTop + 0.3, 0.1], { do: 'sit', seat: 'seat' }, 'prompt.sit', 1.5)
}
