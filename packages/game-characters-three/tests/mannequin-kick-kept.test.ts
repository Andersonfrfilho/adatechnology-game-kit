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
  const bench = await openPunchBench({ perTest: true })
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

// (standing: nothing before the kick, or a jab that puts a body nearly up back on its feet with the kick kept for it)
it.each([['a body on its feet', null], ['a body the jab before it finds nearly up', 'jab']] as const)('%s, gone when the kick lands: the foot meets nobody and nothing is taken; still there, it lands', async (_, first) => {
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, avatar } = bench
  const { node, phase, fell, beside, reset } = fellerOf(bench, ID)
  const { skeleton } = play.npcOf(ID)!
  const standing = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  for (const leaves of [true, false]) {
    if (first) {
      await fell()
      frames(900, () => phase() === 'rise')
      frames(900, () => node('pelvis').y / standing > 0.61)
      expect(phase()).toBe('rise')
    }
    beside(first ? 0.65 : 0.8)
    reset()
    const { contacts } = play.fight
    const { started } = avatar().fight
    if (first) {
      expect(play.act(first)).toBe(true)
      frames(4)
    }
    expect(play.kick('front')).toBe(true)
    const kicks = started + (first ? 2 : 1)
    frames(200, () => avatar().fight.started === kicks && (phase() === null || !first))
    const { x, y, z } = node('pelvis')
    if (leaves) room.look([x + 4, 1.6, z], [x + 9, 1.6, z])
    const fresh = play.fightVitals(ID)!.state.health
    const { landed, missed } = play.fight.kicks
    frames(200, () => play.fight.contacts === contacts + (first ? 2 : 1))
    expect(y).toBeGreaterThan(0)
    const after = play.fightVitals(ID)!.state.health
    if (leaves) {
      expect(after, 'gone').toBe(fresh)
      expect(play.fight.kicks.missed, 'gone').toBe(missed + 1)
    } else {
      expect(after, 'there').toBeLessThan(fresh)
      expect(play.fight.kicks.landed, 'there').toBe(landed + 1)
    }
    frames(1500, () => phase() === null && avatar().fight.state === 'off')
    bench.rested(ID)
  }
}, 600000)
