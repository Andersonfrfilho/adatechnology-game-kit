import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { fleetHullCeilingOf, fleetHullLevelOf, fleetVehicleIds } from '@adatechnology/game-vehicles-fleet'

import { hullJobOf, hullLevelFor } from './vehicle-hulls-levels'

/** Where the fleet keeps its models' hull levels (`fleetHullLevelOf`). */
const LEVELS = join(process.cwd(), '../game-vehicles-fleet/src/data/hull-levels.json')
const IS_UPDATE = process.env.UPDATE_HULL_LEVELS === '1'

describe('the hull level of each fleet model (design 10.3)', () => {
  it('every model has one', () => {
    expect(fleetVehicleIds.filter((id) => fleetHullLevelOf(id) === undefined), 'UPDATE_HULL_LEVELS=1 writes them').toEqual([])
  })

  // UPDATE_HULL_LEVELS=1 [HULL_LEVEL_IDS=a,b]: writes the least level of each model (all of them, or the ones listed) that leaves LEVEL_HEADROOM of its ceiling free; a few minutes for the fleet
  it.skipIf(!IS_UPDATE)('writes the levels', () => {
    const ids = process.env.HULL_LEVEL_IDS ? process.env.HULL_LEVEL_IDS.split(',') : fleetVehicleIds
    const levels = JSON.parse(readFileSync(LEVELS, 'utf8')) as Record<string, number>
    for (const id of ids) {
      const ceiling = fleetHullCeilingOf(id)!
      levels[id] = hullLevelFor(hullJobOf(id, ceiling), ceiling)
    }
    const sorted = Object.fromEntries(Object.keys(levels).sort().map((id) => [id, levels[id]]))
    writeFileSync(LEVELS, `${JSON.stringify(sorted, null, 2)}\n`)
  }, 3600000)
})
