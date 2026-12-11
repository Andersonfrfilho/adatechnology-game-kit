/**
 * The doors and lids a blast tears off, cut AFTER the blast's dent and delivered in a fixed frame (CLAUDE.md §14, lane `sim`). In the frame of the blast the car
 * only snapshots the arrays of the meshes a torn leaf cuts (a copy, ~1-2 ms) and submits one job per leaf to `vehicles.door-tear`; `DOOR_TEAR_FRAMES` frames later,
 * the leaf with the lowest id first and one leaf a frame after it, the main thread collects the cut (the worker's answer when it is back, the same kernel run here
 * when it is not, so the same bytes) and only wraps its arrays in geometries and hangs them. A mesh that changed between the snapshot and the delivery (a second
 * blast, a crash) makes the cut stale: it is dropped and made again from a new snapshot with a new fixed frame.
 */
import type { TaskHandle, WorkerCoordinator } from '@adatechnology/game-contracts'
import type { BufferGeometry, Matrix4, Mesh } from '../three-types'
import { storeTriIndex } from '../tri-index'
import { FRAME_TOLERANCE, doorJobOf, doorTargets, hangPieces, sourceOf, versionsOf } from './door-skin-cache'
import type { CachedDoorSkin, DoorSkinHost, Source } from './door-skin-cache'
import type { DoorSkinJob, DoorSkinMesh } from './door-skin-kind'
import { doorTearKind } from './door-tear-kind'
import type { DoorTearResult } from './door-tear-kind'

/** Frames between the blast and the first leaf's cut being hung (250 ms at 60 Hz): the time a worker has to cut it, and the fireball's to hide the car. One constant. */
export const DOOR_TEAR_FRAMES = 15
/** A cut made again after the body changed under it this many times is then cut in the frame as before (a body that never stands still). */
const MAX_REDO = 3

export type DoorTearStats = {
  /** Jobs made (one per leaf, again after a stale one). */
  readonly submitted: number
  /** Cuts hung, by where the answer was made: a worker on time, or this thread (a late worker, no worker, or asked before its frame). */
  readonly applied: number
  readonly fallback: number
  /** Cuts dropped because a mesh changed after the snapshot, and cuts made again after one. */
  readonly stale: number
  readonly redone: number
  /** Leaves waiting for their frame. */
  readonly pending: number
}

type Watched = { mesh: Mesh; geometry: BufferGeometry; versions: number[]; count: number; rel: Float64Array | null }
type Pending = {
  due: number
  job: DoorSkinJob
  /** The mesh each index of the job is. */
  meshes: Mesh[]
  watched: Watched[]
  handle: TaskHandle<DoorTearResult> | null
  redo: number
  /** The leaves before this one in its job: the job's body is the one they leave, so each must be hung (`take`) before this one. */
  chain: Set<string>
  /** A leaf of its chain was dropped without being hung: the body this job read is not the one the car will have. */
  broken: boolean
}

export class DoorTears {
  private readonly pending = new Map<string, Pending>()
  private submitted = 0
  private applied = 0
  private fallback = 0
  private stale = 0
  private redone = 0
  private disposed = false

  constructor(
    private readonly host: DoorSkinHost,
    private readonly workersOf: () => WorkerCoordinator | undefined,
  ) {}

  stats(): DoorTearStats {
    return { submitted: this.submitted, applied: this.applied, fallback: this.fallback, stale: this.stale, redone: this.redone, pending: this.pending.size }
  }

  dueOf(id: string): number | undefined {
    return this.pending.get(id)?.due
  }

  /** Whether a mesh the leaf's cut reads (its meshes and the body's skin) changed since its snapshot; a mesh that left the car unchanged (a bumper thrown) did not, and the cut may still be made again. */
  mustRedo(id: string): boolean {
    const p = this.pending.get(id)
    return !!p && p.redo < MAX_REDO && this.changed(p)
  }

  private changed(p: Pending): boolean {
    if (p.broken) return true
    const { THREE, c } = this.host
    const inv = this.host.I.worldInverseOf(c) as Matrix4
    const rel = new THREE.Matrix4()
    return p.watched.some((w) => {
      const g = w.mesh.geometry
      if (g !== w.geometry || (g.attributes.position?.count ?? -1) !== w.count) return true
      if (!versionsOf(g).every((v, i) => v === w.versions[i])) return true
      if (!w.rel) return false
      rel.multiplyMatrices(inv, w.mesh.matrixWorld)
      return rel.elements.some((e, k) => Math.abs(e - w.rel![k]!) > FRAME_TOLERANCE)
    })
  }

  /**
   * Snapshots the car now (right after a dent) for the leaves `ids` and every leaf still waiting (their body changed under them: made again), and submits one
   * job per leaf. The leaf of the lowest id is due `delay` frames after `frame` and each next one at least a frame after it, in the frame `place` gives for the
   * earliest it may have (the queue's: the first with room). Answers the frame of each leaf it made a job for; a leaf with no spec (the gate of a bed) or a mesh the cut cannot read is left out, for the caller to cut in the frame.
   */
  schedule(ids: readonly string[], frame: number, delay: number, place: (id: string, earliest: number) => number): Map<string, number> {
    const out = new Map<string, number>()
    if (this.disposed) return out
    const wanted = new Set([...this.pending.keys(), ...ids])
    const redo = new Map<string, number>()
    for (const id of this.pending.keys()) redo.set(id, this.pending.get(id)!.redo + 1)
    for (const p of this.pending.values()) p.handle?.cancel()
    this.pending.clear()
    const { THREE, c, I } = this.host
    c.root.updateMatrixWorld(true)
    const inv = I.worldInverseOf(c) as Matrix4
    const specs = this.host.doors().filter((s) => wanted.has(s.id)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    if (!specs.length) return out
    // one copy of what the leaves read, shared by their jobs: a leaf's meshes in full, the rest of the body's skin by its corners alone (the side's face under a door)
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
    const doors = specs.map((spec) => doorJobOf(this.host, spec, doorTargets(this.host, spec, inv).map((t) => ({ mesh: add(t.o), whole: t.whole }))))
    const deform = ((c.deform ?? []) as Mesh[]).filter((m) => m.geometry?.attributes.position)
    const deformIds = deform.map(add)
    const targeted = new Set(doors.flatMap((door) => door.targets.map((t) => t.mesh)))
    const vehicleWorld = c.vehicle.matrixWorld
    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    const copies = meshes.map((mesh) => (targeted.has(index.get(mesh)!) ? sourceOf(mesh.geometry, true) : { arrays: [(mesh.geometry.attributes.position!.array as Float32Array).slice()] }))
    // a mesh the cut cannot read (interleaved, a position not in 3): its leaves are cut in the frame
    if (copies.some((x) => !x)) return out
    const all: DoorSkinMesh[] = meshes.map((mesh, i) => {
      const g = mesh.geometry
      const rel = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld)
      const relation = Float64Array.from(rel.elements)
      // a piece cut out is hung on the vehicle where the mesh is (`cutPanel`): its frame goes through the decomposition of `rel`
      rel.decompose(pos, quat, scale)
      const piece = new THREE.Matrix4().multiplyMatrices(inv, new THREE.Matrix4().multiplyMatrices(vehicleWorld, new THREE.Matrix4().compose(pos, quat, scale)))
      if (!g.boundingBox) g.computeBoundingBox()
      const bb = g.boundingBox!
      const box = Float64Array.of(bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z)
      const src = copies[i] as Source
      if (!targeted.has(i)) return { names: ['position'], sizes: [3], arrays: src.arrays, index: null, rel: relation, piece: Float64Array.from(piece.elements), box }
      return { names: (['position', 'color', 'uv'] as const).filter((name) => !!g.attributes[name]), sizes: src.sizes, arrays: src.arrays, index: src.index instanceof Uint32Array ? src.index : src.index ? Uint32Array.from(src.index) : null, rel: relation, piece: Float64Array.from(piece.elements), box }
    })
    const workers = this.workersOf()
    const watchedOf = (i: number): Watched => ({ mesh: meshes[i]!, geometry: meshes[i]!.geometry, versions: versionsOf(meshes[i]!.geometry), count: meshes[i]!.geometry.attributes.position!.count, rel: targeted.has(i) ? all[i]!.rel : null })
    // one job per leaf, in the order of the ids: the leaves of a blast cut the same meshes of the body's side, so a leaf's job cuts the leaves before it first, and answers its own
    let due = frame + delay - 1
    specs.forEach((spec, k) => {
      const used = [...new Set([...deformIds, ...doors.slice(0, k + 1).flatMap((door) => door.targets.map((t) => t.mesh))])].sort((a, b) => a - b)
      const local = new Map(used.map((g, i) => [g, i]))
      const job: DoorSkinJob = {
        meshes: used.map((g) => {
          const m = all[g]!
          // a mesh only a later leaf cuts is read by its corners alone here
          return doors.slice(0, k + 1).some((door) => door.targets.some((t) => t.mesh === g)) ? m : { ...m, names: ['position'], sizes: [3], arrays: [m.arrays[0]!], index: null }
        }),
        deform: deformIds.map((g) => local.get(g)!),
        doors: doors.slice(0, k + 1).map((door) => ({ ...door, targets: door.targets.map((t) => ({ mesh: local.get(t.mesh)!, whole: t.whole })) })),
      }
      due = place(spec.id, Math.max(frame + delay + k, due + 1))
      const handle = workers?.submit ? workers.submit(doorTearKind, job, { frame, latencyFrames: due - frame }) : null
      this.submitted++
      if (redo.has(spec.id)) this.redone++
      this.pending.set(spec.id, { due, job, meshes: used.map((g) => meshes[g]!), watched: used.map(watchedOf), handle, redo: redo.get(spec.id) ?? 0, chain: new Set(specs.slice(0, k).map((s) => s.id)), broken: false })
      out.set(spec.id, due)
    })
    return out
  }

  /**
   * The cut of a leaf, hung on the vehicle as `cutPanel` and `leaveDeepSkinOnBody` would leave the body: collected at its frame (`frame` is not before it: the
   * worker's answer, or the same kernel run here) or, asked before, made here now from the snapshot. Null when the leaf has no cut waiting or the body changed
   * under it (the cut is dropped: `mustRedo`, or the caller cuts it in the frame).
   */
  take(id: string, inv: Matrix4, frame: number): CachedDoorSkin | null {
    const p = this.pending.get(id)
    if (!p || this.disposed) return null
    if (p.chain.size > 0 || this.changed(p)) {
      this.stale++
      this.drop(id, p)
      return null
    }
    this.pending.delete(id)
    let result: DoorTearResult
    if (p.handle && frame >= p.due) {
      result = p.handle.collect(frame)
      if (p.handle.source === 'main') this.fallback++
    } else {
      p.handle?.cancel()
      result = doorTearKind.run(p.job)
      this.fallback++
    }
    const { THREE, c, I } = this.host
    const dirty = new Set<Mesh>()
    for (const cut of result.cuts) {
      const mesh = p.meshes[cut.mesh]!
      const geometry = new THREE.BufferGeometry()
      cut.names.forEach((name, a) => geometry.setAttribute(name, new THREE.BufferAttribute(cut.body[a]!, cut.sizes[a]!)))
      geometry.userData.crease = true
      storeTriIndex(geometry, cut.boxes)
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
    // the leaves after this one read the body it left: what they watch of these meshes is now this cut's
    for (const other of this.pending.values()) {
      other.chain.delete(id)
      for (const cut of result.cuts) {
        const mesh = p.meshes[cut.mesh]!
        for (const w of other.watched) {
          if (w.mesh !== mesh) continue
          w.geometry = mesh.geometry
          w.versions = versionsOf(mesh.geometry)
          w.count = mesh.geometry.attributes.position!.count
        }
      }
    }
    const pieces = hangPieces(this.host, result.parts, result.cuts, p.meshes, inv)
    this.applied++
    return { pieces, dirty, shell: { panels: result.parts.map((x) => x.panel), positions: result.shellPositions, edges: { points: result.shellPoints, free: result.shellFree, first: result.shellFirst } } }
  }

  /** Drops a cut that will not be hung: the leaves whose job cut it first read a body the car will not have. */
  private drop(id: string, p: Pending): void {
    p.handle?.cancel()
    this.pending.delete(id)
    for (const other of this.pending.values()) if (other.chain.has(id)) other.broken = true
  }

  cancel(id: string): void {
    const p = this.pending.get(id)
    if (p) this.drop(id, p)
  }

  /** Lets go of every cut waiting: no job is collected, nothing is hung. */
  dispose(): void {
    this.disposed = true
    for (const p of this.pending.values()) p.handle?.cancel()
    this.pending.clear()
  }
}
