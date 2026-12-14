import { describe, expect, it } from 'vitest'
import type { BufferGeometry, Mesh, Object3D } from 'three'
import type { TaskHandle, TaskKind, WorkerCoordinator, WorkerResultSource } from '@adatechnology/game-contracts'
import { BLAST_DENT_FRAME, DOOR_TEAR_FRAMES, buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { VehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

/**
 * What a blast does to a car's body is one job off the frame (CLAUDE.md §14, `vehicles.door-tear`): the frame of the blast only records the impacts, snapshots the arrays and
 * submits; `BLAST_DENT_FRAME` frames later the dent is hung on the body; `DOOR_TEAR_FRAMES` frames after the blast the leaf of the lowest id hangs its cut and each next one a
 * frame after, and each is thrown the frame after its skin.
 */

type Fake = WorkerCoordinator & { submits: { id: string; frame: number; due: number }[]; cancelled: number; answered: number }

/**
 * A coordinator of the `sim` lane. `ontime`: the worker answered when the job was made (the kernel on a copy of the input, as a worker has it);
 * `late`: it never does (`ready` stays false), and `collect` runs the kernel here. Awaited jobs (`run`, the doors' cache) never answer: the cut ahead of time is not in play.
 */
function fakeWorkers(mode: 'ontime' | 'late'): Fake {
  const self = {
    submits: [] as { id: string; frame: number; due: number }[],
    cancelled: 0,
    answered: 0,
    submit<I, O>(kind: TaskKind<I, O>, input: I, at?: { frame?: number; latencyFrames?: number }): TaskHandle<O> {
      const frame = at?.frame ?? 0
      const due = frame + (at?.latencyFrames ?? 1)
      self.submits.push({ id: (input as unknown as { cut: { doors: { id: string }[] } }).cut.doors.map((x) => x.id).join(','), frame, due })
      const early = mode === 'ontime' ? kind.run(structuredClone(input)) : null
      let value: O | undefined
      let source: WorkerResultSource | null = null
      return {
        dueFrame: due,
        ready: early !== null,
        collect(now: number): O {
          if (now < due) throw new Error('collected before its frame')
          if (value === undefined) {
            value = early ?? kind.run(input)
            source = early ? 'worker' : 'main'
            if (early) self.answered++
          }
          return value
        },
        promise: new Promise<O>(() => undefined),
        get source() {
          return source
        },
        cancel() {
          self.cancelled++
        },
      } as TaskHandle<O>
    },
    run: () => new Promise<never>(() => undefined),
    stats: () => ({ workers: 1, kinds: [] }),
  }
  return self as unknown as Fake
}

const car = (workers?: WorkerCoordinator, tearFrames?: number, model = 'midsize_sedan') => {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, model)
  const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, ...(workers ? { workers } : {}), ...(tearFrames !== undefined ? { tearFrames } : {}) })
  return { item, d }
}

const blast = (d: VehicleDestructible, part = 'door_front_left'): void => {
  d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
}

/** The leaves whose skin the blast queued, by id, with the step each is due. */
const skinsQueued = (d: VehicleDestructible, since: number): Map<string, number> => new Map(d.consequences().schedule().filter((e) => e.kind === 'skin' && e.queued >= since).map((e) => [e.key, e.step]))

/** Steps the car until its job is made (the parts the blast tears off go first, some of them cut the body: the snapshot follows them) and answers the step it was made in. */
const snapshot = (d: VehicleDestructible, made = 0): number => {
  const q = d.consequences()
  if (d.doorTears()!.submitted > made) return q.now()
  for (let f = 0; f < 30 && d.doorTears()!.submitted === made; f++) d.update!(1 / 60)
  return q.now() - 1
}

const hinge = (item: { root: Object3D }, id: string): Object3D => item.root.getObjectByName(id)!

/** One key for the position arrays of the body's skin meshes (what a dent changes; the panes shatter in the frame of the hit), in the car's own order. */
const bodyOf = (d: VehicleDestructible): Mesh[] => (d.vehicle.deform as Mesh[]).filter((m) => !m.userData.glass)
/** The meshes whose geometry is the one they started with: a part the blast tears off cuts the body's meshes it reaches (a new geometry), the dent changes the arrays of the others. */
const started = new WeakMap<object, Map<Mesh, BufferGeometry>>()
const bodyKey = (d: VehicleDestructible, stable = false): string => {
  let h = 2166136261
  let seen = started.get(d)
  if (!seen) started.set(d, (seen = new Map(bodyOf(d).map((m) => [m, m.geometry]))))
  for (const m of stable ? [...seen.keys()].filter((x) => x.geometry === seen!.get(x)) : bodyOf(d)) {
    const a = m.geometry.attributes.position!.array
    const bits = new Uint32Array(a.buffer, a.byteOffset, a.length)
    for (let i = 0; i < bits.length; i++) h = Math.imul(h ^ bits[i]!, 16777619) >>> 0
  }
  return String(h)
}

const names = (d: VehicleDestructible): string[] => d.describe().parts.map((p) => p.id).filter((id) => id.startsWith('door_') || id === 'lid')

describe('the doors a blast tears off and the dent it leaves, off the blast frame', () => {
  it('dents and cuts nothing in the frame of the blast: it snapshots, submits one job for the car and queues the dent and the skins for later', () => {
    const workers = fakeWorkers('ontime')
    const { item, d } = car(workers)
    const ids = names(d)
    const before = new Map(ids.map((id) => [id, hinge(item, id).children.length]))
    const body = bodyKey(d)
    blast(d)
    // the body's arrays are as they were in the frame of the blast (no vertex loop of the dent ran), and nothing is cut: the job is made from the snapshot that follows
    expect(bodyKey(d)).toBe(body)
    for (const id of ids) expect(hinge(item, id).children.length).toBe(before.get(id))
    const at = snapshot(d)
    const due = skinsQueued(d, at)
    expect(due.size).toBeGreaterThan(0)
    // nothing dented, hung, shell-closed or moved by the snapshot either
    expect(bodyKey(d)).toBe(body)
    expect(workers.submits).toHaveLength(1)
    expect(workers.submits[0]!.id.split(',').sort()).toEqual([...due.keys()].sort())
    expect(d.doorTears()).toMatchObject({ submitted: 1, applied: 0, dents: 0, pending: due.size })
    for (const id of ids) expect(hinge(item, id).children.length).toBe(before.get(id))
    let shells = 0
    d.vehicle.vehicle.traverse((o: Object3D) => {
      if (o.userData.doorShell) shells++
    })
    expect(shells).toBe(0)
    for (const id of due.keys()) expect(hinge(item, id).parent).toBe(d.vehicle.vehicle)
    for (const step of due.values()) expect(step).toBeGreaterThanOrEqual(at + DOOR_TEAR_FRAMES)
    d.dispose?.()
  })

  it.each(['ontime', 'late'] as const)('hangs the dent exactly in frame D and the leaves in frames N, N+1, ... in the order of their ids, the skin before the throw (worker %s)', (mode) => {
    const { item, d } = car(fakeWorkers(mode))
    const q = d.consequences()
    // one blast on the car's side tears more than one leaf of the sedan
    blast(d, 'door_front_left')
    blast(d, 'door_rear_right')
    const at = snapshot(d)
    const due = skinsQueued(d, at)
    const ids = [...due.keys()].sort()
    expect(ids.length).toBeGreaterThan(1)
    expect(ids.map((id) => due.get(id))).toEqual(ids.map((_, k) => at + DOOR_TEAR_FRAMES + k))
    const dentAt: number[] = []
    const hungAt = new Map<string, number>()
    const goneAt = new Map<string, number>()
    const children = new Map(ids.map((id) => [id, hinge(item, id).children.length]))
    let last = bodyKey(d, true)
    for (let f = 0; f < DOOR_TEAR_FRAMES + ids.length + 8; f++) {
      const now = q.now()
      d.update!(1 / 60)
      const key = bodyKey(d, true)
      if (key !== last && dentAt.length === 0) dentAt.push(now)
      last = key
      for (const id of ids) {
        if (!hungAt.has(id) && hinge(item, id).children.length > children.get(id)!) hungAt.set(id, now)
        if (!goneAt.has(id) && hinge(item, id).parent !== d.vehicle.vehicle) goneAt.set(id, now)
      }
    }
    // the dent is on the body in the frame D, not a frame before it
    expect(dentAt[0]).toBe(at + BLAST_DENT_FRAME)
    for (const id of ids) {
      expect(hungAt.get(id)).toBe(due.get(id))
      // the throw is queued the step after the skin, in the first step with room (the next leaf's skin shares it)
      const fling = q.schedule().find((e) => e.kind === 'fling' && e.key === id)!
      expect(fling.step).toBeGreaterThan(due.get(id)!)
      // a late worker leaves the dent to the main thread's steps, which the throw queues behind
      expect(fling.step).toBeLessThanOrEqual(due.get(id)! + (mode === 'late' ? 8 : 3))
      expect(goneAt.get(id)).toBe(fling.step)
    }
    d.dispose?.()
  })
})

/** Bytes of every attribute and index of a geometry, as one string key per mesh. */
const bytesOf = (g: BufferGeometry): string => {
  let h = 2166136261
  const mix = (v: number): void => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  for (const name of Object.keys(g.attributes).sort()) {
    const a = g.attributes[name]!.array
    const bits = new Uint32Array(a.buffer, a.byteOffset, a.length)
    for (let i = 0; i < bits.length; i++) mix(bits[i]!)
  }
  if (g.index) for (let i = 0; i < g.index.array.length; i++) mix(g.index.array[i]!)
  return `${Object.keys(g.attributes).sort().join(',')}:${g.attributes.position?.count}:${h}`
}

/** The body's skin meshes and what hangs on each torn leaf's hinge, by their geometry bytes, in the car's own order. */
function geometryOf(item: { root: Object3D }, d: VehicleDestructible, ids: readonly string[]): { body: string[]; leaves: Record<string, string[]> } {
  const body = (d.vehicle.deform as Mesh[]).map((m) => bytesOf(m.geometry))
  const leaves: Record<string, string[]> = {}
  for (const id of ids) {
    const keys: string[] = []
    hinge(item, id).traverse((o: Object3D) => {
      const m = o as Mesh
      if (m.isMesh && m.geometry) keys.push(bytesOf(m.geometry))
    })
    leaves[id] = keys
  }
  return { body, leaves }
}

function drain(d: VehicleDestructible): void {
  let f = 0
  while ((d.consequences().pending() > 0 || d.doorTears()!.pending > 0 || f < 120) && f++ < 800) d.update!(1 / 60)
}

describe('the dent and the cut, with a worker, without one, and in the frame', () => {
  it('gives the same body and the same pieces on time, late and with no worker (the kernel sliced by the queue), and the dent of the blast in the frame', () => {
    const run = (workers: WorkerCoordinator | undefined, tearFrames?: number) => {
      const { item, d } = car(workers, tearFrames)
      blast(d)
      blast(d, 'door_rear_right')
      const at = snapshot(d)
      const ids = [...skinsQueued(d, at).keys()].sort()
      drain(d)
      return { item, d, ids }
    }
    const ontime = fakeWorkers('ontime')
    const late = fakeWorkers('late')
    const a = run(ontime)
    const b = run(late)
    const none = run(undefined)
    expect(a.ids.length).toBeGreaterThan(1)
    expect(b.ids).toEqual(a.ids)
    expect(none.ids).toEqual(a.ids)
    expect(ontime.answered).toBe(1)
    expect(late.answered).toBe(0)
    expect(a.d.doorTears()).toMatchObject({ applied: a.ids.length, fallback: 0, dentFallback: 0 })
    // late: the dent is made here, mesh by mesh, and so is each cut
    expect(b.d.doorTears()).toMatchObject({ applied: a.ids.length, fallback: a.ids.length, dents: 0 })
    expect(none.d.doorTears()).toMatchObject({ applied: a.ids.length, fallback: a.ids.length, dents: 0 })
    expect(a.d.doorTears()!.dents).toBeGreaterThan(0)
    const ga = geometryOf(a.item, a.d, a.ids)
    expect(geometryOf(b.item, b.d, b.ids)).toEqual(ga)
    expect(geometryOf(none.item, none.d, none.ids)).toEqual(ga)
    for (const r of [a, b, none]) r.d.dispose?.()
  })

  it('leaves the body the dent of kit.impact leaves when the blast dents in the frame (tearFrames 0), vertex for vertex, wherever the blast left it whole', () => {
    const dent = (tearFrames?: number) => {
      const { d } = car(undefined, tearFrames)
      blast(d)
      drain(d)
      // the panes shatter in the frame of the hit in both, then the dent reaches their shards (in the frame: it reached the pane first): the body's skin is what is compared
      return bodyOf(d).map((m) => m.geometry.attributes.position!.array as Float32Array)
    }
    const later = dent()
    const inFrame = dent(0)
    expect(later).toHaveLength(inFrame.length)
    let changed = 0
    later.forEach((arr, i) => {
      // a leaf the blast tears is cut out of the body in both, from the same dent: the meshes left whole are the same bytes
      if (arr.length === inFrame[i]!.length) {
        expect(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).equals(Buffer.from(inFrame[i]!.buffer, inFrame[i]!.byteOffset, inFrame[i]!.byteLength))).toBe(true)
        changed++
      }
    })
    expect(changed).toBeGreaterThan(0)
  })
})

/** The geometries of the car's scene. A geometry listened to before and no longer in the scene must have been disposed (CLAUDE.md §8). */
function watchGeometries(root: Object3D): { orphans(): string[] } {
  const disposed = new Set<BufferGeometry>()
  const all = new Set<BufferGeometry>()
  const listen = (g: BufferGeometry): void => {
    if (all.has(g)) return
    all.add(g)
    g.addEventListener('dispose', () => disposed.add(g))
  }
  root.traverse((o: Object3D) => {
    const m = o as Mesh
    if (m.isMesh && m.geometry) listen(m.geometry)
  })
  return {
    orphans() {
      const live = new Set<BufferGeometry>()
      root.traverse((o: Object3D) => {
        const m = o as Mesh
        if (m.isMesh && m.geometry) live.add(m.geometry)
      })
      return [...all].filter((g) => !live.has(g) && !disposed.has(g)).map((g) => `${g.uuid}:${g.attributes.position?.count}`)
    },
  }
}

describe('a job that waits for its frame', () => {
  it('takes a second blast before the dent frame behind the steps the first one queued: its job is made on the body they leave, one cut per leaf, nothing leaked', () => {
    const workers = fakeWorkers('ontime')
    const { item, d } = car(workers)
    const watch = watchGeometries(item.root)
    blast(d, 'door_front_left')
    const at = snapshot(d)
    for (let f = 0; f < 2; f++) d.update!(1 / 60)
    const made = d.doorTears()!.submitted
    blast(d, 'door_rear_right')
    snapshot(d, made)
    const dues = skinsQueued(d, at)
    expect(workers.submits).toHaveLength(2)
    // the snapshot of the second blast waits behind what the first one queued (its dent and its skins): the first job is not dropped, and it was made on a body nothing changed under
    expect(workers.cancelled).toBe(0)
    drain(d)
    const stats = d.doorTears()!
    expect(stats.applied).toBeGreaterThan(1)
    expect(stats.stale).toBe(0)
    expect(stats.dents).toBeGreaterThan(0)
    for (const id of dues.keys()) expect(hinge(item, id).parent).not.toBe(d.vehicle.vehicle)
    expect(watch.orphans()).toEqual([])
    d.dispose?.()
  })

  it('takes a second blast between the dent frame and the first leaf into a job on the body the first dent left, without denting it twice', () => {
    const { item, d } = car(fakeWorkers('ontime'))
    const watch = watchGeometries(item.root)
    const q = d.consequences()
    blast(d, 'door_front_left')
    snapshot(d)
    for (let f = 0; f < BLAST_DENT_FRAME + 2; f++) d.update!(1 / 60)
    const afterFirst = bodyKey(d)
    expect(d.doorTears()!.dents).toBeGreaterThan(0)
    const firstDents = d.doorTears()!.dents
    const at = q.now()
    const made = d.doorTears()!.submitted
    blast(d, 'door_rear_right')
    // nothing changed in the frame of the second blast either
    expect(bodyKey(d)).toBe(afterFirst)
    snapshot(d, made)
    for (let f = 0; f < BLAST_DENT_FRAME + 1; f++) d.update!(1 / 60)
    expect(d.doorTears()!.dents).toBeGreaterThan(firstDents)
    expect(bodyKey(d)).not.toBe(afterFirst)
    drain(d)
    const first = [...skinsQueued(d, 0).keys()]
    expect(first.length).toBeGreaterThan(1)
    for (const id of first) expect(hinge(item, id).parent).not.toBe(d.vehicle.vehicle)
    for (const e of q.schedule().filter((x) => x.kind === 'skin' && x.queued >= at)) expect(e.step).toBeGreaterThanOrEqual(at + DOOR_TEAR_FRAMES)
    expect(watch.orphans()).toEqual([])
    d.dispose?.()
  })

  it('is made again when something else dents the body under it, and every leaf still leaves with nothing leaked', () => {
    const workers = fakeWorkers('ontime')
    const { item, d } = car(workers)
    const watch = watchGeometries(item.root)
    blast(d, 'door_front_left')
    const at = snapshot(d)
    const first = skinsQueued(d, at)
    for (let f = 0; f < 2; f++) d.update!(1 / 60)
    // a hit that tears nothing but dents the body under the job waiting
    d.hit({ type: 'blunt', point: d.partWorldCenter('hood'), energy: 9000, radius: 0.3 })
    drain(d)
    const stats = d.doorTears()!
    expect(stats.stale).toBeGreaterThanOrEqual(1)
    expect(stats.redone).toBeGreaterThanOrEqual(first.size)
    expect(stats.applied).toBe(first.size)
    for (const id of first.keys()) {
      expect(hinge(item, id).parent).not.toBe(d.vehicle.vehicle)
      expect(hinge(item, id).children.length).toBeGreaterThan(1)
    }
    expect(watch.orphans()).toEqual([])
    d.dispose?.()
  })

  it.each(['ontime', 'late'] as const)('is dropped with the vehicle: nothing is dented, hung or left over when it is disposed before its frames (worker %s)', (mode) => {
    const workers = fakeWorkers(mode)
    const { item, d } = car(workers)
    const watch = watchGeometries(item.root)
    blast(d)
    const at = snapshot(d)
    const due = skinsQueued(d, at)
    expect(due.size).toBeGreaterThan(0)
    const hung = new Map([...due.keys()].map((id) => [id, hinge(item, id).children.length]))
    const body = bodyKey(d)
    const orphansBefore = watch.orphans()
    d.update!(1 / 60)
    d.dispose?.()
    for (let f = 0; f < DOOR_TEAR_FRAMES * 3; f++) d.update?.(1 / 60)
    expect(d.doorTears()).toMatchObject({ applied: 0, dents: 0, pending: 0 })
    expect(workers.cancelled).toBe(1)
    for (const id of due.keys()) expect(hinge(item, id).children.length).toBe(hung.get(id))
    expect(bodyKey(d)).toBe(body)
    expect(watch.orphans()).toEqual(orphansBefore)
  })

  it('two blasts a few frames apart leave the car as the same two blasts dented in their frames do: both dents on the meshes no cut touched, and the leaves of both gone', () => {
    const run = (tearFrames: number | undefined, workers?: WorkerCoordinator) => {
      const { d } = car(workers, tearFrames)
      blast(d, 'door_front_left')
      for (let f = 0; f < 3; f++) d.update!(1 / 60)
      blast(d, 'door_rear_right')
      drain(d)
      return { gone: d.detachedParts().slice().sort(), key: bodyKey(d, true) }
    }
    const later = run(undefined, fakeWorkers('ontime'))
    const inFrame = run(0)
    expect(later.gone).toEqual(inFrame.gone)
    expect(later.gone.length).toBeGreaterThan(0)
    expect(later.key).toBe(inFrame.key)
  })
})
