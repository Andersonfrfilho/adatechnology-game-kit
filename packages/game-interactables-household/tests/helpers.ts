import type { ObjectSpec, Vec3 } from '@adatechnology/game-interactables'
import { createHousehold, createRecorder, cornersOf, type Household, type HouseholdItem, type HouseholdRecorder } from '../src'
import type { Primitive } from '@adatechnology/game-props3d'

export const SEEDS = [1, 7, 'seed-c']
export const REGIONS = ['br', 'us']

const cache = new Map<string, Household>()
export function pack(region = 'br', locale = 'en'): Household {
  const k = `${region}/${locale}`
  let h = cache.get(k)
  if (!h) {
    h = createHousehold({ region, locale })
    cache.set(k, h)
  }
  return h
}

export interface Built {
  spec: ObjectSpec
  rec: HouseholdRecorder
  item: HouseholdItem
  dims: { w: number; d: number; h: number; y0: number }
}

export function build(type: string, item: HouseholdItem = {}, region = 'br'): Built {
  const hh = pack(region)
  const def = hh.types.find((t) => t.id === type)!
  const rec = createRecorder()
  const spec = hh.build(type, item, rec.api)
  return { spec, rec, item, dims: { w: item.w ?? def.w, d: item.d ?? def.d, h: item.h ?? def.h, y0: item.y ?? def.y } }
}

/** Corners of every static primitive and every closed-part primitive, in object-local coordinates. */
export function closedPoints(b: Built): Vec3[] {
  const out: Vec3[] = []
  for (const p of b.rec.primitives) out.push(...cornersOf(p))
  for (const part of Object.values(b.rec.parts)) {
    for (const p of part.primitives) for (const c of cornersOf(p)) out.push([c[0] + part.pivot[0], c[1] + part.pivot[1], c[2] + part.pivot[2]])
  }
  return out
}

export function partPoints(b: Built, id: string): Vec3[] {
  const part = b.rec.parts[id]
  const out: Vec3[] = []
  for (const p of part.primitives) for (const c of cornersOf(p)) out.push([c[0] + part.pivot[0], c[1] + part.pivot[1], c[2] + part.pivot[2]])
  return out
}

/** A primitive placed in object-local coordinates (part primitives get the pivot added). */
export function localPrims(b: Built, partId?: string): Primitive[] {
  if (!partId) return b.rec.primitives
  const part = b.rec.parts[partId]
  return part.primitives.map((p) => ({ ...p, x: p.x + part.pivot[0], y: p.y + part.pivot[1], z: p.z + part.pivot[2] }) as Primitive)
}

export function boxes(prims: Primitive[]): Array<Extract<Primitive, { kind: 'box' }>> {
  return prims.filter((p): p is Extract<Primitive, { kind: 'box' }> => p.kind === 'box')
}

export function bbox(points: Vec3[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of points) for (let i = 0; i < 3; i++) {
    if (p[i] < min[i]) min[i] = p[i]
    if (p[i] > max[i]) max[i] = p[i]
  }
  return { min, max }
}

/** The material a primitive is drawn with (a leaf has none of its own). */
export const materialOf = (primitive: Primitive): string | undefined => ('material' in primitive ? primitive.material : undefined)

/** Facets of the coarsest lathe the mesh api turns (`game` quality). */
const LATHE_FACETS = 8

/** Whether `[r, t]` lies inside a closed profile (even-odd crossings). */
function insideProfile(points: ReadonlyArray<readonly [number, number]>, r: number, t: number): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ri, ti] = points[i]!
    const [rj, tj] = points[j]!
    if (ti > t !== tj > t && r < ri + ((rj - ri) * (t - ti)) / (tj - ti)) inside = !inside
  }
  return inside
}

/**
 * Whether `point` lies inside the primitive: a box turned round z (`rz`, a board of a ring), a cylinder lying along z (`rod`) or a lathe laid along z. A lathe is drawn
 * as a polygon of facets, whose flats stand nearer the axis than its corners: the point is held only if it is inside at every turn, at its radius taken at a corner
 * and at a flat of the coarsest lathe.
 */
export function holds(primitive: Primitive, point: readonly [number, number, number]): boolean {
  const [x, y, z] = point
  if (primitive.kind === 'lathe') {
    if (Math.abs((primitive.rx ?? 0) - Math.PI / 2) > 1e-6 || (primitive.rz ?? 0) !== 0) return false
    const r = Math.hypot(x - primitive.x, y - primitive.y)
    const t = z - primitive.z
    return insideProfile(primitive.points, r, t) && insideProfile(primitive.points, r / Math.cos(Math.PI / LATHE_FACETS), t)
  }
  if (primitive.kind === 'cylinder') {
    if (Math.abs(primitive.rx - Math.PI / 2) > 1e-6) return false
    return (x - primitive.x) ** 2 + (y - primitive.y) ** 2 <= primitive.r ** 2 && Math.abs(z - primitive.z) <= primitive.h / 2
  }
  if (primitive.kind !== 'box') return false
  const centreY = primitive.y + primitive.h / 2
  const cos = Math.cos(-primitive.rz)
  const sin = Math.sin(-primitive.rz)
  const dx = x - primitive.x
  const dy = y - centreY
  return Math.abs(dx * cos - dy * sin) <= primitive.w / 2 && Math.abs(dx * sin + dy * cos) <= primitive.h / 2 && Math.abs(z - primitive.z) <= primitive.d / 2
}
