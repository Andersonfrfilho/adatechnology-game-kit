import { skeleton } from '@adatechnology/game-characters'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { CROWD_PHYSICS_DEFAULTS, DROPS, createCrowd, createNavGrid, shootCrowd } from '../src'
import type { Corpse } from '../src'
import { STEP, makeTarget } from './physics/scenes'

/** `count` of the dead in a file, `apart` metres from one to the next, killed one after the other by a pistol round in the head. */
const killed = (count: number, apart: number, options: { readonly limbCombat?: boolean; readonly isFromBehind?: boolean } = {}): readonly Corpse[] => {
  const { target } = makeTarget(0, 25)
  const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: options.limbCombat ?? true }), seed: 9, capacity: count, grid: createNavGrid({ size: 64 }), target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
  const { store } = crowd
  const way = options.isFromBehind ? 1 : -1
  for (let n = 0; n < count; n++) {
    const i = crowd.spawn(0, 0, 0)
    store.x[i] = 0
    store.z[i] = -10 + (options.isFromBehind ? n : count - n) * apart
    store.yaw[i] = store.renderYaw[i] = 0
  }
  for (let n = 0; n < count; n++) {
    // the nearest to who shoots
    let i = 0
    for (let k = 1; k < store.n; k++) if (store.z[k]! * way < store.z[i]! * way) i = k
    const before = store.n
    for (let round = 0; round < 6 && store.n === before; round++) shootCrowd(crowd, { origin: [store.x[i]!, store.height[i]! * 1.7, store.z[i]! - way * 2], direction: [0, 0, way], energy: 480, mass: 8 })
    crowd.update(STEP, { bandCentre: [0, 0] })
  }
  const dead = crowd.corpses.entries.map(({ data }) => data)
  crowd.dispose()
  return dead
}
const dropsOf = (dead: readonly Corpse[]): readonly number[] => dead.map(({ roll }) => (roll?.rolling ?? 0) - DROPS)

describe('the dead shot where they stand', () => {
  it.each([['in the open', 2.5], ['in a heap', 0.7]])('%s give way each in its own way, none as the two before it', (_, apart) => {
    const dead = killed(12, apart)
    expect(dead).toHaveLength(12)
    const drops = dropsOf(dead)
    for (const drop of drops) expect(drop).toBeGreaterThanOrEqual(0)
    drops.forEach((drop, n) => expect(drops.slice(Math.max(0, n - 2), n).map((one) => one >> 1)).not.toContain(drop >> 1))
    expect(new Set(drops).size).toBeGreaterThan(4)
    expect(new Set(dead.map(({ side }) => side)).size).toBeGreaterThan(2)
  })

  it('never sends one back that was shot from behind', () => {
    for (const drop of dropsOf(killed(10, 2.5, { isFromBehind: true }))) expect(skeleton.UNDEAD_DROPS[drop]!.lies).not.toBe('back')
  })

  it('are the same on every run, and only of a pack that asks for it', () => {
    expect(dropsOf(killed(8, 2))).toEqual(dropsOf(killed(8, 2)))
    for (const { roll } of killed(4, 2, { limbCombat: false })) expect(roll).toBeUndefined()
  })
})
