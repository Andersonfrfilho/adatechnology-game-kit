/**
 * The doors' skins of a car cut ahead of time (`door-skin-kind.ts`), kept until a door first swings or is torn off. The car hands its meshes to the
 * worker coordinator when it appears, and again once its body stood still after a change (a dent, a panel cut off). A door takes its skin from here
 * only when the cut would give the same bytes on the body as it stands: the meshes it cuts are the job's, in the same frames, the triangles it
 * reaches are the job's bit for bit, nothing changed since reaches into its rectangle and its bottom is measured where the job measured it. Otherwise
 * it is cut in the frame as before and the miss is counted (`stats`).
 */
import type { WorkerCoordinator } from '@adatechnology/game-contracts'
import type { BufferGeometry, Matrix4, Mesh } from '../three-types'
import type { BuildContext, KitShared, Three } from '../types'
import type { DamageZone } from '../api'
import type { ZoneBox } from '../zone-core'
import { storeTriIndex } from '../tri-index'
import { doorReaches, doorSkinKind, sideFaceBottomOf, triangleHash } from './door-skin-kind'
import type { DoorSkinDoor, DoorSkinJob, DoorSkinLid, DoorSkinMesh, DoorSkinPart, DoorSkinResult } from './door-skin-kind'
import { pickTriangles } from './door-open'
import type { DoorShellEdges } from './door-shell'
import type { BuiltShell } from './door-shell-build'

/** The body must stand still this many frames after a change before the job is made again: a crash dents over many frames. */
const QUIET_FRAMES = 30
/** After a door or lid was cut off, the body is done changing once its cut is mended: the job is made again after this many still frames, so the
 *  next door torn (a second blast, the door beside it) finds its skin cut over what the first left on the body. */
const QUIET_AFTER_CUT = 2
/** A mesh's frame may differ from the job's by this much, per matrix element, before its door is cut in the frame (the car drove: the same frame, other rounding). */
export const FRAME_TOLERANCE = 1e-6
/** The attributes the cut keeps, in its order (`cutGeometry`). */
const CUT_ATTRIBUTES = ['position', 'color', 'uv'] as const

/** What a lid is cut by instead of a rectangle: the region as numbers for the job, its distance and its box for the car (`cutPanel`'s `region`). */
export type DoorSkinLidSpec = DoorSkinLid & { readonly bounds: ZoneBox; sdf(x: number, y: number, z: number): number }

/**
 * One door (or lid) the car may take a skin for: its id, zone and the rectangle the cut takes before the side's face is measured (`takeSkin`); a lid has a
 * region (`lid`) and no rectangle.
 */
export type DoorSkinSpec = { readonly id: string; readonly zone: DamageZone; readonly rect: readonly [number, number, number, number]; readonly lid?: DoorSkinLidSpec }

/** What the cache gives `takeSkin` for a door: its pieces (the skin hung on the vehicle), the body meshes it cut, and its shell's corners and edges. */
export type CachedDoorSkin = {
  readonly pieces: Mesh[]
  readonly dirty: Set<Mesh>
  readonly shell: { readonly panels: readonly boolean[]; readonly positions: ArrayLike<number>; readonly edges: DoorShellEdges; readonly built: BuiltShell | null }
}

export type DoorSkinCacheStats = {
  /** Jobs handed to the coordinator, and whether an answer is held. */
  readonly submitted: number
  readonly ready: boolean
  /** Doors that took their skin from the cache, and doors cut in the frame, by why. */
  readonly cached: number
  readonly fallback: number
  readonly reasons: Readonly<Record<string, number>>
  /** Bytes the cache holds: the answer, and the arrays of the meshes it read that the car no longer draws. */
  readonly bytes: number
}

/** What the cache needs of the car's visuals. */
export type DoorSkinHost = {
  readonly THREE: Three
  readonly c: BuildContext
  readonly I: KitShared
  /** How deep a door's skin reaches, and the size of a panel the shell closes (`DOOR_SKIN_DEPTH`, `DOOR_SHELL_PANEL`). */
  readonly depth: number
  readonly panel: number
  /** Where the door card's plane is for a door, as `takeSkin` will find it (the job closes the door's shell on it); undefined for a door with no card. Left out, the shell is made on this thread when the door has a card. */
  cardPlane?(zone: DamageZone): number | undefined
  /** The doors whose skin is still on the body. */
  doors(): DoorSkinSpec[]
}

/** A mesh as the job read it: its geometry, the arrays of the attributes the cut keeps and its index (the same arrays, not copies). */
export type Source = { geometry: BufferGeometry; versions: number[]; arrays: Float32Array[]; sizes: number[]; index: ArrayLike<number> | null; triangles: number }
type Snapshot = { generation: number; result: DoorSkinResult; meshes: Mesh[]; sources: Source[]; rels: Float64Array[]; doors: DoorSkinDoor[]; deform: Mesh[] }
export type Target = { o: Mesh; whole: boolean }

/** The versions of the attributes the cut reads: a dent or a burn changes one. */
export function versionsOf(geometry: BufferGeometry): number[] {
  return CUT_ATTRIBUTES.map((name) => (geometry.attributes[name] as { version?: number } | undefined)?.version ?? -1)
}

export function unchanged(geometry: BufferGeometry, src: Source): boolean {
  if (geometry !== src.geometry) return false
  const versions = versionsOf(geometry)
  return versions.every((v, i) => v === src.versions[i])
}

function bytesOf(arrays: readonly ArrayLike<number>[]): number {
  let n = 0
  for (const a of arrays) n += (a as unknown as { byteLength?: number }).byteLength ?? 0
  return n
}

/** Whether this runtime shares memory with its workers (cross-origin isolated): a copy made in it reaches a worker without being copied again by the message. */
const SHARES_MEMORY = typeof SharedArrayBuffer === 'function'

/** A private copy of `a` that a worker reads in place (`SHARES_MEMORY`), or an ordinary one. The kernels only read their input, and what they answer never aliases it. */
export function copyForWorker(a: ArrayLike<number>, Kind: typeof Float32Array): Float32Array
export function copyForWorker(a: ArrayLike<number>, Kind: typeof Uint32Array): Uint32Array
export function copyForWorker(a: ArrayLike<number>, Kind: typeof Float32Array | typeof Uint32Array): Float32Array | Uint32Array {
  const out = SHARES_MEMORY ? new Kind(new SharedArrayBuffer(a.length * Kind.BYTES_PER_ELEMENT) as unknown as ArrayBuffer) : new Kind(a.length)
  out.set(a)
  return out
}

/**
 * The copies of a geometry's arrays the jobs of the car read (`sourceOf` with `copy`), made once for as long as the geometry's attributes, their versions and its index are
 * the same: the door-skin job copies the whole body when the car appears, and the door-tear job of a blast reads the same bytes (a dent or a cut bumps a version, a cut makes a new
 * geometry). Keyed by the geometry, so the copies go with it.
 */
const snapshots = new WeakMap<BufferGeometry, { key: readonly unknown[]; source: Source }>()
const positionSnapshots = new WeakMap<BufferGeometry, { key: readonly unknown[]; array: Float32Array }>()

function snapshotKey(geometry: BufferGeometry, names: readonly string[]): unknown[] {
  const key: unknown[] = []
  for (const name of names) {
    const a = geometry.attributes[name] as unknown as { array: unknown; version?: number } | undefined
    key.push(a?.array, a?.version)
  }
  const index = geometry.index as unknown as { array: unknown; version?: number } | null
  key.push(index?.array, index?.version)
  return key
}

const sameKey = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((x, i) => x === b[i])

/** A copy of the positions of a geometry (the body's skin the cut reads by its corners), from the whole copy when the car has one, else of the positions alone. */
export function positionSnapshotOf(geometry: BufferGeometry): Float32Array {
  const whole = snapshots.get(geometry)
  if (whole && sameKey(whole.key, snapshotKey(geometry, CUT_ATTRIBUTES))) return whole.source.arrays[0]!
  const key = snapshotKey(geometry, ['position'])
  const held = positionSnapshots.get(geometry)
  if (held && sameKey(held.key, key)) return held.array
  const array = copyForWorker(geometry.attributes.position!.array as Float32Array, Float32Array)
  positionSnapshots.set(geometry, { key, array })
  return array
}

/**
 * A geometry's arrays of the attributes the cut keeps, or null when the cut could not read one (interleaved, a position not in 3); with `copy`, copies
 * of them (a dent writes the mesh's arrays where they are: the job's source must stay as the job read it), the copy of an unchanged geometry the one made before.
 */
export function sourceOf(geometry: BufferGeometry, copy = false): Source | null {
  const names = CUT_ATTRIBUTES.filter((name) => !!geometry.attributes[name])
  const held = copy ? snapshots.get(geometry) : undefined
  const key = copy ? snapshotKey(geometry, CUT_ATTRIBUTES) : null
  if (held && key && sameKey(held.key, key)) return held.source
  const arrays: Float32Array[] = []
  for (const name of names) {
    const a = geometry.attributes[name] as unknown as { isInterleavedBufferAttribute?: boolean; itemSize: number; array: ArrayLike<number> }
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || (name === 'position' && a.itemSize !== 3)) return null
    arrays.push(copy ? copyForWorker(a.array, Float32Array) : a.array)
  }
  if (names[0] !== 'position') return null
  const index = geometry.index ? (copy ? copyForWorker(geometry.index.array as ArrayLike<number>, Uint32Array) : (geometry.index.array as ArrayLike<number>)) : null
  const triangles = ((index ? index.length : arrays[0]!.length / 3) / 3) | 0
  const source = { geometry, versions: versionsOf(geometry), arrays, sizes: names.map((name) => geometry.attributes[name]!.itemSize), index, triangles }
  if (key) snapshots.set(geometry, { key, source })
  return source
}

/** Whether triangle `j` of `a` and triangle `k` of `b` are the same bits in every attribute. */
function sameTriangle(a: Source, j: number, b: Source, k: number): boolean {
  for (let n = 0; n < a.arrays.length; n++) {
    const size = a.sizes[n]!
    const A = a.arrays[n]!
    const B = b.arrays[n]!
    for (let c = 0; c < 3; c++) {
      const va = a.index ? a.index[j * 3 + c]! : j * 3 + c
      const vb = b.index ? b.index[k * 3 + c]! : k * 3 + c
      for (let q = 0; q < size; q++) if (!Object.is(A[va * size + q]!, B[vb * size + q]!)) return false
    }
  }
  return true
}

/** The corners of triangle `k` of a mesh, 9 numbers, into `out`. */
function cornersOf(m: Source, k: number, out: Float64Array): Float64Array {
  const P = m.arrays[0]!
  for (let c = 0; c < 3; c++) {
    const v = m.index ? m.index[k * 3 + c]! : k * 3 + c
    out[c * 3] = P[v * 3]!
    out[c * 3 + 1] = P[v * 3 + 1]!
    out[c * 3 + 2] = P[v * 3 + 2]!
  }
  return out
}

/**
 * The meshes a door or lid cuts now, as `cutPanel` finds them: what the zone reaches (a lid's region has a box of its own) that is a sheet of the body and has
 * triangles, and for a lid the meshes that go whole only when the middle of the mesh is inside the region.
 */
export function doorTargets(host: DoorSkinHost, spec: DoorSkinSpec, inv: Matrix4): Target[] {
  const { THREE, c, I } = host
  const z = spec.zone
  const lid = spec.lid
  const found = (I.panelTargets(c, z, lid ? { ...z, box: lid.bounds } : z, inv) as Target[]).filter((t) => t.o.geometry.attributes.position!.count > 0)
  if (!lid) return found
  const centre = new THREE.Vector3()
  return found.filter((t) => {
    if (!t.whole) return true
    I.localBox(c, t.o, inv).getCenter(centre)
    return lid.sdf(centre.x, centre.y, centre.z) < 0
  })
}

/** One door as the job reads it: its zone's box, the rectangle (or the lid's region) and the meshes it cuts, by their index in the job. */
export function doorJobOf(host: DoorSkinHost, spec: DoorSkinSpec, targets: readonly { readonly mesh: number; readonly whole: boolean }[]): DoorSkinDoor {
  const z = spec.zone
  const B = z.box
  const lid = spec.lid ? { shape: spec.lid.shape, outward: spec.lid.outward, facing: spec.lid.facing } : undefined
  const flat = spec.lid ? undefined : host.cardPlane?.(z)
  return { id: spec.id, box: [B.x0, B.y0, B.z0, B.x1, B.y1, B.z1], axis: host.I.axisOf(z.dir) as number, rect: [...spec.rect], side: z.side, depth: host.depth, panel: host.panel, targets, ...(lid ? { lid } : {}), ...(!lid && flat !== undefined ? { flat } : {}) }
}

/** What `hangPieces` reads of a cut: the arrays of the piece cut out. */
export type CutPiece = { readonly names: readonly string[]; readonly sizes: readonly number[]; readonly piece: readonly Float32Array[] }

/**
 * The pieces a door's cut gives, hung on the vehicle where their mesh is (a part that goes whole is its mesh), then what lay deeper going back to the body as a mesh of its
 * own (`leaveDeepSkinOnBody`): the piece keeps the door's skin. The hinge closed, `inv` the vehicle's inverse.
 */
export function hangPieces(host: DoorSkinHost, parts: readonly DoorSkinPart[], cuts: readonly CutPiece[], meshes: readonly Mesh[], inv: Matrix4): Mesh[] {
  const { THREE, c } = host
  const rel = new THREE.Matrix4()
  const pieces: Mesh[] = parts.map((part) => {
    const mesh = meshes[part.mesh]!
    if (part.cut < 0) return mesh
    const cut = cuts[part.cut]!
    const g = new THREE.BufferGeometry()
    cut.names.forEach((name, a) => g.setAttribute(name, new THREE.BufferAttribute(cut.piece[a]!.slice(), cut.sizes[a]!)))
    g.setAttribute('normal', new THREE.BufferAttribute(cut.piece[cut.names.length]!.slice(), 3))
    g.userData.crease = true
    const pm = new THREE.Mesh(g, mesh.material)
    pm.castShadow = true
    pm.receiveShadow = true
    rel.multiplyMatrices(inv, mesh.matrixWorld).decompose(pm.position, pm.quaternion, pm.scale)
    c.vehicle.add(pm)
    pm.updateMatrixWorld(true)
    return pm
  })
  parts.forEach((part, i) => {
    const piece = pieces[i]!
    const flags = Array.from(part.skin, (f) => f === 1)
    if (!flags.includes(true) || !flags.includes(false) || !piece.parent) return
    const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry
    const skin = pickTriangles(THREE, geometry, flags, true) as BufferGeometry
    const deep = pickTriangles(THREE, geometry, flags, false) as BufferGeometry
    if (geometry !== piece.geometry) geometry.dispose()
    const body = new THREE.Mesh(deep, piece.material)
    body.position.copy(piece.position)
    body.quaternion.copy(piece.quaternion)
    body.scale.copy(piece.scale)
    body.castShadow = piece.castShadow
    body.receiveShadow = piece.receiveShadow
    piece.parent.add(body)
    piece.geometry.dispose()
    piece.geometry = skin
  })
  return pieces
}

export class DoorSkinCache {
  private generation = 0
  private submittedCount = 0
  private snap: Snapshot | null = null
  /** What the meshes of the last job were at the last frame: a change starts the count of quiet frames, after which the job is made again. */
  private seen = new Map<Mesh, { geometry: BufferGeometry; versions: number[] }>()
  private quiet = -1
  /** a door or lid was cut off since the last job: the body is made again after `QUIET_AFTER_CUT` still frames instead of `QUIET_FRAMES` */
  private cut = false
  private disposed = false
  private cached = 0
  private fallback = 0
  private readonly reasons: Record<string, number> = {}

  constructor(
    private readonly host: DoorSkinHost,
    private readonly workers: WorkerCoordinator,
  ) {
    this.submit()
  }

  stats(): DoorSkinCacheStats {
    let bytes = 0
    const snap = this.snap
    if (snap) {
      for (const l of snap.result.lookup) bytes += bytesOf([l.hashes, l.order])
      for (const d of snap.result.doors) {
        bytes += bytesOf([d.shellPositions, d.shellPoints, d.shellFree, d.shellFirst, ...d.parts.map((p) => p.skin)])
        for (const cut of d.cuts) bytes += bytesOf([cut.touched, cut.keptStart, ...cut.kept, ...cut.piece])
      }
      for (const src of snap.sources) bytes += bytesOf([...src.arrays, ...(src.index ? [src.index] : [])])
    }
    return { submitted: this.submittedCount, ready: snap !== null, cached: this.cached, fallback: this.fallback, reasons: { ...this.reasons }, bytes }
  }

  /** Drops the answer and every array it keeps; a job still out is thrown away when it comes back. */
  dispose(): void {
    this.disposed = true
    this.generation++
    this.snap = null
    this.seen.clear()
  }

  /** Once a frame: after a change on a mesh the last job read, the job is made again once the body stood still `QUIET_FRAMES`. */
  watch(): void {
    if (this.disposed) return
    let changed = false
    this.seen.forEach((was, mesh) => {
      const versions = versionsOf(mesh.geometry)
      if (was.geometry === mesh.geometry && was.versions.every((v, i) => v === versions[i])) return
      this.seen.set(mesh, { geometry: mesh.geometry, versions })
      changed = true
    })
    if (changed) this.quiet = 0
    else if (this.quiet >= 0 && ++this.quiet >= (this.cut ? QUIET_AFTER_CUT : QUIET_FRAMES)) this.submit()
  }

  private targetsOf(spec: DoorSkinSpec, inv: Matrix4): Target[] {
    return doorTargets(this.host, spec, inv)
  }

  private miss(reason: string): null {
    this.fallback++
    this.reasons[reason] = (this.reasons[reason] ?? 0) + 1
    return null
  }

  private submit(): void {
    this.quiet = -1
    this.cut = false
    // with no worker the job would run on this thread in one piece: the doors are cut in the frame instead
    if (this.disposed || this.workers.stats().workers === 0) return
    const { THREE, c, I } = this.host
    c.root.updateMatrixWorld(true)
    const inv = I.worldInverseOf(c) as Matrix4
    const specs = this.host.doors()
    if (!specs.length) return
    const index = new Map<Mesh, number>()
    const meshes: Mesh[] = []
    const add = (mesh: Mesh): number => {
      let i = index.get(mesh)
      if (i === undefined) {
        i = meshes.length
        index.set(mesh, i)
        meshes.push(mesh)
      }
      return i
    }
    const doors: DoorSkinDoor[] = specs.map((spec) => {
      const targets = this.targetsOf(spec, inv).map((t) => ({ mesh: add(t.o), whole: t.whole }))
      return doorJobOf(this.host, spec, targets)
    })
    const deform = ((c.deform ?? []) as Mesh[]).filter((m) => m.geometry?.attributes.position)
    const deformIds = deform.map(add)
    const sources: Source[] = []
    for (const mesh of meshes) {
      const src = sourceOf(mesh.geometry, true)
      if (!src) {
        this.reasons.unsupported = (this.reasons.unsupported ?? 0) + 1
        return
      }
      sources.push(src)
    }
    const vehicleWorld = c.vehicle.matrixWorld
    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    const rels: Float64Array[] = []
    const jobMeshes: DoorSkinMesh[] = meshes.map((mesh, i) => {
      const g = mesh.geometry
      const src = sources[i]!
      const rel = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld)
      rels.push(Float64Array.from(rel.elements))
      // a piece cut out is hung on the vehicle where the mesh is (`cutPanel`): its frame goes through the decomposition of `rel`
      rel.decompose(pos, quat, scale)
      const piece = new THREE.Matrix4().multiplyMatrices(inv, new THREE.Matrix4().multiplyMatrices(vehicleWorld, new THREE.Matrix4().compose(pos, quat, scale)))
      if (!g.boundingBox) g.computeBoundingBox()
      const bb = g.boundingBox!
      return {
        names: CUT_ATTRIBUTES.filter((name) => !!g.attributes[name]),
        sizes: src.sizes,
        // the source's copies: the coordinator copies them to the worker, and the kernel only reads them
        arrays: src.arrays,
        index: src.index instanceof Uint32Array ? src.index : src.index ? Uint32Array.from(src.index) : null,
        rel: Float64Array.from(rel.elements),
        piece: Float64Array.from(piece.elements),
        box: Float64Array.of(bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z),
      }
    })
    this.seen = new Map(meshes.map((m, i) => [m, { geometry: sources[i]!.geometry, versions: sources[i]!.versions }]))
    const generation = ++this.generation
    this.submittedCount++
    const job: DoorSkinJob = { meshes: jobMeshes, deform: deformIds, doors }
    this.workers
      .run(doorSkinKind, job)
      .then((result) => {
        if (this.disposed || (this.snap && this.snap.generation > generation)) return
        this.snap = { generation, result, meshes, sources, rels, doors, deform }
      })
      .catch(() => {
        this.reasons['job-failed'] = (this.reasons['job-failed'] ?? 0) + 1
      })
  }

  /**
   * The skin of a door from the cache, hung on the vehicle as `cutPanel` and `leaveDeepSkinOnBody` would leave it on the body as it stands, or null
   * (the door is cut in the frame, and the miss counted).
   */
  take(id: string, inv: Matrix4): CachedDoorSkin | null {
    this.cut = true
    const snap = this.snap
    if (!snap) return this.miss('not-ready')
    const at = snap.doors.findIndex((d) => d.id === id)
    const spec = snap.doors[at]
    const door = snap.result.doors[at]
    if (!spec || !door || door.id !== id) return this.miss('no-door')
    const { THREE, c, I } = this.host
    const own = this.host.doors().find((d) => d.id === id)
    const z = own?.zone
    if (!own || !z) return this.miss('no-door')
    // the meshes the door cuts now are the job's, whole or cut as the job had them, in the job's frames
    const live = this.targetsOf(own, inv)
    if (live.length !== spec.targets.length || live.some((t, i) => t.o !== snap.meshes[spec.targets[i]!.mesh] || t.whole !== spec.targets[i]!.whole)) return this.miss('targets')
    const rel = new THREE.Matrix4()
    for (const t of spec.targets) {
      const mesh = snap.meshes[t.mesh]!
      rel.multiplyMatrices(inv, mesh.matrixWorld)
      const was = snap.rels[t.mesh]!
      if (rel.elements.some((e, k) => Math.abs(e - was[k]!) > FRAME_TOLERANCE)) return this.miss('moved')
      if (t.whole && !unchanged(mesh.geometry, snap.sources[t.mesh]!)) return this.miss('changed')
    }
    // the bottom of the side's face under the door, measured on the body's skin as it stands, where the job measured it
    const deform = ((c.deform ?? []) as Mesh[]).filter((m) => m.geometry?.attributes.position)
    const skinChanged = !spec.lid && (deform.length !== snap.deform.length || deform.some((m, i) => m !== snap.deform[i] || !unchanged(m.geometry, snap.sources[snap.meshes.indexOf(m)]!)))
    if (skinChanged) {
      const faces = deform.map((m) => {
        const P = m.geometry.attributes.position!.array as ArrayLike<number>
        return { positions: P, count: P.length / 3, matrix: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld).elements }
      })
      if (Math.max(spec.rect[2]!, sideFaceBottomOf(faces, z.box, z.side)) !== door.bottom) return this.miss('bottom')
    }
    // each mesh cut, as it stands, against its source: the triangles the door reaches unchanged, and nothing changed since reaching into the door
    const rect = [spec.rect[0]!, spec.rect[1]!, door.bottom, spec.rect[3]!]
    const plans: { mesh: number; ops: Int32Array; now: Source; total: number }[] = []
    for (const t of spec.targets) {
      if (t.whole) continue
      const mesh = snap.meshes[t.mesh]!
      const src = snap.sources[t.mesh]!
      const cut = door.cuts.find((x) => x.mesh === t.mesh)
      const same = unchanged(mesh.geometry, src)
      const now = same ? src : sourceOf(mesh.geometry)
      if (!now || now.arrays.length !== src.arrays.length || now.sizes.some((s, k) => s !== src.sizes[k])) return this.miss('changed')
      const lookup = snap.result.lookup.find((l) => l.mesh === t.mesh)
      if (!lookup) return this.miss('changed')
      const plan = this.plan(src, now, lookup, cut ?? null, same, doorReaches(spec, rect, snap.rels[t.mesh]!))
      if (!plan) return this.miss('changed')
      if (cut) plans.push({ mesh: t.mesh, ops: plan.ops, now, total: plan.total })
    }
    // the body: each mesh cut is what it is now with the triangles the door reaches replaced by what the door leaves of them
    const dirty = new Set<Mesh>()
    for (const p of plans) {
      const cut = door.cuts.find((x) => x.mesh === p.mesh)!
      const mesh = snap.meshes[p.mesh]!
      const geometry = this.assemble(p.now, p.ops, p.total, cut.kept, cut.keptStart)
      mesh.geometry.dispose()
      mesh.geometry = geometry
      if (geometry.attributes.position!.count) {
        I.refreshBounds(geometry)
        dirty.add(mesh)
      } else {
        // an empty mesh breaks every later raycast over the vehicle
        geometry.dispose()
        mesh.parent?.remove(mesh)
        if (c.deform?.includes(mesh)) c.deform.splice(c.deform.indexOf(mesh), 1)
      }
    }
    // the pieces cut out, hung on the vehicle where their mesh is, then what lay deeper going back to the body (`leaveDeepSkinOnBody`)
    const pieces = hangPieces(this.host, door.parts, door.cuts, snap.meshes, inv)
    this.cached++
    return { pieces, dirty, shell: { panels: door.parts.map((p) => p.panel), positions: door.shellPositions, edges: { points: door.shellPoints, free: door.shellFree, first: door.shellFirst }, built: door.shell } }
  }

  /**
   * Walks a mesh as it stands (`now`) against its source in triangle order (a cut keeps the triangles it does not reach, in order, and puts what it
   * leaves of one where it was): the ops of the body the door's cut gives, `k` for triangle `k` of `now` and `-1 - i` for what the cut leaves of
   * `touched[i]`, or null when a triangle the door reaches changed or a changed one reaches into the door.
   */
  private plan(src: Source, now: Source, lookup: DoorSkinResult['lookup'][number], cut: { touched: Int32Array; keptStart: Int32Array } | null, same: boolean, reaches: (P: ArrayLike<number>, o: number) => boolean): { ops: Int32Array; total: number } | null {
    const touched = new Map<number, number>()
    cut?.touched.forEach((t, i) => touched.set(t, i))
    const ops: number[] = []
    let total = 0
    const keep = (k: number): void => {
      ops.push(k)
      total++
    }
    const replace = (i: number): void => {
      ops.push(-1 - i)
      total += cut!.keptStart[i + 1]! - cut!.keptStart[i]!
    }
    if (same) {
      if (!cut) return { ops: new Int32Array(0), total: 0 }
      for (let j = 0; j < src.triangles; j++) {
        const i = touched.get(j)
        if (i === undefined) keep(j)
        else replace(i)
      }
      return { ops: Int32Array.from(ops), total }
    }
    // the triangles of the source in the order of their hash: a triangle of the mesh as it stands that is not the next of the source is looked for there
    const found = (k: number, from: number): number => {
      const P = now.arrays[0]!
      const h = triangleHash(new Uint32Array(P.buffer, P.byteOffset, P.length), now.index, k)
      let lo = 0
      let hi = lookup.hashes.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (lookup.hashes[mid]! < h) lo = mid + 1
        else hi = mid
      }
      for (; lo < lookup.hashes.length && lookup.hashes[lo] === h; lo++) {
        const j = lookup.order[lo]!
        if (j >= from && sameTriangle(src, j, now, k)) return j
      }
      return -1
    }
    const corners = new Float64Array(9)
    let j = 0
    for (let k = 0; k < now.triangles; k++) {
      const at = j < src.triangles && sameTriangle(src, j, now, k) ? j : found(k, j)
      if (at < 0) {
        // a triangle the source does not have (left by a cut, moved by a dent): the door's cut must not reach it
        if (reaches(cornersOf(now, k, corners), 0)) return null
        keep(k)
        continue
      }
      // the source's triangles before it were cut or moved: none of them may be one the door reaches
      for (; j < at; j++) if (touched.has(j)) return null
      const i = touched.get(at)
      if (i === undefined) keep(k)
      else replace(i)
      j = at + 1
    }
    for (; j < src.triangles; j++) if (touched.has(j)) return null
    return { ops: Int32Array.from(ops), total }
  }

  /** The body a plan gives: each op's triangle of the mesh as it stands, or what the cut leaves of one, without an index, with its triangles' boxes. */
  private assemble(now: Source, ops: Int32Array, total: number, kept: readonly Float32Array[], keptStart: Int32Array): BufferGeometry {
    const { THREE } = this.host
    const out = now.sizes.map((size) => new Float32Array(total * 3 * size))
    const w = now.sizes.map(() => 0)
    for (const op of ops) {
      now.sizes.forEach((size, a) => {
        const o = out[a]!
        if (op < 0) {
          const i = -1 - op
          const part = kept[a]!.subarray(keptStart[i]! * 3 * size, keptStart[i + 1]! * 3 * size)
          o.set(part, w[a])
          w[a]! += part.length
          return
        }
        const A = now.arrays[a]!
        for (let c = 0; c < 3; c++) {
          const v = now.index ? now.index[op * 3 + c]! : op * 3 + c
          for (let q = 0; q < size; q++) o[w[a]!++] = A[v * size + q]!
        }
      })
    }
    const g = new THREE.BufferGeometry()
    const names = CUT_ATTRIBUTES.filter((name) => !!now.geometry.attributes[name])
    names.forEach((name, a) => g.setAttribute(name, new THREE.BufferAttribute(out[a]!, now.sizes[a]!)))
    g.userData.crease = true
    // the boxes of its triangles, as the cut keeps them (the min and max of each triangle's stored corners)
    const P = out[0]!
    const boxes = new Float64Array(total * 6)
    for (let t = 0; t < total; t++) {
      const o = t * 9
      for (let k = 0; k < 3; k++) {
        boxes[t * 6 + k] = Math.min(P[o + k]!, P[o + 3 + k]!, P[o + 6 + k]!)
        boxes[t * 6 + 3 + k] = Math.max(P[o + k]!, P[o + 3 + k]!, P[o + 6 + k]!)
      }
    }
    storeTriIndex(g, boxes)
    return g
  }
}
