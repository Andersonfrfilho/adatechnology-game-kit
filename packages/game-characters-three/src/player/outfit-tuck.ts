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
  /** The skin of the head, in `space` (the closed meshes under the hair): what hair let down under an open covering is gathered against (`gatherOf`). */
  readonly skin?: readonly THREE_NS.Triangle[]
}

/** How far the rays that find the covering's outer face lean off the one through the hair point (radians): a point on the very edge of the covering is on it. */
const EDGE_LEAN = 1e-3

/** How far from the middle of the head the face the hair is pressed under lies along a direction (m), or undefined where the covering is not met. */
type Outer = (direction: THREE_NS.Vector3) => number | undefined

/**
 * How far from the middle of the head the covering's outer face is along `direction`: along the ray itself, or when that misses, along the nearest-reaching of four leaning off it
 * (`isStraight` false: the direction passes the covering's very edge).
 */
const outerAlong = (THREE: Three, outerOf: Outer, direction: THREE_NS.Vector3): { readonly outer: number; readonly isStraight: boolean } | undefined => {
  const along = direction.clone().normalize()
  const straight = outerOf(along)
  if (straight !== undefined) return { outer: straight, isStraight: true }
  const side = Math.abs(along.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const first = side.clone().cross(along).normalize().multiplyScalar(EDGE_LEAN)
  const second = first.clone().cross(along).normalize().multiplyScalar(EDGE_LEAN)
  const leans = [along.clone().add(first), along.clone().sub(first), along.clone().add(second), along.clone().sub(second)]
  const reaches = leans.flatMap((lean) => outerOf(lean) ?? [])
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

const unmoved = (point: THREE_NS.Vector3): THREE_NS.Vector3 => point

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
  if (drop === 0) return unmoved
  const toMesh = params.mesh.matrix.clone().invert()
  return (point) => {
    const head = point.clone().applyMatrix4(params.mesh.matrix)
    const ahead = Math.min(1, Math.max(0, (head.z - params.centre.z) / FRONT_FADE))
    head.y -= drop * (1 - ahead * ahead * (3 - 2 * ahead))
    return head.applyMatrix4(toMesh)
  }
}

/**
 * Hair let down under an open covering does not stand out from the head as drawn: the crown holds it, so below the rim it is gathered against the skin, as thick as the covering
 * leaves it at the rim, swelling by up to `GATHER_BULGE` (m) under the brim and tucked in to `GATHER_LEAST` (m) off the skin `GATHER_SPAN` (radians) below the rim. Along every
 * ray from the middle of the head the hair is cut to that thickness (what lies inside it stays where it is), so the map is continuous across the rim and monotone along the ray.
 */
const GATHER_SPAN = 0.6
/** How far down a face of the covering looks (its normal's downward part) to be the underside of a brim or a peak. */
const UNDERSIDE = 0.7
/** An underside this close past a face of the crown is the crown's own lip (a cap's double wall turning at the rim), not a brim the hair is under (m). */
const CROWN_EDGE = 0.003
const GATHER_BULGE = 0.015
/** The thickest the hair is gathered at the rim (m): a crown standing far off the skull (a hard hat seated by its visor) holds more, but the hair below it is no thicker. */
const GATHER_RIM_MOST = 0.025
/** How far below the rim (radians) the hair held past `GATHER_RIM_MOST` comes in. */
const GATHER_FADE = 0.15
const GATHER_LEAST = 0.006
/** The step the ray is turned up by to find the rim above a point (radians), then halved this many times. */
const GATHER_TURN = 0.05
const GATHER_HALVINGS = 6

type GatherParams = {
  readonly outerOf: Outer
  readonly skin: (direction: THREE_NS.Vector3) => number[]
}

/** How far off the skin the hair may stand along `direction` below an open covering's rim (m), or undefined where there is no skin to measure from. */
const gatheredThickness = (THREE: Three, params: GatherParams, direction: THREE_NS.Vector3): number | undefined => {
  const along = direction.clone().normalize()
  const skinAt = params.skin(along).at(-1)
  if (skinAt === undefined) return undefined
  const axis = along.clone().cross(new THREE.Vector3(0, 1, 0))
  if (axis.lengthSq() < 1e-12) return undefined
  axis.normalize()
  const turned = (angle: number): THREE_NS.Vector3 => along.clone().applyAxisAngle(axis, angle)
  const isMet = (angle: number): boolean => params.outerOf(turned(angle)) !== undefined
  const steps = Math.round(GATHER_SPAN / GATHER_TURN)
  const first = Array.from({ length: steps }, (_, index) => (index + 1) * GATHER_TURN).find(isMet)
  if (first === undefined) return GATHER_LEAST
  let missed = first - GATHER_TURN
  let hit = first
  for (let halving = 0; halving < GATHER_HALVINGS; halving++) {
    const middle: number = (missed + hit) / 2
    if (isMet(middle)) hit = middle
    else missed = middle
  }
  const rim = turned(hit)
  const held = params.outerOf(rim)! - TUCK_CLEARANCE - (params.skin(rim).at(-1) ?? skinAt)
  if (held < GATHER_LEAST) return GATHER_LEAST
  const atRim = Math.min(GATHER_RIM_MOST, held)
  const share = hit / GATHER_SPAN
  // what the crown holds past `GATHER_RIM_MOST` goes in over `GATHER_FADE` below the rim: the hair leaves the crown's edge without a step
  const beyond = (held - atRim) * Math.max(0, 1 - hit / GATHER_FADE)
  return Math.max(GATHER_LEAST, GATHER_LEAST + (atRim - GATHER_LEAST) * (1 - share) + GATHER_BULGE * Math.sin(Math.PI * share) + beyond)
}

/** Presses the hair under the covering; answers what puts the hair back as drawn (when the covering comes off). */
export const tuckHair = (THREE: Three, target: TuckTarget): (() => void) => {
  const coverTriangles = target.cover.flatMap((piece) => trianglesIn(THREE, piece, target.space, isSolid))
  const shell = radialCrossings(THREE, target.centre, coverTriangles)
  const skin = target.isOpen && target.skin ? radialCrossings(THREE, target.centre, target.skin) : undefined
  // a closed helmet holds the hair under its outermost face; an open covering under its crown's: hair past it stands beside a ridge or on a brim, out of the crown, and hair
  // under a brim is under the covering, not in it (`gathered`).
  // a face looks out when its normal points away from the middle of the head: the ray leaves the piece there. The crown's outer face is the first the ray leaves by out of the
  // skin (a ridge or a strap standing on the crown is entered and left only past it); a face looking down that the ray enters first is the underside of a brim or a peak
  const isOutward = (triangle: THREE_NS.Triangle): boolean => triangle.getNormal(new THREE.Vector3()).dot(triangle.getMidpoint(new THREE.Vector3()).sub(target.centre)) > 0
  const undersides = skin === undefined ? undefined : radialCrossings(THREE, target.centre, coverTriangles.filter((triangle) => !isOutward(triangle) && triangle.getNormal(new THREE.Vector3()).y < -UNDERSIDE))
  const crowns = skin === undefined ? undefined : radialCrossings(THREE, target.centre, coverTriangles.filter(isOutward))
  const facesOf = (direction: THREE_NS.Vector3): { readonly crown?: number; readonly underside?: number } => {
    const skinAt = skin?.(direction).at(-1) ?? 0
    const underside = (undersides?.(direction) ?? []).find((crossing) => crossing > skinAt)
    const crown = (crowns?.(direction) ?? []).find((crossing) => crossing > skinAt && crossing < (underside ?? Infinity) + CROWN_EDGE)
    return { ...(crown !== undefined ? { crown } : {}), ...(underside !== undefined ? { underside } : {}) }
  }
  const outerOf: Outer = skin === undefined ? (direction) => shell(direction).at(-1) : (direction) => facesOf(direction).crown
  const restores: (() => void)[] = []
  for (const mesh of target.hair) {
    const drawn = mesh.geometry
    // the hair's own scale applies to its vertices: the steps are taken in the head's metres
    const scale = Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z)
    const split = subdivided(THREE, drawn, HAIR_STEP / scale)
    const toMesh = mesh.matrix.clone().invert()
    const press = (point: THREE_NS.Vector3): { readonly moved: THREE_NS.Vector3; readonly isReached: boolean; readonly isOnEdge?: boolean } => {
      const out = point.clone().applyMatrix4(mesh.matrix).sub(target.centre)
      const reach = outerAlong(THREE, outerOf, out)
      if (reach === undefined) return gathered(point, out)
      // a point only the leaning rays reach lies on the covering's very edge: pressed to it like the rest, and the cut runs through it
      const side = { isReached: reach.isStraight, isOnEdge: !reach.isStraight }
      const { outer } = reach
      if (out.length() <= outer - TUCK_CLEARANCE) return { moved: point, ...side }
      return { moved: target.centre.clone().addScaledVector(out.normalize(), Math.max(0, outer - TUCK_CLEARANCE)).applyMatrix4(toMesh), ...side }
    }
    let isLetDown = false
    // below the rim, only hair the covering let down is gathered: hair drawn there (a bun, long hair) hangs as drawn
    // a point held under a brim or a peak is pressed against it (reached: the cut runs where that begins); one gathered against the skin or left as drawn is not
    const gathered = (point: THREE_NS.Vector3, out: THREE_NS.Vector3): { readonly moved: THREE_NS.Vector3; readonly isReached: boolean } => {
      if (skin === undefined) return { moved: point, isReached: false }
      const along = out.clone().normalize()
      const { underside } = facesOf(along)
      const skinAt = skin(along).at(-1)
      const thickness = isLetDown ? gatheredThickness(THREE, { outerOf, skin }, out) : undefined
      const gatheredTo = thickness === undefined || skinAt === undefined ? Infinity : skinAt + thickness
      const heldTo = underside === undefined ? Infinity : underside - TUCK_CLEARANCE
      const most = Math.min(gatheredTo, heldTo)
      if (out.length() <= most) return { moved: point, isReached: false }
      return { moved: target.centre.clone().addScaledVector(along, Math.max(0, most)).applyMatrix4(toMesh), isReached: heldTo <= gatheredTo }
    }
    const letDown = target.isOpen ? slumpOf(THREE, { split, mesh, centre: target.centre, pressedBy: (point) => press(point).moved.clone().applyMatrix4(mesh.matrix).distanceTo(point.clone().applyMatrix4(mesh.matrix)) }) : unmoved
    isLetDown = letDown !== unmoved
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
