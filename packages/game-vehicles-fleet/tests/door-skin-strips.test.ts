import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/** Frames between two blasts: each frame gives the event loop a turn, as a frame of the game does, so a job made in it comes back before the next. */
const GAP = 5
/** The angle a strip is creased at when it is cut (`door-open.ts`'s `STRIP_SMOOTH_DEG`): the cuts of `cutStripOverDoor`, and only those. */
const STRIP_DEG = 180
/** `cutStripOverDoor` cuts a strip three times: the part over the door, the part after it and the strip in place. */
const CUTS_PER_STRIP = 3

/** The bytes of every mesh of the car, as `door-skin-resubmit.test.ts` reads them. */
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
      const arr = o.geometry.attributes[name]!.array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i] as number)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) mix(index.array[i] as number)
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

describe('a door torn from the cache takes the strips along the side as the job cut them (CLAUDE.md §14)', () => {
  // the strips taken from the cache, per car
  const spared: Record<string, number> = {}
  it.each(fleetVehicleIds)('%s: every strip taken from the cache is a cut the frame does not make, and the car ends bit for bit as the doors cut in the frame', async (key) => {
    const car = async (workers?: WorkerCoordinator) => {
      const kit = makeFleetKit('en')
      const cutMesh = kit.cutMesh.bind(kit)
      const counter = { strips: 0 }
      kit.cutMesh = ((...args: Parameters<typeof kit.cutMesh>) => {
        if (args[2] === STRIP_DEG) counter.strips++
        return cutMesh(...args)
      }) as typeof kit.cutMesh
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, workers })
      await settle()
      return { item, d, counter }
    }
    const plain = await car()
    const cached = await car(syncWorkers())
    const doors = cached.d
      .describe()
      .parts.map((p) => p.id)
      .filter((id) => id.startsWith('door_'))
    spared[key] = 0
    for (const door of doors) {
      const was = cached.d.doorSkinCache()!
      for (const X of [plain, cached]) {
        X.counter.strips = 0
        X.d.hit({ type: 'explosive', point: X.d.partWorldCenter(door), energy: 400000, radius: 3 })
      }
      const now = cached.d.doorSkinCache()!
      // the frame cut the strips the cache did not hold (a blast dents a strip, or moves it with the body, before it tears the door)
      const taken = now.strips.cached - was.strips.cached
      expect({ door, strips: cached.counter.strips }).toEqual({ door, strips: plain.counter.strips - CUTS_PER_STRIP * taken })
      spared[key] += taken
      for (let frame = 0; frame < GAP; frame++) {
        for (const X of [plain, cached]) X.d.update!(1 / 60)
        await settle()
      }
    }
    for (let frame = 0; frame < 300; frame++) for (const X of [plain, cached]) X.d.update!(1 / 60)
    expect(digestOf(cached.item.root)).toBe(digestOf(plain.item.root))
    cached.d.dispose?.()
    plain.d.dispose?.()
  }, 120000)

  it('takes strips from the cache on most cars with doors (the check above is not empty)', () => {
    expect(Object.values(spared).filter((n) => n > 0).length).toBeGreaterThan(20)
  })
})
