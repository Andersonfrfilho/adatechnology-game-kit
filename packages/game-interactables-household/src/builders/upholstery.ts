import type { Ctx } from '../ctx'
import { shade } from '../util'

/** Thickness of a cloth cover panel, metres. */
export const COVER = 0.006
const BOARD = 0.03
const RAIL = 0.04
export const SPRING_WIDTH = 0.009
export const SPRING_THICK = 0.003

export type SofaFrame = {
  readonly legH: number
  readonly baseTop: number
  readonly armW: number
  readonly backDepth: number
  readonly armTop: number
  readonly top: number
  readonly seatCount: number
}

export type SofaColours = { readonly wood: number; readonly fab: number; readonly dark: number; readonly light: number }

/** Box on one side of the sofa given as distances from the centre line (a < b); mirrored to the left side when `sign` is -1. */
function sideBox(c: Ctx, sign: number, material: 'wood' | 'fabric', a: number, b: number, y0: number, z0: number, y1: number, z1: number, color: number): void {
  c.b(material, sign < 0 ? -b : a, y0, z0, sign < 0 ? -a : b, y1, z1, color)
}

/** Base rails, dividers under the cushion seams and the serpentine springs the cushions rest on, with the cloth covers of the base. */
function seatBase(c: Ctx, f: SofaFrame, k: SofaColours): void {
  const { hw, hd } = c
  const { legH, baseTop, armW, seatCount } = f
  const ix0 = -hw + armW
  const ix1 = hw - armW
  const zFront = hd - COVER
  const zBack = -hd + COVER
  c.b('wood', -hw + COVER, legH, zFront - RAIL, hw - COVER, baseTop, zFront, k.wood) // front rail
  c.b('wood', -hw + COVER, legH, zBack, hw - COVER, baseTop, zBack + RAIL, k.wood) // back rail
  for (const s of [-1, 1]) sideBox(c, s, 'wood', hw - COVER - RAIL, hw - COVER, legH, zBack + RAIL, baseTop, zFront - RAIL, shade(k.wood, 0.92)) // side rails
  for (let i = 1; i < seatCount; i++) {
    const x = ix0 + ((ix1 - ix0) * i) / seatCount
    c.b('wood', x - RAIL / 2, legH, zBack + RAIL, x + RAIL / 2, baseTop, zFront - RAIL, shade(k.wood, 0.85)) // divider under a cushion seam
  }
  const strips = seatCount === 1 ? 4 : 6
  for (let i = 0; i < strips; i++) {
    const x = ix0 + 0.03 + (i * (ix1 - ix0 - 0.06 - SPRING_WIDTH)) / (strips - 1)
    c.b('metal', x, baseTop, zBack + 0.01, x + SPRING_WIDTH, baseTop + SPRING_THICK, zFront - 0.01, 0x4a4c50)
  }
  c.b('fabric', -hw, legH, zFront, hw, baseTop, hd, k.dark) // front cover
  c.b('fabric', -hw, legH, -hd, hw, baseTop, zBack, k.dark) // back cover
  for (const s of [-1, 1]) sideBox(c, s, 'fabric', hw - COVER, hw, legH, zBack, baseTop, zFront, k.dark) // side cover of the base
}

/** Back frame (stiles, top and middle rails), foam pad and cloth covers. */
function backRest(c: Ctx, f: SofaFrame, k: SofaColours): void {
  const { hw, hd } = c
  const { baseTop, backDepth, top } = f
  const z0 = -hd + COVER
  const zPad = -hd + backDepth
  for (const s of [-1, 1]) sideBox(c, s, 'wood', hw - COVER - RAIL, hw - COVER, baseTop, z0, top, z0 + RAIL, k.wood) // stiles
  c.b('wood', -hw + COVER + RAIL, top - RAIL, z0, hw - COVER - RAIL, top, z0 + RAIL, k.wood) // top rail
  c.b('wood', -hw + COVER + RAIL, baseTop + 0.12, z0, hw - COVER - RAIL, baseTop + 0.12 + RAIL, z0 + RAIL, shade(k.wood, 0.9)) // middle rail
  c.b('fabric', -hw + COVER, baseTop + SPRING_THICK, z0 + RAIL, hw - COVER, top, zPad, k.fab) // foam pad in front of the frame, on the same level as the cushions
  c.b('fabric', -hw, baseTop, -hd, hw, top, z0, k.dark) // back cover
  for (const s of [-1, 1]) sideBox(c, s, 'fabric', hw - COVER, hw, baseTop, z0, top, zPad, k.fab) // side cover of the back
}

/** Arm: outer and inner boards, front board and top rail, with a cloth cover on each face; the rolled top is drawn by the caller. */
function armFrame(c: Ctx, f: SofaFrame, sign: number, k: SofaColours): void {
  const { hw, hd } = c
  const { baseTop, armW, backDepth } = f
  const z0 = -hd + backDepth
  const z1 = hd - COVER
  const frameTop = f.armTop - armW
  const coverTop = f.armTop - armW / 2
  const innerEdge = hw - armW
  sideBox(c, sign, 'wood', hw - COVER - BOARD, hw - COVER, baseTop, z0, frameTop, z1 - BOARD, k.wood) // outer board
  sideBox(c, sign, 'wood', innerEdge + COVER, innerEdge + COVER + BOARD, baseTop, z0, frameTop, z1 - BOARD, k.wood) // inner board
  sideBox(c, sign, 'wood', innerEdge + COVER, hw - COVER, baseTop, z1 - BOARD, frameTop, z1, shade(k.wood, 0.92)) // front board
  sideBox(c, sign, 'wood', innerEdge + COVER + BOARD, hw - COVER - BOARD, frameTop - BOARD, z0, frameTop, z1 - BOARD, shade(k.wood, 0.85)) // top rail
  sideBox(c, sign, 'fabric', hw - COVER, hw, baseTop, z0, coverTop, z1, k.fab) // outer cover
  sideBox(c, sign, 'fabric', innerEdge, innerEdge + COVER, baseTop, z0, coverTop, z1, k.light) // inner cover
  sideBox(c, sign, 'fabric', innerEdge, hw, baseTop, z1, coverTop, z1 + COVER, k.fab) // front cover
}

/** The wooden frame, springs and covers of a sofa or armchair; cushions and the rolled tops are drawn by the caller. */
export function sofaStructure(c: Ctx, f: SofaFrame, k: SofaColours): void {
  seatBase(c, f, k)
  backRest(c, f, k)
  for (const s of [-1, 1]) armFrame(c, f, s, k)
}

/** Slats across the side rails, a centre rail under them, and a foam-core mattress in a cloth cover with piping. */
export function bedBase(c: Ctx, slatColour: number, frameTop: number, matTop: number): void {
  const { hw, hd } = c
  const x0 = -hw + 0.05
  const x1 = hw - 0.05
  const z0 = -hd + 0.06
  const z1 = hd - 0.05
  const slats = Math.round((z1 - z0) / 0.12)
  const pitch = (z1 - z0 - 0.07) / (slats - 1)
  for (let i = 0; i < slats; i++) c.b('wood', x0, frameTop - 0.02, z0 + i * pitch, x1, frameTop, z0 + i * pitch + 0.07, slatColour)
  c.b('wood', -0.03, frameTop - 0.06, z0, 0.03, frameTop - 0.02, z1, shade(slatColour, 0.8)) // centre rail under the slats
  mattress(c, { x0: -hw + 0.057, x1: hw - 0.057, z0: -hd + 0.065, z1: hd - 0.055, bottom: frameTop, top: matTop })
}

export type MattressBox = { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly bottom: number; readonly top: number }

/** A foam core inside 6 mm cloth covers (underside, top, four sides) with a piping line, resting on whatever carries it at `bottom`. */
export function mattress(c: Ctx, m: MattressBox): void {
  const { x0: m0, x1: m1, z0: n0, z1: n1, bottom: frameTop, top: matTop } = m
  c.b('fabric', m0 + COVER, frameTop + COVER, n0 + COVER, m1 - COVER, matTop - COVER, n1 - COVER, 0xf2eee4) // foam core
  c.b('fabric', m0, frameTop, n0, m1, frameTop + COVER, n1, 0xd8d4c8) // cover, underside
  c.b('fabric', m0, matTop - COVER, n0, m1, matTop, n1, 0xeeeae0) // cover, top
  c.b('fabric', m0, frameTop + COVER, n0, m0 + COVER, matTop - COVER, n1, 0xeeeae0) // cover, sides
  c.b('fabric', m1 - COVER, frameTop + COVER, n0, m1, matTop - COVER, n1, 0xeeeae0)
  c.b('fabric', m0 + COVER, frameTop + COVER, n0, m1 - COVER, matTop - COVER, n0 + COVER, 0xeeeae0) // cover, head end
  c.b('fabric', m0 + COVER, frameTop + COVER, n1 - COVER, m1 - COVER, matTop - COVER, n1, 0xeeeae0) // cover, foot end
  c.b('fabric', m0 - 0.003, frameTop + 0.12, n0 - 0.003, m1 + 0.003, frameTop + 0.126, n1 + 0.003, 0xd8d4c8) // piping line
}
