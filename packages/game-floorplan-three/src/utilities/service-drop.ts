/** A point in the house's frame or the world, metres (x, y up, z). */
export type DropPoint = readonly [number, number, number]

/** How a street's service drop hangs: `perMetre` of its horizontal length at mid-span, never more than `max` (a multiplexed cable pulled to its anchor). */
export const SERVICE_DROP_SAG = { perMetre: 0.03, max: 0.8 } as const

/** The sag of a drop from `from` to `to`, metres at mid-span. */
export function serviceDropSag(from: DropPoint, to: DropPoint): number {
  return Math.min(SERVICE_DROP_SAG.max, SERVICE_DROP_SAG.perMetre * Math.hypot(to[0] - from[0], to[2] - from[2]))
}

/** The point of a drop at `t` (0 at the pole, 1 at the house): the chord minus the parabola of its sag. */
export function serviceDropPoint(from: DropPoint, to: DropPoint, t: number): [number, number, number] {
  const sag = serviceDropSag(from, to)
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t]
}
