import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

const HITS = ['side_rear_left', 'hood', 'door_front_right', 'roof', 'bumper_front', 'lid', 'fender_front_left', 'bumper_rear', 'door_rear_left']

function digestOf(root: Object3D): string {
  let h = 2166136261
  const mix = (v: number) => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
  // the scene as drawn: a part the car moved since the last frame's matrices were made is read where it is, whichever path made them last
  root.updateMatrixWorld(true)
  root.traverse((obj) => {
    const o = obj as Mesh
    if (!o.isMesh || !o.geometry) return
    meshes++
    mix(o.visible ? 1 : 0)
    for (const name of Object.keys(o.geometry.attributes).sort()) {
      const arr = o.geometry.attributes[name].array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i] as number)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) mix(index.array[i])
    for (const e of o.matrixWorld.elements) mix(Math.round(e * 1e5))
  })
  return `${meshes}:${h}`
}

/** A coordinator with one worker that answers each job on this thread, as the worker would (the bytes are the kernel's either way). */
function syncWorkers(): WorkerCoordinator & { jobs: number } {
  const self = {
    jobs: 0,
    run<I, O>(kind: TaskKind<I, O>, input: I): Promise<O> {
      self.jobs++
      return Promise.resolve(kind.run(input))
    },
    stats: () => ({ workers: 1, kinds: [] }),
  }
  return self as unknown as WorkerCoordinator & { jobs: number }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the doors’ skins cut ahead of time in a worker (CLAUDE.md §14)', () => {
  it('open the doors and leave the sedan torn by nine blasts with the same geometry as the skins cut in the frame', async () => {
    const DOORS = ['door_front_left', 'door_rear_right', 'door_rear_left', 'door_front_right']
    const car = async (workers?: WorkerCoordinator) => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, 'midsize_sedan')
      const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers })
      await settle()
      return { item, d }
    }
    const plain = await car()
    const workers = syncWorkers()
    const cached = await car(workers)
    expect(cached.d.doorSkinCache()).toMatchObject({ submitted: 1, ready: true })
    // opened one after another, each door's skin comes from the cache, cut over what the doors before it left on the body; a door beside one already
    // open is cut in the frame (what its neighbour's cut left at the seam reaches into it, and the job cut it whole)
    for (const id of DOORS) {
      for (const X of [plain, cached]) {
        X.item.root.getObjectByName(id)!.rotation.y = 0.6
        X.d.update!(1 / 60)
      }
      expect(digestOf(cached.item.root)).toBe(digestOf(plain.item.root))
    }
    expect(cached.d.doorSkinCache()).toMatchObject({ cached: 2, fallback: 2, reasons: { changed: 2 } })
    // a blast dents the body before it tears what it tears: the cut is made in the frame (the miss counted), on the same geometry
    for (const part of HITS) for (const X of [plain, cached]) X.d.hit({ type: 'explosive', point: X.d.partWorldCenter(part), energy: 400000, radius: 3 })
    for (let frame = 0; frame < 600; frame++) for (const X of [plain, cached]) X.d.update!(1 / 60)
    expect(digestOf(cached.item.root)).toBe(digestOf(plain.item.root))
    expect(cached.d.doorSkinCache()!.bytes).toBeGreaterThan(0)
    cached.d.dispose?.()
    expect(cached.d.doorSkinCache()!.bytes).toBe(0)
  }, 120000)

  it('a dent on the body cuts the doors again once the body stands still', async () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const workers = syncWorkers()
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers })
    await settle()
    expect(d.doorSkinCache()!.ready).toBe(true)
    d.hit({ type: 'blunt', point: d.partWorldCenter('door_front_left'), energy: 4000, radius: 0.2 })
    d.update!(1 / 60)
    await settle()
    expect(d.doorSkinCache()!.submitted).toBe(1)
    for (let frame = 0; frame < 40; frame++) d.update!(1 / 60)
    await settle()
    expect(d.doorSkinCache()).toMatchObject({ submitted: 2, ready: true })
    expect(workers.jobs).toBe(2)
  }, 120000)

  it('a car built before its host attached takes the coordinator in its next frame and cuts the doors ahead of time from then on', async () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const workers = syncWorkers()
    const lent: { host?: WorkerCoordinator } = {}
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers: () => lent.host })
    d.update!(1 / 60)
    expect(d.doorSkinCache()).toBeNull()
    lent.host = workers
    d.update!(1 / 60)
    await settle()
    expect(d.doorSkinCache()).toMatchObject({ submitted: 1, ready: true })
    item.root.getObjectByName('door_front_left')!.rotation.y = 0.6
    d.update!(1 / 60)
    expect(d.doorSkinCache()).toMatchObject({ cached: 1, fallback: 0 })
  }, 120000)

  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages (`Timeout calling onTaskUpdate`)
  const lidsCached: Record<string, number> = {}
  it.each(fleetVehicleIds)('%s: the rear leaf opened with the skin the workers cut is the leaf cut in the frame, bit for bit', async (key) => {
    const car = async (workers?: WorkerCoordinator) => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, workers })
      await settle()
      return { item, d }
    }
    const plain = await car()
    const cached = await car(syncWorkers())
    const id = 'lid'
    // a model with no leaf to open (the plate is made where the model draws a skin to open) has nothing to compare
    if (!plain.item.root.getObjectByName(id)) return
    for (const X of [plain, cached]) {
      X.item.root.getObjectByName(id)!.rotation.y = 0.6
      X.d.update!(1 / 60)
    }
    // the pieces' normals are smoothed over the next frames in the frame's cut, at once in the workers': the same once both are done
    for (let frame = 0; frame < 300; frame++) for (const X of [plain, cached]) X.d.update!(1 / 60)
    expect(digestOf(cached.item.root)).toBe(digestOf(plain.item.root))
    const stats = cached.d.doorSkinCache()!
    lidsCached[key] = stats.cached
    // a lid taken from the cache or cut in the frame for a reason the cache counts (the gate of a bed, a body the job read otherwise)
    expect(stats.cached + stats.fallback).toBeGreaterThanOrEqual(1)
    cached.d.dispose?.()
    plain.d.dispose?.()
  }, 120000)

  it('takes the rear leaf from the cache on most of the fleet (the check above is not empty)', () => {
    const taken = Object.values(lidsCached).filter((n) => n > 0).length
    expect(taken).toBeGreaterThan(Object.keys(lidsCached).length / 2)
  })
})
