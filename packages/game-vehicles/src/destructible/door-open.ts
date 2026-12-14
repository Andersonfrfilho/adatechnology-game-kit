/**
 * What a door takes off the body the first time it opens, cut so that nothing of it stays across the opening or hangs under the door: the strip along
 * the side is cut at the door's two edges, the skin keeps only the depth of a door, and the shut line drawn on the body is told apart from the door's trim.
 */
// The core package does not import three.js: these are the few parts of the host's `THREE` this file uses, by shape.
type Matrix4 = { multiplyMatrices(a: Matrix4, b: Matrix4): Matrix4 }
type Vector3 = { x: number; y: number; z: number; set(x: number, y: number, z: number): Vector3; applyMatrix4(m: Matrix4): Vector3; fromBufferAttribute(a: Attribute, i: number): Vector3 }
type Attribute = { readonly array: ArrayLike<number> & { subarray?(a: number, b: number): ArrayLike<number> }; readonly itemSize: number; readonly count: number }
type BoundsBox = { readonly min: Vector3; readonly max: Vector3 }
type BoundsSphere = { readonly center: Vector3; radius: number }
type Geometry = {
  boundingBox: BoundsBox | null
  boundingSphere: BoundsSphere | null
  readonly index: unknown
  readonly attributes: Record<string, Attribute>
  getAttribute(name: string): Attribute
  setAttribute(name: string, attribute: Attribute): unknown
  toNonIndexed(): Geometry
  clone(): Geometry
  dispose(): void
  computeBoundingBox(): void
  computeBoundingSphere(): void
  computeVertexNormals(): void
}
type Object3D = { readonly position: { copy(v: unknown): unknown }; readonly quaternion: { copy(q: unknown): unknown }; readonly scale: { copy(v: unknown): unknown }; readonly matrixWorld: Matrix4 }
type Mesh = Object3D & { geometry: Geometry; material: unknown; castShadow: boolean; receiveShadow: boolean; parent: { add(o: Mesh): unknown } | null }
type Box3 = { isEmpty(): boolean; getSize(target: Vector3): Vector3; getCenter(target: Vector3): Vector3 }
type Triangle = { a: Vector3; b: Vector3; c: Vector3; set(a: Vector3, b: Vector3, c: Vector3): Triangle; getArea(): number; getNormal(target: Vector3): Vector3 }
type Three = {
  readonly Vector3: new () => Vector3
  readonly Matrix4: new () => Matrix4
  readonly Triangle: new () => Triangle
  readonly BufferGeometry: new () => Geometry
  readonly Float32BufferAttribute: new (array: Float32Array, itemSize: number) => Attribute
  readonly Mesh: new (geometry: Geometry, material: unknown) => Mesh
  readonly Box3: new () => BoundsBox
  readonly Sphere: new () => BoundsSphere
}
import { doorShell } from './door-shell'
import type { BuiltShell } from './door-shell-build'
import type { DoorShellEdges } from './door-shell'

/** A cut of the kit's `cutMesh`: a negative distance is what it takes away. */
type CutTest = { readonly sdf: (x: number, y: number, z: number) => number }
/** What the strip cut needs of the vehicle kit. */
type StripCutKit = {
  readonly THREE: Three
  cutMesh(mesh: Mesh, tests: CutTest[], smoothDeg: number, options: Record<string, never>): unknown
}

/** A strip keeps its smooth shading where it is cut: no hard edge between the long slivers of the cut. */
const STRIP_SMOOTH_DEG = 180
/** The skin's outer surface is looked for in bands this tall: the side of a car leans in towards the roof. */
const SKIN_BAND = 0.05
/** Deep in the cut, a face turned down or along the car this much (the normal's component) is the body behind the door. */
const BODY_FACING = 0.5
/** Per triangle: the centre's height and depth across the car, and the normal's height and length components. */
const FIELDS = 4
/** A shut line is a dark groove this thin, within this of the door's edge, and at least this share of the door's height. */
const SEAM_THIN = 0.03
/** Across the car a shut line follows the side's curve over its height: its box is this deep at most, metres. */
const SEAM_DEPTH = 0.06
const SEAM_AT_EDGE = 0.04
const SEAM_TALL = 0.25
/** A triangle of less area than this, square metres, is a sliver of the cut. */
const SLIVER_AREA = 1e-10

export type StripCutParams = {
  /** The strip on the body (a mesh), cut in place: it keeps what is before and after the door. */
  readonly strip: unknown
  /** From the strip's own coordinates to the vehicle's (a `THREE.Matrix4`). */
  readonly toVehicle: unknown
  /** The door's edges along the vehicle's length. */
  readonly x0: number
  readonly x1: number
}

export type SkinSplitResult = {
  /** The triangles within a door's depth of its outer surface, or null when there are none. */
  readonly skin: unknown
  /** The rest: what the cut took from inside the body (the wheel house behind a rear door, the floor), or null. */
  readonly deep: unknown
}

export type DoorSeamParams = {
  /** The mesh's box in the vehicle's coordinates. */
  readonly box: unknown
  /** The door's zone box and side. */
  readonly zone: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
  readonly side: number
  /** Whether the mesh is drawn in the dark material of the body's grooves. */
  readonly dark: boolean
  /** The model marks it as a shut line (`userData.doorSeam`): laid on a curved side it may be deeper than `SEAM_DEPTH`, and in a darker paint instead of black. */
  readonly marked?: boolean
}

/**
 * Cuts the part of a strip over a door out of it and answers that part as a new mesh in the strip's frame. Each cut is along one plane: a strip drawn
 * with few, long triangles crosses both edges of the door in one triangle, and the corner of two planes put in one cut lands the edge at the wrong place.
 */
export function cutStripOverDoor(vehicleKit: unknown, params: StripCutParams): unknown {
  const kit = vehicleKit as StripCutKit
  const strip = params.strip as Mesh
  const toVehicle = params.toVehicle as Matrix4
  const { x0, x1 } = params
  const THREE = kit.THREE
  const at = new THREE.Vector3()
  const along = (x: number, y: number, z: number): number => at.set(x, y, z).applyMatrix4(toVehicle).x
  const piece = (tests: CutTest[]): Mesh => {
    const mesh = new THREE.Mesh(strip.geometry.clone(), strip.material)
    kit.cutMesh(mesh, tests, STRIP_SMOOTH_DEG, {})
    return mesh
  }
  // a negative distance is what a cut takes away
  const over = piece([{ sdf: (x, y, z) => along(x, y, z) - x0 }, { sdf: (x, y, z) => x1 - along(x, y, z) }])
  const after = piece([{ sdf: (x, y, z) => along(x, y, z) - x1 }])
  kit.cutMesh(strip, [{ sdf: (x: number, y: number, z: number) => x0 - along(x, y, z) }], STRIP_SMOOTH_DEG, {})
  const joined = joinTriangles(THREE, strip.geometry, after.geometry)
  strip.geometry.dispose()
  after.geometry.dispose()
  strip.geometry = joined
  return over
}

/**
 * The triangles of two geometries with the same attributes in one non-indexed geometry. The cut keeps the slivers of no area it makes at an edge as they
 * are, so they are left out here: a point of one would stay over the door.
 */
function joinTriangles(THREE: Three, first: Geometry, second: Geometry): Geometry {
  const a = first.index ? first.toNonIndexed() : first
  const b = second.index ? second.toNonIndexed() : second
  const flags = [...solidTriangles(THREE, a), ...solidTriangles(THREE, b)]
  const both = new THREE.BufferGeometry()
  for (const name of Object.keys(a.attributes)) {
    const p = a.getAttribute(name)
    const q = b.getAttribute(name)
    if (!q || q.itemSize !== p.itemSize) continue
    const array = new Float32Array(p.array.length + q.array.length)
    array.set(p.array, 0)
    array.set(q.array, p.array.length)
    both.setAttribute(name, new THREE.Float32BufferAttribute(array, p.itemSize))
  }
  if (a !== first) a.dispose()
  if (b !== second) b.dispose()
  const out = pickTriangles(THREE, both, flags, true) ?? new THREE.BufferGeometry()
  both.dispose()
  return out
}

/** Whether each triangle of a non-indexed geometry has an area. */
function solidTriangles(THREE: Three, geometry: Geometry): boolean[] {
  const pos = geometry.getAttribute('position')
  const triangle = new THREE.Triangle()
  const flags: boolean[] = []
  for (let t = 0; t * 3 + 2 < pos.count; t++) {
    triangle.a.fromBufferAttribute(pos, t * 3)
    triangle.b.fromBufferAttribute(pos, t * 3 + 1)
    triangle.c.fromBufferAttribute(pos, t * 3 + 2)
    flags.push(triangle.getArea() > SLIVER_AREA)
  }
  return flags
}

/**
 * Splits the pieces cut for a door's skin into what is the door (within `depth` of the outer surface at each height) and what the cut reached inside the
 * body. `toVehicle` gives each piece's matrix to the vehicle's coordinates; `side` is the sign of the door's side across the vehicle.
 */
export function splitDoorSkin(three: unknown, meshes: readonly unknown[], toVehicleOf: (mesh: unknown) => unknown, side: number, depth: number): SkinSplitResult[] {
  const THREE = three as Three
  const pieces = meshes as readonly Mesh[]
  const toVehicle = toVehicleOf as (mesh: Mesh) => Matrix4
  const v = new THREE.Vector3()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const triangle = new THREE.Triangle()
  const centres = pieces.map((mesh) => {
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const matrix = toVehicle(mesh)
    const pos = geometry.getAttribute('position')
    const out = new Float32Array((pos.count / 3) * FIELDS)
    for (let t = 0; t * 3 + 2 < pos.count; t++) {
      let y = 0
      let across = 0
      for (let k = 0; k < 3; k++) {
        corners[k]!.fromBufferAttribute(pos, t * 3 + k).applyMatrix4(matrix)
        y += corners[k]!.y / 3
        across += (side * corners[k]!.z) / 3
      }
      out[t * FIELDS] = y
      out[t * FIELDS + 1] = across
      triangle.set(corners[0]!, corners[1]!, corners[2]!).getNormal(v)
      out[t * FIELDS + 2] = v.y
      out[t * FIELDS + 3] = v.x
    }
    return { geometry, out }
  })
  const outer = new Map<number, number>()
  for (const { out } of centres)
    for (let t = 0; t * FIELDS < out.length; t++) {
      const band = Math.floor(out[t * FIELDS]! / SKIN_BAND)
      outer.set(band, Math.max(outer.get(band) ?? -Infinity, out[t * FIELDS + 1]!))
    }
  const surfaceAt = (y: number): number => {
    const band = Math.floor(y / SKIN_BAND)
    return Math.max(outer.get(band - 1) ?? -Infinity, outer.get(band) ?? -Infinity, outer.get(band + 1) ?? -Infinity)
  }
  return centres.map(({ geometry, out }, i) => {
    const near: boolean[] = []
        // deep inside, what faces down (the top of a wheel house) or along the car (its walls) is the body's; the door's own lip along its top, turned up or in, stays on it
    for (let t = 0; t * FIELDS < out.length; t++) {
      const f = t * FIELDS
      const body = out[f + 1]! < surfaceAt(out[f]!) - depth && (out[f + 2]! < -BODY_FACING || Math.abs(out[f + 3]!) > BODY_FACING)
      near.push(!body)
    }
    const result = { skin: pickTriangles(THREE, geometry, near, true), deep: pickTriangles(THREE, geometry, near, false) }
    if (geometry !== pieces[i]!.geometry) geometry.dispose()
    return result
  })
}

export type DeepSkinParams = {
  /** From world coordinates to the vehicle's. */
  readonly toVehicle: unknown
  readonly side: number
  readonly depth: number
}

/** Splits each piece cut for a door (see `splitDoorSkin`): the piece keeps the door's skin, and what lay deeper goes back to the body, where it was, as a mesh of its own. */
export function leaveDeepSkinOnBody(three: unknown, meshes: readonly unknown[], params: DeepSkinParams): void {
  const THREE = three as Three
  const pieces = meshes as readonly Mesh[]
  const toVehicle = params.toVehicle as Matrix4
  const { side, depth } = params
  const split = splitDoorSkin(THREE, pieces, (mesh) => new THREE.Matrix4().multiplyMatrices(toVehicle, (mesh as Mesh).matrixWorld), side, depth)
  split.forEach(({ skin, deep }, i) => {
    const piece = pieces[i]!
    if (!deep || !skin || !piece.parent) return
    const body = new THREE.Mesh(deep as Geometry, piece.material)
    body.position.copy(piece.position)
    body.quaternion.copy(piece.quaternion)
    body.scale.copy(piece.scale)
    body.castShadow = piece.castShadow
    body.receiveShadow = piece.receiveShadow
    piece.parent.add(body)
    piece.geometry.dispose()
    piece.geometry = skin as Geometry
  })
}

/** The triangles of a non-indexed geometry whose flag is `wanted`, with every attribute, or null when there are none. */
export function pickTriangles(three: unknown, geometry: unknown, flags: readonly boolean[], wanted: boolean): Geometry | null {
  const THREE = three as Three
  const from = geometry as Geometry
  const count = flags.filter((flag) => flag === wanted).length
  if (!count) return null
  const out = new THREE.BufferGeometry()
  for (const name of Object.keys(from.attributes)) {
    const attribute = from.getAttribute(name)
    const size = attribute.itemSize
    const source = attribute.array as Float32Array
    const array = new Float32Array(count * 3 * size)
    let w = 0
    flags.forEach((flag, t) => {
      if (flag !== wanted) return
      array.set(source.subarray(t * 3 * size, (t + 1) * 3 * size), w)
      w += 3 * size
    })
    out.setAttribute(name, new THREE.Float32BufferAttribute(array, size))
  }
  out.computeBoundingBox()
  out.computeBoundingSphere()
  return out
}

/** The shut line the body draws at a door's edge: the gap of a closed door, gone while the door stands open, never a rod swinging with it. */
export function isDoorSeam(three: unknown, params: DoorSeamParams): boolean {
  const THREE = three as Three
  const box = params.box as Box3
  const { zone, side, dark, marked } = params
  // a marked shut line is in the paint, darker, not the black of a groove
  if ((!dark && !marked) || box.isEmpty()) return false
  const size = box.getSize(new THREE.Vector3())
  const centre = box.getCenter(new THREE.Vector3())
  if (Math.sign(centre.z) !== Math.sign(side) || size.x > SEAM_THIN || (!marked && size.z > SEAM_DEPTH) || size.y < (zone.y1 - zone.y0) * SEAM_TALL) return false
  if (centre.y < zone.y0 || centre.y > zone.y1) return false
  return Math.abs(centre.x - zone.x0) < SEAM_AT_EDGE || Math.abs(centre.x - zone.x1) < SEAM_AT_EDGE
}

export type DoorShellMeshParams = {
  /** From world coordinates to the vehicle's (a `THREE.Matrix4`): the shell is built in the vehicle's frame. */
  readonly toVehicle: unknown
  readonly side: number
  /** Material of the fold round the edge (the body's paint) and of the inner panel (the door card). */
  readonly paint: unknown
  readonly liner: unknown
  /** Outward direction of the skin when it is not across the car (a tailgate faces backwards). */
  readonly outward?: readonly [number, number, number]
  /** A flat inner panel at this distance along the outward direction (`doorShell`'s `flat`). */
  readonly flat?: number
  /** The skin's corners in the vehicle's frame and their welded edges, worked out before the door came off (`door-skin-kind.ts`): `meshes` is not read again. */
  readonly shell?: { readonly positions: ArrayLike<number>; readonly edges: DoorShellEdges; readonly built?: BuiltShell | null }
}

/**
 * The fold and the inner panel that close the skin a door took off the body into a door with depth (`door-shell.ts`): meshes in the vehicle's
 * coordinates, for the caller to add to the vehicle and hang on the hinge with the skin. None when the skin has no triangles.
 */
export function closeDoorSkin(three: unknown, meshes: readonly unknown[], params: DoorShellMeshParams): unknown[] {
  const THREE = three as Three
  const toVehicle = params.toVehicle as Matrix4
  // the weld the workers worked out (which corners are one, which edges are free) is read on the corners as the pieces stand now, so a skin moved a hair since
  // the job gives the numbers of the frame's own cut
  const cached = params.shell
  const live = !cached || cached.edges.first ? skinCorners(THREE, meshes as readonly Mesh[], toVehicle) : null
  let positions: ArrayLike<number>
  let edges: DoorShellEdges | undefined
  if (cached && live && cached.edges.first && live.length === cached.positions.length) {
    const first = cached.edges.first
    const points = new Float64Array(first.length * 3)
    for (let id = 0; id < first.length; id++) for (let k = 0; k < 3; k++) points[id * 3 + k] = live[first[id]! * 3 + k]!
    positions = live
    edges = { points, free: cached.edges.free, first }
  } else if (cached && !cached.edges.first) {
    positions = cached.positions
    edges = cached.edges
  } else positions = live!
  if (!positions.length) return []
  // the shell the workers closed, when it is the shell these corners, this outward direction and this inner panel give: the same corners to the last bit, so the same geometry
  const built = cached?.built
  if (built && live && sameShell(built, params, live, cached!.positions)) return hangBuilt(THREE, built, params)
  const shellParams = { positions, side: params.side, ...(params.outward ? { outward: params.outward } : {}), ...(params.flat !== undefined ? { flat: params.flat } : {}) }
  const shell = edges ? doorShell(shellParams, edges) : doorShell(shellParams)
  const out: Mesh[] = []
  for (const [array, material] of [
    [shell.flange, params.paint],
    [shell.inner, params.liner],
  ] as const) {
    if (!array.length) continue
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(array, 3))
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    out.push(new THREE.Mesh(geometry, material))
  }
  return out
}

/** Whether the shell made ahead is the one `params` would close from the corners as they stand (`live`): made for the same outward direction and inner panel, from the same numbers. */
function sameShell(built: BuiltShell, params: DoorShellMeshParams, live: ArrayLike<number>, made: ArrayLike<number>): boolean {
  if (live.length !== made.length || built.side !== params.side || built.flat !== (params.flat ?? null)) return false
  const outward = params.outward ?? null
  if (!outward !== !built.outward || (outward && built.outward && outward.some((v, k) => v !== built.outward![k]))) return false
  for (let i = 0; i < live.length; i++) if (live[i] !== made[i]) return false
  return true
}

/** The meshes of a shell made ahead: its arrays (copied: the answer keeps its own) in a geometry with the normals and bounds it came with. */
function hangBuilt(THREE: Three, built: BuiltShell, params: DoorShellMeshParams): Mesh[] {
  return built.meshes.map((data) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3))
    const b = data.bounds
    const box = new THREE.Box3()
    box.min.set(b[0]!, b[1]!, b[2]!)
    box.max.set(b[3]!, b[4]!, b[5]!)
    const sphere = new THREE.Sphere()
    sphere.center.set(b[6]!, b[7]!, b[8]!)
    sphere.radius = b[9]!
    geometry.boundingBox = box
    geometry.boundingSphere = sphere
    return new THREE.Mesh(geometry, data.inner ? params.liner : params.paint)
  })
}

/** The corners of the skin's meshes in the vehicle's frame, three numbers each (a mesh with an index in the order of its index: as `toNonIndexed` gives them). */
function skinCorners(THREE: Three, meshes: readonly Mesh[], toVehicle: Matrix4): Float64Array {
  let total = 0
  for (const mesh of meshes) total += (mesh.geometry.index ? (mesh.geometry.index as Attribute).count : mesh.geometry.getAttribute('position').count) * 3
  const positions = new Float64Array(total)
  const at = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  let w = 0
  for (const mesh of meshes) {
    const geometry = mesh.geometry
    const index = geometry.index as Attribute | null
    matrix.multiplyMatrices(toVehicle, mesh.matrixWorld)
    const position = geometry.getAttribute('position')
    const count = index ? index.count : position.count
    for (let i = 0; i < count; i++) {
      at.fromBufferAttribute(position, index ? index.array[i]! : i).applyMatrix4(matrix)
      positions[w++] = at.x
      positions[w++] = at.y
      positions[w++] = at.z
    }
  }
  return positions
}

/** A door's skin reaches down to where the side is still within this of its outermost, metres: below, the side turns in under the car (the rocker). */
const DOOR_FACE_TUCK = 0.04
/** That is measured over the middle of the door, this far in from its edges (metres), clear of the wheel arch. */
const DOOR_FACE_INSET = 0.12
/** The cut is this far over the lowest row of the face, metres: a cut along a row of vertices leaves slivers the fold cannot close. */
const DOOR_FACE_OVER_ROW = 0.004

export type SideFaceParams = {
  /** The body's skin meshes (`c.deform`). */
  readonly meshes: readonly unknown[]
  /** From world coordinates to the vehicle's (a `THREE.Matrix4`). */
  readonly toVehicle: unknown
  /** The door's zone box, in the vehicle's frame. */
  readonly box: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
  readonly side: number
}

/**
 * The height where the body's side under a door stops being a face and turns in under the car: the lowest point of the skin, over the middle of
 * the door, that stands within `DOOR_FACE_TUCK` of the side's outermost, a few millimetres over it. -Infinity when the skin has none there.
 */
export function sideFaceBottom(three: unknown, params: SideFaceParams): number {
  const THREE = three as Three
  const { box: B, side } = params
  const x0 = B.x0 + DOOR_FACE_INSET, x1 = B.x1 - DOOR_FACE_INSET
  const m = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const points: number[] = []
  let out = -Infinity
  for (const mesh of params.meshes as Mesh[]) {
    const pos = mesh.geometry?.attributes?.position
    if (!pos) continue
    m.multiplyMatrices(params.toVehicle as Matrix4, mesh.matrixWorld)
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m)
      if (p.x < x0 || p.x > x1 || p.y < B.y0 || p.y > B.y1 || side * p.z <= 0) continue
      points.push(p.y, side * p.z)
      if (side * p.z > out) out = side * p.z
    }
  }
  let bottom = Infinity
  for (let i = 0; i < points.length; i += 2) if (points[i + 1]! >= out - DOOR_FACE_TUCK && points[i]! < bottom) bottom = points[i]!
  return Number.isFinite(bottom) ? bottom + DOOR_FACE_OVER_ROW : -Infinity
}
