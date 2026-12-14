import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { delayedWorkers } from './helpers/delayed-workers'
import { makeFleetKit } from './helpers/kit'

/**
 * A blast decides which doors it tears off before its dent (`doorsTornBy`), so a torn door takes the skin the workers cut ahead of time. The decision has to be
 * the one the blast then plays: `tearForecast().wrong` counts every door torn but not decided, or decided but not torn.
 */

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

  it('match on the nine blasts in a row, and each torn door takes the skin its job cut, applied within the job\'s deadline', () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    // a worker that answers the frame after the job was made, well inside the deadline (`latencyFrames`) the car gives it
    let frame = 0
    const workers = delayedWorkers(1, () => frame)
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers })
    for (const part of HITS) {
      d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
      // 40 frames still: the job of the blast is applied (its deadline is `BLAST_DENT_FRAME`, 12) before the next blast
      for (let f = 0; f < 40; f++) {
        frame++
        d.update!(1 / 60)
      }
    }
    const t = d.tearForecast()
    const tears = d.doorTears()!
    expect(t).toMatchObject({ blasts: HITS.length, wrong: 0 })
    expect(t.doors).toBeGreaterThan(0)
    // every door torn off took its cut from the worker's answer, applied on time: none made by this thread, none late, none waiting
    expect({ applied: tears.applied, fallback: tears.fallback, late: tears.late, stale: tears.stale, pending: tears.pending }).toEqual({ applied: t.doors, fallback: 0, late: 0, stale: 0, pending: 0 })
    expect(workers.delayed).toMatchObject({ late: 0, mainRuns: 0 })
    expect(workers.delayed.taken).toBeGreaterThan(0)
    d.dispose?.()
  }, 600000)
})
