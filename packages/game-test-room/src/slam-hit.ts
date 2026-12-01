/**
 * What a body thrown along `direction` (horizontal, unit) slammed into: a ray from the shoulder (the hip when lying), as far as a wall a step away. The walk stops the body
 * by the footprint of what stands in its way, which can be deeper than the part the ray must meet (a steel sheet on its stand), can float above the hip (the same sheet once
 * the blast took its posts) and can still be the stand's while the blast's work catches up: the nearest footprint just ahead sets the reach (its far side), and when the
 * first ray misses, rays across its height find the part.
 */
import type { RayHit, Vec3 } from '@adatechnology/game-destruction'

/** The footprint of something standing in the way (`inTheWay` of the room). */
export type SlamBox = { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number; readonly base: number; readonly top: number }

export type SlamHitParams = {
  /** Where the body's feet are. */
  readonly feet: Vec3
  readonly direction: Vec3
  /** The body is lying (the ray goes from the hip, not the shoulder). */
  readonly lying: boolean
  /** The body's radius, metres. */
  readonly radius: number
  /** What the body steps over (lower than this is not a wall), metres. */
  readonly stepOver: number
  /** The footprints in the way of a body of radius `r` standing at (x, z); null for one that is not. */
  boxes(x: number, z: number, r: number): Iterable<SlamBox | null>
  ray(origin: Vec3, direction: Vec3, max: number): RayHit | null
}

/** Height over the feet the ray leaves from: the shoulder standing, the hip lying. */
const SHOULDER = 1.3
const HIP = 0.3
/** How far inside the top and the base of what stopped the body the rays run, so they never graze an edge; and how far apart the rays that sweep its height are. */
const INSET = 0.05
const SWEEP = 0.2

/** Where a line from `origin` along `step` enters and leaves the band [min, max] of one axis (the whole line when it runs along the band). */
export const slab = (origin: number, step: number, min: number, max: number): readonly [number, number] => {
  if (Math.abs(step) < 1e-9) return origin > min && origin < max ? [-Infinity, Infinity] : [Infinity, -Infinity]
  const a = (min - origin) / step
  const b = (max - origin) / step
  return a < b ? [a, b] : [b, a]
}

export function slamHitOf(params: SlamHitParams): RayHit | null {
  const { feet, direction, radius } = params
  const [x, y, z] = feet
  const [dx, , dz] = direction
  // how far ahead of the body's axis a wall it slammed into is looked for; a blocked step stops the body up to a third of its width short of what stopped it
  const reachAhead = radius + 0.35
  const probe = radius / 3 + 0.03
  const height = y + (params.lying ? HIP : SHOULDER)
  let nearest: { box: SlamBox; exit: number; entry: number } | null = null
  for (const box of params.boxes(x + dx * probe, z + dz * probe, radius)) {
    if (!box || box.top - box.base < params.stepOver) continue
    const [enterX, exitX] = slab(x, dx, box.minX, box.maxX)
    const [enterZ, exitZ] = slab(z, dz, box.minZ, box.maxZ)
    const entry = Math.max(0, enterX, enterZ)
    const exit = Math.min(exitX, exitZ)
    if (exit < entry || (nearest && entry >= nearest.entry)) continue
    nearest = { box, exit, entry }
  }
  if (!nearest) return params.ray([x, height, z], direction, reachAhead)
  const { box, exit } = nearest
  const reach = Math.max(reachAhead, exit)
  const low = box.base + INSET
  const high = Math.max(low, box.top - INSET)
  const hit = params.ray([x, Math.min(Math.max(height, low), high), z], direction, reach)
  if (hit) return hit
  for (let h = low; h <= high; h += SWEEP) {
    const swept = params.ray([x, h, z], direction, reach)
    if (swept) return swept
  }
  return null
}
