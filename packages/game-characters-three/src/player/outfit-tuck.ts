/**
 * Hair under a head covering: the covering presses the hair against the head, so every point of the hair the covering's shell reaches is drawn inside that shell, and the
 * hair below the rim (the back of the neck, long hair) stays as drawn. Holds for any covering against any hair, both measured as drawn: a ray from the middle of the head
 * through each hair vertex meets the covering's outer surface, and the vertex comes in under it when it lies past it.
 */
import type * as THREE_NS from 'three'

import { movedAtCut } from './outfit-cut'
import { radialCrossings } from './outfit-radial'
import { smoothNormals, subdivided, trianglesIn } from './outfit-surface'

type Three = typeof THREE_NS

/** How far under the covering's outer surface the pressed hair stays (m): inside the shell, never on its face. */
export const TUCK_CLEARANCE = 0.004
/** The longest edge of the hair away from the covering's edge (m). */
const HAIR_STEP = 0.03
/** The longest edge across the step where the hair passes from under the covering to its drawn place (m): the cut is as fine as this. */
const CUT_STEP = 0.003

export type TuckTarget = {
  /** The hair meshes, children of `space`. */
  readonly hair: readonly THREE_NS.Mesh[]
  /** The pieces of the covering as worn (their world matrices up to date). */
  readonly cover: readonly THREE_NS.Object3D[]
  /** The bone the head is drawn in: the hair and the middle of the head are in its space. */
  readonly space: THREE_NS.Object3D
  readonly centre: THREE_NS.Vector3
  /** An open covering (a cap, a hard hat, a hat): the hair its crown presses is pushed down and out under its rim, not flattened into the head. A closed helmet holds it all. */
  readonly isOpen?: boolean
}

/** How far the rays that find the covering's outer face lean off the one through the hair point (radians): a point on the very edge of the covering is on it. */
const EDGE_LEAN = 1e-3

/**
 * How far from the middle of the head the covering's outer face is along `direction`: along the ray itself, or when that misses, along the nearest-reaching of four leaning off it
 * (`isStraight` false: the direction passes the covering's very edge).
 */
const outerAlong = (THREE: Three, shell: (direction: THREE_NS.Vector3) => number[], direction: THREE_NS.Vector3): { readonly outer: number; readonly isStraight: boolean } | undefined => {
  const along = direction.clone().normalize()
  const straight = shell(along).at(-1)
  if (straight !== undefined) return { outer: straight, isStraight: true }
  const side = Math.abs(along.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const first = side.clone().cross(along).normalize().multiplyScalar(EDGE_LEAN)
  const second = first.clone().cross(along).normalize().multiplyScalar(EDGE_LEAN)
  const leans = [along.clone().add(first), along.clone().sub(first), along.clone().add(second), along.clone().sub(second)]
  const reaches = leans.flatMap((lean) => shell(lean).slice(-1))
  return reaches.length > 0 ? { outer: Math.min(...reaches), isStraight: false } : undefined
}

/** The hair is pressed against what is solid: a visor pane floats over the shell, and hair pressed up to it would stand on the step at its edge. */
const isSolid = (mesh: THREE_NS.Mesh): boolean => {
  const material = mesh.material as THREE_NS.Material
  return !material.transparent && material.userData.tag !== 'glass'
}

/** How much hair the rim of an open covering can show below it: the drop under the rim (m), the standing out past the crown's skirt (m), and the excess (m) at which it is all pushed. */
const PUFF_DROP = 0.02
const PUFF_OUT = 0.012
const FULL_EXCESS = 0.012
/** The share of the squeeze that passes below the rim before the hair starts to go out (so it clears the brim's thickness). */
const OUT_DELAY = 0.05
/** The vertices of the crown's rim lie this near its lowest edge (m), and a vertex nearer the axis than this is the middle of a brim's disc, not a rim. */
const RIM_BAND = 0.006
const MIN_RIM_RADIUS = 0.1

/** The lowest edge of the covering, the highest point of it, and the radius of its crown at the lowest edge, in the head's space. */
const rimOf = (THREE: Three, triangles: readonly THREE_NS.Triangle[], centre: THREE_NS.Vector3): { readonly low: number; readonly top: number; readonly radius: number } => {
  const corners = triangles.flatMap((triangle) => [triangle.a, triangle.b, triangle.c])
  const low = Math.min(...corners.map((corner) => corner.y))
  const top = Math.max(...corners.map((corner) => corner.y))
  const radii = corners.filter((corner) => corner.y < low + RIM_BAND).map((corner) => Math.hypot(corner.x - centre.x, corner.z - centre.z)).filter((radius) => radius > MIN_RIM_RADIUS)
  return { low, top, radius: radii.length > 0 ? Math.min(...radii) : MIN_RIM_RADIUS }
}

/** Presses the hair under the covering; answers what puts the hair back as drawn (when the covering comes off). */
export const tuckHair = (THREE: Three, target: TuckTarget): (() => void) => {
  const coverTriangles = target.cover.flatMap((piece) => trianglesIn(THREE, piece, target.space, isSolid))
  const shell = radialCrossings(THREE, target.centre, coverTriangles)
  const rim = target.isOpen ? rimOf(THREE, coverTriangles, target.centre) : undefined
  const restores: (() => void)[] = []
  for (const mesh of target.hair) {
    const drawn = mesh.geometry
    // the hair's own scale applies to its vertices: the steps are taken in the head's metres
    const scale = Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z)
    const split = subdivided(THREE, drawn, HAIR_STEP / scale)
    const toMesh = mesh.matrix.clone().invert()
    const press = (point: THREE_NS.Vector3): { readonly moved: THREE_NS.Vector3; readonly isReached: boolean; readonly isOnEdge?: boolean } => {
      const out = point.clone().applyMatrix4(mesh.matrix).sub(target.centre)
      const reach = outerAlong(THREE, shell, out)
      if (reach === undefined) return { moved: point, isReached: false }
      // a point only the leaning rays reach lies on the covering's very edge: pressed to it like the rest, and the cut runs through it
      const side = { isReached: reach.isStraight, isOnEdge: !reach.isStraight }
      const { outer } = reach
      if (out.length() <= outer - TUCK_CLEARANCE) return { moved: point, ...side }
      const excess = out.length() - (outer - TUCK_CLEARANCE)
      const direction = out.clone().normalize()
      const pressed = target.centre.clone().addScaledVector(direction, Math.max(0, outer - TUCK_CLEARANCE))
      if (!rim) return { moved: pressed.applyMatrix4(toMesh), ...side }
      // the crown squeezes the hair down and out: it ends below the rim, hanging lower the higher it was
      const high = Math.min(1, Math.max(0, (pressed.y - rim.low) / Math.max(1e-6, rim.top - rim.low)))
      const around = new THREE.Vector2(direction.x, direction.z)
      if (around.lengthSq() < 1e-8) around.set(0, 1)
      around.normalize()
      const hungY = rim.low - PUFF_DROP * (1 + high)
      const hungRadius = rim.radius + PUFF_OUT * (0.5 + high)
      const pressedRadius = Math.hypot(pressed.x - target.centre.x, pressed.z - target.centre.z)
      // first down inside the crown, and only once below its rim out: the hair never crosses the brim on its way
      const squeeze = Math.min(1, excess / FULL_EXCESS)
      const belowAt = (pressed.y - rim.low) / Math.max(1e-6, pressed.y - hungY)
      const outward = Math.min(1, Math.max(0, (squeeze - belowAt - OUT_DELAY) / Math.max(1e-6, 1 - belowAt - OUT_DELAY)))
      const radius = pressedRadius + (hungRadius - pressedRadius) * outward
      const moved = new THREE.Vector3(target.centre.x + around.x * radius, pressed.y + (hungY - pressed.y) * squeeze, target.centre.z + around.y * radius)
      return { moved: moved.applyMatrix4(toMesh), ...side }
    }
    const { geometry: pressed, isMoved } = movedAtCut(THREE, split, { moveOf: press, step: CUT_STEP / scale })
    split.dispose()
    if (!isMoved) {
      pressed.dispose()
      continue
    }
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
