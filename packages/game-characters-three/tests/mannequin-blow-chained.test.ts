import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * A blow pressed before the one playing lands is kept, and begins as that one lands (`Fight.press`): the first one lands all the same on who is in reach, whatever moment of the frame its contact falls in, and leaves
 * nothing of its own to the next.
 */
const ID = 'average_f'
const AT = 0.7
const RATES = [60, 30] as const
/** Where in the frame the blow is pressed, shares of it: its contact falls at as many moments of a frame. */
const PHASES = [0.2, 0.4, 0.6, 0.8, 1] as const
const FIRST = ['front', 'side', 'round', 'shove'] as const
const THEN = ['jab', 'shove', 'sweep'] as const
type Blow = (typeof FIRST)[number] | (typeof THEN)[number]

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

const throwIt = (blow: Blow): boolean => (blow === 'jab' ? bench.play.act('jab') : blow === 'shove' ? bench.play.shove({ impulse: 60 }) : bench.play.kick(blow))
const landedOf = (blow: Blow): number => (blow === 'shove' ? bench.play.shoves.landed : blow === 'jab' ? bench.play.fight.hits : bench.play.fight.kicks.landed)

describe('a blow with another one kept behind it', () => {
  it.each(FIRST.flatMap((first) => THEN.map((then) => [first, then] as const)))('%s and at once %s: the first lands, at 60 and 30 frames a second', (first, then) => {
    const { play, room, frames, avatar, rested, standAt, placeOf } = bench
    expect(play.cast(ID, 'untrained')).toBe(true)
    // nobody falls
    play.setKickRoll(() => 0)
    const wrong: string[] = []
    for (const rate of RATES) for (const phase of PHASES) {
      rested(ID)
      standAt(ID, AT, placeOf(ID, 'stomach'))
      frames(20)
      standAt(ID, AT, placeOf(ID, 'stomach'))
      frames(1)
      const { contacts } = play.fight
      const { started } = avatar().fight
      const before = landedOf(first)
      expect(throwIt(first)).toBe(true)
      room.update(phase / rate)
      for (let i = 0; i < 3; i++) room.update(1 / rate)
      expect(throwIt(then)).toBe(true)
      expect(avatar().fight.started).toBe(started + 1)
      for (let i = 0; i < 90 && avatar().fight.started === started + 1; i++) room.update(1 / rate)
      const row = `${first}, then ${then}, ${rate} a second, phase ${phase}`
      expect(play.fight.contacts, row).toBe(contacts + 1)
      const one = landedOf(first) - before
      console.log(`chained: ${row}: the first landed ${one}`)
      if (one !== 1) wrong.push(`${row}: the first missed`)
    }
    expect(wrong).toEqual([])
  }, 600000)
})
