import { describe, expect, it } from 'vitest'
import type { TaskHandle, TaskKind, WorkerCoordinator, WorkerResultSource } from '@adatechnology/game-contracts'
import { DOOR_TEAR_FRAMES, buildVehicleItem, createVehicleDestructible } from '../src'
import { makeKit } from './helpers/kit'

/**
 * The blast of a tank lit by fire (handled by `update`, `afterBlast`): in the frame of the flash no skin is cut. A leaf it tears gets the cut of a blast hit's, a job
 * of the `sim` lane hung `DOOR_TEAR_FRAMES` later and thrown the frame after (none of the models checked tears one this way today: the doors stay on their hinges).
 */
function fakeWorkers(): WorkerCoordinator & { submits: number } {
  const self = {
    submits: 0,
    submit<I, O>(kind: TaskKind<I, O>, input: I, at?: { frame?: number; latencyFrames?: number }): TaskHandle<O> {
      self.submits++
      const due = (at?.frame ?? 0) + (at?.latencyFrames ?? 1)
      const early = kind.run(structuredClone(input))
      return { dueFrame: due, collect: () => early, promise: Promise.resolve(early), source: 'worker' as WorkerResultSource, cancel: () => undefined } as unknown as TaskHandle<O>
    },
    run: () => new Promise<never>(() => undefined),
    stats: () => ({ workers: 1, kinds: [] }),
  }
  return self as unknown as WorkerCoordinator & { submits: number }
}

describe('the blast of a tank lit by fire, cut after the flash', () => {
  it('cuts no skin in the frame of the flash', () => {
    const kit = makeKit()
    const item = buildVehicleItem(kit, 'proto')
    const workers = fakeWorkers()
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_tear_tank', frame: item.root, workers })
    const q = d.consequences()
    const t = d.partWorldCenter('fuel_tank')
    const spec = d.describe().parts.find((p) => p.id === 'fuel_tank')!
    const low = t[1] - (spec.shape.kind === 'box' ? spec.shape.size[1] / 2 - 0.02 : 0)
    d.hit({ type: 'ballistic', point: [t[0], low, t[2]], direction: [0, 0, -1], energy: 600, caliber: 9 })
    let flash = -1
    for (let i = 0; i < 2000 && flash < 0; i++) {
      d.hit({ type: 'fire', point: t, temperature: 900, radius: 0.5, duration: 0.05 })
      const at = q.now()
      d.update!(1 / 60)
      if (d.vehicle.exploded) flash = at
    }
    expect(flash).toBeGreaterThanOrEqual(0)
    // `afterBlast` leaves the doors on their hinges (their joints are marked done by the blast itself): the update of the flash cuts no skin, and whatever a
    // tank blast does tear is queued behind the cut in a fixed frame, never cut in that update
    const skins = q.schedule().filter((e) => e.kind === 'skin' && e.queued >= flash)
    expect(d.doorTears()).toMatchObject({ submitted: skins.length, applied: 0 })
    expect(workers.submits).toBe(skins.length)
    skins.forEach((e) => expect(e.step).toBeGreaterThanOrEqual(flash + DOOR_TEAR_FRAMES))
    expect(q.schedule().filter((e) => e.kind === 'fling' && e.queued >= flash && skins.some((s) => s.key === e.key))).toEqual([])
    let f = 0
    while ((q.pending() > 0 || d.doorTears()!.pending > 0) && f++ < 400) d.update!(1 / 60)
    expect(d.doorTears()).toMatchObject({ applied: skins.length, pending: 0 })
    for (const e of skins) expect(q.schedule().find((x) => x.kind === 'fling' && x.key === e.key)!.step).toBeGreaterThan(e.step)
    d.dispose?.()
  })
})
