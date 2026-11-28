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
