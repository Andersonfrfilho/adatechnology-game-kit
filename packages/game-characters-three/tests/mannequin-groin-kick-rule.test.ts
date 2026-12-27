import type { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openGroinBench } from './helpers/groin-bench'

/** The kick to the groin with a rule of the area's own that lets anybody kick anybody there: adults alone all the same. A child and a teenager take the ordinary kick, and give no other. */
const ANYONE: pure.GroinKickRule = { attacker: { minAge: 0 }, target: { minAge: 0 } }
let bench: Awaited<ReturnType<typeof openGroinBench>>
beforeAll(async () => {
  bench = await openGroinBench({ groinKick: ANYONE })
}, 600000)

describe('the kick to the groin where the rule lets anybody', () => {
  it('a child and a teenager take the ordinary kick', async () => {
    const { measures } = bench.play.npcOf('child')!.skeleton
    const { age } = measures
    try {
      // the room has no teenager standing about: the same body said to be of that age
      for (const years of [age, 15, 17]) {
        Object.assign(measures, { age: years })
        expect(await bench.kickThere('child'), `${years} years`).toMatchObject({ landed: true, groins: 0, falls: 0 })
        expect(bench.play.npcOf('child')!.kick.down, `${years} years`).toBeNull()
      }
    } finally {
      Object.assign(measures, { age })
    }
  }, 600000)

  it('a teenager at the keys has the ordinary kick', async () => {
    await bench.playAs('teen_f')
    expect(await bench.kickThere('elder_m')).toMatchObject({ landed: true, groins: 0, falls: 0 })
  }, 600000)

  it('the rule is in force: a man fells a man', async () => {
    await bench.playAs('average_m')
    expect(await bench.kickThere('elder_m')).toMatchObject({ landed: true, groins: 1, falls: 1 })
  }, 600000)
})
