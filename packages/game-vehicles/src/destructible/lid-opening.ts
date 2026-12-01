/**
 * How the rear leaf of a vehicle opens: what it is made of, where it hinges and how far it turns.
 *
 * The damage zone of a lid is a box for the damage map (it starts behind the tail and takes nearly the whole width of the car); the leaf the
 * player opens is what the model draws. Three leaves exist on the road:
 *
 *  - a **trunk lid** (a sedan): the top of the deck and the strip of the rear face between the lamps, inside the seam the model draws; it hinges on
 *    the deck, at the front edge of that seam, and lifts;
 *  - a **tailgate** (a hatch, an SUV): the rear face inside the seam and the rear window over it, with its frame; it hinges on the roof, at the top
 *    edge of the pane, and lifts;
 *  - a **drop gate** (a pickup's bed): the rear wall of the bed; it hinges at the floor of the bed and drops backwards until it is level.
 *
 * A model that draws no seam keeps the panel of its zone, hinged on the body's own skin. Everything here is numbers in the vehicle's coordinates
 * (+x front, +y up, +z right): the caller measures the skin with its own rays and hands the results in.
 */
import type { ZoneBox } from '../zone-core'

/** A point of the seam a model draws round its lid: on the rear face (`y`, `z`) or on the top of the deck (`x`, `z`, `top`). */
export type LidSeamPoint = { readonly y: number; readonly z: number; readonly top?: false } | { readonly x: number; readonly z: number; readonly top: true }

export type LidKind = 'trunk' | 'tailgate' | 'drop_gate' | 'panel'

/** Where the leaf's skin is, as a signed distance in the vehicle's coordinates (negative inside), and a box that holds all of it. */
export type LidRegion = {
  sdf(x: number, y: number, z: number): number
  readonly bounds: ZoneBox
  /** The side the leaf's skin faces (a face turned away from it is the body behind the leaf); null: every face inside the region is the leaf. */
  readonly outward: readonly [number, number, number] | null
  /**
   * The leaf is a wall with two faces (the gate of a bed): its outer sheet is the leaf's skin, closed like every leaf, and what the body draws
   * behind that sheet inside the region (the inner face, the rail) is removed, so no wall is left standing where the gate was.
   */
  readonly wall?: boolean
}

/** The luggage space under a lid: a box open at the top, inside the body. */
export type LidBay = { readonly x0: number; readonly x1: number; readonly floor: number; readonly top: number; readonly halfWidth: number }

export type LidOpening = {
  readonly kind: LidKind
  readonly region: LidRegion
  /** The hinge line runs across the car through this point. */
  readonly hinge: { readonly x: number; readonly y: number }
  /** Radians the open leaf is turned about the hinge (+z across the car): negative lifts a leaf that lies behind its hinge, positive drops one that stands over it. */
  readonly openAngle: number
  /** The leaf carries the rear window. */
  readonly takesRearGlass: boolean
  /** The lined space the opening shows; null when the model already draws it (a pickup's bed). */
  readonly bay: LidBay | null
}

/** The body's skin, measured by the caller's rays; null where a ray finds none. */
export type SkinProbe = {
  /** Height of the skin under a point seen from above. */
  top(x: number, z: number): number | null
  /** x of the rear skin at a height and a place across the car, seen from behind. */
  rear(y: number, z: number): number | null
  /** |z| of the side skin at a place along the car and a height, seen from the side. */
  side(x: number, y: number): number | null
}

export type LidOpeningInput = {
  readonly box: ZoneBox
  /** The zone's hinge: `down` is a drop gate. */
  readonly hinge?: string
  readonly seam?: readonly LidSeamPoint[]
  /** The inner ends and the floor of a cargo bed (`VehicleMeta.bed`). */
  readonly bed?: { readonly x0: number; readonly x1: number; readonly y: number }
  /** The box of the rear window, when the vehicle has one. */
  readonly rearGlass?: ZoneBox | null
  /** The outline of the rear window seen from behind, as `[y, z]` corners in order: a tailgate's upper half follows it. Without it, the window's box. */
  readonly rearGlassOutline?: ReadonlyArray<readonly [number, number]>
  /** x of the hip point of the rearmost seat (`VehicleContext.seats`): the luggage space behind a tailgate goes up to the back of that seat. */
  readonly rearSeatX?: number
  readonly clearance: number
  /** Rear wheels as `[x, |z| of the inner face, radius]`: the bay stays between them. */
  readonly wheels?: ReadonlyArray<readonly [number, number, number]>
  readonly skin: SkinProbe
}

/** A trunk lid lifts this far, a tailgate this far, and a drop gate falls level, radians. */
export const TRUNK_LID_OPEN = 1.31
export const TAILGATE_OPEN = 1.4
export const DROP_GATE_OPEN = Math.PI / 2
/** A lid's skin faces backwards and up; the outer sheet of a gate faces backwards. */
const LID_OUTWARD: readonly [number, number, number] = [-Math.SQRT1_2, Math.SQRT1_2, 0]
const GATE_OUTWARD: readonly [number, number, number] = [-1, 0, 0]
/** How much a face may turn away from `outward` and still be the leaf's skin (cosine). */
export const LID_FACING = 0.15
/** The panel of a model with no seam stops this far inside its zone, and hinges this far in from its front, metres. */
const PANEL_INSET = 0.05
const PANEL_HINGE_INSET = 0.02
/** The rear window of a tailgate starts within this of the tail (the rear of the lid's zone), metres: a sedan's ends a deck before it. */
const TAILGATE_GLASS_FROM_TAIL = 0.4
/** The rear window's frame goes with a tailgate: this much of the body round the pane, metres. */
const GLASS_FRAME = 0.05
/** The rear wall of a bed: from its inner face to this far inside the bed (its liner), metres. */
const GATE_LINER = 0.035
/** `VehicleMeta.bed.x0` is this far inside the bed's inner rear face. */
const BED_META_INSET = 0.05
/** The bay: its floor over the ground clearance, and how far inside the skin its walls and its top stay, metres. */
const BAY_FLOOR_OVER_CLEARANCE = 0.12
const BAY_INSIDE_SKIN = 0.06
const BAY_UNDER_DECK = 0.04
const BAY_MIN = 0.12
const BAY_RIM_UNDER_EDGE = 0.12
const BAY_PASSES = 3
/** The back of a seat stands about this far behind its hip point, metres. */
const SEAT_BACK_BEHIND_HIP = 0.3
/** The bay is this much wider than the leaf on each side, where the body leaves room, metres. */
const BAY_PAST_OPENING = 0.04

const boxSdf = (b: ZoneBox, x: number, y: number, z: number): number => Math.max(b.x0 - x, x - b.x1, b.y0 - y, y - b.y1, b.z0 - z, z - b.z1)
const union = (a: ZoneBox, b: ZoneBox): ZoneBox => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) })

/** Signed distance to a closed polygon in a plane (negative inside): the nearest edge, signed by the winding count. */
export function polygonSdf(points: ReadonlyArray<readonly [number, number]>, u: number, v: number): number {
  let nearest = Infinity
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ux, vx] = points[i]!
    const [uj, vj] = points[j]!
    const eu = uj - ux
    const ev = vj - vx
    const wu = u - ux
    const wv = v - vx
    const t = Math.max(0, Math.min(1, (wu * eu + wv * ev) / (eu * eu + ev * ev || 1)))
    nearest = Math.min(nearest, Math.hypot(wu - eu * t, wv - ev * t))
    if (vx > v !== vj > v && u < ((uj - ux) * (v - vx)) / (vj - vx) + ux) inside = !inside
  }
  return inside ? -nearest : nearest
}

/** The rear face part and the top part of a drawn seam; null when the model draws none. */
function readSeam(seam: readonly LidSeamPoint[] | undefined): { rearHalf: number; bottom: number; rearTop: number; top: Array<[number, number]> } | null {
  if (!seam || seam.length < 3) return null
  let rearHalf = 0
  let bottom = Infinity
  let rearTop = -Infinity
  const top: Array<[number, number]> = []
  for (const p of seam) {
    if (p.top) top.push([p.x, p.z])
    else {
      rearHalf = Math.max(rearHalf, Math.abs(p.z))
      bottom = Math.min(bottom, p.y)
      rearTop = Math.max(rearTop, p.y)
    }
  }
  if (!(rearHalf > 0) || !Number.isFinite(bottom)) return null
  return { rearHalf, bottom, rearTop, top }
}

/**
 * What kind of leaf a lid is, from what the model draws: the same answer `lidOpeningOf` builds on, for who only needs the angle (the clips).
 * A seam drawn over the deck is a trunk lid; a rear window that comes down to the tail stands on a tailgate (a sedan's ends a deck before it).
 */
export function lidKindOf(input: Pick<LidOpeningInput, 'box' | 'hinge' | 'seam' | 'rearGlass'>): LidKind {
  if (input.hinge === 'down') return 'drop_gate'
  const seam = readSeam(input.seam)
  if (seam && seam.top.length >= 3) return 'trunk'
  if (input.rearGlass && input.rearGlass.x0 - input.box.x0 < TAILGATE_GLASS_FROM_TAIL) return 'tailgate'
  return 'panel'
}

/** Radians the open leaf of a kind is turned about its hinge. */
export function lidOpenAngle(kind: LidKind): number {
  return kind === 'drop_gate' ? DROP_GATE_OPEN : kind === 'tailgate' ? -TAILGATE_OPEN : -TRUNK_LID_OPEN
}

/** The luggage box under an opening, held inside the skin the probes find; null when no room is left. */
function bayOf(input: LidOpeningInput, span: { x1: number; top: number; halfWidth: number }): LidBay | null {
  const { skin, box, clearance } = input
  const floor = Math.max(box.y0, clearance + BAY_FLOOR_OVER_CLEARANCE)
  let top = span.top
  let half = span.halfWidth
  const x1 = span.x1
  if (top - floor < BAY_MIN) return null
  // the side walls inside the side skin where the bay starts: the rear wall is then measured where the walls are
  for (const y of [floor, (floor + top) / 2]) half = Math.min(half, (skin.side(x1, y) ?? Infinity) - BAY_INSIDE_SKIN)
  let x0 = -Infinity
  // a body is round: each wall is measured where the others ended up, until the box fits (the rim is first looked for a little under the deck,
  // where the tail has not yet rounded into it)
  for (let pass = 0; pass < BAY_PASSES; pass++) {
    if (half < BAY_MIN || top - floor < BAY_MIN) return null
    const heights = [floor, (floor + top) / 2, pass === 0 ? top - BAY_RIM_UNDER_EDGE : top]
    // the rear wall inside the rear skin, wherever the wall is: the corners of a rounded tail are further forward than its middle.
    // A ray that only stops in front of the bay passed over the body (a deck lower at its corners): the rim answers for that
    for (const y of heights) {
      for (const z of [0, half, -half]) {
        const rear = skin.rear(y, z)
        if (rear !== null && rear < x1 - BAY_MIN) x0 = Math.max(x0, rear + BAY_INSIDE_SKIN)
      }
    }
    if (!Number.isFinite(x0) || x1 - x0 < BAY_MIN) return null
    const along = [x0, (x0 + x1) / 2, x1]
    // the side walls along the whole bay, and between the wheels where the bay passes them
    for (const x of along) for (const y of heights) half = Math.min(half, (skin.side(x, y) ?? Infinity) - BAY_INSIDE_SKIN)
    for (const [wx, wz, wr] of input.wheels ?? []) if (wx + wr > x0 && wx - wr < x1 && floor < wr * 2 + 0.05) half = Math.min(half, wz - BAY_INSIDE_SKIN)
    if (half < BAY_MIN) return null
    // and its rim under the deck
    for (const x of along) for (const z of [0, half, -half]) top = Math.min(top, (skin.top(x, z) ?? Infinity) - BAY_UNDER_DECK)
  }
  if (top - floor < BAY_MIN) return null
  // a body with no skin over a corner of the box (a tail that tapers away, an open back) has no room for it: no tub is better than one in the open
  for (const y of [floor, top]) {
    for (const z of [half, -half]) {
      const rear = skin.rear(y, z)
      if (rear === null || rear > x0) return null
    }
    for (const x of [x0, x1]) if ((skin.side(x, y) ?? -Infinity) < half) return null
  }
  for (const x of [x0, x1]) for (const z of [half, -half]) if ((skin.top(x, z) ?? -Infinity) < top) return null
  return { x0, x1, floor, top, halfWidth: half }
}

/** The leaf a lid zone opens (see the file's header). */
export function lidOpeningOf(input: LidOpeningInput): LidOpening {
  const { box, skin } = input
  const cz = (box.z0 + box.z1) / 2
  const kind = lidKindOf(input)
  if (kind === 'drop_gate') {
    // the rear wall of the bed, from the floor up: the floor and the sides of the bed stay
    const innerRear = input.bed ? Math.min(input.bed.x0, input.bed.x1) - BED_META_INSET : box.x0 + 0.25
    const floor = input.bed?.y ?? box.y0
    const bounds: ZoneBox = { x0: box.x0, x1: innerRear + GATE_LINER, y0: floor, y1: box.y1 + 0.1, z0: box.z0, z1: box.z1 }
    const rear = skin.rear(floor + 0.02, cz) ?? box.x0 + 0.15
    return { kind: 'drop_gate', region: { sdf: (x, y, z) => boxSdf(bounds, x, y, z), bounds, outward: GATE_OUTWARD, wall: true }, hinge: { x: rear + 0.01, y: floor }, openAngle: DROP_GATE_OPEN, takesRearGlass: false, bay: null }
  }
  const seam = readSeam(input.seam)
  if (seam && kind === 'trunk') {
    // a trunk lid: the strip of the rear face between the seam's two uprights, widening over the rounded edge of the deck to the outline drawn on top
    const topX = seam.top.map((p) => p[0])
    const xFront = Math.max(...topX)
    const xRearTop = Math.min(...topX)
    const topRearHalf = Math.max(...seam.top.filter((p) => p[0] - xRearTop < 0.02).map((p) => Math.abs(p[1])))
    const topHalf = Math.max(...seam.top.map((p) => Math.abs(p[1])))
    const edge = Math.min(xRearTop - 0.01, skin.rear(seam.rearTop, 0) ?? box.x0 + 0.15)
    const deckLow = seam.rearTop - 0.12
    const bounds: ZoneBox = { x0: box.x0 - 0.1, x1: xFront, y0: seam.bottom, y1: box.y1 + 0.3, z0: -topHalf, z1: topHalf }
    const sdf = (x: number, y: number, z: number): number => {
      const k = Math.max(0, Math.min(1, (x - edge) / (xRearTop - edge)))
      const rearPart = Math.max(Math.abs(z) - (seam.rearHalf + (topRearHalf - seam.rearHalf) * k), seam.bottom - y, x - xRearTop)
      const topPart = Math.max(polygonSdf(seam.top, x, z), deckLow - y, xRearTop - x - 0.002)
      return Math.min(rearPart, topPart)
    }
    const hingeY = skin.top(xFront - 0.01, 0) ?? box.y1 - PANEL_HINGE_INSET
    const bay = bayOf(input, { x1: xFront - 0.03, top: hingeY, halfWidth: topHalf + BAY_PAST_OPENING })
    return { kind: 'trunk', region: { sdf, bounds, outward: LID_OUTWARD }, hinge: { x: xFront, y: hingeY }, openAngle: -TRUNK_LID_OPEN, takesRearGlass: false, bay }
  }
  if (kind === 'tailgate' && input.rearGlass) {
    // a tailgate: the rear face inside the seam (the panel of the zone when the model draws none) and, over it, the rear window in its frame
    const glass = input.rearGlass
    const half = seam?.rearHalf ?? (box.z1 - box.z0) / 2 - PANEL_INSET
    const bottom = seam?.bottom ?? box.y0 + PANEL_INSET
    const lower: ZoneBox = { x0: box.x0 - 0.1, x1: box.x1, y0: bottom, y1: glass.y0 + 0.01, z0: cz - half, z1: cz + half }
    const upper: ZoneBox = { x0: box.x0 - 0.1, x1: glass.x1 + GLASS_FRAME, y0: glass.y0 - 0.02, y1: glass.y1 + 0.02, z0: glass.z0 - GLASS_FRAME, z1: glass.z1 + GLASS_FRAME }
    const bounds = union(lower, upper)
    // the pane narrows towards the roof: the frame follows its outline, so the pillars beside it stay on the body
    const outline = input.rearGlassOutline && input.rearGlassOutline.length >= 3 ? input.rearGlassOutline : null
    const upperSdf = outline ? (x: number, y: number, z: number): number => Math.max(polygonSdf(outline, y, z) - GLASS_FRAME, upper.x0 - x, x - upper.x1) : (x: number, y: number, z: number): number => boxSdf(upper, x, y, z)
    const sdf = (x: number, y: number, z: number): number => Math.min(boxSdf(lower, x, y, z), upperSdf(x, y, z))
    // the luggage space goes from the floor to the sill of the window: the cabin is over it
    const bay = bayOf(input, { x1: input.rearSeatX === undefined ? box.x1 - PANEL_INSET : input.rearSeatX - SEAT_BACK_BEHIND_HIP, top: glass.y0 - BAY_UNDER_DECK, halfWidth: Math.max(half, (glass.z1 - glass.z0) / 2) + BAY_PAST_OPENING })
    return { kind, region: { sdf, bounds, outward: null }, hinge: { x: glass.x1, y: glass.y1 }, openAngle: -TAILGATE_OPEN, takesRearGlass: true, bay }
  }
  // no seam drawn: the panel of the zone, hinged on the skin over its front edge
  const bounds: ZoneBox = { x0: box.x0, x1: box.x1, y0: box.y0 + PANEL_INSET, y1: box.y1 + 0.3, z0: box.z0 + PANEL_INSET, z1: box.z1 - PANEL_INSET }
  const hingeX = box.x1 - PANEL_HINGE_INSET
  const hingeY = Math.min(box.y1 - PANEL_HINGE_INSET, skin.top(hingeX, cz) ?? Infinity)
  const bay = bayOf(input, { x1: box.x1 - PANEL_INSET, top: hingeY, halfWidth: (box.z1 - box.z0) / 2 })
  return { kind: 'panel', region: { sdf: (x, y, z) => boxSdf(bounds, x, y, z), bounds, outward: LID_OUTWARD }, hinge: { x: hingeX, y: hingeY }, openAngle: -TRUNK_LID_OPEN, takesRearGlass: false, bay }
}
