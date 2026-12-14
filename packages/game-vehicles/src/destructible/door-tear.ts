/**
 * What a blast does to a car's body, off the frame of the blast (CLAUDE.md §14, lane `sim`, kind `vehicles.door-tear`): the dent of its impacts and the cut of every
 * door and lid it tears off are one job per car (`blast-shape.ts`). In the frame of the blast the car only records the impacts and snapshots the arrays of the meshes
 * (a copy, ~1-2 ms) and submits the job. `BLAST_DENT_FRAME` frames later the dented arrays are swapped into the meshes; `DOOR_TEAR_FRAMES` frames after the blast the
 * leaf with the lowest id hangs its cut and each next one a frame after it. A worker's answer is taken when it is back; with no worker, or one that is late, the same kernel
 * runs on this thread in pieces the queue slices (a mesh's dent, a door's cut) and the bytes are the same. A mesh that changed between the snapshot and the frame it is
 * hung (a bullet, a crash, a second blast) makes the job stale: it is made again from a new snapshot, carrying what was not hung yet.
 */
import { WORKER_KIND_DEFAULTS, WORKER_KIND_ID } from '@adatechnology/game-contracts'
import type { TaskHandle, WorkerCoordinator } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { BufferGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from '../three-types'
import type { DentSpec } from '../impact-dent'
import { storeTriIndex } from '../tri-index'
import { applyBlastDent } from './blast-dent-apply'
import { BlastShape } from './blast-shape'
import type { BlastDentMesh, BlastShapeJob, BlastShapeResult, DoorTearResult } from './blast-shape'
import { CONSEQUENCE_WEIGHT } from './consequence-queue'
import type { ConsequenceQueue } from './consequence-queue'
import { FRAME_TOLERANCE, doorJobOf, doorTargets, hangPieces, positionSnapshotOf, sourceOf, versionsOf } from './door-skin-cache'
import type { CachedDoorSkin, DoorSkinHost, Source } from './door-skin-cache'
import type { DoorSkinMesh } from './door-skin-kind'
import { doorTearKind } from './door-tear-kind'

/**
 * Frames between the job's snapshot and the gate that takes its answer: the kind's own `latencyFrames` (`WORKER_KIND_DEFAULTS`, 11 = 183 ms), sized from the kernel measured in a
 * real worker (80-93 ms, 209 ms under a machine load of 15-19) plus the copy of the arrays and a turn of the event loop. `submit` passes no latency of its own: this is the
 * deadline the coordinator counts late against, and the frame `queueDent` puts the gate in, so the two cannot differ.
 */
const DENT_GATE_FRAMES = WORKER_KIND_DEFAULTS[WORKER_KIND_ID.VEHICLE_DOOR_TEAR].latencyFrames
/**
 * Frames between the job's snapshot and its dent being hung on the body: the frame after the gate (12 = 200 ms), the gate having taken the answer and queued the swap. The same
 * frame with or without a worker (CLAUDE.md §14).
 */
export const BLAST_DENT_FRAME = DENT_GATE_FRAMES + 1
/**
 * Frames between a blast and the first torn leaf's cut being hung: the frame after the dent's. The job gives the dent and every cut at once, so a leaf has no reason to wait
 * longer than that for its cut; and the steps after a leaf's skin (its edges, its strips) take the longer, a drain that grows by what a leaf waits.
 */
export const DOOR_TEAR_FRAMES = BLAST_DENT_FRAME + 1
/** A job made again after the body changed under it this many times is then dented here at once and its leaves cut in the frame as before (a body that never stands still). */
const MAX_REDO = 3
/** The most a dent moves a vertex (`kit.impact`'s depth is capped under it), metres: a mesh this far outside an impact's reach before it may be inside it after another's dent. */
const REACH_MARGIN = 0.3

/**
 * The frame (mesh to vehicle) the mesh `mesh` had when the leaves stood as `pose` has them: the leaf it hangs on is put back where the impact found it and the frame is
 * multiplied down to the mesh as `updateMatrixWorld` does (`world`: the vehicle's world matrix, `inv` its inverse), so a leaf that has not moved gives the bytes of `rel`.
 * Null when no leaf of the pose carries the mesh or the one that does has not moved.
 */
function frameAt(mesh: Mesh, world: Matrix4, inv: Matrix4, pose: LeafPose): Matrix4 | null {
  const below: Object3D[] = []
  for (let o: Object3D | null = mesh; o; o = o.parent) {
    const leaf = o === mesh ? undefined : pose.find((l) => l.o === o)
    if (!leaf) {
      below.push(o)
      continue
    }
    if (o.parent === leaf.parent && o.position.equals(leaf.position) && o.quaternion.equals(leaf.quaternion) && o.scale.equals(leaf.scale)) return null
    const at = world.clone().multiply(world.clone().compose(leaf.position, leaf.quaternion, leaf.scale))
    for (let k = below.length - 1; k >= 0; k--) at.multiply(below[k]!.matrix)
    return at.premultiply(inv)
  }
  return null
}

/** A window, or a lamp's lens (a transparent skin): the meshes the break of glass and lights replaces whole (`glass-damage.ts`), whatever the blast is doing to the doors. */
const isPane = (mesh: Mesh): boolean => !!mesh.userData.glass || !!mesh.userData.lensRim || (mesh.material as { transparent?: boolean } | undefined)?.transparent === true

export type DoorTearStats = {
  /** Jobs made (a blast's, and again after a stale one). */
  readonly submitted: number
  /** Cuts hung, by where the answer was made: a worker on time, or this thread (a late worker, no worker, or asked before its frame). */
  readonly applied: number
  readonly fallback: number
  /** Meshes dented from a job's answer, and from the kernel run here. */
  readonly dents: number
  readonly dentFallback: number
  /** Jobs dropped because a mesh changed after the snapshot, and leaves cut again after one. */
  readonly stale: number
  readonly redone: number
  /** Jobs whose worker had not answered by the frame they were due: this thread made their result (`fallback`, `dentFallback`). */
  readonly late: number
  /** Leaves waiting for their frame. */
  readonly pending: number
}

/** `pane`: a window or a lamp's lens, which a fire or a hit shatters on its own schedule: it is in the job for the cut to read, but its breaking does not make a leaf's cut stale. */
type Watched = { mesh: Mesh; geometry: BufferGeometry; versions: number[]; count: number; rel: Float64Array | null; pane: boolean }
/**
 * Where the car's leaves (its doors, lid and hood on their hinges) stood when an impact was recorded: a leaf the blast pops or swings open, or tears off, moves in the
 * frames before the step that dents or marks it, and what the blast did is made on the car as the blast found it, not where the leaf has gone by then. `parent`: the node the
 * leaf hung on then (the vehicle), the frame its `position`, `quaternion` and `scale` are in.
 */
export type LeafPose = readonly { readonly o: Object3D; readonly parent: Object3D; readonly position: Vector3; readonly quaternion: Quaternion; readonly scale: Vector3 }[]
/** One impact of a blast, the leaves' pose it found, and the meshes it has been hung on. */
type Impact = { readonly spec: DentSpec; readonly pose: LeafPose; readonly done: Set<Mesh> }
type Batch = {
  readonly shape: BlastShapeJob
  /** The mesh each index of the job is. */
  readonly meshes: Mesh[]
  readonly dentOf: Mesh[]
  readonly watched: Watched[]
  readonly impacts: Impact[]
  /** The leaves of the job in the order of the cuts, and the frame each is due. */
  readonly ids: string[]
  readonly due: Map<string, number>
  readonly taken: Set<string>
  readonly gone: Set<string>
  readonly handle: TaskHandle<BlastShapeResult> | null
  readonly dentDue: number
  readonly redo: number
  result: BlastShapeResult | null
  run: BlastShape | null
  gated: boolean
  /** This thread makes the job's result (the worker's answer was not back at the frame): it is never collected after. */
  lateMain: boolean
  /** `ready` as read in the frame `sampledAt`: read once per frame, whatever the number of steps asking. */
  sampledAt: number
  sampledReady: boolean
  /** The meshes of the dent hung so far, by their index in `dentMeshes`. */
  readonly hungSet: Set<number>
  dentApplied: boolean
  /** From this leaf on, the cuts read a body a leaf before it did not leave (it was dropped): made again. */
  brokenFrom: number
}

export class DoorTears {
  private batch: Batch | null = null
  private readonly impacts: Impact[] = []
  private queue: ConsequenceQueue | null = null
  private place: ((id: string, earliest: number, units: number, count: number) => number) | null = null
  private submitted = 0
  private applied = 0
  private fallback = 0
  private dents = 0
  private dentFallback = 0
  private stale = 0
  private redone = 0
  private late = 0
  private disposed = false

  constructor(
    private readonly host: DoorSkinHost,
    private readonly workersOf: () => WorkerCoordinator | undefined,
    /** A mesh was dented: what the car smooths of it later is the old body's. */
    private readonly dented: (mesh: Mesh) => void,
    /** Frames between a blast and its first leaf's cut being hung (`DOOR_TEAR_FRAMES`). */
    private readonly delay: number = DOOR_TEAR_FRAMES,
  ) {}

  stats(): DoorTearStats {
    const b = this.batch
    const pending = b ? b.ids.filter((id) => !b.taken.has(id) && !b.gone.has(id)).length : 0
    return { submitted: this.submitted, applied: this.applied, fallback: this.fallback, dents: this.dents, dentFallback: this.dentFallback, stale: this.stale, redone: this.redone, late: this.late, pending }
  }

  /** An impact of a blast and the leaves' pose it found (`pose`), to be hung on the body by the next `schedule`. */
  record(spec: DentSpec, pose: LeafPose = []): void {
    if (!this.disposed) this.impacts.push({ spec, pose, done: new Set() })
  }

  /** Whether an impact is recorded and not yet in a job. */
  hasFresh(): boolean {
    return this.impacts.some((i) => !this.batch?.impacts.includes(i))
  }

  dueOf(id: string): number | undefined {
    return this.batch?.due.get(id)
  }

  /** The last frame the job in flight still reads or changes the body in (its dent, its leaves' cuts): a cut made on the body after it cannot make the job stale. 0 with no job. */
  settledAt(): number {
    const b = this.batch
    return b ? Math.max(b.dentDue, ...b.due.values()) : 0
  }

  /** Whether the leaf's cut must be made again: a mesh it reads (its meshes and the body's skin) changed since the snapshot, or a leaf before it was dropped. */
  mustRedo(id: string): boolean {
    const b = this.batch
    const at = b ? b.ids.indexOf(id) : -1
    return !!b && at >= 0 && b.redo < MAX_REDO && (at >= b.brokenFrom || this.changed(b))
  }

  private changed(b: Batch): boolean {
    return b.watched.some((w) => !w.pane && this.watchChanged(w))
  }

  private watchChanged(w: Watched): boolean {
    const { THREE, c, I } = this.host
    const g = w.mesh.geometry
    if (g !== w.geometry || (g.attributes.position?.count ?? -1) !== w.count) return true
    if (!versionsOf(g).every((v, i) => v === w.versions[i])) return true
    if (!w.rel) return false
    const rel = new THREE.Matrix4().multiplyMatrices(I.worldInverseOf(c) as Matrix4, w.mesh.matrixWorld)
    return rel.elements.some((e, k) => Math.abs(e - w.rel![k]!) > FRAME_TOLERANCE)
  }

  /**
   * Snapshots the car now for the recorded impacts, the leaves `ids` and every leaf still waiting, and submits the job. The dent is queued for `BLAST_DENT_FRAME` frames
   * after `frame` and the leaf of the lowest id is due `DOOR_TEAR_FRAMES` after it and each next one at least a frame after (in the frame `place` gives for the earliest it may
   * have: the queue's first with room). Answers the frame of each leaf it made a cut for; a leaf with no spec (the gate of a bed) or a mesh the cut cannot read is left out,
   * for the caller to cut in the frame.
   */
  schedule(ids: readonly string[], q: ConsequenceQueue, place: (id: string, earliest: number, units: number, count: number) => number, stale = false): Map<string, number> {
    const out = new Map<string, number>()
    if (this.disposed) return out
    const frame = q.now()
    const old = this.batch
    const live = old ? old.ids.filter((id) => !old.taken.has(id) && !old.gone.has(id)) : []
    const redo = old ? (stale ? old.redo + 1 : old.redo) : 0
    old?.handle?.cancel()
    // what the job it replaces still has queued (its gate, its slices, the skins of its leaves) is not run: its units go back to the steps
    if (old) q.retire(this)
    this.batch = null
    this.queue = q
    this.place = place
    const wanted = new Set([...live, ...ids])
    const { THREE, c, I } = this.host
    c.root.updateMatrixWorld(true)
    const inv = I.worldInverseOf(c) as Matrix4
    const specs = this.host.doors().filter((s) => wanted.has(s.id)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const impacts = [...this.impacts]
    if (!specs.length && !impacts.length) return out
    // one copy of what the job reads, shared by the dent and every leaf: a leaf's meshes in full, the rest of the body's skin by its corners alone (the side's face under a door)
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
    const copies = meshes.map((mesh) => (targeted.has(index.get(mesh)!) ? sourceOf(mesh.geometry, true) : { arrays: [positionSnapshotOf(mesh.geometry)] }))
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
    // the meshes an impact may reach, with the impacts that have not been hung on each: the kernel makes the exact test, this one only leaves out what cannot be reached
    const dentMeshes: BlastDentMesh[] = []
    const dentOf: Mesh[] = []
    deform.forEach((mesh, d) => {
      const g = mesh.geometry
      const attribute = g.attributes.position as { array: unknown; isInterleavedBufferAttribute?: boolean; normalized?: boolean }
      if (!mesh.parent || !mesh.visible || !(attribute.array instanceof Float32Array) || attribute.isInterleavedBufferAttribute || attribute.normalized || Object.keys(g.morphAttributes).length > 0) return
      if (!g.boundingSphere) g.computeBoundingSphere()
      const sphere = g.boundingSphere!
      const m = all[deformIds[d]!]!
      const rel = new THREE.Matrix4().fromArray(m.rel as unknown as number[])
      const reach = sphere.radius * rel.getMaxScaleOnAxis() + REACH_MARGIN
      const specs: number[] = []
      const frames: (Matrix4 | null)[] = []
      impacts.forEach((impact, k) => {
        if (impact.done.has(mesh)) return
        const s = impact.spec
        const found = frameAt(mesh, vehicleWorld, inv, impact.pose)
        const centre = sphere.center.clone().applyMatrix4(found ?? rel)
        if (Math.hypot(centre.x - s.px, centre.y - s.py, centre.z - s.pz) > s.R + reach) return
        specs.push(k)
        frames.push(found)
      })
      if (!specs.length) return
      const p0 = g.userData.p0 as Float32Array | undefined
      const irel = rel.clone().invert()
      const moved = frames.some((f) => f !== null)
      const packed = moved ? new Float64Array(32 * specs.length) : null
      if (packed)
        frames.forEach((f, j) => {
          packed.set(f ? f.elements : rel.elements, 32 * j)
          packed.set(f ? f.clone().invert().elements : irel.elements, 32 * j + 16)
        })
      dentMeshes.push({ mesh: deformIds[d]!, irel: Float64Array.from(irel.elements), sphere: Float64Array.of(sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius), p0: p0 ?? null, smooth: !!g.userData.crease && !g.index, specs, frames: packed })
      dentOf.push(mesh)
    })
    if (!specs.length && !dentMeshes.length) {
      this.impacts.length = 0
      return out
    }
    const watchedOf = (i: number): Watched => ({
      mesh: meshes[i]!,
      geometry: meshes[i]!.geometry,
      versions: versionsOf(meshes[i]!.geometry),
      count: meshes[i]!.geometry.attributes.position!.count,
      // a leaf's cut is made in the frames of its meshes; a dent is local to the mesh and does not care that it swung since
      rel: targeted.has(i) ? all[i]!.rel : null,
      pane: !targeted.has(i) && isPane(meshes[i]!),
    })
    const shape: BlastShapeJob = { cut: { meshes: all, deform: deformIds, doors }, dents: impacts.map((i) => i.spec), dentMeshes }
    const workers = this.workersOf()
    const handle = workers?.submit ? workers.submit(doorTearKind, shape, { frame }) : null
    this.submitted++
    if (live.length) this.redone += live.length
    const batch: Batch = {
      shape,
      meshes,
      dentOf,
      watched: meshes.map((_, i) => watchedOf(i)),
      impacts,
      ids: specs.map((s) => s.id),
      due: new Map(),
      taken: new Set(),
      gone: new Set(),
      handle,
      dentDue: frame + BLAST_DENT_FRAME,
      redo,
      result: null,
      run: null,
      gated: false,
      lateMain: false,
      sampledAt: -1,
      sampledReady: false,
      hungSet: new Set(),
      dentApplied: dentMeshes.length === 0,
      brokenFrom: Number.POSITIVE_INFINITY,
    }
    this.batch = batch
    this.queueDent(batch, q)
    // no worker: the kernel runs here in slices of the queue, the dents of the meshes before the cuts of the leaves (a leaf's cut is made in the step that hangs its skin)
    const sliced = handle ? frame : this.queueSlices(batch, q, frame)
    // the leaf of the lowest id first, each next at least a frame after it; with no worker, after the slices that make the dents. A leaf weighs the same with or without a worker
    // (the cut made here is not reserved more than a late worker's is): its step, and the steps queued around it, are the same on any machine (§14)
    let due = Math.max(frame + this.delay, sliced + 1) - 1
    // what a leaf's step walks: the vertices of the body's skin
    const skinVertices = deformIds.reduce((n, i) => n + shape.cut.meshes[i]!.arrays[0]!.length / 3, 0)
    specs.forEach((spec, k) => {
      due = place(spec.id, Math.max(frame + this.delay + k, due + 1), CONSEQUENCE_WEIGHT.skin, skinVertices)
      batch.due.set(spec.id, due)
      out.set(spec.id, due)
    })
    if (redo >= MAX_REDO && !batch.dentApplied) this.hangAll(batch)
    return out
  }

  /**
   * The gate of the dent, a frame before it is due: it takes the worker's answer when it is back and queues a step, in the dent's frame, for each mesh the dent changed,
   * weighed by its vertices (a heavy car's dent takes a few frames from there on, one mesh at a time, never more than a step holds).
   */
  private queueDent(batch: Batch, q: ConsequenceQueue): void {
    if (batch.dentApplied) return
    q.pushFrom('dent', 'gate', batch.dentDue - 1, 1, () => this.gate(batch, q), this)
  }

  /** The slices of the kernel for a car with no worker, from the step after `frame`: each mesh's dent (a leaf's cut is made in the step that hangs its skin). Answers the last step of them. */
  private queueSlices(batch: Batch, q: ConsequenceQueue, frame: number): number {
    const live = (): boolean => this.batch === batch
    let last = frame
    batch.shape.dentMeshes.forEach((dm, k) => {
      const units = (batch.shape.cut.meshes[dm.mesh]!.arrays[0]!.length / 3 * CONSEQUENCE_WEIGHT.shapeDent) / 1000
      last = Math.max(
        last,
        q.pushFrom('shapeDent', `dent:${k}`, frame + 1, units, () => {
          if (live()) this.main(batch).dentMesh(k)
        }, this),
      )
    })
    return last
  }

  /** The kernel as this thread runs it, made when first asked for. */
  private main(batch: Batch): BlastShape {
    return (batch.run ??= new BlastShape(batch.shape))
  }

  /** Whether the worker's answer is back, read once per frame (a late answer is read false for the rest of the job: this thread makes it). */
  private ready(b: Batch, frame: number): boolean {
    if (b.lateMain || !b.handle) return false
    if (b.sampledAt !== frame) {
      b.sampledAt = frame
      b.sampledReady = !!b.handle.ready
    }
    return b.sampledReady
  }

  /** The kernel as this thread runs it for a job a worker has: through the job's handle, so the coordinator counts it (`fallback`, `mainMs`, `late`). */
  private here<T>(b: Batch, run: () => T): T {
    if (!b.handle) return run()
    if (!b.lateMain) {
      b.lateMain = true
      this.late++
    }
    return b.handle.runHere ? b.handle.runHere(run) : run()
  }

  /** A frame before the dent's: a job whose meshes changed is made again; otherwise the worker's answer is taken when it is back, and the swaps of the meshes it dented are queued for the dent's frame. */
  private gate(batch: Batch, q: ConsequenceQueue): void {
    if (this.batch !== batch || batch.gated) return
    if (this.changed(batch)) {
      this.restart(q)
      return
    }
    if (!batch.result && this.ready(batch, q.now())) batch.result = batch.handle!.collect(q.now())
    batch.gated = true
    // the dent is hung on every mesh in ONE step, in the dent's frame: the body is never drawn half dented
    const reached: number[] = []
    let units = 0
    batch.shape.dentMeshes.forEach((dm, k) => {
      // every mesh of the job is weighed, whether the kernel dented it or not and whoever made the answer (the worker, the slices, or the step that hangs it when the worker is late): the step the
      // swap takes is decided from the table, never from when the answer came back or what it held (`consequence-queue.ts`)
      units += (batch.shape.cut.meshes[dm.mesh]!.arrays[0]!.length / 3 * CONSEQUENCE_WEIGHT.dent) / 1000
      // a mesh the answer says the dent did not reach has nothing to hang: it is done now; unknown only when the worker is late (its dent is made in the step that hangs it)
      const known = batch.result ? batch.result.dents[k]! : batch.run?.dentedMesh(k)
      if (known === null) this.hang(batch, k, batch.dentOf[k]!)
      else reached.push(k)
    })
    if (batch.shape.dentMeshes.length) q.pushFrom('dent', 'meshes', batch.dentDue, units, () => this.hangMeshes(batch, reached, q), this)
  }

  private restart(q: ConsequenceQueue): void {
    this.stale++
    if (this.place) this.schedule([], q, this.place, true)
  }

  /** Hangs the dent of the meshes `ks` of the job at once: the answer's, or the kernel's run here; none of them when one changed since the snapshot (the job is made again). */
  private hangMeshes(batch: Batch, ks: readonly number[], q: ConsequenceQueue): void {
    if (this.batch !== batch) return
    const todo = ks.filter((k) => !batch.hungSet.has(k))
    if (todo.some((k) => this.watchChanged(batch.watched[batch.shape.dentMeshes[k]!.mesh]!))) {
      this.restart(q)
      return
    }
    for (const k of todo) this.hang(batch, k, batch.dentOf[k]!)
  }

  private hang(batch: Batch, k: number, mesh: Mesh): void {
    const dm = batch.shape.dentMeshes[k]!
    const result = batch.result ? batch.result.dents[k]! : this.here(batch, () => this.main(batch).dentMesh(k))
    if (batch.result) this.dents++
    else this.dentFallback++
    if (result) {
      applyBlastDent(this.host.THREE, mesh, result)
      this.dented(mesh)
      const w = batch.watched[dm.mesh]!
      w.versions = versionsOf(mesh.geometry)
    }
    for (const s of dm.specs) batch.impacts[s]!.done.add(mesh)
    batch.hungSet.add(k)
    if (batch.hungSet.size === batch.shape.dentMeshes.length) {
      batch.dentApplied = true
      // an impact hung on every mesh it can reach is done; one a second blast recorded since stays for the next job
      for (const impact of batch.impacts) this.impacts.splice(this.impacts.indexOf(impact), 1)
    }
  }

  /** Every dent of the job now, from the kernel run here: a leaf asked for before the dent's frame, or a job made again too many times. */
  private hangAll(batch: Batch): void {
    batch.gated = true
    batch.shape.dentMeshes.forEach((_, k) => {
      if (!batch.hungSet.has(k)) this.hang(batch, k, batch.dentOf[k]!)
    })
  }

  /**
   * The cut of a leaf, hung on the vehicle as `cutPanel` and `leaveDeepSkinOnBody` would leave the body: collected at its frame (`frame` is not before the job's: the
   * worker's answer when it is back, otherwise the kernel run here) or, asked before, made here now from the snapshot. Null when the leaf has no cut waiting or the body
   * changed under it (the cut is dropped: `mustRedo`, or the caller cuts it in the frame).
   */
  take(id: string, inv: Matrix4, frame: number): CachedDoorSkin | null {
    const b = this.batch
    const at = b ? b.ids.indexOf(id) : -1
    if (!b || at < 0 || this.disposed || b.taken.has(id) || b.gone.has(id)) return null
    if (b.ids.slice(0, at).some((other) => !b.taken.has(other) && !b.gone.has(other)) || this.changed(b)) {
      this.stale++
      this.cancel(id)
      return null
    }
    // the dent comes first: the cut is made on the body the dent left
    if (!b.dentApplied) this.hangAll(b)
    let result: DoorTearResult
    if (b.result) result = b.result.doors[at]!
    else if (frame >= b.dentDue && this.ready(b, frame)) {
      b.result = b.handle!.collect(frame)
      result = b.result.doors[at]!
    } else result = this.here(b, () => this.main(b).cutDoor(at))
    this.applied++
    if (!b.result) this.fallback++
    b.taken.add(id)
    const { THREE, c, I } = this.host
    const meshes = b.meshes
    const dirty = new Set<Mesh>()
    for (const cut of result.cuts) {
      const mesh = meshes[cut.mesh]!
      const geometry = new THREE.BufferGeometry()
      cut.names.forEach((name, a) => geometry.setAttribute(name, new THREE.BufferAttribute(cut.body[a]!, cut.sizes[a]!)))
      geometry.userData.crease = true
      storeTriIndex(geometry, cut.boxes, cut)
      mesh.geometry.dispose()
      mesh.geometry = geometry
      if (geometry.attributes.position!.count) {
        // the bounds come ready from the kernel, over the same triangles' boxes
        I.applyBounds(geometry, cut.bounds)
        dirty.add(mesh)
      } else {
        // an empty mesh breaks every later raycast over the vehicle
        geometry.dispose()
        discardObject3D(mesh)
        if (c.deform?.includes(mesh)) c.deform.splice(c.deform.indexOf(mesh), 1)
      }
    }
    // the leaves after this one read the body it left: what the job watches of these meshes is now this cut's
    for (const cut of result.cuts) {
      const mesh = meshes[cut.mesh]!
      for (const w of b.watched) {
        if (w.mesh !== mesh) continue
        w.geometry = mesh.geometry
        w.versions = versionsOf(mesh.geometry)
        w.count = mesh.geometry.attributes.position!.count
      }
    }
    const pieces = hangPieces(this.host, result.parts, result.cuts, meshes, inv)
    if (b.ids.every((other) => b.taken.has(other) || b.gone.has(other)) && b.dentApplied) this.batch = null
    return { pieces, dirty, shell: { panels: result.parts.map((x) => x.panel), positions: result.shellPositions, edges: { points: result.shellPoints, free: result.shellFree, first: result.shellFirst }, built: result.shell } }
  }

  /** Drops a leaf's cut that will not be hung: the leaves after it read a body it did not leave. */
  cancel(id: string): void {
    const b = this.batch
    const at = b ? b.ids.indexOf(id) : -1
    if (!b || at < 0 || b.taken.has(id) || b.gone.has(id)) return
    b.gone.add(id)
    b.brokenFrom = Math.min(b.brokenFrom, at + 1)
    if (b.ids.every((other) => b.taken.has(other) || b.gone.has(other)) && b.dentApplied) {
      b.handle?.cancel()
      this.batch = null
    }
  }

  /** Lets go of everything waiting: no job is collected, nothing is hung. */
  dispose(): void {
    this.disposed = true
    this.batch?.handle?.cancel()
    this.batch = null
    this.impacts.length = 0
  }
}
