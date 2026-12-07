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
  /** An open covering (a cap, a hard hat): hair standing far out of its crown is let down to come out under its rim (`slumpOf`). A closed helmet holds it all. */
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

/**
 * An open covering (cap, hard hat) does not hold a head of hair that stands far out of it: the crown presses that hair down, and it comes out below the rim. The hair as drawn is
 * first let down, all of one mesh by the same drop (so no two neighbours part), then pressed like any hair. The drop is how far the press moves the mesh's points on average past
 * `SLUMP_FROM` (m; a short cap is moved under 2 mm, a bun 9 mm, an afro 4-5 cm), times `SLUMP_RATE`, at most `SLUMP_MOST` (m). It fades to nothing across `FRONT_FADE` (m) ahead of
 * the middle of the head: the hair is let down round the sides and the back, never over the face.
 */
const SLUMP_FROM = 0.015
const SLUMP_RATE = 2.5
const SLUMP_MOST = 0.05
const FRONT_FADE = 0.1

type SlumpParams = {
  readonly split: THREE_NS.BufferGeometry
  readonly mesh: THREE_NS.Mesh
  readonly centre: THREE_NS.Vector3
  /** How far the press moves a point of the hair as drawn (the point in mesh space, the distance in the head's metres). */
  readonly pressedBy: (point: THREE_NS.Vector3) => number
}

/** What lets the hair of one mesh down under an open covering (mesh space in and out): the point itself when the press moves it no more than `SLUMP_FROM` on average. */
const slumpOf = (THREE: Three, params: SlumpParams): ((point: THREE_NS.Vector3) => THREE_NS.Vector3) => {
  const positions = params.split.getAttribute('position')
  let pressed = 0
  for (let index = 0; index < positions.count; index++) pressed += params.pressedBy(new THREE.Vector3().fromBufferAttribute(positions, index))
  const drop = Math.min(SLUMP_MOST, Math.max(0, pressed / Math.max(1, positions.count) - SLUMP_FROM) * SLUMP_RATE)
  if (drop === 0) return (point) => point
  const toMesh = params.mesh.matrix.clone().invert()
  return (point) => {
    const head = point.clone().applyMatrix4(params.mesh.matrix)
    const ahead = Math.min(1, Math.max(0, (head.z - params.centre.z) / FRONT_FADE))
    head.y -= drop * (1 - ahead * ahead * (3 - 2 * ahead))
    return head.applyMatrix4(toMesh)
  }
}

/** Presses the hair under the covering; answers what puts the hair back as drawn (when the covering comes off). */
export const tuckHair = (THREE: Three, target: TuckTarget): (() => void) => {
  const coverTriangles = target.cover.flatMap((piece) => trianglesIn(THREE, piece, target.space, isSolid))
  const shell = radialCrossings(THREE, target.centre, coverTriangles)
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
      return { moved: target.centre.clone().addScaledVector(out.normalize(), Math.max(0, outer - TUCK_CLEARANCE)).applyMatrix4(toMesh), ...side }
    }
    const letDown = target.isOpen ? slumpOf(THREE, { split, mesh, centre: target.centre, pressedBy: (point) => press(point).moved.clone().applyMatrix4(mesh.matrix).distanceTo(point.clone().applyMatrix4(mesh.matrix)) }) : (point: THREE_NS.Vector3): THREE_NS.Vector3 => point
    const { geometry: pressed, isMoved } = movedAtCut(THREE, split, { moveOf: (point) => press(letDown(point)), step: CUT_STEP / scale })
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
