import type { Mesh } from 'three'
import type { VehicleContext } from '@adatechnology/game-vehicles'
import type { Surf, SurfHit } from './surface-types'

type ThreeLib = typeof import('three')

/** The fold of a character line: edges this far under the panel's paint (deeper than a curved panel's facets sag under its true surface), so the fold rises out of the sheet instead of lying on it as a strip; */
export const CREASE_FOLD_SINK = 0.004
/** the ridge this much over its edges (7 mm over the panel) at this fraction of its height, */
export const CREASE_FOLD_LIFT = 0.011
export const CREASE_FOLD_AT = 0.4
/** and the ridge sinks back into the sheet over this share of the run at each end: no open end standing off the panel. */
export const CREASE_FOLD_FADE = 0.08

/** Heights of a crease along x: a smooth curve through the points that never overshoots them, so a straight run stays straight and nothing waves. */
export function creaseHeightAt(pts: number[][], x: number): number {
  const n = pts.length
  const slope = (i: number) => (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1)
  const tangent = (i: number) => {
    if (i === 0) return slope(0)
    if (i === n - 1) return slope(n - 2)
    const a = slope(i - 1),
      b = slope(i)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i],
      b = pts[i + 1]
    if ((x - a[0]) * (x - b[0]) > 0) continue
    const w = b[0] - a[0] || 1,
      t = (x - a[0]) / w,
      t2 = t * t,
      t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * w * tangent(i) + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * w * tangent(i + 1)
  }
  return pts[n - 1][1]
}

const raised = new WeakMap<VehicleContext, Mesh[]>()
/** Parts that stand proud of the body side (creases, mouldings): a shut line rides over them instead of sinking under. */
export function raisedOnSide(c: VehicleContext): Mesh[] {
  let list = raised.get(c)
  if (!list) raised.set(c, (list = []))
  return list
}

/** A part standing proud of the side (a fold, a moulding): the shut lines ride over it instead of sinking under. */
export function markRaised(c: VehicleContext, mesh: Mesh): void {
  raisedOnSide(c).push(mesh)
}

/** The outermost body side at (x, y) for the given side: the shell, or a fold or moulding lying on it. */
export function bodySide(THREE: ThreeLib, c: VehicleContext, S: Surf, sd: number): (x: number, y: number) => SurfHit | null {
  const ray = new THREE.Raycaster()
  const world = c.vehicle.matrixWorld
  const toVehicle = world.clone().invert()
  return function (x, y) {
    const origin = new THREE.Vector3(x, y, sd * (S.hw + 1))
    const best = S.hit(origin, new THREE.Vector3(0, 0, -sd), 'M')
    ray.set(origin.clone().applyMatrix4(world), new THREE.Vector3(0, 0, -sd).transformDirection(world))
    raisedOnSide(c).forEach(function (m) {
      const h = ray.intersectObject(m, false)[0]
      if (!h || !h.face) return
      const p = h.point.clone().applyMatrix4(toVehicle)
      if (!best || Math.abs(p.z) <= Math.abs(best.p.z)) return
      const n = h.face.normal.clone().transformDirection(m.matrixWorld).transformDirection(toVehicle)
      if (n.z * sd < 0) n.negate()
      best.p = p
      best.n = n
    })
    return best
  }
}
