import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/** Frames between two blasts: each frame gives the event loop a turn, as a frame of the game does, so a job made in it comes back before the next. */
const GAP = 5

/**
 * The bytes of every mesh of the car, skins, pieces and grains: what the cut made. Not where the loose pieces lie: the grains and torn leaves a run of
 * blasts throws come to rest elsewhere from car to car even when the job is only made 30 still frames after a cut (the skins they carry are the same bytes).
 */
function digestOf(root: Object3D): string {
  let h = 2166136261
  const mix = (v: number) => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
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
  })
  return `${meshes}:${h}`
}

/** A coordinator with one worker that answers each job on this thread, as the worker would (the bytes are the kernel's either way). */
function syncWorkers(): WorkerCoordinator {
  return {
    run<I, O>(kind: TaskKind<I, O>, input: I): Promise<O> {
      return Promise.resolve(kind.run(input))
    },
    stats: () => ({ workers: 1, kinds: [] }),
  } as unknown as WorkerCoordinator
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the doors torn one blast after another take the skins cut over what the doors before them left (CLAUDE.md §14)', () => {
  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages (`Timeout calling onTaskUpdate`)
  const single: Record<string, number> = {}
  it.each(fleetVehicleIds)('%s: every door torn alone by its blast comes from the cache, and the car ends bit for bit as the doors cut in the frame', async (key) => {
    const car = async (workers?: WorkerCoordinator) => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, workers })
      await settle()
      return { item, d }
    }
    const plain = await car()
    const cached = await car(syncWorkers())
    const doors = cached.d
      .describe()
      .parts.map((p) => p.id)
      .filter((id) => id.startsWith('door_'))
    single[key] = 0
    for (const door of doors) {
      const was = cached.d.doorSkinCache()!
      for (const X of [plain, cached]) X.d.hit({ type: 'explosive', point: X.d.partWorldCenter(door), energy: 400000, radius: 3 })
      for (let frame = 0; frame < GAP; frame++) {
        for (const X of [plain, cached]) X.d.update!(1 / 60)
        await settle()
      }
      const now = cached.d.doorSkinCache()!
      // a blast that tore one door or lid alone: the body stood still since the one before it, so its skin was cut ahead over the body as it stands
      // (a part the job does not cut, like the gate of a bed, is the only miss left); two torn in one blast leave the second to be cut in the frame
      if (now.cached + now.fallback - was.cached - was.fallback !== 1) continue
      single[key]++
      const missed = Object.entries(now.reasons).filter(([reason, n]) => reason !== 'no-door' && n !== (was.reasons[reason] ?? 0))
      expect({ door, missed }).toEqual({ door, missed: [] })
    }
    // the pieces' normals are smoothed over the next frames in the frame's cut, at once in the workers': the same once both are done
    for (let frame = 0; frame < 300; frame++) for (const X of [plain, cached]) X.d.update!(1 / 60)
    expect(digestOf(cached.item.root)).toBe(digestOf(plain.item.root))
    cached.d.dispose?.()
    plain.d.dispose?.()
  }, 120000)

  it('tears doors one blast at a time on most cars with doors (the check above is not empty)', () => {
    const withDoors = Object.values(single).filter((n) => n > 0).length
    expect(withDoors).toBeGreaterThan(20)
  })
})
