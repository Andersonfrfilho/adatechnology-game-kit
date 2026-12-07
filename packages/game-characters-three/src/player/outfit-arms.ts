/**
 * The arms of glasses (the temples, a goggles strap) against the head they are worn on: whatever part of the worn model the head's own surface would swallow is laid
 * on that surface instead, bent outward the way a temple bends to clear the side of the head. Every model against every head: the head is its drawn meshes, the arms
 * are found by where they lie, not by name.
 */
import type * as THREE_NS from 'three'

import { crossings, subdivided } from './outfit-surface'

type Three = typeof THREE_NS

/** How far off the skin a fitted arm stays (m). */
export const ARM_CLEARANCE = 0.002
/** The longest edge a bent arm keeps (m): short enough to follow the curve of a head. */
const BEND_STEP = 0.008

/** The way a piece bends off the head: across its own length, horizontally, away from the middle of the head. */
const outwardOf = (THREE: Three, piece: THREE_NS.Box3, centre: THREE_NS.Vector3): THREE_NS.Vector3 => {
  const size = piece.getSize(new THREE.Vector3())
  const middle = piece.getCenter(new THREE.Vector3())
  return size.z >= size.x ? new THREE.Vector3(Math.sign(middle.x - centre.x) || 1, 0, 0) : new THREE.Vector3(0, 0, Math.sign(middle.z - centre.z) || 1)
}

/** The head as its closed meshes (skull, jaw, ears, nose, eyes), each a list of triangles: they overlap, so a point is inside the head when it is inside any one of them. */
export type HeadSurface = readonly (readonly THREE_NS.Triangle[])[]

const isInside = (THREE: Three, point: THREE_NS.Vector3, head: HeadSurface): boolean => head.some((mesh) => crossings(THREE, point, new THREE.Vector3(1, 0, 0), mesh).length % 2 === 1)

type Place = (point: THREE_NS.Vector3) => THREE_NS.Vector3 | null

/**
 * The geometry (in the mesh's space; `matrix` carries it to the head's) split to `BEND_STEP` as it will lie (`stretch` times longer across the head) with every vertex where
 * `place` puts it; null when nothing moved.
 */
const reshaped = (THREE: Three, source: THREE_NS.BufferGeometry, matrix: THREE_NS.Matrix4, stretch: number, place: Place): THREE_NS.BufferGeometry | null => {
  const scale = new THREE.Vector3().setFromMatrixScale(matrix)
  // the head's x (across the face) in the mesh's own space: the way a strap is stretched round the head
  const across = new THREE.Vector3(1, 0, 0).transformDirection(matrix.clone().invert())
  const length = (a: THREE_NS.Vector3, b: THREE_NS.Vector3): number => {
    const edge = b.clone().sub(a)
    return Math.sqrt(edge.lengthSq() + (stretch * stretch - 1) * edge.dot(across) ** 2)
  }
  const geometry = subdivided(THREE, source, BEND_STEP / Math.max(scale.x, scale.y, scale.z), length)
  const positions = geometry.getAttribute('position')
  const back = matrix.clone().invert()
  let moved = false
  // the corners of neighbouring triangles are the same point: placed once
  const known = new Map<string, THREE_NS.Vector3 | null>()
  for (let index = 0; index < positions.count; index++) {
    const point = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(matrix)
    const key = `${point.x.toFixed(6)},${point.y.toFixed(6)},${point.z.toFixed(6)}`
    if (!known.has(key)) known.set(key, place(point))
    const placed = known.get(key)?.clone()
    if (!placed) continue
    placed.applyMatrix4(back)
    positions.setXYZ(index, placed.x, placed.y, placed.z)
    moved = true
  }
  if (moved) return geometry
  geometry.dispose()
  return null
}

/** How many times a point is moved out of one head mesh into the next it may land in (skull, then ear). */
const LAYERS = 4

/** Where a point inside the head comes out along `direction`: past the far surface of every head mesh it is in, then of the next it lands in. Null when it is outside. */
const escape = (THREE: Three, point: THREE_NS.Vector3, direction: THREE_NS.Vector3, head: HeadSurface): THREE_NS.Vector3 | null => {
  let placed: THREE_NS.Vector3 | null = null
  for (let layer = 0; layer < LAYERS; layer++) {
    const from: THREE_NS.Vector3 = placed ?? point
    const exits = head.map((mesh) => crossings(THREE, from, direction, mesh)).filter((hits) => hits.length % 2 === 1).map((hits) => hits[hits.length - 1]!)
    if (exits.length === 0) break
    placed = from.clone().addScaledVector(direction, Math.max(...exits) + ARM_CLEARANCE)
  }
  return placed
}

/** An arm: each vertex inside the head goes outward across the arm until it is out of the head. */
const layArm = (THREE: Three, piece: THREE_NS.Box3, head: HeadSurface, centre: THREE_NS.Vector3): Place => {
  const outward = outwardOf(THREE, piece, centre)
  return (point) => escape(THREE, point, outward, head)
}

/**
 * A strap (a piece wholly behind the lenses running across the head from one side to the other, through it): it goes round the back of the head instead, from where its one end
 * is to where the other is, on the head's own outline at its height, its thickness kept.
 */
const wrapStrap = (THREE: Three, piece: THREE_NS.Box3, head: HeadSurface, centre: THREE_NS.Vector3): Place => {
  const middle = piece.getCenter(new THREE.Vector3())
  const left = Math.atan2(piece.min.x - centre.x, middle.z - centre.z)
  const right = Math.atan2(piece.max.x - centre.x, middle.z - centre.z)
  const around = 2 * Math.PI - (right - left)
  return (point) => {
    const angle = left - ((point.x - piece.min.x) / Math.max(1e-6, piece.max.x - piece.min.x)) * around
    const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle))
    const from = new THREE.Vector3(centre.x, point.y, centre.z)
    const laid = (escape(THREE, from, direction, head) ?? from).addScaledVector(direction, piece.max.z - point.z)
    // the strap's outer face may still land in a head mesh the inner one stopped short of (the rim of an ear)
    return escape(THREE, laid, direction, head) ?? laid
  }
}

/**
 * The front of the frame (every piece at or ahead of the lenses) is rigid: where the face would swallow it (the bridge of a narrow frame over a wide nose), the whole of
 * the glasses rises until it rests on the face, as glasses rest on the nose.
 */
const restOnNose = (THREE: Three, worn: THREE_NS.Object3D, front: readonly THREE_NS.Mesh[], head: HeadSurface): void => {
  const up = new THREE.Vector3(0, 1, 0)
  let lift = 0
  for (const mesh of front) {
    const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const positions = flat.getAttribute('position')
    const corners: THREE_NS.Vector3[] = []
    for (let index = 0; index < positions.count; index++) corners.push(new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld))
    for (let index = 0; index + 2 < corners.length; index += 3) {
      const [a, b, c] = [corners[index]!, corners[index + 1]!, corners[index + 2]!]
      for (const point of [a, b, c, a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5)]) {
        for (const mesh of head) {
          const hits = crossings(THREE, point, up, mesh)
          if (hits.length % 2 === 1) lift = Math.max(lift, hits[hits.length - 1]! + ARM_CLEARANCE)
        }
      }
    }
    if (flat !== mesh.geometry) flat.dispose()
  }
  if (lift === 0) return
  worn.matrix.premultiply(new THREE.Matrix4().makeTranslation(0, lift, 0))
  worn.updateMatrixWorld(true)
}

/** The catalogue geometry each bent piece was drawn from: the worn piece is still the item's own model, bent. */
const DRAWN = new WeakMap<THREE_NS.BufferGeometry, THREE_NS.BufferGeometry>()
export const drawnGeometryOf = (geometry: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry => DRAWN.get(geometry) ?? geometry
export const recordDrawnGeometry = (bent: THREE_NS.BufferGeometry, drawn: THREE_NS.BufferGeometry): void => void DRAWN.set(bent, drawnGeometryOf(drawn))

/**
 * Lays every piece of the worn model `worn` (placed in the head's space: its world matrices are taken in that space) outside the head drawn by `head` (triangles in the
 * same space), `centre` the middle of the head: the frame rests on the nose, an arm bends off the side of the head, a strap goes round its back. Answers what puts the
 * catalogue's own geometry back (and frees the bent one) when the glasses come off.
 */
export const fitArmsToHead = (THREE: Three, worn: THREE_NS.Object3D, head: HeadSurface, centre: THREE_NS.Vector3): (() => void) => {
  worn.updateMatrixWorld(true)
  const meshes: THREE_NS.Mesh[] = []
  worn.traverse((object) => (object as THREE_NS.Mesh).isMesh && meshes.push(object as THREE_NS.Mesh))
  const lenses = meshes.filter((mesh) => (mesh.material as THREE_NS.Material).transparent).map((mesh) => new THREE.Box3().setFromObject(mesh).min.z)
  const lensBack = lenses.length > 0 ? Math.min(...lenses) : -Infinity
  const isFront = (mesh: THREE_NS.Mesh): boolean => new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).z >= lensBack
  restOnNose(THREE, worn, meshes.filter(isFront), head)
  const restores: (() => void)[] = []
  for (const mesh of meshes.filter((mesh) => !isFront(mesh))) {
    const piece = new THREE.Box3().setFromObject(mesh)
    const middle = piece.getCenter(new THREE.Vector3())
    const isStrap = piece.max.z < lensBack && piece.min.x < centre.x && piece.max.x > centre.x && isInside(THREE, new THREE.Vector3(centre.x, middle.y, middle.z), head)
    // a strap is stretched round the head, from its width to most of the head's girth
    const stretch = isStrap ? (2 * Math.PI * Math.hypot(piece.max.x - centre.x, middle.z - centre.z)) / Math.max(1e-6, piece.max.x - piece.min.x) : 1
    const bent = reshaped(THREE, mesh.geometry, mesh.matrixWorld, stretch, isStrap ? wrapStrap(THREE, piece, head, centre) : layArm(THREE, piece, head, centre))
    if (!bent) continue
    bent.computeVertexNormals()
    bent.computeBoundingBox()
    bent.computeBoundingSphere()
    const drawn = mesh.geometry
    DRAWN.set(bent, drawn)
    mesh.geometry = bent
    restores.push(() => {
      mesh.geometry = drawn
      bent.dispose()
    })
  }
  return () => {
    for (const restore of restores) restore()
  }
}
