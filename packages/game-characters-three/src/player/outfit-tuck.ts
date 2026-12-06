/**
 * Hair under a head covering: the covering presses the hair against the head, so every point of the hair the covering's shell reaches is drawn inside that shell, and the
 * hair below the rim (the back of the neck, long hair) stays as drawn. Holds for any covering against any hair, both measured as drawn: a ray from the middle of the head
 * through each hair vertex meets the covering's outer surface, and the vertex comes in under it when it lies past it.
 */
import type * as THREE_NS from 'three'

import { crossings, smoothNormals, subdivided, trianglesIn } from './outfit-surface'

type Three = typeof THREE_NS

/** How far under the covering's outer surface the pressed hair stays (m): inside the shell, never on its face. */
export const TUCK_CLEARANCE = 0.004
/** The longest edge of pressed hair (m): where the hair passes under the rim, the step between pressed and free hair is no longer than this. */
const HAIR_STEP = 0.03

export type TuckTarget = {
  /** The hair meshes, children of `space`. */
  readonly hair: readonly THREE_NS.Mesh[]
  /** The pieces of the covering as worn (their world matrices up to date). */
  readonly cover: readonly THREE_NS.Object3D[]
  /** The bone the head is drawn in: the hair and the middle of the head are in its space. */
  readonly space: THREE_NS.Object3D
  readonly centre: THREE_NS.Vector3
}

/** Presses the hair under the covering; answers what puts the hair back as drawn (when the covering comes off). */
export const tuckHair = (THREE: Three, target: TuckTarget): (() => void) => {
  const shell = target.cover.flatMap((piece) => trianglesIn(THREE, piece, target.space))
  const restores: (() => void)[] = []
  for (const mesh of target.hair) {
    const drawn = mesh.geometry
    // the hair's own scale applies to its vertices: the step is taken in the head's metres
    const pressed = subdivided(THREE, drawn, HAIR_STEP / Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z))
    const positions = pressed.getAttribute('position')
    const toMesh = mesh.matrix.clone().invert()
    let moved = false
    // the corners of neighbouring triangles are the same point: pressed once
    const known = new Map<string, THREE_NS.Vector3 | null>()
    const press = (point: THREE_NS.Vector3): THREE_NS.Vector3 | null => {
      const out = point.clone().sub(target.centre)
      const outer = crossings(THREE, target.centre, out, shell).at(-1)
      if (outer === undefined || out.length() <= outer - TUCK_CLEARANCE) return null
      return target.centre.clone().addScaledVector(out.normalize(), Math.max(0, outer - TUCK_CLEARANCE)).applyMatrix4(toMesh)
    }
    for (let index = 0; index < positions.count; index++) {
      const point = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(mesh.matrix)
      const key = `${point.x.toFixed(6)},${point.y.toFixed(6)},${point.z.toFixed(6)}`
      if (!known.has(key)) known.set(key, press(point))
      const inside = known.get(key)
      if (!inside) continue
      positions.setXYZ(index, inside.x, inside.y, inside.z)
      moved = true
    }
    if (!moved) {
      pressed.dispose()
      continue
    }
    positions.needsUpdate = true
    smoothNormals(THREE, pressed)
    pressed.computeBoundingBox()
    pressed.computeBoundingSphere()
    mesh.geometry = pressed
    restores.push(() => {
      mesh.geometry = drawn
      pressed.dispose()
    })
  }
  return () => {
    for (const restore of restores) restore()
  }
}
