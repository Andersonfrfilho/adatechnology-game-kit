/** Measures on the closed body how a lid opens: feeds `lidOpeningOf` with what the model draws (the seam, the rear window, the bed) and with the body's skin. */
import type { Mesh, Object3D, Vector3 } from '../three-types'
import type { KitShared, Three } from '../types'
import type { DamageZone, VehicleContext, VehicleKit } from '../api'
import type { ZoneBox } from '../zone-core'
import { lidOpeningOf } from './lid-opening'
import type { LidOpening } from './lid-opening'

/** A tyre's inner face stands about this far in from the middle of its wheel, metres. */
const TYRE_HALF_WIDTH = 0.11
/** A wheel's radius when the model does not say, metres. */
const WHEEL_RADIUS = 0.3
/** The rear window lies within this share of the vehicle's width from its middle, and is at least this wide. */
const REAR_GLASS_ACROSS = 0.2
/** The wheels this near the middle of the lid's zone stand beside the luggage space, metres. */
const WHEEL_REACH = 1.5
/** A probe of the skin starts this far outside the zone and runs this far, metres. */
const PROBE_START = 2
const PROBE_FAR = 8

/** The zones of the rear window: glass across the middle of the vehicle, behind its middle. Told by where the glass is, not by what a model calls it. */
function rearGlassZones(kit: VehicleKit, c: VehicleContext): DamageZone[] {
  const meta = c.meta
  const middle = ((meta.front ?? 0) + (meta.rear ?? 0)) / 2
  const across = (meta.width ?? 1.8) * REAR_GLASS_ACROSS
  return kit.zonesOf(c).filter((z) => z.type === 'glass' && (z.box.x0 + z.box.x1) / 2 < middle && Math.abs(z.box.z0 + z.box.z1) / 2 < across && z.box.z1 - z.box.z0 > across)
}

/** The box of the rear window from its zones (no mesh is read: it serves a vehicle with no visual layer too); null when the vehicle has none. */
export function rearGlassBoxOf(kit: VehicleKit, c: VehicleContext): ZoneBox | null {
  let box: ZoneBox | null = null
  for (const z of rearGlassZones(kit, c)) {
    const b = z.box
    box = box ? { x0: Math.min(box.x0, b.x0), x1: Math.max(box.x1, b.x1), y0: Math.min(box.y0, b.y0), y1: Math.max(box.y1, b.y1), z0: Math.min(box.z0, b.z0), z1: Math.max(box.z1, b.z1) } : { ...b }
  }
  return box
}

/** The panes of the rear window, still on the body. */
export function rearPanesOf<T extends Object3D>(kit: VehicleKit, c: VehicleContext): T[] {
  return rearGlassZones(kit, c).flatMap((zone) => ((zone.glass ?? []) as T[]).filter((g) => g.parent && g.visible))
}

/** The outline of the rear window seen from behind: the convex hull of its panes' corners as `[y, z]`, in order. */
export function rearGlassOutlineOf(THREE: Three, I: KitShared, kit: VehicleKit, c: VehicleContext): Array<[number, number]> {
  const inv = I.worldInverseOf(c)
  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  const points: Array<[number, number]> = []
  for (const pane of rearPanesOf<Mesh>(kit, c)) {
    const position = pane.geometry?.getAttribute('position')
    if (!position) continue
    m.multiplyMatrices(inv, pane.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m)
      points.push([v.y, v.z])
    }
  }
  return convexHull(points)
}

/** The convex hull of points in a plane, in order round it (Andrew's monotone chain). */
export function convexHull(points: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < 3) return sorted.map((p) => [p[0], p[1]])
  const turn = (o: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> => {
    const out: Array<readonly [number, number]> = []
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(sorted), ...half([...sorted].reverse())].map((p) => [p[0], p[1]])
}

/**
 * How the lid of a zone opens: its leaf, hinge and angle from what the model draws, measured on the closed body. The damage zone only says
 * where to look: its box starts behind the tail and takes nearly the whole width of the car.
 */
export function measureLidOpening(THREE: Three, I: KitShared, kit: VehicleKit, c: VehicleContext, z: DamageZone): LidOpening {
  const V3 = THREE.Vector3
  const meta = c.meta
  const B = z.box
  const hit = (origin: Vector3, direction: Vector3): Vector3 | null => (I.probe(c, origin, direction, PROBE_FAR) as { p: Vector3 } | null)?.p ?? null
  const wheels = (c.wheels as Object3D[])
    .filter((w) => w.position.x < (B.x0 + B.x1) / 2 + WHEEL_REACH)
    .map((w): readonly [number, number, number] => [w.position.x, Math.abs(w.position.z) - TYRE_HALF_WIDTH, (w.userData.r as number | undefined) ?? WHEEL_RADIUS])
  const hips = (c.seats ?? []).map((seat) => seat.hipPoint[0]).filter((x) => Number.isFinite(x))
  const rearSeatX = hips.length ? Math.min(...hips) : undefined
  return lidOpeningOf({
    box: B,
    ...(z.hinge ? { hinge: z.hinge } : {}),
    ...(meta.lidSeam ? { seam: meta.lidSeam } : {}),
    ...(meta.bed ? { bed: meta.bed } : {}),
    rearGlass: rearGlassBoxOf(kit, c),
    rearGlassOutline: rearGlassOutlineOf(THREE, I, kit, c),
    ...(rearSeatX === undefined ? {} : { rearSeatX }),
    clearance: meta.clearance ?? 0.3,
    wheels,
    skin: {
      top: (x, zz) => hit(new V3(x, B.y1 + PROBE_START, zz), new V3(0, -1, 0))?.y ?? null,
      rear: (y, zz) => hit(new V3(B.x0 - PROBE_START, y, zz), new V3(1, 0, 0))?.x ?? null,
      side: (x, y) => {
        const at = hit(new V3(x, y, B.z1 + PROBE_START), new V3(0, 0, -1))
        return at ? Math.abs(at.z) : null
      },
    },
  })
}
