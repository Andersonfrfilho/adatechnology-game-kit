import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible, createVehicleKit } from '@adatechnology/game-vehicles'
import { cutDoorSkins, doorSkinKind } from '@adatechnology/game-vehicles/worker-kinds'
import type { DoorSkinJob } from '@adatechnology/game-vehicles/worker-kinds'
import { installFleet } from '@adatechnology/game-vehicles-fleet'
import { checkTaskKind } from '@adatechnology/game-workers'
import { nodeSpawn } from '@adatechnology/game-workers/node'

import { fakeDocument } from './fake-dom'

/** The jobs a car sends to the cut of its doors' skins, caught before any worker. */
function jobsOf(model: string, dent: boolean): DoorSkinJob[] {
  const kit = createVehicleKit({ THREE, document: fakeDocument })
  installFleet(kit)
  const item = buildVehicleItem(kit, model)
  const jobs: DoorSkinJob[] = []
  const workers = {
    run<I, O>(_kind: TaskKind<I, O>, input: I): Promise<O> {
      jobs.push(input as unknown as DoorSkinJob)
      return new Promise<O>(() => undefined)
    },
    stats: () => ({ workers: 1, kinds: [] }),
  } as unknown as WorkerCoordinator
  const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root, workers })
  if (dent) {
    d.hit({ type: 'blunt', point: d.partWorldCenter('door_front_left'), energy: 4000, radius: 0.2 })
    for (let frame = 0; frame < 40; frame++) d.update!(1 / 60)
  }
  return jobs
}

describe('the cut of the doors’ skins in a worker (CLAUDE.md §14)', () => {
  it('gives in a worker_threads worker the same bytes as on the main thread, for a sedan as built and once dented', async () => {
    const jobs = [...jobsOf('midsize_sedan', false), ...jobsOf('midsize_sedan', true).slice(1)]
    expect(jobs.length).toBe(2)
    expect(cutDoorSkins(jobs[0]!).doors.some((door) => door.cuts.length > 0)).toBe(true)
    const report = await checkTaskKind(doorSkinKind, jobs, [nodeSpawn(new URL('./fixtures/door-skin-worker.mjs', import.meta.url))])
    expect(report.problems).toEqual([])
  }, 180000)

  it('is a kind of the build lane that keeps waiting, with the schedule of the kit', () => {
    expect(doorSkinKind).toMatchObject({ id: 'vehicles.door-skin', lane: 'build', late: 'keep-waiting', priority: 110 })
  })
})
