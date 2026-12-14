import { describe, expect, it } from 'vitest'
import type { TaskHandle, TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'
import { DT, SCENARIOS } from './helpers/tear-scenarios'

/**
 * One blast, one job per car (CLAUDE.md §14, `vehicles.door-tear`): the snapshot is taken once, after everything the blast does to the body has been applied or is in the job, so the job is
 * never made again (`stale` 0, no cancel, no second submit). The guard walks the fleet through the tear entries of `tear-deferral` with a worker that answers at once.
 */
function countingWorkers(): WorkerCoordinator & { submits: number; cancels: number } {
  const self = {
    submits: 0,
    cancels: 0,
    submit<I, O>(kind: TaskKind<I, O>, input: I, at?: { frame?: number; latencyFrames?: number }): TaskHandle<O> {
      self.submits++
      const value = kind.run(structuredClone(input))
      return {
        dueFrame: (at?.frame ?? 0) + (at?.latencyFrames ?? 1),
        ready: true,
        collect: () => value,
        promise: new Promise<O>(() => undefined),
        source: 'worker',
        cancel: () => void self.cancels++,
      } as TaskHandle<O>
    },
    run: () => new Promise<never>(() => undefined),
    stats: () => ({ workers: 1, kinds: [] }),
  }
  return self as unknown as WorkerCoordinator & { submits: number; cancels: number }
}

const ids: readonly string[] = fleetVehicleIds

/** One model blocks the worker for about a second and the fleet for over a minute: between models the event loop reads vitest's reply to `onTaskUpdate` (60 s RPC timer). */
const yieldToRunner = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('a blast makes one job per car and never makes it again', () => {
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(`${name}: the whole fleet (${ids.length} models) has no job made again (stale: 0)`, async () => {
      const faults: string[] = []
      let jobs = 0
      for (const model of ids) {
        const kit = makeFleetKit('en')
        const item = buildVehicleItem(kit, model)
        const workers = countingWorkers()
        const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root, workers })
        const part = (role: string): string | undefined => d.model.parts.find((p) => p.role === role)?.id
        const update = (steps: number): void => {
          for (let i = 0; i < steps; i++) d.update!(DT)
        }
        scenario({ kit, d, act: (_, run) => run(), update, part })
        update(60)
        const s = d.doorTears()!
        jobs += s.submitted
        // a leaf torn by a later wave of the same fire (a lid, a cascade) is a job of its own, carrying the leaves still waiting (`redone`); what is never allowed is a job dropped because the body changed under it (`stale`)
        if (s.stale) faults.push(`${model}: submitted ${s.submitted}, stale ${s.stale}, redone ${s.redone}, cancelled ${workers.cancels}`)
        d.dispose?.()
        await yieldToRunner()
      }
      expect(faults).toEqual([])
      if (name !== 'kit blast (afterBlast)') expect(jobs, `${name} submitted no job anywhere in the fleet`).toBeGreaterThan(0)
    }, 600000)
  }

  it('one explosive blast on a car is one job: submitted once, never cancelled, never made again, over the whole fleet', async () => {
    const faults: string[] = []
    let jobs = 0
    for (const model of ids) {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, model)
      const workers = countingWorkers()
      const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root, workers })
      const door = d.model.parts.find((p) => p.role === 'door')?.id
      if (!door) continue
      d.hit({ type: 'explosive', point: d.partWorldCenter(door), energy: 400000, radius: 3 })
      for (let i = 0; i < 90; i++) d.update!(DT)
      const s = d.doorTears()!
      jobs += s.submitted
      if (s.submitted > 1 || s.stale || s.redone || workers.cancels || workers.submits !== s.submitted) faults.push(`${model}: submitted ${s.submitted} (coordinator ${workers.submits}), stale ${s.stale}, redone ${s.redone}, cancelled ${workers.cancels}`)
      d.dispose?.()
      await yieldToRunner()
    }
    expect(faults).toEqual([])
    expect(jobs).toBeGreaterThan(0)
  }, 600000)

  it('a leaf outside the job (a bed\'s gate) torn and cut while the job is in flight does not make it again, its cut waits for the job\'s last change of the body', async () => {
    const faults: string[] = []
    for (const model of ids) {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, model)
      const workers = countingWorkers()
      const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root, workers })
      // the walk of `hit explosive`: a blast at a door, then at the lid (a bed's gate is cut on the body too, a leaf the job has no spec for)
      for (const role of ['door', 'lid']) {
        const id = d.model.parts.find((p) => p.role === role)?.id
        if (id) d.hit({ type: 'explosive', point: d.partWorldCenter(id), energy: 400000, radius: 3 })
      }
      for (let i = 0; i < 90; i++) d.update!(DT)
      const s = d.doorTears()!
      if (s.stale || workers.cancels) faults.push(`${model}: submitted ${s.submitted}, stale ${s.stale}, redone ${s.redone}, cancelled ${workers.cancels}`)
      d.dispose?.()
      await yieldToRunner()
    }
    expect(faults).toEqual([])
  }, 600000)
})
