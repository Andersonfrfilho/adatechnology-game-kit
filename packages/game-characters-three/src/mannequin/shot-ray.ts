import type { SurfaceRay, SurfaceRayHit, Vec3 } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'
import type { Ring } from './loft'

/**
 * Where on the skin a point is, whatever the pose: a triangle of a drawn piece and the barycentric weights in it. `restPosition` and `restNormal` are that same point of the
 * body as it was built (the mannequin's root frame, unposed), which a shader can compare with a rest attribute of the skin.
 */
export type SkinAnchor = {
  /** The piece, `name@parent#n`: valid for bodies built from the same skeleton and options. */
  readonly mesh: string
  readonly triangle: number
  readonly weights: Vec3
  readonly restPosition: Vec3
  readonly restNormal: Vec3
}

/** One side of a bullet's pass through the skin, world space; the normal points out of the body. */
export type ShotPoint = {
  readonly part: string
  readonly point: Vec3
  readonly normal: Vec3
  readonly distance: number
  readonly anchor: SkinAnchor
}

/** The entry (the `SurfaceRayHit` fields) and the far side of the same pass through the body. */
export type MannequinShotHit = SurfaceRayHit & {
  readonly anchor: SkinAnchor
  /** Null only if the ray left through an opening of a piece (no drawn surface on the far side). May lie beyond `maxDistance`. */
  readonly exit: ShotPoint | null
  /** Every part the pass goes through, entry's first: what a caller marks as `ignored` to carry the round on. */
  readonly parts: readonly string[]
}

export type MannequinShot = {
  /** The first pass of the ray through the drawn skin in the current pose, or null. */
  ray(ray: SurfaceRay): MannequinShotHit | null
  /** Where an anchor is now, world space. Null for an anchor of another body. */
  resolve(anchor: SkinAnchor): { point: Vec3; normal: Vec3 } | null
}

/** A piece of skin with its vertices as built (mesh frame) and where the piece stood in the root frame: what a shader's rest attribute is made of. */
export type RestPiece = {
  readonly id: string
  readonly mesh: THREE_NS.Mesh
  readonly positions: Float32Array
  readonly matrix: THREE_NS.Matrix4
}

type Piece = {
  readonly id: string
  readonly mesh: THREE_NS.Mesh
  /** Pieces sharing a key close each other (the trunk and the neck, the cranium and the jaw). */
  readonly group: string
  readonly part: string
  /** The rest position of the piece's vertices: a copy for the deformed pieces; a rigid piece's own vertices never change. */
  readonly positions: Float32Array
  readonly matrix: THREE_NS.Matrix4
  /** The lower trunk goes on into both thighs: below this rest height a triangle is its hip's. */
  readonly crotch: number
  readonly box: THREE_NS.Box3
  version: number
}

type Crossing = { piece: Piece; triangle: number; distance: number; u: number; v: number; entering: boolean; part: string }
type Span = { from: Crossing; to: Crossing | null; end: number }

const TRUNK = /^skin:(pelvis|thoracic|neck)$/
/** The lips are open sheets that lie on the face: a ray that enters by one goes on into the head behind it, at most this far, metres, and leaves by the head's own surface. */
const LIP = /^lip-(upper|lower)$/
const LIP_GAP = 0.012
/** Surfaces nearer than this along the ray are one pass (a lip before the face, two pieces that meet), metres. */
const PASS_GAP = 0.001
/** Two triangles of an edge the ray crosses give one crossing. */
const SAME_CROSSING = 1e-6
const EDGE = 1e-9

/**
 * The bullet's ray against the drawn skin of a mannequin. Made with the body, before its first pose (it keeps the rest of the pieces that deform); nothing runs until a ray is
 * asked. Only the pieces the body was built with are read (no hair, held tools, anatomy or organs), and of those only what is shown.
 */
export const createMannequinShot = (THREE: Three, root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>): MannequinShot & { restPieces(): readonly RestPiece[] } => {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const pieces: Piece[] = []
  const seen = new Map<string, number>()
  const hipY = nodes.get('hipL')?.position.y ?? 0
  const headNode = nodes.get('head')
  const partOf = (mesh: THREE_NS.Object3D): string => {
    let part: string | undefined
    for (let at = mesh.parent; at && at !== root; at = at.parent) {
      if (at === headNode) return 'head'
      if (part === undefined && nodes.get(at.name) === at) part = at.name
    }
    return part ?? ''
  }
  root.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh || mesh.userData.anatomy || mesh.userData.organ || mesh.name.startsWith('hair')) return
    const part = partOf(mesh)
    if (!part) return
    const name = `${mesh.name}@${mesh.parent!.name}`
    const n = seen.get(name) ?? 0
    seen.set(name, n + 1)
    const id = `${name}#${n}`
    const own = mesh.geometry.getAttribute('position').array as Float32Array
    const deforms = TRUNK.test(mesh.name) || mesh.userData.follow !== undefined
    const thighs = mesh.userData.thighRings as readonly Ring[] | undefined
    pieces.push({
      id,
      mesh,
      group: TRUNK.test(mesh.name) ? 'trunk' : /^(cranium|jaw)$/.test(mesh.name) ? 'skull' : id,
      part,
      positions: deforms ? own.slice() : own,
      matrix: toRoot.clone().multiply(mesh.matrixWorld),
      crotch: thighs ? hipY + thighs.reduce((top, ring) => Math.max(top, ring.y), -Infinity) : -Infinity,
      box: new THREE.Box3(),
      version: -1,
    })
  })
  const byId = new Map(pieces.map((piece) => [piece.id, piece]))

  const shown = (mesh: THREE_NS.Mesh): boolean => {
    for (let at: THREE_NS.Object3D | null = mesh; at; at = at.parent) if (!at.visible) return false
    return Array.isArray(mesh.material) ? mesh.material.some((material) => material.visible) : mesh.material.visible
  }
  const indexOf = (piece: Piece, corner: number): number => {
    const index = piece.mesh.geometry.index
    return index ? (index.array[corner] as number) : corner
  }

  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
  const origin = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const localRay = new THREE.Ray()
  const reached = new THREE.Vector3()

  /** The triangle's corners as the piece's vertices are now, in `a`, `b`, `c`, moved by `matrix`; and its normal in `out`. */
  const corners = (piece: Piece, triangle: number, positions: ArrayLike<number>, matrix: THREE_NS.Matrix4, out: THREE_NS.Vector3): void => {
    const points = [a, b, c]
    for (let k = 0; k < 3; k++) points[k]!.fromArray(positions as number[], indexOf(piece, triangle * 3 + k) * 3).applyMatrix4(matrix)
    out.subVectors(c, b).cross(reached.subVectors(a, b)).normalize()
    if (matrix.determinant() < 0) out.negate()
  }
  const blend = (u: number, v: number): Vec3 => [a.x * (1 - u - v) + b.x * u + c.x * v, a.y * (1 - u - v) + b.y * u + c.y * v, a.z * (1 - u - v) + b.z * u + c.z * v]

  /** Möller-Trumbore on the arrays, in the piece's frame with the direction left unnormalised, so the parameter is the world distance. */
  const cross = (piece: Piece, ignored: SurfaceRay['ignored'], found: Crossing[]): void => {
    const geometry = piece.mesh.geometry
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const p = position.array as Float32Array
    const index = geometry.index?.array
    const count = index ? index.length : position.count
    const mirrored = piece.mesh.matrixWorld.determinant() < 0
    const { x: ox, y: oy, z: oz } = localRay.origin
    const { x: dx, y: dy, z: dz } = localRay.direction
    for (let t = 0; t < count; t += 3) {
      const i = (index ? index[t]! : t) * 3
      const j = (index ? index[t + 1]! : t + 1) * 3
      const k = (index ? index[t + 2]! : t + 2) * 3
      const e1x = p[j]! - p[i]!
      const e1y = p[j + 1]! - p[i + 1]!
      const e1z = p[j + 2]! - p[i + 2]!
      const e2x = p[k]! - p[i]!
      const e2y = p[k + 1]! - p[i + 1]!
      const e2z = p[k + 2]! - p[i + 2]!
      const px = dy * e2z - dz * e2y
      const py = dz * e2x - dx * e2z
      const pz = dx * e2y - dy * e2x
      const det = e1x * px + e1y * py + e1z * pz
      if (det === 0) continue
      const tx = ox - p[i]!
      const ty = oy - p[i + 1]!
      const tz = oz - p[i + 2]!
      const u = (tx * px + ty * py + tz * pz) / det
      if (u < -EDGE || u > 1 + EDGE) continue
      const qx = ty * e1z - tz * e1y
      const qy = tz * e1x - tx * e1z
      const qz = tx * e1y - ty * e1x
      const v = (dx * qx + dy * qy + dz * qz) / det
      if (v < -EDGE || u + v > 1 + EDGE) continue
      const distance = (e2x * qx + e2y * qy + e2z * qz) / det
      if (distance < 0) continue
      let part = piece.part
      if (piece.crotch > -Infinity) {
        const rest = piece.positions
        if ((rest[i + 1]! + rest[j + 1]! + rest[k + 1]!) / 3 + piece.matrix.elements[13]! < piece.crotch) part = rest[i]! + rest[j]! + rest[k]! > 0 ? 'hipL' : 'hipR'
      }
      if (ignored?.(part)) continue
      found.push({ piece, triangle: t / 3, distance, u, v, entering: det > 0 !== mirrored, part })
    }
  }

  /** The stretches of the ray inside each group of pieces. */
  const spansOf = (found: Crossing[]): Span[] => {
    found.sort((p, q) => p.distance - q.distance)
    const open = new Map<string, { depth: number; span: Span; last: Crossing }>()
    const spans: Span[] = []
    for (const crossing of found) {
      const key = crossing.piece.group
      let state = open.get(key)
      if (state && state.last.entering === crossing.entering && crossing.distance - state.last.distance < SAME_CROSSING) continue
      if (crossing.entering) {
        if (!state || state.depth === 0) {
          const span: Span = { from: crossing, to: null, end: crossing.distance }
          spans.push(span)
          state = { depth: 0, span, last: crossing }
          open.set(key, state)
        }
        state.depth++
        state.last = crossing
      } else if (state && state.depth > 0) {
        state.depth--
        state.last = crossing
        // kept at every leaving: a piece left through an opening ends at its last drawn side
        state.span.to = crossing
        state.span.end = crossing.distance
      }
    }
    return spans
  }

  const pointOf = (crossing: Crossing): ShotPoint => {
    const { piece, triangle, u, v, part } = crossing
    const normal = new THREE.Vector3()
    corners(piece, triangle, piece.mesh.geometry.getAttribute('position').array, piece.mesh.matrixWorld, normal)
    const point = blend(u, v)
    const restNormal = new THREE.Vector3()
    corners(piece, triangle, piece.positions, piece.matrix, restNormal)
    return {
      part,
      point,
      normal: [normal.x, normal.y, normal.z],
      distance: crossing.distance,
      anchor: { mesh: piece.id, triangle, weights: [1 - u - v, u, v], restPosition: blend(u, v), restNormal: [restNormal.x, restNormal.y, restNormal.z] },
    }
  }

  let lastPass: number | undefined
  return {
    restPieces: () => pieces,
    ray({ origin: from, direction: towards, maxDistance, pass, ignored }) {
      if (pass === undefined || pass !== lastPass) root.updateWorldMatrix(true, true)
      lastPass = pass
      origin.fromArray(from)
      direction.fromArray(towards).normalize()
      const found: Crossing[] = []
      for (const piece of pieces) {
        if ((piece.crotch === -Infinity && ignored?.(piece.part)) || !shown(piece.mesh)) continue
        const position = piece.mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
        // the drawn geometry's own bounds go stale under CPU deformation: ours follow the attribute's version
        if (piece.version !== position.version) {
          piece.box.setFromBufferAttribute(position)
          piece.version = position.version
        }
        inverse.copy(piece.mesh.matrixWorld).invert()
        localRay.origin.copy(origin).applyMatrix4(inverse)
        localRay.direction.copy(origin).add(direction).applyMatrix4(inverse).sub(localRay.origin)
        // a box test does not need a unit direction: only whether it is met
        if (localRay.intersectBox(piece.box, reached)) cross(piece, ignored, found)
      }
      const spans = spansOf(found)
      const first = spans[0]
      if (!first || first.from.distance > maxDistance) return null
      let end = first.end
      let last = first.to
      const parts = new Set([first.from.part])
      let isOnLip = LIP.test(first.from.piece.mesh.name)
      for (const span of spans) {
        // (what is between a lip and the face is lip, not air)
        if (span.from.distance > end + (isOnLip ? LIP_GAP : PASS_GAP)) break
        isOnLip &&= LIP.test(span.from.piece.mesh.name)
        parts.add(span.from.part)
        if (span.to) parts.add(span.to.part)
        if (span.to && (!last || span.end > end)) {
          last = span.to
          end = span.end
        }
      }
      const entry = pointOf(first.from)
      const exit = last ? pointOf(last) : null
      return { ...entry, pathLen: exit ? exit.distance - entry.distance : 0, exit, parts: [...parts] }
    },
    resolve(anchor) {
      const piece = byId.get(anchor.mesh)
      if (!piece) return null
      piece.mesh.updateWorldMatrix(true, false)
      const normal = new THREE.Vector3()
      corners(piece, anchor.triangle, piece.mesh.geometry.getAttribute('position').array, piece.mesh.matrixWorld, normal)
      return { point: blend(anchor.weights[1], anchor.weights[2]), normal: [normal.x, normal.y, normal.z] }
    },
  }
}
