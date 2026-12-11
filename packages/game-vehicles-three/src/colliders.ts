import type * as THREE_NS from 'three'
import type { DrawnCollider, WorkerCoordinator } from '@adatechnology/game-contracts'
import { hullOf, hullPlanKind, isFinishDetail, leavesOf, newHullPlan, planHulls, unitsOf } from '@adatechnology/game-vehicles'
import type { HullPlan, HullPlanJob, HullPlanPiece, HullPlanResult, PartDef, VehicleDestructible } from '@adatechnology/game-vehicles'

import { addTriangle, colliderOf, soupOf } from './collider-fit'
import type { Soup } from './collider-fit'
import type { HullPlanCache, SharedHull, SharedHulls } from './hull-plan-cache'

/** The parts of the body shell: what is drawn by the vehicle's merged meshes (skin, glass, pillars, a shut door) belongs to the smallest of these whose box holds it. */
const SHELL_ROLES: ReadonlySet<string> = new Set(['panel', 'fender', 'roof', 'frame', 'glass', 'pillar', 'door', 'lid', 'hood', 'bumper'])
/** Statuses of a part that is not on the vehicle any more. */
const GONE: ReadonlySet<string> = new Set(['broken', 'melted', 'ashes'])
/** Parts that are a solid block, not a thin shell: one hull each, whole (design 10.1). */
const SOLID_ROLES: ReadonlySet<string> = new Set(['light', 'mirror', 'engine', 'radiator', 'fuel_tank', 'oil_pan', 'battery', 'alternator', 'gearbox', 'steering', 'hitch'])
/** The wheel and what hangs on it belong to the vehicle constraint, not to the chassis compound: no hull of theirs. */
const WHEEL_ROLES: ReadonlySet<string> = new Set(['rim', 'tyre', 'brakes', 'shocks'])
/** The cross product (twice the area, m2) a triangle needs to be drawn at all. */
const MIN_AREA = 1e-9
/** A part's triangles are held in pieces by the cell (m) of the vehicle their centre is in: a dent in one panel makes again the pieces it touched, not the whole panel. */
const CHUNK = 0.8
const CELL_BIAS = 512
const CELL_SPAN = 1024
const PART_SPAN = 2 ** 30
/** Numbers (coordinates and corners) of the job for the worker made in a call of `hulls()`: about a millisecond of copying. */
const JOB_NUMBERS_PER_CALL = 200_000
/** Triangles of work a call may do (placing triangles in pieces, gathering a piece); what is left waits for the next call. */
const DEFAULT_BUDGET = Infinity
/**
 * Triangles of work one triangle of a piece costs when the piece is gathered: it is placed in the piece's soup and walked again by the fit (`colliderOf`: the box tries, the
 * coarsening), about twice what `assign` spends on one (measured on the fleet after a blast: 0.4 to 0.85 µs against 0.15 to 0.45 µs).
 */
const GATHER_WORK = 2
/** Drawn vertices `follow` compares for one triangle of work (measured: about 0.02 µs a vertex). */
const FOLLOW_VERTICES = 16
/** Metres a drawn vertex moves before the colliders take its shape again (they are coarsened to a centimetre: `createVehicleColliders`). */
const FOLLOW_TOLERANCE = 0.001
/** Of a pose matrix (rotation terms and metres alike): a ten-thousandth of a radian, a tenth of a millimetre. */
const MATRIX_TOLERANCE = 1e-4

type Three = typeof THREE_NS
/** The triangles of work one `pieces()` call has left, of the `total` it started with. */
interface CallBudget {
  left: number
  readonly total: number
}

export interface VehicleCollidersOptions {
  /** Triangles of work per `pieces()` call: a vehicle that spawns fills in over several calls. Default all at once. */
  readonly budget?: number
  /** Keeps what `hulls()` needs (the triangles of each piece); off by default, the pieces alone need none of it. */
  readonly hulls?: boolean
  /** Hulls the model may have at most: the adaptive division (design 10.3) stops there. Default no limit. */
  readonly maxHulls?: number
  /** The floating area (m2) a hull of the model may keep (`DivisionLimits.level`): each piece is divided down to it by itself, so changing a piece changes only its hulls. Default `FLOATING_AREA`. */
  readonly hullLevel?: number
  /** Where the division of the first car of a model is made (CLAUDE.md §14): in a worker, while `hulls()` answers nothing and the car keeps the boxes of `pieces()`. Without it the division is made in the call. */
  readonly workers?: WorkerCoordinator
  /** The hulls of the models already made, shared by the cars of a model: the second car of a model is given them whole. */
  readonly planCache?: HullPlanCache
  /** The model this car is of, for `planCache`; default the vehicle's key, seed key and build state. Cars with the same key must be drawn the same when intact. */
  readonly planKey?: string
}

/** A convex hull of drawn vertices (at most 64), in the frame `pieces()` answers in: `id` is the part it belongs to, `key` names it across calls. */
export interface VehicleHull {
  readonly id: string
  readonly key: string
  readonly points: Float32Array
}

export interface VehicleColliders {
  /** The pieces now: only what changed since the last call is made again. */
  pieces(): DrawnCollider[]
  /** Pieces are still to be made (the budget ran out): call `pieces()` again. */
  isPending(): boolean
  /** The convex hulls of what is drawn (design 10.1): one hull of the drawn vertices of each piece (part x cell of 0.8 m), a solid part one hull whole, the wheels none; only the pieces a dent touched are made again. Needs `options.hulls`. */
  hulls(): VehicleHull[]
  /** The division is being made in a worker (`options.workers`): `hulls()` answers nothing until it is back, and the one call after that installs it. */
  isHullPending(): boolean
  /** The drawn vertices (x y z triples, the frame of `pieces()`) a hull of the last `hulls()` call was made from; empty for a hull that is not one of them. */
  drawnPointsOf(hull: VehicleHull): number[]
}

/** The division of a car in a worker: how to make its job again, its answer when back, and whether the worker failed. */
interface PlanFlight {
  /** What the job was made for: a car whose pieces changed while it was away does not take the answer. */
  readonly signature: string
  readonly job: () => HullPlanJob
  result?: HullPlanResult
  failed: boolean
}

/** One drawn mesh as the cache knows it: where each of its triangles went, and what it looked like when it was last read. */
interface MeshEntry {
  readonly geometry: THREE_NS.BufferGeometry
  readonly owner: string | null
  readonly positions: ArrayLike<number>
  readonly indexArray: ArrayLike<number> | undefined
  readonly triangles: number
  /** The mesh in the frame (column-major) as it was read. */
  matrix: number[]
  version: number
  snapshot: Float32Array
  /** The piece (key) of each triangle; filled by `assigned` triangles, then `chunks` says which triangles each piece has. */
  readonly pieceOf: Float64Array
  assigned: number
  readonly chunks: Map<number, number[]>
}

/** A piece: the triangles of one part in one cell of the vehicle, from one or more meshes, and the collider made of them. */
interface Piece {
  readonly key: number
  readonly part: string
  readonly entries: Set<MeshEntry>
  dirty: boolean
  collider: DrawnCollider | null
  /** The triangles the collider was made from, kept when hulls are wanted; `version` counts how many times they were made. */
  soup: Soup | null
  version: number
  /** The hulls of `soup` as of `version` (and the drawn vertices of each), so a call that finds nothing changed hands back the same objects. */
  hulls: readonly SharedHull[]
  hullVersion: number
  /** The collider as its triangles were made, and the pose (in the frame) each of its meshes had then: a piece whose meshes all moved alike is that collider moved (`placeMoved`). */
  base: DrawnCollider | null
  baked: Map<MeshEntry, readonly number[]>
  /** A mesh of the piece was posed since the piece was last made or placed. */
  moved: boolean
}

/**
 * Whether `mesh` is a drawn part of the vehicle under `stop` (`c.vehicle`): visibility walks only up to `stop` so `createVehicleLod` hiding the full group to draw the fused
 * copy (`vehicle-lite`) does not drop every collider and force a full rebuild when the car unfuses. Static-batch copies (`noSurfaceRay`) are skipped for the same reason as
 * `surfaceRay`: the parts they copy are already here. A cabin's lining under the roof (`userData.liner`, the headliner) is not one either: the roof's
 * shell over it is what the car collides with there. Nor is a finish detail of the body (a shut line, a character fold, a moulding: `isFinishDetail`,
 * a shut line marked `userData.doorSeam`, or the gap round a panel that opens, `userData.gap`): drawn but not hulled, the panel under it carries the collision.
 */
const isDrawn = (mesh: THREE_NS.Mesh, stop: THREE_NS.Object3D): boolean => {
  if (!mesh.isMesh || !mesh.geometry || mesh.userData.ghost || mesh.userData.helper || mesh.userData.liner || mesh.userData.doorSeam || mesh.userData.gap || isFinishDetail(mesh)) return false
  if (!mesh.geometry.getAttribute('position')) return false
  for (let node: THREE_NS.Object3D | null = mesh; node; node = node.parent) {
    if (node.visible === false || node.userData.noSurfaceRay) return false
    if (node === stop) break
  }
  return true
}

/** The part of the shell whose box holds the point (vehicle space), the smallest first; the hub when none does. */
const shellPartAt = (shell: readonly PartDef[], hub: string, x: number, y: number, z: number): string => {
  let best = hub
  let bestVolume = Infinity
  for (const part of shell) {
    const { center, size } = part.box
    if (Math.abs(x - center[0]) > size[0] / 2 || Math.abs(y - center[1]) > size[1] / 2 || Math.abs(z - center[2]) > size[2] / 2) continue
    const volume = size[0] * size[1] * size[2]
    if (volume < bestVolume) [best, bestVolume] = [part.id, volume]
  }
  return best
}

/** A triangle with a corner that is not a number, or with no area (two corners the same, three on a line), is not drawn: nothing to collide with. */
const isNotDrawn = (positions: ArrayLike<number>, [a, b, c]: readonly [number, number, number]): boolean => {
  const ux = (positions[b * 3] as number) - (positions[a * 3] as number), uy = (positions[b * 3 + 1] as number) - (positions[a * 3 + 1] as number), uz = (positions[b * 3 + 2] as number) - (positions[a * 3 + 2] as number)
  const wx = (positions[c * 3] as number) - (positions[a * 3] as number), wy = (positions[c * 3 + 1] as number) - (positions[a * 3 + 1] as number), wz = (positions[c * 3 + 2] as number) - (positions[a * 3 + 2] as number)
  const area = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx)
  return !(area > MIN_AREA)
}

/** The numbers as a typed array, which a worker takes by copying bytes (a plain array is cloned one number at a time). */
const float64Of = (numbers: readonly number[]): Float64Array => {
  const out = new Float64Array(numbers.length)
  for (let i = 0; i < out.length; i++) out[i] = numbers[i]!
  return out
}
const uint32Of = (numbers: readonly number[]): Uint32Array => {
  const out = new Uint32Array(numbers.length)
  for (let i = 0; i < out.length; i++) out[i] = numbers[i]!
  return out
}

/** One piece of a job for the worker, its triangles as bytes. */
const pieceOfJob = (key: string, piece: Piece): HullPlanPiece => ({ key, vertices: float64Of(piece.soup!.vertices), indices: uint32Of(piece.soup!.indices) })

/** What the one hull of a solid part was made from: its pieces and how many times each was made. */
const signatureOfSolid = (members: readonly Piece[]): string => members.map((piece) => `${piece.key}.${piece.version}`).join(',')

/**
 * Whether a mesh's pose is still the one its pieces were made from, within `MATRIX_TOLERANCE`: a hood easing to its stop never lands (it creeps by 1e-14 a frame, forever),
 * and the pieces, coarsened to a centimetre, would be made again every call for nothing. The pose they were made from is kept, so a slow creep adds up and is taken.
 */
const sameMatrix = (a: readonly number[], b: ArrayLike<number>): boolean => {
  for (let i = 0; i < 16; i++) if (Math.abs(a[i]! - (b[i] as number)) > MATRIX_TOLERANCE) return false
  return true
}

/**
 * What a vehicle collides with in an engine, as it is drawn: one piece per part that has a mesh of its own (a door, the hood, the lid, a bumper, a wheel, a tyre, a lamp, a
 * mirror), and the rest of what is drawn (the body's merged meshes, the glass, the interior) split by the part of the shell that holds each triangle. A part's triangles are
 * held in pieces by the 40 cm cell of the vehicle they are in; each piece is the box along the drawn vertices where that fits within 1 cm, else its triangles (coarsened, every
 * vertex a drawn one) with the box around them. In the frame `describe()` answers in. A part that broke or came off has none; a mirror is its own piece and never widens the cab.
 *
 * Kept between calls: where each triangle went is worked out once per mesh, and a call finds what moved (a mesh that was posed, vertices a dent pushed) and makes again only
 * the pieces it touched.
 */
export const createVehicleColliders = (THREE: Three, vehicle: VehicleDestructible, frame: THREE_NS.Object3D, options: VehicleCollidersOptions = {}): VehicleColliders => {
  const entries = new Map<THREE_NS.Mesh, MeshEntry>()
  const pieces = new Map<number, Piece>()
  const partIndex = new Map(vehicle.model.parts.map((part, index) => [part.id, index]))
  const isShown = new Map(vehicle.model.parts.map((part) => [part.id, part.visual]))
  const isSolid = new Map(vehicle.model.parts.map((part) => [part.id, SOLID_ROLES.has(part.role)]))
  const isWheel = new Map(vehicle.model.parts.map((part) => [part.id, WHEEL_ROLES.has(part.role)]))
  const shell = vehicle.model.parts.filter((part) => SHELL_ROLES.has(part.role))
  const toFrame = new THREE.Matrix4()
  const toVehicle = new THREE.Matrix4()
  const toShell = new THREE.Matrix4()
  const placed = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  let pending = false
  let shown: Piece[] = []
  let hullSources = new Map<VehicleHull, ReadonlyArray<ArrayLike<number>>>()
  let plan: HullPlan = newHullPlan()
  let isDivided = false
  let hullGroups = new Map<string, { readonly signature: string; readonly hulls: VehicleHull[] }>()
  /** What the model's cars share, once this car has it (or made it). */
  let shared: SharedHulls | undefined
  /** The division in a worker: its answer when back, and whether it failed. */
  let flight: PlanFlight | undefined
  /** A dent moved a vertex, or a part is gone: the car is not what its model is, and neither takes from nor gives to the cache. */
  let isDamaged = false
  /** The job for the worker as far as it is made (`hasJobBuilt`), and what it is of. */
  let building: { readonly signature: string; readonly pieces: HullPlanPiece[]; readonly solids: HullPlanPiece[] } | undefined

  const release = (entry: MeshEntry): void => {
    for (const key of entry.chunks.keys()) {
      const piece = pieces.get(key)
      if (!piece) continue
      piece.entries.delete(entry)
      piece.dirty = true
    }
  }

  const touch = (entry: MeshEntry, only?: Set<number>): void => {
    for (const key of entry.chunks.keys()) if (!only || only.has(key)) {
      const piece = pieces.get(key)
      if (piece) piece.dirty = true
    }
  }

  /** Places the next triangles of the mesh in the pieces of its parts; false when the budget ran out first. */
  const assign = (mesh: THREE_NS.Mesh, entry: MeshEntry, budget: { left: number }): boolean => {
    toShell.multiplyMatrices(toVehicle, mesh.matrixWorld)
    const positions = entry.positions
    const index = entry.indexArray
    const owner = entry.owner
    const e = toShell.elements
    for (; entry.assigned < entry.triangles && budget.left > 0; entry.assigned++, budget.left--) {
      const t = entry.assigned * 3
      const a = index ? (index[t] as number) : t, b = index ? (index[t + 1] as number) : t + 1, c = index ? (index[t + 2] as number) : t + 2
      placed.set(
        ((positions[a * 3] as number) + (positions[b * 3] as number) + (positions[c * 3] as number)) / 3,
        ((positions[a * 3 + 1] as number) + (positions[b * 3 + 1] as number) + (positions[c * 3 + 1] as number)) / 3,
        ((positions[a * 3 + 2] as number) + (positions[b * 3 + 2] as number) + (positions[c * 3 + 2] as number)) / 3,
      )
      const x = e[0]! * placed.x + e[4]! * placed.y + e[8]! * placed.z + e[12]!
      const y = e[1]! * placed.x + e[5]! * placed.y + e[9]! * placed.z + e[13]!
      const z = e[2]! * placed.x + e[6]! * placed.y + e[10]! * placed.z + e[14]!
      const part = owner ?? shellPartAt(shell, vehicle.model.hub, x, y, z)
      const cell = ((Math.floor(x / CHUNK) + CELL_BIAS) * CELL_SPAN + (Math.floor(y / CHUNK) + CELL_BIAS)) * CELL_SPAN + (Math.floor(z / CHUNK) + CELL_BIAS)
      entry.pieceOf[entry.assigned] = (partIndex.get(part) ?? 0) * PART_SPAN + cell
    }
    if (entry.assigned < entry.triangles) return false
    for (let t = 0; t < entry.triangles; t++) {
      const key = entry.pieceOf[t] as number
      let list = entry.chunks.get(key)
      if (!list) entry.chunks.set(key, (list = []))
      list.push(t)
    }
    for (const key of entry.chunks.keys()) {
      let piece = pieces.get(key)
      if (!piece) {
        const part = vehicle.model.parts[Math.floor(key / PART_SPAN)]!.id
        pieces.set(key, (piece = { key, part, entries: new Set(), dirty: true, collider: null, soup: null, version: 0, hulls: [], hullVersion: -1, base: null, baked: new Map(), moved: false }))
      }
      piece.entries.add(entry)
      piece.dirty = true
    }
    entry.snapshot = new Float32Array(positions)
    return true
  }

  // what `follow` works with, kept between calls: a lamp that melts or a tyre that sags moves its vertices a little every frame
  const movedPieces = new Set<number>()
  let changedVertices = new Uint8Array(0)
  /**
   * What a dent changed: the pieces holding a triangle with a vertex that moved more than `FOLLOW_TOLERANCE` since the colliders last took it. A shape that creeps (a lamp
   * melting by micrometres a frame) is taken again each millimetre it adds up, not every frame.
   */
  const follow = (entry: MeshEntry, position: THREE_NS.BufferAttribute | THREE_NS.InterleavedBufferAttribute): void => {
    const array = entry.positions
    const vertices = array.length / 3
    if (changedVertices.length < vertices) changedVertices = new Uint8Array(vertices)
    const changed = changedVertices
    changed.fill(0, 0, vertices)
    let any = false
    for (let v = 0; v < vertices; v++) {
      const i = v * 3
      if (Math.abs((array[i] as number) - entry.snapshot[i]!) <= FOLLOW_TOLERANCE && Math.abs((array[i + 1] as number) - entry.snapshot[i + 1]!) <= FOLLOW_TOLERANCE && Math.abs((array[i + 2] as number) - entry.snapshot[i + 2]!) <= FOLLOW_TOLERANCE) continue
      changed[v] = 1
      any = true
      entry.snapshot[i] = array[i] as number
      entry.snapshot[i + 1] = array[i + 1] as number
      entry.snapshot[i + 2] = array[i + 2] as number
    }
    entry.version = (position as THREE_NS.BufferAttribute).version
    if (!any) return
    isDamaged = true
    movedPieces.clear()
    const index = entry.indexArray
    for (let t = 0; t < entry.triangles; t++) {
      const a = index ? (index[t * 3] as number) : t * 3, b = index ? (index[t * 3 + 1] as number) : t * 3 + 1, c = index ? (index[t * 3 + 2] as number) : t * 3 + 2
      if (changed[a] || changed[b] || changed[c]) movedPieces.add(entry.pieceOf[t] as number)
    }
    touch(entry, movedPieces)
  }

  const read = (mesh: THREE_NS.Mesh, owner: string | null, budget: { left: number }): void => {
    const geometry = mesh.geometry
    const position = geometry.getAttribute('position')
    const indexAttribute = geometry.getIndex()
    const triangles = Math.floor((indexAttribute ? indexAttribute.count : position.count) / 3)
    matrix.multiplyMatrices(toFrame, mesh.matrixWorld)
    let entry = entries.get(mesh)
    if (entry && (entry.geometry !== geometry || entry.owner !== owner || entry.positions !== position.array || entry.indexArray !== indexAttribute?.array || entry.triangles !== triangles)) {
      release(entry)
      entries.delete(mesh)
      entry = undefined
    }
    if (!entry) {
      entry = { geometry, owner, positions: position.array, indexArray: indexAttribute?.array, triangles, matrix: [...matrix.elements], version: (position as THREE_NS.BufferAttribute).version, snapshot: new Float32Array(0), pieceOf: new Float64Array(triangles), assigned: 0, chunks: new Map() }
      entries.set(mesh, entry)
    }
    if (entry.assigned < entry.triangles) {
      if (!assign(mesh, entry, budget)) pending = true
      return
    }
    if (!sameMatrix(entry.matrix, matrix.elements)) {
      entry.matrix = [...matrix.elements]
      // hulls are made of the triangles where they are: a posed mesh's pieces are made again. Without hulls the same triangles are placed where the mesh went (`placeMoved`)
      if (options.hulls) touch(entry)
      else shift(entry)
    }
    if ((position as THREE_NS.BufferAttribute).version === entry.version) return
    // comparing every vertex of a dented mesh is work of the call too: with the budget spent the mesh keeps its old version and is compared on the next call
    if (budget.left <= 0) {
      pending = true
      return
    }
    budget.left -= Math.ceil(entry.positions.length / 3 / FOLLOW_VERTICES)
    follow(entry, position)
  }

  // the corners of the triangle `rebuild` is adding (addTriangle reads them and keeps none): one tuple for all, not one per triangle
  const corners: [number, number, number] = [0, 0, 0]
  const rebuild = (piece: Piece): void => {
    const soup = soupOf()
    for (const entry of piece.entries) {
      for (const t of entry.chunks.get(piece.key) ?? []) {
        const index = entry.indexArray
        corners[0] = index ? (index[t * 3] as number) : t * 3
        corners[1] = index ? (index[t * 3 + 1] as number) : t * 3 + 1
        corners[2] = index ? (index[t * 3 + 2] as number) : t * 3 + 2
        if (isNotDrawn(entry.positions, corners)) continue
        addTriangle(soup, entry, entry.positions, corners, entry.matrix)
      }
    }
    piece.collider = colliderOf(piece.part, `${piece.part}#${piece.key % PART_SPAN}`, soup)
    piece.soup = options.hulls ? soup : null
    piece.version++
    piece.dirty = false
    piece.base = piece.collider
    piece.baked = new Map([...piece.entries].map((entry) => [entry, entry.matrix]))
    piece.moved = false
  }

  const shift = (entry: MeshEntry): void => {
    for (const key of entry.chunks.keys()) {
      const piece = pieces.get(key)
      if (piece) piece.moved = true
    }
  }

  // what `placeMoved` works with: the move of one mesh since its piece was made, and of the first of its meshes
  const moveOf = new THREE.Matrix4()
  const firstMove = new THREE.Matrix4()
  const bakedPose = new THREE.Matrix4()
  const movedTo = new THREE.Vector3()
  const movedTurn = new THREE.Quaternion()
  const movedScale = new THREE.Vector3()
  const pieceTurn = new THREE.Quaternion()

  /**
   * A piece whose meshes were only posed, all by the same rigid move (a bumper hanging loose, a wheel on its spring): the collider its triangles made, moved there, the very
   * triangles with the place they are now in (`mesh.frame`), so an engine moves the body instead of making its shape again. Else the piece is made again (`dirty`).
   */
  const placeMoved = (piece: Piece): void => {
    piece.moved = false
    const base = piece.base
    if (!base) {
      piece.dirty = true
      return
    }
    let isFirst = true
    for (const entry of piece.entries) {
      const baked = piece.baked.get(entry)
      if (!baked) {
        piece.dirty = true
        return
      }
      moveOf.fromArray(entry.matrix).multiply(bakedPose.fromArray(baked).invert())
      if (isFirst) firstMove.copy(moveOf)
      else if (!sameMatrix(firstMove.elements, moveOf.elements)) {
        piece.dirty = true
        return
      }
      isFirst = false
    }
    firstMove.decompose(movedTo, movedTurn, movedScale)
    if (Math.abs(movedScale.x - 1) > MATRIX_TOLERANCE || Math.abs(movedScale.y - 1) > MATRIX_TOLERANCE || Math.abs(movedScale.z - 1) > MATRIX_TOLERANCE) {
      piece.dirty = true
      return
    }
    const center = placed.set(base.center[0], base.center[1], base.center[2]).applyMatrix4(firstMove)
    const rotation = pieceTurn.set(base.rotation[0], base.rotation[1], base.rotation[2], base.rotation[3]).premultiply(movedTurn)
    const frame = { position: [movedTo.x, movedTo.y, movedTo.z] as [number, number, number], rotation: [movedTurn.x, movedTurn.y, movedTurn.z, movedTurn.w] as [number, number, number, number] }
    piece.collider = {
      ...base,
      center: [center.x, center.y, center.z],
      rotation: [rotation.x, rotation.y, rotation.z, rotation.w],
      ...(base.mesh ? { mesh: { vertices: base.mesh.vertices, indices: base.mesh.indices, frame } } : {}),
    }
  }

  // what `make` works with on every call, kept between calls: a car whose state changes every update (burning) asks for its pieces every update, and building these
  // maps and sets anew for each of its hundreds of meshes was most of what a call allocated, with nothing to make again
  const partState = new Map<string, Readonly<{ status: string; group: number }>>()
  /** The call that last saw each mesh claimed by a part, and last found it drawn: a stamp instead of a set built per call. */
  const claimedAt = new WeakMap<THREE_NS.Mesh, number>()
  const liveAt = new WeakMap<THREE_NS.Mesh, number>()
  const liveMeshes: THREE_NS.Mesh[] = []
  const liveOwners: (string | null)[] = []
  let liveCount = 0
  let stamp = 0
  let walkedPart = ''
  let walkRoot: THREE_NS.Object3D = frame
  const isGone = (id: string): boolean => {
    const part = partState.get(id)
    const isOff = part !== undefined && (GONE.has(part.status) || part.group !== 0)
    if (isOff) isDamaged = true
    return isOff
  }
  const addLive = (mesh: THREE_NS.Mesh, owner: string | null): void => {
    liveAt.set(mesh, stamp)
    liveMeshes[liveCount] = mesh
    liveOwners[liveCount] = owner
    liveCount++
  }
  // the traversal callbacks are made once: `walkedPart` and `walkRoot` say what the walk is of
  const claimPartMesh = (node: THREE_NS.Object3D): void => {
    const mesh = node as THREE_NS.Mesh
    if (claimedAt.get(mesh) === stamp) return
    claimedAt.set(mesh, stamp)
    if (!isGone(walkedPart) && isDrawn(mesh, walkRoot)) addLive(mesh, walkedPart)
  }
  const claimShellMesh = (node: THREE_NS.Object3D): void => {
    const mesh = node as THREE_NS.Mesh
    if (claimedAt.get(mesh) !== stamp && isDrawn(mesh, walkRoot)) addLive(mesh, null)
  }
  const dropUnseen = (entry: MeshEntry, mesh: THREE_NS.Mesh): void => {
    if (liveAt.get(mesh) === stamp) return
    release(entry)
    entries.delete(mesh)
  }

  // the pieces of one `make` call, walked with `forEach` and one callback (a `for of` over the map's entries made an array per piece in every call)
  let made: DrawnCollider[] = []
  let makeBudget: CallBudget = { left: 0, total: 0 }
  /** The work gathering the piece costs (`GATHER_WORK` a triangle), known before it starts: a piece is gathered whole or not at all. */
  const gatherWorkOf = (piece: Piece): number => {
    let triangles = 0
    for (const entry of piece.entries) triangles += entry.chunks.get(piece.key)?.length ?? 0
    return triangles * GATHER_WORK
  }
  const collectPiece = (piece: Piece, key: number): void => {
    if (piece.entries.size === 0) {
      pieces.delete(key)
      return
    }
    if (piece.moved && !piece.dirty) placeMoved(piece)
    if (piece.dirty) {
      // a piece starts only where its work fits what the call has left, or as the call's first work (a piece bigger than the whole budget is still made, on a call of its own)
      const work = gatherWorkOf(piece)
      if (work > makeBudget.left && makeBudget.left !== makeBudget.total) pending = true
      else {
        rebuild(piece)
        makeBudget.left -= work
      }
    }
    if (piece.collider && !(isGone(piece.part) && isShown.get(piece.part))) {
      made.push(piece.collider)
      shown.push(piece)
    }
  }

  const make = (): DrawnCollider[] => {
    // `vehicle.vehicle` is replaced on `reset()`: reading it each call follows the live vehicle instead of the disposed one
    const root = vehicle.vehicle.vehicle as THREE_NS.Object3D
    frame.updateWorldMatrix(true, true)
    root.updateWorldMatrix(true, true)
    toFrame.copy(frame.matrixWorld).invert()
    toVehicle.copy(root.matrixWorld).invert()
    // the model's parts are fixed: each call writes over the same keys
    for (const part of vehicle.state().parts) partState.set(part.id, part)
    const total = options.budget ?? DEFAULT_BUDGET
    const budget: CallBudget = { left: total, total }
    pending = false
    stamp++
    liveCount = 0
    walkRoot = root
    for (const part of vehicle.model.parts) {
      walkedPart = part.id
      for (const object of vehicle.objectsOf(part.id)) object.traverse(claimPartMesh)
    }
    root.traverse(claimShellMesh)
    entries.forEach(dropUnseen)
    for (let index = 0; index < liveCount; index++) read(liveMeshes[index]!, liveOwners[index]!, budget)
    // the meshes this call held: let go of them past the count, so a mesh that left the car is not kept alive by the list
    liveMeshes.length = liveCount
    liveOwners.length = liveCount
    made = []
    shown = []
    makeBudget = budget
    pieces.forEach(collectPiece)
    return made
  }

  const nameOf = (piece: Piece): string => `${piece.part}#${piece.key % PART_SPAN}`

  /** The hulls of one piece: its body and its thin protrusions (hull-split.ts), each cut as the plan cut it; made again only when the piece was. */
  const hullsOfPiece = (piece: Piece): readonly SharedHull[] => {
    if (piece.hullVersion === piece.version) return piece.hulls
    const made: SharedHull[] = []
    for (const unit of unitsOf(nameOf(piece), piece.soup!, plan.taken.get(nameOf(piece)))) {
      for (const leaf of leavesOf(unit.key, unit.soup, plan.cuts.get(unit.key) ?? null)) {
        const points = hullOf(leaf.soup)
        if (points) made.push({ hull: { id: piece.part, key: leaf.key, points: new Float32Array(points) }, drawn: leaf.soup.vertices })
      }
    }
    piece.hulls = made
    piece.hullVersion = piece.version
    return piece.hulls
  }

  /** The pieces' triangles as the division reads them: the thin pieces, and the pieces of each solid part under the name of the part. */
  const jobOf = (thin: readonly Piece[], solids: ReadonlyMap<string, readonly Piece[]>): HullPlanJob => ({
    pieces: thin.map((piece) => pieceOfJob(nameOf(piece), piece)),
    solids: [...solids].flatMap(([part, members]) => members.map((piece) => pieceOfJob(part, piece))),
    maxHulls: (options.maxHulls ?? Infinity) - solids.size,
    level: options.hullLevel ?? 0,
  })

  /** What a model's hulls were made for: the names and vertex counts of the pieces (thin and solid), the ceiling and the level. */
  const signatureOf = (thin: readonly Piece[], solids: ReadonlyMap<string, readonly Piece[]>): string =>
    `${options.maxHulls ?? Infinity}|${options.hullLevel ?? 0}|${thin.map((piece) => `${nameOf(piece)}:${piece.soup!.vertices.length}`).join(',')}|${[...solids].map(([part, members]) => `${part}:${members.map((piece) => `${piece.key}.${piece.soup!.vertices.length}`).join('+')}`).join(',')}`

  const modelKeyOf = (): string | undefined => {
    if (options.planKey) return options.planKey
    const context = vehicle.vehicle as unknown as { readonly key?: string; readonly seedKey?: string; readonly state?: string }
    return context.key === undefined ? undefined : `${context.key}|${context.seedKey ?? context.key}|${context.state ?? ''}`
  }

  /** The division as the car holds it: the plan, and each piece's hulls. The pieces' hulls are the cars' to share, so they are made once from the result. */
  const install = (result: HullPlanResult, thin: readonly Piece[], solids: ReadonlyMap<string, readonly Piece[]>, signature: string, modelKey: string | undefined): void => {
    const owners = new Map(thin.map((piece) => [nameOf(piece), piece]))
    const made = new Map<string, SharedHull[]>()
    for (const leaf of result.leaves) {
      const name = leaf.unit.split('~')[0]!
      const owner = owners.get(name)
      if (!owner) continue
      const list = made.get(name) ?? []
      list.push({ hull: { id: owner.part, key: leaf.path ? `${leaf.unit}:${leaf.path}` : leaf.unit, points: leaf.points }, drawn: leaf.vertices })
      made.set(name, list)
    }
    plan = { cuts: new Map(result.cuts), taken: new Map(result.taken.map(([unit, numbers]) => [unit, new Set(numbers)])) }
    for (const piece of thin) {
      piece.hulls = made.get(nameOf(piece)) ?? []
      piece.hullVersion = piece.version
    }
    for (const solid of result.solids) {
      const members = solids.get(solid.key)
      if (members) hullGroups.set(solid.key, { signature: signatureOfSolid(members), hulls: solid.points.length > 0 ? [{ id: solid.key, key: solid.key, points: solid.points }] : [] })
    }
    isDivided = true
    if (modelKey && options.planCache && !isDamaged) {
      shared = { signature, plan, pieces: made, solids: new Map(hullGroups) }
      options.planCache.set(modelKey, shared)
    }
  }

  /** A car of a model whose hulls were made: its pieces get them as they are, with nothing to make. */
  const adopt = (from: SharedHulls, thin: readonly Piece[]): void => {
    plan = from.plan
    for (const piece of thin) {
      piece.hulls = from.pieces.get(nameOf(piece)) ?? []
      piece.hullVersion = piece.version
    }
    hullGroups = new Map(from.solids)
    shared = from
    isDivided = true
    options.planCache!.noteReused()
  }

  /**
   * The division is planned once per model, on the car as it is the first time all its pieces are there, and kept: later calls cut the same way, and a car of a model that was divided is given
   * the hulls. The solid parts (one hull each) count against `maxHulls`. With `options.workers` the first car of a model sends the division to a worker and this answers false until it is back
   * (the car keeps the boxes of `pieces()`); the one call after the answer installs it, so the switch is in a step of the caller's, not between two.
   */
  const divide = (thin: readonly Piece[], solids: ReadonlyMap<string, readonly Piece[]>): boolean => {
    const signature = signatureOf(thin, solids)
    const modelKey = modelKeyOf()
    const cache = options.planCache
    if (!flight) {
      const known = !isDamaged && modelKey && cache ? cache.get(modelKey) : undefined
      if (known && known.signature === signature) {
        adopt(known, thin)
        building = undefined
        return true
      }
      if (!options.workers) {
        cache?.noteDivided()
        install(planHulls(jobOf(thin, solids)), thin, solids, signature, modelKey)
        return true
      }
      const going = !isDamaged && modelKey ? cache?.flight(modelKey) : undefined
      const isGoing = going !== undefined && going.signature === signature
      if (!isGoing && !hasJobBuilt(thin, solids, signature)) return false
      const promise = isGoing ? going.promise : options.workers.run(hullPlanKind, { pieces: building!.pieces, solids: building!.solids, maxHulls: (options.maxHulls ?? Infinity) - solids.size, level: options.hullLevel ?? 0 })
      if (!isGoing) {
        cache?.noteDivided()
        if (modelKey && !isDamaged) cache?.setFlight(modelKey, { signature, promise })
      }
      building = undefined
      const mine: PlanFlight = { signature, job: () => jobOf(thin, solids), failed: false }
      flight = mine
      promise.then((result) => { mine.result = result }, () => { mine.failed = true }).finally(() => { if (modelKey && cache?.flight(modelKey)?.promise === promise) cache.clearFlight(modelKey) })
    }
    if (!flight.result && !flight.failed) return false
    const arrived = flight
    flight = undefined
    if (arrived.signature !== signature) return divide(thin, solids)
    const known = !isDamaged && modelKey && cache ? cache.get(modelKey) : undefined
    if (arrived.failed && known && known.signature === signature) adopt(known, thin)
    else install(arrived.result ?? planHulls(arrived.job()), thin, solids, signature, modelKey)
    return true
  }

  /** Makes the next pieces of the job for the worker, `JOB_NUMBERS_PER_CALL` numbers at most a call (a plain array is copied into bytes at some 5 ns a number: the first car of a model would hold the frame for as long as it has triangles); true when it is whole. */
  const hasJobBuilt = (thin: readonly Piece[], solids: ReadonlyMap<string, readonly Piece[]>, signature: string): boolean => {
    if (!building || building.signature !== signature) building = { signature, pieces: [], solids: [] }
    const solidPieces = [...solids].flatMap(([part, members]) => members.map((piece) => [part, piece] as const))
    let room = JOB_NUMBERS_PER_CALL
    while (building.pieces.length < thin.length && room > 0) {
      const piece = thin[building.pieces.length]!
      building.pieces.push(pieceOfJob(nameOf(piece), piece))
      room -= piece.soup!.vertices.length + piece.soup!.indices.length
    }
    while (building.pieces.length === thin.length && building.solids.length < solidPieces.length && room > 0) {
      const [part, piece] = solidPieces[building.solids.length]!
      building.solids.push(pieceOfJob(part, piece))
      room -= piece.soup!.vertices.length + piece.soup!.indices.length
    }
    return building.pieces.length === thin.length && building.solids.length === solidPieces.length
  }

  /** The one hull of a solid part: its pieces' triangles together. */
  const hullOfSolid = (part: string, members: readonly Piece[]): VehicleHull[] => {
    const signature = signatureOfSolid(members)
    let made = hullGroups.get(part)
    if (!made || made.signature !== signature) {
      const vertices: number[] = []
      const indices: number[] = []
      for (const piece of members) {
        const offset = vertices.length / 3
        for (const v of piece.soup!.vertices) vertices.push(v)
        for (const i of piece.soup!.indices) indices.push(i + offset)
      }
      const points = hullOf({ vertices, indices })
      made = { signature, hulls: points ? [{ id: part, key: part, points: new Float32Array(points) }] : [] }
      hullGroups.set(part, made)
    }
    return made.hulls
  }

  const hulls = (): VehicleHull[] => {
    if (!options.hulls) throw new Error('createVehicleColliders: hulls() needs options.hulls')
    make()
    hullSources = new Map()
    const out: VehicleHull[] = []
    const solids = new Map<string, Piece[]>()
    const thin: Piece[] = []
    for (const piece of shown) {
      if (!piece.soup || isWheel.get(piece.part)) continue
      if (!isSolid.get(piece.part)) {
        thin.push(piece)
        continue
      }
      const list = solids.get(piece.part)
      if (list) list.push(piece)
      else solids.set(piece.part, [piece])
    }
    if (!isDivided && !pending && !divide(thin, solids)) return out
    for (const piece of thin) {
      for (const { hull, drawn } of hullsOfPiece(piece)) {
        out.push(hull)
        hullSources.set(hull, [drawn])
      }
    }
    for (const id of hullGroups.keys()) if (!solids.has(id)) hullGroups.delete(id)
    for (const [part, members] of solids) {
      for (const hull of hullOfSolid(part, members)) {
        out.push(hull)
        hullSources.set(hull, members.map((piece) => piece.soup!.vertices))
      }
    }
    return out
  }

  const drawnPointsOf = (hull: VehicleHull): number[] => (hullSources.get(hull) ?? []).flatMap((vertices) => Array.from(vertices))

  return { pieces: make, isPending: () => pending, hulls, isHullPending: () => flight !== undefined || building !== undefined, drawnPointsOf }
}

/** The pieces of a vehicle once, all at once (`createVehicleColliders` keeps them between calls). */
export const vehicleColliders = (THREE: Three, vehicle: VehicleDestructible, frame: THREE_NS.Object3D): DrawnCollider[] => createVehicleColliders(THREE, vehicle, frame).pieces()

/** The convex hulls of a vehicle once, all at once (`createVehicleColliders` with `hulls` keeps them between calls). */
export const vehicleHulls = (THREE: Three, vehicle: VehicleDestructible, frame: THREE_NS.Object3D): VehicleHull[] => createVehicleColliders(THREE, vehicle, frame, { hulls: true }).hulls()
