import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { BLAST_DENT_FRAME, buildVehicleItem, CONSEQUENCE_UNITS_PER_STEP, createVehicleDestructible } from '@adatechnology/game-vehicles'
import type { ConsequenceEntry } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * What a blast shows after its own frame (a door's skin hung on its hinge, its edges, its throw, the other parts it tore off) waits in the car's
 * consequence queue and runs a fixed step later (`consequence-queue.ts`): the step of every piece is decided by a table of weights, never a clock.
 */

/** The nine blasts of the room's sequence, one after another on the same car. */
const HITS = ['side_rear_left', 'hood', 'door_front_right', 'roof', 'bumper_front', 'lid', 'fender_front_left', 'bumper_rear', 'door_rear_left']
/**
 * Steps after the blast within which its last piece has run. The torn doors' result is applied `BLAST_DENT_FRAME` frames after the blast (the deadline of the
 * door-tear kind, `door-tear-kind.ts`), and the queue drains in 40 steps from there, as it did when the cut ran in the frame of the blast: the ruler counts
 * from the application of the result, not from the blast.
 */
const STEPS_AFTER_APPLY = 40
const MAX_STEPS_AFTER_BLAST = BLAST_DENT_FRAME + STEPS_AFTER_APPLY
const MAX_STEPS_TO_DRAIN_NINE = 120

function syncWorkers(): WorkerCoordinator {
  return { run<I, O>(kind: TaskKind<I, O>, input: I): Promise<O> { return Promise.resolve(kind.run(input)) }, stats: () => ({ workers: 1, kinds: [] }) } as unknown as WorkerCoordinator
}
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

function digestOf(root: Object3D): string {
  let h = 2166136261
  const mix = (v: number): void => {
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
      const arr = o.geometry.attributes[name]!.array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i]!)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) mix(index.array[i]!)
    for (const e of o.matrixWorld.elements) mix(Math.round(e * 1e5))
  })
  return `${meshes}:${h}`
}

/** Units of each step of a schedule: no step is filled past the budget, and no piece weighs more than a step holds. */
function overBudget(schedule: readonly ConsequenceEntry[]): string[] {
  const per = new Map<number, number>()
  for (const e of schedule) per.set(e.step, (per.get(e.step) ?? 0) + e.units)
  const steps = [...per].filter(([, units]) => units > CONSEQUENCE_UNITS_PER_STEP).map(([step, units]) => `step ${step}: ${units} units`)
  return [...steps, ...schedule.filter((e) => e.units > CONSEQUENCE_UNITS_PER_STEP).map((e) => `${e.kind} ${e.key}: ${e.units} units`)]
}

const blastsOf = (parts: readonly string[]): string[] => HITS.filter((h) => parts.includes(h))

describe('the consequences of a blast, a fixed step after it', () => {
  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages (`Timeout calling onTaskUpdate`)
  it.each(fleetVehicleIds)('%s: the skins cut by the workers and in the frame give the same steps, piece by piece, and the same car', async (key) => {
    const run = async (workers?: WorkerCoordinator): Promise<{ schedule: readonly ConsequenceEntry[]; digest: string }> => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, workers })
      await settle()
      const parts = d.describe().parts.map((p) => p.id)
      for (const part of blastsOf(parts).slice(0, 3)) {
        d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
        for (let f = 0; f < MAX_STEPS_AFTER_BLAST; f++) d.update!(1 / 60)
        await settle()
      }
      // the pieces' normals are smoothed over the next frames in the frame's cut, at once in the workers': the same once both are done
      for (let f = 0; f < 300; f++) d.update!(1 / 60)
      const out = { schedule: [...d.consequences().schedule()], digest: digestOf(item.root) }
      d.dispose?.()
      return out
    }
    const plain = await run()
    const cached = await run(syncWorkers())
    expect(cached.schedule).toEqual(plain.schedule)
    expect(cached.digest).toBe(plain.digest)
  })

  const stats = { pieces: 0, doors: 0, worstDelay: 0, worstDrain: 0 }
  it.each(fleetVehicleIds)('%s: every piece runs within a bounded number of steps, no step past the budget, and nine blasts in a row drain', (key) => {
    // one blast at a time: each piece runs in the steps right after its blast
    {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root })
      const q = d.consequences()
      for (const part of blastsOf(d.describe().parts.map((p) => p.id))) {
        d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
        const blast = q.now()
        let f = 0
        while (q.pending() > 0 && f < MAX_STEPS_AFTER_BLAST) {
          d.update!(1 / 60)
          f++
        }
        expect({ part, pending: q.pending() }).toEqual({ part, pending: 0 })
        // a piece queued by a piece of the same blast counts from the blast
        const mine = q.schedule().filter((e) => e.queued >= blast)
        for (const e of mine) stats.worstDelay = Math.max(stats.worstDelay, e.step - blast)
        d.update!(1 / 60)
      }
      const schedule = q.schedule()
      expect(overBudget(schedule)).toEqual([])
      stats.pieces += schedule.length
      stats.doors += schedule.filter((e) => e.kind === 'skin').length
      d.dispose?.()
    }
    // the nine blasts one a step: the queue takes them all and is empty again a bounded number of steps later
    {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root })
      const q = d.consequences()
      for (const part of blastsOf(d.describe().parts.map((p) => p.id))) {
        d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
        d.update!(1 / 60)
      }
      let f = 0
      while (q.pending() > 0 && f < MAX_STEPS_TO_DRAIN_NINE) {
        d.update!(1 / 60)
        f++
      }
      expect(q.pending()).toBe(0)
      stats.worstDrain = Math.max(stats.worstDrain, f)
      expect(overBudget(q.schedule())).toEqual([])
      d.dispose?.()
    }
  })

  it('queue pieces somewhere in the fleet (the checks above are not empty)', () => {
    console.log(`consequences: ${JSON.stringify(stats)}`)
    expect(stats.doors).toBeGreaterThan(0)
    expect(stats.pieces).toBeGreaterThan(stats.doors)
  })
})
