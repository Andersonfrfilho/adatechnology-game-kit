import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every door of every vehicle of the fleet opens alone. The room makes one leaf of each opening clip and the hand takes it by its first part, so a single
 * clip moving all the doors was one leaf led by the front left door: the eye on any other door opened nothing, or swung all four with the hand across the
 * car. Each door has its own clip, moving that door and nothing else. No vehicle is named here.
 */

type Clip = { id: string; keys: Array<{ parts: Record<string, unknown> }> }

describe('the doors of the fleet', () => {
  it('each door has its own opening and closing clip, moving only that door', () => {
    const kit = makeFleetKit()
    const wrong: string[] = []
    let doors = 0
    for (const key of fleetVehicleIds) {
      const item = buildVehicleItem(kit, key)
      const clips = (createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root }) as unknown as { animations(): Clip[] }).animations()
      const all = Object.keys(clips.find((clip) => clip.id === 'open_doors')?.keys.at(-1)?.parts ?? {})
      for (const door of all) {
        doors++
        for (const verb of ['open', 'close']) {
          const moved = clips.find((clip) => clip.id === `${verb}_${door}`)?.keys.flatMap((k) => Object.keys(k.parts)) ?? []
          if (!moved.length || moved.some((part) => part !== door)) wrong.push(`${key} ${verb}_${door}: ${moved.join(',') || 'missing'}`)
        }
      }
    }
    expect(doors).toBeGreaterThan(80)
    expect(wrong).toEqual([])
  })
})
