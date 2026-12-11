import { describe, expect, it } from 'vitest'
import type { BufferGeometry, Mesh, Object3D } from 'three'
import type { TaskHandle, TaskKind, WorkerCoordinator, WorkerResultSource } from '@adatechnology/game-contracts'
import { DOOR_TEAR_FRAMES, buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { VehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

/**
 * A door or lid a blast tears off is cut AFTER the blast's dent, off the frame, and leaves in a fixed frame (CLAUDE.md §14, `vehicles.door-tear`): the frame of
 * the blast only snapshots the car and submits one job per leaf; `DOOR_TEAR_FRAMES` frames later, the leaf of the lowest id first and one leaf a frame after it,
 * the main thread hangs the cut and, the next frame, throws the leaf.
 */

type Fake = WorkerCoordinator & { submits: { id: string; frame: number; due: number }[]; cancelled: number; answered: number }

/**
 * A coordinator of the `sim` lane. `ontime`: the worker answered when the job was made (the kernel on a copy of the input, as a worker has it);
 * `late`: it never does, and `collect` runs the kernel here. Awaited jobs (`run`, the doors' cache) never answer: the cut ahead of time is not in play.
 */
function fakeWorkers(mode: 'ontime' | 'late'): Fake {
  const self = {
    submits: [] as { id: string; frame: number; due: number }[],
    cancelled: 0,
    answered: 0,
    submit<I, O>(kind: TaskKind<I, O>, input: I, at?: { frame?: number; latencyFrames?: number }): TaskHandle<O> {
      const frame = at?.frame ?? 0
      const due = frame + (at?.latencyFrames ?? 1)
      self.submits.push({ id: (input as unknown as { doors: { id: string }[] }).doors[0]!.id, frame, due })
      const early = mode === 'ontime' ? kind.run(structuredClone(input)) : null
      let value: O | undefined
      let source: WorkerResultSource | null = null
      return {
        dueFrame: due,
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

const car = (workers?: WorkerCoordinator, tearFrames?: number) => {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, 'midsize_sedan')
  const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, ...(workers ? { workers } : {}), ...(tearFrames !== undefined ? { tearFrames } : {}) })
  return { item, d }
}

const blast = (d: VehicleDestructible, part = 'door_front_left'): void => {
  d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
}

/** The leaves whose skin the blast queued, by id, with the step each is due. */
const skinsQueued = (d: VehicleDestructible, since: number): Map<string, number> => new Map(d.consequences().schedule().filter((e) => e.kind === 'skin' && e.queued >= since).map((e) => [e.key, e.step]))

const hinge = (item: { root: Object3D }, id: string): Object3D => item.root.getObjectByName(id)!

describe('the doors a blast tears off, cut after its dent', () => {
  it('cuts nothing in the frame of a blast on a sedan: it snapshots, submits one job per leaf and queues the skins DOOR_TEAR_FRAMES later', () => {
    const workers = fakeWorkers('ontime')
    const { item, d } = car(workers)
    const q = d.consequences()
    const names = d.describe().parts.map((p) => p.id).filter((id) => id.startsWith('door_') || id === 'lid')
    const before = new Map(names.map((id) => [id, hinge(item, id).children.length]))
    const at = q.now()
    blast(d)
    const due = skinsQueued(d, at)
    expect(due.size).toBeGreaterThan(0)
    // a job per leaf, made in this frame; none hung, none shell-closed, none of the leaves moved
    expect(workers.submits.map((s) => s.id).sort()).toEqual([...due.keys()].sort())
    expect(d.doorTears()).toMatchObject({ submitted: due.size, applied: 0, pending: due.size })
    for (const id of names) expect(hinge(item, id).children.length).toBe(before.get(id))
    let shells = 0
    d.vehicle.vehicle.traverse((o: Object3D) => {
      if (o.userData.doorShell) shells++
    })
    expect(shells).toBe(0)
    for (const id of due.keys()) expect(hinge(item, id).parent).toBe(d.vehicle.vehicle)
    for (const step of due.values()) expect(step).toBeGreaterThanOrEqual(at + DOOR_TEAR_FRAMES)
    // and nothing is hung in the frames before the first is due
    for (let f = 0; f < DOOR_TEAR_FRAMES - 1; f++) d.update!(1 / 60)
    expect(d.doorTears()).toMatchObject({ applied: 0 })
    d.dispose?.()
  })

  it.each(['ontime', 'late'] as const)('hangs the leaves in frames N, N+1, ... in the order of their ids, the skin before the throw (worker %s)', (mode) => {
    const { item, d } = car(fakeWorkers(mode))
    const q = d.consequences()
    const at = q.now()
    // one blast on the car's side tears more than one leaf of the sedan
    blast(d, 'door_front_left')
    blast(d, 'door_rear_right')
    const due = skinsQueued(d, at)
    const ids = [...due.keys()].sort()
    expect(ids.length).toBeGreaterThan(1)
    expect(ids.map((id) => due.get(id))).toEqual(ids.map((_, k) => at + DOOR_TEAR_FRAMES + k))
    const hungAt = new Map<string, number>()
    const goneAt = new Map<string, number>()
    const children = new Map(ids.map((id) => [id, hinge(item, id).children.length]))
    for (let f = 0; f < DOOR_TEAR_FRAMES + ids.length + 4; f++) {
      const now = q.now()
      d.update!(1 / 60)
      for (const id of ids) {
        if (!hungAt.has(id) && hinge(item, id).children.length > children.get(id)!) hungAt.set(id, now)
        if (!goneAt.has(id) && hinge(item, id).parent !== d.vehicle.vehicle) goneAt.set(id, now)
      }
    }
    for (const id of ids) {
      expect(hungAt.get(id)).toBe(due.get(id))
      // the throw is queued the step after the skin, in the first step with room (the next leaf's skin shares it)
      const fling = q.schedule().find((e) => e.kind === 'fling' && e.key === id)!
      expect(fling.step).toBeGreaterThan(due.get(id)!)
      expect(fling.step).toBeLessThanOrEqual(due.get(id)! + 3)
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

describe('the cut after the dent, with a worker, without one, and in the frame', () => {
  it('gives the same body and the same pieces on time, late (the kernel on the main thread) and with the cut done in the step as before', () => {
    const run = (workers: WorkerCoordinator | undefined, tearFrames?: number) => {
      const { item, d } = car(workers, tearFrames)
      const at = d.consequences().now()
      blast(d)
      blast(d, 'door_rear_right')
      const ids = [...skinsQueued(d, at).keys()].sort()
      drain(d)
      return { item, d, ids, geometry: undefined as unknown }
    }
    const ontime = fakeWorkers('ontime')
    const late = fakeWorkers('late')
    const a = run(ontime)
    const b = run(late)
    const none = run(undefined)
    const legacy = run(undefined, 0)
    // two blasts on two sides: the leaves share the meshes of the body, and each is cut on what the ones before it left
    expect(a.ids.length).toBeGreaterThan(1)
    expect(b.ids).toEqual(a.ids)
    expect(none.ids).toEqual(a.ids)
    // the legacy step cuts the same leaves, but with no job (`tearFrames: 0`)
    expect(legacy.d.doorTears()).toMatchObject({ submitted: 0 })
    expect(ontime.answered).toBe(a.ids.length)
    expect(late.answered).toBe(0)
    expect(a.d.doorTears()).toMatchObject({ applied: a.ids.length, fallback: 0 })
    expect(b.d.doorTears()).toMatchObject({ applied: a.ids.length, fallback: a.ids.length })
    // the second blast dents the body under the first one's waiting cut: that one is made again
    expect(none.d.doorTears()).toMatchObject({ applied: a.ids.length, fallback: a.ids.length })
    expect(none.d.doorTears()!.submitted).toBe(a.ids.length + none.d.doorTears()!.redone)
    const ga = geometryOf(a.item, a.d, a.ids)
    expect(geometryOf(b.item, b.d, b.ids)).toEqual(ga)
    expect(geometryOf(none.item, none.d, none.ids)).toEqual(ga)
    expect(geometryOf(legacy.item, legacy.d, a.ids)).toEqual(ga)
    for (const r of [a, b, none, legacy]) r.d.dispose?.()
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

describe('a cut that waits for its frame', () => {
  it('is dropped and made again when a second blast dents the body under it, and every leaf still leaves with nothing leaked', () => {
    const workers = fakeWorkers('ontime')
    const { item, d } = car(workers)
    const watch = watchGeometries(item.root)
    const q = d.consequences()
    const at = q.now()
    blast(d, 'door_front_left')
    const first = skinsQueued(d, at)
    for (let f = 0; f < 5; f++) d.update!(1 / 60)
    // a blast that tears nothing but dents the body under the cut waiting
    d.hit({ type: 'blunt', point: d.partWorldCenter('hood'), energy: 9000, radius: 0.3 })
    for (let f = 0; f < 3; f++) d.update!(1 / 60)
    const secondAt = q.now()
    expect(d.doorTears()).toMatchObject({ applied: 0 })
    drain(d)
    const stats = d.doorTears()!
    // the cut of the first blast was not hung from the first snapshot: it was made again, from a body the second dent had left
    expect(stats.redone).toBeGreaterThanOrEqual(first.size)
    expect(stats.submitted).toBeGreaterThanOrEqual(first.size * 2)
    expect(stats.applied).toBe(first.size)
    expect(workers.cancelled + stats.applied).toBeGreaterThanOrEqual(stats.submitted - stats.redone + stats.redone)
    for (const id of first.keys()) {
      expect(hinge(item, id).parent).not.toBe(d.vehicle.vehicle)
      expect(hinge(item, id).children.length).toBeGreaterThan(1)
    }
    // the leaves left later than the first fixed frame, and later than the second dent
    const skin = q.schedule().filter((e) => e.kind === 'skin' && e.queued >= secondAt - 3)
    for (const e of skin) expect(e.step).toBeGreaterThan(secondAt)
    expect(watch.orphans()).toEqual([])
    d.dispose?.()
  })

  it('is dropped with the vehicle: nothing is hung or left over when it is disposed before its frame', () => {
    const workers = fakeWorkers('ontime')
    const { item, d } = car(workers)
    const watch = watchGeometries(item.root)
    const at = d.consequences().now()
    blast(d)
    const due = skinsQueued(d, at)
    expect(due.size).toBeGreaterThan(0)
    const hung = new Map([...due.keys()].map((id) => [id, hinge(item, id).children.length]))
    for (let f = 0; f < 3; f++) d.update!(1 / 60)
    const dented = new Map<string, number>()
    d.vehicle.vehicle.traverse((o: Object3D) => {
      const m = o as Mesh
      if (m.isMesh && m.geometry) dented.set(m.uuid, m.geometry.attributes.position!.count)
    })
    const orphansBefore = watch.orphans()
    d.dispose?.()
    for (let f = 0; f < DOOR_TEAR_FRAMES * 3; f++) d.update?.(1 / 60)
    expect(d.doorTears()).toMatchObject({ applied: 0, pending: 0 })
    expect(workers.cancelled).toBe(due.size)
    for (const id of due.keys()) expect(hinge(item, id).children.length).toBe(hung.get(id))
    // no body was replaced by a cut, so nothing was left behind by one
    d.vehicle.vehicle.traverse((o: Object3D) => {
      const m = o as Mesh
      if (m.isMesh && m.geometry && dented.has(m.uuid)) expect(m.geometry.attributes.position!.count).toBe(dented.get(m.uuid))
    })
    expect(watch.orphans()).toEqual(orphansBefore)
  })
})
