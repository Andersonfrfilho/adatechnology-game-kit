import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { afterEach, expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * The punches of a body standing at one standing stay as the owner approved them (2026-12-25: "não mudar os socos em pé"): what the shove asks of the arm's aiming (the nearest pass, for a palm bent back) moved
 * the elbow and the knuckles of these by up to 25 mm. The heights are the approved ones (taken on 49aa63f09), metres over the floor: written again only when a punch is changed on purpose.
 */
/** Metres: the same punch comes 2.2 mm off with another case run before it, and the ones that moved were 4.8 and 6.8 mm off. */
const SAME = 0.004
/** Metres from the body the uppercuts before the measured one are thrown at: in the air. Taking them, the old man is met by the next one in another posture whenever what turns him in a fight changes (25 mm at the elbow with the same punch). */
const OUT_OF_REACH = 3.4
type Kept = { readonly frame: number; readonly elbow: number; readonly knuckle: number }
const CASES: readonly (readonly [string, string, pure.AimRegion, 'L' | 'R', number, number, readonly Kept[]])[] = [
  ['average_f', 'hook', 'ribsR', 'L', 0.68, 0.68, [{ frame: 12, elbow: 1.0891, knuckle: 1.388 }, { frame: 14, elbow: 1.0696, knuckle: 1.3474 }, { frame: 16, elbow: 1.0676, knuckle: 1.3008 }]],
  ['elder_m', 'uppercut', 'stomach', 'R', 0.6, OUT_OF_REACH, [{ frame: 18, elbow: 1.0681, knuckle: 0.8892 }, { frame: 21, elbow: 1.1155, knuckle: 0.9136 }, { frame: 22, elbow: 1.1025, knuckle: 0.9136 }, { frame: 23, elbow: 1.1066, knuckle: 0.9138 }]],
  ['elder_m', 'uppercut', 'head', 'R', 0.68, OUT_OF_REACH, [{ frame: 24, elbow: 1.1342, knuckle: 1.2784 }, { frame: 26, elbow: 1.2245, knuckle: 1.4138 }, { frame: 30, elbow: 1.3409, knuckle: 1.4926 }, { frame: 32, elbow: 1.3954, knuckle: 1.5175 }]],
]

afterEach(() => vi.restoreAllMocks())

it.each(CASES)('%s takes the %s in the %s: the arm goes as it was approved', async (id, strike, region, hand, away, before, kept) => {
  let seed = 1
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
  const { play, room, frames, avatar, standAt, rested, placeOf } = await openPunchBench({ perTest: true })
  expect(play.cast(id, 'untrained')).toBe(true)
  room.setCameraMode('third')
  const height = (joint: string): number => avatar().mannequin.nodes.get(`${joint}${hand}`)!.getWorldPosition(new THREE.Vector3()).y
  // the punches before it are thrown too: the arm comes to this one from them
  const regions = pure.punchRegionsOf(strike, -1)!
  for (const next of regions.slice(0, regions.indexOf(region) + 1)) {
    const from = next === region ? away : before
    rested(id)
    standAt(id, from, placeOf(id, next))
    frames(20)
    standAt(id, from, placeOf(id, next))
    frames(1)
    expect(play.act(strike)).toBe(true)
    for (let frame = 0; frame < 150; frame++) {
      frames(1)
      const at = next === region ? kept.find((one) => one.frame === frame) : undefined
      if (!at) continue
      expect(Math.abs(height('elbow') - at.elbow), `elbow, frame ${frame}`).toBeLessThan(SAME)
      expect(Math.abs(height('middleMCP') - at.knuckle), `knuckles, frame ${frame}`).toBeLessThan(SAME)
    }
  }
}, 600000)
