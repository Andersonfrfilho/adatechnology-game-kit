import { describe, expect, it } from 'vitest'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A blast decides which doors it tears off before its dent (`doorsTornBy`), so a torn door takes the skin the workers cut ahead of time. The decision has to be
 * the one the blast then plays: `tearForecast().wrong` counts every door torn but not decided, or decided but not torn.
 */

/** The coordinator answering in the same task: the job's answer is ready once the promise settles. */
function syncWorkers(): WorkerCoordinator {
  return { run<I, O>(kind: TaskKind<I, O>, input: I): Promise<O> { return Promise.resolve(kind.run(input)) }, stats: () => ({ workers: 1, kinds: [] }) } as unknown as WorkerCoordinator
}
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
/** The nine blasts of the room's sequence, one after another on the same car. */
const HITS = ['side_rear_left', 'hood', 'door_front_right', 'roof', 'bumper_front', 'lid', 'fender_front_left', 'bumper_rear', 'door_rear_left']

describe('the doors a blast tears off, decided before its dent', () => {
  let torn = 0
  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages (`Timeout calling onTaskUpdate`)
  it.each(fleetVehicleIds)('%s: match the doors it tears off, door by door and at two charges', (key) => {
    for (const energy of [400000, 60000]) {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root })
      const targets = d.describe().parts.map((p) => p.id).filter((id) => id.startsWith('door_') || id === 'roof' || id === 'hood')
      for (const part of targets) {
        d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy, radius: 3 })
        d.update!(1 / 60)
      }
      const t = d.tearForecast()
      expect({ energy, blasts: t.blasts, wrong: t.wrong }).toEqual({ energy, blasts: targets.length, wrong: 0 })
      torn += t.doors
      d.dispose?.()
    }
  })

  it('tear doors off somewhere in the fleet (the check above is not empty)', () => {
    expect(torn).toBeGreaterThan(0)
  })

  it('match on the nine blasts in a row, and each torn door takes the skin cut ahead of time after the car stood still', async () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers: syncWorkers() })
    await settle()
    for (const part of HITS) {
      d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
      // 40 frames still: the cache answers again for the body as the blast left it
      for (let f = 0; f < 40; f++) {
        d.update!(1 / 60)
        if (f % 10 === 0) await settle()
      }
      await settle()
    }
    const t = d.tearForecast()
    const cache = d.doorSkinCache()!
    expect(t).toMatchObject({ blasts: HITS.length, wrong: 0 })
    expect(t.doors).toBeGreaterThan(0)
    // every door torn off took its cut from the workers
    expect({ cached: cache.cached, fallback: cache.fallback }).toEqual({ cached: t.doors, fallback: 0 })
    d.dispose?.()
  }, 600000)
})
