import { expect, it } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A punch pressed while the one before it plays is kept until that one opens (`Fight.press`). On a body getting up the first sends it back down, and the second is thrown at it on its way to the floor: it lands
 * all the same (review, 2026-12-24: the fist stopped 23 cm short of where the body had been).
 */
const ON_SKIN = 0.06
/** The frames into the rise the first punch is pressed at. */
const PRESSED = [10, 40, 60, 70, 80, 90, 100, 120] as const

it.each((['elder_m', 'average_f'] as const).flatMap((id) => (['punch_right', 'jab'] as const).flatMap((then) => PRESSED.map((wait) => [id, then, wait] as const))))('%s getting up takes the jab and the %s kept behind it, pressed %i frames into the rise', async (id, then, wait) => {
  const bench = await openPunchBench({ perTest: true })
  const { play, frames, avatar, fistGap } = bench
  const { phase, fell, beside, reset } = fellerOf(bench, id)
  const health = (): number => play.fightVitals(id)!.state.health
  await fell()
  frames(900, () => phase() === 'rise')
  expect(phase()).toBe('rise')
  frames(wait)
  beside(0.65)
  reset()
  const { contacts } = play.fight
  const { started } = avatar().fight
  expect(play.act('jab')).toBe(true)
  frames(4)
  expect(play.act(then)).toBe(true)
  // kept: the first is still the one playing
  expect(avatar().fight.started).toBe(started + 1)
  const fresh = health()
  frames(200, () => play.fight.contacts > contacts)
  const first = health()
  const down = phase()
  let was = first
  frames(200, () => {
    if (play.fight.contacts > contacts + 1) return true
    was = health()
    return false
  })
  expect(play.fight.contacts).toBe(contacts + 2)
  const strike = avatar().fight.strike!
  const gap = fistGap(avatar().fight.fistOf(strike)!.hand)
  const row = `${id}, ${wait} frames: jab ${fresh.toFixed(1)} to ${first.toFixed(1)} (${down}), ${strike} at ${play.fight.punch?.region} ${was.toFixed(1)} to ${health().toFixed(1)} (${phase()}), fist ${(gap * 100).toFixed(1)} cm, short ${((avatar().aimed?.shortBy ?? 0) * 100).toFixed(1)} cm`
  console.log(`kept punch: ${row}`)
  expect(first, `the first: ${row}`).toBeLessThan(fresh)
  expect(health(), `the kept one: ${row}`).toBeLessThan(was)
  expect(gap, `off the skin: ${row}`).toBeLessThan(ON_SKIN)
}, 600000)
