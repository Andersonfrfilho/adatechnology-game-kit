import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import { crotchBody, limitSurfaceOf, sectionOf } from './crotch-measure'
import { namedMesh } from './lower-trunk-profile'
import type { RowBody } from './lower-trunk-profile'

/** The outline of a body seen from the front and from the side at one height (world metres): the half breadth on the +x side, the front-most and the back-most z of the left half. */
export type OutlineRow = {
  readonly y: number
  readonly half: number
  readonly front: number
  readonly back: number
  /** The nearest x > 0 of the limit surface (the inner edge of the +x thigh under the crotch; meaningless above it). */
  readonly inner: number
}

/** The heights read, metres apart. */
export const OUTLINE_STEP = 0.002

/** The thoracic piece is a loft (no subdivision): its triangles cut by the plane at world height y. */
const meshRow = (mesh: THREE.Mesh, y: number): OutlineRow => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const count = mesh.geometry.groups[0]!.count
  const corners = [0, 1, 2].map(() => new THREE.Vector3())
  let half = -Infinity
  let front = -Infinity
  let back = Infinity
  for (let t = 0; t < count; t += 3) {
    corners.forEach((c, k) => c.fromBufferAttribute(position, index.getX(t + k)).applyMatrix4(mesh.matrixWorld))
    for (let k = 0; k < 3; k++) {
      const a = corners[k]!
      const b = corners[(k + 1) % 3]!
      if ((a.y - y) * (b.y - y) > 0 || a.y === b.y) continue
      const u = (y - a.y) / (b.y - a.y)
      const x = a.x + (b.x - a.x) * u
      const z = a.z + (b.z - a.z) * u
      half = Math.max(half, x)
      if (x >= 0) {
        front = Math.max(front, z)
        back = Math.min(back, z)
      }
    }
  }
  return { y, half, front, back, inner: Infinity }
}

export type BodyOutline = {
  /** From the chest level down to 2 cm over the knee joint, top to bottom. */
  readonly rows: readonly OutlineRow[]
  readonly measures: pure.BodyMeasures
}

/**
 * The outline of the built body at rest from the chest level (the nipple line) down to 2 cm over the knee joint, every OUTLINE_STEP: on the limit surface of the lower trunk (the
 * subdivided skin the player sees: the trunk from the lowest ribs, the pelvis and both thighs to the knees) and on the thoracic piece's loft above it, in world coordinates.
 */
export const bodyOutline = (body: RowBody): BodyOutline => {
  const measures = pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })
  const b = crotchBody(body)
  b.mesh.updateMatrixWorld(true)
  const surface = limitSurfaceOf(b)
  const world = new Float64Array(surface.positions.length)
  const p = new THREE.Vector3()
  for (let i = 0; i < world.length; i += 3) {
    p.set(surface.positions[i]!, surface.positions[i + 1]!, surface.positions[i + 2]!).applyMatrix4(b.mesh.matrixWorld)
    world.set([p.x, p.y, p.z], i)
  }
  const placed = { ...surface, positions: world }
  let root: THREE.Object3D = b.mesh
  while (root.parent) root = root.parent
  const thoracic = namedMesh({ root } as never, 'skin:thoracic')
  const knee = measures.hipHeight - measures.thigh * Math.cos((measures.legRestAbduction * Math.PI) / 180)
  const rows: OutlineRow[] = []
  for (let y = measures.sections.torso.chest.height; y >= knee + 0.02; y -= OUTLINE_STEP) {
    // the two pieces share their seam ring: the outline at a height is what either shows there
    let { half, front, back } = meshRow(thoracic, y)
    let inner = Infinity
    for (const { points } of sectionOf(placed, 1, y)) {
      for (const [x, , z] of points) {
        half = Math.max(half, x)
        if (x >= 0) {
          front = Math.max(front, z)
          back = Math.min(back, z)
        }
        if (x > 0) inner = Math.min(inner, x)
      }
    }
    rows.push({ y, half, front, back, inner })
  }
  b.dispose()
  return { rows, measures }
}

export type Extremum = { readonly kind: 'max' | 'min'; readonly y: number; readonly value: number }

/**
 * The turning points of a profile (values top to bottom at heights `ys`) that stand out by at least `tolerance`: a maximum is counted when the profile then falls `tolerance` under
 * it, a minimum when it then rises `tolerance` over it. The ends are not turning points: a profile that only falls from its first value has none.
 */
export const turningPoints = (ys: readonly number[], values: readonly number[], tolerance: number): Extremum[] => {
  const out: Extremum[] = []
  const at = (kind: 'max' | 'min', i: number): Extremum => ({ kind, y: ys[i]!, value: values[i]! })
  // the direction the profile is going (+1 up, -1 down, 0 not yet known) and the most extreme value since it last turned
  let going = 0
  let hi = 0
  let lo = 0
  let best = 0
  for (let i = 1; i < values.length; i++) {
    const v = values[i]!
    if (going === 0) {
      if (v > values[hi]!) hi = i
      if (v < values[lo]!) lo = i
      if (values[hi]! - v >= tolerance) {
        // it rose from the first value by the tolerance before this fall: that top is a turning point
        if (values[hi]! - values[0]! >= tolerance) out.push(at('max', hi))
        going = -1
        best = i
      } else if (v - values[lo]! >= tolerance) {
        if (values[0]! - values[lo]! >= tolerance) out.push(at('min', lo))
        going = 1
        best = i
      }
    } else if (going < 0) {
      if (v < values[best]!) best = i
      else if (v - values[best]! >= tolerance) {
        out.push(at('min', best))
        going = 1
        best = i
      }
    } else if (v > values[best]!) best = i
    else if (values[best]! - v >= tolerance) {
      out.push(at('max', best))
      going = -1
      best = i
    }
  }
  return out
}
