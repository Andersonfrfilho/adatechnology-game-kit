import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { ConsequenceEntry } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { delayedWorkers } from './helpers/delayed-workers'
import { makeFleetKit } from './helpers/kit'
import { flyingParticles } from './helpers/particles'

/**
 * The same blast gives the same steps and the same car whoever cuts it (CLAUDE.md §14): a worker on time, a worker late, or no coordinator at all. The steps a car with no coordinator
 * adds (the slices of the kernel it runs here: `shapeDent`) are its own work, not a frame anything else waits for.
 */

function digestOf(root: Object3D, particles: ReadonlySet<Object3D>): string {
  let h = 2166136261
  const mix = (v: number) => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
  root.traverse((obj) => {
    const o = obj as Mesh
    if (!o.isMesh || !o.geometry || particles.has(o)) return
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

type Way = 'on time' | 'late' | 'none'

/** One blast on the roof (it tears the front doors off and dents the body), then 80 frames: what the queue gave it, relative to the blast's step, and the car it left. */
function blast(way: Way, key: string): { schedule: Array<Omit<ConsequenceEntry, 'queued'> & { queued: number }>; digest: string } {
  let frame = 0
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, key)
  const workers = way === 'none' ? undefined : delayedWorkers(way === 'late' ? Number.POSITIVE_INFINITY : 1, () => frame)
  const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, ...(workers ? { workers } : {}) })
  d.hit({ type: 'explosive', point: d.partWorldCenter('roof'), energy: 600000, radius: 6 })
  const q = d.consequences()
  const blastStep = q.now()
  for (let f = 0; f < 80; f++) {
    frame++
    d.update!(1 / 60)
  }
  const schedule = q
    .schedule()
    .filter((e) => e.queued >= blastStep && e.kind !== 'shapeDent')
    .map((e) => ({ ...e, queued: e.queued - blastStep, step: e.step - blastStep }))
  const digest = digestOf(item.root, flyingParticles(item.vehicle))
  d.dispose?.()
  return { schedule, digest }
}

describe('the same blast gives the same steps and the same car, whoever cuts it (CLAUDE.md §14)', () => {
  it('a worker late does not change what a worker on time gave: the weight of the dent is the table\'s, not the time of the answer', () => {
    const onTime = blast('on time', 'midsize_sedan')
    const late = blast('late', 'midsize_sedan')
    expect(late.schedule).toEqual(onTime.schedule)
    expect(late.schedule.some((e) => e.kind === 'dent' && e.key === 'meshes')).toBe(true)
    expect(late.digest).toBe(onTime.digest)
  }, 120000)

  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages (`Timeout calling onTaskUpdate`)
  it.each(fleetVehicleIds)('%s: with no coordinator the leaves, the dent and the throws are in the frames and the car is the bytes of the worker\'s', (key) => {
    const worker = blast('on time', key)
    const plain = blast('none', key)
    expect(plain.schedule).toEqual(worker.schedule)
    expect(plain.digest).toBe(worker.digest)
  }, 120000)
})
