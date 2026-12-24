import { expect, it } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A kick pressed while another blow of the player plays is kept until that one opens (`Fight.press`): it goes, when its turn comes, at the body it was pressed at, lying on the floor or getting up, as one
 * thrown at once does (review, 2026-12-23: it landed on nobody).
 */
const ID = 'elder_m'
type Blow = 'jab' | 'front' | 'sweep'
// (a sweep does not go for a body lying on the floor)
const PAIRS = {
  rise: [['jab', 'front'], ['front', 'sweep'], ['sweep', 'sweep']],
  lie: [['jab', 'front'], ['front', 'front']],
} as const satisfies Record<string, readonly (readonly [Blow, Blow])[]>

it.each((['rise', 'lie'] as const).flatMap((phase) => PAIRS[phase].map(([first, then]) => [phase, first, then] as const)))('on a body in its %s, %s and at once %s: the kick kept lands too', async (on, first, then) => {
  const bench = await openPunchBench()
  const { play, frames, avatar } = bench
  const { phase, fell, beside, reset } = fellerOf(bench, ID)
  await fell()
  frames(900, () => phase() === on)
  expect(phase()).toBe(on)
  frames(on === 'rise' ? 40 : 6)
  beside(0.65)
  reset()
  const { contacts } = play.fight
  const { started } = avatar().fight
  const throwIt = (blow: Blow): boolean => (blow === 'jab' ? play.act('jab') : play.kick(blow))
  expect(throwIt(first)).toBe(true)
  frames(4)
  expect(throwIt(then)).toBe(true)
  // kept: the first is still the one playing
  expect(avatar().fight.started).toBe(started + 1)
  const health = (): number => play.fightVitals(ID)!.state.health
  const fresh = health()
  frames(200, () => play.fight.contacts > contacts)
  const after = health()
  expect(after, 'the first').toBeLessThan(fresh)
  let was = after
  frames(200, () => {
    if (play.fight.contacts > contacts + 1) return true
    was = health()
    return false
  })
  expect(avatar().fight.started).toBe(started + 2)
  expect(play.fight.contacts).toBe(contacts + 2)
  expect(health(), 'the kept one').toBeLessThan(was)
}, 600000)
