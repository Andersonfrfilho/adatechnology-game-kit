import { describe, expect, it } from 'vitest'
import type { TaskHandle, TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { BLAST_DENT_FRAME, buildVehicleItem, createVehicleDestructible, doorTearKind } from '@adatechnology/game-vehicles'
import { delayedWorkers } from './helpers/delayed-workers'
import { makeFleetKit } from './helpers/kit'

describe('the deadline the job of a blast is given is the frame its gate takes the answer in', () => {
  it('is the kind\'s own latency, with no other number at the call, and the gate reads it in that frame', () => {
    const submits: Array<{ frame: number; latency: number }> = []
    const reads: number[] = []
    let frame = 0
    // the frame of the queue, which `submit` is given and the gate reads in
    let stepOf = (): number => 0
    const inner = delayedWorkers(1, () => frame)
    const workers = {
      ...inner,
      submit<I, O>(kind: TaskKind<I, O>, input: I, at?: { frame?: number; latencyFrames?: number }): TaskHandle<O> {
        submits.push({ frame: at?.frame ?? stepOf(), latency: at?.latencyFrames ?? kind.latencyFrames ?? 1 })
        const handle = inner.submit(kind, input, at)
        return new Proxy(handle, {
          get(target, prop) {
            if (prop === 'ready') reads.push(stepOf())
            const v = Reflect.get(target, prop) as unknown
            return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
          },
        })
      },
    } as unknown as WorkerCoordinator
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers })
    stepOf = () => d.consequences().now()
    d.hit({ type: 'explosive', point: d.partWorldCenter('roof'), energy: 600000, radius: 6 })
    for (let f = 0; f < 40; f++) {
      frame++
      d.update!(1 / 60)
    }
    expect(submits).toHaveLength(1)
    // one source of truth: the kind's, and the dent is hung the frame after the gate took the answer
    expect(submits[0]!.latency).toBe(doorTearKind.latencyFrames)
    expect(BLAST_DENT_FRAME).toBe(doorTearKind.latencyFrames! + 1)
    expect(reads[0]).toBe(submits[0]!.frame + submits[0]!.latency)
    d.dispose?.()
  })
})
