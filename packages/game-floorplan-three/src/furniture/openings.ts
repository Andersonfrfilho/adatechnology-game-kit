/**
 * The fronts a hand opens on a piece of furniture (CLAUDE.md §17: one assembly per object): the drawer fronts of a chest, a desk or a vanity table and the doors of a
 * cabinet, found in what the builder draws, with what moves with each (its pull, its glass) and where it turns or slides from. The house (`interaction/items.ts`) and
 * the catalogue items of the rooms (`furnitureSpec` → `furnitureItems`) both read them here, so a drawer that opens in the house opens in every room.
 */
import type { RecordedCall } from '../kernel-types.js'

/** A front found in the calls: its rectangle (piece frame, metres), the depth of its middle, the indices of the calls that move with it and the x of its pull (0: none). */
export type OpeningPanel = {
  readonly i: number
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  readonly zc: number
  /** The calls that move with it besides its own: a pull, a knob, a pane. */
  readonly members: number[]
  /** A wide pane over two doors is drawn again on each, cut to its width (`[call, index]`). */
  readonly exterior: RecordedCall[]
  grip: number
}

/** What decides the fronts of a piece: its front plane (`depth / 2`), its width, and whether it opens by drawers (pulled out) or doors (swung on a hinge). */
export type OpeningsParams = { readonly depth: number; readonly width: number; readonly drawer: boolean }

type BoxCall = [mat: string, x: number, y: number, z: number, w: number, h: number, d: number, color: number, ry?: number, rx?: number, rz?: number]
type CylinderCall = [mat: string, x: number, y: number, z: number, r: number]

const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0)

/** True for a box that is a front: a thin board on the front plane, as wide and tall as a drawer front or a door. */
const isFront = (c: BoxCall, { depth, width, drawer }: OpeningsParams): boolean => {
  const [mat, , , z, w, h, d, , ry, rx, rz] = c
  if (ry || rx || rz) return false
  const front = depth / 2
  return drawer ? mat === 'wood' && d <= 0.02 && z + d / 2 >= front - 0.005 && h >= 0.08 && w >= 0.15 : (mat === 'plain' || mat === 'wood') && d <= 0.045 && z + d / 2 >= front - 0.03 && h >= 0.25 && w >= 0.2 && w <= width * 1.02
}

/** The rectangle of a call that may move with a front (a pull, a knob, a pane), or null; `grip` is the x of a pull, `wide` a pane that may span two doors. */
const memberOf = (c: RecordedCall, { depth, width }: OpeningsParams): { x0: number; x1: number; y0: number; y1: number; grip: number; wide: boolean } | null => {
  const front = depth / 2
  if (c[0] === 'box') {
    const [mat, x, y, z, w, h, d, , ry, rx, rz] = c[1] as BoxCall
    if (ry || rx || rz || d > 0.05 || z + d / 2 < front - 0.005 || w > width * 1.01) return null
    if (!(mat === 'metal' || mat === 'glass' || mat === 'plain')) return null
    return { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, grip: mat === 'metal' && w <= 0.06 ? x : 0, wide: mat === 'glass' }
  }
  if (c[0] === 'cylinder') {
    const [mat, x, y, z, r] = c[1] as CylinderCall
    if (mat !== 'metal' || z < front - 0.005 || r > 0.03) return null
    return { x0: x - r, x1: x + r, y0: y - r, y1: y + r, grip: 0, wide: false }
  }
  return null
}

/** The fronts of a piece in the calls its builder drew (in order), each with the calls that move with it; a call that belongs to none stays with the body. */
export function openingPanels(calls: readonly RecordedCall[], params: OpeningsParams): { panels: OpeningPanel[]; owner: Map<number, OpeningPanel | 'dup'> } {
  const panels: OpeningPanel[] = []
  calls.forEach((c, i) => {
    if (c[0] !== 'box' || !isFront(c[1] as BoxCall, params)) return
    const [, x, y, z, w, h] = c[1] as BoxCall
    panels.push({ i, x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, zc: z, members: [], exterior: [], grip: 0 })
  })
  const owner = new Map<number, OpeningPanel | 'dup'>()
  panels.forEach((p) => owner.set(p.i, p))
  calls.forEach((c, i) => {
    if (owner.has(i)) return
    const m = memberOf(c, params)
    if (!m) return
    const candidate = panels.filter((p) => overlap(m.x0, m.x1, p.x0, p.x1) > 0 && overlap(m.y0, m.y1, p.y0, p.y1) > 0)
    if (!candidate.length) return
    if (m.wide && candidate.length > 1) {
      const a = c[1]
      for (const p of candidate) p.exterior.push(['box', [a[0], (p.x0 + p.x1) / 2, a[2], a[3], p.x1 - p.x0 - 0.02, a[5], a[6], a[7], a[8], a[9], a[10]]])
      owner.set(i, 'dup')
      return
    }
    candidate.sort((p, q) => overlap(m.x0, m.x1, q.x0, q.x1) - overlap(m.x0, m.x1, p.x0, p.x1))
    const best = candidate[0] as OpeningPanel
    owner.set(i, best)
    best.members.push(i)
    if (m.grip) best.grip = m.grip
  })
  return { panels, owner }
}

/** How far a drawer slides out (m): most of the piece's depth, at most 34 cm. */
export const drawerTravel = (depth: number): number => Math.min(0.34, depth * 0.7)
/** How far a door swings open (radians). */
export const DOOR_ANGLE = 1.75

/** Where a front moves from and how (piece frame, the floor at y 0): a drawer slides along `axis` by `travel`; a door or a lid turns `angle` about `axis` through `pivot`. */
export type OpeningMotion =
  | { readonly kind: 'drawer'; readonly pivot: readonly [number, number, number]; readonly axis: readonly [number, number, number]; readonly travel: number }
  | { readonly kind: 'door' | 'lid'; readonly pivot: readonly [number, number, number]; readonly axis: readonly [number, number, number]; readonly angle: number }

/** The motion of a front of a piece: a drawer slides out of the front along +z; a door turns about +y on its hinge, the side away from its pull. */
export const openingMotion = (panel: OpeningPanel, params: OpeningsParams): OpeningMotion => {
  const cx = (panel.x0 + panel.x1) / 2
  if (params.drawer) return { kind: 'drawer', pivot: [cx, 0, params.depth / 2], axis: [0, 0, 1], travel: drawerTravel(params.depth) }
  const dir = panel.grip && panel.grip < cx ? -1 : 1
  return { kind: 'door', pivot: [dir > 0 ? panel.x0 : panel.x1, 0, panel.zc], axis: [0, 1, 0], angle: -dir * DOOR_ANGLE }
}

/** The types whose fronts open as doors (cabinets, wardrobes, fridges) and as drawers (chests, vanity tables), as the house builds them. */
export const DOOR_ITEM = /^(tv_unit|tv_unit_small|tv_unit_large|sideboard|china_cabinet|filing_cabinet|pantry|laundry_cabinet|wardrobe|wardrobe_small|wardrobe_large|closet_wardrobe|kitchen_cabinet|kitchen_cabinet_large|kitchen_cabinet_small|fridge|fridge_large|display_fridge_medium|display_fridge|sauna)$/
export const DRAWER_ITEM = /^(console_table|dresser|nightstand|vanity_table)$/
