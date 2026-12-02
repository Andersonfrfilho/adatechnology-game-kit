/* Shut line of a door: points of a vertical groove lying on the curved body side, found by asking the body where its surface is. */
export type SideHit = { readonly p: { readonly x: number; readonly y: number; readonly z: number }; readonly n: { readonly x: number; readonly y: number; readonly z: number } }

export const SHUT_LINE_RADIUS = 0.002
/** How far the groove's axis sits above the surface along its normal: half the groove shows, like a 4 mm gap. */
export const SHUT_LINE_LIFT = 0.0008
const SHUT_LINE_STEPS = 36
/** A point this far (across the car) from the line's median depth hit something behind the side (the far side of the car, an inner wall), not the side itself. */
const SHUT_LINE_STRAY = 0.04

/** Points from `y0` to `y1` at `x`, each on the surface `hit` answers for (null where the body has no side there: the point is skipped). */
export function shutLinePoints(hit: (x: number, y: number) => SideHit | null, x: number, y0: number, y1: number): number[][] {
  const out: number[][] = []
  for (let k = 0; k <= SHUT_LINE_STEPS; k++) {
    const h = hit(x, y0 + ((y1 - y0) * k) / SHUT_LINE_STEPS)
    if (h) out.push([h.p.x + h.n.x * SHUT_LINE_LIFT, h.p.y + h.n.y * SHUT_LINE_LIFT, h.p.z + h.n.z * SHUT_LINE_LIFT])
  }
  if (out.length < 3) return out
  const depths = out.map((q) => q[2]!).sort((a, b) => a - b)
  const median = depths[Math.floor(depths.length / 2)]!
  return out.filter((q) => Math.abs(q[2]! - median) < SHUT_LINE_STRAY)
}

/**
 * A finish detail of the body (a shut line, a character fold, a side moulding): drawn on the panel and a part of the drawn shell, but not a solid of its own. The
 * colliders hull the panel under it and leave the detail out (`isFinishDetail`): hulled with the panel, a fold a few millimetres proud would bridge the panel's hollows.
 */
export const FINISH_DETAIL = 'finishDetail'

type Flagged = { readonly userData: Record<string, unknown> }

/** Marks `object` as a finish detail of the body (see {@link FINISH_DETAIL}). */
export function markFinishDetail<T extends Flagged>(object: T): T {
  object.userData[FINISH_DETAIL] = true
  return object
}

/** Whether `object` is a finish detail of the body: the colliders leave it out. */
export function isFinishDetail(object: Flagged): boolean {
  return object.userData[FINISH_DETAIL] === true
}
