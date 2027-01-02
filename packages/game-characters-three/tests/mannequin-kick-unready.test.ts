import { expect, it, vi } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A kick at a body getting up while the fighting layer has not compiled every kick clip yet (one a frame, `Fight.prepare`): the feet that are not there are left out, and with none there the kick asked
 * for goes, its clip compiled as it is thrown (the coordinator's page, 2026-12-23: K threw "Cannot read properties of null (reading 'point')").
 */
const ID = 'elder_m'
const MISSING = {
  'the low kick and the stomp': (id: string) => /low|stomp/.test(id),
  'the front kick': (id: string) => id.includes('front'),
  'any of them': () => true,
} as const

it.each(Object.keys(MISSING) as (keyof typeof MISSING)[])('K at a body getting up lands without the foot of %s', async (what) => {
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, avatar } = bench
  const { node, phase, fell, beside, reset } = fellerOf(bench, ID)
  await fell()
  frames(900, () => phase() === 'rise')
  expect(phase()).toBe('rise')
  // (the kicks down at the floor are for one still flat; looked down at, it takes the kick of a body lying, at the region under the aim)
  const flat = what === 'the low kick and the stomp'
  frames(flat ? 40 : 200, () => !flat && node('head').y > 0.55)
  beside(0.65)
  if (flat) {
    const [x, , z] = room.playerPosition
    const at = node('thoracic')
    room.look([x, 1.6, z], [at.x, 1.7, at.z])
    frames(1)
  }
  reset()
  const { fight } = avatar()
  const footOf = fight.footOf.bind(fight)
  // (thrown, its clip is compiled: `Fight.press`)
  let missed = 0
  vi.spyOn(fight, 'footOf').mockImplementation((id) => {
    if (!MISSING[what](id) || fight.strike === id) return footOf(id)
    missed++
    return null
  })
  const health = play.fightVitals(ID)!.state.health
  const { contacts } = play.fight
  expect(play.kick('front')).toBe(true)
  expect(missed).toBeGreaterThan(0)
  frames(200, () => play.fight.contacts > contacts)
  expect(play.fightVitals(ID)!.state.health).toBeLessThan(health)
}, 600000)
